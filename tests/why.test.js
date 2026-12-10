/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* What went wrong (assessment/why.js): a fault is built into a working design, and the record must name that fault. */
import test from "node:test";
import assert from "node:assert/strict";
import { byTag } from "../src/engine.js";
import { ASSIGNMENTS, assignmentById, assignmentSheet, packageOf } from "../src/scenarios/assignments.js";
import { testDesign, designOf, gradeDesign, testReport } from "../src/exams/design.js";

const go = (id, change, solved = true) => { const d = assignmentById(id), s = assignmentSheet(d, solved); if (change) change(s); return testDesign(packageOf(d), designOf(s)) };
const P = (tag, o) => s => Object.assign(byTag(s, tag).p, o), kinds = w => w.steps.map(x => x.k);

test("a design that passes has nothing to explain", () => { for (const id of ["a-level", "a-cascade", "a-override"]) { const r = go(id); assert.ok(r.solved); assert.deepEqual(r.why, []) } });

test("every missed objective of every untouched plant gets a moment and a place to look", () => {
 for (const d of ASSIGNMENTS) {
  const r = go(d.id, null, false), miss = r.lines.map((l, i) => l.status === "met" || l.status === "none" ? -1 : i).filter(i => i >= 0);
  assert.deepEqual(r.why.map(w => w.i).sort(), miss, d.id);
  for (const w of r.why) { assert.ok(w.t >= 0 && w.t <= d.limit, d.id); assert.ok(w.look && w.what, d.id); assert.ok(!/undefined|NaN|null/.test(JSON.stringify([w.what, w.look, w.steps.map(s => s.s)])), d.id) }
 }
});

test("the moment and the disturbance before it are the recorded ones", () => {
 const w = go("a-level", P("LIC-100", { mode: "MAN" })).why[0];
 assert.equal(w.after.n, "Demand rises"); assert.equal(Math.round(w.after.t), 300); assert.ok(w.t > 300 && w.t < 900);
 const at = w.chart.rows.filter(r => r.t < w.t - 2), after = w.chart.rows.filter(r => r.t > w.t + 2 && r.t < w.t + 60);
 assert.ok(at.every(r => r.v >= 40 - 0.01)); assert.ok(after.every(r => r.v < 40)); assert.equal(w.chart.lo, 40); assert.equal(w.chart.mover, "LCV-100")
});

test("MAN, set point, connections, direction, swinging and slow loops are told apart", () => {
 const top = (id, f, k, look) => { const w = go(id, f).why[0]; assert.ok(w && kinds(w).includes(k), `${id}: ${k} expected, got ${w && kinds(w)}`); assert.match(w.look, look) };
 top("a-level", P("LIC-100", { mode: "MAN" }), "man", /mode/);
 top("a-level", P("LIC-100", { mode: "MAN", nosp: true }), "nosp", /set point/);
 top("a-level", P("LIC-100", { sp: 70 }), "sp", /set point/);
 top("a-level", s => { s.signals = s.signals.filter(g => g.a[1] !== "op") }, "open", /output goes/);
 top("a-level", s => { s.signals = s.signals.filter(g => g.b[1] !== "pv") }, "noin", /PV input/);
 top("a-level", P("LIC-100", { action: "direct" }), "action", /action/);
 top("a-gas", P("PIC-200", { action: "reverse" }), "action", /action/);
 top("a-level", P("LIC-100", { kc: 0.5, ti: 500 }), "weak", /tuning/);
 top("a-level", P("LIC-100", { kc: 2, ti: 0 }), "offset", /integral/);
 top("a-cascade", s => { const p = byTag(s, "TIC-101").p; p.kc *= 10; p.ti /= 5 }, "swing", /swinging/);
 top("a-cascade", P("FIC-102", { mode: "AUTO" }), "iman", /should follow/)
});

test("a wrong direction in the inner loop is not blamed on the outer one", () => {
 const w = go("a-cascade", s => { const p = byTag(s, "FIC-102").p; p.action = p.action === "direct" ? "reverse" : "direct" }).why[0], A = w.steps.filter(s => s.k === "action");
 assert.equal(A.length, 1); assert.match(A[0].s, /^FIC-102 /)
});

test("a stuck transmitter and a standby pump that never ran are found", () => {
 const g = go("a-gauge", null, false).why; assert.ok(g.every(w => kinds(w).includes("reading"))); assert.match(g[0].steps.find(s => s.k === "reading").s, /LT-101 did not show the true value/);
 const p = go("a-standby", null, false).why; assert.ok(p.every(w => w.steps.some(s => s.s === "P-101B never ran.") || w.same !== undefined)); assert.match(p[0].look, /pump/)
});

test("the same findings are stated once", () => { const r = go("a-level", P("LIC-100", { mode: "MAN" })); assert.equal(r.why.length, 2); assert.equal(r.why[1].same, r.why[0].i) });

test("the analysis is repeatable, and is not stored with a graded result", () => {
 const d = assignmentById("a-level"), s = assignmentSheet(d, true), pkg = packageOf(d); byTag(s, "LIC-100").p.mode = "MAN"; const D = designOf(s), a = testDesign(pkg, D), g = gradeDesign(pkg, { student: "A", design: D });
 assert.deepEqual(testDesign(pkg, D).why, a.why); assert.equal(g.why, undefined); assert.deepEqual(g.report.why, a.why); assert.deepEqual(testReport(a, {}).why, a.why)
});
