/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Distillation column (equipment/column.js) and its vapour–liquid equilibrium (physics/vle.js).
   Reference values: normal boiling points and heats of vaporisation from the NIST WebBook (ethanol Tboil 351.5 ± 0.2 K,
   ΔvapH 38.56 kJ/mol; methanol 337.8 ± 0.3 K, 35.21 kJ/mol); the ethanol–water azeotrope at 1 atm, 0.894 mol/mol ethanol
   at 78.15 °C (the commonly quoted measured value). The column checks are balances and trends, not plant data. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { valueOf } from "../src/core/points.js";
import { VOLATILE, bubble, hvap, gammas } from "../src/physics/vle.js";
import { sanitize, exportText } from "../src/storage/import-export.js";
import { equip } from "../src/equipment/registry.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} ± ${tol}`);
const P1 = 1.01325, tb = x => bubble(x, 0, P1, 360);

test("VLE: pure components boil at their normal boiling points", () => {
 near(tb([1, 0, 0]).T - 273.15, 100, 0.05, "water");
 near(tb([0, 1, 0]).T, 351.5, 0.3, "ethanol");
 near(tb([0, 0, 1]).T, 337.8, 0.5, "methanol");
 // dissolved salt lowers the vapour pressure: the boiling point rises (ideal: 1 mol per 55.5 mol water ≈ +0.5 K)
 const w = bubble([55.51, 0, 0], 1, P1, 373).T - tb([1, 0, 0]).T; assert.ok(w > 0.4 && w < 0.6, `boiling point elevation ${w}`)
});
test("VLE: heats of vaporisation at the normal boiling points", () => {
 near(hvap("h2o", 373.15) / 1000, 40.66, 0.02, "water");
 near(hvap("etoh", 351.5) / 1000, 38.56, 0.1, "ethanol");
 near(hvap("meoh", 337.7) / 1000, 35.21, 0.1, "methanol");
});
test("VLE: ethanol–water has its minimum-boiling azeotrope near 0.894 mol/mol at 78.15 °C", () => {
 const f = x => { const r = tb([1 - x, x, 0]); return r.K[1] - 1 };     // y = x where K = 1
 let lo = 0.6, hi = 0.99; assert.ok(f(lo) > 0 && f(hi) < 0, "K of ethanol crosses 1");
 for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m }
 near(lo, 0.894, 0.02, "azeotropic composition"); near(tb([1 - lo, lo, 0]).T - 273.15, 78.15, 0.3, "azeotropic temperature");
 // positive deviation from Raoult: both activity coefficients above 1, ethanol strongly so when dilute
 const g = gammas(351, [0.99, 0.01, 0]); assert.ok(g[0] >= 1 && g[1] > 3, `γ ${g}`);
 assert.deepEqual(VOLATILE, ["h2o", "etoh", "meoh"]);
});

/* feed → column; distillate and bottoms each through a valve on level control to a product */
function plant(o = {}) {
 const f = E.newSheet("col"); f.model = { hyd: "sqrt", pH: "eq", dyn: true, boil: true };
 const A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: o.F ?? 0.05, T: o.T ?? 70, comp: o.comp ?? "etoh:2" }), C = E.addUnit(f, "column", 0, 0, { N: 8, nf: 4, ...(o.p || {}) });
 const vd = E.addUnit(f, "valve", 0, 0, { Gmax: 0.5, open: 0 }), pd = E.addUnit(f, "product", 0, 0), vb = E.addUnit(f, "valve", 0, 0, { Gmax: 2, open: 0 }), pb = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", C, "feed"); E.addStream(f, C, "dist", vd, "in"); E.addStream(f, vd, "out", pd, "in"); E.addStream(f, C, "bot", vb, "in"); E.addStream(f, vb, "out", pb, "in");
 const loop = (at, v) => { const t = E.addUnit(f, "tx", 0, 0, { k: "LT", v: "L", tg: C.id, at, lo: 0, hi: 100 }), k = E.addUnit(f, "pid", 0, 0, {}); Object.assign(k.p, { mode: "AUTO", sp: 50, nosp: false, action: "direct", kc: 3, ti: 300 }); E.addSignal(f, t, "out", k, "pv"); E.addSignal(f, k, "op", v, "op") };
 if (o.ctl !== false) { loop("drum", vd); loop("bot", vb) }
 const c = E.compile(f); E.initAll(f); return { f, c, C, A }
}
/* totals in the column: g of liquid and mol of each substance */
const held = C => { const s = C.s, M = s.comps.map(k => k === "h2o" ? 18.015 : k === "etoh" ? 46.069 : k === "meoh" ? 32.042 : 58.44), q = {}; let m = 0; for (const z of s.st) z.n.forEach((v, i) => { m += v * M[i]; q[s.comps[i]] = (q[s.comps[i]] || 0) + v }); return { m, q } };
/* what leaves is taken at the column outlets (equipment/column.js outlet), before the pipes behind them hold it up */
function runBal(x, sec) {
 const { f, c, C } = x, io = () => c.io[C.id], dt = 0.1, m = equip("column"); E.run(f, c, dt); const b0 = held(C); let mi = 0, mo = 0; const qi = {}, qo = {};
 for (let i = 0; i < sec / dt; i++) {
  const o = { dist: m.outlet(C, "dist", "eq").cq, bot: m.outlet(C, "bot", "eq").cq }; E.run(f, c, dt);
  for (const g of io().ins) { mi += g.F * 1000 * dt; for (const k in g.out.cq || {}) qi[k] = (qi[k] || 0) + g.F * g.out.cq[k] * dt }
  for (const g of io().outs) { mo += g.F * 1000 * dt; const q = o[g.a.port]; for (const k in q) qo[k] = (qo[k] || 0) + g.F * q[k] * dt }
 }
 return { b0, b1: held(C), mi, mo, qi, qo }
}

test("column: mass and every substance balance; ethanol goes up, water down", () => {
 const x = plant({ comp: "etoh:2;nacl:0.1" }), r = runBal(x, 2400);
 near(r.mi - r.mo - (r.b1.m - r.b0.m), 0, 1e-6 * r.mi, "mass, g");
 for (const k of ["etoh", "nacl"]) near((r.qi[k] || 0) - (r.qo[k] || 0) - (r.b1.q[k] - r.b0.q[k]), 0, 1e-3 * r.qi[k], k);   // outlet composition sampled once per step, the column takes it per substep
 const v = k => valueOf(x.c, x.C, k), feedX = 2 / (2 + (1000 - 2 * 46.069 - 0.1 * 58.44) / 18.015 + 0.1) * 100;
 assert.ok(v("xD") > 5 * feedX && v("xB") < feedX, `xD ${v("xD")} > feed ${feedX} > xB ${v("xB")}`);
 assert.ok(v("Tt") < v("Tb"), "the top is colder than the bottom");
 const d = x.c.io[x.C.id].outs.find(g => g.a.port === "dist"); assert.ok(!(d.out.cq.nacl > 0), "salt does not evaporate");
});
test("column: more reflux at the same duty gives purer distillate, never past the azeotrope", () => {
 const xd = rr => { const x = plant({ comp: "etoh:4", p: { rr, Qmax: 150, qr: 60, Rmax: 0.2 } }); E.run(x.f, x.c, 4000); return valueOf(x.c, x.C, "xD") };
 const lo = xd(10), hi = xd(30); assert.ok(hi > lo + 1, `xD ${lo} → ${hi}`); assert.ok(hi < 89.6, `below the azeotrope: ${hi}`);
});
test("column: a cold column without duty does not boil; with duty it warms from the bottom up", () => {
 const x = plant({ ctl: false, p: { qr: 0 } }); E.run(x.f, x.c, 300); const s = x.C.s;
 assert.equal(s.Vb, 0); assert.ok(s.st[1].T - 273.15 < 25, "top stays cold");
 x.C.p.qr = 100; let t = 0; while (!(s.Vb > 0) && t < 1500) { E.run(x.f, x.c, 1); t++ }
 assert.ok(s.Vb > 0 && s.T > 99, `boils at the bubble point of the sump: ${s.T} °C after ${t} s`); assert.ok(s.st[1].T - 273.15 < 30, "the top is still cold when the sump starts to boil");
});
test("column: without cooling the vapour goes to the vent; outlets never give more than they hold", () => {
 const x = plant({ ctl: false, p: { qc: 0, D0: 0, qr: 100 } }); x.f.units.filter(u => u.type === "valve")[0].p.open = 100; E.run(x.f, x.c, 1500); const s = x.C.s;
 assert.ok(s.vent > 0 && s.venting, "vented"); const d = x.c.io[x.C.id].outs.find(g => g.a.port === "dist"); assert.ok(d.F <= 1e-9, `empty drum, no distillate: ${d.F}`);
 assert.ok(s.st.every(z => z.n.every(v => v >= 0)), "no negative amounts");
});
test("column: transmitters read where they are placed; points; a saved project keeps the column", () => {
 const x = plant(); E.run(x.f, x.c, 1800); const txs = x.f.units.filter(u => u.type === "tx");
 near(txs[0].s.tv, x.C.s.LD, 0.01, "drum level"); near(txs[1].s.tv, x.C.s.LB, 0.01, "sump level");   // read before this step's holdup update
 const t = E.addUnit(x.f, "tx", 0, 0, { k: "TT", v: "T", tg: x.C.id, at: "ctl", lo: 0, hi: 150 }); const c = E.compile(x.f); E.run(x.f, c, 0.1);
 near(t.s.tv, x.C.s.st[x.C.p.ct].T - 273.15, 0.5, "control tray temperature");
 for (const k of ["Tt", "Tc", "Tb", "LD", "LB", "xD", "xB", "Qr", "Qc", "Vb", "R", "Fs", "vent"]) assert.ok(Number.isFinite(valueOf(c, x.C, k)), k);
 const g = sanitize(JSON.parse(exportText(x.f))).f, C2 = g.units.find(u => u.type === "column"), t2 = g.units.find(u => u.tag === t.tag);
 assert.equal(C2.p.N, 8); assert.equal(C2.p.nf, 4); assert.equal(t2.p.at, "ctl");
});
