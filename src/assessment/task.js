/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Task runtime shared by Learn lessons and Troubleshoot scenarios.
   A task definition is data plus small predicates:
     { id, kind: "lesson"|"fault", title, base, brief, steps: [{ text, check(fs, ctx) }], acts?, events?,
       fault?: { tag, k, at, p }, symptoms?: [{ id, text, check(fs, st, task) }], evidence?: [tags], limit? }
   check() is evaluated every step on the TRUE process state; ctx.hold(cond, secs) is true once cond has
   held continuously for secs. Steps complete in order. For a fault task the first step is always
   "find the fault and report it", done by a correct diagnosis; a technician then repairs it 60 s later.
   Every criterion comes from the run as it happened (no end-state-only scoring). */
import { byTag, setFault, repair, FAULTS, alarms } from "../engine.js";
import { buildBase } from "../scenarios/bases.js";

/** Corrective actions offered in the diagnosis form, and which fault classes each one fixes. */
export const ACTIONS = {
 inst: { l: "Repair or replace the transmitter", fixes: ["frozen", "loss", "oor", "noise", "drift"] },
 cal: { l: "Recalibrate the transmitter", fixes: ["cal", "drift"] },
 range: { l: "Correct the transmitter range", fixes: ["range"] },
 valve: { l: "Repair the valve", fixes: ["stuck", "leak", "stiction"] },
 pump: { l: "Find the trip cause and restart the pump", fixes: ["ptrip"] },
 suction: { l: "Restore pump suction conditions", fixes: ["cav"] },
 strainer: { l: "Clean the strainer", fixes: ["block"] },
 cw: { l: "Restore the cooling water supply", fixes: ["cwfail"] },
 clean: { l: "Clean the exchanger", fixes: ["foul"] }
};
export const REPAIR_DELAY = 60;
const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };

/** Open a task: builds its base process, arms its fault. Returns {fs, task}. */
export function startTask(def, opts = {}) {
 const fs = buildBase(def.base, opts.settle);
 if (def.setup) def.setup(fs);
 fs.seed = opts.seed ?? def.seed ?? 1; delete fs.rng;
 if (def.fault) { const u = byTag(fs, def.fault.tag); setFault(u, def.fault.k, def.fault.at, def.fault.p) }
 const steps = (def.kind === "fault" ? [{ text: "Find the fault and report it (Diagnose)", check: (f, c) => c.task.diagOk }] : []).concat(def.steps);
 const task = {
  def, t0: fs.t, cur: 0, steps: steps.map(s => ({ text: s.text, done: false, t: null })), _checks: steps.map(s => s.check), _h: {},
  diagOk: false, diags: [], repairAt: null, repaired: null, symptoms: {}, _sst: {}, safety: {}, done: false, gaveUp: false, events: [], fired: {}, mem: {},
  base: snapshotBase(fs)
 };
 return { fs, task }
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
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export { alarms };
