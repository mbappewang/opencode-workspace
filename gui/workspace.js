// Pure workspace data model for the opencode-workspace Psychoscript plugin.
// No host APIs live here so Node tests can exercise every rule directly.

const FRESH_SKEW_MS = 5000;

function defaultData() {
  return { version: 1, folders: [], assignment: {}, ungroupedCollapsed: false };
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

function keyOf(serverId, sessionId) {
  return String(serverId || "") + "\n" + String(sessionId || "");
}

function sessionKey(session) {
  return keyOf(session.serverId, session.id);
}

function normalize(value) {
  const out = defaultData();
  if (!isObject(value)) return out;
  out.ungroupedCollapsed = value.ungroupedCollapsed === true;
  const seen = new Set();
  if (Array.isArray(value.folders)) {
    for (const raw of value.folders) {
      if (!isObject(raw)) continue;
      const id = typeof raw.id === "string" ? raw.id : "";
      const name = typeof raw.name === "string" ? raw.name.trim() : "";
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      const folder = { id, name, collapsed: raw.collapsed === true };
      if (typeof raw.serverId === "string" && raw.serverId.length > 0) folder.serverId = raw.serverId;
      if (typeof raw.directory === "string" && raw.directory.length > 0) folder.directory = raw.directory;
      out.folders.push(folder);
    }
  }
  if (isObject(value.assignment)) {
    for (const key of Object.keys(value.assignment)) {
      const folderId = value.assignment[key];
      if (typeof folderId === "string" && seen.has(folderId)) out.assignment[key] = folderId;
    }
  }
  return out;
}

function addFolder(data, id, name) {
  const next = copy(normalize(data));
  const clean = typeof name === "string" ? name.trim() : "";
  if (!id || !clean || next.folders.some((folder) => folder.id === id)) return next;
  next.folders.push({ id, name: clean, collapsed: false });
  return next;
}

function renameFolder(data, id, name) {
  const next = copy(normalize(data));
  const clean = typeof name === "string" ? name.trim() : "";
  if (!clean) return next;
  for (const folder of next.folders) {
    if (folder.id === id) folder.name = clean;
  }
  return next;
}

function deleteFolder(data, id) {
  const next = copy(normalize(data));
  next.folders = next.folders.filter((folder) => folder.id !== id);
  for (const key of Object.keys(next.assignment)) {
    if (next.assignment[key] === id) delete next.assignment[key];
  }
  return next;
}

function toggleFolder(data, id) {
  const next = copy(normalize(data));
  for (const folder of next.folders) {
    if (folder.id === id) folder.collapsed = !folder.collapsed;
  }
  return next;
}

function setFolderCollapsed(data, id, collapsed) {
  const next = copy(normalize(data));
  for (const folder of next.folders) {
    if (folder.id === id) folder.collapsed = collapsed === true;
  }
  return next;
}

function toggleUngrouped(data) {
  const next = copy(normalize(data));
  next.ungroupedCollapsed = !next.ungroupedCollapsed;
  return next;
}

function moveFolder(data, id, delta) {
  const next = copy(normalize(data));
  const index = next.folders.findIndex((folder) => folder.id === id);
  if (index < 0) return next;
  const target = Math.max(0, Math.min(next.folders.length - 1, index + delta));
  if (target === index) return next;
  const moved = next.folders.splice(index, 1)[0];
  next.folders.splice(target, 0, moved);
  return next;
}

function reorderFolder(data, id, targetId, placement) {
  const next = copy(normalize(data));
  if (id === targetId) return next;
  const from = next.folders.findIndex((folder) => folder.id === id);
  if (from < 0) return next;
  const moved = next.folders.splice(from, 1)[0];
  const targetIndex = next.folders.findIndex((folder) => folder.id === targetId);
  if (targetIndex < 0) {
    next.folders.splice(from, 0, moved);
    return next;
  }
  const insertAt = placement === "after" ? targetIndex + 1 : targetIndex;
  next.folders.splice(insertAt, 0, moved);
  return next;
}

function assignSession(data, key, folderId, location) {
  const next = copy(normalize(data));
  if (!folderId) {
    delete next.assignment[key];
    return next;
  }
  const folder = next.folders.find((entry) => entry.id === folderId);
  if (!folder) {
    delete next.assignment[key];
    return next;
  }
  next.assignment[key] = folderId;
  if (location && typeof location.directory === "string" && location.directory.length > 0) {
    if (typeof location.serverId === "string" && location.serverId.length > 0) folder.serverId = location.serverId;
    folder.directory = location.directory;
  }
  return next;
}

function addFolderForSession(data, id, name, key, location) {
  return assignSession(addFolder(data, id, name), key, id, location);
}

function removeSession(data, key) {
  const next = copy(normalize(data));
  delete next.assignment[key];
  return next;
}

function compareSessions(a, b) {
  const updatedA = typeof a.updated === "number" ? a.updated : 0;
  const updatedB = typeof b.updated === "number" ? b.updated : 0;
  if (updatedA !== updatedB) return updatedB - updatedA;
  const titleA = String(a.title || "");
  const titleB = String(b.title || "");
  if (titleA !== titleB) return titleA < titleB ? -1 : 1;
  return String(a.id || "") < String(b.id || "") ? -1 : 1;
}

function folderSessions(data, folderId, sessions) {
  const next = normalize(data);
  const result = [];
  for (const session of sessions || []) {
    if (!session || session.parentId) continue;
    if (next.assignment[sessionKey(session)] === folderId) result.push(session);
  }
  result.sort(compareSessions);
  return result;
}

function assignedSet(data) {
  const next = normalize(data);
  const set = new Set();
  for (const key of Object.keys(next.assignment)) set.add(key);
  return set;
}

function unassignedSessions(data, sessions, limit) {
  const assigned = assignedSet(data);
  const result = [];
  for (const session of sessions || []) {
    if (!session || session.parentId) continue;
    if (assigned.has(sessionKey(session))) continue;
    result.push(session);
  }
  result.sort(compareSessions);
  return typeof limit === "number" && limit >= 0 ? result.slice(0, limit) : result;
}

function folderDefaultLocation(data, folderId, sessions, routed) {
  const next = normalize(data);
  const folder = next.folders.find((entry) => entry.id === folderId);
  if (folder && folder.serverId && folder.directory) {
    return { serverId: folder.serverId, directory: folder.directory };
  }
  const inFolder = folderSessions(next, folderId, sessions);
  for (const session of inFolder) {
    if (session.directory) return { serverId: session.serverId, directory: session.directory };
  }
  if (routed && routed.directory) return { serverId: routed.serverId, directory: routed.directory };
  const roots = (sessions || []).filter((session) => session && !session.parentId && session.directory);
  roots.sort(compareSessions);
  if (roots.length > 0) return { serverId: roots[0].serverId, directory: roots[0].directory };
  return null;
}

function freshSession(session, armedAt) {
  if (!session) return false;
  if (typeof session.created !== "number") return true;
  return session.created >= armedAt - FRESH_SKEW_MS;
}

module.exports = {
  FRESH_SKEW_MS,
  defaultData,
  normalize,
  keyOf,
  sessionKey,
  addFolder,
  addFolderForSession,
  renameFolder,
  deleteFolder,
  toggleFolder,
  setFolderCollapsed,
  toggleUngrouped,
  moveFolder,
  reorderFolder,
  assignSession,
  removeSession,
  compareSessions,
  folderSessions,
  assignedSet,
  unassignedSessions,
  folderDefaultLocation,
  freshSession,
};
