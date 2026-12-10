/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Around the reactor: the "Why?" text follows the calculated state, warnings, own mixtures, wiring, events and the example. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { whyReactor } from "../src/flowsheet/reactor-why.js";
import { feedNotes, solutesAt } from "../src/flowsheet/chem-check.js";
import { resolveDrop } from "../src/flowsheet/wiring.js";
import { pointsOf } from "../src/core/points.js";
import { pointsFor } from "../src/assessment/requirements.js";
import { cooledReactor, coldReactor, selective, residence, dilution } from "../src/scenarios/reactor-plants.js";
import { assignmentById, assignmentSheet, packageOf } from "../src/scenarios/assignments.js";
import { testDesign, designOf } from "../src/exams/design.js";
import { ser, sanitize } from "../src/storage/import-export.js";

const B = E.byTag, near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m || ""} ${a} / ${b}`);
const mk = (fn, set) => { const f = fn(); if (set) set(f); E.initAll(f); const c = E.compile(f); return { f, c, u: t => B(f, t), go: s => E.run(f, c, s), why: t => whyReactor(c, B(f, t)) } };
const keys = L => L.map(x => x.k);

test("steady reactor: the heat figures close and Why? says balance", () => {
 const p = mk(cooledReactor); p.go(6000); const s = p.u("R-101").s; near(s.T, 50, 0.2); near(s.Qr, s.Qj + s.Qf, 0.01 * s.Qr, "heat"); near(s.dT, 0, 0.02); assert.deepEqual(keys(p.why("R-101")), ["balance"]);
 const fl = mk(cooledReactor); fl.go(1500); fl.u("FIC-101").p.sp = 0.6; fl.go(9000); near(fl.u("R-101").s.dT, 0, 0.02); assert.ok(!keys(fl.why("R-101")).includes("cooling"), "steady is not cooling")
});
test("Why? gives the direction the temperature really moves, also after the feeds have stopped", () => {
 const p = mk(cooledReactor); p.go(3000); E.setFault(p.u("R-101"), "sfail", p.f.t); p.go(1500); let seen = 0;
 for (let i = 0; i < 45; i++) { const T = p.u("R-101").s.T; p.go(60); const d = p.u("R-101").s.T - T, k = keys(p.why("R-101")); if (d > 0.3) { seen |= 1; assert.ok(k.includes("heating"), `${d} ${k}`) } if (d < -0.3) { seen |= 2; assert.ok(k.includes("cooling"), `${d} ${k}`) } }
 assert.equal(seen, 3, "the run must pass through both"); assert.ok(keys(p.why("R-101")).includes("unmixed")); assert.ok(keys(p.why("R-101")).includes("poorua"))
});
test("Why? names a short reactant, missing water, too little time and side reactions", () => {
 let p = mk(cooledReactor, f => { B(f, "FFY-102").p.R = 0.6 }); p.go(4000); let w = p.why("R-101"); assert.equal(w[0].k, "short"); assert.match(w[0].m, /At most 60 %/);
 p = mk(cooledReactor); p.go(2000); E.setFault(p.u("Cooling water"), "supply", p.f.t); p.go(200); w = keys(p.why("R-101")); assert.ok(w.includes("nowater") && w.includes("heating"), w.join());
 p = mk(residence); p.go(3000); w = p.why("R-801"); assert.ok(keys(w).includes("time") && keys(w).includes("noheat"));
 p = mk(selective); p.go(3000); assert.equal(p.why("R-810")[0].k, "side");
 p = mk(cooledReactor, f => { B(f, "R-101").p.rx = "" }); p.go(10); assert.deepEqual(keys(p.why("R-101")), ["none"])
});
test("the explanation never tells what to change", () => {
 for (const fn of [cooledReactor, coldReactor, selective, residence]) { const p = mk(fn); for (let i = 0; i < 5; i++) { p.go(400); for (const x of p.why(p.f.units.find(u => u.type === "cstr").tag)) assert.ok(!/\b(open|close|raise|lower|increase|reduce|you should)\b/i.test(x.m), x.m) } }
});
test("cooling lost at 35 °C: the same feed makes more heat, and the trip stops the feeds but not the rise", () => {
 const p = mk(coldReactor); p.go(4800); const Q = p.u("R-101").s.Qr; E.setFault(p.u("Cooling water"), "supply", p.f.t); let m = 0, Tt = 0, pk = 0;
 for (let i = 0; i < 1500; i++) { p.go(1); const s = p.u("R-101").s; m = Math.max(m, s.Qr); pk = Math.max(pk, s.T); if (!Tt && p.u("TSHH-106").s.tr) Tt = s.T }
 assert.ok(m > 1.2 * Q, `${Q} ${m}`); assert.ok(pk > Tt + 1.5 && pk < 75, `${Tt} ${pk}`)
});
test("the utility Cooling water also stops the jacket water, and only on a sheet with a reactor", () => {
 const p = mk(cooledReactor); p.go(600); assert.ok(p.u("R-101").s.jF > 0.5); E.setUtil(p.f, "cw", false); p.go(60); assert.ok(p.u("R-101").s.jF < 1e-6); assert.ok(p.u("FT-101").s.v > 0.28, "other sources go on"); E.setUtil(p.f, "cw", true); p.go(60); assert.ok(p.u("R-101").s.jF > 0.5);
 const f = E.newSheet("w"), s = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 3, chem: "coolw" }, "S"), k = E.addUnit(f, "tank", 200, 0, {}, "T"); E.addStream(f, s, "out", k, "in1"); E.initAll(f); E.setUtil(f, "cw", false); const c = E.compile(f); E.run(f, c, 10); near(c.io[k.id].ins[0].F, 3, 1e-9)
});
test("a tank can start with dissolved substances; the file keeps them, nonsense is dropped", () => {
 const f = dilution(); E.initAll(f); assert.equal(B(f, "TK-801").s.cq.nacl, 0.25); const g = sanitize(JSON.parse(ser(f))).f; assert.equal(B(g, "TK-801").p.comp0, "nacl:0.25");
 const r = JSON.parse(ser(f)); B(r, "TK-801").p.comp0 = "gold:9"; const h = sanitize(r); assert.equal(B(h.f, "TK-801").p.comp0, undefined);
 const k = E.newSheet("w"), t = E.addUnit(k, "tank", 0, 0, {}, "T"); E.initAll(k); assert.equal(t.s.cq, undefined)
});
test("warnings: reactants in one stream, dissolved substances in a gas", () => {
 assert.equal(feedNotes({ s2o3: 1 }, false).length, 0); assert.match(feedNotes({ s2o3: 1, h2o2: 2 }, false)[0], /same stream/); assert.match(feedNotes({ nacl: 1 }, true)[0], /gas cannot/i)
});
test("the substances offered at a place are those that can reach it", () => {
 const f = cooledReactor(), to = t => f.streams.find(s => s.b[0] === B(f, t).id).id; assert.deepEqual(solutesAt(f, to("Water return")), []); assert.ok(solutesAt(f, to("Product")).includes("h2o2")); assert.deepEqual(solutesAt(f, to("FV-101")), ["s2o3"])
});
test("a tank offers its concentrations to events and requirements before the first run", () => {
 const f = dilution(); assert.ok(pointsOf(B(f, "TK-801"), f).some(p => p.k === "c_nacl")); assert.ok(pointsFor(f, "TK-801").some(p => p.k === "c_nacl")); assert.ok(pointsFor(f, "@tank").some(p => p.k === "c_nacl"));
 const g = E.newSheet("w"), k = E.addUnit(g, "tank", 0, 0, {}, "TK-1"); assert.ok(!pointsOf(k, g).some(p => /^c_/.test(p.k)))
});
test("a pipe released on a reactor takes a feed nozzle, near the jacket the jacket", () => {
 const f = E.newSheet("w"), s = E.addUnit(f, "feed", 0, 0, {}, "S"), r = E.addUnit(f, "cstr", 300, 200, {}, "R-1"), c = { u: s.id, n: "out", k: "p", d: "out" }, w = (c, u, p) => u.id === c.u ? "self" : p.k !== c.k ? "kind" : p.d === c.d ? "direction" : "";
 assert.match(resolveDrop(f, c, r, null, { x: 300, y: 190 }, w).n, /^in\d$/); assert.equal(resolveDrop(f, c, r, null, { x: 255, y: 238 }, w).n, "jin")
});
test("the Cooled Reactor saves and reopens as the same plant (a file starts again from its design)", () => {
 const p = mk(cooledReactor), g = sanitize(JSON.parse(ser(p.f))).f; E.initAll(g); const c = E.compile(g); p.go(1600); E.run(g, c, 1600); near(B(g, "R-101").s.T, p.u("R-101").s.T, 1e-6); near(B(g, "R-101").s.cq.s2o3, p.u("R-101").s.cq.s2o3, 1e-9)
});
test("assignments 22 to 24 accept other good designs and refuse the near misses", () => {
 const run = (id, fn) => { const d = assignmentById(id), f = assignmentSheet(d); fn(f); return testDesign(packageOf(d), designOf(f)) }, W = E.addSignal, st = r => r.lines.map(l => l.status);
 const trip = (v, at, o) => f => { const t = E.addUnit(f, "tx", 0, 0, { k: v === "F" ? "FT" : "TT", v, tg: at(f).id, lo: 0, hi: v === "F" ? 5 : 100 }, "X-9"), i = E.addUnit(f, "trip", 0, 0, { latch: true, ...o }, "I-9"); W(f, t, "out", i, "in"); W(f, i, "out", B(f, "FV-711"), "ts"); W(f, i, "out", B(f, "FV-712"), "ts") };
 const R = f => B(f, "R-710"), J = f => f.streams.find(s => s.b[0] === B(f, "R-710").id && s.b[1] === "jin");
 let r = run("a-rcool", trip("F", J, { dir: "<", lim: 0.3 })); assert.ok(r.solved, r.lines.map(l => l.why).join("; "));
 assert.deepEqual(st(run("a-rcool", trip("T", R, { dir: ">", lim: 65 }))).slice(0, 2), ["fail", "met"]); assert.equal(st(run("a-rcool", trip("T", R, { dir: ">", lim: 45 })))[1], "fail");
 r = run("a-rtemp", f => { const t = E.addUnit(f, "tx", 0, 0, { k: "TT", v: "T", tg: R(f).id, lo: 0, hi: 100 }, "T-9"), c = E.addUnit(f, "pid", 0, 0, { sp: 50, kc: 8, ti: 300, action: "reverse", op: 43 }, "C-9"); W(f, t, "out", c, "pv"); W(f, c, "op", B(f, "TV-714"), "op") }); assert.equal(r.solved, false, "wrong action")
});

/* ---------- own mixtures ---------- */
const box = new Map(); globalThis.localStorage = { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => { box.set(k, String(v)) }, removeItem: k => { box.delete(k) } };
test("own mixtures: saved, replaced by name, read back without rubbish", async () => {
 const U = await import("../src/storage/mixtures.js"); assert.deepEqual(U.mixtures(), []);
 assert.equal(U.saveMixture({ n: "Brine", comp: "nacl:2", pH: 7, cp: 4, T: 25 }), ""); assert.equal(U.saveMixture({ n: "Brine", comp: "nacl:3", pH: 7, cp: 4, T: 25 }), ""); assert.deepEqual(U.mixtures().map(m => m.comp), ["nacl:3"]);
 box.set("looplab.mixtures.v1", JSON.stringify([{ n: "x", comp: "gold:3" }, null, 4, { n: "ok", comp: "nacl:1", T: "hot" }])); assert.deepEqual(U.mixtures(), [{ n: "ok", comp: "nacl:1", pH: 7, cp: 4.18, T: 20 }]);
 box.set("looplab.mixtures.v1", "{broken"); assert.deepEqual(U.mixtures(), []); U.dropMixture("ok"); assert.deepEqual(U.mixtures(), []);
});
test("concentrations typed in g/L and mass % arrive as mol/L; nonsense is refused", async () => {
 const U = await import("../src/storage/mixtures.js"), D = { comp: { nacl: 0 }, cu: "g" }; assert.equal(U.setConc(D, "nacl", "58,44"), ""); near(D.comp.nacl, 1, 0.001); D.cu = "wt"; U.setConc(D, "nacl", "5.844"); near(D.comp.nacl, 1, 0.001);
 for (const t of ["", "abc", "-1", "1e9"]) assert.notEqual(U.setConc(D, "nacl", t), "", t); near(D.comp.nacl, 1, 0.001)
});

test("a composition that loses an unknown substance on import keeps the rest and is counted", () => {
 const r = JSON.parse(ser(cooledReactor())), base = sanitize(JSON.parse(JSON.stringify(r))).drop;
 const fd = r.units.find(u => u.type === "feed" && u.p.comp); fd.p.comp = fd.p.comp + ";gold:9";
 const t = r.units.find(u => u.type === "tank"); if (t) t.p.comp0 = "nacl:0.2;unobtainium:1";
 const h = sanitize(r); assert.equal(h.drop, base + (t ? 2 : 1));
 assert.ok(!h.f.units.find(u => u.id === fd.id).p.comp.includes("gold"));
 if (t) assert.equal(h.f.units.find(u => u.id === t.id).p.comp0, "nacl:0.2");
 const d = JSON.parse(ser(dilution())), d0 = sanitize(JSON.parse(JSON.stringify(d))).drop; B(d, "TK-801").p.comp0 = "nacl:0.2;unobtainium:1";
 const k = sanitize(d); assert.equal(k.drop, d0 + 1); assert.equal(B(k.f, "TK-801").p.comp0, "nacl:0.2");
});
