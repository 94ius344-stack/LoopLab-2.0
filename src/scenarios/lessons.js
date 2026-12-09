/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Learn lessons: guided steps on the base processes. Each step has a check on the live process;
   `acts` are the buttons the lesson offers (disturbances, switches). `solve` is the scripted
   walkthrough used by the tests. */
import { byTag, vmax } from "../engine.js";

const U = (fs, t) => byTag(fs, t);
const lvl = (fs, t) => { const u = U(fs, t); return u.s.V / vmax(u) * 100 };
const tv = (fs, t) => U(fs, t).s.tv;
const setP = (fs, tag, k, v) => { U(fs, tag).p[k] = v };
const once = (task, k, f) => { if (!task.mem["s_" + k]) { task.mem["s_" + k] = true; f() } };
const at = (task, i) => task.cur === i;

export const LESSONS = [
{ id: "l-man-auto", kind: "lesson", n: 1, base: "level", title: "Manual and automatic",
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

{ id: "l-setpoint", kind: "lesson", n: 2, base: "level", title: "Set-point changes",
 brief: "Move the set point and watch how the loop gets there: how fast, how far past, how long to settle.",
 steps: [
  { text: "Change the LIC-101 set point to 70 %", check: fs => Math.abs(U(fs, "LIC-101").p.sp - 70) < 0.5 },
  { text: "Wait until the level holds 68–72 % for 1 min", check: (fs, c) => c.hold(Math.abs(lvl(fs, "TK-101") - 70) <= 2, 60) },
  { text: "Set it back to 50 % and wait for 48–52 % for 1 min", check: (fs, c) => c.hold(Math.abs(U(fs, "LIC-101").p.sp - 50) < 0.5 && Math.abs(lvl(fs, "TK-101") - 50) <= 2, 60) }],
 debrief: "A level is an integrating process: any imbalance between in and out keeps it moving. The controller has to overshoot the outflow briefly to change the level, and then return to the flow that balances the inlet.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "LIC-101", "sp", 70); if (at(task, 2)) setP(fs, "LIC-101", "sp", 50) } },

{ id: "l-integral", kind: "lesson", n: 3, base: "level", title: "Why integral action",
 brief: "A proportional-only controller moves its output in proportion to the error, so it needs an error to hold a new output: it leaves an offset. Integral action keeps moving the output until the error is zero.",
 acts: [{ l: "Inlet 7.5 L/s", f: fs => setP(fs, "Inlet", "F", 7.5) }],
 steps: [
  { text: "Set LIC-101 Ti to 0 (proportional only)", check: fs => U(fs, "LIC-101").p.ti === 0 },
  { text: "Press “Inlet 7.5 L/s” and wait until the level settles above 52 % for 2 min", check: (fs, c) => { const L = lvl(fs, "TK-101"); if (U(fs, "LIC-101").p.ti === 0) c.mem.off = Math.max(c.mem.off || 0, L - 50); return c.hold(U(fs, "LIC-101").p.ti === 0 && U(fs, "Inlet").p.F >= 7.4 && L > 52, 120) } },
  { text: "Set Ti back to 140 s and get the level to 48–52 % for 2 min", check: (fs, c) => c.hold(U(fs, "LIC-101").p.ti >= 100 && U(fs, "LIC-101").p.mode !== "MAN" && Math.abs(lvl(fs, "TK-101") - 50) <= 2, 120) }],
 debrief: "With Kc = 6 and no integral, passing 7.5 L/s needed about 25 % more output, which P-only can only give with about 4 % of error, so the level settled above set point. With Ti back, the integral term supplied that output and the offset went to zero.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "LIC-101", "ti", 0); if (at(task, 1)) setP(fs, "Inlet", "F", 7.5); if (at(task, 2)) setP(fs, "LIC-101", "ti", 140) } },

{ id: "l-feedforward", kind: "lesson", n: 4, base: "fffb", title: "Feedforward",
 brief: "Feedforward moves the valve as soon as the gas flow changes, before the pressure has moved. Compare the same disturbance with and without it.",
 acts: [{ l: "Gas 14 L/s", f: fs => setP(fs, "Compressor", "F", 14) }, { l: "Gas 10 L/s", f: fs => setP(fs, "Compressor", "F", 10) }, { l: "FF off", f: fs => setP(fs, "FY-300", "kb", 0) }, { l: "FF on", f: fs => setP(fs, "FY-300", "kb", 1) }],
 steps: [
  { text: "With FF on, press “Gas 14 L/s” and wait 2 min", check: (fs, c) => { const m = c.mem; if (U(fs, "FY-300").p.kb === 1 && U(fs, "Compressor").p.F >= 13.9) m.on = Math.max(m.on || 0, Math.abs(tv(fs, "PT-300") - 4.14)); return c.hold(U(fs, "FY-300").p.kb === 1 && U(fs, "Compressor").p.F >= 13.9, 120) } },
  { text: "Press “Gas 10 L/s” and wait for PT-300 to settle at 4.14 bar (±0.05) for 30 s", check: (fs, c) => c.hold(U(fs, "Compressor").p.F <= 10.1 && Math.abs(tv(fs, "PT-300") - 4.14) <= 0.05, 30) },
  { text: "Press “FF off”, then “Gas 14 L/s”, and wait 2 min", check: (fs, c) => { const m = c.mem; if (U(fs, "FY-300").p.kb === 0 && U(fs, "Compressor").p.F >= 13.9) m.off = Math.max(m.off || 0, Math.abs(tv(fs, "PT-300") - 4.14)); return c.hold(U(fs, "FY-300").p.kb === 0 && U(fs, "Compressor").p.F >= 13.9, 120) } }],
 debrief: "Compare the largest pressure deviation with and without feedforward (shown above). Feedforward acts on the cause; feedback only acts once the error appears.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "Compressor", "F", 14); if (at(task, 1)) setP(fs, "Compressor", "F", 10); if (at(task, 2)) { setP(fs, "FY-300", "kb", 0); setP(fs, "Compressor", "F", 14) } } },

{ id: "l-cascade", kind: "lesson", n: 5, base: "cascade", title: "Cascade control",
 brief: "AIC-501 (pH) sets the flow set point of FIC-502 (NaOH). The inner flow loop rejects supply upsets before they reach the pH.",
 acts: [{ l: "NaOH 1.5 barg", f: fs => setP(fs, "NaOH", "P", 1.5) }, { l: "NaOH 3 barg", f: fs => setP(fs, "NaOH", "P", 3) }, { l: "Waste pH 3.5", f: fs => setP(fs, "Acid waste", "pH", 3.5) }],
 steps: [
  { text: "Press “NaOH 1.5 barg” and keep the pH within 6.2–6.8 for 2 min (cascade on)", check: (fs, c) => c.hold(U(fs, "NaOH").p.P <= 1.6 && U(fs, "FIC-502").p.mode === "CAS" && Math.abs(tv(fs, "AT-501") - 6.5) <= 0.3, 120) },
  { text: "Press “NaOH 3 barg”, break the cascade (FIC-502 to AUTO), press “Waste pH 3.5” and watch the pH fall below 6", check: fs => U(fs, "NaOH").p.P >= 2.9 && U(fs, "FIC-502").p.mode === "AUTO" && U(fs, "Acid waste").p.pH <= 3.6 && tv(fs, "AT-501") < 6 },
  { text: "Put FIC-502 back in CAS and get the pH to 6.3–6.7 for 2 min", check: (fs, c) => c.hold(U(fs, "FIC-502").p.mode === "CAS" && Math.abs(tv(fs, "AT-501") - 6.5) <= 0.2, 120) }],
 debrief: "The NaOH pressure drop was absorbed by FIC-502 within seconds, so the pH barely moved. With the cascade broken, nothing adjusted the NaOH flow when the waste became more acidic; back in CAS, AIC-501 raised the flow set point.",
 solve(fs, task) { if (at(task, 0)) setP(fs, "NaOH", "P", 1.5); if (at(task, 1)) { setP(fs, "NaOH", "P", 3); setP(fs, "FIC-502", "mode", "AUTO"); setP(fs, "Acid waste", "pH", 3.5) } if (at(task, 2)) setP(fs, "FIC-502", "mode", "CAS") } },

{ id: "l-trip", kind: "lesson", n: 6, base: "trip", title: "Overfill protection",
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
  if (at(task, 2) && !U(fs, "LSHH-102").s.hit && lvl(fs, "TK-101") < 55) U(fs, "LSHH-102").s.tr = false } }
];
