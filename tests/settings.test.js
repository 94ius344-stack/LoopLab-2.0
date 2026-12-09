/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSettings, defaults, clean, SETTINGS_KEY } from "../src/storage/settings.js";
import { resolveTheme, bindTheme } from "../src/ui/theme.js";

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), m } };

test("settings: defaults, set/get, persistence across reloads", () => {
 const st = memStore(); const s = createSettings(st);
 assert.deepEqual(s.all(), defaults());
 assert.equal(s.set("theme", "dark"), true); assert.equal(s.get("theme"), "dark");
 assert.equal(createSettings(st).get("theme"), "dark");
});
test("settings: unknown keys and bad values are refused or dropped", () => {
 const s = createSettings(memStore());
 assert.equal(s.set("theme", "neon"), false); assert.equal(s.set("nope", 1), false); assert.equal(s.get("theme"), "system");
 assert.deepEqual(clean({ theme: "pink", speed: 5, evil: "<script>" }), { ...defaults(), speed: 5 });
 const broken = createSettings(memStore({ [SETTINGS_KEY]: "{not json" })); assert.deepEqual(broken.all(), defaults());
});
test("settings: blocked storage still works in memory", () => {
 const s = createSettings({ getItem() { throw new Error("blocked") }, setItem() { throw new Error("blocked") } });
 assert.equal(s.set("speed", 20), true); assert.equal(s.get("speed"), 20);
});
test("theme: system follows the OS, explicit choices win", () => {
 assert.equal(resolveTheme("system", true), "dark"); assert.equal(resolveTheme("system", false), "light");
 assert.equal(resolveTheme("light", true), "light"); assert.equal(resolveTheme("dark", false), "dark");
});
test("theme: bindTheme updates <html data-theme> on setting and OS changes", () => {
 let osDark = false, onChange = null;
 const win = { matchMedia: () => ({ get matches() { return osDark }, addEventListener: (_, f) => { onChange = f }, removeEventListener() {} }) };
 const doc = { documentElement: { dataset: {} } };
 const s = createSettings(memStore()); bindTheme(s, doc, win);
 assert.equal(doc.documentElement.dataset.theme, "light");
 osDark = true; onChange(); assert.equal(doc.documentElement.dataset.theme, "dark");
 s.set("theme", "light"); assert.equal(doc.documentElement.dataset.theme, "light");
 osDark = false; onChange(); assert.equal(doc.documentElement.dataset.theme, "light");
});
test("tokens: light and dark define the same variables", () => {
 const css = readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8");
 const block = sel => { const i = css.indexOf(sel); const j = css.indexOf("}", i); return new Set([...css.slice(i, j).matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])) };
 const L = block(':root[data-theme="light"]'), D = block(':root[data-theme="dark"]');
 assert.ok(L.size > 30); assert.deepEqual([...L].filter(v => !D.has(v)), []); assert.deepEqual([...D].filter(v => !L.has(v)), []);
});
