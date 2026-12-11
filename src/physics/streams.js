/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Carries flow, temperature, composition and pressure along each segment and mixes them at junctions.
   Three passes so exchanger sides and junctions see each other's latest values (pass 2 commits lags). */
import { GPIPE, cOf, pHOf } from "../core/constants.js";
import { PA, PB } from "./flow-solver.js";
import { valveDrop, strainerDrop } from "./valves.js";
import { pumpRise, pumpRunning } from "./pumps.js";
import { applyHeat } from "./heat-transfer.js";
import { teq, flash } from "./water.js";
import { toMix, fromMix, DYN } from "../core/models.js";
import { compOf, feedPH } from "../core/substances.js";
import { neutralise } from "../core/reactions.js";
import { hcOf, settle } from "../core/acidbase.js";
import { equip } from "../equipment/registry.js";

/* Heat capacity travels with the liquid: feeds set it, vessels and junctions mix it (volume-weighted, 1 kg/L). */
/* A feed whose composition holds a strong acid or base takes its pH from that composition, so pH and concentrations agree. */
const propsOf = (u, pm) => u.type === "cstr" ? { T: u.s.o.T, c: u.s.o.c, x: u.s.o.x, cp: u.s.o.cp } : u.type === "feed" ? { T: u.p.T, c: cOf(feedPH(u, pm)), x: u.p.x, cp: u.p.cp || 4.18 } : u.s.vf > 0 ? { T: u.s.T, c: u.s.c, x: u.s.x, cp: u.s.cp || 4.18, vf: u.s.vf, te: u.s.te } : { T: u.s.T, c: u.s.c, x: u.s.x, cp: u.s.cp || 4.18 };
/* Boiling model (model.boil): a stream with steam carries vf and te (physics/water.js). Pipes, junctions, coolers and
   exchangers then work on te and flash it again at their pressure, so steam condenses where the pressure rises or heat is
   taken away. Without steam in a stream nothing below differs from the model without boiling. */
const setSteam = (o, r) => { o.T = r.T; if (r.vf > 0) { o.vf = r.vf; o.te = r.te } else { delete o.vf; delete o.te } };
/* Concentrations, mol/L: pr.cq = {substance: value}. Only present on sheets with chemistry. Never changed in place. */
const concOf = u => u.type === "feed" ? compOf(u) : u.type === "cstr" ? u.s.o.cq : u.s.cq || {};

/** Index of the item that sets the flow in a capped segment: last running PD pump, or −1 (the fixed-flow feed). */
function slackIndex(g) { let k = -1; g.items.forEach((it, i) => { const e = it.el; if (e && (g.starved ? e.type === "pump" || e.type === "comp" : e.type === "pump" && e.p.st === "pd") && pumpRunning(e)) k = i }); return k }
/** Contents of a pipe (dynamic model): a mixed volume V. What leaves in a step is what was in it, so heat, acid/base and
    tracer are conserved exactly. Returns the leaving properties; pass 2 takes in the new liquid.
    bP: pressure of the pipe, bar(a), in the boiling model, else undefined. */
function pipeHold(st, F, pr, pm, pass, dt, bP) {
 const z = st.s; if (!z.h) { z.T = pr.T; z.c = pr.c; z.x = pr.x; z.cp = pr.cp; if (pr.cq) z.cq = pr.cq; if (bP !== undefined && pr.vf > 0) { z.vf = pr.vf; z.te = pr.te } z.h = true; return }
 const o = { T: z.T, c: z.c, x: z.x, cp: z.cp }, Q = pr.cq; if (Q) { if (!z.cq) z.cq = Q; o.cq = z.cq } if (z.vf > 0) { o.vf = z.vf; o.te = z.te }
 if (bP !== undefined && (z.vf > 0 || pr.vf > 0)) {     // steam in the pipe: mix heat content, then flash at the pipe pressure
  if (pass === 2 && F > 0) { const a = Math.min(1, F * dt / Math.max(0.5, st.vol ?? DYN.pipe)), cp = z.cp + a * (pr.cp - z.cp), h = (z.cp * teq(z) + a * (pr.cp * teq(pr) - z.cp * teq(z))) / cp; z.cp = cp; z.x += a * (pr.x - z.x); setSteam(z, flash(h, bP, cp));
   if (Q) { const q = {}; for (const k in z.cq) q[k] = z.cq[k] * (1 - a); for (const k in Q) q[k] = (q[k] || 0) + a * Q[k]; z.cq = q }
   mixC(z, pr, a, pm, o) }
  delete pr.vf; delete pr.te; Object.assign(pr, o); return
 }
 if (pass === 2 && F > 0) {
  const a = Math.min(1, F * dt / Math.max(0.5, st.vol ?? DYN.pipe)), cp = z.cp + a * (pr.cp - z.cp);
  z.T = pr.cp === z.cp ? z.T + a * (pr.T - z.T) : (z.cp * z.T + a * (pr.cp * pr.T - z.cp * z.T)) / cp; z.cp = cp; z.x += a * (pr.x - z.x);
  if (Q) { const q = {}; for (const k in z.cq) q[k] = z.cq[k] * (1 - a); for (const k in Q) q[k] = (q[k] || 0) + a * Q[k]; z.cq = q }
  mixC(z, pr, a, pm, o)
 }
 Object.assign(pr, o)
}
/* pH variable of a pipe's contents z after a share a of the new liquid pr came in. o: the contents before (z.cq and z.T are
   already the new ones).
   Model "eq": the strong-ion charge mixes, and the pH follows from it and the mixed composition. Pipes are not a place where
   acid and base react in this model (as before), so no heat is added here. */
function mixC(z, pr, a, pm, o) {
 if (pm === "eq") { const m = toMix(pm, o.c, o.cq, o.T); z.c = fromMix(pm, m + a * (toMix(pm, pr.c, pr.cq, pr.T) - m), z.cq, z.T); return }
 if (pr.c !== z.c) { const m = toMix(pm, z.c); z.c = fromMix(pm, m + a * (toMix(pm, pr.c) - m)) }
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
 const chem = sp.length > 0, pm = model && model.pH, dyn = !!(model && model.dyn), boil = !!(model && model.boil);
 for (let pass = 0; pass < 3; pass++) {
  for (const g of segs) {
   const om = equip(g.a.u.type), ov = om && om.outlet ? om.outlet(g.a.u, g.a.port, pm) : null;   // a node with more than one holdup says what leaves each outlet
   const pr = ov ? { T: ov.T, c: ov.c, x: ov.x, cp: ov.cp } : { ...propsOf(g.a.u, pm) }; if (chem) pr.cq = ov ? ov.cq : concOf(g.a.u);
   // Capped segments (fixed-flow feed or PD pump): the cap, not the source pressure, sets the flow, so
   // pressures downstream of the slack element are computed back from the outlet. (v1 showed the nominal
   // 40 bar source / ignored the PD pump rise.) Uncapped segments are computed exactly as in v1.
   const slack = g.capped ? slackIndex(g) : -2;
   let P = slack === -1 ? pressureAfter(g, -1) : PA(g);
   g.items.forEach((it, idx) => {
    if (it.st) { const z = it.st.s; z.F = g.F; if (dyn) pipeHold(it.st, g.F, pr, pm, pass, dt, boil ? P : undefined); else { z.T = pr.T; z.c = pr.c; z.x = pr.x; if (chem) z.cq = pr.cq; if (boil) { if (pr.vf > 0) { z.vf = pr.vf; z.te = pr.te } else { delete z.vf; delete z.te } } } z.P = P; P -= g.F / GPIPE }
    else {
     const e = it.el, m = equip(e.type); if (it.side === "j") { jacket(e.s, g.F, pr); return } e.s.F = g.F;
     if (m && m.drop) { const d = m.drop(e, g.F, g); e.s.dP = d; P -= d; if (m.through) m.through(e, g, pr, pass, dt, pm, sp) }
     else if (e.type === "psv") { const d = valveDrop(e, g.F, g); e.s.dP = d; P -= d }
     else if (e.type === "pump" || e.type === "comp") { if (pumpRunning(e) && e.p.st !== "pd") P += pumpRise(e, g.F) }
     else if (e.type === "filter") { const d = strainerDrop(e, g.F); e.s.dP = d; P -= d }
     else if (boil && (e.type === "heater" || e.type === "furnace")) { applyHeat(e, it, g, pr, pass, dt, dyn, { kind: e.s.kind || "", P }); if (!e.s.kind) { delete pr.vf; delete pr.te } }
     else if (boil && pr.vf > 0 && (e.type === "cooler" || e.type === "hx")) { pr.T = teq(pr); delete pr.vf; delete pr.te; applyHeat(e, it, g, pr, pass, dt, dyn); setSteam(pr, flash(pr.T, P, pr.cp)) }
     else applyHeat(e, it, g, pr, pass, dt, dyn);
     if (idx === slack) P = pressureAfter(g, idx);
    }
   });
   g.out = pr
  }
  for (const j of juncs) {
   let F = 0, T = 0, H = 0, c = 0, x = 0, cp = 0, same = true, st = false, hc = 0; const cp0 = j.s.cp || 4.18, eq = pm === "eq" && chem;
   for (const g of io[j.id].ins) { const ci = g.out.cp || 4.18, Ti = teq(g.out); if (g.out.vf > 0 && g.F > 1e-6) st = true; F += g.F; T += g.F * Ti; H += g.F * ci * Ti; const e = toMix(pm, g.out.c, g.out.cq, g.out.T); c += g.F * e; if (eq) hc += g.F * hcOf(pHOf(g.out.c), g.out.T, e, g.out.cq); x += g.F * g.out.x; cp += g.F * ci; if (ci !== cp0) same = false }
   // liquids of different heat capacity mix by heat, not by volume (energy balance); with one heat capacity both are the same
   if (F > 1e-6) { j.s.T = same ? T / F : H / cp; j.s.c = fromMix(pm, c / F, undefined, j.s.T); j.s.x = x / F; if (!same) j.s.cp = cp / F;
    if (chem) { const q = {}; for (const k of sp) { let a = 0; for (const g of io[j.id].ins) a += g.F * (g.out.cq[k] || 0); q[k] = a / F } const h = neutralise(q, pm); if (eq) { const r = settle(c / F, j.s.T, q, hc / F, j.s.cp || 4.18); j.s.T = r.T; j.s.c = cOf(r.pH); j.s.Qn = r.Q * F } else { if (h) j.s.T += h / (j.s.cp || 4.18); j.s.Qn = h * F } j.s.cq = q }
    if (boil) { if (st) setSteam(j.s, flash(j.s.T, j.s.P, j.s.cp || 4.18)); else { delete j.s.vf; delete j.s.te } } }
  }
 }
}
