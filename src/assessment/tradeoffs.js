/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* How well a design did the job, beside pass or fail: how far the controlled values moved, how hard the valves worked and
   how much was added. Measured during the standard test (exams/design.js); it never changes a verdict.
   What is measured follows from the objectives:
     deviation, end or range with two limits → average and largest distance from the target (the middle of the limits)
     one limit → lowest or highest value     stable → highest minus lowest     total → the amount     recover → time below
   Most standard tests have clean measurements, so a high gain would look free. Real signals are noisy, and a high gain passes
   the noise on to the valve. This is measured apart: a copy of the steady plant runs 1 min with a little noise (NOISE, or
   more where the transmitter has more). Damping set on a transmitter helps here, as it would in a plant.
   A figure is { k, l, u, v, b }: key, label, unit, value, and which is better ("low" or "high"). */
import { compile } from "../core/compile.js";
import { step } from "../core/simulation.js";
import { signalOf } from "../core/models.js";
import { byTag, unitBy } from "../core/model.js";
import { pointOf, valueOf, unitOf } from "../core/points.js";
import { isAdded } from "../scenarios/run.js";

/** Least noise on every transmitter in the noise run: 1 σ in % of its range, a new value every step. */
export const NOISE = 0.1;
const has = v => Number.isFinite(v);
const R3 = v => +(+v).toPrecision(3);

/** How far each moved element travels in 1 min with noisy measurements, % per min. Runs on a copy. */
function noisy(fs, mv, dt) {
 const f = structuredClone(fs), c = compile(f), L = mv.map(m => ({ m, u: unitBy(f, m.u.id), was: m.u.s[m.f], sum: 0 })); delete f.rng; f.seed = 1;
 for (const u of f.units) if (u.type === "tx" && !u.fault) u.p.noise = Math.max(NOISE, signalOf(f.model, u).noise);
 for (let i = 0, n = Math.round(60 / dt); i < n; i++) { step(f, c, dt); for (const x of L) { const v = x.u.s[x.m.f]; if (has(v) && has(x.was)) x.sum += Math.abs(v - x.was); x.was = v } }
 for (const x of L) x.m.noise = x.sum
}
/** Call when the plant is steady, before the first disturbance. skip: tags of elements that are not the student's to control. */
export function startTrade(fs, cmp, objectives, skip = [], dt = 0.1) {
 const P = new Map(), mv = [];
 for (const o of objectives) {
  if (o.type !== "req" || o.k === "run") continue; const u = byTag(fs, o.tag), pt = u && pointOf(u, o.k); if (!pt) continue; const key = `${o.tag}|${o.k}`;
  const p = P.get(key) || { key, u, k: o.k, l: `${o.tag} ${pt.l === "pH" ? "pH" : pt.l.toLowerCase()}`, unit: unitOf(cmp, u, o.k), x: null, to: 0, n: 0, sum: 0, max: 0 }; P.set(key, p);
  const end = o.to || Infinity, two = has(o.lo) && has(o.hi), x = o.test === "dev" ? o.x : two && (o.test === "end" || o.test === "range") ? (o.lo + o.hi) / 2 : null;
  if (has(x)) { if (p.x === null || o.test === "dev") p.x = R3(x); p.to = Math.max(p.to, end) }
  else if (o.test === "range" && has(o.lo)) p.min = { to: end, v: Infinity }; else if (o.test === "range" && has(o.hi)) p.top = { to: end, v: -Infinity };
  else if (o.test === "stable") p.sp = { a: Infinity, b: -Infinity }; else if (o.test === "total") p.tot = { v: 0, b: has(o.hi) ? "low" : "high" }; else if (o.test === "recover" && has(o.lo)) p.rec = { lo: o.lo, v: 0 }
 }
 for (const u of fs.units) if (["valve", "pump", "comp"].includes(u.type) && !skip.includes(u.tag) && fs.signals.some(g => g.b[0] === u.id && g.b[1] === "op")) mv.push({ u, f: u.type === "valve" ? "open" : "spd", was: null, sum: 0, rev: 0, dir: 0, ref: null });
 if (mv.length) noisy(fs, mv, dt); return { P: [...P.values()], mv, fs, n: 0 }
}
/** After every step of the test. Positions are read every step, the controlled values once a second. */
export function tickTrade(T, cmp, dt) {
 for (const m of T.mv) { const v = m.u.s[m.f]; if (!has(v)) continue; if (m.was !== null) m.sum += Math.abs(v - m.was); m.was = v;
  if (m.ref === null) m.ref = v; else if (Math.abs(v - m.ref) >= 1) { const d = Math.sign(v - m.ref); if (m.dir && d !== m.dir) m.rev++; m.dir = d; m.ref = v } }   // moves of less than 1 % do not count as a change of direction
 const each = Math.round(1 / dt); if (++T.n % each) return; const t = T.n * dt;
 for (const p of T.P) {
  const v = valueOf(cmp, p.u, p.k); if (!has(v)) continue;
  if (p.x !== null && t <= p.to + 1e-9) { const e = Math.abs(v - p.x); p.n++; p.sum += e; p.max = Math.max(p.max, e) }
  if (p.min && t <= p.min.to + 1e-9) p.min.v = Math.min(p.min.v, v); if (p.top && t <= p.top.to + 1e-9) p.top.v = Math.max(p.top.v, v);
  if (p.sp) { p.sp.a = Math.min(p.sp.a, v); p.sp.b = Math.max(p.sp.b, v) } if (p.tot) p.tot.v += v / 1000; if (p.rec && v < p.rec.lo) p.rec.v++
 }
}
/** The figures. run: the scenario run, to count what was added. */
export function readTrade(T, run) {
 const out = [], add = (k, l, u, v, b) => { if (has(v)) out.push({ k, l, u, v: R3(v), b }) };
 for (const p of T.P) {
  if (p.x !== null && p.n) { add(`${p.key}|avg`, `${p.l}: average distance from ${p.x} ${p.unit}`.trim(), p.unit, p.sum / p.n, "low"); add(`${p.key}|max`, `${p.l}: largest distance from ${p.x} ${p.unit}`.trim(), p.unit, p.max, "low") }
  if (p.min) add(`${p.key}|min`, `${p.l}: lowest value`, p.unit, p.min.v, "high"); if (p.top) add(`${p.key}|top`, `${p.l}: highest value`, p.unit, p.top.v, "low");
  if (p.sp) add(`${p.key}|var`, `${p.l}: highest minus lowest`, p.unit, p.sp.b - p.sp.a, "low"); if (p.tot) add(`${p.key}|tot`, `${p.u.tag}: total amount`, "m³", p.tot.v, p.tot.b); if (p.rec) add(`${p.key}|rec`, `${p.l}: time below ${p.rec.lo} ${p.unit}`, "s", p.rec.v, "low")
 }
 for (const m of T.mv) { add(`${m.u.tag}|travel`, `${m.u.tag}: total movement`, "%", m.sum, "low"); add(`${m.u.tag}|rev`, `${m.u.tag}: changes of direction`, "", m.rev, "low"); add(`${m.u.tag}|noise`, `${m.u.tag}: movement with a noisy signal`, "% per min", m.noise, "low") }
 add("parts", "Instruments and blocks added", "", T.fs.units.filter(u => isAdded(run, u.id)).length, "low");
 return out
}

/* ---------- attempts ---------- */
/** Attempts kept for one assignment. */
export const KEEP = 6;
/** The design without what the running plant changes by itself and without where things are drawn. */
const core = d => JSON.stringify([d.units.map(u => { const { op, sp, ...p } = u.p; return [u.id, u.type, u.tag, u.type !== "pid" ? u.p : { ...p, ...(u.p.mode === "MAN" ? { op } : {}), ...(u.p.mode === "CAS" || (u.p.mode === "MAN" && u.p.trk !== false) ? {} : { sp }) }] }), d.streams.map(s => [s.a, s.b, s.vol]), d.signals.map(s => [s.a, s.b])]);
export const sameDesign = (a, b) => !!a && !!b && core(a) === core(b);
/** Adds a tested design to the list. The same design again does not become a new attempt. Returns { tries, n: number of this attempt }. */
export function addTry(tries, { design, trade, lines }) {
 const L = Array.isArray(tries) ? tries.filter(x => x && Array.isArray(x.trade) && x.design) : [], i = L.findIndex(x => sameDesign(x.design, design)), met = lines.filter(l => l.status === "met").length;
 const t = { n: i >= 0 ? L[i].n : L.reduce((a, x) => Math.max(a, x.n), 0) + 1, ok: met === lines.length, met, of: lines.length, trade, design };
 return { tries: [...L.filter((_, j) => j !== i), t].slice(-KEEP).sort((a, b) => a.n - b.n), n: t.n }
}
/** Settings of the controllers in a design, and damped transmitters: [[tag, "SP 50, Kc 6, Ti 150 s"], [tag, "damping 5 s"]]. */
export const tuningOf = d => [...d.units.filter(u => u.type === "pid").map(u => [u.tag, `${u.p.mode === "CAS" ? "CAS" : u.p.nosp ? "no SP" : `SP ${R3(u.p.sp)}`}, Kc ${R3(u.p.kc)}, Ti ${R3(u.p.ti)} s${u.p.mode === "MAN" ? ", in MAN" : ""}`]), ...d.units.filter(u => u.type === "tx" && u.p.damp > 0).map(u => [u.tag, `damping ${R3(u.p.damp)} s`])];

/** What became clearly better or worse (by a quarter or more) from attempt a to b: { better, worse: [{l, u, a, b}] }. */
export function compare(a, b) {
 const better = [], worse = [];
 for (const y of b.trade) {
  const x = a.trade.find(q => q.k === y.k); if (!x || !has(x.v) || !has(y.v)) continue; const hi = Math.max(Math.abs(x.v), Math.abs(y.v)), lo = Math.min(Math.abs(x.v), Math.abs(y.v));
  if (hi < 0.01 || hi < 1.25 * lo || (/\|rev$/.test(y.k) && hi - lo < 3)) continue;
  (y.b === "low" === y.v < x.v ? better : worse).push({ k: y.k, l: y.l, u: y.u, a: x.v, b: y.v })
 }
 return { better, worse }
}
