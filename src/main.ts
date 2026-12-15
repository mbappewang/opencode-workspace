import type { Plugin } from "@opencode/plugin/gui"
import { NativePins } from "./ipc"
import { readNativePinsFromDisk } from "./main/native-pins"

export const main: Plugin.MainSetup = (ctx) => {
  ctx.provide(NativePins, { read: () => readNativePinsFromDisk() })
}
