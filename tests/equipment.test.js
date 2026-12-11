/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Equipment modules (docs/EQUIPMENT_INTERFACE.md): the registry, the documented hooks only, and no import of the registry or
   the engine from a module. Behaviour is covered by the existing tests and the LoopLab 1.0 baseline, which must not change. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { equip, equipTypes } from "../src/equipment/registry.js";
import { TYPES } from "../src/core/types.js";
import * as E from "../src/engine.js";

const HOOKS = ["type", "reset", "init", "actuate", "restrict", "drop", "through", "pOut", "pIn", "avail", "outlet", "read", "integrate", "guard"];

test("registry: valve, tank and column have modules; other types fall back to the engine", () => {
 assert.deepEqual(equipTypes().sort(), ["column", "ctower", "pfr", "tank", "valve"]);
 for (const t of equipTypes()) { assert.ok(TYPES[t], t); assert.equal(equip(t).type, t) }
 for (const t of ["pump", "drum", "pid", "__proto__", "constructor", "nope"]) assert.equal(equip(t), null, t)
});
test("modules export only the documented hooks, and never import the registry or the engine", () => {
 for (const t of equipTypes()) {
  for (const k of Object.keys(equip(t))) assert.ok(HOOKS.includes(k), `${t}: ${k}`);
  const src = readFileSync(new URL(`../src/equipment/${t}.js`, import.meta.url), "utf8");
  assert.ok(!/from "\.\/registry\.js"|from "\.\.\/engine\.js"/.test(src), t)
 }
});
test("a tank drained through a valve behaves as before: level falls, the valve sets the flow", () => {
 const f = E.newSheet("e"), t = E.addUnit(f, "tank", 0, 0, { area: 1, height: 2, L0: 50 }), v = E.addUnit(f, "valve", 0, 0, { Gmax: 100, open: 50 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, t, "out1", v, "in"); E.addStream(f, v, "out", p, "in"); const c = E.compile(f); E.run(f, c, 10);
 const g = c.segs[0], F = g.F; assert.ok(F > 0 && t.s.V < 1000, "the tank drains");
 // linear law: head at the outlet = valve drop + two pipe runs (1/1000 bar per L/s each)
 assert.ok(Math.abs(g.Pa - g.Pb - (v.s.dP + 2 * F / 1000)) < 1e-9, "pressures add up"); assert.ok(Math.abs(v.s.dP - F / (100 * 0.5)) < 1e-9, "valve drop F/(G·x)")
});
