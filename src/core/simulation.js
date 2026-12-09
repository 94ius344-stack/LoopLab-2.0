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
import { clamp } from "./constants.js";
import { compile, sig } from "./compile.js";
import { evalSig } from "../control/signal-blocks.js";
import { conductances, solveJunctions, segmentFlows } from "../physics/flow-solver.js";
import { propagate } from "../physics/streams.js";
import { integrateVessels, guards } from "../physics/vessels.js";
import { prepass, valveFault, pumpTripped } from "./faults.js";

/** Final elements: apply signal inputs and trip demand (ts > 50 % ⇒ safe state). */
function actuate(fs, cmp) {
 for (const u of fs.units) {
  const ts = sig(cmp, u, "ts"); u.s.trip = ts !== undefined && ts > 50;
  if (u.type === "valve") { const v = sig(cmp, u, "op"); let o = clamp(v === undefined ? u.p.open : v, 0, 100); if (u.p.st === "xv") o = o > 50 ? 100 : 0; if (u.p.st === "check" || u.p.st === "orifice") o = 100; const cmd = u.s.trip ? (u.p.fail === "FO" ? 100 : 0) : o; u.s.open = u.fault && u.s.fon ? valveFault(u, cmd) : cmd }
  else if (u.type === "pump" || u.type === "comp") { if (pumpTripped(u)) u.s.trip = true; const v = sig(cmp, u, "op"); u.s.spd = clamp(v === undefined ? (u.p.spd ?? 100) : v, 0, 100) }
  else if (u.type === "heater" || u.type === "cooler" || u.type === "furnace") { const v = sig(cmp, u, "q"); u.s.q = u.s.trip ? 0 : clamp(v === undefined ? u.p.q : v, 0, 100) }
  else if (u.type === "tank") { const v = u.p.heater ? sig(cmp, u, "q") : undefined; u.s.q = u.p.heater ? clamp(v === undefined ? u.p.q : v, 0, 100) : 0 }
 }
}

export function step(fs, cmp, dt) {
 prepass(fs);
 for (const u of cmp.order) evalSig(cmp, u, dt);
 actuate(fs, cmp);
 const { segs, juncs, io } = cmp;
 conductances(segs, dt);
 solveJunctions(juncs, io);
 segmentFlows(segs);
 propagate(segs, juncs, io, dt, cmp.model);
 integrateVessels(fs, io, dt, cmp.model);
 guards(fs);
 fs.t += dt
}
export function run(fs, cmp, secs, dt) { dt = dt || 0.1; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) step(fs, cmp, dt) }
/** Run to (near) steady state and reset the clock to 0. */
export function settle(fs, secs) { const c = compile(fs); run(fs, c, secs || 600, 0.1); fs.t = 0 }
