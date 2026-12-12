/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* One simulation step (explicit Euler, default dt = 0.1 s):
   0 faults: mark active ones, draw their random numbers (seeded)
   1 signal blocks (topological order, using last step's process values)
   2 final elements read their signals (valve position, pump speed, duty, trip demand)
   3 conductances → junction pressures → segment flows
   4 stream properties and display pressures
   5 vessel holdups
   6 guards, advance time */
import { extCtl } from "./autoctl.js";
import { clamp } from "./constants.js";
import { compile, sig } from "./compile.js";
import { evalSig } from "../control/signal-blocks.js";
import { conductances, solveJunctions, segmentFlows } from "../physics/flow-solver.js";
import { propagate } from "../physics/streams.js";
import { integrateVessels, guards, repairs } from "../physics/vessels.js";
export { repairs };
import { prepass, pumpTripped, failed } from "./faults.js";
import { utilOff } from "./rules.js";
import { DYN } from "./models.js";
import { balanceFlows } from "../physics/flow-solver.js";
import { pumpRunning } from "../physics/pumps.js";
import { rearm } from "../safety/trips.js";
import { TYPES } from "./types.js";
import { FIREBOX } from "../physics/coil.js";

import { toward } from "../equipment/common.js";
import { equip } from "../equipment/registry.js";
import { materialOf, sourcesOf } from "./materials.js";
import { kindOf, kindOfMix } from "../physics/coil.js";

/** Boiling model: what each heater and furnace heats ("boil", "coke" or ""), from the fluids of the sources that reach it.
    Kept per compiled sheet and worked out again when a source changes its fluid. */
function coilKinds(fs, cmp) {
 const key = fs.units.filter(u => u.type === "feed").map(u => `${u.id}:${u.p.chem || ""}:${u.p.mat || ""}:${u.p.ico || ""}`).join("|");
 if (!cmp.kinds || cmp.kinds.key !== key) { const m = new Map(); for (const u of fs.units) if (u.type === "heater" || u.type === "furnace") m.set(u, kindOfMix(sourcesOf(fs, u.id).map(f => kindOf(materialOf(f), f.p)))); cmp.kinds = { key, m } }
 for (const [u, k] of cmp.kinds.m) u.s.kind = k
}

/** Final elements: apply signal inputs, trip demand (ts > 50 % ⇒ safe state), faults and utilities. With the dynamic
    equipment model valves travel and machines run up and down; otherwise they follow at once. */
/** Built-in temperature control (core/autoctl.js): the demand to use, or undefined. A controller wired to the unit locks it off. */
function auto(fs, u) {
 if (u.p.ctl !== "T") { delete u.s.ext; delete u.s.dem; delete u.s.I; return undefined }
 const x = extCtl(fs, u); if (x) { u.s.ext = x; delete u.s.dem; delete u.s.I; return undefined } delete u.s.ext; return u.s.dem;
}
/** Seconds the duty pump must run again before its standby pump returns to standby (no flicker while it runs up). */
const STANDBY_BACK = 10;
const MOVER = u => u && (u.type === "pump" || u.type === "comp");
/** The unit where the line through u ends, upstream (up) or downstream, passing valves, check valves and strainers. */
function lineEnd(fs, cmp, u, up) {
 let x = u;
 for (let n = 0; n < 8; n++) { const s = fs.streams.find(s => up ? s.b[0] === x.id : s.a[0] === x.id); const y = s && cmp.U[up ? s.a[0] : s.b[0]]; if (!y) return null; if (!TYPES[y.type] || !TYPES[y.type].inline || MOVER(y)) return y.id; x = y }
 return null;
}
/** The pump that u backs up: the one chosen in "Standby for" ({ d, set: true }); otherwise, for a pump with an automatic
    start (run input wired), the single pump in parallel with it (same suction and discharge) that has none ({ d, set: false }). */
function dutyOf(fs, cmp, u) {
 if (u.p.duty && u.p.duty !== u.id) return MOVER(cmp.U[u.p.duty]) ? { d: cmp.U[u.p.duty], set: true } : null;
 const M = cmp.duty || (cmp.duty = new Map()); if (M.has(u.id)) return M.get(u.id);
 let r = null; const has = x => !!cmp.sigIn[x.id + ":run"];
 if (has(u)) { const a = lineEnd(fs, cmp, u, true), b = lineEnd(fs, cmp, u, false); if (a && b) { const P = fs.units.filter(x => x !== u && MOVER(x) && !has(x) && lineEnd(fs, cmp, x, true) === a && lineEnd(fs, cmp, x, false) === b); if (P.length === 1) r = { d: P[0], set: false } } }
 M.set(u.id, r); return r;
}
function actuate(fs, cmp, dt) {
 const dyn = !!cmp.model.dyn, noAir = utilOff(fs, "air"), noPower = utilOff(fs, "power"), noCw = utilOff(fs, "cw");
 const c = { fs, cmp, dt, dyn, noAir, noPower, noCw, sig: (u, port) => sig(cmp, u, port), auto: u => auto(fs, u) };
 for (const u of fs.units) {
  const ts = sig(cmp, u, "ts"); u.s.trip = ts !== undefined && ts > 50;
  const m = equip(u.type);
  if (m && m.actuate) m.actuate(u, c);
  else if (u.type === "pump" || u.type === "comp") {
   const was = cmp.wasOn || (cmp.wasOn = new Map()); if (was.get(u.id) && !u.p.on) rearm(cmp, u); was.set(u.id, !!u.p.on);   // Stop re-arms the auto-start
   if (pumpTripped(u) || noPower) u.s.trip = true; const v = sig(cmp, u, "op"), r = sig(cmp, u, "run"), cmd = clamp(v === undefined ? (u.p.spd ?? 100) : v, 0, 100);
   if (r === undefined) delete u.s.run; else u.s.run = r > 50;                     // a wired run command starts and stops it; "on" then means available
   const D = dutyOf(fs, cmp, u);                                                    // the duty pump this one backs up
   if (D) {
    const up = !!(D.d.s.out && D.d.s.out.rs > 50), T = cmp.dutyT || (cmp.dutyT = new Map()), t0 = T.get(u.id) || 0, t = up ? t0 + dt : 0; T.set(u.id, t);
    if (t0 < STANDBY_BACK && t >= STANDBY_BACK) rearm(cmp, u);                     // the duty pump has run again long enough: release a latched start
    // chosen in "Standby for": also starts by itself while the duty pump is down. Found by layout: only the release above.
    if (D.set) { const r2 = sig(cmp, u, "run"); u.s.run = !up || (r2 !== undefined && r2 > 50) }
    else if (t0 < STANDBY_BACK && t >= STANDBY_BACK) { const r2 = sig(cmp, u, "run"); if (r2 !== undefined) u.s.run = r2 > 50 }
   }
   if (dyn) { u.s.dyn = true; u.s.spd = toward(u.s.spd, u.p.on && !u.s.trip && u.s.run !== false ? cmd : 0, 100 / Math.max(0.1, u.p.ramp ?? DYN.ramp), dt) } else { delete u.s.dyn; u.s.spd = cmd }
   u.s.out = { rs: pumpRunning(u) ? 100 : 0 }
  }
  else if (u.type === "furnace" && u.p.fuel) {      // Fuel on: the fuel that arrives sets the firing; without fuel it cannot fire
   auto(fs, u); const flame = !u.s.trip && !failed(u, "flame") && !u.s.boom; u.s.hold = !flame; const F = cmp.io[u.id].ins.filter(g => g.b.port === "fuel").reduce((a, g) => a + g.F, 0);
   u.s.fuel = F; u.s.q = flame ? clamp(F / Math.max(1e-6, u.p.Ffull ?? 1) * 100, 0, 100) : 0; u.s.raw = !flame && !u.s.boom && F > 0.01 * (u.p.Ffull ?? 1);
   if (cmp.model.boil) {                                    // unburnt fuel in the firebox (physics/coil.js FIREBOX)
    const ub = u.s.ub || 0, Ff = Math.max(1e-6, u.p.Ffull ?? 1);
    if (flame && ub > FIREBOX.lim) { u.s.boom = true; u.s.fail = true; u.s.q = 0; u.s.hold = true }
    u.s.ub = flame && !u.s.boom ? 0 : Math.max(0, ub + (F / Ff - ub / FIREBOX.purge) * dt);
   }
   u.s.out = { fl: flame && !u.s.boom ? 100 : 0 }
  }
  else if (u.type === "heater" || u.type === "cooler" || u.type === "furnace") { const d = auto(fs, u), v = d !== undefined ? d : sig(cmp, u, "q"); const off = u.s.trip || failed(u, "hfail") || failed(u, "flame") || (u.type === "heater" && u.p.st !== "steam" && noPower) || (u.type === "cooler" && (u.p.st === "air" ? noPower : noCw)); u.s.hold = off; u.s.q = off ? 0 : clamp(v === undefined ? u.p.q : v, 0, 100); if (u.type === "furnace") { delete u.s.fuel; delete u.s.raw; u.s.out = { fl: off ? 0 : 100 } } }
  else if (u.type === "feed") { if (cmp.cws.has(u.id)) u.s.cut = noCw }            // sheets with a reactor: its cooling water comes from a source
  else if (u.type === "cstr") {   // stirrer: run switch, speed, trip, motor fault, power
   if (noPower || failed(u, "sfail")) u.s.trip = true; const v = sig(cmp, u, "op"), to = u.p.on && !u.s.trip ? clamp(v === undefined ? u.p.spd : v, 0, 100) : 0;
   u.s.spd = dyn ? toward(u.s.spd, to, 100 / DYN.ramp, dt) : to; u.s.out = { rs: u.s.spd > 1 ? 100 : 0 }; u.s.jF = 0
  }
 }
}

export function step(fs, cmp, dt) {
 prepass(fs);
 for (const u of cmp.order) evalSig(cmp, u, dt);
 actuate(fs, cmp, dt);
 if (cmp.model.boil) coilKinds(fs, cmp);
 const { segs, juncs, io } = cmp;
 conductances(segs, dt, !!cmp.model.dyn);
 solveJunctions(juncs, io);
 segmentFlows(segs);
 balanceFlows(fs, cmp, dt);
 propagate(segs, juncs, io, dt, cmp.model, cmp.sp);
 integrateVessels(fs, io, dt, cmp.model, cmp.sp);
 guards(fs);
 fs.t += dt
}
export function run(fs, cmp, secs, dt) { dt = dt || 0.1; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) step(fs, cmp, dt) }
/** Run to (near) steady state and reset the clock to 0. */
export function settle(fs, secs) { const c = compile(fs); run(fs, c, secs || 600, 0.1); fs.t = 0 }
