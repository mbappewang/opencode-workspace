import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { createInitialWorkspace } from "./core/workspace"
import { WorkspaceSchema } from "./store"

const decode = Schema.decodeUnknownSync(WorkspaceSchema)
const encode = Schema.encodeSync(WorkspaceSchema)

describe("WorkspaceSchema", () => {
  it("roundtrips the initial workspace", () => {
    const initial = createInitialWorkspace()
    expect(decode(encode(initial))).toEqual(initial)
  })

  it("decodes persisted folders, assignments and pins", () => {
    const data = {
      version: 1,
      enabled: false,
      folders: [{ id: "f1", name: "Reports", collapsed: true }],
      assignment: { "sidecar\0ses_1": "f1" },
      pins: ["sidecar\0ses_2"],
      pinsCollapsed: true,
      nativePinsImported: true,
    }
    expect(decode(encode(data))).toEqual(data)
  })

  it("rejects a payload without the required fields", () => {
    expect(() => decode({ version: 1 })).toThrow()
  })
})
