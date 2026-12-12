/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Standby pumps: the spare starts when the duty pump stops and returns to standby when the duty pump runs again,
   whatever start logic is used. A wider study (272 cases: 9 designs x 8 operator sequences x 2 models x with and
   without "Standby for") was run while building this; these tests keep its main results. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { initAll } from "../src/core/model.js";
import { ALL_SCN } from "../src/scenarios/catalog.js";
import { assignmentById, assignmentSheet } from "../src/scenarios/assignments.js";

const { addUnit, addSignal, byTag, compile, step, setFault, repair } = E, DT = 0.1;
const state = u => u.s.trip ? "TRIP" : !u.p.on ? "STOP" : u.s.run === false ? "STBY" : (u.s.spd ?? 100) > 1 ? "RUN" : "start";
const go = (f, c, s) => { for (let i = 0; i < s / DT; i++) step(f, c, DT) };
const plant = () => { const f = assignmentSheet(assignmentById("a-standby")); return { f, A: byTag(f, "P-101A"), B: byTag(f, "P-101B") } };
const flowIlk = (f, latch) => { const t = addUnit(f, "tx", 0, 0, { k: "FT", v: "F", tg: f.streams.find(s => s.b[0] === byTag(f, "Boiler house").id).id, lo: 0, hi: 10 }, "FT-9"), i = addUnit(f, "trip", 0, 0, { dir: "<", lim: 3.5, role: "ilk", latch }, "FSL-9"); addSignal(f, t, "out", i, "in"); return i };
const ready = x => { initAll(x.f); const c = compile(x.f); go(x.f, c, 60); return c };

test("CDU-101: P-101B starts when P-101A stops and returns to standby when P-101A runs again", () => {
 for (const how of ["stop", "trip"]) {
  const f = ALL_SCN.find(s => s.id === "cdu").build(), A = byTag(f, "P-101A"), B = byTag(f, "P-101B"), x = { f }, c = ready(x);
  assert.equal(state(B), "STBY");
  if (how === "stop") A.p.on = false; else setFault(A, "ptrip", f.t); go(f, c, 60); assert.equal(state(B), "RUN", `${how}: B takes over`);
  if (how === "stop") A.p.on = true; else repair(A); go(f, c, 5); assert.equal(state(B), "RUN", `${how}: B keeps running while A runs up`);
  go(f, c, 30); assert.equal(state(A), "RUN"); assert.equal(state(B), "STBY", `${how}: only A runs`);
  assert.ok(byTag(f, "FT-101").s.v > 4, "the flow stays up");
 }
});

test("a latched start the user built: B returns to standby when the pump beside it runs again (found by layout)", () => {
 const x = plant(), i = flowIlk(x.f, true); addSignal(x.f, i, "out", x.B, "run"); x.B.p.on = true; const c = ready(x);
 x.A.p.on = false; go(x.f, c, 60); assert.equal(state(x.B), "RUN");
 x.A.p.on = true; go(x.f, c, 60); assert.equal(state(x.A), "RUN"); assert.equal(state(x.B), "STBY");
 x.A.p.on = false; go(x.f, c, 60); assert.equal(state(x.B), "RUN", "the start is armed again");
});

test("found by layout, the spare does not start by itself: a design without start logic still fails", () => {
 const x = plant(); x.B.p.on = true; const c = ready(x);
 x.A.p.on = false; go(x.f, c, 60); assert.equal(state(x.B), "RUN", "no run input: an available pump simply runs");
 const y = plant(), i = flowIlk(y.f, true); i.p.lim = -1; addSignal(y.f, i, "out", y.B, "run"); y.B.p.on = true; const d = ready(y);
 y.A.p.on = false; go(y.f, d, 60); assert.equal(state(y.B), "STBY", "a start limit that is never reached starts nothing");
});

test("Standby for: starts while the duty pump is down, no wiring needed; also releases a LATCH block", () => {
 const x = plant(); x.B.p.on = true; x.B.p.duty = x.A.id; const c = ready(x);
 assert.equal(state(x.B), "STBY");
 setFault(x.A, "ptrip", x.f.t); go(x.f, c, 30); assert.equal(state(x.B), "RUN");
 repair(x.A); go(x.f, c, 30); assert.equal(state(x.B), "STBY");
 const y = plant(), i = flowIlk(y.f, false), l = addUnit(y.f, "logic", 0, 0, { fn: "LATCH" }, "UZ-9"); addSignal(y.f, i, "out", l, "a"); addSignal(y.f, l, "out", y.B, "run"); y.B.p.on = true; y.B.p.duty = y.A.id; const d = ready(y);
 y.A.p.on = false; go(y.f, d, 60); assert.equal(state(y.B), "RUN"); y.A.p.on = true; go(y.f, d, 60); assert.equal(state(y.B), "STBY"); assert.equal(!!l.s.q, false);
});

test("Stop on the spare re-arms a latched interlock, never a safety trip", () => {
 const x = plant(), i = flowIlk(x.f, true); addSignal(x.f, i, "out", x.B, "run"); x.B.p.on = true; const c = ready(x);
 i.s.tr = true; go(x.f, c, 5); assert.equal(state(x.B), "RUN", "latched on");
 x.B.p.on = false; go(x.f, c, 2); assert.equal(!!i.s.tr, false, "Stop released it"); x.B.p.on = true; go(x.f, c, 5); assert.equal(state(x.B), "STBY");
 const y = plant(), s = flowIlk(y.f, true); s.p.role = ""; addSignal(y.f, s, "out", y.B, "run"); y.B.p.on = true; const d = ready(y);
 s.s.tr = true; go(y.f, d, 2); y.B.p.on = false; go(y.f, d, 2); assert.equal(s.s.tr, true, "a safety trip keeps its latch");
});

test("trip reset input: a press releases a cleared latch once; a held signal does not keep releasing it", () => {
 const x = plant(), i = flowIlk(x.f, true), e = addUnit(x.f, "esd", 0, 0, { on: false }, "HS-9"); addSignal(x.f, e, "out", i, "rst"); const c = ready(x);
 i.s.tr = true; go(x.f, c, 1); assert.equal(i.s.tr, true);
 e.p.on = true; go(x.f, c, 1); assert.equal(i.s.tr, false, "released on the rising edge");
 i.s.tr = true; go(x.f, c, 2); assert.equal(i.s.tr, true, "held high: no second release");
});
