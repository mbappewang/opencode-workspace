# opencode-workspace

A ChatGPT-style workspace sidebar for **OpenCode Desktop**: project folders for your chats, pinned sessions, time-grouped recents, instant search, drag-and-drop grouping, and quick chat actions — all in the app's left sidebar.

Built for OpenCode Desktop **2.5.1** (Electron) as a local GUI plugin. No server changes, no telemetry, no separate account.

> **Status:** experimental. OpenCode's GUI plugin API is experimental and this plugin injects into the app's internal sidebar DOM. It detects missing hooks and falls back to the native sidebar, but a future OpenCode update may require updating the DOM adapter. See [Compatibility and risks](#compatibility-and-risks).

## Features

- **New chat & search** — start a chat from the top of the sidebar; filter chats instantly by title or project name, with server-side search merged in as you type.
- **Projects (folders)** — create, rename, delete, collapse/expand, and reorder projects by dragging. Deleting a project only removes the grouping; chats are kept and return to the ungrouped list.
- **Group chats into projects** — drag a chat onto a project, use the chat's `…` menu → **Move to project**, or click `+` on a project row to start a new chat there. The session you submit from that draft is assigned to the project automatically (background sessions created by other plugins are ignored) and the project expands to show it.
- **Pinned chats** — pin/unpin from the `…` menu, collapse the Pinned section, reorder pinned chats by dragging.
- **Recents** — ungrouped, unpinned chats sorted into local calendar buckets: Today, Yesterday, Previous 7 days, Previous 30 days, Older. **Show more** reveals more and pages in older chats from the server.
- **Chat actions** — rename, pin/unpin, move to a project (or out of one), archive, and delete from the `…` menu. Everything uses OpenCode's own dialogs, with confirmation for archive/delete and an error toast if an action fails.
- **Multi-server** — collects root sessions from every connected server and keeps them distinct even when session IDs collide; a project can contain chats from different servers.
- **Status at a glance** — active chat highlight and a running indicator for chats that are currently working.
- **Native pinned chats import** — on first run, imports the chats you had pinned in OpenCode's native sidebar. You can re-run the import from settings.
- **Settings page** — enable/disable the sidebar, see live status, clear workspace data, and re-import native pins.
- **Languages** — English and Simplified Chinese, following the app's interface language.

## Requirements

- **OpenCode Desktop 2.5.1** (macOS tested; Linux/Windows not verified)
- **Node.js 26+** and **pnpm** (for building the plugin from source)

## Installation

1. Clone the repository and build it:

   ```bash
   mkdir -p ~/.config/opencode/local-plugins
   git clone https://github.com/mbappewang/opencode-workspace.git \
     ~/.config/opencode/local-plugins/opencode-workspace
   cd ~/.config/opencode/local-plugins/opencode-workspace
   pnpm install
   pnpm build
   ```

2. Register the plugin directory in your **global** OpenCode config (`~/.config/opencode/opencode.jsonc`). OpenCode Desktop loads GUI plugins only from the global config. The entry must be a directory path (absolute, or relative to the config file):

   ```jsonc
   {
     "$schema": "https://opencode.ai/config.json",
     "plugins": [
       "~/.config/opencode/local-plugins/opencode-workspace"
     ]
   }
   ```

   If the path contains `~`, replace it with your absolute home path (e.g. `/Users/you/.config/opencode/local-plugins/opencode-workspace`).

3. Verify the plugin was picked up:

   ```bash
   opencode plugin list
   ```

   You should see a row for `opencode-workspace` with source `local`. OpenCode reloads config automatically — no restart needed. The left sidebar should switch to the workspace layout. If it doesn't, open **Settings › Workspace sidebar** and check the **Status** row.

### Updating

```bash
cd ~/.config/opencode/local-plugins/opencode-workspace
git pull
pnpm install
pnpm build
```

Each rebuild reloads the plugin's GUI in every window.

### Uninstalling

Remove the entry from `plugins` in `~/.config/opencode/opencode.jsonc` (or just switch the plugin off in **Settings › Workspace sidebar**). The plugin's stored workspace data is kept in OpenCode's plugin storage under `plugin.opencode-workspace.workspace`; remove that key if you also want to delete projects, assignments, and pins.

## Usage

The sidebar keeps OpenCode's native header (traffic-light space, drag region, **Home**, sidebar toggle) and lays out the workspace below it:

```text
┌ OpenCode header:  Home · sidebar toggle · drag region ┐  (native)
│ ✎ New chat                                            │
│ 🔍 Search chats                                       │
│                                                       │
│ Projects                                          +   │
│   ▾ Folder name                     count    +   ⋯    │
│       chat row                                        │
│   ▸ Another folder                                    │
│                                                       │
│ ▾ Pinned                                              │
│     chat row                                          │
│                                                       │
│ Today                                                 │
│     chat row                                          │
│ Yesterday                                             │
│     chat row                                          │
│ Show more                                             │
│                                                       │
│ ◷ Automations                                         │
│ ⚙ Settings                                            │
└───────────────────────────────────────────────────────┘
```

### New chat and Search

- **New chat** starts a new session draft using OpenCode's own new-session flow (it picks the server and directory from your current route, just like the native shortcut).
- **Search chats** filters titles and project names as you type. It also queries every connected server with its `search` parameter (debounced 200 ms) and merges hits. Press `Esc` or click `×` to clear.

### Projects (folders)

- Click **`+`** in the **Projects** header to create a project. Enter a name; empty names are ignored.
- Each project row has:
  - a chevron to collapse/expand it,
  - **`+`** to start a new chat in this project,
  - **`…`** for **Rename**, **Move up**, **Move down**, and **Delete**.
- You can also drag one project row onto another to reorder it.
- **Delete** removes the project grouping only. Its chats stay intact and return to the ungrouped recents list.
- **New chat in a project**: click `+` on the project row and send your first message. The session opened from that draft's tab (within 60 seconds) is placed in that project automatically, and the project expands to show it. Assignment is tied to the new shell tab the draft turns into, so background sessions created by other plugins (for example memory-capture sessions) are never pulled in. Starting a global **New chat** in the meantime clears the pending assignment.

### Grouping chats

- **Drag and drop**: drag a chat row onto a project row to move it into that project. Drag a chat onto a time-group header (Today, Yesterday, …) to remove it from its project.
- **Menu**: open the chat's `…` menu → **Move to project** → pick a project or **No project**.
- A chat belongs to exactly one place: **Pinned** takes precedence over projects, and a project takes precedence over **Recents**. Chats in a project appear indented beneath the project row.

### Pinned chats

- `…` → **Pin** / **Unpin** toggles a chat in the Pinned section.
- Drag one pinned row onto another to reorder it.
- Click the **Pinned** header to collapse or expand the section.

### Recents and pagination

- Ungrouped, unpinned chats are grouped by local calendar date: **Today**, **Yesterday**, **Previous 7 days**, **Previous 30 days**, **Older**.
- The list shows 20 recents initially. **Show more** reveals 30 more each time and fetches the next 50-session page from each server once the window reaches the fetched limit.

### Chat actions

Open a chat's `…` menu to run:

| Action | Behavior |
| --- | --- |
| **Rename** | Prompts for a new title and saves it to OpenCode. |
| **Pin / Unpin** | Toggles the chat in the Pinned section. |
| **Move to project** | Opens a picker with **No project** and every project. |
| **Archive** | Asks for confirmation, archives the chat, and removes its assignment and pin. |
| **Delete** | Asks for a destructive confirmation, deletes the chat, and removes its assignment and pin. |

All of these use OpenCode's native dialogs. If the server is unavailable or the request fails, an error toast is shown and the chat keeps its previous state.

### Bottom entries and settings

- **Automations** runs OpenCode's native automations command.
- **Settings** opens **Settings › Workspace sidebar**.
- OpenCode's native **Home** button, sidebar toggle button, and window drag region stay in the native header.

### Multiple servers

The workspace reads from every server listed in OpenCode (`ctx.servers.list()`). Each session is identified by `server id + session id`, so the same session ID on two servers stays distinct, actions always go to the right server, and projects can mix chats from different servers. If one server is disconnected or a request fails, its last known chats are kept rather than wiping the list, and the data refreshes when the server reconnects.

## Settings › Workspace sidebar

| Setting | What it does |
| --- | --- |
| **Enable workspace sidebar** | Turns the custom sidebar on or off. Turning it off immediately restores OpenCode's native sidebar (including its action rows and session list) without uninstalling the plugin. |
| **Status** | Live state: *Running*, *Disabled*, or *Sidebar DOM hooks not found — fell back to the native sidebar*, plus the OpenCode version. |
| **Re-import native pins** | Copies pinned chats from OpenCode's native sidebar (`sidebar.recent`) into the workspace Pinned section, skipping chats already pinned. Reports how many were added. |
| **Clear workspace data** | After confirmation, removes all projects, assignments, and pins. Your chats are not touched. The plugin stays enabled. |

## Data and privacy

- All workspace data lives in OpenCode's plugin storage under the key `plugin.opencode-workspace.workspace`: the enabled flag, projects, session-to-project assignments, pinned session refs, collapsed states, and a one-time import flag.
- Session refs are scoped by server: `serverId + "\0" + sessionId`.
- The plugin makes **no network requests** and collects **no telemetry**. OpenCode's own database and session metadata are never modified by the plugin.
- Importing native pinned chats opens the desktop app's local state database (`drafts.sqlite`) **read-only** from the Electron main process and reads only the `sidebar.recent` row.

## Compatibility and risks

- **Built for OpenCode Desktop 2.5.1.** The GUI plugin API (`./gui-experimental`) is experimental by OpenCode's own labeling. The plugin takes over the sidebar by mounting into `#vertical-tabs-sidebar [data-slot="vertical-tabs-mount"]` and hiding native list blocks with an attribute, reverting everything when disabled or when the sidebar DOM disappears.
- If an OpenCode update changes those hooks, the plugin stops taking over, leaves the native sidebar visible, and reports **unavailable** in settings. All internal selectors live in one file: `src/adapter/dom.ts`.
- **Status marks:** running chats show a dot and the active chat is highlighted; unread/attention/failed markers are not implemented (that state is internal to the app).
- **Dark mode:** all colors come from OpenCode's `--v2-*` theme variables, but dark mode has not been separately screenshot-verified.
- **Keyboard access:** project row `+`/`…` buttons are revealed on hover and are not reachable by keyboard yet.
- **Stale refs:** pins and assignments for chats deleted or archived outside the plugin remain in storage (hidden from view) until you clear workspace data.
- **Not included in v1:** a multi-workspace switcher, full-text message search, cross-device sync, a TUI version, and per-project icons, colors, or instructions.

## Development

```bash
pnpm install
pnpm test        # 114 tests: pure logic + happy-dom adapter, component, controller, sessions tests
pnpm typecheck   # tsc --noEmit
pnpm build       # builds dist/gui-experimental.cjs (single CommonJS bundle)
pnpm watch       # rebuild on change; OpenCode Desktop reloads the GUI after each rebuild
```

```text
src/
  gui.tsx                 Plugin entry: styles, settings page, controller, main-process hook
  definition.ts           Plugin declarations (stores + i18n) and the context type
  store.ts                Workspace storage schema and store wrapper
  ipc.ts                  Main ↔ window IPC token for native pin reading
  main.ts, main/          Electron main process: read-only SQLite read of native pinned chats
  core/
    types.ts, refs.ts     Data types and session ref encoding
    workspace.ts          Pure helpers: projects, assignment, pins, reset
    time.ts, model.ts     Time buckets and sidebar view model (search, grouping, pagination)
    native-pins.ts        Parse/import native pinned chats
  data/
    pool.ts               Session merge/filter/sort helpers
    sessions.ts           Reactive multi-server session source (paging, search, events)
  adapter/
    dom.ts                The only module that knows OpenCode's internal sidebar DOM
  sidebar/
    controller.tsx        Owns store wrapper, sessions source, actions, DOM takeover; enable/disable
    WorkspaceApp.tsx      Sidebar UI (SolidJS components, drag & drop, search, pagination)
    actions.ts            Native dialog flows for chat and project actions
    pending.ts            Pending "new chat in project" assignment (snapshot + creation time + TTL)
    styles.ts, icons.tsx  Injected CSS (theme variables) and inline SVG icons
  settings/
    SettingsView.tsx      Settings page built with OpenCode's settings components
```

The plugin is built with SolidJS, TypeScript, and Vite using OpenCode's GUI preset (`@opencode/plugin/gui/vite`). The sidebar UI is rendered by `solid-js/web` into a node mounted inside OpenCode's sidebar portal target; the adapter observes the sidebar for re-renders and re-applies the takeover idempotently.

## License

[MIT](LICENSE)
