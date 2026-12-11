/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* The colour of the liquid in a vessel (ui/fluid-look.js): real colours, mixed by what flows in. Display only. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { FLUID_COLOR, CLEAR, advanceLook, vesselColor, liquidPath } from "../src/ui/fluid-look.js";
import { CHEMICALS } from "../src/core/chemicals.js";

const lum = hex => [1, 3, 5].reduce((a, i) => a + parseInt(hex.slice(i, i + 2), 16), 0) / 3;
function line(chem, L0 = 50) {
 const f = E.newSheet("t"); f.model = { hyd: "sqrt", pH: "strong", dyn: true };
 const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, chem }), t = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0 });
 E.addStream(f, a, "out", t, "in"); E.initAll(f); return { f, t, a, c: E.compile(f) }
}
test("fluid colours: every library fluid has one; colourless liquids look like water", () => {
 for (const k of Object.keys(CHEMICALS)) assert.match(FLUID_COLOR[k], /^#[0-9a-f]{6}$/, k);
 for (const k of ["water", "hcl", "naoh", "ethanol", "salts", "brine"]) assert.equal(FLUID_COLOR[k], CLEAR, k);
 assert.ok(lum(FLUID_COLOR.crude) < 40, "crude is near black"); assert.ok(lum(FLUID_COLOR.lime) > 220, "lime slurry is milky white")
});
test("a tank fed with crude is dark, not blue", () => {
 const { f, t } = line("crude"); advanceLook(f); assert.equal(vesselColor(f, t).fill, FLUID_COLOR.crude)
});
test("crude into a tank of water darkens it over time, by volume", () => {
 const { f, t, a, c } = line("water", 50); advanceLook(f); const w = lum(vesselColor(f, t).fill);
 a.p.chem = "crude"; let last = w;
 for (let i = 0; i < 4; i++) { E.run(f, c, 60); advanceLook(f); const l = lum(vesselColor(f, t).fill); assert.ok(l < last, `${l} < ${last}`); last = l }
 assert.ok(last < w * 0.35, `a third of crude makes the tank dark: ${last} of ${w}`)
});
test("liquid path: empty draws nothing, a calm surface is flat", () => {
 assert.equal(liquidPath(-40, 40, 59, 0), "");
 const d = liquidPath(-40, 40, 59, 30, 0, 1.2), ys = [...d.matchAll(/L(-?[\d.]+) (-?[\d.]+)/g)].map(m => +m[2]).filter(y => y < 59);
 assert.ok(ys.every(y => Math.abs(y - 29) < 1e-9), d)
});
