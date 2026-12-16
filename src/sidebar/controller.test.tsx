// @vitest-environment happy-dom
import { createEffect, createRenderEffect, createRoot } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { afterEach, describe, expect, it, vi } from "vitest"
import { LEGACY_ATTR, ROOT_ATTR, TAKEOVER_ATTR } from "../adapter/dom"
import type { WorkspaceData } from "../core/types"
import { createInitialWorkspace, setEnabled } from "../core/workspace"
import type { SidebarCtx } from "../definition"
import { createWorkspaceController, type WorkspaceController, type WorkspaceStatus } from "./controller"

const SIDEBAR = `
<aside id="vertical-tabs-sidebar" data-slot="vertical-tabs-sidebar">
  <div data-slot="vertical-tabs-panel">
    <div data-slot="vertical-tabs-mount">
      <div class="root">
        <div data-slot="sidebar-header"></div>
        <div data-actions></div>
        <div data-list></div>
        <div data-slot="vertical-tabs-footer"></div>
      </div>
    </div>
  </div>
</aside>`

const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()!()
  document.body.innerHTML = ""
})

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function setup(options?: { sidebar?: boolean; enabled?: boolean }) {
  document.body.innerHTML = options?.sidebar === false ? "<div>no sidebar</div>" : SIDEBAR
  const initial = createInitialWorkspace()
  initial.nativePinsImported = true
  initial.enabled = options?.enabled ?? true
  const [state, setState] = createStore(initial)
  const persisted = {
    get value() {
      return state
    },
    ready: () => true,
    update(mutate: (draft: WorkspaceData) => void) {
      setState(
        produce((draft) => {
          mutate(draft as unknown as WorkspaceData)
        }),
      )
    },
    set(next: WorkspaceData) {
      setState(next)
    },
  }
  const server = {
    id: "sidecar",
    connected: true,
    client: { session: { list: vi.fn(async () => ({ data: [], cursor: {} })) } },
    data: {
      on: () => () => {},
      session: { status: () => "idle" },
    },
  }
  const ctx = {
    t: (key: string) => key,
    app: { name: "opencode", version: "2.5.1" },
    appearance: { mode: () => "light" },
    router: { path: () => "/" },
    tabs: { open: vi.fn(), list: () => [] },
    commands: { run: vi.fn() },
    layout: { settings: vi.fn() },
    toast: { show: vi.fn() },
    dialogs: { select: vi.fn(), prompt: vi.fn(), confirm: vi.fn() },
    main: () => ({ read: vi.fn(async () => []) }),
    servers: { list: () => ["sidecar"], get: (id: string) => (id === "sidecar" ? server : undefined) },
    stores: { workspace: persisted },
  } as unknown as SidebarCtx
  return { ctx, persisted, setEnabled: (value: boolean) => persisted.update((draft) => setEnabled(draft, value)) }
}

describe("createWorkspaceController", () => {
  it("takes over while enabled, restores native DOM when disabled and reports status reactively", async () => {
    const s = setup()
    const seen: WorkspaceStatus[] = []
    let controller!: WorkspaceController
    const disposeRoot = createRoot((dispose) => {
      controller = createWorkspaceController(s.ctx)
      // Render-phase effect: runs before the controller's user effect, like SettingsView's description does.
      createRenderEffect(() => seen.push(controller.status()))
      createEffect(() => {
        void controller.status()
      })
      return dispose
    })
    cleanups.push(() => {
      disposeRoot()
      controller.dispose()
    })
    await flush()
    expect(controller.status()).toBe("active")
    expect(seen.at(-1)).toBe("active")
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).not.toBeNull()
    expect(document.querySelector(`[${ROOT_ATTR}]`)).not.toBeNull()
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).not.toBeNull()

    s.setEnabled(false)
    await flush()
    expect(controller.status()).toBe("disabled")
    expect(seen.at(-1)).toBe("disabled")
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).toBeNull()
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).toBeNull()
    expect(document.querySelector(`[${ROOT_ATTR}]`)).toBeNull()
    expect(document.querySelector("[data-actions]")).not.toBeNull()

    s.setEnabled(true)
    await flush()
    expect(controller.status()).toBe("active")
    expect(seen.at(-1)).toBe("active")
    expect(document.querySelector(`[${ROOT_ATTR}]`)).not.toBeNull()
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).not.toBeNull()
  })

  it("reports unavailable without a sidebar and becomes active once the sidebar appears", async () => {
    const s = setup({ sidebar: false })
    let controller!: WorkspaceController
    const seen: WorkspaceStatus[] = []
    const disposeRoot = createRoot((dispose) => {
      controller = createWorkspaceController(s.ctx)
      createRenderEffect(() => seen.push(controller.status()))
      return dispose
    })
    cleanups.push(() => {
      disposeRoot()
      controller.dispose()
    })
    await flush()
    expect(controller.status()).toBe("unavailable")
    expect(seen.at(-1)).toBe("unavailable")
    document.body.innerHTML = SIDEBAR
    await flush()
    await flush()
    expect(controller.status()).toBe("active")
    expect(seen.at(-1)).toBe("active")
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).not.toBeNull()
  })
})
