/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Base processes for lessons and exams. Most reuse the 13 examples; "cooler" is a pumped
   product-cooling line with level, flow and temperature loops, used for equipment faults;
   "override" and "permit" belong to lessons 11 and 12; "neutral" is the dosing example; the last four belong to lessons 15 to 19. */
import { newSheet, addUnit, addStream, addSignal, settle } from "../engine.js";
import { SCN } from "./examples.js";
import { CHEM_SCN } from "./chem-examples.js";
import { dilution, residence, coldReactor, selective } from "./reactor-plants.js";
import { crudeCharge } from "./hazop-examples.js";

/** Product cooler: Supply → LV-1 → TK-1 → P-1 → FL-1 → FV-2 → E-1 → To storage.
    LIC-1 holds the tank level with the inlet valve, FIC-2 the product flow, TIC-3 the outlet temperature. */
function cooler() {
 const f = newSheet("Product cooler");
 const fd = addUnit(f, "feed", 70, 120, { mode: "P", P: 3, T: 50 }, "Supply");
 const lv = addUnit(f, "valve", 190, 120, { Gmax: 4, open: 50 }, "LV-1");
 const tk = addUnit(f, "tank", 330, 220, { area: 1, height: 2, L0: 50, T0: 50 }, "TK-1");
 const p = addUnit(f, "pump", 440, 330, { head: 4, Fr: 20 }, "P-1");
 const fl = addUnit(f, "filter", 540, 330, { G: 40, foul: 0.2 }, "FL-1");
 const fv = addUnit(f, "valve", 640, 330, { Gmax: 6, open: 50 }, "FV-2");
 const e = addUnit(f, "cooler", 750, 330, { Tcw: 25, eff: 0.9, q: 67 }, "E-1");
 const pr = addUnit(f, "product", 880, 330, {}, "To storage");
 addStream(f, fd, "out", lv, "in"); addStream(f, lv, "out", tk, "in1"); addStream(f, tk, "out1", p, "in"); addStream(f, p, "out", fl, "in");
 addStream(f, fl, "out", fv, "in"); const sf = addStream(f, fv, "out", e, "in"); const so = addStream(f, e, "out", pr, "in");
 const lt = addUnit(f, "tx", 220, 250, { k: "LT", v: "L", lo: 0, hi: 100, hh: 90, h: 80, l: 20, ll: 10 }, "LT-1"); lt.p.tg = tk.id;
 const lc = addUnit(f, "pid", 190, 40, { sp: 50, kc: 4, ti: 200, action: "reverse", op: 50 }, "LIC-1");
 const ft = addUnit(f, "tx", 640, 420, { k: "FT", v: "F", lo: 0, hi: 10, l: 3 }, "FT-2"); ft.p.tg = sf.id;
 const fc = addUnit(f, "pid", 640, 240, { sp: 5, kc: 0.3, ti: 2, action: "reverse", op: 50 }, "FIC-2");
 const tt = addUnit(f, "tx", 880, 240, { k: "TT", v: "T", lo: 0, hi: 100, h: 42, hh: 48 }, "TT-3"); tt.p.tg = so.id;
 const tc = addUnit(f, "pid", 750, 220, { sp: 35, kc: 2, ti: 20, action: "direct", op: 67 }, "TIC-3");
 addSignal(f, lt, "out", lc, "pv"); addSignal(f, lc, "op", lv, "op");
 addSignal(f, ft, "out", fc, "pv"); addSignal(f, fc, "op", fv, "op");
 addSignal(f, tt, "out", tc, "pv"); addSignal(f, tc, "op", e, "q");
 return f
}

/** Gas header: supply → HV-600 → V-600 → FV-601 → users. FIC-601 holds the flow; PIC-602 takes FV-601 over through the low
    selector when the vessel pressure falls to its set point. */
function override() {
 const f = newSheet("Gas header with low-pressure override");
 const s = addUnit(f, "feed", 70, 195, { mode: "P", P: 6 }, "Gas supply"), h = addUnit(f, "valve", 190, 195, { Gmax: 4, open: 100, st: "hand" }, "HV-600"), d = addUnit(f, "drum", 340, 220, { C: 50, P0: 4 }, "V-600"), v = addUnit(f, "valve", 560, 195, { Gmax: 5, open: 40 }, "FV-601"), p = addUnit(f, "product", 740, 195, { P: 0 }, "Users");
 addStream(f, s, "out", h, "in"); addStream(f, h, "out", d, "in1"); addStream(f, d, "out1", v, "in"); const q = addStream(f, v, "out", p, "in");
 const pt = addUnit(f, "tx", 440, 300, { k: "PT", v: "P", lo: 0, hi: 10 }, "PT-602"), ft = addUnit(f, "tx", 660, 270, { k: "FT", v: "F", lo: 0, hi: 20 }, "FT-601"); pt.p.tg = d.id; ft.p.tg = q.id;
 const pc = addUnit(f, "pid", 440, 60, { sp: 2, kc: 6, ti: 15, action: "direct", op: 100, trk: false }, "PIC-602"), fc = addUnit(f, "pid", 680, 60, { sp: 8, kc: 0.3, ti: 3, action: "reverse", op: 40, trk: false }, "FIC-601"), ls = addUnit(f, "sel", 560, 110, { fn: "LS" }, "UY-601"); fc.flip = true;
 addSignal(f, pt, "out", pc, "pv"); addSignal(f, ft, "out", fc, "pv"); addSignal(f, pc, "op", ls, "a"); addSignal(f, fc, "op", ls, "b"); addSignal(f, ls, "out", v, "op"); f.trend = [pc.id, fc.id]; return f
}
/** Water line with inhibitor dosing. P-702 may run only while P-701 runs AND the inhibitor tank is NOT low. */
function permit() {
 const f = newSheet("Dosing pump with run permission");
 const s = addUnit(f, "feed", 70, 60, { mode: "F", F: 5 }, "Raw water"), k = addUnit(f, "tank", 210, 160, { area: 2, height: 2, L0: 60 }, "TK-701"), a = addUnit(f, "pump", 340, 270, { head: 3, Fr: 20 }, "P-701"), lv = addUnit(f, "valve", 450, 270, { Gmax: 4, open: 45 }, "LV-701"), m = addUnit(f, "mixer", 600, 320, {}, "MX-701"), p = addUnit(f, "product", 760, 320, {}, "Tower");
 const c = addUnit(f, "tank", 210, 420, { area: 0.5, height: 1, L0: 70, x0: 1 }, "TK-702"), b = addUnit(f, "pump", 440, 500, { st: "pd", Fpd: 0.05 }, "P-702");
 addStream(f, s, "out", k, "in1"); addStream(f, k, "out1", a, "in"); addStream(f, a, "out", lv, "in"); addStream(f, lv, "out", m, "in1"); addStream(f, c, "out1", b, "in"); addStream(f, b, "out", m, "in2"); addStream(f, m, "out", p, "in");
 const l1 = addUnit(f, "tx", 330, 110, { k: "LT", v: "L", lo: 0, hi: 100 }, "LT-701"), lc = addUnit(f, "pid", 450, 170, { sp: 60, kc: 3, ti: 300, action: "direct", op: 45 }, "LIC-701"); l1.p.tg = k.id; addSignal(f, l1, "out", lc, "pv"); addSignal(f, lc, "op", lv, "op");
 const l2 = addUnit(f, "tx", 310, 380, { k: "LT", v: "L", lo: 0, hi: 100, l: 25 }, "LT-702"), i = addUnit(f, "trip", 380, 380, { role: "ilk", dir: "<", lim: 20, latch: false }, "IS-702"), w = addUnit(f, "logic", 450, 420, { fn: "NOT" }, "UZ-701"), n = addUnit(f, "logic", 530, 400, { fn: "AND" }, "UZ-702"); l2.p.tg = c.id;
 addSignal(f, l2, "out", i, "in"); addSignal(f, a, "rs", n, "a"); addSignal(f, i, "out", w, "a"); addSignal(f, w, "out", n, "b"); addSignal(f, n, "out", b, "run"); return f
}

const BASES = { cooler, override, permit, dilution, residence, coldReactor, selective, cdu: crudeCharge, neutral: () => CHEM_SCN.find(s => s.id === "neutral").build() };
/** Unsettled base process (for previews). */
export function baseSheet(id) { return BASES[id] ? BASES[id]() : SCN.find(s => s.id === id).build() }
/* a reactor filled with water needs several residence times until its contents are steady */
const SETTLE = { residence: 2400, coldReactor: 4800, selective: 3600 };
/** Build and settle a base process by id: an example id or one of BASES. Clock starts at 0. */
export function buildBase(id, secs = SETTLE[id] || 900) {
 const f = BASES[id] ? BASES[id]() : SCN.find(s => s.id === id).build();
 settle(f, secs); f.ev = []; return f
}
export const BASE_IDS = [...SCN.map(s => s.id), ...Object.keys(BASES)];
