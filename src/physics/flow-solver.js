/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Pressure–flow network.
   A segment runs from one node (feed, tank, drum, junction) through inline equipment to the next node.
   Driving pressure D = Pa + H − Pb (H = pump head).
   - hyd "lin" (v1): F = min(cap, max(0, G·D)), G = 1/Σ(1/Gi) of pipes and restrictions in series.
   - hyd "sqrt": restrictions obey ΔP = a·F², pipes and pumps ΔP = b·F, so a·F² + b·F = D and
       F = 2D / (b + √(b² + 4aD))   (exact for the series chain; reduces to D/b when a = 0, √(D/a) when b = 0).
     Gas segments: a depends on the mean pressure P̄ (compressible flow) and D is limited to 0.5·Pa (choked).
   Junction (mixer/tee) pressures are found by bisection so Σin = Σout (warm-started). Bisection only needs
   F to rise with the pressure difference, which both laws satisfy.
   Known limitations: no reverse flow (F ≥ 0 everywhere, every segment acts as if it had a check valve);
   balanceFlows corrects the one case the pressures cannot: a machine that would draw more than its suction receives.
   fixed-flow feeds are a nominal 40 bar(a) source with a flow cap; the junction search is bounded at 45 bar(a). */
import { PATM, GPIPE } from "../core/constants.js";
import { reliefOpening, strainerInv } from "./valves.js";
import { pumpTerms, pumpRunning } from "./pumps.js";
import { failed } from "../core/faults.js";
import { equip } from "../equipment/registry.js";
import { flowShare } from "./coil.js";

/** Pressure at the start of a segment, bar(a). Tank outlets see hydrostatic head (out2 sits at 80 % depth). */
export function PA(g) {
 const u = g.a.u, m = equip(u.type); if (m && m.pOut) return m.pOut(u, g);
 if (u.type === "feed") return u.p.mode === "F" ? 40 : u.p.P + PATM;
 if (u.type === "cstr") return PATM + u.p.Pg + 0.0981 * u.s.V / (u.p.area * 1000);
 return u.s.P
}
/** Pressure at the end of a segment, bar(a). Tanks are open (atmospheric inlet). */
export function PB(g) { const u = g.b.u, m = equip(u.type); if (g.b.port === "fuel") return (u.p.Pburn ?? 0.3) + PATM; if (m && m.pIn) return m.pIn(u, g); if (u.type === "product") return u.p.P + PATM; if (u.type === "cstr") return PATM + u.p.Pg; return u.s.P }

/** Flow the pressures would drive, before the flow cap. */
export function rawFlow(g, Pa, Pb) {
 let D = Pa + g.H - Pb; if (D <= 0 || g.zero) return 0;
 if (g.hyd !== "sqrt") return g.G * D;
 let a = g.qa; if (g.qg) { a += g.qg / Math.max(0.05, (Pa + Pb) / 2); D = Math.min(D, 0.5 * Pa + g.H) }
 const b = g.lin; if (a <= 0) return b > 0 ? D / b : 0;
 return 2 * D / (b + Math.sqrt(b * b + 4 * a * D))
}
export function flowOf(g, Pa, Pb) { return Math.min(g.cap, rawFlow(g, Pa, Pb)) }
/** Gas service: the segment touches a gas vessel or holds a compressor (used by hyd "sqrt"). */
const isGas = g => g.a.u.type === "drum" || (g.b && g.b.u.type === "drum") || g.items.some(it => it.el && it.el.type === "comp");

/** Builds the segment coefficients and flow cap from the current equipment state. */
export function conductances(segs, dt, dyn) {
 for (const g of segs) {
  const sq = g.hyd === "sqrt", gas = sq && isGas(g);
  let inv = 0, qa = 0, qg = 0, H = 0, zero = !g.b || (g.a.u.type === "feed" && (g.a.u.s.cut === true || (!!g.a.u.fault && failed(g.a.u, "supply")))); g.cap = Infinity; g.starved = false;
  const restrict = G => { if (G <= 1e-6) { zero = true; return } if (!sq) inv += 1 / G; else if (gas) qg += 1 / (G * G); else qa += 1 / (G * G) };
  for (const it of g.items) {
   if (it.st) { inv += 1 / GPIPE; continue } const e = it.el, m = equip(e.type);
   if (m && m.restrict) restrict(m.restrict(e, g));
   else if (e.type === "psv") restrict(e.p.Gmax * reliefOpening(e, PA(g) - PATM, (g.b ? PB(g) : PATM) - PATM));
   else if (e.type === "pump" || e.type === "comp") { const r = pumpTerms(e, g); if (r.zero) zero = true; else { H += r.H; inv += r.inv; if (r.cap !== undefined) g.cap = Math.min(g.cap ?? Infinity, r.cap) } }
   else if (e.type === "filter") inv += strainerInv(e, dt);
   else if ((e.type === "heater" || e.type === "furnace") && (e.s.coke || e.s.fail)) { if (e.type === "furnace" && e.s.fail) zero = true; else inv += 1 / (GPIPE * flowShare(e.s)) }   // boiling model: coke chokes the coil, a ruptured tube passes nothing on
   else inv += 1 / GPIPE
  }
  const a = g.a.u; if (!dyn && (a.type === "tank" || a.type === "cstr") && a.s.V <= 0.5) zero = true;
  if (g.b && g.b.port === "fuel" && (g.b.u.s.trip || !g.b.u.p.fuel)) zero = true;       // a tripped furnace closes its burner valve; with Fuel off the inlet is closed
  g.zero = zero; g.G = zero ? 0 : 1 / inv; g.lin = inv; g.qa = qa; g.qg = qg; g.gas = gas; g.H = H;
  g.cap = Math.min(g.cap ?? Infinity, a.type === "feed" && a.p.mode === "F" ? Math.max(0, a.p.F) : Infinity);
  if (g.b && g.b.port === "fuel" && g.b.u.p.ctl === "T" && g.b.u.s.dem !== undefined) g.cap = Math.min(g.cap, g.b.u.s.dem / 100 * (g.b.u.p.Ffull ?? 1));   // the burner takes only the fuel its temperature control asks for
  g.live = !zero && g.cap > 0     // could pass flow if the pressures allowed it (balanceFlows lowers cap later, not this)
 }
}

/** Pressure of a junction through which nothing can flow, or undefined when flow is possible. Without flow every pressure in a
    range satisfies the mass balance, so the balance alone cannot give it. An inlet presses the junction up to the highest
    pressure it can deliver (pump shut-off); without one it drains to the lowest pressure behind an open outlet; closed in on
    all sides it keeps its pressure. Both follow from the rule that nothing flows backwards. */
function stagnant(I, O, P0) {
 let up = -Infinity, dn = Infinity;
 for (const g of I) if (g.live) up = Math.max(up, PA(g) + g.H);
 for (const g of O) if (g.b && g.live) dn = Math.min(dn, PB(g) - g.H);
 if (up > dn) return undefined;
 return Math.max(0.01, Math.min(45, up > -Infinity ? up : dn < Infinity ? dn : P0))
}

/** Gauss–Seidel sweeps over junctions; each junction pressure by bisection on its mass balance. */
export function solveJunctions(juncs, io) {
 for (let sw = 0; sw < 10; sw++) {
  let mv = 0;
  for (const j of juncs) {
   const I = io[j.id].ins, O = io[j.id].outs; if (!I.length && !O.length) continue;
   const net = P => { let n = 0; for (const g of I) n += flowOf(g, PA(g), P); for (const g of O) n -= g.b ? flowOf(g, P, PB(g)) : 0; return n }; const P0 = j.s.P;
   const still = stagnant(I, O, P0); if (still !== undefined) { j.s.P = still; mv = Math.max(mv, Math.abs(still - P0)); continue }
   let lo = Math.max(0.01, P0 - 0.5), hi = P0 + 0.5; if (!(net(lo) > 0 && net(hi) < 0)) { lo = 0.01; hi = 45; if (net(lo) <= 0) { j.s.P = lo; mv = Math.max(mv, Math.abs(lo - P0)); continue } if (net(hi) >= 0) { j.s.P = hi; mv = Math.max(mv, Math.abs(hi - P0)); continue } }
   for (let k = 0; k < 40 && hi - lo > 1e-6; k++) { const m = (lo + hi) / 2; if (net(m) > 0) lo = m; else hi = m } j.s.P = (lo + hi) / 2; mv = Math.max(mv, Math.abs(j.s.P - P0))
  }
  if (mv < 1e-5) break
 }
}

/** Final segment flows. `capped` = the flow limit (fixed-flow feed or PD pump), not the pressures, sets F. */
export function segmentFlows(segs) {
 for (const g of segs) {
  if (!g.b) { g.F = 0; g.capped = false; continue }
  g.Pa = PA(g); g.Pb = PB(g); const raw = rawFlow(g, g.Pa, g.Pb); g.F = Math.min(g.cap, raw);
  g.capped = isFinite(g.cap) && !g.zero && raw > g.cap;
 }
}

/** A node cannot pass on more than it has. Where the suction pressure is already at its lower bound and the machines
    downstream still ask for more than arrives, their flow is cut back to what arrives (they are starved); at the upper
    bound the inflow is cut back to what can leave. With the dynamic model, tanks and drums likewise give at most their
    contents. Flow limits only fall during a step, so the repetition ends. */
export function balanceFlows(fs, cmp, dt) {
 const { segs, juncs, io } = cmp, sum = L => L.reduce((a, g) => a + g.F, 0);
 const cut = (L, f) => { for (const g of L) if (g.F > 0) { g.cap = g.F * f; g.starved = true; for (const it of g.items) if (it.el && (it.el.type === "pump" || it.el.type === "comp") && pumpRunning(it.el)) it.el.s.dry = true } };
 const held = fs.units.map(u => [u, equip(u.type)]).filter(([u, m]) => m && m.avail && io[u.id].outs.length);   // nodes with a holdup per outlet (column), in every model
 const ves = cmp.model.dyn ? fs.units.filter(u => (u.type === "tank" || u.type === "drum" || u.type === "cstr") && io[u.id].outs.length) : [];
 for (let k = 0; k < juncs.length + 3; k++) {
  let again = false;
  for (const u of ves) { const have = Math.max(0, u.type !== "drum" ? u.s.V : u.p.C * (u.s.P - 0.05)) / dt, out = sum(io[u.id].outs); if (out > have * (1 + 1e-9) + 1e-9) { cut(io[u.id].outs, have / out); again = true } }
  for (const [u, m] of held) for (const port of new Set(io[u.id].outs.map(g => g.a.port))) { const L = io[u.id].outs.filter(g => g.a.port === port), have = m.avail(u, port) / dt, out = sum(L); if (out > have * (1 + 1e-9) + 1e-9) { cut(L, have / out); again = true } }
  for (const j of juncs) {
   const i = sum(io[j.id].ins), o = sum(io[j.id].outs);
   if (j.s.P <= 0.0101 && o > i * (1 + 1e-6) + 1e-6) { cut(io[j.id].outs, i / o); again = true }
   else if (j.s.P >= 44.99 && i > o * (1 + 1e-6) + 1e-6) { for (const g of io[j.id].ins) if (g.F > 0) g.cap = g.F * o / i; again = true }
  }
  if (!again) return; solveJunctions(juncs, io); segmentFlows(segs)
 }
}
