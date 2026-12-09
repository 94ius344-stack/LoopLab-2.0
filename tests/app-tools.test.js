/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Redesign tools: arrange, copy/paste, performance metrics, CSV, recent projects, recovery, joining an exam. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { align, distribute, inRect, extract, paste } from "../src/app/arrange.js";
import { loopMetrics, toCSV } from "../src/analysis/metrics.js";
import { createRecents, createRecovery } from "../src/storage/projects.js";
import { finalize, newId } from "../src/exams/package.js";
import { encodeExam, normCode, joinExam } from "../src/exams/transport-file.js";
import { newSheet, addUnit, addStream, addSignal } from "../src/core/model.js";
import { sanitize } from "../src/storage/import-export.js";

const memStore = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m } };
const B = [-20, -10, 20, 10];

test("arrange: align edges and centres, snapped to the grid", () => {
 const U = [{ id: "a", x: 100, y: 100, box: B }, { id: "b", x: 230, y: 160, box: [-40, -30, 40, 30] }];
 assert.deepEqual(align(U, "left"), { a: { x: 100, y: 100 }, b: { x: 120, y: 160 } });
 assert.deepEqual(align(U, "bottom"), { a: { x: 100, y: 180 }, b: { x: 230, y: 160 } });
 assert.deepEqual(align(U, "middle").a.y, 130);
 assert.deepEqual(align(U.slice(0, 1), "left"), {});
 assert.throws(() => align(U, "diagonal"));
});
test("arrange: distribute and rubber-band selection", () => {
 const U = [{ id: "a", x: 0, y: 0, box: B }, { id: "b", x: 30, y: 50, box: B }, { id: "c", x: 300, y: 10, box: B }];
 assert.deepEqual(distribute(U, "h"), { a: { x: 0, y: 0 }, b: { x: 150, y: 50 }, c: { x: 300, y: 10 } });
 assert.deepEqual(distribute(U.slice(0, 2), "h"), {});
 assert.deepEqual(inRect(U, { x0: -5, y0: -5, x1: 40, y1: 45 }).sort(), ["a", "b"]);
});
test("arrange: copy and paste keeps internal connections and remaps sensors, with fresh tags", () => {
 const f = newSheet("t"); const fd = addUnit(f, "feed", 0, 0), tk = addUnit(f, "tank", 200, 0), lt = addUnit(f, "tx", 260, -40, { k: "LT", v: "L" });
 const s = addStream(f, fd, "out", tk, "in1"); lt.p.tg = tk.id; const pid = addUnit(f, "pid", 300, -80); addSignal(f, lt, "out", pid, "pv");
 const clip = extract(f, [fd.id, tk.id, lt.id, pid.id]);
 assert.equal(clip.streams.length, 1); assert.equal(clip.signals.length, 1); assert.equal(clip.units[0].s, undefined);
 const ids = paste(f, clip, 400, 0, { addUnit, addStream, addSignal });
 assert.equal(ids.length, 4); assert.equal(f.units.length, 8); assert.equal(f.streams.length, 2); assert.equal(f.signals.length, 2);
 const nlt = f.units.find(u => u.id === ids[2]); assert.equal(nlt.p.tg, ids[1]);
 assert.equal(new Set(f.units.map(u => u.tag)).size, 8);
 assert.equal(sanitize(JSON.parse(JSON.stringify(f))).drop, 0);
 // a sensor copied without its target keeps measuring the original
 const only = paste(f, extract(f, [lt.id]), 0, 100, { addUnit, addStream, addSignal });
 assert.equal(f.units.find(u => u.id === only[0]).p.tg, tk.id); assert.ok(s);
});
test("metrics: IAE, max error, travel, overshoot from a recorded history", () => {
 const h = []; for (let i = 0; i <= 20; i++) { const t = i; const sp = i < 5 ? 40 : 60; const pv = i < 5 ? 40 : i < 8 ? 50 : i < 10 ? 66 : 60; h.push({ t, v: { "u1:pv": pv, "u1:sp": sp, "u1:op": i % 2 ? 50 : 52 } }) }
 const m = loopMetrics(h, "u1");
 assert.equal(m.span, 20); assert.equal(m.emax, 10); assert.ok(Math.abs(m.iae - (3 * 10 + 2 * 6)) < 1e-9);
 assert.equal(m.overshoot, 30); assert.equal(m.travel, 40); assert.equal(m.reversals, 19);
 assert.equal(loopMetrics(h, "nope"), null);
 assert.equal(loopMetrics(h, "u1", 15).spStep, false);
});
test("metrics: CSV in engineering units, quoted labels, empty cells for gaps", () => {
 const csv = toCSV([{ t: 0, v: { a: 50 } }, { t: 0.5, v: {} }], [{ key: "a", label: 'LT-101, "level" m', conv: p => p / 100 * 4 }]);
 assert.equal(csv, 'time_s,"LT-101, ""level"" m"\r\n0.0,2\r\n0.5,\r\n');
});
test("recents: newest first, refresh, pin survives trimming, remove", () => {
 let max = 2; const st = memStore(); const r = createRecents(st, () => max);
 const a = r.touch({ name: "A", kind: "library", ref: "A" }, 1), b = r.touch({ name: "B", kind: "example", ref: "level" }, 2);
 r.pin(a.id, true); r.touch({ name: "C", kind: "library", ref: "C" }, 3); r.touch({ name: "D", kind: "library", ref: "D" }, 4);
 assert.deepEqual(r.list().map(e => e.name), ["D", "C", "A"]);
 r.touch({ name: "A2", kind: "library", ref: "A" }, 5); assert.equal(r.list()[0].name, "A2"); assert.equal(r.list()[0].pinned, true); assert.equal(r.list()[0].id, a.id);
 r.remove(a.id); assert.equal(r.get(a.id), null); assert.ok(b);
 st.setItem("looplab.recent.v1", "{broken"); assert.deepEqual(r.list(), []);
 r.touch({ name: "X", kind: "bogus" }); assert.deepEqual(r.list(), []);
});
test("recovery: save, load, clear; bad data reads as nothing", () => {
 const st = memStore(), r = createRecovery(st);
 assert.equal(r.load(), null); assert.equal(r.save({ name: "n", data: "{}" }, 9), true); assert.equal(r.load().t, 9);
 r.clear(); assert.equal(r.load(), null);
 st.setItem("looplab.recovery.v1", '{"data":5}'); assert.equal(r.load(), null);
 assert.equal(createRecovery({ setItem() { throw new Error("full") } }).save({ data: "" }), false);
});
let k = 3; const rand = () => (k = (k * 1103515245 + 12345) >>> 0);
const EX = (o = {}) => finalize({ id: newId(rand), title: "Join test", base: "level", seed: 1, limit: 300, brief: "", events: [], objectives: [{ type: "safety", w: 1 }], ...o });
test("join exam: code normalisation", () => {
 assert.equal(normCode(" loop-7kq2-m9x "), "LOOP-7KQ2-M9X"); assert.equal(normCode("7KQ2M9X"), "LOOP-7KQ2-M9X");
 assert.equal(normCode("LOOP-7KQ2-M9"), null); assert.equal(normCode("LOOP-IIII-OOO"), null); assert.equal(normCode(""), null);
});
test("join exam: matching file, wrong exam, altered, damaged, missing, bad code", () => {
 const p = EX(), q = EX({ title: "Other" }), file = encodeExam(p);
 assert.equal(joinExam(file, p.code.toLowerCase()).pkg.code, p.code);
 assert.equal(joinExam(encodeExam(q), p.code).why, "mismatch");
 assert.equal(joinExam(file, "LOOP-12").why, "format");
 assert.equal(joinExam("", p.code).why, "file"); assert.equal(joinExam("{}", p.code).why, "file"); assert.equal(joinExam("not json", p.code).why, "file");
 const edited = encodeExam({ ...p, limit: 600 }); assert.equal(joinExam(edited, p.code).why, "altered");
 const relabel = JSON.stringify({ ...JSON.parse(file), code: q.code }); assert.equal(joinExam(relabel, p.code).why, "altered");
 const o = JSON.parse(file); o.data = o.data.slice(0, 40) + "AAAA" + o.data.slice(44); assert.ok(joinExam(JSON.stringify(o), p.code).error);
 assert.ok(E);
});
