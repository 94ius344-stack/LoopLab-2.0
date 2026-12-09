/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Behaviour of the 13 original examples: settle at setpoint, survive every disturbance, safety functions work. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, SCN, example } from "./helpers.js";

test("there are 13 original examples with unique ids", () => {
 assert.equal(SCN.length, 13);
 assert.equal(new Set(SCN.map(s => s.id)).size, 13);
});

for (const s of SCN) {
 test(`${s.id}: settles with every controller at setpoint and no structural errors`, () => {
  const f = example(s.id); const c = E.compile(f); E.run(f, c, 1);
  for (const p of f.units.filter(u => u.type === "pid")) {
   assert.ok(Number.isFinite(p.s.pv), `${p.tag} PV finite`);
   assert.ok(Math.abs(p.s.pv - p.s.spP) < 0.5, `${p.tag} PV ${p.s.pv} vs SP ${p.s.spP}`);
  }
  assert.deepEqual(E.validate(f, c).filter(i => i.l === "err"), []);
 });
 test(`${s.id}: every disturbance runs 600 s without NaN`, () => {
  const f = example(s.id);
  for (const x of s.lesson.exps) {
   const g = structuredClone(f), c = E.compile(g); x.f(g); E.run(g, c, 600);
   for (const u of g.units) for (const [k, v] of Object.entries(u.s)) if (typeof v === "number") assert.ok(!Number.isNaN(v), `${s.id}/${x.l}: ${u.tag}.${k} is NaN`);
   for (const st of g.streams) assert.ok(Number.isFinite(st.s.F) && Number.isFinite(st.s.P), `${s.id}/${x.l}: stream ${st.id}`);
  }
 });
}

test("overfill trip: outlet blocked → trip latches, XV closes, level held near 90 %", () => {
 const f = example("trip"), c = E.compile(f); SCN.find(s => s.id === "trip").lesson.exps[0].f(f); E.run(f, c, 600);
 const tk = E.byTag(f, "TK-101"), xv = E.byTag(f, "XV-101"), tp = E.byTag(f, "LSHH-102");
 const L = tk.s.V / E.vmax(tk) * 100;
 assert.equal(tp.s.tr, true); assert.equal(xv.s.open, 0);
 assert.ok(L > 89 && L < 92, `level ${L}`);
 assert.ok(!tk.s.over, "no overflow");
 assert.ok(E.alarms(f).some(a => a.m === "LSHH-102 TRIP"));
});
test("overfill trip bypassed → tank overflows", () => {
 const f = example("trip"), c = E.compile(f), x = SCN.find(s => s.id === "trip").lesson.exps;
 x[1].f(f); x[0].f(f); E.run(f, c, 900);
 const tk = E.byTag(f, "TK-101"); assert.ok(tk.s.over || tk.s.spill > 0, "overflow expected with trip bypassed");
});
test("relief valve: outlet blocked → pops and reseats between ~5.3 and 6.1 barg", () => {
 const f = example("psv"), c = E.compile(f); SCN.find(s => s.id === "psv").lesson.exps[0].f(f);
 const d = E.byTag(f, "V-201"); let lo = 99, hi = 0, lifts = 0, was = false;
 for (let i = 0; i < 3000; i++) { E.run(f, c, 0.1); if (i > 1000) { const P = d.s.P - E.PATM; lo = Math.min(lo, P); hi = Math.max(hi, P); const open = E.byTag(f, "PSV-202").s.open > 50; if (open && !was) lifts++; was = open } }
 assert.ok(hi <= 6.1 && hi >= 5.9, `max ${hi}`); assert.ok(lo >= 5.3 && lo <= 5.7, `min ${lo}`); assert.ok(lifts >= 3, `lifts ${lifts}`);
 assert.ok(!d.s.rup);
});
test("relief valve stuck (set 50 barg) → drum ruptures above 1.5 × MAWP", () => {
 const f = example("psv"), c = E.compile(f), x = SCN.find(s => s.id === "psv").lesson.exps;
 x[0].f(f); x[2].f(f); E.run(f, c, 300);
 const d = E.byTag(f, "V-201"); assert.equal(d.s.rup, true);
 assert.ok(E.alarms(f).some(a => a.sev === 3 && /RUPTURED/.test(a.m)));
});
