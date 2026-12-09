/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Engineering corrections of 2.0: square-root valve law (liquid and gas), heat capacity carried through
   vessels and exchangers, strong acid / strong base pH model, and the per-project model option. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { sanitize, ser } from "../src/storage/import-export.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b}`);
function line(model, P, G = 10, open = 100) {
 const f = E.newSheet("t"); if (model) f.model = model;
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "P", P }), v = E.addUnit(f, "valve", 100, 0, { Gmax: G, open }), pr = E.addUnit(f, "product", 200, 0, { P: 0 });
 E.addStream(f, fd, "out", v, "in"); E.addStream(f, v, "out", pr, "in"); const c = E.compile(f); E.run(f, c, 2); return { f, c, v, F: c.segs[0].F }
}
const SQ = { hyd: "sqrt", pH: "smooth" };

test("model option: absent means LoopLab 1.0 physics; it survives save and load", () => {
 assert.deepEqual(E.modelOf({}), { hyd: "lin", pH: "smooth" });
 assert.deepEqual(E.modelOf({ model: { hyd: "sqrt", pH: "strong" } }), { hyd: "sqrt", pH: "strong" });
 assert.deepEqual(E.modelOf({ model: { hyd: "bogus" } }), { hyd: "lin", pH: "smooth" });
 const a = line(null, 2).f, b = line(SQ, 2).f;
 assert.equal(sanitize(JSON.parse(ser(a))).f.model, undefined);
 assert.deepEqual(sanitize(JSON.parse(ser(b))).f.model, SQ);
});

test("linear law (v1): F = G·ΔP", () => { const { F } = line(null, 2); near(F, 10 * 2 / (1 + 10 * 2 / 1000), 0.05, "lin") });

test("square-root law, liquid: F = G·√ΔP; four times the ΔP doubles the flow", () => {
 const a = line(SQ, 1).F, b = line(SQ, 4).F;
 // two pipe runs in series add b = 2/1000 bar per L/s: a·F² + b·F = ΔP solved exactly
 const ex = D => { const A = 1 / 100, B = 2 / 1000; return 2 * D / (B + Math.sqrt(B * B + 4 * A * D)) };
 near(a, ex(1), 1e-6, "1 bar"); near(b, ex(4), 1e-6, "4 bar"); near(b / a, 2, 0.02, "ratio ≈ √4 (pipes add a small linear term)");
 const half = line(SQ, 4, 10, 50).F; near(half, b / 2, 0.05, "linear trim at 50 %");
});

test("square-root law: valve ΔP shown in the stream equals (F/G)² and pressures add up", () => {
 const { f, v } = line(SQ, 3); near(v.s.dP, (v.s.F / 10) ** 2, 1e-6, "dP"); assert.ok(v.s.dP < 3 && v.s.dP > 2.9);
});

test("square-root law conserves flow at a junction", () => {
 const f = E.newSheet("j"); f.model = SQ;
 const a = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }), b = E.addUnit(f, "feed", 0, 100, { mode: "P", P: 2 });
 const va = E.addUnit(f, "valve", 100, 0, { Gmax: 5, open: 60 }), vb = E.addUnit(f, "valve", 100, 100, { Gmax: 8, open: 40 });
 const m = E.addUnit(f, "mixer", 200, 50, {}), vo = E.addUnit(f, "valve", 300, 50, { Gmax: 6, open: 70 }), p = E.addUnit(f, "product", 400, 50, { P: 0 });
 E.addStream(f, a, "out", va, "in"); E.addStream(f, va, "out", m, "in1"); E.addStream(f, b, "out", vb, "in"); E.addStream(f, vb, "out", m, "in2");
 E.addStream(f, m, "out", vo, "in"); E.addStream(f, vo, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 5); const io = c.io[m.id];
 const fin = io.ins.reduce((s, g) => s + g.F, 0), fout = io.outs.reduce((s, g) => s + g.F, 0);
 near(fin, fout, 1e-3, "balance"); assert.ok(fout > 1);
});

test("gas service: flow grows with pressure and is limited when choked", () => {
 const flow = P => { const f = E.newSheet("g"); f.model = SQ; const d = E.addUnit(f, "drum", 0, 0, { C: 1e9, P0: P }), v = E.addUnit(f, "valve", 100, 0, { Gmax: 5, open: 100 }), p = E.addUnit(f, "product", 200, 0, { P: 0 });
  E.addStream(f, d, "out1", v, "in"); E.addStream(f, v, "out", p, "in"); const c = E.compile(f); E.run(f, c, 1); return c.segs[0].F };
 const f1 = flow(0.5), f2 = flow(2), f8 = flow(8);
 assert.ok(f2 > f1 && f8 > f2);
 const Pa = 8 + E.PATM, chokedMax = 5 * Math.sqrt(0.5 * Pa * (Pa + E.PATM) / 2);
 assert.ok(f8 <= chokedMax + 1e-6, `choked ${f8} <= ${chokedMax}`);
});

test("heat capacity: a tank mixes by energy, not by volume", () => {
 const f = E.newSheet("cp");
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, T: 20, cp: 4.18 }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: 2, T: 80, cp: 2.0 });
 const t = E.addUnit(f, "tank", 200, 50, { area: 0.2, height: 2, L0: 50, T0: 50 }), v = E.addUnit(f, "valve", 300, 50, { Gmax: 100, open: 100 }), p = E.addUnit(f, "product", 400, 50, {});
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, b, "out", t, "in2"); E.addStream(f, t, "out1", v, "in"); E.addStream(f, v, "out", p, "in");
 E.settle(f, 3000);
 const want = (2 * 4.18 * 20 + 2 * 2 * 80) / (2 * 4.18 + 2 * 2); near(t.s.T, want, 0.3, "T"); near(t.s.cp, (4.18 + 2) / 2, 0.01, "cp");
});

test("heat capacity: a tank heater warms a low-cp liquid faster", () => {
 const rise = cp => { const f = E.newSheet("h"); const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0, T: 20, cp }), t = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0: 50, T0: 20, heater: true, Qmax: 1000, q: 100 });
  E.addStream(f, fd, "out", t, "in1"); t.s.cp = cp; const c = E.compile(f); E.run(f, c, 10); return t.s.T - 20 };
 near(rise(2.09) / rise(4.18), 2, 0.02, "ratio");
});

test("strong acid/base model: helper functions are consistent", () => {
 for (const pH of [1, 3, 6.5, 7, 7.5, 11, 13]) near(E.pHOfE(E.eOfPH(pH)), pH, 1e-6, `pH ${pH}`);
 near(E.pHOfE(0), 7, 1e-9);
});

function mixPH(model, Fa, Fb) {
 const f = E.newSheet("pH"); f.model = model;
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: Fa, pH: 1 }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: Fb, pH: 13 });
 const m = E.addUnit(f, "mixer", 200, 50, {}), p = E.addUnit(f, "product", 300, 50, {});
 E.addStream(f, a, "out", m, "in1"); E.addStream(f, b, "out", m, "in2"); E.addStream(f, m, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 3); return E.pHOf(m.s.c)
}
test("strong acid/base model: neutralisation and dilution follow the charge balance", () => {
 const S = { hyd: "lin", pH: "strong" };
 near(mixPH(S, 1, 1), 7, 0.05, "equal volumes of 0.1 M acid and base");
 near(mixPH(S, 2, 1), -Math.log10(0.1 / 3), 0.01, "excess acid diluted");
 near(mixPH(S, 1, 2), 14 + Math.log10(0.1 / 3), 0.01, "excess base diluted");
 // the teaching curve is much gentler: 1 % excess acid barely moves it, but the real curve drops to ~3.3
 const real = mixPH(S, 1.01, 1), teach = mixPH({ hyd: "lin", pH: "smooth" }, 1.01, 1);
 assert.ok(real < 3.6 && teach > 6, `real ${real} teaching ${teach}`);
});

test("strong acid/base model in a tank converges to the same answer as the mixer", () => {
 const f = E.newSheet("tk"); f.model = { hyd: "lin", pH: "strong" };
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, pH: 1 }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: 1, pH: 13 });
 const t = E.addUnit(f, "tank", 200, 50, { area: 0.2, height: 2, L0: 50, pH0: 7 }), v = E.addUnit(f, "valve", 300, 50, { Gmax: 100, open: 100 }), p = E.addUnit(f, "product", 400, 50, {});
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, b, "out", t, "in2"); E.addStream(f, t, "out1", v, "in"); E.addStream(f, v, "out", p, "in");
 E.settle(f, 2000); near(E.pHOf(t.s.c), -Math.log10(0.1 / 3), 0.02);
});

test("PID derivative is filtered: a single PV spike moves OP far less than the raw derivative would", () => {
 const f = E.newSheet("d"), tx = E.addUnit(f, "tx", 0, 0, { k: "LT" }), p = E.addUnit(f, "pid", 100, 0, { kc: 1, ti: 0, td: 10, sp: 10, mode: "AUTO", action: "reverse", op: 50 });
 E.addSignal(f, tx, "out", p, "pv"); const c = E.compile(f); tx.s.out = { out: 50 };   // unattached tx: range 0–20, so SP 10 = 50 %
 for (let i = 0; i < 5; i++) E.evalSig(c, p, 0.1);
 tx.s.out = { out: 51 }; E.evalSig(c, p, 0.1); const kick = Math.abs(p.p.op - 50 + 1);   // P part moves OP by −1 (reverse, e = −1)
 // unfiltered: Kc·Td·ΔPV/dt = 100 % ⇒ OP saturates; filtered (Tf = 1 s): about a tenth of that
 assert.ok(kick > 2 && kick < 15, `kick ${kick}`);
});

import { loopMetrics } from "../src/analysis/metrics.js";
test("settling time: measured from the set-point step to the last exit from the ±2 % band; null if not settled", () => {
 const h = []; for (let i = 0; i <= 200; i++) { const t = i * 0.5, sp = t < 10 ? 40 : 60, pv = t < 10 ? 40 : 60 - 20 * Math.exp(-(t - 10) / 5) * Math.cos((t - 10) / 3); h.push({ t, v: { "p:pv": pv, "p:sp": sp, "p:op": 50 } }) }
 const m = loopMetrics(h, "p"); assert.ok(m.settle > 10 && m.settle < 30, `settle ${m.settle}`);
 // band is ±0.5 % (2 % of a 20 % step = 0.4, floored at 0.5): the last sample outside it must be just before t0 + settle
 const last = h.filter(x => x.t >= 10 && Math.abs(x.v["p:pv"] - 60) > 0.5).pop(); near(m.settle, last.t + 0.5 - 10, 1e-9);
 const short = loopMetrics(h.filter(x => x.t <= 14), "p"); assert.equal(short.settle, null);
 const none = loopMetrics(h.filter(x => x.t < 10), "p"); assert.equal(none.settle, null);
});
