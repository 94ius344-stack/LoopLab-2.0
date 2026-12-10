/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Judging a design: the built-in assignments are solvable and not solved from the start, different good designs pass, wrong
   ones do not, and nothing outside the design can change the verdict. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compile, step } from "../src/engine.js";
import { addUnit, addSignal, byTag, initAll } from "../src/core/model.js";
import { ASSIGNMENTS, STAGES, packageOf, assignmentSheet, assignmentById } from "../src/scenarios/assignments.js";
import { testDesign, designOf, plantWith, liveStep, settled, testReport } from "../src/exams/design.js";
import { validateExam, finalize, codeOf, isDesign } from "../src/exams/package.js";
import { gradeResult } from "../src/exams/grader.js";
import { commit } from "../src/scenarios/run.js";
import { makeResult, encodeResult, decodeResult, encodeExam, decodeExam, createExamStore } from "../src/exams/transport-file.js";
import { readDraft, requestText } from "../src/exams/ai-draft.js";

const B = byTag, w = addSignal, st = r => r.lines.map(l => l.status);
const tx = (f, tag, v, t, lo, hi) => addUnit(f, "tx", 0, 0, { k: { F: "FT", L: "LT", pH: "AT", x: "AT" }[v], v, tg: t.id, lo, hi }, tag);
const tried = (id, fn) => { const d = assignmentById(id), f = assignmentSheet(d); fn(f); return testDesign(packageOf(d), designOf(f)) };
const solved = id => designOf(assignmentSheet(assignmentById(id), true));
const loop = (f, tank, valve, p) => { const t = tx(f, "LT-9", "L", B(f, tank), 0, 100), c = addUnit(f, "pid", 0, 0, { sp: 50, kc: 6, ti: 150, op: 50, ...p }, "LIC-9"); w(f, t, "out", c, "pv"); w(f, c, "op", B(f, valve), "op") };

for (const d of ASSIGNMENTS) test(`${d.id}: not solved as given, solved by a design that keeps the rules`, () => {
 const p = packageOf(d); assert.deepEqual(validateExam(p), []); assert.ok(isDesign(p)); assert.equal(p.allow.maint, false); assert.deepEqual(decodeExam(encodeExam(p)).pkg, p);
 assert.ok(!testDesign(p, null).solved, "the plant as given already passes");
 const r = testDesign(p, solved(d.id)); assert.ok(r.solved, r.lines.map(l => `${l.status} ${l.why}`).join("; ")); assert.deepEqual(r.refused, []); assert.equal(r.doubt, ""); assert.deepEqual(r.notes, []);
 assert.ok(STAGES[d.stage] && d.topic && d.why && d.ask.length === 2 && d.hints.length >= 2); assert.equal(d.say.length, d.objectives.length)
});
test("the texts are short and the plain wording of each requirement gives the same numbers as the requirement", () => {
 for (const d of ASSIGNMENTS) {
  for (const k of ["goal", "given", "task", "test"]) { assert.ok(d[k], `${d.id} ${k}`); for (const x of d[k].split(/[.:] /)) assert.ok(x.split(" ").length <= 26, `${d.id} ${k}: ${x}`) }
  assert.equal(d.want.length, d.objectives.length); const tags = new Set(assignmentSheet(d).units.map(u => u.tag));
  for (const x of `${d.goal} ${d.given} ${d.task} ${d.test} ${d.say.join(" ")}`.match(/\b[A-Z]{1,4}-\d{3}[AB]?\b/g) || []) assert.ok(tags.has(x), `${d.id}: ${x} is not on the plant`);
  d.objectives.forEach((o, i) => { if (o.type !== "req") { assert.equal(d.want[i], null); return } const N = (d.want[i].match(/\d+(\.\d+)?/g) || []).map(Number); for (const v of [o.lo, o.k === "run" ? undefined : o.hi, o.tol, o.x, o.within]) if (v !== undefined) assert.ok(N.includes(v), `${d.id}: ${d.want[i]} / ${v}`); if (o.need < 100) assert.ok(N.includes(o.need), `${d.id}: ${d.want[i]} / ${o.need} %`) })
 }
});
test("assignments carry no source references", () => { const t = readFileSync(new URL("../src/scenarios/assignments.js", import.meta.url), "utf8"); assert.ok(!/https?:|lecture|\bet al\b|source:/i.test(t)); assert.equal(new Set(ASSIGNMENTS.map(d => d.id)).size, ASSIGNMENTS.length) });

/* ---------- other ways to solve it, and ways that do not ---------- */
test("a different good design passes too", () => {
 assert.ok(tried("a-surge", f => Object.assign(B(f, "LIC-300").p, { kc: 0.6, ti: 0, op: 45 })).solved, "proportional only");
 assert.ok(tried("a-ph", f => { const t = tx(f, "AT-9", "pH", B(f, "TK-500"), 0, 14), c = addUnit(f, "pid", 0, 0, { sp: 6.5, kc: 5, ti: 120, action: "reverse", op: 15 }, "AC-9"); w(f, t, "out", c, "pv"); w(f, c, "op", B(f, "FV-502"), "op") }).solved, "one loop without cascade");
 assert.ok(tried("a-standby", f => { const t = tx(f, "FT-9", "F", f.streams.find(s => s.b[0] === B(f, "Boiler house").id), 0, 10), i = addUnit(f, "trip", 0, 0, { dir: "<", lim: 3.5, role: "ilk", latch: true }, "FSL-9"); w(f, t, "out", i, "in"); w(f, i, "out", B(f, "P-101B"), "run"); B(f, "P-101B").p.on = true }).solved, "start on low flow")
});
test("the obvious shortcuts fail for the right reason", () => {
 let r = tried("a-level", f => loop(f, "V-100", "LCV-100", { action: "direct" })); assert.deepEqual(st(r), ["fail", "fail", "fail"]); assert.match(r.notes.join(), /before the first disturbance/);
 r = tried("a-ff", f => w(f, B(f, "PIC-200"), "op", B(f, "PV-200"), "op")); assert.equal(r.lines[0].status, "fail"); assert.equal(r.lines[1].status, "met");
 r = tried("a-cascade", f => w(f, B(f, "TIC-101"), "op", B(f, "TV-101"), "op")); assert.equal(r.lines[0].status, "fail");
 r = tried("a-gauge", f => { const i = addUnit(f, "trip", 0, 0, { dir: ">", lim: 85 }, "I-9"); w(f, B(f, "LT-101"), "out", i, "in"); w(f, i, "out", B(f, "XV-100"), "ts") }); assert.equal(r.lines[0].status, "fail", "a trip on the stuck gauge protects nothing");
 r = tried("a-override", f => w(f, B(f, "FIC-400"), "op", B(f, "FV-400"), "op")); assert.equal(r.lines[0].status, "fail");
 r = tried("a-standby", f => { B(f, "P-101B").p.on = true }); assert.equal(r.lines[1].status, "fail")
});
test("a trip that does its job is a success, not a safety violation", () => { const r = testDesign(packageOf(assignmentById("a-gauge")), solved("a-gauge")); assert.ok(Object.keys(r.ex.safety).some(k => k.startsWith("trip"))); assert.equal(r.lines[0].status, "met") });
test("within 10 % of what was asked reads just missed and earns nothing by itself", () => {
 const r = tried("a-level", f => loop(f, "V-100", "LCV-100", { action: "reverse", kc: 4, ti: 0 })); assert.deepEqual(st(r), ["met", "near", "met"]); assert.equal(r.lines[1].f, 0); assert.ok(!r.solved)
});
test("a controller in manual is pointed out", () => assert.match(tried("a-surge", f => { B(f, "LIC-300").p.mode = "MAN" }).notes.join(), /In manual: LIC-300/));

/* ---------- nothing but the design counts ---------- */
test("experiments before the test change nothing", () => {
 const d = assignmentById("a-level"), p = packageOf(d), A = testDesign(p, solved("a-level")), { fs, ex } = plantWith(p, solved("a-level")); let c = compile(fs);
 // the student floods the vessel by hand, then puts the controller back as it was
 const L = B(fs, "LIC-100"), was = { ...L.p }; L.p.mode = "MAN"; L.p.op = 100; commit(fs, ex); for (let i = 0; i < 12000; i++) liveStep(fs, c, ex); assert.ok(B(fs, "V-100").s.over || B(fs, "V-100").s.spill > 0); Object.assign(L.p, was); commit(fs, ex);
 const R = testDesign(p, designOf(fs)); assert.deepEqual(R.lines.map(l => [l.status, l.why]), A.lines.map(l => [l.status, l.why]))
});
test("the moment of handing in does not matter, not even for a controller without integral action", () => {
 const d = assignmentById("a-level"), p = packageOf(d), f = assignmentSheet(d); loop(f, "V-100", "LCV-100", { action: "reverse", kc: 4, ti: 0 }); const { fs, ex } = plantWith(p, designOf(f)), c = compile(fs), seen = new Set(), ops = new Set();
 ex.watching = true; for (const at of [0, 4000, 7000, 10000, 16000]) { while (ex.n < at) liveStep(fs, c, ex); ops.add(B(fs, "LIC-9").p.op.toFixed(0)); seen.add(testDesign(p, designOf(fs)).lines.map(l => l.why).join("|")) } assert.ok(ops.size > 2); assert.equal(seen.size, 1, [...seen].join("\n"))
});
test("watching the test shows the same test and leaves the design as it was", () => {
 const p = packageOf(assignmentById("a-gauge")), { fs, ex } = plantWith(p, solved("a-gauge")), c = compile(fs), before = JSON.stringify(designOf(fs).units.filter(u => u.type !== "pid")); for (let i = 0; i < 18000; i++) step(fs, c, 0.1); fs.t = 0; ex.watching = true;
 let n = 0, hi = 0, faulty = false; while (!liveStep(fs, c, ex) && ++n < 20000) { hi = Math.max(hi, B(fs, "TK-101").s.V / 20); faulty = faulty || !!B(fs, "LT-101").fault }
 assert.ok(faulty); assert.ok(hi > 80 && hi < 90, String(hi)); assert.ok(!B(fs, "LT-101").fault); assert.equal(JSON.stringify(designOf(fs).units.filter(u => u.type !== "pid")), before)
});
test("a file that changes the plant itself gains nothing", () => {
 const p = packageOf(assignmentById("a-level")), D = JSON.parse(JSON.stringify(designOf(assignmentSheet(assignmentById("a-level"))))), u = t => D.units.find(x => x.tag === t), base = testDesign(p, null);
 u("V-100").p.area = 90; u("HV-100").p.open = 5; u("Fluid in").p.F = 1; u("Fluid in").p.P = 50; D.units.push({ id: "u900", type: "tank", tag: "TK-9", x: 0, y: 0, p: {} }); D.model = { hyd: "linear", pH: "smooth" }; D.streams = []; D.events = []; D.units = D.units.filter(x => x.tag !== "Fluid out");
 const r = testDesign(p, D); assert.deepEqual(r.lines.map(l => l.why), base.lines.map(l => l.why)); assert.ok(r.refused.length)
});
test("the same design gives the same result, also after a round trip through a file", () => {
 const p = packageOf(assignmentById("a-trim")), D = solved("a-trim"), a = testDesign(p, D), res = decodeResult(encodeResult(makeResult(p, { n: 0, done: true, log: [], resumes: [] }, "A", 100, "x", { used: 1 }, { design: D, text: "why" }))).res, g = gradeResult(p, res);
 assert.ok(g.ok); assert.deepEqual(g.problems, []); assert.deepEqual(g.lines.map(l => l.why), a.lines.map(l => l.why)); assert.equal(g.text, "why"); assert.equal(g.score, null); assert.equal(g.met, 3); assert.equal(g.report.judge, "design");
 assert.ok(!gradeResult(p, { ...res, code: "LOOP-0000-000" }).ok); const none = gradeResult(p, { ...res, design: undefined }); assert.match(none.problems[0], /no design/); assert.ok(none.met < 3)
});
test("the report names the disturbances and what was built", () => { const R = testReport(testDesign(packageOf(assignmentById("a-level")), solved("a-level")), {}); assert.equal(R.v3, true); assert.deepEqual(R.design.add.map(x => x.tag).sort(), ["LIC-100", "LT-100"]); assert.ok(R.line.some(x => x.k === "plant")); assert.ok(!R.line.some(x => x.k === "act")) });

/* ---------- marks and the instructor ---------- */
test("marks follow the instructor's verdicts", () => {
 const p0 = packageOf(assignmentById("a-level")), p = finalize({ ...p0, marks: true, objectives: p0.objectives.map((o, i) => ({ ...o, w: [2, 1, 1][i] })) }); assert.deepEqual(validateExam(p), []); assert.equal(p.code, codeOf(p));
 const f = assignmentSheet(assignmentById("a-level")); loop(f, "V-100", "LCV-100", { action: "reverse", kc: 4, ti: 0 }); const r = testDesign(p, designOf(f)); assert.equal(r.score, 75);
 let s = settled(r.lines, {}, true); assert.deepEqual([s.score, s.met, s.open], [75, 2, 1]); s = settled(r.lines, { 1: "met" }, true); assert.deepEqual([s.score, s.met, s.open], [100, 3, 0]); assert.equal(s.lines[1].by, true); s = settled(r.lines, { 0: "fail" }, true); assert.equal(s.score, 25); assert.equal(settled(r.lines, {}, false).score, null)
});
test("two designs of one student are kept apart", () => { const m = new Map(), S = createExamStore({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }), r = n => ({ student: "A", log: [], design: { n } }); S.saveResult("e", r(1)); S.saveResult("e", r(2)); S.saveResult("e", r(2)); assert.equal(S.results("e").length, 2) });
test("a doubtful simulation gives no verdict", () => {
 const p = packageOf(assignmentById("a-level")), src = readFileSync(new URL("../src/exams/design.js", import.meta.url), "utf8"); assert.match(src, /not judged: \$\{doubt\}/);
 const r = testDesign(p, null); assert.ok(Math.abs(r.balance.pct) < 0.01); const s = settled(r.lines.map(l => ({ ...l, status: "none", v: 0 })), {}, false); assert.equal(s.open, 3)
});
test("objectives that need a running student are refused when the design is judged", () => { const p = packageOf(assignmentById("a-level")); assert.ok(validateExam(finalize({ ...p, objectives: [{ type: "diag", w: 1 }] })).length); assert.ok(validateExam(finalize({ ...p, judge: "luck" })).length) });
test("drafts ask for designs and offer no field crew", () => { const t = requestText("idea", null); assert.ok(!/crew/i.test(t)); const r = readDraft(JSON.stringify({ title: "T", problem: "P", plant: { units: [{ tag: "F1", type: "feed" }] }, allow: { field_crew: true } }), null); assert.equal(r.draft.allow.maint, false); assert.equal(r.draft.judge, "design") });

test("examples keep working after they were changed and stored", async () => {
 const { ALL_SCN } = await import("../src/scenarios/catalog.js"), { sanitize, ser } = await import("../src/storage/import-export.js");
 for (const s of ALL_SCN) { const f = s.build(); addUnit(f, "tank", 900, 900, {}, "TK-999"); const g = sanitize(JSON.parse(ser(f)), { scnIds: ALL_SCN.map(x => x.id) }); assert.equal(g.drop, 0, s.id); initAll(g.f); const c = compile(g.f); for (let i = 0; i < 50; i++) step(g.f, c, 0.1); assert.ok(B(g.f, "TK-999"), s.id) }
});test("a disturbance button of a changed example reports missing equipment instead of doing nothing", async () => {
 const { ALL_SCN } = await import("../src/scenarios/catalog.js"); for (const s of ALL_SCN) for (const x of s.lesson.exps) { const f = s.build(); f.units = []; assert.throws(() => x.f(f), undefined, `${s.id} / ${x.l}`) }
});
