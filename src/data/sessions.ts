import { createEffect, createMemo, createRoot, createSignal, onCleanup } from "solid-js"
import { makeRef } from "../core/refs"
import type { SessionItem } from "../core/types"
import type { SidebarCtx } from "../definition"
import { mergeById, mergeSessions, nextLimit, type RawSession } from "./pool"

export interface SessionsSource {
  sessions(): readonly SessionItem[]
  loading(): boolean
  limit(): number
  hasMore(): boolean
  loadMore(): void
  setQuery(query: string): void
  refresh(): void
  createdRefs(): readonly string[]
  dispose(): void
}

const REFRESH_EVENT_TYPES = [
  "session.created",
  "session.renamed",
  "session.archived",
  "session.unarchived",
  "session.deleted",
  "session.moved",
] as const

const CREATED_HISTORY = 50

interface Listed {
  items: SessionItem[]
  more: boolean
}

export function createSessionsSource(ctx: SidebarCtx, options?: { pageSize?: number }): SessionsSource {
  const pageSize = options?.pageSize ?? 50

  return createRoot((disposeRoot) => {
    const [limit, setLimit] = createSignal(pageSize)
    const [query, setQuerySignal] = createSignal("")
    const [tick, setTick] = createSignal(0)
    const [pages, setPages] = createSignal<Record<string, SessionItem[]>>({})
    const [searchExtra, setSearchExtra] = createSignal<SessionItem[]>([])
    const [loading, setLoading] = createSignal(true)
    const [hasMore, setHasMore] = createSignal(false)
    const [createdRefs, setCreatedRefs] = createSignal<string[]>([])

    let disposed = false
    let baseEpoch = 0
    let searchEpoch = 0
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    let initialized = false
    const serverSubs = new Map<string, { data: unknown; cleanups: (() => void)[] }>()
    const serverState = new Map<string, { data: unknown; connected: boolean }>()

    function rememberCreated(ref: string) {
      setCreatedRefs((previous) => {
        if (previous.includes(ref)) return previous
        const next = [...previous, ref]
        return next.length > CREATED_HISTORY ? next.slice(next.length - CREATED_HISTORY) : next
      })
    }

    function unsubscribe(serverId: string) {
      const sub = serverSubs.get(serverId)
      if (!sub) return
      for (const cleanup of sub.cleanups) {
        try {
          cleanup()
        } catch {
          // ignore cleanup failures from a dead connection
        }
      }
      serverSubs.delete(serverId)
    }

    function subscribe(serverId: string, server: NonNullable<ReturnType<SidebarCtx["servers"]["get"]>>) {
      const existing = serverSubs.get(serverId)
      if (existing && existing.data === server.data) return
      unsubscribe(serverId)
      const cleanups: (() => void)[] = []
      for (const type of REFRESH_EVENT_TYPES) {
        try {
          if (type === "session.created") {
            cleanups.push(
              server.data.on(type, (event: unknown) => {
                const sessionId = (event as { data?: { sessionID?: unknown } } | null)?.data?.sessionID
                if (typeof sessionId === "string" && sessionId.length > 0) rememberCreated(makeRef(serverId, sessionId))
                scheduleRefresh()
              }),
            )
          } else {
            cleanups.push(server.data.on(type, () => scheduleRefresh()))
          }
        } catch {
          // Event type unavailable on this server version.
        }
      }
      serverSubs.set(serverId, { data: server.data, cleanups })
    }

    async function listServer(serverId: string, limitValue: number, search: string | undefined): Promise<Listed | undefined> {
      const server = ctx.servers.get(serverId)
      if (!server) return undefined
      try {
        const response = await server.client.session.list({
          limit: limitValue,
          order: "desc",
          parentID: null,
          archived: false,
          ...(search ? { search } : {}),
        })
        const raw = response.data as unknown as RawSession[]
        const items = mergeSessions([[serverId, raw]])
        const cursorNext = (response as { cursor?: { next?: unknown } }).cursor?.next
        const more = Boolean(cursorNext) || raw.length >= limitValue
        return { items, more }
      } catch {
        return undefined
      }
    }

    async function fetchBase() {
      const epoch = ++baseEpoch
      const limitValue = limit()
      const ids = [...ctx.servers.list()]
      if (ids.length === 0) {
        if (epoch === baseEpoch) {
          setPages({})
          setHasMore(false)
          setLoading(false)
        }
        return
      }
      setLoading(true)
      const results = await Promise.all(ids.map(async (id) => [id, await listServer(id, limitValue, undefined)] as const))
      if (disposed || epoch !== baseEpoch) return
      const previous = pages()
      const next: Record<string, SessionItem[]> = {}
      let more = false
      for (const [id, listed] of results) {
        if (listed) {
          next[id] = listed.items
          if (listed.more) more = true
        } else if (previous[id]) {
          // Keep the last-known-good sessions of a server that failed transiently.
          next[id] = previous[id]!
        }
      }
      setPages(next)
      setHasMore(more)
      setLoading(false)
    }

    async function fetchSearch(q: string, limitValue: number, ids: readonly string[]) {
      const epoch = ++searchEpoch
      const results = await Promise.all(ids.map(async (id) => [id, await listServer(id, limitValue, q)] as const))
      if (disposed || epoch !== searchEpoch) return
      const successes = results.filter((entry): entry is readonly [string, Listed] => entry[1] !== undefined)
      if (successes.length === 0 && ids.length > 0) return
      setSearchExtra(mergeById([], successes.flatMap(([, listed]) => listed.items)))
    }

    function scheduleRefresh() {
      if (disposed) return
      if (refreshTimer) clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => {
        refreshTimer = undefined
        if (!disposed) setTick((value) => value + 1)
      }, 150)
    }

    // Server registry: subscribe to events, rebuild when a server's data object is replaced, refetch on reconnect.
    createEffect(() => {
      const ids = [...ctx.servers.list()]
      let changed = false
      for (const id of Array.from(serverSubs.keys())) {
        if (!ids.includes(id)) {
          unsubscribe(id)
          serverState.delete(id)
          changed = true
        }
      }
      for (const id of ids) {
        const server = ctx.servers.get(id)
        const data = server?.data
        const connected = server?.connected ?? false
        if (data) void data
        const previous = serverState.get(id)
        if (!previous) {
          serverState.set(id, { data, connected })
          if (server) subscribe(id, server)
          continue
        }
        if (previous.data !== data) {
          unsubscribe(id)
          if (server) subscribe(id, server)
          previous.data = data
          if (initialized) changed = true
        }
        if (previous.connected !== connected) {
          previous.connected = connected
          if (connected && initialized) changed = true
        }
      }
      if (!initialized) {
        initialized = true
        return
      }
      if (changed) setTick((value) => value + 1)
    })

    createEffect(() => {
      tick()
      limit()
      ctx.servers.list()
      void fetchBase()
    })

    createEffect(() => {
      const q = query().trim()
      tick()
      const limitValue = limit()
      const ids = [...ctx.servers.list()]
      if (!q) {
        searchEpoch++
        setSearchExtra([])
        return
      }
      const timer = setTimeout(() => void fetchSearch(q, limitValue, ids), 200)
      onCleanup(() => clearTimeout(timer))
    })

    const base = createMemo(() => mergeById(Object.values(pages()).flat(), []))
    const sessions = createMemo(() => mergeById(base(), searchExtra()))

    return {
      sessions,
      loading,
      limit,
      hasMore,
      createdRefs,
      loadMore() {
        setLimit((value) => nextLimit(value, pageSize))
      },
      setQuery: setQuerySignal,
      refresh() {
        setTick((value) => value + 1)
      },
      dispose() {
        disposed = true
        if (refreshTimer) clearTimeout(refreshTimer)
        for (const id of Array.from(serverSubs.keys())) unsubscribe(id)
        disposeRoot()
      },
    }
  })
}
