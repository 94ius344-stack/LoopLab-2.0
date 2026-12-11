/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Mixing in a vessel that holds liquid or gas (tank, gas drum): one step of the well-mixed balances.
   T: well mixed; when inflows carry a different cp the temperature mixes by heat capacity (energy balance).
   pH variable and tracer mix by volume. Concentrations are kept as amounts, divided by the volume after the step;
   strong acid and base neutralise and their heat goes into the contents. Density 1 kg/L.
   V is the mixing volume (floored by the caller so an almost empty vessel stays stable); vq(Fin, Fout) the volume the
   amounts are divided by, V when absent. Returns the totals the vessel needs for the rest of its step. */
import { toMix, fromMix } from "../core/models.js";
import { neutralise } from "../core/reactions.js";
import { teq } from "./water.js";
/* Steam in an inflow (boiling model) brings its heat content teq: it condenses into the contents, and the vessel boils
   off what is too much (tank: physics at 100 °C). Without steam teq is the temperature. */

export function mixHoldup(u, io, dt, pm, sp, V, vq) {
 const s = u.s, chem = sp.length > 0; let Fin = 0, Fout = 0, aT = 0, ac = 0, ax = 0, acp = 0, same = true; const cp0 = s.cp || 4.18;
 for (const g of io.ins) { Fin += g.F; aT += g.F * teq(g.out); ac += g.F * toMix(pm, g.out.c); ax += g.F * g.out.x; const cpi = g.out.cp || 4.18; acp += g.F * cpi; if (cpi !== cp0) same = false }
 for (const g of io.outs) Fout += g.F;
 s.Fin = Fin; s.Fout = Fout;
 if (same) s.T += (aT - Fin * s.T) / V * dt;
 else { let aH = 0; for (const g of io.ins) aH += g.F * (g.out.cp || 4.18) * teq(g.out); s.T += (aH - acp * s.T) / (cp0 * V) * dt; s.cp = cp0 + (acp - Fin * cp0) / V * dt }
 const cm = toMix(pm, s.c); s.c = fromMix(pm, cm + (ac - Fin * cm) / V * dt); s.x += (ax - Fin * s.x) / V * dt;
 // amounts are kept exactly: divided by the volume after the step, not before; never below what flows in, so it cannot overshoot
 if (chem) { const q = {}, Vq = vq ? vq(Fin, Fout) : V; for (const k of sp) { const c = s.cq && s.cq[k] || 0; let a = 0; for (const g of io.ins) a += g.F * (g.out.cq && g.out.cq[k] || 0); q[k] = c + (a - Fin * c) / Vq * dt } const h = neutralise(q); if (h) s.T += h / (s.cp || 4.18); s.cq = q }
 return { Fin, Fout, aT, V }
}
