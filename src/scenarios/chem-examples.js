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
   { l: "Jacket fouled", f: fs => setFault(byTag(fs, "R-101"), "jfoul", fs.t) }] } },
 { id: "column", kind: "SEPARATION", title: "Ethanol–water distillation column",
  build() {
   const f = newSheet("Ethanol–water distillation column"); f.model = { hyd: "sqrt", pH: "eq", dyn: true, boil: true };
   const fd = addUnit(f, "feed", 80, 300, { mode: "F", F: 0.05, T: 75, comp: "etoh:2" }, "Feed");
   const t = addUnit(f, "column", 360, 300, { N: 10, nf: 5, ct: 7, D: 0.3, Qmax: 60, qr: 45, Rmax: 0.05, rr: 25, Vd: 20, D0: 20, hs: 1, T0: 80, comp0: "etoh:2" }, "T-101");
   const dv = addUnit(f, "valve", 580, 250, { Gmax: 0.5, open: 0 }, "LV-102"), dp = addUnit(f, "product", 740, 250, {}, "Distillate");
   const bv = addUnit(f, "valve", 420, 500, { Gmax: 2, open: 30 }, "LV-103"), bp = addUnit(f, "product", 580, 500, {}, "Bottoms");
   addStream(f, fd, "out", t, "feed"); addStream(f, t, "dist", dv, "in"); addStream(f, dv, "out", dp, "in"); addStream(f, t, "bot", bv, "in"); addStream(f, bv, "out", bp, "in");
   const ld = addUnit(f, "tx", 560, 130, { k: "LT", v: "L", lo: 0, hi: 100, h: 85, l: 15, at: "drum" }, "LT-102"); att(ld, t);
   const lcd = addUnit(f, "pid", 660, 150, { sp: 50, kc: 3, ti: 300, action: "direct", op: 0 }, "LIC-102");
   const lb = addUnit(f, "tx", 250, 520, { k: "LT", v: "L", lo: 0, hi: 100, h: 85, l: 15, at: "bot" }, "LT-103"); att(lb, t);
   const lcb = addUnit(f, "pid", 300, 600, { sp: 50, kc: 3, ti: 300, action: "direct", op: 30 }, "LIC-103");
   const tt = addUnit(f, "tx", 220, 200, { k: "TT", v: "T", lo: 50, hi: 110, at: "ctl" }, "TT-104"); att(tt, t);
   const tc = addUnit(f, "pid", 180, 420, { sp: 97, kc: 3, ti: 400, action: "reverse", op: 45 }, "TIC-104");
   addSignal(f, ld, "out", lcd, "pv"); addSignal(f, lcd, "op", dv, "op"); addSignal(f, lb, "out", lcb, "pv"); addSignal(f, lcb, "op", bv, "op");
   addSignal(f, tt, "out", tc, "pv"); addSignal(f, tc, "op", t, "qr");
   f.trend = [tt.id, ld.id]; return f },
  lesson: { exps: [
   { l: "Feed 0.07 L/s", f: fs => set(fs, "Feed", "F", 0.07) },
   { l: "Feed richer (3 mol/L)", f: fs => set(fs, "Feed", "comp", "etoh:3") },
   { l: "Reflux 15 %", f: fs => set(fs, "T-101", "rr", 15) },
   { l: "Reflux 40 % (more than the vapour)", f: fs => set(fs, "T-101", "rr", 40) },
   { l: "Condenser cooling 20 %", f: fs => set(fs, "T-101", "qc", 20) },
   { l: "Tray SP 99 °C", f: fs => set(fs, "TIC-104", "sp", 99) }] } },
 { id: "pfr", kind: "REACTION", title: "Tubular reactor with a hot spot",
  build() {
   const f = newSheet("Tubular reactor with a hot spot"); f.model = { hyd: "sqrt", pH: "eq", dyn: true, boil: true };
   const fd = addUnit(f, "feed", 80, 300, { mode: "F", F: 0.05, T: 20, comp: "s2o3:0.2;h2o2:0.4" }, "Feed");
   const r = addUnit(f, "pfr", 330, 300, { rx: "thio", N: 20, L: 12, d: 0.08, U: 1, cw: 50, Fcmax: 0.25, Tcw: 20 }, "R-101"), q = addUnit(f, "product", 600, 300, {}, "Product");
   addStream(f, fd, "out", r, "in"); const s = addStream(f, r, "out", q, "in");
   const tt = addUnit(f, "tx", 330, 160, { k: "TT", v: "T", lo: 0, hi: 100, h: 45, hh: 55 }, "TT-101"); att(tt, r);
   const to = addUnit(f, "tx", 470, 200, { k: "TT", v: "T", lo: 0, hi: 100 }, "TT-102"); att(to, s);
   const tc = addUnit(f, "pid", 200, 140, { sp: 40, kc: 3, ti: 120, action: "direct", op: 50 }, "TIC-101");
   addSignal(f, tt, "out", tc, "pv"); addSignal(f, tc, "op", r, "cw");
   f.trend = [tt.id, to.id]; return f },
  lesson: { exps: [
   { l: "Feed richer (0.3 mol/L)", f: fs => set(fs, "Feed", "comp", "s2o3:0.3;h2o2:0.6") },
   { l: "Feed 0.08 L/s", f: fs => set(fs, "Feed", "F", 0.08) },
   { l: "Feed warmer (35 °C)", f: fs => set(fs, "Feed", "T", 35) },
   { l: "Cooling water warmer (30 °C)", f: fs => set(fs, "R-101", "Tcw", 30) },
   { l: "Hot spot SP 35 °C", f: fs => set(fs, "TIC-101", "sp", 35) }] } }
];
