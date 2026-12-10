/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* The set point that the student must enter, the lessons before the assignments, and the figures behind pass or fail. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, example } from "./helpers.js";
import { noSp, modeWhy } from "../src/control/pid.js";
import { valueAt } from "../src/core/points.js";
import { sanitize, ser } from "../src/storage/import-export.js";
import { ASSIGNMENTS, assignmentById, assignmentSheet, packageOf } from "../src/scenarios/assignments.js";
import { LESSONS, lessonFor } from "../src/scenarios/lessons.js";
import { testDesign, designOf } from "../src/exams/design.js";
import { addTry, compare, sameDesign, KEEP } from "../src/assessment/tradeoffs.js";

const B = E.byTag, NEW = { nosp: true, trk: false, mode: "MAN" };
const level = p => { const f = example("level"); Object.assign(B(f, "LIC-101").p, p); return f };
const tried = (id, f) => { const s = assignmentSheet(assignmentById(id), true); if (f) f(s); const d = designOf(s); return { d, r: testDesign(packageOf(assignmentById(id)), d) } };

test("without a set point a controller stays in MAN and leaves its output alone", () => {
 const f = level({ ...NEW, op: 51 }), u = B(f, "LIC-101"), c = E.compile(f); u.p.mode = "AUTO"; E.run(f, c, 60);
 assert.equal(u.p.mode, "MAN"); assert.equal(u.p.op, 51); assert.equal(noSp(u), true); assert.equal(u.p.sp, 50, "nothing writes a set point");
 assert.match(modeWhy(u, "AUTO"), /LIC-101 has no set point/); assert.equal(modeWhy(u, "MAN"), ""); assert.equal(modeWhy(u, "CAS", true), ""); assert.notEqual(modeWhy(u, "CAS", false), "");
 assert.equal(valueAt(f, c, "LIC-101", "sp"), undefined); assert.equal(valueAt(f, c, "LIC-101", "err"), undefined);
 assert.ok(E.validate(f, c).some(i => /LIC-101.*no set point entered/.test(i.m)))
});
test("a set point typed in MAN stays, and the loop then holds it", () => {
 const f = level({ ...NEW, op: 51 }), u = B(f, "LIC-101"), c = E.compile(f); u.p.sp = 60; u.p.nosp = false; E.run(f, c, 30); assert.equal(u.p.sp, 60);
 u.p.mode = "AUTO"; E.run(f, c, 1200); assert.ok(Math.abs(valueAt(f, c, "TK-101", "L") - 60) < 1)
});
test("in CAS the remote set point counts as entered", () => {
 const f = example("ratio"), u = B(f, "FIC-402"), c = E.compile(f); u.p.nosp = true; E.run(f, c, 10); assert.equal(u.p.mode, "CAS"); assert.equal(u.p.nosp, false); assert.ok(Math.abs(u.p.sp - 1.5) < 0.01)
});
test("the empty set point survives saving; older files are not touched", () => {
 const f = level(NEW), g = sanitize(JSON.parse(ser(f))).f; assert.equal(B(g, "LIC-101").p.nosp, true); assert.equal("nosp" in B(sanitize(JSON.parse(ser(example("level")))).f, "LIC-101").p, false)
});
test("a controller can be tuned before it has a set point", () => {
 const f = level(NEW), r = E.bumpTest(f, B(f, "LIC-101").id), q = E.bumpTest(example("level"), B(example("level"), "LIC-101").id); assert.equal(r.err, undefined); assert.equal(r.action, "direct"); assert.ok(r.os < 0.3 && Math.abs(r.kc / q.kc - 1) < 0.3, `${r.kc} ${q.kc}`)
});
test("the test of a design names controllers without a set point", () => {
 const { r } = tried("a-level", s => Object.assign(B(s, "LIC-100").p, NEW)); assert.equal(r.solved, false); assert.match(r.notes.join(), /No set point entered: LIC-100/); assert.ok(!/In manual/.test(r.notes.join()))
});

test("every assignment has a lesson before it, and every lesson leads somewhere", () => {
 for (const d of ASSIGNMENTS) { assert.ok(lessonFor(d.id) || d.equip, d.id); assert.ok(d.trade.length > 40 && d.trade.length < 260, `${d.id} ${d.trade.length}`) }
 for (const l of LESSONS) for (const id of l.leads) assert.ok(assignmentById(id), id);
 assert.deepEqual(LESSONS.map(l => l.n), LESSONS.map((_, i) => i + 1))
});

test("the figures show the trade-off: more gain holds the level closer and moves the valve more on a noisy signal", () => {
 const a = tried("a-level"), b = tried("a-level", s => { B(s, "LIC-100").p.kc = 20 }), v = (x, k) => x.r.trade.find(t => t.k === k).v;
 assert.ok(a.r.solved && b.r.solved); assert.ok(v(b, "V-100|L|avg") < v(a, "V-100|L|avg") / 2); assert.ok(v(b, "LCV-100|noise") > v(a, "LCV-100|noise") * 2);
 const L1 = addTry(undefined, { design: a.d, trade: a.r.trade, lines: a.r.lines }), L2 = addTry(L1.tries, { design: b.d, trade: b.r.trade, lines: b.r.lines }), c = compare(L2.tries[0], L2.tries[1]);
 assert.equal(L2.n, 2); assert.ok(c.better.some(x => x.k === "V-100|L|avg")); assert.ok(c.worse.some(x => x.k === "LCV-100|noise"))
});
test("the figures never change the verdict and are the same every time", () => {
 const a = tried("a-ph").r, b = tried("a-ph").r; assert.deepEqual(a.trade, b.trade); assert.equal(a.trade.some(x => /HV-503/.test(x.k)), false, "the given level loop is not the student's"); assert.equal(a.trade.find(x => x.k === "parts").v, 4); assert.ok(a.trade.every(x => Number.isFinite(x.v)))
});
test("the same design again is not a new attempt, and only the last attempts are kept", () => {
 const s = assignmentSheet(assignmentById("a-level"), true), lines = [{ status: "met" }], d = kc => { B(s, "LIC-100").p.kc = kc; return designOf(s) }; let A = addTry(null, { design: d(1), trade: [], lines });
 const moved = designOf(s); moved.units[0].x += 50; moved.units.find(u => u.tag === "LIC-100").p.op = 77; assert.ok(sameDesign(moved, d(1))); assert.equal(addTry(A.tries, { design: moved, trade: [], lines }).n, 1);
 for (let k = 2; k <= KEEP + 2; k++) A = addTry(A.tries, { design: d(k), trade: [], lines }); assert.equal(A.n, KEEP + 2); assert.equal(A.tries.length, KEEP); assert.equal(A.tries[0].n, 3)
});
