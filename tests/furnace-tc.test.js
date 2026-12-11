import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { validate } from "../src/flowsheet/validate.js";
import { ports as portsOf } from "../src/flowsheet/geometry.js";

function plant(o = {}) {
 const f = E.newSheet("tc"); f.model = { hyd: "lin", pH: "smooth", dyn: o.dyn !== false };
 const oil = E.addUnit(f, "feed", 60, 200, { mode: "F", F: 5, T: 40, cp: 1.95 }, "Oil");
 const h = E.addUnit(f, "furnace", 300, 200, { Qmax: 5000, ctl: "T", Tsp: 300, fuel: !!o.fuel, Ffull: 2 }, "H-1"), out = E.addUnit(f, "product", 500, 200, {}, "Out");
 E.addStream(f, oil, "out", h, "in"); const so = E.addStream(f, h, "out", out, "in");
 if (o.fuel) { const fg = E.addUnit(f, "feed", 60, 350, { mode: "P", P: 3, T: 20, chem: "natgas" }, "FG"); E.addStream(f, fg, "out", h, "fuel") }
 E.initAll(f); return { f, h, so, oil, c: E.compile(f) };
}
const T = p => p.so.s.T;

test("outlet temperature control without fuel: reaches the set point; power = the duty that heat needs", () => {
 for (const dyn of [true, false]) {
  const p = plant({ dyn }); E.run(p.f, p.c, 900);
  assert.ok(Math.abs(T(p) - 300) < 0.5, `dyn ${dyn}: T ${T(p)}`);
  assert.ok(Math.abs(p.h.s.q - 5 * 1.95 * 260 / 5000 * 100) < 1, `q ${p.h.s.q}`);
 }
});

test("a new set point and a change of feed are followed", () => {
 const p = plant(); E.run(p.f, p.c, 600); p.h.p.Tsp = 250; E.run(p.f, p.c, 600); assert.ok(Math.abs(T(p) - 250) < 0.5, `T ${T(p)}`);
 p.oil.p.T = 80; E.run(p.f, p.c, 600); assert.ok(Math.abs(T(p) - 250) < 0.5, `T ${T(p)}`);
});

test("set point beyond the furnace: 100 % without wind-up, back on the set point soon after it is lowered", () => {
 const p = plant(); p.h.p.Tsp = 590; E.run(p.f, p.c, 900); assert.equal(p.h.s.q, 100); assert.ok(T(p) < 590);
 p.h.p.Tsp = 300; E.run(p.f, p.c, 400); assert.ok(Math.abs(T(p) - 300) < 1, `T ${T(p)}`);
});

test("with Fuel on the burner takes only the fuel the control asks for", () => {
 const p = plant({ fuel: true }); E.run(p.f, p.c, 900);
 assert.ok(Math.abs(T(p) - 300) < 0.5, `T ${T(p)}`);
 assert.ok(Math.abs(p.h.s.fuel - p.h.s.q / 100 * 2) < 0.01, `fuel ${p.h.s.fuel} q ${p.h.s.q}`);
});

test("no set point: it fires at its duty setting and the check asks for one; the duty port is hidden", () => {
 const p = plant(); p.h.p.Tsp = null; p.h.p.q = 40; E.run(p.f, p.c, 300); assert.equal(p.h.s.q, 40);
 assert.ok(validate(p.f, p.c).some(i => i.id === p.h.id && /set point/.test(i.m)));
 assert.ok(!portsOf(p.h).some(q => q.n === "q"));
 p.h.p.ctl = "q"; assert.ok(portsOf(p.h).some(q => q.n === "q"));
});

test("a trip stops the firing and holds the control", () => {
 const p = plant(); E.run(p.f, p.c, 600); const I = p.h.s.I; p.h.s.trip = true; p.h.p.ts = 1;
 const t = E.addUnit(p.f, "logic", 300, 100, { fn: "NOT" }, "UZ"); E.addSignal(p.f, t, "out", p.h, "ts"); p.c = E.compile(p.f);
 E.run(p.f, p.c, 120); assert.equal(p.h.s.q, 0); assert.ok(Math.abs(p.h.s.I - I) < 1e-9);
});
