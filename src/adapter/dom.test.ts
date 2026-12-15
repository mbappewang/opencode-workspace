// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest"
import { attachSidebar, LEGACY_ATTR, probe, ROOT_ATTR, TAKEOVER_ATTR } from "./dom"

const FIXTURE = `
<aside id="vertical-tabs-sidebar" data-slot="vertical-tabs-sidebar">
  <div data-slot="vertical-tabs-panel">
    <div data-slot="vertical-tabs-mount">
      <div class="root">
        <div data-slot="sidebar-header"><button data-action="vertical-tabs-home">home</button></div>
        <div data-actions><button data-action="vertical-tabs-search">search</button></div>
        <div data-hint></div>
        <div data-list><div data-slot="sidebar-recent">rows</div></div>
        <div data-slot="vertical-tabs-footer">footer</div>
      </div>
    </div>
  </div>
</aside>`

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const handles: { teardown(): void }[] = []
function attach(node: HTMLElement, onState?: (state: "active" | "unavailable") => void) {
  const handle = attachSidebar(document, node, onState)
  handles.push(handle)
  return handle
}

function setup(html = FIXTURE) {
  document.body.innerHTML = html
  const node = document.createElement("div")
  node.setAttribute(ROOT_ATTR, "")
  return node
}

function parts() {
  return {
    sidebar: document.querySelector<HTMLElement>("#vertical-tabs-sidebar")!,
    mountRoot: document.querySelector<HTMLElement>('[data-slot="vertical-tabs-mount"] > div')!,
    header: document.querySelector<HTMLElement>('[data-slot="sidebar-header"]')!,
    footer: document.querySelector<HTMLElement>('[data-slot="vertical-tabs-footer"]')!,
    actions: document.querySelector<HTMLElement>("[data-actions]")!,
    hint: document.querySelector<HTMLElement>("[data-hint]")!,
    list: document.querySelector<HTMLElement>("[data-list]")!,
  }
}

afterEach(() => {
  while (handles.length > 0) handles.pop()!.teardown()
  document.body.innerHTML = ""
})

describe("probe", () => {
  it("returns undefined when the sidebar is absent", () => {
    document.body.innerHTML = "<div>nothing</div>"
    expect(probe(document)).toBeUndefined()
  })

  it("finds the sidebar, mount root, header and footer", () => {
    document.body.innerHTML = FIXTURE
    const found = probe(document)
    const p = parts()
    expect(found?.sidebar).toBe(p.sidebar)
    expect(found?.mountRoot).toBe(p.mountRoot)
    expect(found?.header).toBe(p.header)
    expect(found?.footer).toBe(p.footer)
  })
})

describe("attachSidebar", () => {
  it("inserts the root before the footer and hides only the native middle blocks", () => {
    const node = setup()
    const handle = attach(node)
    const p = parts()
    expect(handle.state()).toBe("active")
    expect(node.parentElement).toBe(p.mountRoot)
    expect(node.nextElementSibling).toBe(p.footer)
    expect(p.header.hasAttribute(LEGACY_ATTR)).toBe(false)
    expect(p.footer.hasAttribute(LEGACY_ATTR)).toBe(false)
    expect(p.actions.hasAttribute(LEGACY_ATTR)).toBe(true)
    expect(p.hint.hasAttribute(LEGACY_ATTR)).toBe(true)
    expect(p.list.hasAttribute(LEGACY_ATTR)).toBe(true)
    expect(p.sidebar.hasAttribute(TAKEOVER_ATTR)).toBe(true)
    handle.teardown()
  })

  it("does not duplicate the root on repeated syncs", async () => {
    const node = setup()
    const handle = attach(node)
    document.querySelector<HTMLElement>("[data-hint]")!.setAttribute("data-x", "1")
    await flush()
    await flush()
    expect(parts().mountRoot.querySelectorAll(`[${ROOT_ATTR}]`).length).toBe(1)
    expect(node.nextElementSibling).toBe(parts().footer)
    handle.teardown()
  })

  it("re-applies takeover after the app replaces the mount root children", async () => {
    const node = setup()
    const handle = attach(node)
    const root = parts().mountRoot
    root.innerHTML = `
      <div data-slot="sidebar-header" data-fresh="1"></div>
      <div data-actions data-fresh="1"></div>
      <div data-list data-fresh="1"></div>
      <div data-slot="vertical-tabs-footer" data-fresh="1"></div>`
    await flush()
    await flush()
    expect(handle.state()).toBe("active")
    expect(node.parentElement).toBe(root)
    expect(node.nextElementSibling).toBe(root.querySelector('[data-slot="vertical-tabs-footer"]'))
    expect(root.querySelector<HTMLElement>("[data-actions]")!.hasAttribute(LEGACY_ATTR)).toBe(true)
    expect(root.querySelector<HTMLElement>("[data-list]")!.hasAttribute(LEGACY_ATTR)).toBe(true)
    expect(root.querySelector<HTMLElement>('[data-slot="sidebar-header"]')!.hasAttribute(LEGACY_ATTR)).toBe(false)
    expect(root.querySelector<HTMLElement>('[data-slot="vertical-tabs-footer"]')!.hasAttribute(LEGACY_ATTR)).toBe(false)
    handle.teardown()
  })

  it("appends the root when the mount root has no footer", () => {
    const html = `
      <aside id="vertical-tabs-sidebar">
        <div data-slot="vertical-tabs-mount">
          <div class="root">
            <div data-slot="sidebar-header"></div>
            <div data-list></div>
          </div>
        </div>
      </aside>`
    const node = setup(html)
    const handle = attach(node)
    expect(node.parentElement).toBe(parts().mountRoot)
    expect(node.nextElementSibling).toBeNull()
    expect(parts().list.hasAttribute(LEGACY_ATTR)).toBe(true)
    handle.teardown()
  })

  it("reports unavailable and restores native nodes when the sidebar disappears, then re-attaches", async () => {
    const node = setup()
    const handle = attach(node)
    const sidebar = parts().sidebar
    sidebar.remove()
    await flush()
    await flush()
    expect(handle.state()).toBe("unavailable")
    expect(node.parentElement).toBeNull()
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).toBeNull()
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).toBeNull()
    document.body.appendChild(sidebar)
    await flush()
    await flush()
    expect(handle.state()).toBe("active")
    expect(node.parentElement).toBe(parts().mountRoot)
    expect(parts().list.hasAttribute(LEGACY_ATTR)).toBe(true)
    handle.teardown()
  })

  it("teardown removes the root and every attribute, and stops reacting", async () => {
    const node = setup()
    const handle = attach(node)
    handle.teardown()
    expect(node.parentElement).toBeNull()
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).toBeNull()
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).toBeNull()
    parts().mountRoot.innerHTML = `<div data-list></div><div data-slot="vertical-tabs-footer"></div>`
    await flush()
    await flush()
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).toBeNull()
    expect(handle.state()).toBe("unavailable")
  })

  it("reports state changes to the onState callback", async () => {
    const node = setup()
    const seen: string[] = []
    const handle = attach(node, (state) => seen.push(state))
    expect(seen).toEqual(["active"])
    const sidebar = parts().sidebar
    sidebar.remove()
    await flush()
    await flush()
    expect(seen.at(-1)).toBe("unavailable")
    document.body.appendChild(sidebar)
    await flush()
    await flush()
    expect(seen.at(-1)).toBe("active")
    handle.teardown()
    expect(seen.at(-1)).toBe("unavailable")
  })

  it("stays unavailable without touching the DOM when the mount root is missing", async () => {
    document.body.innerHTML = `<aside id="vertical-tabs-sidebar"><div data-slot="vertical-tabs-mount"></div></aside>`
    const node = document.createElement("div")
    const handle = attach(node)
    expect(handle.state()).toBe("unavailable")
    expect(node.parentElement).toBeNull()
    expect(document.querySelector(`[${TAKEOVER_ATTR}]`)).toBeNull()
    const mount = document.querySelector<HTMLElement>('[data-slot="vertical-tabs-mount"]')!
    mount.innerHTML = `<div class="root"><div data-slot="sidebar-header"></div><div data-list></div></div>`
    await flush()
    await flush()
    expect(handle.state()).toBe("active")
    expect(node.parentElement).toBe(parts().mountRoot)
    expect(document.querySelector(`[${LEGACY_ATTR}]`)).not.toBeNull()
    handle.teardown()
  })
})
