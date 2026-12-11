/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Tank shapes and the closed tank with a gas blanket (core/vessel-shape.js, equipment/tank.js). Checked against the
   geometry formulas worked by hand, and against the v1 tank, which must not change. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { volAt, depthAt, levelAt, volAtLevel, fullOf, surfaceAt } from "../src/core/vessel-shape.js";
import { levelOf } from "../src/core/types.js";
import { boilAt } from "../src/physics/water.js";
import { sanitize, exportText } from "../src/storage/import-export.js";

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: got ${a}, expected ${b} ± ${tol}`);

test("shapes: full volumes and half-full volumes from the formulas", () => {
 const h = { shape: "h", height: 2, len: 5 }, s = { shape: "s", height: 3 }, c = { shape: "c", area: 1, height: 2.5, hc: 0.9 };
 near(fullOf(h), Math.PI * 1 * 5 * 1000, 1e-6, "horizontal: π R² L");
 near(volAt(h, 1), fullOf(h) / 2, 1e-6, "horizontal: half at mid height");
 near(volAt(h, 0.5), 5 * (Math.acos(0.5) - 0.5 * Math.sqrt(0.75)) * 1000, 1e-6, "horizontal: circular segment at R/2");
 near(fullOf(s), Math.PI * 27 / 6 * 1000, 1e-6, "sphere: π D³/6");
 near(volAt(s, 1.5), fullOf(s) / 2, 1e-6, "sphere: half at mid height");
 near(fullOf(c), (0.9 / 3 + 1.6) * 1000, 1e-9, "cone: A·hc/3 + A·(H − hc)");
 near(volAt(c, 0.45), 1000 * 0.9 / 3 / 8, 1e-9, "cone: (h/hc)³ of the cone at half the cone height");
});
test("shapes: level and volume are inverse; level speed follows the surface", () => {
 for (const p of [{ shape: "h", height: 2, len: 5 }, { shape: "s", height: 3 }, { shape: "c", area: 1, height: 2.5, hc: 0.9 }, { shape: "v", area: 1, height: 2 }])
  for (const pct of [0, 3, 20, 50, 77, 100]) near(levelAt(p, volAtLevel(p, pct)), pct, 1e-6, `${p.shape} ${pct} %`);
 const h = { shape: "h", height: 2, len: 5 }; near(surfaceAt(h, 1), 10, 1e-12, "horizontal: widest at mid height");
 const dV = 1e-3, rate = x => (depthAt(h, volAt(h, x) + dV) - x) / dV; assert.ok(rate(0.1) > 2 * rate(1), "a horizontal tank fills fastest near the bottom");
});
test("upright tank is the v1 tank: level is volume over full volume", () => {
 const p = { area: 1.3, height: 2.7 }, u = { type: "tank", p, s: { V: 1234.5 } };
 assert.equal(levelOf(u), 1234.5 / (1.3 * 2.7 * 1000) * 100); assert.equal(volAtLevel(p, 37), 37 / 100 * (1.3 * 2.7 * 1000));
});

function drain(p, open = 40) {
 const f = E.newSheet("t"), t = E.addUnit(f, "tank", 0, 0, { L0: 80, ...p }), v = E.addUnit(f, "valve", 0, 0, { Gmax: 5, open }), q = E.addUnit(f, "product", 0, 0);
 E.addStream(f, t, "out1", v, "in"); E.addStream(f, v, "out", q, "in"); const c = E.compile(f); E.initAll(f); return { f, c, t }
}
test("a horizontal tank drains through a valve: the head follows the liquid height", () => {
 const x = drain({ shape: "h", height: 2, len: 5 }); assert.ok(Math.abs(levelOf(x.t) - 80) < 1e-9, "starts at 80 %"); E.run(x.f, x.c, 60);
 const g = x.c.segs[0]; near(g.Pa - 1.013, 0.0981 * depthAt(x.t.p, x.t.s.V), 1e-4, "outlet pressure = ρgh (taken before the last volume update)"); assert.ok(levelOf(x.t) < 80, "drains");
 const tx = E.addUnit(x.f, "tx", 0, 0, { k: "PT", v: "P", tg: x.t.id }); const c = E.compile(x.f); E.run(x.f, c, 0.1);
 near(tx.s.tv, 0.0981 * depthAt(x.t.p, x.t.s.V), 1e-3, "bottom pressure transmitter");
});
test("closed tank: the blanket pressure drives the outlet; it boils at the boiling point at that pressure", () => {
 const a = drain({}), b = drain({ closed: true, Pb: 0.5 }); E.run(a.f, a.c, 10); E.run(b.f, b.c, 10);
 assert.ok(b.c.segs[0].F > a.c.segs[0].F * 1.5, `more flow with the blanket: ${a.c.segs[0].F} → ${b.c.segs[0].F}`);
 near(b.c.segs[0].Pa - a.c.segs[0].Pa, 0.5, 0.01, "nozzle pressure raised by Pb");
 const h = drain({ closed: true, Pb: 1, heater: true, Qmax: 50000, q: 100, T0: 95 }, 0); h.t.p.q = 100; E.run(h.f, h.c, 600);
 near(h.t.s.T, boilAt(1.013 + 1), 0.01, "boils at about 120 °C under 1 barg"); assert.ok(h.t.s.T > 115 && h.t.s.evap > 0, "evaporates");
 const o = drain({ heater: true, Qmax: 50000, q: 100, T0: 95 }, 0); E.run(o.f, o.c, 600); assert.equal(o.t.s.T, 100, "an open tank still boils at 100 °C");
});
test("a saved project keeps the shape and the blanket; an unknown shape becomes upright", () => {
 const x = drain({ shape: "s", height: 3, closed: true, Pb: 0.3 }), g = sanitize(JSON.parse(exportText(x.f))).f.units.find(u => u.type === "tank");
 assert.equal(g.p.shape, "s"); assert.equal(g.p.closed, true); assert.equal(g.p.Pb, 0.3);
 const j = JSON.parse(exportText(x.f)); j.units.find(u => u.type === "tank").p.shape = "zz"; assert.equal(sanitize(j).f.units.find(u => u.type === "tank").p.shape, "v");
});
