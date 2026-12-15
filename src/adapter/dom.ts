export const ROOT_ATTR = "data-ow-root"
export const LEGACY_ATTR = "data-ow-legacy"
export const TAKEOVER_ATTR = "data-ow-takeover"

export interface SidebarProbe {
  sidebar: HTMLElement
  mountRoot: HTMLElement
  header: HTMLElement | null
  footer: HTMLElement | null
}

function directChild(parent: HTMLElement, selector: string): HTMLElement | null {
  for (const child of Array.from(parent.children)) {
    if (child instanceof HTMLElement && child.matches(selector)) return child
  }
  return null
}

export function probe(root: ParentNode): SidebarProbe | undefined {
  const sidebar = root.querySelector<HTMLElement>("#vertical-tabs-sidebar")
  if (!sidebar) return undefined
  const mount = sidebar.querySelector<HTMLElement>('[data-slot="vertical-tabs-mount"]')
  const mountRoot = mount?.firstElementChild
  if (!mountRoot || !(mountRoot instanceof HTMLElement)) return undefined
  return {
    sidebar,
    mountRoot,
    header: directChild(mountRoot, '[data-slot="sidebar-header"]'),
    footer: directChild(mountRoot, '[data-slot="vertical-tabs-footer"]'),
  }
}

export function attachSidebar(
  root: ParentNode,
  node: HTMLElement,
  onState?: (state: "active" | "unavailable") => void,
): { state(): "active" | "unavailable"; teardown(): void } {
  let state: "active" | "unavailable" = "unavailable"
  let scheduled = false
  let destroyed = false

  function setState(next: "active" | "unavailable") {
    if (next === state) return
    state = next
    onState?.(next)
  }

  function clear() {
    if (node.parentNode) node.parentNode.removeChild(node)
    for (const element of Array.from(root.querySelectorAll(`[${LEGACY_ATTR}]`))) {
      element.removeAttribute(LEGACY_ATTR)
    }
    for (const element of Array.from(root.querySelectorAll(`[${TAKEOVER_ATTR}]`))) {
      element.removeAttribute(TAKEOVER_ATTR)
    }
  }

  function sync() {
    const found = probe(root)
    if (!found) {
      clear()
      setState("unavailable")
      return
    }
    const { sidebar, mountRoot, header, footer } = found
    for (const child of Array.from(mountRoot.children)) {
      if (child === node || child === header || child === footer) continue
      if (!child.hasAttribute(LEGACY_ATTR)) child.setAttribute(LEGACY_ATTR, "")
    }
    const placed = node.parentNode === mountRoot && (footer ? node.nextElementSibling === footer : node.nextElementSibling === null)
    if (!placed) mountRoot.insertBefore(node, footer ?? null)
    if (!node.hasAttribute(ROOT_ATTR)) node.setAttribute(ROOT_ATTR, "")
    if (!sidebar.hasAttribute(TAKEOVER_ATTR)) sidebar.setAttribute(TAKEOVER_ATTR, "")
    setState("active")
  }

  function schedule() {
    if (scheduled || destroyed) return
    scheduled = true
    queueMicrotask(() => {
      scheduled = false
      if (!destroyed) sync()
    })
  }

  const observer = new MutationObserver(() => schedule())
  observer.observe(root as Node, { childList: true, subtree: true })
  sync()

  return {
    state: () => state,
    teardown() {
      destroyed = true
      observer.disconnect()
      clear()
      setState("unavailable")
    },
  }
}
