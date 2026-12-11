/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Display units (ui/units.js, Settings › Engineering › Units): conversions both ways, presets, defaults. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHEMA, clean, createSettings } from "../src/storage/settings.js";
import * as U from "../src/ui/units.js";

const store = new Map(), settings = createSettings({ getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) });
U.useSettings(settings);
const near = (a, b, tol, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} is not ${b} ± ${tol}`);

test("units: the default is bar, L/s and °C, and changes nothing", () => {
 U.usePreset("si"); assert.equal(U.summary(), "barg · L/s · °C");
 for (const q of ["F", "P", "T", "Q", "V", "dP"]) assert.equal(U.cv(q, 12.345), 12.345, q);
 assert.equal(U.fq("F", 5, 2), "5.00 L/s"); assert.equal(U.fq("P", 3.17, 2), "3.17 barg")
});
test("units: conversions against known values, and back", () => {
 const set = (k, v) => assert.ok(settings.set(k, v), `${k}=${v}`);
 set("uFlow", "m3/h"); near(U.cv("F", 5), 18, 1e-9); set("uFlow", "bbl/d"); near(U.cv("F", 1), 543.44, 0.01); set("uFlow", "gpm"); near(U.cv("F", 1), 15.8503, 1e-3);
 set("uPres", "psi"); near(U.cv("P", 1), 14.5038, 1e-3); assert.equal(U.un("P"), "psig"); assert.equal(U.un("dP"), "psi");
 set("uPres", "kgcm2"); near(U.cv("P", 1), 1.019716, 1e-5); assert.equal(U.un("P"), "kg/cm²g");
 set("uPres", "kPa"); near(U.cv("P", 2.5), 250, 1e-9); assert.equal(U.un("P"), "kPa(g)");
 set("uTemp", "F"); near(U.cv("T", 100), 212, 1e-9); near(U.cv("T", -40), -40, 1e-9); near(U.backD("dT", 9), 5, 1e-9);
 set("uTemp", "K"); near(U.cv("T", 0), 273.15, 1e-9);
 set("uPower", "MW"); near(U.cv("Q", 5000), 5, 1e-9); set("uVol", "m3"); near(U.cv("V", 2000), 2, 1e-9);
 for (const q of ["F", "P", "T", "Q", "V"]) for (const v of [-3.2, 0, 7.5, 640]) near(U.back(q, U.cv(q, v)), v, 1e-9, q);
 assert.equal(U.matchPreset(), "custom")
});
test("units: presets, labels and steps", () => {
 assert.ok(U.usePreset("oilfield")); assert.equal(U.summary(), "psig · bbl/d · °F"); assert.equal(settings.get("units"), "oilfield");
 assert.deepEqual(U.relabel("Max flow L/s"), ["Max flow bbl/d", "F"]); assert.deepEqual(U.relabel("Head bar"), ["Head psi", "dP"]);
 assert.deepEqual(U.relabel("Capacity L/bar"), ["Capacity L/bar", ""]); assert.deepEqual(U.relabel("Range low"), ["Range low", ""]);
 assert.ok([1, 2, 5].includes(U.stepU("F", 1) / Math.pow(10, Math.floor(Math.log10(U.stepU("F", 1))))));
 assert.ok(U.usePreset("refinery")); assert.equal(U.un("P"), "kg/cm²g"); assert.equal(U.un("F"), "m³/h");
 U.usePreset("si")
});
test("units: settings accept every choice; an old store with units \"si\" keeps bar, L/s, °C", () => {
 for (const k of ["uFlow", "uPres", "uTemp", "uPower", "uVol"]) for (const v of Object.keys(U.UNITS[k])) assert.ok(SCHEMA[k].ok.includes(v), `${k} ${v}`);
 for (const k of Object.keys(U.PRESETS)) assert.ok(SCHEMA.units.ok.includes(k), k);
 const c = clean({ units: "si" }); assert.equal(c.uPres, "bar"); assert.equal(c.uFlow, "L/s"); assert.equal(c.uTemp, "C")
});
