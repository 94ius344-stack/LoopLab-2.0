/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Fuel inlet of a furnace: the fuel line ends at the burner, the fuel that arrives sets the firing, and the flame is a signal. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { sourcesOf } from "../src/core/materials.js";
import { validate } from "../src/flowsheet/validate.js";

function plant(withFuel = true) {
 const f = E.newSheet("fuel"); f.model = { hyd: "lin", pH: "smooth", dyn: true };
 const oil = E.addUnit(f, "feed", 60, 200, { mode: "F", F: 5, T: 40, cp: 1.95 }, "Oil");
 const h = E.addUnit(f, "furnace", 300, 200, { Qmax: 5000, fuel: withFuel, Ffull: 2, q: 40 }, "H-1"), out = E.addUnit(f, "product", 500, 200, {}, "Out");
 E.addStream(f, oil, "out", h, "in"); const so = E.addStream(f, h, "out", out, "in");
 const r = { f, h, so };
 if (withFuel) {
  const fg = E.addUnit(f, "feed", 60, 350, { mode: "P", P: 3, T: 20, chem: "natgas" }, "Fuel gas");
  r.xv = E.addUnit(f, "valve", 150, 350, { Gmax: 20, open: 100, st: "xv", fail: "FC" }, "XV-1"); r.fv = E.addUnit(f, "valve", 230, 350, { Gmax: 1, open: 50, fail: "FC" }, "FV-1");
  E.addStream(f, fg, "out", r.xv, "in"); E.addStream(f, r.xv, "out", r.fv, "in"); E.addStream(f, r.fv, "out", h, "fuel");
 }
 E.initAll(f); r.c = E.compile(f); return r;
}

test("Fuel off (the default): the furnace fires from its duty setting, as before", () => {
 assert.equal(E.TYPES.furnace.p.fuel, false);
 const p = plant(false); E.run(p.f, p.c, 600);
 assert.equal(p.h.s.q, 40); assert.equal(p.h.s.Q, 2000); assert.equal(p.h.s.out.fl, 100); assert.equal(p.h.s.fuel, undefined);
});

test("the fuel line ends at the burner: firing = fuel flow / fuel at full firing, capped at 100 %", () => {
 const p = plant(); E.run(p.f, p.c, 600);
 const F = p.h.s.fuel; assert.ok(F > 0.5 && F < 2, `fuel ${F}`);
 assert.ok(Math.abs(p.h.s.q - F / 2 * 100) < 1e-6); assert.ok(Math.abs(p.h.s.Q - 5000 * F / 2) < 1e-3);
 p.fv.p.open = 100; E.run(p.f, p.c, 300); assert.ok(p.h.s.fuel > 2); assert.equal(p.h.s.q, 100);
 assert.deepEqual(E.repairs(p.f), []);
});

test("closing the fuel shut-off valve puts the flame out of fuel: no firing, the flame signal stays (pilot)", () => {
 const p = plant(); E.run(p.f, p.c, 300); p.xv.p.open = 0; E.run(p.f, p.c, 60);
 assert.equal(p.h.s.fuel, 0); assert.equal(p.h.s.Q, 0); assert.equal(p.h.s.out.fl, 100);
});

test("flame lost with fuel still flowing: FUEL WITHOUT FLAME alarm and the flame signal goes to 0", () => {
 const p = plant(); E.run(p.f, p.c, 300); E.setFault(p.h, "flame", p.f.t); E.run(p.f, p.c, 5);
 assert.equal(p.h.s.out.fl, 0); assert.equal(p.h.s.Q, 0); assert.ok(p.h.s.fuel > 0.5);
 assert.ok(E.alarms(p.f).some(a => a.m === "H-1 FUEL WITHOUT FLAME" && a.sev === 2));
});

test("a trip on the furnace closes its burner valve: no fuel flows", () => {
 const p = plant(), f = p.f, t = E.addUnit(f, "logic", 300, 100, { fn: "NOT" }, "UZ-1"); E.addSignal(f, t, "out", p.h, "ts"); p.c = E.compile(f);
 E.run(f, p.c, 60); assert.equal(p.h.s.trip, true); assert.equal(p.h.s.fuel, 0);
});

test("the fuel does not count as part of the process stream, and the furnace is not reported open", () => {
 const p = plant(); assert.deepEqual(sourcesOf(p.f, p.so.id).map(u => u.tag), ["Oil"]);
 assert.ok(!validate(p.f, p.c).some(i => i.id === p.h.id && i.l === "err"));
});

test("Fuel on without a fuel line: it cannot fire, and the check says so", () => {
 const p = plant(false); p.h.p.fuel = true; p.c = E.compile(p.f); E.run(p.f, p.c, 300);
 assert.equal(p.h.s.q, 0); assert.equal(p.h.s.Q, 0);
 assert.ok(validate(p.f, p.c).some(i => i.id === p.h.id && /cannot fire/.test(i.m)));
});

test("Fuel off with a fuel line: the line is closed, the duty setting fires it, and the check says so", () => {
 const p = plant(); p.h.p.fuel = false; p.c = E.compile(p.f); E.run(p.f, p.c, 300);
 assert.equal(p.h.s.fuel, undefined); assert.equal(p.h.s.q, 40);
 assert.equal(p.f.streams.find(s => s.b[0] === p.h.id && s.b[1] === "fuel").s.F, 0);
 assert.ok(validate(p.f, p.c).some(i => i.id === p.h.id && /Fuel is off/.test(i.m)));
});
