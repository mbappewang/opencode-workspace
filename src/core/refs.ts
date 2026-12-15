export function makeRef(serverId: string, sessionId: string): string {
  return `${serverId}\0${sessionId}`
}

export function parseRef(ref: string): { serverId: string; sessionId: string } | undefined {
  const index = ref.indexOf("\0")
  if (index <= 0 || index === ref.length - 1) return undefined
  return { serverId: ref.slice(0, index), sessionId: ref.slice(index + 1) }
}
