/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Cooling tower (equipment/ctower.js): psychrometrics against table values, the fill's energy balance, salts that
   concentrate by evaporation, the fan and the power utility, transmitters and saving. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { fill, hSat, wFrom, wsat, tSat } from "../src/physics/psychrometrics.js";
import { sanitize, exportText } from "../src/storage/import-export.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} ± ${tol}`);
const P = { Twb: 21, Tdb: 30, c: 1.3, n: 0.6 };

test("moist air: saturation humidity and enthalpy, humidity from wet bulb (ASHRAE tables, 1.01325 bar)", () => {
 near(wsat(25), 0.02016, 0.0003, "W_s at 25 °C"); near(wsat(40), 0.04912, 0.0006, "W_s at 40 °C");
 near(hSat(25), 76.5, 0.8, "h_s at 25 °C, kJ/kg dry air"); near(wFrom(30, 21), 0.0118, 0.0004, "W at 30 °C dry bulb, 21 °C wet bulb");
 near(wFrom(25, 25), wsat(25), 1e-9, "wet bulb = dry bulb: saturated"); near(tSat(hSat(33)), 33, 1e-9, "inverse");
});
test("fill: energy balance, never below the wet bulb, more air cools more", () => {
 let last = 1e9;
 for (const G of [1.5, 7.5, 15, 40]) {
  const r = fill(P, 10, 40, G); near(10 * 4.18 * 40, (10 - r.E) * 4.18 * r.Tout + r.Q, 1e-6, "water heat in = out + to the air");
  assert.ok(r.Tout > 21 && r.Tout < last, `G ${G}: ${r.Tout}`); last = r.Tout; assert.ok(r.E > 0 && r.E < 0.04 * 10, "evaporates a few % at most");
 }
 const r = fill(P, 10, 40, 15); const perK = r.E / 10 * 100 / (40 - r.Tout); assert.ok(perK > 0.12 && perK < 0.2, `evaporation ${perK.toFixed(3)} % per K of range (rule of thumb 0.15–0.18)`);
 assert.equal(fill(P, 10, 20, 15).Q, 0, "water colder than the wet bulb is not cooled by this model");
});

function rig(p = {}) {
 const f = E.newSheet("t"); f.model = { hyd: "sqrt", pH: "strong", dyn: true, boil: true };
 const hot = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 10, T: 40, comp: "nacl:0.01" }), ct = E.addUnit(f, "ctower", 0, 0, p), v = E.addUnit(f, "valve", 0, 0, { Gmax: 100, open: 70 }), q = E.addUnit(f, "product", 0, 0);
 E.addStream(f, hot, "out", ct, "in"); E.addStream(f, ct, "out", v, "in"); E.addStream(f, v, "out", q, "in"); const c = E.compile(f); E.initAll(f); return { f, c, ct, v, q }
}
test("basin: the cold water leaves at the fill outlet temperature, the salt concentrates by evaporation", () => {
 const a = rig(); E.run(a.f, a.c, 6000, 0.1); const s = a.ct.s, Fo = a.c.segs.find(g => g.a.u === a.ct).F;
 assert.ok(s.lvl > 5 && s.lvl < 95, `basin level ${s.lvl} %`); near(s.T, s.Tw, 0.02, "basin = fill outlet at steady state"); near(Fo, 10 - s.E - 10 * 0.0002, 2e-3, "water: out = in − evaporation − drift");
 near(s.cq.nacl, 0.01 * 10 / (10 - s.E), 2e-6, "salt: c = c_in·L/(L − E)"); assert.ok(s.cq.nacl > 0.0102, "more concentrated than the feed");
 near(s.approach, s.T - 21, 1e-12, "approach"); assert.ok(s.range > 10, `range ${s.range}`);
});
test("fan: slower fan, warmer water; without power only natural draft", () => {
 const a = rig({ fan: 100 }), b = rig({ fan: 30 }); E.run(a.f, a.c, 4000, 0.1); E.run(b.f, b.c, 4000, 0.1); assert.ok(b.ct.s.T > a.ct.s.T + 1, `${a.ct.s.T} < ${b.ct.s.T}`);
 a.f.s = a.f.s || {}; a.f.s.util = { power: false }; E.run(a.f, a.c, 1, 0.1); assert.equal(a.ct.s.fanp, 0); near(a.ct.s.G, 15 * 0.1, 1e-12, "natural draft 10 %");
});
test("transmitters read the basin; the tower is saved and reopened", () => {
 const a = rig(), lt = E.addUnit(a.f, "tx", 0, 0, { k: "LT", v: "L", tg: a.ct.id }), tt = E.addUnit(a.f, "tx", 0, 0, { k: "TT", v: "T", tg: a.ct.id, lo: 0, hi: 100 }); const c = E.compile(a.f); E.run(a.f, c, 50, 0.1);
 near(lt.s.tv, a.ct.s.lvl, 0.05, "level (read at the start of the step)"); near(tt.s.tv, a.ct.s.T, 0.05, "temperature");
 const g = sanitize(JSON.parse(exportText(a.f))).f.units.find(u => u.type === "ctower").p; assert.equal(g.Twb, 21); assert.equal(g.c, 1.3);
});
