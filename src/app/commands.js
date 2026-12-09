/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Command system (no DOM). Every action the user can take is one command:
     { id, label, group, icon?, keys?: "Ctrl+S", desc?, run(ctx, args), when?(ctx) → true | "reason it is unavailable",
       checked?(ctx) → bool, hidden?(ctx) → bool, palette?: false }
   The ribbon, the application menu, keyboard shortcuts and the command palette all call run() here,
   so each action has exactly one implementation. */

/** Normalised key combination: modifiers in the order Ctrl, Shift, Alt, then the key ("Ctrl+Shift+P", "F1", "Space"). */
export function normCombo(s) {
 if (!s) return "";
 const parts = String(s).split("+").map(x => x.trim()).filter(Boolean); if (!parts.length) return "";
 let key = parts.pop(); const mods = new Set(parts.map(m => ({ control: "Ctrl", ctrl: "Ctrl", cmd: "Ctrl", meta: "Ctrl", shift: "Shift", alt: "Alt", option: "Alt" })[m.toLowerCase()] || m));
 key = keyName(key); if (["Ctrl", "Shift", "Alt", "Control", "Meta", "Cmd"].includes(key)) return "";
 return [...["Ctrl", "Shift", "Alt"].filter(m => mods.has(m)), key].join("+")
}
function keyName(k) {
 const m = { " ": "Space", spacebar: "Space", space: "Space", esc: "Escape", escape: "Escape", del: "Delete", delete: "Delete", backspace: "Backspace", enter: "Enter", return: "Enter", tab: "Tab",
  arrowup: "Up", arrowdown: "Down", arrowleft: "Left", arrowright: "Right", up: "Up", down: "Down", left: "Left", right: "Right", plus: "Plus", "=": "=", "-": "-", minus: "-", home: "Home", end: "End", pageup: "PageUp", pagedown: "PageDown" };
 const lk = String(k).toLowerCase(); if (m[lk]) return m[lk];
 if (/^f([1-9]|1[0-2])$/.test(lk)) return lk.toUpperCase();
 return k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)
}
/** Combination for a keyboard event (uses e.key; Shift+digit layouts are read from e.code). */
export function comboOf(e) {
 let k = e.key; if (!k || ["Control", "Shift", "Alt", "Meta"].includes(k)) return "";
 if (k === " ") k = "Space"; else if (k === "+") k = "Plus";
 else if (k.length === 1 && e.code && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
 else if (k.length === 1 && e.code && /^Digit\d$/.test(e.code)) k = e.code.slice(5);
 const mods = []; if (e.ctrlKey || e.metaKey) mods.push("Ctrl"); if (e.shiftKey) mods.push("Shift"); if (e.altKey) mods.push("Alt");
 return normCombo([...mods, k].join("+"))
}
/** Shortcuts that must keep working while the user types in a field (they never insert text). */
export const TYPING_SAFE = new Set(["Ctrl+S", "Ctrl+Shift+S", "Ctrl+O", "Ctrl+N", "Ctrl+Shift+P", "F1", "Ctrl+E", "Escape", "F5", "Shift+F5"]);
/** Combinations the browser or OS keeps for itself; they cannot be assigned. */
export const RESERVED = new Set(["Ctrl+W", "Ctrl+T", "Ctrl+Shift+T", "Ctrl+Shift+N", "Ctrl+Tab", "Ctrl+Shift+Tab", "Alt+F4", "Ctrl+Shift+I", "F12", "Ctrl+L", "Ctrl+Shift+Delete"]);

export function createCommands() {
 const map = new Map(); let overrides = {};
 const api = {
  /** Add or replace a command. */
  add(def) { if (!def || !def.id || typeof def.run !== "function") throw new Error("command needs id and run"); map.set(def.id, def); return api },
  get: id => map.get(id),
  all: () => [...map.values()],
  /** {enabled, reason, checked, hidden} for the current context. */
  state(id, ctx) {
   const c = map.get(id); if (!c) return { enabled: false, reason: "Unknown command", checked: false, hidden: true };
   let w = true; try { w = c.when ? c.when(ctx) : true } catch (e) { w = "Not available here" }
   const enabled = w === true; let checked = false, hidden = false;
   try { checked = !!(c.checked && c.checked(ctx)) } catch (_) { /* treat as unchecked */ }
   try { hidden = !!(c.hidden && c.hidden(ctx)) } catch (_) { /* treat as shown */ }
   return { enabled, reason: enabled ? "" : (typeof w === "string" ? w : "Not available here"), checked, hidden }
  },
  /** Runs a command if it is available. Returns {ok, reason?, value?}. */
  run(id, ctx, args) {
   const c = map.get(id); if (!c) return { ok: false, reason: "Unknown command" };
   const s = api.state(id, ctx); if (!s.enabled) return { ok: false, reason: s.reason };
   return { ok: true, value: c.run(ctx, args) }
  },
  /* ---- shortcuts ---- */
  setOverrides(o) { overrides = { ...(o || {}) } },
  overrides: () => ({ ...overrides }),
  /** Effective shortcut of a command ("" when it has none). An override of "" removes the default. */
  keyOf(id) { if (id in overrides) return normCombo(overrides[id]); const c = map.get(id); return c && c.keys ? normCombo(c.keys) : "" },
  /** Command bound to a combination, or null. */
  byKey(combo) { const k = normCombo(combo); if (!k) return null; for (const c of map.values()) if (api.keyOf(c.id) === k) return c.id; return null },
  /** Groups of commands sharing one combination: [{combo, ids}]. */
  conflicts() { const by = {}; for (const c of map.values()) { const k = api.keyOf(c.id); if (k) (by[k] = by[k] || []).push(c.id) } return Object.entries(by).filter(([, v]) => v.length > 1).map(([combo, ids]) => ({ combo, ids })) },
  /** Checks a proposed shortcut: {ok, reason?, clash?: id}. */
  checkKey(id, combo) {
   const k = normCombo(combo); if (!k) return { ok: true };
   if (RESERVED.has(k)) return { ok: false, reason: `${k} is kept by the browser or Windows` };
   if (!/^(Ctrl|Alt|F\d)/.test(k) && !["Delete", "Space", "Escape"].includes(k) && !/^Shift\+F\d/.test(k)) return { ok: false, reason: "Use Ctrl or Alt with a letter, or a function key" };
   const other = api.byKey(k); if (other && other !== id) return { ok: false, reason: `Already used by “${map.get(other).label}”`, clash: other };
   return { ok: true }
  },
  /* ---- palette search ---- */
  /** Ranked matches for a query; each {id, label, group, keys, enabled, reason, score}. */
  search(q, ctx, limit = 40) {
   const out = [];
   for (const c of map.values()) {
    if (c.palette === false) continue; const st = api.state(c.id, ctx); if (st.hidden) continue;
    const sc = score(q, c); if (sc <= 0) continue;
    out.push({ id: c.id, label: c.label, group: c.group || "", keys: api.keyOf(c.id), enabled: st.enabled, reason: st.reason, score: sc + (st.enabled ? 0.5 : 0) })
   }
   return out.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit)
  }
 };
 return api
}

/** Match score: every query word must appear (as a word start, a substring, or in order as initials) in the label,
    group or keywords. Higher is better; 0 means no match. */
export function score(q, c) {
 const words = String(q || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
 if (!words.length) return 1;
 const label = c.label.toLowerCase(), hay = `${label} ${(c.group || "").toLowerCase()} ${(c.words || "").toLowerCase()}`;
 let s = 0;
 for (const w of words) {
  if (new RegExp(`(^|[^a-z0-9])${esc(w)}`).test(label)) s += 3;
  else if (label.includes(w)) s += 2;
  else if (new RegExp(`(^|[^a-z0-9])${esc(w)}`).test(hay)) s += 1.5;
  else if (hay.includes(w)) s += 1;
  else if (initials(label).startsWith(w)) s += 1;
  else return 0
 }
 if (label.startsWith(words.join(" "))) s += 2;
 return s
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const initials = s => s.split(/[^a-z0-9]+/).filter(Boolean).map(w => w[0]).join("");
