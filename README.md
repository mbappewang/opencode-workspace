# opencode-workspace

**Project folders for chats in the OpenCode Desktop sidebar.** A Psychoscript GUI plugin for **OpenCode Desktop 2.6.4+ (Rune, plugin contract 1.22)** that turns the left navigation sidebar into a project workspace: group chats into project folders, keep the remaining chats in a collapsible **Ungrouped** group, start new chats inside a project, reorder folders, and move the current chat into a project. While the plugin is active it hides the native session rows, so the **Projects** section takes the place of OpenCode's native recent list.

![Projects section in the sidebar](docs/screenshots/sidebar-projects.png)

> **Version 0.3** hides the native session rows with `Sessions.SetOwner({ hideFromList: true })` (OpenCode Desktop 2.6.4, contract 1.22) and adds the **Ungrouped** chat group. See [Upgrading from 0.2](#upgrading-from-02) and [Compatibility and limitations](#compatibility-and-limitations).

## Features

- **Projects section** in the left sidebar, now the primary chat list: project folders on top, followed by an **Ungrouped** group with every chat that is not in a project (most recently updated first).
- **Create, rename, delete** projects with OpenCode's native prompt and confirm dialogs. Deleting a project keeps its chats and returns them to the ungrouped list.
- **Collapse / expand** projects and the **Ungrouped** group; drag project rows to reorder them, or use **Move up** / **Move down** in the project `…` menu.
- **New chat in a project** — `+` on a project opens a new draft using the project's folder; the session you submit from that draft is assigned to the project automatically (within 60 seconds). Assignment is tied to the draft tab, so background sessions created by other plugins are ignored.
- **Group existing chats** — drag a chat row onto a project (or back onto **Ungrouped** to remove it from a project), use the chat `…` menu → **Move to project** / **Remove from project** / **New project…**, use the project `…` menu → **Add chat to project…**, or run **Workspace: Move current chat to project…** from the command palette or the sidebar-header button.
- **Chat rows** open the session in the normal tab, highlight the active session and show a dot while a chat is busy. The row `…` menu can open, move, regroup or remove the chat.
- **Native recent rows hidden** — while the plugin is active, every chat is owned with `hideFromList: true`, so OpenCode's native session list empties out and the Projects section is the only chat list.
- **Settings › Workspace**: project and grouped-chat counts, usage hint, and **Reset workspace data**.
- **Bilingual UI**: English and Simplified Chinese, following the app language.

## Requirements

- **OpenCode Desktop 2.6.4 or newer** (Rune, plugin contract 1.22). Not compatible with the 2.5.x Electron desktop, OpenCode Desktop 2.6.3 (contract 1.21 lacks `Sessions.SetOwner`), or the TUI.
- No build step for installation: the app loads `gui/plugin.toml` and `gui/*.js` directly.
- Node.js 20+ is only needed to run this repository's tests.

## Installation

1. Clone the repository (the example uses OpenCode's local-plugins folder):

   ```bash
   mkdir -p ~/.config/opencode/local-plugins
   git clone https://github.com/mbappewang/opencode-workspace.git \
     ~/.config/opencode/local-plugins/opencode-workspace
   ```

   No build step is needed.

2. Register the directory in your **global** OpenCode config (`~/.config/opencode/opencode.jsonc`). The entry must be a directory path (absolute, or relative to the config file):

   ```jsonc
   {
     "$schema": "https://opencode.ai/config.json",
     "plugins": [
       "/absolute/path/to/opencode-workspace"
     ]
   }
   ```

3. Verify and enable:

   ```bash
   opencode plugin list
   # should include: opencode-workspace   local   /absolute/path/to/opencode-workspace
   ```

   OpenCode Desktop loads the GUI half from the package's `./gui-experimental` export (`./gui/plugin.toml`). Because this is a local plugin, the app asks you to enable it once; **Workspace** requests no privileged capabilities. Approve the prompt and the **Projects** section appears in the sidebar. If the app was already running when you added the plugin, restart OpenCode Desktop (or run `opencode service restart`) so the plugin manifest is re-read, then approve the prompt. Editing files in `gui/` changes the plugin's file hash, so the app asks again after edits.

### Updating

```bash
cd ~/.config/opencode/local-plugins/opencode-workspace
git pull
```

### Uninstalling

Remove the entry from `plugins` in `~/.config/opencode/opencode.jsonc` (or switch the plugin off in **Settings › Extensions › Plugins**).

## Usage

The plugin contributes one slot (`sidebar.section`) and one compact header action (`sidebar.header`). OpenCode's native sidebar actions (New session, Home, Search sessions, Automations) stay as they are; the native session rows are hidden while the plugin is active.

### Projects and Ungrouped

- Click **`+`** in the **Projects** header to create a project. Enter a name in the native prompt; empty names are ignored.
- Each project row has a chevron to collapse/expand, a folder icon, its name, the number of chats inside, and, on hover/focus, `+` and `…` buttons:
  - **`+`** starts a new chat in this project.
  - **`…`** opens **New chat in project**, **Rename project**, **Add chat to project…**, **Move up**, **Move down**, and **Delete project**.
- Drag one project row onto another to reorder it.
- The **Projects** header `+` is always available, even with no projects yet.
- **Ungrouped** lists every root chat that is not assigned to an existing project, most recently updated first. Its chevron collapses/expands the group; its count shows how many chats it holds. Drop a chat row from a project onto **Ungrouped** to remove it from that project. The group is hidden when every chat is in a project.

### Grouping chats

- **Drag and drop**: drag a chat row onto a project row to move it there, drag it onto **Ungrouped** to remove it from its project, or drag a project row onto another project to reorder projects.
- **Chat menu**: `…` on a chat row → **Open chat**, **Move to project** (submenu with the other projects), **New project…**, and **Remove from project** (only when the chat is in a project).
- **Add existing chats**: project `…` → **Add chat to project…** lists unassigned root chats (most recently updated first) in a searchable native picker.
- **Current chat**: click the folder-arrow button in the sidebar header, or run **Workspace: Move current chat to project…** from the command palette. With no projects yet it offers to create one first; otherwise pick a project or **No project**.

### New chat in a project

Click `+` on a project row (or project `…` → **New chat in project**). The plugin opens a new session draft in that project's remembered folder and server. The remembered location comes from the project's most recently used chat, or from the chat currently on screen; if neither is known, add or open a chat in that folder first, then try again.

When you send the first message, the draft becomes a session; the plugin watches the shell tab opened for that draft and assigns the resulting session to the project automatically (within 60 seconds), then shows a confirmation toast. Background sessions created by other plugins are never picked up.

### Settings › Workspace

![Workspace settings](docs/screenshots/settings.png)

- **Projects** — number of projects and grouped chats.
- **How grouping works** — quick reminder of the entry points above.
- **Reset workspace data** — after a native confirmation, removes all projects and grouped-chat assignments. Your chats stay in the sidebar.

## Data and privacy

- All workspace data lives in this plugin's own OpenCode store, declared under `[[stores]]` as `workspace`:

  ```json
  {
    "version": 1,
    "folders": [{ "id": "uuid", "name": "Reports", "collapsed": false, "serverId": "local", "directory": "/path/to/project" }],
    "assignment": { "<serverId>\n<sessionId>": "<folderId>" },
    "ungroupedCollapsed": false
  }
  ```

- The plugin reads chats through the host's `Sessions` service and opens them through `Tabs`. It makes **no network requests**, collects **no telemetry**, and never modifies OpenCode's database, chats or stored session metadata. Project assignments are local to this plugin.
- To hide the native recent/pinned/tab rows, the plugin calls `Sessions.SetOwner(sessionId, { hideFromList: true })` for each known chat. That ownership is kept by the app **per window in memory only**; the app reaps it automatically when the plugin stops, reloads or is disabled, so the native lists come back intact.
- Resetting or removing the plugin leaves your chats untouched.

## Upgrading from 0.2

- Version 0.3 requires **OpenCode Desktop 2.6.4+** and targets plugin contract **1.22**, so it can call `Sessions.SetOwner`. On 2.6.3 the plugin manifest is not loaded.
- While the plugin is active, chats are hidden from OpenCode's native recent list, native pinned area and native tab lists; the **Projects** section (with **Ungrouped**) becomes the chat list. Disabling the plugin restores the native lists.
- Stored workspace data is compatible: existing projects and assignments are kept; the new `ungroupedCollapsed` flag defaults to `false`.
- After updating, restart OpenCode Desktop if the old manifest is cached, then re-approve the trust prompt (the plugin files changed).

## Upgrading from 0.1

- OpenCode Desktop 2.6 replaced the Electron/Solid GUI plugin SDK (`.cjs` bundles built with `@opencode/plugin/gui`) with the Rune/Psychoscript plugin format (`plugin.toml` + CommonJS `init.js`, declarative `ui.*` nodes). DOM access and replacing the native sidebar are no longer available; plugins extend the native sidebar through `sidebar.section` and `sidebar.header` slots.
- Workspace data from 0.1 (folders and assignments in the old Electron plugin store) is **not migrated**. Search stays native; 0.3 hides the native session rows while active and lists every chat under **Projects** and **Ungrouped**. Recreate your projects in the new **Projects** section.

## Compatibility and limitations

- Built against OpenCode Desktop 2.6.4 (plugin contract 1.22). The host's 1.x contract is additive, but future Desktop releases may still change UI behavior.
- **Native "Recent" area is only approximately replaced.** OpenCode 2.6.4 has no plugin API to remove or replace the native sidebar section. Hiding every session row via `Sessions.SetOwner` empties the native list, but the native **"No sessions yet"** placeholder and the native **Recent/Sessions** header row (with its options button) still remain below the **Projects** section; plugins cannot remove them. Unsent native drafts, if any, can also still appear in the native list.
- **Native pinned and tab lists**: `hideFromList` hides the owned chats from the native pinned area and native tab lists too while the plugin is active (open tabs still work). Disable the plugin to get the native lists back.
- **New chat in a project** needs a known working directory for the draft; the plugin learns one from assigned chats or the current chat.
- The plugin's own chat list scrolls inside a bounded area (about 420 px tall) in the sidebar.
- Not included: a custom search (native Search sessions still works), cross-device sync, a TUI version, or per-project colors/icons.

## Development

```bash
pnpm test        # 18 node:test tests: model rules, locales, manifest, static GUI checks
pnpm typecheck   # server stub
```

```text
src/index.ts            server stub (declares the plugin id)
gui/plugin.toml         Psychoscript manifest: id, contract 1.22, [[stores]] workspace
gui/init.js             window half: sidebar slots, native-row ownership, dialogs, menus, drag & drop, commands, settings page
gui/workspace.js        pure workspace data model (folders, ungrouped, assignments, locations, pending checks)
gui/locales/en.json     English copy
gui/locales/zh.json     Simplified Chinese copy
gui/icons/*.svg         plugin icons (currentColor SVG)
tests/                  Node tests for the model, catalogs and manifest/static GUI checks
```

Quick preview without enabling the plugin in your main app (uses a built-in fixture scene and does not touch your data):

```bash
/Applications/OpenCode.app/Contents/MacOS/OpenCode \
  --plugin-dir "$PWD/gui" \
  --scene layout-side-tabs \
  --snap /tmp/workspace.png --whole-window --size 1400x900 --at 2
```

`--plugin-index --plugin-dir <folder>` prints the plugin's load state and registered contributions.

## License

[MIT](LICENSE)
