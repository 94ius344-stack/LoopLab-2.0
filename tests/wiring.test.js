/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
import test from "node:test";
import assert from "node:assert/strict";
import { newSheet, addUnit, addSignal, portOf, ports } from "../src/engine.js";
import { resolveDrop, openPorts, portLabel } from "../src/flowsheet/wiring.js";

const why = (c, u, p) => u.id === c.u ? "self" : p.k !== c.k ? "kind" : p.d === c.d ? "direction" : "";
function plant() {
 const f = newSheet("w"), add = (t, p, tag) => addUnit(f, t, f.units.length * 100, 0, p, tag);
 return { f, lt: add("tx", { k: "LT", v: "L" }, "LT-1"), ic: add("pid", {}, "LIC-1"), v: add("valve", {}, "LV-1"), ic2: add("pid", {}, "FIC-2"), p: add("pump", {}, "P-1"), t: add("trip", {}, "I-1"), no: add("logic", { fn: "NOT" }, "UZ-1"), r: add("ratio", {}, "FFY-1"), k: add("tank", {}, "TK-1") }
}
const start = (u, n) => { const p = portOf(u, n); return { u: u.id, n, k: p.k, d: p.d } };
const drop = (f, a, n, b, m) => { const r = resolveDrop(f, start(a, n), b, m ? portOf(b, m) : null, { x: b.x, y: b.y }, why); if (r.why) return r.why; const s = f.units.find(u => u.id === r.c.u); return r.c.d === "out" ? `${s.tag}.${r.c.n}>${r.u.tag}.${r.n}` : `${r.u.tag}.${r.n}>${s.tag}.${r.c.n}` };

test("a signal released anywhere on a unit finds the port that fits", () => {
 const { f, lt, ic, v, ic2, p, t, no, r } = plant();
 assert.equal(drop(f, lt, "out", ic), "LT-1.out>LIC-1.pv"); assert.equal(drop(f, ic, "op", v), "LIC-1.op>LV-1.op"); assert.equal(drop(f, ic, "op", ic2), "LIC-1.op>FIC-2.sp");
 assert.equal(drop(f, t, "out", v), "I-1.out>LV-1.ts"); assert.equal(drop(f, p, "rs", no), "P-1.rs>UZ-1.a"); assert.equal(drop(f, no, "out", p), "UZ-1.out>P-1.run");
 assert.equal(drop(f, r, "out", ic2), "FFY-1.out>FIC-2.sp"); assert.equal(drop(f, ic, "op", r), "LIC-1.op>FFY-1.r"); assert.equal(drop(f, ic, "pv", lt), "LT-1.out>LIC-1.pv")
});
test("a line started at the wrong end is turned round, and says so", () => {
 const { f, lt, ic, v, ic2, p } = plant();
 assert.equal(drop(f, ic, "pv", v, "op"), "LIC-1.op>LV-1.op"); assert.equal(drop(f, ic, "pv", v), "LIC-1.op>LV-1.op"); assert.equal(drop(f, v, "op", ic, "pv"), "LIC-1.op>LV-1.op"); assert.equal(drop(f, ic, "pv", p), "LIC-1.op>P-1.op");
 assert.equal(drop(f, ic, "pv", ic2, "sp"), "LIC-1.op>FIC-2.sp"); assert.equal(drop(f, lt, "out", ic, "op"), "LT-1.out>LIC-1.pv"); assert.equal(drop(f, ic, "op", lt), "LT-1.out>LIC-1.pv");
 assert.match(resolveDrop(f, start(ic, "pv"), v, portOf(v, "op"), v, why).note, /PV is an input of LIC-1/)
});
test("a chosen port is respected, a used input is not taken over, and nonsense is explained", () => {
 const { f, lt, ic, v, ic2, k } = plant();
 assert.equal(drop(f, ic, "op", ic2, "pv"), "LIC-1.op>FIC-2.pv"); assert.equal(drop(f, lt, "out", v, "op"), "LT-1.out>LV-1.op"); assert.equal(drop(f, ic, "op", v, "ts"), "LIC-1.op>LV-1.op", "a controller does not move the trip input");
 assert.match(drop(f, lt, "out", v), /only measures/); assert.match(drop(f, ic, "op", k), /no signal connection/);
 addSignal(f, lt, "out", ic, "pv"); const l2 = addUnit(f, "tx", 0, 200, { k: "LT", v: "L" }, "LT-2"); assert.match(drop(f, l2, "out", ic), /no free input/)
});
test("control blocks show what is still open; every signal port has a name", () => {
 const { f, lt, ic, v } = plant(); assert.deepEqual(openPorts(f, ic).map(p => p.n), ["pv", "op"]); addSignal(f, lt, "out", ic, "pv"); addSignal(f, ic, "op", v, "op"); assert.deepEqual(openPorts(f, ic), []);
 for (const u of f.units) for (const p of ports(u)) if (p.k === "s") assert.ok(portLabel(u, p)); assert.notEqual(portLabel(v, portOf(v, "op")), portLabel(ic, portOf(ic, "op")))
});