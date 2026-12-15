import type { Folder, SessionItem } from "../core/types"
import {
  addFolder,
  assignSession,
  deleteFolder,
  moveFolder,
  removeSessionRef,
  renameFolder,
  togglePin,
} from "../core/workspace"
import type { SidebarCtx } from "../definition"
import type { SessionsSource } from "../data/sessions"
import type { WorkspaceStore } from "../store"
import type { PendingAssign } from "./pending"

export interface SidebarActions {
  newChat(folderId?: string): void
  createFolder(): Promise<void>
  folderMenu(folder: Folder): Promise<void>
  sessionMenu(item: SessionItem): Promise<void>
}

export function createActions(
  ctx: SidebarCtx,
  ws: WorkspaceStore,
  sessions: SessionsSource,
  pending: PendingAssign,
): SidebarActions {
  const t = (key: string) => ctx.t(key)

  const notifyFailure = (error?: unknown) => {
    ctx.toast.show({
      title: t("toast.actionFailed"),
      ...(error instanceof Error ? { description: error.message } : {}),
      variant: "error",
    })
  }

  const newChat = (folderId?: string) => {
    if (folderId) pending.arm(folderId, new Set(sessions.sessions().map((session) => session.ref)))
    else pending.clear()
    void ctx.commands.run("tab.new")
  }

  const moveSession = async (item: SessionItem) => {
    const current = ws.value.assignment[item.ref] ?? ""
    const value = await ctx.dialogs.select<string>({
      title: t("session.moveTo"),
      current,
      options: [
        { title: t("session.moveNone"), value: "" },
        ...ws.value.folders.map((folder) => ({ title: folder.name, value: folder.id })),
      ],
    })
    if (value === undefined) return
    ws.update((draft) => {
      assignSession(draft, item.ref, value || null)
    })
  }

  const sessionMenu = async (item: SessionItem) => {
    const title = item.title.trim() || t("session.untitled")
    const pinned = ws.value.pins.includes(item.ref)
    const action = await ctx.dialogs.select<string>({
      title,
      options: [
        { title: t("session.rename"), value: "rename" },
        { title: pinned ? t("session.unpin") : t("session.pin"), value: "pin" },
        { title: t("session.moveTo"), value: "move" },
        { title: t("session.archive"), value: "archive" },
        { title: t("session.delete"), value: "delete" },
      ],
    })
    if (!action) return

    if (action === "pin") {
      ws.update((draft) => {
        togglePin(draft, item.ref)
      })
      return
    }
    if (action === "move") {
      await moveSession(item)
      return
    }

    const server = ctx.servers.get(item.serverId)
    if (!server) {
      notifyFailure()
      return
    }

    if (action === "rename") {
      const next = await ctx.dialogs.prompt({ title: t("session.rename.title"), value: item.title })
      const clean = next?.trim()
      if (!clean) return
      try {
        await server.client.session.update({ sessionID: item.sessionId, title: clean })
      } catch (error) {
        notifyFailure(error)
      } finally {
        sessions.refresh()
      }
      return
    }
    if (action === "archive") {
      const ok = await ctx.dialogs.confirm({
        title: t("session.archive.confirm"),
        description: title,
        confirm: t("session.archive"),
      })
      if (!ok) return
      try {
        await server.client.session.update({ sessionID: item.sessionId, archived: true })
        ws.update((draft) => {
          removeSessionRef(draft, item.ref)
        })
      } catch (error) {
        notifyFailure(error)
      } finally {
        sessions.refresh()
      }
      return
    }
    if (action === "delete") {
      const ok = await ctx.dialogs.confirm({
        title: t("session.delete.confirm"),
        description: title,
        confirm: t("session.delete"),
        danger: true,
      })
      if (!ok) return
      try {
        await server.client.session.remove({ sessionID: item.sessionId })
        ws.update((draft) => {
          removeSessionRef(draft, item.ref)
        })
      } catch (error) {
        notifyFailure(error)
      } finally {
        sessions.refresh()
      }
    }
  }

  const folderMenu = async (folder: Folder) => {
    const action = await ctx.dialogs.select<string>({
      title: folder.name,
      options: [
        { title: t("folder.rename"), value: "rename" },
        { title: t("folder.up"), value: "up" },
        { title: t("folder.down"), value: "down" },
        { title: t("folder.delete"), value: "delete" },
      ],
    })
    if (!action) return

    if (action === "rename") {
      const next = await ctx.dialogs.prompt({ title: t("folder.rename.title"), value: folder.name })
      const clean = next?.trim()
      if (!clean) return
      ws.update((draft) => {
        renameFolder(draft, folder.id, clean)
      })
      return
    }
    if (action === "up" || action === "down") {
      const index = ws.value.folders.findIndex((entry) => entry.id === folder.id)
      if (index < 0) return
      ws.update((draft) => {
        moveFolder(draft, folder.id, index + (action === "up" ? -1 : 1))
      })
      return
    }
    if (action === "delete") {
      const ok = await ctx.dialogs.confirm({
        title: t("folder.delete.confirm"),
        description: folder.name,
        confirm: t("folder.delete"),
        danger: true,
      })
      if (!ok) return
      ws.update((draft) => {
        deleteFolder(draft, folder.id)
      })
    }
  }

  const createFolder = async () => {
    const name = await ctx.dialogs.prompt({
      title: t("folder.new.title"),
      placeholder: t("folder.name.placeholder"),
    })
    const clean = name?.trim()
    if (!clean) return
    ws.update((draft) => {
      addFolder(draft, clean)
    })
  }

  return { newChat, createFolder, folderMenu, sessionMenu }
}
