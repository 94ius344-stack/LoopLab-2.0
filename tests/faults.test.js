/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* One test per instrument failure and equipment fault (core/faults.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, example } from "./helpers.js";

const T = (f, tag) => E.byTag(f, tag);
const runS = (f, secs) => { const c = E.compile(f); E.run(f, c, secs); return c };
const flowInto = (f, tag) => { const u = T(f, tag); return f.streams.find(s => s.b[0] === u.id).s.F };
const flowOut = (f, tag) => { const u = T(f, tag); return f.streams.find(s => s.a[0] === u.id).s.F };

/** Pumped cooling line: supply → pump → strainer → cooler → product, with flow and temperature transmitters. */
function coolingLine() {
 const f = E.newSheet("cooling line");
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 0.5, T: 60 }, "Hot");
 const p = E.addUnit(f, "pump", 100, 0, { head: 4, Fr: 20 }, "P-1");
 const fl = E.addUnit(f, "filter", 200, 0, { G: 40, foul: 1 }, "FL-1");
 const co = E.addUnit(f, "cooler", 300, 0, { Tcw: 25, eff: 0.8, q: 100 }, "E-1");
 const pr = E.addUnit(f, "product", 400, 0, {}, "Out");
 E.addStream(f, fd, "out", p, "in"); E.addStream(f, p, "out", fl, "in"); E.addStream(f, fl, "out", co, "in"); const so = E.addStream(f, co, "out", pr, "in");
 const tt = E.addUnit(f, "tx", 350, -60, { k: "TT", v: "T", lo: 0, hi: 100 }, "TT-1"); tt.p.tg = so.id;
 const ft = E.addUnit(f, "tx", 350, 60, { k: "FT", v: "F", lo: 0, hi: 20 }, "FT-1"); ft.p.tg = so.id;
 E.settle(f, 300); return f
}

/* ---------- instrument failures ---------- */
test("frozen: measured value holds while the true level moves; the controller is blind", () => {
 const f = example("level"); E.setFault(T(f, "LT-101"), "frozen", f.t);
 T(f, "Inlet").p.F = 7.5; runS(f, 300);
 const lt = T(f, "LT-101");
 assert.ok(Math.abs(lt.s.v - 50) < 0.5, `held at ~50, got ${lt.s.v}`);
 assert.ok(lt.s.tv > 60, `true level rose, got ${lt.s.tv}`);
});
test("drift: error grows at the set rate", () => {
 const f = example("level"); const lt = T(f, "LT-101"); E.setFault(lt, "drift", f.t, { rate: 2 });
 T(f, "LIC-101").p.mode = "MAN"; runS(f, 120);
 assert.ok(Math.abs(lt.s.v - lt.s.tv - 4) < 0.05, `≈ +4 after 2 min, got ${lt.s.v - lt.s.tv}`);
});
test("noise: seeded, so the same seed replays exactly and another seed differs", () => {
 const go = seed => { const f = example("level"); f.seed = seed; delete f.rng; E.setFault(T(f, "LT-101"), "noise", f.t, { sd: 2 }); const c = E.compile(f); const out = []; for (let i = 0; i < 200; i++) { E.step(f, c, 0.1); out.push(T(f, "LT-101").s.v) } return out };
 const a = go(7), b = go(7), c = go(8);
 assert.deepEqual(a, b); assert.notDeepEqual(a, c);
 const m = a.reduce((x, y) => x + y) / a.length, sd = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length);
 assert.ok(sd > 1 && sd < 3, `σ ≈ 2 % of span, got ${sd}`);
});
test("loss: BAD PV, controller sheds to MAN, alarm raised", () => {
 const f = example("level"); E.setFault(T(f, "LT-101"), "loss", f.t); runS(f, 5);
 assert.equal(T(f, "LT-101").s.bad, true); assert.equal(T(f, "LIC-101").p.mode, "MAN");
 assert.ok(E.alarms(f).some(a => a.m === "LT-101 BAD PV"));
});
test("out of range: pegged high, flagged, alarm says OUT OF RANGE", () => {
 const f = example("level"); E.setFault(T(f, "LT-101"), "oor", f.t, { dir: 1 }); runS(f, 5);
 const lt = T(f, "LT-101"); assert.equal(lt.s.bad, true); assert.ok(lt.s.v > 100);
 assert.ok(E.alarms(f).some(a => a.m === "LT-101 OUT OF RANGE"));
});
test("calibration error: measured = gain × true + offset; loop holds the wrong level", () => {
 const f = example("level"); const lt = T(f, "LT-101"); E.setFault(lt, "cal", f.t, { gain: 1, off: 10 }); runS(f, 1500);
 assert.ok(Math.abs(lt.s.v - lt.s.tv - 10) < 1e-9); assert.ok(Math.abs(lt.s.tv - 40) < 1.5, `true level settles near 40, got ${lt.s.tv}`);
});
test("wrong range: reading scaled by configured/true span", () => {
 const f = example("hx"); const tt = T(f, "TT-101"); T(f, "TIC-101").p.mode = "MAN"; E.setFault(tt, "range", f.t, { hi: 300 }); runS(f, 1);
 assert.ok(Math.abs(tt.s.v - tt.s.tv * 150 / 300) < 1e-9);
});
test("the overfill trip acts on the MEASURED level: a frozen LT-102 defeats it", () => {
 const f = example("trip"); E.setFault(T(f, "LT-102"), "frozen", f.t);
 const lic = T(f, "LIC-101"); lic.p.mode = "MAN"; lic.p.op = 0; runS(f, 900);
 assert.ok(!T(f, "LSHH-102").s.tr, "trip never fires");
 assert.ok(T(f, "TK-101").s.over || T(f, "TK-101").s.V >= E.vmax(T(f, "TK-101")) - 1, "tank overfills");
});

/* ---------- equipment faults ---------- */
test("stuck valve: position stays put whatever the controller asks", () => {
 const f = example("level"); const v = T(f, "LV-101"), p0 = v.s.open; E.setFault(v, "stuck", f.t);
 T(f, "Inlet").p.F = 7.5; runS(f, 400);
 assert.ok(Math.abs(v.s.open - p0) < 1e-9); assert.ok(T(f, "LIC-101").p.op > p0 + 10, "controller winds up");
});
test("passing valve: flow continues when commanded shut", () => {
 const f = example("level"); const v = T(f, "LV-101"); E.setFault(v, "leak", f.t, { leak: 15 });
 const c = T(f, "LIC-101"); c.p.mode = "MAN"; c.p.op = 0; runS(f, 30);
 assert.equal(v.s.open, 0); assert.ok(flowOut(f, "LV-101") > 1, `leak flow, got ${flowOut(f, "LV-101")}`);
});
test("stiction: limit cycle at constant set point on a flow loop (and none without it)", () => {
 const cycles = withFault => {
  const f = example("ratio"); const c = T(f, "FIC-402");
  if (withFault) E.setFault(T(f, "FV-402"), "stiction", f.t, { S: 5, J: 2 });
  const cm = E.compile(f); T(f, "Base A").p.F = 7; E.run(f, cm, 60); let n = 0, last = 0;
  for (let i = 0; i < 9000; i++) { E.step(f, cm, 0.1); const e = c.s.pv - c.s.spP, sg = Math.abs(e) < 0.2 ? 0 : Math.sign(e); if (sg && last && sg !== last) n++; if (sg) last = sg }
  return n
 };
 const a = cycles(true), b = cycles(false);
 assert.ok(a >= 8, `PV keeps crossing SP with stiction, got ${a}`); assert.equal(b, 0, `steady without, got ${b}`);
});
test("pump trip: flow stops and the alarm says TRIPPED", () => {
 const f = coolingLine(); const q0 = flowInto(f, "Out"); E.setFault(T(f, "P-1"), "ptrip", f.t); runS(f, 5);
 assert.ok(q0 > 5); assert.ok(flowInto(f, "Out") < 1e-6); assert.ok(E.alarms(f).some(a => a.m === "P-1 TRIPPED"));
});
test("cavitation: head and flow fall", () => {
 const f = coolingLine(); const q0 = flowInto(f, "Out"); E.setFault(T(f, "P-1"), "cav", f.t, { loss: 0.45 }); runS(f, 20);
 assert.ok(flowInto(f, "Out") < 0.85 * q0, `${flowInto(f, "Out")} vs ${q0}`);
});
test("strainer blockage: fouls far faster than normal", () => {
 const a = coolingLine(), b = coolingLine(); E.setFault(T(a, "FL-1"), "block", a.t, { x: 400 }); runS(a, 300); runS(b, 300);
 assert.ok(T(a, "FL-1").s.k < 0.5 * T(b, "FL-1").s.k, `${T(a, "FL-1").s.k} vs ${T(b, "FL-1").s.k}`);
 assert.ok(flowInto(a, "Out") < flowInto(b, "Out"));
});
test("cooling water failure: outlet runs hot", () => {
 const f = coolingLine(); const t0 = T(f, "TT-1").s.v; E.setFault(T(f, "E-1"), "cwfail", f.t); runS(f, 30);
 assert.ok(T(f, "TT-1").s.v > t0 + 20, `${T(f, "TT-1").s.v} vs ${t0}`);
});
test("exchanger fouling: duty falls over time (outlet cools in MAN)", () => {
 const f = example("hx"); T(f, "TIC-101").p.mode = "MAN"; const t0 = T(f, "TT-101").s.v; E.setFault(T(f, "E-101"), "foul", f.t, { min: 0.3, tau: 300 }); runS(f, 1200);
 assert.ok(T(f, "TT-101").s.v < t0 - 10, `${T(f, "TT-101").s.v} vs ${t0}`);
});
test("repair removes the fault and its captured state", () => {
 const f = example("level"); const v = T(f, "LV-101"); E.setFault(v, "stuck", f.t); runS(f, 10); assert.ok(v.s.fpos !== undefined);
 E.repair(v); assert.equal(v.fault, undefined); assert.equal(v.s.fpos, undefined); runS(f, 10);
});
test("faults only apply to their equipment type", () => {
 const f = example("level"); assert.throws(() => E.setFault(T(f, "LV-101"), "frozen", 0));
 assert.ok(E.faultsFor("tx").length === 7 && E.faultsFor("valve").length === 3);
});
test("a fault waits for its start time", () => {
 const f = example("level"); const lt = T(f, "LT-101"); E.setFault(lt, "loss", f.t + 30); runS(f, 20); assert.equal(lt.s.bad, false); runS(f, 15); assert.equal(lt.s.bad, true);
});
