import { existsSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { app } from "electron"
import { parseNativePins } from "../core/native-pins"

export async function readNativePinsFromDisk(): Promise<string[]> {
  const candidates = [
    ...new Set([
      join(app.getPath("userData"), "drafts.sqlite"),
      join(app.getPath("appData"), "ai.opencode.desktop", "drafts.sqlite"),
    ]),
  ]
  for (const path of candidates) {
    if (!existsSync(path)) continue
    try {
      const db = new DatabaseSync(path, { readOnly: true })
      try {
        const row = db
          .prepare("SELECT value FROM state WHERE name = ? AND key = ?")
          .get("opencode.global.dat", "sidebar.recent") as { value?: string } | undefined
        return parseNativePins(row?.value)
      } finally {
        db.close()
      }
    } catch {
      // Try the next candidate path.
    }
  }
  return []
}
