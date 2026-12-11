/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Strong acid and base carried as concentrations: neutralisation wherever they meet, its heat, the pH that follows from the
   composition, mixing of liquids with different heat capacity, and the solubility note. References are hand calculations:
     neutralisation heat  −55.815 kJ/mol (CODATA key values, infinite dilution), 1 kg/L, cp 4.18 kJ/(kg K)
     pH                   −log10 of the excess acid, or 14 + log10 of the excess base (strong electrolytes, 25 °C)
   Tolerances: exact balances 1e-9; dynamic plants after they settle, as stated at each test. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { SUBSTANCES, SOURCES, baseOf, molality, oversat, atomsOf, feedPH } from "../src/core/substances.js";
import { INSTANT, neutralise, atomError } from "../src/core/reactions.js";
import { pHOf } from "../src/core/constants.js";
import { feedNotes } from "../src/flowsheet/chem-check.js";
import { CHEMICALS } from "../src/core/chemicals.js";

const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ""} got ${a}, expected ${b} ± ${t}`);
const NEU = 55.815, CP = 4.18;
const sheet = (dyn = true) => { const f = E.newSheet("ab"); f.model = { hyd: "sqrt", pH: "strong", ...(dyn ? { dyn: true } : {}) }; return f };
/* two fixed-flow feeds into a mixer, out through a valve to a product */
function mixer(a, b, dyn) {
 const f = sheet(dyn), A = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, ...a }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, ...b }), m = E.addUnit(f, "mixer", 0, 0), v = E.addUnit(f, "valve", 0, 0, { Gmax: 40, open: 100 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", m, "in1"); E.addStream(f, B, "out", m, "in2"); const s = E.addStream(f, m, "out", v, "in"); E.addStream(f, v, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 120); return { f, m, s }
}

test("the instant reactions balance atom by atom and name their source", () => {
 for (const [id, R] of Object.entries(INSTANT)) { for (const [e, v] of Object.entries(atomError(R))) near(v, 0, 1e-12, `${id} ${e}`); assert.ok(SOURCES[R.src], id); if (R.src === "codata") near(R.dH / R.nu.h2o, -NEU, 1e-9, `${id} heat per mol of water`) }   // strong acid + strong base; the weak ones: equilibrium.test.js
 near(-285.830 - -230.015, -NEU, 1e-9, "CODATA: ΔfH(H2O,l) − ΔfH(OH−,aq)");
 assert.equal(SUBSTANCES.hcl.ab, -1); assert.equal(SUBSTANCES.h2so4.ab, -2); assert.equal(SUBSTANCES.naoh.ab, 1);
 assert.deepEqual(atomsOf(SUBSTANCES.h2so4.f), { H: 2, S: 1, O: 4 })
});
test("neutralise: complete, never negative, heat per litre from the amount that reacted", () => {
 const c = { hcl: 0.3, naoh: 0.5, nacl: 0 }, q = neutralise(c);
 near(c.hcl, 0, 1e-15); near(c.naoh, 0.2, 1e-12); near(c.nacl, 0.3, 1e-12); near(q, 0.3 * NEU, 1e-9);
 const d = { h2so4: 0.2, naoh: 0.3 }, r = neutralise(d); near(d.naoh, 0, 1e-15); near(d.h2so4, 0.05, 1e-12); near(d.so4, 0.15, 1e-12); near(r, 0.3 * NEU, 1e-9, "heat follows the water formed");
 const e = { nacl: 1 }; assert.equal(neutralise(e), 0); assert.deepEqual(e, { nacl: 1 })
});
test("excess base of a composition, and molality for the solubility note", () => {
 assert.equal(baseOf({ nacl: 1 }), undefined); near(baseOf({ naoh: 0.1, hcl: 0.04 }), 0.06, 1e-15); near(baseOf({ h2so4: 0.05 }), -0.1, 1e-15);
 near(molality("nacl", 1), 1 / (1 - 0.05844), 1e-9);
 assert.deepEqual(oversat({ nacl: 4 }), []); assert.deepEqual(oversat({ nacl: 5 }), ["nacl"], "5 mol/L is 7.1 mol/kg water, above 6.15 mol/kg");
 assert.deepEqual(oversat({ etoh: 9 }), [], "substances without a sourced solubility are not judged")
});

test("mixer: 1 mol/L HCl and 1 mol/L NaOH, 1 L/s each, give 0.5 mol/L NaCl, pH 7 and 6.7 K of heat", () => {
 for (const dyn of [true, false]) {
  const { m, s } = mixer({ F: 1, comp: "hcl:1" }, { F: 1, comp: "naoh:1" }, dyn);
  near(m.s.cq.hcl, 0, 1e-12); near(m.s.cq.naoh, 0, 1e-12); near(m.s.cq.nacl, 0.5, 1e-9);
  near(m.s.T, 20 + 0.5 * NEU / CP, 1e-6, `${dyn} temperature`); near(pHOf(m.s.c), 7, 1e-6, `${dyn} pH`);
  near(s.s.T, m.s.T, 0.01, "the line carries the warm liquid on")
 }
});
test("mixer with excess acid: what is left sets the pH, only what reacted gives heat", () => {
 const { m } = mixer({ F: 1, comp: "hcl:1" }, { F: 0.5, comp: "naoh:1" });
 near(m.s.cq.hcl, 0.5 / 1.5, 1e-9); near(m.s.cq.naoh, 0, 1e-12); near(m.s.cq.nacl, 0.5 / 1.5, 1e-9);
 near(pHOf(m.s.c), -Math.log10(0.5 / 1.5), 1e-6); near(m.s.T, 20 + (0.5 / 1.5) * NEU / CP, 1e-6)
});
test("a feed with acid or base takes its pH from the composition, whatever pH was typed", () => {
 const { m } = mixer({ F: 1, comp: "hcl:0.01", pH: 7 }, { F: 1, pH: 7 });
 near(pHOf(m.s.c), -Math.log10(0.005), 1e-6, "0.01 mol/L HCl diluted 1:1");
 const n = mixer({ F: 1, comp: "naoh:0.1", pH: 7, str: 50 }, { F: 1, pH: 7 }).m; near(pHOf(n.s.c), 14 + Math.log10(0.025), 1e-6, "strength 50 % then 1:1")
});
test("liquids of different heat capacity mix by heat, not by volume", () => {
 const { m } = mixer({ F: 1, cp: 4.18, T: 20 }, { F: 1, cp: 2, T: 80 }, false);
 near(m.s.T, (4.18 * 20 + 2 * 80) / 6.18, 1e-9); near(m.s.cp, 3.09, 1e-9);
 const same = mixer({ F: 1, T: 20 }, { F: 3, T: 60 }, false).m; near(same.s.T, 50, 1e-9, "one heat capacity: by volume, as before")
});

test("tank: caustic in the tank is titrated by an acid feed; sodium and chloride are kept, the heat appears in the tank", () => {
 const f = sheet(), A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, comp: "hcl:1" }), t = E.addUnit(f, "tank", 0, 0, { area: 1, height: 2, L0: 50, comp0: "naoh:0.5", T0: 20 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", t, "in1"); E.initAll(f); const c = E.compile(f);
 near(pHOf(t.s.c), 14 + Math.log10(0.5), 1e-6, "the start composition sets the start pH");
 const V0 = t.s.V; E.run(f, c, 600);                     // 300 mol HCl into 500 mol NaOH; no outflow
 const V = t.s.V, cq = t.s.cq, Na = (cq.naoh + cq.nacl) * V, Cl = (cq.hcl + cq.nacl) * V;
 near(V, V0 + 300, 1e-6); near(Na, 500, 1e-6, "sodium"); near(Cl, 300, 0.2, "chloride (what is still in the feed pipe is missing)");
 near(cq.hcl, 0, 1e-9, "acid is used up while base is left"); near(pHOf(t.s.c), 14 + Math.log10(cq.naoh), 1e-3, "pH and NaOH agree");
 near(t.s.T, 20 + cq.nacl * NEU / CP, 0.02, "all the heat of neutralisation stays in the closed tank");
 E.run(f, c, 600); assert.ok(t.s.cq.hcl > 0.01 && t.s.cq.naoh < 1e-9 && pHOf(t.s.c) < 2, "past the end point: acid, low pH")
});
test("reactor without a reaction: acid and base still neutralise, and the heat is reported as reaction heat", () => {
 const f = sheet(), A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, comp: "hcl:1" }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, comp: "naoh:1" });
 const R = E.addUnit(f, "cstr", 0, 0, { tmix: 1 }), q = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: 1 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", R, "in1"); E.addStream(f, B, "out", R, "in2"); E.addStream(f, R, "out1", q, "in"); E.addStream(f, q, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 4000);
 near(R.s.cq.hcl, 0, 1e-6); near(R.s.cq.naoh, 0, 1e-6); near(R.s.cq.nacl, 0.5, 1e-3); near(R.s.Qr, 0.5 * NEU, 0.5, "kW: 0.5 mol/s reacting");
 near(R.s.T, 20 + 0.5 * NEU / CP, 0.1, "insulated reactor, no jacket water: outlet as warm as the heat says")
});
test("solubility note: a tank above the solubility of salt says so; below it does not", () => {
 const f = sheet(), t = E.addUnit(f, "tank", 0, 0, { L0: 50, comp0: "nacl:5" }); E.initAll(f); const c = E.compile(f); E.run(f, c, 1); assert.deepEqual(oversat(t.s.cq), ["nacl"]);
 const g = sheet(), u = E.addUnit(g, "tank", 0, 0, { L0: 50, comp0: "nacl:3" }); E.initAll(g); E.run(g, E.compile(g), 1); assert.deepEqual(oversat(u.s.cq), [], "and the tank keeps the salt it started with");
 assert.match(feedNotes({ nacl: 5.5 }, false)[0], /above its solubility/); assert.match(feedNotes({ hcl: 0.1, naoh: 0.1 }, false)[0], /neutralise each other/); assert.equal(feedNotes({ hcl: 0.1 }, false).length, 0)
});
test("the ready dilute acids carry their acid as a concentration, and their library pH matches it", () => {
 for (const k of ["hcls", "h2so4s", "naohs"]) { const c = CHEMICALS[k], u = { p: { comp: c.comp, pH: 7 } }; near(feedPH(u), c.pH, 0.01, k) }
});
test("sheets without acid or base are untouched: a salt mixer has no heat and no pH change", () => {
 const { m } = mixer({ F: 1, comp: "nacl:1", pH: 7 }, { F: 1, pH: 7 }); near(m.s.T, 20, 1e-12); near(pHOf(m.s.c), 7, 1e-9); near(m.s.cq.nacl, 0.5, 1e-12)
});
