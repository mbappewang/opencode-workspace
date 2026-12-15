import type { Folder, WorkspaceData } from "./types"

export function createInitialWorkspace(): WorkspaceData {
  return {
    version: 1,
    enabled: true,
    folders: [],
    assignment: {},
    pins: [],
    pinsCollapsed: false,
    nativePinsImported: false,
  }
}

function cleanName(name: string): string | undefined {
  const trimmed = name.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function clamp(index: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, index))
}

export function addFolder(draft: WorkspaceData, name: string, id: string = crypto.randomUUID()): string | undefined {
  const clean = cleanName(name)
  if (!clean) return undefined
  if (draft.folders.some((folder) => folder.id === id)) return undefined
  draft.folders.push({ id, name: clean, collapsed: false })
  return id
}

export function renameFolder(draft: WorkspaceData, id: string, name: string): boolean {
  const folder = draft.folders.find((f) => f.id === id)
  const clean = cleanName(name)
  if (!folder || !clean) return false
  folder.name = clean
  return true
}

export function deleteFolder(draft: WorkspaceData, id: string): boolean {
  const index = draft.folders.findIndex((f) => f.id === id)
  if (index < 0) return false
  draft.folders.splice(index, 1)
  for (const ref of Object.keys(draft.assignment)) {
    if (draft.assignment[ref] === id) delete draft.assignment[ref]
  }
  return true
}

export function moveFolder(draft: WorkspaceData, id: string, toIndex: number): boolean {
  const from = draft.folders.findIndex((f) => f.id === id)
  if (from < 0) return false
  const target = clamp(toIndex, 0, draft.folders.length - 1)
  if (target === from) return true
  const [folder] = draft.folders.splice(from, 1)
  draft.folders.splice(target, 0, folder!)
  return true
}

export function toggleFolder(draft: WorkspaceData, id: string): void {
  const folder = draft.folders.find((f) => f.id === id)
  if (folder) folder.collapsed = !folder.collapsed
}

export function setFolderCollapsed(draft: WorkspaceData, id: string, collapsed: boolean): void {
  const folder = draft.folders.find((f) => f.id === id)
  if (folder) folder.collapsed = collapsed
}

export function assignSession(draft: WorkspaceData, ref: string, folderId: string | null): void {
  if (!folderId || !draft.folders.some((f) => f.id === folderId)) {
    delete draft.assignment[ref]
    return
  }
  draft.assignment[ref] = folderId
}

export function togglePin(draft: WorkspaceData, ref: string): boolean {
  const index = draft.pins.indexOf(ref)
  if (index >= 0) {
    draft.pins.splice(index, 1)
    return false
  }
  draft.pins.unshift(ref)
  return true
}

export function movePin(draft: WorkspaceData, ref: string, toIndex: number): boolean {
  const from = draft.pins.indexOf(ref)
  if (from < 0) return false
  const target = clamp(toIndex, 0, draft.pins.length - 1)
  if (target === from) return true
  const [pin] = draft.pins.splice(from, 1)
  draft.pins.splice(target, 0, pin!)
  return true
}

export function setPinsCollapsed(draft: WorkspaceData, collapsed: boolean): void {
  draft.pinsCollapsed = collapsed
}

export function removeSessionRef(draft: WorkspaceData, ref: string): void {
  delete draft.assignment[ref]
  const index = draft.pins.indexOf(ref)
  if (index >= 0) draft.pins.splice(index, 1)
}

export function resetWorkspace(draft: WorkspaceData): void {
  draft.folders.splice(0, draft.folders.length)
  for (const ref of Object.keys(draft.assignment)) delete draft.assignment[ref]
  draft.pins.splice(0, draft.pins.length)
  draft.pinsCollapsed = false
  draft.nativePinsImported = true
}

export function setEnabled(draft: WorkspaceData, enabled: boolean): void {
  draft.enabled = enabled
}

export type { Folder }
