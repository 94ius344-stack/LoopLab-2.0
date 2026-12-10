/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Workspace layouts (no DOM). A layout says which panels sit in which dock, which tab is in front,
   and how big each dock is. Four named layouts; the user's changes are kept per layout and
   "Reset workspace layout" restores the default of the current one. */

export const PANELS = {
 palette:    { title: "Equipment", modes: ["build"], why: "Equipment can be added in Build mode, or in a scenario that allows it" },
 explorer:   { title: "Project" },
 tags:       { title: "Tags" },
 task:       { title: "Task", needs: "task", why: "Open a lesson, scenario or exam to use this panel" },
 properties: { title: "Properties" },
 trends:     { title: "Trends" },
 alarms:     { title: "Alarms" },
 events:     { title: "Events" },
 issues:     { title: "Checks" },
 metrics:    { title: "Performance" },
 history:    { title: "History" },
 siminfo:    { title: "Simulation" }
};
export const DOCKS = ["left", "right", "bottom", "side"];   // side = right-hand half of the bottom area
export const LIMITS = { left: [180, 420], right: [240, 460], bottom: [140, 520], side: [220, 640] };

const L = (left, right, bottom, side, size, front) => ({ docks: { left, right, bottom, side }, size, front });
export const PRESETS = {
 build:      { title: "Build",      ...L(["palette", "explorer"], ["properties"], ["issues"], [], { left: 240, right: 300, bottom: 150, side: 360 }, { left: "palette", bottom: "issues" }) },
 simulation: { title: "Simulation", ...L(["tags", "task", "explorer"], ["properties"], ["trends"], ["alarms", "events", "siminfo"], { left: 240, right: 300, bottom: 230, side: 360 }, { left: "tags", bottom: "trends", side: "alarms" }) },
 analysis:   { title: "Analysis",   ...L(["tags", "explorer"], ["properties"], ["trends"], ["metrics", "history", "events"], { left: 220, right: 280, bottom: 330, side: 440 }, { left: "tags", bottom: "trends", side: "metrics" }) },
 learning:   { title: "Learning",   ...L(["task", "tags", "palette"], ["properties"], ["trends"], ["alarms", "events"], { left: 280, right: 300, bottom: 220, side: 340 }, { left: "task", bottom: "trends", side: "alarms" }) }
};
const clone = o => JSON.parse(JSON.stringify(o));
const clampSize = (d, v) => Math.round(Math.min(LIMITS[d][1], Math.max(LIMITS[d][0], +v || LIMITS[d][0])));

/** Repairs any stored layout: unknown panels dropped, every panel placed at most once, sizes in range.
    A panel missing from a layout is hidden (that is how panels are hidden). */
export function normalize(lay, presetId) {
 const base = PRESETS[presetId] || PRESETS.build, out = clone({ docks: base.docks, size: base.size, front: base.front });
 if (lay && lay.docks) {
  const seen = new Set();
  for (const d of DOCKS) out.docks[d] = (Array.isArray(lay.docks[d]) ? lay.docks[d] : []).filter(p => PANELS[p] && !seen.has(p) && seen.add(p));
 }
 for (const d of DOCKS) out.size[d] = clampSize(d, lay && lay.size ? lay.size[d] : base.size[d]);
 for (const d of DOCKS) { const f = lay && lay.front ? lay.front[d] : base.front[d]; out.front[d] = out.docks[d].includes(f) ? f : out.docks[d][0] || null }
 return out
}
export const dockOf = (lay, p) => DOCKS.find(d => lay.docks[d].includes(p)) || null;
export const isShown = (lay, p) => !!dockOf(lay, p);
/** Show a hidden panel (in its default dock, or the left dock) and bring it to the front; hide it if shown. */
export function toggle(lay, p, presetId) {
 const n = normalize(lay, presetId), d = dockOf(n, p);
 if (d) { n.docks[d] = n.docks[d].filter(x => x !== p); if (n.front[d] === p) n.front[d] = n.docks[d][0] || null; return n }
 return show(n, p, presetId)
}
export function show(lay, p, presetId) {
 const n = normalize(lay, presetId); let d = dockOf(n, p);
 if (!d) { const pre = PRESETS[presetId] || PRESETS.build; d = DOCKS.find(x => pre.docks[x].includes(p)) || defaultDock(p); n.docks[d].push(p) }
 n.front[d] = p; return n
}
function defaultDock(p) { return ["trends"].includes(p) ? "bottom" : ["alarms", "events", "metrics", "history", "siminfo", "issues"].includes(p) ? "side" : p === "properties" ? "right" : "left" }
/** Move a panel to another dock (at the end) and bring it to the front there. */
export function move(lay, p, to, presetId) {
 if (!DOCKS.includes(to)) return normalize(lay, presetId);
 const n = normalize(lay, presetId), from = dockOf(n, p);
 if (from) { n.docks[from] = n.docks[from].filter(x => x !== p); if (n.front[from] === p) n.front[from] = n.docks[from][0] || null }
 n.docks[to].push(p); n.front[to] = p; return n
}
export function front(lay, d, p, presetId) { const n = normalize(lay, presetId); if (n.docks[d] && n.docks[d].includes(p)) n.front[d] = p; return n }
export function resize(lay, d, px, presetId) { const n = normalize(lay, presetId); if (LIMITS[d]) n.size[d] = clampSize(d, px); return n }
export function reset(presetId) { return normalize(null, presetId) }

/** Store of the four layouts, backed by a Storage-like object. */
export function createLayouts(storage, key = "looplab.layouts.v1") {
 let all = {}; try { all = JSON.parse(storage.getItem(key) || "{}") || {} } catch (_) { all = {} }
 const save = () => { try { storage.setItem(key, JSON.stringify(all)) } catch (_) { /* kept in memory */ } };
 return {
  get: id => normalize(all[id], id),
  set(id, lay) { all[id] = normalize(lay, id); save(); return all[id] },
  reset(id) { delete all[id]; save(); return reset(id) },
  resetAll() { all = {}; save() }
 }
}
