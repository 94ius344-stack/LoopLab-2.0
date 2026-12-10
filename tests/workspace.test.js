/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Shared scenario workspace: permissions, field crew, format 2 exams, replay, real-time clock, cost, report. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { createRun, commit, act, tick, seal, sendJob, sendCheck, DT } from "../src/scenarios/run.js";
import { TROUBLE, EXAM_DEFAULT, canSet, canAdd, checkPolicy } from "../src/scenarios/policy.js";
import { ACTIONS, jobsFor } from "../src/scenarios/maintenance.js";
import { buildBase, BASE_IDS } from "../src/scenarios/bases.js";
import { FAULT_TASKS } from "../src/scenarios/troubleshoot.js";
import { startTask, tickLive, result } from "../src/assessment/task.js";
import { finalize, validateExam, newId, startOf } from "../src/exams/package.js";
import { startExam, recordUI, advance, sendCrew, resumeExam, replay, baseline, runOf } from "../src/exams/runner.js";
import { scoreRun, gradeResult } from "../src/exams/grader.js";
import { encodeExam, decodeExam, makeResult, encodeResult, decodeResult } from "../src/exams/transport-file.js";
import { createAttempts, createClock, sessionRecord } from "../src/exams/session.js";
import { createMeter, meterStep, costOf, econScore, resources } from "../src/economics/meter.js";
import { reportOf, costCurve } from "../src/assessment/report.js";
import { exportText } from "../src/storage/import-export.js";

const U = (fs, t) => E.byTag(fs, t);
const open = (policy, base = "level") => { const fs = buildBase(base); return { fs, run: createRun(fs, { policy }) } };
const shape = fs => JSON.stringify([fs.units.map(u => [u.id, u.tag, u.type, u.x, u.y, Object.entries(u.p).sort()]), fs.streams.map(s => [s.id, s.a, s.b]), fs.signals.map(s => [s.id, s.a, s.b]), fs.model]);

/* ---------- permissions ---------- */
test("the original plant is put back however it was changed", () => {
 const tricks = {
  "delete a unit": fs => { const id = U(fs, "LV-101").id; fs.units = fs.units.filter(u => u.id !== id); fs.streams = fs.streams.filter(s => s.a[0] !== id && s.b[0] !== id); fs.signals = fs.signals.filter(s => s.a[0] !== id && s.b[0] !== id) },
  "delete a pipe": fs => { fs.streams.pop() },
  "delete a signal": fs => { fs.signals.shift() },
  "rewire a signal": fs => { fs.signals[0].b = [U(fs, "LV-101").id, "ts"] },
  "move": fs => { U(fs, "TK-101").x += 50 },
  "rename": fs => { U(fs, "TK-101").tag = "X" },
  "bigger tank": fs => { U(fs, "TK-101").p.area = 50 },
  "bigger valve": fs => { U(fs, "LV-101").p.Gmax = 500 },
  "other range": fs => { U(fs, "LT-101").p.hi = 300 },
  "other target": fs => { U(fs, "LT-101").p.tg = null },
  "other physics": fs => { fs.model = { hyd: "sqrt", pH: "real" } },
  "remove a design value": fs => { delete U(fs, "LV-101").p.Gmax },
  "replace the signal on an input": fs => { const l = U(fs, "LIC-101"), h = E.addUnit(fs, "hic", 0, 0, {}, "HIC-9"); E.addSignal(fs, h, "out", l, "pv") }
 };
 for (const [k, f] of Object.entries(tricks)) {
  const { fs, run } = open({ ...TROUBLE, add: ["inst"] }), before = shape(fs); f(fs); const r = commit(fs, run);
  assert.equal(shape(fs), before, k); assert.ok(r.rejected.length, k); assert.equal(run.log.length, 0, k); E.run(fs, E.compile(fs), 1)
 }
});
test("importing another sheet in place of the plant has no effect", () => {
 const { fs, run } = open({ ...TROUBLE, add: [] }), before = shape(fs), other = buildBase("cooler"); fs.units = other.units; fs.streams = other.streams; fs.signals = other.signals; commit(fs, run); assert.equal(shape(fs), before)
});
test("operating values follow the policy; a hidden fault cannot be deleted by hand", () => {
 const { fs, run } = open({ ops: ["sp"], add: [], maint: true, lock: [] }), L = U(fs, "LIC-101"), kc = L.p.kc;
 L.p.sp = 60; L.p.mode = "MAN"; L.p.kc = 9; U(fs, "Inlet").p.F = 1; const r = commit(fs, run);
 assert.equal(L.p.sp, 60); assert.equal(L.p.mode, "AUTO"); assert.equal(L.p.kc, kc); assert.notEqual(U(fs, "Inlet").p.F, 1); assert.equal(r.rejected.length, 3); assert.deepEqual(run.log.map(e => e.f), ["sp"]);
 const u = U(fs, "LV-101"); E.setFault(u, "stuck", 0); seal(fs, run); E.repair(u); commit(fs, run); assert.equal(u.fault.k, "stuck")
});
test("locked units cannot be operated or worked on", () => {
 const { fs, run } = open({ ...TROUBLE, lock: ["LIC-101", "LV-101"] }); U(fs, "LIC-101").p.sp = 10; commit(fs, run); assert.equal(run.log.length, 0); assert.match(sendJob(fs, run, "LV-101", "valve"), /may not be worked on/)
});
test("values outside the input limits are refused", () => { const { fs, run } = open(TROUBLE); U(fs, "Inlet").p.F = 1e9; U(fs, "LIC-101").p.kc = NaN; commit(fs, run); assert.equal(run.log.length, 0); assert.ok(U(fs, "Inlet").p.F < 100) });
test("allowed instruments can be added, set up, moved and removed; other equipment cannot", () => {
 const { fs, run } = open(TROUBLE), n = fs.units.length; const t = E.addUnit(fs, "tx", 10, 10, { k: "TT", v: "T", tg: U(fs, "TK-101").id }, "TT-900"), p = E.addUnit(fs, "pump", 50, 50, {}, "P-900"); const r = commit(fs, run);
 assert.ok(U(fs, "TT-900")); assert.ok(!U(fs, "P-900")); assert.equal(r.rejected.length, 1); assert.ok(p);
 t.p.hi = 250; t.x = 80; commit(fs, run); assert.equal(t.p.hi, 250); fs.units = fs.units.filter(u => u !== t); commit(fs, run); assert.equal(fs.units.length, n); assert.equal(run.log[run.log.length - 1].del, t.id)
});
test("sandbox: no run, no policy, everything allowed", () => { assert.equal(canSet(null, { type: "tank", tag: "x" }, "area"), ""); assert.equal(canAdd(null, "tank"), "") });
test("bad policies are found", () => { assert.deepEqual(checkPolicy(EXAM_DEFAULT, []), []); assert.ok(checkPolicy({ ops: ["fly"], add: [], maint: true, lock: [] }, []).length); assert.ok(checkPolicy({ ...EXAM_DEFAULT, lock: ["NO-1"] }, []).length); assert.ok(checkPolicy(null, []).length) });

/* ---------- field crew and troubleshooting ---------- */
test("every fault class has a job on its equipment", async () => { const { FAULTS } = await import("../src/core/faults.js"); for (const [k, f] of Object.entries(FAULTS)) assert.ok(Object.values(ACTIONS).some(a => a.on === f.on && a.fixes.includes(k)), k) });
function playLive(def, plan, secs = 1800) {
 const { fs, task } = startTask(def, { live: true }); let c = E.compile(fs); const run = task.run, st = {};
 while (!task.done && run.n * DT < secs) { if (plan) plan(fs, task, run, st); if (commit(fs, run).changed) c = E.compile(fs); E.step(fs, c, 0.1); tickLive(fs, c, task) }
 return { fs, task, run, r: result(fs, task) }
}
const jobFor = k => Object.entries(ACTIONS).find(([, a]) => a.fixes.includes(k))[0];
for (const def of FAULT_TASKS) test(`${def.id}: solved from the plant, without a form`, () => {
 // the scripted answer, but the diagnosis becomes a check and a job for the crew
 const plan = (fs, task, run, st) => { def.solve(fs, task, { el: fs.t - task.t0, diagnose: d => { st.go = d } }); if (st.go && !run.crew && run.faults.length) { if (!st.chk) { st.chk = 1; assert.equal(sendCheck(fs, run, st.go.tag), "") } else if (!st.job) { st.job = 1; assert.equal(sendJob(fs, run, st.go.tag, jobFor(st.go.k)), "") } } };
 const { task, run, r } = playLive(def, plan); assert.ok(task.done, r.lines.map(l => l.why).join("; ")); assert.equal(r.lines[0].v, 40); assert.equal(r.lines[2].v, 20); assert.equal(run.rejected.length, 0);
 const FA = r.report.faults[0]; assert.ok(FA.repaired !== null && FA.checked !== null); assert.ok(!/fault|stuck|frozen|drift/i.test(run.reports[0].text), run.reports[0].text)
});
test("the brief, title and permissions do not name the faulty unit", () => { for (const d of FAULT_TASKS) assert.ok(!`${d.title} ${d.brief}`.includes(d.fault.tag), d.id) });
test("wrong jobs cost a little and repair nothing; checks and manual control cost nothing", () => {
 const def = FAULT_TASKS.find(d => d.id === "t-pump-trip");
 const wrong = playLive(def, (fs, t, run, st) => { if (t.run.n === 500 && !st.a) { st.a = 1; assert.equal(sendJob(fs, run, "FV-2", "valve"), "") } if (run.n === 1300 && !st.b) { st.b = 1; sendJob(fs, run, "P-1", "pump") } });
 assert.ok(wrong.task.done); assert.equal(wrong.r.lines[0].v, 38); assert.ok(!wrong.run.jobs[0].needed);
 const right = playLive(def, (fs, t, run, st) => { if (run.n === 400) sendCheck(fs, run, "FV-2"); if (run.n === 800) sendCheck(fs, run, "P-1"); if (run.n === 1200 && !st.b) { st.b = 1; sendJob(fs, run, "P-1", "pump"); U(fs, "LIC-1").p.mode = "MAN" } if (run.n === 2400) U(fs, "LIC-1").p.mode = "AUTO" });
 assert.equal(right.r.lines[0].v, 40); assert.equal(right.r.lines[3].v, 20)
});
test("giving up at once earns almost nothing; only one crew", () => {
 const { fs, task } = startTask(FAULT_TASKS[0], { live: true }); const r = result(fs, task); assert.equal(r.score, 0);
 assert.equal(sendCheck(fs, task.run, "LT-101"), ""); assert.match(sendCheck(fs, task.run, "LV-101"), /busy/); assert.ok(jobsFor(U(fs, "LV-101")).length === 1)
});

/* ---------- format 2 exams ---------- */
let k = 5; const rand = () => (k = (k * 1103515245 + 12345) >>> 0);
const ECON = { cur: "$", eff: 0.7, gate: 0.6, product: "To storage", items: [{ k: "elec", l: "Electricity", price: 0.2 }, { k: "cool", l: "Cooling", price: 0.05 }, { k: "in:Supply", l: "Feed", price: 1 }] };
function EX2(o = {}) {
 const p = { v: 2, id: newId(rand), title: "Cooler shift", base: "cooler", seed: 3, limit: 900, clock: 1200, allow: EXAM_DEFAULT, econ: { ...ECON },
  events: [{ t: 120, kind: "fault", tag: "E-1", k: "cwfail" }, { t: 500, kind: "set", tag: "Supply", field: "T", value: 55 }],
  objectives: [{ type: "quality", tag: "TT-3", lo: 33, hi: 37, w: 3 }, { type: "hold", tag: "LT-1", lo: 30, hi: 70, w: 1 }, { type: "auto", tag: "TIC-3", w: 1 }, { type: "diag", w: 3 }, { type: "normal", w: 1 }, { type: "safety", w: 1 }, { type: "cost", w: 2 }], ...o };
 if (p.econ && !p.econ.base) p.econ.base = baseline(p, E.compile); return finalize(p)
}
function live2(pkg, plan, stopAt = 1e9) {
 const { fs, ex } = startExam(pkg), st = {}; let c = E.compile(fs);
 while (!ex.done && ex.n < stopAt) { if (plan) plan(fs, ex, st); if (recordUI(fs, ex).changed) c = E.compile(fs); for (let i = 0; i < 5 && !ex.done; i++) advance(fs, c, ex) }
 return { fs, ex, st }
}
const fixer = (fs, ex, st) => { const t = ex.n * DT;
 if (t >= 150 && !st.add) { st.add = 1; E.addUnit(fs, "tx", 700, 100, { k: "TT", v: "T", tg: U(fs, "TK-1").id, lo: 0, hi: 100 }, "TT-901") }
 if (t >= 160 && !st.chk) { st.chk = 1; sendCrew(fs, ex, "E-1") }
 if (t >= 200 && !st.job) { st.job = 1; assert.equal(sendCrew(fs, ex, "E-1", "cw"), "") }
 if (t >= 600 && !st.sp) { st.sp = 1; U(fs, "LIC-1").p.sp = 52 } };
const states = fs => fs.units.map(u => [u.tag, u.s.v ?? u.s.V ?? u.s.out ?? null]);

test("format 2 exam validates, round-trips and replays exactly, with added equipment and crew", () => {
 const p = EX2(); assert.deepEqual(validateExam(p), []); assert.deepEqual(decodeExam(encodeExam(p)).pkg, p);
 const a = live2(p, fixer), s = scoreRun(a.ex), res = decodeResult(encodeResult(makeResult(p, a.ex, "A", s.score, "x", { used: 800 }))).res, g = gradeResult(p, res);
 assert.ok(g.ok); assert.deepEqual(g.problems, []); assert.equal(g.score, s.score); assert.deepEqual(states(g.fs), states(a.fs)); assert.deepEqual(g.ex.meter.q, a.ex.meter.q); assert.ok(U(g.fs, "TT-901"));
 assert.ok(s.score > scoreRun(live2(p, null).ex).score + 25)
});
test("format 2: closing and resuming continues the same run", () => {
 const p = EX2(), whole = live2(p, fixer); for (const at of [1505, 1800, 2300, 6005]) {
  const a = live2(p, fixer, at); let { fs, ex } = resumeExam(p, JSON.parse(JSON.stringify(a.ex.log)), a.ex.n, E.compile), c = E.compile(fs);
  while (!ex.done) { fixer(fs, ex, a.st); if (recordUI(fs, ex).changed) c = E.compile(fs); for (let i = 0; i < 5 && !ex.done; i++) advance(fs, c, ex) }
  assert.deepEqual(ex.log, whole.ex.log); assert.deepEqual(states(fs), states(whole.fs)); assert.equal(scoreRun(ex).score, scoreRun(whole.ex).score) }
});
test("a result file edited by hand is re-marked and forbidden actions have no effect", () => {
 const p = EX2(), a = live2(p, null), r = JSON.parse(encodeResult(makeResult(p, a.ex, "B", 100, "x")));
 const forged = [{ n: 10, tag: "E-1", w: "p", f: "eff", v: 1 }, { n: 10, tag: "Supply", w: "p", f: "T", v: 20 }, { n: 10, del: U(a.fs, "FL-1").id }, { n: 10, cut: a.fs.streams[0].id }, { n: 10, add: { id: "u900", type: "cooler", tag: "E-9", x: 0, y: 0, p: {} } }, { n: 10, mv: [U(a.fs, "TK-1").id, 0, 0, false] }, { n: 10, tag: "E-1", w: "s", f: "fon", v: false }, { n: 11, link: { id: "g900", k: "s", a: [U(a.fs, "TT-3").id, "out"], b: [U(a.fs, "E-1").id, "q"] } }];
 const g = gradeResult(p, { ...r, log: forged }); assert.deepEqual(states(g.fs), states(a.fs)); assert.equal(g.ex.rejected.length, forged.length); assert.ok(g.problems.some(m => /not allowed/.test(m))); assert.ok(g.problems.some(m => /differs/.test(m))); assert.notEqual(g.score, 100)
});
test("stopping early or never running does not score", () => { const p = EX2(), e = live2(p, null, 5); assert.ok(scoreRun(e.ex).score <= 2, String(scoreRun(e.ex).score)) });
test("MAN while a fault is active is not a mistake; leaving the loop in MAN afterwards is", () => {
 const p = EX2({ objectives: [{ type: "auto", tag: "TIC-3", w: 1 }], econ: undefined }), f = back => live2(p, (fs, ex, st) => { const t = ex.n * DT; if (t >= 130 && !st.m) { st.m = 1; U(fs, "TIC-3").p.mode = "MAN" } if (t >= 200 && !st.j) { st.j = 1; sendCrew(fs, ex, "E-1", "cw") } if (back && t >= 300 && !st.b) { st.b = 1; U(fs, "TIC-3").p.mode = "AUTO" } });
 assert.equal(scoreRun(f(true).ex).lines[0].f, 1); assert.ok(scoreRun(f(false).ex).lines[0].f < 0.6)
});
test("format 2 validation", () => {
 const v = o => validateExam(EX2(o)); assert.ok(v({ clock: 5 }).length); assert.ok(v({ allow: undefined }).length); assert.ok(v({ econ: undefined }).some(m => /Economic/.test(m)));
 assert.ok(v({ objectives: [{ type: "cost", w: 1 }] }).some(m => /quality/.test(m))); assert.ok(v({ econ: { ...ECON, items: [{ k: "steam", l: "Steam", price: 1 }] } }).some(m => /cannot be measured/.test(m)))
});
test("an instructor's own flowsheet can be the exam process", () => {
 const sheet = JSON.parse(exportText(buildBase("cooler"))), p = EX2({ base: "own", sheet }); assert.deepEqual(validateExam(p), []); assert.equal(startOf(p).units.length, sheet.units.length);
 const a = live2(p, fixer), g = gradeResult(p, makeResult(p, a.ex, "A", scoreRun(a.ex).score, "x")); assert.deepEqual(g.problems, []); assert.deepEqual(states(g.fs), states(a.fs))
});
test("every base process can run as a format 2 exam with default permissions", () => {
 for (const base of BASE_IDS) { const fs = buildBase(base), tx = fs.units.find(u => u.type === "tx"), p = finalize({ v: 2, id: newId(rand), title: base, base, seed: 1, limit: 60, clock: 60, allow: EXAM_DEFAULT, events: [], objectives: [{ type: "hold", tag: tx.tag, lo: -1e6, hi: 1e6, w: 1 }] }); assert.deepEqual(validateExam(p), [], base); const a = live2(p, null); assert.equal(a.ex.log.length, 0, base); assert.equal(scoreRun(a.ex).score, 100, base) }
});
test("format 1 exams: the plant is protected and the crew works, with the original marking", () => {
 const p = finalize({ id: newId(rand), title: "Old", base: "level", seed: 7, limit: 400, events: [{ t: 60, kind: "fault", tag: "LT-101", k: "frozen" }], objectives: [{ type: "diag", w: 1 }, { type: "safety", w: 1 }] }); assert.equal(p.v, 1);
 const a = live2(p, (fs, ex, st) => { if (ex.n === 700) { U(fs, "TK-101").p.area = 9; assert.equal(sendCrew(fs, ex, "LV-101", "valve"), "") } if (ex.n === 1500) { assert.equal(U(fs, "TK-101").p.area, 1); assert.equal(sendCrew(fs, ex, "LT-101", "inst"), "") } });
 assert.ok(a.ex.faults[0].repaired !== null); assert.equal(runOf(a.ex).reports.length, 2); const s = scoreRun(a.ex), g = gradeResult(p, makeResult(p, a.ex, "A", s.score, "x")); assert.deepEqual(g.problems, []); assert.deepEqual(states(g.fs), states(a.fs)); assert.match(g.lines[0].why, /1 wrong/)
});

/* ---------- real-time clock ---------- */
function env0() { const m = new Map(), e = { w: 1e12, m: 0, storage: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }, now: () => e.w, mono: () => e.m, go: s => { e.w += s * 1000; e.m += s * 1000 } }; return e }
test("exam clock: refresh, reopening and joining again keep the attempt and its deadline", () => {
 const e = env0(), A = createAttempts(e), p = EX2({ econ: undefined, objectives: [{ type: "safety", w: 1 }] }); let { a, fresh } = A.begin(p, "S", "file"); assert.ok(fresh); let c = createClock(a, e);
 e.go(100); c.tick(); a.n = 400; A.save(a); e.go(300); e.m = 5;                 // closed for 5 min; the steady clock restarts
 const b = createAttempts(e).begin(p, "Someone else", "file"); assert.equal(b.fresh, false); assert.equal(b.a.student, "S"); assert.equal(b.a.n, 400); c = createClock(b.a, e); assert.equal(Math.round(c.state().left), 800);
 e.go(900); assert.ok(c.tick().over); c.stop("expired"); A.save(b.a); const z = A.begin(p, "S", "file"); assert.equal(z.fresh, false); assert.equal(z.a.status, "expired"); assert.deepEqual([sessionRecord(z.a).used, sessionRecord(z.a).status], [1200, "expired"])
});
test("exam clock: setting the computer clock back gains nothing and is noted", () => {
 const e = env0(), A = createAttempts(e), { a } = A.begin({ code: "C", clock: 600 }, "S", ""), c = createClock(a, e); e.go(200); c.tick(); e.w -= 3600e3; e.go(100); c.tick(); assert.ok(Math.abs(c.state().used - 300) < 1); assert.equal(a.flags.length, 1);
 A.save(a); const c2 = createClock(A.get("C"), e); assert.ok(c2.state().used >= 299); assert.match(A.get("C").flags.join(), /set back/)
});

/* ---------- economics ---------- */
test("consumption is what the simulation moved", () => {
 const fs = buildBase("cooler"), c = E.compile(fs), m = createMeter(); let kWh = 0, feed = 0, cool = 0; const g = c.segs.find(s => s.items.some(i => i.el && i.el.type === "cooler")), at = t => { const i = g.items.findIndex(x => x.el && x.el.type === t); return [g.items[i - 1].st.s, g.items[i + 1].st.s] };
 for (let i = 0; i < 6000; i++) { E.step(fs, c, 0.1); meterStep(fs, c, m, 0.1, 0.5); const [a, b] = at("pump"), [x, y] = at("cooler"); kWh += (b.P - a.P) * g.F * 0.1 / 0.5 / 36000; cool += 4.18 * g.F * (x.T - y.T) / 36000; feed += c.segs[0].F * 1e-4 }
 assert.ok(Math.abs(m.q.elec - kWh) < 1e-9 && kWh > 0.01); assert.ok(Math.abs(m.q.cool - cool) < 1e-6 && cool > 10); assert.ok(Math.abs(m.q["in:Supply"] - feed) < 1e-9); assert.ok(Math.abs(m.q["in:Supply"] - 3) < 0.1, "about 5 L/s for 600 s");
 assert.equal(m.q.steam, undefined); assert.ok(!resources(fs).some(r => r.k === "steam"))
});
test("prices change the cost; unused and unlisted resources cost nothing", () => {
 const q = { elec: 10, cool: 4 }, e = price => costOf({ items: [{ k: "elec", l: "", price }, { k: "steam", l: "", price: 99 }] }, q).total; assert.equal(e(0.5), 5); assert.equal(e(1), 10)
});
test("economic score: cheaper valid runs score higher; poor quality, shutdown and loss of containment do not pay", () => {
 const econ = { gate: 0.6, base: { cost: 100, on: 10, prod: 10, t: 900 } }, r = o => econScore(econ, { cost: 100, on: 10, prod: 10, t: 900, quality: 1, unsafe: false, ...o }).f;
 assert.ok(r({ cost: 85 }) > r({}) && r({}) > r({ cost: 130 })); assert.equal(r({ cost: 250 }), 0); assert.equal(r({ cost: 10, quality: 0.5 }), 0); assert.equal(r({ cost: 1, unsafe: true }), 0); assert.equal(r({ cost: 0, on: 0, prod: 0 }), 0);
 assert.ok(r({ cost: 30, on: 3, prod: 3 }) < 0.4 * r({}) + 1e-9, "low production");
 const ref = econScore({ ...econ, ref: { cost: 50, on: 10 } }, { cost: 50, on: 10, prod: 10, t: 900, quality: 1 }); assert.equal(ref.kind, "reference"); assert.equal(ref.f, 1);
 assert.equal(econScore({ gate: 0 }, { cost: 1, on: 1, prod: 1, t: 1, quality: 1 }).f, 0)
});
test("cost counts only when the exam asks for it", () => { const p = EX2({ objectives: [{ type: "quality", tag: "TT-3", lo: 33, hi: 37, w: 1 }] }), a = live2(p, fixer), s = scoreRun(a.ex), R = reportOf(a.ex, s); assert.equal(R.econ, null); assert.equal(costCurve(R), null); assert.equal(s.lines.length, 1); assert.ok(R.use.find(u => u.k === "elec").qty > 0) });

/* ---------- report ---------- */
test("report figures come from the run and its categories add up to the score", () => {
 const p = EX2(), a = live2(p, fixer), s = scoreRun(a.ex), R = gradeResult(p, makeResult(p, a.ex, "A", s.score, "x")).report;
 const W = R.cats.reduce((x, c) => x + c.w, 0), V = R.cats.reduce((x, c) => x + c.v, 0); assert.equal(Math.round(100 * V / W), R.score); assert.equal(W, 12);
 const b = R.bands[0]; assert.equal(b.tag, "TT-3"); const tv = a.ex.ser.map(r => r.x["TT-3"][0]); assert.ok(b.max >= Math.max(...tv) - 1e-3 && b.min <= Math.min(...tv) + 1e-3); assert.ok(b.out > 0);
 assert.equal(R.faults.length, 1); assert.ok(R.faults[0].repaired > R.faults[0].ordered); assert.ok(R.line.every((x, i) => !i || x.t >= R.line[i - 1].t)); assert.ok(R.line.some(x => /cooling water failure began/.test(x.l)));
 const C = costCurve(R); assert.ok(Math.abs(C[C.length - 1][1] - R.econ.total) < 1e-6); assert.ok(Math.abs(R.econ.lines.reduce((x, l) => x + l.cost, 0) - R.econ.total) < 1e-9); assert.deepEqual(JSON.parse(JSON.stringify(R)).score, R.score)
});
test("a harmful change is told apart from a helpful one", () => {
 const p = EX2({ events: [], objectives: [{ type: "quality", tag: "TT-3", lo: 33, hi: 37, w: 1 }], econ: undefined }), a = live2(p, (fs, ex, st) => { const t = ex.n * DT; if (t >= 100 && !st.a) { st.a = 1; U(fs, "TIC-3").p.sp = 45 } if (t >= 400 && !st.b) { st.b = 1; U(fs, "TIC-3").p.sp = 35 } });
 const R = reportOf(a.ex, scoreRun(a.ex)); assert.deepEqual(R.acts.map(x => x.effect), ["bad", "good"]); assert.equal(R.stats.spChanges, 2); assert.ok(act && tick && replay)
});

/* ---------- found while using the app ---------- */
test("a recovered plant is reported on the time it took, and the report does not change afterwards", () => {
 const def = FAULT_TASKS[0], { fs, task, run, r } = playLive(def, (fs, task, run, st) => { def.solve(fs, task, { el: fs.t - task.t0, diagnose: d => { st.go = d } }); if (st.go && !run.crew && run.faults.length && !st.job) { st.job = 1; sendJob(fs, run, st.go.tag, jobFor(st.go.k)) } });
 assert.ok(r.report.bands[0].f > 0.9, String(r.report.bands[0].f)); assert.equal(r.report.limit, run.limit); assert.ok(!r.report.weak.some(x => /outside its limits/.test(x)));
 const n = r.report.ser.length, c = E.compile(fs); for (let i = 0; i < 600; i++) { commit(fs, run); E.step(fs, c, 0.1); tickLive(fs, c, task) } assert.equal(r.report.ser.length, n)
});
test("setting up an added instrument is not an operating change", async () => {
 const { interventions } = await import("../src/assessment/report.js"), run = { objectives: [], log: [{ n: 1, add: { id: "u90", type: "tx", tag: "LT-9" } }, { n: 5, tag: "LT-9", w: "p", f: "tg", v: "u2" }, { n: 50, tag: "LIC-101", w: "p", f: "sp", v: 55 }] };
 assert.deepEqual(interventions(run).map(x => x.l), ["LIC-101 set point 55"])
});
test("an exam that ran out while LoopLab was closed ended at its deadline", () => {
 const e = env0(), A = createAttempts(e), { a } = A.begin({ code: "C", clock: 600 }, "S", ""); A.save(a); e.go(5000); const c = createClock(A.get("C"), e); assert.ok(c.state().over); const b = A.get("C"), d = createClock(b, e); d.stop("expired"); assert.equal(b.end - b.start, 600e3); assert.equal(b.used, 600)
});
test("every example has library information", async () => { const { ALL_SCN } = await import("../src/scenarios/catalog.js"), { EXAMPLE_INFO, LEVEL } = await import("../src/scenarios/example-info.js"); for (const x of ALL_SCN) { const i = EXAMPLE_INFO[x.id]; assert.ok(i && i.d && i.subject && LEVEL[i.level], x.id) } });
test("the app sends every scenario change through the same gate", async () => {
 const { readFileSync } = await import("node:fs"), src = f => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), "utf8");
 assert.match(src("edit.js"), /if\(scn\(\)\)\{quiet=true;const no=sync\(\)/); assert.match(src("sim.js"), /if\(scn\(\)\)sync\(\)/); assert.match(src("exams.js"), /const no = sync\(\)/);
 for (const f of ["fix", "fixAll", "disturbM"]) assert.match(src("simtools.js"), new RegExp(`function ${f}\\([^)]*\\) \\{\\s*if \\(!sandbox\\(\\)`))
});
