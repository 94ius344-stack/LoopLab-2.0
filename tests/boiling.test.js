/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Boiling and coking model (fs.model.boil): water boils in heaters, oil cokes in furnaces, an overheated coil fails.
   Without the flag everything runs as before (the fingerprint and the v1 baseline tests cover that). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { boilAt, latent, flash } from "../src/physics/water.js";
import { crudeCharge } from "../src/scenarios/hazop-examples.js";
import { doJob, jobsFor } from "../src/scenarios/maintenance.js";
import { conditions } from "../src/safety/alarm-system.js";

const near = (a, b, tol, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} is not ${b} ± ${tol}`);
const BOIL = { hyd: "sqrt", pH: "strong", dyn: true, boil: true };

test("water: boiling point, latent heat and flash against steam-table values", () => {
 near(boilAt(1.01325), 100, 0.1, "1 atm"); near(boilAt(5), 151.8, 0.5, "5 bar(a)"); near(boilAt(10), 179.9, 0.8, "10 bar(a)");
 near(latent(100), 2257, 0.5); near(latent(151.8), 2107, 30, "5 bar(a)");
 const r = flash(100 + 1000 / 4.18, 1.01325, 4.18); near(r.T, 100, 0.1); near(r.vf, 1000 / 2257, 0.005, "1000 kJ/kg above the boiling point");
 assert.equal(flash(80, 1.01325, 4.18).vf, 0, "below the boiling point nothing boils")
});

function heaterLine(model, T = 100, F = 1, Q = 1000) {
 const f = E.newSheet("t"); f.model = { ...model };
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F, T }), h = E.addUnit(f, "heater", 100, 0, { Qmax: Q, q: 100 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, a, "out", h, "in"); const s = E.addStream(f, h, "out", o, "in"); E.initAll(f); const c = E.compile(f); E.run(f, c, 200);
 return { f, a, h, s, c }
}
test("heater: water at 100 °C boils; the heat goes into steam, not into a hotter liquid", () => {
 const { f, h, s } = heaterLine(BOIL);
 near(s.s.F, 1, 0.01, "the mass still flows on");
 assert.ok(s.s.T < 102, `outlet ${s.s.T} °C: water cannot be liquid above its boiling point`);
 near(s.s.vf, 1000 / latent(s.s.T), 0.01, "steam fraction = Q / (F·L)");
 assert.ok(E.alarms(f).some(x => x.id === h.id && /BOILING/.test(x.m)))
});
test("heater: without the boiling model the old answer stays (liquid, Tin + Q/(cp·F), capped at 400 °C)", () => {
 const { s } = heaterLine({ hyd: "sqrt", pH: "strong", dyn: true });
 near(s.s.T, 100 + 1000 / 4.18, 0.5); assert.equal(s.s.vf, undefined)
});
test("heater: oil is not capped and does not boil; more than enough water heat makes superheated steam", () => {
 const f = E.newSheet("t"); f.model = { ...BOIL };
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 40, chem: "oil", cp: 2 }), h = E.addUnit(f, "heater", 100, 0, { Qmax: 600, q: 100 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, a, "out", h, "in"); const s = E.addStream(f, h, "out", o, "in"); E.initAll(f); E.run(f, E.compile(f), 300);
 near(s.s.T, 340, 1, "oil"); assert.equal(s.s.vf, undefined);
 const w = heaterLine(BOIL, 20, 0.5, 1500); assert.equal(w.s.s.vf, 1, "all steam"); near(w.s.s.T, 100 + (1500 / 0.5 - 4.18 * 80 - 2257) / 2, 5, "superheated steam");
 const x = heaterLine(BOIL, 20, 0.5, 2000); assert.ok(x.h.s.fail, "steam above 650 °C burns the element out")
});
test("heater: steam condenses in a cold tank and heats it; the tank boils off what is too much", () => {
 const f = E.newSheet("t"); f.model = { ...BOIL };
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 100 }), h = E.addUnit(f, "heater", 100, 0, { Qmax: 1000, q: 100 }), t = E.addUnit(f, "tank", 200, 0, { area: 1, height: 3, L0: 30 });
 E.addStream(f, a, "out", h, "in"); E.addStream(f, h, "out", t, "in"); E.initAll(f); const c = E.compile(f);
 const T0 = t.s.T; E.run(f, c, 60); assert.ok(t.s.T > T0 + 10, `tank ${T0} → ${t.s.T}`); E.run(f, c, 1500); near(t.s.T, 100, 0.5); assert.ok(t.s.boil)
});
test("heater: with no flow the water boils away and the dry element burns out; the crew replaces it", () => {
 const { f, a, h, c } = heaterLine(BOIL, 20, 1, 1000); a.p.F = 0; E.run(f, c, 600);
 assert.ok(h.s.fail, "element burnt out"); assert.equal(h.s.Q, 0); assert.ok(E.alarms(f).some(x => x.id === h.id && x.sev === 3)); assert.ok(conditions(f).some(x => x.id === h.id && x.text === "Heater element burnt out"));
 assert.ok(jobsFor(h).some(j => j.k === "coil")); assert.equal(doJob(h, "coil").needed, true); assert.ok(!h.s.fail)
});

/* ---------- the furnace of the CDU example, with and without its safeguard ---------- */
function cdu() { const f = crudeCharge(); f.model = { ...f.model, boil: true }; const c = E.compile(f); E.run(f, c, 300); return { f, c, H: E.byTag(f, "H-101") } }
const noFlow = f => { E.byTag(f, "P-101A").p.on = false; E.byTag(f, "P-101B").p.on = false };
test("furnace: normal operation does not coke", () => {
 const { f, c, H } = cdu(); E.run(f, c, 600); assert.ok(!(H.s.coke > 0), `coke ${H.s.coke}`); assert.ok(!H.s.fail)
});
test("furnace: no flow with FSLL-101 in service: the fuel is cut, the coil survives", () => {
 const { f, c, H } = cdu(); noFlow(f); E.run(f, c, 600); assert.ok(!H.s.fail, "no rupture"); assert.ok(!(H.s.coke > 0.02), `coke ${H.s.coke}`)
});
test("furnace: no flow with FSLL-101 bypassed: the fuel keeps burning, the coil overheats, cokes and ruptures", () => {
 const { f, c, H } = cdu(); E.byTag(f, "FSLL-101").p.byp = true; noFlow(f);
 const seen = new Set(); let t = 0;
 for (; t < 600 && !H.s.fail; t++) { E.run(f, c, 1); for (const a of E.alarms(f)) if (a.id === H.id) seen.add(a.m.replace("H-101 ", "")) }
 assert.ok(H.s.fail, "ruptured"); assert.ok(H.s.fuel > 1, "fuel still flows"); assert.ok(seen.has("OVERHEATED") && seen.has("COKING"), [...seen].join());
 assert.ok(t > 15, `the operator has some time first: ${t} s`);
 E.run(f, c, 30); assert.equal(H.s.Q, 0); assert.ok(E.alarms(f).some(a => a.id === H.id && /TUBE RUPTURED/.test(a.m)), "stays ruptured");
 assert.ok(conditions(f).some(x => x.id === H.id && x.text === "Furnace tube ruptured" && x.pri === 1), "the operator sees it in the alarm list");
 assert.ok(jobsFor(H).some(j => j.k === "decoke")); doJob(H, "decoke"); assert.ok(!H.s.fail && !H.s.coke)
});
test("furnace: coke chokes the coil and cuts the heat that reaches the oil", () => {
 const { f, c, H } = cdu(), T0 = H.s.Th; H.s.coke = 0.5; E.run(f, c, 60);
 assert.ok(H.s.Th < T0 - 20, `less heat reaches the oil: ${T0} → ${H.s.Th}`); assert.ok(H.s.Tw > H.s.Th + 30, `hot tube wall: ${H.s.Tw} / ${H.s.Th}`)
});
test("models: new projects boil and coke; the flag survives modelOf; examples keep their model", async () => {
 assert.equal(E.MODEL_NEW.boil, true);
 const f = E.newSheet("t"); f.model = { ...E.MODEL_NEW }; assert.equal(E.modelOf(f).boil, true);
 // CDU-101 is the furnace safety example: after 2.0.0-beta.15 it uses the model, so its safeguards protect something real.
 // Every other example keeps the model it was made with.
 assert.equal(crudeCharge().model.boil, true);
 const { ALL_SCN } = await import("../src/scenarios/catalog.js");
 for (const s of ALL_SCN) if (!["cdu", "column", "pfr"].includes(s.id)) assert.equal(s.build().model?.boil, undefined, s.id)   // column and pfr were built with it
});
