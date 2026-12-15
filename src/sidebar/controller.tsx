import { createEffect, createSignal } from "solid-js"
import { render } from "solid-js/web"
import { attachSidebar, ROOT_ATTR } from "../adapter/dom"
import type { WorkspaceData } from "../core/types"
import type { SidebarCtx } from "../definition"
import { createSessionsSource } from "../data/sessions"
import type { WorkspaceStore } from "../store"
import { createActions } from "./actions"
import { createPendingAssign } from "./pending"
import { WorkspaceApp } from "./WorkspaceApp"

export type WorkspaceStatus = "active" | "disabled" | "unavailable"

export interface WorkspaceController {
  readonly store: WorkspaceStore
  status(): WorkspaceStatus
  dispose(): void
}

export function createWorkspaceController(ctx: SidebarCtx): WorkspaceController {
  const persisted = ctx.stores.workspace
  const ws: WorkspaceStore = {
    get value() {
      return persisted.value as unknown as WorkspaceData
    },
    update(mutate) {
      persisted.update((draft) => {
        mutate(draft as unknown as WorkspaceData)
      })
    },
  }
  const sessions = createSessionsSource(ctx)
  const pending = createPendingAssign(60_000, () => Date.now())
  const actions = createActions(ctx, ws, sessions, pending)
  const node = document.createElement("div")
  node.setAttribute(ROOT_ATTR, "")
  const disposeRender = render(
    () => <WorkspaceApp ctx={ctx} ws={ws} sessions={sessions} actions={actions} pending={pending} />,
    node,
  )

  const [statusSig, setStatusSig] = createSignal<WorkspaceStatus>("unavailable")
  let attachment: ReturnType<typeof attachSidebar> | undefined
  let attached = false

  const applyEnabled = (enabled: boolean) => {
    if (enabled === attached) return
    attached = enabled
    if (enabled) {
      attachment = attachSidebar(document, node, (next) => setStatusSig(next))
      setStatusSig(attachment.state())
    } else {
      attachment?.teardown()
      attachment = undefined
      setStatusSig("unavailable")
    }
  }

  createEffect(() => {
    applyEnabled(ws.value.enabled)
  })

  return {
    store: ws,
    status() {
      if (!ws.value.enabled) return "disabled"
      return statusSig()
    },
    dispose() {
      attachment?.teardown()
      attachment = undefined
      disposeRender()
      sessions.dispose()
      setStatusSig("unavailable")
    },
  }
}
