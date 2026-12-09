/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Regression oracle: the modular engine must reproduce the v1 printouts character for character. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { engineReport, tuneReport } from "./helpers.js";

const base = n => readFileSync(new URL(`./baseline/${n}`, import.meta.url), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trimEnd();
const lines = s => s.split("\n").map(l => l.trimEnd());

function same(actual, expected) {
 const a = lines(actual.trimEnd()), e = lines(expected);
 for (let i = 0; i < Math.max(a.length, e.length); i++) assert.equal(a[i], e[i], `line ${i + 1} differs`);
}
test("baseline: 13 examples, disturbances and bump tests match v1", () => same(engineReport(), base("engine_v1.txt")));
test("baseline: tuning check and auto-tune match v1", () => same(tuneReport(), base("tune_v1.txt")));
