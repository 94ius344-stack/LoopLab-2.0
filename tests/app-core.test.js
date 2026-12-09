/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Redesign core: command registry, shortcuts, palette search, workspace layouts, settings v3. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCommands, normCombo, comboOf, score } from "../src/app/commands.js";
import * as L from "../src/app/layout.js";
import { createSettings, defaults, SETTINGS_KEY, OLD_KEYS } from "../src/storage/settings.js";

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m } };
function reg() {
 const c = createCommands(); const log = [];
 c.add({ id: "file.save", label: "Save", group: "File", keys: "Ctrl+S", run: () => log.push("save") });
 c.add({ id: "edit.undo", label: "Undo", group: "Edit", keys: "ctrl+z", run: () => log.push("undo"), when: x => x.canUndo || "Nothing to undo" });
 c.add({ id: "sim.run", label: "Run / pause simulation", group: "Simulation", keys: "Space", words: "start play", run: () => log.push("run"), checked: x => !!x.running });
 c.add({ id: "view.grid", label: "Show grid", group: "View", run: () => log.push("grid"), hidden: x => x.hideGrid });
 return { c, log }
}

test("commands: run calls the one implementation; unavailable commands give a reason and do nothing", () => {
 const { c, log } = reg();
 assert.deepEqual(c.run("file.save", {}), { ok: true, value: 1 });
 assert.deepEqual(c.run("edit.undo", { canUndo: false }), { ok: false, reason: "Nothing to undo" });
 assert.equal(c.run("edit.undo", { canUndo: true }).ok, true);
 assert.deepEqual(log, ["save", "undo"]);
 assert.equal(c.run("nope", {}).ok, false);
 assert.equal(c.state("sim.run", { running: true }).checked, true);
 assert.throws(() => c.add({ id: "x" }));
});
test("commands: a throwing when() disables instead of crashing", () => {
 const c = createCommands(); c.add({ id: "a", label: "A", run() {}, when: () => { throw new Error("x") } });
 assert.equal(c.state("a", {}).enabled, false);
});
test("shortcuts: normalisation and event parsing", () => {
 assert.equal(normCombo("shift+ctrl+p"), "Ctrl+Shift+P");
 assert.equal(normCombo("Ctrl+ "), "");
 assert.equal(normCombo(" "), "");
 assert.equal(normCombo("del"), "Delete");
 assert.equal(normCombo("f1"), "F1");
 assert.equal(comboOf({ key: "S", code: "KeyS", ctrlKey: true, shiftKey: true }), "Ctrl+Shift+S");
 assert.equal(comboOf({ key: " ", code: "Space" }), "Space");
 assert.equal(comboOf({ key: "Control", ctrlKey: true }), "");
 assert.equal(comboOf({ key: "z", code: "KeyZ", metaKey: true }), "Ctrl+Z");
});
test("shortcuts: lookup, overrides, removal, conflicts and checks", () => {
 const { c } = reg();
 assert.equal(c.byKey("ctrl+s"), "file.save"); assert.equal(c.keyOf("edit.undo"), "Ctrl+Z");
 c.setOverrides({ "file.save": "Ctrl+Shift+K" }); assert.equal(c.byKey("Ctrl+S"), null); assert.equal(c.byKey("Ctrl+Shift+K"), "file.save");
 c.setOverrides({ "file.save": "" }); assert.equal(c.keyOf("file.save"), "");
 c.setOverrides({ "view.grid": "Ctrl+Z" }); assert.deepEqual(c.conflicts(), [{ combo: "Ctrl+Z", ids: ["edit.undo", "view.grid"] }]);
 c.setOverrides({});
 assert.equal(c.checkKey("view.grid", "Ctrl+Z").ok, false);
 assert.equal(c.checkKey("view.grid", "Ctrl+Z").clash, "edit.undo");
 assert.equal(c.checkKey("view.grid", "Ctrl+W").ok, false);
 assert.equal(c.checkKey("view.grid", "G").ok, false);
 assert.equal(c.checkKey("view.grid", "Ctrl+Alt+G").ok, true);
 assert.equal(c.checkKey("edit.undo", "Ctrl+Z").ok, true);
});
test("palette: ranked, context-aware search that also lists unavailable commands", () => {
 const { c } = reg();
 const r = c.search("sav", {}); assert.equal(r[0].id, "file.save"); assert.equal(r[0].keys, "Ctrl+S");
 const u = c.search("undo", { canUndo: false }); assert.equal(u[0].enabled, false); assert.equal(u[0].reason, "Nothing to undo");
 assert.equal(c.search("play", {})[0].id, "sim.run");       // keyword
 assert.equal(c.search("rps", {})[0].id, "sim.run");        // initials
 assert.equal(c.search("grid", { hideGrid: true }).length, 0);
 assert.equal(c.search("zzz", {}).length, 0);
 assert.equal(c.search("", {}).length, 4);
 assert.ok(score("run", { label: "Run / pause" }) > score("run", { label: "Return values", words: "" }));
});
test("layout: presets are valid and every panel appears at most once", () => {
 for (const id in L.PRESETS) {
  const n = L.normalize(null, id), all = L.DOCKS.flatMap(d => n.docks[d]);
  assert.equal(new Set(all).size, all.length, id);
  for (const p of all) assert.ok(L.PANELS[p], p);
 }
});
test("layout: toggle, move, resize, repair of bad stored layouts", () => {
 let n = L.normalize(null, "simulation");
 assert.equal(L.isShown(n, "trends"), true);
 n = L.toggle(n, "trends", "simulation"); assert.equal(L.isShown(n, "trends"), false);
 n = L.toggle(n, "trends", "simulation"); assert.equal(L.dockOf(n, "trends"), "bottom"); assert.equal(n.front.bottom, "trends");
 n = L.move(n, "alarms", "left", "simulation"); assert.equal(L.dockOf(n, "alarms"), "left"); assert.equal(n.front.left, "alarms");
 n = L.resize(n, "left", 9999, "simulation"); assert.equal(n.size.left, L.LIMITS.left[1]);
 const bad = L.normalize({ docks: { left: ["tags", "tags", "evil"], right: "x", bottom: ["tags"] }, size: { left: "big" }, front: { left: "evil" } }, "build");
 assert.deepEqual(bad.docks.left, ["tags"]); assert.deepEqual(bad.docks.right, []); assert.deepEqual(bad.docks.bottom, []);
 assert.equal(bad.size.left, L.LIMITS.left[0]); assert.equal(bad.front.left, "tags");
});
test("layout: store keeps per-layout changes and resets one layout", () => {
 const st = memStore(); const s = L.createLayouts(st);
 s.set("build", L.toggle(s.get("build"), "explorer", "build"));
 assert.equal(L.isShown(L.createLayouts(st).get("build"), "explorer"), false);
 assert.equal(L.isShown(s.get("analysis"), "explorer"), true);
 s.reset("build"); assert.equal(L.isShown(s.get("build"), "explorer"), true);
});
test("settings v3: v2 store is carried over, new keys get defaults", () => {
 const st = memStore({ [OLD_KEYS[0]]: JSON.stringify({ theme: "dark", speed: 5, grid: false }) });
 const s = createSettings(st);
 assert.equal(s.get("theme"), "dark"); assert.equal(s.get("speed"), 5); assert.equal(s.get("grid"), false);
 assert.equal(s.get("autosave"), defaults().autosave);
 assert.ok(st.m.has(SETTINGS_KEY));
});
test("settings v3: category reset, validators, export/import round trip", () => {
 const s = createSettings(memStore());
 assert.equal(s.set("uiScale", 125), true); assert.equal(s.set("uiScale", 300), false);
 assert.equal(s.set("theme", "dark"), true);
 assert.equal(s.set("studentName", "A. Student"), true); assert.equal(s.set("studentName", "<b>"), false);
 assert.equal(s.set("shortcuts", { "file.save": "Ctrl+Shift+K" }), true); assert.equal(s.set("shortcuts", [1]), false);
 const g = s.get("shortcuts"); g["x"] = "y"; assert.equal(s.get("shortcuts").x, undefined);   // copies, not references
 s.reset("appearance"); assert.equal(s.get("uiScale"), 100); assert.equal(s.get("theme"), "system"); assert.equal(s.get("studentName"), "A. Student");
 const text = s.exportText(); const s2 = createSettings(memStore());
 const r = s2.importText(text); assert.equal(r.ok, true); assert.equal(s2.get("studentName"), "A. Student"); assert.equal(s2.get("shortcuts")["file.save"], "Ctrl+Shift+K");
 assert.equal(s2.importText("{nope").ok, false); assert.equal(s2.importText('{"units":[]}').ok, false);
 const r2 = s2.importText(JSON.stringify({ kind: "settings", settings: { uiScale: 7, density: "compact" } })); assert.deepEqual([r2.applied, r2.ignored], [1, 1]);
 assert.equal(s2.get("density"), "compact");
});
