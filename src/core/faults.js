/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Instrument failures and equipment faults.
   A fault sits on a unit as  u.fault = { k, at, ...params }  and is active once fs.t >= at.
   Every step, prepass() marks active faults (u.s.fon) and draws any random numbers they need from the
   sheet's seeded generator (fs.rng), in unit order, so a run replays exactly from its seed.
   With no faults on the sheet nothing here changes the simulation (the v1 baseline still matches).

   Instrument failures change the MEASURED value (u.s.v); the true value stays in u.s.tv.
   Controllers, alarms and trips all act on the measured value, as in a real plant.

   Equipment models:
   - stuck:    valve holds the position it had when the fault started
   - leak:     valve passes leak % of full conductance even when shut
   - stiction: Choudhury two-parameter model, S = deadband + stickband (%), J = slip jump (%)
   - ptrip:    pump stops (motor trip)
   - cav:      pump head falls to (1 − loss) with ±5 % random fluctuation
   - block:    strainer fouls x times faster than normal
   - cwfail:   cooler duty falls to (1 − loss) of normal
   - foul:     exchanger UA decays toward min × UA with time constant tau (s)
   - sfail:    the stirrer motor of a reactor stops
   - jfoul:    heat transfer of a reactor jacket decays in the same way as foul
   - air:      a control valve goes to its fail position
   - ctrip, hfail, flame: compressor stops; heater or burner gives no duty
   - vleak:    a tank loses rate L/s to the surroundings while it holds liquid
   - supply:   a source delivers nothing
   - chold, cfail: the controller output stays where it was, or falls to 0 % */
import { clamp } from "./constants.js";
import { createRng, seedState } from "./rng.js";
import { signalOf } from "./models.js";

/** Fault classes, by the unit type they apply to. Labels are used by the diagnosis form. */
export const FAULTS = {
 frozen:   { on: "tx", l: "Frozen reading", p: {} },
 drift:    { on: "tx", l: "Drifting reading", p: { rate: 1 } },          // engineering units per minute
 noise:    { on: "tx", l: "Noisy reading", p: { sd: 3 } },               // % of span, 1 σ
 loss:     { on: "tx", l: "Signal lost (BAD)", p: {} },
 oor:      { on: "tx", l: "Out of range", p: { dir: 1 } },               // 1 high, −1 low
 cal:      { on: "tx", l: "Calibration error", p: { gain: 1, off: 0 } },
 range:    { on: "tx", l: "Wrong range", p: { hi: 200 } },               // transmitter really ranged 0…hi
 stuck:    { on: "valve", l: "Valve stuck", p: {} },
 leak:     { on: "valve", l: "Valve passing (leaks when shut)", p: { leak: 15 } },
 stiction: { on: "valve", l: "Valve sticking (stiction)", p: { S: 3, J: 1 } },
 ptrip:    { on: "pump", l: "Pump tripped", p: {} },
 cav:      { on: "pump", l: "Pump cavitating", p: { loss: 0.45 } },
 block:    { on: "filter", l: "Strainer blocking", p: { x: 400 } },
 cwfail:   { on: "cooler", l: "Cooling water failure", p: { loss: 0.85 } },
 foul:     { on: "hx", l: "Exchanger fouling", p: { min: 0.3, tau: 600 } },
 air:      { on: "valve", l: "Actuator air lost", p: {} },
 ctrip:    { on: "comp", l: "Compressor tripped", p: {} },
 hfail:    { on: "heater", l: "Heater failed", p: {} },
 flame:    { on: "furnace", l: "Burner flame lost", p: {} },
 impinge:  { on: "furnace", l: "Flame touching the tubes", p: {} },   // a hot spot on the coil (physics/coil.js); boiling-and-coking model only
 sfail:    { on: "cstr", l: "Stirrer stopped", p: {} },
 jfoul:    { on: "cstr", l: "Dirty jacket", p: { min: 0.3, tau: 600 } },
 vleak:    { on: "tank", l: "Vessel leaking", p: { rate: 1 } },           // L/s
 supply:   { on: "feed", l: "Supply lost", p: {} },
 chold:    { on: "pid", l: "Controller output frozen", p: {} },
 cfail:    { on: "pid", l: "Controller failed (output 0 %)", p: {} }
};
export const faultsFor = type => Object.entries(FAULTS).filter(([, f]) => f.on === type).map(([k, f]) => ({ k, l: f.l }));

/** Put a fault on a unit (replaces any existing one). */
export function setFault(u, k, at, params) {
 if (!FAULTS[k] || FAULTS[k].on !== u.type) throw new Error(`fault ${k} does not apply to ${u.type}`);
 u.fault = { k, at: at || 0, ...FAULTS[k].p, ...(params || {}) }; clearFaultState(u); return u.fault
}
/** A technician fixes the unit: the fault is removed and its captured state cleared. */
export function repair(u) { delete u.fault; clearFaultState(u); if (u.type === "filter" && u.s) u.s.k = 1 }
function clearFaultState(u) { const s = u.s || (u.s = {}); for (const k of ["fon", "fage", "fnz", "fv", "fpos", "sx", "sxs", "sstk", "sd", "sdir", "slu", "fua", "fop"]) delete s[k] }

/** Marks active faults and draws their random numbers, and those of noisy transmitters (s.nz). Called once per step before
    anything else. Without faults and noise nothing is drawn. */
export function prepass(fs) {
 let rng = null; const draw = () => { if (!rng) { if (!Array.isArray(fs.rng)) fs.rng = seedState(fs.seed ?? 1); rng = createRng(fs.rng) } return rng.normal() };
 for (const u of fs.units) {
  if (u.type === "tx" && signalOf(fs.model, u).noise > 0) u.s.nz = draw();
  const f = u.fault; if (!f) continue; const s = u.s;
  const on = fs.t >= (f.at || 0); s.fon = on; if (!on) continue; s.fage = fs.t - (f.at || 0);
  if (f.k === "noise" || f.k === "cav") s.fnz = draw();
  if (f.k === "foul" || f.k === "jfoul") s.fua = 1 - (1 - f.min) * (1 - Math.exp(-s.fage / Math.max(1, f.tau)))
 }
 if (rng) fs.rng = rng.state
}

/* ---------- instruments ---------- */
/** Measured value from the true value tv. Returns {v, bad, oor}. Only called when the fault is active. */
export function measuredOf(u, tv) {
 const f = u.fault, s = u.s, P = u.p, span = Math.max(1e-6, P.hi - P.lo);
 if (tv === undefined || !isFinite(tv)) return { v: tv, bad: true };
 switch (f.k) {
  case "frozen": if (s.fv === undefined) s.fv = tv; return { v: s.fv };
  case "drift": return { v: tv + f.rate * s.fage / 60 };
  case "noise": return { v: tv + f.sd / 100 * span * (s.fnz || 0) };
  case "loss": return { v: undefined, bad: true };
  case "oor": return { v: f.dir < 0 ? P.lo - 0.1 * span : P.hi + 0.1 * span, bad: true, oor: true };
  case "cal": return { v: tv * f.gain + f.off };
  // the transmitter's 4–20 mA really spans lo…f.hi, but the system reads it as lo…hi
  case "range": return { v: P.lo + (tv - P.lo) * (P.hi - P.lo) / Math.max(1e-6, f.hi - P.lo) };
 }
 return { v: tv }
}

/* ---------- equipment ---------- */
/** Valve position after a valve fault, from the commanded position o (%). */
export function valveFault(u, o) {
 const f = u.fault, s = u.s;
 if (f.k === "stuck") { if (s.fpos === undefined) s.fpos = s.open ?? o; return s.fpos }
 if (f.k === "stiction") return stiction(s, o, f.S, f.J);
 return o
}
/** Choudhury et al. two-parameter stiction model. Valve sticks when its input stops or reverses; it moves
    again once the input has moved more than S (after a reversal) or J (same direction), then slips. */
export function stiction(s, o, S, J) {
 if (s.sx === undefined) { s.sx = o; s.sxs = o; s.sstk = true; s.sd = 0; s.sdir = 0; s.slu = o }
 const du = o - s.slu, d = Math.abs(du) < 1e-9 ? 0 : Math.sign(du); s.slu = o;
 if (!s.sstk && (d === 0 || (s.sd !== 0 && d !== s.sd))) { s.sstk = true; s.sxs = o - du; s.sdir = s.sd }
 if (s.sstk) { const e = o - s.sxs, de = Math.sign(e), th = de === s.sdir ? J : S; if (Math.abs(e) > th) { s.sstk = false; s.sx = o - de * (S - J) / 2 } }
 else s.sx = o - d * (S - J) / 2;
 if (d !== 0) s.sd = d;
 return clamp(s.sx, 0, 100)
}
/** Minimum conductance fraction for a passing valve (0 when not leaking). */
export const leakFrac = e => e.fault && e.s.fon && e.fault.k === "leak" ? e.fault.leak / 100 : 0;
export const pumpTripped = e => !!(e.fault && e.s.fon && (e.fault.k === "ptrip" || e.fault.k === "ctrip"));
/** True when fault k is active on unit e. */
export const failed = (e, k) => !!(e.fault && e.s.fon && e.fault.k === k);
/** Head multiplier for a cavitating pump (1 when healthy). */
export const headFactor = e => e.fault && e.s.fon && e.fault.k === "cav" ? Math.max(0.05, (1 - e.fault.loss) * (1 + 0.05 * (e.s.fnz || 0))) : 1;
export const foulRate = e => e.fault && e.s.fon && e.fault.k === "block" ? e.fault.x : 1;
export const coolFactor = e => e.fault && e.s.fon && e.fault.k === "cwfail" ? 1 - e.fault.loss : 1;
export const uaFactor = e => e.fault && e.s.fon && e.fault.k === "foul" ? (e.s.fua ?? 1) : 1;
