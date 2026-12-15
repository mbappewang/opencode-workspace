import { Ipc } from "@opencode/plugin/gui"
import { Schema } from "effect"

export const NativePins = Ipc.define({
  id: "opencode-workspace.native-pins",
  methods: {
    read: { output: Schema.Array(Schema.String) },
  },
})
