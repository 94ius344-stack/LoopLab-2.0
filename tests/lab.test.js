/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The lab course (scenarios/lab.js): twelve experiments that use every lesson and assignment once, and their status. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAB, labStatus } from "../src/scenarios/lab.js";
import { LESSONS } from "../src/scenarios/lessons.js";
import { ASSIGNMENTS } from "../src/scenarios/assignments.js";
import { ALL_SCN } from "../src/scenarios/catalog.js";

test("twelve experiments, numbered 1 to 12, each with a title, an aim and at least one checked part", () => {
 assert.deepEqual(LAB.map(x => x.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
 for (const x of LAB) { assert.ok(x.title && x.aim); assert.ok(x.lessons.length + x.asg.length > 0) }
});

test("every lesson and every assignment is in exactly one experiment, and every id exists", () => {
 const L = LAB.flatMap(x => x.lessons), A = LAB.flatMap(x => x.asg);
 assert.deepEqual([...L].sort(), LESSONS.map(d => d.id).sort());
 assert.deepEqual([...A].sort(), ASSIGNMENTS.map(d => d.id).sort());
 for (const x of LAB) if (x.ex) assert.ok(ALL_SCN.some(s => s.id === x.ex), x.ex);
});

test("status: new, going and done", () => {
 const x = LAB[0], none = () => false, all = () => true;
 assert.deepEqual(labStatus(x, none, none), { done: 0, total: 3, state: "new" });
 assert.equal(labStatus(x, id => id === "l-man-auto", none).state, "going");
 assert.equal(labStatus(x, none, none, id => id === "a-level").state, "going", "a started assignment counts");
 assert.deepEqual(labStatus(x, all, all), { done: 3, total: 3, state: "done" });
});
