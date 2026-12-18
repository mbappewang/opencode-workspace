// Workspace, window half for OpenCode Desktop (Rune / Psychoscript).
// Adds project folders for chats to the native left sidebar, with the remaining chats in an
// "Ungrouped" group, and hides the native session rows (OpenCode 2.6.4 / contract 1.22
// `Sessions.SetOwner({ hideFromList: true })`) so the Projects section takes the place of the
// native recent list. Also adds a "move current chat to project" header button, commands and a
// small settings page. All workspace data lives in this plugin's own `workspace` store.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const ws = require("./workspace");

const DRAG_GROUP = "ow";
const PENDING_TTL_MS = 60000;
const LIST_MAX_HEIGHT = 420;
const PAGE_ID = "workspace";

module.exports = plugin.defineWindow((ctx) => {
  const Sessions = ctx.GetService("Sessions");
  const Servers = ctx.GetService("Servers");
  const Store = ctx.GetService("Store");
  const Tabs = ctx.GetService("Tabs");
  const Dialog = ctx.GetService("Dialog");
  const Menu = ctx.GetService("Menu");
  const Toast = ctx.GetService("Toast");
  const I18n = ctx.GetService("I18n");
  const System = ctx.GetService("System");
  const Layout = ctx.GetService("Layout");

  const data = Store.Value("workspace", ws.defaultData());
  const changed = ctx.CreateSignal();
  const sessionsTick = ctx.CreateSignal();

  let pending = null; // { folderId, draftTabId, snapshot: Set<string>, at: number }
  let pendingTimer = null;
  let disposed = false;
  const ownedSessions = new Set();
  let metaLocale = "";
  let metaContribs = [];

  function t(key, args) {
    return I18n.T(key, args || {});
  }

  function fire() {
    changed.Fire();
  }

  function currentLocale() {
    return I18n.Locale().id + "|" + I18n.Direction();
  }

  function read() {
    return ws.normalize(data.Get());
  }

  function mutate(update) {
    const next = update(read());
    data.Set(next);
    changed.Fire();
  }

  // ---- Native list ownership ----------------------------------------------------------------
  // OpenCode 2.6.4 (contract 1.22) lets a window plugin own sessions and hide their rows from the
  // native sidebar/pinned/tab lists. We own every known session so the native recent list empties
  // and the Projects section below is the only chat list. Ownership is per window and the host
  // reaps it when this plugin unloads or reloads.

  function syncNativeHidden() {
    if (disposed || typeof Sessions.SetOwner !== "function") return;
    let list;
    try {
      list = Sessions.List({ server: "*" });
    } catch (error) {
      return;
    }
    if (!Array.isArray(list)) return;
    for (const session of list) {
      if (!session || !session.id || ownedSessions.has(session.id)) continue;
      ownedSessions.add(session.id);
      try {
        Sessions.SetOwner(session.id, { hideFromList: true });
      } catch (error) {
        ownedSessions.delete(session.id);
      }
    }
  }

  function rootSessions() {
    const list = Sessions.List({ server: "*" });
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const session of list) {
      if (!session || session.parentId) continue;
      out.push(session);
    }
    return out;
  }

  function titleOf(session) {
    const title = session && session.title != null ? String(session.title).trim() : "";
    return title.length > 0 ? title : t("untitled");
  }

  function locOf(session) {
    return { serverId: session.serverId, directory: session.directory };
  }

  function nodeId(session) {
    return String(session.serverId || "").replace(/[^A-Za-z0-9_-]/g, "_") + "-" + session.id;
  }

  function routedKey() {
    const routed = Sessions.Routed();
    return routed ? ws.sessionKey(routed) : "";
  }

  function isRouted(session) {
    const routed = Sessions.Routed();
    return !!routed && routed.id === session.id && routed.serverId === session.serverId;
  }

  function openSession(session) {
    Tabs.Open({ server: session.serverId, sessionId: session.id, focus: true });
  }

  // ---- Pending assignment for "new chat in project" ---------------------------------------

  function clearPending() {
    if (pendingTimer) {
      task.cancel(pendingTimer);
      pendingTimer = null;
    }
    pending = null;
  }

  function finishPending(folderId, session) {
    const key = ws.sessionKey(session);
    const location = session.directory ? locOf(session) : undefined;
    clearPending();
    mutate((current) => ws.assignSession(current, key, folderId, location));
    Toast.Success(t("assignedToast", { title: titleOf(session) }));
  }

  function checkPending() {
    if (!pending || disposed) return;
    const state = pending;
    if (System.Now() - state.at > PENDING_TTL_MS) {
      clearPending();
      return;
    }
    const tabs = Tabs.List();
    let mine = null;
    for (const tab of tabs) {
      if (tab.id === state.draftTabId) mine = tab;
    }
    if (mine) {
      if (mine.kind === "session" && mine.sessionId) {
        const session = sessionForTab(mine);
        if (session) {
          if (!state.snapshot.has(ws.sessionKey(session)) && ws.freshSession(session, state.at)) {
            finishPending(state.folderId, session);
          } else {
            clearPending();
          }
        }
      }
      return;
    }
    // The draft tab is gone. If it was submitted, the active tab is now a new session tab.
    let active = null;
    for (const tab of tabs) {
      if (tab.active && tab.kind === "session" && tab.sessionId) active = tab;
    }
    if (active) {
      const fallback = { id: active.sessionId, serverId: active.server, title: "", directory: active.directory || "" };
      const session = sessionForTab(active) || fallback;
      if (!state.snapshot.has(ws.sessionKey(session)) && ws.freshSession(session, state.at)) {
        finishPending(state.folderId, session);
        return;
      }
    }
    clearPending();
  }

  function sessionForTab(tab) {
    if (!tab || !tab.sessionId) return null;
    const known = Sessions.Get(tab.sessionId, tab.server);
    if (known) return known;
    const routed = Sessions.Routed();
    if (routed && routed.id === tab.sessionId) return routed;
    return null;
  }

  function startNewChatInProject(folderId) {
    const current = read();
    const folder = current.folders.find((entry) => entry.id === folderId);
    if (!folder) return;
    const location = ws.folderDefaultLocation(current, folderId, rootSessions(), Sessions.Routed());
    if (!location || !location.directory) {
      Toast.Error(t("noDirectoryHint"));
      return;
    }
    clearPending();
    const snapshot = new Set();
    for (const session of rootSessions()) snapshot.add(ws.sessionKey(session));
    const tabId = Tabs.Open({ server: location.serverId, directory: location.directory, focus: true });
    if (!tabId) {
      Toast.Error(t("openDraftFailed"));
      return;
    }
    pending = { folderId, draftTabId: tabId, snapshot, at: System.Now() };
    pendingTimer = task.delay(PENDING_TTL_MS / 1000, () => {
      pendingTimer = null;
      if (pending && pending.folderId === folderId) pending = null;
    });
  }

  // ---- Dialogs and menus --------------------------------------------------------------------

  async function createProject() {
    const name = await Dialog.PromptAsync({
      title: t("newProject"),
      placeholder: t("projectNamePlaceholder"),
      confirmLabel: t("create"),
      cancelLabel: t("cancel"),
    });
    if (name == null) return;
    const clean = String(name).trim();
    if (!clean) return;
    const id = System.RandomId();
    mutate((current) => ws.addFolder(current, id, clean));
  }

  async function renameProject(folderId) {
    const current = read();
    const folder = current.folders.find((entry) => entry.id === folderId);
    if (!folder) return;
    const name = await Dialog.PromptAsync({
      title: t("renameProject"),
      initial: folder.name,
      confirmLabel: t("save"),
      cancelLabel: t("cancel"),
    });
    if (name == null) return;
    const clean = String(name).trim();
    if (!clean || clean === folder.name) return;
    mutate((d) => ws.renameFolder(d, folderId, clean));
  }

  async function deleteProject(folderId) {
    const current = read();
    const folder = current.folders.find((entry) => entry.id === folderId);
    if (!folder) return;
    const ok = await Dialog.ConfirmAsync({
      title: t("deleteProjectTitle", { name: folder.name }),
      body: t("deleteProjectBody"),
      confirmLabel: t("delete"),
      cancelLabel: t("cancel"),
      destructive: true,
    });
    if (!ok) return;
    if (pending && pending.folderId === folderId) clearPending();
    mutate((d) => ws.deleteFolder(d, folderId));
  }

  async function addChatToProject(folderId) {
    const current = read();
    const folder = current.folders.find((entry) => entry.id === folderId);
    if (!folder) return;
    const sessions = ws.unassignedSessions(current, rootSessions(), 80);
    if (sessions.length === 0) {
      Toast.Info(t("noChatsToAdd"));
      return;
    }
    const options = [];
    for (const session of sessions) {
      options.push({
        value: ws.sessionKey(session),
        label: titleOf(session),
        ...(session.directory ? { description: session.directory } : {}),
      });
    }
    const picked = await Dialog.SelectAsync({
      title: t("addChatTitle", { name: folder.name }),
      placeholder: t("addChatPlaceholder"),
      options,
    });
    if (!picked) return;
    for (const session of sessions) {
      if (ws.sessionKey(session) === picked) {
        mutate((d) => ws.assignSession(d, picked, folderId, locOf(session)));
        return;
      }
    }
  }

  async function createProjectFor(session) {
    const name = await Dialog.PromptAsync({
      title: t("newProject"),
      placeholder: t("projectNamePlaceholder"),
      confirmLabel: t("create"),
      cancelLabel: t("cancel"),
    });
    if (name == null) return;
    const clean = String(name).trim();
    if (!clean) return;
    const id = System.RandomId();
    const key = ws.sessionKey(session);
    mutate((d) => ws.addFolderForSession(d, id, clean, key, locOf(session)));
    Toast.Success(t("assignedToast", { title: titleOf(session) }));
  }

  async function moveCurrentToProject() {
    const routed = Sessions.Routed();
    if (!routed) {
      Toast.Info(t("noCurrentChat"));
      return;
    }
    const current = read();
    const key = ws.sessionKey(routed);
    if (current.folders.length === 0) {
      await createProjectFor(routed);
      return;
    }
    const assigned = current.assignment[key] || "";
    const options = [{ value: "", label: t("noProject") }];
    for (const folder of current.folders) options.push({ value: folder.id, label: folder.name });
    const picked = await Dialog.SelectAsync({
      title: t("moveCurrentTitle"),
      body: titleOf(routed),
      value: assigned,
      options,
    });
    if (picked == null) return;
    if (picked === assigned) return;
    if (picked === "") {
      mutate((d) => ws.removeSession(d, key));
      return;
    }
    mutate((d) => ws.assignSession(d, key, picked, locOf(routed)));
    Toast.Success(t("assignedToast", { title: titleOf(routed) }));
  }

  async function openFolderMenu(folderId) {
    const current = read();
    const index = current.folders.findIndex((entry) => entry.id === folderId);
    if (index < 0) return;
    const folder = current.folders[index];
    const count = current.folders.length;
    const picked = await Menu.OpenAsync({
      anchorKey: "ow-folder-more-" + folder.id,
      align: "end",
      items: [
        { id: "new-chat", title: t("newChatInProject"), icon: "workspace-plus" },
        { id: "rename", title: t("renameProject") },
        { id: "add-chat", title: t("addChatToProject"), icon: "workspace-folder" },
        { kind: "separator" },
        { id: "move-up", title: t("moveUp"), enabled: index > 0 },
        { id: "move-down", title: t("moveDown"), enabled: index < count - 1 },
        { kind: "separator" },
        { id: "delete", title: t("deleteProject"), danger: true },
      ],
    });
    if (!picked) return;
    if (picked === "new-chat") startNewChatInProject(folder.id);
    else if (picked === "rename") await renameProject(folder.id);
    else if (picked === "add-chat") await addChatToProject(folder.id);
    else if (picked === "move-up") mutate((d) => ws.moveFolder(d, folder.id, -1));
    else if (picked === "move-down") mutate((d) => ws.moveFolder(d, folder.id, 1));
    else if (picked === "delete") await deleteProject(folder.id);
  }

  async function openSessionMenu(session) {
    const key = ws.sessionKey(session);
    const current = read();
    const assigned = current.assignment[key];
    const inProject = !!assigned && current.folders.some((folder) => folder.id === assigned);
    const others = current.folders.filter((folder) => folder.id !== assigned);
    const items = [
      { id: "open", title: t("openChat") },
      { kind: "separator" },
    ];
    if (others.length > 0) {
      items.push({
        id: "move",
        title: t("moveToProject"),
        children: others.map((folder) => ({ id: "to:" + folder.id, title: folder.name })),
      });
    }
    items.push({ id: "new-project", title: t("newProjectEllipsis") });
    if (inProject) {
      items.push({ kind: "separator" });
      items.push({ id: "remove", title: t("removeFromProject") });
    }
    const picked = await Menu.OpenAsync({
      anchorKey: "ow-session-more-" + nodeId(session),
      align: "end",
      items,
    });
    if (!picked) return;
    if (picked === "open") openSession(session);
    else if (picked === "new-project") await createProjectFor(session);
    else if (picked === "remove") mutate((d) => ws.removeSession(d, key));
    else if (picked.indexOf("to:") === 0) {
      const folderId = picked.slice(3);
      mutate((d) => ws.assignSession(d, key, folderId, locOf(session)));
    }
  }

  async function resetWorkspace() {
    const ok = await Dialog.ConfirmAsync({
      title: t("settingsResetTitle"),
      body: t("settingsResetConfirm"),
      confirmLabel: t("settingsResetAction"),
      cancelLabel: t("cancel"),
      destructive: true,
    });
    if (!ok) return;
    clearPending();
    data.Set(ws.defaultData());
    changed.Fire();
    Toast.Success(t("resetDone"));
  }

  // ---- Rendering ----------------------------------------------------------------------------

  function sectionVersion() {
    return [
      changed.Version(),
      sessionsTick.Version(),
      data.Version(),
      currentLocale(),
      routedKey(),
      pending ? pending.folderId : "",
      pending ? pending.draftTabId : "",
    ].join("|");
  }

  function headerVersion() {
    return [changed.Version(), sessionsTick.Version(), data.Version(), currentLocale(), routedKey()].join("|");
  }

  function settingsVersion() {
    return [changed.Version(), data.Version(), currentLocale()].join("|");
  }

  function sessionNode(view, session, indented) {
    const key = ws.sessionKey(session);
    const id = nodeId(session);
    const busy = session.busy === true;
    const mainChildren = [];
    if (busy) {
      mainChildren.push(
        ui.box({ key: "ow-session-busy-" + id, w: 6, h: 6, radius: 3, fill: "status-warning" }),
      );
    }
    mainChildren.push(
      ui.text(titleOf(session), {
        key: "ow-session-title-" + id,
        size: 13,
        color: "text-chrome",
        truncate: true,
        grow: 1,
      }),
    );
    const row = ui.row(
      {
        key: "ow-session-row-" + id,
        w: "full",
        h: 28,
        pl: indented ? 22 : 8,
        pr: 2,
        gap: 4,
        align: "center",
        radius: 6,
        hover: "surface-hover",
        selected: isRouted(session),
        hoverGroup: true,
      },
      [
        ui.row(
          {
            key: "ow-session-main-" + id,
            grow: 1,
            shrink: true,
            minW: 0,
            h: 28,
            gap: 6,
            align: "center",
            focusable: true,
            role: "button",
            label: titleOf(session),
            onPress: view.Handler(() => { openSession(session); }),
          },
          mainChildren,
        ),
        ui.iconButton({
          key: "ow-session-more-" + id,
          icon: "workspace-more",
          label: t("chatActions"),
          help: t("chatActions"),
          variant: "ghost",
          size: "small",
          revealOnHover: true,
          onPress: view.Handler(() => { void openSessionMenu(session); }),
        }),
      ],
    );
    return ui.dragItem(
      {
        key: "ow-session-drag-" + id,
        group: DRAG_GROUP,
        data: "session:" + key,
        label: titleOf(session),
        w: "full",
      },
      [row],
    );
  }

  function handleFolderDrop(targetId, event) {
    const payload = String((event && event.data) || "");
    const placement = (event && event.placement) || "inside";
    if (payload.indexOf("session:") === 0) {
      const key = payload.slice(8);
      let location;
      for (const session of rootSessions()) {
        if (ws.sessionKey(session) === key) {
          location = locOf(session);
          break;
        }
      }
      mutate((current) => ws.assignSession(current, key, targetId, location));
      return;
    }
    if (payload.indexOf("folder:") === 0) {
      const sourceId = payload.slice(7);
      if (sourceId === targetId) return;
      const place = placement === "after" ? "after" : "before";
      mutate((current) => ws.reorderFolder(current, sourceId, targetId, place));
    }
  }

  function folderNode(view, current, folder, roots) {
    const sessions = ws.folderSessions(current, folder.id, roots);
    const row = ui.row(
      {
        key: "ow-folder-row-" + folder.id,
        w: "full",
        h: 28,
        px: 4,
        gap: 2,
        align: "center",
        radius: 6,
        hover: "surface-hover",
        hoverGroup: true,
      },
      [
        ui.iconButton({
          key: "ow-folder-toggle-" + folder.id,
          icon: folder.collapsed ? "workspace-chevron" : "workspace-chevron-down",
          label: folder.collapsed ? t("expandProject") : t("collapseProject"),
          variant: "ghost",
          size: "small",
          onPress: view.Handler(() => {
            mutate((d) => ws.toggleFolder(d, folder.id));
          }),
        }),
        ui.row(
          {
            key: "ow-folder-main-" + folder.id,
            grow: 1,
            shrink: true,
            minW: 0,
            h: 28,
            gap: 6,
            align: "center",
            focusable: true,
            role: "button",
            label: folder.name,
            onPress: view.Handler(() => {
              mutate((d) => ws.toggleFolder(d, folder.id));
            }),
          },
          [
            ui.icon("workspace-folder", { key: "ow-folder-icon-" + folder.id, size: 15, color: "icon-weak" }),
            ui.text(folder.name, {
              key: "ow-folder-name-" + folder.id,
              size: 13,
              weight: "medium",
              color: "text-chrome",
              truncate: true,
              grow: 1,
            }),
            ui.text(String(sessions.length), {
              key: "ow-folder-count-" + folder.id,
              size: 11,
              color: "text-faint",
              tabular: true,
            }),
          ],
        ),
        ui.iconButton({
          key: "ow-folder-new-" + folder.id,
          icon: "workspace-plus",
          label: t("newChatInProject"),
          help: t("newChatInProject"),
          variant: "ghost",
          size: "small",
          revealOnHover: true,
          onPress: view.Handler(() => { startNewChatInProject(folder.id); }),
        }),
        ui.iconButton({
          key: "ow-folder-more-" + folder.id,
          icon: "workspace-more",
          label: t("projectActions"),
          help: t("projectActions"),
          variant: "ghost",
          size: "small",
          revealOnHover: true,
          onPress: view.Handler(() => { void openFolderMenu(folder.id); }),
        }),
      ],
    );

    const body = [ui.dragItem({ key: "ow-folder-drag-" + folder.id, group: DRAG_GROUP, data: "folder:" + folder.id, label: folder.name, w: "full" }, [row])];
    if (!folder.collapsed) {
      for (const session of sessions) body.push(sessionNode(view, session, true));
    }
    return ui.dropZone(
      {
        key: "ow-folder-drop-" + folder.id,
        group: DRAG_GROUP,
        w: "full",
        onDrop: view.Handler((event) => { handleFolderDrop(folder.id, event); }),
      },
      [ui.col({ key: "ow-folder-body-" + folder.id, w: "full", gap: 1 }, body)],
    );
  }

  function handleUngroupedDrop(event) {
    const payload = String((event && event.data) || "");
    if (payload.indexOf("session:") !== 0) return;
    const key = payload.slice(8);
    const current = read();
    if (!current.assignment[key]) return;
    mutate((d) => ws.removeSession(d, key));
  }

  function ungroupedNode(view, current, roots) {
    const sessions = ws.unassignedSessions(current, roots);
    if (sessions.length === 0) return null;
    const collapsed = current.ungroupedCollapsed === true;
    const toggle = () => { mutate((d) => ws.toggleUngrouped(d)); };
    const head = ui.row(
      {
        key: "ow-ungrouped-head",
        w: "full",
        h: 28,
        px: 4,
        gap: 2,
        align: "center",
        radius: 6,
        hover: "surface-hover",
        hoverGroup: true,
      },
      [
        ui.iconButton({
          key: "ow-ungrouped-toggle",
          icon: collapsed ? "workspace-chevron" : "workspace-chevron-down",
          label: collapsed ? t("expandUngrouped") : t("collapseUngrouped"),
          variant: "ghost",
          size: "small",
          onPress: view.Handler(toggle),
        }),
        ui.row(
          {
            key: "ow-ungrouped-main",
            grow: 1,
            shrink: true,
            minW: 0,
            h: 28,
            pr: 6,
            gap: 6,
            align: "center",
            focusable: true,
            role: "button",
            label: t("ungrouped"),
            onPress: view.Handler(toggle),
          },
          [
            ui.text(t("ungrouped"), {
              key: "ow-ungrouped-title",
              size: 12,
              weight: "medium",
              color: "text-muted",
              truncate: true,
              grow: 1,
            }),
            ui.text(String(sessions.length), {
              key: "ow-ungrouped-count",
              size: 11,
              color: "text-faint",
              tabular: true,
            }),
          ],
        ),
      ],
    );
    const body = [head];
    if (!collapsed) {
      for (const session of sessions) body.push(sessionNode(view, session, true));
    }
    return ui.dropZone(
      {
        key: "ow-ungrouped-drop",
        group: DRAG_GROUP,
        w: "full",
        label: t("ungrouped"),
        onDrop: view.Handler((event) => { handleUngroupedDrop(event); }),
      },
      [ui.col({ key: "ow-ungrouped-body", w: "full", gap: 1 }, body)],
    );
  }

  function buildSection(view) {
    const current = read();
    const roots = rootSessions();
    const children = [
      ui.row(
        { key: "ow-section-head", w: "full", h: 28, px: 8, gap: 4, align: "center" },
        [
          ui.text(t("projects"), {
            key: "ow-projects-title",
            size: 11.5,
            weight: "semibold",
            color: "text-muted",
            grow: 1,
          }),
          ui.iconButton({
            key: "ow-new-project",
            icon: "workspace-plus",
            label: t("newProject"),
            help: t("newProject"),
            variant: "ghost",
            size: "small",
            onPress: view.Handler(() => { void createProject(); }),
          }),
        ],
      ),
    ];
    const rows = [];
    for (const folder of current.folders) rows.push(folderNode(view, current, folder, roots));
    const ungrouped = ungroupedNode(view, current, roots);
    if (ungrouped) rows.push(ungrouped);
    if (rows.length > 0) {
      children.push(
        ui.col({ key: "ow-folder-list", w: "full", gap: 2, maxH: LIST_MAX_HEIGHT, scrollY: true }, rows),
      );
    }
    return ui.col({ key: "ow-section", w: "full", gap: 2 }, children);
  }

  function buildSettingsPage(view) {
    const current = read();
    const projects = current.folders.length;
    const chats = Object.keys(current.assignment).length;
    return ui.col({ key: "ow-settings", w: "full", gap: 16 }, [
      ui.settingsList({ key: "ow-settings-list", title: t("settingsSection") }, [
        ui.settingsRow({
          id: "ow-stats",
          title: t("settingsStatsTitle"),
          description: t("settingsStatsDescription", { projects, chats }),
        }),
        ui.settingsRow({
          id: "ow-howto",
          title: t("settingsHowToTitle"),
          description: t("settingsHowToDescription"),
        }),
        ui.settingsRow(
          {
            id: "ow-reset",
            title: t("settingsResetTitle"),
            description: t("settingsResetDescription"),
          },
          ui.button({
            key: "ow-reset-button",
            text: t("settingsResetAction"),
            variant: "danger",
            size: "small",
            disabled: projects === 0 && chats === 0,
            onPress: view.Handler(() => { void resetWorkspace(); }),
          }),
        ),
      ]),
    ]);
  }

  // ---- Registrations ------------------------------------------------------------------------

  function syncMeta() {
    const locale = currentLocale();
    if (locale === metaLocale) return;
    metaLocale = locale;
    for (const contribution of metaContribs) {
      try {
        contribution.Withdraw();
      } catch (error) {
        // already withdrawn
      }
    }
    metaContribs = [];

    metaContribs.push(
      ctx.AddCommand({
        id: "move-to-project",
        title: t("moveCurrent"),
        description: t("moveCurrentDescription"),
        keywords: "workspace project folder move 工作区 项目 移动",
        group: t("commandGroup"),
        section: "session",
        requiresSession: true,
        run: () => { void moveCurrentToProject(); },
      }),
    );
    metaContribs.push(
      ctx.AddCommand({
        id: "new-project",
        title: t("newProjectCommand"),
        description: t("newProjectDescription"),
        keywords: "workspace project folder new 工作区 项目 新建",
        group: t("commandGroup"),
        run: () => { void createProject(); },
      }),
    );
    metaContribs.push(
      ctx.AddSettingsPage({
        id: PAGE_ID,
        icon: "workspace-folder",
        title: t("settingsTitle"),
        description: t("settingsDescription"),
        entries: [
          {
            id: "ow-reset",
            title: t("settingsResetTitle"),
            description: t("settingsResetDescription"),
            keywords: "workspace project reset clear 工作区 项目 清空",
          },
        ],
        render: (view) => view.Memo("ow-settings", settingsVersion(), () => buildSettingsPage(view)),
      }),
    );
  }

  ctx.AddSlot({
    id: "projects",
    at: "sidebar.section",
    render: (view) => view.Memo("ow-projects", sectionVersion(), () => buildSection(view)),
  });

  ctx.AddSlot({
    id: "move-current",
    at: "sidebar.header",
    render: (view) =>
      view.Memo("ow-move-current", headerVersion(), () => {
        if (!Sessions.Routed()) return null;
        return ui.iconButton({
          key: "ow-move-current",
          icon: "workspace-move",
          label: t("moveCurrentHeader"),
          help: t("moveCurrentHeader"),
          variant: "ghost",
          size: "small",
          onPress: view.Handler(() => { void moveCurrentToProject(); }),
        });
      }),
  });

  syncMeta();
  syncNativeHidden();
  task.defer(() => { syncNativeHidden(); });

  Tabs.Changed.Connect(() => {
    syncNativeHidden();
    checkPending();
    sessionsTick.Fire();
  });
  Sessions.RoutedChanged.Connect(() => {
    syncNativeHidden();
    checkPending();
    sessionsTick.Fire();
  });
  Sessions.Changed.Connect(() => {
    syncNativeHidden();
    checkPending();
    sessionsTick.Fire();
  });
  Servers.Changed.Connect(() => {
    syncNativeHidden();
    sessionsTick.Fire();
  });
  I18n.Changed.Connect(() => {
    syncMeta();
    fire();
  });
  ctx.Disposing.Connect(() => {
    disposed = true;
    clearPending();
  });
});
