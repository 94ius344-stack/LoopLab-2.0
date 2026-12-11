/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* CDU-101 crude charge (scenarios/hazop-examples.js): each cause of "no flow" ends where the HAZOP says it should. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { HAZOP_SCN } from "../src/scenarios/hazop-examples.js";

const S = HAZOP_SCN[0];
const v = (f, tag) => E.byTag(f, tag).s;
function after(label, secs) {
 const f = S.build(); E.initAll(f); const c = E.compile(f); E.run(f, c, 900);
 if (label) S.lesson.exps.find(x => x.l === label).f(f);
 E.run(f, c, secs); assert.deepEqual(E.repairs(f), [], "no value needed a repair"); return f;
}

test("normal operation: 5 L/s, coil outlet at 350 °C, steady tank, spare pump off, no trip", () => {
 const f = after(null, 2700);
 assert.ok(Math.abs(v(f, "FT-101").v - 5) < 0.05);
 assert.ok(Math.abs(v(f, "TT-102").v - 350) < 3);
 assert.ok(Math.abs(v(f, "LT-101").v - 69.2) < 1);
 assert.equal(!!v(f, "P-101B").run, false); assert.equal(!!v(f, "FSLL-101").tr, false);
});

test("P-101A trips: PSL-101 starts P-101B, the flow returns and the fuel stays on", () => {
 const f = after("P-101A trips", 600);
 assert.equal(v(f, "P-101B").run, true); assert.equal(!!v(f, "FSLL-101").tr, false);
 assert.ok(Math.abs(v(f, "FT-101").v - 5) < 0.1); assert.ok(Math.abs(v(f, "TT-102").v - 350) < 5);
});

test("FV-101 fails closed: no flow, FSLL-101 closes XV-102 on the fuel line and stays latched", () => {
 const f = after("FV-101 fails closed", 300);
 assert.ok(v(f, "FT-101").v < 0.1); assert.equal(v(f, "FSLL-101").tr, true);
 assert.equal(v(f, "XV-102").trip, true); assert.ok(v(f, "XV-102").open < 1); assert.equal(v(f, "H-101").fuel, 0); assert.equal(v(f, "H-101").Q, 0);
 assert.equal(!!v(f, "P-101B").run, false, "pressure rises, so the spare pump does not start");
});

test("strainer blocks: the spare pump starts but cannot help (common cause); the low-flow alarm is the warning", () => {
 const f = after("Strainer blocks", 600);
 assert.equal(v(f, "P-101B").run, true);
 const F = v(f, "FT-101").v; assert.ok(F < 3 && F > 2, `flow ${F}`);
});

test("crude supply lost: the tank runs dry, then the fuel is cut", () => {
 const f = after("Crude supply lost", 1800);
 assert.ok(v(f, "LT-101").v < 10); assert.equal(v(f, "FSLL-101").tr, true);
});

test("P-101A trips: the changeover takes seconds and can be watched; the dip stays above the fuel trip", () => {
 const f = S.build(); E.initAll(f); const c = E.compile(f); E.run(f, c, 900);
 S.lesson.exps.find(x => x.l === "P-101A trips").f(f);
 E.run(f, c, 3);
 assert.ok(v(f, "FT-101").v < 4.5 && v(f, "PT-101").v < 2, "flow and pressure fall first");
 assert.ok((v(f, "P-101B").spd || 0) < 50, "P-101B is not yet at speed");
 let low = 9; for (let i = 0; i < 300; i++) { E.run(f, c, 0.1); low = Math.min(low, v(f, "FT-101").v) }
 assert.ok(low < 3, `a real dip, lowest ${low}`); assert.equal(!!v(f, "FSLL-101").tr, false);
 assert.ok(v(f, "P-101B").spd > 99 && v(f, "FT-101").v > 4, "P-101B at full speed, flow back");
});

test("burner flame lost: the burner logic closes XV-102, so no fuel enters without a flame", () => {
 const f = after("Burner flame lost", 60);
 assert.equal(v(f, "XV-102").trip, true); assert.equal(v(f, "H-101").fuel, 0);
 assert.ok(!E.alarms(f).some(a => /FUEL WITHOUT FLAME/.test(a.m))); assert.ok(E.alarms(f).some(a => a.m === "H-101 FLAME OUT"));
});
