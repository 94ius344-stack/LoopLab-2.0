/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Field crew: checks and repairs, by equipment type.
   A check reports what someone standing at the equipment would see, computed from the true simulated state. It never
   names a fault. A job repairs the faults it would really fix, and nothing else. There is one crew, so one
   assignment at a time; the unit keeps behaving as it did until the crew has finished. */
import { VARS, PATM } from "../core/constants.js";
import { vmax, initState } from "../core/model.js";
import { levelOf } from "../core/types.js";
import { sig } from "../core/compile.js";
import { repair, uaFactor, coolFactor } from "../core/faults.js";

export const CHECK_TIME = 30, WORK_TIME = 60;
/** Jobs: which unit type they are for, the fault classes they fix. */
export const ACTIONS = {
 inst: { on: "tx", l: "Replace the transmitter", done: "transmitter replaced", fixes: ["frozen", "loss", "oor", "noise", "drift", "cal"] },
 cal: { on: "tx", l: "Recalibrate the transmitter", done: "transmitter recalibrated", fixes: ["cal", "drift"] },
 range: { on: "tx", l: "Correct the transmitter range", done: "transmitter range checked and set", fixes: ["range"] },
 valve: { on: "valve", l: "Repair the valve", done: "valve overhauled", fixes: ["stuck", "leak", "stiction"] },
 pump: { on: "pump", l: "Reset the motor and restart", done: "motor protection reset, pump restarted", fixes: ["ptrip"] },
 suction: { on: "pump", l: "Vent and restore the suction", done: "suction vented and checked", fixes: ["cav"] },
 strainer: { on: "filter", l: "Clean the strainer", done: "strainer cleaned", fixes: ["block"] },
 cw: { on: "cooler", l: "Restore the cooling water", done: "cooling water lined up and checked", fixes: ["cwfail"] },
 clean: { on: "hx", l: "Clean the exchanger", done: "exchanger cleaned", fixes: ["foul"] },
 air: { on: "valve", l: "Restore the actuator air", done: "air supply to the actuator restored", fixes: ["air"] },
 motor: { on: "comp", l: "Reset the motor and restart", done: "motor protection reset, compressor restarted", fixes: ["ctrip"] },
 element: { on: "heater", l: "Repair the heater", done: "heater repaired", fixes: ["hfail"] },
 relight: { on: "furnace", l: "Relight the burner", done: "burner relit", fixes: ["flame"] },
 burner: { on: "furnace", l: "Adjust the burner", done: "burner lined up, the flame is clear of the tubes", fixes: ["impinge"] },
 plug: { on: "tank", l: "Repair the vessel shell", done: "shell inspected and repaired", fixes: ["vleak"] },
 stir: { on: "cstr", l: "Reset the stirrer motor", done: "stirrer motor reset and restarted", fixes: ["sfail"] },
 jacket: { on: "cstr", l: "Clean the jacket", done: "jacket cleaned", fixes: ["jfoul"] },
 supply: { on: "feed", l: "Restore the supply", done: "supply line checked and opened", fixes: ["supply"] },
 card: { on: "pid", l: "Replace the controller card", done: "controller card replaced", fixes: ["chold", "cfail"] },
 vessel: { on: "drum", l: "Repair the vessel", done: "vessel repaired", fixes: [], when: u => !!u.s.rup },
 disc: { on: "psv", l: "Replace the rupture disc", done: "disc replaced", fixes: [], when: u => !!u.s.burst },
 decoke: { on: "furnace", l: "Decoke and repair the coil", done: "coil decoked, tubes replaced where needed", fixes: [], when: u => !!(u.s.fail || u.s.coke > 0.02) },
 coil: { on: "heater", l: "Replace the element and clean the coil", done: "element replaced, coil cleaned", fixes: [], when: u => !!(u.s.fail || u.s.coke > 0.02) }
};
export const jobsFor = u => Object.entries(ACTIONS).filter(([, a]) => a.on === u.type && (!a.when || a.when(u))).map(([k, a]) => ({ k, l: a.l }));
const CHECKABLE = ["tx", "valve", "pump", "comp", "filter", "cooler", "hx", "tank", "cstr", "drum", "psv", "heater", "furnace", "feed", "pid"];
export const checkable = u => CHECKABLE.includes(u.type);

const n = (v, d = 1) => v === undefined || v === null || !isFinite(v) ? "—" : (+v).toFixed(d);
/** What the crew reports from the unit. */
export function fieldReport(fs, cmp, u) {
 const z = u.s, f = u.fault && z.fon ? u.fault.k : null;
 switch (u.type) {
  case "tx": { const V = VARS[u.p.v]; return `${u.p.k === "AT" ? "Sample analysed at" : "Field gauge reads"} ${n(z.tv, V.d)} ${V.u}; the board shows ${z.bad || z.v === undefined ? "BAD" : n(z.v, V.d) + " " + V.u}` }
  case "valve": { const c = sig(cmp, u, "op"), cmd = z.trip ? (u.p.fail === "FO" ? 100 : 0) : c === undefined ? u.p.open : c; return `Stem at ${n(z.open, 0)} %, signal ${n(cmd, 0)} %${f === "air" ? "; no air at the actuator" : ""}${f === "stiction" ? "; the stem moves in jumps" : ""}${z.open < 0.5 && z.F > 0.01 ? "; flow can be heard through the closed valve" : ""}${z.trip ? "; held by a trip" : ""}` }
  case "pump": case "comp": if (f === "ptrip" || f === "ctrip") return "Not running; the motor breaker is open"; if (!u.p.on) return "Stopped from the control room"; if (z.trip) return "Stopped by a trip"; return `Running at ${n(z.spd ?? 100, 0)} %, ${n(z.F, 2)} L/s${f === "cav" ? "; crackling noise at the casing, discharge gauge unsteady" : z.dry ? "; running dry" : "; sounds normal"}`;
  case "filter": return `Pressure drop ${n(z.dP, 2)} bar at ${n(z.F, 2)} L/s; element about ${n((z.k ?? 1) * 100, 0)} % clear`;
  case "cooler": return coolFactor(u) < 1 ? "Cooling water return line is almost still" : `Cooling water is flowing, supply at ${n(u.p.Tcw, 0)} °C`;
  case "hx": { const k = uaFactor(u); return `Duty ${n(Math.abs(z.Q || 0), 0)} kW; heat transfer is about ${n(k * 100, 0)} % of the clean value` }
  case "tank": return `Sight glass ${n(levelOf(u), 0)} %, contents ${n(z.T, 0)} °C${z.over ? "; overflowing" : ""}${f === "vleak" ? "; liquid on the ground under the shell" : ""}`;
  case "cstr": return `Sight glass ${n(z.V / vmax(u) * 100, 0)} %, contents ${n(z.T, 0)} °C, jacket ${n(z.Tj, 0)} °C; ${f === "sfail" ? "stirrer stands still, the motor breaker is open" : z.spd > 1 ? `stirrer turns at ${n(z.spd, 0)} %` : "stirrer stands still"}${f === "jfoul" ? "; deposits in the jacket return line" : ""}${z.over ? "; overflowing" : ""}`;
  case "heater": return z.fail ? "The element has burnt out" : (f === "hfail" ? "No current in the element" : `Element working, demand ${n(z.q, 0)} %`) + coilText(z);
  case "furnace": return z.boom ? "The firebox has exploded: unburnt fuel lit at once. The furnace is wrecked" : z.fail ? "A tube has ruptured: the coil burns in the firebox" : (f === "flame" ? "No flame at the burner" : f === "impinge" ? `The flame touches the tubes, firing ${n(z.q, 0)} %` : `Flame steady, firing ${n(z.q, 0)} %`) + (z.ub > 0.5 && !(z.out && z.out.fl > 50) ? "; fuel smell in the firebox, it needs a purge" : "") + coilText(z);
  case "feed": return f === "supply" ? "Supply line has no pressure" : "Supply line is pressurised";
  case "pid": return f ? "Output terminal does not follow the controller" : `Output terminal at ${n(z.out && z.out.op, 0)} %`;
  case "drum": return z.rup ? "Shell is open: the vessel has ruptured" : `Local gauge ${n(z.P - PATM, 2)} barg`;
  case "psv": return z.burst ? "Disc has burst" : z.open > 1 ? "Open and passing" : "Shut, no flow"
 }
 return "Nothing to see"
}
const coilText = z => (z.Tw > 450 ? `; tube skin ${n(z.Tw, 0)} °C` : "") + (z.coke > 0.02 ? `; coil about ${n(z.coke * 100, 0)} % coked` : "") + (z.vf > 0.001 ? `; boiling, ${n(z.vf * 100, 0)} % steam at the outlet` : "");
/** Does the job. Returns {fixed: fault class or null, needed}. */
export function doJob(u, a) {
 const A = ACTIONS[a], f = u.fault && u.s.fon ? u.fault.k : null;
 if (a === "vessel") { const needed = !!u.s.rup; if (needed) initState(u, true); return { fixed: null, needed } }
 if (a === "disc") { const needed = !!u.s.burst; u.s.burst = false; return { fixed: null, needed } }
 if (a === "decoke" || a === "coil") { const needed = !!(u.s.fail || u.s.coke > 0.02); for (const k of ["coke", "fail", "hot", "Tw", "Tf", "He", "Th", "w", "vf", "boom", "ub"]) delete u.s[k]; return { fixed: null, needed } }
 if (f && A.fixes.includes(f)) { repair(u); return { fixed: f, needed: true } }
 if (a === "strainer") { const needed = (u.s.k ?? 1) < 0.9; u.s.k = 1; return { fixed: null, needed } }
 return { fixed: null, needed: false }
}
