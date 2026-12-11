/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Built-in assignments: engineering problems with an open solution. The plant is given without (or with too little) control;
   the student designs it. Each is an ordinary format 3 assignment that judges the design (exams/design.js), so an
   instructor can copy any of them, change it and hand it out.
     goal, given, task, test   what the student reads: one or two short sentences each. Name equipment by tag, give numbers
     want[i]    objective i in plain words (null: the standard text). It must say the same as the numbers in objectives
     equip      true: the student may also add valves, pumps and piping, and redraw the pipes between the given equipment
     plant(f)   builds the starting plant      rules, objectives, limit   the standard test
     say[i]     what went wrong and what to check when objective i is not met
     hints      from general to nearly the answer      why  what the problem teaches, shown once it is solved
     trade      what to weigh against what, shown with the measured figures once it is solved
     ask        [question, answer] to think about afterwards
     solve(f)   one solution. It is used by the automated tests and by "Show one solution"; it is never compared with the student's */
import { newSheet, addUnit, addStream, addSignal, byTag } from "../engine.js";
import { finalize, V3 } from "../exams/package.js";
import { ser } from "../storage/import-export.js";
import { fluid } from "./reactor-plants.js";

export const STAGES = { 1: "One loop", 2: "Loops that work together", 3: "Conflicts and failures", 4: "Equipment problems", 5: "Mixing and reactions" };
const OPS = ["sp", "mode", "op", "tune", "autotune", "valve", "pump", "heat", "safety", "alarm", "pause", "speed"];
const M = 60, at = (id, n, min, ...acts) => ({ id, n, on: true, at: min * M, after: "", dly: 0, when: [], any: false, hold: 0, rep: false, do: acts });
const set = (tag, f, v, r = 0) => ({ k: "set", tag, f, v, r, d: 0 }), fault = (tag, f, p = {}) => ({ k: "fault", tag, f, p, d: 0 });
const req = (tag, k, test, o) => ({ type: "req", tag, k, test, ...o }), SAFE = { type: "safety" };
/* building */
const pipe = (f, ...L) => L.slice(1).map((b, i) => { const a = L[i], [ua, pa] = Array.isArray(a) ? [a[0], a[2] || a[1]] : [a, "out"], [ub, pb] = Array.isArray(b) ? b : [b, "in"]; return addStream(f, ua, pa, ub, pb) });
const T = (f, tag) => byTag(f, tag);
const tx = (f, x, y, tag, v, target, lo, hi, o) => addUnit(f, "tx", x, y, { k: { F: "FT", L: "LT", P: "PT", T: "TT", pH: "AT", x: "AT" }[v], v, tg: target.id, lo, hi, ...o }, tag);
const wire = (f, a, ap, b, bp) => addSignal(f, a, ap, b, bp);
const pid = (f, x, y, tag, p) => addUnit(f, "pid", x, y, p, tag);
const between = (f, a, b) => f.streams.find(s => s.a[0] === T(f, a).id && s.b[0] === T(f, b).id);

export const ASSIGNMENTS = [
 { id: "a-level", n: 1, stage: 1, title: "Hold the level in a tank", topic: "Level feedback",
  goal: "Keep the level of V-100 at 50 %.",
  given: "Liquid enters through control valve LCV-100 and leaves through hand valve HV-100. There is no level control yet.",
  task: "Build one level loop: measure the level of V-100 and let a controller move LCV-100.",
  test: "The outlet opens more, the supply pressure drops, then the outlet closes partly.",
  want: ["Level stays between 40 and 60 %", "Level ends between 48 and 52 %", null],
  plant(f) { const s = addUnit(f, "feed", 80, 140, { mode: "P", P: 3 }, "Fluid in"), v = addUnit(f, "valve", 210, 140, { Gmax: 6, open: 50 }, "LCV-100"), k = addUnit(f, "tank", 370, 240, { area: 0.8, height: 2, L0: 50 }, "V-100"), h = addUnit(f, "valve", 520, 360, { Gmax: 32, open: 50, st: "hand" }, "HV-100"), p = addUnit(f, "product", 680, 360, {}, "Fluid out"); pipe(f, s, v, [k, "in1", "out1"], h, p) },
  lock: ["HV-100"], limit: 30 * M,
  rules: [at("e1", "Demand rises", 5, set("HV-100", "open", 70)), at("e2", "Supply pressure falls", 15, set("Fluid in", "P", 2)), at("e3", "Demand falls", 22, set("HV-100", "open", 35))],
  objectives: [req("V-100", "L", "range", { lo: 40, hi: 60, need: 100 }), req("V-100", "L", "end", { lo: 48, hi: 52 }), SAFE],
  say: ["The level moved too far. Check the controller action first, then raise Kc.", "The level did not come back to 50 % in time. Use integral action, or make Ti shorter.", "V-100 overflowed. LCV-100 must close when the level rises."],
  hints: ["A loop has three parts: transmitter, controller, valve.", "Put a level transmitter (LT) on V-100. Wire LT to PV of a PID, and OP of the PID to LCV-100.", "The valve is on the inlet, so a low level must open it: reverse action. Start with SP 50 %, Kc 6, Ti 150 s."],
  why: "This is feedback control. The controller compares the level with the set point and corrects the valve. It does not need to know what caused the change. But it can only act after the level has moved.",
  trade: "A high Kc holds the level closer, but it also passes measurement noise on to LCV-100, and the valve wears out. If a few percent of level do not matter, use the lower Kc.",
  ask: ["What if the control valve were on the outlet?", "The action must change to direct: a high level must open an outlet valve. With the wrong action the tank overflows or runs empty."],
  solve(f) { const t = tx(f, 490, 190, "LT-100", "L", T(f, "V-100"), 0, 100), c = pid(f, 280, 60, "LIC-100", { sp: 50, kc: 6, ti: 150, action: "reverse", op: 50 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, "LCV-100"), "op") } },

 { id: "a-series", n: 2, stage: 1, title: "Hold the level in two tanks in series", topic: "Two level loops",
  goal: "Keep both tanks, TK-100 and V-100, near 50 %.",
  given: "Liquid flows through CV-100 into TK-100, then through CV-101 into V-100, then to the process. There is no level control yet.",
  task: "Build two level loops, one for each tank. Choose the right valve for each.",
  test: "The process takes more, then less. Then the supply pressure drops.",
  want: ["TK-100 level stays between 30 and 70 %", "V-100 level stays between 40 and 60 %", null],
  plant(f) { const s = addUnit(f, "feed", 70, 110, { mode: "P", P: 3 }, "Supply"), a = addUnit(f, "valve", 180, 110, { Gmax: 6, open: 50 }, "CV-100"), k = addUnit(f, "tank", 310, 200, { area: 1, height: 2, L0: 50 }, "TK-100"), b = addUnit(f, "valve", 440, 300, { Gmax: 40, open: 40 }, "CV-101"), v = addUnit(f, "tank", 580, 400, { area: 0.6, height: 2, L0: 50 }, "V-100"), h = addUnit(f, "valve", 700, 500, { Gmax: 32, open: 50, st: "hand" }, "HV-102"), p = addUnit(f, "product", 840, 500, {}, "To process"); pipe(f, s, a, [k, "in1", "out1"], b, [v, "in1", "out1"], h, p) },
  lock: ["HV-102"], limit: 35 * M,
  rules: [at("e1", "Demand rises", 5, set("HV-102", "open", 75)), at("e2", "Demand falls", 15, set("HV-102", "open", 35)), at("e3", "Supply pressure falls", 25, set("Supply", "P", 2))],
  objectives: [req("TK-100", "L", "range", { lo: 30, hi: 70, need: 100 }), req("V-100", "L", "range", { lo: 40, hi: 60, need: 100 }), SAFE],
  say: ["TK-100 moved too far. It should be filled by CV-100: check that loop.", "V-100 moved too far. It should be filled by CV-101: check that loop.", "A tank overflowed. The valve that fills it must close when its level rises."],
  hints: ["The process decides the flow. So each tank must be controlled by the valve on its inlet.", "LT on TK-100 to a PID to CV-100. LT on V-100 to a second PID to CV-101.", "Both controllers are reverse acting. Start with SP 50 %, Kc about 5, Ti about 200 s."],
  why: "When the process takes more, V-100 drops and opens CV-101. Then TK-100 drops and opens CV-100. The change moves back through the plant, tank by tank, until the supply gives more.",
  trade: "The limits for TK-100 are wider than for V-100, so its loop may be gentler. That keeps CV-100 calm when the signal is noisy. Too gentle, and the level swings.",
  ask: ["When would you put the level valves on the outlets?", "When the feed decides the flow. Then each tank passes on what it receives."],
  solve(f) { const a = tx(f, 430, 160, "LT-100", "L", T(f, "TK-100"), 0, 100), ca = pid(f, 220, 40, "LIC-100", { sp: 50, kc: 5, ti: 200, action: "reverse", op: 50 }), b = tx(f, 700, 340, "LT-101", "L", T(f, "V-100"), 0, 100), cb = pid(f, 520, 220, "LIC-101", { sp: 50, kc: 6, ti: 150, action: "reverse", op: 40 }); wire(f, a, "out", ca, "pv"); wire(f, ca, "op", T(f, "CV-100"), "op"); wire(f, b, "out", cb, "pv"); wire(f, cb, "op", T(f, "CV-101"), "op") } },

 { id: "a-gas", n: 3, stage: 1, title: "Hold the pressure in a gas vessel", topic: "Pressure feedback",
  goal: "Keep the pressure of V-200 at 60 psi (4.14 barg).",
  given: "A compressor feeds V-200. Gas leaves through control valve PV-200 to the users. PSV-200 is the relief valve and opens at 6 barg.",
  task: "Build one pressure loop: measure the pressure of V-200 and let a controller move PV-200.",
  test: "The compressor flow rises, the pressure on the users' side rises, then the compressor flow drops.",
  want: ["Pressure stays within 0.8 bar of 4.14 barg", "Pressure ends between 4.09 and 4.19 barg", null],
  plant(f) { gas(f) },
  limit: 25 * M, rules: [at("e1", "Compressor flow rises", 5, set("Compressor", "F", 14)), at("e2", "Users' header pressure rises", 12, set("Users", "P", 1)), at("e3", "Compressor flow falls", 18, set("Compressor", "F", 7))],
  objectives: [req("V-200", "P", "dev", { x: 4.14, tol: 0.8 }), req("V-200", "P", "end", { lo: 4.09, hi: 4.19 }), SAFE],
  say: ["The pressure moved too far. The loop is too slow: raise Kc or shorten Ti.", "The pressure did not end at 4.14 barg. Check the set point and use integral action.", "The relief valve opened or the vessel burst. PV-200 must open when the pressure rises."],
  hints: ["Gas pressure changes in seconds. Level tuning is too slow here.", "Put a pressure transmitter (PT, 0 to 10 barg) on V-200. Wire PT to PV of a PID, and OP to PV-200.", "PV-200 is on the outlet, so a high pressure must open it: direct action. Start with Kc 4, Ti 20 s."],
  why: "It is the same feedback loop as for level, but the process is much faster. The vessel holds little gas, so the pressure reacts at once. Each process needs its own tuning.",
  trade: "Gas pressure is fast, so the loop must be fast too. Compare the largest distance with the movement of PV-200 on a noisy signal: both depend on Kc, in opposite directions.",
  ask: ["60 psi gauge is 4.14 barg. What is it in bar absolute?", "About 5.15 bar absolute. Add the atmospheric pressure, about 1.01 bar."],
  solve(f) { const t = tx(f, 330, 320, "PT-200", "P", T(f, "V-200"), 0, 10), c = pid(f, 500, 80, "PIC-200", { sp: 4.14, kc: 4, ti: 20, action: "direct", op: 50 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, "PV-200"), "op") } },

 { id: "a-ff", n: 4, stage: 2, title: "Add feedforward to a pressure loop", topic: "Feedforward with feedback",
  goal: "Keep the pressure of V-200 within 0.35 bar of 4.14 barg.",
  given: "The same gas vessel, but PV-200 is slow: 40 s from closed to open. PT-200 and controller PIC-200 are installed. The output of PIC-200 is not connected.",
  task: "Feedback alone is too slow here. Measure the compressor flow and use it to move PV-200 early, together with PIC-200.",
  test: "The compressor flow rises, then drops. Then the pressure on the users' side rises.",
  want: ["Pressure stays within 0.35 bar of 4.14 barg", "Pressure ends between 4.09 and 4.19 barg", null],
  plant(f) { gas(f); const v = T(f, "PV-200"); v.p.stroke = 40; const t = tx(f, 330, 320, "PT-200", "P", T(f, "V-200"), 0, 10), c = pid(f, 500, 60, "PIC-200", { sp: 4.14, kc: 1.5, ti: 60, action: "direct", op: 50 }); wire(f, t, "out", c, "pv") },
  limit: 25 * M, rules: [at("e1", "Compressor flow rises", 5, set("Compressor", "F", 14, 20)), at("e2", "Compressor flow falls", 12, set("Compressor", "F", 8, 20)), at("e3", "Users' header pressure rises", 19, set("Users", "P", 0.3, 60))],
  objectives: [req("V-200", "P", "dev", { x: 4.14, tol: 0.35 }), req("V-200", "P", "end", { lo: 4.09, hi: 4.19 }), SAFE],
  say: ["The pressure moved too far. PV-200 must move as soon as the compressor flow changes. Check the feedforward gain.", "The pressure did not end at 4.14 barg. Feedforward is never exact: PIC-200 must still act on the valve.", "The relief valve opened or the vessel burst. More gas in must open PV-200 more: check the sign."],
  hints: ["The disturbance is the compressor flow. Measure it before it changes the pressure.", "Use a Sum/bias block to add two signals: the output of PIC-200 and the flow signal. Send the sum to PV-200.", "Put a flow transmitter (FT, 0 to 20 L/s) on the compressor line. Sum block: input A from PIC-200, gain 1; input B from FT, gain 1, bias 50 % (the normal flow)."],
  why: "Feedforward moves the valve when the flow changes, before the pressure is wrong. Feedback then removes the small error that is left. Use both: feedforward for speed, feedback for accuracy.",
  trade: "Feedforward gives a smaller deviation for about the same valve movement. It costs one more transmitter and one block to maintain.",
  ask: ["What if the feedforward gain is 20 % too high?", "The valve moves 20 % too far at first, and feedback corrects it. That is still better than feedback alone."],
  solve(f) { const t = tx(f, 200, 90, "FT-201", "F", between(f, "Compressor", "V-200"), 0, 20), s = addUnit(f, "sum", 590, 100, { ka: 1, kb: 1, b0: 50 }, "FY-200"); wire(f, T(f, "PIC-200"), "op", s, "a"); wire(f, t, "out", s, "b"); wire(f, s, "out", T(f, "PV-200"), "op") } },

 { id: "a-ratio", n: 5, stage: 2, title: "Mix acid and water at a fixed ratio", topic: "Ratio control",
  goal: "Mix 1 part acid with 2 parts water. The blend is then 33.3 % acid.",
  given: "The water flow changes and you cannot control it. The acid flows through control valve FV-402.",
  task: "Build a ratio control: measure the water flow and make the acid flow follow it.",
  test: "The water flow rises, then drops. Then the acid supply pressure drops.",
  want: ["Acid in the blend is 31.5 to 35 % for at least 96 % of the time", "Acid in the blend ends between 32.8 and 33.8 %", "Blend flow is at least 5.5 L/s for at least 98 % of the time"],
  plant(f) { blend(f, "Water", "Acid", 4) },
  limit: 25 * M, rules: [at("e1", "Water flow rises", 5, set("Water", "F", 9)), at("e2", "Water flow falls", 12, set("Water", "F", 4)), at("e3", "Acid supply pressure falls", 18, set("Acid", "P", 3))],
  objectives: [req("Blend", "x", "range", { lo: 31.5, hi: 35, need: 96 }), req("Blend", "x", "end", { lo: 32.8, hi: 33.8 }), req("Blend", "F", "range", { lo: 5.5, need: 98 })],
  say: ["The blend was wrong for too long. The acid must follow the water at once: check the acid flow loop.", "The blend did not end at 33.3 %. Check the ratio (0.5) and give both flow transmitters the same range.", "The blend flow was too low. Check that the acid is really flowing."],
  hints: ["Measure both flows. Control only the acid.", "Water flow goes to a Ratio block. The ratio block gives the set point of an acid flow controller.", "FT on water to the Ratio block (R = 0.5), then to SP of a PID in CAS. FT on acid to PV, OP to FV-402. Use 0 to 10 L/s for both FTs. Start with Kc 0.4, Ti 2 s."],
  why: "The ratio block calculates how much acid is needed. The flow controller makes sure that this flow really arrives, even when the acid pressure drops.",
  trade: "A faster acid flow loop protects the blend better. But flow signals are noisy in real plants, so a low Kc with a short Ti is the usual choice.",
  ask: ["The flow ratio is 0.5. Why is the blend 33.3 % acid?", "1 part acid in 3 parts total: 1 / 3 = 33.3 %."],
  solve(f) { ratio(f, 0.5) } },

 { id: "a-trim", n: 6, stage: 2, title: "Correct the ratio with an analyser", topic: "Ratio corrected by an analyser",
  goal: "Keep the active component in the blend at 25 %.",
  given: "Ratio control already works: FT-401, FFY-401 and FIC-402 make the additive follow the base flow. But the strength of the additive changes, and the flow meters cannot see that.",
  task: "Measure the composition of the blend and let a controller correct the ratio.",
  test: "A weaker additive arrives, the base flow rises, then a stronger additive arrives.",
  want: ["Active component is 24 to 26 % for at least 88 % of the time", "Active component ends between 24.7 and 25.3 %", "Blend flow is at least 7 L/s for at least 98 % of the time"],
  plant(f) { blend(f, "Base", "Additive", 4); ratio(f, 1 / 3); T(f, "FFY-401").p.R = 0.3333 },
  limit: 30 * M, rules: [at("e1", "Weaker additive arrives", 6, set("Additive", "x", 0.8, 30)), at("e2", "Base flow rises", 14, set("Base", "F", 8)), at("e3", "Stronger additive arrives", 21, set("Additive", "x", 0.95, 30))],
  objectives: [req("Blend", "x", "range", { lo: 24, hi: 26, need: 88 }), req("Blend", "x", "end", { lo: 24.7, hi: 25.3 }), req("Blend", "F", "range", { lo: 7, need: 98 })],
  say: ["The blend was wrong for too long. Make the analyser controller faster, or let it change the ratio more.", "The blend did not end at 25 %. The controller must be able to change the ratio: check its wiring and the ratio limits.", "The blend flow was too low. Keep the ratio control working."],
  hints: ["The flows are correct. The ratio is what must change.", "Put a composition transmitter (Comp.) on the blend line. Its controller sends the output to input r of FFY-401.", "Comp. (0 to 100 %) to PV of a PID, reverse action, SP 25. OP to r of FFY-401. Ratio limits 0.2 to 0.6. Start with Kc 1.5, Ti 6 s."],
  why: "The ratio reacts at once when the base flow changes. The analyser corrects what the flow meters cannot see: the strength. The ratio limits stop a faulty analyser from doing too much harm.",
  trade: "A faster analyser controller corrects the strength sooner, but real analysers are slow and noisy. Let the ratio do the fast work and the analyser the slow correction.",
  ask: ["Why not remove the ratio and use only the analyser?", "Then every change of the base flow would spoil the blend first, and the analyser would correct it later."],
  solve(f) { const a = tx(f, 590, 130, "AT-403", "x", between(f, "MX-401", "Blend"), 0, 100), c = pid(f, 470, 40, "AIC-403", { sp: 25, kc: 1.5, ti: 6, action: "reverse", op: 33.3 }), r = T(f, "FFY-401"); r.p.rlo = 0.2; r.p.rhi = 0.6; c.flip = true; wire(f, a, "out", c, "pv"); wire(f, c, "op", r, "r") } },

 { id: "a-cascade", n: 7, stage: 2, title: "Control a heat exchanger with cascade", topic: "Cascade control",
  goal: "Keep the outlet temperature at 70 °C, within 2.5 °C.",
  given: "E-101 heats the process stream with hot oil through TV-101. The oil pressure changes often. TT-101 and controller TIC-101 are installed. The output of TIC-101 is not connected.",
  task: "Build a cascade: TIC-101 sets the oil flow, and a second, faster controller holds that flow with TV-101.",
  test: "The oil pressure jumps up, drops and rises again. Then the process inlet gets 3 °C colder.",
  want: ["Temperature stays within 2.5 °C of 70 °C", "Temperature ends between 69 and 71 °C", "Process flow stays at 3.9 L/s or more"],
  plant(f) {
   const s = addUnit(f, "feed", 80, 260, { mode: "F", F: 4, T: 20 }, "Process"), e = addUnit(f, "hx", 360, 260, { UA: 12 }, "E-101"), p = addUnit(f, "product", 660, 260, {}, "To user"), o = addUnit(f, "feed", 80, 120, { mode: "P", P: 2, T: 180 }, "Hot oil"), v = addUnit(f, "valve", 250, 120, { Gmax: 3, open: 45 }, "TV-101"), r = addUnit(f, "product", 520, 390, {}, "Oil return");
   pipe(f, s, e); const so = addStream(f, e, "out", p, "in"); so.vol = 120; pipe(f, o, v); addStream(f, v, "out", e, "sin"); addStream(f, e, "sout", r, "in");
   const t = tx(f, 560, 170, "TT-101", "T", so, 0, 150), c = pid(f, 400, 60, "TIC-101", { sp: 70, kc: 0.8, ti: 45, action: "reverse", op: 45 }); c.flip = true; wire(f, t, "out", c, "pv") },
  limit: 30 * M, rules: [at("e1", "Oil pressure jumps up", 5, set("Hot oil", "P", 3.5)), at("e2", "Oil pressure falls", 12, set("Hot oil", "P", 1.5)), at("e3", "Oil pressure returns", 18, set("Hot oil", "P", 2.5)), at("e4", "Process inlet cools", 24, set("Process", "T", 17, 120))],
  objectives: [req("To user", "T", "dev", { x: 70, tol: 2.5 }), req("To user", "T", "end", { lo: 69, hi: 71 }), req("To user", "F", "range", { lo: 3.9, need: 100 })],
  say: ["The temperature moved too far. The oil flow loop must correct the pressure change first: check that it is fast and in CAS.", "The temperature did not end at 70 °C. TIC-101 must be in AUTO and give the set point of the flow controller.", "The process flow was too low. Do not restrict the process stream."],
  hints: ["The disturbance is in the oil line. Correct it there, before it changes the temperature.", "Put a flow transmitter on the oil line and add a flow controller. It moves TV-101. TIC-101 gives its set point.", "FT (0 to 5 L/s) to PV of the new PID, OP to TV-101, reverse action, Kc 0.3, Ti 2 s. OP of TIC-101 to SP of the new PID. Put the new PID in CAS."],
  why: "The flow loop corrects an oil pressure change in seconds, before the temperature notices. Cascade works well when the inner loop is at least about 4 times faster than the outer loop.",
  trade: "The cascade costs a flow meter and a controller. Compare it with a design without them: is the smaller temperature deviation worth it here? With an unsteady oil supply, usually yes.",
  ask: ["Does the cascade also help when the process inlet gets colder?", "Very little. That disturbance is not in the oil line, so TIC-101 must correct it alone."],
  solve(f) { const t = tx(f, 160, 40, "FT-102", "F", between(f, "Hot oil", "TV-101"), 0, 5), c = pid(f, 280, 30, "FIC-102", { sp: 2, kc: 0.3, ti: 2, action: "reverse", mode: "CAS", op: 45 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, "TV-101"), "op"); wire(f, T(f, "TIC-101"), "op", c, "sp") } },

 { id: "a-ph", n: 8, stage: 2, title: "Neutralise acid wastewater", topic: "pH with a changing load",
  goal: "Keep the pH in TK-500 at 6.5. The permit allows pH 6 to 7.",
  given: "Acid waste (pH 4.5) flows into TK-500. Caustic is added through FV-502. The level control is already done.",
  task: "Build a pH control that adds the right amount of caustic with FV-502.",
  test: "The waste flow rises, the caustic pressure drops, the waste flow drops, then the waste gets more acidic.",
  want: ["pH stays between 6 and 7", "pH ends between 6.3 and 6.7", null],
  plant(f) { const w = addUnit(f, "feed", 80, 180, { mode: "F", F: 8, pH: 4.5, chem: "acidw" }, "Waste"), n = addUnit(f, "feed", 80, 60, { mode: "P", P: 3, pH: 13, chem: "naoh", cp: 3.65 }, "Caustic"), v = addUnit(f, "valve", 250, 60, { Gmax: 2, open: 10 }, "FV-502"), k = addUnit(f, "tank", 420, 230, { area: 1.5, height: 2, L0: 50, pH0: 6.5 }, "TK-500"), h = addUnit(f, "valve", 560, 360, { Gmax: 60, open: 42, st: "hand" }, "HV-503"), p = addUnit(f, "product", 720, 360, {}, "To river"); pipe(f, n, v, [k, "in1"]); pipe(f, w, [k, "in3", "out1"], h, p); level(f, "TK-500", "HV-503", 600, 180) },
  lock: ["HV-503", "LT-510", "LIC-510"], limit: 35 * M,
  rules: [at("e1", "Line washing: more waste", 5, set("Waste", "F", 13, 30)), at("e2", "Caustic pressure falls", 14, set("Caustic", "P", 1.2)), at("e3", "Washing ends", 22, set("Waste", "F", 7, 30)), at("e4", "Stronger acid in the waste", 28, set("Waste", "pH", 4.1, 60))],
  objectives: [req("TK-500", "pH", "range", { lo: 6, hi: 7, need: 100 }), req("TK-500", "pH", "end", { lo: 6.3, hi: 6.7 }), SAFE],
  say: ["The pH left the permit range. Look at the trend: which disturbance caused it? Make the loop faster, or add a caustic flow loop.", "The pH did not end near 6.5. Check the set point, AUTO and integral action.", "TK-500 overflowed. Keep the level loop in AUTO."],
  hints: ["Start with one loop: pH in the tank moves the caustic valve. Then test it.", "If the caustic pressure causes trouble, use cascade: the pH controller sets the caustic flow.", "pH transmitter (0 to 14) on TK-500 to PV of a PID, reverse action, SP 6.5, Kc 5, Ti 120 s. OP to FV-502, or to SP of a caustic flow controller in CAS."],
  why: "One pH loop can be enough. A caustic flow loop makes it stronger against pressure changes. Add parts only when the test shows that you need them.",
  trade: "One loop needs two parts, a cascade needs four. Compare their largest pH distance. If one loop stays well inside the permit, the simple design is the better one.",
  ask: ["This model uses a gentle pH curve. What is different with a real strong acid and base?", "Near pH 7 the real curve is very steep. A little too much caustic moves the pH by several units. Real plants use larger tanks, several stages or very fine valves."],
  solve(f) { const a = tx(f, 420, 110, "AT-501", "pH", T(f, "TK-500"), 0, 14), c = pid(f, 540, 40, "AIC-501", { sp: 6.5, kc: 5, ti: 120, action: "reverse", op: 20 }), t = tx(f, 160, 120, "FT-502", "F", between(f, "Caustic", "FV-502"), 0, 3), i = pid(f, 300, 0, "FIC-502", { sp: 0.3, kc: 0.3, ti: 2, action: "reverse", mode: "CAS", op: 10 }); c.flip = true; wire(f, a, "out", c, "pv"); wire(f, t, "out", i, "pv"); wire(f, i, "op", T(f, "FV-502"), "op"); wire(f, c, "op", i, "sp") } },

 { id: "a-split", n: 9, stage: 2, title: "Control pH with acid and caustic", topic: "Split range",
  goal: "Keep the pH in TK-100 at 6, and use at most 1.1 m³ of acid.",
  given: "The incoming water can be acidic or alkaline. CV-101 adds acid (HCl). CV-102 adds caustic (NaOH). The level control is already done.",
  task: "Build a pH control that uses one valve at a time: acid above pH 6, caustic below pH 6.",
  test: "The incoming water goes to pH 9, then to pH 4, then to pH 7.",
  want: ["pH is 5.3 to 6.7 for at least 98 % of the time", "pH ends between 5.8 and 6.2", "Acid used is at most 1.1 m³"],
  plant(f) { const p = addUnit(f, "feed", 80, 250, { mode: "F", F: 6, pH: 6 }, "Effluent"), a = addUnit(f, "feed", 80, 60, { mode: "P", P: 3, pH: 1, chem: "hcl", cp: 3.47 }, "HCl"), b = addUnit(f, "feed", 80, 150, { mode: "P", P: 3, pH: 13, chem: "naoh", cp: 3.65 }, "NaOH"), ca = addUnit(f, "valve", 260, 60, { Gmax: 0.8, open: 0 }, "CV-101"), cb = addUnit(f, "valve", 260, 150, { Gmax: 0.8, open: 0 }, "CV-102"), k = addUnit(f, "tank", 430, 290, { area: 1.5, height: 2, L0: 50, pH0: 6 }, "TK-100"), h = addUnit(f, "valve", 570, 420, { Gmax: 60, open: 32, st: "hand" }, "HV-103"), o = addUnit(f, "product", 730, 420, {}, "Treated"); pipe(f, p, [k, "in3"]); pipe(f, a, ca, [k, "in2"]); pipe(f, b, cb, [k, "in1", "out1"], h, o); level(f, "TK-100", "HV-103", 620, 240) },
  lock: ["HV-103", "LT-510", "LIC-510"], limit: 40 * M,
  rules: [at("e1", "Alkaline programme", 5, set("Effluent", "pH", 9, 120)), at("e2", "Acidic programme", 17, set("Effluent", "pH", 4, 180)), at("e3", "Neutral rinse", 29, set("Effluent", "pH", 7, 120))],
  objectives: [req("TK-100", "pH", "range", { lo: 5.3, hi: 6.7, need: 98 }), req("TK-100", "pH", "end", { lo: 5.8, hi: 6.2 }), req("HCl", "F", "total", { hi: 1.1 })],
  say: ["The pH moved too far. The controller must reach both valves. Then check the tuning.", "The pH did not end near 6. Check which valve should be open at the end, and whether it is.", "Too much acid was used. Make sure that both valves are never open together."],
  hints: ["Use one pH controller for both valves.", "A Split range block divides one controller output between two valves.", "pH transmitter on TK-100 to a PID, reverse action, SP 6, Kc 10, Ti 100 s. OP to the split-range block. Output A (0 to 50 %) to acid valve CV-101, output B (50 to 100 %) to caustic valve CV-102."],
  why: "One controller decides for both valves, so acid and caustic are never added together. Two pH controllers with the same set point would work against each other and waste both.",
  trade: "A higher Kc holds the pH closer. The acid total hardly changes, because it depends on the incoming water. The price is paid by the valves, when the pH signal is noisy.",
  ask: ["What is the controller output when no acid and no caustic is needed?", "50 %. Both valves are closed at that point."],
  solve(f) { const a = tx(f, 560, 190, "AT-100", "pH", T(f, "TK-100"), 0, 14), c = pid(f, 560, 60, "AIC-100", { sp: 6, kc: 10, ti: 100, action: "reverse", op: 50 }), s = addUnit(f, "split", 400, 60, {}, "PY-100"); c.flip = s.flip = true; wire(f, a, "out", c, "pv"); wire(f, c, "op", s, "in"); wire(f, s, "a", T(f, "CV-101"), "op"); wire(f, s, "b", T(f, "CV-102"), "op") } },

 { id: "a-surge", n: 10, stage: 3, title: "Use a tank to smooth the flow", topic: "Averaging level control",
  goal: "Keep the flow to the column steady. Highest minus lowest flow: at most 1.5 L/s.",
  given: "TK-300 is a buffer tank. Its inlet flow goes up and down. LIC-300 holds the level at exactly 50 %, so every change goes straight to the column.",
  task: "Change the tuning of LIC-300 so that the level may move and the outlet flow stays calm.",
  test: "The inlet flow goes up and down between 2.5 and 7.5 L/s, every 4 minutes.",
  want: ["Flow to the column varies by at most 1.5 L/s", "Level stays between 10 and 90 %", "The column receives at least 10.5 m³ in total", null],
  plant(f) { const s = addUnit(f, "feed", 80, 120, { mode: "F", F: 5 }, "Batch plant"), k = addUnit(f, "tank", 310, 220, { area: 2, height: 2.5, L0: 50 }, "TK-300"), u = addUnit(f, "pump", 430, 340, { head: 3, Fr: 25 }, "P-300"), v = addUnit(f, "valve", 550, 340, { Gmax: 8, open: 45 }, "LV-300"), p = addUnit(f, "product", 700, 340, {}, "To column"); pipe(f, s, [k, "in1", "out1"], u, v, p); const t = tx(f, 430, 170, "LT-300", "L", k, 0, 100), c = pid(f, 550, 220, "LIC-300", { sp: 50, kc: 10, ti: 100, action: "direct", op: 45 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", v, "op") },
  limit: 40 * M, rules: [[4, 7.5], [8, 3], [12, 7], [16, 2.5], [20, 7.5], [24, 3], [28, 7], [32, 3.5], [36, 5]].map(([m, F], i) => at(`e${i + 1}`, i % 2 ? "Trough" : "Wave", m, set("Batch plant", "F", F, 20))),
  objectives: [req("To column", "F", "stable", { tol: 1.5 }), req("TK-300", "L", "range", { lo: 10, hi: 90, need: 100 }), req("To column", "F", "total", { lo: 10.5 }), SAFE],
  say: ["The flow still changes too much. Lower Kc and make Ti longer.", "The level went too far. The tuning is now too weak: raise Kc a little.", "The column received too little. Keep LIC-300 in AUTO so that the outlet follows the average inlet.", "TK-300 overflowed. Keep LIC-300 in AUTO."],
  hints: ["The level does not have to be exactly 50 %. It only has to stay between 10 and 90 %.", "Make the controller slow. Then the tank takes up the changes.", "Try Kc 0.5 and Ti 3000 s. Do not use Auto-tune here: it makes the level loop tight again."],
  why: "This is averaging level control. The tank fills when the inlet is high and empties when it is low, so the outlet stays steady. The right tuning depends on the goal: here the flow matters, not the level.",
  trade: "A lower Kc makes the flow calmer, and the tank has to take up more. Here the level stays far inside 10 to 90 %, so there is room to use.",
  ask: ["When do you need tight level control instead?", "When the level itself matters, for example in a reactor, where the level sets the reaction time."],
  solve(f) { Object.assign(T(f, "LIC-300").p, { kc: 0.5, ti: 3000 }) } },

 { id: "a-gauge", n: 11, stage: 3, title: "Protect a tank from overfilling", topic: "Independent protection",
  goal: "No spill from TK-101, even when its level transmitter fails.",
  given: "LIC-101 holds the level at 60 % with LT-101 and LV-101. XV-100 is a fast shut-off valve in the filling line. It is open and nothing controls it yet.",
  task: "Build a separate high-level trip that closes XV-100. It must not use LT-101.",
  test: "LT-101 freezes at its last value. Then the outlet almost closes, so the tank keeps filling.",
  want: [null, "Level never goes above 97 %", "Before the failure, level stays between 50 and 70 %", "Before the failure, outlet flow is at least 4 L/s"],
  plant(f) { const s = addUnit(f, "feed", 70, 120, { mode: "P", P: 3 }, "Pipeline"), x = addUnit(f, "valve", 180, 120, { Gmax: 20, open: 100, st: "xv", fail: "FC" }, "XV-100"), v = addUnit(f, "valve", 290, 120, { Gmax: 8, open: 45, fail: "FC" }, "LV-101"), k = addUnit(f, "tank", 440, 220, { area: 1, height: 2, L0: 60 }, "TK-101"), h = addUnit(f, "valve", 580, 340, { Gmax: 32, open: 55, st: "hand" }, "HV-101"), p = addUnit(f, "product", 740, 340, {}, "Loading"); pipe(f, s, x, v, [k, "in1", "out1"], h, p); const t = tx(f, 560, 170, "LT-101", "L", k, 0, 100, { h: 80, hh: 90 }), c = pid(f, 360, 30, "LIC-101", { sp: 60, kc: 5, ti: 150, action: "reverse", op: 45 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", v, "op") },
  lock: ["HV-101", "LT-101"], keep: ["LIC-101"], limit: 25 * M, rules: [at("e1", "Loading slows down a little", 3, set("HV-101", "open", 45)), at("e2", "The gauge sticks", 8, fault("LT-101", "frozen")), at("e3", "Loading nearly stops", 9, set("HV-101", "open", 12))],
  objectives: [SAFE, req("TK-101", "L", "range", { hi: 97, need: 100 }), req("TK-101", "L", "range", { lo: 50, hi: 70, need: 100, to: 480 }), req("Loading", "F", "range", { lo: 4, need: 100, to: 480 })],
  say: ["Fuel was spilled. The trip must use its own transmitter, not LT-101.", "The level went too high. Use a lower trip limit: the valve needs time to close.", "The level was disturbed in normal operation. The trip must act only at a high level.", "The outlet flow was too low in normal operation. The trip limit may be too low."],
  hints: ["When LT-101 fails, its controller and its alarm are both wrong. You need a second measurement.", "Add a second level transmitter on TK-101 and an Interlock block that acts on high level.", "New LT (0 to 100 %) to the Interlock block: above 85 %, latched. Its output to the trip input of XV-100."],
  why: "A controller and an alarm on the same transmitter fail together. Protection must be independent: its own sensor, its own logic, its own valve. Here a trip that closes XV-100 in time is the correct result.",
  trade: "A low trip limit leaves more margin, but the plant then trips more often without need. A trip is safe, but it stops production.",
  ask: ["The new transmitter can also fail. What can you do?", "Test it regularly, compare both transmitters and alarm on a difference, or use three transmitters and trip when two agree."],
  solve(f) { const t = tx(f, 330, 230, "LT-102", "L", T(f, "TK-101"), 0, 100), i = addUnit(f, "trip", 200, 230, { dir: ">", lim: 85, latch: true }, "LSHH-102"); i.flip = t.flip = true; wire(f, t, "out", i, "in"); wire(f, i, "out", T(f, "XV-100"), "ts") } },

 { id: "a-override", n: 12, stage: 3, title: "Protect a pump from running dry", topic: "Override with a selector",
  goal: "Deliver 5 L/s to the customer, but never let TK-400 fall below 12 %.",
  given: "The well fills TK-400, and P-400 pumps to the customer through FV-400. FT-400 and flow controller FIC-400 are installed. The output of FIC-400 is not connected. LIC-401 only prevents a high level.",
  task: "Add a low-level controller that takes over FV-400 when the tank runs low. Do not stop the pump: the customer always needs some flow.",
  test: "The well drops from 6 to 2.5 L/s for 20 minutes. Then it recovers to 7 L/s.",
  want: ["TK-400 level never goes below 12 %", "Customer gets 4.8 to 5.2 L/s in the first 8 minutes (98 % of the time)", "Customer always gets at least 2 L/s", "Customer flow ends between 4.8 and 5.2 L/s"],
  plant(f) { const s = addUnit(f, "feed", 80, 120, { mode: "F", F: 6 }, "Well"), k = addUnit(f, "tank", 300, 220, { area: 0.8, height: 2, L0: 70 }, "TK-400"), o = addUnit(f, "product", 480, 120, { dest: "Storage" }, "Overflow line"), w = addUnit(f, "valve", 400, 200, { Gmax: 30, open: 0, st: "globe" }, "LV-401"), u = addUnit(f, "pump", 420, 350, { head: 3, Fr: 20 }, "P-400"), v = addUnit(f, "valve", 560, 350, { Gmax: 8, open: 40 }, "FV-400"), p = addUnit(f, "product", 760, 350, {}, "Customer"); pipe(f, s, [k, "in1", "out1"], u, v); const q = addStream(f, v, "out", p, "in"); addStream(f, k, "out2", w, "in"); addStream(f, w, "out", o, "in");
   const l1 = tx(f, 180, 230, "LT-401", "L", k, 0, 100), c1 = pid(f, 300, 60, "LIC-401", { sp: 70, kc: 4, ti: 200, action: "direct", op: 10 }); wire(f, l1, "out", c1, "pv"); wire(f, c1, "op", w, "op");
   const t = tx(f, 660, 430, "FT-400", "F", q, 0, 10), c = pid(f, 680, 230, "FIC-400", { sp: 5, kc: 0.4, ti: 4, action: "reverse", op: 40 }); c.flip = true; wire(f, t, "out", c, "pv") },
  lock: ["LV-401", "LIC-401"], keep: ["LT-401"], limit: 45 * M, rules: [at("e1", "The well gets weak", 5, set("Well", "F", 2.5, 60)), at("e2", "The well recovers", 25, set("Well", "F", 7, 60))],
  objectives: [req("TK-400", "L", "range", { lo: 12, need: 100 }), req("Customer", "F", "range", { lo: 4.8, hi: 5.2, need: 98, to: 8 * M }), req("Customer", "F", "range", { lo: 2, need: 100 }), req("Customer", "F", "end", { lo: 4.8, hi: 5.2 })],
  say: ["The level went too low. The level controller must close FV-400 earlier: check its set point and action.", "The flow was cut while the tank was still full. The flow controller must be in charge then.", "The customer got too little. Throttle FV-400, do not close it.", "The flow did not return to 5 L/s. The flow controller must get the valve back when the level recovers."],
  hints: ["Two controllers share one valve. The one that asks for less flow must win.", "Add a level controller with a low set point. Send both outputs to a Low select block, and the block to FV-400.", "LT-401 to PV of a new PID, direct action, SP 22 %, Kc 3, Ti 600 s. FIC-400 and the new PID to the low selector, the selector to FV-400."],
  why: "This is override control. With a full tank, the level controller asks for a fully open valve, so the flow controller wins. With a low tank, the level controller asks for less and takes over by itself. The plant keeps running at a lower flow instead of stopping.",
  trade: "A higher set point for the low-level controller gives more margin for the pump, but the customer is cut back earlier. Compare the lowest level with the customer flow.",
  ask: ["The controller that is not selected keeps integrating. Why is that a problem?", "Its output runs to the limit (reset windup), so it reacts late when it is needed. Industrial controllers prevent this by following the selected signal."],
  solve(f) { const c = pid(f, 540, 160, "LIC-402", { sp: 22, kc: 3, ti: 600, action: "direct", op: 100 }), s = addUnit(f, "sel", 600, 270, { fn: "LS" }, "UY-400"); s.flip = true; wire(f, T(f, "LT-401"), "out", c, "pv"); wire(f, T(f, "FIC-400"), "op", s, "a"); wire(f, c, "op", s, "b"); wire(f, s, "out", T(f, "FV-400"), "op") } },

 { id: "a-standby", n: 13, stage: 3, title: "Start the standby pump automatically", topic: "Automatic standby pump",
  goal: "When pump P-101A stops, get the flow back above 4 L/s within 25 s.",
  given: "P-101A supplies water to the boiler house. P-101B is an identical spare pump and is switched off.",
  task: "Build the logic that starts P-101B when P-101A stops. In normal operation only P-101A may run.",
  test: "P-101A trips after 6 minutes and does not come back.",
  want: ["Flow is back above 4 L/s within 25 s", "P-101B stays off until P-101A trips", "Flow ends between 4.5 and 5.5 L/s", null],
  plant(f) { const s = addUnit(f, "feed", 60, 120, { mode: "F", F: 5 }, "Condensate"), k = addUnit(f, "tank", 220, 220, { area: 1, height: 2, L0: 60 }, "TK-101"), t = addUnit(f, "splitter", 310, 350, {}, "TE-101"), a = addUnit(f, "pump", 430, 290, { head: 3, Fr: 20 }, "P-101A"), b = addUnit(f, "pump", 430, 420, { head: 3, Fr: 20, on: false }, "P-101B"), m = addUnit(f, "mixer", 550, 350, {}, "MX-101"), v = addUnit(f, "valve", 650, 350, { Gmax: 8, open: 45 }, "LV-101"), p = addUnit(f, "product", 800, 350, {}, "Boiler house"); pipe(f, s, [k, "in1", "out1"], t); addStream(f, t, "out1", a, "in"); addStream(f, t, "out2", b, "in"); addStream(f, a, "out", m, "in1"); addStream(f, b, "out", m, "in2"); pipe(f, m, v, p); const l = tx(f, 350, 170, "LT-101", "L", k, 0, 100), c = pid(f, 650, 220, "LIC-101", { sp: 60, kc: 2, ti: 400, action: "direct", op: 45 }); wire(f, l, "out", c, "pv"); wire(f, c, "op", v, "op") },
  limit: 20 * M, rules: [at("e1", "P-101A trips", 6, fault("P-101A", "ptrip"))],
  objectives: [req("Boiler house", "F", "recover", { lo: 4, within: 25 }), req("P-101B", "run", "range", { hi: 0.5, need: 100, to: 6 * M - 5 }), req("Boiler house", "F", "end", { lo: 4.5, hi: 5.5 }), SAFE],
  say: ["The flow came back too late. P-101B must start directly when P-101A stops.", "P-101B ran too early. It may start only when P-101A has stopped.", "The flow was not normal at the end. P-101B must keep running after it has started.", "TK-101 overflowed. Water kept coming in while no pump was running."],
  hints: ["Each pump has a signal that says if it is running. Use the one from P-101A.", "P-101B must run when P-101A is NOT running. One logic block is enough.", "Wire the running signal (rs) of P-101A to a NOT block, and the NOT block to the run input of P-101B. Switch P-101B on, so that it is ready. The run input then decides."],
  why: "This is an interlock: one machine starts because another one stopped. If you use low flow as the start signal instead, latch it. Otherwise the flow returns, the signal disappears and the pump stops again.",
  trade: "Direct start logic is fast and simple. A delay or a latch makes it steadier against false signals, but costs seconds without flow.",
  ask: ["When does a standby pump not help?", "When both pumps fail for the same reason: the same power supply, the same suction line or a blocked strainer."],
  solve(f) { const n = addUnit(f, "logic", 500, 480, { fn: "NOT" }, "UZ-101"), b = T(f, "P-101B"); b.p.on = true; n.flip = true; wire(f, T(f, "P-101A"), "rs", n, "a"); wire(f, n, "out", b, "run") } },

 /* ---------- equipment: the plant itself is not good enough. The student adds equipment and redraws pipes (equip) ---------- */
 { id: "a-relief", n: 14, stage: 4, equip: true, title: "Protect a vessel from too much pressure", topic: "Relief valve",
  goal: "Keep the pressure in V-600 below 5 barg, also when its outlet is blocked.",
  given: "A compressor feeds V-600 all the time. The vessel can burst above 5 barg. It has no relief valve. The line to the flare is ready but not connected.",
  task: "Add a relief valve between V-600 and the flare. Choose its set pressure.",
  test: "Block valve HV-600 closes for 5 minutes. Then it opens again.",
  want: ["Pressure in V-600 is never more than 2 bar away from 3 barg: it stays below 5 barg and the vessel holds", "Nothing goes to the flare in the first 4 minutes (at most 0.1 L/s)", "The relief valve is closed again at the end (at most 0.1 L/s to the flare)", "Users get at least 9 L/s in the first 4 minutes"],
  plant(f) { const s = addUnit(f, "feed", 80, 195, { mode: "F", F: 10, chem: "air", cp: 1.01 }, "Compressor"), d = addUnit(f, "drum", 280, 220, { C: 50, P0: 3, mawp: 5 }, "V-600"), v = addUnit(f, "valve", 440, 195, { Gmax: 8, open: 45 }, "PV-600"), h = addUnit(f, "valve", 580, 195, { Gmax: 60, open: 100, st: "ball" }, "HV-600"), p = addUnit(f, "product", 730, 195, { P: 0 }, "Users"); addUnit(f, "product", 580, 340, { P: 0, dest: "Flare" }, "Flare"); pipe(f, s, [d, "in1", "out1"], v, h, p); const t = tx(f, 280, 90, "PT-600", "P", d, 0, 8), c = pid(f, 400, 80, "PIC-600", { sp: 3, kc: 2, ti: 30, action: "direct", op: 45 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", v, "op") },
  lock: ["PV-600", "HV-600", "Users"], limit: 20 * M, rules: [at("e1", "The outlet is blocked", 5, set("HV-600", "open", 0)), at("e2", "The outlet opens again", 10, set("HV-600", "open", 100))],
  objectives: [req("V-600", "P", "dev", { x: 3, tol: 2 }), req("Flare", "F", "range", { hi: 0.1, need: 100, to: 4 * M }), req("Flare", "F", "end", { hi: 0.1 }), req("Users", "F", "range", { lo: 9, need: 100, to: 4 * M })],
  say: ["The pressure went too high. The relief valve must open below 5 barg and be large enough.", "Gas went to the flare in normal operation. Use a relief valve, not an open pipe, and set it above 3 barg.", "The relief valve did not close. It closes at 93 % of its set pressure. That must be above normal pressure.", "The users got too little gas in normal operation. The gas must go to them, not to the flare."],
  hints: ["PIC-600 cannot help: its valve sits in the line that is blocked. The gas needs a second way out.", "Use a Relief valve from the Safety group. Pipe the free outlet of V-600 to it, and from there to the flare.", "The new relief valve opens at 6 barg. That is too high here. Set it to 4.5 barg."],
  why: "With a blocked outlet, the compressor keeps filling the vessel. A controller cannot protect against that when its own valve is cut off. A relief valve needs no signal, no air and no power.",
  trade: "A low set pressure gives more margin below 5 barg. But too close to normal pressure, the valve opens without need and does not close again. Product is lost to the flare.",
  ask: ["May there be a block valve between the vessel and its relief valve?", "Only if it is locked open or a second relief valve is in service. A closed block valve takes the protection away, and nobody sees it."],
  solve(f) { const r = addUnit(f, "psv", 430, 340, { set: 4.5, Gmax: 20 }, "PSV-600"); addStream(f, T(f, "V-600"), "out2", r, "in"); addStream(f, r, "out", T(f, "Flare"), "in") } },

 { id: "a-small", n: 15, stage: 4, equip: true, title: "The control valve is too small", topic: "Parallel control valve",
  goal: "Keep the level of TK-610 near 50 % when the demand grows.",
  given: "LIC-610 controls the level with LV-610. The process soon takes about 10 L/s. LV-610 passes less than 7 L/s, even fully open.",
  task: "Add a second control valve beside LV-610. It must work together with the first one.",
  test: "The demand rises from 5 to about 10 L/s. Later it falls to about 3 L/s.",
  want: ["TK-610 level stays between 40 and 60 %", "TK-610 level ends between 45 and 55 %", null],
  plant(f) { const s = addUnit(f, "feed", 80, 160, { mode: "P", P: 3 }, "Supply"), v = addUnit(f, "valve", 270, 160, { Gmax: 4, open: 72 }, "LV-610"), k = addUnit(f, "tank", 480, 260, { area: 1, height: 2, L0: 50 }, "TK-610"), h = addUnit(f, "valve", 610, 380, { Gmax: 32, open: 50, st: "hand" }, "HV-610"), p = addUnit(f, "product", 760, 380, {}, "To process"); pipe(f, s, v, [k, "in1", "out1"], h, p); const t = tx(f, 600, 220, "LT-610", "L", k, 0, 100), c = pid(f, 380, 50, "LIC-610", { sp: 50, kc: 5, ti: 200, action: "reverse", op: 72 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", v, "op") },
  lock: ["HV-610", "To process"], limit: 40 * M, rules: [at("e1", "Demand rises", 5, set("HV-610", "open", 100, 60)), at("e2", "Demand falls", 25, set("HV-610", "open", 30, 60))],
  objectives: [req("TK-610", "L", "range", { lo: 40, hi: 60, need: 100 }), req("TK-610", "L", "end", { lo: 45, hi: 55 }), SAFE],
  say: ["The level moved too far. Check that the second valve opens when the demand is high and closes when it is low.", "The level did not come back. Both valves must follow LIC-610.", "TK-610 overflowed. A valve that stays open by hand cannot close when the demand falls."],
  hints: ["Look at LV-610 during the test: it is 100 % open and the level still falls. Tuning cannot add capacity.", "Put a Tee before LV-610 and a Mixer after it. The second valve goes between them, beside LV-610.", "Wire OP of LIC-610 to both valves, or use a Split range block: the small valve works first, then the large one."],
  why: "At 100 % output a controller has nothing left to give. This is saturation: the equipment is the limit, not the tuning. Two valves in parallel add their capacities.",
  trade: "One signal to both valves is simple, but each step of the output then moves more flow. With split range the small valve controls finely at low flow. At the point where the second valve takes over, the loop behaves differently.",
  ask: ["Why not install one very large valve?", "At low flow it would work almost closed. Small movements then make large flow changes, and the seat wears. A common aim is 30 to 70 % open in normal operation."],
  solve(f) { const v = T(f, "LV-610"), s = T(f, "Supply"), k = T(f, "TK-610"), a = addUnit(f, "splitter", 180, 160, {}, "TE-610"), b = addUnit(f, "valve", 270, 250, { Gmax: 4, open: 72 }, "LV-611"), m = addUnit(f, "mixer", 360, 160, {}, "MX-610"); cut(f, s, v); cut(f, v, k); addStream(f, s, "out", a, "in"); addStream(f, a, "out1", v, "in"); addStream(f, a, "out2", b, "in"); addStream(f, v, "out", m, "in1"); addStream(f, b, "out", m, "in2"); addStream(f, m, "out", k, "in1"); wire(f, T(f, "LIC-610"), "op", b, "op") } },

 { id: "a-spare", n: 16, stage: 4, equip: true, title: "One pump and no spare", topic: "Spare pump",
  goal: "When P-620A stops, get the cooling water back above 4 L/s within 25 s.",
  given: "P-620A is the only pump between TK-620 and the reactor jacket. If it stops, there is no cooling.",
  task: "Install a second pump beside P-620A. Make it start by itself when P-620A stops.",
  test: "P-620A trips after 6 minutes and does not come back.",
  want: ["Flow is back above 4 L/s within 25 s", "Flow ends between 4.5 and 5.5 L/s", "Flow stays between 4.5 and 5.5 L/s in the first 5 minutes", null],
  plant(f) { const s = addUnit(f, "feed", 60, 120, { mode: "F", F: 5 }, "Cooling water"), k = addUnit(f, "tank", 200, 220, { area: 1, height: 2, L0: 60 }, "TK-620"), a = addUnit(f, "pump", 400, 350, { head: 3, Fr: 20 }, "P-620A"), v = addUnit(f, "valve", 610, 350, { Gmax: 8, open: 45 }, "LV-620"), p = addUnit(f, "product", 760, 350, {}, "Reactor jacket"); pipe(f, s, [k, "in1", "out1"], a, v, p); const l = tx(f, 330, 170, "LT-620", "L", k, 0, 100), c = pid(f, 610, 200, "LIC-620", { sp: 60, kc: 2, ti: 400, action: "direct", op: 45 }); wire(f, l, "out", c, "pv"); wire(f, c, "op", v, "op") },
  limit: 20 * M, rules: [at("e1", "P-620A trips", 6, fault("P-620A", "ptrip"))],
  objectives: [req("Reactor jacket", "F", "recover", { lo: 4, within: 25 }), req("Reactor jacket", "F", "end", { lo: 4.5, hi: 5.5 }), req("Reactor jacket", "F", "range", { lo: 4.5, hi: 5.5, need: 100, to: 5 * M }), SAFE],
  say: ["The flow came back too late. The second pump must be piped beside P-620A, not behind it, and start by itself.", "The flow was not normal at the end. The second pump must keep running after it has started.", "The flow was disturbed in normal operation. Check the new pipes.", "TK-620 overflowed. Water kept coming in while no pump was running."],
  hints: ["Two pumps in parallel need one common suction line and one common discharge line.", "Put a Tee before P-620A and a Mixer after it. The new pump goes between them.", "Wire the running signal (rs) of P-620A to a NOT block, and the NOT block to the run input of the new pump."],
  why: "One pump without a spare is a single point of failure: one fault stops the process. Important pumps are therefore installed twice, and one of them can do the whole job.",
  trade: "A spare that always runs loses no second, but uses power and wears out together with the first. A spare that waits must start when needed, so it has to be tested regularly.",
  ask: ["What stops the water from flowing back through the pump that stands still?", "A check valve after each pump. In LoopLab a stopped pump blocks its line, so the check valve is already included. In a real plant you must install it."],
  solve(f) { const k = T(f, "TK-620"), a = T(f, "P-620A"), v = T(f, "LV-620"), t = addUnit(f, "splitter", 290, 350, {}, "TE-620"), b = addUnit(f, "pump", 400, 450, { head: 3, Fr: 20 }, "P-620B"), m = addUnit(f, "mixer", 510, 350, {}, "MX-620"), n = addUnit(f, "logic", 470, 520, { fn: "NOT" }, "UZ-620"); n.flip = true; cut(f, k, a); cut(f, a, v); addStream(f, k, "out1", t, "in"); addStream(f, t, "out1", a, "in"); addStream(f, t, "out2", b, "in"); addStream(f, a, "out", m, "in1"); addStream(f, b, "out", m, "in2"); addStream(f, m, "out", v, "in"); wire(f, a, "rs", n, "a"); wire(f, n, "out", b, "run") } },

 { id: "a-minflow", n: 17, stage: 4, equip: true, title: "Keep a minimum flow through a pump", topic: "Recycle line",
  goal: "P-630 must always pump at least 2 L/s, also when the customer takes almost nothing.",
  given: "P-630 pumps from TK-630 to the customer. Below 2 L/s the liquid in a centrifugal pump gets hot, and the pump can be damaged.",
  task: "Build a recycle line from the pump discharge back to TK-630. Do not stop the pump.",
  test: "The customer closes HV-630 almost completely for 10 minutes. Then the demand returns.",
  want: ["P-630 always pumps at least 2 L/s", "Customer gets at least 4.5 L/s in the first 4 minutes", "Customer gets at least 4.5 L/s at the end", null],
  plant(f) { const s = addUnit(f, "feed", 60, 100, { mode: "P", P: 3 }, "Supply"), l = addUnit(f, "valve", 160, 100, { Gmax: 6, open: 50 }, "LV-630"), k = addUnit(f, "tank", 300, 220, { area: 1, height: 2, L0: 50 }, "TK-630"), u = addUnit(f, "pump", 430, 360, { head: 3, Fr: 20 }, "P-630"), h = addUnit(f, "valve", 640, 360, { Gmax: 8, open: 45, st: "hand" }, "HV-630"), p = addUnit(f, "product", 780, 360, {}, "Customer"); pipe(f, s, l, [k, "in1", "out1"], u, h, p); const t = tx(f, 180, 250, "LT-630", "L", k, 0, 100), c = pid(f, 250, 40, "LIC-630", { sp: 50, kc: 5, ti: 200, action: "reverse", op: 50 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", l, "op") },
  lock: ["HV-630", "Customer"], limit: 25 * M, rules: [at("e1", "The customer closes", 5, set("HV-630", "open", 4, 60)), at("e2", "The demand returns", 15, set("HV-630", "open", 45, 60))],
  objectives: [req("P-630", "F", "range", { lo: 2, need: 100 }), req("Customer", "F", "range", { lo: 4.5, need: 100, to: 4 * M }), req("Customer", "F", "end", { lo: 4.5 }), SAFE],
  say: ["The pump flow was too low. The recycle line must open before the flow falls to 2 L/s.", "The customer got too little in normal operation. Too much goes through the recycle line.", "The customer got too little at the end. The recycle valve must close again.", "TK-630 overflowed. Check LIC-630 and the new pipes."],
  hints: ["What the customer does not take must go somewhere else. Where can it go without being lost?", "Put a Tee after P-630. Pipe its second outlet through a valve to a free inlet of TK-630.", "Measure the flow between P-630 and the Tee. FT to a PID, reverse action, SP 3 L/s, Kc 0.4, Ti 4 s, OP to the recycle valve."],
  why: "A pump at almost no flow turns its power into heat. The recycle line keeps the liquid moving. The flow must be measured before the Tee, because the pump needs the flow, not the customer.",
  trade: "A valve that is always a little open is simple and cannot fail, but the pump then moves extra liquid all day. A controlled valve saves that power, but needs a transmitter and a controller that work.",
  ask: ["Why does the recycle go back to the tank and not to the pump inlet?", "In a short loop the same liquid comes back and gets hotter each time. The tank is large and takes up the heat."],
  solve(f) { const k = T(f, "TK-630"), u = T(f, "P-630"), h = T(f, "HV-630"), t = addUnit(f, "splitter", 550, 360, {}, "TE-630"), v = addUnit(f, "valve", 470, 170, { Gmax: 6, open: 0 }, "FV-631"); v.flip = true; cut(f, u, h); const q = addStream(f, u, "out", t, "in"); addStream(f, t, "out1", h, "in"); addStream(f, t, "out2", v, "in"); addStream(f, v, "out", k, "in4"); const x = tx(f, 490, 440, "FT-631", "F", q, 0, 10), c = pid(f, 620, 170, "FIC-631", { sp: 3, kc: 0.4, ti: 4, action: "reverse", op: 0 }); c.flip = true; wire(f, x, "out", c, "pv"); wire(f, c, "op", v, "op") } },

 { id: "a-strainer", n: 18, stage: 4, equip: true, title: "The strainer blocks", topic: "Second strainer",
  goal: "Keep at least 4 L/s to the spray nozzles while strainer FL-640 is blocked.",
  given: "FL-640 keeps dirt out of the nozzles. When it is full of dirt, the flow falls and the line must be stopped for cleaning.",
  task: "Install a second strainer so that the nozzles keep running. All water must still pass a strainer.",
  test: "FL-640 blocks quickly after 6 minutes.",
  want: ["Nozzles always get at least 4 L/s", "FL-640 passes at least 2 L/s in the first 5 minutes", null],
  plant(f) { const s = addUnit(f, "feed", 60, 120, { mode: "F", F: 6 }, "Water"), k = addUnit(f, "tank", 200, 220, { area: 1, height: 2, L0: 60 }, "TK-640"), o = addUnit(f, "product", 420, 120, { dest: "Drain" }, "Overflow line"), w = addUnit(f, "valve", 330, 200, { Gmax: 30, open: 5 }, "LV-641"), u = addUnit(f, "pump", 310, 350, { head: 3, Fr: 20 }, "P-640"), x = addUnit(f, "filter", 480, 350, { G: 40, foul: 1 }, "FL-640"), h = addUnit(f, "valve", 650, 350, { Gmax: 8, open: 42, st: "hand" }, "HV-640"), p = addUnit(f, "product", 790, 350, {}, "Nozzles"); pipe(f, s, [k, "in1", "out1"], u, x, h, p); addStream(f, k, "out2", w, "in"); addStream(f, w, "out", o, "in"); const t = tx(f, 80, 240, "LT-640", "L", k, 0, 100), c = pid(f, 260, 60, "LIC-640", { sp: 60, kc: 4, ti: 200, action: "direct", op: 5 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", w, "op") },
  lock: ["HV-640", "Nozzles", "LV-641", "LIC-640", "Overflow line"], keep: ["LT-640"], limit: 25 * M, rules: [at("e1", "FL-640 blocks", 6, fault("FL-640", "block", { x: 400 }))],
  objectives: [req("Nozzles", "F", "range", { lo: 4, need: 100 }), req("FL-640", "F", "range", { lo: 2, need: 100, to: 5 * M }), SAFE],
  say: ["The nozzles got too little. The second strainer must be beside FL-640, not behind it.", "The water went around FL-640. An open pipe beside a strainer takes all the flow, and the dirt with it.", "TK-640 overflowed."],
  hints: ["A blocked strainer is a closed valve. The water needs a second way, and that way needs a strainer too.", "Put a Tee before FL-640 and a Mixer after it. The second strainer goes between them.", "Two open strainers share the flow. Or add a valve before the second one and open it when the flow falls."],
  why: "A single strainer must be cleaned, and then the line stands still. With two strainers side by side, one works while the other is cleaned. Such a pair is sold as one unit: a duplex strainer.",
  trade: "With both strainers open the pressure drop is lowest, but both collect dirt at the same time. With one on standby you always have a clean one, but somebody or something must switch over.",
  ask: ["How do you see in time that a strainer is getting full?", "Measure the pressure before and after it. The difference rises with the dirt. An alarm on it tells you to clean before the flow falls."],
  solve(f) { const u = T(f, "P-640"), x = T(f, "FL-640"), h = T(f, "HV-640"), t = addUnit(f, "splitter", 400, 350, {}, "TE-640"), y = addUnit(f, "filter", 480, 440, { G: 40, foul: 1 }, "FL-641"), m = addUnit(f, "mixer", 560, 350, {}, "MX-640"); cut(f, u, x); cut(f, x, h); addStream(f, u, "out", t, "in"); addStream(f, t, "out1", x, "in"); addStream(f, t, "out2", y, "in"); addStream(f, x, "out", m, "in1"); addStream(f, y, "out", m, "in2"); addStream(f, m, "out", h, "in") } },

 { id: "a-passing", n: 19, stage: 4, equip: true, title: "The valve does not close tight", topic: "Separate shut-off valve",
  goal: "Never let TK-650 go above 95 %, even when LV-650 leaks.",
  given: "LIC-650 fills TK-650 through LV-650. Trip LSHH-651 closes the same valve at 85 %. If LV-650 leaks, both the controller and the trip are useless.",
  task: "Install a separate shut-off valve in the filling line and let the trip close it.",
  test: "LV-650 starts to leak. Then the outlet closes almost completely.",
  want: ["TK-650 level never goes above 95 %", "TK-650 level stays between 45 and 55 % in the first 5 minutes", "Outlet flow is at least 4 L/s in the first 5 minutes", null],
  plant(f) { const s = addUnit(f, "feed", 70, 160, { mode: "P", P: 3 }, "Supply"), v = addUnit(f, "valve", 330, 160, { Gmax: 6, open: 48 }, "LV-650"), k = addUnit(f, "tank", 480, 260, { area: 0.6, height: 2, L0: 50 }, "TK-650"), h = addUnit(f, "valve", 610, 390, { Gmax: 32, open: 50, st: "hand" }, "HV-650"), p = addUnit(f, "product", 760, 390, {}, "Loading"); pipe(f, s, v, [k, "in1", "out1"], h, p); const t = tx(f, 600, 200, "LT-650", "L", k, 0, 100), c = pid(f, 430, 50, "LIC-650", { sp: 50, kc: 5, ti: 200, action: "reverse", op: 48 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", v, "op"); const u = tx(f, 360, 300, "LT-651", "L", k, 0, 100), i = addUnit(f, "trip", 240, 300, { dir: ">", lim: 85, latch: true }, "LSHH-651"); u.flip = i.flip = true; wire(f, u, "out", i, "in"); wire(f, i, "out", v, "ts") },
  lock: ["HV-650", "Loading"], limit: 30 * M, rules: [at("e1", "LV-650 starts to leak", 6, fault("LV-650", "leak", { leak: 25 })), at("e2", "Loading nearly stops", 8, set("HV-650", "open", 2))],
  objectives: [req("TK-650", "L", "range", { hi: 95, need: 100 }), req("TK-650", "L", "range", { lo: 45, hi: 55, need: 100, to: 5 * M }), req("Loading", "F", "range", { lo: 4, need: 100, to: 5 * M }), SAFE],
  say: ["The level went too high. The trip must close a second valve, not only LV-650.", "The level was disturbed in normal operation. The new valve must be fully open then.", "The outlet flow was too low in normal operation. The new valve must be fully open and large enough.", "TK-650 overflowed. Liquid still came in through LV-650."],
  hints: ["LV-650 is told to close and does close. But liquid still gets through. What else can stop it?", "Put an On/off valve in the line between the supply and LV-650.", "Open the new valve to 100 %. Wire the output of LSHH-651 to its trip input."],
  why: "A control valve works all day and its seat wears. It is made to control, not to close tight. Protection needs its own valve, which normally stands open and only has to close once.",
  trade: "A separate valve costs money and adds a little pressure drop. It can also close by mistake and stop production. But then a fault in LV-650 can no longer flood the tank.",
  ask: ["The shut-off valve stands open for years. How do you know that it will close?", "Test it. Plants move such valves at fixed intervals, partly or fully, and record the result."],
  solve(f) { const s = T(f, "Supply"), v = T(f, "LV-650"), x = addUnit(f, "valve", 200, 160, { Gmax: 30, open: 100, st: "xv" }, "XV-651"); cut(f, s, v); addStream(f, s, "out", x, "in"); addStream(f, x, "out", v, "in"); wire(f, T(f, "LSHH-651"), "out", x, "ts") } },

 { id: "a-furnace", n: 20, stage: 4, equip: true, title: "No flow to the furnace", topic: "Spare pump and fuel trip",
  goal: "Never let the tubes of H-660 get hotter than 450 °C.",
  given: "P-660A pumps oil through furnace H-660, and TIC-660 holds the outlet at 340 °C. Without flow the burner keeps heating the oil that stands in the tubes.",
  task: "Install a spare pump that starts by itself. Also cut the fuel when there is no flow at all.",
  test: "P-660A trips after 6 minutes. After 20 minutes the oil supply is cut off, for both pumps.",
  want: ["Oil in the tubes of H-660 never gets hotter than 450 °C", "Flow is back above 4 L/s within 25 s after the pump trip", "Product is hot again: 330 to 350 °C from minute 15 to 19"],
  plant(f) { const s = addUnit(f, "feed", 60, 300, { mode: "P", P: 1, T: 200, cp: 2.1 }, "Oil"), x = addUnit(f, "valve", 160, 300, { Gmax: 40, open: 100, st: "xv" }, "XV-660"), a = addUnit(f, "pump", 330, 300, { head: 4, Fr: 25 }, "P-660A"), h = addUnit(f, "valve", 510, 300, { Gmax: 6, open: 42, st: "hand" }, "HV-660"), u = addUnit(f, "furnace", 650, 282, { Qmax: 3000, q: 50 }, "H-660"), p = addUnit(f, "product", 840, 270, {}, "Hot oil"); pipe(f, s, x, a, h, u); const q = addStream(f, u, "out", p, "in"); const t = tx(f, 750, 190, "TT-660", "T", q, 0, 500), c = pid(f, 700, 410, "TIC-660", { sp: 340, kc: 1, ti: 120, action: "reverse", op: 50 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", u, "q") },
  lock: ["Oil", "XV-660", "HV-660"], limit: 30 * M, rules: [at("e1", "P-660A trips", 6, fault("P-660A", "ptrip")), at("e2", "The oil supply is cut off", 20, set("XV-660", "open", 0))],
  objectives: [req("H-660", "Th", "range", { hi: 450, need: 100 }), req("Hot oil", "F", "recover", { lo: 4, within: 25, to: 19 * M }), req("Hot oil", "T", "range", { lo: 330, hi: 350, need: 100, from: 15 * M, to: 19 * M })],
  say: ["The tubes got too hot. With no flow the fuel must be cut, whatever the pumps do.", "The flow came back too late. The spare pump must start by itself when P-660A stops.", "The product was not at 340 °C. The fuel trip may have stopped the burner although the spare pump had taken over."],
  hints: ["There are two failures. A spare pump helps against the first one only. What helps against the second?", "Spare pump: Tee, pump and Mixer beside P-660A, started by a NOT block. Fuel: an Interlock block on low flow, wired to the trip input of H-660.", "Interlock: flow below 2 L/s, latched. During the pump change the flow also dips. If the limit is too high, the burner stops then as well."],
  why: "A spare pump protects production. The fuel trip protects the furnace. The spare does not help when both pumps lose their supply: that is a common cause. So the last protection must look at the flow itself.",
  trade: "A high limit cuts the fuel early and keeps the tubes cooler, but the burner may then stop during a pump change. A low limit or a delay avoids that, and costs temperature.",
  ask: ["Why is a fuel trip latched?", "The burner must not light again by itself when the flow returns. Somebody first checks the furnace and purges it with air."],
  solve(f) { const x = T(f, "XV-660"), a = T(f, "P-660A"), h = T(f, "HV-660"), t = addUnit(f, "splitter", 240, 300, {}, "TE-660"), b = addUnit(f, "pump", 330, 400, { head: 4, Fr: 25 }, "P-660B"), m = addUnit(f, "mixer", 420, 300, {}, "MX-660"), n = addUnit(f, "logic", 400, 470, { fn: "NOT" }, "UZ-660"); n.flip = true; cut(f, x, a); cut(f, a, h); addStream(f, x, "out", t, "in"); addStream(f, t, "out1", a, "in"); addStream(f, t, "out2", b, "in"); addStream(f, a, "out", m, "in1"); addStream(f, b, "out", m, "in2"); const q = addStream(f, m, "out", h, "in"); wire(f, a, "rs", n, "a"); wire(f, n, "out", b, "run");
   const l = tx(f, 460, 190, "FT-660", "F", q, 0, 10), i = addUnit(f, "trip", 560, 190, { dir: "<", lim: 2, role: "ilk", latch: true }, "FSLL-660"); wire(f, l, "out", i, "in"); wire(f, i, "out", T(f, "H-660"), "ts") } },

 { id: "a-conc", n: 21, stage: 5, title: "Hold the concentration of a mixed product", topic: "Concentration feedback",
  goal: "Keep the salt concentration in TK-700 at 0.5 mol/L.",
  given: "Salt solution flows into TK-700. Water through FV-701 dilutes it. LIC-702 holds the level. Nothing holds the concentration yet.",
  task: "Build a loop that holds the concentration with the water valve FV-701.",
  test: "The salt solution gets weaker, then its flow rises.",
  want: ["Concentration stays between 0.44 and 0.56 mol/L", "Concentration ends between 0.49 and 0.51 mol/L", null],
  plant(f) { const s = addUnit(f, "feed", 70, 110, fluid("salts", { mode: "F", F: 1 }), "Salt solution"), w = addUnit(f, "feed", 70, 270, fluid("water", { P: 3 }), "Water"), v = addUnit(f, "valve", 210, 270, { Gmax: 1.5, open: 39 }, "FV-701"), k = addUnit(f, "tank", 400, 220, { style: "reactor", heater: false, area: 0.4, height: 1.5, L0: 50, comp0: "nacl:0.5" }, "TK-700"), l = addUnit(f, "valve", 560, 370, { Gmax: 30, open: 25 }, "LV-702"), p = addUnit(f, "product", 720, 370, {}, "Product"); pipe(f, s, [k, "in1", "out1"], l, p); pipe(f, w, v, [k, "in3"]); const t = tx(f, 530, 250, "LT-702", "L", k, 0, 100), c = pid(f, 650, 270, "LIC-702", { sp: 50, kc: 4, ti: 100, action: "direct", op: 25 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", l, "op") },
  lock: ["Salt solution", "Product"], limit: 35 * M, rules: [at("e1", "The salt solution gets weaker", 10, set("Salt solution", "str", 80, 120)), at("e2", "More salt solution", 20, set("Salt solution", "F", 1.3, 60))],
  objectives: [req("TK-700", "c_nacl", "range", { lo: 0.44, hi: 0.56, need: 100, from: 5 * M }), req("TK-700", "c_nacl", "end", { lo: 0.49, hi: 0.51 }), SAFE],
  say: ["The concentration moved too far. Check the controller action first, then raise Kc.", "The concentration did not end at 0.5 mol/L. Check the set point, AUTO and integral action.", "TK-700 overflowed. LIC-702 must stay in automatic."],
  hints: ["The strength of the salt solution changes. So the right flows alone are not enough. What must be measured?", "Put an analyser (Conc.) for salt on TK-700. Wire it to PV of a PID, and OP of the PID to FV-701.", "More water makes it weaker. So a high concentration must open FV-701: direct action. Range 0 to 1 mol/L, SP 0.5, Kc 4, Ti 100 s."],
  why: "Flow meters only see litres. They do not see that a litre holds less salt than before. The analyser measures what you want to keep, so the loop corrects every cause, also one that nobody thought of.",
  trade: "A ratio of the two flows reacts at once when the flow changes, but it is blind to the strength. The analyser sees both, but later. Plants that need a tight product use the two together.",
  ask: ["An analyser needs cleaning and calibration. What do you do while it is out of service?", "Put the loop in manual or in ratio control, take samples by hand, and correct with the laboratory value."],
  solve(f) { const t = addUnit(f, "tx", 530, 120, { k: "AT", v: "c_nacl", tg: T(f, "TK-700").id, lo: 0, hi: 1 }, "AT-701"), c = pid(f, 300, 60, "AIC-701", { sp: 0.5, kc: 4, ti: 100, action: "direct", op: 39 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, "FV-701"), "op") } },

 { id: "a-rtemp", n: 22, stage: 5, title: "Control the temperature of a reactor", topic: "Reactor cooling",
  goal: "Keep the temperature of R-710 at 50 °C.",
  given: "Thiosulfate and peroxide react in R-710 and make about 160 kW of heat. Cooling water flows through the jacket. TV-714 sets its flow, by hand only.",
  task: "Build a temperature loop on R-710 that moves the cooling water valve TV-714.",
  test: "The cooling water gets warmer. Then both feeds rise by a quarter.",
  want: ["Temperature stays between 46 and 54 °C", "Temperature ends between 49 and 51 °C", null],
  plant(f) { reactor(f, { UA: 8 }) },
  lock: ["Thiosulfate", "Peroxide", "Cooling water", "Product", "Water return"], limit: 60 * M, rules: [at("e1", "Cooling water gets warmer", 15, set("Cooling water", "T", 21, 300)), at("e2", "More feed", 35, set("Thiosulfate", "F", 0.375, 120), set("Peroxide", "F", 0.375, 120))],
  objectives: [req("R-710", "T", "range", { lo: 46, hi: 54, need: 100, from: 10 * M }), req("R-710", "T", "end", { lo: 49, hi: 51 }), SAFE],
  say: ["The temperature moved too far. Check the controller action first, then raise Kc.", "The temperature did not end at 50 °C. Use integral action, or make Ti shorter.", "R-710 overflowed. LIC-713 must stay in automatic."],
  hints: ["The reaction makes the heat. Only the cooling water can take more or less of it away.", "Put a temperature transmitter (TT) on R-710. Wire it to PV of a PID, and OP of the PID to TV-714.", "A hot reactor needs more water: direct action. Range 0 to 100 °C, SP 50 °C, Kc 8, Ti 300 s."],
  why: "A reactor that makes heat helps every disturbance along: hotter means faster, faster means hotter. The loop must take the heat away faster than the reaction can add to it. A slow loop is therefore more dangerous here than at a tank that only heats water.",
  trade: "A high Kc holds the temperature closer, but TV-714 then moves with every bit of noise. And when the valve is fully open, no tuning helps any more. Leave room in the valve for a bad day.",
  ask: ["Why is the cooling water valve often fail open?", "Without air or power the valve then opens. The reactor gets too cold, not too hot, and that is the safer side."],
  solve(f) { const t = tx(f, 640, 160, "TT-714", "T", T(f, "R-710"), 0, 100), c = pid(f, 390, 420, "TIC-714", { sp: 50, kc: 8, ti: 300, action: "direct", op: 43 }); c.flip = true; wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, "TV-714"), "op") } },

 { id: "a-rratio", n: 23, stage: 5, title: "Feed two reactants in the correct ratio", topic: "Feed ratio",
  goal: "Give R-710 as much peroxide as the thiosulfate needs, and not much more.",
  given: "1 mol thiosulfate needs 2 mol peroxide. The solutions hold 1 and 2 mol/L, so the two flows must be equal. The thiosulfate flow changes; FV-712 sets the peroxide by hand only.",
  task: "Make the peroxide follow the thiosulfate with FV-712.",
  test: "The thiosulfate flow rises, then falls. Then the peroxide pressure drops.",
  want: ["Thiosulfate in R-710 stays below 0.06 mol/L", "Peroxide in R-710 stays below 0.12 mol/L", null],
  plant(f) { reactor(f, { tic: true, ratio: true }) },
  lock: ["Thiosulfate", "Cooling water", "Product", "Water return"], limit: 70 * M, rules: [at("e1", "More thiosulfate", 15, set("Thiosulfate", "F", 0.38, 60)), at("e2", "Less thiosulfate", 35, set("Thiosulfate", "F", 0.22, 60)), at("e3", "Peroxide pressure drops", 50, set("Peroxide", "P", 2, 30))],
  objectives: [req("R-710", "c_s2o3", "range", { hi: 0.06, need: 100, from: 10 * M }), req("R-710", "c_h2o2", "range", { hi: 0.12, need: 100, from: 10 * M }), SAFE],
  say: ["Too much thiosulfate was left. The peroxide was short: it must rise together with the thiosulfate.", "Too much peroxide was left. It must also fall together with the thiosulfate.", "R-710 overflowed. LIC-713 must stay in automatic."],
  hints: ["What is in excess cannot react and leaves with the product. Which flow must follow which?", "Measure both flows. A Ratio block makes the set point of the peroxide flow controller from the thiosulfate flow.", "Ratio 1. Peroxide PID: FT on PV, Ratio block on SP, mode CAS, reverse action, Kc 0.3, Ti 3 s, range 0 to 1 L/s, OP to FV-712."],
  why: "Two reactants only use each other up in the ratio of the reaction equation. The one that is short decides how much product you get. The other one is paid for and then thrown away, or it must be separated later.",
  trade: "A small excess of the cheap reactant uses up the expensive one better. But the excess stays in the product. Here both have a limit, so the ratio must be near 1.",
  ask: ["The ratio counts litres. What happens when a tank is filled with a weaker solution?", "The litres are right and the moles are wrong. Measure the product and let that analyser correct the ratio slowly."],
  solve(f) { const a = tx(f, 180, 50, "FT-711", "F", between(f, "Thiosulfate", "R-710"), 0, 1), b = tx(f, 170, 380, "FT-712", "F", between(f, "Peroxide", "FV-712"), 0, 1), r = addUnit(f, "ratio", 170, 215, { R: 1 }, "FFY-712"), c = pid(f, 280, 215, "FIC-712", { sp: 0.3, kc: 0.3, ti: 3, action: "reverse", mode: "CAS", op: 43 }); wire(f, a, "out", r, "in"); wire(f, r, "out", c, "sp"); wire(f, b, "out", c, "pv"); wire(f, c, "op", T(f, "FV-712"), "op") } },

 { id: "a-rcool", n: 24, stage: 5, title: "Protect the reactor when the cooling water fails", topic: "Reactor trip",
  goal: "Never let R-710 get hotter than 62 °C.",
  given: "TIC-714 holds R-710 at 50 °C with cooling water. If the water fails, TIC-714 opens the valve fully, but no water comes. The reaction goes on and the reactor gets hotter.",
  task: "Build a protection that stops both feeds in time. It must not stop them in normal operation.",
  test: "The feeds rise for some minutes. Later the cooling water fails completely.",
  want: ["R-710 never gets hotter than 62 °C", "Product flow is at least 0.5 L/s from minute 5 to 29", null],
  plant(f) { reactor(f, { tic: true, valves: true }) },
  lock: ["Thiosulfate", "Peroxide", "Cooling water", "Product", "Water return"], limit: 60 * M, rules: [at("e1", "More feed", 10, set("Thiosulfate", "P", 4, 60), set("Peroxide", "P", 4, 60)), at("e2", "Normal feed", 20, set("Thiosulfate", "P", 3, 60), set("Peroxide", "P", 3, 60)), at("e3", "Cooling water fails", 30, fault("Cooling water", "supply"))],
  objectives: [req("R-710", "T", "range", { hi: 62, need: 100 }), req("Product", "F", "range", { lo: 0.5, need: 100, from: 5 * M, to: 29 * M }), SAFE],
  say: ["The reactor got too hot. Stop the feeds earlier: the contents react on after the feeds are closed.", "The product flow was too low in normal operation. The protection stopped the feeds too early.", "R-710 overflowed. Both feeds must close, and LIC-713 must stay in automatic."],
  hints: ["TIC-714 can do no more than open its valve. What else decides how much heat the reaction makes?", "Add an Interlock or a Trip block. Wire its output to the trip inputs of FV-711 and FV-712.", "It can look at the temperature: above 57 °C. Or at the water flow in the jacket: below 0.3 L/s. Use a transmitter of its own, and latch it."],
  why: "Control holds the normal state. Protection acts when control can do no more. After the feeds close, the rest in the reactor still reacts and the temperature rises a little more. The limit needs room for that.",
  trade: "A trip on the water flow acts first, before the reactor gets hot. But it sees only this one cause. A trip on the temperature acts later and covers every cause. Important reactors have both.",
  ask: ["Why should the trip not use the transmitter of TIC-714?", "If that transmitter sticks at 50 °C, the controller and the trip are both blind at the same time."],
  solve(f) { const t = tx(f, 640, 60, "TT-716", "T", T(f, "R-710"), 0, 100), i = addUnit(f, "trip", 480, 60, { dir: ">", lim: 57, latch: true }, "TSHH-716"); i.flip = true; wire(f, t, "out", i, "in"); wire(f, i, "out", T(f, "FV-711"), "ts"); wire(f, i, "out", T(f, "FV-712"), "ts") } }
];
/* Removes the pipe between two units. */
function cut(f, a, b) { f.streams = f.streams.filter(s => !(s.a[0] === a.id && s.b[0] === b.id)) }

/* shared plants */
function gas(f) {
 const s = addUnit(f, "feed", 80, 175, { mode: "F", F: 10, chem: "air", cp: 1.01 }, "Compressor"), d = addUnit(f, "drum", 330, 200, { C: 50, P0: 4.14, mawp: 6.6 }, "V-200"), v = addUnit(f, "valve", 590, 175, { Gmax: 6, open: 50 }, "PV-200"), p = addUnit(f, "product", 740, 175, { P: 0 }, "Users"), r = addUnit(f, "psv", 470, 300, { set: 6, Gmax: 20 }, "PSV-200"), x = addUnit(f, "product", 640, 300, { P: 0, dest: "Flare" }, "Flare");
 pipe(f, s, [d, "in1", "out1"], v, p); addStream(f, d, "out2", r, "in"); addStream(f, r, "out", x, "in")
}
/* thiosulfate + peroxide in a jacketed reactor, level loop included. tic: with temperature loop; ratio: the peroxide comes through a valve; valves: both feeds do */
function reactor(f, o = {}) {
 const va = o.valves, vb = o.valves || o.ratio, a = addUnit(f, "feed", 70, 130, fluid("thios", va ? { P: 3 } : { mode: "F", F: 0.3 }), "Thiosulfate"), b = addUnit(f, "feed", 70, 300, fluid("h2o2s", vb ? { P: 3 } : { mode: "F", F: 0.3 }), "Peroxide"), w = addUnit(f, "feed", 70, 480, fluid("coolw", { T: 15, P: 3 }), "Cooling water");
 const r = addUnit(f, "cstr", 520, 300, { rx: "thio", T0: 50, L0: 67, UA: o.UA || 5 }, "R-710"), l = addUnit(f, "valve", 680, 440, { Gmax: 6, open: 40 }, "LV-713"), p = addUnit(f, "product", 880, 440, {}, "Product"), v = addUnit(f, "valve", 270, 480, { Gmax: o.UA ? 1.5 : 3, open: 43 }, "TV-714"), q = addUnit(f, "product", 880, 270, { dest: "header" }, "Water return");
 if (va) pipe(f, a, addUnit(f, "valve", 270, 130, { Gmax: 0.4, open: 43 }, "FV-711"), [r, "in1"]); else pipe(f, a, [r, "in1"]);
 if (vb) pipe(f, b, addUnit(f, "valve", 270, 300, { Gmax: 0.4, open: 43 }, "FV-712"), [r, "in3"]); else pipe(f, b, [r, "in3"]);
 addStream(f, r, "out1", l, "in"); pipe(f, l, p); pipe(f, w, v, [r, "jin"]); addStream(f, r, "jout", q, "in");
 const t = tx(f, 640, 350, "LT-713", "L", r, 0, 100), c = pid(f, 760, 350, "LIC-713", { sp: 67, kc: 4, ti: 300, action: "direct", op: 40 }); wire(f, t, "out", c, "pv"); wire(f, c, "op", l, "op");
 if (o.tic) { const x = tx(f, 640, 160, "TT-714", "T", r, 0, 100), y = pid(f, 390, 420, "TIC-714", { sp: 50, kc: 8, ti: 300, action: "direct", op: 43 }); y.flip = true; wire(f, x, "out", y, "pv"); wire(f, y, "op", v, "op") }
}
function blend(f, a, b, P) {
 const s = addUnit(f, "feed", 80, 130, { mode: "F", F: 6, x: 0 }, a), c = addUnit(f, "feed", 80, 330, { mode: "P", P, x: 1 }, b), v = addUnit(f, "valve", 290, 330, { Gmax: 4, open: 37 }, "FV-402"), m = addUnit(f, "mixer", 470, 230, {}, "MX-401"), p = addUnit(f, "product", 700, 230, {}, "Blend");
 pipe(f, s, [m, "in1"]); pipe(f, c, v, [m, "in2"]); pipe(f, m, p)
}
function ratio(f, R) {
 const w = f.units.filter(u => u.type === "feed"), a = tx(f, 220, 60, "FT-401", "F", between(f, w[0].tag, "MX-401"), 0, 10), b = tx(f, 180, 260, "FT-402", "F", between(f, w[1].tag, "FV-402"), 0, 10), r = addUnit(f, "ratio", 340, 130, { R }, "FFY-401"), c = pid(f, 290, 240, "FIC-402", { sp: 3, kc: 0.4, ti: 2, action: "reverse", mode: "CAS", op: 37 });
 wire(f, a, "out", r, "in"); wire(f, r, "out", c, "sp"); wire(f, b, "out", c, "pv"); wire(f, c, "op", T(f, "FV-402"), "op")
}
function level(f, tank, valve, x, y) { const t = tx(f, x, y, "LT-510", "L", T(f, tank), 0, 100), c = pid(f, x + 60, y + 70, "LIC-510", { sp: 50, kc: 6, ti: 200, action: "direct", op: T(f, valve).p.open }); wire(f, t, "out", c, "pv"); wire(f, c, "op", T(f, valve), "op") }

/** The plant as given out, or with the model solution. */
export function assignmentSheet(d, solved) { const f = newSheet(d.title); f.model = { hyd: "sqrt", pH: "smooth", dyn: true }; d.plant(f); if (solved) d.solve(f); return f }
/** Process equipment stays as designed (it may be operated); instruments, controllers and signals are the student's. */
function policy(d) { const lock = d.lock || [], keep = assignmentSheet(d).units.filter(u => !SIGNAL.has(u.type) && !lock.includes(u.tag)).map(u => u.tag); return { ops: OPS, add: d.equip ? ["inst", "ctl", "aux"] : ["inst", "ctl"], maint: false, lock, see: true, edit: true, ...(d.equip ? { pipes: true } : {}), keep: [...keep, ...(d.keep || [])] } }
const SIGNAL = new Set(["tx", "pid", "hic", "sum", "gain", "ratio", "split", "diff", "sel", "ll", "trip", "esd", "logic", "dead", "rlim", "wave", "onoff"]);
/** The parts of the text, in the order in which they are read. */
export const PARTS = [["goal", "Goal"], ["given", "Given"], ["task", "Your task"], ["test", "In the test"]];
export const briefOf = d => PARTS.map(([k, l]) => `${l}: ${d[k]}`).join("\n\n");
const made = new Map();
/** The assignment as a format 3 package. */
export function packageOf(d) {
 if (!made.has(d.id)) made.set(d.id, finalize({ v: V3, id: `BUILTIN-${d.id}`, judge: "design", title: d.title, brief: briefOf(d), base: "own", sheet: JSON.parse(ser(assignmentSheet(d))), seed: 1, limit: d.limit, clock: 0, marks: false, showScore: true, rules: d.rules, objectives: d.objectives.map((o, i) => d.want[i] ? { ...o, n: d.want[i] } : o), allow: policy(d), evidence: ["op", "des", "line"], watch: [] }));
 return made.get(d.id)
}
export const assignmentById = id => ASSIGNMENTS.find(d => d.id === id);
