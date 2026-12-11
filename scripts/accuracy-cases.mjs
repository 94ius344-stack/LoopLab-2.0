/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Accuracy study. Each case builds a small plant with the engine, runs it and compares the result with a reference.
   Part F (formulas): the reference is the equation the model states, worked out by hand. This shows how exactly the
     code solves its own equations. A tolerance is given; tests/accuracy-study.test.js checks it.
   Part X (cross-check): the reference is a separate program written apart from the engine.
   Part R (real world): the reference is measured or handbook data. This shows the error of the model itself:
     what LoopLab leaves out or simplifies. These cases have no pass mark; they report the size of the gap.
   The references are never taken from a LoopLab run. Used by scripts/accuracy-report.mjs. */
import * as E from "../src/engine.js";
import { REACTIONS, kOf } from "../src/core/reactions.js";
import { SUBSTANCES } from "../src/core/substances.js";
import { boilAt } from "../src/physics/reactor.js";
import { pHOf } from "../src/core/constants.js";
import { CHEMICALS } from "../src/core/chemicals.js";

const LIN = { hyd: "lin", pH: "smooth", dyn: true }, SQ = { hyd: "sqrt", pH: "strong", dyn: true };
const R = (app, ref, unit, extra = {}) => ({ app, ref, unit, ...extra });

/* ---------- plants ---------- */
/* water 1 L/s at 20 °C through a 418 kW heater holding 20 L (τ = 20 s); TT-1 0–200 °C; pipes hold 0.1 L */
function heaterLoop(o = {}) {
 const f = E.newSheet("v"); f.model = LIN;
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 20, cp: 4.18 }, "Water"), h = E.addUnit(f, "heater", 150, 0, { Qmax: 418, q: 30, vol: 20 }, "E-1"), pr = E.addUnit(f, "product", 300, 0, {}, "Out");
 const si = E.addStream(f, fd, "out", h, "in"), so = E.addStream(f, h, "out", pr, "in"); si.vol = so.vol = 0.1;
 const tt = E.addUnit(f, "tx", 220, -60, { k: "TT", v: "T", tg: so.id, lo: 0, hi: 200 }, "TT-1");
 const c = E.addUnit(f, "pid", 150, -120, { kc: o.kc ?? 1, ti: o.ti ?? 20, td: 0, action: "reverse", mode: "MAN", op: 30, sp: 50 }, "TIC-1");
 E.addSignal(f, tt, "out", c, "pv"); E.addSignal(f, c, "op", h, "q"); E.initAll(f); const cmp = E.compile(f); E.run(f, cmp, 600);
 return { f, h, so, c, run: s => E.run(f, cmp, s) }
}
/* pure integrator: supply → LV-1 → TK-1 (2000 L) → metering pump 6 L/s; LIC-1 moves LV-1 */
function integrator(tx = {}, pid = {}) {
 const f = E.newSheet("I");
 const s = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }, "Supply"), v = E.addUnit(f, "valve", 100, 0, { Gmax: 4, open: 50 }, "LV-1"), t = E.addUnit(f, "tank", 200, 100, { area: 1, height: 2, L0: 50 }, "TK-1"), p = E.addUnit(f, "pump", 300, 200, { st: "pd", Fpd: 6 }, "P-1"), o = E.addUnit(f, "product", 400, 200, {}, "Out");
 E.addStream(f, s, "out", v, "in"); E.addStream(f, v, "out", t, "in1"); E.addStream(f, t, "out1", p, "in"); E.addStream(f, p, "out", o, "in");
 const lt = E.addUnit(f, "tx", 250, 50, { k: "LT", v: "L", lo: 0, hi: 100, tg: t.id, ...tx }, "LT-1"), c = E.addUnit(f, "pid", 100, 100, { sp: 50, kc: 1, ti: 0, action: "reverse", op: 50, trk: false, mode: "MAN", ...pid }, "LIC-1");
 E.addSignal(f, lt, "out", c, "pv"); E.addSignal(f, c, "op", v, "op");
 const g = structuredClone(f), cg = E.compile(g), F = x => { E.byTag(g, "LIC-1").p.op = x; E.run(g, cg, 1); return E.byTag(g, "LV-1").s.F }, kF = (F(52) - F(48)) / 4, op0 = 50 + (6 - F(50)) / kF;
 c.p.op = op0; E.initState(c, true); return { f, c, lt, t, k: kF / 20, op0, cmp: E.compile(f) }
}
/* two fixed-flow feeds → mixer → open valve → product */
function mixer(a, b) {
 const f = E.newSheet("m"); f.model = { hyd: "sqrt", pH: "strong", dyn: true };
 const A = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, ...a }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", T: 20, ...b }), m = E.addUnit(f, "mixer", 0, 0), v = E.addUnit(f, "valve", 0, 0, { Gmax: 40, open: 100 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", m, "in1"); E.addStream(f, B, "out", m, "in2"); E.addStream(f, m, "out", v, "in"); E.addStream(f, v, "out", p, "in");
 E.run(f, E.compile(f), 120); return m
}
/* pressure feed → valve → product at 0 barg */
function line(model, P, G = 10, open = 100, ch = "lin") {
 const f = E.newSheet("t"); if (model) f.model = model;
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "P", P }), v = E.addUnit(f, "valve", 100, 0, { Gmax: G, open, ch }), pr = E.addUnit(f, "product", 200, 0, { P: 0 });
 E.addStream(f, fd, "out", v, "in"); E.addStream(f, v, "out", pr, "in"); const c = E.compile(f); E.run(f, c, 2); return c.segs[0].F
}
/* exact flow of a square-root valve (flow coefficient Gv) in series with the two pipe runs (2/1000 bar per L/s) */
const sqrtFlow = (D, Gv) => { const A = 1 / (Gv * Gv), B = 2 / 1000; return 2 * D / (B + Math.sqrt(B * B + 4 * A * D)) };
/* two feeds → stirred reactor → metering pump → product, optional cooling water through the jacket */
function reactor(o = {}) {
 const f = E.newSheet("r"); f.model = SQ;
 const A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, ...o.a }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 20, ...o.b });
 const Rr = E.addUnit(f, "cstr", 0, 0, { tmix: 1, ...o.r }), out = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: o.out ?? (A.p.F + B.p.F) }), P = E.addUnit(f, "product", 0, 0, {});
 E.addStream(f, A, "out", Rr, "in1"); E.addStream(f, B, "out", Rr, "in2"); E.addStream(f, Rr, "out1", out, "in"); const sp = E.addStream(f, out, "out", P, "in"); let W = null;
 if (o.w) { W = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 15, ...o.w }); const Q = E.addUnit(f, "product", 0, 0, {}); E.addStream(f, W, "out", Rr, "jin"); E.addStream(f, Rr, "jout", Q, "in") }
 const c = E.compile(f); return { f, c, A, B, R: Rr, W, out, sp, go: s => E.run(f, c, s) }
}
const THIO = { a: { comp: "s2o3:0.8" }, b: { comp: "h2o2:1.6" } }, SAP = { a: { comp: "etoac:0.1", T: 25 }, b: { comp: "naoh:0.1", T: 25, pH: 13 } }, L1000 = { area: 1, height: 2, L0: 50 };
/* ideal jacketed stirred tank, classic Runge–Kutta 4, written apart from the engine */
function ideal({ F, V, cA, cB, Tf, T0, UA, Fj, Vj, Tw, k0, Ea, H, nuB }, secs, every, cut = {}) {
 let y = [0, 0, T0, T0]; const h = 0.05, out = [], g = (y, t) => { const on = !(t >= cut.feed) ? F : 0, w = !(t >= cut.water) ? Fj : 0, r = k0 * Math.exp(-Ea / (8.314462618e-3 * (y[2] + 273.15))) * y[0] * y[1], Q = UA * (y[2] - y[3]); return [on / V * (cA - y[0]) - r, on / V * (cB - y[1]) - nuB * r, on / V * (Tf - y[2]) + (H * r - Q / V) / 4.18, w / Vj * (Tw - y[3]) + Q / (Vj * 4.18)] };
 const ad = (a, b, s) => a.map((v, i) => v + s * b[i]);
 for (let i = 0; i < Math.round(secs / h); i++) { const t = i * h, a = g(y, t), b = g(ad(y, a, h / 2), t), c = g(ad(y, b, h / 2), t), d = g(ad(y, c, h), t); y = y.map((v, j) => v + h / 6 * (a[j] + 2 * b[j] + 2 * c[j] + d[j])); if ((i + 1) % Math.round(every / h) === 0) out.push(y.slice()) } return out
}

/* ---------- cases ---------- */
export const CASES = [
 /* ===== F: against the model's own formulas ===== */
 { id: "F1", part: "F", area: "Heat and flow", title: "Heater outlet: ΔT = Q / (F·cp)", ref: "30 % of 418 kW into 1 L/s of water, cp 4.18: 125.4 / 4.18 = 30.0 K", tol: 0.05,
   run() { const L = heaterLoop(); return R(L.so.s.T - 20, 30, "K") } },
 { id: "F2", part: "F", area: "Heat and flow", title: "First-order lag of a heater (τ = V/F)", ref: "T(τ) = 50 + 20·(1 − e⁻¹) = 62.64 °C after a 20 % duty step, τ = 20 s", tol: 0.3,
   run() { const L = heaterLoop(); L.c.p.op = 50; L.run(20); return R(L.so.s.T, 50 + 20 * (1 - Math.exp(-1)), "°C", { note: "the 0.1 L pipes add a small extra lag" }) } },
 { id: "F3", part: "F", area: "Heat and flow", title: "Tank mass balance: V grows by (Fin − Fout)·t", ref: "2 L/s in, no outlet, 100 s: +200 L", tol: 0.01,
   run() { const f = E.newSheet("m"); f.model = LIN; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2 }), k = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0: 20 });
     E.addStream(f, a, "out", k, "in1"); E.initAll(f); const c = E.compile(f); E.run(f, c, 1); const V0 = k.s.V; E.run(f, c, 100); return R(k.s.V - V0, 200, "L") } },
 { id: "F4", part: "F", area: "Heat and flow", title: "Stirred tank answers a feed temperature step with τ = V/F", ref: "T(τ) = 20 + 40·(1 − e⁻¹) = 45.28 °C", tol: 0.3,
   run() { const f = E.newSheet("x"); f.model = LIN; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 20 }), k = E.addUnit(f, "tank", 100, 0, { area: 1, height: 3, L0: 30, T0: 20 }), v = E.addUnit(f, "valve", 200, 80, { st: "hand", open: 100, Gmax: 10 }), p = E.addUnit(f, "product", 300, 80, {});
     E.addStream(f, a, "out", k, "in1"); E.addStream(f, k, "out1", v, "in"); E.addStream(f, v, "out", p, "in"); E.initAll(f); const c = E.compile(f); E.run(f, c, 1); for (let i = 0; i < 200 && Math.abs(k.s.Fin - k.s.Fout) > 1e-4; i++) E.run(f, c, 100);
     a.p.T = 60; E.run(f, c, Math.round(k.s.V / k.s.Fout * 10) / 10); return R(k.s.T, 20 + 40 * (1 - Math.exp(-1)), "°C") } },
 { id: "F5", part: "F", area: "Heat and flow", title: "Mixing two liquids of different heat capacity", ref: "1 L/s water (cp 4.18, 20 °C) + 1 L/s oil (cp 2.0, 80 °C): T = Σ F·cp·T / Σ F·cp = 39.42 °C", tol: 0.01,
   run() { const m = mixer({ F: 1, cp: 4.18, T: 20 }, { F: 1, cp: 2.0, T: 80 }); return R(m.s.T, (4.18 * 20 + 2.0 * 80) / 6.18, "°C") } },
 { id: "F6", part: "F", area: "Heat and flow", title: "Valve, square-root law: F = G·f(x)·√ΔP", ref: "G 10 L/s at 1 bar, fully open, 4 bar across valve and pipes: a·F² + b·F = ΔP solved exactly = 19.61 L/s", tol: 1e-4,
   run() { return R(line(SQ, 4), sqrtFlow(4, 10), "L/s") } },
 { id: "F7", part: "F", area: "Heat and flow", title: "Linear trim at 50 % open", ref: "f(x) = x: same line, half the flow coefficient", tol: 1e-4,
   run() { return R(line(SQ, 4, 10, 50), sqrtFlow(4, 5), "L/s") } },
 { id: "F8", part: "F", area: "Heat and flow", title: "Equal-percentage trim at 50 % open", ref: "f(x) = 50^(x−1) = 0.1414 of full flow coefficient", tol: 1e-4,
   run() { return R(line(SQ, 4, 10, 50, "eq"), sqrtFlow(4, 10 * Math.pow(50, -0.5)), "L/s") } },

 { id: "F9", part: "F", area: "Chemistry", title: "Dilution in a mixer", ref: "1 L/s of 1 mol/L salt + 3 L/s water = 0.25 mol/L", tol: 1e-6,
   run() { const m = mixer({ F: 1, comp: "nacl:1" }, { F: 3 }); return R(m.s.cq.nacl, 0.25, "mol/L") } },
 { id: "F10", part: "F", area: "Chemistry", title: "Tank wash-in follows the exponential", ref: "1000 L tank, 2 L/s of 1 mol/L: c(500 s) = 1 − e^(−1) = 0.632 mol/L", tol: 0.003,
   run() { const f = E.newSheet("t"); f.model = SQ; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, comp: "nacl:1" }), t = E.addUnit(f, "tank", 0, 0, { L0: 50 }), q = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: 2 }), p = E.addUnit(f, "product", 0, 0);
     const s = E.addStream(f, a, "out", t, "in1"); s.vol = 0.5; E.addStream(f, t, "out1", q, "in"); E.addStream(f, q, "out", p, "in"); const c = E.compile(f); E.run(f, c, 500); return R(t.s.cq.nacl, 1 - Math.exp(-1), "mol/L", { note: "pump run-up and the pipe cost a few seconds" }) } },
 { id: "F11", part: "F", area: "Chemistry", title: "Heat of neutralisation in a mixer", ref: "1 mol/L HCl + 1 mol/L NaOH, 1 L/s each: 0.5 mol/L water formed × 55.815 kJ/mol / 4.18 = +6.68 K", tol: 1e-4,
   run() { const m = mixer({ F: 1, comp: "hcl:1" }, { F: 1, comp: "naoh:1" }); return R(m.s.T - 20, 0.5 * 55.815 / 4.18, "K") } },
 { id: "F12", part: "F", area: "Chemistry", title: "pH of a neutralised mixture with excess acid", ref: "1 L/s of 1 mol/L HCl + 0.5 L/s of 1 mol/L NaOH: [H⁺] = 1/3 mol/L, pH = 0.477", tol: 1e-4,
   run() { const m = mixer({ F: 1, comp: "hcl:1" }, { F: 0.5, comp: "naoh:1" }); return R(pHOf(m.s.c), -Math.log10(0.5 / 1.5), "pH") } },
 { id: "F13", part: "F", area: "Chemistry", title: "pH at the equivalence point", ref: "equal amounts of strong acid and base: pH 7.000", tol: 1e-4,
   run() { const m = mixer({ F: 1, comp: "hcl:1" }, { F: 1, comp: "naoh:1" }); return R(pHOf(m.s.c), 7, "pH") } },
 { id: "F14", part: "F", area: "Reactor", title: "Saponification in a stirred tank: conversion", ref: "ideal stirred tank, 2nd order: (c₀ − c)/τ = k·c², 1 L/s into 1000 L at 25 °C", tol: 0.01, rel: true,
   run() { const k = 1.001e7 * Math.exp(-45.38 / (8.314462618e-3 * 298.15)), p = reactor({ a: { ...SAP.a, F: 0.5 }, b: { ...SAP.b, F: 0.5 }, r: { ...L1000, rx: "sapon", T0: 25 } }); p.go(8000);
     const tau = p.R.s.V / 1, c = (-1 + Math.sqrt(1 + 4 * k * tau * 0.05)) / (2 * k * tau); return R(E.valueOf(p.c, p.R, "conv"), 100 * (1 - c / 0.05), "%") } },
 { id: "F15", part: "F", area: "Reactor", title: "Cyclopentenol reactor: steady concentration of the feed", ref: "three rate equations of the benchmark, solved by hand at the reactor temperature", tol: 0.01, rel: true,
   run() { const p = reactor({ a: { comp: "cpd:5.1", cp: 2.812, T: 105 }, b: { comp: "cpd:5.1", cp: 2.812, T: 105 }, r: { area: 0.5, height: 1, L0: 50, rx: "cpenol", T0: 110, Pg: 4 } }); p.go(5000);
     const T = p.R.s.T, K1 = 1.287e12 / 3600 * Math.exp(-9758.3 / (T + 273.15)), K3 = 9.043e9 / 3600 * Math.exp(-8560 / (T + 273.15)), tau = p.R.s.V / 1, b = K1 + 1 / tau, A = (-b + Math.sqrt(b * b + 4 * K3 * 5.1 / tau)) / (2 * K3);
     return R(p.R.s.cq.cpd, A, "mol/L") } },
 { id: "F16", part: "F", area: "Reactor", title: "Cooled reactor: heat made = heat carried away", ref: "586.2 kJ/mol × thiosulfate used = feed heat-up + jacket water heat-up", tol: 1e-4, rel: true,
   run() { const p = reactor({ ...THIO, r: { rx: "thio", T0: 50 }, w: {} }); p.go(8000); const X = 0.4 - p.sp.s.cq.s2o3; return R(586.2 * X, 4.18 * (p.sp.s.T - 20) + 4.18 * (p.R.s.Tj - 15), "kW", { note: "both sides calculated from values measured outside the reactor" }) } },

 { id: "F17", part: "F", area: "Control", title: "Level as a pure integrator: ramp after an output step", ref: "slope = k′·Δop, k′ from the valve gain and 20 L per % of level", tol: 0.02, rel: true,
   run() { const { f, c, t, k, op0, cmp } = integrator(); E.run(f, cmp, 5); const L0 = t.s.V / 20; c.p.op = op0 + 5; E.run(f, cmp, 60); return R(t.s.V / 20 - L0, k * 5 * 60, "%") } },
 { id: "F18", part: "F", area: "Control", title: "P-only control leaves an offset", ref: "heater loop, Kc 2, bias 30 %, SP 80 °C: PV = (20 + 30 + 80) / 2 = 65.0 °C", tol: 0.05,
   run() { const L = heaterLoop({ kc: 2, ti: 0 }); L.c.p.mode = "AUTO"; L.c.p.sp = 80; L.run(600); return R(L.so.s.T, 65, "°C") } },
 { id: "F19", part: "F", area: "Control", title: "PI control with Ti = τ: first-order closed loop", ref: "τcl = τ/(Kc·K) = 40 s; SP 50 → 60 °C: PV(40 s) = 56.32 °C", tol: 0.3,
   run() { const L = heaterLoop({ kc: 1, ti: 20 }); L.c.p.mode = "AUTO"; L.run(1); L.c.p.sp = 60; L.run(40); return R(L.so.s.T, 50 + 10 * (1 - Math.exp(-1)), "°C") } },
 { id: "F20", part: "F", area: "Control", title: "PI removes the offset", ref: "same loop after 600 s: PV = SP = 60.00 °C", tol: 0.01,
   run() { const L = heaterLoop({ kc: 1, ti: 20 }); L.c.p.mode = "AUTO"; L.run(1); L.c.p.sp = 60; L.run(600); return R(L.so.s.T, 60, "°C") } },
 { id: "F21", part: "F", area: "Control", title: "Transmitter dead time", ref: "reading = true value 12 s earlier (largest difference over 60 s)", tol: 0,
   run() { const { f, c, lt, op0, cmp } = integrator({ dead: 12 }), H = []; E.run(f, cmp, 20); c.p.op = op0 + 10; let m = 0; for (let i = 0; i < 600; i++) { E.step(f, cmp, 0.1); H.push(lt.s.tv); if (i >= 120) m = Math.max(m, Math.abs(lt.s.v - H[i - 120])) } return R(m, 0, "%") } },
 { id: "F22", part: "F", area: "Control", title: "Transmitter damping: 63.2 % after one time constant", ref: "10 % step, damping 20 s: 6.32 % after 20 s", tol: 0.2,
   run() { const { f, lt, t, cmp } = integrator({ damp: 20 }); E.run(f, cmp, 5); const v0 = lt.s.v; t.s.V += 200; E.run(f, cmp, 20); return R(lt.s.v - v0, 10 * (1 - Math.exp(-1)), "%") } },
 { id: "F23", part: "F", area: "Control", title: "Transmitter noise: standard deviation", ref: "noise set to 0.5 % (1 σ)", tol: 0.015,
   run() { const { f, lt, cmp } = integrator({ noise: 0.5 }); E.run(f, cmp, 60); let s = 0; const n = 60000; for (let i = 0; i < n; i++) { E.step(f, cmp, 0.1); s += (lt.s.v - lt.s.tv) ** 2 } return R(Math.sqrt(s / n), 0.5, "%") } },
 { id: "F24", part: "F", area: "Control", title: "Stability limit of an integrator with 20 s dead time", ref: "textbook: Ku = π / (2·k′·θ); the app value is found by simulation (oscillation neither grows nor dies)", tol: 0.1, rel: true,
   run() { const th = 20, { k } = integrator(), swing = kc => { const { f, c, t, cmp } = integrator({ dead: th }, { kc }); E.run(f, cmp, 30); c.p.mode = "AUTO"; E.run(f, cmp, 1); t.s.V += 2; const A = [0, 0]; for (let i = 0; i < 8000; i++) { E.step(f, cmp, 0.1); const j = i < 2000 ? 0 : i >= 6000 ? 1 : -1; if (j >= 0) A[j] = Math.max(A[j], Math.abs(t.s.V / 20 - 50)) } return A[1] / A[0] };
     const ref = Math.PI / (2 * k * th); let lo = 0.5 * ref, hi = 1.5 * ref; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (swing(m) > 1) hi = m; else lo = m } return R((lo + hi) / 2, ref, "Kc", { note: "the textbook formula leaves out the 0.1 s step and the small valve and pipe lags" }) } },

 /* ===== X: against a separate program ===== */
 { id: "X1", part: "X", area: "Reactor", title: "Reactor start-up, loss of cooling and feed stop: temperature", ref: "separate Runge–Kutta 4 program of the same equations; largest difference over 4000 s", tol: 0.6,
   run() { const r = { area: 0.5, height: 1.5, L0: 60, rx: "thio", T0: 40, UA: 5, Vj: 60, tmix: 1 }, p = reactor({ ...THIO, r, w: {} }); for (const s of p.f.streams) s.vol = 0.5;
     const V = 450, Q = ideal({ F: 1, V, cA: 0.4, cB: 0.8, Tf: 20, T0: 40, UA: 5 * V / 750, Fj: 1, Vj: 60, Tw: 15, k0: 2.13e10, Ea: 68.5, H: 586.2, nuB: 2 }, 4000, 100, { water: 2500, feed: 3000 }); let m = 0, at = 0;
     for (let i = 0; i < 40; i++) { if (i === 25) p.W.p.F = 0; if (i === 30) { p.A.p.F = p.B.p.F = 0; p.out.p.Fpd = 0 } p.go(100); const d = Math.abs(p.R.s.T - Q[i][2]); if (d > m) { m = d; at = (i + 1) * 100 } }
     return R(m, 0, "K", { note: `largest at ${at} s; the app mixes feed in over 1 s and has pipe hold-up, the program does not` }) } },
 { id: "X2", part: "X", area: "Reactor", title: "Reactor peak temperature after loss of cooling", ref: "same separate program: highest temperature in the run", tol: 0.6,
   run() { const r = { area: 0.5, height: 1.5, L0: 60, rx: "thio", T0: 40, UA: 5, Vj: 60, tmix: 1 }, p = reactor({ ...THIO, r, w: {} }); for (const s of p.f.streams) s.vol = 0.5;
     const V = 450, Q = ideal({ F: 1, V, cA: 0.4, cB: 0.8, Tf: 20, T0: 40, UA: 5 * V / 750, Fj: 1, Vj: 60, Tw: 15, k0: 2.13e10, Ea: 68.5, H: 586.2, nuB: 2 }, 4000, 100, { water: 2500, feed: 3000 }); let m = 0;
     for (let i = 0; i < 40; i++) { if (i === 25) p.W.p.F = 0; if (i === 30) { p.A.p.F = p.B.p.F = 0; p.out.p.Fpd = 0 } p.go(100); m = Math.max(m, p.R.s.T) } return R(m, Math.max(...Q.map(y => y[2])), "°C") } },

 /* ===== R: against real-world data ===== */
 { id: "R1", part: "R", area: "Water properties", title: "Boiling point of water at 1.013 bar(a)", ref: "steam tables (IAPWS-IF97): 99.97 °C", src: "IAPWS-IF97",
   run() { return R(boilAt(1.01325), 99.97, "°C") } },
 { id: "R2", part: "R", area: "Water properties", title: "Boiling point of water at 2 bar(a)", ref: "steam tables: 120.21 °C", src: "IAPWS-IF97",
   run() { return R(boilAt(2), 120.21, "°C") } },
 { id: "R3", part: "R", area: "Water properties", title: "Boiling point of water at 5 bar(a)", ref: "steam tables: 151.83 °C", src: "IAPWS-IF97",
   run() { return R(boilAt(5), 151.83, "°C") } },
 { id: "R4", part: "R", area: "Water properties", title: "Latent heat of evaporation at 100 °C", ref: "steam tables: 2256.4 kJ/kg", src: "IAPWS-IF97",
   run() { return R(2257, 2256.4, "kJ/kg", { note: "LoopLab uses the 100 °C value at every pressure; at 5 bar(a) the real value is 2107.4 kJ/kg (7 % lower)" }) } },
 { id: "R5", part: "R", area: "Water properties", title: "Density of water at 20 °C", ref: "0.9982 kg/L", src: "IAPWS-95",
   run() { return R(1, 0.9982, "kg/L", { note: "LoopLab uses 1 kg/L for every liquid" }) } },
 { id: "R6", part: "R", area: "Water properties", title: "Density of water at 80 °C", ref: "0.9718 kg/L", src: "IAPWS-95",
   run() { return R(1, 0.9718, "kg/L", { note: "a heat duty in hot water is therefore about 3 % too high per litre" }) } },
 { id: "R7", part: "R", area: "Water properties", title: "Heat capacity of water at 20 °C", ref: "4.182 kJ/(kg·K)", src: "IAPWS-95",
   run() { return R(4.18, 4.182, "kJ/(kg·K)") } },
 { id: "R8", part: "R", area: "Water properties", title: "Heat capacity of water at 80 °C", ref: "4.197 kJ/(kg·K)", src: "IAPWS-95",
   run() { return R(4.18, 4.197, "kJ/(kg·K)", { note: "cp does not change with temperature in LoopLab" }) } },
 { id: "R9", part: "R", area: "Water properties", title: "Hydrostatic head of water at 20 °C", ref: "ρ·g = 998.2 × 9.80665 = 0.09789 bar per metre", src: "IAPWS-95",
   run() { return R(0.0981, 0.09789, "bar/m") } },

 { id: "R10", part: "R", area: "Chemistry data", title: "Heat of neutralisation, strong acid + strong base", ref: "calorimeter measurements near 1 mol/L: about −57 kJ/mol water", src: "school and textbook calorimetry",
   run() { return R(-55.815, -57.1, "kJ/mol", { note: "LoopLab uses the value at infinite dilution (CODATA); the difference is heat of dilution" }) } },
 { id: "R11", part: "R", area: "Chemistry data", title: "pH of 0.1 mol/L hydrochloric acid", ref: "with the activity of H⁺ (Davies equation, γ ≈ 0.78): pH ≈ 1.11", src: "Davies equation estimate",
   run() { const m = mixer({ F: 1, comp: "hcl:0.1" }, { F: 0 }); return R(pHOf(m.s.c), 1.11, "pH", { note: "LoopLab uses concentration, not activity; real meters read slightly higher" }) } },
 { id: "R12", part: "R", area: "Chemistry data", title: "pH of 0.1 mol/L sodium hydroxide", ref: "with activities (Davies): pH ≈ 12.89", src: "Davies equation estimate",
   run() { const m = mixer({ F: 1, comp: "naoh:0.1" }, { F: 0 }); return R(pHOf(m.s.c), 12.89, "pH") } },
 { id: "R13", part: "R", area: "Chemistry data", title: "Base needed to neutralise the library's 5 % acetic acid (a weak acid)", ref: "real: 50 g/L ÷ 60.05 g/mol = 0.833 mol NaOH per litre (all the acid reacts)", src: "acid-base stoichiometry",
   run() { /* the library knows acetic acid by its pH; the strong model sees 10^-pH mol/L of acid */ return R(Math.pow(10, -CHEMICALS.acetic.pH), 50 / 60.05, "mol/L", { note: `the library gives pH ${CHEMICALS.acetic.pH}; weak acids are treated as strong ones with the same pH, so buffering is missing` }) } },
 { id: "R14", part: "R", area: "Chemistry data", title: "Saponification rate constant at 22 °C", ref: "measured: 0.0976 L/(mol·s)", src: "published measurements (the constants were fitted to these)",
   run() { return R(kOf(REACTIONS.sapon.steps[0], 22), 0.0976, "L/(mol·s)", { note: "the same data the constants were fitted to: a consistency check" }) } },
 { id: "R15", part: "R", area: "Chemistry data", title: "Insulated thiosulfate reactor: steady temperature", ref: "measured: about 52 °C (Salmi et al.)", src: "Salmi et al., laboratory reactor",
   run() { const p = reactor({ a: { comp: "s2o3:0.67", F: 1.55, T: 22.3 }, b: { comp: "h2o2:1.29", F: 1.55, T: 22.3 }, r: { area: 0.2, height: 1, L0: 55, rx: "thio", T0: 22.3 } }); p.go(3000); return R(p.R.s.T, 52, "°C", { note: "independent measurement, not used to fit the model; start-up conditions not fully confirmed" }) } },
 { id: "R16", part: "R", area: "Chemistry data", title: "Molar masses of the 16 substances", ref: "PubChem values; largest difference shown", src: "PubChem",
   run() { const PC = { etoac: 88.11, naoh: 39.997, naoac: 82.03, etoh: 46.07, s2o3: 158.11, h2o2: 34.015, so4: 142.04, cpd: 66.10, cpenol: 84.12, cpdiol: 102.13, dcpd: 132.20, nacl: 58.44, glyc: 92.09, meg: 62.07, sucr: 342.30, urea: 60.056 };
     let w = "", d = 0; for (const k in PC) { const e = Math.abs(SUBSTANCES[k].M - PC[k]) / PC[k]; if (e > d) { d = e; w = k } } return R(SUBSTANCES[w].M, PC[w], "g/mol", { note: `worst: ${SUBSTANCES[w].n || w}` }) } },

 { id: "R17", part: "R", area: "Simplified physics", title: "Valve flow when the pressure drop is 4 times larger (linear law)", ref: "real liquid valves (IEC 60534): flow × √4 = × 2.00", src: "IEC 60534-2-1",
   run() { return R(line(null, 4) / line(null, 1), 2, "× flow", { note: "the linear law of LoopLab 1.0, still used by the built-in examples; the square-root law of new projects gives × 2.01 (the pipes add a small linear term)" }) } },
 { id: "R18", part: "R", area: "Simplified physics", title: "Heat from 1 kg of steam (180 °C) cooled to 100 °C water", ref: "steam tables: h(steam, 11 bar(a)) − h(water, 100 °C) = 2781.7 − 419.1 = 2362.6 kJ/kg", src: "IAPWS-IF97",
   run() { return R(4.18 * (180 - 100), 2362.6, "kJ/kg", { note: "a Steam material stream is a hot liquid; use a steam heater for steam heating" }) } },
 { id: "R19", part: "R", area: "Simplified physics", title: "Density of air at 1 atm and 20 °C", ref: "1.204 kg/m³ = 0.0012 kg/L", src: "ideal gas law",
   run() { return R(1, 0.001204, "kg/L", { note: "gases use the liquid balances with 1 kg/L, so gas heat duties are not realistic" }) } },
];

/** Run every case. Error = app − reference; relative error in % of the reference. */
export function runAll() {
 return CASES.map(c => { let r; try { r = c.run() } catch (e) { return { ...c, err: String(e && e.message || e) } }
  const d = r.app - r.ref, pct = r.ref !== 0 ? 100 * d / Math.abs(r.ref) : null, lim = c.tol === undefined ? null : c.rel ? c.tol * Math.abs(r.ref) : c.tol;
  return { id: c.id, part: c.part, area: c.area, title: c.title, refText: c.ref, src: c.src, ...r, d, pct, lim, pass: lim === null ? null : Math.abs(d) <= lim + 1e-12 } })
}
