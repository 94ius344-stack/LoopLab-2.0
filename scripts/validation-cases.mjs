/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Verification cases. Each builds a small plant with the engine, runs it and compares with an exact answer
   or with the DCS behaviour LoopLab teaches. Used by tests/validation.test.js and scripts/validation-report.mjs.
   These cases check that the code does what docs/ENGINEERING_MODEL.md says (verification).
   They do not show that the models match a real plant (validation against plant data). */
import * as E from "../src/engine.js";
import { modeWhy } from "../src/control/pid.js";
import { ITEMS } from "../src/ui/library.js";

const f1 = (v, d = 2) => (+v).toFixed(d);
const near = (got, want, tol) => ({ pass: Math.abs(got - want) <= tol, got: f1(got, 3), want: f1(want, 3), tol: String(tol), detail: `got ${f1(got, 4)}, want ${f1(want, 4)} ± ${tol}` });
const ok = (pass, got, want, detail = "") => ({ pass: !!pass, got: String(got), want: String(want), tol: "exact", detail: detail || `got ${got}, want ${want}` });

/* Heater loop: water 1 L/s at 20 °C, heater 418 kW (1 % of duty = 1 °C), 20 L held (τ = 20 s), TT-1 range 0–200 °C (1 % = 2 °C).
   The pipes hold 0.1 L (smallest hold-up; pipe lag 0.1 s), so the heater is the only lag that matters. */
function heaterLoop(o = {}) {
 const f = E.newSheet("v"); f.model = { hyd: "lin", pH: "smooth", dyn: true };
 const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 20, cp: 4.18 }, "Water");
 const h = E.addUnit(f, "heater", 150, 0, { Qmax: 418, q: 30, vol: 20 }, "E-1"), pr = E.addUnit(f, "product", 300, 0, {}, "Out");
 const si = E.addStream(f, fd, "out", h, "in"), so = E.addStream(f, h, "out", pr, "in"); si.vol = so.vol = 0.1;
 const tt = E.addUnit(f, "tx", 220, -60, { k: "TT", v: "T", tg: so.id, lo: 0, hi: 200 }, "TT-1");
 const c = E.addUnit(f, "pid", 150, -120, { kc: o.kc ?? 1, ti: o.ti ?? 20, td: 0, action: o.action || "reverse", mode: "MAN", op: 30, sp: 50 }, "TIC-1");
 E.addSignal(f, tt, "out", c, "pv"); E.addSignal(f, c, "op", h, "q");
 E.initAll(f); const cmp = E.compile(f); E.run(f, cmp, 600);
 return { f, h, so, tt, c, fd, cmp, run: s => E.run(f, cmp, s) };
}

export const CASES = [
 /* ---------- C: control maths ---------- */
 { id: "C1", group: "Control maths", title: "Heat balance: ΔT = Q / (cp·F)", exact: "30 % of 418 kW into 1 L/s of water (cp 4.18): ΔT = 125.4 / 4.18 = 30.0 °C",
   run() { const L = heaterLoop(); return near(L.so.s.T - 20, 30, 0.01) } },
 { id: "C2", group: "Control maths", title: "First-order lag: step of 20 % output", exact: "T(t) = 50 + 20·(1 − e^(−t/τ)), τ = V/F = 20 s; at t = τ: 62.64 °C",
   run() { const L = heaterLoop(); L.c.p.op = 50; L.run(20); return near(L.so.s.T, 50 + 20 * (1 - Math.exp(-1)), 0.25) } },
 { id: "C3", group: "Control maths", title: "P-only control leaves an offset", exact: "PV = (Tin + bias + Kc·SP/2) / (1 + Kc/2); Kc 2, bias 30 %, SP 80 °C: PV = 65.0 °C, offset 15 °C",
   run() { const L = heaterLoop({ kc: 2, ti: 0 }); L.c.p.mode = "AUTO"; L.c.p.sp = 80; L.run(600); return near(L.so.s.T, (20 + 30 + 2 * 80 / 2) / (1 + 2 / 2), 0.05) } },
 { id: "C4", group: "Control maths", title: "PI control: no offset; closed loop with Ti = τ is first order", exact: "Kc 1, Ti = τ = 20 s, process gain 0.5 %/%: τcl = τ/(Kc·K) = 40 s. SP 50 → 60 °C: PV(40 s) = 56.32 °C; PV(600 s) = 60.00 °C",
   run() { const L = heaterLoop({ kc: 1, ti: 20 }); L.c.p.mode = "AUTO"; L.run(1); L.c.p.sp = 60; L.run(40); const a = L.so.s.T; L.run(560); const b = L.so.s.T;
     const r = near(a, 50 + 10 * (1 - Math.exp(-1)), 0.3); return Math.abs(b - 60) <= 0.01 ? r : { ...r, pass: false, detail: `steady ${b}` } } },
 { id: "C5", group: "Control maths", title: "Mass balance: a tank fills at Fin − Fout", exact: "2 L/s in, no outlet, 100 s: +200 L",
   run() { const f = E.newSheet("m"); f.model = { hyd: "lin", pH: "smooth", dyn: true }; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 2 }, "In"), k = E.addUnit(f, "tank", 100, 0, { area: 1, height: 2, L0: 20 }, "TK-1");
     E.addStream(f, a, "out", k, "in1"); E.initAll(f); const c = E.compile(f); E.run(f, c, 1); const V0 = k.s.V; E.run(f, c, 100); return near(k.s.V - V0, 200, 0.01) } },
 { id: "C6", group: "Control maths", title: "Mixing: a tank answers a feed temperature step with τ = V/F", exact: "T(τ) = 20 + 40·(1 − e^(−1)) = 45.28 °C",
   run() { const f = E.newSheet("x"); f.model = { hyd: "lin", pH: "smooth", dyn: true }; const a = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 1, T: 20 }, "In"), k = E.addUnit(f, "tank", 100, 0, { area: 1, height: 3, L0: 30, T0: 20 }, "TK-1"), v = E.addUnit(f, "valve", 200, 80, { st: "hand", open: 100, Gmax: 10 }, "HV-1"), p = E.addUnit(f, "product", 300, 80, {}, "Out");
     E.addStream(f, a, "out", k, "in1"); E.addStream(f, k, "out1", v, "in"); E.addStream(f, v, "out", p, "in"); E.initAll(f); const c = E.compile(f); E.run(f, c, 1); for (let i = 0; i < 200 && Math.abs(k.s.Fin - k.s.Fout) > 1e-4; i++) E.run(f, c, 100);
     const V = k.s.V, F = k.s.Fout; if (Math.abs(k.s.Fin - F) > 1e-3 || Math.abs(F - 1) > 1e-3) return { pass: false, got: "-", want: "-", tol: "-", detail: `not steady: in ${k.s.Fin} out ${F}` };
     a.p.T = 60; const tau = V / F; E.run(f, c, Math.round(tau * 10) / 10); return near(k.s.T, 20 + 40 * (1 - Math.exp(-1)), 0.3) } },

 /* ---------- B: DCS behaviour ---------- */
 { id: "B1", group: "DCS behaviour", title: "MAN → AUTO is bumpless", exact: "OP right after the switch equals OP before it",
   run() { const L = heaterLoop(); const op = L.c.p.op; L.c.p.mode = "AUTO"; L.run(0.1); return near(L.c.p.op, op, 1e-6) } },
 { id: "B2", group: "DCS behaviour", title: "In MAN the set point tracks the measurement", exact: "After a feed change in MAN: SP = PV",
   run() { const L = heaterLoop(); L.fd.p.T = 35; L.run(300); return near(L.c.p.sp, L.tt.s.v, 0.01) } },
 { id: "B3", group: "DCS behaviour", title: "Reverse and direct action", exact: "PV above SP: a reverse controller lowers OP, a direct one raises it",
   run() { const a = heaterLoop({ ti: 0 }), b = heaterLoop({ ti: 0, action: "direct" }); for (const L of [a, b]) { L.c.p.mode = "AUTO"; L.c.p.sp = 40; L.run(0.2) } return ok(a.c.p.op < 30 && b.c.p.op > 30, `reverse ${f1(a.c.p.op)} %, direct ${f1(b.c.p.op)} %`, "reverse < 30 %, direct > 30 %") } },
 { id: "B4", group: "DCS behaviour", title: "Anti-windup: a saturated controller comes off the limit at once", exact: "SP out of reach for 300 s, OP at 100 %; SP lowered: OP below 100 % within 0.5 s",
   run() { const L = heaterLoop(); L.c.p.mode = "AUTO"; L.c.p.sp = 190; L.run(300); const at = L.c.p.op; L.c.p.sp = 60; L.run(0.5); return ok(at >= 99.99 && L.c.p.op < 99, `${f1(at)} % then ${f1(L.c.p.op)} %`, "100 % then < 99 %") } },
 { id: "B5", group: "DCS behaviour", title: "No set point entered: the controller stays in MAN", exact: "AUTO is refused, with the reason",
   run() { const L = heaterLoop(); L.c.p.nosp = true; L.c.p.mode = "AUTO"; L.run(1); const w = modeWhy(L.c, "AUTO"); return ok(L.c.p.mode === "MAN" && /no set point/.test(w), `${L.c.p.mode}; "${w}"`, "MAN; reason given") } },
 { id: "B6", group: "DCS behaviour", title: "Cascade: secondary not in CAS → primary follows it (IMAN); in CAS → the secondary takes the primary's output as SP", exact: "IMAN: primary OP = secondary SP (%); CAS: secondary SP (%) = primary OP",
   run() { const L = heaterLoop(); const m = E.addUnit(L.f, "pid", 0, -200, { kc: 0.5, ti: 100, mode: "AUTO", sp: 70, op: 50 }, "TIC-2"); E.addSignal(L.f, L.tt, "out", m, "pv"); E.addSignal(L.f, m, "op", L.c, "sp"); L.c.p.mode = "AUTO"; const c = E.compile(L.f); E.run(L.f, c, 5);
     const i = m.s.iman && Math.abs(m.p.op - L.c.s.spP) < 1e-6; L.c.p.mode = "CAS"; E.run(L.f, c, 5); const k = Math.abs(L.c.s.spP - m.p.op) < 1e-6; return ok(i && k, `IMAN ${i}, CAS ${k}`, "IMAN true, CAS true") } },
 { id: "B7", group: "DCS behaviour", title: "Trip: needs the condition for 1 s, then latches", exact: "0.5 s over the limit: no trip; 1 s: trip; condition gone: still tripped",
   run() { const L = heaterLoop(); const t = E.addUnit(L.f, "trip", 300, -120, { dir: ">", lim: 100, latch: true }, "TSHH-1"); E.addSignal(L.f, L.tt, "out", t, "in"); const c = E.compile(L.f);
     const tick = s => E.run(L.f, c, s); L.tt.s.v = 0; t.p.lim = 40; tick(0.5); const a = t.s.tr; tick(1); const b = t.s.tr; t.p.lim = 100; tick(2); const d = t.s.tr && !t.s.hit;
     return ok(!a && b && d, `0.5 s ${!!a}, 1.5 s ${!!b}, cleared ${!!d}`, "false, true, true") } },
 { id: "B8", group: "DCS behaviour", title: "Bypass: the trip output is held off; the trip state stays visible", exact: "Bypassed and tripped: output 0, state tripped",
   run() { const L = heaterLoop(); const t = E.addUnit(L.f, "trip", 300, -120, { dir: ">", lim: 40, latch: true, byp: true }, "TSHH-1"); E.addSignal(L.f, L.tt, "out", t, "in"); const c = E.compile(L.f); E.run(L.f, c, 3);
     return ok(t.s.tr && t.s.out.out === 0, `tripped ${!!t.s.tr}, output ${t.s.out.out}`, "tripped true, output 0") } },
 { id: "B9", group: "DCS behaviour", title: "Interlock (not latched) clears with its cause", exact: "Interlock on while the condition lasts, off after it",
   run() { const L = heaterLoop(); const t = E.addUnit(L.f, "trip", 300, -120, { ...ITEMS.ilk.p, dir: ">", lim: 40 }, "I-1"); E.addSignal(L.f, L.tt, "out", t, "in"); const c = E.compile(L.f); E.run(L.f, c, 3); const a = t.s.tr; t.p.lim = 100; E.run(L.f, c, 1);
     return ok(a && !t.s.tr, `${!!a} then ${!!t.s.tr}`, "true then false") } },
 { id: "B10", group: "DCS behaviour", title: "A tripped heater stops heating", exact: "Trip on ts: duty 0",
   run() { const L = heaterLoop(); const t = E.addUnit(L.f, "esd", 300, -120, { on: true }, "HS-1"); E.addSignal(L.f, t, "out", L.h, "ts"); const c = E.compile(L.f); E.run(L.f, c, 2); return ok(L.h.s.q === 0, `${L.h.s.q} %`, "0 %") } },

 /* ---------- A: P&ID tags (ISA-5.1 letters) ---------- */
 { id: "A1", group: "P&ID tags", title: "Default instrument tags follow the ISA-5.1 letters", exact: "First letter = measured variable; following letters = function",
   run() { const want = { "tx:FT": "FT", "tx:LT": "LT", "tx:PT": "PT", "tx:TT": "TT", "tx:pH": "AT", lsw: "LSH", psw: "PSH", tsw: "TSH", fsw: "FSL", pg: "PI", tg: "TI", lg: "LG", orifice: "FE", psv: "PSV", rd: "PSE", bpr: "PCV", prv: "PCV", hic: "HIC", esd: "HS", ilk: "I", xv: "XV" };
     const bad = Object.entries(want).filter(([k, w]) => { const it = ITEMS[k], p = it.p && (it.p.pre || it.p.k) || E.TYPES[it.t].pre; return p !== w }); return ok(!bad.length, bad.length ? bad.map(([k]) => k).join(", ") : "all match", "all match") } },
];
