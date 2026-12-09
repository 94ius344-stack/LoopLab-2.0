/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Exam runner. The same code runs the student's live exam and the instructor's replay, so a replay
   from {exam, action log} reproduces the run step for step.
   The live app calls  recordUI(fs, ex)  before each batch of steps (it logs whatever the student changed
   since the last step, with the step number) and  advance(fs, cmp, ex)  for every 0.1 s step.
   Replay applies the same log entries at the same step numbers. */
import { step, byTag, setFault, repair, initState, alarms, FAULTS } from "../engine.js";
import { buildBase } from "../scenarios/bases.js";

export const DT = 0.1, REPAIR_DELAY = 60;
const S_FIELDS = ["I", "shed", "tr"];                     // runtime state an operator can change (bumpless OP, shed flag, trip reset)
const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };
const prim = v => v === null || ["number", "string", "boolean"].includes(typeof v);

export function startExam(pkg) {
 const fs = buildBase(pkg.base); fs.name = pkg.title; fs.seed = pkg.seed; delete fs.rng; fs.ev = [];
 fs.units.forEach(u => initState(u));
 const ex = {
  pkg, n: 0, log: [], fired: {}, faults: [], diags: [], safety: {}, events: [], done: false,
  hold: pkg.objectives.map(() => ({ n: 0, ok: 0, iae: 0 })), alarmSec: 0, alarmMax: 0, traj: [], _base: null
 };
 ex._base = opState(fs); return { fs, ex }
}

/** Operator-changeable values of the whole sheet: every primitive parameter plus a few state fields. */
export function opState(fs) {
 const m = new Map();
 for (const u of fs.units) {
  for (const k in u.p) if (prim(u.p[k])) m.set(`${u.tag}|p|${k}`, u.p[k]);
  for (const k of S_FIELDS) if (u.s && u.s[k] !== undefined && prim(u.s[k])) m.set(`${u.tag}|s|${k}`, u.s[k]);
 }
 return m
}
/** Log everything changed since the last step. Call before stepping. */
export function recordUI(fs, ex) {
 const now = opState(fs);
 for (const [k, v] of now) if (ex._base.get(k) !== v) { const [tag, w, f] = k.split("|"); ex.log.push({ n: ex.n, tag, w, f, v }) }
 ex._base = now
}
function applyEntry(fs, e) { const u = byTag(fs, e.tag); if (!u) return; (e.w === "s" ? u.s : u.p)[e.f] = e.v }

/** One 0.1 s step plus exam bookkeeping. */
export function advance(fs, cmp, ex, log) {
 step(fs, cmp, DT); ex.n++; tickExam(fs, ex, log); ex._base = opState(fs)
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
  if (u.type === "tank" && z.over) k = "over"; else if (u.type === "trip" && z.tr) k = "trip"; else if (u.type === "psv" && (z.burst || z.open > 1)) k = "relief"; else if (u.type === "drum" && z.rup) k = "rupture";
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
 const { fs, ex } = startExam(pkg), cmp = compile(fs), byN = new Map();
 for (const e of log) { if (!byN.has(e.n)) byN.set(e.n, []); byN.get(e.n).push(e) }
 const end = Math.min(endN, Math.round(pkg.limit / DT));
 while (ex.n < end) {
  const L = byN.get(ex.n);
  if (L) for (const e of L) { if (e.diag) { ex.log.push(e); applyDiag(fs, ex, e.diag) } else { applyEntry(fs, e); ex.log.push(e) } }
  advance(fs, cmp, ex)
 }
 return { fs, ex }
}

/** Rebuilds an interrupted live exam exactly: replay to step n, then re-apply what was logged at step n
    itself (a change or diagnosis made after the last step, before the window closed). The resumed run then
    continues exactly as if it had never stopped, so replay grading is unaffected. */
export function resumeExam(pkg, log, n, compile) {
 const r = replay(pkg, log, n, compile);
 for (const e of log) { if (e.n < r.ex.n) continue; if (e.diag) { r.ex.log.push(e); applyDiag(r.fs, r.ex, e.diag) } else { applyEntry(r.fs, e); r.ex.log.push(e) } }
 r.ex._base = opState(r.fs); return r
}
