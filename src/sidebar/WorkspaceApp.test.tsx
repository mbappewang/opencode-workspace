// @vitest-environment happy-dom
import { createSignal } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { render } from "solid-js/web"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { SessionItem, WorkspaceData } from "../core/types"
import { addFolder, assignSession, createInitialWorkspace, togglePin } from "../core/workspace"
import type { SidebarCtx } from "../definition"
import type { SessionsSource } from "../data/sessions"
import type { WorkspaceStore } from "../store"
import { createPendingAssign, type PendingAssign } from "./pending"
import { WorkspaceApp } from "./WorkspaceApp"

function item(sessionId: string, title: string, updated: number, serverId = "sidecar"): SessionItem {
  return {
    ref: `${serverId}\0${sessionId}`,
    serverId,
    sessionId,
    title,
    updated,
    created: updated,
    directory: "/work",
  }
}

const NOW = Date.now()
const A = item("a", "Alpha report", NOW - 1000)
const B = item("b", "Beta notes", NOW - 2000)
const C = item("c", "Gamma 报表", NOW - 3000)

interface OpenTab {
  key: string
  session?: { id: string; server: { id: string } }
  active: boolean
}

function fakeCtx(read: () => Promise<string[]>, tabsList: () => readonly OpenTab[] = () => []) {
  const server = {
    client: {},
    data: { on: () => () => {}, session: { status: () => "idle" } },
  }
  return {
    t: (key: string) => key,
    tabs: { open: vi.fn(), list: tabsList },
    commands: { run: vi.fn() },
    layout: { settings: vi.fn() },
    router: { path: () => "/" },
    servers: { list: () => ["sidecar"], get: (id: string) => (id === "sidecar" ? server : undefined) },
    main: vi.fn(() => ({ read })),
    toast: { show: vi.fn() },
    app: { version: "2.5.1" },
  } as unknown as SidebarCtx
}

function setup(options?: {
  seed?: (data: WorkspaceData) => void
  items?: SessionItem[]
  limit?: number
  read?: () => Promise<string[]>
  pending?: PendingAssign
  sessions?: SessionsSource
}) {
  const initial = createInitialWorkspace()
  initial.nativePinsImported = true
  options?.seed?.(initial)
  const [state, setState] = createStore(initial)
  const ws: WorkspaceStore = {
    get value() {
      return state as unknown as WorkspaceData
    },
    update(mutate) {
      setState(
        produce((draft) => {
          mutate(draft as unknown as WorkspaceData)
        }),
      )
    },
  }
  const [items, setItems] = createSignal<SessionItem[]>(options?.items ?? [A, B, C])
  const [openTabs, setOpenTabs] = createSignal<OpenTab[]>([])
  const setQuery = vi.fn()
  const loadMore = vi.fn()
  const sessions: SessionsSource = options?.sessions ?? {
    sessions: () => items(),
    loading: () => false,
    limit: () => options?.limit ?? 50,
    hasMore: () => false,
    loadMore,
    setQuery,
    refresh: vi.fn(),
    createdRefs: () => [],
    dispose: vi.fn(),
  }
  const actions = {
    newChat: vi.fn(),
    createFolder: vi.fn(),
    folderMenu: vi.fn(),
    sessionMenu: vi.fn(),
  }
  const read = options?.read ?? vi.fn(async () => [] as string[])
  const ctx = fakeCtx(read, () => openTabs())
  const pending = options?.pending ?? createPendingAssign(60_000, () => NOW)
  const container = document.createElement("div")
  document.body.appendChild(container)
  const dispose = render(
    () => (
      <WorkspaceApp ctx={ctx} ws={ws} sessions={sessions} actions={actions} pending={pending} />
    ),
    container,
  )
  return {
    ctx,
    ws,
    actions,
    pending,
    read,
    container,
    setItems,
    setOpenTabs,
    setQuery,
    loadMore,
    dispose: () => {
      dispose()
      container.remove()
    },
  }
}

const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()!()
  document.body.innerHTML = ""
})

function mount(options?: Parameters<typeof setup>[0]) {
  const s = setup(options)
  cleanups.push(s.dispose)
  return s
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const click = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
const input = (el: HTMLInputElement, value: string) => {
  el.value = value
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

function makeDataTransfer() {
  const store: Record<string, string> = {}
  return {
    types: [] as string[],
    effectAllowed: "",
    dropEffect: "",
    setData(type: string, value: string) {
      store[type] = value
      if (!this.types.includes(type)) this.types.push(type)
    },
    getData(type: string) {
      return store[type] ?? ""
    },
  }
}

function dragEvent(type: string, dataTransfer: ReturnType<typeof makeDataTransfer>) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer })
  return event
}

describe("WorkspaceApp rendering and basic actions", () => {
  it("renders new chat, search, projects, pinned and recents sections", () => {
    const s = mount({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
        assignSession(data, A.ref, "f1")
        togglePin(data, C.ref)
      },
    })
    expect(s.container.textContent).toContain("sidebar.newChat")
    expect(s.container.querySelector<HTMLInputElement>(".ow-search input")!.placeholder).toBe("sidebar.search")
    expect(s.container.textContent).toContain("sidebar.projects")
    expect(s.container.textContent).toContain("Reports")
    expect(s.container.textContent).toContain("sidebar.pinned")
    expect(s.container.textContent).toContain("bucket.today")
  })

  it("opens a session on row click with server-qualified target", () => {
    const s = mount()
    const row = Array.from(s.container.querySelectorAll(".ow-chat")).find((el) =>
      el.textContent?.includes("Beta notes"),
    )!
    click(row.querySelector(".ow-chat-main")!)
    expect(s.ctx.tabs.open).toHaveBeenCalledWith({ server: "sidecar", id: "b" }, { focus: true })
  })

  it("wires top, project, folder and row action buttons to the action hooks", () => {
    const s = mount({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
      },
    })
    click(s.container.querySelector(".ow-top .ow-action")!)
    expect(s.actions.newChat).toHaveBeenLastCalledWith()
    click(s.container.querySelector(".ow-section-header .ow-iconbtn")!)
    expect(s.actions.createFolder).toHaveBeenCalled()
    const folderRow = s.container.querySelector(".ow-folder-row")!
    const folderButtons = folderRow.querySelectorAll(".ow-row-actions .ow-iconbtn")
    click(folderButtons[0]!)
    expect(s.actions.newChat).toHaveBeenLastCalledWith("f1")
    click(folderButtons[1]!)
    expect(s.actions.folderMenu).toHaveBeenCalledWith(expect.objectContaining({ id: "f1", name: "Reports" }))
    click(s.container.querySelector(".ow-chat .ow-chat-more")!)
    expect(s.actions.sessionMenu).toHaveBeenCalledWith(expect.objectContaining({ ref: A.ref }))
  })

  it("wires bottom entries to native automations and workspace settings", () => {
    const s = mount()
    const buttons = s.container.querySelectorAll(".ow-bottom .ow-action")
    click(buttons[0]!)
    expect(s.ctx.commands.run).toHaveBeenCalledWith("automations.open")
    click(buttons[1]!)
    expect(s.ctx.layout.settings).toHaveBeenCalledWith("workspace")
  })

  it("filters chats through the search box and clears with the clear button", () => {
    const s = mount()
    const search = () => s.container.querySelector<HTMLInputElement>(".ow-search input")!
    input(search(), "Alpha")
    expect(s.setQuery).toHaveBeenLastCalledWith("Alpha")
    expect(s.container.querySelectorAll(".ow-chat").length).toBe(1)
    expect(s.container.textContent).toContain("Alpha report")
    expect(s.container.querySelector(".ow-search-clear")).not.toBeNull()
    click(s.container.querySelector(".ow-search-clear")!)
    expect(s.setQuery).toHaveBeenLastCalledWith("")
    expect(search().value).toBe("")
    expect(s.container.querySelectorAll(".ow-chat").length).toBe(3)
  })

  it("shows the empty search state when nothing matches", () => {
    const s = mount()
    input(s.container.querySelector<HTMLInputElement>(".ow-search input")!, "zzz")
    expect(s.container.textContent).toContain("sidebar.noResults")
  })
})

describe("collapse and pagination", () => {
  it("collapses folders and the pinned section through the store", () => {
    const s = mount({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
        assignSession(data, A.ref, "f1")
        togglePin(data, B.ref)
      },
    })
    click(s.container.querySelector(".ow-folder-toggle")!)
    expect(s.ws.value.folders[0]!.collapsed).toBe(true)
    expect(s.container.textContent).not.toContain("Alpha report")
    click(s.container.querySelector(".ow-section-toggle")!)
    expect(s.ws.value.pinsCollapsed).toBe(true)
    expect(s.container.textContent).not.toContain("Beta notes")
  })

  it("reveals more recents and loads the next page when the window reaches the fetched limit", () => {
    const all = Array.from({ length: 120 }, (_, index) => item(`s${index}`, `Chat ${index}`, NOW - index * 1000))
    const [limit, setLimit] = createSignal(20)
    const loadMore = vi.fn(() => setLimit((value) => value + 50))
    const sessions: SessionsSource = {
      sessions: () => all.slice(0, limit()),
      loading: () => false,
      limit,
      hasMore: () => limit() < all.length,
      loadMore,
      setQuery: vi.fn(),
      refresh: vi.fn(),
      createdRefs: () => [],
      dispose: vi.fn(),
    }
    const s = mount({ sessions })
    expect(s.container.querySelectorAll(".ow-chat").length).toBe(20)
    const more = () => s.container.querySelector<HTMLButtonElement>(".ow-show-more")
    expect(more()).not.toBeNull()
    click(more()!)
    expect(loadMore).toHaveBeenCalledTimes(1)
    expect(s.container.querySelectorAll(".ow-chat").length).toBe(50)
    expect(more()).not.toBeNull()
    click(more()!)
    expect(loadMore).toHaveBeenCalledTimes(2)
    expect(s.container.querySelectorAll(".ow-chat").length).toBe(80)
    expect(more()).not.toBeNull()
  })
})

describe("native pins import", () => {
  it("imports native pins once when not imported and shows a toast", async () => {
    const read = vi.fn(async () => ["sidecar\0native-1"])
    const s = mount({
      seed: (data) => {
        data.nativePinsImported = false
      },
      read,
    })
    await flush()
    expect(read).toHaveBeenCalled()
    expect(s.ws.value.pins).toContain("sidecar\0native-1")
    expect(s.ws.value.nativePinsImported).toBe(true)
    expect(s.ctx.toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.pinsImported" }))
  })

  it("skips reading native pins when the migration already ran", async () => {
    const read = vi.fn(async () => ["sidecar\0native-1"])
    const s = mount({ read })
    await flush()
    expect(read).not.toHaveBeenCalled()
    expect(s.ws.value.pins).toEqual([])
  })
})

describe("pending new-chat assignment", () => {
  const tabFor = (session: SessionItem): OpenTab => ({
    key: `sidecar\nsession/${session.sessionId}`,
    session: { id: session.sessionId, server: { id: session.serverId } },
    active: true,
  })

  it("assigns the newly created tab-backed session to the armed folder and expands it", async () => {
    const pending = createPendingAssign(60_000, () => NOW)
    const s = mount({
      items: [A],
      pending,
      seed: (data) => {
        addFolder(data, "Reports", "f1")
        data.folders[0]!.collapsed = true
      },
    })
    pending.arm("f1", new Set([A.ref]))
    const created = item("new", "Brand new", NOW + 1000)
    s.setItems([A, created])
    s.setOpenTabs([tabFor(created)])
    await flush()
    expect(s.ws.value.assignment[created.ref]).toBe("f1")
    expect(s.ws.value.folders[0]!.collapsed).toBe(false)
  })

  it("ignores a transient background session and assigns the real tab-backed draft session", async () => {
    const pending = createPendingAssign(60_000, () => NOW)
    const s = mount({
      items: [A],
      pending,
      seed: (data) => {
        addFolder(data, "Reports", "f1")
      },
    })
    pending.arm("f1", new Set([A.ref]))
    // opencode-mem style capture session: fresh, newer `updated`, never opened as a shell tab.
    const capture = item("capture", "opencode-mem-capture", NOW + 5000)
    s.setItems([A, capture])
    await flush()
    expect(s.ws.value.assignment).toEqual({})
    const real = item("real", "启动 stock_backend 服务", NOW + 6000)
    s.setItems([A, capture, real])
    s.setOpenTabs([tabFor(real)])
    await flush()
    expect(s.ws.value.assignment).toEqual({ [real.ref]: "f1" })
    expect(s.ws.value.assignment[capture.ref]).toBeUndefined()
  })

  it("does not assign sessions when nothing is armed", async () => {
    const pending = createPendingAssign(60_000, () => NOW)
    const s = mount({ items: [A], pending })
    const created = item("new", "Brand new", NOW + 1000)
    s.setItems([A, created])
    await flush()
    expect(s.ws.value.assignment).toEqual({})
  })
})

describe("drag and drop", () => {
  it("assigns a dragged chat to a folder and unassigns it by dropping on a recents bucket", () => {
    const s = mount({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
      },
    })
    const row = Array.from(s.container.querySelectorAll(".ow-chat")).find((el) =>
      el.textContent?.includes("Alpha report"),
    )!
    const dt = makeDataTransfer()
    row.dispatchEvent(dragEvent("dragstart", dt))
    const folderRow = s.container.querySelector(".ow-folder-row")!
    folderRow.dispatchEvent(dragEvent("dragover", dt))
    folderRow.dispatchEvent(dragEvent("drop", dt))
    expect(s.ws.value.assignment[A.ref]).toBe("f1")
    const nextRow = Array.from(s.container.querySelectorAll(".ow-chat")).find((el) =>
      el.textContent?.includes("Alpha report"),
    )!
    const dt2 = makeDataTransfer()
    nextRow.dispatchEvent(dragEvent("dragstart", dt2))
    const bucket = s.container.querySelector(".ow-bucket-label")!
    bucket.dispatchEvent(dragEvent("dragover", dt2))
    bucket.dispatchEvent(dragEvent("drop", dt2))
    expect(s.ws.value.assignment[A.ref]).toBeUndefined()
  })

  it("reorders pinned chats by dragging one onto another", () => {
    const s = mount({
      seed: (data) => {
        togglePin(data, A.ref)
        togglePin(data, B.ref)
      },
    })
    expect(s.ws.value.pins).toEqual([B.ref, A.ref])
    const pinnedRows = () => Array.from(s.container.querySelectorAll(".ow-scroll > .ow-chat"))
    const source = pinnedRows()[0]!
    const target = pinnedRows()[1]!
    const dt = makeDataTransfer()
    source.dispatchEvent(dragEvent("dragstart", dt))
    target.dispatchEvent(dragEvent("dragover", dt))
    target.dispatchEvent(dragEvent("drop", dt))
    expect(s.ws.value.pins).toEqual([A.ref, B.ref])
  })

  it("reorders folders by dragging one onto another", () => {
    const s = mount({
      seed: (data) => {
        addFolder(data, "First", "f1")
        addFolder(data, "Second", "f2")
      },
    })
    const rows = s.container.querySelectorAll(".ow-folder-row")
    const dt = makeDataTransfer()
    rows[1]!.dispatchEvent(dragEvent("dragstart", dt))
    rows[0]!.dispatchEvent(dragEvent("dragover", dt))
    rows[0]!.dispatchEvent(dragEvent("drop", dt))
    expect(s.ws.value.folders.map((f) => f.id)).toEqual(["f2", "f1"])
  })
})
