import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  Show,
  useContext,
} from "solid-js"
import {
  assignSession,
  moveFolder,
  movePin,
  setFolderCollapsed,
  setPinsCollapsed,
  toggleFolder,
  togglePin,
} from "../core/workspace"
import { makeRef } from "../core/refs"
import type { SessionItem } from "../core/types"
import { importNativePins } from "../core/native-pins"
import { buildSidebarModel, type FolderView } from "../core/model"
import type { SidebarCtx } from "../definition"
import type { SessionsSource } from "../data/sessions"
import { NativePins } from "../ipc"
import type { WorkspaceStore } from "../store"
import type { SidebarActions } from "./actions"
import {
  IconAutomations,
  IconChevronDown,
  IconClose,
  IconDots,
  IconEdit,
  IconFolder,
  IconPlus,
  IconSearch,
  IconSettings,
} from "./icons"
import type { PendingAssign } from "./pending"

export interface WorkspaceAppProps {
  ctx: SidebarCtx
  ws: WorkspaceStore
  sessions: SessionsSource
  actions: SidebarActions
  pending: PendingAssign
}

const VISIBLE_RECENTS = 20
const VISIBLE_STEP = 30
const PENDING_TTL_MS = 60_000

const MIME_SESSION = "application/x-ow-session"
const MIME_FOLDER = "application/x-ow-folder"
const MIME_PIN = "application/x-ow-pin"

type DragKind = "session" | "folder" | "pin"
interface DragSource {
  kind: DragKind
  value: string
}
interface DndApi {
  source: () => DragSource | undefined
  target: () => string | undefined
  start(event: DragEvent, kind: DragKind, value: string): void
  end(): void
}

const DndContext = createContext<DndApi>()

export function WorkspaceApp(props: WorkspaceAppProps) {
  const ctx = props.ctx
  const [query, setQuery] = createSignal("")
  const [visible, setVisible] = createSignal(VISIBLE_RECENTS)
  const [now, setNow] = createSignal(Date.now())
  const [dragSource, setDragSource] = createSignal<DragSource | undefined>()
  const [dropTarget, setDropTarget] = createSignal<string | undefined>()

  createEffect(() => {
    props.sessions.setQuery(query())
  })

  const ticker = setInterval(() => setNow(Date.now()), 60_000)
  onCleanup(() => clearInterval(ticker))

  createEffect(() => {
    const current = props.sessions.sessions()
    const created = new Set(props.sessions.createdRefs())
    const openTabs = new Set<string>()
    for (const tab of ctx.tabs.list()) {
      if (tab.session) openTabs.add(makeRef(tab.session.server.id, tab.session.id))
    }
    const match = props.pending.resolve(current, created, openTabs)
    if (!match) return
    props.ws.update((draft) => {
      assignSession(draft, match.ref, match.folderId)
      setFolderCollapsed(draft, match.folderId, false)
    })
  })

  let importAttempted = false
  createEffect(() => {
    if (importAttempted) return
    if (props.ws.value.nativePinsImported) return
    importAttempted = true
    void (async () => {
      try {
        const pins = await ctx.main(NativePins).read()
        let added = 0
        props.ws.update((draft) => {
          added = importNativePins(draft, pins)
        })
        if (added > 0) ctx.toast.show({ title: ctx.t("toast.pinsImported") })
      } catch {
        // Leave the flag unset so the next app launch retries.
      }
    })()
  })

  const model = createMemo(() =>
    buildSidebarModel({
      data: props.ws.value,
      sessions: props.sessions.sessions(),
      query: query(),
      visibleRecentLimit: visible(),
      now: now(),
    }),
  )

  const activeSessionId = () => {
    const match = /\/session\/([^/?#]+)/.exec(ctx.router.path())
    return match?.[1]
  }

  const isRunning = (item: SessionItem): boolean => {
    try {
      return ctx.servers.get(item.serverId)?.data.session.status(item.sessionId) === "running"
    } catch {
      return false
    }
  }

  const openSession = (item: SessionItem) => {
    ctx.tabs.open({ server: item.serverId, id: item.sessionId }, { focus: true })
  }

  const showMore = () => {
    setVisible((value) => value + VISIBLE_STEP)
    if (visible() >= props.sessions.limit()) props.sessions.loadMore()
  }

  const togglePinned = () => {
    props.ws.update((draft) => {
      setPinsCollapsed(draft, !draft.pinsCollapsed)
    })
  }

  const dnd: DndApi = {
    source: dragSource,
    target: dropTarget,
    start(event, kind, value) {
      const mime = kind === "session" ? MIME_SESSION : kind === "folder" ? MIME_FOLDER : MIME_PIN
      try {
        event.dataTransfer?.setData(mime, value)
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "move"
      } catch {
        // DataTransfer may be unavailable in synthetic events.
      }
      setDragSource({ kind, value })
      setDropTarget(undefined)
    },
    end() {
      setDragSource(undefined)
      setDropTarget(undefined)
    },
  }

  function resolveDrop(event: DragEvent): { element: HTMLElement; key: string } | undefined {
    const source = dragSource()
    if (!source) return undefined
    const target = event.target as Element | null
    const element = target?.closest?.("[data-ow-drop]") as HTMLElement | null
    if (!element) return undefined
    const kind = element.getAttribute("data-ow-drop")
    if (kind === "folder-row") {
      const folderId = element.getAttribute("data-folder-id")
      if (!folderId) return undefined
      if (source.kind === "session") return { element, key: `folder:${folderId}` }
      if (source.kind === "folder") return { element, key: `folder-row:${folderId}` }
      return undefined
    }
    if (kind === "pin" && source.kind === "pin") {
      const ref = element.getAttribute("data-pin-ref")
      return ref ? { element, key: `pin:${ref}` } : undefined
    }
    if (kind === "recent" && source.kind === "session") return { element, key: "recent" }
    return undefined
  }

  function onDragOver(event: DragEvent) {
    const resolved = resolveDrop(event)
    if (!resolved) {
      setDropTarget(undefined)
      return
    }
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = "move"
    if (dropTarget() !== resolved.key) setDropTarget(resolved.key)
  }

  function onDrop(event: DragEvent) {
    const source = dragSource()
    const resolved = resolveDrop(event)
    setDragSource(undefined)
    setDropTarget(undefined)
    if (!resolved || !source) return
    event.preventDefault()
    const kind = resolved.element.getAttribute("data-ow-drop")
    if (kind === "folder-row") {
      const folderId = resolved.element.getAttribute("data-folder-id")
      if (!folderId) return
      if (source.kind === "session") {
        props.ws.update((draft) => {
          assignSession(draft, source.value, folderId)
        })
      } else if (source.kind === "folder") {
        const toIndex = props.ws.value.folders.findIndex((folder) => folder.id === folderId)
        if (toIndex >= 0) {
          props.ws.update((draft) => {
            moveFolder(draft, source.value, toIndex)
          })
        }
      }
      return
    }
    if (kind === "pin" && source.kind === "pin") {
      const targetRef = resolved.element.getAttribute("data-pin-ref")
      if (!targetRef) return
      const toIndex = props.ws.value.pins.indexOf(targetRef)
      if (toIndex >= 0) {
        props.ws.update((draft) => {
          movePin(draft, source.value, toIndex)
        })
      }
      return
    }
    if (kind === "recent" && source.kind === "session") {
      props.ws.update((draft) => {
        assignSession(draft, source.value, null)
      })
    }
  }

  return (
    <DndContext.Provider value={dnd}>
      <div class="ow-top">
        <button type="button" class="ow-action" onClick={() => props.actions.newChat()}>
          <IconEdit />
          <span>{ctx.t("sidebar.newChat")}</span>
        </button>
        <label class="ow-search">
          <IconSearch />
          <input
            type="text"
            value={query()}
            placeholder={ctx.t("sidebar.search")}
            aria-label={ctx.t("sidebar.search")}
            spellcheck={false}
            autocomplete="off"
            onInput={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query()) {
                event.preventDefault()
                setQuery("")
              }
            }}
          />
          <Show when={query()}>
            <button
              type="button"
              class="ow-iconbtn ow-search-clear"
              aria-label={ctx.t("sidebar.clearSearch")}
              title={ctx.t("sidebar.clearSearch")}
              onClick={() => setQuery("")}
            >
              <IconClose />
            </button>
          </Show>
        </label>
      </div>

      <div class="ow-scroll" onDragOver={onDragOver} onDrop={onDrop}>
        <Show when={model().totalSessions === 0 && !model().searchActive}>
          <div class="ow-empty">{ctx.t("sidebar.empty")}</div>
        </Show>
        <Show
          when={
            model().searchActive &&
            model().folders.length === 0 &&
            model().pinned.length === 0 &&
            model().recents.length === 0
          }
        >
          <div class="ow-empty">{ctx.t("sidebar.noResults")}</div>
        </Show>

        <Show when={model().folders.length > 0 || !model().searchActive}>
          <div class="ow-section-header">
            <span class="ow-grow">{ctx.t("sidebar.projects")}</span>
            <button
              type="button"
              class="ow-iconbtn"
              aria-label={ctx.t("sidebar.newProject")}
              title={ctx.t("sidebar.newProject")}
              onClick={() => void props.actions.createFolder()}
            >
              <IconPlus />
            </button>
          </div>
          <For each={model().folders}>
            {(folder) => (
              <FolderGroup
                ctx={ctx}
                folder={folder}
                activeId={activeSessionId()}
                running={isRunning}
                onOpen={openSession}
                onNewChat={() => props.actions.newChat(folder.id)}
                onMenu={() => void props.actions.folderMenu(folder)}
                onMore={(item) => void props.actions.sessionMenu(item)}
                onToggle={() =>
                  props.ws.update((draft) => {
                    toggleFolder(draft, folder.id)
                  })
                }
              />
            )}
          </For>
        </Show>

        <Show when={model().pinned.length > 0}>
          <div class="ow-section-header">
            <button
              type="button"
              class="ow-section-toggle"
              data-collapsed={props.ws.value.pinsCollapsed ? "true" : "false"}
              aria-expanded={!props.ws.value.pinsCollapsed}
              onClick={togglePinned}
            >
              <IconChevronDown />
              <span>{ctx.t("sidebar.pinned")}</span>
            </button>
          </div>
          <Show when={!props.ws.value.pinsCollapsed}>
            <For each={model().pinned}>
              {(item) => (
                <ChatRow
                  ctx={ctx}
                  item={item}
                  kind="pin"
                  active={activeSessionId() === item.sessionId}
                  running={isRunning(item)}
                  onOpen={() => openSession(item)}
                  onMore={() => void props.actions.sessionMenu(item)}
                />
              )}
            </For>
          </Show>
        </Show>

        <Show when={model().recents.length > 0}>
          <For each={model().recents}>
            {(group) => (
              <>
                <div
                  class="ow-bucket-label"
                  classList={{ "ow-drop-target": dropTarget() === "recent" }}
                  data-ow-drop="recent"
                >
                  {ctx.t(`bucket.${group.bucket}`)}
                </div>
                <For each={group.sessions}>
                  {(item) => (
                    <ChatRow
                      ctx={ctx}
                      item={item}
                      active={activeSessionId() === item.sessionId}
                      running={isRunning(item)}
                      onOpen={() => openSession(item)}
                      onMore={() => void props.actions.sessionMenu(item)}
                    />
                  )}
                </For>
              </>
            )}
          </For>
          <Show when={model().hiddenCount > 0 || (props.sessions.hasMore() && model().recents.length > 0)}>
            <button type="button" class="ow-show-more" onClick={showMore}>
              {ctx.t("sidebar.showMore")}
            </button>
          </Show>
        </Show>
      </div>

      <div class="ow-bottom">
        <button type="button" class="ow-action" onClick={() => void ctx.commands.run("automations.open")}>
          <IconAutomations />
          <span>{ctx.t("sidebar.automations")}</span>
        </button>
        <button type="button" class="ow-action" onClick={() => ctx.layout.settings("workspace")}>
          <IconSettings />
          <span>{ctx.t("sidebar.settings")}</span>
        </button>
      </div>
    </DndContext.Provider>
  )
}

function FolderGroup(props: {
  ctx: SidebarCtx
  folder: FolderView
  activeId: string | undefined
  running: (item: SessionItem) => boolean
  onOpen: (item: SessionItem) => void
  onNewChat: () => void
  onMenu: () => void
  onMore: (item: SessionItem) => void
  onToggle: () => void
}) {
  const ctx = props.ctx
  const dnd = useContext(DndContext)
  const highlighted = () =>
    dnd?.target() === `folder:${props.folder.id}` || dnd?.target() === `folder-row:${props.folder.id}`
  return (
    <>
      <div
        class="ow-folder-row"
        classList={{ "ow-drop-target": highlighted() }}
        data-folder-id={props.folder.id}
        data-ow-drop="folder-row"
        draggable={true}
        onDragStart={(event) => dnd?.start(event, "folder", props.folder.id)}
        onDragEnd={() => dnd?.end()}
      >
        <button
          type="button"
          class="ow-folder-toggle"
          data-collapsed={props.folder.collapsed ? "true" : "false"}
          aria-expanded={!props.folder.collapsed}
          aria-label={props.folder.name}
          onClick={props.onToggle}
        >
          <IconChevronDown />
        </button>
        <IconFolder class="ow-folder-icon" />
        <span class="ow-folder-name" title={props.folder.name}>
          {props.folder.name}
        </span>
        <span class="ow-count">{props.folder.sessions.length}</span>
        <div class="ow-row-actions">
          <button
            type="button"
            class="ow-iconbtn"
            aria-label={ctx.t("folder.chat")}
            title={ctx.t("folder.chat")}
            onClick={props.onNewChat}
          >
            <IconPlus />
          </button>
          <button
            type="button"
            class="ow-iconbtn"
            aria-label={ctx.t("folder.actions")}
            title={ctx.t("folder.actions")}
            onClick={props.onMenu}
          >
            <IconDots />
          </button>
        </div>
      </div>
      <Show when={!props.folder.collapsed}>
        <div class="ow-folder-sessions">
          <For each={props.folder.sessions}>
            {(item) => (
              <ChatRow
                ctx={ctx}
                item={item}
                indented
                active={props.activeId === item.sessionId}
                running={props.running(item)}
                onOpen={() => props.onOpen(item)}
                onMore={() => props.onMore(item)}
              />
            )}
          </For>
        </div>
      </Show>
    </>
  )
}

function ChatRow(props: {
  ctx: SidebarCtx
  item: SessionItem
  kind?: "session" | "pin"
  indented?: boolean
  active?: boolean
  running?: boolean
  onOpen: () => void
  onMore: () => void
}) {
  const ctx = props.ctx
  const dnd = useContext(DndContext)
  const kind = () => props.kind ?? "session"
  const title = () => props.item.title.trim()
  const highlighted = () => kind() === "pin" && dnd?.target() === `pin:${props.item.ref}`
  return (
    <div
      class="ow-chat"
      classList={{ "ow-chat--indent": !!props.indented, "ow-drop-target": highlighted() }}
      data-active={props.active ? "true" : undefined}
      data-ow-drop={kind() === "pin" ? "pin" : undefined}
      data-pin-ref={kind() === "pin" ? props.item.ref : undefined}
      draggable={true}
      onDragStart={(event) => dnd?.start(event, kind(), props.item.ref)}
      onDragEnd={() => dnd?.end()}
    >
      <button type="button" class="ow-chat-main" title={title() || ctx.t("session.untitled")} onClick={props.onOpen}>
        <Show when={props.running}>
          <span class="ow-dot" aria-hidden="true" />
        </Show>
        <span class="ow-chat-title" classList={{ "ow-chat-title--untitled": !title() }}>
          {title() || ctx.t("session.untitled")}
        </span>
      </button>
      <button
        type="button"
        class="ow-iconbtn ow-chat-more"
        aria-label={ctx.t("session.actions")}
        title={ctx.t("session.actions")}
        onClick={props.onMore}
      >
        <IconDots />
      </button>
    </div>
  )
}
