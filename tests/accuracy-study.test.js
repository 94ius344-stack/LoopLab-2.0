/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The formula and cross-check cases of the accuracy study (scripts/accuracy-cases.mjs) stay inside their tolerance.
   The real-world cases have no pass mark: they only have to run and give a finite number. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runAll } from "../scripts/accuracy-cases.mjs";

const rows = runAll();
for (const r of rows) {
 test(`accuracy ${r.id}: ${r.title}`, () => {
  assert.ok(!r.err, r.err); assert.ok(isFinite(r.app) && isFinite(r.ref), "finite values");
  if (r.part !== "R") assert.ok(r.pass, `got ${r.app}, reference ${r.ref}, allowed ± ${r.lim}`)
 })
}
