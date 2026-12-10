/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Physics against known answers: material balance, acid/base equivalents, equipment dynamics, interactions, events. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E, SCN } from "./helpers.js";
import { startBalance, tickBalance, readBalance } from "../src/analysis/balance.js";
import { ser, sanitize } from "../src/storage/import-export.js";

const DYN = { hyd: "sqrt", pH: "strong", dyn: true }, dt = 0.1;
const sheet = (model = DYN) => { const f = E.newSheet("t"); if (model) f.model = { ...model }; return f };
const near = (a, b, tol, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} is not ${b} ± ${tol}`);
/** Live run: events, then one step. Returns the event log and the balance. */
function live(f, secs, each) {
 let c = E.compile(f); const b = startBalance(f), log = [];
 for (let i = 0, n = Math.round(secs / dt); i < n; i++) { log.push(...E.fireRules(f, c, dt).map(x => ({ t: f.t, ...x }))); E.step(f, c, dt); tickBalance(b, c, dt); if (each) each(f, c, i) }
 return { log, bal: readBalance(b, f), c }
}
const start = f => { E.initAll(f); return f };

/* ---------- material balance ---------- */
test("balance: a pump behind a mixer cannot draw more than the mixer receives, in every model", () => {
 for (const m of [null, { hyd: "sqrt", pH: "smooth" }, DYN]) {
  const f = sheet(m), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1 }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: 1 }), x = E.addUnit(f, "mixer", 100, 0), p = E.addUnit(f, "pump", 200, 0, { head: 3, Fr: 20 }), o = E.addUnit(f, "product", 300, 0);
  E.addStream(f, a, "out", x, "in1"); E.addStream(f, b, "out", x, "in2"); E.addStream(f, x, "out", p, "in"); const s = E.addStream(f, p, "out", o, "in");
  start(f); live(f, 60); near(s.s.F, 2, 0.01, JSON.stringify(m)); assert.equal(p.s.dry, true)
 }
});
test("balance: a tank pumped empty gives exactly what it held", () => {
 const f = sheet(), t = E.addUnit(f, "tank", 0, 0, { area: 1, height: 1, L0: 20 }), p = E.addUnit(f, "pump", 100, 0, { head: 3, Fr: 10 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, t, "out1", p, "in"); E.addStream(f, p, "out", o, "in"); start(f);
 const r = live(f, 300, () => assert.ok(t.s.V >= -1e-9)); near(r.bal.out, 200, 0.01, "litres out"); near(r.bal.err, 0, 1e-6)
});
test("balance: closes on every example with the dynamic model, with its disturbances", () => {
 for (const s of SCN) {
  const f = s.build(); f.model = { hyd: "lin", pH: "smooth", dyn: true }; E.settle(f, 600);
  for (const x of s.lesson.exps) { const g = structuredClone(f); x.f(g); const r = live(g, 400); assert.ok(Math.abs(r.bal.pct) < 0.05, `${s.id} / ${x.l}: ${JSON.stringify(r.bal)}`) }
 }
});
test("balance: overflow and a leaking shell are counted as losses", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 5 }), t = E.addUnit(f, "tank", 100, 0, { area: 0.5, height: 1, L0: 90 });
 E.addStream(f, a, "out", t, "in1"); start(f); E.setFault(t, "vleak", 0, { rate: 1 }); const r = live(f, 200);
 assert.ok(t.s.spill > 100); near(t.s.leak, 200, 1); near(r.bal.err, 0, 1e-6)
});

/* ---------- chemistry ---------- */
const dose = (model, pHa, Fa, pHb, Fb) => { const f = sheet(model), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: Fa, pH: pHa }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: Fb, pH: pHb }), x = E.addUnit(f, "mixer", 100, 0), o = E.addUnit(f, "product", 200, 0); E.addStream(f, a, "out", x, "in1"); E.addStream(f, b, "out", x, "in2"); const s = E.addStream(f, x, "out", o, "in"); start(f); live(f, 120); return E.pHOf(s.s.c) };
test("pH: known strong acid and strong base mixtures", () => {
 near(dose(DYN, 2, 1, 12, 1), 7, 0.01, "equal equivalents neutralise");
 near(dose(DYN, 2, 1, 7, 1), 2.301, 0.01, "dilution 1:1 with water, not the average 4.5");
 near(dose(DYN, 2, 2, 12, 1), -Math.log10(0.01 / 3), 0.01, "excess acid 0.01 mol in 3 L");
 near(dose(DYN, 3, 10, 13, 0.1), 7, 0.05, "0.01 mol acid against 0.01 mol base")
});
test("pH: a tank keeps acid/base equivalents while it neutralises", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, pH: 2 }), b = E.addUnit(f, "feed", 0, 100, { mode: "F", F: 0.5, pH: 12 }), t = E.addUnit(f, "tank", 100, 0, { area: 2, height: 2, L0: 10 });
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, b, "out", t, "in2"); start(f); t.s.c = E.cOf(7); const V0 = t.s.V; live(f, 600);
 near(t.s.V - V0, 900, 0.5); const e = E.eOfPH(E.pHOf(t.s.c)) * t.s.V; near(e, -0.01 * 600 + 0.01 * 300, 0.02, "mol of excess base")
});

/* ---------- dynamic response ---------- */
test("dynamics: a valve travels at its stroke time and a pump runs up and coasts down", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }), p = E.addUnit(f, "pump", 50, 0, { ramp: 8 }), v = E.addUnit(f, "valve", 100, 0, { open: 0, stroke: 10 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, a, "out", p, "in"); E.addStream(f, p, "out", v, "in"); const s = E.addStream(f, v, "out", o, "in"); start(f); live(f, 1); v.p.open = 100;
 live(f, 5); near(v.s.open, 50, 1); live(f, 6); near(v.s.open, 100, 0.01); const F1 = s.s.F; assert.ok(F1 > 1);
 p.p.on = false; live(f, 4); near(p.s.spd, 50, 1.5); assert.ok(s.s.F < F1 && s.s.F > 0); live(f, 5); assert.equal(s.s.F, 0)
});
test("dynamics: the steady state is the same with and without equipment dynamics", () => {
 for (const s of SCN) { const a = s.build(), b = s.build(); b.model = { hyd: "lin", pH: "smooth", dyn: true }; E.settle(a, 3000); E.settle(b, 3000); a.units.forEach((u, i) => { if (u.type === "tx" && u.p.v !== "L" && !u.s.bad) near((b.units[i].s.v - u.s.v) / (u.p.hi - u.p.lo), 0, 0.01, `${s.id} ${u.tag}`) }) }
});
test("dynamics: tank level integrates the flow difference", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 3 }), t = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0: 25 }), p = E.addUnit(f, "pump", 200, 0, { st: "pd", Fpd: 1 }), o = E.addUnit(f, "product", 300, 0);
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, t, "out1", p, "in"); E.addStream(f, p, "out", o, "in"); start(f); live(f, 20); const V = t.s.V; live(f, 100); near(t.s.V - V, 200, 0.5)
});
test("dynamics: a heater keeps heating its contents when the flow stops", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2, T: 20 }), h = E.addUnit(f, "heater", 100, 0, { Qmax: 400, q: 50 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, a, "out", h, "in"); const s = E.addStream(f, h, "out", o, "in"); start(f); live(f, 300); near(s.s.T, 20 + 200 / (2 * 4.18), 0.3); const T0 = h.s.Th;
 E.setFault(a, "supply", f.t); live(f, 20); near(h.s.Th - T0, 200 * 20 / (4.18 * 40), 1); live(f, 300); assert.equal(h.s.hot, true); assert.ok(E.alarms(f).some(x => /OVERHEATED/.test(x.m)))
});
test("dynamics: a temperature change needs time to travel through the pipes", () => {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 20 }), v = E.addUnit(f, "valve", 100, 0, { open: 100, Gmax: 10 }), o = E.addUnit(f, "product", 200, 0);
 E.addStream(f, a, "out", v, "in"); const s = E.addStream(f, v, "out", o, "in"); start(f); live(f, 5); a.p.T = 60; live(f, 1); assert.ok(s.s.T < 22); live(f, 100); near(s.s.T, 60, 0.1)
});
test("dynamics: the result does not depend on how many steps are run per screen update", () => {
 const build = () => { const f = SCN.find(s => s.id === "level").build(); f.model = { ...DYN }; E.settle(f, 300); f.units.find(u => u.type === "pid").p.sp += 10; return f };
 const go = k => { const f = build(), c = E.compile(f); for (let n = 0; n < 3000; n += k) for (let i = 0; i < k; i++) E.step(f, c, dt); return JSON.stringify(f.units.map(u => u.s)) };
 assert.equal(go(1), go(5)); assert.equal(go(1), go(20))
});

/* ---------- interactions and automatic responses ---------- */
/** Two pumps from one tank; low discharge flow starts the standby pump through an interlock and a latch. */
function duty(wired = true) {
 const f = sheet(), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 4 }, "Feed"), t = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0: 50 }, "TK-1"), sp = E.addUnit(f, "splitter", 200, 0), A = E.addUnit(f, "pump", 300, 0, { st: "pd", Fpd: 4 }, "P-1A"), B = E.addUnit(f, "pump", 300, 100, { st: "pd", Fpd: 4 }, "P-1B"), m = E.addUnit(f, "mixer", 400, 0), o = E.addUnit(f, "product", 500, 0, {}, "Out");
 E.addStream(f, a, "out", t, "in1"); E.addStream(f, t, "out1", sp, "in"); const O = E.TYPES.splitter.ports.filter(p => p[4] === "out").map(p => p[0]); E.addStream(f, sp, O[0], A, "in"); E.addStream(f, sp, O[1], B, "in"); E.addStream(f, A, "out", m, "in1"); E.addStream(f, B, "out", m, "in2"); const s = E.addStream(f, m, "out", o, "in");
 const ft = E.addUnit(f, "tx", 450, -60, { k: "FT", v: "F", lo: 0, hi: 10, l: 2 }, "FT-1"); ft.p.tg = s.id;
 const z = E.addUnit(f, "trip", 450, 200, { dir: "<", lim: 2, latch: false, role: "ilk" }, "FSL-1"), l = E.addUnit(f, "logic", 380, 200, { fn: "LATCH", ton: 3 }, "UZ-1");
 if (wired) { E.addSignal(f, ft, "out", z, E.TYPES.trip.ports.find(p => p[4] === "in")[0]); E.addSignal(f, z, "out", l, "a"); E.addSignal(f, l, "out", B, "run") } else B.p.on = false;
 start(f); return { f, A, B, t, ft, s }
}
test("interaction: standby pump takes over after the duty pump trips, only if the logic was built", () => {
 const w = duty(); live(w.f, 60); assert.ok(w.A.s.out.rs > 50, "duty runs"); assert.equal(w.B.s.out.rs, 0, "standby waits"); near(w.s.s.F, 4, 0.1);
 E.setFault(w.A, "ptrip", w.f.t); let low = 9; live(w.f, 60, () => low = Math.min(low, w.s.s.F)); assert.ok(low < 1, "the flow really fell"); assert.ok(w.B.s.out.rs > 50); near(w.s.s.F, 4, 0.1);
 const n = duty(false); live(n.f, 60); E.setFault(n.A, "ptrip", n.f.t); const L0 = n.t.s.V; live(n.f, 60); assert.equal(n.s.s.F, 0); assert.ok(n.t.s.V > L0 + 200, "the tank fills"); assert.ok(n.ft.s.alm, "low flow alarm")
});
test("interaction: the automatic response can fail too", () => {
 const w = duty(); live(w.f, 60); E.setFault(w.A, "ptrip", w.f.t); E.setFault(w.B, "ptrip", w.f.t); live(w.f, 60); assert.equal(w.s.s.F, 0);
 const p = duty(); live(p.f, 60); E.setUtil(p.f, "power", false); live(p.f, 30); assert.equal(p.s.s.F, 0); E.setUtil(p.f, "power", true); live(p.f, 30); assert.ok(p.s.s.F > 3)
});
test("interaction: loss of instrument air sends control valves to their fail position, not hand valves", () => {
 const f = sheet(), v = ["FC", "FO"].map((x, i) => E.addUnit(f, "valve", 0, i * 100, { fail: x, open: 50 })), h = E.addUnit(f, "valve", 0, 300, { st: "gate", open: 50 }); start(f); live(f, 10); E.setUtil(f, "air", false); live(f, 20);
 assert.equal(v[0].s.open, 0); assert.equal(v[1].s.open, 100); assert.equal(h.s.open, 50)
});

/* ---------- events ---------- */
test("events: time, condition, delay, chain and ramp; undone by a restart", () => {
 const w = duty(), f = w.f; f.events = E.cleanRules([
  { id: "e1", n: "Trip", at: 30, do: [{ k: "fault", tag: "P-1A", f: "ptrip" }] },
  { id: "e2", n: "Low flow seen", when: [{ tag: "FT-1", k: "v", op: "<", x: 2 }], hold: 2, do: [{ k: "note", v: "Low flow" }, { k: "set", tag: "Feed", f: "F", v: 2, r: 10, d: 5 }] },
  { id: "e3", n: "Later", after: "e2", dly: 20, do: [{ k: "fix", tag: "P-1A" }, { k: "util", f: "cw", v: false }] }]);
 assert.deepEqual(E.checkRules(f), []); start(f); const { log } = live(f, 80), at = n => log.find(x => x.e === n).t;
 near(at("Trip"), 30, 0.11); assert.ok(at("Low flow seen") > 32 && at("Low flow seen") < 45); near(at("Later"), at("Low flow seen") + 20, 0.2);
 near(f.units[0].p.F, 2, 1e-6); assert.equal(w.A.fault, undefined); assert.ok(E.utilOff(f, "cw"));
 E.resetRules(f); assert.equal(f.units[0].p.F, 4); assert.equal(E.utilOff(f, "cw"), false)
});
test("events: a repeated event needs its condition to clear first; a disabled one never happens", () => {
 const f = sheet(), v = E.addUnit(f, "valve", 0, 0, { open: 0, stroke: 1 }, "V-1"); f.events = E.cleanRules([{ id: "e1", n: "Up", rep: true, when: [{ tag: "V-1", k: "open", op: ">", x: 50 }], do: [{ k: "note", v: "x" }] }, { id: "e2", n: "Off", on: false, at: 0, do: [{ k: "note", v: "y" }] }]);
 start(f); let n = 0; for (const o of [100, 100, 0, 100]) { v.p.open = o; n += live(f, 5).log.length } assert.equal(n, 2)
});
test("events: saved with the project; bad entries are dropped; values changed by events are not saved as design", () => {
 const w = duty(), f = w.f; f.events = E.cleanRules([{ id: "e1", n: "Feed up", at: 1, do: [{ k: "set", tag: "Feed", f: "F", v: 9 }] }, { id: "bad" }, { id: "e2", do: [{ k: "fault", tag: "Feed", f: "nonsense" }, { k: "util", f: "gas", v: 1 }] }]);
 assert.equal(f.events.length, 2); assert.equal(f.events[1].do.length, 0); start(f); live(f, 5); assert.equal(f.units[0].p.F, 9);
 const g = sanitize(JSON.parse(ser(f))).f; assert.deepEqual(g.events, f.events); assert.deepEqual(g.model, DYN); assert.equal(g.units[0].p.F, 4)
});
test("events never fire while the plant is settled or tuned in the background", () => {
 const w = duty(); w.f.events = E.cleanRules([{ id: "e1", n: "x", at: 0, do: [{ k: "set", tag: "Feed", f: "F", v: 9 }] }]); E.settle(w.f, 60); assert.equal(w.f.units[0].p.F, 4)
});

/* ---------- drawings ---------- */
test("drawing objects carry no process and do not disturb the simulation; moved nozzles keep their meaning", () => {
 const w = duty(), f = w.f, plain = duty().f, g = E.addUnit(f, "gen", 700, 0, { txt: "Column" }); E.addUnit(f, "note", 700, 200, { txt: "Hello\nthere" }); E.addUnit(f, "area", 0, 0, { w: 600, h: 400 }); E.addUnit(f, "arrow", 0, 300, { rot: 90 });
 w.t.np = { in1: [0, -60], out1: [40, 20] }; live(f, 60); live(plain, 60); near(w.t.s.V, plain.units[1].s.V, 1e-9);
 const q = sanitize(JSON.parse(ser(f))).f; assert.deepEqual(q.units.find(u => u.tag === "TK-1").np, w.t.np); assert.equal(q.units.find(u => u.type === "note").p.txt, "Hello\nthere"); assert.ok(E.ports(w.t).find(p => p.n === "in1").d === "in"); assert.ok(g)
});
