/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Safety examples built as HAZOP nodes. Kept apart from the 13 v1 examples, which stay unchanged.
   CDU-101 crude charge: feed tank, strainer, duty and standby pump with check valves, flow control, fired heater.
   Safeguards: PSL-101 starts P-101B, FAL-101 low-flow alarm, FSLL-101 cuts the fuel (latched), TIC-102 holds the coil outlet. */
import { newSheet, addUnit, addStream, addSignal, byTag, setFault } from "../engine.js";
import { CHEMICALS } from "../core/chemicals.js";
const set = (fs, tag, k, v) => { byTag(fs, tag).p[k] = v };
const att = (tx, target) => { tx.p.tg = target.id };
const fault = (tag, k) => fs => setFault(byTag(fs, tag), k, fs.t);

export function crudeCharge() {
 const f = newSheet("CDU-101 Crude charge to furnace"); f.model = { hyd: "lin", pH: "smooth", dyn: true };   // dynamic: pumps run down and up, so the changeover can be watched
 const C = CHEMICALS.crude, crude = addUnit(f, "feed", 70, 150, { mode: "F", F: 5, T: C.T, cp: C.cp, pH: C.pH, chem: "crude", ico: C.ico }, "Crude from storage");
 const tk = addUnit(f, "tank", 220, 250, { area: 2, height: 3, L0: 70, T0: 40 }, "TK-101");
 const st = addUnit(f, "filter", 300, 400, { G: 40, foul: 0.2 }, "Y-STR-101");
 const te = addUnit(f, "splitter", 390, 380, {}, "TE-101");
 const pa = addUnit(f, "pump", 540, 300, { head: 4, Fr: 25, ramp: 8 }, "P-101A");   // runs down in 8 s after a trip
 const pb = addUnit(f, "pump", 540, 450, { head: 4, Fr: 25, ramp: 10 }, "P-101B");   // needs 10 s to reach full speed
 const na = addUnit(f, "valve", 640, 300, { st: "check", open: 100, Gmax: 60 }, "NRV-101A");
 const nb = addUnit(f, "valve", 640, 450, { st: "check", open: 100, Gmax: 60 }, "NRV-101B");
 const mx = addUnit(f, "mixer", 720, 380, {}, "MX-101");
 const fv = addUnit(f, "valve", 830, 380, { Gmax: 8, open: 55, fail: "FC" }, "FV-101");
 const h = addUnit(f, "furnace", 980, 362, { Qmax: 5000, q: 50 }, "H-101");
 const col = addUnit(f, "product", 1170, 350, {}, "To column T-101");
 addStream(f, crude, "out", tk, "in1"); addStream(f, tk, "out1", st, "in"); addStream(f, st, "out", te, "in");
 addStream(f, te, "out1", pa, "in"); addStream(f, te, "out2", pb, "in");
 addStream(f, pa, "out", na, "in"); addStream(f, pb, "out", nb, "in");
 addStream(f, na, "out", mx, "in1"); addStream(f, nb, "out", mx, "in2");
 const sq = addStream(f, mx, "out", fv, "in"); addStream(f, fv, "out", h, "in"); const so = addStream(f, h, "out", col, "in");
 // tank level, with low and high alarms
 const lt = addUnit(f, "tx", 120, 330, { k: "LT", v: "L", lo: 0, hi: 100, hh: 90, h: 85, l: 20, ll: 10 }, "LT-101"); att(lt, tk);
 // standby pump: low discharge pressure starts P-101B, and it stays on until somebody resets the interlock
 const pt = addUnit(f, "tx", 720, 480, { k: "PT", v: "P", lo: 0, hi: 10, l: 2 }, "PT-101"); att(pt, mx);
 const psl = addUnit(f, "trip", 600, 540, { role: "ilk", dir: "<", lim: 1.5, latch: true }, "PSL-101"); psl.flip = true;
 pb.p.on = true; addSignal(f, pt, "out", psl, "in"); addSignal(f, psl, "out", pb, "run");
 // charge flow control with low-flow alarm, and the low-low flow fuel trip
 const ft = addUnit(f, "tx", 770, 260, { k: "FT", v: "F", lo: 0, hi: 10, l: 3, ll: 2, damp: 2 }, "FT-101"); att(ft, sq);
 const fic = addUnit(f, "pid", 860, 260, { sp: 5, kc: 0.4, ti: 4, action: "reverse", op: 55 }, "FIC-101");
 addSignal(f, ft, "out", fic, "pv"); addSignal(f, fic, "op", fv, "op");
 const fsll = addUnit(f, "trip", 920, 160, { dir: "<", lim: 1, latch: true }, "FSLL-101");   // 20 % of normal flow: the dip of a pump changeover stays above it
 addSignal(f, ft, "out", fsll, "in"); addSignal(f, fsll, "out", h, "ts");
 // coil outlet temperature
 const tt = addUnit(f, "tx", 1080, 260, { k: "TT", v: "T", lo: 0, hi: 500, h: 380, hh: 400 }, "TT-102"); att(tt, so);
 const tic = addUnit(f, "pid", 1050, 480, { sp: 350, kc: 4, ti: 37, action: "reverse", op: 50 }, "TIC-102"); tic.flip = true;
 addSignal(f, tt, "out", tic, "pv"); addSignal(f, tic, "op", h, "q");
 f.brief = "HAZOP node: crude charge to the furnace. Deviation: no flow.\nCauses to try: P-101A trips, FV-101 fails closed, the strainer blocks.\nSafeguards: PSL-101 starts P-101B, FAL-101 low-flow alarm, FSLL-101 cuts the fuel.\nWatch: does the flow come back, and does the fuel stop when it does not?";
 f.trend = [ft.id, tt.id, pt.id];
 return f;
}

export const HAZOP_SCN = [
 { id: "cdu", kind: "SAFETY · HAZOP", title: "Crude charge to furnace (no flow)", build: crudeCharge,
  lesson: { exps: [
   { l: "P-101A trips", f: fault("P-101A", "ptrip") },
   { l: "FV-101 fails closed", f: fault("FV-101", "air") },
   { l: "Strainer blocks", f: fault("Y-STR-101", "block") },
   { l: "Crude supply lost", f: fault("Crude from storage", "supply") },
   { l: "Burner flame lost", f: fault("H-101", "flame") }] } }
];
