/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Control blocks added in 2.0.0-beta.15: dead time, rate limiter, signal generator, on/off controller
   (control/signal-blocks.js). Signals are % of span. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { validate } from "../src/flowsheet/validate.js";
import { sanitize, exportText } from "../src/storage/import-export.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} ± ${tol}`);
/* a hand station feeding block u; returns a step function that runs n engine steps of 0.1 s */
function rig(type, p) {
 const f = E.newSheet("t"), h = E.addUnit(f, "hic", 0, 0, { op: 20 }), u = E.addUnit(f, type, 50, 0, p); E.addSignal(f, h, "out", u, "in");
 const c = E.compile(f); E.initAll(f); const out = () => u.s.out.out;
 return { f, c, h, u, out, run: secs => E.run(f, c, secs, 0.1) }
}

test("dead time: the output is the input of td seconds ago", () => {
 const r = rig("dead", { td: 12.5 }); r.run(5); assert.equal(r.out(), 20, "starts at the first input");
 r.h.p.op = 70; r.run(12.4); assert.equal(r.out(), 20, "not yet"); r.run(0.2); near(r.out(), 70, 1e-6, "after td");
 r.h.p.op = 30; r.run(30); near(r.out(), 30, 1e-6, "settles");
 const z = rig("dead", { td: 0 }); z.h.p.op = 55; z.run(0.1); assert.equal(z.out(), 55, "td 0 passes straight through");
});
test("dead time: a long run keeps the buffer short", () => {
 const r = rig("dead", { td: 30 }); for (let i = 0; i < 40; i++) { r.h.p.op = 10 + (i % 5) * 10; r.run(100) }
 assert.ok(r.u.s.buf.length < 2 * (300 + 4000) + 10, `buffer ${r.u.s.buf.length}`);
 r.h.p.op = 90; r.run(29.8); assert.ok(Math.abs(r.out() - 90) > 1, "not yet"); r.run(0.3); near(r.out(), 90, 1e-6, "after td");
});
test("rate limiter: follows at the set rate, both ways", () => {
 const r = rig("rlim", { up: 2, dn: 0.5 }); r.run(1); assert.equal(r.out(), 20);
 r.h.p.op = 80; r.run(10); near(r.out(), 40, 1e-9, "2 %/s for 10 s"); r.run(30); assert.equal(r.out(), 80, "reaches the input and stops");
 r.h.p.op = 70; r.run(10); near(r.out(), 75, 1e-9, "0.5 %/s down");
});
test("signal generator: sine, square, triangle, step and PRBS", () => {
 const at = (p, t) => { const f = E.newSheet("t"), u = E.addUnit(f, "wave", 0, 0, p), c = E.compile(f); E.initAll(f); if (t > 0) E.run(f, c, t, 0.1); E.run(f, c, 0.1, 0.1); return u.s.out.out };
 near(at({ fn: "sine", b: 50, A: 10, per: 40 }, 10), 60, 1e-9, "sine at a quarter period"); near(at({ fn: "sine", b: 50, A: 10, per: 40 }, 30), 40, 1e-9, "sine at three quarters");
 assert.equal(at({ fn: "square", b: 50, A: 10, per: 40 }, 5), 60); assert.equal(at({ fn: "square", b: 50, A: 10, per: 40 }, 25), 40);
 near(at({ fn: "tri", b: 50, A: 20, per: 40 }, 5), 60, 1e-9, "triangle rising"); near(at({ fn: "tri", b: 50, A: 20, per: 40 }, 20), 50, 1e-9, "triangle at half period");
 assert.equal(at({ fn: "step", b: 30, A: 25, t0: 10 }, 9), 30); assert.equal(at({ fn: "step", b: 30, A: 25, t0: 10 }, 10.5), 55);
 assert.equal(at({ fn: "sine", b: 50, A: 10, per: 40, on: false }, 10), 50, "off: bias only"); assert.equal(at({ fn: "step", b: 90, A: 40, t0: 0 }, 1), 100, "clamped to 100 %");
 const f = E.newSheet("t"), u = E.addUnit(f, "wave", 0, 0, { fn: "prbs", b: 50, A: 5, per: 2 }), c = E.compile(f); E.initAll(f); const seq = [];
 for (let i = 0; i < 254 * 20; i++) { E.run(f, c, 0.1, 0.1); if (i % 20 === 10) seq.push(u.s.out.out) }
 assert.ok(seq.every(v => v === 55 || v === 45), "two levels"); const hi = seq.slice(0, 127).filter(v => v === 55).length;
 assert.ok(hi === 64 || hi === 63, `maximum-length sequence: 64 high of 127, got ${hi}`); assert.deepEqual(seq.slice(127, 254), seq.slice(0, 127), "repeats after 127 pulses");
});
test("on/off controller holds a heated tank inside its dead band", () => {
 /* a full tank with cold water flowing through (it overflows): 200 kW heater, about 17 kW lost to the water at 60 °C */
 const f = E.newSheet("t"), tk = E.addUnit(f, "tank", 0, 0, { heater: true, Qmax: 200, T0: 20, area: 0.2, height: 1, L0: 100 }), tt = E.addUnit(f, "tx", 0, 0, { k: "TT", v: "T", tg: tk.id, lo: 0, hi: 100 });
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.1, T: 20 }); E.addStream(f, fd, "out", tk, "in1");
 const oc = E.addUnit(f, "onoff", 0, 0, { sp: 60, db: 4 }); E.addSignal(f, tt, "out", oc, "pv"); E.addSignal(f, oc, "out", tk, "q");
 let c = E.compile(f); E.initAll(f); assert.ok(validate(f, c).some(i => /no set point/.test(i.m) || /no set point/.test(i.t || "")) === false, "set point given");
 E.run(f, c, 1500, 0.1); let lo = 1e9, hi = -1e9; const n0 = oc.s.n; for (let i = 0; i < 30000; i++) { E.run(f, c, 0.1, 0.1); lo = Math.min(lo, tk.s.T); hi = Math.max(hi, tk.s.T) }
 const n = oc.s.n - n0; assert.ok(lo > 57.5 && hi < 62.5, `cycles 58–62 °C: ${lo.toFixed(2)}–${hi.toFixed(2)}`); assert.ok(n >= 5, `switches: ${n} in 3000 s`);
 oc.p.db = 10; E.run(f, c, 1500, 0.1); const m0 = oc.s.n; E.run(f, c, 3000, 0.1); const n2 = oc.s.n - m0; assert.ok(n2 < n, `a wider band switches less often: ${n2} < ${n}`);
 const g = E.addUnit(f, "onoff", 0, 0); c = E.compile(f); const iss = validate(f, c).filter(i => i.u === g.id || i.id === g.id || (i.m || "").includes(g.tag));
 assert.ok(iss.length > 0, "an unwired on/off controller is flagged");
});
test("blocks are saved and reopened with their settings", () => {
 const f = E.newSheet("t"); E.addUnit(f, "dead", 0, 0, { td: 42 }); E.addUnit(f, "rlim", 0, 0, { up: 3, dn: 0.2 }); E.addUnit(f, "wave", 0, 0, { fn: "prbs", A: 7, per: 9, b: 40 }); E.addUnit(f, "onoff", 0, 0, { sp: 75.5, db: 3, act: "dir" });
 const g = sanitize(JSON.parse(exportText(f))).f, P = t => g.units.find(u => u.type === t).p;
 assert.equal(P("dead").td, 42); assert.equal(P("rlim").dn, 0.2); assert.equal(P("wave").fn, "prbs"); assert.equal(P("wave").per, 9); assert.equal(P("onoff").sp, 75.5); assert.equal(P("onoff").act, "dir");
});
