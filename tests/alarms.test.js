/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Alarm system: states, priorities, shelving, suppression, flood, figures, rewind, and the settings behind them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";
import { createAlarms, alarmSystem, moveAlarms, conditions, logCSV, SHELVE, STALE } from "../src/safety/alarm-system.js";
import { sanitize, exportText } from "../src/storage/import-export.js";
import { extract, paste } from "../src/app/arrange.js";
import { canSet, EXAM_V1, EXAM_DEFAULT } from "../src/scenarios/policy.js";

/* Hand-made sheet: alarm states are set directly, so each test says exactly what happens when. */
const bench = (n = 1) => ({ t: 0, units: Array.from({ length: n }, (_, i) => ({ id: `u${i + 1}`, type: "tx", tag: `LT-${i + 1}`, p: { v: "L", h: 80, hh: 90, l: 20, ll: 10, tg: "u99" }, s: { v: 50, alm: null } })) });
const go = (A, f, t, set = {}) => { f.t = t; for (const k in set) f.units.find(u => u.tag === k).s.alm = set[k]; A.tick(f) };
const K = "u1:H";

test("an alarm stays until it is normal and acknowledged, in either order", () => {
 const A = createAlarms(), f = bench(); go(A, f, 1); assert.equal(A.list().length, 0);
 go(A, f, 2, { "LT-1": "H" }); let r = A.list()[0]; assert.equal(r.key, K); assert.equal(r.text, "Level high"); assert.equal(r.lim, 80); assert.equal(r.ack, false); assert.equal(A.horn(), 3);
 assert.equal(A.ack(K), true); assert.equal(A.ack(K), false); assert.equal(A.horn(), 0); assert.equal(A.list()[0].ack, true); go(A, f, 5, { "LT-1": null }); assert.equal(A.list().length, 0);
 go(A, f, 6, { "LT-1": "H" }); go(A, f, 9, { "LT-1": null }); r = A.list()[0]; assert.equal(r.act, false, "cleared, still on the list"); assert.equal(A.horn(), 3); A.ack(K); assert.equal(A.list().length, 0); assert.equal(A.horn(), 0);
 assert.deepEqual(A.log().map(e => e.e), ["ALARM", "ACKNOWLEDGED", "CLEARED", "ALARM", "CLEARED", "ACKNOWLEDGED"])
});
test("H to HH is announced again, HH to H is not", () => {
 const A = createAlarms(), f = bench(); go(A, f, 1, { "LT-1": "H" }); A.ack(K); go(A, f, 2, { "LT-1": "HH" });
 assert.equal(A.list().length, 1); assert.equal(A.list()[0].ack, false); assert.equal(A.list()[0].pri, 2); assert.equal(A.stats().total, 2);
 A.ack(K); go(A, f, 3, { "LT-1": "H" }); assert.equal(A.list()[0].ack, true); assert.equal(A.list()[0].text, "Level high"); assert.equal(A.stats().total, 2)
});
test("silence stops the horn only; the next alarm starts it again", () => {
 const A = createAlarms(), f = bench(2); go(A, f, 1, { "LT-1": "H" }); A.silence(); assert.equal(A.horn(), 0); assert.equal(A.list()[0].ack, false); go(A, f, 2, { "LT-2": "HH" }); assert.equal(A.horn(), 2)
});
test("order: new before acknowledged, then priority, then time; the first of a group is marked", () => {
 const A = createAlarms(), f = bench(3); f.units[2].p.prh = 1; go(A, f, 1, { "LT-1": "H" }); go(A, f, 2, { "LT-2": "HH" }); go(A, f, 3, { "LT-3": "H" });
 assert.deepEqual(A.list().map(r => r.tag), ["LT-3", "LT-2", "LT-1"]); assert.deepEqual(A.list().map(r => r.first), [false, false, true]); A.ack("u3:H"); assert.deepEqual(A.list().map(r => r.tag), ["LT-2", "LT-1", "LT-3"]);
 const B = createAlarms(), g = bench(2); go(B, g, 1, { "LT-1": "H", "LT-2": "H" }); assert.ok(B.list().every(r => !r.first), "two at once: no first")
});
test("shelving hides an alarm for its time and then announces it again", () => {
 const A = createAlarms(), f = bench(); go(A, f, 1, { "LT-1": "H" }); assert.equal(A.shelve(K, 7), "Choose a time from the list"); assert.equal(A.shelve(K, SHELVE[0]), ""); assert.equal(A.list().length, 0); assert.equal(A.horn(), 0); assert.equal(A.shelved()[0].act, true);
 go(A, f, 50, { "LT-1": null }); go(A, f, 60, { "LT-1": "H" }); assert.equal(A.list().length, 0, "still shelved after it cleared and came back"); assert.equal(A.stats().total, 1);
 go(A, f, 301); assert.equal(A.shelved().length, 0); assert.equal(A.list()[0].ack, false); assert.equal(A.stats().total, 2);
 A.shelve(K, 300); A.unshelve(K); assert.equal(A.list()[0].ack, false); assert.equal(A.horn(), 3)
});
test("a shelved alarm that becomes more serious comes back at once; critical alarms cannot be shelved", () => {
 const A = createAlarms(), f = bench(); go(A, f, 1, { "LT-1": "H" }); A.shelve(K, 3600); go(A, f, 2, { "LT-1": "HH" }); assert.equal(A.list().length, 1); assert.equal(A.shelved().length, 0);
 f.units[0].p.prhh = 1; go(A, f, 3); assert.match(A.shelve(K, 300), /Critical/); assert.equal(A.list().length, 1);
 const B = createAlarms(), g = bench(); go(B, g, 1, { "LT-1": "H" }); B.shelve(K, 3600); g.units[0].p.prh = 1; go(B, g, 2); assert.equal(B.list().length, 1, "raised to critical while shelved")
});
test("out of service: not announced, but listed as hidden; back in service it is announced", () => {
 const A = createAlarms(), f = bench(); f.units[0].p.aos = true; go(A, f, 1, { "LT-1": "HH" }); assert.equal(A.list().length, 0); assert.equal(A.hidden()[0].hid, "oos"); assert.equal(A.stats().total, 0); f.units[0].p.aos = false; go(A, f, 2); assert.equal(A.list().length, 1)
});
test("low alarms are suppressed while the chosen pump stands still and for 15 s after it starts; high alarms are not", () => {
 const A = createAlarms(), f = bench(); const p = { id: "u9", type: "pump", tag: "P-1", p: { on: false }, s: {} }; f.units.push(p); f.units[0].p.sup = "u9";
 go(A, f, 1, { "LT-1": "L" }); assert.equal(A.list().length, 0); assert.equal(A.hidden()[0].hid, "sup"); go(A, f, 2, { "LT-1": "H" }); assert.equal(A.list().length, 1); A.ack(K); go(A, f, 3, { "LT-1": "L" }); assert.equal(A.list().length, 0);
 p.p.on = true; go(A, f, 10); assert.equal(A.list().length, 0); go(A, f, 19); assert.equal(A.list().length, 1)
});
test("flood: starts above 10 alarms in 10 min, ends below 5", () => {
 const A = createAlarms(), f = bench(12); for (let i = 1; i <= 10; i++) go(A, f, i, { [`LT-${i}`]: "H" }); assert.equal(A.flood(), false); go(A, f, 11, { "LT-11": "H" }); assert.equal(A.flood(), true); assert.equal(A.stats().peak10, 11);
 go(A, f, 606.5); assert.equal(A.stats().last10, 5); assert.equal(A.flood(), true); go(A, f, 607.5); assert.equal(A.flood(), false); assert.ok(A.stats().floodPct > 90)
});
test("figures: chattering, stale, priorities, time to acknowledge", () => {
 const A = createAlarms(), f = bench(2); for (const t of [10, 20, 30]) { go(A, f, t, { "LT-1": "H" }); go(A, f, t + 5, { "LT-1": null }) } let s = A.stats(); assert.deepEqual(s.chatter.map(x => x.tag), ["LT-1"]); assert.equal(s.top[0].n, 3); assert.equal(s.waiting, 1);
 for (const t of [100, 200, 300]) { go(A, f, t, { "LT-2": "HH" }); go(A, f, t + 5, { "LT-2": null }) } s = A.stats(); assert.equal(s.chatter.length, 1, "100 s apart is no chattering"); assert.deepEqual(s.by, { 1: 0, 2: 3, 3: 3 });
 go(A, f, 400, { "LT-2": "H" }); go(A, f, 410); A.ack("u2:H"); assert.equal(A.stats().ackAvg, 10); go(A, f, 400 + STALE); assert.equal(A.stats().stale[0].tag, "LT-2")
});
test("going back in time brings the list of that time back; a restart empties it", () => {
 const A = alarmSystem(bench()); A.reset(); const f = bench(2), S = alarmSystem(f); go(S, f, 1, { "LT-1": "H" }); go(S, f, 10); S.ack(K); go(S, f, 20, { "LT-1": null, "LT-2": "HH" });
 const g = JSON.parse(JSON.stringify(f)); g.t = 5; g.units[0].s.alm = "H"; g.units[1].s.alm = null; moveAlarms(f, g, 5); assert.equal(alarmSystem(g), S); assert.deepEqual(S.list().map(r => [r.tag, r.ack]), [["LT-1", false]]); assert.equal(S.log().length, 1); go(S, g, 6); assert.equal(S.stats().total, 1, "not counted twice");
 go(S, g, 0, { "LT-1": null }); assert.equal(S.log().length, 0); assert.equal(S.list().length, 0)
});
test("history as CSV: quoted, and no formulas", () => {
 const A = createAlarms(), f = bench(); f.units[0].tag = '=A,"1'; f.t = 61; f.units[0].s.alm = "H"; f.units[0].s.v = 81.25; A.tick(f); const L = logCSV(A.log()).split("\r\n"); assert.equal(L.length, 2); assert.match(L[1], /^61\.0,1:01,ALARM,Low,"'=A,""1",Level high,81\.25,80,%,/)
});

/* ---------- on real plants ---------- */
const tank = () => { const f = E.newSheet("t"), a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 5 }, "In"), k = E.addUnit(f, "tank", 100, 0, { area: 1, height: 1, L0: 50 }, "TK-1"), t = E.addUnit(f, "tx", 100, 80, { k: "LT", v: "L", tg: k.id, lo: 0, hi: 100, h: 60 }, "LT-1"); E.addStream(f, a, "out", k, "in"); f.units.forEach(u => E.initState(u, true)); return { f, k, t, c: E.compile(f) } };
test("the alarm system changes nothing in the process", () => {
 const a = tank(), b = tank(); for (let i = 0; i < 1500; i++) { E.step(a.f, a.c, 0.1); E.step(b.f, b.c, 0.1); const S = alarmSystem(b.f); S.tick(b.f); if (i % 50 === 0) S.ackAll(); if (i === 700) S.shelve(`${b.t.id}:H`, 300) }
 assert.ok(alarmSystem(b.f).stats().total > 0); assert.equal(JSON.stringify(a.f), JSON.stringify(b.f))
});
test("conditions follow the engine: overflow is critical, a working regulator is no alarm", () => {
 const { f, k } = tank(); k.s.over = true; assert.deepEqual(conditions(f).filter(c => c.id === k.id).map(c => [c.text, c.pri]), [["Tank overflows", 1]]);
 const r = E.addUnit(f, "psv", 0, 0, { st: "prv" }, "PCV-1"); E.initState(r, true); r.s.open = 40; assert.ok(E.alarms(f).some(a => a.id === r.id)); assert.ok(!conditions(f).some(c => c.id === r.id)); r.p.st = undefined; assert.ok(conditions(f).some(c => c.id === r.id && c.pri === 2))
});
test("on delay, off delay and deadband of a transmitter; without them 2 s, none and 1 % as before", () => {
 const at = (p, seq) => { const { f, k, t, c } = tank(); Object.assign(t.p, p); let n = 0; const out = []; for (const [L, secs] of seq) { const m = Math.round(secs / 0.1); for (let i = 0; i < m; i++) { k.s.V = L * 10; E.evalTx(c, t, 0.1); n++ } out.push(t.s.alm || null) } return out };
 assert.deepEqual(at({}, [[61, 1.8], [61, 0.4], [59.5, 1], [58.9, 0.1]]), [null, "H", "H", null]);
 assert.deepEqual(at({ adl: 10 }, [[61, 9.8], [61, 0.4]]), [null, "H"]); assert.deepEqual(at({ adl: 0 }, [[61, 0.1]]), ["H"]);
 assert.deepEqual(at({ aof: 5 }, [[61, 3], [50, 4.8], [61, 0.1], [50, 4.8], [50, 0.4]]), ["H", "H", "H", "H", null]);
 assert.deepEqual(at({ adb: 5 }, [[61, 3], [55.5, 1], [54.9, 0.1]]), ["H", "H", null])
});
test("alarm settings are kept in files, cleaned on import and follow a copied pump", () => {
 const { f, t } = tank(), p = E.addUnit(f, "pump", 200, 0, {}, "P-1"); Object.assign(t.p, { adb: 3, adl: 5, aof: 10, prh: 2, prhh: 1, aos: true, act: "Open LV-1", sup: p.id });
 const g = sanitize(JSON.parse(exportText(f))).f.units.find(u => u.tag === "LT-1").p; for (const k of ["adb", "adl", "aof", "prh", "prhh", "aos", "act", "sup"]) assert.equal(g[k], t.p[k], k);
 const raw = JSON.parse(exportText(f)), q = raw.units.find(u => u.tag === "LT-1").p; Object.assign(q, { adb: 999, adl: "x", prh: 0, prhh: 9, act: { a: 1 }, sup: "u12345", aos: "yes" }); const h = sanitize(raw).f.units.find(u => u.tag === "LT-1").p;
 assert.equal(h.adb, 20); assert.equal(h.adl, undefined); assert.equal(h.prh, 1); assert.equal(h.prhh, 3); assert.equal(h.act, undefined); assert.equal(h.sup, undefined); assert.equal(h.aos, undefined);
 const n = paste(f, extract(f, [t.id, p.id]), 40, 40, E), made = f.units.filter(u => !["In", "TK-1", "LT-1", "P-1"].includes(u.tag)), nt = made.find(u => u.type === "tx"), np = made.find(u => u.type === "pump"); assert.ok(n && nt && np); assert.equal(nt.p.sup, np.id)
});
test("scenarios: alarm settings need the permission for alarms", () => {
 const u = { type: "tx", tag: "LT-1" }; for (const k of ["adb", "adl", "aof", "prh", "prhh", "act", "sup", "aos"]) { assert.notEqual(canSet(EXAM_V1, u, k), ""); assert.notEqual(canSet(EXAM_DEFAULT, u, k), ""); assert.equal(canSet({ ops: ["alarm"], add: [], lock: [] }, u, k), "") }
});
