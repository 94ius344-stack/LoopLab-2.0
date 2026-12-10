/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Grading. Assignments that judge the design are graded in design.js. For the others the score is never taken from the student's file: the instructor's copy replays the exam
   from its action log and scores the replayed run. Every line comes from the whole trajectory. */
import { compile } from "../engine.js";
import { replay, DT, isV2, missedFaults } from "./runner.js";
import { objectiveLabel, codeOf, OBJ2, V3, isDesign } from "./package.js";
import { scoreLines, total, actionStats } from "../assessment/score.js";
import { gradeDesign } from "./design.js";
import { reportOf } from "../assessment/report.js";

const pct = x => Math.round(x * 100);
/** Score lines for a finished (or replayed) run. */
export function scoreRun(ex) {
 if (isV2(ex)) { const lines = scoreLines(ex, missedFaults(ex)).map(x => ({ ...x, l: x.o.type === "diag" ? OBJ2.diag.l : objectiveLabel(x.o, { units: [...ex.all.values()] }, isDesign(ex.pkg)) })); return { lines, score: ex.pkg.v >= V3 && !ex.pkg.marks ? null : total(lines) } }
 const p = ex.pkg, nF = ex.faults.length, wrong = ex.diags.filter(d => !d.correct).length;
 const lines = p.objectives.map((o, i) => {
  const h = ex.hold[i]; let f = 0, why = "";
  if (o.type === "hold" || o.type === "auto") { f = h.n ? h.ok / h.n : 0; why = `${pct(f)} % of the time` }
  else if (o.type === "iae") { f = h.iae <= o.ref ? 1 : o.ref / h.iae; why = `IAE ${h.iae.toFixed(0)} (limit ${o.ref})` }
  else if (o.type === "diag") { const ok = ex.faults.filter(x => x.diagT !== null).length; f = nF ? Math.max(0, ok / nF - 0.1 * wrong) : 1; why = `${ok} of ${nF} found${wrong ? `, ${wrong} wrong (−10 % each)` : ""}` }
  else if (o.type === "safety") { const n = Object.keys(ex.safety).length; f = Math.max(0, 1 - 0.5 * n); why = n ? `${n} safety event${n > 1 ? "s" : ""} (−50 % each)` : "none" }
  return { l: objectiveLabel(o), w: o.w, f, v: o.w * f, why }
 });
 const W = lines.reduce((a, x) => a + x.w, 0);
 return { lines, score: W ? Math.round(100 * lines.reduce((a, x) => a + x.v, 0) / W) : 0 }
}
/** Operator figures shown beside the score (not scored). */
export function operatorStats(ex) {
 if (isV2(ex)) return actionStats(ex);
 const L = ex.log.filter(e => !e.diag);
 return {
  actions: L.length,
  modeChanges: L.filter(e => e.f === "mode").length,
  spChanges: L.filter(e => e.f === "sp").length,
  opMoves: L.filter(e => e.f === "op").length,
  diagnoses: ex.diags.length,
  wrongDiagnoses: ex.diags.filter(d => !d.correct).length,
  firstDiag: (ex.diags.find(d => d.correct) || {}).t ?? null,
  alarmTime: ex.alarmSec,
  alarmMax: ex.alarmMax
 }
}
/** Grade a student's result file against the instructor's exam. */
export function gradeResult(pkg, res) {
 const problems = [];
 if (res.examId !== pkg.id) problems.push("Result is for a different exam");
 if (res.code !== pkg.code || pkg.code !== codeOf(pkg)) problems.push("Exam code does not match");
 if (problems.length) return { ok: false, problems };
 if (isDesign(pkg)) return gradeDesign(pkg, res);
 const { fs, ex } = replay(pkg, res.log, res.endN, compile);
 const s = scoreRun(ex);
 if (res.claimed !== undefined && res.claimed !== null && res.claimed !== s.score) problems.push(`Score in the file (${res.claimed}) differs from the replay (${s.score}); replay used`);
 if (isV2(ex)) {
  const bad = ex.rejected.length; if (bad) problems.push(`${bad} action${bad > 1 ? "s" : ""} in the file ${bad > 1 ? "are" : "is"} not allowed by this exam and had no effect: ${ex.rejected[0].why}`);
  const se = res.session && typeof res.session === "object" ? res.session : {};
  if (Number.isFinite(se.used) && pkg.clock && se.used > pkg.clock + 5) problems.push("The file reports more real time than the exam allows");
  if (Array.isArray(se.flags)) se.flags.slice(0, 5).forEach(f => problems.push(String(f).slice(0, 160)));
  return { v: pkg.v, ok: true, met: s.lines.filter(l => l.status === "met").length, of: s.lines.length, problems, student: res.student, at: res.at, minutes: +(ex.n * DT / 60).toFixed(1), finished: ex.done, resumes: Array.isArray(res.resumes) ? res.resumes.length : 0, ...s, report: reportOf(ex, s, { student: res.student, session: se }), fs, ex }
 }
 return { ok: true, problems, student: res.student, at: res.at, minutes: +(ex.n * DT / 60).toFixed(1), finished: ex.done || !!res.finished, resumes: Array.isArray(res.resumes) ? res.resumes.length : 0, ...s, stats: operatorStats(ex), events: ex.events, faults: ex.faults, diags: ex.diags, traj: ex.traj, fs }
}
