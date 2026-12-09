/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* v1 compatibility and safe import. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, SCN, example } from "./helpers.js";
import { sanitize, ser, serT, exportText, limit, FORMAT, snapG } from "../src/storage/import-export.js";

const scnIds = SCN.map(s => s.id);
// import snaps positions to the 10 px grid (as v1 did); some examples sit off-grid
const topo = f => ({ units: f.units.map(u => [u.id, u.type, u.tag, snapG(u.x), snapG(u.y), !!u.flip, JSON.stringify(u.p)]), streams: f.streams.map(s => [s.id, s.a, s.b]), signals: f.signals.map(g => [g.id, g.a, g.b]) });

for (const s of SCN) {
 test(`v1 sheet "${s.id}" (as saved by LoopLab 1.0) imports unchanged`, () => {
  const f = example(s.id, 60); f.scn = s.id;
  const v1json = ser(f);                       // v1 saved exactly this (localStorage and Export)
  const { f: g, drop } = sanitize(JSON.parse(v1json), { scnIds });
  assert.equal(drop, 0); assert.deepEqual(topo(g), topo(f)); assert.equal(g.scn, s.id);
  // and it still simulates to the same steady state as a fresh build
  E.settle(g, 900); const c = E.compile(g); E.run(g, c, 1);
  const h = example(s.id); const ch = E.compile(h); E.run(h, ch, 1);
  for (const p of h.units.filter(u => u.type === "pid")) assert.ok(Math.abs(E.byTag(g, p.tag).s.pv - p.s.pv) < 0.5, p.tag);
 });
}
test("v2 export carries format, app and copyright, and re-imports", () => {
 const f = example("hx", 60); const j = JSON.parse(exportText(f));
 assert.equal(j.format, FORMAT); assert.equal(j.app, "LoopLab"); assert.match(j.copyright, /Nour Mustafa/);
 const { f: g, drop } = sanitize(j, { scnIds }); assert.equal(drop, 0); assert.deepEqual(topo(g), topo(f));
});
test("hostile input: bad ids, unknown types, NaN coordinates and dangling wires are dropped", () => {
 const f = example("level", 10); const raw = JSON.parse(ser(f));
 raw.units.push({ id: "u500", type: "nuke", x: 0, y: 0, p: {} }, { id: "bad", type: "tank", x: 0, y: 0 }, { id: "u501", type: "tank", x: "NaN", y: 0 });
 raw.streams.push({ id: "s900", a: ["u999", "out"], b: ["u1", "in"] });
 raw.signals.push({ id: "g900", a: ["u1", "out"], b: ["u2", "zz"] });
 raw.units[1].p.area = 1e9; raw.units[1].p.height = "abc";
 const { f: g, drop } = sanitize(raw, { scnIds });
 assert.equal(drop, 5);
 const tk = g.units.find(u => u.type === "tank"); assert.equal(tk.p.area, 100); assert.equal(tk.p.height, 2);
});
test("not a sheet → throws; unknown example link is not kept", () => {
 assert.throws(() => sanitize({ foo: 1 })); assert.throws(() => sanitize(null));
 const f = example("level", 1); const raw = JSON.parse(ser(f)); raw.scn = "made-up";
 assert.equal(sanitize(raw, { scnIds }).f.scn, undefined);
});
test("undo serialisation drops runtime state, clock and events", () => {
 const f = example("level", 5); f.ev = [{ t: 1, l: "x" }]; const t = JSON.parse(serT(f));
 assert.equal(t.t, undefined); assert.equal(t.ev, undefined); assert.ok(t.units.every(u => u.s === undefined));
});
test("limits: clamp to range, non-finite → null, transmitter range ends cannot cross", () => {
 assert.equal(limit({ type: "pid", p: {} }, "kc", 1e6), 100);
 assert.equal(limit({ type: "pid", p: {} }, "kc", Infinity), null);
 const tx = { type: "tx", p: { lo: 0, hi: 10 } };
 assert.ok(limit(tx, "hi", -5) > 0); assert.ok(limit(tx, "lo", 50) < 10);
});
