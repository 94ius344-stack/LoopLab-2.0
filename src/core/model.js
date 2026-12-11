/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Flowsheet data model: sheets, units, streams, signals, runtime state, tags. */
import { PATM, cOf } from "./constants.js";
import { modelOf } from "./models.js";
import { pHOfComp } from "./acidbase.js";
import { TYPES, INSTR, vmax } from "./types.js";
import { equip } from "../equipment/registry.js";
import { resetRules } from "./rules.js";
import { initReactor } from "../physics/reactor.js";

export function newSheet(name) { return { name: name || "Untitled flowsheet", units: [], streams: [], signals: [], t: 0, n: 1, trend: [] } }
export function nid(fs, p) { return p + (fs.n++) }
export function addUnit(fs, type, x, y, p, tag) { const u = { id: nid(fs, "u"), type, x, y, tag: tag || "", p: { ...TYPES[type].p, ...(p || {}) }, s: {} }; fs.units.push(u); if (!u.tag) u.tag = autoTag(fs, u); initState(u); return u }
export function addStream(fs, a, ap, b, bp) { const s = { id: nid(fs, "s"), a: [a.id, ap], b: [b.id, bp], s: { F: 0, T: 20, c: 0, x: 0, P: PATM } }; fs.streams.push(s); return s }
/** Connect a signal. An input port takes one signal, so an existing wire into b.bp is replaced. */
export function addSignal(fs, a, ap, b, bp) { fs.signals = fs.signals.filter(g => !(g.b[0] === b.id && g.b[1] === bp)); const g = { id: nid(fs, "g"), a: [a.id, ap], b: [b.id, bp] }; fs.signals.push(g); return g }
export function unitBy(fs, id) { return fs.units.find(u => u.id === id) }
export function byTag(fs, tag) { return fs.units.find(u => u.tag === tag) }
export { vmax };

/** Create missing runtime state; `force` resets it (start of run, repair, reset). */
export function initState(u, force) {
 const s = u.s || (u.s = {}), T = u.type, m = equip(T);
 if (m && m.init) m.init(u, s, force);
 if (T === "cstr" && (force || s.V === undefined)) initReactor(u);
 if (T === "drum" && (force || s.P === undefined)) { s.P = u.p.P0 + PATM; s.T = 20; s.c = 0; s.x = 0 }
 if (TYPES[T].node === "junc" && (force || s.P === undefined)) { s.P = PATM + 0.5; s.T = 20; s.c = 0; s.x = 0 }
 if (T === "pid" && (force || s.I === undefined)) { s.I = u.p.op; s.out = { op: u.p.op } }
 if (force && T === "tx") { delete s.dq; delete s.dv; delete s.sk; delete s.nz }
 if (force && T === "trip") { s.tr = false; s.dt = 0 }
 if (force && T === "psv") { s.burst = false; s.lift = false }
 if (force && T === "filter") s.k = 1;
 if (force && T === "drum") s.rup = false;
 if (force && T === "drum") s.vent = 0;
 if (force && m && m.reset) m.reset(u, s);
 if (force) { if (T === "pump" || T === "comp") delete s.spd; if (T === "heater" || T === "furnace") for (const k of ["Th", "He", "w", "vf", "Tw", "coke", "fail"]) delete s[k]; if (T === "logic") { s.ton = s.toff = 0; s.q = false } if (T === "dead" || T === "rlim" || T === "wave" || T === "onoff") { delete s.buf; delete s.y; delete s.k; delete s.r; delete s.k0; s.tt = 0; s.h = 0; s.q = false; s.n = 0 } }
 if (!s.out) s.out = {};
}
/** Start of a run: events are undone, every unit and pipe starts afresh. */
export function initAll(fs) { resetRules(fs); fs.units.forEach(u => initState(u, true)); if (modelOf(fs).pH === "eq") eqStart(fs); fs.streams.forEach(s => s.s = { F: 0, T: 20, c: 0, x: 0, P: PATM }); fs.t = 0 }

/* pH model "eq": a vessel that starts with a composition takes its pH from it, at its own temperature (acidbase.js) */
function eqStart(fs) { for (const u of fs.units) { const s = u.s; if (s && s.cq && s.T !== undefined) { const p = pHOfComp(s.cq, s.T); if (p !== undefined) s.c = cOf(p) } } }
/* ---------- tags (ISA-5.1 style) ---------- */
export function loopNo(fs) { let m = 100; for (const u of fs.units) { if (!INSTR.has(u.type) || /^HV-/.test(u.tag || "")) continue; const r = /-(\d+)/.exec(u.tag || ""); if (r) m = Math.max(m, +r[1]) } return m + 1 }
export function eqPre(u) { if (u.type === "tank") return u.p.style === "reactor" ? "R" : "TK"; return TYPES[u.type].pre }
export function nextNo(fs, pre) { let m = 100; const re = new RegExp("^" + pre + "-(\\d+)$"); for (const u of fs.units) { const r = re.exec(u.tag || ""); if (r) m = Math.max(m, +r[1]) } return m + 1 }
export function autoTag(fs, u) {
 if (u.p.pre) return `${u.p.pre}-${INSTR.has(u.type) ? loopNo(fs) : nextNo(fs, u.p.pre)}`;
 if (u.type === "tx") return `${u.p.k}-${loopNo(fs)}`;
 if (u.type === "pid") return `XIC-${loopNo(fs)}`;
 if (INSTR.has(u.type)) return `${TYPES[u.type].pre}-${loopNo(fs)}`;
 if (u.type === "feed") return "S-" + fs.units.filter(x => x.type === "feed").length;
 if (u.type === "product") return "OUT-" + fs.units.filter(x => x.type === "product").length;
 const pre = eqPre(u); return `${pre}-${nextNo(fs, pre)}`
}
