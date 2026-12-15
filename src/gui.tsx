import { Plugin, SettingsPage, Style } from "@opencode/plugin/gui"
import { definition } from "./definition"
import { main } from "./main"
import { SettingsView } from "./settings/SettingsView"
import { createWorkspaceController } from "./sidebar/controller"
import { SIDEBAR_CSS } from "./sidebar/styles"

export default Plugin.define({
  ...definition,
  setup(ctx) {
    const controller = createWorkspaceController(ctx)
    ctx.add(Style, SIDEBAR_CSS)

    ctx.add(SettingsPage, {
      id: "workspace",
      icon: "sidebar",
      get title() {
        return ctx.t("settings.title")
      },
      get entries() {
        return [
          { id: "enabled", title: ctx.t("settings.enabled"), keywords: "sidebar workspace enable toggle" },
          { id: "status", title: ctx.t("settings.status"), keywords: "status fallback dom" },
          { id: "reimport", title: ctx.t("settings.reimport"), keywords: "pins import native" },
          { id: "reset", title: ctx.t("settings.reset"), keywords: "clear reset data" },
        ]
      },
      render: () => <SettingsView ctx={ctx} ws={controller.store} status={() => controller.status()} />,
    })

    return () => controller.dispose()
  },
  main,
})
