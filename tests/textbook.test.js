/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* The simulation against answers that can be worked out by hand, and the real-measurement options of transmitters:
   dead time, noise and damping. The expected values come from the formulas in the test names, never from a LoopLab run. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { sanitize, ser } from "../src/storage/import-export.js";
import { assignmentById, assignmentSheet, packageOf } from "../src/scenarios/assignments.js";
import { testDesign, designOf, plantWith } from "../src/exams/design.js";
import { tuningOf } from "../src/assessment/tradeoffs.js";

const DT = 0.1;
const near = (a, b, rel, m) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${m}: ${a} instead of ${b}`);
/** Pure integrator: supply → LV-1 → TK-1 → metering pump (constant flow). LIC-1 holds the level with LV-1. */
function integrator(tx = {}, pid = {}) {
 const f = E.newSheet("Integrator");
 const s = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }, "Supply"), v = E.addUnit(f, "valve", 100, 0, { Gmax: 4, open: 50 }, "LV-1"), t = E.addUnit(f, "tank", 200, 100, { area: 1, height: 2, L0: 50 }, "TK-1"), p = E.addUnit(f, "pump", 300, 200, { st: "pd", Fpd: 6 }, "P-1"), o = E.addUnit(f, "product", 400, 200, {}, "Out");
 E.addStream(f, s, "out", v, "in"); E.addStream(f, v, "out", t, "in1"); E.addStream(f, t, "out1", p, "in"); E.addStream(f, p, "out", o, "in");
 const lt = E.addUnit(f, "tx", 250, 50, { k: "LT", v: "L", lo: 0, hi: 100, tg: t.id, ...tx }, "LT-1"), c = E.addUnit(f, "pid", 100, 100, { sp: 50, kc: 1, ti: 0, action: "reverse", op: 50, trk: false, mode: "MAN", ...pid }, "LIC-1");
 E.addSignal(f, lt, "out", c, "pv"); E.addSignal(f, c, "op", v, "op");
 // valve flow per % of output, read from two positions; the tank holds 2000 L, so 1 % is 20 L
 const g = structuredClone(f), cg = E.compile(g), F = x => { E.byTag(g, "LIC-1").p.op = x; E.run(g, cg, 1); return E.byTag(g, "LV-1").s.F }, kF = (F(52) - F(48)) / 4, op0 = 50 + (6 - F(50)) / kF;
 c.p.op = op0; E.initState(c, true); return { f, c, lt, t, v, k: kF / 20, op0, cmp: E.compile(f) }
}

test("level: an output step of x % ramps the level at k′·x", () => {
 const { f, c, t, k, op0, cmp } = integrator(); E.run(f, cmp, 5); const L0 = t.s.V / 20; c.p.op = op0 + 5; E.run(f, cmp, 60); near(t.s.V / 20 - L0, k * 5 * 60, 0.02, "ramp")
});
test("mixing: a tank follows a step in feed temperature with τ = V/F (63.2 % after one τ)", () => {
 const f = E.newSheet("Mix"), s = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 5, T: 20 }, "S"), t = E.addUnit(f, "tank", 100, 100, { area: 1, height: 2, L0: 50, T0: 20 }, "T"), p = E.addUnit(f, "pump", 200, 200, { st: "pd", Fpd: 5 }, "P"), o = E.addUnit(f, "product", 300, 200, {}, "O");
 E.addStream(f, s, "out", t, "in1"); E.addStream(f, t, "out1", p, "in"); E.addStream(f, p, "out", o, "in"); const c = E.compile(f); E.run(f, c, 10); s.p.T = 60; E.run(f, c, t.s.V / 5); near(t.s.T - 20, 40 * (1 - Math.exp(-1)), 0.01, "temperature after τ")
});
test("proportional only: the offset after a load change is ΔOP/Kc", () => {
 const { f, c, op0, t, cmp } = integrator({}, { kc: 4 }); E.run(f, cmp, 5); c.p.mode = "AUTO"; E.run(f, cmp, 300); const a = t.s.V / 20, o1 = c.p.op; E.byTag(f, "P-1").p.Fpd = 7; E.run(f, cmp, 1500);
 assert.ok(c.p.op - op0 > 3, "the output had to move"); near(a - t.s.V / 20, (c.p.op - o1) / 4, 0.01, "offset")
});
test("PI: the integral of the error after a load change is Ti·ΔOP/Kc", () => {
 const { f, c, t, cmp } = integrator({}, { kc: 4, ti: 200 }); E.run(f, cmp, 5); c.p.mode = "AUTO"; E.run(f, cmp, 3000); const o1 = c.p.op; E.byTag(f, "P-1").p.Fpd = 7; let ie = 0;
 for (let i = 0; i < 30000; i++) { E.step(f, cmp, DT); ie += (50 - c.s.pv) * DT } near(ie, 200 * (c.p.op - o1) / 4, 0.01, "integral of the error"); near(t.s.V / 20, 50, 0.001, "no offset")
});

test("dead time: the reading is the true value of θ seconds ago", () => {
 const { f, c, lt, op0, cmp } = integrator({ dead: 12 }), H = []; E.run(f, cmp, 20); c.p.op = op0 + 10;
 for (let i = 0; i < 600; i++) { E.step(f, cmp, DT); H.push(lt.s.tv); if (i >= 120) assert.equal(lt.s.v, H[i - 120]) }
});
test("damping: 63.2 % of a step after one time constant", () => {
 const { f, lt, t, cmp } = integrator({ damp: 20 }); E.run(f, cmp, 5); const v0 = lt.s.v; t.s.V += 200; E.run(f, cmp, 20); near(lt.s.v - v0, 10 * (1 - Math.exp(-1)), 0.02, "damped step")
});
test("noise: the standard deviation is the one entered, and damping reduces it by √(a/(2−a)), a = dt/τ", () => {
 const sd = tx => { const { f, lt, cmp } = integrator({ noise: 0.5, ...tx }); E.run(f, cmp, 60); let s = 0, n = 60000; for (let i = 0; i < n; i++) { E.step(f, cmp, DT); s += (lt.s.v - lt.s.tv) ** 2 } return Math.sqrt(s / n) };
 near(sd({}), 0.5, 0.03, "raw"); const a = DT / 2; near(sd({ damp: 2 }), 0.5 * Math.sqrt(a / (2 - a)), 0.08, "damped")
});
test("stability limit: an integrator with dead time θ oscillates above Kc = ω/k′, where the phase lag reaches 180°", () => {
 const th = 20, { k } = integrator(), lag = w => w * (th + DT) + Math.atan(0.6 * w); let w = 0.01; while (lag(w) < Math.PI / 2) w += 1e-5; const Ku = w * Math.sqrt(1 + (0.6 * w) ** 2) / k;
 near(Ku, Math.PI / (2 * k * th), 0.05, "close to the textbook π/(2k′θ)");
 const swing = kc => { const { f, c, t, cmp } = integrator({ dead: th }, { kc }); E.run(f, cmp, 30); c.p.mode = "AUTO"; E.run(f, cmp, 1); t.s.V += 2; const A = [0, 0]; for (let i = 0; i < 8000; i++) { E.step(f, cmp, DT); const j = i < 2000 ? 0 : i >= 6000 ? 1 : -1; if (j >= 0) A[j] = Math.max(A[j], Math.abs(t.s.V / 20 - 50)) } return A[1] / A[0] };
 assert.ok(swing(0.93 * Ku) < 0.8, "dies out below the limit"); assert.ok(swing(1.07 * Ku) > 1.25, "grows above the limit")
});

test("auto-tune finds the dead time, lowers the gain for it and is not confused by noise", () => {
 const a = integrator(), b = integrator({ dead: 20 }), n = integrator({ dead: 20, noise: 0.5 }), T = x => { E.run(x.f, x.cmp, 30); return E.bumpTest(x.f, x.c.id) }, ra = T(a), rb = T(b), rn = T(n);
 assert.ok(!ra.err && !rb.err && !rn.err); near(rb.th - ra.th, 20, 0.15, "dead time found"); assert.ok(rb.kc < 0.5 * ra.kc, `${rb.kc} against ${ra.kc}`); assert.ok(rb.kc < Math.PI / (2 * b.k * 20) / 2, "gain margin above 2"); near(rn.kc, rb.kc, 0.1, "same tuning with noise"); assert.equal(n.lt.p.noise, 0.5)
});
test("real measurements are off unless chosen: nothing is drawn and the reading is the true value", () => {
 const { f, lt, cmp } = integrator(); E.run(f, cmp, 60); assert.equal(f.rng, undefined); assert.equal(lt.s.v, lt.s.tv); assert.equal(lt.s.dq, undefined);
 lt.p.dead = 5; lt.p.damp = 3; E.run(f, cmp, 10); lt.p.dead = 0; lt.p.damp = 0; E.run(f, cmp, 1); assert.equal(lt.s.v, lt.s.tv); assert.equal(lt.s.dq, undefined)
});
test("model option: defaults for every transmitter, dead time for analysers only, own values win", () => {
 const on = { sig: true }, S = p => E.signalOf(on, { p }); assert.deepEqual(S({ k: "LT" }), { noise: E.SIG.noise, dead: 0, damp: 0 }); assert.equal(S({ k: "AT" }).dead, E.SIG.dead); assert.deepEqual(S({ k: "AT", noise: 0, dead: 3, damp: 2 }), { noise: 0, dead: 3, damp: 2 });
 assert.deepEqual(E.signalOf({}, { p: { k: "AT" } }), { noise: 0, dead: 0, damp: 0 }); assert.equal(E.modelOf({ model: { sig: true } }).sig, true); assert.equal("sig" in E.modelOf({ model: { sig: 1 } }), false)
});
test("saved with the project, limited on load, and a run repeats exactly, also from a snapshot", () => {
 const { f, lt } = integrator({ noise: 0.3, dead: 8, damp: 2 }, { mode: "AUTO" }); f.model = { hyd: "lin", pH: "smooth", sig: true };
 const g = sanitize(JSON.parse(ser(f))).f, q = E.byTag(g, "LT-1").p; assert.deepEqual([q.noise, q.dead, q.damp, g.model.sig], [0.3, 8, 2, true]);
 const bad = JSON.parse(ser(f)); Object.assign(bad.units.find(u => u.tag === "LT-1").p, { noise: 1e9, dead: -4, damp: "x" }); const z = E.byTag(sanitize(bad).f, "LT-1").p; assert.deepEqual([z.noise, z.dead, z.damp], [10, 0, undefined]);
 const h = JSON.parse(ser(f)); E.run(f, E.compile(f), 100); E.run(h, E.compile(h), 50); const m = JSON.parse(ser(h)); E.run(m, E.compile(m), 50); assert.equal(E.byTag(m, "LT-1").s.v, lt.s.v); assert.equal(E.byTag(m, "LIC-1").p.op, E.byTag(f, "LIC-1").p.op)
});
test("in an assignment damping is the student's: it calms the valve on a noisy signal and shows in the attempt", () => {
 const go = damp => { const s = assignmentSheet(assignmentById("a-level"), true), x = s.units.find(u => u.type === "tx" && u.p.k === "LT"); if (damp) x.p.damp = damp; const d = designOf(s); return { d, tag: x.tag, r: testDesign(packageOf(assignmentById("a-level")), d) } }, a = go(0), b = go(3), v = x => x.r.trade.find(t => t.k === "LCV-100|noise").v;
 assert.ok(a.r.solved && b.r.solved); assert.ok(v(b) < v(a) / 4, `${v(b)} against ${v(a)}`); assert.ok(tuningOf(b.d).some(([t, l]) => t === b.tag && l === "damping 3 s"))
});
test("in an assignment noise and dead time are the plant's: a design cannot switch them off", () => {
 const pkg = structuredClone(packageOf(assignmentById("a-level"))); pkg.sheet.model = { ...pkg.sheet.model, sig: true }; const s = assignmentSheet(assignmentById("a-level"), true); s.model = { ...pkg.sheet.model };
 const x = s.units.find(u => u.type === "tx" && u.p.k === "LT"); Object.assign(x.p, { noise: 0, dead: 0, damp: 4 }); const { fs } = plantWith(pkg, designOf(s)), y = E.byTag(fs, x.tag);
 assert.equal(fs.model.sig, true); assert.deepEqual(E.signalOf(fs.model, y), { noise: E.SIG.noise, dead: 0, damp: 4 }); assert.equal(y.p.noise, undefined)
 const a = testDesign(pkg, designOf(s)), b = testDesign(pkg, designOf(s)); assert.ok(a.solved, "solved with real measurements"); assert.deepEqual(a.trade, b.trade)
});
