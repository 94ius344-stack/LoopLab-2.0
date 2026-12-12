/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
import { coolFactor, uaFactor } from "../core/faults.js";
import { DYN } from "../core/models.js";
import { autoHeat, autoCool } from "../core/autoctl.js";
import { teq, flash, boilAt, latent } from "./water.js";
import { COKE, TNUM, heatShare, wear } from "./coil.js";
/* Heat transfer on inline equipment. Properties `pr` = {T, c, x, cp} travel along a segment.
   cp is set by feeds and carried through vessels, junctions and exchangers (density taken as 1 kg/L).
   With the boiling-and-coking model (bo = { kind, P }, see physics/coil.js and physics/water.js) heaters and furnaces
   work on the heat content of the stream (te): water boils at the boiling point of the line pressure and leaves with
   steam (pr.vf), hydrocarbons are not capped and coke; without that model everything below runs as in LoopLab 1.0. */

/** First-order lag used for thermal mass. Pass 0/1 only preview; pass 2 commits the state. */
export function lagT(z, k, tg, tau, pass, dt) { if (z[k] === undefined || isNaN(z[k])) z[k] = tg; else if (pass === 2) z[k] += (tg - z[k]) * Math.min(1, dt / tau); return pass === 2 ? z[k] : z[k] + (tg - z[k]) * Math.min(1, dt / tau) }

/** Applies heat duty of element e to properties pr (mutates pr.T). Returns true if e is a heat element.
    bo: boiling-and-coking model for this element ({ kind, P } with P the line pressure, bar(a)), or undefined. */
export function applyHeat(e, it, g, pr, pass, dt, dyn, bo) {
 if (bo && (e.type === "heater" || e.type === "furnace") && bo.kind) return coilHeat(e, g, pr, pass, dt, dyn, bo);
 if (dyn && (e.type === "heater" || e.type === "furnace")) return heldHeat(e, g, pr, pass, dt);
 // heater: ΔT = Q/(cp·F), capped at 400 °C, no thermal lag
 if (e.type === "heater") { const Q = e.p.Qmax * e.s.q / 100, Tin = pr.T; e.s.Q = Q; if (g.F > 0.02) pr.T = Math.min(400, pr.T + Q / (pr.cp * g.F)); if (pass === 2) autoHeat(e, g.F, Tin, pr.T, pr.cp, dt, 10); return true }
 // furnace: same, capped at 600 °C, with a 40 s coil lag
 if (e.type === "furnace") { const Q = e.p.Qmax * e.s.q / 100, Tin = pr.T; e.s.Q = Q; const tg = g.F > 0.02 ? Math.min(600, pr.T + Q / (pr.cp * g.F)) : pr.T; pr.T = lagT(e.s, "L", tg, 40, pass, dt); if (pass === 2) autoHeat(e, g.F, Tin, pr.T, pr.cp, dt, 40); return true }
 // exchanger: ε-NTU counter-current, side "t" (tube) and "s" (shell), 15 s lag on each outlet.
 // Each side stores its inlet flow/temperature so the other side's pass can use them.
 if (e.type === "hx") {
  const z = e.s, sd = it.side; z[sd + "F"] = g.F; z[sd + "T"] = pr.T; z[sd + "cp"] = pr.cp || 4.18; const Ct = (z.tcp || 4.18) * (z.tF || 0), Cs = (z.scp || 4.18) * (z.sF || 0), Tt = z.tT === undefined ? pr.T : z.tT, Ts = z.sT === undefined ? pr.T : z.sT, Cm = Math.min(Ct, Cs);
  const CM = Math.max(Ct, Cs), Cr = CM > 0 ? Cm / CM : 0, NTU = Cm > 0.01 ? (e.p.UA || 12) * (e.fault ? uaFactor(e) : 1) / Cm : 0, ex = Math.exp(-NTU * (1 - Cr)), eps = Cm > 0.01 ? (Math.abs(1 - Cr) < 1e-3 ? NTU / (1 + NTU) : (1 - ex) / (1 - Cr * ex)) : 0; const Q = Cm > 0.01 ? eps * Cm * (Tt - Ts) : 0; z.Q = Q; let tg = pr.T; if (sd === "t") { if (Ct > 0.01) tg = Tt - Q / Ct } else { if (Cs > 0.01) tg = Ts + Q / Cs } pr.T = lagT(z, sd + "L", tg, 15, pass, dt); z[sd + "O"] = pr.T; return true
 }
 // cooler: T → T − (T − Tcw)·eff·q
 if (e.type === "cooler") { const f = e.fault ? coolFactor(e) : 1, Tin = pr.T, tg = pr.T - (pr.T - e.p.Tcw) * e.p.eff * f * e.s.q / 100; pr.T = dyn ? lagT(e.s, "L", tg, DYN.cooler, pass, dt) : tg; if (pass === 2) autoCool(e, Tin, pr.T, f, dt, dyn ? DYN.cooler : 10); return true }
 return false
}

/** Heater or furnace that holds liquid (dynamic model): V·cp·dT/dt = F·cp·(Tin − T) + Q. Same steady state as ΔT = Q/(cp·F).
    Without flow the contents keep heating up to the limit (no boiling is modelled); s.hot raises an alarm there. */
function heldHeat(e, g, pr, pass, dt) {
 const z = e.s, V = Math.max(1, e.p.vol ?? DYN[e.type]), max = e.type === "furnace" ? 600 : 400, Q = e.p.Qmax * z.q / 100, F = g.F; z.Q = Q;
 if (z.Th === undefined || !isFinite(z.Th)) z.Th = F > 0.02 ? Math.min(max, pr.T + Q / (pr.cp * F)) : pr.T;
 const out = z.Th; if (pass === 2) { z.Th = Math.min(max, z.Th + (Math.min(1, F * dt / V) * (pr.T - z.Th) + Q * dt / (pr.cp * V))); z.hot = z.Th >= max - 0.5; autoHeat(e, F, pr.T, z.Th, pr.cp, dt, V / Math.max(0.02, F)) }
 pr.T = out; return true
}

/** Heater or furnace in the boiling-and-coking model. Works on te, the heat content of the stream as a liquid temperature.
    Instant model: te_out = te_in + Q·share/(cp·F) (furnace: 40 s coil lag). Dynamic model: the coil holds V litres,
    V·w·cp·dte/dt = F·cp·(te_in − te) + Q·share, where w is the share of the coil still filled with liquid.
    Water flashes at the line pressure; with no flow the held water boils away (w falls) and a dry coil heats fast.
    z.He keeps te of the contents, z.Th their real temperature, z.Tw the tube wall (physics/coil.js), z.vf the steam
    fraction leaving. */
function coilHeat(e, g, pr, pass, dt, dyn, bo) {
 const z = e.s, cp = pr.cp || 4.18, F = g.F, Q = z.fail ? 0 : e.p.Qmax * z.q / 100, Qf = Q * heatShare(z), Tin = teq(pr), water = bo.kind === "boil"; z.Q = Q;
 const real = te => water ? flash(te, bo.P, cp) : { T: te, vf: 0, te };
 let te;
 if (!dyn) {
  // no flow but firing: the liquid held in the coil (vol, or the dynamic default) keeps heating at Q/(cp·V), as in the
  // dynamic model. Up to 2.0.0-beta.15 it stayed at the inlet temperature, so a fired coil with no feed came to no harm.
  const still = F <= 0.02 && Qf > 0, tg = F > 0.02 ? Math.min(TNUM, Tin + Qf / (cp * F)) : Tin;
  if (still) { const V = Math.max(1, e.p.vol ?? DYN[e.type]), L0 = z.L ?? Tin, up = Math.min(TNUM, L0 + Qf * dt / (cp * V)); if (pass === 2) z.L = up; te = up }
  else { te = e.type === "furnace" ? lagT(z, "L", tg, 40, pass, dt) : tg; if (e.type !== "furnace" && pass === 2) z.L = tg }
  if (pass === 2) { const r = real(te); z.Th = r.T; z.vf = r.vf; wear(e, bo.kind, r.T, dt, F, cp) }
 } else {
  const V = Math.max(1, e.p.vol ?? DYN[e.type]); if (z.w === undefined || !isFinite(z.w)) z.w = 1;
  if (z.He === undefined || !isFinite(z.He)) z.He = F > 0.02 ? Math.min(TNUM, Tin + Qf / (cp * F)) : Tin;
  te = z.He;
  if (pass === 2) {
   const a = Math.min(1, F * dt / V); z.w += a * (1 - z.w);                                // liquid flowing in fills the coil again
   const K = cp * V * Math.max(COKE.dry, z.w); z.He = Math.min(TNUM, z.He + a * (Tin - z.He) + Qf * dt / K);
   if (water && F <= 0.02) {         // held water boils away as steam and leaves; what is left of the heat warms what stays
    const Ts = boilAt(bo.P), ex = cp * Math.max(COKE.dry, z.w) * (z.He - Ts);
    if (ex > 0 && z.w > COKE.dry) { const dm = Math.min(z.w - COKE.dry, ex / latent(Ts)); z.w -= dm; z.He = Ts + (ex - dm * latent(Ts)) / (cp * Math.max(COKE.dry, z.w)) }
   }
   const r = z.w > COKE.dry || !water ? real(z.He) : { T: z.He, vf: 1 }; z.Th = r.T; z.vf = F > 0.02 ? r.vf : 0; wear(e, bo.kind, r.T, dt, F, cp);
   autoHeat(e, F, pr.T, r.T, cp, dt, V / Math.max(0.02, F))
  }
 }
 const r = real(te); pr.T = r.T; if (r.vf > 0) { pr.vf = r.vf; pr.te = r.te } else { delete pr.vf; delete pr.te }
 if (!dyn && pass === 2) autoHeat(e, F, Tin, pr.T, cp, dt, e.type === "furnace" ? 40 : 10);
 return true
}
