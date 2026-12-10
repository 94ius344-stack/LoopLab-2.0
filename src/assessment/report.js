/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Performance report data: plain values computed from a scenario run (live or replayed). Nothing here is estimated;
   what was not measured is null and the report leaves it out.
   "Effect" of an operating change compares the mean deviation from the limits before and after it. That shows what
   followed the change, not proof that the change caused it, and it is not given when the plant itself was upset meanwhile. */
import { FAULTS } from "../core/faults.js";
import { VARS } from "../core/constants.js";
import { DT, SAFETY } from "../scenarios/run.js";
import { ACTIONS } from "../scenarios/maintenance.js";
import { resources } from "../economics/meter.js";
import { categories, actionStats, economics, quality, share, unneeded } from "./score.js";

const NAMES = { sp: "set point", R: "ratio", mode: "", op: "output", open: "opening", q: "duty", spd: "speed", on: "running", heater: "heater", F: "flow", P: "pressure", T: "temperature", kc: "gain Kc", ti: "integral Ti", td: "derivative Td", byp: "bypass", h: "H limit", hh: "HH limit", l: "L limit", ll: "LL limit" };
const val = v => typeof v === "number" ? String(+v.toPrecision(4)) : v === true ? "on" : v === false ? "off" : v === null ? "none" : String(v);
export const EFFECT = { good: "Followed by improvement", bad: "Followed by worse operation", temp: "Worse at first, then recovered", danger: "Followed by a safety event", none: "No clear effect", mixed: "Plant upset at the same time" };

/** Student interventions (setting up an added instrument is not one): operating changes within 10 s of each other are one intervention. */
export function interventions(run) {
 const L = []; let c = null;
 const own = new Set(run.log.filter(e => e.add && e.add.type === "tx").map(e => e.add.tag));
 for (const e of run.log) {
  if (e.tag === undefined || e.w === "s" || own.has(e.tag)) continue; const t = e.n * DT;
  if (!c || t - c.t1 > 10) { c = { t, t1: t, set: new Map() }; L.push(c) } c.t1 = t; c.set.set(`${e.tag}|${e.f}`, e.v)
 }
 return L.map(x => ({ t: x.t, t1: x.t1, l: [...x.set].map(([k, v]) => { const [tag, f] = k.split("|"); return f === "mode" ? `${tag} to ${v}` : `${tag} ${NAMES[f] ?? f} ${val(v)}` }).join(", "), effect: effectOf(run, x.t, x.t1) }))
}
const mean = (a, i, j) => { const x = a.slice(Math.max(0, i), Math.max(0, j)); return x.length ? x.reduce((p, q) => p + q, 0) / x.length : null };
export function effectOf(run, t0, t1) {
 if (!run.objectives.some(o => o.type === "hold" || o.type === "quality")) return null;
 const d = run.dev, b = mean(d, Math.floor(t0) - 20, Math.floor(t0)), a = mean(d, Math.floor(t1) + 20, Math.floor(t1) + 80); if (b === null || a === null) return null;
 const worse = a - b > 0.25; if (worse && run.safetyLog.some(x => x.t0 > t0 && x.t0 <= t1 + 120)) return "danger";
 if (run.plant.some(p => p.t > t0 - 20 && p.t < t1 + 80) || run.jobs.some(j => j.fixed && j.t > t0 - 20 && j.t < t1 + 80)) return "mixed";
 if (b - a > 0.25) return "good"; if (!worse) return "none";
 const later = mean(d, Math.floor(t1) + 240, Math.floor(t1) + 300); return later !== null && later <= Math.max(1, b + 0.1) ? "temp" : "bad"
}

/** s: {lines, score}. meta: { student, session, status }. */
export function reportOf(run, s, meta = {}) {
 const t = run.n * DT, acts = interventions(run), econ = economics(run), st = actionStats(run), cats = categories(s.lines);
 const unitOfTag = tag => { const r = run.prot.units.find(x => x.tag === tag); return r && r.type === "tx" ? VARS[r.ref.p.v].u : "" };
 const bands = run.objectives.map((o, i) => ({ o, i })).filter(({ o }) => o.type === "hold" || o.type === "quality").map(({ o, i }) => { const h = run.hold[i]; return { type: o.type, tag: o.tag, lo: o.lo, hi: o.hi, from: o.from || 0, u: unitOfTag(o.tag), min: isFinite(h.min) ? h.min : null, max: isFinite(h.max) ? h.max : null, out: h.out, excused: h.ex * DT, f: share(run, i) } });
 const faults = run.faults.map(f => ({ tag: f.tag, k: f.k, l: FAULTS[f.k].l, t: f.t, ordered: f.diagT, repaired: f.repaired, held: f.n ? f.ok / f.n : null, checked: (run.reports.find(r => r.kind === "check" && r.tag === f.tag && r.t >= f.t) || {}).t ?? null }));
 const eps = run.eps.map(e => ({ ...e, u: unitOfTag(e.tag) })), safety = run.safetyLog.map(x => ({ l: SAFETY[x.k], k: x.k, tag: x.tag, t0: x.t0, t1: x.t1 }));
 // everything in order
 const line = [
  ...run.plant.map(p => ({ t: p.t, k: "plant", l: p.l === "fault" ? `${p.tag}: ${FAULTS[p.k].l.toLowerCase()} began` : `Disturbance: ${p.l}` })),
  ...acts.map(a => ({ t: a.t, k: "act", l: a.l, effect: a.effect })),
  ...run.log.filter(e => e.add || e.del).map(e => ({ t: e.n * DT, k: "act", l: e.add ? `Added ${e.add.tag}` : "Removed an added item" })),
  ...run.events.map(e => ({ t: e.t, k: e.k || "note", l: e.l })),
  ...run.alarmLog.map(a => ({ t: a.t0, k: "alarm", l: `Alarm: ${a.m}`, t1: a.t1 })),
  ...eps.filter(e => e.t1 !== null).map(e => ({ t: e.t1, k: "ok", l: `${e.tag} back inside its limits` }))
 ].sort((a, b) => a.t - b.t);
 const ser = run.ser.length > 480 ? run.ser.filter((_, i) => i % Math.ceil(run.ser.length / 480) === 0 || i === run.ser.length - 1) : run.ser.slice();
 const left = run.loops.filter(tag => { const L = ser[ser.length - 1]; return L && L.c[tag] && L.c[tag][3] === "MAN" });
 const R = {
  v: 1, student: meta.student || null, t, limit: run.limit, status: meta.status || (run.done ? "completed" : "stopped"), session: meta.session || null,
  score: s.score, lines: s.lines.map(({ l, cat, w, f, v, why }) => ({ l, cat, w, f, v, why })), cats,
  quality: quality(run), steady: bands.length && run.n ? run.steady / run.n : null, calm: run.calm, bands, faults, jobs: run.jobs.map(j => ({ ...j, l: ACTIONS[j.a].l })), reports: run.reports.slice(), eps, safety,
  alarms: run.alarmLog.map(a => ({ ...a })), stats: st, acts, line, ser, left,
  use: resources({ units: run.prot.units.map(u => u.ref) }).map(r => ({ ...r, qty: run.meter.q[r.k] || 0 })), econ
 };
 R.good = strengths(R, run); R.weak = weaknesses(R, run); return R
}
const T = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`, P = x => `${Math.round(x * 100)} %`;
function strengths(R, run) {
 const L = [];
 for (const f of R.faults) if (f.repaired !== null) { L.push(`${f.tag} repaired ${T(f.repaired - f.t)} after the fault began`); if (f.held !== null && f.held >= 0.8) L.push(`Limits held ${P(f.held)} of the time while ${f.tag} was faulty`) }
 if (R.faults.length && run.loops.length && !R.left.length && run.log.some(e => e.f === "mode" && e.v === "MAN")) L.push("Manual control was temporary: the loops were returned to automatic");
 for (const b of R.bands) if (b.f >= 0.95) L.push(`${b.tag} inside its limits ${P(b.f)} of the time`);
 if (!R.safety.length && R.t >= 60) L.push("No safety events");
 const g = R.acts.filter(a => a.effect === "good").length; if (g) L.push(`${g} change${g > 1 ? "s were" : " was"} followed by better operation`);
 return L
}
function weaknesses(R, run) {
 const L = [];
 for (const f of R.faults) if (f.repaired === null) L.push(`${f.tag} was not repaired`);
 if (R.limit && R.t < R.limit * 0.98) L.push(`${T(R.limit - R.t)} of the process run was not completed`);
 for (const b of R.bands) if (b.f < 0.8 && b.out >= 1) L.push(`${b.tag} outside its limits for ${T(b.out)}`);
 for (const x of R.safety) L.push(`${x.l}: ${x.tag} at ${T(x.t0)}`);
 const u = unneeded(run); if (u) L.push(`${u} repair job${u > 1 ? "s" : ""} on equipment that was not at fault`);
 if (R.left.length) L.push(`Left in manual: ${R.left.join(", ")}`);
 const open = R.eps.filter(e => e.t1 === null); if (open.length) L.push(`Not back inside limits at the end: ${[...new Set(open.map(e => e.tag))].join(", ")}`);
 const b = R.acts.filter(a => a.effect === "bad" || a.effect === "danger").length; if (b) L.push(`${b} change${b > 1 ? "s were" : " was"} followed by worse operation`);
 return L
}
/** Cost against time from the recorded consumption: [[t, cost]]. */
export const costCurve = R => R.econ ? R.ser.map(r => [r.t, R.econ.lines.reduce((a, l) => a + (r.q[l.k] || 0) * l.price, 0)]) : null;
