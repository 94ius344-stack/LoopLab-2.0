/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Learn lessons: guided steps on the base processes. Each step has a check on the live process;
   `acts` are the buttons the lesson offers (disturbances, switches). `found(mem)` gives what was measured on the way,
   `leads` the assignments that use the method. `solve` is the scripted walkthrough used by the tests. */
import { byTag, vmax, alarmSystem, setFault, repair } from "../engine.js";
import { reactionOf, quality } from "../core/reactions.js";

const U = (fs, t) => byTag(fs, t);
const lvl = (fs, t) => { const u = U(fs, t); return u.s.V / vmax(u) * 100 };
const tv = (fs, t) => U(fs, t).s.tv;
const setP = (fs, tag, k, v) => { U(fs, tag).p[k] = v };
const once = (task, k, f) => { if (!task.mem["s_" + k]) { task.mem["s_" + k] = true; f() } };
/* the alarm system of the sheet, brought up to this moment */
const alarmsOf = fs => { const A = alarmSystem(fs); A.tick(fs); return A };
const at = (task, i) => task.cur === i;
const fill = (fs, tag, pct) => { const u = U(fs, tag); u.s.V = vmax(u) * pct / 100 };
/* lesson 10: outlet change in the first 30 s after the inlet step, and how far the level moved in 3 min */
function rise(fs, c, k, ok) {
 const on = ok && U(fs, "LIC-101").p.mode === "AUTO" && U(fs, "Inlet").p.F >= 7.4, F = U(fs, "LV-101").s.F, m = c.mem;
 if (!on) { m[k] = null; return c.hold(false, 180) }
 if (!m[k]) m[k] = { t: c.el, F0: F, L0: lvl(fs, "TK-101"), f: 0, l: 0 };
 if (c.el - m[k].t <= 30) m[k].f = Math.abs(F - m[k].F0); m[k].l = Math.max(m[k].l, Math.abs(lvl(fs, "TK-101") - m[k].L0)); return c.hold(true, 180)
}
/* lesson 13: how far the controller output moves in 1 min; the first 10 s are left out */
function travel(fs, c, k, ok) {
 const m = c.mem, op = U(fs, "AIC-201").p.op; if (!ok || U(fs, "AIC-201").p.mode !== "AUTO") { m[k] = null; return c.hold(false, 70) }
 if (!m[k]) m[k] = { t: c.el, op, sum: 0 }; if (c.el - m[k].t > 10) m[k].sum += Math.abs(op - m[k].op); m[k].op = op; return c.hold(true, 70)
}

/* lessons 16 to 19: conversion, yield and selectivity of the liquid in a reactor, % */
const qual = (fs, t) => { const u = U(fs, t); return quality(reactionOf(u), u.s.cq || {}) };
/* true once x has stayed within tol for secs; used where the step asks to wait until a value is steady */
const steady = (c, k, x, tol, ok, secs) => { const m = c.mem; if (!ok || m[k] === undefined || Math.abs(x - m[k]) > tol) { m[k] = x; return c.hold(false, secs) } return c.hold(true, secs) };

export const LESSONS = [
{ id: "l-man-auto", kind: "lesson", n: 1, base: "level", title: "Manual and automatic", leads: ["a-level"],
 brief: "A controller in MAN leaves the valve where you put it; in AUTO it moves the valve to hold the set point. Hold the level by hand first, then hand it to the controller.",
 acts: [{ l: "Inlet 7.5 L/s", f: fs => setP(fs, "Inlet", "F", 7.5) }],
 steps: [
  { text: "Put LIC-101 in MAN", check: fs => U(fs, "LIC-101").p.mode === "MAN" },
  { text: "Press “Inlet 7.5 L/s”", check: fs => U(fs, "Inlet").p.F >= 7.4 },
  { text: "Adjust the LIC-101 output by hand to keep the level at 45–55 % for 2 min", check: (fs, c) => c.hold(U(fs, "LIC-101").p.mode === "MAN" && lvl(fs, "TK-101") >= 45 && lvl(fs, "TK-101") <= 55, 120) },
  { text: "Switch LIC-101 to AUTO at SP 50 % and let it hold 48–52 % for 1 min", check: (fs, c) => c.hold(U(fs, "LIC-101").p.mode === "AUTO" && Math.abs(lvl(fs, "TK-101") - 50) <= 2, 60) }],
 debrief: "In MAN the outflow only changed when you moved the valve. Matching 7.5 L/s needed about 75 % output. In AUTO the integral action found that output by itself, and the switch was bumpless because the integral tracked your manual output.",
 solve(fs, task) {
  if (at(task, 0)) setP(fs, "LIC-101", "mode", "MAN");
  if (at(task, 1)) setP(fs, "Inlet", "F", 7.5);
  if (at(task, 2)) { const L = lvl(fs, "TK-101"); setP(fs, "LIC-101", "op", Math.max(0, Math.min(100, 76 + 4 * (L - 50)))) }
  if (at(task, 3)) once(task, "a", () => { setP(fs, "LIC-101", "sp", 50); setP(fs, "LIC-101", "mode", "AUTO") }) } },

{ id: "l-setpoint", kind: "lesson", n: 2, base: "level", title: "Set-point changes", leads: ["a-series"],
 brief: "Move the set point and watch how the loop gets there: how fast, how far past, how long to settle.",
 steps: [
  { text: "Change the LIC-101 set point to 70 %", check: fs => Math.abs(U(fs, "LIC-101").p.sp - 70) < 0.5 },
  { text: "Wait until the level holds 68–72 % for 1 min", check: (fs, c) => c.hold(Math.abs(lvl(fs, "TK-101") - 70) <= 2, 60) },
  { text: "Set it back to 50 % and wait for 48–52 % for 1 min", check: (fs, c) => c.hold(Math.abs(U(fs, "LIC-101").p.sp - 50) < 0.5 && Math.abs(lvl(fs, "TK-101") - 50) <= 2, 60) }],
 debrief: "A level is an integrating process: any imbalance between in and out keeps it moving. The controller has to overshoot the outflow briefly to change the level, and then return to the flow that balances the inlet.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "LIC-101", "sp", 70); if (at(task, 2)) setP(fs, "LIC-101", "sp", 50) } },

{ id: "l-integral", kind: "lesson", n: 3, base: "level", title: "Why integral action", leads: ["a-gas"],
 brief: "A proportional-only controller moves its output in proportion to the error, so it needs an error to hold a new output: it leaves an offset. Integral action keeps moving the output until the error is zero.",
 acts: [{ l: "Inlet 7.5 L/s", f: fs => setP(fs, "Inlet", "F", 7.5) }],
 steps: [
  { text: "Set LIC-101 Ti to 0 (proportional only)", check: fs => U(fs, "LIC-101").p.ti === 0 },
  { text: "Press “Inlet 7.5 L/s” and wait until the level settles above 52 % for 2 min", check: (fs, c) => { const L = lvl(fs, "TK-101"); if (U(fs, "LIC-101").p.ti === 0) c.mem.off = Math.max(c.mem.off || 0, L - 50); return c.hold(U(fs, "LIC-101").p.ti === 0 && U(fs, "Inlet").p.F >= 7.4 && L > 52, 120) } },
  { text: "Set Ti back to 140 s and get the level to 48–52 % for 2 min", check: (fs, c) => c.hold(U(fs, "LIC-101").p.ti >= 100 && U(fs, "LIC-101").p.mode !== "MAN" && Math.abs(lvl(fs, "TK-101") - 50) <= 2, 120) }],
 found: m => [m.off !== undefined && `Offset with proportional only: ${m.off.toFixed(1)} %.`],
 debrief: "With Kc = 6 and no integral, passing 7.5 L/s needed about 25 % more output, which P-only can only give with about 4 % of error, so the level settled above set point. With Ti back, the integral term supplied that output and the offset went to zero.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "LIC-101", "ti", 0); if (at(task, 1)) setP(fs, "Inlet", "F", 7.5); if (at(task, 2)) setP(fs, "LIC-101", "ti", 140) } },

{ id: "l-feedforward", kind: "lesson", n: 4, base: "fffb", title: "Feedforward", leads: ["a-ff"],
 brief: "Feedforward moves the valve as soon as the gas flow changes, before the pressure has moved. Compare the same disturbance with and without it.",
 acts: [{ l: "Gas 14 L/s", f: fs => setP(fs, "Compressor", "F", 14) }, { l: "Gas 10 L/s", f: fs => setP(fs, "Compressor", "F", 10) }, { l: "FF off", f: fs => setP(fs, "FY-300", "kb", 0) }, { l: "FF on", f: fs => setP(fs, "FY-300", "kb", 1) }],
 steps: [
  { text: "With FF on, press “Gas 14 L/s” and wait 2 min", check: (fs, c) => { const m = c.mem; if (U(fs, "FY-300").p.kb === 1 && U(fs, "Compressor").p.F >= 13.9) m.on = Math.max(m.on || 0, Math.abs(tv(fs, "PT-300") - 4.14)); return c.hold(U(fs, "FY-300").p.kb === 1 && U(fs, "Compressor").p.F >= 13.9, 120) } },
  { text: "Press “Gas 10 L/s” and wait for PT-300 to settle at 4.14 bar (±0.05) for 30 s", check: (fs, c) => c.hold(U(fs, "Compressor").p.F <= 10.1 && Math.abs(tv(fs, "PT-300") - 4.14) <= 0.05, 30) },
  { text: "Press “FF off”, then “Gas 14 L/s”, and wait 2 min", check: (fs, c) => { const m = c.mem; if (U(fs, "FY-300").p.kb === 0 && U(fs, "Compressor").p.F >= 13.9) m.off = Math.max(m.off || 0, Math.abs(tv(fs, "PT-300") - 4.14)); return c.hold(U(fs, "FY-300").p.kb === 0 && U(fs, "Compressor").p.F >= 13.9, 120) } }],
 found: m => [`Largest pressure deviation: ${m.on === undefined ? "—" : m.on.toFixed(2) + " bar"} with feedforward, ${m.off === undefined ? "—" : m.off.toFixed(2) + " bar"} without.`],
 debrief: "Compare the largest pressure deviation with and without feedforward (shown above). Feedforward acts on the cause; feedback only acts once the error appears.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Compressor", "F", 14); if (at(task, 1)) setP(fs, "Compressor", "F", 10); if (at(task, 2)) { setP(fs, "FY-300", "kb", 0); setP(fs, "Compressor", "F", 14) } } },

{ id: "l-cascade", kind: "lesson", n: 5, base: "cascade", title: "Cascade control", leads: ["a-cascade"],
 brief: "AIC-501 (pH) sets the flow set point of FIC-502 (NaOH). The inner flow loop rejects supply upsets before they reach the pH.",
 acts: [{ l: "NaOH 1.5 barg", f: fs => setP(fs, "NaOH", "P", 1.5) }, { l: "NaOH 3 barg", f: fs => setP(fs, "NaOH", "P", 3) }, { l: "Waste pH 3.5", f: fs => setP(fs, "Acid waste", "pH", 3.5) }],
 steps: [
  { text: "Press “NaOH 1.5 barg” and keep the pH within 6.2–6.8 for 2 min (cascade on)", check: (fs, c) => c.hold(U(fs, "NaOH").p.P <= 1.6 && U(fs, "FIC-502").p.mode === "CAS" && Math.abs(tv(fs, "AT-501") - 6.5) <= 0.3, 120) },
  { text: "Press “NaOH 3 barg”, break the cascade (FIC-502 to AUTO), press “Waste pH 3.5” and watch the pH fall below 6", check: fs => U(fs, "NaOH").p.P >= 2.9 && U(fs, "FIC-502").p.mode === "AUTO" && U(fs, "Acid waste").p.pH <= 3.6 && tv(fs, "AT-501") < 6 },
  { text: "Put FIC-502 back in CAS and get the pH to 6.3–6.7 for 2 min", check: (fs, c) => c.hold(U(fs, "FIC-502").p.mode === "CAS" && Math.abs(tv(fs, "AT-501") - 6.5) <= 0.2, 120) }],
 debrief: "The NaOH pressure drop was absorbed by FIC-502 within seconds, so the pH barely moved. With the cascade broken, nothing adjusted the NaOH flow when the waste became more acidic; back in CAS, AIC-501 raised the flow set point.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "NaOH", "P", 1.5); if (at(task, 1)) { setP(fs, "NaOH", "P", 3); setP(fs, "FIC-502", "mode", "AUTO"); setP(fs, "Acid waste", "pH", 3.5) } if (at(task, 2)) setP(fs, "FIC-502", "mode", "CAS") } },

{ id: "l-trip", kind: "lesson", n: 6, base: "trip", title: "Overfill protection", leads: ["a-gauge", "a-passing"],
 brief: "LSHH-102 is independent of the level control loop. If the level reaches 90 % on LT-102, it shuts XV-101 and stays tripped until reset.",
 acts: [{ l: "Outlet blocked", f: fs => { setP(fs, "LIC-101", "mode", "MAN"); setP(fs, "LIC-101", "op", 0) } }],
 steps: [
  { text: "Press “Outlet blocked” and watch the trip shut XV-101", check: fs => !!U(fs, "LSHH-102").s.tr },
  { text: "Return LIC-101 to AUTO and let the level fall below 85 %", check: fs => U(fs, "LIC-101").p.mode === "AUTO" && lvl(fs, "TK-101") < 85 },
  { text: "Reset LSHH-102 and hold the level at 45–55 % with XV-101 open for 1 min", check: (fs, c) => c.hold(!U(fs, "LSHH-102").s.tr && U(fs, "XV-101").s.open > 50 && Math.abs(lvl(fs, "TK-101") - 50) <= 5, 60) }],
 debrief: "The trip acted on its own transmitter, so a failure in the control loop could not stop it. It latched: the supply stayed shut until you reset it, and reset is refused while the level is still above the limit.",
 solve(fs, task) {
  if (at(task, 0)) once(task, "b", () => { setP(fs, "LIC-101", "mode", "MAN"); setP(fs, "LIC-101", "op", 0) });
  if (at(task, 1)) once(task, "a", () => { setP(fs, "LIC-101", "sp", 50); setP(fs, "LIC-101", "mode", "AUTO") });
  if (at(task, 2) && !U(fs, "LSHH-102").s.hit && lvl(fs, "TK-101") < 55) U(fs, "LSHH-102").s.tr = false } },

/* Short lessons (about 3 min at 5× speed) on the methods that the assignments need: the idea, a demonstration, one thing to try. */
{ id: "l-ratio", kind: "lesson", n: 7, base: "ratio", title: "Ratio control", leads: ["a-ratio", "a-trim"],
 brief: "Two streams are mixed. FT-401 measures stream A, which nobody controls. Block FFY-401 multiplies it by the ratio, and the result is the set point of FIC-402 for stream B. So B follows A.",
 acts: [{ l: "A 9 L/s", f: fs => setP(fs, "Base A", "F", 9) }, { l: "A 4 L/s", f: fs => setP(fs, "Base A", "F", 4) }],
 steps: [
  { text: "Press “A 9 L/s”. Watch B follow until the blend is back at 19.5–20.5 % for 20 s", check: (fs, c) => c.hold(U(fs, "Base A").p.F >= 8.9 && Math.abs(tv(fs, "AI-403") - 20) <= 0.5, 20) },
  { text: "Switch the ratio off: put FIC-402 in AUTO. Press “A 4 L/s” and watch the blend go above 30 %", check: (fs, c) => { const on = U(fs, "FIC-402").p.mode === "AUTO" && U(fs, "Base A").p.F <= 4.1; if (on) c.mem.off = Math.max(c.mem.off || 0, tv(fs, "AI-403")); return c.hold(on && tv(fs, "AI-403") > 30, 20) } },
  { text: "Put FIC-402 back in CAS. Change the ratio of FFY-401 so that the blend holds 29.5–30.5 % for 30 s", check: (fs, c) => { c.mem.R = U(fs, "FFY-401").p.R; return c.hold(U(fs, "FIC-402").p.mode === "CAS" && Math.abs(tv(fs, "AI-403") - 30) <= 0.5, 30) } }],
 found: m => [m.off !== undefined && `With the ratio off, the blend reached ${m.off.toFixed(0)} % instead of 20 %.`, m.R !== undefined && `Your ratio for a 30 % blend: ${m.R.toFixed(3)}.`],
 debrief: "In CAS the flow of B followed the flow of A. In AUTO it stayed where it was, so the blend was wrong as soon as A changed. The ratio is B divided by A, not B divided by the total: for 30 % B it is 30 / 70 = 0.43.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Base A", "F", 9); if (at(task, 1)) { setP(fs, "FIC-402", "mode", "AUTO"); setP(fs, "Base A", "F", 4) } if (at(task, 2)) { setP(fs, "FIC-402", "mode", "CAS"); setP(fs, "FFY-401", "R", 0.4286) } } },

{ id: "l-split", kind: "lesson", n: 8, base: "split", title: "Split range", leads: ["a-split", "a-small"],
 brief: "One pH controller moves two valves. Block PY-100 divides its output: below 50 % it opens the acid valve CV-101, above 50 % it opens the caustic valve CV-102. The two are never open together.",
 acts: [{ l: "Feed pH 4", f: fs => setP(fs, "Process liquid", "pH", 4) }, { l: "Feed pH 9", f: fs => setP(fs, "Process liquid", "pH", 9) }],
 steps: [
  { text: "Press “Feed pH 4”. Wait until CV-102 (caustic) holds the pH at 5.8–6.2 for 1 min", check: (fs, c) => { const ok = U(fs, "Process liquid").p.pH <= 4.1 && U(fs, "CV-102").s.open > 1 && Math.abs(tv(fs, "AT-100") - 6) <= 0.2; if (ok) c.mem.b = U(fs, "AIC-100").p.op; return c.hold(ok, 60) } },
  { text: "Press “Feed pH 9”. Wait until CV-101 (acid) holds the pH at 5.8–6.2 for 1 min", check: (fs, c) => { const ok = U(fs, "Process liquid").p.pH >= 8.9 && U(fs, "CV-101").s.open > 1 && Math.abs(tv(fs, "AT-100") - 6) <= 0.2; if (ok) c.mem.a = U(fs, "AIC-100").p.op; return c.hold(ok, 60) } },
  { text: "Put AIC-100 in MAN and find the output at which both valves are closed. Hold it for 10 s", check: (fs, c) => c.hold(U(fs, "AIC-100").p.mode === "MAN" && U(fs, "CV-101").s.open <= 2 && U(fs, "CV-102").s.open <= 2, 10) }],
 found: m => [m.a !== undefined && m.b !== undefined && `Controller output: ${m.b.toFixed(0)} % with the acidic feed (caustic open), ${m.a.toFixed(0)} % with the alkaline feed (acid open).`],
 debrief: "The controller only knows one output from 0 to 100 %. The split-range block decides which valve that output moves. At 50 % both valves are closed. Near that point the loop changes from one chemical to the other.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Process liquid", "pH", 4); if (at(task, 1)) setP(fs, "Process liquid", "pH", 9); if (at(task, 2)) { setP(fs, "AIC-100", "mode", "MAN"); setP(fs, "AIC-100", "op", 50) } } },

{ id: "l-ph", kind: "lesson", n: 9, base: "neutral", title: "Why pH needs feedback", leads: ["a-ph"],
 brief: "Acid waste is neutralised with caustic from dosing pump P-201. AIC-201 holds the pH at 7. The pH scale is not linear: one pH unit lower means much more acid, not a little more.",
 acts: [{ l: "Waste pH 4.5", f: fs => setP(fs, "Acid waste", "pH", 4.5) }, { l: "Waste pH 3.5", f: fs => setP(fs, "Acid waste", "pH", 3.5) }, { l: "Waste pH 2.5", f: fs => setP(fs, "Acid waste", "pH", 2.5) }],
 steps: [...[4.5, 3.5, 2.5].map((p, i) => ({ text: `Press “Waste pH ${p}”. Wait until the tank holds pH 6.9–7.1 for 1 min${i ? "" : ", and note the output of AIC-201"}`, check: (fs, c) => { const ok = Math.abs(U(fs, "Acid waste").p.pH - p) < 0.05 && U(fs, "AIC-201").p.mode === "AUTO" && Math.abs(tv(fs, "AT-201") - 7) <= 0.1; if (ok) c.mem["d" + i] = U(fs, "AIC-201").p.op; return c.hold(ok, 60) } })),
  { text: "Put AIC-201 in MAN, so the dose stays fixed. Press “Waste pH 4.5” and watch the pH go above 8", check: fs => U(fs, "AIC-201").p.mode === "MAN" && U(fs, "Acid waste").p.pH >= 4.4 && tv(fs, "AT-201") > 8 }],
 found: m => [m.d2 !== undefined && `Caustic dose needed: ${m.d0.toFixed(0)} % at waste pH 4.5, ${m.d1.toFixed(0)} % at pH 3.5, ${m.d2.toFixed(0)} % at pH 2.5.`],
 debrief: "The same step of one pH unit needed a larger step of caustic each time. A fixed dose is wrong as soon as the waste changes, so the tank pH must be measured and fed back. LoopLab uses a gentle pH curve here. With a real strong acid, one pH unit is ten times the acid, and the control is much harder.",
 solve(fs, task) { for (const [i, p] of [4.5, 3.5, 2.5].entries()) if (at(task, i)) setP(fs, "Acid waste", "pH", p); if (at(task, 3)) { setP(fs, "AIC-201", "mode", "MAN"); setP(fs, "Acid waste", "pH", 4.5) } } },

{ id: "l-averaging", kind: "lesson", n: 10, base: "level", title: "Tight or averaging level control", leads: ["a-surge"],
 brief: "A level loop can do two jobs. Tight: hold the level, and pass every inlet change on to the outlet. Averaging: let the level move, so the outlet changes slowly. Only the tuning is different.",
 acts: [{ l: "Inlet 7.5 L/s", f: fs => setP(fs, "Inlet", "F", 7.5) }, { l: "Inlet 5 L/s", f: fs => setP(fs, "Inlet", "F", 5) }],
 steps: [
  { text: "Keep Kc 6 and Ti 140 s (tight). Press “Inlet 7.5 L/s” and wait 3 min", check: (fs, c) => rise(fs, c, "tight", U(fs, "LIC-101").p.kc >= 5) },
  { text: "Press “Inlet 5 L/s” and wait until the level holds 49–51 % for 1 min", check: (fs, c) => c.hold(U(fs, "Inlet").p.F <= 5.1 && Math.abs(lvl(fs, "TK-101") - 50) <= 1, 60) },
  { text: "Set LIC-101 to Kc 1 and Ti 1000 s (averaging). Press “Inlet 7.5 L/s” and wait 3 min", check: (fs, c) => rise(fs, c, "slow", U(fs, "LIC-101").p.kc <= 1.5 && U(fs, "LIC-101").p.ti >= 700) }],
 found: m => [m.tight && `Tight: the outlet changed by ${m.tight.f.toFixed(1)} L/s in the first 30 s, and the level moved ${m.tight.l.toFixed(0)} %.`, m.slow && `Averaging: the outlet changed by ${m.slow.f.toFixed(1)} L/s in the first 30 s, and the level moved ${m.slow.l.toFixed(0)} %.`],
 debrief: "You cannot have both: a still level means a moving outlet flow, and a calm outlet flow means a moving level. Decide first which one matters for the plant, then tune. Auto-tune aims at a tight loop.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Inlet", "F", 7.5); if (at(task, 1)) setP(fs, "Inlet", "F", 5); if (at(task, 2)) { setP(fs, "LIC-101", "kc", 1); setP(fs, "LIC-101", "ti", 1000); setP(fs, "Inlet", "F", 7.5) } } },

{ id: "l-override", kind: "lesson", n: 11, base: "override", title: "Override control", leads: ["a-override"],
 brief: "Two controllers share one valve. FIC-601 holds 8 L/s to the users. PIC-602 keeps at least 2 barg in V-600. The low selector UY-601 sends the smaller of the two outputs to FV-601.",
 acts: [{ l: "Supply 3 barg", f: fs => setP(fs, "Gas supply", "P", 3) }, { l: "Supply 6 barg", f: fs => setP(fs, "Gas supply", "P", 6) }],
 steps: [
  { text: "Press “Supply 3 barg”. Watch PIC-602 take over and hold 1.9–2.1 barg for 30 s", check: (fs, c) => { const ok = U(fs, "Gas supply").p.P <= 3.1 && U(fs, "PIC-602").p.op < U(fs, "FIC-601").p.op && Math.abs(tv(fs, "PT-602") - 2) <= 0.1; if (ok) c.mem.F = tv(fs, "FT-601"); return c.hold(ok, 30) } },
  { text: "Press “Supply 6 barg”. Watch FIC-601 get the valve back and hold 7.8–8.2 L/s for 30 s", check: (fs, c) => c.hold(U(fs, "Gas supply").p.P >= 5.9 && Math.abs(tv(fs, "FT-601") - 8) <= 0.2, 30) },
  { text: "Switch the override off: PIC-602 in MAN with output 100 %. Press “Supply 3 barg” and watch the pressure fall below 1.5 barg", check: (fs, c) => { c.mem.P = tv(fs, "PT-602"); return U(fs, "PIC-602").p.mode === "MAN" && U(fs, "PIC-602").p.op >= 99 && U(fs, "Gas supply").p.P <= 3.1 && tv(fs, "PT-602") < 1.5 } },
  { text: "Put PIC-602 back in AUTO and hold 1.9–2.1 barg for 30 s", check: (fs, c) => c.hold(U(fs, "PIC-602").p.mode === "AUTO" && Math.abs(tv(fs, "PT-602") - 2) <= 0.1, 30) }],
 found: m => [m.F !== undefined && `With the weak supply and the override on, the users still got ${m.F.toFixed(1)} L/s.`],
 debrief: "With a strong supply the pressure is above 2 barg, so PIC-602 asks for a fully open valve and FIC-601 has the smaller output. With a weak supply PIC-602 asks for less and takes over by itself. Nobody has to switch. The users get less, but the pressure is safe.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Gas supply", "P", 3); if (at(task, 1)) setP(fs, "Gas supply", "P", 6); if (at(task, 2)) { setP(fs, "PIC-602", "mode", "MAN"); setP(fs, "PIC-602", "op", 100); setP(fs, "Gas supply", "P", 3) } if (at(task, 3)) setP(fs, "PIC-602", "mode", "AUTO") } },

{ id: "l-interlock", kind: "lesson", n: 12, base: "permit", title: "Pump interlocks", leads: ["a-standby", "a-spare", "a-furnace"],
 brief: "Dosing pump P-702 may run only when main pump P-701 runs AND tank TK-702 is NOT low. P-701 sends a running signal. IS-702 is on when the level is below 20 %, UZ-701 (NOT) turns that round, and UZ-702 (AND) gives the run command.",
 acts: [{ l: "TK-702 low", f: fs => fill(fs, "TK-702", 10) }, { l: "TK-702 refilled", f: fs => fill(fs, "TK-702", 80) }],
 steps: [
  { text: "Select P-701 and switch Run off. P-702 stops by itself, although its own switch is still on", check: fs => !U(fs, "P-701").p.on && U(fs, "P-702").p.on && U(fs, "P-702").s.run === false },
  { text: "Switch P-701 on again and watch P-702 start. Let both run for 10 s", check: (fs, c) => c.hold(U(fs, "P-701").p.on && U(fs, "P-702").s.run === true && U(fs, "P-702").s.F > 0, 10) },
  { text: "Press “TK-702 low”. P-702 stops while P-701 keeps running", check: (fs, c) => c.hold(lvl(fs, "TK-702") < 20 && U(fs, "P-702").s.run === false && U(fs, "P-701").s.F > 0, 5) },
  { text: "Press “TK-702 refilled” and watch P-702 start again for 10 s", check: (fs, c) => c.hold(lvl(fs, "TK-702") > 20 && U(fs, "P-702").s.run === true && U(fs, "P-702").s.F > 0, 10) }],
 debrief: "A logic signal is only yes or no. The running signal tells you what the pump really does, not what it was told to do. The run input starts and stops a pump; its own switch must also be on. AND needs both signals. NOT turns a signal round: on becomes off. With NOT you can also start something because something else has stopped.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "P-701", "on", false); if (at(task, 1)) setP(fs, "P-701", "on", true); if (at(task, 2)) once(task, "low", () => fill(fs, "TK-702", 10)); if (at(task, 3)) once(task, "full", () => fill(fs, "TK-702", 80)) } },

{ id: "l-signal", kind: "lesson", n: 13, base: "neutral", title: "Noise and dead time", leads: ["a-ph"],
 brief: "Real measurements are not perfect. Noise: the reading jumps around the true value. Dead time: the reading comes late, for example because the sample needs time to reach the analyser. AT-201 measures the pH, and AIC-201 moves dosing pump P-201.",
 acts: [{ l: "Noise 0.5 %", f: fs => setP(fs, "AT-201", "noise", 0.5) }, { l: "Dead time 90 s", f: fs => setP(fs, "AT-201", "dead", 90) }, { l: "Waste pH 3", f: fs => setP(fs, "Acid waste", "pH", 3) }],
 steps: [
  { text: "Press “Noise 0.5 %”. Watch the output of AIC-201 for 1 min", check: (fs, c) => travel(fs, c, "raw", U(fs, "AT-201").p.noise >= 0.5 && !(U(fs, "AT-201").p.damp > 0)) },
  { text: "Select AT-201 and set Damping to 5 s. Watch the output again for 1 min", check: (fs, c) => travel(fs, c, "damp", U(fs, "AT-201").p.noise >= 0.5 && U(fs, "AT-201").p.damp >= 4 && U(fs, "AT-201").p.damp <= 10) },
  { text: "Press “Dead time 90 s”, then “Waste pH 3”. Keep Kc 4 and watch the pH swing below 6.5 and above 7.5", check: (fs, c) => { const m = c.mem, v = tv(fs, "AT-201"); if (!(U(fs, "AT-201").p.dead >= 80) || U(fs, "AIC-201").p.kc < 3.5 || U(fs, "AIC-201").p.mode !== "AUTO") return false; m.lo = Math.min(m.lo ?? 7, v); m.hi = Math.max(m.hi ?? 7, v); return m.lo < 6.5 && m.hi > 7.5 } },
  { text: "Set AIC-201 to Kc 1. Wait until the tank holds pH 6.9–7.1 for 2 min", check: (fs, c) => c.hold(U(fs, "AT-201").p.dead >= 80 && U(fs, "AIC-201").p.mode === "AUTO" && U(fs, "AIC-201").p.kc <= 1.5 && Math.abs(tv(fs, "AT-201") - 7) <= 0.1, 120) }],
 found: m => [m.raw && `Output movement with noise: ${m.raw.sum.toFixed(0)} % per min.`, m.damp && `With 5 s damping: ${m.damp.sum.toFixed(0)} % per min.`, m.hi > 7.5 && `With 90 s dead time and Kc 4 the pH swung between ${m.lo.toFixed(1)} and ${m.hi.toFixed(1)}.`],
 debrief: "The controller multiplies noise by Kc and passes it on to the pump. Damping removes most of it, but it also makes the reading a little late, so use only as much as you need. Dead time is worse: the controller acts on old values and keeps correcting an error that is already gone. No tuning removes dead time. A lower Kc keeps the loop stable, but it reacts more slowly. The better cure is a shorter sample line.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "AT-201", "noise", 0.5); if (at(task, 1)) setP(fs, "AT-201", "damp", 5); if (at(task, 2)) { setP(fs, "AT-201", "dead", 90); setP(fs, "Acid waste", "pH", 3) } if (at(task, 3)) setP(fs, "AIC-201", "kc", 1) } },

{ id: "l-alarms", kind: "lesson", n: 14, base: "level", title: "Alarms", leads: [],
 brief: "LT-101 gives a high alarm at 80 %. An alarm must tell you something you can act on. One that comes and goes all the time (chattering) hides the others. Open the Alarms panel.",
 acts: [{ l: "Level 85 %", f: fs => { setP(fs, "LT-101", "h", 80); fill(fs, "TK-101", 85) } }, { l: "Bad alarm settings", f: fs => { fill(fs, "TK-101", 50); U(fs, "LIC-101").s.I = 11.34 * U(fs, "Inlet").p.F; U(fs, "LT-101").s.f = 50; /* at rest at 50 %: output and signal as if it had been there all the time */ Object.assign(U(fs, "LT-101").p, { h: 50.2, adb: 0, adl: 0, aof: 0, noise: 1.5, damp: 1 }) } }],
 steps: [
  { text: "Press “Level 85 %”. When the alarm of LT-101 comes, press Ack before the level is normal again", check: (fs, c) => { const A = alarmsOf(fs); c.mem.ack = c.mem.ack || A.list().some(r => r.tag === "LT-101" && r.k[0] === "H" && r.act && r.ack); return !!c.mem.ack } },
  { text: "Wait until LIC-101 has brought the level back and the alarm leaves the list", check: fs => !alarmsOf(fs).list().some(r => r.tag === "LT-101") },
  { text: "Press “Bad alarm settings”: the limit is close to the normal level, without delay and deadband. Wait for 5 alarms", check: (fs, c) => { const A = alarmsOf(fs); if (U(fs, "LT-101").p.adb !== 0) return false; c.mem.n0 = c.mem.n0 ?? A.stats().total; c.mem.n = A.stats().total - c.mem.n0; c.mem.s = c.mem.s === undefined ? 0 : c.mem.s + 0.1; return c.mem.n >= 5 } },
  { text: "Open Alarm settings. Set H back to 80 % and the deadband to at least 2 %. Then 2 min without a new alarm", check: (fs, c) => { const A = alarmsOf(fs), p = U(fs, "LT-101").p, n = A.stats().total, same = n === c.mem.last; c.mem.last = n; return c.hold(same && p.h >= 70 && p.h <= 90 && p.adb >= 2, 120) } }],
 found: m => [m.n >= 5 && `With the bad settings ${m.n} alarms came in ${Math.max(1, Math.round(m.s))} s.`],
 debrief: "Ack means: I have seen it. It does not repair anything, so the alarm stays until the level is normal. A limit belongs where you must act, with enough time left to do it, and not inside normal operation. The deadband keeps noise at the limit from giving a new alarm each time. A delay also helps, but the alarm then comes later.",
 solve(fs, task) { if (at(task, 0)) { once(task, "hi", () => fill(fs, "TK-101", 85)); alarmsOf(fs).ackAll() } if (at(task, 1)) alarmsOf(fs).ackAll(); if (at(task, 2)) once(task, "bad", () => task.def.acts[1].f(fs)); if (at(task, 3)) once(task, "ok", () => Object.assign(U(fs, "LT-101").p, { h: 80, adb: 2 })) } },

{ id: "l-dilution", kind: "lesson", n: 15, base: "dilution", title: "Concentration and dilution", leads: ["a-conc", "a-rratio"],
 brief: "Concentration is the amount of a substance in one litre, in mol/L. Salt solution with 1 mol/L and pure water flow into TK-801. Water adds volume but no salt. AT-801 measures the salt in the tank.",
 acts: [{ l: "Water 4 L/s", f: fs => setP(fs, "Water", "F", 4) }, { l: "Water 1 L/s", f: fs => setP(fs, "Water", "F", 1) }, { l: "Salt solution at half strength", f: fs => setP(fs, "Salt solution", "str", 50) }],
 steps: [
  { text: "Now 1 L/s salt solution and 3 L/s water give 0.25 mol/L. Press “Water 4 L/s” and wait until AT-801 shows 0.195–0.205 mol/L for 30 s", check: (fs, c) => c.hold(U(fs, "Water").p.F >= 3.9 && Math.abs(tv(fs, "AT-801") - 0.2) <= 0.005, 30) },
  { text: "Press “Water 1 L/s”. Calculate the new concentration first, then wait until AT-801 has been steady for 1 min", check: (fs, c) => { const ok = Math.abs(U(fs, "Water").p.F - 1) < 0.05 && Math.abs(tv(fs, "AT-801") - 0.5) <= 0.01; if (ok) c.mem.one = tv(fs, "AT-801"); return c.hold(ok, 60) } },
  { text: "Press “Salt solution at half strength”. Wait until AT-801 shows 0.24–0.26 mol/L for 30 s", check: (fs, c) => { const ok = U(fs, "Salt solution").p.str <= 51 && Math.abs(tv(fs, "AT-801") - 0.25) <= 0.01; if (ok) c.mem.half = tv(fs, "AT-801"); return c.hold(ok, 30) } }],
 found: m => [m.one && `Equal flows of salt solution and water: ${m.one.toFixed(2)} mol/L.`, m.half && `The same flows with half the strength: ${m.half.toFixed(2)} mol/L.`],
 debrief: "Salt in = salt out. 1 L/s with 1 mol/L brings 1 mol/s. Divide it by the total flow: 1 mol/s in 4 L/s is 0.25 mol/L. The tank needs time to show it, because the old contents must first be replaced. If the strength of the feed changes, the right flows alone no longer give the right product. Then the concentration must be measured.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Water", "F", 4); if (at(task, 1)) setP(fs, "Water", "F", 1); if (at(task, 2)) setP(fs, "Salt solution", "str", 50) } },

{ id: "l-residence", kind: "lesson", n: 16, base: "residence", title: "A reaction needs time", leads: [],
 brief: "Ethyl acetate and caustic react in R-801. Conversion is the share of the ester that has reacted. The time the liquid stays in the reactor is volume divided by flow: the residence time. R-801 holds 500 L and gets 2 L/s, so it is 250 s.",
 acts: [{ l: "Both feeds 2 L/s", f: fs => { setP(fs, "Ester", "F", 2); setP(fs, "Caustic", "F", 2) } }, { l: "Both feeds 1 L/s", f: fs => { setP(fs, "Ester", "F", 1); setP(fs, "Caustic", "F", 1) } }],
 steps: [
  { text: "Select R-801 and note the conversion. Press “Both feeds 2 L/s” and wait until the conversion is below 33 % for 1 min", check: (fs, c) => { const X = qual(fs, "R-801").conv, on = U(fs, "Ester").p.F >= 1.9 && U(fs, "Caustic").p.F >= 1.9; if (!on) c.mem.a = X; else c.mem.b = X; return c.hold(on && X < 33, 60) } },
  { text: "Keep the feeds at 2 L/s. Set LIC-801 to SP 50 % and wait until the conversion is above 43 % for 1 min", check: (fs, c) => { const X = qual(fs, "R-801").conv; c.mem.d = X; return c.hold(U(fs, "Ester").p.F >= 1.9 && U(fs, "Caustic").p.F >= 1.9 && Math.abs(lvl(fs, "R-801") - 50) <= 2 && X > 43, 60) } },
  { text: "Keep the level at 50 %. Press “Both feeds 1 L/s” and wait until the conversion is above 54 % for 1 min", check: (fs, c) => { const X = qual(fs, "R-801").conv; c.mem.e = X; return c.hold(U(fs, "Ester").p.F <= 1.1 && U(fs, "Caustic").p.F <= 1.1 && Math.abs(lvl(fs, "R-801") - 50) <= 2 && X > 54, 60) } }],
 found: m => [m.b && `Residence time 250 s: ${m.a.toFixed(0)} % conversion. 125 s: ${m.b.toFixed(0)} %.`, m.e && `Twice the volume, 250 s again: ${m.d.toFixed(0)} %. 500 s: ${m.e.toFixed(0)} %.`],
 debrief: "Twice the flow in the same volume halves the time, and less reacts. Twice the volume gives the time back, and the conversion with it. But twice the time is not twice the conversion: the more has reacted, the less is left to meet, and the slower it goes. A bigger flow still makes more product per hour, with more unreacted feed in it.",
 solve(fs, task) { if (at(task, 0)) { setP(fs, "Ester", "F", 2); setP(fs, "Caustic", "F", 2) } if (at(task, 1)) setP(fs, "LIC-801", "sp", 50); if (at(task, 2)) { setP(fs, "Ester", "F", 1); setP(fs, "Caustic", "F", 1) } } },

{ id: "l-rheat", kind: "lesson", n: 17, base: "coldReactor", title: "Temperature, reaction speed and generated heat", leads: ["a-rtemp"],
 brief: "Thiosulfate and peroxide react in R-101 and make heat. TIC-104 holds 35 °C with cooling water through the jacket. Two questions: what does a higher temperature change, and what decides how much heat is made?",
 acts: [{ l: "Feed 0.45 L/s", f: fs => setP(fs, "FIC-101", "sp", 0.45) }, { l: "Feed 0.3 L/s", f: fs => setP(fs, "FIC-101", "sp", 0.3) }],
 steps: [
  { text: "Select R-101 and note conversion and reaction heat. Set TIC-104 to SP 50 °C and wait until R-101 holds 49–51 °C for 3 min", check: (fs, c) => { const u = U(fs, "R-101"), X = qual(fs, "R-101").conv; if (U(fs, "TIC-104").p.sp <= 35.5) { c.mem.X1 = X; c.mem.Q1 = u.s.Qr } const ok = Math.abs(u.s.T - 50) <= 1; if (ok) { c.mem.X2 = X; c.mem.Q2 = u.s.Qr } return c.hold(ok, 180) } },
  { text: "Press “Feed 0.45 L/s”; the peroxide follows by itself. Wait until R-101 holds 49–51 °C for 3 min", check: (fs, c) => { const u = U(fs, "R-101"), ok = tv(fs, "FT-101") >= 0.44 && Math.abs(u.s.T - 50) <= 1; if (ok) { c.mem.X3 = qual(fs, "R-101").conv; c.mem.Q3 = u.s.Qr; c.mem.op = U(fs, "TIC-104").p.op } return c.hold(ok, 180) } }],
 found: m => [m.X2 && `35 °C: ${m.X1.toFixed(0)} % conversion, ${m.Q1.toFixed(0)} kW. 50 °C: ${m.X2.toFixed(0)} %, ${m.Q2.toFixed(0)} kW.`, m.Q3 && `Half as much feed again at 50 °C: ${m.X3.toFixed(0)} %, ${m.Q3.toFixed(0)} kW.`],
 debrief: "From 35 to 50 °C this reaction becomes about 3.5 times as fast. Little was left to react, so the heat grew only a little. Once nearly everything reacts, the feed decides the heat: half as much feed again, half as much heat again. The jacket must be able to take that heat away before you raise the feed.",
 solve(fs, task) { if (at(task, 0) && task.mem.X1) setP(fs, "TIC-104", "sp", 50); if (at(task, 1)) setP(fs, "FIC-101", "sp", 0.45) } },

{ id: "l-runaway", kind: "lesson", n: 18, base: "coldReactor", title: "Cooling failure and thermal runaway", leads: ["a-rcool"],
 brief: "R-101 runs at 35 °C. The reaction makes heat, the jacket takes it away. If the cooling fails, the contents get hotter, the reaction gets faster and makes more heat. That circle is a thermal runaway. Trip TSHH-106 closes both feeds at 65 °C.",
 acts: [{ l: "Cooling water fails", f: fs => { if (!U(fs, "Cooling water").fault) setFault(U(fs, "Cooling water"), "supply", fs.t) } }, { l: "Cooling water returns", f: fs => repair(U(fs, "Cooling water")) }],
 steps: [
  { text: "Press “Cooling water fails”. Watch the temperature and the reaction heat of R-101 until the trip closes the feeds", check: (fs, c) => { const s = U(fs, "R-101").s, m = c.mem; if (!U(fs, "Cooling water").fault) m.Q0 = s.Qr; else m.Qm = Math.max(m.Qm || 0, s.Qr); if (!U(fs, "TSHH-106").s.tr) return false; m.Tt = s.T; m.Tp = s.T; return true } },
  { text: "The feeds are closed. Watch the temperature for 3 more minutes", check: (fs, c) => { c.mem.Tp = Math.max(c.mem.Tp, U(fs, "R-101").s.T); return c.hold(U(fs, "TSHH-106").s.tr, 180) } },
  { text: "Press “Cooling water returns” and wait until R-101 is below 40 °C", check: fs => !U(fs, "Cooling water").fault && U(fs, "R-101").s.T < 40 },
  { text: "Select TSHH-106 and press Reset. Wait until R-101 holds 34–36 °C with both feeds open for 3 min", check: (fs, c) => c.hold(!U(fs, "TSHH-106").s.tr && tv(fs, "FT-101") > 0.28 && Math.abs(U(fs, "R-101").s.T - 35) <= 1, 180) },
  { text: "Switch the bypass of TSHH-106 on and press “Cooling water fails” again. Without the trip the feeds stay open. Watch R-101 pass 75 °C", check: (fs, c) => { const on = U(fs, "TSHH-106").p.byp && !!U(fs, "Cooling water").fault, s = U(fs, "R-101").s; if (on) { c.mem.Tb = s.T; c.mem.dT = s.dT } return on && s.T > 75 } }],
 found: m => [m.Qm && `Reaction heat with the same feed: ${m.Q0.toFixed(0)} kW before the failure, up to ${m.Qm.toFixed(0)} kW after it.`, m.Tp && `The trip came at ${m.Tt.toFixed(0)} °C. The temperature still rose to ${m.Tp.toFixed(0)} °C.`, m.Tb && `Without the trip it reached ${m.Tb.toFixed(0)} °C and still rose ${m.dT.toFixed(1)} °C per minute.`],
 debrief: "Closing the feeds takes away the fuel, not the heat. What is already inside reacts on and makes the reactor hotter. So the trip limit must be well below the temperature that is dangerous. The more unreacted feed a reactor holds, the larger that rise. A cold reactor that reacts slowly can therefore be more dangerous than a hot one. The values above 60 °C are outside the measured data of this reaction.",
 solve(fs, task) { const a = task.def.acts; if (at(task, 0) && task.mem.Q0) a[0].f(fs); if (at(task, 2)) a[1].f(fs); if (at(task, 3)) once(task, "rst", () => { U(fs, "TSHH-106").s.tr = false }); if (at(task, 4)) { setP(fs, "TSHH-106", "byp", true); a[0].f(fs) } } },

{ id: "l-select", kind: "lesson", n: 19, base: "selective", title: "Conversion, yield and selectivity", leads: [],
 brief: "R-810 makes cyclopentenol from cyclopentadiene. Part of the feed joins into a by-product, and part of the product reacts on. Conversion: share of the feed that reacted. Selectivity: share of that which became product. Yield: product per feed, so conversion times selectivity.",
 acts: [{ l: "Feed 4 L/s", f: fs => setP(fs, "Feed", "F", 4) }, { l: "Feed 0.25 L/s", f: fs => setP(fs, "Feed", "F", 0.25) }, { l: "Feed 1.5 L/s", f: fs => setP(fs, "Feed", "F", 1.5) }],
 steps: [
  { text: "Select R-810. Press “Feed 4 L/s” and wait until the conversion has been steady for 2 min", check: (fs, c) => { const q = qual(fs, "R-810"), on = U(fs, "Feed").p.F >= 3.9; if (on) c.mem.f = q; return steady(c, "sf", q.conv, 0.3, on, 120) } },
  { text: "Press “Feed 0.25 L/s”. The liquid now stays 16 times as long. Wait until the conversion is above 85 % and steady for 2 min", check: (fs, c) => { const q = qual(fs, "R-810"), on = U(fs, "Feed").p.F <= 0.3; if (on) c.mem.s = q; return steady(c, "ss", q.conv, 0.3, on && q.conv > 85, 120) } },
  { text: "Press “Feed 1.5 L/s” and wait until the yield has been above 21 % for 5 min", check: (fs, c) => { const q = qual(fs, "R-810"), on = Math.abs(U(fs, "Feed").p.F - 1.5) < 0.55; if (on) c.mem.m = q; return c.hold(on && q.yld > 21, 300) } }],
 found: m => [["f", "4 L/s"], ["s", "0.25 L/s"], ["m", "Feed in between"]].map(([k, l]) => m[k] && `${l}: conversion ${m[k].conv.toFixed(0)} %, selectivity ${m[k].sel.toFixed(0)} %, yield ${m[k].yld.toFixed(0)} %.`),
 debrief: "A short time leaves much feed unreacted. A long time uses nearly all the feed, but then the product reacts on. The yield is best in between. High conversion alone is therefore no good target. What is best for the plant also depends on the price of the feed and on whether unreacted feed can be separated and used again.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Feed", "F", 4); if (at(task, 1)) setP(fs, "Feed", "F", 0.25); if (at(task, 2)) setP(fs, "Feed", "F", 1.5) } },

{ id: "l-pid-read", kind: "lesson", n: 20, base: "cdu", title: "Reading a P&ID: loops and safeguards", leads: ["a-furnace"],
 brief: "Read the drawing, then act on what you read. Dashed lines are signals. A circle in a square is a DCS controller; a plain circle is a field instrument. FC on a valve means it fails closed.",
 acts: [{ l: "Burner flame lost", f: fs => setFault(U(fs, "H-101"), "flame", fs.t) }, { l: "Repair the burner", f: fs => repair(U(fs, "H-101")) }],
 steps: [
  { text: "Follow the dashed lines: TIC-102 reads TT-102 and moves FV-102 on the fuel line. Put TIC-102 in MAN", check: fs => U(fs, "TIC-102").p.mode === "MAN" },
  { text: "Lower the TIC-102 output to 20 % or less, and see H-101 fire less", check: fs => U(fs, "TIC-102").p.op <= 20.5 && U(fs, "H-101").s.q < 60 },
  { text: "Put TIC-102 back in AUTO at SP 350 °C", check: fs => U(fs, "TIC-102").p.mode === "AUTO" && Math.abs(U(fs, "TIC-102").p.sp - 350) < 0.5 },
  { text: "Trace the dashed lines into the S box of XV-102: UZ-102 (OR) trips it when FSLL-101 or UZ-101 (NOT flame) is on. Press “Burner flame lost”", check: fs => !!U(fs, "XV-102").s.trip },
  { text: "Press “Repair the burner” and see XV-102 open again", check: fs => !U(fs, "XV-102").s.trip && U(fs, "XV-102").s.open > 90 }],
 debrief: "TIC-102, TT-102 and FV-102 share loop number 102: one loop. The controller moves the valve only in AUTO; in MAN you move it. XV-102 is not in the control loop. It is a shut-off valve worked by logic: a lost flame (UZ-101) or no charge flow (FSLL-101) closes it through UZ-102. The flame path is not latched, so the valve opens again once the flame is back. The FSLL path is latched and needs a reset.",
 solve(fs, task) {
  if (at(task, 0)) setP(fs, "TIC-102", "mode", "MAN");
  if (at(task, 1)) setP(fs, "TIC-102", "op", 15);
  if (at(task, 2)) once(task, "a", () => { setP(fs, "TIC-102", "sp", 350); setP(fs, "TIC-102", "mode", "AUTO") });
  if (at(task, 3)) once(task, "b", () => setFault(U(fs, "H-101"), "flame", fs.t));
  if (at(task, 4)) once(task, "c", () => repair(U(fs, "H-101"))) } }
];
/** The lesson to take before an assignment. */
export const lessonFor = id => LESSONS.find(l => (l.leads || []).includes(id)) || null;
