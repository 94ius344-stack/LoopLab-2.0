/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Static wiring checks: every command id that a ribbon, menu, start-screen, help or settings button refers to
   is registered in cmds.js, and default shortcuts do not clash. (The UI modules need a DOM, so the source
   is read as text.) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PANELS, PRESETS } from "../src/app/layout.js";
import { ALIGN } from "../src/app/arrange.js";
import { FAULTS } from "../src/core/faults.js";
import { UTILS } from "../src/core/rules.js";
import { SECTIONS } from "../src/ui/library.js";
import { normCombo, RESERVED } from "../src/app/commands.js";

const src = f => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), "utf8");
const cmds = src("cmds.js");
function registered() {
 const ids = new Set([...cmds.matchAll(/id: "([^"$]+)"/g)].map(m => m[1]));
 SECTIONS.forEach((_, i) => ids.add(`build.sec.${i}`));
 for (const k in ALIGN) ids.add(`arr.${k}`);
 for (const n of [1, 5, 20]) ids.add(`sim.speed${n}`);
 for (const w of [120, 300, 600, 1800]) ids.add(`an.win${w}`);
 for (const p in PRESETS) ids.add(`lay.${p}`);
 for (const p in PANELS) ids.add(`panel.${p}`);
 for (const k in FAULTS) ids.add(`fault.${k}`);
 for (const k in UTILS) ids.add(`util.${k}`);
 for (const m of ["man", "auto", "cas"]) ids.add(`ctl.${m}`);
 return ids
}
const ID = /^(file|edit|build|arr|sim|ctl|safe|u|v|p|fault|an|learn|exam|lay|panel|view|app|help|proj|util)\.[A-Za-z0-9.]+$/;

test("every command id used by the shell, start screen, help and settings is registered", () => {
 const ids = registered(), used = new Set();
 const shell = src("shell.js"), ribbon = shell.slice(shell.indexOf("const RIBBON"), shell.indexOf("/* ---------- ribbon ---------- */"));
 for (const m of ribbon.matchAll(/"([a-z]+\.[A-Za-z0-9.]+)"/g)) if (ID.test(m[1])) used.add(m[1]);
 for (const m of shell.matchAll(/(?:mi|ids = \[|\[)"([a-z]+\.[A-Za-z0-9.]+)"/g)) if (ID.test(m[1])) used.add(m[1]);
 for (const m of shell.matchAll(/"([a-z]+\.[A-Za-z0-9]+)"/g)) if (ID.test(m[1]) && !m[1].endsWith(".js")) used.add(m[1]);
 for (const f of ["start.js", "help.js", "settings-ui.js"]) { const t = src(f);
  for (const m of t.matchAll(/(?:act|cmd)\("([^"]+)"/g)) used.add(m[1]);
  for (const m of t.matchAll(/data-cmd="([a-z][^"$]+)"/g)) used.add(m[1]) }
 for (const m of src("app.js").matchAll(/dataset\.cmd = "([^"]+)"/g)) used.add(m[1]);
 const missing = [...used].filter(id => ID.test(id) && !ids.has(id));
 assert.ok(used.size > 100, `found ${used.size} references`);
 assert.deepEqual(missing, []);
});

test("default shortcuts are unique and none is reserved by the browser", () => {
 const seen = new Map();
 for (const m of cmds.matchAll(/id: "([^"]+)"[^\n]*?keys: "([^"]+)"/g)) {
  const k = normCombo(m[2]); assert.ok(k, `${m[1]}: bad combo ${m[2]}`);
  assert.ok(!RESERVED.has(k), `${m[1]}: ${k} is reserved`);
  assert.ok(!seen.has(k), `${k} used by ${seen.get(k)} and ${m[1]}`); seen.set(k, m[1])
 }
 for (const k of ["Ctrl+N", "Ctrl+O", "Ctrl+S", "Ctrl+Shift+S", "Ctrl+Z", "Ctrl+Y", "Ctrl+E", "Ctrl+A", "Delete", "Space", "Ctrl+Shift+P", "F1"]) assert.ok(seen.has(normCombo(k)), `brief shortcut ${k} missing`);
});

test("About shows the developer's exact links and no invented email", () => {
 const h = src("help.js");
 assert.ok(h.includes("https://github.com/94ius344-stack"));
 assert.ok(h.includes("https://www.linkedin.com/in/nour-m-41aa40363/"));
 assert.ok(h.includes("Not provided"));
 assert.ok(!/mailto:|@[a-z0-9-]+\.(com|net|org)/i.test(h));
 assert.ok(h.includes("All rights reserved") && h.includes("Open Font License"));
 assert.ok(!/Google Fonts/.test(h));
});

test("undo and redo work in a running assignment and keep the given plant as it is", () => {
 const c = src("cmds.js"), e = src("edit.js");
 assert.match(c, /id: "edit\.undo"[^\n]*when: need\(canEdit,/);
 assert.match(c, /id: "edit\.redo"[^\n]*when: need\(canEdit,/);
 // restore() puts the original objects of the given plant back, so the assignment check finds them unchanged
 assert.match(e, /if\(run\)\{const keep=/);
 assert.match(e, /return o&&!mine\(o\)\?o:x/);
});

test("the More section of the properties stays open while values are entered", () => {
 const i = src("inspector.js");
 assert.match(i, /<details data-more\$\{ui\.more\?" open":""\}>/);
 assert.match(i, /addEventListener\("toggle"[^\n]*ui\.more=e\.target\.open/);
});
