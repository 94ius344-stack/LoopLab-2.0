/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Alarm system: what the operator sees of the alarm conditions (alarms.js).
   An alarm is on the list while it is active, and after that until it is acknowledged:
     new (active, not acknowledged) → acknowledged → normal
     new → cleared (normal again, not acknowledged) → acknowledged → normal
   H and HH of one transmitter are one alarm that becomes more serious: going from H to HH is announced again, going back is not.
   Not announced: shelved (by the operator, for a time), suppressed (low alarms while a chosen machine stands still) and
   out of service (by the engineer). None of this reaches the process: trips, switches and scoring read the conditions.
   One system belongs to one sheet (alarmSystem(fs)) and is not saved with it. All times are process time, seconds. */
import { VARS } from "../core/constants.js";
import { pumpRunning } from "../physics/pumps.js";
import { alarms } from "./alarms.js";

export const PRI = { 1: "Critical", 2: "High", 3: "Low" };
/** Alarm settings of a transmitter that has none of its own: deadband % of range, on and off delay s, priority of H/L and HH/LL. */
export const ALM = { adb: 1, adl: 2, aof: 0, prh: 3, prhh: 2 };
export const alarmSet = (u, k) => typeof u.p[k] === "number" && isFinite(u.p[k]) ? u.p[k] : ALM[k];
export const SHELVE = [300, 900, 3600];
export const FLOOD = { on: 10, off: 5, win: 600 }, CHATTER = { n: 3, win: 60 }, STALE = 1800, RESTART = 15;
const KEEP = { log: 500, raises: 3000, undo: 300 };

const WORD = { H: "high", HH: "very high", L: "low", LL: "very low" };
/* Alarms of equipment: text and priority. A regulator that opens (OPEN) is doing its job, so it is no alarm here. */
const EQ = {
 RUPTURED: ["Vessel ruptured", 1], OVERHEATED: ["Overheated", 1], OVERFLOW: ["Tank overflows", 1], FULL: ["Reactor is full and overflows", 1], "STIRRER STOPPED": ["Stirrer stopped by a fault or trip", 2], BURST: ["Rupture disc burst", 2], LIFTING: ["Relief valve open", 2],
 TRIP: ["Safety trip active", 2], TRIPPED: ["Stopped by a fault", 2], INTERLOCK: ["Interlock active", 3], BYPASSED: ["Trip bypassed", 3], BOILING: ["Liquid boils", 3],
 "BAD PV": ["No valid reading", 3], "OUT OF RANGE": ["Reading out of range", 3], "DRY RUN": ["Runs without liquid", 2],
 "TUBE RUPTURED": ["Furnace tube ruptured", 1], "ELEMENT BURNT OUT": ["Heater element burnt out", 1], COKING: ["Coil is coking", 2]
};
/** The alarm conditions of this moment, each with a key that stays the same while it lasts. */
export function conditions(fs) {
 const out = [];
 for (const a of alarms(fs)) {
  const u = fs.units.find(x => x.id === a.id), k = a.m.slice(u.tag.length + 1);
  if (WORD[k]) { const V = VARS[u.p.v] || VARS.F, two = k.length > 1; out.push({ key: `${u.id}:${k[0]}`, id: u.id, tag: u.tag, k, lvl: k.length, pri: alarmSet(u, two ? "prhh" : "prh"), text: `${V.n} ${WORD[k]}`, v: u.s.v, lim: u.p[k.toLowerCase()], un: V.u, d: V.d }) }
  else if (EQ[k]) { const bad = k === "BAD PV" || k === "OUT OF RANGE"; out.push({ key: `${u.id}:${bad ? "bad" : k}`, id: u.id, tag: u.tag, k, lvl: 1, pri: EQ[k][1], text: EQ[k][0] }) }
 }
 return out
}

const SYS = new WeakMap();
export function alarmSystem(fs) { let s = SYS.get(fs); if (!s) { s = createAlarms(); SYS.set(fs, s) } return s }
/** The process goes on in another sheet object: undo, or (t given) a return to process time t. */
export function moveAlarms(from, to, t) { const s = SYS.get(from); if (!s) return; SYS.set(to, s); if (t !== undefined) s.rewind(t) }

export function createAlarms() {
 let st, log, raises, acks, undo, t0, last, horn, dirty;
 const fresh = () => ({ rec: {}, shelf: {}, sup: {}, flood: false, floodSec: 0, peak: 0 });
 function reset() { st = fresh(); log = []; raises = []; acks = []; undo = []; t0 = null; last = null; horn = 0; dirty = false }
 reset();
 const put = (t, e, r, x = {}) => { log.push({ t, e, pri: r.pri, tag: r.tag, text: r.text, ...(r.v !== undefined ? { v: r.v, lim: r.lim, un: r.un, d: r.d } : {}), ...x }); if (log.length > KEEP.log) log.shift(); dirty = true };
 const keep = () => { if (!dirty) return; dirty = false; undo.push({ t: last, st: JSON.stringify(st) }); if (undo.length > KEEP.undo) undo.shift() };
 const vis = r => !r.hid, all = () => Object.values(st.rec), fresh1 = r => vis(r) && !r.ack;
 const quiet = () => { if (!all().some(fresh1)) horn = 0 };
 const drop = r => { delete st.rec[r.key]; dirty = true };
 const in10 = t => { let n = 0; for (let i = raises.length - 1; i >= 0 && raises[i].t > t - FLOOD.win; i--) n++; return n };

 /** Why a condition is not announced, or "". */
 function hidden(fs, c, t) {
  const u = fs.units.find(x => x.id === c.id);
  if (u.type === "tx" && u.p.aos) return "oos";
  if (u.type === "tx" && u.p.sup && (c.k === "L" || c.k === "LL") && st.sup[u.p.sup] !== undefined && t - st.sup[u.p.sup] < RESTART) return "sup";
  const s = st.shelf[c.key]; if (!s) return "";
  if (c.lvl <= s.lvl && c.pri >= s.pri) return "shelf";
  delete st.shelf[c.key]; put(t, "UNSHELVED", c, { note: "It became more serious" }); return ""
 }
 /** Takes over the process state. Call it after every step; a second call at the same time does nothing. */
 function tick(fs) {
  const t = fs.t; if (t === last) return; if (last !== null && t < last - 1e-6) reset();
  if (t0 === null) t0 = t; const dt = last === null ? 0 : t - last; last = t;
  const calm = !all().some(r => vis(r) && r.act), news = [];
  for (const u of fs.units) if (u.type === "tx" && u.p.sup) { const m = fs.units.find(x => x.id === u.p.sup); if (m && (m.type === "pump" || m.type === "comp") && !pumpRunning(m)) st.sup[m.id] = t }
  for (const k in st.shelf) if (t >= st.shelf[k].until) { const s = st.shelf[k]; delete st.shelf[k]; put(t, "UNSHELVED", s, { note: "Time is over" }) }
  const seen = new Set();
  for (const c of conditions(fs)) {
   seen.add(c.key); const hid = hidden(fs, c, t); let r = st.rec[c.key];
   const say = () => { Object.assign(r, c, { act: true, ack: false, t0: t, first: false }); delete r.t1; if (!hid) news.push(r) };
   if (!r) { r = st.rec[c.key] = { hid }; dirty = true; say() }
   else if (!r.act || c.lvl > r.lvl || (r.hid && !hid)) { r.hid = hid; dirty = true; say() }
   else {
    if (c.lvl < r.lvl) { Object.assign(r, { k: c.k, lvl: c.lvl, pri: c.pri, text: c.text, lim: c.lim, v: c.v }); if (!hid) put(t, "LOWER", r); dirty = true }
    if (c.pri !== r.pri || c.tag !== r.tag) { r.pri = c.pri; r.tag = c.tag; dirty = true }
    if (hid !== r.hid) { r.hid = hid; dirty = true }
   }
  }
  for (const r of all()) if (r.act && !seen.has(r.key)) { r.act = false; r.t1 = t; r.first = false; if (vis(r)) put(t, "CLEARED", r, { v: undefined }); dirty = true; if (r.ack || !vis(r)) drop(r) }
  for (const r of news) { put(t, "ALARM", r); raises.push({ t, key: r.key, tag: r.tag, text: r.text, pri: r.pri }); if (raises.length > KEEP.raises) raises.shift(); horn = horn ? Math.min(horn, r.pri) : r.pri }
  if (calm && news.length === 1) news[0].first = true;
  const n = in10(t); st.peak = Math.max(st.peak, n);
  if (!st.flood && n > FLOOD.on) { st.flood = true; put(t, "FLOOD", { pri: 0, tag: "", text: `More than ${FLOOD.on} alarms in 10 min` }) } else if (st.flood && n < FLOOD.off) { st.flood = false; put(t, "FLOOD END", { pri: 0, tag: "", text: "Alarm flood is over" }) }
  if (st.flood) st.floodSec += dt; quiet(); keep()
 }

 function ack(key) {
  const r = st.rec[key]; if (!r || !fresh1(r)) return false; r.ack = true; r.first = r.first && r.act; acks.push({ t: last, s: last - r.t0 }); if (acks.length > KEEP.raises) acks.shift();
  put(last, "ACKNOWLEDGED", r, { v: undefined, note: `After ${Math.round(last - r.t0)} s` }); if (!r.act) drop(r); quiet(); keep(); return true
 }
 /** Hides an alarm for secs of process time. Returns "" or the reason why not. */
 function shelve(key, secs) {
  const r = st.rec[key]; if (!r || !vis(r)) return "This alarm is no longer on the list"; if (r.pri === 1) return "Critical alarms cannot be shelved"; if (!SHELVE.includes(secs)) return "Choose a time from the list";
  st.shelf[key] = { key, id: r.id, tag: r.tag, text: r.text, pri: r.pri, lvl: r.lvl, t: last, until: last + secs }; put(last, "SHELVED", r, { v: undefined, note: `For ${secs / 60} min` });
  if (r.act) { r.hid = "shelf"; r.ack = true; r.first = false } else drop(r); quiet(); keep(); return ""
 }
 /** Back on the list: an alarm that is still active is announced again at the next step. */
 function unshelve(key) { const s = st.shelf[key]; if (!s) return false; delete st.shelf[key]; put(last, "UNSHELVED", s, { note: "By the operator" }); const r = st.rec[key]; if (r && r.act && r.hid === "shelf") { r.hid = ""; r.ack = false; r.t0 = last; put(last, "ALARM", r); raises.push({ t: last, key, tag: r.tag, text: r.text, pri: r.pri }); horn = horn ? Math.min(horn, r.pri) : r.pri } keep(); return true }

 function rewind(t) {
  while (undo.length && undo[undo.length - 1].t > t + 1e-6) undo.pop();
  st = undo.length ? JSON.parse(undo[undo.length - 1].st) : fresh(); const old = x => x.t <= t + 1e-6;
  log = log.filter(old); raises = raises.filter(old); acks = acks.filter(old); last = t; if (t0 !== null && t0 > t) t0 = t; horn = 0; dirty = false
 }

 const order = (a, b) => (a.act === b.act ? 0 : a.act ? -1 : 1) || a.ack - b.ack || a.pri - b.pri || b.t0 - a.t0;
 return {
  tick, ack, shelve, unshelve, rewind, reset,
  ackAll: () => all().filter(fresh1).map(r => r.key).filter(ack).length,
  /** Stops the horn; the next new alarm starts it again. */
  silence: () => { horn = 0 }, horn: () => horn,
  /** Alarms on the list: active or not yet acknowledged, not hidden. */
  list: () => all().filter(vis).sort(order),
  shelved: () => Object.values(st.shelf).map(s => ({ ...s, act: !!(st.rec[s.key] && st.rec[s.key].act) })).sort((a, b) => a.until - b.until),
  /** Active alarms that the design or the engineer keeps off the list. */
  hidden: () => all().filter(r => r.act && (r.hid === "sup" || r.hid === "oos")),
  log: () => log, flood: () => st.flood, now: () => last,
  stats() {
   const t = last ?? 0, T = t0 === null ? 0 : t - t0, by = { 1: 0, 2: 0, 3: 0 }, K = new Map();
   for (const r of raises) { by[r.pri]++; const x = K.get(r.key) || { key: r.key, tag: r.tag, text: r.text, n: 0, ts: [], chat: false }; x.n++; x.text = r.text; x.ts.push(r.t); if (x.ts.length >= CHATTER.n && r.t - x.ts[x.ts.length - CHATTER.n] <= CHATTER.win) { x.chat = true; x.lastChat = r.t } K.set(r.key, x) }
   const L = [...K.values()].sort((a, b) => b.n - a.n);
   return { time: T, total: raises.length, last10: in10(t), peak10: st.peak, floodPct: T > 0 ? st.floodSec / T * 100 : 0, by, top: L.slice(0, 5).map(({ key, tag, text, n }) => ({ key, tag, text, n })), chatter: L.filter(x => x.chat).map(({ key, tag, text, lastChat }) => ({ key, tag, text, t: lastChat })),
    stale: all().filter(r => vis(r) && r.act && t - r.t0 >= STALE).map(r => ({ key: r.key, tag: r.tag, text: r.text, s: t - r.t0 })), ackN: acks.length, ackAvg: acks.length ? acks.reduce((a, x) => a + x.s, 0) / acks.length : null, ackMax: acks.length ? Math.max(...acks.map(x => x.s)) : null, waiting: all().filter(fresh1).length }
  }
 }
}

const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** Alarm history as CSV. Text that a spreadsheet would read as a formula gets a leading apostrophe. */
export function logCSV(log) {
 const q = s => { s = String(s ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }, n = v => Number.isFinite(v) ? String(+v.toFixed(4)) : "";
 return ["Process time s,Process time,Event,Priority,Tag,Alarm,Value,Limit,Unit,Note", ...log.map(e => [e.t.toFixed(1), clock(e.t), e.e, PRI[e.pri] || "", q(e.tag), q(e.text), n(e.v), e.v === undefined ? "" : n(e.lim), e.v === undefined ? "" : q(e.un), q(e.note)].join(","))].join("\r\n")
}
