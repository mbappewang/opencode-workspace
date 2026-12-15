import { BUCKET_ORDER, bucketOf, type TimeBucket } from "./time"
import type { SessionItem, WorkspaceData } from "./types"

export interface FolderView {
  id: string
  name: string
  collapsed: boolean
  sessions: readonly SessionItem[]
}

export interface RecentGroup {
  bucket: TimeBucket
  sessions: readonly SessionItem[]
}

export interface SidebarModel {
  folders: readonly FolderView[]
  pinned: readonly SessionItem[]
  recents: readonly RecentGroup[]
  hiddenCount: number
  totalSessions: number
  searchActive: boolean
}

function compareSessions(a: SessionItem, b: SessionItem): number {
  if (a.updated !== b.updated) return b.updated - a.updated
  return a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0
}

export function buildSidebarModel(input: {
  data: WorkspaceData
  sessions: readonly SessionItem[]
  query?: string
  visibleRecentLimit?: number
  now?: number
}): SidebarModel {
  const { data, sessions } = input
  const now = input.now ?? Date.now()
  const query = (input.query ?? "").trim().toLowerCase()
  const searchActive = query.length > 0

  const byRef = new Map<string, SessionItem>()
  for (const session of sessions) byRef.set(session.ref, session)
  const sorted = [...sessions].sort(compareSessions)

  const folderById = new Map(data.folders.map((folder) => [folder.id, folder]))
  const folderMatches = (ref: string): boolean => {
    if (!searchActive) return false
    const folderId = data.assignment[ref]
    if (!folderId) return false
    const folder = folderById.get(folderId)
    return !!folder && folder.name.toLowerCase().includes(query)
  }
  const matches = (session: SessionItem): boolean => {
    if (!searchActive) return true
    return session.title.toLowerCase().includes(query) || folderMatches(session.ref)
  }

  const pinnedRefSet = new Set(data.pins)
  const pinned: SessionItem[] = []
  for (const ref of data.pins) {
    const session = byRef.get(ref)
    if (session && matches(session)) pinned.push(session)
  }

  const folders: FolderView[] = []
  for (const folder of data.folders) {
    const folderSessions = sorted.filter(
      (session) =>
        !pinnedRefSet.has(session.ref) &&
        data.assignment[session.ref] === folder.id &&
        (!searchActive || matches(session)),
    )
    if (searchActive && folderSessions.length === 0) continue
    folders.push({ id: folder.id, name: folder.name, collapsed: folder.collapsed, sessions: folderSessions })
  }

  const recent: SessionItem[] = sorted.filter((session) => {
    if (pinnedRefSet.has(session.ref)) return false
    const folderId = data.assignment[session.ref]
    if (folderId && folderById.has(folderId)) return false
    return matches(session)
  })

  const limit = input.visibleRecentLimit
  const shown = limit === undefined ? recent : recent.slice(0, Math.max(0, limit))
  const hiddenCount = recent.length - shown.length

  const recents: RecentGroup[] = []
  for (const bucket of BUCKET_ORDER) {
    const bucketSessions = shown.filter((session) => bucketOf(session.updated, now) === bucket)
    if (bucketSessions.length > 0) recents.push({ bucket, sessions: bucketSessions })
  }

  return {
    folders,
    pinned,
    recents,
    hiddenCount,
    totalSessions: sessions.length,
    searchActive,
  }
}

export function findNewSession(previous: ReadonlySet<string>, current: readonly SessionItem[]): SessionItem | undefined {
  return [...current].sort(compareSessions).find((session) => !previous.has(session.ref))
}
