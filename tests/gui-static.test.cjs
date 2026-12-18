const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("plugin.toml declares the Psychoscript window half and workspace store", () => {
  const toml = read("gui/plugin.toml");
  assert.match(toml, /^id = "opencode-workspace"$/m);
  assert.match(toml, /^name = /m);
  assert.match(toml, /^version = "0\.3\.0"$/m);
  assert.match(toml, /^contract = "1\.22"$/m);
  assert.match(toml, /\[\[stores\]\]\s*\nname = "workspace"/);
  assert.doesNotMatch(toml, /^capabilities = /m);
});

test("plugin package exports the Psychoscript manifest for ./gui-experimental", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.exports["."], "./src/index.ts");
  assert.equal(pkg.exports["./gui-experimental"], "./gui/plugin.toml");
  assert.ok(pkg.files.includes("gui"));
  assert.equal(pkg.scripts.test !== undefined, true);
});

test("GUI files and icons exist", () => {
  for (const file of [
    "gui/init.js",
    "gui/workspace.js",
    "gui/locales/en.json",
    "gui/locales/zh.json",
    "gui/icons/workspace-folder.svg",
    "gui/icons/workspace-chevron.svg",
    "gui/icons/workspace-chevron-down.svg",
    "gui/icons/workspace-plus.svg",
    "gui/icons/workspace-more.svg",
    "gui/icons/workspace-move.svg",
  ]) {
    assert.ok(fs.existsSync(path.join(root, file)), `missing ${file}`);
  }
  for (const icon of ["workspace-folder", "workspace-chevron", "workspace-chevron-down", "workspace-plus", "workspace-more", "workspace-move"]) {
    const svg = read(`gui/icons/${icon}.svg`);
    assert.match(svg, /^<svg[\s>]/, icon);
    assert.match(svg, /currentColor/, icon);
  }
});

test("window half is CommonJS Psychoscript wired into the sidebar slots", () => {
  const init = read("gui/init.js");
  assert.ok(init.includes('require("@opencode/plugin")'));
  assert.ok(init.includes('require("@opencode/ui")'));
  assert.ok(init.includes('require("./workspace")'));
  assert.ok(init.includes("plugin.defineWindow"));
  assert.ok(init.includes('"sidebar.section"'));
  assert.ok(init.includes('"sidebar.header"'));
  assert.ok(init.includes("AddCommand"));
  assert.ok(init.includes("AddSettingsPage"));
  assert.ok(init.includes("Store.Value"));
  assert.ok(init.includes("dragItem"));
  assert.ok(init.includes("dropZone"));
  assert.ok(init.includes("Sessions.SetOwner"));
  assert.ok(init.includes("hideFromList: true"));
  assert.ok(init.includes("unassignedSessions"));
  assert.doesNotMatch(init, /^\s*(import|export)\s/m);
  const model = read("gui/workspace.js");
  assert.doesNotMatch(model, /^\s*(import|export)\s/m);
  assert.doesNotMatch(model, /@opencode\//);
});

test("every literal translation key used in the window half exists in both catalogs", () => {
  const init = read("gui/init.js");
  const en = JSON.parse(read("gui/locales/en.json"));
  const zh = JSON.parse(read("gui/locales/zh.json"));
  const keys = new Set();
  const pattern = /\bt\("([A-Za-z0-9_]+)"/g;
  let match;
  while ((match = pattern.exec(init))) keys.add(match[1]);
  assert.ok(keys.size > 0);
  for (const key of keys) {
    assert.equal(typeof en[key], "string", `en missing ${key}`);
    assert.equal(typeof zh[key], "string", `zh missing ${key}`);
  }
});

test("GUI JavaScript parses as scripts", () => {
  for (const file of ["gui/init.js", "gui/workspace.js"]) {
    const result = spawnSync(process.execPath, ["--check", path.join(root, file)], { encoding: "utf8" });
    assert.equal(result.status, 0, `${file}: ${result.stderr}`);
  }
});
