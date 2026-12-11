/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Numbers of the chemistry and the reactor. The references are calculated here without the reactor code: by hand formulas, by a
   separate Runge–Kutta program, or they are published measurements. Tolerances say what is being compared:
     exact balances        rounding only, relative 1e-9
     against ideal theory  1 %: LoopLab mixes the feed in within tmix (here 1 s), the theory at once, and the plant steps 0.1 s
     against measurements  as stated at the test; the data scatter themselves
   These tests check the equations and their solution. They do not show that a real plant would behave the same. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { SUBSTANCES, SOURCES, parseComp, compStr, compOf, compText } from "../src/core/substances.js";
import { REACTIONS, RGAS, kOf, atomError, quality, speciesOf } from "../src/core/reactions.js";
import { heldMol, unmixed, uaNow, boilAt, STILL } from "../src/physics/reactor.js";
import { sanitize, exportText } from "../src/storage/import-export.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} got ${a}, expected ${b} ± ${tol}`);
const rel = (a, b, r, m) => near(a, b, Math.abs(b) * r, m);
/* two feeds → reactor → metering pump → product, cooling water through the jacket */
function plant(o = {}) {
 const f = E.newSheet("r"); f.model = { hyd: "sqrt", pH: "strong", dyn: true };
 const A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, ...o.a }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, ...o.b });
 const R = E.addUnit(f, "cstr", 0, 0, { tmix: 1, ...o.r }), out = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: o.out ?? (A.p.F + B.p.F) }), P = E.addUnit(f, "product", 0, 0, {});
 const sa = E.addStream(f, A, "out", R, "in1"), sb = E.addStream(f, B, "out", R, "in2"), so = E.addStream(f, R, "out1", out, "in"), sp = E.addStream(f, out, "out", P, "in"); let W = null;
 if (o.w) { W = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 15, ...o.w }); const Q = E.addUnit(f, "product", 0, 0, {}); E.addStream(f, W, "out", R, "jin"); E.addStream(f, R, "jout", Q, "in") }
 const c = E.compile(f); return { f, c, A, B, R, W, P, out, sa, sb, so, sp, go: s => E.run(f, c, s) }
}
const THIO = { a: { comp: "s2o3:0.8" }, b: { comp: "h2o2:1.6" } }, SAP = { a: { comp: "etoac:0.1", T: 25 }, b: { comp: "naoh:0.1", T: 25, pH: 13 } };
const L1000 = { area: 1, height: 2, L0: 50 };

/* ---------- data ---------- */
test("every reaction step balances atom by atom, and every value names its source", () => {
 for (const [id, R] of Object.entries(REACTIONS)) {
  for (const q of R.steps) { for (const [e, v] of Object.entries(atomError(q))) near(v, 0, 1e-12, `${id} ${q.n} ${e}`); assert.ok(SOURCES[q.src], id); assert.ok(q.k0 > 0 && q.Ea > 0); assert.ok(q.dH === null || isFinite(q.dH)); for (const k in q.ord) assert.ok(q.nu[k] < 0, `${id}: ${k} drives the rate, so it is used up`) }
  // T and cm are either a range and a strength, or null where the source does not state them (from 2.0.0-beta.15)
  assert.ok(R.T === null || R.T[0] < R.T[1]); assert.ok(R.cm === null || R.cm > 0); assert.ok(R.T !== null || R.notes.some(t => /not given|not stated/.test(t)), `${id} says that its range is unknown`); for (const k of speciesOf(R)) assert.ok(SUBSTANCES[k], k); assert.ok(R.eqv[R.want] > 0);
  for (const [l, v, , s] of R.facts) assert.ok(l && v && (s === "" || SOURCES[s]), `${id} ${l}`);
 }
 assert.equal(REACTIONS.sapon.steps[0].dH, null, "no heat was found for this reaction, so none is used")
});
test("molar masses from the formulas agree with the weights PubChem lists", () => {
 const PC = { etoac: 88.11, naoh: 39.997, naoac: 82.03, etoh: 46.07, s2o3: 158.11, h2o2: 34.015, so4: 142.04, cpd: 66.10, cpenol: 84.12, cpdiol: 102.13, dcpd: 132.20, nacl: 58.44, glyc: 92.09, meg: 62.07, sucr: 342.30, urea: 60.056 };
 for (const k in PC) near(SUBSTANCES[k].M, PC[k], 0.02, k); for (const k in SUBSTANCES) assert.ok(k.length <= 6)
});
test("saponification constants give the measured speeds at 17, 22 and 32 °C within 5 %", () => {
 for (const [T, k] of [[17, 0.0660], [22, 0.0976], [32, 0.1686]]) rel(kOf(REACTIONS.sapon.steps[0], T), k, 0.05, `${T} °C`)
});
test("temperature changes the speed as the Arrhenius law says", () => {
 for (const R of Object.values(REACTIONS)) for (const q of R.steps) rel(kOf(q, 50) / kOf(q, 40), Math.exp(q.Ea / RGAS * (1 / 313.15 - 1 / 323.15)), 1e-9)
});
test("composition text: read, written, and nothing unknown gets in", () => {
 assert.deepEqual(parseComp("s2o3:0.8;h2o2:1.6"), { s2o3: 0.8, h2o2: 1.6 }); assert.equal(compStr({ s2o3: 0.8, h2o2: 1.6 }), "s2o3:0.8;h2o2:1.6");
 for (const bad of [undefined, null, 5, "", "gold:1", "naoh:-1", "naoh:abc", "naoh", "__proto__:1", "constructor:2", ";;:", "naoh:Infinity"]) assert.deepEqual(parseComp(bad), {}, String(bad));
 assert.deepEqual(parseComp("naoh:99"), { naoh: 10 }); assert.deepEqual(compOf({ p: { comp: "naoh:0.2", str: 50 } }), { naoh: 0.1 }); assert.equal(compText({ naoh: 0.1 }), "0.1 mol/L NaOH")
});

/* ---------- streams ---------- */
test("a mixer dilutes by flow: 1 L/s of 1 mol/L and 3 L/s of water give 0.25 mol/L", () => {
 for (const dyn of [true, false]) {
  const f = E.newSheet("m"); f.model = dyn ? { hyd: "sqrt", pH: "strong", dyn: true } : { hyd: "lin", pH: "smooth" };
  const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, comp: "nacl:1" }), b = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 3 }), m = E.addUnit(f, "mixer", 0, 0), h = E.addUnit(f, "hx", 0, 0), t = E.addUnit(f, "tank", 0, 0, { L0: 10 }), p = E.addUnit(f, "product", 0, 0);
  E.addStream(f, a, "out", m, "in1"); E.addStream(f, b, "out", m, "in2"); const s = E.addStream(f, m, "out", h, "in"), s2 = E.addStream(f, h, "out", t, "in1"); const v = E.addUnit(f, "valve", 0, 0, { Gmax: 40, open: 100 }); E.addStream(f, t, "out1", v, "in"); E.addStream(f, v, "out", p, "in");
  const at = E.addUnit(f, "tx", 0, 0, { k: "AT", v: "c_nacl", tg: s.id }), c = E.compile(f); E.run(f, c, 100); near(s.s.cq.nacl, 0.25, 1e-6, "mixer"); near(s2.s.cq.nacl, 0.25, 1e-6, "after the exchanger"); near(at.s.v, 0.25, 1e-6, "analyser");
  E.run(f, c, 3000); near(t.s.cq.nacl, 0.25, 1e-3, "tank"); near(E.valueOf(c, p, "c_nacl"), 0.25, 1e-3, "product")
 }
});
test("a tank washes out along the exponential of theory", () => {
 const f = E.newSheet("t"); f.model = { hyd: "sqrt", pH: "strong", dyn: true }; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, comp: "nacl:1" }), t = E.addUnit(f, "tank", 0, 0, { L0: 50 }), q = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: 2 }), p = E.addUnit(f, "product", 0, 0);
 const s = E.addStream(f, a, "out", t, "in1"); s.vol = 0.5; E.addStream(f, t, "out1", q, "in"); E.addStream(f, q, "out", p, "in"); const c = E.compile(f);
 for (const at of [250, 500, 1000]) { E.run(f, c, at - f.t); near(t.s.cq.nacl, 1 - Math.exp(-at * 2 / 1000), 0.003, `${at} s`) }        // pump run-up and the pipe cost a few seconds
});
test("sheets without substances do not calculate concentrations", () => {
 const f = E.newSheet("n"), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1 }), t = E.addUnit(f, "tank", 0, 0), s = E.addStream(f, a, "out", t, "in1"), c = E.compile(f); E.run(f, c, 5); assert.deepEqual(c.sp, []); assert.equal(s.s.cq, undefined); assert.equal(t.s.cq, undefined)
});

/* ---------- steady state against hand formulas ---------- */
test("saponification: conversion at 0.5, 1 and 2 L/s follows the quadratic of an ideal stirred tank", () => {
 const k = 1.001e7 * Math.exp(-45.38 / (8.314462618e-3 * 298.15)), seen = [];
 for (const F of [0.5, 1, 2]) {
  const p = plant({ a: { ...SAP.a, F: F / 2 }, b: { ...SAP.b, F: F / 2 }, r: { ...L1000, rx: "sapon", T0: 25 } }); p.go(8 * 1000 / F);
  // c0 = 0.05 of each after mixing: (c0 − c)·F/V = k·c²
  const tau = p.R.s.V / F, c = (-1 + Math.sqrt(1 + 4 * k * tau * 0.05)) / (2 * k * tau), X = 100 * (1 - c / 0.05), x = E.valueOf(p.c, p.R, "conv"); rel(x, X, 0.01, `${F} L/s`); seen.push(x); near(p.R.s.T, 25, 1e-6, "no heat is included")
 }
 assert.ok(seen[0] > seen[1] && seen[1] > seen[2], "more feed, less time, less conversion")
});
test("cyclopentenol: A and B satisfy the three rate equations solved by hand", () => {
 const p = plant({ a: { comp: "cpd:5.1", cp: 2.812, T: 105 }, b: { comp: "cpd:5.1", cp: 2.812, T: 105 }, r: { area: 0.5, height: 1, L0: 50, rx: "cpenol", T0: 110, Pg: 4 } }); p.go(5000);
 const T = p.R.s.T, K1 = 1.287e12 / 3600 * Math.exp(-9758.3 / (T + 273.15)), K3 = 9.043e9 / 3600 * Math.exp(-8560 / (T + 273.15)), tau = p.R.s.V / 1;
 const b = K1 + 1 / tau, A = (-b + Math.sqrt(b * b + 4 * K3 * 5.1 / tau)) / (2 * K3), B = K1 * A / (K1 + 1 / tau); rel(p.R.s.cq.cpd, A, 0.01, "A"); rel(p.R.s.cq.cpenol, B, 0.01, "B");
 const q = quality(REACTIONS.cpenol, p.R.s.cq); rel(q.sel, 100 * B / (5.1 - A), 0.01, "selectivity"); rel(q.yld, 100 * B / 5.1, 0.01, "yield"); assert.ok(q.sel < 60, "side reactions take their share");
 // heat: what the three reactions give = what the liquid carries away (no cooling here)
 const r1 = K1 * A, r2 = K1 * B, r3 = K3 * A * A, Q = p.R.s.V * (-4.2 * r1 + 11 * r2 + 41.85 * r3); rel(p.R.s.Qr, Q, 0.01, "reaction heat"); rel(2.812 * (T - 105), Q, 0.01, "carried away")
});
test("heat balance of the steady, cooled reactor closes with numbers measured outside it", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 50 }, w: {} }); p.go(8000); const s = p.R.s, q = s.cq, X = 0.4 - p.sp.s.cq.s2o3;
 const made = 586.2 * X * 1, feed = 4.18 * 1 * (p.sp.s.T - 20), jacket = 4.18 * 1 * (s.Tj - 15); rel(made, feed + jacket, 1e-4, "kW in = kW out"); rel(s.Qr, made, 1e-4); rel(s.Qj, jacket, 1e-4);
 rel(q.h2o2, 2 * q.s2o3, 1e-6, "fed and used 2 : 1"); rel(q.s3o6, q.so4, 1e-9)
});

/* ---------- transients against a separate program ---------- */
/* ideal stirred tank with jacket, classic Runge–Kutta 4, written apart from the engine */
function ideal({ F, V, cA, cB, Tf, T0, UA, Fj, Vj, Tw, k0, Ea, H, nuB }, secs, every, cut = {}) {
 let y = [0, 0, T0, T0]; const h = 0.05, out = [], g = (y, t) => { const on = !(t >= cut.feed) ? F : 0, w = !(t >= cut.water) ? Fj : 0, r = k0 * Math.exp(-Ea / (8.314462618e-3 * (y[2] + 273.15))) * y[0] * y[1], Q = UA * (y[2] - y[3]); return [on / V * (cA - y[0]) - r, on / V * (cB - y[1]) - nuB * r, on / V * (Tf - y[2]) + (H * r - Q / V) / 4.18, w / Vj * (Tw - y[3]) + Q / (Vj * 4.18)] };
 const ad = (a, b, s) => a.map((v, i) => v + s * b[i]);
 for (let i = 0; i < Math.round(secs / h); i++) { const t = i * h, a = g(y, t), b = g(ad(y, a, h / 2), t), c = g(ad(y, b, h / 2), t), d = g(ad(y, c, h), t); y = y.map((v, j) => v + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j])); if ((i + 1) % Math.round(every / h) === 0) out.push(y.slice()) } return out
}
test("start-up, loss of cooling and feed stop follow a separate Runge–Kutta program within 0.6 °C", () => {
 const r = { area: 0.5, height: 1.5, L0: 60, rx: "thio", T0: 40, UA: 5, Vj: 60, tmix: 1 }, p = plant({ ...THIO, r, w: {} }); for (const s of p.f.streams) s.vol = 0.5;
 const V = 450, UA = 5 * V / 750, R = ideal({ F: 1, V, cA: 0.4, cB: 0.8, Tf: 20, T0: 40, UA, Fj: 1, Vj: 60, Tw: 15, k0: 2.13e10, Ea: 68.5, H: 586.2, nuB: 2 }, 4000, 100, { water: 2500, feed: 3000 });
 for (let i = 0; i < 40; i++) { if (i === 25) p.W.p.F = 0; if (i === 30) { p.A.p.F = p.B.p.F = 0; p.out.p.Fpd = 0 } p.go(100); near(p.R.s.T, R[i][2], 0.6, `T at ${(i + 1) * 100} s`); near(p.R.s.cq.s2o3, R[i][0], 0.006, `c at ${(i + 1) * 100} s`) }
 assert.ok(R[39][2] > R[29][2] - 1e-9, "after the feed stop the contents still make heat")
});
test("a real insulated reactor settled near 52 °C; the model, not fitted to it, gives 51 to 53 °C", () => {
 // Salmi et al.: 110 mL, 93 mL/min of each solution, 0.67 and 1.29 mol/L, 22.3 °C. Here 1000 times larger: the same residence time.
 const p = plant({ a: { comp: "s2o3:0.67", F: 1.55, T: 22.3 }, b: { comp: "h2o2:1.29", F: 1.55, T: 22.3 }, r: { area: 0.2, height: 1, L0: 55, rx: "thio", T0: 22.3 } }); p.go(3000); assert.ok(p.R.s.T > 51 && p.R.s.T < 53, `${p.R.s.T}`)
});
test("batch: the temperature rises by heat per litre divided by heat capacity", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 20 } }); p.go(2500); p.A.p.F = p.B.p.F = 0; p.out.p.Fpd = 0; p.go(10); const T0 = p.R.s.o.T, m0 = heldMol(p.R), V = p.R.s.V, jac = 60 * 4.18; const Tj = p.R.s.Tj; p.go(3000); const m = heldMol(p.R);
 near((V * 4.18) * (p.R.s.o.T - T0) + jac * (p.R.s.Tj - Tj), 586.2 * (m0.s2o3 - m.s2o3), 1e-3 * 586.2 * m0.s2o3)
});

/* ---------- conservation ---------- */
test("material: sodium, sulfur and peroxide oxygen are conserved through feeds, pipes, reactor and product", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 45, tmix: 10 }, w: {}, out: 0.9 }); let sIn = 0, sOut = 0, hIn = 0, hOut = 0; const at = q => q ? [2 * (q.s2o3 || 0) + 3 * (q.s3o6 || 0) + (q.so4 || 0), (q.h2o2 || 0) + 2 * (2 * (q.s3o6 || 0))] : [0, 0];       // sulfur; peroxide left + peroxide used (2 per thiosulfate, 2 thiosulfate per trithionate)
 const pipes = () => p.f.streams.reduce((a, s) => { const z = at(s.s.cq); return [a[0] + 10 * z[0], a[1] + 10 * z[1]] }, [0, 0]); p.go(1); const h = () => { const m = heldMol(p.R), z = at(m), w = pipes(); return [z[0] + w[0], z[1] + w[1]] }, a = h();
 for (let i = 0; i < 12000; i++) { if (i === 4000) p.R.p.on = false; if (i === 8000) p.R.p.on = true; const out = at(p.sp.s.cq); E.step(p.f, p.c, 0.1); const ga = p.c.segs.find(g => g.a.u === p.A), gp = p.c.segs.find(g => g.b.u === p.P), gb = p.c.segs.find(g => g.a.u === p.B); sIn += ga.F * 0.1 * 1.6; hIn += gb.F * 0.1 * 1.6; sOut += gp.F * 0.1 * out[0]; hOut += gp.F * 0.1 * out[1] }
 const b = h(); rel(b[0] - a[0], sIn - sOut, 1e-9, "sulfur"); rel(b[1] - a[1], hIn - hOut, 1e-9, "peroxide")
});
test("heat: feeds, product, jacket water, reaction and stored heat add up to rounding", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 45, tmix: 10 }, w: {}, out: 0.9 }); p.go(1); const seg = f => p.c.segs.find(f), sa = seg(g => g.a.u === p.A), sb = seg(g => g.a.u === p.B), so = seg(g => g.a.u === p.R), sw = seg(g => g.a.u === p.W);
 const z = () => p.R.s.z.a.reduce((a, b) => a + b[2], 0) + 60 * 4.18 * p.R.s.Tj, m0 = heldMol(p.R).s3o6, H0 = z(); let Q = 0, out = 0; for (let i = 0; i < 9000; i++) { if (i === 3000) p.W.p.F = 0.2; const To = p.R.s.o.T, Tj = p.R.s.Tj, c = p.R.s.o.cq.s3o6; E.step(p.f, p.c, 0.1); Q += 0.1 * 4.18 * (sa.F * sa.out.T + sb.F * sb.out.T - so.F * To + sw.F * (p.R.s.jT - Tj)); out += 0.1 * so.F * c }
 rel(z() - H0, Q + 586.2 * 2 * (heldMol(p.R).s3o6 - m0 + out), 1e-6)
});
test("half the step of the engine gives the same transient", () => {
 const A = plant({ ...THIO, r: { rx: "thio", T0: 60, tmix: 10 }, w: {} }), B = plant({ ...THIO, r: { rx: "thio", T0: 60, tmix: 10 }, w: {} }); E.run(A.f, A.c, 900, 0.1); E.run(B.f, B.c, 900, 0.05); near(A.R.s.T, B.R.s.T, 0.03); near(A.R.s.cq.s2o3, B.R.s.cq.s2o3, 2e-4)
});

/* ---------- controlled tests: one change, one consequence ---------- */
test("no reactant, no reaction; one reactant alone does nothing", () => {
 for (const o of [{}, { a: THIO.a }]) { const p = plant({ ...o, r: { rx: "thio", T0: 50 } }); p.go(500); near(p.R.s.Qr, 0, 1e-12); if (o.a) near(p.R.s.cq.s3o6 || 0, 0, 1e-12) }
});
test("no time, no conversion: at the first instant nothing has reacted", () => { const p = plant({ ...THIO, r: { rx: "thio", T0: 20 } }); p.go(0.1); assert.ok(!(E.valueOf(p.c, p.R, "conv") > 0.01)) });
test("reaction switched off: the feeds only mix and no heat appears", () => {
 const p = plant({ ...THIO, r: { rx: "", T0: 20 } }); p.go(4000); near(p.R.s.T, 20, 1e-9); near(p.R.s.cq.s2o3, 0.4, 1e-3); near(p.R.s.cq.h2o2, 0.8, 2e-3); near(p.R.s.Qr, 0, 0)
});
test("hotter feed, faster reaction: the speed at the same contents follows the Arrhenius law", () => {
 const r = T => { const p = plant({ ...SAP, a: { ...SAP.a, T }, b: { ...SAP.b, T }, r: { ...L1000, rx: "sapon", T0: T } }); p.go(3000); return { k: p.R.s.r[0] / (p.R.s.V * p.R.s.cq.etoac * p.R.s.cq.naoh), x: E.valueOf(p.c, p.R, "conv") } }, a = r(20), b = r(30);
 rel(b.k / a.k, Math.exp(45.38 / 8.314462618e-3 * (1 / 293.15 - 1 / 303.15)), 0.01); assert.ok(b.x > a.x)
});
test("cooling water stopped: the jacket takes less heat, then the reactor gets hot", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 50 }, w: {} }); p.go(4000); const T = p.R.s.T, Q = p.R.s.Qj; E.setFault(p.W, "supply", 0); p.go(60); assert.ok(p.R.s.Qj < 0.8 * Q); p.go(1200); assert.ok(p.R.s.Qj < 0.1 * Q); assert.ok(p.R.s.T > T + 10)
});
test("feed stopped: what is inside reacts on and can be calculated from what was left", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 45 } }); p.go(4000); p.A.p.F = p.B.p.F = 0; p.out.p.Fpd = 0; p.go(5); const c = p.R.s.cq.s2o3, T = p.R.s.T; p.go(1500); assert.ok(p.R.s.cq.s2o3 < 0.1 * c); assert.ok(p.R.s.T > T); assert.ok(p.R.s.T < T + c * 586.2 / 4.18 + 0.01)
});
test("stirrer stopped: feed collects unmixed, the reaction slows down, the jacket takes less; a restart releases the heat", () => {
 const p = plant({ ...THIO, r: { rx: "thio", T0: 50, tmix: 10 }, w: {} }); p.go(4000); const s = p.R.s, Q0 = s.Qr, U0 = s.ua; near(unmixed(p.R), 100 * 10 / s.V, 0.3, "steady share = F·tmix / V"); E.setFault(p.R, "sfail", 0); p.go(300);
 assert.ok(E.alarms(p.f).some(a => /STIRRER STOPPED/.test(a.m))); assert.ok(unmixed(p.R) > 30); assert.ok(s.Qr < 0.4 * Q0, `${s.Qr} of ${Q0}`); assert.ok(s.ua < 0.3 * U0); const left = heldMol(p.R).s2o3; E.repair(p.R); let peak = 0; for (let i = 0; i < 60; i++) { p.go(1); peak = Math.max(peak, s.Qr) } assert.ok(peak > 2 * Q0, `peak ${peak}`); assert.ok(heldMol(p.R).s2o3 < left)
});
test("heat transfer follows the stirrer as documented", () => { near(uaNow(5, 1, 1), 5, 1e-12); rel(uaNow(5, 0.5, 1), 5 / (0.5 + 0.5 / 0.5 ** (2 / 3)), 1e-12); near(uaNow(5, 0, 1), 5 / 5.5, 1e-12); near(uaNow(5, 1, 0.5, 0.3), 0.75, 1e-12); assert.equal(STILL, 1800) });
test("dirty jacket: heat transfer falls to the share of the fault", () => { const p = plant({ ...THIO, r: { rx: "thio", T0: 50 }, w: {} }); p.go(3000); const U = p.R.s.ua, T = p.R.s.T; E.setFault(p.R, "jfoul", 0, { min: 0.3, tau: 60 }); p.go(1500); rel(p.R.s.ua, 0.3 * U, 0.01); assert.ok(p.R.s.T > T + 3) });
test("wrong ratio: the reactant that is short runs out and the other is left over", () => {
 const p = plant({ a: { comp: "s2o3:0.8", F: 0.5 }, b: { comp: "h2o2:1.6", F: 0.3 }, r: { rx: "thio", T0: 50 } }); p.go(5000); const left = 0.5 * 0.8 / 0.8 - 0.3 * 1.6 / 0.8 / 2; assert.ok(p.R.s.cq.h2o2 < 0.06); assert.ok(p.R.s.cq.s2o3 > left, "at least the excess is left"); assert.ok(E.valueOf(p.c, p.R, "conv") < 60)
});
test("cyclopentenol: a hotter reactor converts more but selects less", () => {
 const at = T => { const p = plant({ a: { comp: "cpd:5.1", cp: 2.812, T }, b: { comp: "cpd:5.1", cp: 2.812, T }, r: { area: 0.5, height: 1, L0: 50, rx: "cpenol", T0: T, Pg: 6 } }); p.go(3000); return quality(REACTIONS.cpenol, p.R.s.cq) }, a = at(95), b = at(125); assert.ok(b.conv > a.conv + 10); assert.ok(b.sel < a.sel - 5)
});
test("pH falls as the reaction uses up NaOH (strong acid and base model)", () => { const p = plant({ ...SAP, r: { ...L1000, rx: "sapon", T0: 25 } }); p.go(10000); near(E.pHOf(p.R.s.c), 14 + Math.log10(p.R.s.cq.naoh), 0.01) });
test("boiling: water at the set pressure holds the temperature and evaporates", () => {
 near(boilAt(1.01325), 100, 0.1); near(boilAt(2), 120.2, 0.4); near(boilAt(5), 151.8, 0.6);                  // steam table: 100, 120.2, 151.8 °C
 const p = plant({ a: { comp: "s2o3:2.2" }, b: { comp: "h2o2:4.4" }, r: { rx: "thio", T0: 60 } }); p.go(2500); near(p.R.s.T, 100, 0.2); assert.ok(p.R.s.evap > 1); assert.ok(p.R.s.boil); assert.ok(E.alarms(p.f).some(a => /BOILING/.test(a.m)))
});
test("extremes: empty, full, strong feeds and stopped flows stay finite", () => {
 for (const o of [{ ...THIO, r: { rx: "thio", L0: 0 } }, { ...THIO, r: { rx: "thio", L0: 100 }, out: 0 }, { a: { comp: "s2o3:10", T: 90 }, b: { comp: "h2o2:10", T: 90 }, r: { rx: "thio", T0: 95 } }, { ...THIO, r: { rx: "thio", L0: 5 }, out: 5 }, { a: { comp: "cpd:10", T: 300, cp: 0.5 }, b: {}, r: { rx: "cpenol", T0: 200, Pg: 20 } }]) for (const model of [{ hyd: "sqrt", pH: "strong", dyn: true }, { hyd: "lin", pH: "smooth" }]) {
  const p = plant(o); p.f.model = model; p.c = E.compile(p.f); E.run(p.f, p.c, 600); const s = p.R.s; for (const k of ["V", "T", "Tj", "c", "cp", "Qr", "Qj"]) assert.ok(isFinite(s[k]), k); for (const k in s.cq) assert.ok(s.cq[k] >= 0 && isFinite(s.cq[k]), k); assert.ok(s.V >= 0 && s.V <= E.vmax(p.R) + 1e-9)
 }
});

/* ---------- plant ---------- */
test("the jacket is a line of its own: its water never reaches the contents", () => { const p = plant({ ...THIO, r: { rx: "thio" }, w: { comp: "nacl:1" } }); p.go(600); near(heldMol(p.R).nacl, 0, 1e-12); assert.equal(p.c.segs.length, 4) });
test("gas pressure pushes the liquid out and holds the feed back", () => {
 const f = E.newSheet("p"), a = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }), v = E.addUnit(f, "valve", 0, 0, { Gmax: 2, open: 50 }), r = E.addUnit(f, "cstr", 0, 0, { Pg: 2 }), w = E.addUnit(f, "valve", 0, 0, { Gmax: 1, open: 50 }), q = E.addUnit(f, "product", 0, 0); E.addStream(f, a, "out", v, "in"); E.addStream(f, v, "out", r, "in1"); E.addStream(f, r, "out1", w, "in"); E.addStream(f, w, "out", q, "in");
 const c = E.compile(f); E.run(f, c, 1); rel(v.s.F, 1, 0.01, "1 bar over 1 L/s per bar"); rel(w.s.F, 0.5 * (2 + 0.0981 * r.s.V / 500), 0.01)
});
test("a reactor project survives the file: composition, strength, reaction, settings", () => {
 const p = plant({ a: { comp: "s2o3:0.8", str: 90 }, b: THIO.b, r: { rx: "thio", Pg: 1, UA: 7, Vj: 80 }, w: {} }), { f, drop } = sanitize(JSON.parse(exportText(p.f))); assert.equal(drop, 0); const r = f.units.find(u => u.type === "cstr"); assert.deepEqual([r.p.rx, r.p.Pg, r.p.UA, r.p.Vj, r.p.tmix], ["thio", 1, 7, 80, 1]); assert.equal(f.units[0].p.comp, "s2o3:0.8"); assert.equal(f.units[0].p.str, 90);
 const raw = JSON.parse(exportText(p.f)); raw.units[0].p.comp = "poison:3"; raw.units.find(u => u.type === "cstr").p.rx = "toString"; const b = sanitize(raw); assert.equal(b.drop, 2); assert.equal(b.f.units[0].p.comp, undefined); assert.equal(b.f.units.find(u => u.type === "cstr").p.rx, "")
});
test("a saved state continues exactly", () => { const p = plant({ ...THIO, r: { rx: "thio" }, w: {} }); p.go(300); const g = JSON.parse(JSON.stringify(p.f)), c = E.compile(g); p.go(200); E.run(g, c, 200); const r = g.units.find(u => u.type === "cstr"); assert.equal(r.s.T, p.R.s.T); assert.deepEqual(r.s.z, p.R.s.z) });
test("checks speak up about what the models do not cover", () => {
 const M = p => E.validate(p.f, E.compile(p.f)).map(i => i.m).join(" | "); assert.match(M(plant({ ...THIO, r: {} })), /no reaction chosen: Thiosulfate and H₂O₂ only mix/); assert.match(M(plant({ a: THIO.a, r: { rx: "thio" } })), /needs H₂O₂/); assert.match(M(plant({ a: { comp: "s2o3:5" }, b: THIO.b, r: { rx: "thio" } })), /above 2.2 mol\/L/);
 assert.match(M(plant({ a: { comp: "s2o3:0.8;nacl:1" }, b: THIO.b, r: { rx: "thio" } })), /Salt takes no part/); assert.doesNotMatch(M(plant({ ...THIO, r: { rx: "thio" } })), /·(?! no )/);
 const f = E.newSheet("t"), a = E.addUnit(f, "feed", 0, 0, { comp: "s2o3:1" }), b = E.addUnit(f, "feed", 0, 0, { comp: "h2o2:1" }), t = E.addUnit(f, "tank", 0, 0); E.addStream(f, a, "out", t, "in1"); E.addStream(f, b, "out", t, "in2"); assert.match(E.validate(f, E.compile(f)).map(i => i.m).join(), /only in a Reactor/)
});
