import { describe, expect, it } from "vitest"
import { buildSidebarModel, findNewSession } from "./model"
import { bucketOf } from "./time"
import type { SessionItem } from "./types"
import { addFolder, assignSession, createInitialWorkspace, togglePin } from "./workspace"

function item(serverId: string, sessionId: string, title: string, updated: number): SessionItem {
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

describe("bucketOf", () => {
  const now = new Date(2026, 11, 16, 12, 0, 0).getTime()
  const at = (month: number, day: number, hour: number) => new Date(2026, month, day, hour, 0, 0).getTime()

  it("classifies timestamps into local calendar buckets", () => {
    expect(bucketOf(at(11, 16, 9), now)).toBe("today")
    expect(bucketOf(at(11, 15, 23), now)).toBe("yesterday")
    expect(bucketOf(at(11, 11, 10), now)).toBe("week")
    expect(bucketOf(at(10, 26, 10), now)).toBe("month")
    expect(bucketOf(at(10, 1, 10), now)).toBe("older")
  })

  it("treats future timestamps as today", () => {
    expect(bucketOf(now + 60_000, now)).toBe("today")
  })
})

describe("buildSidebarModel", () => {
  const now = new Date(2026, 11, 16, 12, 0, 0).getTime()
  const hour = 3600_000
  const a = item("sidecar", "a", "Alpha report", now - 1 * hour)
  const b = item("sidecar", "b", "Beta 报表", now - 2 * hour)
  const c = item("sidecar", "c", "Gamma notes", now - 26 * hour)
  const d = item("sidecar", "d", "Delta design", now - 3 * 24 * hour)
  const sessions = [d, b, a, c]

  function data() {
    const w = createInitialWorkspace()
    addFolder(w, "Reports", "f1")
    addFolder(w, "Empty", "f2")
    addFolder(w, "Design", "f3")
    assignSession(w, a.ref, "f1")
    assignSession(w, b.ref, "f1")
    assignSession(w, c.ref, "f3")
    return w
  }

  it("groups by folders in order, sorts sessions by updated desc and buckets the rest", () => {
    const w = data()
    // dangle assignment to a ghost folder: behaves as unassigned
    w.assignment[d.ref] = "ghost"
    const model = buildSidebarModel({ data: w, sessions, now })
    expect(model.folders.map((f) => [f.id, f.sessions.map((s) => s.sessionId)])).toEqual([
      ["f1", ["a", "b"]],
      ["f2", []],
      ["f3", ["c"]],
    ])
    expect(model.recents).toEqual([{ bucket: "week", sessions: [d] }])
    expect(model.hiddenCount).toBe(0)
    expect(model.searchActive).toBe(false)
  })

  it("shows pinned sessions only in pinned order and excludes them from folders and recents", () => {
    const w = data()
    togglePin(w, d.ref)
    togglePin(w, a.ref)
    // pins are prepended: [a, d]
    const model = buildSidebarModel({ data: w, sessions, now })
    expect(model.pinned.map((s) => s.sessionId)).toEqual(["a", "d"])
    expect(model.folders[0]!.sessions.map((s) => s.sessionId)).toEqual(["b"])
    expect(model.recents).toEqual([])
  })

  it("truncates recents to visibleRecentLimit and counts hidden ones", () => {
    const w = createInitialWorkspace()
    const model = buildSidebarModel({ data: w, sessions, visibleRecentLimit: 2, now })
    expect(model.recents.flatMap((g) => g.sessions).map((s) => s.sessionId)).toEqual(["a", "b"])
    expect(model.hiddenCount).toBe(2)
  })

  it("filters by title case-insensitively, trims the query and matches Unicode", () => {
    const w = data()
    const model = buildSidebarModel({ data: w, sessions, query: "  ALPHA ", now })
    expect(model.searchActive).toBe(true)
    expect(model.folders.map((f) => [f.id, f.sessions.map((s) => s.sessionId)])).toEqual([["f1", ["a"]]])
    expect(model.recents).toEqual([])

    const unicode = buildSidebarModel({ data: data(), sessions, query: "报表", now })
    expect(unicode.folders.map((f) => [f.id, f.sessions.map((s) => s.sessionId)])).toEqual([["f1", ["b"]]])
  })

  it("shows all sessions of a folder when the query matches the folder name", () => {
    const w = data()
    const model = buildSidebarModel({ data: w, sessions, query: "reports", now })
    expect(model.folders.map((f) => [f.id, f.sessions.map((s) => s.sessionId)])).toEqual([["f1", ["a", "b"]]])
  })

  it("filters pinned items by title during search", () => {
    const w = data()
    togglePin(w, d.ref)
    togglePin(w, a.ref)
    const model = buildSidebarModel({ data: w, sessions, query: "delta", now })
    expect(model.pinned.map((s) => s.sessionId)).toEqual(["d"])
    expect(model.folders).toEqual([])
  })
})

describe("findNewSession", () => {
  const now = 1000
  const a = item("sidecar", "a", "A", now - 10)
  const b = item("sidecar", "b", "B", now)

  it("returns the newest-updated session whose ref was not in the snapshot", () => {
    expect(findNewSession(new Set([a.ref]), [a, b])?.ref).toBe(b.ref)
  })

  it("returns undefined when nothing new exists", () => {
    expect(findNewSession(new Set([a.ref, b.ref]), [a, b])).toBeUndefined()
  })
})
