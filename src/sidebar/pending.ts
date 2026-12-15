import type { SessionItem } from "../core/types"

export interface PendingMatch {
  folderId: string
  ref: string
}

export interface PendingAssign {
  arm(folderId: string, snapshot: ReadonlySet<string>): void
  resolve(current: readonly SessionItem[], createdRefs?: ReadonlySet<string>): PendingMatch | undefined
  clear(): void
}

// Sessions created just before arming (draft -> first message latency) are still accepted.
const CLOCK_SKEW_MS = 5_000

function compareSessions(a: SessionItem, b: SessionItem): number {
  if (a.updated !== b.updated) return b.updated - a.updated
  return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0
}

export function createPendingAssign(ttlMs: number, now: () => number): PendingAssign {
  let armed: { folderId: string; snapshot: ReadonlySet<string>; at: number } | undefined

  const clear = () => {
    armed = undefined
  }

  return {
    arm(folderId, snapshot) {
      armed = { folderId, snapshot: new Set(snapshot), at: now() }
    },
    resolve(current, createdRefs) {
      if (!armed) return undefined
      const state = armed
      if (now() - state.at > ttlMs) {
        armed = undefined
        return undefined
      }
      const fresh = current.filter((item) => !state.snapshot.has(item.ref)).sort(compareSessions)
      const confirmed = createdRefs ? fresh.find((item) => createdRefs.has(item.ref)) : undefined
      const byTime = fresh.find((item) => item.created >= state.at - CLOCK_SKEW_MS)
      const found = confirmed ?? byTime
      if (!found) return undefined
      armed = undefined
      return { folderId: state.folderId, ref: found.ref }
    },
    clear,
  }
}
