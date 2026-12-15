import { Plugin, Store, type SetupContext } from "@opencode/plugin/gui"
import { createInitialWorkspace } from "./core/workspace"
import { en, zh } from "./i18n"
import { WorkspaceSchema } from "./store"

export const definition = Plugin.define({
  stores: {
    workspace: Store.global(WorkspaceSchema, createInitialWorkspace()),
  },
  i18n: { en, zh },
})

export type SidebarCtx = SetupContext<typeof definition>
