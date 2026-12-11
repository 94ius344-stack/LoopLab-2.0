/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
import { coolFactor, uaFactor } from "../core/faults.js";
import { DYN } from "../core/models.js";
/* Heat transfer on inline equipment. Properties `pr` = {T, c, x, cp} travel along a segment.
   cp is set by feeds and carried through vessels, junctions and exchangers (density taken as 1 kg/L). */

/** First-order lag used for thermal mass. Pass 0/1 only preview; pass 2 commits the state. */
export function lagT(z, k, tg, tau, pass, dt) { if (z[k] === undefined || isNaN(z[k])) z[k] = tg; else if (pass === 2) z[k] += (tg - z[k]) * Math.min(1, dt / tau); return pass === 2 ? z[k] : z[k] + (tg - z[k]) * Math.min(1, dt / tau) }

/** Applies heat duty of element e to properties pr (mutates pr.T). Returns true if e is a heat element. */
export function applyHeat(e, it, g, pr, pass, dt, dyn) {
 if (dyn && (e.type === "heater" || e.type === "furnace")) return heldHeat(e, g, pr, pass, dt);
 // heater: ΔT = Q/(cp·F), capped at 400 °C, no thermal lag
 if (e.type === "heater") { const Q = e.p.Qmax * e.s.q / 100; e.s.Q = Q; if (g.F > 0.02) pr.T = Math.min(400, pr.T + Q / (pr.cp * g.F)); return true }
 // furnace: same, capped at 600 °C, with a 40 s coil lag
 if (e.type === "furnace") { const Q = e.p.Qmax * e.s.q / 100, Tin = pr.T; e.s.Q = Q; const tg = g.F > 0.02 ? Math.min(600, pr.T + Q / (pr.cp * g.F)) : pr.T; pr.T = lagT(e.s, "L", tg, 40, pass, dt); if (pass === 2) burnerCtl(e, g.F, Tin, pr.T, pr.cp, dt, 40); return true }
 // exchanger: ε-NTU counter-current, side "t" (tube) and "s" (shell), 15 s lag on each outlet.
 // Each side stores its inlet flow/temperature so the other side's pass can use them.
 if (e.type === "hx") {
  const z = e.s, sd = it.side; z[sd + "F"] = g.F; z[sd + "T"] = pr.T; z[sd + "cp"] = pr.cp || 4.18; const Ct = (z.tcp || 4.18) * (z.tF || 0), Cs = (z.scp || 4.18) * (z.sF || 0), Tt = z.tT === undefined ? pr.T : z.tT, Ts = z.sT === undefined ? pr.T : z.sT, Cm = Math.min(Ct, Cs);
  const CM = Math.max(Ct, Cs), Cr = CM > 0 ? Cm / CM : 0, NTU = Cm > 0.01 ? (e.p.UA || 12) * (e.fault ? uaFactor(e) : 1) / Cm : 0, ex = Math.exp(-NTU * (1 - Cr)), eps = Cm > 0.01 ? (Math.abs(1 - Cr) < 1e-3 ? NTU / (1 + NTU) : (1 - ex) / (1 - Cr * ex)) : 0; const Q = Cm > 0.01 ? eps * Cm * (Tt - Ts) : 0; z.Q = Q; let tg = pr.T; if (sd === "t") { if (Ct > 0.01) tg = Tt - Q / Ct } else { if (Cs > 0.01) tg = Ts + Q / Cs } pr.T = lagT(z, sd + "L", tg, 15, pass, dt); z[sd + "O"] = pr.T; return true
 }
 // cooler: T → T − (T − Tcw)·eff·q
 if (e.type === "cooler") { const tg = pr.T - (pr.T - e.p.Tcw) * e.p.eff * (e.fault ? coolFactor(e) : 1) * e.s.q / 100; pr.T = dyn ? lagT(e.s, "L", tg, DYN.cooler, pass, dt) : tg; return true }
 return false
}

/** Built-in outlet temperature control of a furnace (ctl "T", set point Tsp). Called once per step after the heat is applied.
    Demand % = feedforward (the duty that heats the flow from its inlet to the set point, F·cp·(Tsp − Tin) / Qmax)
    + an integral trim on the outlet error (gain scaled by the process gain Qmax/(100·cp·F), reset time 4 × the furnace's
    time constant tau). The trim acts only within 10 °C of the set point: the feedforward makes the large moves, so a
    change of set point settles without overshoot.
    The trim is held while the furnace is tripped, faulted or without flow, and kept so the demand stays within 0…100 %.
    Without fuel the demand is the firing; with fuel it limits the fuel the burner takes. */
export function burnerCtl(e, F, Tin, Tout, cp, dt, tau) {
 const z = e.s, sp = e.p.Tsp; if (e.p.ctl !== "T" || sp === null || sp === undefined || !isFinite(sp)) { delete z.dem; delete z.I; return }
 const Qm = Math.max(1, e.p.Qmax), c = cp || 4.18, lim = (v, a, b) => Math.max(a, Math.min(b, v)), ff = F > 0.02 ? lim(F * c * (sp - Tin) / Qm * 100, 0, 100) : 0;
 let I = z.I || 0; if (!(z.trip || (e.fault && z.fon) || F <= 0.02) && Math.abs(sp - Tout) < 10) I += (sp - Tout) * (100 * c * F / Qm) * dt / (4 * Math.max(10, tau));
 z.I = lim(I, -ff, 100 - ff); z.dem = lim(ff + z.I, 0, 100);
}

/** Heater or furnace that holds liquid (dynamic model): V·cp·dT/dt = F·cp·(Tin − T) + Q. Same steady state as ΔT = Q/(cp·F).
    Without flow the contents keep heating up to the limit (no boiling is modelled); s.hot raises an alarm there. */
function heldHeat(e, g, pr, pass, dt) {
 const z = e.s, V = Math.max(1, e.p.vol ?? DYN[e.type]), max = e.type === "furnace" ? 600 : 400, Q = e.p.Qmax * z.q / 100, F = g.F; z.Q = Q;
 if (z.Th === undefined || !isFinite(z.Th)) z.Th = F > 0.02 ? Math.min(max, pr.T + Q / (pr.cp * F)) : pr.T;
 const out = z.Th; if (pass === 2) { z.Th = Math.min(max, z.Th + (Math.min(1, F * dt / V) * (pr.T - z.Th) + Q * dt / (pr.cp * V))); z.hot = z.Th >= max - 0.5; if (e.type === "furnace") burnerCtl(e, F, pr.T, z.Th, pr.cp, dt, V / Math.max(0.02, F)) }
 pr.T = out; return true
}
