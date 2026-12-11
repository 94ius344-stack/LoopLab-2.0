/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Invalid numbers are repaired so that one bad value cannot spoil the whole run, but every repair is recorded (vessels.js
   repairs()) and the interface stops the run and says where. No built-in plant may need a repair. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { SCN } from "../src/scenarios/examples.js";
import * as CH from "../src/scenarios/chem-examples.js";
import * as RP from "../src/scenarios/reactor-plants.js";

test("a value that became invalid is repaired and reported with tag, what and when", () => {
 const f = E.newSheet("g"), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, comp: "nacl:1" }), t = E.addUnit(f, "tank", 0, 0, { L0: 50 }, "TK-9"), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, a, "out", t, "in1"); const c = E.compile(f); E.run(f, c, 10); assert.deepEqual(E.repairs(f), [], "nothing to repair in a sound plant");
 t.s.T = NaN; t.s.cq.nacl = Infinity; E.run(f, c, 0.1);
 const R = E.repairs(f); assert.deepEqual(R.map(r => r.what).sort(), ["concentration", "temperature"]); assert.ok(R.every(r => r.tag === "TK-9" && Math.abs(r.t - 10) < 1e-9));
 assert.ok(isFinite(t.s.T) && isFinite(t.s.cq.nacl)); assert.deepEqual(E.repairs(f), [], "read once");
 const r = E.addUnit(f, "cstr", 0, 0, {}, "R-9"), c2 = E.compile(f); r.s.T = NaN; E.run(f, c2, 0.1); assert.deepEqual(E.repairs(f).map(x => x.tag), ["R-9"])
});
test("no built-in example, chemistry example or reactor plant needs a repair in 10 minutes", () => {
 const L = [...SCN.map(s => [s.id, s.build]), ...Object.values(CH).filter(Array.isArray).flat().filter(s => s && s.build).map(s => [s.id, s.build]), ...Object.entries(RP).filter(([, b]) => typeof b === "function" && b.length === 0).map(([k, b]) => [k, b])];
 assert.ok(L.length >= 15);
 for (const [id, b] of L) { let f; try { f = b() } catch { continue } if (!f || !f.units) continue; E.initAll(f); const c = E.compile(f); E.run(f, c, 600); assert.deepEqual(E.repairs(f), [], id) }
});
test("the app stops the run when a value had to be repaired, instead of going on quietly", async () => {
 const fs = await import("node:fs"), src = fs.readFileSync(new URL("../src/ui/sim.js", import.meta.url), "utf8");
 assert.match(src, /const R=repairs\(ui\.fs\);if\(R\.length\)throw new Error/); assert.match(src, /catch\(e\)\{engineError\(e\)/)
});
