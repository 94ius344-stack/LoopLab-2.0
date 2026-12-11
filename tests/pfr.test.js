/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Tubular reactor (equipment/pfr.js): energy and material balances, conversion against the tanks-in-series solution,
   adiabatic temperature rise, residence-time behaviour, the cooling-water utility, saving. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { kOf, REACTIONS } from "../src/core/reactions.js";
const volOf = p => p.nt * Math.PI * p.d * p.d / 4 * p.L * 1000;
import { validate } from "../src/flowsheet/validate.js";
import { sanitize, exportText } from "../src/storage/import-export.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} ± ${tol}`);
function rig(p, fp, pH = "strong") {
 const f = E.newSheet("t"); f.model = { hyd: "sqrt", pH, dyn: true, boil: true };
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.1, T: 25, ...fp }), r = E.addUnit(f, "pfr", 0, 0, p), q = E.addUnit(f, "product", 0, 0);
 E.addStream(f, fd, "out", r, "in"); E.addStream(f, r, "out", q, "in"); const c = E.compile(f); E.initAll(f); return { f, c, r, q, fd }
}

test("no reaction: the tube is a counter-current cooler, and heat balances three ways", () => {
 const a = rig({ Tcw: 20, cw: 100 }, { T: 80 }); E.run(a.f, a.c, 2500, 0.1); const s = a.r.s;
 near(s.tau, volOf(a.r.p) / 0.1, 1e-9, "residence time V/F");
 near(0.1 * 4.18 * (80 - s.Tout), s.Qc, 1e-3 * s.Qc, "liquid side = transferred"); near(s.Fc * 4.18 * (s.Tcout - 20), s.Qc, 1e-3 * s.Qc, "water side = transferred");
 assert.ok(s.Tout < 21 && s.Tcout > 22, `counter-current: the liquid leaves near the water inlet temperature (${s.Tout}), the water leaves warmer (${s.Tcout})`);
});
test("second-order saponification: conversion equals the tanks-in-series solution, and approaches plug flow with more cells", () => {
 const R = REACTIONS.sapon, k = kOf(R.steps[0], 25), conv = N => { const b = rig({ rx: "sapon", N, U: 5, Tcw: 25, cw: 100 }, { comp: "etoac:0.05;naoh:0.05" }); E.run(b.f, b.c, 3000, 0.1); return b };
 for (const N of [5, 40]) {
  const b = conv(N), tc = b.r.s.tau / N; let c = 0.05; for (let i = 0; i < N; i++) c = (-1 + Math.sqrt(1 + 4 * k * tc * c)) / (2 * k * tc);
  near(b.r.s.conv, 100 * (1 - c / 0.05), 1e-3, `N = ${N}`); const o = b.r.s.z, a = o.a[N - 1], j = q => a[4 + o.sp.indexOf(q)];
  near(j("naoh") + j("naoac"), 0.05, 1e-6, "sodium in = sodium out"); near(j("etoac") + j("etoh"), 0.05, 1e-6, "acetate in = acetate out"); near(j("naoh"), j("etoac"), 1e-9, "one to one");
  if (N === 40) { const plug = 100 * k * 0.05 * b.r.s.tau / (1 + k * 0.05 * b.r.s.tau); assert.ok(b.r.s.conv < plug && plug - b.r.s.conv < 1, `close below ideal plug flow ${plug}`) }
 }
 assert.ok(conv(40).r.s.conv > conv(5).r.s.conv, "more cells, closer to plug flow, more conversion");
});
test("thiosulfate oxidation: heat of reaction and the adiabatic temperature rise", () => {
 const nu = -REACTIONS.thio.steps[0].nu.s2o3, dH = -REACTIONS.thio.steps[0].dH;
 const a = rig({ rx: "thio", Fcmax: 0, Vs: 0.1, cw: 0 }, { T: 20, F: 0.05, comp: "s2o3:0.2;h2o2:0.4" }); E.run(a.f, a.c, 4000, 0.1); const s = a.r.s, X = s.conv / 100;
 near(s.Tout - 20, 0.2 * X / nu * dH / 4.18, 0.05, "ΔT_ad = c·X·(−ΔH)/cp"); near(s.Qr, 0.05 * 0.2 * X / nu * dH, 0.01, "reaction heat F·c·X·(−ΔH)");
 const b = rig({ rx: "thio", cw: 100, U: 1.5 }, { T: 20, F: 0.05, comp: "s2o3:0.2;h2o2:0.4" }); E.run(b.f, b.c, 4000, 0.1);
 assert.ok(b.r.s.Tout < s.Tout - 10, "cooling takes the heat away"); assert.ok(b.r.s.Tmax > b.r.s.Tout + 2 && b.r.s.zmax < 60, `hot spot in the first part: ${b.r.s.Tmax} at ${b.r.s.zmax} %`);
});
test("a tracer step leaves the tube around one residence time later", () => {
 const a = rig({ N: 20 }, { x: 0 }); E.run(a.f, a.c, 100, 0.1); a.fd.p.x = 1; const tau = a.r.s.tau, seen = [];
 for (const t of [0.5, 1, 2]) { E.run(a.f, a.c, t * tau - (seen.length ? [0.5, 1, 2][seen.length - 1] * tau : 0), 0.1); seen.push(a.r.s.z.a[19][3]) }
 assert.ok(seen[0] < 0.05, `at τ/2: ${seen[0]}`); assert.ok(seen[1] > 0.2 && seen[1] < 0.7, `at τ (the line before the tube adds a little lag): ${seen[1]}`); assert.ok(seen[2] > 0.97, `at 2τ: ${seen[2]}`);
});
test("cooling water: the signal sets its flow, and it stops with the utility", () => {
 const a = rig({ cw: 40, Fcmax: 2 }, { T: 60 }); E.run(a.f, a.c, 1, 0.1); near(a.r.s.Fc, 0.8, 1e-12, "40 % of 2 L/s");
 a.f.s = a.f.s || {}; a.f.s.util = { cw: false }; E.run(a.f, a.c, 1, 0.1); assert.equal(a.r.s.Fc, 0, "utility lost");
});
test("checks, saving and reopening", () => {
 const f = E.newSheet("t"), r = E.addUnit(f, "pfr", 0, 0, { rx: "thio", L: 30, d: 0.05, nt: 4, N: 30 }), c = E.compile(f);
 assert.ok(validate(f, c).some(i => i.id === r.id && i.l === "err"), "an unconnected tube is an error");
 const g = sanitize(JSON.parse(exportText(f))).f.units[0].p; assert.equal(g.rx, "thio"); assert.equal(g.L, 30); assert.equal(g.nt, 4); assert.equal(g.N, 30);
});
