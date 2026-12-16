import { describe, expect, it } from "vitest"
import type { SessionItem } from "../core/types"
import { createPendingAssign } from "./pending"

function item(sessionId: string, updated: number, created = updated): SessionItem {
  return {
    ref: `sidecar\0${sessionId}`,
    serverId: "sidecar",
    sessionId,
    title: sessionId,
    updated,
    created,
    directory: "/work",
  }
}

const a = item("a", 100)
const b = item("b", 200)

describe("createPendingAssign", () => {
  it("returns the new session ref once and disarms", () => {
    const pending = createPendingAssign(1000, () => 0)
    pending.arm("folder-1", new Set([a.ref]))
    expect(pending.resolve([a, b])).toEqual({ folderId: "folder-1", ref: b.ref })
    expect(pending.resolve([a, b])).toBeUndefined()
  })

  it("stays armed while no new session exists", () => {
    let now = 0
    const pending = createPendingAssign(1000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    expect(pending.resolve([a])).toBeUndefined()
    now = 500
    expect(pending.resolve([a, b])).toEqual({ folderId: "folder-1", ref: b.ref })
  })

  it("expires after the ttl and disarms", () => {
    let now = 0
    const pending = createPendingAssign(1000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    now = 1001
    expect(pending.resolve([a, b])).toBeUndefined()
    expect(pending.resolve([a, b])).toBeUndefined()
  })

  it("clears explicitly and lets a re-arm replace folder and snapshot", () => {
    const pending = createPendingAssign(1000, () => 0)
    pending.arm("folder-1", new Set([a.ref]))
    pending.clear()
    expect(pending.resolve([a, b])).toBeUndefined()
    pending.arm("folder-1", new Set([a.ref]))
    pending.arm("folder-2", new Set([a.ref, b.ref]))
    const c = item("c", 300)
    expect(pending.resolve([a, b, c])).toEqual({ folderId: "folder-2", ref: c.ref })
  })

  it("picks the most recently updated new session when several appear", () => {
    const pending = createPendingAssign(1000, () => 0)
    pending.arm("folder-1", new Set([a.ref]))
    const older = item("new-older", 250)
    const newer = item("new-newer", 300)
    expect(pending.resolve([a, b, older, newer])).toEqual({ folderId: "folder-1", ref: newer.ref })
  })

  it("ignores existing sessions loaded after arming and waits for a genuinely new one", () => {
    const now = 1_700_000_000_000
    const pending = createPendingAssign(60_000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    // An old session arriving later (next page, search hit, another server) looks "new" by ref but was created long ago.
    const loadedLater = item("old-existing", now + 4000, now - 60_000)
    expect(pending.resolve([a, loadedLater])).toBeUndefined()
    const created = item("fresh", now + 1600, now + 1500)
    expect(pending.resolve([a, loadedLater, created])).toEqual({ folderId: "folder-1", ref: created.ref })
  })

  it("accepts a session confirmed by the session.created event even when clocks disagree", () => {
    let now = 100_000
    const pending = createPendingAssign(60_000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    const skewed = item("skewed", 900, 10)
    expect(pending.resolve([a, skewed])).toBeUndefined()
    expect(pending.resolve([a, skewed], new Set([skewed.ref]))).toEqual({ folderId: "folder-1", ref: skewed.ref })
  })

  it("ignores transient background sessions that are not open in a shell tab", () => {
    const now = 1_700_000_000_000
    const pending = createPendingAssign(60_000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    // A plugin-created background session is fresh and even has a newer `updated`, but never becomes a shell tab.
    const capture = item("capture", now + 5000, now + 1000)
    const real = item("real", now + 1000, now + 1000)
    const created = new Set([capture.ref, real.ref])
    expect(pending.resolve([a, capture], created, new Set([real.ref]))).toBeUndefined()
    expect(pending.resolve([a, capture, real], created, new Set([real.ref]))).toEqual({
      folderId: "folder-1",
      ref: real.ref,
    })
  })

  it("ignores an old session opened as a tab after arming", () => {
    const now = 1_700_000_000_000
    const pending = createPendingAssign(60_000, () => now)
    pending.arm("folder-1", new Set([a.ref]))
    const old = item("old", now + 5000, now - 60_000)
    expect(pending.resolve([a, old], undefined, new Set([old.ref]))).toBeUndefined()
  })
})
