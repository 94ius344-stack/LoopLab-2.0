/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Exams: package validation, codes, file transport, deterministic replay grading, result store. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { finalize, validateExam, codeOf, CODE_RE, newId } from "../src/exams/package.js";
import { startExam, recordUI, advance, diagnoseExam, DT } from "../src/exams/runner.js";
import { scoreRun, gradeResult } from "../src/exams/grader.js";
import { encodeExam, decodeExam, makeResult, encodeResult, decodeResult, createExamStore } from "../src/exams/transport-file.js";

let k = 0; const rand = () => (k = (k * 1103515245 + 12345) >>> 0);
const EXAM = () => finalize({
 id: newId(rand), title: "Level unit check", base: "level", seed: 7, limit: 600, brief: "Hold the tank level.",
 events: [{ t: 60, kind: "fault", tag: "LT-101", k: "frozen" }, { t: 120, kind: "set", tag: "Inlet", field: "F", value: 7 }],
 objectives: [{ type: "hold", tag: "LT-101", lo: 40, hi: 60, w: 2 }, { type: "auto", tag: "LIC-101", from: 300, w: 1 }, { type: "diag", w: 2 }, { type: "safety", w: 1 }]
});
/** A live run as the app does it: UI changes between steps, recordUI before each batch. */
function live(pkg, act) {
 const { fs, ex } = startExam(pkg), c = E.compile(fs);
 while (!ex.done) { if (act) act(fs, ex); recordUI(fs, ex); for (let i = 0; i < 7 && !ex.done; i++) advance(fs, c, ex) }
 return { fs, ex }
}
const good = (fs, ex) => {
 const t = ex.n * DT, L = E.byTag(fs, "LIC-101");
 if (t >= 90 && !ex._m) { ex._m = 1; L.p.mode = "MAN"; L.p.op = 70; L.s.I = 70 }
 if (t >= 100 && !ex._d) { ex._d = 1; diagnoseExam(fs, ex, { tag: "LT-101", k: "frozen" }) }
 if (ex.faults[0] && ex.faults[0].repaired !== null && !ex._a) { ex._a = 1; L.p.sp = 50; L.p.mode = "AUTO" }
};

test("exam code: format, stable, and changes when the exam is edited", () => {
 const p = EXAM(); assert.match(p.code, CODE_RE); assert.equal(codeOf(p), p.code);
 assert.deepEqual(validateExam(p), []);
 const q = { ...p, limit: 900 }; assert.notEqual(codeOf(q), p.code);
 assert.ok(validateExam(q).some(m => /changed/.test(m)));
 assert.match(newId(rand), /^EX-[0-9A-Z]{10}$/);
});
test("validation catches bad packages", () => {
 const p = EXAM(), v = o => validateExam(finalize({ ...p, ...o }));
 assert.ok(v({ base: "nope" }).length);
 assert.ok(v({ events: [{ t: 10, kind: "fault", tag: "LV-101", k: "frozen" }] }).some(m => /cannot have/.test(m)));
 assert.ok(v({ events: [{ t: 10, kind: "set", tag: "LT-101", field: "lo", value: 3 }] }).some(m => /not an operating/.test(m)));
 assert.ok(v({ events: [{ t: 9999, kind: "fault", tag: "LT-101", k: "frozen" }] }).some(m => /inside/.test(m)));
 assert.ok(v({ objectives: [] }).some(m => /at least one/.test(m)));
 assert.ok(v({ objectives: [{ type: "hold", tag: "LT-101", lo: 60, hi: 40, w: 1 }] }).some(m => /above low/.test(m)));
 assert.ok(v({ objectives: [{ type: "auto", tag: "LT-101", w: 1 }] }).some(m => /not a controller/.test(m)));
 assert.ok(v({ events: [], objectives: [{ type: "diag", w: 1 }] }).some(m => /no faults/.test(m)));
 assert.ok(v({ title: " " }).some(m => /Title/.test(m)));
});
test("exam file round-trips and does not show the faults as plain text", () => {
 const p = EXAM(), txt = encodeExam(p);
 assert.ok(!txt.includes("frozen") && !txt.includes("LT-101"));
 assert.deepEqual(decodeExam(txt).pkg, p);
 assert.ok(decodeExam("{}").error); assert.ok(decodeExam("garbage").error);
 const o = JSON.parse(txt); o.data = o.data.slice(0, -8) + "AAAAAAAA"; assert.ok(decodeExam(JSON.stringify(o)).error);
});
test("replay of the action log reproduces the live run exactly", () => {
 const p = EXAM(), a = live(p, good), s = scoreRun(a.ex);
 assert.equal(a.ex.faults[0].diagT !== null, true);
 const res = decodeResult(encodeResult(makeResult(p, a.ex, "Student A", s.score, "2026-12-09"))).res;
 const g = gradeResult(p, res);
 assert.equal(g.ok, true); assert.deepEqual(g.problems, []);
 assert.equal(g.score, s.score);
 assert.deepEqual(g.fs.units.map(u => u.s.v ?? u.s.V ?? null), a.fs.units.map(u => u.s.v ?? u.s.V ?? null));
 assert.ok(g.stats.modeChanges >= 2 && g.stats.wrongDiagnoses === 0);
});
test("good operation scores higher than doing nothing; scores use the whole run", () => {
 const p = EXAM(), g = scoreRun(live(p, good).ex), n = scoreRun(live(p, null).ex);
 assert.ok(g.score >= 80, `good ${g.score} ${JSON.stringify(g.lines)}`);
 assert.ok(n.score < g.score - 30, `nothing ${n.score}`);
 assert.equal(n.lines.find(l => /Diagnose/.test(l.l)).f, 0);
});
test("the grader ignores the score written in the file and rejects other exams", () => {
 const p = EXAM(), a = live(p, null), r = makeResult(p, a.ex, "B", 100, "x");
 const g = gradeResult(p, r); assert.equal(g.ok, true); assert.notEqual(g.score, 100); assert.ok(g.problems.some(m => /differs/.test(m)));
 assert.equal(gradeResult(EXAM(), r).ok, false);
});
test("a wrong diagnosis is logged, replayed and costs marks", () => {
 const p = EXAM(), a = live(p, (fs, ex) => { if (ex.n >= 1000 && !ex._w) ex._w = diagnoseExam(fs, ex, { tag: "LV-101", k: "stuck" }); good(fs, ex) });
 const g = gradeResult(p, makeResult(p, a.ex, "C", undefined, "x"));
 assert.equal(g.stats.wrongDiagnoses, 1); assert.match(g.lines.find(l => /Diagnose/.test(l.l)).why, /1 wrong/);
});
test("instructor store keeps exams and de-duplicates results", () => {
 const m = new Map(), st = createExamStore({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }), p = EXAM();
 st.saveExam(p); st.saveExam(p); assert.equal(st.exams().length, 1);
 const r = { student: "A", score: 80, log: [{ n: 1 }] };
 st.saveResult(p.id, r); st.saveResult(p.id, r); st.saveResult(p.id, { ...r, log: [] }); assert.equal(st.results(p.id).length, 2);
 st.removeExam(p.id); assert.equal(st.exams().length, 0); assert.equal(st.results(p.id).length, 0);
});

import { resumeExam } from "../src/exams/runner.js";
test("interrupted exam: resuming from the saved log and step continues exactly like an uninterrupted run", () => {
 const p = EXAM(), whole = live(p, good), want = scoreRun(whole.ex);
 // stop (a) mid-run, (b) right after a diagnosis was logged but before the next step, (c) after the manual change
 for (const stopWhen of [ex => ex.n >= 2000, ex => ex._d && !ex._stopped, ex => ex._m && ex.n >= 950]) {
  let { fs, ex } = startExam(p), c = E.compile(fs), saved = null;
  while (!ex.done) {
   good(fs, ex); recordUI(fs, ex);
   if (!saved && stopWhen(ex)) { saved = { log: JSON.parse(JSON.stringify(ex.log)), n: ex.n, flags: { _m: ex._m, _d: ex._d, _a: ex._a } }; break }
   for (let i = 0; i < 7 && !ex.done; i++) advance(fs, c, ex)
  }
  assert.ok(saved, "interrupted");
  ({ fs, ex } = resumeExam(p, saved.log, saved.n, E.compile)); Object.assign(ex, saved.flags, { _stopped: true }); c = E.compile(fs);
  while (!ex.done) { good(fs, ex); recordUI(fs, ex); for (let i = 0; i < 7 && !ex.done; i++) advance(fs, c, ex) }
  assert.deepEqual(scoreRun(ex), want); assert.deepEqual(ex.log, whole.ex.log);
  assert.equal(E.byTag(fs, "TK-101").s.V, E.byTag(whole.fs, "TK-101").s.V);
 }
});
