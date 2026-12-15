import { describe, expect, it, vi } from "vitest"
import type { SessionItem, WorkspaceData } from "../core/types"
import { addFolder, assignSession, createInitialWorkspace, togglePin } from "../core/workspace"
import type { SidebarCtx } from "../definition"
import type { SessionsSource } from "../data/sessions"
import type { WorkspaceStore } from "../store"
import { createActions } from "./actions"
import type { PendingAssign } from "./pending"

const ITEM: SessionItem = {
  ref: "sidecar\0ses_1",
  serverId: "sidecar",
  sessionId: "ses_1",
  title: "Original title",
  updated: 1000,
  created: 900,
  directory: "/work",
}

function setup(initial?: (data: WorkspaceData) => void) {
  const data = createInitialWorkspace()
  initial?.(data)
  const select = vi.fn()
  const prompt = vi.fn()
  const confirm = vi.fn()
  const update = vi.fn(async () => {})
  const remove = vi.fn(async () => {})
  const run = vi.fn()
  const refresh = vi.fn()
  const arm = vi.fn()
  const clear = vi.fn()
  const toast = vi.fn()
  let serverAvailable = true
  const ctx = {
    t: (key: string) => key,
    commands: { run },
    dialogs: { select, prompt, confirm },
    toast: { show: toast },
    servers: {
      list: () => ["sidecar"],
      get: (id: string) =>
        id === "sidecar" && serverAvailable
          ? { client: { session: { update, remove } }, data: { session: { status: () => "idle" } } }
          : undefined,
    },
  } as unknown as SidebarCtx
  const ws: WorkspaceStore = {
    get value() {
      return data
    },
    update(mutate) {
      mutate(data)
    },
  }
  const sessions = {
    sessions: () => [ITEM],
    loading: () => false,
    limit: () => 50,
    hasMore: () => false,
    loadMore: vi.fn(),
    setQuery: vi.fn(),
    refresh,
    createdRefs: () => [],
    dispose: vi.fn(),
  } satisfies SessionsSource
  const pending: PendingAssign = { arm, resolve: vi.fn(), clear }
  const actions = createActions(ctx, ws, sessions, pending)
  return {
    actions,
    data,
    select,
    prompt,
    confirm,
    update,
    remove,
    run,
    refresh,
    arm,
    clear,
    toast,
    setServerAvailable(value: boolean) {
      serverAvailable = value
    },
  }
}

describe("newChat", () => {
  it("runs the native new-session command without pending assignment for global chats", () => {
    const s = setup()
    s.actions.newChat()
    expect(s.run).toHaveBeenCalledWith("tab.new")
    expect(s.arm).not.toHaveBeenCalled()
    expect(s.clear).toHaveBeenCalled()
  })

  it("arms pending assignment with the current session snapshot for folder chats", () => {
    const s = setup()
    s.actions.newChat("f1")
    expect(s.run).toHaveBeenCalledWith("tab.new")
    expect(s.arm).toHaveBeenCalledWith("f1", new Set([ITEM.ref]))
  })
})

describe("sessionMenu", () => {
  it("does nothing when the action dialog is dismissed", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce(undefined)
    await s.actions.sessionMenu(ITEM)
    expect(s.update).not.toHaveBeenCalled()
    expect(s.remove).not.toHaveBeenCalled()
    expect(s.refresh).not.toHaveBeenCalled()
  })

  it("toggles the pin on and off", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("pin")
    await s.actions.sessionMenu(ITEM)
    expect(s.data.pins).toEqual([ITEM.ref])
    s.select.mockResolvedValueOnce("pin")
    await s.actions.sessionMenu(ITEM)
    expect(s.data.pins).toEqual([])
  })

  it("renames a session with a trimmed title", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("rename")
    s.prompt.mockResolvedValueOnce("  New title  ")
    await s.actions.sessionMenu(ITEM)
    expect(s.update).toHaveBeenCalledWith({ sessionID: "ses_1", title: "New title" })
    expect(s.refresh).toHaveBeenCalled()
  })

  it("does not rename when the prompt is cancelled or blank", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("rename")
    s.prompt.mockResolvedValueOnce("   ")
    await s.actions.sessionMenu(ITEM)
    expect(s.update).not.toHaveBeenCalled()
  })

  it("moves a session into a folder and back out", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
    })
    s.select.mockResolvedValueOnce("move").mockResolvedValueOnce("f1")
    await s.actions.sessionMenu(ITEM)
    expect(s.data.assignment).toEqual({ [ITEM.ref]: "f1" })
    s.select.mockResolvedValueOnce("move").mockResolvedValueOnce("")
    await s.actions.sessionMenu(ITEM)
    expect(s.data.assignment).toEqual({})
  })

  it("leaves the assignment unchanged when the folder picker is cancelled", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
    })
    s.select.mockResolvedValueOnce("move").mockResolvedValueOnce(undefined)
    await s.actions.sessionMenu(ITEM)
    expect(s.data.assignment).toEqual({ [ITEM.ref]: "f1" })
  })

  it("archives a confirmed session and clears its pin and assignment", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
      togglePin(data, ITEM.ref)
    })
    s.select.mockResolvedValueOnce("archive")
    s.confirm.mockResolvedValueOnce(true)
    await s.actions.sessionMenu(ITEM)
    expect(s.update).toHaveBeenCalledWith({ sessionID: "ses_1", archived: true })
    expect(s.data.pins).toEqual([])
    expect(s.data.assignment).toEqual({})
    expect(s.refresh).toHaveBeenCalled()
  })

  it("does not archive when confirmation is declined", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("archive")
    s.confirm.mockResolvedValueOnce(false)
    await s.actions.sessionMenu(ITEM)
    expect(s.update).not.toHaveBeenCalled()
  })

  it("deletes a confirmed session and clears its pin and assignment", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
      togglePin(data, ITEM.ref)
    })
    s.select.mockResolvedValueOnce("delete")
    s.confirm.mockResolvedValueOnce(true)
    await s.actions.sessionMenu(ITEM)
    expect(s.remove).toHaveBeenCalledWith({ sessionID: "ses_1" })
    expect(s.data.pins).toEqual([])
    expect(s.data.assignment).toEqual({})
    expect(s.refresh).toHaveBeenCalled()
  })

  it("does not delete when confirmation is declined", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("delete")
    s.confirm.mockResolvedValueOnce(false)
    await s.actions.sessionMenu(ITEM)
    expect(s.remove).not.toHaveBeenCalled()
  })

  it("shows an error toast and still refreshes when rename fails", async () => {
    const s = setup()
    s.select.mockResolvedValueOnce("rename")
    s.prompt.mockResolvedValueOnce("New title")
    s.update.mockRejectedValueOnce(new Error("boom"))
    await expect(s.actions.sessionMenu(ITEM)).resolves.toBeUndefined()
    expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.actionFailed", variant: "error" }))
    expect(s.refresh).toHaveBeenCalled()
  })

  it("shows an error toast when the session's server is unavailable", async () => {
    const s = setup()
    s.setServerAvailable(false)
    s.select.mockResolvedValueOnce("rename")
    s.prompt.mockResolvedValueOnce("New title")
    await s.actions.sessionMenu(ITEM)
    expect(s.update).not.toHaveBeenCalled()
    expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.actionFailed", variant: "error" }))
  })

  it("keeps pins and assignments when archiving fails", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
      togglePin(data, ITEM.ref)
    })
    s.select.mockResolvedValueOnce("archive")
    s.confirm.mockResolvedValueOnce(true)
    s.update.mockRejectedValueOnce(new Error("boom"))
    await s.actions.sessionMenu(ITEM)
    expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.actionFailed", variant: "error" }))
    expect(s.data.pins).toEqual([ITEM.ref])
    expect(s.data.assignment).toEqual({ [ITEM.ref]: "f1" })
    expect(s.refresh).toHaveBeenCalled()
  })

  it("keeps pins and assignments when deleting fails", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
      togglePin(data, ITEM.ref)
    })
    s.select.mockResolvedValueOnce("delete")
    s.confirm.mockResolvedValueOnce(true)
    s.remove.mockRejectedValueOnce(new Error("boom"))
    await s.actions.sessionMenu(ITEM)
    expect(s.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "toast.actionFailed", variant: "error" }))
    expect(s.data.pins).toEqual([ITEM.ref])
    expect(s.data.assignment).toEqual({ [ITEM.ref]: "f1" })
  })
})

describe("folders", () => {
  it("creates a folder from a trimmed prompt and ignores cancelled prompts", async () => {
    const s = setup()
    s.prompt.mockResolvedValueOnce(undefined)
    await s.actions.createFolder()
    expect(s.data.folders).toEqual([])
    s.prompt.mockResolvedValueOnce("  Reports  ")
    await s.actions.createFolder()
    expect(s.data.folders.map((f) => f.name)).toEqual(["Reports"])
  })

  it("renames a folder", async () => {
    const s = setup((data) => {
      addFolder(data, "Old", "f1")
    })
    s.select.mockResolvedValueOnce("rename")
    s.prompt.mockResolvedValueOnce("New")
    await s.actions.folderMenu(s.data.folders[0]!)
    expect(s.data.folders[0]!.name).toBe("New")
  })

  it("moves a folder up and down", async () => {
    const s = setup((data) => {
      addFolder(data, "A", "a")
      addFolder(data, "B", "b")
      addFolder(data, "C", "c")
    })
    s.select.mockResolvedValueOnce("up")
    await s.actions.folderMenu(s.data.folders[1]!)
    expect(s.data.folders.map((f) => f.id)).toEqual(["b", "a", "c"])
    s.select.mockResolvedValueOnce("down")
    await s.actions.folderMenu(s.data.folders[0]!)
    expect(s.data.folders.map((f) => f.id)).toEqual(["a", "b", "c"])
  })

  it("deletes a folder after confirmation and clears its assignments", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
      assignSession(data, ITEM.ref, "f1")
    })
    s.select.mockResolvedValueOnce("delete")
    s.confirm.mockResolvedValueOnce(true)
    await s.actions.folderMenu(s.data.folders[0]!)
    expect(s.data.folders).toEqual([])
    expect(s.data.assignment).toEqual({})
  })

  it("does not delete a folder when confirmation is declined", async () => {
    const s = setup((data) => {
      addFolder(data, "Reports", "f1")
    })
    s.select.mockResolvedValueOnce("delete")
    s.confirm.mockResolvedValueOnce(false)
    await s.actions.folderMenu(s.data.folders[0]!)
    expect(s.data.folders).toHaveLength(1)
  })
})
