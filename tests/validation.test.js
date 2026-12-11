/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Verification: LoopLab against exact answers and against the DCS behaviour it teaches.
   Each test states the exact answer, the tolerance and why that tolerance (mostly: explicit Euler, dt 0.1 s).
   scripts/validation-report.mjs runs the same cases and writes docs/VALIDATION.md. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASES } from "../scripts/validation-cases.mjs";

for (const c of CASES) test(`${c.id} ${c.title}`, () => { const r = c.run(); assert.ok(r.pass, `${c.id}: ${r.detail}`) });
