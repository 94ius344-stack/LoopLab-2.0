/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Plants with dissolved substances and the stirred reactor: the "Cooled Reactor" example and the base processes of lessons 15 to 19. */
import { newSheet, addUnit, addStream, addSignal } from "../engine.js";
import { CHEMICALS } from "../core/chemicals.js";

/** Settings of a source filled with a library fluid. */
export const fluid = (k, extra) => { const c = CHEMICALS[k]; return { mode: "P", P: 3, pH: c.pH, cp: c.cp, T: c.T, chem: k, ico: c.ico, ...(c.comp ? { comp: c.comp } : {}), ...extra } };
const tx = (f, x, y, tag, k, v, target, lo, hi, o) => addUnit(f, "tx", x, y, { k, v, tg: target.id, lo, hi, ...o }, tag);
const loop = (f, t, c, to, port) => { addSignal(f, t, "out", c, "pv"); addSignal(f, c, "op", to, port) };

/** Thiosulfate and peroxide in a jacketed reactor. Flow and ratio of the feeds, level, temperature through the cooling water,
    an analyser on the product, and a trip that stops both feeds when the reactor gets too hot. */
export function cooledReactor() {
 const f = newSheet("Cooled Reactor"); f.model = { hyd: "sqrt", pH: "smooth", dyn: true };
 const a = addUnit(f, "feed", 70, 130, fluid("thios"), "Thiosulfate"), va = addUnit(f, "valve", 270, 130, { Gmax: 0.4, open: 43 }, "FV-101");
 const b = addUnit(f, "feed", 70, 300, fluid("h2o2s"), "Peroxide"), vb = addUnit(f, "valve", 270, 300, { Gmax: 0.4, open: 43 }, "FV-102");
 const r = addUnit(f, "cstr", 520, 300, { rx: "thio", T0: 50, L0: 67 }, "R-101"), lv = addUnit(f, "valve", 680, 440, { Gmax: 6, open: 40 }, "LV-103"), p = addUnit(f, "product", 880, 440, {}, "Product");
 const w = addUnit(f, "feed", 70, 480, fluid("coolw", { T: 15, P: 3 }), "Cooling water"), tv = addUnit(f, "valve", 270, 480, { Gmax: 3, open: 43 }, "TV-104"), o = addUnit(f, "product", 880, 270, { dest: "header" }, "Water return");
 const sa = addStream(f, a, "out", va, "in"); addStream(f, va, "out", r, "in1"); const sb = addStream(f, b, "out", vb, "in"); addStream(f, vb, "out", r, "in3"); addStream(f, r, "out1", lv, "in"); const sp = addStream(f, lv, "out", p, "in"); addStream(f, w, "out", tv, "in"); addStream(f, tv, "out", r, "jin"); addStream(f, r, "jout", o, "in");
 const fa = tx(f, 170, 60, "FT-101", "FT", "F", sa, 0, 1), ca = addUnit(f, "pid", 270, 40, { sp: 0.3, kc: 0.3, ti: 3, action: "reverse", op: 43 }, "FIC-101"); loop(f, fa, ca, va, "op");
 const fb = tx(f, 170, 360, "FT-102", "FT", "F", sb, 0, 1), y = addUnit(f, "ratio", 170, 215, { R: 1 }, "FFY-102"), cb = addUnit(f, "pid", 270, 215, { sp: 0.3, kc: 0.3, ti: 3, action: "reverse", mode: "CAS", op: 43 }, "FIC-102"); loop(f, fb, cb, vb, "op"); addSignal(f, fa, "out", y, "in"); addSignal(f, y, "out", cb, "sp");
 const lt = tx(f, 640, 350, "LT-103", "LT", "L", r, 0, 100, { hh: 90, h: 80, l: 40, ll: 20 }), lc = addUnit(f, "pid", 760, 350, { sp: 67, kc: 4, ti: 300, action: "direct", op: 40 }, "LIC-103"); loop(f, lt, lc, lv, "op");
 const tt = tx(f, 640, 160, "TT-104", "TT", "T", r, 0, 100, { hh: 60, h: 55, l: 45 }), tc = addUnit(f, "pid", 390, 400, { sp: 50, kc: 4, ti: 300, action: "direct", op: 43 }, "TIC-104"); tc.flip = true; loop(f, tt, tc, tv, "op");
 const at = tx(f, 800, 510, "AT-105", "AT", "c_s2o3", sp, 0, 0.5, { h: 0.1 });
 const t2 = tx(f, 640, 60, "TT-106", "TT", "T", r, 0, 100), z = addUnit(f, "trip", 480, 60, { dir: ">", lim: 65, latch: true }, "TSHH-106"); z.flip = true; addSignal(f, t2, "out", z, "in"); addSignal(f, z, "out", va, "ts"); addSignal(f, z, "out", vb, "ts");
 f.trend = [tt.id, at.id]; return f
}

/** Lessons 17 and 18: the same plant with a larger cooling surface, held at 35 °C, where more unreacted feed is left. */
export function coldReactor() {
 const f = cooledReactor(), p = t => f.units.find(u => u.tag === t).p; f.name = "Reactor at 35 °C";
 Object.assign(p("R-101"), { UA: 15, T0: 35 }); Object.assign(p("TV-104"), { Gmax: 4, open: 45 }); Object.assign(p("TIC-104"), { sp: 35, kc: 10, ti: 200, op: 45 }); Object.assign(p("TT-104"), { h: 60, hh: 70, l: 25 }); return f
}

/** Lesson 15: a salt solution is diluted with water in a tank. */
export function dilution() {
 const f = newSheet("Diluting a salt solution"); f.model = { hyd: "sqrt", pH: "smooth", dyn: true };
 const s = addUnit(f, "feed", 80, 110, fluid("salts", { mode: "F", F: 1 }), "Salt solution"), w = addUnit(f, "feed", 80, 250, fluid("water", { mode: "F", F: 3 }), "Water"), k = addUnit(f, "tank", 330, 220, { style: "reactor", heater: false, area: 0.5, height: 1.5, L0: 50, comp0: "nacl:0.25" }, "TK-801"), v = addUnit(f, "valve", 500, 350, { Gmax: 60, open: 30 }, "LV-802"), p = addUnit(f, "product", 680, 350, {}, "Product");
 addStream(f, s, "out", k, "in1"); addStream(f, w, "out", k, "in3"); addStream(f, k, "out1", v, "in"); addStream(f, v, "out", p, "in");
 const at = tx(f, 470, 130, "AT-801", "AT", "c_nacl", k, 0, 1), lt = tx(f, 470, 220, "LT-802", "LT", "L", k, 0, 100), lc = addUnit(f, "pid", 590, 260, { sp: 50, kc: 4, ti: 100, action: "direct", op: 30 }, "LIC-802"); loop(f, lt, lc, v, "op"); f.trend = [at.id]; return f
}

/** Lesson 16: saponification of ethyl acetate. No heat, so only time and temperature of the feeds count. */
export function residence() {
 const f = newSheet("Saponification reactor"); f.model = { hyd: "sqrt", pH: "strong", dyn: true };
 const a = addUnit(f, "feed", 80, 110, fluid("esters", { mode: "F", F: 1 }), "Ester"), b = addUnit(f, "feed", 80, 250, fluid("naohs", { mode: "F", F: 1 }), "Caustic"), r = addUnit(f, "cstr", 340, 240, { rx: "sapon", area: 1, height: 2, L0: 25, T0: 25 }, "R-801"), v = addUnit(f, "valve", 500, 380, { Gmax: 60, open: 30 }, "LV-801"), p = addUnit(f, "product", 680, 380, {}, "Product");
 addStream(f, a, "out", r, "in1"); addStream(f, b, "out", r, "in3"); addStream(f, r, "out1", v, "in"); const q = addStream(f, v, "out", p, "in");
 const lt = tx(f, 480, 240, "LT-801", "LT", "L", r, 0, 100), lc = addUnit(f, "pid", 600, 280, { sp: 25, kc: 8, ti: 120, action: "direct", op: 30 }, "LIC-801"); loop(f, lt, lc, v, "op"); const at = tx(f, 600, 460, "AT-801", "AT", "c_naoh", q, 0, 0.1); f.trend = [at.id]; return f
}

/** Lesson 19: cyclopentadiene to cyclopentenol, with a by-product and a reaction that uses up the product. */
export function selective() {
 const f = newSheet("Cyclopentenol reactor"); f.model = { hyd: "sqrt", pH: "smooth", dyn: true };
 const a = addUnit(f, "feed", 80, 130, fluid("cpds", { mode: "F", F: 1, T: 110 }), "Feed"), r = addUnit(f, "cstr", 320, 240, { rx: "cpenol", area: 0.4, height: 1, L0: 50, T0: 110, Pg: 4 }, "R-810"), v = addUnit(f, "valve", 480, 380, { Gmax: 3, open: 30 }, "LV-810"), p = addUnit(f, "product", 660, 380, { P: 0 }, "Product");
 addStream(f, a, "out", r, "in1"); addStream(f, r, "out1", v, "in"); const q = addStream(f, v, "out", p, "in");
 const lt = tx(f, 460, 240, "LT-810", "LT", "L", r, 0, 100), lc = addUnit(f, "pid", 580, 280, { sp: 50, kc: 3, ti: 100, action: "direct", op: 20 }, "LIC-810"); loop(f, lt, lc, v, "op"); const at = tx(f, 580, 460, "AT-810", "AT", "c_cpenol", q, 0, 2), tt = tx(f, 460, 130, "TT-810", "TT", "T", r, 0, 200); f.trend = [at.id, tt.id]; return f
}
