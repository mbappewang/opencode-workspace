import { Schema } from "effect"
import type { WorkspaceData } from "./core/types"

export const WorkspaceSchema = Schema.Struct({
  version: Schema.Number,
  enabled: Schema.Boolean,
  folders: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      name: Schema.String,
      collapsed: Schema.Boolean,
    }),
  ),
  assignment: Schema.Record(Schema.String, Schema.String),
  pins: Schema.Array(Schema.String),
  pinsCollapsed: Schema.Boolean,
  nativePinsImported: Schema.Boolean,
})

export interface WorkspaceStore {
  readonly value: WorkspaceData
  update(mutate: (draft: WorkspaceData) => void): void
}
