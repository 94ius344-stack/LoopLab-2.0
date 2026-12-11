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
import { compOf, feedPH } from "../core/substances.js";
import { neutralise } from "../core/reactions.js";
import { equip } from "../equipment/registry.js";

/* Heat capacity travels with the liquid: feeds set it, vessels and junctions mix it (volume-weighted, 1 kg/L). */
/* A feed whose composition holds a strong acid or base takes its pH from that composition, so pH and concentrations agree. */
const propsOf = u => u.type === "cstr" ? { T: u.s.o.T, c: u.s.o.c, x: u.s.o.x, cp: u.s.o.cp } : u.type === "feed" ? { T: u.p.T, c: cOf(feedPH(u)), x: u.p.x, cp: u.p.cp || 4.18 } : { T: u.s.T, c: u.s.c, x: u.s.x, cp: u.s.cp || 4.18 };
/* Concentrations, mol/L: pr.cq = {substance: value}. Only present on sheets with chemistry. Never changed in place. */
const concOf = u => u.type === "feed" ? compOf(u) : u.type === "cstr" ? u.s.o.cq : u.s.cq || {};

/** Index of the item that sets the flow in a capped segment: last running PD pump, or −1 (the fixed-flow feed). */
function slackIndex(g) { let k = -1; g.items.forEach((it, i) => { const e = it.el; if (e && (g.starved ? e.type === "pump" || e.type === "comp" : e.type === "pump" && e.p.st === "pd") && pumpRunning(e)) k = i }); return k }
/** Contents of a pipe (dynamic model): a mixed volume V. What leaves in a step is what was in it, so heat, acid/base and
    tracer are conserved exactly. Returns the leaving properties; pass 2 takes in the new liquid. */
function pipeHold(st, F, pr, pm, pass, dt) {
 const z = st.s; if (!z.h) { z.T = pr.T; z.c = pr.c; z.x = pr.x; z.cp = pr.cp; if (pr.cq) z.cq = pr.cq; z.h = true; return }
 const o = { T: z.T, c: z.c, x: z.x, cp: z.cp }, Q = pr.cq; if (Q) { if (!z.cq) z.cq = Q; o.cq = z.cq }
 if (pass === 2 && F > 0) {
  const a = Math.min(1, F * dt / Math.max(0.5, st.vol ?? DYN.pipe)), cp = z.cp + a * (pr.cp - z.cp);
  z.T = pr.cp === z.cp ? z.T + a * (pr.T - z.T) : (z.cp * z.T + a * (pr.cp * pr.T - z.cp * z.T)) / cp; z.cp = cp; z.x += a * (pr.x - z.x);
  if (Q) { const q = {}; for (const k in z.cq) q[k] = z.cq[k] * (1 - a); for (const k in Q) q[k] = (q[k] || 0) + a * Q[k]; z.cq = q }
  if (pr.c !== z.c) { const m = toMix(pm, z.c); z.c = fromMix(pm, m + a * (toMix(pm, pr.c) - m)) }
 }
 Object.assign(pr, o)
}
/** Pressure needed at the entry of item k+1 so the segment ends exactly at PB (display pass, capped segments). */
function pressureAfter(g, k) {
 let P = PB(g);
 for (let i = g.items.length - 1; i > k; i--) {
  const it = g.items[i]; if (it.st) { P += g.F / GPIPE; continue } const e = it.el, m = equip(e.type);
  if (m && m.drop) P += m.drop(e, g.F, g);
  else if (e.type === "psv") P += valveDrop(e, g.F, g);
  else if (e.type === "filter") P += strainerDrop(e, g.F);
  else if ((e.type === "pump" || e.type === "comp") && pumpRunning(e) && e.p.st !== "pd") P -= pumpRise(e, g.F)
 }
 return P
}

/** Jacket of a reactor: the line leaves at the temperature of the jacket, which the reactor model calculates from what came in. */
function jacket(z, F, pr) { z.jF = F; z.jT = pr.T; z.jcp = pr.cp || 4.18; pr.T = z.Tj }
export function propagate(segs, juncs, io, dt, model, sp = []) {
 const chem = sp.length > 0, pm = model && model.pH, dyn = !!(model && model.dyn);
 for (let pass = 0; pass < 3; pass++) {
  for (const g of segs) {
   const pr = { ...propsOf(g.a.u) }; if (chem) pr.cq = concOf(g.a.u);
   // Capped segments (fixed-flow feed or PD pump): the cap, not the source pressure, sets the flow, so
   // pressures downstream of the slack element are computed back from the outlet. (v1 showed the nominal
   // 40 bar source / ignored the PD pump rise.) Uncapped segments are computed exactly as in v1.
   const slack = g.capped ? slackIndex(g) : -2;
   let P = slack === -1 ? pressureAfter(g, -1) : PA(g);
   g.items.forEach((it, idx) => {
    if (it.st) { const z = it.st.s; z.F = g.F; if (dyn) pipeHold(it.st, g.F, pr, pm, pass, dt); else { z.T = pr.T; z.c = pr.c; z.x = pr.x; if (chem) z.cq = pr.cq } z.P = P; P -= g.F / GPIPE }
    else {
     const e = it.el, m = equip(e.type); if (it.side === "j") { jacket(e.s, g.F, pr); return } e.s.F = g.F;
     if (m && m.drop) { const d = m.drop(e, g.F, g); e.s.dP = d; P -= d }
     else if (e.type === "psv") { const d = valveDrop(e, g.F, g); e.s.dP = d; P -= d }
     else if (e.type === "pump" || e.type === "comp") { if (pumpRunning(e) && e.p.st !== "pd") P += pumpRise(e, g.F) }
     else if (e.type === "filter") { const d = strainerDrop(e, g.F); e.s.dP = d; P -= d }
     else applyHeat(e, it, g, pr, pass, dt, dyn);
     if (idx === slack) P = pressureAfter(g, idx);
    }
   });
   g.out = pr
  }
  for (const j of juncs) {
   let F = 0, T = 0, H = 0, c = 0, x = 0, cp = 0, same = true; const cp0 = j.s.cp || 4.18;
   for (const g of io[j.id].ins) { const ci = g.out.cp || 4.18; F += g.F; T += g.F * g.out.T; H += g.F * ci * g.out.T; c += g.F * toMix(pm, g.out.c); x += g.F * g.out.x; cp += g.F * ci; if (ci !== cp0) same = false }
   // liquids of different heat capacity mix by heat, not by volume (energy balance); with one heat capacity both are the same
   if (F > 1e-6) { j.s.T = same ? T / F : H / cp; j.s.c = fromMix(pm, c / F); j.s.x = x / F; if (!same) j.s.cp = cp / F;
    if (chem) { const q = {}; for (const k of sp) { let a = 0; for (const g of io[j.id].ins) a += g.F * (g.out.cq[k] || 0); q[k] = a / F } const h = neutralise(q); if (h) j.s.T += h / (j.s.cp || 4.18); j.s.Qn = h * F; j.s.cq = q } }
  }
 }
}
