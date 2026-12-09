/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, SCN, example } from "./helpers.js";

for (const s of SCN) {
 const f0 = s.build();
 for (const p0 of f0.units.filter(u => u.type === "pid")) {
  test(`auto-tune ${s.id}/${p0.tag}: model found, action correct, overshoot ≤ 15 %`, () => {
   const f = example(s.id), p = E.byTag(f, p0.tag); const r = E.bumpTest(f, p.id);
   assert.equal(r.err, undefined, r.err);
   assert.ok(r.kc > 0 && r.ti > 0, `kc ${r.kc} ti ${r.ti}`);
   assert.equal(r.action, p.p.action, "detected action matches the example's");
   assert.ok(r.os <= 0.15, `overshoot ${r.os}`);
  });
 }
}
test("auto-tune leaves the original sheet untouched", () => {
 const f = example("level"), before = JSON.stringify(f); E.bumpTest(f, E.byTag(f, "LIC-101").id);
 assert.equal(JSON.stringify(f), before);
});
test("auto-tune reports errors instead of guessing", () => {
 const f = E.newSheet("x"); const p = E.addUnit(f, "pid", 0, 0, {});
 assert.equal(E.bumpTest(f, p.id).err, "No PV");
 assert.equal(E.bumpTest(f, "u999").err, "no controller");
});
