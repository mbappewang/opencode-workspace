// @vitest-environment happy-dom
import { createSignal } from "solid-js"
import { createStore, produce } from "solid-js/store"
import { render } from "solid-js/web"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { WorkspaceData } from "../core/types"
import { addFolder, assignSession, createInitialWorkspace, togglePin } from "../core/workspace"
import type { SidebarCtx } from "../definition"
import type { WorkspaceStatus } from "../sidebar/controller"
import type { WorkspaceStore } from "../store"
import { SettingsView } from "./SettingsView"

const cleanups: (() => void)[] = []
afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()!()
  document.body.innerHTML = ""
})

function setup(options?: {
  seed?: (data: WorkspaceData) => void
  status?: () => WorkspaceStatus
  read?: () => Promise<string[]>
}) {
  const initial = createInitialWorkspace()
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
  const confirm = vi.fn().mockResolvedValue(true)
  const read = options?.read ?? vi.fn(async () => ["sidecar\0p1"])
  const ctx = {
    t: (key: string) => key,
    app: { name: "opencode", version: "2.5.1" },
    dialogs: { confirm },
    toast: { show: vi.fn() },
    main: vi.fn(() => ({ read })),
    ui: {
      SettingsLayout: (props: any) => (
        <div data-layout="1">
          <h1>{props.title}</h1>
          <p>{props.description}</p>
          {props.children}
        </div>
      ),
      SettingsSection: (props: any) => <section>{props.children}</section>,
      SettingsRow: (props: any) => (
        <div data-row={props.id}>
          <span>{props.title}</span>
          <span>{props.description}</span>
          {props.children}
        </div>
      ),
      Switch: (props: any) => (
        <button role="switch" aria-checked={props.checked ? "true" : "false"} onClick={() => props.onChange(!props.checked)}>
          {props.label}
        </button>
      ),
      Button: (props: any) => <button onClick={props.onClick}>{props.children}</button>,
    },
  } as unknown as SidebarCtx
  const [status, setStatus] = createSignal<WorkspaceStatus>(options?.status?.() ?? "active")
  const container = document.createElement("div")
  document.body.appendChild(container)
  const dispose = render(
    () => <SettingsView ctx={ctx} ws={ws} status={options?.status ?? status} />,
    container,
  )
  cleanups.push(() => {
    dispose()
    container.remove()
  })
  return { ctx, ws, container, status, setStatus, confirm, read }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const click = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
const button = (container: HTMLElement, text: string) =>
  Array.from(container.querySelectorAll("button")).find((el) => el.textContent === text)!

describe("SettingsView", () => {
  it("renders enabled switch state, adapter status and app version", () => {
    const s = setup({
      seed: (data) => {
        data.enabled = true
      },
    })
    const toggle = s.container.querySelector<HTMLButtonElement>('[role="switch"]')!
    expect(toggle.getAttribute("aria-checked")).toBe("true")
    expect(s.container.textContent).toContain("settings.status.active")
    expect(s.container.textContent).toContain("2.5.1")
    expect(s.container.textContent).toContain("settings.title")
  })

  it("toggles enabled through the store", () => {
    const s = setup()
    const toggle = s.container.querySelector<HTMLButtonElement>('[role="switch"]')!
    click(toggle)
    expect(s.ws.value.enabled).toBe(false)
    expect(toggle.getAttribute("aria-checked")).toBe("false")
    click(toggle)
    expect(s.ws.value.enabled).toBe(true)
  })

  it("resets workspace data after confirmation and shows a toast", async () => {
    const s = setup({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
        assignSession(data, "sidecar\0a", "f1")
        togglePin(data, "sidecar\0a")
      },
    })
    click(button(s.container, "settings.reset"))
    await flush()
    expect(s.confirm).toHaveBeenCalledWith(expect.objectContaining({ danger: true }))
    expect(s.ws.value.folders).toEqual([])
    expect(s.ws.value.pins).toEqual([])
    expect(s.ws.value.assignment).toEqual({})
    expect(s.ws.value.nativePinsImported).toBe(true)
    expect(s.ctx.toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.resetDone" }))
  })

  it("keeps data when reset confirmation is declined", async () => {
    const s = setup({
      seed: (data) => {
        addFolder(data, "Reports", "f1")
      },
    })
    s.confirm.mockResolvedValueOnce(false)
    click(button(s.container, "settings.reset"))
    await flush()
    expect(s.ws.value.folders.map((f) => f.id)).toEqual(["f1"])
    expect(s.ctx.toast.show).not.toHaveBeenCalled()
  })

  it("re-imports native pins after they were already migrated", async () => {
    const s = setup({
      seed: (data) => {
        data.nativePinsImported = true
        data.pins.push("sidecar\0mine")
      },
      read: vi.fn(async () => ["sidecar\0mine", "sidecar\0native"]),
    })
    click(button(s.container, "settings.reimport"))
    await flush()
    expect(s.ws.value.pins).toEqual(["sidecar\0mine", "sidecar\0native"])
    expect(s.ctx.toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.pinsReimported" }))
  })

  it("reports when re-import found nothing new", async () => {
    const s = setup({
      seed: (data) => {
        data.nativePinsImported = true
      },
      read: vi.fn(async () => []),
    })
    click(button(s.container, "settings.reimport"))
    await flush()
    expect(s.ws.value.pins).toEqual([])
    expect(s.ctx.toast.show).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.pinsNone" }))
  })

  it("shows an error toast when reading native pins fails", async () => {
    const s = setup({
      read: vi.fn(async () => {
        throw new Error("no main")
      }),
    })
    click(button(s.container, "settings.reimport"))
    await flush()
    expect(s.ctx.toast.show).toHaveBeenCalledWith(
      expect.objectContaining({ title: "toast.importFailed", variant: "error" }),
    )
  })

  it("follows reactive adapter status", () => {
    const status = vi.fn(() => "active" as WorkspaceStatus)
    const [signal, setSignal] = createSignal<WorkspaceStatus>("active")
    const s = setup({ status: () => signal() })
    expect(s.container.textContent).toContain("settings.status.active")
    setSignal("unavailable")
    expect(s.container.textContent).toContain("settings.status.unavailable")
  })
})
