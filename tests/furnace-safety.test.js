/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Furnace safety in the boiling-and-coking model (physics/coil.js): firing with no feed, film coking at low flow,
   flame impingement, unburnt fuel in the firebox and the explosion when it is relit without a purge. */
import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { crudeCharge } from "../src/scenarios/hazop-examples.js";
import { setFault } from "../src/core/faults.js";
import { doJob } from "../src/scenarios/maintenance.js";
import { filmDT, COKE } from "../src/physics/coil.js";

function fired(dyn) {
 const f = E.newSheet("t"); f.model = { ...E.MODEL_NEW, dyn };
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, chem: "crude" }, "Crude"), v = E.addUnit(f, "valve", 100, 0, { open: 100 }, "FV-1");
 const h = E.addUnit(f, "furnace", 200, 0, { Qmax: 3000, q: 80 }, "H-1"), p = E.addUnit(f, "product", 300, 0, {}, "Out");
 E.addStream(f, fd, "out", v, "in"); E.addStream(f, v, "out", h, "in"); E.addStream(f, h, "out", p, "in");
 const c = E.compile(f); E.run(f, c, 200); return { f, c, h, v };
}
const cdu = () => { const f = crudeCharge(); const c = E.compile(f); E.run(f, c, 300); return { f, c, H: E.byTag(f, "H-101") } };
const msgs = (f, u) => E.alarms(f).filter(a => a.id === u.id).map(a => a.m);

for (const dyn of [false, true]) test(`firing with no feed cokes the coil and ruptures a tube (${dyn ? "dynamic" : "instant"} model)`, () => {
 const { f, c, h, v } = fired(dyn); assert.ok(!(h.s.coke > 0.001), "normal running does not coke");
 v.p.open = 0; let t = 0; const seen = new Set();
 for (; t < 600 && !h.s.fail; t++) { E.run(f, c, 1); for (const m of msgs(f, h)) seen.add(m.replace("H-1 ", "")) }
 assert.ok(h.s.fail, "ruptured"); assert.ok(t > 30, `the operator has time first: ${t} s`); assert.ok(seen.has("COKING"), [...seen].join());
});

test("film: low flow makes the oil at the wall hotter; impingement adds a hot spot; water is not judged", () => {
 const h = { p: { Qmax: 3000 }, s: { q: 100 } }, Fd = 3000 / (2 * COKE.dTd);
 const atD = filmDT(h, "coke", Fd, 2), atLow = filmDT(h, "coke", Fd / 5, 2);
 assert.ok(Math.abs(atD - COKE.film0) < 1e-9, `${atD}`); assert.ok(atLow > 2.5 * atD, `${atLow}`); assert.ok(filmDT(h, "coke", 0, 2) <= COKE.filmMax);
 assert.equal(filmDT(h, "boil", Fd / 5, 4.18), 0);
 const hi = { p: { Qmax: 3000 }, s: { q: 100, fon: true }, fault: { k: "impinge" } }; assert.ok(filmDT(hi, "coke", Fd, 2) > atD + 100);
});

test("CDU-101: normal running does not coke; no flow with FSLL-101 in service cuts the fuel", () => {
 const { f, c, H } = cdu(); E.run(f, c, 600); assert.ok(!(H.s.coke > 0.02), `${H.s.coke}`);
 E.byTag(f, "P-101A").p.on = false; E.byTag(f, "P-101B").p.on = false; E.run(f, c, 600);
 assert.ok(!H.s.fail); assert.ok(H.s.fuel < 0.01, `fuel ${H.s.fuel}`);
});

test("CDU-101: flame touching the tubes cokes the coil; adjusting the burner and decoking clear it", () => {
 const { f, c, H } = cdu(); setFault(H, "impinge", f.t); E.run(f, c, 600);
 assert.ok(H.s.coke > 0.1, `${H.s.coke}`); assert.ok(msgs(f, H).some(m => /COKING/.test(m)));
 assert.equal(doJob(H, "burner").fixed, "impinge"); doJob(H, "decoke"); assert.ok(!H.s.coke);
});

test("CDU-101: a lost flame with the safeguard working: little fuel reaches the firebox, a relight is safe", () => {
 const { f, c, H } = cdu(); setFault(H, "flame", f.t); E.run(f, c, 20);
 assert.ok(H.s.ub < 3, `unburnt ${H.s.ub}`); doJob(H, "relight"); E.run(f, c, 30); assert.ok(!H.s.boom && !H.s.fail && H.s.Q > 0);
});

test("CDU-101: fuel without flame fills the firebox; a relight before the purge explodes it, a purge makes it safe", () => {
 { const { f, c, H } = cdu(); setFault(E.byTag(f, "XV-102"), "stuck", f.t); setFault(H, "flame", f.t); E.run(f, c, 20);
  assert.ok(msgs(f, H).some(m => /FUEL WITHOUT FLAME/.test(m))); assert.ok(H.s.ub > 3);
  doJob(H, "relight"); E.run(f, c, 2); assert.ok(H.s.boom && H.s.fail); assert.ok(msgs(f, H).some(m => /FIREBOX EXPLOSION/.test(m)));
  assert.equal(H.s.Q, 0, "no duty after the explosion"); E.run(f, c, 30); assert.ok(H.s.boom, "stays wrecked");
  doJob(H, "decoke"); E.run(f, c, 5); assert.ok(!H.s.boom && !H.s.fail) }
 { const { f, c, H } = cdu(); const xv = E.byTag(f, "XV-102"); setFault(xv, "stuck", f.t); setFault(H, "flame", f.t); E.run(f, c, 10);
  E.byTag(f, "FV-102").p.Gmax = 0; E.run(f, c, 200);   // the fuel is isolated by hand, air purges the firebox
  assert.ok(H.s.ub < 3, `purged: ${H.s.ub}`); doJob(H, "relight"); E.run(f, c, 2); assert.ok(!H.s.boom) }
});
