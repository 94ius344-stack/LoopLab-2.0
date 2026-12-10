/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Pressure of mixers and tees through which nothing can flow. The balance of a closed-in junction holds for a whole range of
   pressures; the solver used to return the end of its search range (44 barg, or −1 barg without inflow). The expected values
   here are worked out by hand from the supply pressures and pump heads. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";

const barg = u => u.s.P - E.PATM, near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a}, expected ${b}`);
const MODELS = { "v1 physics": undefined, "square root": { hyd: "sqrt", pH: "strong" }, "dynamic": { hyd: "sqrt", pH: "strong", dyn: true } };
/** Sources (with an optional pump each) → mixer → valve → product. */
function plant(model, src, open) {
 const f = E.newSheet("t"); if (model) f.model = { ...model }; const m = E.addUnit(f, "mixer", 200, 0), v = E.addUnit(f, "valve", 300, 0, { open }), o = E.addUnit(f, "product", 400, 0, { P: 0 });
 const pumps = src.map(([fp, pp], i) => { const a = E.addUnit(f, "feed", 0, i * 90, fp); if (!pp) { E.addStream(f, a, "out", m, "in" + (i + 1)); return null } const p = E.addUnit(f, "pump", 100, i * 90, pp); E.addStream(f, a, "out", p, "in"); E.addStream(f, p, "out", m, "in" + (i + 1)); return p });
 const s = E.addStream(f, m, "out", v, "in"); E.addStream(f, v, "out", o, "in"); return { f, m, v, s, pumps, c: E.compile(f) }
}

for (const [name, model] of Object.entries(MODELS)) {
 test(`${name}: behind a closed valve the pressure is the shut-off pressure of the stronger pump`, () => {
  const x = plant(model, [[{ mode: "P", P: 1 }, { head: 6 }], [{ mode: "P", P: 1 }, { head: 5 }]], 50); E.run(x.f, x.c, 30); assert.ok(x.s.s.F > 1, "flows while open");
  x.v.p.open = 0; let top = 0; for (let i = 0; i < 600; i++) { E.step(x.f, x.c, 0.1); top = Math.max(top, barg(x.m)) }
  near(barg(x.m), 7, 1e-6, "1 barg + 6 bar head"); assert.ok(top <= 7 + 1e-6, `never above shut-off, ${top}`); near(x.s.s.P - E.PATM, 7, 1e-6, "pipe"); assert.equal(x.s.s.F, 0);
  x.pumps[0].p.on = false; E.run(x.f, x.c, 30); near(barg(x.m), 6, 1e-6, "the other pump: 1 + 5");
 });
 test(`${name}: a pressure source without a pump gives its own pressure`, () => {
  const x = plant(model, [[{ mode: "P", P: 3 }]], 0); E.run(x.f, x.c, 30); near(barg(x.m), 3, 1e-6, "supply");
 });
 test(`${name}: without inflow an open line drains to the outlet pressure, not to a vacuum`, () => {
  const x = plant(model, [[{ mode: "P", P: 1 }, { head: 6 }]], 50); E.run(x.f, x.c, 30); x.pumps[0].p.on = false; E.run(x.f, x.c, 60); near(barg(x.m), 0, 1e-6, "outlet at 0 barg"); assert.equal(x.s.s.F, 0);
  x.pumps[0].p.on = true; E.run(x.f, x.c, 60); assert.ok(x.s.s.F > 1, "flow comes back")
 });
 test(`${name}: two junctions in a row both reach the shut-off pressure`, () => {
  const f = E.newSheet("t"); if (model) f.model = { ...model }; const a = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 0.5 }), p = E.addUnit(f, "pump", 90, 0, { head: 4 }), m = E.addUnit(f, "mixer", 180, 0), t = E.addUnit(f, "splitter", 270, 0), v = [0, 1].map(i => E.addUnit(f, "valve", 360, i * 90, { open: 40 })), o = [0, 1].map(i => E.addUnit(f, "product", 450, i * 90));
  E.addStream(f, a, "out", p, "in"); E.addStream(f, p, "out", m, "in1"); E.addStream(f, m, "out", t, "in"); v.forEach((x, i) => { E.addStream(f, t, "out" + (i + 1), x, "in"); E.addStream(f, x, "out", o[i], "in") });
  const c = E.compile(f); E.run(f, c, 20); v.forEach(x => x.p.open = 0); E.run(f, c, 60); near(barg(m), 4.5, 0.01, "mixer"); near(barg(t), 4.5, 0.01, "tee")
 });
}
test("a closed-in positive displacement pump still rises to the limit of the model (no relief valve)", () => {
 const x = plant(MODELS.dynamic, [[{ mode: "P", P: 1 }, { st: "pd", Fpd: 2 }]], 50); E.run(x.f, x.c, 30); near(x.s.s.F, 2, 1e-6, "displacement"); x.v.p.open = 0; E.run(x.f, x.c, 30); near(barg(x.m), 45 - E.PATM, 1e-6, "45 bar(a) limit"); assert.equal(x.s.s.F, 0)
});
test("a high-pressure trip set between normal and 44 barg no longer acts on a closed valve", () => {
 const x = plant(MODELS.dynamic, [[{ mode: "P", P: 1 }, { head: 6 }]], 50), t = E.addUnit(x.f, "tx", 200, -80, { k: "PT", v: "P", tg: x.m.id, lo: 0, hi: 20, hh: 10 }); const c = E.compile(x.f); E.run(x.f, c, 30); x.v.p.open = 0; E.run(x.f, c, 60); assert.ok(!t.s.alm, `alarm ${t.s.alm}`); near(t.s.v, 7, 1e-6, "reading")
});
