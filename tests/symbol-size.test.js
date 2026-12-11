/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Symbol size: drawing only. The symbol, its box and its ports scale about the unit's centre; the plant behaves the same. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { boxFor, scaleOf, TYPES } from "../src/core/types.js";
import { ports, shellAt } from "../src/flowsheet/geometry.js";
import { ser, sanitize } from "../src/storage/import-export.js";

function plant(sc) {
 const f = E.newSheet("size"); f.model = { hyd: "lin", pH: "smooth", dyn: true };
 const a = E.addUnit(f, "feed", 60, 200, { mode: "P", P: 3 }, "In"), v = E.addUnit(f, "valve", 200, 200, {}, "FV-1"), t = E.addUnit(f, "tank", 360, 200, {}, "TK-1"), o = E.addUnit(f, "product", 520, 240, {}, "Out");
 if (sc) t.sc = sc;
 E.addStream(f, a, "out", v, "in"); E.addStream(f, v, "out", t, "in"); E.addStream(f, t, "out", o, "in"); return { f, t }
}

test("box and ports scale with the symbol size; flip still mirrors", () => {
 const { t } = plant(2), b0 = TYPES.tank.box;
 assert.deepEqual(boxFor(t), b0.map(v => v * 2));
 const p1 = ports({ ...t, sc: 1 }), p2 = ports(t);
 for (let i = 0; i < p1.length; i++) { assert.equal(p2[i].x - t.x, 2 * (p1[i].x - t.x)); assert.equal(p2[i].y - t.y, 2 * (p1[i].y - t.y)) }
 const q = ports({ ...t, flip: true }); assert.equal(q[0].x - t.x, -(p2[0].x - t.x));
});

test("size is limited to 50-200 % and text, areas and arrows keep their own size", () => {
 assert.equal(scaleOf({ type: "tank", sc: 5 }), 2); assert.equal(scaleOf({ type: "tank", sc: 0.1 }), 0.5);
 assert.equal(scaleOf({ type: "tank" }), 1); assert.equal(scaleOf({ type: "note", sc: 2 }), 1); assert.equal(scaleOf({ type: "area", sc: 2 }), 1);
});

test("a nozzle moved on a scaled shell is stored in symbol units", () => {
 const { t } = plant(2), [, , x1] = TYPES.tank.box;
 const at = shellAt(t, t.x + 2 * x1 + 5, t.y);
 assert.equal(at[0], x1);
});

test("symbol size survives save and load; bad values are clamped", () => {
 const { f } = plant(1.5), j = JSON.parse(ser(f)), g = sanitize(j, { scnIds: [] }).f;
 assert.equal(g.units.find(u => u.tag === "TK-1").sc, 1.5);
 j.units.find(u => u.tag === "TK-1").sc = 9; assert.equal(sanitize(j, { scnIds: [] }).f.units.find(u => u.tag === "TK-1").sc, 2);
 j.units.find(u => u.tag === "TK-1").sc = 1; assert.equal(sanitize(j, { scnIds: [] }).f.units.find(u => u.tag === "TK-1").sc, undefined);
});

test("the plant behaves the same at any symbol size", () => {
 const run = sc => { const { f, t } = plant(sc), c = E.compile(f); f.units.forEach(u => E.initState(u)); for (let i = 0; i < 300; i++) E.step(f, c, 0.1); return [t.s.L, t.s.T] };
 assert.deepEqual(run(2), run(undefined));
});
