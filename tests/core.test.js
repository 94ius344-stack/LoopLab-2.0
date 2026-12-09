/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Seeded RNG, events, snapshots/rewind, recorder, operating-field table. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { E, example } from "./helpers.js";
import { createRng, seedState } from "../src/core/rng.js";
import { createEmitter } from "../src/core/events.js";
import { takeSnapshot, restoreSnapshot, createRewind } from "../src/core/snapshot.js";
import { createRecorder } from "../src/assessment/recorder.js";

test("rng: same seed → same sequence; different seed → different", () => {
 const a = createRng(42), b = createRng(42), c = createRng(43);
 const sa = Array.from({ length: 50 }, a.next), sb = Array.from({ length: 50 }, b.next), sc = Array.from({ length: 50 }, c.next);
 assert.deepEqual(sa, sb); assert.notDeepEqual(sa, sc);
 assert.ok(sa.every(x => x >= 0 && x < 1));
});
test("rng: state can be saved and resumed mid-sequence", () => {
 const a = createRng(7); for (let i = 0; i < 10; i++) a.next();
 const saved = JSON.parse(JSON.stringify(a.state)); const x = [a.next(), a.next()];
 const b = createRng(saved); assert.deepEqual([b.next(), b.next()], x);
});
test("rng: normal() has mean ≈ 0 and sd ≈ 1", () => {
 const r = createRng(1); const n = 20000; let s = 0, s2 = 0; for (let i = 0; i < n; i++) { const v = r.normal(); s += v; s2 += v * v }
 const m = s / n, sd = Math.sqrt(s2 / n - m * m); assert.ok(Math.abs(m) < 0.03, `mean ${m}`); assert.ok(Math.abs(sd - 1) < 0.03, `sd ${sd}`);
 assert.equal(seedState(5).length, 4);
});
test("no Math.random anywhere in src/ (replay must be deterministic)", () => {
 const root = fileURLToPath(new URL("../src", import.meta.url)); const bad = [];
 const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith(".js") && /Math\.random\s*\(/.test(readFileSync(p, "utf8"))) bad.push(p) } };
 walk(root); assert.deepEqual(bad, []);
});
test("events: on/emit/off, failing listener does not stop others", () => {
 const em = createEmitter(); const got = []; const err = console.error; console.error = () => {};
 em.on("x", () => { throw new Error("boom") }); const off = em.on("x", v => got.push(v));
 em.emit("x", 1); off(); em.emit("x", 2); console.error = err;
 assert.deepEqual(got, [1]);
});
test("snapshot: restored sheet continues exactly like the original", () => {
 const f = example("cascade"); const c = E.compile(f); E.run(f, c, 5);
 const snap = takeSnapshot(f); const g = restoreSnapshot(snap); const cg = E.compile(g);
 E.run(f, c, 120); E.run(g, cg, 120);
 const pick = h => h.units.map(u => [u.tag, u.s.V, u.s.P, u.s.T, u.s.pv, u.p.op]);
 assert.deepEqual(pick(g), pick(f)); assert.equal(g.t, f.t);
});
test("rewind: stores one snapshot per interval, rewinds and truncates", () => {
 const f = example("level"); const c = E.compile(f); const rw = createRewind(5, 10);
 for (let i = 0; i < 600; i++) { E.step(f, c, 0.1); rw.tick(f) }
 assert.equal(rw.size, 5);
 const list = rw.list(); const g = rw.rewindTo(1); assert.ok(Math.abs(g.t - list[1].t) < 1e-9); assert.equal(rw.size, 2);
});
test("recorder: set() changes operating fields and logs from/to; refuses design fields", () => {
 const f = example("level"); const rec = createRecorder(); const p = E.byTag(f, "LIC-101");
 assert.equal(rec.set(f, p, "sp", 60), true); assert.equal(p.p.sp, 60);
 assert.equal(rec.set(f, p, "kc", 99), false); assert.notEqual(p.p.kc, 99);
 assert.equal(rec.log.length, 1);
 assert.deepEqual({ ...rec.log[0], t: 0 }, { t: 0, src: "operator", unit: p.id, tag: "LIC-101", field: "sp", from: 50, to: 60, label: "LIC-101 sp 60" });
 rec.record({ t: 5, src: "scenario", label: "Inlet 7.5 L/s" }); assert.equal(rec.operatorActions().length, 1); assert.equal(rec.since(1).length, 1);
});
test("operating-field table covers what the simulate panel lets an operator change", () => {
 for (const [t, f] of [["pid", "sp"], ["pid", "mode"], ["valve", "open"], ["pump", "on"], ["trip", "byp"], ["esd", "on"], ["feed", "F"]]) assert.ok(E.isOperating(t, f), `${t}.${f}`);
 for (const [t, f] of [["pid", "kc"], ["valve", "Gmax"], ["tank", "area"], ["psv", "set"]]) assert.ok(!E.isOperating(t, f), `${t}.${f} is design`);
});
