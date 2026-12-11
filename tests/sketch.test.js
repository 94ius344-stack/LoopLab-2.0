/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The sketch (ui/ink.js) is drawing only: it is kept in the file, cleaned on opening, and changes nothing in the plant. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as E from "../src/engine.js";
import { sanitize, cleanInk, ser } from "../src/storage/import-export.js";
import { inkPath, inkHits } from "../src/app/sketch.js";
import { SCN } from "../src/scenarios/examples.js";

const S = { c: "red", w: 2, p: [0, 0, 50, 0, 100, 10] };

test("a sketch is saved and opened unchanged; a file without one gets none", () => {
 const raw = JSON.parse(ser(SCN[0].build()));
 assert.equal(sanitize(raw).f.ink, undefined);
 const { f, drop } = sanitize({ ...raw, ink: [S, { c: "ink", w: 5, p: [1.5, 2, 3, 4] }] });
 assert.deepEqual(f.ink, [S, { c: "ink", w: 5, p: [1.5, 2, 3, 4] }]);
 assert.equal(drop, 0);
 assert.deepEqual(sanitize(JSON.parse(ser(f))).f.ink, f.ink);
});

test("bad strokes are left out or brought into range", () => {
 assert.deepEqual(cleanInk("x"), []);
 assert.deepEqual(cleanInk([null, "junk", { p: "1,2" }, { p: [1, 2] }, { p: [1, 2, 3] }, { p: [0, 0, NaN, 1] }, { p: [0, 0, "1", 1] }, { p: [0, 0, Infinity, 1] }]), []);
 assert.deepEqual(cleanInk([{ c: "<b>", w: 99, p: [1e9, -1e9, 0.26, 0.74] }]), [{ c: "ink", w: 12, p: [50000, -50000, 0.5, 0.5] }]);
 assert.deepEqual(cleanInk([{ c: "blue", w: "a", p: [0, 0, 1, 1], extra: "<script>" }]), [{ c: "blue", w: 2, p: [0, 0, 1, 1] }]);
 assert.equal(cleanInk(Array.from({ length: 600 }, () => S)).length, 500);
 assert.equal(cleanInk([{ p: Array(10000).fill(1) }])[0].p.length, 4000);
});

test("a plant runs exactly the same with a sketch on it", () => {
 for (const sc of SCN.slice(0, 4)) {
  const a = sc.build(), b = sc.build(); b.ink = [S, { c: "blue", w: 5, p: [-200, -200, 400, 300] }];
  E.initAll(a); E.initAll(b); const ca = E.compile(a), cb = E.compile(b);
  E.run(a, ca, 120); E.run(b, cb, 120);
  const st = f => JSON.stringify(f.units.map(u => u.s), (k, v) => typeof v === "number" ? +v.toPrecision(12) : v);
  assert.equal(st(b), st(a), sc.id);
  assert.deepEqual(E.validate(b, cb), E.validate(a, ca), sc.id);
 }
});

test("path and eraser geometry", () => {
 assert.equal(inkPath([0, 0]), "");
 assert.equal(inkPath([0, 0, 10, 0]), "M0 0L10 0");
 assert.equal(inkPath([0, 0, 10, 0, 20, 10]), "M0 0L5 0Q10 0 15 5L20 10");
 const L = [S, { c: "ink", w: 2, p: [0, 100, 0, 200] }];
 assert.deepEqual(inkHits(L, 50, 3, 2), [0]);                // near the first segment
 assert.deepEqual(inkHits(L, 50, 30, 2), []);               // well away from both
 assert.deepEqual(inkHits(L, 1, 150, 1), [1]);              // the width counts
 assert.deepEqual(inkHits([{ c: "ink", w: 2, p: [5, 5, 5.5, 5] }], 5, 7, 2), [0]);   // a dot
});

test("the sketch takes no clicks and is in the ribbon for Build and View", () => {
 const css = readFileSync(new URL("../css/shell.css", import.meta.url), "utf8");
 assert.match(css, /\.ink\{[^}]*pointer-events:none/);
 const shell = readFileSync(new URL("../src/ui/shell.js", import.meta.url), "utf8");
 assert.equal((shell.match(/g\("Sketch", L\("ink\.pen"\)/g) || []).length, 2);
 const ink = readFileSync(new URL("../src/ui/ink.js", import.meta.url), "utf8");
 assert.match(ink, /addEventListener\("pointerdown", e => \{\s*if \(!ui\.ink \|\| !ui\.fs \|\| e\.button !== 0/);   // only the left button, only in pen or eraser mode
});
