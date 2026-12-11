/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Judging a design (assignments with judge: "design").
   The student builds and experiments freely; nothing that happens meanwhile is judged. What is judged is the design:
   LoopLab takes the sheet, puts it on a fresh copy of the starting plant, leaves it alone until it is steady, and then runs
   the standard test of the assignment (its events, its length). The same design always gives the same result, for the
   student and for the instructor, and the score in a file is never read.
   A design file is not trusted: it is applied to the assignment's own plant under its permissions, so a protected unit, a
   feed or a limit that was edited in the file simply does not arrive (refused lists what was left out).
   If the simulation itself is in doubt (invalid numbers, or a material balance that does not close), LoopLab says so and
   gives no verdict. */
import { compile, step, resetRules } from "../engine.js";
import { initState, initAll, unitBy } from "../core/model.js";
import { noSp } from "../control/pid.js";
import { srcOf } from "../core/compile.js";
import { TYPES } from "../core/types.js";
import { signalOf } from "../core/models.js";
import { createRun, commit, seal, isOwn } from "../scenarios/run.js";
import { canSet } from "../scenarios/policy.js";
import { sanitize, ser } from "../storage/import-export.js";
import { startBalance, tickBalance, readBalance } from "../analysis/balance.js";
import { baseOf, isDesign } from "./package.js";
import { policyOf, advance, rules3, DT } from "./runner.js";
import { scoreRun } from "./grader.js";
import { startTrade, tickTrade, readTrade } from "../assessment/tradeoffs.js";
import { startWhy, tickWhy, testWhy, readWhy } from "../assessment/why.js";
import { reportOf } from "../assessment/report.js";

export { isDesign };
/** Undisturbed process time before the test begins, s: at least PRE, and up to PRE_MAX until the loops are steady. */
export const PRE = 1800, PRE_MAX = 5400;
/** Largest material balance error (%) with which a verdict is given. */
export const MAX_ERR = 1;

/** The design on a sheet: equipment, connections and settings, without what is happening in the plant. */
export function designOf(fs) {
 const f = sanitize(JSON.parse(ser(fs))).f;             // values changed by events return to the designed ones; faults go
 return { name: f.name, model: f.model, units: f.units.map(({ s, ...u }) => u), streams: f.streams.map(({ s, ...o }) => o), signals: f.signals }
}

/** A fresh starting plant with the student's design on it: { fs, ex, refused }. sheet null = the plant as given out. */
export function plantWith(pkg, sheet) {
 const fs = baseOf(pkg); delete fs.events; delete fs.view; delete fs.brief; initAll(fs); fs.name = pkg.title; fs.seed = pkg.seed; delete fs.rng; fs.ev = [];
 const ex = Object.assign(createRun(fs, { policy: policyOf(pkg), objectives: pkg.objectives, limit: pkg.limit, grace: 0, watch: pkg.watch, econ: pkg.objectives.some(o => o.type === "spend") ? pkg.econ : null }), { pkg, fired: {}, diags: [], done: false });
 let refused = [];
 // A running controller moves its own output, so the output in a sheet depends on the moment it was taken. It is not part of
 // the design: a controller in AUTO or CAS starts from the output given with the plant, an added one from the default.
 const op0 = new Map(fs.units.filter(u => u.type === "pid").map(u => [u.id, u.p.op]));
 if (sheet) { const d = sanitize(sheet).f; for (const u of d.units) if (u.type === "pid" && u.p.mode !== "MAN") u.p.op = op0.get(u.id) ?? TYPES.pid.p.op; put(fs, ex, d); refused = commit(fs, ex).rejected; fs.units.forEach(u => initState(u, true)); seal(fs, ex) }
 return { fs, ex, refused: [...new Set(refused)] }
}
function put(fs, run, d) {
 const now = new Map(d.units.map(u => [u.id, u])), prot = new Set(run.prot.links.map(l => l.id));
 fs.units = fs.units.filter(u => now.has(u.id) || !isOwn(run, u.id));
 for (const u of d.units) {
  const o = unitBy(fs, u.id); if (!o) { fs.units.push({ ...u, s: {} }); continue } if (o.type !== u.type) continue;
  const own = isOwn(run, o.id); if (own) { o.p = { ...u.p }; o.x = u.x; o.y = u.y; o.flip = u.flip; if (u.sc) o.sc = u.sc; else delete o.sc; if (u.np) o.np = u.np }
  else for (const f in u.p) if (u.p[f] !== o.p[f] && (f in o.p || f === "damp") && !canSet(run.policy, o, f, "p")) o.p[f] = u.p[f]
 }
 fs.units.forEach(u => initState(u, true));
 const ok = o => unitBy(fs, o.a[0]) && unitBy(fs, o.b[0]);
 fs.streams = [...fs.streams.filter(o => prot.has(o.id)), ...d.streams.filter(o => !prot.has(o.id))].filter(ok);
 fs.signals = [...fs.signals.filter(o => prot.has(o.id)), ...d.signals.filter(o => !prot.has(o.id))].filter(ok);
 fs.n = Math.max(fs.n, d.n)
}

/** Runs the plant undisturbed until it is steady. With noisy measurements the 10 min averages are compared. Yields the share done; each(): called after every step. */
export function* settling(pkg, fs, cmp, each) {
 if (pkg.sheet && pkg.sheet.start === "initial") return; const lo = PRE / DT, hi = PRE_MAX / DT, K = fs.units.filter(u => u.type === "pid" && u.p.mode !== "MAN"), noisy = fs.units.some(u => u.type === "tx" && signalOf(fs.model, u).noise > 0); let was = null, sum = K.flatMap(() => [0, 0]);
 for (let i = 0; i < hi; i++) {
  if (i % 6000 === 0) { const now = noisy && i ? sum.map(v => v / 6000) : K.flatMap(u => [u.p.op, u.s.pv ?? 0]); sum.fill(0); if (i >= lo && was.every((v, j) => Math.abs(v - now[j]) < 0.5)) return; was = now }
  step(fs, cmp, DT); if (noisy) K.forEach((u, j) => { sum[2 * j] += u.p.op; sum[2 * j + 1] += u.s.pv ?? 0 }); if (each) each(); if (i % 1500 === 0) yield Math.min(1, i / lo)
 }
}
const bad = fs => fs.units.some(u => Object.values(u.s || {}).some(v => typeof v === "number" && !Number.isFinite(v)));
/** The standard test, as a generator so that the window stays alive: yields the share done (0…1), returns the result. */
export function* testing(pkg, sheet) {
 const { fs, ex, refused } = plantWith(pkg, sheet), cmp = compile(fs), notes = [], all = Math.round(pkg.limit / DT), seen = new Set(), lock = (pkg.allow && pkg.allow.lock) || [], W = startWhy(fs, cmp, pkg.objectives, lock);
 const empty = fs.units.filter(u => noSp(u) && !(u.p.mode === "CAS" && srcOf(cmp, u, "sp"))).map(u => u.tag); if (empty.length) notes.push(`No set point entered: ${empty.join(", ")}. Enter SP, then switch to AUTO`);
 const man = fs.units.filter(u => u.type === "pid" && u.p.mode === "MAN" && !empty.includes(u.tag)).map(u => u.tag); if (man.length) notes.push(`In manual: ${man.join(", ")}. A controller in MAN does not react during the test`);
 for (const x of settling(pkg, fs, cmp, () => {
  tickWhy(W);
  for (const u of fs.units) if (((u.type === "tank" || u.type === "cstr") && u.s.over) || (u.type === "trip" && u.p.role !== "ilk" && u.s.tr) || (u.type === "drum" && u.s.rup)) seen.add(u.tag)
 })) yield x / 2;
 if (seen.size) notes.push(`Already before the first disturbance, ${[...seen].join(", ")} overflowed, tripped or burst: the plant does not run steadily with this design`);
 fs.t = 0; for (const u of fs.units) if (u.type === "tank" || u.type === "cstr") u.s.spill = u.s.leak = u.s.evap = 0; seal(fs, ex); testWhy(W);
 const b = startBalance(fs), tr = startTrade(fs, cmp, pkg.objectives, lock, DT); while (!ex.done) { advance(fs, cmp, ex); tickBalance(b, cmp, DT); tickTrade(tr, cmp, DT); tickWhy(W); if (ex.n % 1500 === 0) yield 0.5 + ex.n / all / 2 }
 const bal = readBalance(b, fs), doubt = bad(fs) ? "the simulation produced an invalid number" : Math.abs(bal.pct) > MAX_ERR ? `the material balance of the simulation is off by ${Math.abs(bal.pct).toFixed(1)} %` : "";
 const s = scoreRun(ex); if (doubt) { s.lines.forEach(l => { l.status = "none"; l.v = l.f = 0; l.why = `not judged: ${doubt}` }); s.score = null; notes.unshift(`LoopLab gives no verdict on this design, because ${doubt}. Judge it by hand`) }
 return { fs, ex, ...s, trade: doubt ? [] : readTrade(tr, ex), why: doubt ? [] : readWhy(W, s.lines, ex, pkg.limit), notes, refused, doubt, balance: bal, met: s.lines.filter(l => l.status === "met").length, of: s.lines.length, solved: s.lines.every(l => l.status === "met") }
}
export function testDesign(pkg, sheet) { const g = testing(pkg, sheet); for (;;) { const r = g.next(); if (r.done) return r.value } }
export const testReport = (r, meta) => ({ ...reportOf(r.ex, r, { status: "completed", ...meta }), why: r.why });

/** One step of the student's own plant. Nothing is recorded; while they watch the test, its events happen. */
export function liveStep(fs, cmp, ex, log) {
 if (ex.watching) rules3(fs, cmp, ex, log, true);
 step(fs, cmp, DT); ex.n++; seal(fs, ex);
 if (ex.watching && fs.t >= ex.pkg.limit - 1e-6) { ex.watching = false; resetRules(fs); seal(fs, ex); return true }
 return false
}
/** Grade of a result file made from a design. */
export function gradeDesign(pkg, res) {
 const none = !res.design || typeof res.design !== "object", r = testDesign(pkg, none ? null : res.design), problems = none ? ["The file contains no design: the plant was judged as it was given out"] : r.refused.map(x => `Left out of the design: ${x}`), se = res.session && typeof res.session === "object" ? res.session : {};
 if (Number.isFinite(se.used) && pkg.clock && se.used > pkg.clock + 5) problems.push("The file reports more real time than the assignment allows");
 if (Array.isArray(se.flags)) se.flags.slice(0, 5).forEach(f => problems.push(String(f).slice(0, 160)));
 return { v: pkg.v, ok: true, design: res.design, text: String(res.text || "").slice(0, 4000), met: r.met, of: r.of, open: r.lines.filter(l => l.status === "near" || l.status === "none").length, notes: r.notes, problems, student: res.student, at: res.at, minutes: +(pkg.limit / 60).toFixed(1), finished: true, resumes: Array.isArray(res.resumes) ? res.resumes.length : 0, lines: r.lines, score: r.score, report: testReport(r, { student: res.student, session: se }), fs: r.fs, ex: r.ex }
}

/* ---------- the instructor's word ---------- */
/** Verdicts after the instructor's corrections. over: { index: status }. The mark is recalculated; nothing else changes. */
export function settled(lines, over, marks) {
 const L = lines.map((l, i) => { const s = over && over[i]; if (!s || s === l.status) return l; const f = s === "met" ? 1 : 0; return { ...l, status: s, f, v: (l.w || 0) * f, by: true } }), W = L.reduce((a, l) => a + (l.w || 0), 0);
 return { lines: L, met: L.filter(l => l.status === "met").length, of: L.length, score: marks && W ? Math.round(100 * L.reduce((a, l) => a + l.v, 0) / W) : null, open: L.filter(l => l.status === "near" || l.status === "none").length }
}
