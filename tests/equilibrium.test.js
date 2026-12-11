/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The acid/base equilibrium model ("eq", core/acidbase.js) and the reactions added in 2.0.0-beta.15.
   References are calculated here by hand formulas from the published constants, not by the model:
     pH of a weak acid       [H⁺] from the quadratic h² + Ka·h − Ka·C = 0
     pH of a weak base salt  pOH = (pKw − pKa − log C)/2
     buffer                  at half neutralisation pH = pKa (Henderson–Hasselbalch; within 0.01 at these strengths)
     water                   pH = pKw/2 (IAPWS table)
     heats                   ΔrH of the acid steps (Goldberg et al. 2002) + 55.815 kJ/mol for H⁺ + OH⁻ (CODATA)
     stirred tank, 1st order X = kτ/(1 + kτ)
   Ideal solution: the model and these references both leave out activity coefficients. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { SUBSTANCES, SOURCES } from "../src/core/substances.js";
import { INSTANT, REACTIONS, neutralise, atomError, kOf, RGAS } from "../src/core/reactions.js";
import { SYSTEMS, DHW, pKwOf, pKAt, pHOfComp, pHOfEq, hcOf, ionsOf, eOfPHq } from "../src/core/acidbase.js";
import { pHOf } from "../src/core/constants.js";

const near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ""} got ${a}, expected ${b} ± ${t}`);
const rel = (a, b, r, m) => near(a, b, Math.abs(b) * r, m);
const EQ = { hyd: "sqrt", pH: "eq", dyn: true };

/* ---------- data ---------- */
/* as written: a salt is neutral; a strong base adds its OH⁻ (charge of the rest = ab); a strong acid adds the H⁺ that are not part
   of a weak system (HCl, HNO₃: 1; H₂SO₄: 1, its second H⁺ is in HSO₄⁻) */
test("every substance is electrically neutral as written, and its weak systems exist", () => {
 for (const [k, S] of Object.entries(SUBSTANCES)) {
  let z = S.zs || 0; for (const s in S.wk || {}) { const Y = SYSTEMS[s]; assert.ok(Y, `${k}: system ${s}`); const [n, d] = S.wk[s]; assert.ok(d >= 0 && d <= Y.st.length, `${k}: protons`); z += n * (Y.z0 - d) } if (S.ab > 0) near(z, S.ab, 1e-12, `${k} charge`); else if (S.ab < 0) near(z, -1, 1e-12, `${k} charge`); else near(z, 0, 1e-12, `${k} charge`);
  if (S.ab > 0) assert.equal(S.zs, S.ab, `${k}: a strong base gives its OH⁻ and its cation`)
 }
});
test("the constants are the published ones (Goldberg et al. 2002, IAPWS R11-24)", () => {
 assert.deepEqual(SYSTEMS.ac.st, [[4.756, -0.41]]); assert.deepEqual(SYSTEMS.nh4.st, [[9.245, 51.95]]); assert.deepEqual(SYSTEMS.po4.st, [[2.148, -8.0], [7.198, 3.6], [12.35, 16.0]]);
 assert.deepEqual(SYSTEMS.co3.st, [[6.351, 9.15], [10.329, 14.70]]); assert.deepEqual(SYSTEMS.hso4.st, [[1.987, -22.4]]);
 near(pKwOf(25), 13.99, 1e-12); near(pKwOf(100), 12.25, 1e-12); near(pKwOf(37.5), (13.99 + 13.26) / 2, 1e-12);
 near(DHW, 285.830 - 230.015, 1e-9, "CODATA");
 for (const s of ["goldberg", "iapws", "altiokka", "shatyn", "pgmicro", "nist"]) assert.ok(SOURCES[s] && SOURCES[s].url, s)
});
test("instant reactions only rename: they balance atoms, strong-ion charge and every weak system", () => {
 for (const [id, R] of Object.entries(INSTANT)) {
  for (const [e, v] of Object.entries(atomError(R))) near(v, 0, 1e-12, `${id} ${e}`);
  const zs = Object.entries(R.nu).reduce((a, [k, v]) => a + v * (k === "h2o" ? 0 : SUBSTANCES[k].zs || 0), 0); near(zs, 0, 1e-12, `${id} strong ions`);
  for (const s in SYSTEMS) near(Object.entries(R.nu).reduce((a, [k, v]) => a + v * (k !== "h2o" && SUBSTANCES[k].wk && SUBSTANCES[k].wk[s] ? SUBSTANCES[k].wk[s][0] : 0), 0), 0, 1e-12, `${id} ${s}`)
 }
});
test("instant reaction heats follow from the acid steps and water (sulfuric acid: second step left out, as before)", () => {
 const h0 = k => { const S = SUBSTANCES[k]; let h = (Math.max(0, S.ab || 0) - (S.zs || 0)) * DHW; for (const s in S.wk || {}) { const [n, d] = S.wk[s]; for (let i = 0; i < d; i++) h += n * SYSTEMS[s].st[i][1] } return h };
 for (const [id, R] of Object.entries(INSTANT)) { if (R.hso4) continue; const d = Object.entries(R.nu).reduce((a, [k, v]) => a + (k === "h2o" ? 0 : v * h0(k)), 0); near(R.dH, d, 0.01, id) }
 near(INSTANT.neuhac.dH, -0.41 - 55.815, 1e-9); near(INSTANT.acdnh3.dH, -51.95, 1e-9)
});

/* ---------- pH ---------- */
test("pH of weak acids, bases and salts agrees with the hand formulas", () => {
 const Ka = 10 ** -4.756, C = 0.1, h = (-Ka + Math.sqrt(Ka * Ka + 4 * Ka * C)) / 2;
 near(pHOfComp({ hac: 0.1 }), -Math.log10(h), 0.002, "0.1 mol/L acetic acid");
 near(pHOfComp({ naoac: 0.1 }), 13.99 - (13.99 - 4.756 + 1) / 2, 0.005, "0.1 mol/L sodium acetate");
 near(pHOfComp({ nh3: 0.1 }), 13.99 - ((13.99 - 9.245) + 1) / 2, 0.005, "0.1 mol/L ammonia: pOH = (pKw − pKa − log C)/2");
 near(pHOfComp({ nah2p: 0.05, na2hp: 0.05 }), 7.198, 0.01, "phosphate buffer 1:1");
 near(pHOfComp({ nahco3: 0.05, na2co3: 0.05 }), 10.329, 0.02, "carbonate buffer 1:1");
 near(pHOfEq(0, 25), 13.99 / 2, 1e-9); near(pHOfEq(0, 50), 13.26 / 2, 1e-9, "pure water at 50 °C");
 assert.equal(pHOfComp({ nacl: 1, etoh: 2 }), undefined, "nothing acid or basic: the pH is the one typed");
 near(pHOfComp({ hcl: 0.01 }), 2, 0.002); near(pHOfComp({ naoh: 0.01 }), 13.99 - 2, 0.002)
});
test("pK follows the temperature by van 't Hoff: ammonia much more than acetic acid", () => {
 const vh = (p, h, T) => p + h / (8.314462618e-3 * Math.LN10) * (1 / (T + 273.15) - 1 / 298.15);
 near(pKAt(9.245, 51.95, 60), vh(9.245, 51.95, 60), 1e-12); assert.ok(pKAt(9.245, 51.95, 60) < 8.4 && pKAt(4.756, -0.41, 60) > 4.75)
});
test("charge balance: pH from E and back gives the same E (round trip)", () => {
 for (const cq of [{ hac: 0.1, naoac: 0.05 }, { h3po4: 0.02, naoh: 0.03 }, { nh3: 0.1, nh4cl: 0.1 }, { citac: 0.01 }, {}]) for (const T of [10, 25, 70]) {
  const { E: e } = ionsOf(cq), p = pHOfEq(e, T, cq); near(eOfPHq(p, T, cq), e, 1e-9, JSON.stringify(cq) + T)
 }
});

/* ---------- heat ---------- */
test("neutralisation heat from the equilibrium: strong 55.8, acetic 56.2, ammonia 52.0 kJ/mol", () => {
 const hc = cq => { const { E: e } = ionsOf(cq), p = pHOfEq(e, 25, cq); return hcOf(p, 25, e, cq) };
 const Q = (a, b) => { const m = {}; for (const k in a) m[k] = (m[k] || 0) + a[k] / 2; for (const k in b) m[k] = (m[k] || 0) + b[k] / 2; return (hc(a) + hc(b)) / 2 - hc(m) };
 near(Q({ hcl: 0.1 }, { naoh: 0.1 }) / 0.05, 55.815, 0.01); near(Q({ hac: 0.1 }, { naoh: 0.1 }) / 0.05, 56.2, 0.05); near(Q({ nh3: 0.1 }, { hcl: 0.1 }) / 0.05, 51.95, 0.1)
});

/* ---------- in the plant ---------- */
function mixer(a, b, model = EQ) {
 const f = E.newSheet("eq"); f.model = model; const A = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, F: 1, ...a }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, F: 1, ...b }), m = E.addUnit(f, "mixer", 0, 0), v = E.addUnit(f, "valve", 0, 0, { Gmax: 40, open: 100 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", m, "in1"); E.addStream(f, B, "out", m, "in2"); const s = E.addStream(f, m, "out", v, "in"); E.addStream(f, v, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 120); return { f, m, s }
}
test("acetic acid meets caustic in a mixer: acetate is made, the liquid warms by 56.2 kJ/mol, the pH is that of acetate", () => {
 const { m } = mixer({ comp: "hac:0.2" }, { comp: "naoh:0.2" }), q = m.s.cq;
 near(q.naoac, 0.1, 1e-9); near(q.hac || 0, 0, 1e-12); near(q.naoh || 0, 0, 1e-12);
 near(m.s.T - 20, 0.1 * 56.2 / 4.18, 0.02, "temperature rise");
 near(pHOf(m.s.c), pHOfComp({ naoac: 0.1 }, m.s.T), 0.005)
});
test("half neutralised acetic acid is a buffer: pH = pKa", () => {
 const { m } = mixer({ comp: "hac:0.2", F: 1 }, { comp: "naoh:0.2", F: 0.5 });
 near(pHOf(m.s.c), pKAt(4.756, -0.41, m.s.T), 0.01)
});
test("the same mixer in the strong-acid model keeps the old behaviour: no buffering", () => {
 const { m } = mixer({ comp: "hcl:0.2" }, { comp: "naoh:0.1", pH: 13 }, { hyd: "sqrt", pH: "strong", dyn: true });
 near(pHOf(m.s.c), -Math.log10(0.05), 0.01)
});
test("legacy models do not run the reactions that are new to them", () => {
 const a = { naoac: 0.1, hcl: 0.1 }; neutralise(a, "strong"); assert.deepEqual(a, { naoac: 0.1, hcl: 0.1 });
 const b = { naoac: 0.1, hcl: 0.1 }; neutralise(b, "eq"); near(b.hac, 0.1, 1e-12); near(b.nacl, 0.1, 1e-12)
});
test("a tank that starts with a buffer shows the buffer's pH", () => {
 const f = E.newSheet("t"); f.model = EQ; const t = E.addUnit(f, "tank", 0, 0, { comp0: "nah2p:0.05;na2hp:0.05", T0: 25 }); E.initAll(f);
 near(pHOf(t.s.c), 7.198, 0.01)
});

/* ---------- new reactions ---------- */
test("new reactions: constants as published", () => {
 const T = 373.15;
 rel(kOf(REACTIONS.eoh.steps[0], 100) * 60, Math.exp(13.62 - 8220 / T), 1e-9, "k1 L/(mol min)");
 rel(kOf(REACTIONS.eoh.steps[2], 100) * 60, Math.exp(16.06 - 8900 / T), 1e-9, "k3");
 rel(kOf(REACTIONS.ac2o.steps[0], 25), 2.1e-3, 0.05, "acetic anhydride at 25 °C, half-life about 5.5 min");
 rel(kOf(REACTIONS.poh.steps[0], 25), 36.89 * Math.exp(-23731 / (8.314 * 298.15)), 1e-3, "propylene oxide");
 assert.deepEqual(REACTIONS.eoh.steps[0].ord, { eo: 1, h2o: 1 }, "water is a reactant of the rate law")
});
function cstr(rx, comp, T, F = 1) {
 const f = E.newSheet("r"); f.model = EQ; const A = E.addUnit(f, "feed", 0, 0, { mode: "F", F, T, comp }), R = E.addUnit(f, "cstr", 0, 0, { tmix: 1, rx, T0: T, Pg: 4, area: 1, height: 2, L0: 50 }), o = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: F }), P = E.addUnit(f, "product", 0, 0, {});
 E.addStream(f, A, "out", R, "in1"); E.addStream(f, R, "out1", o, "in"); E.addStream(f, o, "out", P, "in"); const c = E.compile(f); return { f, c, R }
}
test("ethylene oxide in a stirred tank: rate = k1·c(water)·c(EO), conversion as the first-order formula", () => {
 const p = cstr("eoh", "eo:0.01", 140); E.run(p.f, p.c, 12000);
 const V = p.R.s.V, tau = V / 1, cw = (1000 - 0.01 * SUBSTANCES.meg.M) / 18.015, k = kOf(REACTIONS.eoh.steps[0], p.R.s.T) * cw, X = k * tau / (1 + k * tau), q = p.R.s.cq;
 rel(1 - q.eo / 0.01, X, 0.02); assert.ok((q.deg || 0) < 0.01 * q.meg, "little DEG at this water excess")
});
test("acetic anhydride hydrolysis: first-order conversion, and the acid it makes lowers the pH", () => {
 const p = cstr("ac2o", "ac2o:0.01", 25, 0.5); E.run(p.f, p.c, 12000);
 const tau = p.R.s.V / 0.5, k = kOf(REACTIONS.ac2o.steps[0], p.R.s.T), q = p.R.s.cq;
 rel(1 - q.ac2o / 0.01, k * tau / (1 + k * tau), 0.01);
 near(pHOf(p.R.s.c), pHOfComp(q, p.R.s.T), 0.01); assert.ok(pHOf(p.R.s.c) < 3.6)
});
