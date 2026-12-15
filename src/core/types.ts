export interface Folder {
  id: string
  name: string
  collapsed: boolean
}

export interface WorkspaceData {
  version: number
  enabled: boolean
  folders: Folder[]
  assignment: Record<string, string>
  pins: string[]
  pinsCollapsed: boolean
  nativePinsImported: boolean
}

export interface SessionItem {
  ref: string
  serverId: string
  sessionId: string
  title: string
  updated: number
  created: number
  directory: string
}
