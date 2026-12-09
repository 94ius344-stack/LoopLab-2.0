/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Every lesson: the scripted walkthrough completes it; doing nothing does not. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { LESSONS } from "../src/scenarios/lessons.js";
import { startTask, tickTask } from "../src/assessment/task.js";

function play(def, solve, secs = 2400) {
 const { fs, task } = startTask(def); const c = E.compile(fs);
 for (let i = 0, n = Math.round(secs / 0.1); i < n && !task.done; i++) { E.step(fs, c, 0.1); tickTask(fs, task, 0.1); if (solve) def.solve(fs, task) }
 return { fs, task }
}
test("at least 6 lessons, unique ids", () => { assert.ok(LESSONS.length >= 6); assert.equal(new Set(LESSONS.map(l => l.id)).size, LESSONS.length) });
for (const def of LESSONS) {
 test(`${def.id}: walkthrough completes`, () => { const { task } = play(def, true); assert.equal(task.done, true, `stuck at step ${task.cur + 1}: ${task.steps[task.cur]?.text}`) });
 test(`${def.id}: doing nothing does not`, () => { const { task } = play(def, false, 900); assert.equal(task.done, false); assert.equal(task.cur, 0) });
}
test("feedforward lesson records both peak deviations, and FF makes the peak smaller", () => {
 const { task } = play(LESSONS.find(l => l.id === "l-feedforward"), true);
 assert.ok(task.mem.on > 0 && task.mem.off > task.mem.on, `on ${task.mem.on} off ${task.mem.off}`);
});
