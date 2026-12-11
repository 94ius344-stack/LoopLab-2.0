/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Holdup balances for tanks (liquid, open) and drums (gas, linear capacitance C L/bar).
   Tank: dV/dt = Fin − Fout; perfectly mixed T, c, x, cp (density 1 kg/L); optional heater; overflow spills; boils at 100 °C
   (excess sensible heat evaporates water, latent heat 2257 kJ/kg).
   Drum: dP/dt = (Fin − Fout)/C; ruptures above 1.5 × MAWP. Known limitation: not a gas law. */
import { PATM, clamp } from "../core/constants.js";
import { vmax } from "../core/model.js";
import { initReactor } from "./reactor.js";
import { toMix, fromMix } from "../core/models.js";
import { failed } from "../core/faults.js";
import { stepReactor } from "./reactor.js";
import { neutralise } from "../core/reactions.js";
import { oversat } from "../core/substances.js";

/** sp: substances on the sheet (compile.js). Without any, concentrations are not calculated at all. */
export function integrateVessels(fs, io, dt, model, sp = []) {
 const pm = model && model.pH, chem = sp.length > 0;
 for (const u of fs.units) {
  if (u.type === "cstr") { stepReactor(u, io[u.id], sp, dt, pm); continue }
  if (u.type !== "tank" && u.type !== "drum") continue; const s = u.s; let Fin = 0, Fout = 0, aT = 0, ac = 0, ax = 0, acp = 0, same = true; const cp0 = s.cp || 4.18;
  for (const g of io[u.id].ins) { Fin += g.F; aT += g.F * g.out.T; ac += g.F * toMix(pm, g.out.c); ax += g.F * g.out.x; const cpi = g.out.cp || 4.18; acp += g.F * cpi; if (cpi !== cp0) same = false }
  for (const g of io[u.id].outs) Fout += g.F;
  s.Fin = Fin; s.Fout = Fout;
  // mixing volume (floored so an almost empty vessel stays numerically stable)
  const V = u.type === "tank" ? Math.max(s.V, 20) : Math.max(u.p.C * s.P, 5);
  // T: well mixed; when inflows carry a different cp the temperature mixes by heat capacity (energy balance)
  if (same) s.T += (aT - Fin * s.T) / V * dt;
  else { let aH = 0; for (const g of io[u.id].ins) aH += g.F * (g.out.cp || 4.18) * g.out.T; s.T += (aH - acp * s.T) / (cp0 * V) * dt; s.cp = cp0 + (acp - Fin * cp0) / V * dt }
  const cm = toMix(pm, s.c); s.c = fromMix(pm, cm + (ac - Fin * cm) / V * dt); s.x += (ax - Fin * s.x) / V * dt;
  // amounts are kept exactly: divided by the volume after the step, not before; never below what flows in, so it cannot overshoot
  if (chem) { const q = {}, Vq = u.type === "tank" ? Math.max(s.V + (Fin - Fout) * dt, Fin * dt, 1e-9) : V; for (const k of sp) { const c = s.cq && s.cq[k] || 0; let a = 0; for (const g of io[u.id].ins) a += g.F * (g.out.cq && g.out.cq[k] || 0); q[k] = c + (a - Fin * c) / Vq * dt } const h = neutralise(q); if (h) s.T += h / (s.cp || 4.18); s.cq = q; s.sat = oversat(q) }
  if (u.type === "tank") {
   const cp = s.cp || 4.18;
   if (u.p.heater) s.T += u.p.Qmax * s.q / 100 / (cp * V) * dt; s.boil = s.T > 100; if (s.boil) { const V0 = s.V; s.V = Math.max(0, s.V - (s.T - 100) * cp * V / 2257); s.evap = (s.evap || 0) + V0 - s.V; s.T = 100; if (chem && s.V > 20) for (const k of sp) s.cq[k] *= V0 / s.V }
   s.V += (Fin - Fout) * dt; if (u.fault && failed(u, "vleak")) { const l = Math.min(Math.max(0, s.V), u.fault.rate * dt); s.V -= l; s.leak = (s.leak || 0) + l } const Vm = vmax(u); s.over = s.V >= Vm; if (s.V > Vm) { s.spill = (s.spill || 0) + (s.V - Vm); s.V = Vm } if (s.V < 0) s.V = 0; s.empty = s.V <= 0.5
  }
  else { if (s.rup) { s.vent = (s.vent || 0) + (Fin - Fout) * dt + u.p.C * (s.P - PATM); s.P = PATM } else { s.P = clamp(s.P + (Fin - Fout) / u.p.C * dt, 0.05, 200); if (u.p.mawp > 0 && s.P - PATM > 1.5 * u.p.mawp) s.rup = true } }
 }
}
/** NaN/Infinity guards: keep a bad input from poisoning the whole run. */
export function guards(fs) {
 for (const u of fs.units) { const s = u.s; if (u.type === "pid" && !isFinite(s.I)) s.I = u.p.op; if (u.type === "tank" && !isFinite(s.V)) s.V = 0; if (u.type === "cstr" && !(isFinite(s.V) && isFinite(s.T) && isFinite(s.Tj))) initReactor(u); if ((u.type === "tank" || u.type === "drum") && !isFinite(s.T)) s.T = 20; if (u.type === "drum" && !isFinite(s.P)) s.P = PATM }
}
