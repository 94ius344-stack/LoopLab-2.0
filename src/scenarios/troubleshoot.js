/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Troubleshooting scenarios. Each hides one fault and leaves evidence in at least two measurements
   (symptoms, tested). Difficulty: 1 intro, 2 basic, 3 intermediate, 4 advanced.
   `solve` is the model answer: the scripted recovery used by the tests and shown in the debrief. */
import { byTag, vmax, alarms } from "../engine.js";

const U = (fs, t) => byTag(fs, t);
const lvl = (fs, t) => { const u = U(fs, t); return u.s.V / vmax(u) * 100 };      // true tank level, %
const flow = (fs, t) => U(fs, t).s.tv;                                          // true value at a transmitter
const alm = (fs, m) => alarms(fs).some(a => a.m === m);
const auto = (fs, t) => U(fs, t).p.mode !== "MAN";
/** Counts set-point crossings of a controller (deadband db %) into state st. */
const crossings = (st, c, db) => { const e = c.s.pv - c.s.spP, sg = Math.abs(e) < db ? 0 : Math.sign(e); if (sg && st.last && sg !== st.last) st.n = (st.n || 0) + 1; if (sg) st.last = sg; return st.n || 0 };
const once = (task, k, f) => { if (!task.mem["s_" + k]) { task.mem["s_" + k] = true; f() } };
const setP = (fs, tag, k, v) => { U(fs, tag).p[k] = v };

export const FAULT_TASKS = [
{ id: "t-lt-loss", kind: "fault", diff: 1, base: "level", title: "Surge tank under a rising feed",
 brief: "You are taking over the surge tank. Upstream has asked to send more feed shortly. Keep the level under control.",
 bands: [{ tag: "LT-101", lo: 40, hi: 60 }],
 fault: { tag: "LT-101", k: "loss", at: 30 },
 events: [{ t: 90, l: "Inlet 6.5 L/s", f: fs => setP(fs, "Inlet", "F", 6.5) }],
 symptoms: [
  { id: "bad", text: "LT-101 BAD PV alarm", check: fs => alm(fs, "LT-101 BAD PV") },
  { id: "shed", text: "LIC-101 shed to MAN", check: fs => U(fs, "LIC-101").p.mode === "MAN" }],
 evidence: ["LT-101", "LIC-101"],
 steps: [{ text: "Return LIC-101 to AUTO and hold the level between 40 and 60 % for 2 min", check: (fs, c) => c.hold(auto(fs, "LIC-101") && lvl(fs, "TK-101") >= 40 && lvl(fs, "TK-101") <= 60, 120) }],
 solution: "LT-101 lost its signal (BAD PV) and LIC-101 shed to MAN. A field check confirms it. Have the transmitter replaced, then set LIC-101 SP to 50 % and return it to AUTO.",
 solve(fs, task, api) { if (api.el >= 40) once(task, "d", () => api.diagnose({ tag: "LT-101", k: "loss", action: "inst", evidence: ["LT-101", "LIC-101"] })); if (task.repaired) once(task, "a", () => { setP(fs, "LIC-101", "sp", 50); setP(fs, "LIC-101", "mode", "AUTO") }) } },

{ id: "t-pump-trip", kind: "fault", diff: 1, base: "cooler", title: "Product to storage",
 brief: "You are running the product cooler. Storage expects a steady 5 L/s.",
 bands: [{ tag: "FT-2", lo: 4.7, hi: 5.3 }, { tag: "LT-1", lo: 20, hi: 80 }],
 fault: { tag: "P-1", k: "ptrip", at: 30 },
 symptoms: [
  { id: "alm", text: "P-1 TRIPPED alarm", check: fs => alm(fs, "P-1 TRIPPED") },
  { id: "flow", text: "FT-2 reads near zero", check: fs => U(fs, "FT-2").s.v < 0.5 },
  { id: "op", text: "FIC-2 output driven to 100 %", check: fs => U(fs, "FIC-2").p.op > 95 }],
 evidence: ["FT-2", "FIC-2"],
 steps: [{ text: "Get FT-2 back to 5 L/s (±0.3) with FIC-2 and LIC-1 in AUTO for 2 min", check: (fs, c) => c.hold(auto(fs, "FIC-2") && auto(fs, "LIC-1") && Math.abs(flow(fs, "FT-2") - 5) <= 0.3 && lvl(fs, "TK-1") > 20 && lvl(fs, "TK-1") < 80, 120) }],
 solution: "Pump P-1 tripped: flow fell to zero, FIC-2 opened FV-2 fully and the tank began to fill. Send the crew to reset the motor; once the pump runs the loops recover on their own.",
 solve(fs, task, api) { if (api.el >= 40) once(task, "d", () => api.diagnose({ tag: "P-1", k: "ptrip", action: "pump", evidence: ["FT-2", "FIC-2"] })) } },

{ id: "t-lt-frozen", kind: "fault", diff: 2, base: "trip", title: "Supply pressure change",
 brief: "The site supply pressure is about to go up. Keep the tank level at 50 % and stay clear of the high-level trip.",
 bands: [{ tag: "LT-101", lo: 40, hi: 60 }],
 fault: { tag: "LT-101", k: "frozen", at: 30 },
 events: [{ t: 60, l: "Supply 4.5 barg", f: fs => setP(fs, "Supply", "P", 4.5) }],
 symptoms: [
  { id: "dis", text: "LT-101 and LT-102 disagree by more than 5 %", check: fs => Math.abs(U(fs, "LT-101").s.v - U(fs, "LT-102").s.v) > 5 },
  { id: "flat", text: "LIC-101 output not moving while LT-102 rises", check: (fs, st, task) => U(fs, "LT-102").s.v > 60 && Math.abs(U(fs, "LIC-101").p.op - task.base["LIC-101"].op) < 1 }],
 evidence: ["LT-101", "LT-102", "LIC-101"],
 steps: [{ text: "With the trip reset and LIC-101 in AUTO, hold the level at 45–55 % for 2 min", check: (fs, c) => c.hold(auto(fs, "LIC-101") && !U(fs, "LSHH-102").s.tr && lvl(fs, "TK-101") >= 45 && lvl(fs, "TK-101") <= 55, 120) }],
 solution: "LT-101 froze, so LIC-101 kept the outlet valve where it was while the higher supply pressure filled the tank. LT-102 showed the real rise. Take LIC-101 to MAN and open LV-101 to hold the level, have LT-101 replaced, then return to AUTO at SP 50 %.",
 solve(fs, task, api) {
  if (api.el >= 45) once(task, "d", () => { api.diagnose({ tag: "LT-101", k: "frozen", action: "inst", evidence: ["LT-101", "LT-102", "LIC-101"] }); setP(fs, "LIC-101", "mode", "MAN"); setP(fs, "LIC-101", "op", 55) });
  if (task.repaired) once(task, "a", () => { setP(fs, "LIC-101", "sp", 50); setP(fs, "LIC-101", "mode", "AUTO") }) } },

{ id: "t-lv-stuck", kind: "fault", diff: 2, base: "level", title: "Tank level climbing",
 brief: "Upstream is about to send considerably more feed. Keep the tank level at 50 %.",
 bands: [{ tag: "LT-101", lo: 40, hi: 60 }],
 fault: { tag: "LV-101", k: "stuck", at: 30 },
 events: [{ t: 60, l: "Inlet 9 L/s", f: fs => setP(fs, "Inlet", "F", 9) }],
 symptoms: [
  { id: "op", text: "LIC-101 output above 90 %", check: fs => U(fs, "LIC-101").p.op > 90 },
  { id: "h", text: "LT-101 high-level alarm", check: fs => alm(fs, "LT-101 H") || alm(fs, "LT-101 HH") }],
 evidence: ["LT-101", "LIC-101"],
 steps: [{ text: "With LIC-101 in AUTO, hold the level at 45–55 % for 2 min", check: (fs, c) => c.hold(auto(fs, "LIC-101") && lvl(fs, "TK-101") >= 45 && lvl(fs, "TK-101") <= 55, 120) }],
 solution: "LV-101 stuck: LIC-101 drove its output to 100 % but the valve did not move, so the level kept rising. Cut the inlet back while the valve is repaired, then let LIC-101 recover the level.",
 solve(fs, task, api) { if (api.el >= 120) once(task, "d", () => { api.diagnose({ tag: "LV-101", k: "stuck", action: "valve", evidence: ["LT-101", "LIC-101"] }); setP(fs, "Inlet", "F", 5) }) } },

{ id: "t-strainer", kind: "fault", diff: 2, base: "cooler", title: "Product flow falling off",
 brief: "Storage reports that the product flow is not what it was.",
 bands: [{ tag: "FT-2", lo: 4.7, hi: 5.3 }, { tag: "LT-1", lo: 20, hi: 80 }],
 fault: { tag: "FL-1", k: "block", at: 30, p: { x: 400 } },
 symptoms: [
  { id: "op", text: "FIC-2 output above 90 %", check: fs => U(fs, "FIC-2").p.op > 90 },
  { id: "low", text: "FT-2 below 4.5 L/s with FIC-2 in AUTO", check: fs => auto(fs, "FIC-2") && U(fs, "FT-2").s.v < 4.5 },
  { id: "lvl", text: "TK-1 level rising above 55 %", check: fs => U(fs, "LT-1").s.v > 55 }],
 evidence: ["FT-2", "FIC-2"],
 steps: [{ text: "Get FT-2 back to 5 L/s (±0.3) with FIC-2 in AUTO for 2 min", check: (fs, c) => c.hold(auto(fs, "FIC-2") && Math.abs(flow(fs, "FT-2") - 5) <= 0.3, 120) }],
 solution: "Strainer FL-1 blocked: its pressure drop rose until FV-2 was wide open and still could not hold 5 L/s. Have FL-1 cleaned.",
 solve(fs, task, api) { if (api.el >= 180) once(task, "d", () => api.diagnose({ tag: "FL-1", k: "block", action: "strainer", evidence: ["FT-2", "FIC-2"] })) } },

{ id: "t-ft-cal", kind: "fault", diff: 3, base: "ratio", title: "Blend off specification",
 brief: "The laboratory says the blend is too strong. The target is 20 %.",
 bands: [{ tag: "AI-403", lo: 18, hi: 22 }],
 fault: { tag: "FT-402", k: "cal", at: 30, p: { gain: 0.8, off: 0 } },
 symptoms: [
  { id: "ai", text: "AI-403 above 22 %", check: fs => U(fs, "AI-403").s.v > 22 },
  { id: "op", text: "FIC-402 output 5 % above normal while on set point", check: (fs, st, task) => U(fs, "FIC-402").p.op > task.base["FIC-402"].op + 5 }],
 evidence: ["AI-403", "FIC-402", "FT-402"],
 steps: [{ text: "Hold the blend (AI-403) at 18–22 % for 2 min", check: (fs, c) => c.hold(flow(fs, "AI-403") >= 18 && flow(fs, "AI-403") <= 22, 120) }],
 solution: "FT-402 read 20 % low, so FIC-402 pushed real additive flow 25 % high while its own reading sat on set point. The analyser and the extra valve opening were the evidence. Have FT-402 recalibrated.",
 solve(fs, task, api) { if (api.el >= 90) once(task, "d", () => api.diagnose({ tag: "FT-402", k: "cal", action: "cal", evidence: ["AI-403", "FIC-402", "FT-402"] })) } },

{ id: "t-cw-fail", kind: "fault", diff: 3, base: "cooler", title: "Product running hot",
 brief: "Storage reports warm product. It should arrive at 35 °C.",
 bands: [{ tag: "TT-3", lo: 33, hi: 37 }],
 fault: { tag: "E-1", k: "cwfail", at: 30 },
 symptoms: [
  { id: "op", text: "TIC-3 output above 95 %", check: fs => U(fs, "TIC-3").p.op > 95 },
  { id: "tt", text: "TT-3 above 40 °C", check: fs => U(fs, "TT-3").s.v > 40 }],
 evidence: ["TT-3", "TIC-3"],
 steps: [{ text: "Hold TT-3 at 35 °C (±2) with TIC-3 in AUTO for 2 min", check: (fs, c) => c.hold(auto(fs, "TIC-3") && Math.abs(flow(fs, "TT-3") - 35) <= 2, 120) }],
 solution: "Cooler E-1 lost most of its cooling water: TIC-3 went to full duty and the outlet still ran hot. Have the cooling water restored; reducing product flow limits the heat load meanwhile.",
 solve(fs, task, api) { if (api.el >= 90) once(task, "d", () => api.diagnose({ tag: "E-1", k: "cwfail", action: "cw", evidence: ["TT-3", "TIC-3"] })) } },

{ id: "t-hx-foul", kind: "fault", diff: 3, base: "hx", title: "Product too cold",
 brief: "The next unit needs its feed at 70 °C. The last shift had trouble holding it.",
 bands: [{ tag: "TT-101", lo: 68, hi: 72 }],
 fault: { tag: "E-101", k: "foul", at: 30, p: { min: 0.15, tau: 240 } },
 symptoms: [
  { id: "op", text: "TIC-101 output above 90 %", check: fs => U(fs, "TIC-101").p.op > 90 },
  { id: "tt", text: "TT-101 below 67 °C", check: fs => U(fs, "TT-101").s.v < 67 }],
 evidence: ["TT-101", "TIC-101"],
 steps: [{ text: "Hold TT-101 at 70 °C (±2) with TIC-101 in AUTO for 2 min", check: (fs, c) => c.hold(auto(fs, "TIC-101") && Math.abs(flow(fs, "TT-101") - 70) <= 2, 120) }],
 solution: "E-101 fouled: heat transfer fell, TIC-101 opened TV-101 fully and the outlet still dropped below set point. Have the exchanger cleaned.",
 solve(fs, task, api) { if (api.el >= 400) once(task, "d", () => api.diagnose({ tag: "E-101", k: "foul", action: "clean", evidence: ["TT-101", "TIC-101"] })) } },

{ id: "t-stiction", kind: "fault", diff: 4, base: "ratio", title: "Additive flow cycling",
 brief: "Base flow is being stepped up. Since the last change of rate the next unit complains of an uneven blend.",
 bands: [{ tag: "AI-403", lo: 18, hi: 22 }],
 fault: { tag: "FV-402", k: "stiction", at: 30, p: { S: 5, J: 2 } },
 events: [{ t: 60, l: "Base A 7 L/s", f: fs => setP(fs, "Base A", "F", 7) }],
 symptoms: [
  { id: "cyc", text: "FIC-402 cycling around its set point", check: (fs, st) => crossings(st, U(fs, "FIC-402"), 0.2) >= 6 },
  { id: "saw", text: "FIC-402 output swinging more than 3 % with a steady set point", check: (fs, st) => { const op = U(fs, "FIC-402").p.op; st.w = (st.w || []).concat(op).slice(-1200); return fs.t > 300 && Math.max(...st.w) - Math.min(...st.w) > 3 } }],
 evidence: ["FT-402", "FIC-402"],
 steps: [{ text: "Get FIC-402 steady: within 0.2 % of set point for 2 min", check: (fs, c) => { const u = U(fs, "FIC-402"); return c.hold(u.p.mode !== "MAN" && Math.abs(u.s.pv - u.s.spP) < 0.2, 120) } }],
 solution: "FV-402 had stiction: the valve stuck, the controller output ramped until it broke free and jumped past, giving a sawtooth output and a square-ish flow cycle. Have the valve repaired.",
 solve(fs, task, api) { if (api.el >= 400) once(task, "d", () => api.diagnose({ tag: "FV-402", k: "stiction", action: "valve", evidence: ["FT-402", "FIC-402"] })) } },

{ id: "t-pt-drift", kind: "fault", diff: 4, base: "psv", title: "Relief valve lifting",
 brief: "The gas drum should run at about 4.1 barg. Flaring has been reported from this area.",
 bands: [{ tag: "PT-201", lo: 3.9, hi: 4.4 }],
 fault: { tag: "PT-201", k: "drift", at: 30, p: { rate: -0.6 } },
 symptoms: [
  { id: "psv", text: "PSV-202 lifting", check: fs => alm(fs, "PSV-202 LIFTING") },
  { id: "op", text: "PIC-201 output below 30 %", check: fs => U(fs, "PIC-201").p.op < 30 }],
 evidence: ["PT-201", "PIC-201"],
 steps: [{ text: "With PIC-201 in AUTO, PSV-202 shut and drum pressure 3.9–4.4 barg for 2 min", check: (fs, c) => c.hold(auto(fs, "PIC-201") && !(U(fs, "PSV-202").s.open > 1) && flow(fs, "PT-201") >= 3.9 && flow(fs, "PT-201") <= 4.4, 120) }],
 solution: "PT-201 drifted low, so PIC-201 closed PV-201 to raise a pressure that was already high; the real pressure reached the PSV set point. A relief valve lifting while the transmitter reads normal points at the transmitter. Take PIC-201 to MAN at about 50 %, have PT-201 recalibrated or replaced, then return to AUTO.",
 solve(fs, task, api) {
  if (api.el >= 150) once(task, "d", () => { api.diagnose({ tag: "PT-201", k: "drift", action: "cal", evidence: ["PT-201", "PIC-201"] }); setP(fs, "PIC-201", "mode", "MAN"); setP(fs, "PIC-201", "op", 50) });
  if (task.repaired) once(task, "a", () => { setP(fs, "PIC-201", "sp", 4.14); setP(fs, "PIC-201", "mode", "AUTO") }) } }
];
export const DIFF = ["", "Intro", "Basic", "Intermediate", "Advanced"];
