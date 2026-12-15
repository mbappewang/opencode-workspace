import { createSignal } from "solid-js"
import { describe, expect, it, vi } from "vitest"
import type { SidebarCtx } from "../definition"
import { createSessionsSource } from "./sessions"

function raw(id: string, updated: number, extra?: Record<string, unknown>) {
  return {
    id,
    parentID: null,
    title: `T ${id}`,
    time: { created: updated - 10, updated },
    location: { directory: "/w" },
    ...extra,
  }
}

type Handler = (event: unknown) => void

function fakeData() {
  const handlers = new Map<string, Set<Handler>>()
  const cleanups = { calls: 0 }
  return {
    cleanups,
    handlers,
    data: {
      on(type: string, handler: Handler) {
        const set = handlers.get(type) ?? new Set<Handler>()
        set.add(handler)
        handlers.set(type, set)
        return () => {
          cleanups.calls++
          set.delete(handler)
        }
      },
      session: { status: () => "idle" },
    },
    emit(type: string, event: unknown) {
      for (const handler of handlers.get(type) ?? []) handler(event)
    },
  }
}

function fakeServer(list: (input: unknown) => Promise<unknown>, options?: { connected?: boolean; data?: object }) {
  const fake = fakeData()
  const data = options?.data ?? fake.data
  return {
    server: {
      id: "",
      connected: options?.connected ?? true,
      client: { session: { list: vi.fn(list) } },
      data,
    },
    fake,
  }
}

function makeCtx(initial: Record<string, ReturnType<typeof fakeServer>["server"]>) {
  const [ids, setIds] = createSignal(Object.keys(initial))
  const servers = new Map(Object.keys(initial).map((id) => [id, createSignal(initial[id]!)]))
  const ctx = {
    t: (key: string) => key,
    servers: {
      list: () => ids(),
      get: (id: string) => servers.get(id)?.[0](),
    },
  } as unknown as SidebarCtx
  return {
    ctx,
    setIds,
    setServer(id: string, server: ReturnType<typeof fakeServer>["server"]) {
      const signal = servers.get(id)
      if (signal) signal[1](() => server)
      else servers.set(id, createSignal(server))
    },
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))
const refs = (source: ReturnType<typeof createSessionsSource>) => source.sessions().map((item) => item.ref)

describe("createSessionsSource", () => {
  it("loads sessions across servers with paging args and exposes hasMore", async () => {
    const a = fakeServer(async () => ({
      data: [raw("a1", 100), raw("a2", 200), raw("child", 300, { parentID: "a1" })],
      cursor: {},
    }))
    const b = fakeServer(async () => ({ data: [raw("b1", 150)], cursor: { next: "cursor-2" } }))
    const { ctx } = makeCtx({ sidecar: a.server, remote: b.server })
    const source = createSessionsSource(ctx)
    await flush()
    expect(refs(source)).toEqual(["sidecar\0a2", "remote\0b1", "sidecar\0a1"])
    expect(source.hasMore()).toBe(true)
    expect(a.server.client.session.list).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 50, order: "desc", parentID: null, archived: false }),
    )
    expect(a.server.client.session.list.mock.calls[0]![0]).not.toHaveProperty("search")
    source.loadMore()
    await flush()
    expect(source.limit()).toBe(100)
    expect(a.server.client.session.list).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 100 }))
    source.dispose()
  })

  it("reports hasMore false when the last page is short and has no next cursor", async () => {
    const a = fakeServer(async () => ({ data: [raw("a1", 100)], cursor: { next: null } }))
    const { ctx } = makeCtx({ sidecar: a.server })
    const source = createSessionsSource(ctx)
    await flush()
    expect(source.hasMore()).toBe(false)
    source.dispose()
  })

  it("keeps last-known-good sessions when a server fetch fails and updates on recovery", async () => {
    const list = vi
      .fn()
      .mockResolvedValueOnce({ data: [raw("b1", 100)], cursor: {} })
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ data: [raw("b2", 200)], cursor: {} })
    const b = fakeServer(list)
    const { ctx } = makeCtx({ sidecar: b.server })
    const source = createSessionsSource(ctx)
    await flush()
    expect(refs(source)).toEqual(["sidecar\0b1"])
    source.refresh()
    await flush()
    await flush()
    expect(refs(source)).toEqual(["sidecar\0b1"])
    source.refresh()
    await flush()
    await flush()
    expect(refs(source)).toEqual(["sidecar\0b2"])
    source.dispose()
  })

  it("re-subscribes and refetches when a server's data object is replaced", async () => {
    const first = fakeServer(async () => ({ data: [raw("old", 100)], cursor: {} }))
    const secondFake = fakeData()
    const list2 = vi.fn(async () => ({ data: [raw("new", 200)], cursor: {} }))
    const second = {
      id: "sidecar",
      connected: true,
      client: { session: { list: list2 } },
      data: secondFake.data,
    }
    const { ctx, setServer } = makeCtx({ sidecar: first.server })
    const source = createSessionsSource(ctx)
    await flush()
    expect(refs(source)).toEqual(["sidecar\0old"])
    const callsBefore = first.server.client.session.list.mock.calls.length
    setServer("sidecar", second)
    await flush()
    await flush()
    expect(first.fake.cleanups.calls).toBeGreaterThan(0)
    expect(secondFake.handlers.get("session.created")?.size ?? 0).toBeGreaterThan(0)
    expect(first.server.client.session.list.mock.calls.length).toBe(callsBefore)
    expect(list2).toHaveBeenCalled()
    expect(refs(source)).toEqual(["sidecar\0new"])
    source.dispose()
  })

  it("refetches when a server becomes connected", async () => {
    const initial = fakeServer(async () => ({ data: [raw("a1", 100)], cursor: {} }), { connected: false })
    const { ctx, setServer } = makeCtx({ sidecar: initial.server })
    const source = createSessionsSource(ctx)
    await flush()
    const calls = initial.server.client.session.list.mock.calls.length
    setServer("sidecar", { ...initial.server, connected: true, data: initial.server.data })
    await flush()
    await flush()
    expect(initial.server.client.session.list.mock.calls.length).toBeGreaterThan(calls)
    source.dispose()
  })

  it("searches current servers and drops hits from removed servers", async () => {
    const a = fakeServer(async (input: any) =>
      input?.search ? { data: [raw("a-hit", 50)], cursor: {} } : { data: [raw("a1", 100)], cursor: {} },
    )
    const b = fakeServer(async (input: any) =>
      input?.search ? { data: [raw("b-hit", 60)], cursor: {} } : { data: [raw("b1", 110)], cursor: {} },
    )
    const { ctx, setIds } = makeCtx({ sidecar: a.server, remote: b.server })
    const source = createSessionsSource(ctx)
    await flush()
    source.setQuery("  x  ")
    await new Promise((resolve) => setTimeout(resolve, 260))
    await flush()
    expect(a.server.client.session.list).toHaveBeenCalledWith(expect.objectContaining({ search: "x" }))
    expect(b.server.client.session.list).toHaveBeenCalledWith(expect.objectContaining({ search: "x" }))
    expect(refs(source)).toContain("sidecar\0a-hit")
    expect(refs(source)).toContain("remote\0b-hit")
    setIds(["sidecar"])
    await new Promise((resolve) => setTimeout(resolve, 260))
    await flush()
    expect(refs(source)).not.toContain("remote\0b-hit")
    expect(refs(source)).not.toContain("remote\0b1")
    expect(refs(source)).toContain("sidecar\0a-hit")
    source.dispose()
  })

  it("records session.created refs from events, bounded to the latest 50", async () => {
    const a = fakeServer(async () => ({ data: [raw("a1", 100)], cursor: {} }))
    const { ctx } = makeCtx({ sidecar: a.server })
    const source = createSessionsSource(ctx)
    await flush()
    a.fake.emit("session.created", { type: "session.created", data: { sessionID: "new-1" } })
    expect(source.createdRefs()).toContain("sidecar\0new-1")
    for (let i = 0; i < 60; i++) a.fake.emit("session.created", { type: "session.created", data: { sessionID: `n${i}` } })
    expect(source.createdRefs().length).toBe(50)
    expect(source.createdRefs()).toContain("sidecar\0n59")
    expect(source.createdRefs()).not.toContain("sidecar\0new-1")
    source.dispose()
  })
})
