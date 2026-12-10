/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Chemical-process examples (added in 2.0). Kept apart from the 13 v1 examples, which stay unchanged. */
import { newSheet, addUnit, addStream, addSignal, byTag, setFault } from "../engine.js";
import { CHEMICALS } from "../core/chemicals.js";
import { cooledReactor } from "./reactor-plants.js";
const set = (fs, tag, k, v) => { byTag(fs, tag).p[k] = v }; // throws when the tag is gone: the app says so
const att = (tx, target) => { tx.p.tg = target.id };
const chem = (k, extra) => { const c = CHEMICALS[k]; return { mode: "P", P: 3, pH: c.pH, cp: c.cp, T: c.T, chem: k, ico: c.ico, ...extra } };

export const CHEM_SCN = [
 { id: "neutral", kind: "CHEMICAL DOSING", title: "Neutralisation with a dosing pump",
  build() {
   const f = newSheet("Neutralisation with a dosing pump");
   const w = addUnit(f, "feed", 80, 130, chem("acidw", { mode: "F", F: 5 }), "Acid waste");
   const n = addUnit(f, "feed", 80, 330, chem("naoh", { P: 1 }), "NaOH 10 %");
   const dp = addUnit(f, "pump", 230, 330, { st: "pd", Fpd: 4 }, "P-201");
   const tk = addUnit(f, "tank", 400, 230, { style: "reactor", heater: false, area: 1, height: 2, L0: 50, pH0: 7 }, "TK-201");
   const lv = addUnit(f, "valve", 540, 350, { Gmax: 140, open: 55 }, "LV-202");
   const pr = addUnit(f, "product", 700, 350, {}, "Treated water");
   addStream(f, w, "out", tk, "in3"); addStream(f, n, "out", dp, "in"); addStream(f, dp, "out", tk, "in1");
   addStream(f, tk, "out1", lv, "in"); addStream(f, lv, "out", pr, "in");
   const at = addUnit(f, "tx", 520, 200, { k: "AT", v: "pH", lo: 0, hi: 14, h: 9, l: 5 }, "AT-201"); att(at, tk);
   const ac = addUnit(f, "pid", 380, 70, { sp: 7, kc: 4, ti: 120, action: "reverse", op: 45 }, "AIC-201"); ac.flip = true;
   const lt = addUnit(f, "tx", 280, 200, { k: "LT", v: "L", lo: 0, hi: 100, hh: 90, h: 80, l: 20, ll: 10 }, "LT-202"); att(lt, tk);
   const lc = addUnit(f, "pid", 640, 260, { sp: 50, kc: 6, ti: 140, action: "direct", op: 60 }, "LIC-202");
   addSignal(f, at, "out", ac, "pv"); addSignal(f, ac, "op", dp, "op");
   addSignal(f, lt, "out", lc, "pv"); addSignal(f, lc, "op", lv, "op");
   f.trend = [at.id]; return f },
  lesson: { exps: [
   { l: "Waste pH 2.5", f: fs => set(fs, "Acid waste", "pH", 2.5) },
   { l: "Waste 8 L/s", f: fs => set(fs, "Acid waste", "F", 8) },
   { l: "Waste pH 4.5", f: fs => set(fs, "Acid waste", "pH", 4.5) },
   { l: "SP pH 8", f: fs => set(fs, "AIC-201", "sp", 8) },
   { l: "Weak caustic (pH 12)", f: fs => set(fs, "NaOH 10 %", "pH", 12) }] } },
 { id: "reactor", kind: "REACTION", title: "Cooled Reactor", build: cooledReactor,
  lesson: { exps: [
   { l: "Feed 0.45 L/s", f: fs => set(fs, "FIC-101", "sp", 0.45) },
   { l: "Too little peroxide (ratio 0.7)", f: fs => set(fs, "FFY-102", "R", 0.7) },
   { l: "SP 55 °C", f: fs => set(fs, "TIC-104", "sp", 55) },
   { l: "Cooling water lost", f: fs => setFault(byTag(fs, "Cooling water"), "supply", fs.t) },
   { l: "Stirrer fails", f: fs => setFault(byTag(fs, "R-101"), "sfail", fs.t) },
   { l: "Jacket fouled", f: fs => setFault(byTag(fs, "R-101"), "jfoul", fs.t) }] } }
];
