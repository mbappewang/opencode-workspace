import { describe, expect, it } from "vitest"
import { isRootSession, mergeById, mergeSessions, nextLimit, toSessionItem, type RawSession } from "./pool"

function raw(id: string, updated: number, extra: Partial<RawSession> = {}): RawSession {
  return { id, title: `Title ${id}`, time: { created: updated - 100, updated }, location: { directory: "/work" }, ...extra }
}

describe("toSessionItem", () => {
  it("maps a raw session into a SessionItem with server-qualified ref", () => {
    const item = toSessionItem("sidecar", raw("ses_1", 5000, { title: "Hello" }))
    expect(item).toEqual({
      ref: "sidecar\0ses_1",
      serverId: "sidecar",
      sessionId: "ses_1",
      title: "Hello",
      updated: 5000,
      created: 4900,
      directory: "/work",
    })
  })

  it("falls back to an empty title and directory when missing", () => {
    const item = toSessionItem("sidecar", { id: "ses_2", time: { created: 1, updated: 2 } })
    expect(item.title).toBe("")
    expect(item.directory).toBe("")
  })
})

describe("isRootSession", () => {
  it("is false for child sessions and true otherwise", () => {
    expect(isRootSession(raw("a", 1))).toBe(true)
    expect(isRootSession(raw("a", 1, { parentID: "parent" }))).toBe(false)
  })
})

describe("mergeSessions", () => {
  it("filters child and archived sessions, dedupes by ref and sorts by updated desc", () => {
    const items = mergeSessions([
      [
        "sidecar",
        [
          raw("a", 100),
          raw("child", 500, { parentID: "a" }),
          raw("archived", 600, { time: { created: 1, updated: 600, archived: 700 } }),
          raw("b", 300),
        ],
      ],
      [
        "sidecar",
        [raw("a", 100), raw("c", 200)],
      ],
    ])
    expect(items.map((item) => item.sessionId)).toEqual(["b", "c", "a"])
    expect(items.map((item) => item.updated)).toEqual([300, 200, 100])
  })

  it("keeps same session ids from different servers as distinct items", () => {
    const items = mergeSessions([
      ["sidecar", [raw("same", 100)]],
      ["http://remote", [raw("same", 200)]],
    ])
    expect(items.map((item) => item.ref)).toEqual(["http://remote\0same", "sidecar\0same"])
  })
})

describe("mergeById", () => {
  it("adds search hits and overrides existing items by ref, sorted by updated desc", () => {
    const base = [toSessionItem("sidecar", raw("a", 100, { title: "Old" }))]
    const merged = mergeById(base, [
      toSessionItem("sidecar", raw("a", 100, { title: "New" })),
      toSessionItem("http://remote", raw("b", 300)),
    ])
    expect(merged.map((item) => item.ref)).toEqual(["http://remote\0b", "sidecar\0a"])
    expect(merged.find((item) => item.ref === "sidecar\0a")?.title).toBe("New")
  })
})

describe("nextLimit", () => {
  it("grows the limit by the page size", () => {
    expect(nextLimit(50, 50)).toBe(100)
    expect(nextLimit(50, 20)).toBe(70)
  })
})
