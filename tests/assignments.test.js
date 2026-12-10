/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Assignments (exam format 3): requirements on any measurable value, editable plants, limits and budget, events,
   judgement without compulsory marks, and replay of a run in which the student rebuilt the plant. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, initState } from "../src/engine.js";
import { newSheet, addUnit, addStream, addSignal, byTag } from "../src/core/model.js";
import { MODEL_NEW } from "../src/core/models.js";
import { ser } from "../src/storage/import-export.js";
import { finalize, validateExam, reviewNotes, toRules, newId, startOf } from "../src/exams/package.js";
import { startExam, advance, recordUI, resumeExam, sendCrew, missedFaults } from "../src/exams/runner.js";
import { scoreRun, gradeResult } from "../src/exams/grader.js";
import { encodeExam, decodeExam, makeResult } from "../src/exams/transport-file.js";
import { reportOf } from "../src/assessment/report.js";
import { startReq, tickReq, readReq, checkReq, reqLabel } from "../src/assessment/requirements.js";
import { describe, checkPolicy } from "../src/scenarios/policy.js";
import { requestText, readDraft } from "../src/exams/ai-draft.js";
import { spent } from "../src/scenarios/run.js";

const rand = () => 12345, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
/** Feed 4 L/s into a tank with a hand valve at its outlet. */
function plant() {
 const f = newSheet("Surge tank"); f.model = { ...MODEL_NEW }; f.start = "initial";
 const fd = addUnit(f, "feed", 0, 0, { mode: "F", F: 4 }, "FEED"), tk = addUnit(f, "tank", 200, 0, { L0: 50, area: 0.5 }, "TK-101"), v = addUnit(f, "valve", 350, 80, { Gmax: 20, open: 50 }, "HV-101"), pr = addUnit(f, "product", 500, 80, {}, "OUT");
 addStream(f, fd, "out", tk, "in1"); addStream(f, tk, "out1", v, "in"); addStream(f, v, "out", pr, "in"); return f
}
const ALLOW = { ops: ["sp", "mode", "op", "tune", "valve", "pump", "heat", "pause", "speed"], add: ["inst", "ctl", "aux"], maint: true, lock: [] };
const SURGE = [{ id: "e1", n: "Feed rises", on: true, at: 60, after: "", dly: 0, when: [], any: false, hold: 0, rep: false, do: [{ k: "set", tag: "FEED", f: "F", v: 6, r: 10, d: 0 }] }];
const LEVEL = { type: "req", tag: "TK-101", k: "L", test: "range", lo: 20, hi: 80, need: 95 };
const A = (o = {}, sheet = plant()) => finalize({ v: 3, id: newId(rand), title: "Surge", base: "own", sheet: JSON.parse(ser(sheet)), seed: 1, limit: 600, clock: 0, marks: false, allow: ALLOW, events: [], rules: SURGE, objectives: [LEVEL], ...o });
/** Runs an assignment as the app does. act(fs, ex) is the student, called before every step. */
function live(p, act, end = 1e9) {
 const { fs, ex } = startExam(p); let cmp = compile(fs); const no = [];
 while (!ex.done && ex.n < end) { if (act) { act(fs, ex); const r = recordUI(fs, ex); no.push(...r.rejected); if (r.changed) { cmp = compile(fs); fs.units.forEach(u => initState(u)) } } advance(fs, cmp, ex) }
 return { fs, ex, no }
}
const strip = f => JSON.stringify(f.units.map(u => [u.id, u.tag, u.p, u.s])) + JSON.stringify(f.streams.map(s => [s.id, s.a, s.b, s.s]));
const regrade = (p, a) => gradeResult(p, makeResult(p, a.ex, "S", scoreRun(a.ex).score, "x"));
/** Adds a level transmitter and controller on the outlet valve. */
function levelLoop(fs, sp = 50) {
 const tk = byTag(fs, "TK-101"), lt = addUnit(fs, "tx", 200, -120, { k: "LT", v: "L", lo: 0, hi: 100 }, "LT-1"); lt.p.tg = tk.id;
 const c = addUnit(fs, "pid", 300, -120, { sp, kc: 5, ti: 120, action: "direct", op: 50 }, "LIC-1"); addSignal(fs, lt, "out", c, "pv"); addSignal(fs, c, "op", byTag(fs, "HV-101"), "op")
}

test("requirements: every test is judged from the whole history", () => {
 const run = (o, f, T = 100, limit = 100) => { const h = startReq(), fs = { units: [{ id: "u1", type: "tank", tag: "T", p: { area: 1, height: 0.1 }, s: {} }] }, cmp = { io: {} }; for (let n = 1; n <= T * 10; n++) { fs.units[0].s.V = f(n / 10); tickReq(fs, cmp, { type: "req", tag: "T", k: "L", ...o }, h, n / 10, 0.1, limit) } return readReq({ type: "req", tag: "T", k: "L", ...o }, h, limit, T, "%") };
 const step = t => t <= 50 ? 10 : 30;
 let r = run({ test: "range", hi: 20 }, step); assert.equal(r.status, "part"); near(r.f, 0.5, 0.002); assert.equal(run({ test: "range", hi: 20, need: 50 }, step).status, "met"); assert.equal(run({ test: "range", hi: 20, from: 50 }, step).status, "fail"); assert.equal(run({ test: "range", hi: 20, to: 50 }, step).status, "met");
 assert.equal(run({ test: "range", lo: 5 }, step).status, "met"); assert.equal(run({ test: "range", lo: 5 }, step, 40).status, "fail");                                             // only 40 % was run
 assert.equal(run({ test: "end", lo: 25, hi: 35 }, step).status, "met"); assert.equal(run({ test: "end", hi: 20 }, step).status, "fail"); assert.equal(run({ test: "end", lo: 5 }, step, 60).status, "fail");
 assert.equal(run({ test: "settle", x: 30, tol: 1, by: 60 }, step).status, "met"); r = run({ test: "settle", x: 30, tol: 1, by: 40 }, step); assert.equal(r.status, "part"); assert.equal(run({ test: "settle", x: 10, tol: 1, by: 40 }, step).status, "fail");
 assert.equal(run({ test: "dev", x: 20, tol: 10 }, step).status, "met"); assert.equal(run({ test: "dev", x: 10, tol: 5 }, step).status, "fail"); assert.equal(run({ test: "stable", tol: 20 }, step).status, "met"); assert.equal(run({ test: "stable", tol: 1, from: 60 }, step).status, "met"); assert.equal(run({ test: "stable", tol: 12 }, step).status, "part");
 const bump = t => t > 20 && t <= 30 ? 90 : 50; assert.equal(run({ test: "recover", hi: 80, within: 15 }, bump).status, "met"); assert.equal(run({ test: "recover", hi: 80, within: 5 }, bump).status, "fail"); assert.equal(run({ test: "recover", hi: 80, within: 5 }, () => 50).why, "never left the limits"); assert.equal(run({ test: "recover", hi: 20, within: 60 }, step).status, "fail" );
});
test("requirements: conditions, groups and missing equipment", () => {
 const fs = plant(), cmp = compile(fs), o = { ...LEVEL, tag: "@tank" }, h = startReq(); fs.units.forEach(u => initState(u)); const t2 = addUnit(fs, "tank", 0, 300, { L0: 95 }, "TK-2"); for (let n = 1; n <= 100; n++) tickReq(fs, cmp, o, h, n / 10, 0.1, 10);
 const r = readReq(o, h, 10, 10, "%"); assert.equal(r.status, "fail"); assert.match(r.why, /TK-2/); assert.ok(!/TK-101/.test(r.why)); near(r.val, 95); assert.ok(t2);
 const g = startReq(), m = { ...LEVEL, tag: "TK-9" }; tickReq(fs, cmp, m, g, 1, 0.1, 10); assert.equal(readReq(m, g, 10, 10).status, "none");
 const w = { ...LEVEL, when: { tag: "TK-2", k: "L", op: "<", x: 10 } }, c = startReq(); for (let n = 1; n <= 100; n++) tickReq(fs, cmp, w, c, n / 10, 0.1, 10); const q = readReq(w, c, 10, 10); assert.equal(q.status, "none"); assert.match(q.why, /never became true/);
 assert.match(reqLabel(LEVEL, fs), /TK-101 level between 20 and 80 % at least 95 % of the time/); assert.ok(checkReq({ type: "req", tag: "TK-101", k: "L", test: "total", hi: 1 }, fs, 600).errors.length); assert.ok(checkReq(m, fs, 600).errors.length); assert.equal(checkReq(m, fs, 600, true).errors.length, 0); assert.equal(checkReq(m, fs, 600, true).notes.length, 1)
});
test("totals agree with the flow that went through", () => {
 const p = A({ rules: [], objectives: [{ type: "req", tag: "FEED", k: "F", test: "total", lo: 2.39, hi: 2.41 }] }), a = live(p); const l = scoreRun(a.ex).lines[0]; assert.equal(l.status, "met", l.why)            // 4 L/s × 600 s
});
test("a valid assignment travels as a file; mistakes are reported", () => {
 const p = A(); assert.deepEqual(validateExam(p), []); assert.deepEqual(decodeExam(encodeExam(p)).pkg, p); assert.match(decodeExam(encodeExam({ ...p, limit: 900 })).error, /changed after/);
 const v = o => validateExam(A(o)); assert.ok(v({ objectives: [] }).length); assert.ok(v({ marks: true }).some(m => /weight/.test(m))); assert.deepEqual(v({ marks: true, objectives: [{ ...LEVEL, w: 2 }] }), []); assert.ok(v({ evidence: ["zz"] }).length); assert.ok(v({ rules: [{ id: "bad" }] }).length); assert.ok(v({ clock: 10 }).length);
 const none = { ...ALLOW, add: [] }; assert.ok(v({ allow: none, objectives: [{ ...LEVEL, tag: "TK-7" }] }).length); assert.deepEqual(v({ objectives: [{ ...LEVEL, tag: "TK-7" }] }), []); assert.ok(reviewNotes(A({ objectives: [{ ...LEVEL, tag: "TK-7" }] })).some(m => /exactly this tag/.test(m)));
 assert.ok(checkPolicy({ ...ALLOW, max: { tank: -1 } }, []).length); assert.ok(checkPolicy({ ...ALLOW, budget: { cap: 5, price: { nonsense: 1 } } }, []).length); assert.ok(describe({ ...ALLOW, edit: true, keep: ["FEED"], max: { tank: 1 }, budget: { cap: 100, cur: "USD", price: {} } }).join(" ").includes("except FEED"))
});
test("the assignment judges the result, not the solution: three different ones pass, doing nothing fails", () => {
 const p = A(); let r = live(p); assert.notEqual(scoreRun(r.ex).lines[0].status, "met", scoreRun(r.ex).lines[0].why);
 const byHand = (fs, ex) => { if (ex.n === 10) byTag(fs, "HV-101").p.open = 63; if (ex.n === 650) byTag(fs, "HV-101").p.open = 95 };
 const loop = (fs, ex) => { if (ex.n === 10) levelLoop(fs) };
 const second = (fs, ex) => { if (ex.n === 10) { const v = addUnit(fs, "valve", 350, 200, { Gmax: 20, open: 0 }, "HV-2"), o = addUnit(fs, "product", 500, 200, {}, "OUT-2"); addStream(fs, byTag(fs, "TK-101"), "out2", v, "in"); addStream(fs, v, "out", o, "in") } const v = byTag(fs, "HV-2"), L = byTag(fs, "TK-101").s.V / 10; if (v && ex.n % 100 === 0) v.p.open = L > 60 ? 60 : L < 40 ? 0 : v.p.open };
 const wide = { ...ALLOW, add: [...ALLOW.add, "plant"] };
 for (const [n, s] of Object.entries({ byHand, loop, second })) { const q = n === "second" ? A({ allow: wide }) : p, a = live(q, s); assert.deepEqual(a.no, [], n); const l = scoreRun(a.ex).lines[0]; assert.equal(l.status, "met", `${n}: ${l.why}`); const g = regrade(q, a); assert.ok(g.ok); assert.deepEqual(g.problems, [], n); assert.equal(strip(g.fs), strip(a.fs), n); assert.equal(g.lines[0].why, l.why) }
});
test("an empty plant: the student builds everything, and the replay builds the same plant", () => {
 const e = newSheet("Empty"); e.model = { ...MODEL_NEW }; const p = A({ rules: [], allow: { ...ALLOW, add: ["inst", "ctl", "aux", "plant"] }, objectives: [LEVEL, { type: "req", tag: "@product", k: "F", test: "range", lo: 1 }, { ...LEVEL, tag: "TK-404" }] }, e); assert.deepEqual(validateExam(p), []);
 const a = live(p, (fs, ex) => { if (ex.n !== 5) return; const fd = addUnit(fs, "feed", 0, 0, { mode: "F", F: 4 }, "FEED"), tk = addUnit(fs, "tank", 200, 0, { L0: 50 }, "TK-101"), v = addUnit(fs, "valve", 350, 80, { Gmax: 20, open: 50 }, "HV-101"), pr = addUnit(fs, "product", 500, 80, {}, "OUT"); addStream(fs, fd, "out", tk, "in1"); addStream(fs, tk, "out1", v, "in"); addStream(fs, v, "out", pr, "in"); levelLoop(fs) });
 const s = scoreRun(a.ex); assert.deepEqual(s.lines.map(l => l.status), ["met", "met", "none"], JSON.stringify(s.lines.map(l => l.why))); assert.equal(s.score, null); const g = regrade(p, a); assert.deepEqual(g.problems, []); assert.equal(strip(g.fs), strip(a.fs)); assert.equal(g.met, 2)
});
test("edit: the student may rebuild what is not protected, and only that", () => {
 const allow = { ...ALLOW, edit: true, keep: ["FEED", "OUT"], lock: [] }, p = A({ allow }); assert.deepEqual(validateExam(p), []);
 const a = live(p, (fs, ex) => {
  if (ex.n === 10) { const v = byTag(fs, "HV-101"), s1 = fs.streams.find(s => s.b[0] === v.id), s2 = fs.streams.find(s => s.a[0] === v.id); s1.b = s2.b.slice(); fs.streams = fs.streams.filter(s => s !== s2); fs.units = fs.units.filter(u => u !== v) }     // as the app deletes an inline unit
  if (ex.n === 20) { const v = addUnit(fs, "valve", 350, 80, { Gmax: 30, open: 40 }, "HV-9"), s = fs.streams.find(x => x.b[0] === byTag(fs, "OUT").id), to = s.b.slice(); s.b = [v.id, "in"]; addStream(fs, v, "out", { id: to[0] }, to[1]) }
  if (ex.n === 30) byTag(fs, "TK-101").p.area = 2; if (ex.n === 40) byTag(fs, "FEED").p.dF = 1; if (ex.n === 50) byTag(fs, "HV-9").tag = "LV-9"; if (ex.n === 60) { const q = byTag(fs, "OUT"); fs.units = fs.units.filter(u => u !== q) } if (ex.n === 70) byTag(fs, "LV-9").p.open = 55 });
 assert.equal(a.no.length, 2, a.no.join("; ")); assert.ok(byTag(a.fs, "OUT")); assert.equal(byTag(a.fs, "TK-101").p.area, 2); assert.ok(byTag(a.fs, "LV-9")); assert.ok(!byTag(a.fs, "HV-101"));
 const g = regrade(p, a); assert.deepEqual(g.problems, []); assert.deepEqual(strip(g.fs), strip(a.fs)); const D = g.report.design; assert.deepEqual(D.add.map(x => x.tag), ["LV-9"]); assert.deepEqual(D.del.map(x => x.tag), ["HV-101"]); assert.ok(D.set.some(x => x.tag === "TK-101" && x.f === "area"));
 const half = live(p, (fs, ex) => { if (ex.n === 30) byTag(fs, "TK-101").p.area = 2 }, 300), re = resumeExam(p, half.ex.log, half.ex.n, compile); assert.equal(strip(re.fs), strip(half.fs))
});
test("restrictions belong to the assignment: numbers, budget, and without edit the plant is protected", () => {
 const allow = { ...ALLOW, max: { tx: 1, pump: 0 }, budget: { cap: 100, cur: "USD", price: { tx: 40, valve: 70 } } }, p = A({ allow }); assert.deepEqual(validateExam(p), []);
 const a = live(p, (fs, ex) => { if (ex.n === 1) addUnit(fs, "tx", 0, 0, { k: "FT", v: "F" }, "FT-1"); if (ex.n === 2) addUnit(fs, "tx", 0, 0, { k: "FT", v: "F" }, "FT-2"); if (ex.n === 3) addUnit(fs, "pump", 0, 0, {}, "P-1"); if (ex.n === 4) addUnit(fs, "valve", 0, 0, {}, "V-1"); if (ex.n === 5) byTag(fs, "TK-101").p.area = 5 }, 50);
 assert.equal(a.no.length, 4, a.no.join("; ")); assert.match(a.no[0], /At most 1/); assert.match(a.no[1], /not available/); assert.match(a.no[2], /budget/); assert.equal(spent(a.fs, a.ex), 40); assert.equal(byTag(a.fs, "TK-101").p.area, 0.5);
 const f = startOf(A()); addUnit(f, "pump", 0, 0, {}, "P-1"); assert.ok(byTag(f, "P-1"))                                                                                                // the sheet itself knows no rules
});
test("a forged log cannot pass the restrictions", () => {
 const p = A({ allow: { ...ALLOW, max: { valve: 0 } } }), a = live(p, null), r = makeResult(p, a.ex, "S", null, "x"); r.log = [{ n: 1, add: { id: "u90", type: "valve", tag: "V", x: 0, y: 0, p: {} } }, { n: 2, del: "u1" }, { n: 3, tag: "FEED", w: "p", f: "F", v: 0 }, { n: 4, ren: ["u1", "Z"] }];
 const g = gradeResult(p, r); assert.ok(g.ok); assert.match(g.problems.join(), /4 actions/); assert.equal(strip(g.fs), strip(a.fs))
});
test("events in an assignment: faults, crew, utilities and messages, hidden from the student's sheet", () => {
 const f = plant(), tk = byTag(f, "TK-101"); tk.p.area = 2; const rules = [{ id: "e1", n: "Blow", on: true, at: 30, after: "", dly: 0, when: [], any: false, hold: 0, rep: false, do: [{ k: "fault", tag: "HV-101", f: "stuck", p: {}, d: 0 }, { k: "note", v: "Night shift starts", d: 0 }] }, { id: "e2", n: "Late", on: true, at: null, after: "e1", dly: 500, when: [], any: false, hold: 0, rep: false, do: [{ k: "fault", tag: "HV-101", f: "air", p: {}, d: 0 }] }];
 const p = A({ rules, objectives: [{ type: "diag" }, { type: "safety" }] }, f), bad = validateExam(p); assert.deepEqual(bad, []);
 const { ex } = live(p, (fs, x) => { assert.equal(fs.events, undefined); if (x.n === 400) { delete byTag(fs, "HV-101").fault } if (x.n === 500) { const j = sendCrew(fs, x, "HV-101", "valve"); assert.equal(j, "") } }, 3000);
 assert.equal(ex.faults.length, 1); assert.ok(ex.faults[0].repaired !== null); assert.ok(ex.rejected.some(x => /cannot be repaired that way/.test(x.why))); assert.deepEqual(ex.events.filter(e => /Night/.test(e.l)).length, 1); assert.ok(!ex.events.some(e => /stuck/i.test(e.l))); assert.equal(missedFaults(ex), 1); assert.match(scoreRun(ex).lines[0].why, /1 of 2/)
});
test("the report holds only what the instructor selected, and no score unless marks are used", () => {
 const p = A({ evidence: ["op"], watch: [{ tag: "FEED", k: "F" }] }), a = live(p, (fs, ex) => { if (ex.n === 10) levelLoop(fs) }), R = reportOf(a.ex, scoreRun(a.ex), {}); assert.equal(R.score, null); assert.deepEqual(R.evidence, ["op"]); assert.equal(R.lines.length, 1); assert.equal(R.reqs[0].u, "%"); assert.ok(R.ser.every(r => r.r.length === 1 && r.w.length === 1)); assert.equal(R.ser.at(-1).w[0], 6); assert.equal(R.quality, null);
 const m = A({ marks: true, objectives: [{ ...LEVEL, w: 3 }, { type: "safety", w: 1 }] }), b = live(m, (fs, ex) => { if (ex.n === 10) levelLoop(fs) }); assert.equal(scoreRun(b.ex).score, 100)
});
test("operating cost limit needs no product, and counts what was used", () => {
 const p = A({ rules: [], econ: { cur: "USD", eff: 0.7, items: [{ k: "in:FEED", l: "Water", price: 10 }] }, objectives: [{ type: "spend", hi: 25 }] }); assert.deepEqual(validateExam(p), []); const l = scoreRun(live(p).ex).lines[0]; assert.equal(l.status, "met"); assert.match(l.why, /^24 USD/); const R = live(p); assert.doesNotThrow(() => reportOf(R.ex, scoreRun(R.ex), {}));
 assert.equal(scoreRun(live({ ...p, objectives: [{ type: "spend", hi: 20 }] }).ex).lines[0].status, "part")
});
test("format 2 events become project events with the same effect", () => {
 const R = toRules([{ t: 60, kind: "set", tag: "FEED", field: "F", value: 6 }, { t: 0, kind: "fault", tag: "HV-101", k: "stick", when: { tag: "LT-1", op: ">", v: 60 } }]); assert.equal(R.length, 2); assert.deepEqual(R[0].do[0], { k: "set", tag: "FEED", f: "F", v: 6, r: 0, d: 0 }); assert.deepEqual(R[1].when, [{ tag: "LT-1", k: "tv", op: ">", x: 60 }])
});test("assistant drafts: the request names everything that exists, the reply is checked, built and runs", () => {
 const q = requestText("Surge tank with pH upset", null); for (const s of ["tank", "ptrip", "settle", "not_representable", "@tank"]) assert.ok(q.includes(s), s); assert.match(requestText("x", plant()), /pipe FEED\.out > TK-101\.in1/);
 const J = { title: "Surge", problem: "Keep the level.", run_minutes: 10, real_minutes: 0, plant: { units: [{ tag: "FEED", type: "feed", p: { mode: "F", F: 4, colour: "red" } }, { tag: "TK-101", type: "tank", p: { L0: 50 } }, { tag: "HV-101", type: "valve", p: { Gmax: 20, open: 60 } }, { tag: "OUT", type: "product" }, { tag: "R-1", type: "reactor" }, { tag: "LT-1", type: "tx", p: { k: "LT", v: "L" } }], pipes: [["FEED.out", "TK-101.in1"], ["TK-101.out1", "HV-101.in"], ["HV-101.out", "OUT.in"], ["OUT.out", "FEED.in"]], measures: { "LT-1": "TK-101" } }, events: [{ name: "Rise", at: 60, do: [{ k: "set", tag: "FEED", f: "F", v: 6 }, { k: "explode" }] }, { name: "Then", after: "Rise", delay: 30, do: [{ k: "note", v: "hi" }] }], objectives: [{ tag: "TK-101", k: "L", test: "range", hi: 99 }, { tag: "TK-101", k: "L", test: "wish" }, { safety: true }], allow: { operate: ["valve", "fly"], add: ["inst"] }, not_representable: ["Reaction heat"] };
 const r = readDraft("Here you are:\n```json\n" + JSON.stringify(J) + "\n```", null), txt = r.problems.join(" | "); for (const s of [/colour/, /reactor/, /OUT\.out/, /Rise/, /wish/, /fly/]) assert.match(txt, s); assert.deepEqual(r.limits, ["Reaction heat"]); assert.equal(r.draft.rules[1].after, "e1"); assert.deepEqual([byTag(r.draft.sheet, "LT-1").p.lo, byTag(r.draft.sheet, "LT-1").p.hi], [0, 100]);
 const p = finalize({ v: 3, id: newId(rand), base: "own", seed: 1, marks: false, events: [], ...r.draft }); assert.deepEqual(validateExam(p), []); const a = live(p); assert.equal(byTag(a.fs, "FEED").p.F, 6); assert.ok(a.fs.units.every(u => Number.isFinite(u.x)));
 assert.throws(() => readDraft("no json here", null)); assert.throws(() => readDraft("{bad}", null)); assert.equal(readDraft(`{"title":"K","objectives":[]}`, plant()).draft.sheet.units.length, 4)
});
test("one safety event fails the safety objective", () => {
 const f = plant(); byTag(f, "HV-101").p.open = 0; const p = A({ rules: [], objectives: [{ type: "safety" }] }, f), a = live(p); assert.equal(Object.keys(a.ex.safety).length, 1); assert.equal(scoreRun(a.ex).lines[0].status, "fail")
});
