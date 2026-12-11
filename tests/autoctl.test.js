import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { validate } from "../src/flowsheet/validate.js";
import { extCtl } from "../src/core/autoctl.js";
import { crudeCharge } from "../src/scenarios/hazop-examples.js";

function line(type, p, dyn = true, T = 40) {
 const f = E.newSheet("a"); f.model = { hyd: "lin", pH: "smooth", dyn };
 const s = E.addUnit(f, "feed", 60, 200, { mode: "F", F: 2, T, cp: 4.18 }, "In");
 const u = E.addUnit(f, type, 300, 200, p, "E-1"), o = E.addUnit(f, "product", 500, 200, {}, "Out");
 E.addStream(f, s, "out", u, "in"); const so = E.addStream(f, u, "out", o, "in"); E.initAll(f); return { f, u, so, s, c: E.compile(f) };
}

test("heater holds its outlet temperature", () => {
 for (const dyn of [true, false]) { const p = line("heater", { Qmax: 500, ctl: "T", Tsp: 80 }, dyn); E.run(p.f, p.c, 900); assert.ok(Math.abs(p.so.s.T - 80) < 0.5, `dyn ${dyn} T ${p.so.s.T}`); assert.ok(Math.abs(p.u.s.q - 2 * 4.18 * 40 / 500 * 100) < 1, `q ${p.u.s.q}`) }
});

test("cooler holds its outlet temperature, also after the inlet warms up", () => {
 for (const dyn of [true, false]) {
  const p = line("cooler", { Tcw: 25, eff: 0.8, ctl: "T", Tsp: 45 }, dyn, 80); E.run(p.f, p.c, 600); assert.ok(Math.abs(p.so.s.T - 45) < 0.5, `dyn ${dyn} T ${p.so.s.T}`);
  p.s.p.T = 90; E.run(p.f, p.c, 600); assert.ok(Math.abs(p.so.s.T - 45) < 0.5, `T ${p.so.s.T}`);
 }
});

test("heated tank holds its temperature, filled batch and with flow through", () => {
 const f = E.newSheet("t"); f.model = { hyd: "lin", pH: "smooth", dyn: true };
 const tk = E.addUnit(f, "tank", 300, 200, { heater: true, Qmax: 300, ctl: "T", Tsp: 60, T0: 20 }, "TK-1"); E.initAll(f); let c = E.compile(f);
 E.run(f, c, 3000); assert.ok(Math.abs(tk.s.T - 60) < 0.5, `batch T ${tk.s.T}`);
 const s = E.addUnit(f, "feed", 100, 100, { mode: "F", F: 0.5, T: 20 }, "In"), o = E.addUnit(f, "product", 500, 300, {}, "Out");
 E.addStream(f, s, "out", tk, "in1"); E.addStream(f, tk, "out1", o, "in"); c = E.compile(f); E.run(f, c, 3000);
 assert.ok(Math.abs(tk.s.T - 60) < 0.5, `flow T ${tk.s.T}`);
});

test("a controller wired to the duty locks the built-in control: the controller has the duty", () => {
 const p = line("heater", { Qmax: 500, ctl: "T", Tsp: 80 }); const h = E.addUnit(p.f, "hic", 300, 80, { op: 30 }, "HIC-1");
 E.addSignal(p.f, h, "out", p.u, "q"); p.c = E.compile(p.f); E.run(p.f, p.c, 300);
 assert.equal(p.u.s.ext, "HIC-1"); assert.equal(p.u.s.dem, undefined); assert.ok(Math.abs(p.u.s.q - 30) < 1e-6);
 assert.ok(validate(p.f, p.c).some(i => i.id === p.u.id && /HIC-1 controls it/.test(i.m)));
});

test("CDU-101: TIC-102 on the fuel valve is the furnace's controller", () => {
 const f = crudeCharge(); const h = f.units.find(u => u.tag === "H-101"); assert.equal(extCtl(f, h), "TIC-102");
});

test("Duty mode is the default and unchanged", () => {
 for (const t of ["heater", "cooler", "tank", "furnace"]) assert.equal(E.TYPES[t].p.ctl, "q");
 const p = line("heater", { Qmax: 500, q: 25 }); E.run(p.f, p.c, 60); assert.equal(p.u.s.q, 25);
});
