/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Every troubleshooting scenario: (1) doing nothing does not complete it, (2) the fault leaves at least two
   observable symptoms, (3) the scripted correct recovery completes it in time, (4) a wrong diagnosis is rejected. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { FAULT_TASKS } from "../src/scenarios/troubleshoot.js";
import { startTask, tickTask, diagnose, result } from "../src/assessment/task.js";

function play(def, solve, secs = 1800) {
 const { fs, task } = startTask(def); const c = E.compile(fs); const api = { diagnose: d => diagnose(fs, task, d), el: 0 };
 for (let i = 0, n = Math.round(secs / 0.1); i < n && !task.done; i++) { E.step(fs, c, 0.1); tickTask(fs, task, 0.1); api.el = fs.t - task.t0; if (solve) def.solve(fs, task, api) }
 return { fs, task, r: result(fs, task) }
}

test("10+ fault scenarios across all four difficulties", () => {
 assert.ok(FAULT_TASKS.length >= 10);
 assert.deepEqual([...new Set(FAULT_TASKS.map(d => d.diff))].sort(), [1, 2, 3, 4]);
 assert.equal(new Set(FAULT_TASKS.map(d => d.id)).size, FAULT_TASKS.length);
});
for (const def of FAULT_TASKS) {
 test(`${def.id}: doing nothing fails, and leaves ≥2 symptoms`, () => {
  const { task, r } = play(def, false);
  assert.equal(task.done, false);
  const seen = r.symptoms.filter(s => s.t !== null);
  assert.ok(seen.length >= 2, `symptoms seen: ${seen.map(s => s.text).join("; ") || "none"}`);
 });
 test(`${def.id}: the correct recovery completes it`, () => {
  const { task, r } = play(def, true);
  assert.equal(task.done, true, `steps: ${JSON.stringify(task.steps)} events: ${task.events.map(e => e.l).join(" / ")}`);
  assert.equal(r.lines.find(l => l.l === "Diagnosis").v, 40);
  assert.equal(r.lines.find(l => l.l === "Corrective action").v, 15);
  assert.equal(r.lines.find(l => l.l === "Recovery").v, 10);
 });
}
test("a wrong diagnosis is rejected and costs points", () => {
 const def = FAULT_TASKS[0]; const { fs, task } = startTask(def); const c = E.compile(fs); E.run(fs, c, 60);
 const w = diagnose(fs, task, { tag: "LV-101", k: "stuck", action: "valve", evidence: [] }); assert.equal(w.correct, false); assert.equal(task.repairAt, null);
 const ok = diagnose(fs, task, { tag: "LT-101", k: "loss", action: "inst", evidence: ["LT-101"] }); assert.equal(ok.correct, true);
 const r = result(fs, task); assert.equal(r.lines[0].v, 30); assert.equal(r.lines[2].v, 8);
});
test("the same scenario and seed replays identically", () => {
 const def = FAULT_TASKS.find(d => d.id === "t-stiction"); const a = play(def, false, 300), b = play(def, false, 300);
 assert.deepEqual(a.fs.units.map(u => u.s.v ?? null), b.fs.units.map(u => u.s.v ?? null));
});
