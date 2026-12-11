/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Chemical library, chemical feeds in the palette, and the neutralisation example. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { CHEMICALS, CHEM_GROUPS, applyChem } from "../src/core/chemicals.js";
import { ITEMS, SECTIONS } from "../src/ui/library.js";
import { CHEM_SCN } from "../src/scenarios/chem-examples.js";
import { ALL_SCN } from "../src/scenarios/catalog.js";
import { SCN } from "../src/scenarios/examples.js";
import { sanitize } from "../src/storage/import-export.js";

const tankPH = f => E.pHOf(f.units.find(u => u.type === "tank").s.c);

test("chemical data is in range and labels are unique", () => {
 const pre = new Set(), ico = new Set();
 for (const [k, c] of Object.entries(CHEMICALS)) {
  assert.ok(c.pH >= 0 && c.pH <= 14, `${k} pH`); assert.ok(c.gas ? c.cp > 0.8 && c.cp < 2.5 : c.cp > 1.5 && c.cp < 4.5, `${k} cp`);
  assert.ok(CHEM_GROUPS[c.g], `${k} group`); assert.ok(c.ico.length <= 4, `${k} ico`);
  assert.ok(!pre.has(c.pre), `${k} prefix`); pre.add(c.pre); assert.ok(!ico.has(c.ico), `${k} ico dup`); ico.add(c.ico)
 }
 assert.ok(Object.keys(CHEMICALS).length >= 20);
});

test("the palette has one material stream for every fluid; the item ids of earlier versions still work", () => {
 const src = SECTIONS.filter(s => s[0] !== "FUEL").flatMap(s => s[1]).filter(k => ITEMS[k].t === "feed"); assert.deepEqual(src, ["feed"]);
 assert.deepEqual(SECTIONS.find(s => s[0] === "FUEL")[1].map(k => ITEMS[k].p.chem), ["natgas", "oil"], "the Fuel group: fuel sources only");
 for (const k of Object.keys(CHEMICALS)) { const it = ITEMS["chem:" + k]; assert.equal(it.t, "feed"); assert.equal(it.p.pH, CHEMICALS[k].pH) }
 for (const k of ["dose", "mixtank", "phc"]) assert.ok(ITEMS[k], k);
 for (const [, list] of SECTIONS) for (const k of list) assert.ok(ITEMS[k], `palette item ${k}`);
});

test("applyChem sets what the engine uses; the choice survives save and load", () => {
 const f = E.newSheet("t"); const u = E.addUnit(f, "feed", 0, 0, {});
 assert.ok(applyChem(u, "h2so4", true)); assert.equal(u.p.pH, 0.8); assert.equal(u.p.cp, 3.89); assert.equal(u.p.chem, "h2so4");
 assert.equal(applyChem(u, "nope"), false);
 const g = sanitize(JSON.parse(JSON.stringify(f))).f.units[0]; assert.equal(g.p.chem, "h2so4"); assert.equal(g.p.pH, 0.8); assert.equal(g.p.cp, 3.89);
});

test("acid and caustic neutralise in a tank (mixing of the pH model)", () => {
 const f = E.newSheet("mix"); const c = k => ({ ...CHEMICALS[k] });
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, pH: c("hcl").pH }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: 2, pH: c("naoh").pH });
 const t = E.addUnit(f, "tank", 200, 50, { L0: 20, pH0: 7 }), p = E.addUnit(f, "product", 400, 50, {});
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, b, "out", t, "in2"); E.addStream(f, t, "out1", p, "in");
 E.settle(f, 600); const ph = tankPH(f); assert.ok(ph > 6 && ph < 8.5, `pH ${ph}`);   // pH 1 and pH 13 are not exact opposites in this model
});

test("examples: the 13 v1 examples are unchanged and chemical examples are added after them", () => {
 assert.equal(SCN.length, 13); assert.deepEqual(ALL_SCN.slice(0, 13).map(s => s.id), SCN.map(s => s.id));
 assert.equal(new Set(ALL_SCN.map(s => s.id)).size, ALL_SCN.length);
});

test("neutralisation example holds pH 7 and recovers from each upset", () => {
 const s = CHEM_SCN.find(x => x.id === "neutral"), f = s.build(); E.settle(f, 900);
 const c = E.compile(f); E.run(f, c, 1); assert.deepEqual(E.validate(f, c).filter(i => i.l === "err"), []);
 assert.ok(Math.abs(tankPH(f) - 7) < 0.05, `start pH ${tankPH(f)}`);
 for (const e of s.lesson.exps) {
  const g = structuredClone(f), cg = E.compile(g); e.f(g); E.run(g, cg, 900);
  const want = e.l.startsWith("SP") ? 8 : 7; assert.ok(Math.abs(tankPH(g) - want) < 0.1, `${e.l}: pH ${tankPH(g).toFixed(2)}`);
  const L = g.units.find(u => u.type === "tank"); assert.ok(L.s.V / E.vmax(L) > 0.4 && L.s.V / E.vmax(L) < 0.7, `${e.l}: level`)
 }
});
