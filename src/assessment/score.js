/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Marks for a scenario run. Every line is computed from the whole run and carries its reason.
   Process time that was never run counts as not achieved, so pausing to the deadline or finishing early earns nothing. */
import { econScore, costOf } from "../economics/meter.js";
import { DT, CALM, SAFETY } from "../scenarios/run.js";
import { OBJ2 } from "../exams/package.js";
import { isReq, readReq, readSpend } from "./requirements.js";
import { pointOf } from "../core/points.js";

const pct = x => Math.round(x * 100), clamp01 = x => Math.max(0, Math.min(1, x)), s = n => n === 1 ? "" : "s";
/** Share of the required time (after `from`, without excused time) that the condition was met. */
export function share(run, i) { const o = run.objectives[i], h = run.hold[i], need = Math.max(run.n, Math.round(run.limit / DT)) - Math.round((o.from || 0) / DT) - h.ex; return need > 0 ? clamp01(h.ok / need) : 0 }
export const unneeded = run => run.jobs.filter(j => !j.needed).length;
/** Marks kept after unnecessary repairs: −5 % each, at most −25 %. */
export const jobFactor = n => Math.max(0.75, 1 - 0.05 * n);
const done = run => run.limit ? clamp01(run.n * DT / run.limit) : 1;
export const quality = run => { const Q = run.objectives.map((o, i) => o.type === "quality" ? share(run, i) : null).filter(x => x !== null); return Q.length ? Q.reduce((a, b) => a + b, 0) / Q.length : null };
const loss = run => Object.keys(run.safety).some(k => !k.startsWith("trip"));
/** Economic result of the run, or null when cost is not evaluated. */
export function economics(run) {
 if (!run.econ) return null; if (!run.econ.product) { const c = costOf(run.econ, run.meter.q); return { ...c, cur: run.econ.cur || "", prod: null, on: null, score: null } } const c = costOf(run.econ, run.meter.q), t = run.n * DT;
 return { ...c, cur: run.econ.cur || "", prod: run.prod.all, on: run.prod.on, score: econScore(run.econ, { cost: c.total, on: run.prod.on, prod: run.prod.all, t: Math.max(t, run.limit), quality: quality(run) ?? 0, unsafe: loss(run) }) }
}
/** The point (label, unit) of a value that was read during the run, from the units that were on the plant. */
export function pointIn(run, o) { const g = o.tag && o.tag[0] === "@" ? o.tag.slice(1) : "", u = [...run.all.values()].filter(x => g ? x.type === g : x.tag === o.tag).pop(); return (u && pointOf(u, o.k)) || null }
export const unitIn = (run, o) => (pointIn(run, o) || { u: "" }).u;
/** Unit of requirement i. A controller's unit is that of its measurement, noted while the run went on. */
export const reqUnit = (run, i) => run.hold[i].u ?? unitIn(run, run.objectives[i]);
const level = f => f >= 0.95 ? "met" : f >= 0.5 ? "part" : "fail";
/** Judged designs: met or not. A miss of at most 10 % of what was asked is named as such and left to a person. */
const verdict = (o, cat, w, r) => { const status = r.status === "met" || r.status === "none" ? r.status : r.near >= 0.9 ? "near" : "fail", f = status === "met" ? 1 : 0; return { o, cat, w, f, v: w * f, why: r.why, status } };
/** missed: scheduled faults that never started because the run stopped first. Returns [{o, cat, w, f, v, why}]. */
export function scoreLines(run, missed = 0) {
 const des = !!run.pkg && run.pkg.judge === "design"; const D = done(run), short = D < 0.999 ? `; only ${pct(D)} % of the run was completed` : "";
 return run.objectives.map((o, i) => {
  const h = run.hold[i]; let f = 0, why = "";
  if (des && o.type === "safety") { const L = Object.keys(run.safety).filter(k => !k.startsWith("trip")); return verdict(o, "Safety", o.w || 0, { status: L.length ? "fail" : "met", why: L.length ? L.map(k => { const [a, t] = k.split("|"); return `${SAFETY[a].toLowerCase()}: ${t}` }).join("; ") : Object.keys(run.safety).length ? "nothing was lost; a trip that did its job is not held against the design" : "nothing was lost" }) }
  if (isReq(o)) { const r = o.type === "spend" ? readSpend(o, costOf(run.econ, run.meter.q).total, run.n * DT, run.limit, run.econ.cur) : readReq(o, h, run.limit, run.n * DT, reqUnit(run, i)), w = o.w || 0; if (des) return verdict(o, o.type === "spend" ? "Economics" : "Requirements", w, r); return { o, cat: o.type === "spend" ? "Economics" : "Requirements", w, f: r.f, v: w * r.f, why: r.why, status: r.status } }
  if (o.type === "hold" || o.type === "quality" || o.type === "auto") { f = share(run, i); why = `${pct(f)} % of the time${h.ex ? `; ${Math.round(h.ex * DT)} s of upset not counted` : ""}${short}` }
  else if (o.type === "iae") { f = (h.iae <= o.ref ? 1 : o.ref / h.iae) * D; why = `IAE ${h.iae.toFixed(0)} (limit ${o.ref})${short}` }
  else if (o.type === "diag") { const n = run.faults.length + missed, ok = run.faults.filter(x => x.repaired !== null).length, u = unneeded(run); f = n ? ok / n * jobFactor(u) : D; why = n ? `${ok} of ${n} repaired${u ? `; ${u} unnecessary job${s(u)} (−${pct(1 - jobFactor(u))} %)` : ""}` : "no fault occurred" }
  else if (o.type === "safety") { const n = Object.keys(run.safety).length; f = Math.max(0, 1 - 0.5 * n) * D; why = (n ? `${n} safety event${s(n)}${o.w ? " (−50 % each)" : ""}` : "none") + short }
  else if (o.type === "normal") { f = clamp01(run.calm / CALM) * D; why = (run.calm >= CALM ? "reached and held to the end" : run.calm > 0 ? `held only for the last ${Math.round(run.calm)} s (${CALM} s needed)` : "not reached") + short }
  else if (o.type === "cost") { const e = economics(run).score; f = e.f; why = e.why }
  return { o, cat: OBJ2[o.type].cat, w: o.w || 0, f, v: (o.w || 0) * f, why, status: o.type === "safety" && Object.keys(run.safety).length ? "fail" : level(f) }
 })
}
export function total(lines) { const W = lines.reduce((a, x) => a + x.w, 0); return W ? Math.round(100 * lines.reduce((a, x) => a + x.v, 0) / W) : 0 }
/** Marks by category: [{cat, w, v, f}], in the order of first use. */
export function categories(lines) { const m = new Map(); for (const x of lines) { const c = m.get(x.cat) || { cat: x.cat, w: 0, v: 0 }; c.w += x.w; c.v += x.v; m.set(x.cat, c) } return [...m.values()].map(c => ({ ...c, f: c.w ? c.v / c.w : 0 })) }

/** Counts of what the student did (not scored). A slider or held key logs many values, so moves within 3 s count once. */
export function actionStats(run) {
 const last = {}, n = { sp: 0, mode: 0, op: 0, other: 0 };
 for (const e of run.log) {
  if (e.tag === undefined || e.w === "s") continue; const g = e.f === "sp" || e.f === "R" ? "sp" : e.f === "mode" ? "mode" : e.f === "op" || e.f === "open" || e.f === "q" || e.f === "spd" ? "op" : "other", k = e.tag + e.f;
  if (last[k] === undefined || e.n - last[k] > 30 || g === "mode") n[g]++; last[k] = e.n
 }
 return { spChanges: n.sp, modeChanges: n.mode, opMoves: n.op, otherChanges: n.other, added: run.log.filter(e => e.add).length, removed: run.log.filter(e => e.del).length, checks: run.log.filter(e => e.check).length, jobs: run.jobs.length, unneeded: unneeded(run), actions: n.sp + n.mode + n.op + n.other, alarmTime: run.alarmSec, alarmMax: run.alarmMax, refused: run.rejected.length }
}
