/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Task runtime shared by Learn lessons and Troubleshoot scenarios.
   A task definition is data plus small predicates:
     { id, kind: "lesson"|"fault", title, base, brief, steps: [{ text, check(fs, ctx) }], acts?, events?,
       fault?: { tag, k, at, p }, symptoms?: [{ id, text, check(fs, st, task) }], evidence?: [tags], limit? }
   check() is evaluated every step on the TRUE process state; ctx.hold(cond, secs) is true once cond has
   held continuously for secs. Steps complete in order. For a fault task the first step is always
   "find the fault and report it", done by a correct diagnosis; a technician then repairs it 60 s later.
   In the app a fault task also has a scenario run (scenarios/run.js, opts.live): the student sends the field crew from the
   plant instead of filling in a diagnosis, and result() marks what was done. diagnose() is the older route, kept for
   scripted use.
   Every criterion comes from the run as it happened (no end-state-only scoring). */
import { byTag, setFault, repair, FAULTS, alarms } from "../engine.js";
import { buildBase } from "../scenarios/bases.js";
import { ACTIONS, WORK_TIME } from "../scenarios/maintenance.js";
import { TROUBLE } from "../scenarios/policy.js";
import { createRun, tick, seal, faultStarted, disturbed } from "../scenarios/run.js";
import { share, total, unneeded, jobFactor } from "./score.js";
import { reportOf } from "./report.js";
export { ACTIONS };

export const REPAIR_DELAY = WORK_TIME;
const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };

/** Open a task: builds its base process, arms its fault. Returns {fs, task}. */
export function startTask(def, opts = {}) {
 const fs = buildBase(def.base, opts.settle);
 if (def.setup) def.setup(fs);
 fs.seed = opts.seed ?? def.seed ?? 1; delete fs.rng;
 if (def.fault) { const u = byTag(fs, def.fault.tag); setFault(u, def.fault.k, def.fault.at, def.fault.p) }
 const steps = (def.kind === "fault" ? [{ text: "Find what is wrong and have it repaired", check: (f, c) => c.task.diagOk }] : []).concat(def.steps);
 const task = {
  def, t0: fs.t, cur: 0, steps: steps.map(s => ({ text: s.text, done: false, t: null })), _checks: steps.map(s => s.check), _h: {},
  diagOk: false, diags: [], repairAt: null, repaired: null, symptoms: {}, _sst: {}, safety: {}, done: false, gaveUp: false, events: [], fired: {}, mem: {},
  base: snapshotBase(fs)
 };
 if (opts.live && def.kind === "fault") task.run = createRun(fs, { policy: TROUBLE, objectives: def.bands.map(b => ({ type: "hold", w: 1, ...b })), limit: def.limit || 1800 });
 return { fs, task }
}
/** Live fault task: one step of bookkeeping after the engine step. */
export function tickLive(fs, cmp, task, log) {
 const run = task.run, d = task.def; run.n++;
 if (!run.faults.length && fs.t - task.t0 >= d.fault.at) faultStarted(run, d.fault.tag, d.fault.k, 0);
 const n = Object.keys(task.fired).length; tickTask(fs, task, 0.1, null); if (Object.keys(task.fired).length > n) disturbed(run, d.events[n].l);
 tick(fs, cmp, run, log); seal(fs, run);
 const f = run.faults[0]; if (f && f.repaired !== null && !task.repaired) { task.diagOk = true; task.repaired = fs.t }
}
function snapshotBase(fs) { const b = {}; for (const u of fs.units) if (u.type === "pid") b[u.tag] = { op: u.p.op, sp: u.p.sp }; else if (u.type === "tx") b[u.tag] = { v: u.s.v }; return b }

/** Advance task bookkeeping after one simulation step of dt seconds. */
export function tickTask(fs, task, dt, log) {
 const d = task.def, el = fs.t - task.t0;
 for (const [i, e] of (d.events || []).entries()) if (!task.fired[i] && el >= e.t) { task.fired[i] = true; e.f(fs); note(task, fs, e.l, log) }
 if (task.repairAt !== null && !task.repaired && fs.t >= task.repairAt) { const u = byTag(fs, d.fault.tag); repair(u); task.repaired = fs.t; note(task, fs, `Technician repaired ${u.tag}`, log) }
 for (const s of d.symptoms || []) if (task.symptoms[s.id] === undefined && s.check(fs, task._sst[s.id] || (task._sst[s.id] = {}), task)) task.symptoms[s.id] = fs.t;
 for (const u of fs.units) {
  const z = u.s || {}; let k = null;
  if (u.type === "tank" && z.over) k = "over"; else if (u.type === "trip" && z.tr) k = "trip"; else if (u.type === "psv" && (z.burst || z.open > 1)) k = "relief"; else if (u.type === "drum" && z.rup) k = "rupture";
  if (k && task.safety[k] === undefined) { task.safety[k] = fs.t; note(task, fs, `${SAFETY[k]}: ${u.tag}`, log) }
 }
 if (task.done || task.gaveUp) return;
 const i = task.cur, h = task._h[i] || (task._h[i] = { n: 0 });
 const ctx = { task, el, hold: (cond, secs) => { h.n = cond ? h.n + dt : 0; return h.n >= secs - 1e-9 }, mem: task.mem };
 if (task._checks[i](fs, ctx)) { task.steps[i].done = true; task.steps[i].t = fs.t; task.cur++; if (task.cur >= task.steps.length) { task.done = true; task.doneAt = fs.t; note(task, fs, "Task complete", log) } }
}
function note(task, fs, l, log) { task.events.push({ t: fs.t, l }); if (log) log(l) }

/** Submit a diagnosis {tag, k, action, evidence: [tags]}. A correct unit + fault class arms the repair. */
export function diagnose(fs, task, d) {
 const f = task.def.fault, unitOk = d.tag === f.tag, kindOk = unitOk && d.k === f.k, actionOk = !!(ACTIONS[d.action] && ACTIONS[d.action].fixes.includes(f.k));
 const r = { t: fs.t, ...d, unitOk, kindOk, actionOk, correct: unitOk && kindOk };
 task.diags.push(r);
 if (r.correct && !task.diagOk) { task.diagOk = true; task.repairAt = fs.t + REPAIR_DELAY; task.events.push({ t: fs.t, l: `Diagnosis accepted: ${f.tag} ${FAULTS[f.k].l.toLowerCase()}` }) }
 else if (!r.correct) task.events.push({ t: fs.t, l: `Diagnosis rejected: ${d.tag || "?"}` });
 return r
}

/** Score and breakdown for a fault task (lessons report steps only). Each line shows its formula. */
export function result(fs, task) {
 const d = task.def, out = { done: task.done, steps: task.steps, events: task.events, symptoms: (d.symptoms || []).map(s => ({ text: s.text, t: task.symptoms[s.id] ?? null })), safety: Object.entries(task.safety).map(([k, t]) => ({ l: SAFETY[k], t })) };
 if (d.kind !== "fault") return out;
 if (task.run) return { ...out, ...liveResult(task) };
 const first = task.diags.findIndex(x => x.correct), wrong = first < 0 ? task.diags.length : first, ok = first >= 0 ? task.diags[first] : null;
 const key = d.evidence || [], ev = ok ? key.filter(t => (ok.evidence || []).includes(t)).length : 0;
 const lines = [
  { l: "Diagnosis", max: 40, v: ok ? Math.max(10, 40 - 10 * wrong) : 0, why: ok ? `correct${wrong ? ` after ${wrong} wrong attempt${wrong > 1 ? "s" : ""} (−10 each)` : " first time"}` : "not found" },
  { l: "Corrective action", max: 15, v: ok && ok.actionOk ? 15 : 0, why: ok ? (ok.actionOk ? ACTIONS[ok.action].l : "action would not fix this fault") : "—" },
  { l: "Evidence", max: 15, v: key.length ? Math.round(15 * ev / key.length) : 15, why: `${ev} of ${key.length} key readings cited (${key.join(", ")})` },
  { l: "Safety", max: 20, v: Math.max(0, 20 - 10 * Object.keys(task.safety).length), why: Object.keys(task.safety).length ? Object.keys(task.safety).map(k => SAFETY[k]).join(", ") + " (−10 each)" : "no safety events" },
  { l: "Recovery", max: 10, v: task.done && (task.doneAt - task.t0) <= (d.limit || 1800) ? 10 : 0, why: task.done ? `process recovered at ${mmss(task.doneAt - task.t0)}` : "process not recovered" }
 ];
 return { ...out, lines, score: lines.reduce((a, x) => a + x.v, 0), fault: { tag: d.fault.tag, l: FAULTS[d.fault.k].l, at: d.fault.at } }
}
/** Marks for a live fault task (100). Interacting with the plant costs nothing; only its consequences count. */
export function liveResult(task) {
 const run = task.run, d = task.def, f = run.faults[0], fixed = !!f && f.repaired !== null, u = unneeded(run), nS = Object.keys(run.safety).length;
 // a recovered plant is marked on the time it took; one that was abandoned, on the whole time allowed
 const save = run.limit; if (task.done) run.limit = 0; const D = task.done ? 1 : Math.min(1, run.n * 0.1 / save);
 const op = run.objectives.reduce((a, _, i) => a + share(run, i), 0) / run.objectives.length;
 const lines = [
  { l: "Fault repaired", cat: "Faults", w: 40, f: fixed ? jobFactor(u) : 0, why: (fixed ? `${f.tag} repaired at ${mmss(f.repaired)}` : "not repaired") + (u ? `; ${u} unnecessary job${u > 1 ? "s" : ""}` : "") },
  { l: "Plant inside its limits", cat: "Operation", w: 20, f: op, why: `${Math.round(op * 100)} % of the time, without the first ${run.grace} s after each upset` },
  { l: "Normal operation restored", cat: "Stability", w: 20, f: task.done ? 1 : 0, why: task.done ? `at ${mmss(task.doneAt - task.t0)}` : "not reached" },
  { l: "Safety", cat: "Safety", w: 20, f: Math.max(0, 1 - 0.5 * nS) * D, why: nS ? `${nS} safety event${nS > 1 ? "s" : ""} (−50 % each)` : "no safety events" }
 ].map(x => ({ ...x, v: x.w * x.f, max: x.w }));
 const score = total(lines), report = reportOf(run, { lines, score }, { status: task.done ? "recovered" : "gave up" }); run.limit = report.limit = save;
 return { lines, score, fault: { tag: d.fault.tag, l: FAULTS[d.fault.k].l, at: d.fault.at }, report }
}
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export { alarms };
