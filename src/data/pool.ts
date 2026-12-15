import { makeRef } from "../core/refs"
import type { SessionItem } from "../core/types"

export interface RawSession {
  id: string
  parentID?: string | null
  title?: string | null
  time: { created: number; updated: number; archived?: number | null }
  location?: { directory?: string } | null
}

export function isRootSession(session: RawSession): boolean {
  return !session.parentID
}

export function toSessionItem(serverId: string, session: RawSession): SessionItem {
  return {
    ref: makeRef(serverId, session.id),
    serverId,
    sessionId: session.id,
    title: session.title ?? "",
    updated: session.time.updated,
    created: session.time.created,
    directory: session.location?.directory ?? "",
  }
}

function compareSessions(a: SessionItem, b: SessionItem): number {
  if (a.updated !== b.updated) return b.updated - a.updated
  return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0
}

export function mergeSessions(groups: readonly (readonly [string, readonly RawSession[]])[]): SessionItem[] {
  const map = new Map<string, SessionItem>()
  for (const [serverId, sessions] of groups) {
    for (const session of sessions) {
      if (!isRootSession(session)) continue
      if (session.time.archived) continue
      const item = toSessionItem(serverId, session)
      if (!map.has(item.ref)) map.set(item.ref, item)
    }
  }
  return [...map.values()].sort(compareSessions)
}

export function mergeById(items: readonly SessionItem[], extra: readonly SessionItem[]): SessionItem[] {
  const map = new Map<string, SessionItem>()
  for (const item of items) map.set(item.ref, item)
  for (const item of extra) map.set(item.ref, item)
  return [...map.values()].sort(compareSessions)
}

export function nextLimit(limit: number, pageSize: number): number {
  return limit + pageSize
}
