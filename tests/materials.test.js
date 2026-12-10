/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   Material streams: fluid library, identity, design and operating values, propagation, products, file compatibility. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import * as E from "../src/engine.js";
import { CHEMICALS, CHEM_GROUPS, applyChem } from "../src/core/chemicals.js";
import { materialOf, isEdited, setDesign, designOf, offDesign, holdDesign, toDesign, sourcesOf, mixText, destOf, PROPS, DESTS } from "../src/core/materials.js";
import { sanitize, exportText, ser } from "../src/storage/import-export.js";
import { ALL_SCN } from "../src/scenarios/catalog.js";
import { BASE_IDS, baseSheet } from "../src/scenarios/bases.js";

const near = (a, b, d = 1e-6, m = "") => assert.ok(Math.abs(a - b) <= d, `${m} ${a} vs ${b}`);
const src = (f, key, p, y = 0) => { const u = E.addUnit(f, "feed", 0, y, {}); applyChem(u, key, true); Object.assign(u.p, p); return u };
const load = f => sanitize(JSON.parse(exportText(f))).f;
const go = (f, s = 60) => { const c = E.compile(f); E.run(f, c, s); return c };

/* pH, cp, T of the 25 fluids before they were reorganised: projects and exams rely on these values. */
const OLD = { water: [7, 4.18, 20], demin: [7, 4.18, 20], hotw: [7, 4.19, 80], acidw: [3.5, 4.15, 25], alkw: [10.5, 4.15, 25], hcl: [1, 3.47, 20], h2so4: [0.8, 3.89, 20], hno3: [0.9, 3.85, 20], h3po4: [1.6, 3.9, 20], acetic: [2.4, 4.05, 20], co2w: [4.5, 4.17, 15], naoh: [13, 3.65, 20], koh: [13, 3.7, 20], lime: [12.4, 3.9, 20], nh3: [11.6, 4.3, 20], na2co3: [11.6, 3.8, 20], naocl: [12, 3.8, 20], brine: [7, 3.3, 20], cacl2: [8, 2.9, -10], fecl3: [1.5, 2.9, 20], alum: [3, 3.8, 20], glycol: [7, 3.28, 20], ethanol: [7, 2.44, 20], methanol: [7, 2.53, 20], oil: [7, 2, 40] };
test("all 25 earlier fluids keep their key and values; every category is filled", () => {
 assert.equal(Object.keys(OLD).length, 25); for (const [k, v] of Object.entries(OLD)) assert.deepEqual([CHEMICALS[k].pH, CHEMICALS[k].cp, CHEMICALS[k].T], v, k);
 assert.equal(CHEM_GROUPS.length, 7); CHEM_GROUPS.forEach((g, i) => assert.ok(Object.values(CHEMICALS).some(c => c.g === i), g));
 for (const [k, c] of Object.entries(CHEMICALS)) { assert.ok(!/%/.test(c.n + c.s), `${k}: concentration is not part of the name`); if (c.noPH) assert.equal(c.pH, 7) }
});
test("only properties the engine reads are offered", () => {
 for (const a of PROPS) { const f = E.newSheet("p"), u = src(f, "water", { mode: "F", F: 2 }), h = E.addUnit(f, "heater", 150, 0, { Qmax: 100, q: 100 }), p = E.addUnit(f, "product", 300, 0, {}); E.addStream(f, u, "out", h, "in"); const s = E.addStream(f, h, "out", p, "in"); go(f); const z0 = { ...s.s }; u.p[a.k] = a.k === "pH" ? 3 : a.k === "cp" ? 2 : 0.5; go(f); assert.notDeepEqual({ ...s.s }, z0, a.k) }
});
test("fixed-flow water: the flow is specified and the pressure follows from the line", () => {
 const f = E.newSheet("a"), u = src(f, "water", { mode: "F", F: 5 }), p = E.addUnit(f, "product", 300, 0, { P: 1 }), s = E.addStream(f, u, "out", p, "in"); go(f);
 near(s.s.F, 5); near(s.s.T, 20); const P1 = s.s.P; p.p.P = 2; go(f); near(s.s.F, 5); near(s.s.P - P1, 1, 1e-6, "pressure follows back pressure")
});
test("pressure-controlled water: the flow is calculated and falls with back pressure", () => {
 for (const model of [undefined, { hyd: "sqrt", pH: "smooth" }]) { const f = E.newSheet("b"); if (model) f.model = model; const u = src(f, "water", { mode: "P", P: 3, F: 99 }), v = E.addUnit(f, "valve", 150, 0, { Gmax: 2, open: 100 }), p = E.addUnit(f, "product", 300, 0, { P: 0 }); E.addStream(f, u, "out", v, "in"); const s = E.addStream(f, v, "out", p, "in"); go(f); const F0 = s.s.F; assert.ok(F0 > 1 && F0 < 20); p.p.P = 2; go(f); assert.ok(s.s.F < F0 && s.s.F > 0); p.p.P = 3.5; go(f); near(s.s.F, 0) }
});
test("acid, alkali and hydrocarbon carry pH, cp and temperature through a mixer, pump and valve into a tank", () => {
 const f = E.newSheet("c"), a = src(f, "hcl", { mode: "F", F: 1 }), b = src(f, "naoh", { mode: "F", F: 1 }, 100), m = E.addUnit(f, "mixer", 150, 50, {}), pu = E.addUnit(f, "pump", 250, 50, {}), v = E.addUnit(f, "valve", 350, 50, { Gmax: 0.8, open: 100 }), t = E.addUnit(f, "tank", 500, 100, { L0: 10, area: 0.1, height: 10 }), p = E.addUnit(f, "product", 700, 100, {});
 const sa = E.addStream(f, a, "out", m, "in1"), sb = E.addStream(f, b, "out", m, "in2"), sm = E.addStream(f, m, "out", pu, "in"); E.addStream(f, pu, "out", v, "in"); const st = E.addStream(f, v, "out", t, "in1"); E.addStream(f, t, "out1", p, "in"); go(f, 5);
 near(E.pHOf(sa.s.c), 1, 1e-6); near(E.pHOf(sb.s.c), 13, 1e-6); near(st.s.F, 2, 1e-3); near(m.s.cp, (3.47 + 3.65) / 2, 1e-3); const ph = E.pHOf(sm.s.c); assert.ok(ph > 2 && ph < 12); near(E.pHOf(st.s.c), ph, 1e-9);
 assert.equal(mixText(f, p.id), "HCl, NaOH"); assert.equal(mixText(f, sa.id), "HCl");
 const g = E.newSheet("d"), o = src(g, "crude", { mode: "F", F: 2 }), h = E.addUnit(g, "heater", 150, 0, { Qmax: 78, q: 100 }), q = E.addUnit(g, "product", 300, 0, {}); E.addStream(g, o, "out", h, "in"); const so = E.addStream(g, h, "out", q, "in"); go(g, 120); near(so.s.T, 40 + 78 / (1.95 * 2), 0.01, "crude cp sets the temperature rise")
});
test("each side of an exchanger keeps its own source", () => {
 const f = ALL_SCN.find(s => s.id === "hx").build(), T = t => f.units.find(u => u.tag === t).id; assert.deepEqual(sourcesOf(f, T("To user")).map(u => u.tag), ["Process"]); assert.deepEqual(sourcesOf(f, T("Oil return")).map(u => u.tag), ["Hot oil"])
});
test("operating changes keep the material and the design", () => {
 const f = E.newSheet("e"), u = src(f, "hcl", { mode: "F" }); for (const [k, v] of [["F", 5], ["P", 3], ["T", 20]]) setDesign(u, k, v);
 u.p.F = 8; u.p.T = 35; assert.equal(materialOf(u).n, "Hydrochloric acid"); assert.deepEqual(offDesign(u), ["F", "T"]); assert.equal(designOf(u, "F"), 5);
 u.p.pH = 2; assert.equal(materialOf(u).key, "hcl"); assert.ok(isEdited(u, "pH") && !isEdited(u, "cp"));
 const g = load(f).units[0]; assert.deepEqual([g.p.F, g.p.dF, g.p.T, g.p.dT, g.p.chem, g.p.pH], [8, 5, 35, 20, "hcl", 2]); toDesign(g); assert.deepEqual([g.p.F, g.p.T], [5, 20]); assert.deepEqual(offDesign(g), []);
 const o = E.addUnit(f, "feed", 0, 90, { mode: "F", F: 4 }), keep = holdDesign(f); o.p.F = 6; keep(); assert.equal(designOf(o, "F"), 4); assert.equal(o.p.dT, undefined)
});
test("a disturbance on a source nobody specified does not count as a specification", async () => {
 const { isSpecified } = await import("../src/core/materials.js"), f = ALL_SCN.find(s => s.id === "furnace").build(), u = f.units.find(x => x.type === "feed"), keep = holdDesign(f); u.p.F = 6.5; keep(); assert.ok(!isSpecified(u)); applyChem(u, "crude"); assert.ok(isSpecified(u))
});
test("custom fluids and destinations survive save and load; damaged values do not", () => {
 const f = E.newSheet("g"), u = E.addUnit(f, "feed", 0, 0, { chem: "", mat: "Whey", cp: 3.9 }), p = E.addUnit(f, "product", 300, 0, { dest: "storage", P: 1, dP: 1 }); assert.equal(materialOf(load(f).units[0]).n, "Whey"); assert.equal(destOf(load(f).units[1]), "storage");
 u.p.dF = "x"; u.p.dT = 1e9; p.p.dest = "constructor"; const g = load(f); assert.equal(g.units[0].p.dF, undefined); assert.equal(g.units[0].p.dT, 600); assert.equal(destOf(g.units[1]), "");
 u.p.chem = "toString"; u.p.mat = ""; assert.equal(materialOf(load(f).units[0]).n, "Unspecified fluid"); assert.ok(DESTS.flare)
});
test("sheets from earlier versions load with the same parameters and solve the same", () => {
 for (const id of [...new Set([...ALL_SCN.map(s => s.id), ...BASE_IDS])]) {
  const f = baseSheetAny(id), raw = JSON.parse(ser(f)), g = sanitize(raw).f, h = sanitize({ ...raw, format: 2 }).f;
  f.units.forEach((u, i) => { if (u.type === "feed" || u.type === "product") { for (const k of Object.keys(u.p)) assert.equal(g.units[i].p[k], u.p[k], `${id} ${u.tag} ${k}`); assert.ok(!("dF" in g.units[i].p) && !("dP" in g.units[i].p), "nothing is added on load") } });
  go(g, 30); go(h, 30); assert.deepEqual(g.streams.map(s => s.s.F), h.streams.map(s => s.s.F))
 }
 const old = (ico, chem) => materialOf({ type: "feed", p: { ico, chem } }).n; assert.equal(old("STM"), "Steam"); assert.equal(old("CW"), "Cooling water"); assert.equal(old("HCl", "hcl"), "Hydrochloric acid"); assert.equal(destOf({ type: "product", p: { ico: "FLR" } }), "flare")
});
const baseSheetAny = id => { const s = ALL_SCN.find(x => x.id === id); return s ? s.build() : baseSheet(id) };
test("design values do not reach the engine", () => {
 const dir = new URL("../src/physics/", import.meta.url); for (const n of readdirSync(dir)) assert.ok(!/\.p\.(dF|dP|dT|mat|dest)\b/.test(readFileSync(new URL(n, dir), "utf8")), n)
});
