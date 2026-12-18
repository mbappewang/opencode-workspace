# opencode-workspace

**Project folders for chats in the OpenCode Desktop sidebar.** A Psychoscript GUI plugin for **OpenCode Desktop 2.6.3 (Rune)** that adds a **Projects** section to the left navigation sidebar: group chats into project folders, start new chats inside a project, reorder folders, and move the current chat into a project. It complements OpenCode's native sidebar (New session, Home, Search sessions, Automations, Pinned, Recents).

![Projects section in the sidebar](docs/screenshots/sidebar-projects.png)

> **Version 0.2** is a rewrite for OpenCode Desktop 2.6's Rune/Psychoscript plugin format (`gui/plugin.toml` + `gui/init.js`). OpenCode Desktop 2.6 no longer loads the old Electron/Solid `.cjs` GUI bundles. See [Upgrading from 0.1](#upgrading-from-01).

## Features

- **Projects section** in the left sidebar, above OpenCode's native pinned and recent chats.
- **Create, rename, delete** projects with OpenCode's native prompt and confirm dialogs. Deleting a project keeps its chats and returns them to the ungrouped list.
- **Collapse / expand** projects; drag project rows to reorder them, or use **Move up** / **Move down** in the project `…` menu.
- **New chat in a project** — `+` on a project opens a new draft using the project's folder; the session you submit from that draft is assigned to the project automatically (within 60 seconds). Assignment is tied to the draft tab, so background sessions created by other plugins are ignored.
- **Group existing chats** — drag a chat row onto a project, use the chat `…` menu → **Move to project**, use the project `…` menu → **Add chat to project…**, or run **Workspace: Move current chat to project…** from the command palette or the sidebar-header button.
- **Chat rows** inside a project open the session in the normal tab, highlight the active session and show a dot while a chat is busy. The row `…` menu can open, move or remove the chat.
- **Settings › Workspace**: project and grouped-chat counts, usage hint, and **Reset workspace data**.
- **Bilingual UI**: English and Simplified Chinese, following the app language.

## Requirements

- **OpenCode Desktop 2.6.3** (Rune). Not compatible with the 2.5.x Electron desktop or the TUI.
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

The plugin contributes one slot (`sidebar.section`) and one compact header action (`sidebar.header`). OpenCode's native sidebar actions and session list stay as they are.

### Projects

- Click **`+`** in the **Projects** header to create a project. Enter a name in the native prompt; empty names are ignored.
- Each project row has a chevron to collapse/expand, a folder icon, its name, the number of chats inside, and, on hover/focus, `+` and `…` buttons:
  - **`+`** starts a new chat in this project.
  - **`…`** opens **New chat in project**, **Rename project**, **Add chat to project…**, **Move up**, **Move down**, and **Delete project**.
- Drag one project row onto another to reorder it.
- The **Projects** header `+` is always available, even with no projects yet.

### Grouping chats

- **Drag and drop**: drag a chat row (inside a project) onto another project row to move it there. Drag a project row onto another project to reorder projects.
- **Chat menu**: `…` on a chat row → **Open chat**, **Move to project** (submenu with the other projects), **Remove from project**.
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
    "assignment": { "<serverId>\n<sessionId>": "<folderId>" }
  }
  ```

- The plugin reads chats through the host's `Sessions` service and opens them through `Tabs`. It makes **no network requests**, collects **no telemetry**, and never modifies OpenCode's database or session metadata. Project assignments are local to this plugin.
- Resetting or removing the plugin leaves your chats untouched.

## Upgrading from 0.1

- OpenCode Desktop 2.6 replaced the Electron/Solid GUI plugin SDK (`.cjs` bundles built with `@opencode/plugin/gui`) with the Rune/Psychoscript plugin format (`plugin.toml` + CommonJS `init.js`, declarative `ui.*` nodes). DOM access and replacing the native sidebar are no longer available; plugins extend the native sidebar through `sidebar.section` and `sidebar.header` slots.
- Workspace data from 0.1 (folders and assignments in the old Electron plugin store) is **not migrated**. Native pinned chats, recents and search are now built into OpenCode Desktop itself, so the plugin focuses on **Projects**. Recreate your projects in the new **Projects** section.

## Compatibility and limitations

- Built against OpenCode Desktop 2.6.3 (plugin contract 1.20). The host's 1.x contract is additive, but future Desktop releases may still change UI behavior.
- OpenCode's native **Pinned** and **Recents** lists still show every chat, including chats grouped into projects; GUI plugins cannot hide the native session list. The **Projects** section sits above them.
- **New chat in a project** needs a known working directory for the draft; the plugin learns one from assigned chats or the current chat.
- Not included: a custom pinned list or custom search (now native), cross-device sync, a TUI version, or per-project colors/icons.

## Development

```bash
pnpm test        # 18 node:test tests: model rules, locales, manifest, static GUI checks
pnpm typecheck   # server stub
```

```text
src/index.ts            server stub (declares the plugin id)
gui/plugin.toml         Psychoscript manifest: id, contract, [[stores]] workspace
gui/init.js             window half: sidebar slots, dialogs, menus, drag & drop, commands, settings page
gui/workspace.js        pure workspace data model (folders, assignments, locations, pending checks)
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
