/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Lesson runtime. A lesson is data plus small predicates:
     { id, kind: "lesson", title, base, brief, steps: [{ text, check(fs, ctx) }], acts?, events? }
   check() is evaluated every step on the true process state; ctx.hold(cond, secs) is true once cond has held continuously
   for secs. Steps complete in order. Assignments are judged elsewhere (exams/design.js). */
import { buildBase } from "../scenarios/bases.js";

const SAFETY = { over: "Tank overflow", trip: "Safety trip", relief: "Relief device opened", rupture: "Vessel rupture" };

/** Open a lesson: builds its base process. Returns {fs, task}. */
export function startTask(def, opts = {}) {
 const fs = buildBase(def.base, opts.settle); if (def.setup) def.setup(fs);
 fs.seed = opts.seed ?? def.seed ?? 1; delete fs.rng;
 return { fs, task: { def, t0: fs.t, cur: 0, steps: def.steps.map(s => ({ text: s.text, done: false, t: null })), _checks: def.steps.map(s => s.check), _h: {}, safety: {}, done: false, gaveUp: false, events: [], fired: {}, mem: {}, base: snapshotBase(fs) } }
}
function snapshotBase(fs) { const b = {}; for (const u of fs.units) if (u.type === "pid") b[u.tag] = { op: u.p.op, sp: u.p.sp }; else if (u.type === "tx") b[u.tag] = { v: u.s.v }; return b }

/** Advance task bookkeeping after one simulation step of dt seconds. */
export function tickTask(fs, task, dt, log) {
 const d = task.def, el = fs.t - task.t0;
 for (const [i, e] of (d.events || []).entries()) if (!task.fired[i] && el >= e.t) { task.fired[i] = true; e.f(fs); note(task, fs, e.l, log) }
 for (const u of fs.units) {
  const z = u.s || {}; let k = null;
  if ((u.type === "tank" || u.type === "cstr") && z.over) k = "over"; else if (u.type === "trip" && u.p.role !== "ilk" && z.tr) k = "trip"; else if (u.type === "psv" && (z.burst || z.open > 1)) k = "relief"; else if (u.type === "drum" && z.rup) k = "rupture";
  if (k && task.safety[k] === undefined) { task.safety[k] = fs.t; note(task, fs, `${SAFETY[k]}: ${u.tag}`, log) }
 }
 if (task.done || task.gaveUp) return;
 const i = task.cur, h = task._h[i] || (task._h[i] = { n: 0 });
 const ctx = { task, el, hold: (cond, secs) => { h.n = cond ? h.n + dt : 0; return h.n >= secs - 1e-9 }, mem: task.mem };
 if (task._checks[i](fs, ctx)) { task.steps[i].done = true; task.steps[i].t = fs.t; task.cur++; if (task.cur >= task.steps.length) { task.done = true; task.doneAt = fs.t; note(task, fs, "Task complete", log) } }
}
function note(task, fs, l, log) { task.events.push({ t: fs.t, l }); if (log) log(l) }

/** What the debrief shows. */
export const result = (fs, task) => ({ done: task.done, steps: task.steps, events: task.events, safety: Object.entries(task.safety).map(([k, t]) => ({ l: SAFETY[k], t })) });
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
