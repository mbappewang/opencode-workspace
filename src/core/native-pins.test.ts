import { describe, expect, it } from "vitest"
import { importNativePins, parseNativePins } from "./native-pins"
import { createInitialWorkspace } from "./workspace"

describe("parseNativePins", () => {
  it("parses the stored sidebar.recent value into session refs", () => {
    const raw = JSON.stringify({ pins: ["sidecar\0ses_1", "http://x\0ses_2"] })
    expect(parseNativePins(raw)).toEqual(["sidecar\0ses_1", "http://x\0ses_2"])
  })

  it("drops non-string and empty entries", () => {
    const raw = JSON.stringify({ pins: ["ok", 3, null, "", "sidecar\0ses_2"] })
    expect(parseNativePins(raw)).toEqual(["ok", "sidecar\0ses_2"])
  })

  it("returns an empty list for missing or malformed values", () => {
    expect(parseNativePins(null)).toEqual([])
    expect(parseNativePins(undefined)).toEqual([])
    expect(parseNativePins("")).toEqual([])
    expect(parseNativePins("not json")).toEqual([])
    expect(parseNativePins(JSON.stringify({ pins: "x" }))).toEqual([])
  })
})

describe("importNativePins", () => {
  it("adds missing pins in order, marks migration and returns the count", () => {
    const draft = createInitialWorkspace()
    draft.pins.push("sidecar\0mine")
    expect(importNativePins(draft, ["sidecar\0a", "sidecar\0mine", "sidecar\0b"])).toBe(2)
    expect(draft.pins).toEqual(["sidecar\0mine", "sidecar\0a", "sidecar\0b"])
    expect(draft.nativePinsImported).toBe(true)
  })

  it("does nothing on a second call without force", () => {
    const draft = createInitialWorkspace()
    importNativePins(draft, ["sidecar\0a"])
    expect(importNativePins(draft, ["sidecar\0a", "sidecar\0b"])).toBe(0)
    expect(draft.pins).toEqual(["sidecar\0a"])
  })

  it("adds only newly missing pins when forced", () => {
    const draft = createInitialWorkspace()
    importNativePins(draft, ["sidecar\0a"])
    expect(importNativePins(draft, ["sidecar\0a", "sidecar\0b"], { force: true })).toBe(1)
    expect(draft.pins).toEqual(["sidecar\0a", "sidecar\0b"])
  })
})
