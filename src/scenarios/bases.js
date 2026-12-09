/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Base processes for Learn and Troubleshoot. Most reuse the 13 examples; "cooler" is a pumped
   product-cooling line with level, flow and temperature loops, used for equipment faults. */
import { newSheet, addUnit, addStream, addSignal, settle } from "../engine.js";
import { SCN } from "./examples.js";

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

const BASES = { cooler };
/** Unsettled base process (for previews). */
export function baseSheet(id) { return BASES[id] ? BASES[id]() : SCN.find(s => s.id === id).build() }
/** Build and settle a base process by id: an example id or one of BASES. Clock starts at 0. */
export function buildBase(id, secs = 900) {
 const f = BASES[id] ? BASES[id]() : SCN.find(s => s.id === id).build();
 settle(f, secs); f.ev = []; return f
}
export const BASE_IDS = [...SCN.map(s => s.id), ...Object.keys(BASES)];
