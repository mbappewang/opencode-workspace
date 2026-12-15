import { importNativePins } from "../core/native-pins"
import { resetWorkspace, setEnabled } from "../core/workspace"
import type { SidebarCtx } from "../definition"
import { NativePins } from "../ipc"
import type { WorkspaceStatus } from "../sidebar/controller"
import type { WorkspaceStore } from "../store"

export interface SettingsViewProps {
  ctx: SidebarCtx
  ws: WorkspaceStore
  status: () => WorkspaceStatus
}

export function SettingsView(props: SettingsViewProps) {
  const ctx = props.ctx
  const ui = ctx.ui

  const toggleEnabled = (value: boolean) => {
    props.ws.update((draft) => {
      setEnabled(draft, value)
    })
  }

  const reimport = async () => {
    try {
      const pins = await ctx.main(NativePins).read()
      let added = 0
      props.ws.update((draft) => {
        added = importNativePins(draft, pins, { force: true })
      })
      ctx.toast.show({ title: added > 0 ? ctx.t("toast.pinsReimported") : ctx.t("toast.pinsNone") })
    } catch {
      ctx.toast.show({ title: ctx.t("toast.importFailed"), variant: "error" })
    }
  }

  const reset = async () => {
    const ok = await ctx.dialogs.confirm({
      title: ctx.t("settings.reset.confirm.title"),
      description: ctx.t("settings.reset.confirm.description"),
      confirm: ctx.t("settings.reset"),
      danger: true,
    })
    if (!ok) return
    props.ws.update((draft) => {
      resetWorkspace(draft)
    })
    ctx.toast.show({ title: ctx.t("toast.resetDone") })
  }

  return (
    <ui.SettingsLayout title={ctx.t("settings.title")} description={ctx.t("settings.description")}>
      <ui.SettingsSection title={ctx.t("settings.section")}>
        <ui.SettingsRow
          id="enabled"
          title={ctx.t("settings.enabled")}
          description={ctx.t("settings.enabled.description")}
        >
          <ui.Switch label={ctx.t("settings.enabled")} hideLabel checked={props.ws.value.enabled} onChange={toggleEnabled} />
        </ui.SettingsRow>
        <ui.SettingsRow
          id="status"
          title={ctx.t("settings.status")}
          description={ctx.t(`settings.status.${props.status()}`)}
        >
          <span>
            {ctx.app.name} {ctx.app.version}
          </span>
        </ui.SettingsRow>
      </ui.SettingsSection>
      <ui.SettingsSection title={ctx.t("settings.data")}>
        <ui.SettingsRow
          id="reimport"
          title={ctx.t("settings.reimport")}
          description={ctx.t("settings.reimport.description")}
        >
          <ui.Button onClick={() => void reimport()}>{ctx.t("settings.reimport")}</ui.Button>
        </ui.SettingsRow>
        <ui.SettingsRow
          id="reset"
          title={ctx.t("settings.reset")}
          description={ctx.t("settings.reset.description")}
        >
          <ui.Button variant="danger" onClick={() => void reset()}>
            {ctx.t("settings.reset")}
          </ui.Button>
        </ui.SettingsRow>
      </ui.SettingsSection>
    </ui.SettingsLayout>
  )
}
