/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Exam runner. The same code runs the student's live exam and the instructor's replay, so a replay
   from {exam, action log} reproduces the run step for step.
   The live app calls  recordUI(fs, ex)  before each batch of steps (it logs whatever the student changed
   since the last step, with the step number) and  advance(fs, cmp, ex)  for every 0.1 s step.
   Replay applies the same log entries at the same step numbers.
   Format 2 exams use the scenario run (scenarios/run.js): permissions, field crew, statistics, cost. Format 1 exams keep
   their original bookkeeping and marking; a gate (also a scenario run) only enforces what a student could do then. */
import { fireRules, UTILS, step, byTag, setFault, repair, initState, alarms, FAULTS } from "../engine.js";
import { buildBase } from "../scenarios/bases.js";
import { V2, V3, startOf } from "./package.js";
import { createRun, commit, act, tick, seal, faultStarted, disturbed, sendJob, sendCheck, crewWhy, note as runNote } from "../scenarios/run.js";
import { EXAM_V1 } from "../scenarios/policy.js";
import { ACTIONS, WORK_TIME, jobsFor, fieldReport } from "../scenarios/maintenance.js";
import { costOf } from "../economics/meter.js";

export const DT = 0.1, REPAIR_DELAY = 60;
const S_FIELDS = ["I", "shed", "tr"];                     // runtime state an operator can change (bumpless OP, shed flag, trip reset)
const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };
const prim = v => v === null || ["number", "string", "boolean"].includes(typeof v);

/** Formats 2 and 3 share the scenario run. */
export const isV2 = ex => ex.pkg.v >= V2;
export function startExam(pkg) {
 if (pkg.v >= V2) return startV2(pkg);
 const fs = buildBase(pkg.base); fs.name = pkg.title; fs.seed = pkg.seed; delete fs.rng; fs.ev = [];
 fs.units.forEach(u => initState(u));
 const ex = {
  pkg, n: 0, log: [], fired: {}, faults: [], diags: [], safety: {}, events: [], done: false,
  hold: pkg.objectives.map(() => ({ n: 0, ok: 0, iae: 0 })), alarmSec: 0, alarmMax: 0, traj: [], _base: null
 };
 ex._base = opState(fs); ex.gate = createRun(fs, { policy: EXAM_V1, grace: 0 }); return { fs, ex }
}
/** Units that a format 2 objective or the cost calculation reads must exist: they cannot be removed. */
export function policyOf(pkg) { const a = pkg.allow; if (!a || !a.edit) return a; const t = pkg.objectives.filter(o => o.type !== "req" && o.tag).map(o => o.tag); if (pkg.econ && pkg.econ.product) t.push(pkg.econ.product); return { ...a, keep: [...new Set([...(a.keep || []), ...t])] } }
function startV2(pkg) {
 const fs = startOf(pkg); fs.name = pkg.title; fs.seed = pkg.seed; delete fs.rng; fs.ev = []; fs.units.forEach(u => initState(u));
 const ex = Object.assign(createRun(fs, { policy: policyOf(pkg), objectives: pkg.objectives, limit: pkg.limit, watch: pkg.watch, econ: pkg.objectives.some(o => o.type === "cost" || o.type === "spend") ? pkg.econ : null }), { pkg, fired: {}, diags: [], done: false });
 return { fs, ex }
}
/** Permissions and crew of an exam, whatever its format. */
export const runOf = ex => ex.gate || ex;

/** Operator-changeable values of the whole sheet: every primitive parameter plus a few state fields. */
export function opState(fs) {
 const m = new Map();
 for (const u of fs.units) {
  for (const k in u.p) if (prim(u.p[k])) m.set(`${u.tag}|p|${k}`, u.p[k]);
  for (const k of S_FIELDS) if (u.s && u.s[k] !== undefined && prim(u.s[k])) m.set(`${u.tag}|s|${k}`, u.s[k]);
 }
 return m
}
/** Log everything changed since the last step. Call before stepping. Changes the exam does not allow are put back.
    Returns { changed (recompile), rejected: [reasons] }. */
export function recordUI(fs, ex) {
 if (isV2(ex)) return commit(fs, ex);
 ex.gate.n = ex.n; ex.gate._base = ex._base; const r = commit(fs, ex.gate);
 const now = opState(fs);
 for (const [k, v] of now) if (ex._base.get(k) !== v) { const [tag, w, f] = k.split("|"); ex.log.push({ n: ex.n, tag, w, f, v }) }
 ex._base = now; return r
}
function applyEntry(fs, e) { const u = byTag(fs, e.tag); if (!u) return; (e.w === "s" ? u.s : u.p)[e.f] = e.v }

/** One 0.1 s step plus exam bookkeeping. */
export function advance(fs, cmp, ex, log) {
 if (ex.pkg.v >= V3) rules3(fs, cmp, ex, log);
 step(fs, cmp, DT); ex.n++;
 if (isV2(ex)) { if (ex.pkg.v < V3) events2(fs, ex, log); tick(fs, cmp, ex, log); seal(fs, ex); if (ex.n * DT >= ex.pkg.limit - 1e-9 && !ex.done) { ex.done = true; runNote(ex, "Process run complete", log) } return }
 tickExam(fs, ex, log); seal(fs, ex.gate); ex._base = ex.gate._base; const c = ex.gate.crew; ex.gate.n = ex.n;
 if (c && ex.n * DT >= c.until) { const u = byTag(fs, c.tag), text = c.kind === "check" ? fieldReport(fs, cmp, u) : ACTIONS[c.a].done + (c.ok ? "" : "; nothing was found wrong with that"); ex.gate.crew = null; ex.gate.reports.push({ t: ex.n * DT, tag: c.tag, text, kind: c.kind, needed: c.ok }); if (log) log(`${c.tag}: ${text}`) }
}
/* Format 3: the events of the assignment, kept off the sheet so the student's file does not hold them. Only messages are shown. */
export function rules3(fs, cmp, ex, log, quiet) {
 if (!ex.pkg.rules || !ex.pkg.rules.length) return; fs.events = ex.pkg.rules; const L = fireRules(fs, cmp, DT); delete fs.events;
 for (const r of L) {
  if (quiet) { if (log) log(r.l); continue } ex.fired[r.id] = true;
  if (r.fault) faultStarted(ex, r.fault.tag, r.fault.k, r.id, r.e); else if (r.fixed) { for (const f of ex.faults) if (f.tag === r.fixed && f.repaired === null) f.repaired = ex.n * DT; disturbed(ex, r.l, r.e) } else if (r.set || Object.values(UTILS).some(u => r.l.startsWith(u))) disturbed(ex, r.l, r.e); else runNote(ex, r.l, log)
 }
}
/** Faults that were certain to come but had not started when the run stopped. */
export function missedFaults(ex) {
 if (ex.pkg.v < V3) return ex.pkg.events.filter((e, i) => e.kind === "fault" && !e.when && !ex.fired[i]).length;
 const R = ex.pkg.rules || [], sure = e => e.on && !e.when.length && (!e.after || (b => !!b && b !== e && sure(b))(R.find(x => x.id === e.after)));
 return R.filter(e => { try { return sure(e) } catch (_) { return false } }).reduce((a, e) => a + Math.max(0, e.do.filter(x => x.k === "fault").length - ex.faults.filter(f => f.i === e.id).length), 0)
}
const due = (fs, ex, e, i) => { if (ex.fired[i] || ex.n * DT < e.t) return false; if (!e.when) return true; const w = byTag(fs, e.when.tag), v = w && w.s.tv; return e.when.op === ">" ? v > e.when.v : v < e.when.v };
function events2(fs, ex, log) {
 ex.pkg.events.forEach((e, i) => {
  if (!due(fs, ex, e, i)) return; ex.fired[i] = true; const u = byTag(fs, e.tag);
  if (e.kind === "fault") { setFault(u, e.k, fs.t, e.p); faultStarted(ex, e.tag, e.k, i) } else { u.p[e.field] = e.value; disturbed(ex, `${e.tag} ${e.field} ${e.value}`) }
 })
}
/** Sends the field crew from an exam: a check, or job a. Returns "" or the reason it was refused. */
export function sendCrew(fs, ex, tag, a, log) {
 if (isV2(ex)) return a ? sendJob(fs, ex, tag, a, log) : sendCheck(fs, ex, tag, log);
 const g = ex.gate; g.n = ex.n; if (!a) return sendCheck(fs, g, tag, log);
 const u = byTag(fs, tag); if (!u || !ACTIONS[a].fixes.length || !jobsFor(u).some(j => j.k === a)) return "That job does not apply there"; const why = crewWhy(g, u); if (why) return why;
 const f = ex.faults.find(x => x.tag === tag && x.diagT === null && ACTIONS[a].fixes.includes(x.k)), r = diagnoseExam(fs, ex, { tag, k: f ? f.k : ACTIONS[a].fixes[0] });
 g.crew = { tag, kind: "work", a, t0: ex.n * DT, until: ex.n * DT + WORK_TIME, ok: r.correct }; return ""
}
/** The same exam with its disturbances but without faults or operator: what the plant costs when left alone. */
export function baseline(pkg, compile) {
 const { fs, ex } = startV2({ ...pkg, events: pkg.events.filter(e => e.kind !== "fault"), ...(pkg.rules ? { rules: pkg.rules.map(e => ({ ...e, do: e.do.filter(a => a.k !== "fault") })) } : {}) }), cmp = compile(fs); while (!ex.done) advance(fs, cmp, ex);
 return { cost: costOf(pkg.econ, ex.meter.q).total, on: ex.prod.on, prod: ex.prod.all, t: pkg.limit }
}
const el = (fs, ex) => ex.n * DT;
function note(ex, fs, l, log) { ex.events.push({ t: el(fs, ex), l }); if (log) log(l) }

export function tickExam(fs, ex, log) {
 const p = ex.pkg, t = el(fs, ex);
 p.events.forEach((e, i) => {
  if (ex.fired[i] || t < e.t) return;
  if (e.when) { const w = byTag(fs, e.when.tag); const v = w && w.s.tv; if (!(e.when.op === ">" ? v > e.when.v : v < e.when.v)) return }
  ex.fired[i] = true; const u = byTag(fs, e.tag);
  if (e.kind === "fault") { setFault(u, e.k, fs.t, e.p); ex.faults.push({ i, tag: e.tag, k: e.k, t, diagT: null, repairAt: null, repaired: null }) }
  else { u.p[e.field] = e.value; note(ex, fs, `${e.tag} ${e.field} ${e.value}`, log) }
 });
 for (const f of ex.faults) if (f.repairAt !== null && f.repaired === null && t >= f.repairAt) { const u = byTag(fs, f.tag); if (u.fault && u.fault.k === f.k) repair(u); f.repaired = t; note(ex, fs, `Technician repaired ${f.tag}`, log) }
 p.objectives.forEach((o, i) => {
  const h = ex.hold[i], u = o.tag !== undefined ? byTag(fs, o.tag) : null;
  if (o.type === "hold" && t >= (o.from || 0)) { h.n++; const v = u.s.tv; if (v >= o.lo && v <= o.hi) h.ok++ }
  else if (o.type === "auto" && t >= (o.from || 0)) { h.n++; if (u.p.mode !== "MAN") h.ok++ }
  else if (o.type === "iae" && u.s.pv !== undefined && u.s.spP !== undefined) h.iae += Math.abs(u.s.pv - u.s.spP) * DT
 });
 for (const u of fs.units) {
  const z = u.s || {}; let k = null;
  if ((u.type === "tank" || u.type === "cstr") && z.over) k = "over"; else if (u.type === "trip" && z.tr) k = "trip"; else if (u.type === "psv" && (z.burst || z.open > 1)) k = "relief"; else if (u.type === "drum" && z.rup) k = "rupture";
  const key = k && `${k}|${u.tag}`;
  if (k && ex.safety[key] === undefined) { ex.safety[key] = t; note(ex, fs, `${SAFETY[k]}: ${u.tag}`, log) }
 }
 if (ex.n % 10 === 0) { const a = alarms(fs).length; if (a) ex.alarmSec++; ex.alarmMax = Math.max(ex.alarmMax, a) }
 if (ex.n % 50 === 0) ex.traj.push(sampleTraj(fs, ex));
 if (t >= p.limit - 1e-9 && !ex.done) { ex.done = true; note(ex, fs, "Time up", log) }
}
/** Tags kept for the instructor's review charts: objective tags and every controller. */
export function trajTags(pkg, fs) { const s = new Set(pkg.objectives.filter(o => o.tag).map(o => o.tag)); fs.units.forEach(u => { if (u.type === "pid") s.add(u.tag) }); return [...s] }
function sampleTraj(fs, ex) {
 const r = { t: el(fs, ex) }; for (const tag of ex._tt || (ex._tt = trajTags(ex.pkg, fs))) { const u = byTag(fs, tag); if (!u) continue; r[tag] = u.type === "pid" ? [u.s.pv, u.s.spP, u.p.op] : u.s.tv }
 return r
}

/** Student's diagnosis {tag, k}. Matches the first undiagnosed active fault on that unit with that class. */
export function diagnoseExam(fs, ex, d, log) {
 ex.log.push({ n: ex.n, diag: { tag: d.tag, k: d.k } });
 return applyDiag(fs, ex, d, log)
}
function applyDiag(fs, ex, d, log) {
 const t = el(fs, ex), f = ex.faults.find(x => x.diagT === null && x.tag === d.tag && x.k === d.k);
 ex.diags.push({ t, tag: d.tag, k: d.k, correct: !!f });
 if (f) { f.diagT = t; f.repairAt = t + REPAIR_DELAY; note(ex, fs, `Diagnosis accepted: ${d.tag} ${FAULTS[d.k].l.toLowerCase()}`, log) }
 else note(ex, fs, `Diagnosis rejected: ${d.tag} ${FAULTS[d.k] ? FAULTS[d.k].l.toLowerCase() : d.k}`, log);
 return { correct: !!f }
}

/** Rebuild a run from the exam and its action log, to step endN. */
export function replay(pkg, log, endN, compile) {
 const { fs, ex } = startExam(pkg), byN = new Map();
 for (const e of log) { if (!byN.has(e.n)) byN.set(e.n, []); byN.get(e.n).push(e) }
 let cmp = compile(fs); const end = Math.min(endN, Math.round(pkg.limit / DT));
 while (ex.n < end) {
  const L = byN.get(ex.n);
  if (L && isV2(ex)) { let ch = false; for (const e of L) ch = act(fs, cmp, ex, e) || ch; if (ch) cmp = compile(fs) }
  else if (L) for (const e of L) { if (e.diag) { ex.log.push(e); applyDiag(fs, ex, e.diag) } else { applyEntry(fs, e); ex.log.push(e) } }
  advance(fs, cmp, ex)
 }
 return { fs, ex }
}

/** Rebuilds an interrupted live exam exactly: replay to step n, then re-apply what was logged at step n
    itself (a change or diagnosis made after the last step, before the window closed). The resumed run then
    continues exactly as if it had never stopped, so replay grading is unaffected. */
export function resumeExam(pkg, log, n, compile) {
 const r = replay(pkg, log, n, compile);
 if (isV2(r.ex)) { for (const e of log) if (e.n >= r.ex.n) act(r.fs, null, r.ex, e); seal(r.fs, r.ex); return r }
 for (const e of log) { if (e.n < r.ex.n) continue; if (e.diag) { r.ex.log.push(e); applyDiag(r.fs, r.ex, e.diag) } else { applyEntry(r.fs, e); r.ex.log.push(e) } }
 r.ex._base = opState(r.fs); return r
}
