/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The run of an assignment or exam, live and in replay. It holds the policy, the action log, the statistics and the cost
   meter. The field crew remains for exam files made before 2.0.0-beta.2 only.
   Live:   commit(fs, run) before each batch of steps: compares the sheet with the last accepted state, puts back whatever
           the policy does not allow, logs the rest. Then step, run.n++, tick(fs, cmp, run).
   Replay: act(fs, cmp, run, entry) applies a log entry under the same policy.
   Log entries (n = step number at which they apply):
     {n, tag, w: "p"|"s", f, v}      a value was changed
     {n, add: {id,type,tag,x,y,flip,p}} {n, del: id} {n, mv: [id,x,y,flip]}   equipment the student added
     {n, ren: [id, tag]}                                                      a new tag for it
     {n, link: {id,k,a:[id,port],b:[id,port]}} {n, cut: id}                   connections the student added
     {n, check: tag} {n, work: [tag, job]}                                    field crew */
import { byTag, unitBy, initState } from "../core/model.js";
import { TYPES } from "../core/types.js";
import { valueAt } from "../core/points.js";
import { alarms } from "../safety/alarms.js";
import { LIM } from "../storage/import-export.js";
import { canSet, canAdd, canLink, canMaintain } from "./policy.js";
import { ACTIONS, CHECK_TIME, WORK_TIME, jobsFor, checkable, fieldReport, doJob } from "./maintenance.js";
import { startReq, tickReq, isReq } from "../assessment/requirements.js";
import { createMeter, meterStep, EFF } from "../economics/meter.js";

export const DT = 0.1, GRACE = 120, MAX_ADD = 40, CALM = 120;
export const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };
const S_FIELDS = ["I", "shed", "tr"];                     // runtime state an operator can change (bumpless OP, shed flag, trip reset)
const prim = v => v === null || ["number", "string", "boolean"].includes(typeof v);
const key = o => o.a.join(":") + ">" + o.b.join(":");

/** Operator-changeable values of the whole sheet: every primitive parameter plus a few state fields. */
export function opState(fs) {
 const m = new Map();
 for (const u of fs.units) {
  for (const k in u.p) if (prim(u.p[k])) m.set(`${u.tag}|p|${k}`, u.p[k]);
  for (const k of S_FIELDS) if (u.s && u.s[k] !== undefined && prim(u.s[k])) m.set(`${u.tag}|s|${k}`, u.s[k]);
 }
 return m
}
const links = fs => [...fs.streams.map(o => [o, "p"]), ...fs.signals.map(o => [o, "s"])];

/** opts: { policy, objectives, limit (s), grace (s), econ } */
export function createRun(fs, opts = {}) {
 const obj = opts.objectives || [];
 const run = {
  n: 0, log: [], policy: opts.policy || null, objectives: obj, limit: opts.limit || 0, grace: opts.grace ?? GRACE, econ: opts.econ || null,
  faults: [], crew: null, jobs: [], reports: [], rejected: [], events: [], plant: [],
  steady: 0, watch: opts.watch || [], hold: obj.map(o => isReq(o) ? startReq() : ({ n: 0, ok: 0, iae: 0, ex: 0, out: 0, min: Infinity, max: -Infinity })), graceTo: -1, calm: 0, eps: [], dev: [],
  safety: {}, safetyLog: [], alarmSec: 0, alarmMax: 0, alarmLog: [], _al: new Map(), ser: [], meter: createMeter(), prod: { all: 0, on: 0 }, costs: [],
  loops: fs.units.filter(u => u.type === "pid" && u.p.mode !== "MAN").map(u => u.tag), start: Object.fromEntries(fs.units.filter(u => u.type === "pid").map(u => [u.tag, { sp: u.p.sp, mode: u.p.mode, op: u.p.op }]))
 };
 // edit: the student owns every original unit that is not kept or locked, and the connections between such units
 const pol = run.policy, fixed = new Set(fs.units.filter(u => !pol || !pol.edit || (pol.keep || []).includes(u.tag) || pol.lock.includes(u.tag)).map(u => u.id));
 const free = (o, k) => { if (!pol || !pol.edit) return false; const E = [o.a[0], o.b[0]], shut = E.filter(id => pol.lock.includes((unitBy(fs, id) || {}).tag)).length; return k === "p" && pol.pipes ? shut < 2 : !shut && !E.every(id => fixed.has(id)) };
 run.prot = { model: JSON.stringify(fs.model), units: fs.units.filter(u => fixed.has(u.id)).map(u => ({ ref: u, id: u.id, tag: u.tag, type: u.type, x: u.x, y: u.y, flip: u.flip, fault: u.fault })), links: links(fs).filter(([o, k]) => !free(o, k)).map(([o, k]) => ({ ref: o, id: o.id, k, a: o.a.slice(), b: o.b.slice() })) };
 run.ids = new Set([...run.prot.units, ...run.prot.links].map(o => o.id));
 run.own = new Map(); for (const u of fs.units) if (!fixed.has(u.id)) run.own.set(u.id, { unit: true, tag: u.tag, x: u.x, y: u.y, flip: !!u.flip }); for (const [o, k] of links(fs)) if (free(o, k)) run.own.set(o.id, { key: key(o) });
 // the plant as it was given: order (kept for replay), faults (only the crew repairs them), every unit ever present
 run.first = new Map([...fs.units, ...fs.streams, ...fs.signals].map((o, i) => [o.id, i])); run.flt = new Map(fs.units.map(u => [u.id, u.fault])); run.all = new Map(fs.units.map(u => [u.id, u]));
 run._base = opState(fs); return run
}
/** True for equipment and connections the student added. */
export const isOwn = (run, id) => !run || !run.ids.has(id);
/** True only for what was not on the plant at the start. */
export const isAdded = (run, id) => !run || !run.first.has(id);
/** Cost of the equipment the student has added, at the instructor's prices. */
export const spent = (fs, run) => { const b = run.policy && run.policy.budget; return b ? fs.units.reduce((a, u) => a + (isAdded(run, u.id) ? b.price[u.type] || 0 : 0), 0) : 0 };
const reject = (run, why) => { run.rejected.push({ n: run.n, why }); return why };
export const note = (run, l, log, kind) => { run.events.push({ t: run.n * DT, l, ...(kind ? { k: kind } : {}) }); if (log) log(l) };

const outside = (f, v) => typeof v === "number" && (!Number.isFinite(v) || (!!LIM[f] && (v < LIM[f][0] - 1e-9 || v > LIM[f][1] + 1e-9)));
/** Value check for a logged change: right kind of value, inside the input limits. */
function badValue(u, f, v, old) {
 if (f === "mode") return u.type === "pid" && !["MAN", "AUTO", "CAS"].includes(v);
 if (f === "action") return !["direct", "reverse"].includes(v);
 if (typeof old === "boolean") return typeof v !== "boolean";
 if (typeof old === "number" && !Number.isFinite(v)) return true;
 return outside(f, v) || !prim(v)
}
/** Noise and dead time come with the plant (core/models.js): a student cannot switch them off, not even on an added transmitter. Damping is theirs. */
const given = (run, u, f) => !!run.policy && u.type === "tx" && (f === "noise" || f === "dead"), GIVEN = "Noise and dead time belong to the plant. You can set the damping";
/** May this value of unit u change from old to v? "" or the reason. */
function checkValue(run, u, w, f, v, old) {
 if (w === "p" && given(run, u, f)) return GIVEN;
 if (isOwn(run, u.id)) return f === "pre" || badValue(u, f, v, old) ? "Value not accepted" : "";
 const why = canSet(run.policy, u, f, w); if (why) return why;
 if (w === "s" && f === "tr" && v !== false && !(u.type === "trip" && u.s.hit)) return "A trip can only be reset";
 return badValue(u, f, v, old) ? "Value not accepted" : ""
}
/** May this unit be added? */
function checkUnit(fs, run, u) {
 if (!TYPES[u.type] || !/^u\d+$/.test(u.id)) return "Unknown equipment";
 if (fs.units.some(x => x !== u && x.tag === u.tag)) return `Tag ${u.tag} is already in use`;
 if (run.own.size >= MAX_ADD * 3) return "Too many items were added";
 if (/\|/.test(u.tag) || !String(u.tag).trim()) return "That tag cannot be used";
 if (Object.entries(u.p).some(([f, v]) => outside(f, v))) return `${u.tag}: a value is outside its limits`;
 const why = canAdd(run.policy, u.type), pol = run.policy; if (why || !pol) return why;
 const M = pol.max && pol.max[u.type]; if (M !== undefined && fs.units.filter(x => x !== u && x.type === u.type && isAdded(run, x.id)).length >= M) return M ? `At most ${M} × ${TYPES[u.type].n.toLowerCase()} may be added` : `${TYPES[u.type].n}: not available in this scenario`;
 if (pol.budget) { const c = pol.budget.price[u.type] || 0, s = fs.units.reduce((a, x) => a + (x !== u && isAdded(run, x.id) ? pol.budget.price[x.type] || 0 : 0), 0); if (s + c > pol.budget.cap + 1e-9) return `${TYPES[u.type].n} costs ${c}: only ${+(pol.budget.cap - s).toFixed(2)} of the budget is left` }
 return ""
}
export function checkLink(fs, run, k, a, b, id) {
 const ua = unitBy(fs, a[0]), ub = unitBy(fs, b[0]), P = (u, n, d) => u && TYPES[u.type].ports.some(p => p[0] === n && p[3] === k && p[4] === d);
 if (!P(ua, a[1], "out") || !P(ub, b[1], "in")) return "Those ports cannot be connected";
 const at = run.prot.links.some(o => o.k === k && ((o.b[0] === b[0] && o.b[1] === b[1]) || (k === "p" && o.a[0] === a[0] && o.a[1] === a[1])));
 const dup = (k === "p" ? fs.streams : fs.signals).some(o => o.id !== id && ((o.b[0] === b[0] && o.b[1] === b[1]) || (k === "p" && o.a[0] === a[0] && o.a[1] === a[1])));
 return canLink(run.policy, k, ua, ub, b[1], x => isOwn(run, x), at) || (dup ? "That port is already in use" : "")
}

/* ---------- live: compare, put back, log ---------- */
/** Returns { changed: structure changed (recompile), rejected: [reasons] }. */
export function commit(fs, run) {
 const n = run.n, rej = []; let changed = false; const no = why => { rej.push(reject(run, why)) };
 // 1 the original plant: every unit and connection present, in place, unchanged
 for (const r of run.prot.units) {
  const u = r.ref, i = fs.units.indexOf(u);
  if (i < 0) { fs.units = fs.units.filter(x => x.id !== r.id); fs.units.push(u); no(`${r.tag} is part of the original plant and cannot be removed`); changed = true }
  for (const k of ["id", "tag", "type", "x", "y", "flip"]) if (u[k] !== r[k] && !(k === "flip" && !u[k] && !r[k])) { u[k] = r[k]; no(`${r.tag} is part of the original plant and cannot be moved or renamed`); changed = true }
  if (u.fault !== r.fault) { if (r.fault) u.fault = r.fault; else delete u.fault; no(`${r.tag} cannot be repaired that way`) }
 }
 for (const u of fs.units) if (run.flt.has(u.id) && !run.ids.has(u.id) && u.fault !== run.flt.get(u.id)) { const f = run.flt.get(u.id); if (f) u.fault = f; else delete u.fault; no(`${u.tag} cannot be repaired that way`) }
 const L = links(fs).map(([o]) => o);
 for (const r of run.prot.links) {
  const o = r.ref; if (!L.includes(o)) { const A = r.k === "p" ? "streams" : "signals"; fs[A] = fs[A].filter(x => x.id !== r.id && !(x.b[0] === r.b[0] && x.b[1] === r.b[1])); fs[A].push(o); no("An original connection cannot be removed"); changed = true }
  if (o.id !== r.id || key(o) !== key(r)) { o.id = r.id; o.a = r.a.slice(); o.b = r.b.slice(); no("An original connection cannot be changed"); changed = true }
 }
 if (JSON.stringify(fs.model) !== run.prot.model) { fs.model = run.prot.model === undefined ? undefined : JSON.parse(run.prot.model); no("The physics model cannot be changed"); changed = true }
 if (changed) { const o = run.first, by = (a, b) => (o.get(a.id) ?? 1e9) - (o.get(b.id) ?? 1e9); fs.units.sort(by); fs.streams.sort(by); fs.signals.sort(by) }
 // 2 what the student added before and has now removed
 const now = new Map(); for (const u of fs.units) now.set(u.id, u); for (const [o] of links(fs)) now.set(o.id, o);
 for (const [id, o] of run.own) if (!now.has(id)) { run.own.delete(id); run.log.push(o.unit ? { n, del: id } : { n, cut: id }); changed = true; for (const k of [...run._base.keys()]) if (o.unit && k.startsWith(o.tag + "|")) run._base.delete(k) }
 // 3 new equipment
 for (const u of fs.units.slice()) {
  if (run.ids.has(u.id)) continue; const o = run.own.get(u.id);
  if (!o) {
   const why = checkUnit(fs, run, u); changed = true;
   if (why) { fs.units = fs.units.filter(x => x !== u); fs.streams = fs.streams.filter(s => s.a[0] !== u.id && s.b[0] !== u.id); fs.signals = fs.signals.filter(s => s.a[0] !== u.id && s.b[0] !== u.id); no(why); continue }
   delete u.fault; for (const f of ["noise", "dead"]) if (given(run, u, f)) delete u.p[f]; run.all.set(u.id, u); run.own.set(u.id, { unit: true, tag: u.tag, x: u.x, y: u.y, flip: !!u.flip });
   run.log.push({ n, add: { id: u.id, type: u.type, tag: u.tag, x: u.x, y: u.y, flip: !!u.flip, p: { ...u.p } } });
   for (const k in u.p) if (prim(u.p[k])) run._base.set(`${u.tag}|p|${k}`, u.p[k]);
  } else { if (u.tag !== o.tag) {
    if (run.policy && run.policy.edit && isAdded(run, u.id) && !fs.units.some(x => x !== u && x.tag === u.tag) && u.tag.trim() && !u.tag.includes("|")) { for (const [k, v] of [...run._base]) if (k.startsWith(o.tag + "|")) { run._base.delete(k); run._base.set(u.tag + k.slice(o.tag.length), v) } o.tag = u.tag; run.log.push({ n, ren: [u.id, u.tag] }) }
    else { u.tag = o.tag; no("Tags cannot be changed during a scenario") } } if (u.x !== o.x || u.y !== o.y || !!u.flip !== o.flip) { o.x = u.x; o.y = u.y; o.flip = !!u.flip; run.log.push({ n, mv: [u.id, u.x, u.y, !!u.flip] }) } }
 }
 // 4 new connections
 for (const [o, k] of links(fs)) {
  if (run.ids.has(o.id)) continue; const w = run.own.get(o.id); if (w && w.key === key(o)) continue;
  const why = checkLink(fs, run, k, o.a, o.b, o.id); changed = true;
  if (why) { const A = k === "p" ? "streams" : "signals"; fs[A] = fs[A].filter(x => x !== o); no(why); continue }
  if (w) run.log.push({ n, cut: o.id });
  // the same order and a fresh pipe, as a replay builds it
  if (run.policy && run.policy.edit) { const A = k === "p" ? "streams" : "signals"; fs[A] = fs[A].filter(x => x !== o); fs[A].push(o); if (w && k === "p") o.s = { F: 0, T: 20, c: 0, x: 0, P: 1.013 } }
  run.own.set(o.id, { key: key(o) }); run.log.push({ n, link: { id: o.id, k, a: o.a.slice(), b: o.b.slice() } })
 }
 // 5 values
 const cur = opState(fs);
 for (const u of fs.units) for (const w of ["p", "s"]) {
  const T = w === "p" ? u.p : u.s, pre = `${u.tag}|${w}|`, F = w === "p" ? Object.keys(T) : S_FIELDS;
  for (const f of F) {
   const v = cur.get(pre + f); if (v === undefined) continue; const old = run._base.get(pre + f); if (old === v) continue;
   const why = checkValue(run, u, w, f, v, old);
   if (why) { if (old === undefined) delete T[f]; else T[f] = old; cur.set(pre + f, old); no(why) } else run.log.push({ n, tag: u.tag, w, f, v })
  }
 }
 for (const [k, v] of run._base) if (!cur.has(k)) { const [tag, w, f] = k.split("|"), u = byTag(fs, tag); if (u && w === "p") { if (given(run, u, f)) { u.p[f] = v; no(GIVEN) } else if (isOwn(run, u.id)) run.log.push({ n, tag, w, f, v: null }); else { u.p[f] = v; no(`${tag} is part of the original plant: its design cannot be changed`) } cur.set(k, u.p[f]) } }
 run._base = cur; return { changed, rejected: rej }
}

/* ---------- replay: apply one log entry ---------- */
/** Returns true when the structure changed (recompile). Entries that are not allowed are skipped and counted. */
export function act(fs, cmp, run, e, log) {
 const ok = () => { run.log.push(e); return true };
 if (e.add) {
  const a = e.add, why = !a || !a.p || run.ids.has(a.id) || run.own.has(a.id) ? "Bad addition" : checkUnit(fs, run, a); if (why) { reject(run, why); return false }
  const p = {}; for (const k in a.p) if (prim(a.p[k]) && !given(run, a, k)) p[k] = a.p[k];
  const u = { id: a.id, type: a.type, x: +a.x || 0, y: +a.y || 0, tag: a.tag, flip: !!a.flip, p: { ...TYPES[a.type].p, ...p }, s: {} }; initState(u); fs.units.push(u); run.all.set(u.id, u); fs.n = Math.max(fs.n || 1, +a.id.slice(1) + 1); run.own.set(u.id, { unit: true, tag: u.tag, x: u.x, y: u.y, flip: u.flip }); return ok()
 }
 if (e.link) {
  const l = e.link, why = !Array.isArray(l.a) || !Array.isArray(l.b) || run.ids.has(l.id) ? "Bad connection" : checkLink(fs, run, l.k, l.a, l.b, l.id); if (why) { reject(run, why); return false }
  const o = { id: l.id, a: l.a.slice(), b: l.b.slice() }; if (l.k === "p") { o.s = { F: 0, T: 20, c: 0, x: 0, P: 1.013 }; fs.streams.push(o) } else fs.signals.push(o); fs.n = Math.max(fs.n || 1, +String(l.id).slice(1) + 1 || 1); run.own.set(l.id, { key: key(o) }); return ok()
 }
 if (e.del || e.cut) {
  const id = e.del || e.cut; if (run.ids.has(id) || !run.own.has(id)) { reject(run, "The original plant cannot be removed"); return false }
  fs.units = fs.units.filter(u => u.id !== id); fs.streams = fs.streams.filter(s => s.id !== id && s.a[0] !== id && s.b[0] !== id); fs.signals = fs.signals.filter(s => s.id !== id && s.a[0] !== id && s.b[0] !== id); run.own.delete(id); return ok()
 }
 if (e.ren) { const u = unitBy(fs, e.ren[0]), t = String(e.ren[1] || "").slice(0, 24); if (!u || !(run.policy && run.policy.edit) || !isAdded(run, u.id) || !t.trim() || t.includes("|") || fs.units.some(x => x !== u && x.tag === t)) { reject(run, "That tag cannot be used"); return false } u.tag = t; run.own.get(u.id).tag = t; run.log.push(e); return false }
 if (e.mv) { const u = unitBy(fs, e.mv[0]); if (!u || run.ids.has(u.id)) { reject(run, "The original plant cannot be moved"); return false } u.x = +e.mv[1] || 0; u.y = +e.mv[2] || 0; u.flip = !!e.mv[3]; Object.assign(run.own.get(u.id), { x: u.x, y: u.y, flip: u.flip }); run.log.push(e); return false }
 if (e.check) { const w = sendCheck(fs, run, e.check, log, e); if (w) reject(run, w); return false }
 if (e.work) { const w = sendJob(fs, run, e.work[0], e.work[1], log, e); if (w) reject(run, w); return false }
 const u = byTag(fs, e.tag); if (!u || (e.w === "s" && !S_FIELDS.includes(e.f))) { reject(run, "Unknown action"); return false }
 const T = e.w === "s" ? u.s : u.p, why = checkValue(run, u, e.w, e.f, e.v, T[e.f]); if (why) { reject(run, why); return false }
 T[e.f] = e.v; run.log.push(e); return false
}

/* ---------- field crew ---------- */
const busy = run => run.crew ? `The field crew is busy at ${run.crew.tag}` : "";
/** Why the crew cannot be sent to u, or "". */
export const crewWhy = (run, u) => busy(run) || canMaintain(run.policy, u);
export function sendCheck(fs, run, tag, log, entry) {
 const u = byTag(fs, tag); if (!u || !checkable(u)) return "There is nothing to check there"; const why = crewWhy(run, u); if (why) return why;
 run.log.push(entry || { n: run.n, check: tag }); run.crew = { tag, kind: "check", t0: run.n * DT, until: run.n * DT + CHECK_TIME }; note(run, `Field check sent to ${tag}`, log, "crew"); return ""
}
export function sendJob(fs, run, tag, a, log, entry) {
 const u = byTag(fs, tag); if (!u || !ACTIONS[a] || !jobsFor(u).some(j => j.k === a)) return "That job does not apply there"; const why = crewWhy(run, u); if (why) return why;
 const t = run.n * DT, f = u.fault && u.s.fon && ACTIONS[a].fixes.includes(u.fault.k) && run.faults.find(x => x.tag === tag && x.k === u.fault.k && x.repaired === null) || null;
 run.log.push(entry || { n: run.n, work: [tag, a] }); run.crew = { tag, kind: "work", a, t0: t, until: t + WORK_TIME }; if (f && f.diagT === null) f.diagT = t;
 if (run.diags) run.diags.push({ t, tag, k: u.fault && f ? f.k : ACTIONS[a].fixes[0] || a, correct: !!f, a });
 note(run, `${tag}: ${ACTIONS[a].l.toLowerCase()} ordered`, log, "crew"); return ""
}
function crewDone(fs, cmp, run, t, log) {
 const c = run.crew; run.crew = null; const u = byTag(fs, c.tag); if (!u) return;
 if (c.kind === "check") { const text = fieldReport(fs, cmp, u); run.reports.push({ t, tag: c.tag, text, kind: "check" }); note(run, `${c.tag}: ${text}`, log, "report"); return }
 const r = doJob(u, c.a); const f = r.fixed && run.faults.find(x => x.tag === c.tag && x.k === r.fixed && x.repaired === null);
 if (f) f.repaired = t;
 run.jobs.push({ t0: c.t0, t, tag: c.tag, a: c.a, needed: r.needed, fixed: r.fixed }); if (r.needed) run.graceTo = Math.max(run.graceTo, t + run.grace);
 run.meter.q.jobs = (run.meter.q.jobs || 0) + 1;
 const text = `${ACTIONS[c.a].done}${r.needed ? "" : "; nothing was found wrong with that"}`; run.reports.push({ t, tag: c.tag, text, kind: "work", needed: r.needed }); note(run, `${c.tag}: ${text}`, log, "report")
}

/* ---------- per-step bookkeeping ---------- */
/** Accepts the sheet as it is after a step (controllers move their own outputs; events and the crew change faults). */
export function seal(fs, run) { run._base = opState(fs); for (const r of run.prot.units) r.fault = r.ref.fault; for (const u of fs.units) if (run.flt.has(u.id)) run.flt.set(u.id, u.fault) }
/** A fault has started (called by the scenario that owns the event list). */
export function faultStarted(run, tag, k, i, n) { const t = run.n * DT, f = { i, tag, k, t, diagT: null, repairAt: null, repaired: null, n: 0, ok: 0 }; run.faults.push(f); run.plant.push({ t, l: "fault", tag, k, ...(n ? { n } : {}) }); run.graceTo = Math.max(run.graceTo, t + run.grace); return f }
export function disturbed(run, l, n) { const t = run.n * DT; run.plant.push({ t, l, ...(n ? { n } : {}) }); run.graceTo = Math.max(run.graceTo, t + run.grace) }
const inBand = (o, v) => v >= o.lo && v <= o.hi;
const isBand = o => o.type === "hold" || o.type === "quality";

export function tick(fs, cmp, run, log) {
 const n = run.n, t = n * DT;
 if (run.crew && t >= run.crew.until - 1e-9) crewDone(fs, cmp, run, t, log);
 // safety
 const act_ = {};
 for (const u of fs.units) {
  const z = u.s || {}; let k = null;
  if ((u.type === "tank" || u.type === "cstr") && z.over) k = "over"; else if (u.type === "trip" && u.p.role !== "ilk" && z.tr) k = "trip"; else if (u.type === "psv" && u.p.st !== "prv" && u.p.st !== "bpr" && (z.burst || z.open > 1)) k = "relief"; else if (u.type === "drum" && z.rup) k = "rupture";
  if (!k) continue; const q = `${k}|${u.tag}`; act_[q] = true;
  if (run.safety[q] === undefined) { run.safety[q] = t; note(run, `${SAFETY[k]}: ${u.tag}`, log, "safety") }
  if (!run.safetyLog.some(x => x.q === q && x.t1 === null)) run.safetyLog.push({ q, k, tag: u.tag, t0: t, t1: null })
 }
 for (const x of run.safetyLog) if (x.t1 === null && !act_[x.q]) x.t1 = t;
 // objectives. Out-of-band time just after an upset or a repair is not held against the student (grace); neither is MAN while a fault is active.
 const gr = run.grace > 0 && t <= run.graceTo, flt = run.faults.some(f => f.repaired === null); let all = true, spec = true, J = 0, nJ = 0;
 run.objectives.forEach((o, i) => {
  const h = run.hold[i], u = o.tag !== undefined ? byTag(fs, o.tag) : null;
  if (isReq(o)) { tickReq(fs, cmp, o, h, t, DT, run.limit); return }
  if (isBand(o)) {
   const v = u.s.tv, good = inBand(o, v), d = Math.abs(v - (o.lo + o.hi) / 2) / ((o.hi - o.lo) / 2); J += Math.min(10, isFinite(d) ? d : 10); nJ++;
   if (!good) { all = false; if (o.type === "quality") spec = false }
   if (v < h.min) h.min = v; if (v > h.max) h.max = v;
   if (t >= (o.from || 0)) { if (good || !gr) { h.n++; if (good) h.ok++; else h.out += DT } else { h.ex++; h.out += DT } }
   let e = h.ep; if (!good) { if (!e) { e = h.ep = { tag: o.tag, t0: t, t1: null, peak: v }; run.eps.push(e) } h.back = 0; if (Math.abs(v - (o.lo + o.hi) / 2) > Math.abs(e.peak - (o.lo + o.hi) / 2)) e.peak = v } else if (e) { h.back = (h.back || 0) + DT; if (h.back >= 30) { e.t1 = t - h.back; h.ep = null } }
  }
  else if (o.type === "auto" && t >= (o.from || 0)) { const good = u.p.mode !== "MAN"; if (good || !(run.grace > 0 && (gr || flt))) { h.n++; if (good) h.ok++ } else h.ex++ }
  else if (o.type === "iae" && u.s.pv !== undefined && u.s.spP !== undefined) h.iae += Math.abs(u.s.pv - u.s.spP) * DT
 });
 for (const f of run.faults) if (f.repaired === null && nJ) { f.n++; if (all) f.ok++ }
 const auto = run.loops.every(tag => { const u = byTag(fs, tag); return !u || u.p.mode !== "MAN" });
 run.calm = all && auto && !flt ? run.calm + DT : 0; if (all) run.steady++;
 // consumption and product
 meterStep(fs, cmp, run.meter, DT, run.econ ? run.econ.eff : EFF);
 if (run.econ && run.econ.product) { const p = byTag(fs, run.econ.product); let F = 0; for (const g of cmp.io[p.id].ins) F += g.F; const m3 = F * DT / 1000; run.prod.all += m3; if (spec) run.prod.on += m3 }
 if (n % 10 === 0) {
  run.dev.push(nJ ? +(J / nJ).toFixed(3) : 0);
  const A = alarms(fs); if (A.length) run.alarmSec++; run.alarmMax = Math.max(run.alarmMax, A.length); const seen = new Set();
  for (const a of A) { const k = a.m; seen.add(k); if (!run._al.has(k)) { const r = { m: a.m, sev: a.sev, t0: t, t1: null }; run._al.set(k, r); run.alarmLog.push(r) } }
  for (const [k, r] of run._al) if (!seen.has(k)) { r.t1 = t; run._al.delete(k) }
 }
 if (n % 50 === 0) run.ser.push(sample(fs, cmp, run, t))
}
/** One record for the charts: transmitters [true, shown], controllers [PV %, SP %, OP %], tank levels, consumption so far. */
function sample(fs, cmp, run, t) {
 const r = { t, x: {}, c: {}, q: { ...run.meter.q } }, d = v => v === undefined || v === null || !isFinite(v) ? null : +(+v).toPrecision(6);
 for (const u of fs.units) { if (u.type === "tx") r.x[u.tag] = [d(u.s.tv), u.s.bad ? null : d(u.s.v)]; else if (u.type === "pid") r.c[u.tag] = [d(u.s.pv), d(u.s.spP), d(u.p.op), u.p.mode] }
 if (run.hold.some((h, i) => run.objectives[i].type === "req")) r.r = run.hold.map((h, i) => run.objectives[i].type === "req" ? d(h.last) : null);
 if (run.watch.length) r.w = run.watch.map(w => d(valueAt(fs, cmp, w.tag, w.k)));
 return r
}
