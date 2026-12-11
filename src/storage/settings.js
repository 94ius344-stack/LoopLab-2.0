/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* User settings: defaults, validation, persistence, import/export. Bad or missing stored values fall back
   to defaults. Format history: v2 (Phase 4, 7 keys) → v3 (redesign: more keys, same meanings). A v2 store is
   read once and carried over; nothing in it is lost. */

export const SETTINGS_KEY = "looplab.settings.v3";
export const OLD_KEYS = ["looplab.settings.v2"];

const str = n => v => typeof v === "string" && v.length <= n && !/[<>]/.test(v);
const keymap = v => v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length <= 200 &&
 Object.entries(v).every(([k, s]) => /^[\w.:-]{1,48}$/.test(k) && typeof s === "string" && s.length <= 32);

/** Each setting: default value, allowed values (array) or a validator, and the Settings Center category. */
export const SCHEMA = {
 /* General */
 startup:     { def: "home", ok: ["home", "last", "blank"], cat: "general" },          // what opens at launch
 confirmDelete: { def: true, ok: [true, false], cat: "general" },
 confirmClose:  { def: true, ok: [true, false], cat: "general" },                      // warn before leaving with unsaved work
 /* Appearance */
 theme:       { def: "system", ok: ["system", "light", "dark"], cat: "appearance" },
 uiScale:     { def: 100, ok: [90, 100, 110, 125], cat: "appearance" },
 density:     { def: "standard", ok: ["compact", "standard"], cat: "appearance" },
 font:        { def: "plex", ok: ["plex", "system"], cat: "appearance" },
 reduceMotion:{ def: "system", ok: ["system", "on", "off"], cat: "appearance" },
 /* Workspace */
 grid:        { def: true, ok: [true, false], cat: "workspace" },                       // drawing grid in Build
 gridStep:    { def: 20, ok: [10, 20, 40], cat: "workspace" },                           // dot spacing
 snapStep:    { def: 10, ok: [1, 5, 10, 20], cat: "workspace" },                        // units move in steps of this; 1 = free
 guides:      { def: true, ok: [true, false], cat: "workspace" },                       // alignment lines while moving
 ports:       { def: "ctrl", ok: ["ctrl", "always"], cat: "workspace" },                // when free ports show
 canvasDrag:  { def: "select", ok: ["select", "pan"], cat: "workspace" },               // left-drag on empty canvas
 showTags:    { def: true, ok: [true, false], cat: "workspace" },                       // equipment tags on the flowsheet
 showValues:  { def: true, ok: [true, false], cat: "workspace" },                       // live values under equipment
 showFlows:   { def: true, ok: [true, false], cat: "workspace" },                       // flow on pipes
 showFluids:  { def: true, ok: [true, false], cat: "workspace" },                       // fluid name at sources, destination at products
 autoLayout:  { def: true, ok: [true, false], cat: "workspace" },                       // switch Build/Simulation layout with the mode
 ribbonMin:   { def: false, ok: [true, false], cat: "workspace" },                      // ribbon collapsed to its tabs
 wheelZoom:   { def: "ctrl", ok: ["ctrl", "always"], cat: "workspace" },                // mouse wheel zooms with Ctrl, or always
 /* Simulation */
 speed:       { def: 1, ok: [1, 5, 20], cat: "simulation" },
 trendWindow: { def: 600, ok: [120, 300, 600, 1800], cat: "simulation" },               // seconds shown in trends
 pauseOnTrip: { def: false, ok: [true, false], cat: "simulation" },                     // pause when a trip or ESD activates
 alarmSound:  { def: false, ok: [true, false], cat: "simulation" },                     // horn for new alarms
 /* Engineering */
 units:       { def: "si", ok: ["si", "plant", "refinery", "kpa", "oilfield", "custom"], cat: "engineering" },   // set of display units (ui/units.js PRESETS); "si" = bar, L/s, °C
 uFlow:       { def: "L/s", ok: ["L/s", "L/min", "m3/h", "m3/d", "bbl/d", "gpm"], cat: "engineering" },          // display units: the model keeps L/s, bar, °C, kW, L
 uPres:       { def: "bar", ok: ["bar", "kPa", "MPa", "kgcm2", "psi", "atm"], cat: "engineering" },
 uTemp:       { def: "C", ok: ["C", "F", "K"], cat: "engineering" },
 uPower:      { def: "kW", ok: ["kW", "MW", "kcalh", "BTUh"], cat: "engineering" },
 uVol:        { def: "L", ok: ["L", "m3", "bbl", "gal"], cat: "engineering" },
 precision:   { def: 0, ok: [-1, 0, 1], cat: "engineering" },                           // decimals: fewer / standard / more
 /* Files and storage */
 autosave:    { def: 60, ok: [0, 30, 60, 300], cat: "files" },                          // seconds between recovery saves; 0 = off
 recentMax:   { def: 10, ok: [5, 10, 20], cat: "files" },
 /* Exams */
 studentName: { def: "", ok: str(40), cat: "exams" },
 /* Keyboard */
 shortcuts:   { def: {}, ok: keymap, cat: "keys" }                                      // command id → combination ("" = none)
};
const okv = (s, v) => typeof s.ok === "function" ? s.ok(v) : s.ok.includes(v);
const copy = v => v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v;
export const defaults = () => Object.fromEntries(Object.entries(SCHEMA).map(([k, s]) => [k, copy(s.def)]));

/** Keep only known keys with allowed values. */
export function clean(raw) {
 const out = defaults();
 if (raw && typeof raw === "object") for (const k in SCHEMA) if (k in raw && okv(SCHEMA[k], raw[k])) out[k] = copy(raw[k]);
 return out
}

/** Store backed by any Storage-like object (localStorage in the app, a stub in tests). */
export function createSettings(storage = globalThis.localStorage) {
 let cur = defaults(); const subs = new Set();
 const read = k => { try { const t = storage && storage.getItem(k); return t ? JSON.parse(t) : null } catch (_) { return undefined } };
 const save = () => { try { storage && storage.setItem(SETTINGS_KEY, JSON.stringify(cur)) } catch (_) { /* storage full or blocked: keep in memory */ } };
 { const v3 = read(SETTINGS_KEY);
   if (v3) cur = clean(v3);
   else if (v3 === null) { for (const k of OLD_KEYS) { const o = read(k); if (o) { cur = clean(o); save(); break } } } }
 const emit = (k, v) => subs.forEach(f => { try { f(k, v) } catch (e) { console.error(e) } });
 return {
  get: k => copy(cur[k]),
  all: () => copy(cur),
  /** Returns false (and changes nothing) for an unknown key or a value that isn't allowed. */
  set(k, v) { if (!SCHEMA[k] || !okv(SCHEMA[k], v)) return false; if (JSON.stringify(cur[k]) === JSON.stringify(v)) return true; cur[k] = copy(v); save(); emit(k, v); return true },
  /** Reset everything, or only the keys of one category. */
  reset(cat) { if (!cat) cur = defaults(); else for (const k in SCHEMA) if (SCHEMA[k].cat === cat) cur[k] = copy(SCHEMA[k].def); save(); emit(null, null) },
  /** Settings file content. */
  exportText: () => JSON.stringify({ app: "LoopLab", kind: "settings", format: 3, settings: cur }, null, 1),
  /** Applies a settings file. Returns {ok, applied, ignored} or {ok:false, error}; nothing changes on error. */
  importText(text) {
   let o; try { o = JSON.parse(text) } catch (_) { return { ok: false, error: "This file is not valid JSON." } }
   const src = o && o.kind === "settings" && o.settings && typeof o.settings === "object" ? o.settings : null;
   if (!src) return { ok: false, error: "This is not a LoopLab settings file." };
   let applied = 0, ignored = 0; const next = { ...cur };
   for (const k in src) { if (SCHEMA[k] && okv(SCHEMA[k], src[k])) { next[k] = copy(src[k]); applied++ } else ignored++ }
   cur = next; save(); emit(null, null); return { ok: true, applied, ignored }
  },
  subscribe(f) { subs.add(f); return () => subs.delete(f) }
 }
}
