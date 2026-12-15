import { describe, expect, it } from "vitest"
import { makeRef, parseRef } from "./refs"
import {
  addFolder,
  assignSession,
  createInitialWorkspace,
  deleteFolder,
  moveFolder,
  movePin,
  removeSessionRef,
  renameFolder,
  resetWorkspace,
  setEnabled,
  setFolderCollapsed,
  setPinsCollapsed,
  toggleFolder,
  togglePin,
} from "./workspace"

const A = "sidecar\0ses_a"
const B = "sidecar\0ses_b"
const C = "http://remote\0ses_c"

describe("refs", () => {
  it("roundtrips a session ref through makeRef and parseRef", () => {
    expect(parseRef(makeRef("sidecar", "ses_1"))).toEqual({ serverId: "sidecar", sessionId: "ses_1" })
  })

  it("rejects refs without a separator", () => {
    expect(parseRef("bad")).toBeUndefined()
  })
})

describe("folders", () => {
  it("adds a folder with a trimmed name and returns the given id", () => {
    const d = createInitialWorkspace()
    expect(addFolder(d, "  Reports  ", "f1")).toBe("f1")
    expect(d.folders).toEqual([{ id: "f1", name: "Reports", collapsed: false }])
  })

  it("rejects empty and whitespace-only folder names", () => {
    const d = createInitialWorkspace()
    expect(addFolder(d, "")).toBeUndefined()
    expect(addFolder(d, "   ")).toBeUndefined()
    expect(d.folders).toEqual([])
  })

  it("renames a folder and rejects empty names", () => {
    const d = createInitialWorkspace()
    addFolder(d, "Old", "f1")
    expect(renameFolder(d, "f1", "  New  ")).toBe(true)
    expect(d.folders[0]!.name).toBe("New")
    expect(renameFolder(d, "f1", "   ")).toBe(false)
    expect(renameFolder(d, "nope", "X")).toBe(false)
    expect(d.folders[0]!.name).toBe("New")
  })

  it("deletes a folder and clears only its assignments", () => {
    const d = createInitialWorkspace()
    addFolder(d, "One", "f1")
    addFolder(d, "Two", "f2")
    assignSession(d, A, "f1")
    assignSession(d, B, "f2")
    expect(deleteFolder(d, "f1")).toBe(true)
    expect(d.folders.map((f) => f.id)).toEqual(["f2"])
    expect(d.assignment).toEqual({ [B]: "f2" })
    expect(deleteFolder(d, "f1")).toBe(false)
  })

  it("reorders folders and clamps out-of-range targets", () => {
    const d = createInitialWorkspace()
    addFolder(d, "A", "a")
    addFolder(d, "B", "b")
    addFolder(d, "C", "c")
    expect(moveFolder(d, "b", 0)).toBe(true)
    expect(d.folders.map((f) => f.id)).toEqual(["b", "a", "c"])
    expect(moveFolder(d, "b", 99)).toBe(true)
    expect(d.folders.map((f) => f.id)).toEqual(["a", "c", "b"])
    expect(moveFolder(d, "zzz", 0)).toBe(false)
  })

  it("toggles and sets collapsed state", () => {
    const d = createInitialWorkspace()
    addFolder(d, "A", "a")
    toggleFolder(d, "a")
    expect(d.folders[0]!.collapsed).toBe(true)
    setFolderCollapsed(d, "a", false)
    expect(d.folders[0]!.collapsed).toBe(false)
  })
})

describe("assignment", () => {
  it("assigns a session to a folder and clears with null", () => {
    const d = createInitialWorkspace()
    addFolder(d, "A", "a")
    assignSession(d, A, "a")
    expect(d.assignment).toEqual({ [A]: "a" })
    assignSession(d, A, null)
    expect(d.assignment).toEqual({})
  })

  it("clears assignment when the target folder does not exist", () => {
    const d = createInitialWorkspace()
    addFolder(d, "A", "a")
    assignSession(d, A, "a")
    assignSession(d, A, "ghost")
    expect(d.assignment).toEqual({})
  })
})

describe("pins", () => {
  it("toggles pins: new pins go to the front, existing pins are removed", () => {
    const d = createInitialWorkspace()
    expect(togglePin(d, A)).toBe(true)
    expect(togglePin(d, B)).toBe(true)
    expect(d.pins).toEqual([B, A])
    expect(togglePin(d, A)).toBe(false)
    expect(d.pins).toEqual([B])
  })

  it("reorders pins and clamps targets", () => {
    const d = createInitialWorkspace()
    togglePin(d, A)
    togglePin(d, B)
    togglePin(d, C)
    expect(d.pins).toEqual([C, B, A])
    movePin(d, C, 2)
    expect(d.pins).toEqual([B, A, C])
    movePin(d, B, -5)
    expect(d.pins).toEqual([B, A, C])
    expect(movePin(d, "missing", 0)).toBe(false)
  })

  it("sets pins collapsed state and removes a session ref from pins and assignment", () => {
    const d = createInitialWorkspace()
    addFolder(d, "A", "a")
    togglePin(d, A)
    assignSession(d, A, "a")
    setPinsCollapsed(d, true)
    expect(d.pinsCollapsed).toBe(true)
    removeSessionRef(d, A)
    expect(d.pins).toEqual([])
    expect(d.assignment).toEqual({})
  })
})

describe("lifecycle", () => {
  it("resets workspace data while preserving enabled and marking native pins imported", () => {
    const d = createInitialWorkspace()
    setEnabled(d, false)
    addFolder(d, "A", "a")
    assignSession(d, A, "a")
    togglePin(d, B)
    resetWorkspace(d)
    expect(d.enabled).toBe(false)
    expect(d.folders).toEqual([])
    expect(d.assignment).toEqual({})
    expect(d.pins).toEqual([])
    expect(d.pinsCollapsed).toBe(false)
    expect(d.nativePinsImported).toBe(true)
  })

  it("starts enabled, empty and not yet migrated", () => {
    const d = createInitialWorkspace()
    expect(d).toEqual({
      version: 1,
      enabled: true,
      folders: [],
      assignment: {},
      pins: [],
      pinsCollapsed: false,
      nativePinsImported: false,
    })
  })
})
