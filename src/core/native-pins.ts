import type { WorkspaceData } from "./types"

export function parseNativePins(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return []
    const pins = (parsed as { pins?: unknown }).pins
    if (!Array.isArray(pins)) return []
    return pins.filter((pin): pin is string => typeof pin === "string" && pin.length > 0)
  } catch {
    return []
  }
}

export function importNativePins(
  draft: WorkspaceData,
  pins: readonly string[],
  options?: { force?: boolean },
): number {
  if (draft.nativePinsImported && !options?.force) return 0
  let added = 0
  for (const pin of pins) {
    if (typeof pin !== "string" || pin.length === 0) continue
    if (draft.pins.includes(pin)) continue
    draft.pins.push(pin)
    added++
  }
  draft.nativePinsImported = true
  return added
}
