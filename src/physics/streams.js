/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Carries flow, temperature, composition and pressure along each segment and mixes them at junctions.
   Three passes so exchanger sides and junctions see each other's latest values (pass 2 commits lags). */
import { GPIPE, cOf } from "../core/constants.js";
import { PA, PB } from "./flow-solver.js";
import { valveDrop, strainerDrop } from "./valves.js";
import { pumpRise, pumpRunning } from "./pumps.js";
import { applyHeat } from "./heat-transfer.js";
import { toMix, fromMix, DYN } from "../core/models.js";

/* Heat capacity travels with the liquid: feeds set it, vessels and junctions mix it (volume-weighted, 1 kg/L). */
const propsOf = u => u.type === "feed" ? { T: u.p.T, c: cOf(u.p.pH), x: u.p.x, cp: u.p.cp || 4.18 } : { T: u.s.T, c: u.s.c, x: u.s.x, cp: u.s.cp || 4.18 };

/** Index of the item that sets the flow in a capped segment: last running PD pump, or −1 (the fixed-flow feed). */
function slackIndex(g) { let k = -1; g.items.forEach((it, i) => { const e = it.el; if (e && (g.starved ? e.type === "pump" || e.type === "comp" : e.type === "pump" && e.p.st === "pd") && pumpRunning(e)) k = i }); return k }
/** Contents of a pipe (dynamic model): a mixed volume V. What leaves in a step is what was in it, so heat, acid/base and
    tracer are conserved exactly. Returns the leaving properties; pass 2 takes in the new liquid. */
function pipeHold(st, F, pr, pm, pass, dt) {
 const z = st.s; if (!z.h) { z.T = pr.T; z.c = pr.c; z.x = pr.x; z.cp = pr.cp; z.h = true; return }
 const o = { T: z.T, c: z.c, x: z.x, cp: z.cp };
 if (pass === 2 && F > 0) {
  const a = Math.min(1, F * dt / Math.max(0.5, st.vol ?? DYN.pipe)), cp = z.cp + a * (pr.cp - z.cp);
  z.T = pr.cp === z.cp ? z.T + a * (pr.T - z.T) : (z.cp * z.T + a * (pr.cp * pr.T - z.cp * z.T)) / cp; z.cp = cp; z.x += a * (pr.x - z.x);
  if (pr.c !== z.c) { const m = toMix(pm, z.c); z.c = fromMix(pm, m + a * (toMix(pm, pr.c) - m)) }
 }
 Object.assign(pr, o)
}
/** Pressure needed at the entry of item k+1 so the segment ends exactly at PB (display pass, capped segments). */
function pressureAfter(g, k) {
 let P = PB(g);
 for (let i = g.items.length - 1; i > k; i--) {
  const it = g.items[i]; if (it.st) { P += g.F / GPIPE; continue } const e = it.el;
  if (e.type === "valve" || e.type === "psv") P += valveDrop(e, g.F, g);
  else if (e.type === "filter") P += strainerDrop(e, g.F);
  else if ((e.type === "pump" || e.type === "comp") && pumpRunning(e) && e.p.st !== "pd") P -= pumpRise(e, g.F)
 }
 return P
}

export function propagate(segs, juncs, io, dt, model) {
 const pm = model && model.pH, dyn = !!(model && model.dyn);
 for (let pass = 0; pass < 3; pass++) {
  for (const g of segs) {
   const pr = { ...propsOf(g.a.u) };
   // Capped segments (fixed-flow feed or PD pump): the cap, not the source pressure, sets the flow, so
   // pressures downstream of the slack element are computed back from the outlet. (v1 showed the nominal
   // 40 bar source / ignored the PD pump rise.) Uncapped segments are computed exactly as in v1.
   const slack = g.capped ? slackIndex(g) : -2;
   let P = slack === -1 ? pressureAfter(g, -1) : PA(g);
   g.items.forEach((it, idx) => {
    if (it.st) { const z = it.st.s; z.F = g.F; if (dyn) pipeHold(it.st, g.F, pr, pm, pass, dt); else { z.T = pr.T; z.c = pr.c; z.x = pr.x } z.P = P; P -= g.F / GPIPE }
    else {
     const e = it.el; e.s.F = g.F;
     if (e.type === "valve" || e.type === "psv") { const d = valveDrop(e, g.F, g); e.s.dP = d; P -= d }
     else if (e.type === "pump" || e.type === "comp") { if (pumpRunning(e) && e.p.st !== "pd") P += pumpRise(e, g.F) }
     else if (e.type === "filter") { const d = strainerDrop(e, g.F); e.s.dP = d; P -= d }
     else applyHeat(e, it, g, pr, pass, dt, dyn);
     if (idx === slack) P = pressureAfter(g, idx);
    }
   });
   g.out = pr
  }
  for (const j of juncs) {
   let F = 0, T = 0, c = 0, x = 0, cp = 0, same = true; const cp0 = j.s.cp || 4.18;
   for (const g of io[j.id].ins) { F += g.F; T += g.F * g.out.T; c += g.F * toMix(pm, g.out.c); x += g.F * g.out.x; cp += g.F * (g.out.cp || 4.18); if ((g.out.cp || 4.18) !== cp0) same = false }
   if (F > 1e-6) { j.s.T = T / F; j.s.c = fromMix(pm, c / F); j.s.x = x / F; if (!same) j.s.cp = cp / F }
  }
 }
}
