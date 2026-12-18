const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// gui/*.js is CommonJS for Psychoscript while the package itself may be an ES module package.
function loadCommonJs(file) {
  const code = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  const module = { exports: {} };
  new Function("module", "exports", "require", code)(module, module.exports, require);
  return module.exports;
}

const ws = loadCommonJs("gui/workspace.js");

function session(id, title, updated, extra) {
  return Object.assign({ id, serverId: "local", directory: "/work", title, updated, created: updated - 1000 }, extra || {});
}

test("defaultData and normalize sanitize invalid persisted state", () => {
  assert.deepEqual(ws.defaultData(), { version: 1, folders: [], assignment: {}, ungroupedCollapsed: false });
  assert.deepEqual(ws.normalize(null), { version: 1, folders: [], assignment: {}, ungroupedCollapsed: false });
  assert.deepEqual(ws.normalize("bad"), { version: 1, folders: [], assignment: {}, ungroupedCollapsed: false });
  assert.equal(ws.normalize({ ungroupedCollapsed: true }).ungroupedCollapsed, true);
  assert.equal(ws.normalize({ ungroupedCollapsed: "yes" }).ungroupedCollapsed, false);
  const normalized = ws.normalize({
    version: 1,
    ungroupedCollapsed: true,
    folders: [
      { id: "f1", name: "  Reports  ", collapsed: true, serverId: "local", directory: "/work" },
      { id: "f1", name: "Duplicate" },
      { id: "", name: "No id" },
      { id: "f2", name: "   " },
      "bad",
    ],
    assignment: { a: "f1", b: "ghost", c: 4 },
  });
  assert.deepEqual(normalized.folders, [{ id: "f1", name: "Reports", collapsed: true, serverId: "local", directory: "/work" }]);
  assert.deepEqual(normalized.assignment, { a: "f1" });
  assert.equal(normalized.ungroupedCollapsed, true);
  assert.equal(ws.toggleUngrouped(normalized).ungroupedCollapsed, false);
  assert.equal(ws.toggleUngrouped(ws.defaultData()).ungroupedCollapsed, true);
  assert.equal(ws.defaultData().ungroupedCollapsed, false, "model updates stay immutable");
});

test("create a folder for a session in one step keeps the assignment and location", () => {
  const next = ws.addFolderForSession(ws.defaultData(), "f1", "Reports", "local\ns1", { serverId: "local", directory: "/work" });
  assert.deepEqual(next.folders, [{ id: "f1", name: "Reports", collapsed: false, serverId: "local", directory: "/work" }]);
  assert.deepEqual(next.assignment, { "local\ns1": "f1" });
  // A blank name creates no folder and therefore no assignment.
  assert.deepEqual(ws.addFolderForSession(ws.defaultData(), "f2", "  ", "local\ns1", { serverId: "local", directory: "/work" }), {
    version: 1,
    folders: [],
    assignment: {},
    ungroupedCollapsed: false,
  });
});

test("folder CRUD is immutable and trims names", () => {
  const base = ws.defaultData();
  const added = ws.addFolder(base, "f1", "  Reports  ");
  assert.deepEqual(base.folders, []);
  assert.deepEqual(added.folders, [{ id: "f1", name: "Reports", collapsed: false }]);
  assert.deepEqual(ws.addFolder(added, "f1", "Again").folders.map((f) => f.name), ["Reports"]);
  assert.deepEqual(ws.addFolder(added, "f2", "   ").folders.map((f) => f.id), ["f1"]);
  assert.equal(ws.renameFolder(added, "f1", " New ").folders[0].name, "New");
  assert.equal(ws.renameFolder(added, "f1", "   ").folders[0].name, "Reports");
  assert.equal(ws.toggleFolder(added, "f1").folders[0].collapsed, true);
  assert.equal(ws.setFolderCollapsed(added, "f1", true).folders[0].collapsed, true);
});

test("deleting a folder keeps sessions and clears its assignments only", () => {
  let data = ws.addFolder(ws.defaultData(), "f1", "One");
  data = ws.addFolder(data, "f2", "Two");
  data = ws.assignSession(data, "local\ns1", "f1", { serverId: "local", directory: "/a" });
  data = ws.assignSession(data, "local\ns2", "f2", { serverId: "local", directory: "/b" });
  const next = ws.deleteFolder(data, "f1");
  assert.deepEqual(next.folders.map((f) => f.id), ["f2"]);
  assert.deepEqual(next.assignment, { "local\ns2": "f2" });
  assert.equal(ws.deleteFolder(next, "ghost").folders.length, 1);
});

test("moveFolder and reorderFolder reorder folders", () => {
  let data = ws.defaultData();
  for (const id of ["a", "b", "c"]) data = ws.addFolder(data, id, id.toUpperCase());
  assert.deepEqual(ws.moveFolder(data, "b", -1).folders.map((f) => f.id), ["b", "a", "c"]);
  assert.deepEqual(ws.moveFolder(data, "a", -1).folders.map((f) => f.id), ["a", "b", "c"]);
  assert.deepEqual(ws.moveFolder(data, "a", 5).folders.map((f) => f.id), ["b", "c", "a"]);
  assert.deepEqual(ws.reorderFolder(data, "c", "a", "before").folders.map((f) => f.id), ["c", "a", "b"]);
  assert.deepEqual(ws.reorderFolder(data, "a", "b", "after").folders.map((f) => f.id), ["b", "a", "c"]);
  assert.deepEqual(ws.reorderFolder(data, "a", "a", "before").folders.map((f) => f.id), ["a", "b", "c"]);
  assert.deepEqual(ws.reorderFolder(data, "a", "ghost", "before").folders.map((f) => f.id), ["a", "b", "c"]);
});

test("assignSession stores location, ignores unknown folders and clears with null", () => {
  let data = ws.addFolder(ws.defaultData(), "f1", "Reports");
  data = ws.assignSession(data, "local\ns1", "ghost", { serverId: "local", directory: "/x" });
  assert.deepEqual(data.assignment, {});
  data = ws.assignSession(data, "local\ns1", "f1", { serverId: "local", directory: "/work" });
  assert.deepEqual(data.assignment, { "local\ns1": "f1" });
  assert.equal(data.folders[0].serverId, "local");
  assert.equal(data.folders[0].directory, "/work");
  assert.deepEqual(ws.assignSession(data, "local\ns1", null).assignment, {});
  assert.deepEqual(ws.removeSession(data, "local\ns1").assignment, {});
});

test("folderSessions and unassignedSessions filter root sessions and sort by updated desc", () => {
  let data = ws.addFolder(ws.defaultData(), "f1", "Reports");
  const a = session("a", "Alpha", 100);
  const b = session("b", "Beta", 300);
  const c = session("c", "Gamma", 200);
  const child = session("child", "Child", 400, { parentId: "a" });
  data = ws.assignSession(data, ws.sessionKey(a), "f1", { serverId: "local", directory: "/work" });
  assert.deepEqual(ws.folderSessions(data, "f1", [a, b, c, child]).map((s) => s.id), ["a"]);
  assert.deepEqual(ws.unassignedSessions(data, [a, b, c, child]).map((s) => s.id), ["b", "c"]);
  assert.deepEqual(ws.unassignedSessions(data, [a, b, c, child], 1).map((s) => s.id), ["b"]);
  assert.deepEqual([...ws.assignedSet(data)], [ws.sessionKey(a)]);
});

test("folderDefaultLocation prefers folder location, then folder chats, then routed, then latest chat", () => {
  let data = ws.addFolder(ws.defaultData(), "f1", "Reports");
  const older = session("old", "Old", 100, { serverId: "local", directory: "/older" });
  const newer = session("new", "New", 200, { serverId: "remote", directory: "/newer" });
  const routed = session("routed", "Routed", 50, { serverId: "local", directory: "/routed" });
  assert.deepEqual(ws.folderDefaultLocation(data, "f1", [older, newer], routed), { serverId: "local", directory: "/routed" });
  assert.deepEqual(ws.folderDefaultLocation(data, "f1", [older, newer], null), { serverId: "remote", directory: "/newer" });
  data = ws.assignSession(data, ws.sessionKey(older), "f1", { serverId: "local", directory: "/older" });
  assert.deepEqual(ws.folderDefaultLocation(data, "f1", [older, newer], routed), { serverId: "local", directory: "/older" });
  data = ws.assignSession(data, ws.sessionKey(newer), "f1", { serverId: "remote", directory: "/newer" });
  assert.deepEqual(ws.folderDefaultLocation(data, "f1", [older, newer], routed), { serverId: "remote", directory: "/newer" });
  assert.equal(ws.folderDefaultLocation(ws.defaultData(), "f1", [], null), null);
});

test("freshSession accepts recent or timeless sessions and rejects old ones", () => {
  const at = 1_700_000_000_000;
  assert.equal(ws.freshSession(session("new", "New", at + 1000), at), true);
  assert.equal(ws.freshSession(session("skew", "Skew", at - 4000), at), true);
  assert.equal(ws.freshSession(session("old", "Old", at - 20_000), at), false);
  assert.equal(ws.freshSession({ id: "x", serverId: "local" }, at), true);
  assert.equal(ws.freshSession(null, at), false);
});

test("session keys stay distinct across servers", () => {
  assert.notEqual(ws.keyOf("local", "same"), ws.keyOf("http://x", "same"));
  assert.equal(ws.sessionKey({ serverId: "local", id: "s1" }), "local\ns1");
});
