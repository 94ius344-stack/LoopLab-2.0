/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Events: situations the user builds, stored with the project as fs.events. They act on the process only through its
   ordinary values, faults and utilities, so every consequence comes from the simulation, not from a script.
     { id, n: name, on: true,
       at: s | null               not before this process time
       after: id | "", dly: s     only after another event has happened, this much later
       when: [{tag, k, op, x}]    conditions on points (core/points.js), all or any of them
       any: false, hold: s        how long the conditions must last
       rep: false                 may happen again once its conditions have cleared
       do: [ { k: "set",   tag, f, v, r, d }     operating value, as a step or over r seconds
             { k: "fault", tag, f, p, d }        fault class (core/faults.js) with its settings
             { k: "fix",   tag, d }              repairs the unit
             { k: "util",  f, v, d }             utility on or off
             { k: "note",  v, d } ] }            text in the event log; d = delay in seconds
   One event can have many actions, and an action can lead to the conditions of another event.
   Runtime state is fs.s (never saved as design): ev, q (delayed actions), rmp (ramps), orig (values before any event),
   flt (faults set by events), util. resetRules puts the sheet back as it was designed. */
import { byTag, unitBy } from "./model.js";
import { OPERATING } from "./types.js";
import { FAULTS, setFault, repair } from "./faults.js";
import { valueAt, pointOf } from "./points.js";

export const UTILS = { power: "Electrical power", air: "Instrument air", cw: "Cooling water" };
const EXTRA = { feed: ["pH", "x", "cp", "str"], cooler: ["Tcw"], heater: [], drum: [] };
/** Values of a unit an event may change. */
export const settable = u => [...(OPERATING[u.type] || []), ...(EXTRA[u.type] || [])];
export const MAX_RULES = 60;
const OPS = { ">": (a, b) => a > b, "<": (a, b) => a < b };

export const stateOf = fs => fs.s || (fs.s = { ev: {}, q: [], rmp: [], orig: {}, flt: [], util: {} });
export const utilOff = (fs, k) => !!(fs.s && fs.s.util && fs.s.util[k] === false);
export function setUtil(fs, k, on) { stateOf(fs).util[k] = !!on }

function keep(S, u, f) { const k = `${u.id}|${f}`; if (!(k in S.orig)) S.orig[k] = u.p[f] === undefined ? null : u.p[f] }
/** Does one action now. Returns the text for the log, or "" when it did not apply. */
function perform(fs, a) {
 const S = stateOf(fs), u = a.tag ? byTag(fs, a.tag) : null;
 if (a.k === "note") return { l: String(a.v) };
 if (a.k === "util") { if (!UTILS[a.f]) return null; S.util[a.f] = !!a.v; return { l: `${UTILS[a.f]} ${a.v ? "restored" : "lost"}` } }
 if (!u) return null;
 if (a.k === "fault") { const F = FAULTS[a.f]; if (!F || F.on !== u.type) return null; setFault(u, a.f, fs.t, a.p); if (!S.flt.includes(u.id)) S.flt.push(u.id); return { l: `${u.tag}: ${F.l.toLowerCase()}`, fault: { tag: u.tag, k: a.f } } }
 if (a.k === "fix") { if (!u.fault) return null; repair(u); return { l: `${u.tag} repaired`, fixed: u.tag } }
 if (a.k === "set") {
  if (!settable(u).includes(a.f)) return null; keep(S, u, a.f); if (a.f === "sp" && u.p.nosp) { keep(S, u, "nosp"); u.p.nosp = false }
  if ((u.type === "feed" && ["F", "P", "T"].includes(a.f)) || (u.type === "product" && a.f === "P")) { const d = "d" + a.f; if (!isFinite(u.p[d])) { keep(S, u, d); u.p[d] = u.p[a.f] } }   // the design value stays visible (materials.js)
  S.rmp = S.rmp.filter(r => r.id !== u.id || r.f !== a.f);
  if (a.r > 0 && typeof a.v === "number" && typeof u.p[a.f] === "number") S.rmp.push({ id: u.id, f: a.f, v0: u.p[a.f], v1: a.v, t0: fs.t, t1: fs.t + a.r });
  else { u.p[a.f] = a.v; if (a.f === "mode") u.s.shed = false }
  return { l: `${u.tag} ${WORD[a.f] || a.f} ${typeof a.v === "boolean" ? (a.v ? "on" : "off") : a.v}${a.r > 0 ? ` over ${a.r} s` : ""}`, set: true }
 }
 return null
}
function due(fs, cmp, e, st, dt) {
 if (e.at != null && fs.t < e.at - 1e-9) return false;
 if (e.after) { const p = fs.s.ev[e.after]; if (!p || !p.n || fs.t < p.t + (e.dly || 0) - 1e-9 || (e.rep && st.n && p.t <= st.t)) return false }
 const W = e.when || []; if (!W.length) return !st.n || (e.rep && !!e.after);
 const R = W.map(w => { const v = valueAt(fs, cmp, w.tag, w.k); return v !== undefined && !!OPS[w.op] && OPS[w.op](v, w.x) }), ok = e.any ? R.some(Boolean) : R.every(Boolean);
 if (!ok) { st.h = 0; st.arm = true; return false }
 if (st.n && !(e.rep && st.arm)) return false;
 st.h = (st.h || 0) + dt; return st.h >= (e.hold || 0) - 1e-9
}
/** Call before each step of a live run (not while settling or tuning). Returns what happened: [{l, e: event name, fault?, set?}]. */
export function fireRules(fs, cmp, dt = 0.1) {
 const L = fs.events; if ((!L || !L.length) && !fs.s) return []; const S = stateOf(fs), out = [];
 for (const e of L || []) {
  if (e.on === false) continue; const st = S.ev[e.id] || (S.ev[e.id] = { n: 0, t: 0, h: 0, arm: true });
  if (!due(fs, cmp, e, st, dt)) continue;
  st.n++; st.t = fs.t; st.h = 0; st.arm = false;
  for (const a of e.do || []) S.q.push({ t: fs.t + (a.d || 0), a, e: e.id, n: e.n })
 }
 if (S.q.length) { const now = S.q.filter(x => x.t <= fs.t + 1e-9); if (now.length) { S.q = S.q.filter(x => x.t > fs.t + 1e-9); for (const x of now) { const r = perform(fs, x.a); if (r) out.push({ ...r, e: x.n, id: x.e }) } } }
 if (S.rmp.length) S.rmp = S.rmp.filter(r => { const u = unitBy(fs, r.id); if (!u) return false; const f = Math.min(1, (fs.t + dt - r.t0) / (r.t1 - r.t0)); u.p[r.f] = r.v0 + (r.v1 - r.v0) * f; return f < 1 });
 return out
}
/* operating values as they read in the event log */
const WORD = { F: "flow", P: "pressure", T: "temperature", q: "duty", open: "opening", on: "running", spd: "speed", sp: "set point", op: "output", byp: "bypass", R: "ratio", x: "composition", cp: "heat capacity", Tcw: "coolant temperature", str: "strength", kc: "gain", ti: "integral time", td: "derivative time" };
/** Makes an event happen at the next step, whatever its conditions. */
export function triggerRule(fs, e) { const S = stateOf(fs); S.ev[e.id] = { n: 1 + (S.ev[e.id]?.n || 0), t: fs.t, h: 0, arm: false }; for (const a of e.do || []) S.q.push({ t: fs.t + (a.d || 0), a, e: e.id, n: e.n }) }
/** Undoes everything events did: values, faults, utilities, and their history. */
export function resetRules(fs) {
 const S = fs.s; if (!S) return;
 for (const k in S.orig || {}) { const i = k.indexOf("|"), u = unitBy(fs, k.slice(0, i)); if (u) { if (S.orig[k] === null) delete u.p[k.slice(i + 1)]; else u.p[k.slice(i + 1)] = S.orig[k] } }
 for (const id of S.flt || []) { const u = unitBy(fs, id); if (u && u.fault) repair(u) }
 delete fs.s
}
/** A unit was renamed: events follow it. */
export function renameInRules(rules, from, to) { for (const e of rules || []) { for (const w of e.when || []) if (w.tag === from) w.tag = to; for (const a of e.do || []) if (a.tag === from) a.tag = to } }
/** Next free event id. */
export const ruleId = rules => "e" + (1 + Math.max(0, ...(rules || []).map(e => +String(e.id).slice(1) || 0)));

const fin = (v, d, lo = 0, hi = 1e6) => typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
const txt = (v, n) => String(v ?? "").slice(0, n);
/** Clean copy of events from a file. Wrong entries are dropped; a tag that does not exist is kept and reported by checkRules. */
export function cleanRules(raw) {
 if (!Array.isArray(raw)) return []; const ids = new Set(), out = [];
 for (const r of raw.slice(0, MAX_RULES)) {
  if (!r || typeof r !== "object" || !/^e\d+$/.test(r.id) || ids.has(r.id)) continue; ids.add(r.id);
  const when = (Array.isArray(r.when) ? r.when : []).slice(0, 8).filter(w => w && OPS[w.op] && typeof w.x === "number" && isFinite(w.x)).map(w => ({ tag: txt(w.tag, 24), k: txt(w.k, 8), op: w.op, x: w.x }));
  const act = (Array.isArray(r.do) ? r.do : []).slice(0, 20).map(a => {
   if (!a || typeof a !== "object") return null; const d = fin(a.d, 0);
   if (a.k === "note") return { k: "note", v: txt(a.v, 160), d }; if (a.k === "util") return UTILS[a.f] ? { k: "util", f: a.f, v: !!a.v, d } : null; if (a.k === "fix") return { k: "fix", tag: txt(a.tag, 24), d };
   if (a.k === "fault") { const F = FAULTS[a.f]; if (!F) return null; const p = {}; for (const k in F.p) if (a.p && typeof a.p[k] === "number" && isFinite(a.p[k])) p[k] = a.p[k]; return { k: "fault", tag: txt(a.tag, 24), f: a.f, p, d } }
   if (a.k === "set") { const v = a.v; return typeof v === "boolean" || (typeof v === "number" && isFinite(v)) || ["MAN", "AUTO", "CAS"].includes(v) ? { k: "set", tag: txt(a.tag, 24), f: txt(a.f, 8), v, r: fin(a.r, 0), d } : null }
   return null }).filter(Boolean);
  out.push({ id: r.id, n: txt(r.n || "Event", 60), on: r.on !== false, at: typeof r.at === "number" && isFinite(r.at) ? Math.max(0, r.at) : null, after: /^e\d+$/.test(r.after) ? r.after : "", dly: fin(r.dly, 0), when, any: !!r.any, hold: fin(r.hold, 0), rep: !!r.rep, do: act })
 }
 for (const e of out) if (e.after && (!ids.has(e.after) || e.after === e.id)) e.after = "";
 return out
}
/** Problems in plain words: [{id, m}]. */
export function checkRules(fs, rules = fs.events) {
 const bad = [], E = (e, m) => bad.push({ id: e.id, m: `${e.n}: ${m}` });
 for (const e of rules || []) {
  if (!(e.do || []).length) E(e, "nothing happens yet, add an action");
  if (e.at == null && !e.after && !(e.when || []).length) E(e, "no time or condition is set, so it happens at once");
  for (const w of e.when || []) { const u = byTag(fs, w.tag); if (!u) E(e, `there is no ${w.tag || "unit"} on the sheet`); else if (!pointOf(u, w.k)) E(e, `${w.tag} has no such value`) }
  for (const a of e.do || []) {
   if (a.k === "note" || a.k === "util") continue; const u = byTag(fs, a.tag); if (!u) { E(e, `there is no ${a.tag || "unit"} on the sheet`); continue }
   if (a.k === "fault" && (!FAULTS[a.f] || FAULTS[a.f].on !== u.type)) E(e, `that fault does not apply to ${a.tag}`);
   if (a.k === "set" && !settable(u).includes(a.f)) E(e, `${a.tag} has no operating value "${a.f}"`);
   if (a.k === "set" && settable(u).includes(a.f) && u.p[a.f] !== undefined && typeof a.v !== typeof u.p[a.f]) E(e, `the value for ${a.tag} is of the wrong kind`)
  }
 }
 return bad
}
