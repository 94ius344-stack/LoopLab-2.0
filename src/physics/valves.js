/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Valves, relief devices and strainers. G = flow (L/s) through the fully open device at 1 bar ΔP.
   Project model hyd "lin" (v1): F = G·f(x)·ΔP for all of them. hyd "sqrt": valves and relief devices
   follow F = G·f(x)·√ΔP (liquid) or √(ΔP·P̄) (gas); strainers stay linear. See flow-solver.js. */
import { clamp } from "../core/constants.js";
import { leakFrac, foulRate } from "../core/faults.js";

/** Inherent characteristic: fraction of Gmax at the current opening.
    lin: x.  eq (equal percentage, rangeability R = 50): R^(x−1), and 0 when shut. */
export function vchar(e) { const x = clamp(e.s.open / 100, 0, 1), c = e.p.ch === "eq" ? (x <= 0.001 ? 0 : Math.pow(50, x - 1)) : x; return e.fault ? Math.max(c, leakFrac(e)) : c }

/** Relief device opening 0–1; sets e.s.open (%). Pu = upstream barg, Pd = downstream barg.
    psv: pops at set, reseats below 93 % of set (blowdown)
    rd : rupture disk bursts at set and stays open
    bpr: back-pressure regulator, modulates over 3 % of set above set
    prv: pressure-reducing regulator, closes as downstream pressure reaches set (10 % band) */
export function reliefOpening(e, Pu, Pd) {
 const st = e.p.st || "psv", sp = Math.max(0.2, e.p.set); let o;
 if (st === "prv") { o = clamp((sp - Pd) / (0.1 * sp), 0, 1) }
 else { if (st === "bpr") o = clamp((Pu - sp) / (0.03 * sp), 0, 1); else if (st === "rd") { if (Pu >= sp) e.s.burst = true; o = e.s.burst ? 1 : 0 } else { if (Pu >= sp) e.s.lift = true; else if (Pu < 0.93 * sp) e.s.lift = false; o = e.s.lift ? 1 : 0 } }
 e.s.open = o * 100; return o
}

/** Strainer: conductance falls as it fouls (k: 1 clean → 0.05 blocked); fouling rate ∝ flow. Returns 1/G. */
export function strainerInv(e, dt) { const z = e.s; if (z.k === undefined) z.k = 1; z.k = Math.max(0.05, z.k - e.p.foul * (e.fault ? foulRate(e) : 1) * 2e-5 * (z.F || 0) * dt); return 1 / (e.p.G * z.k) }

/** Pressure drop across an inline restriction at flow F (display pass). */
export function valveDrop(e, F, g) {
 const G = e.p.Gmax * (e.type === "valve" ? vchar(e) : e.s.open / 100); if (!(G > 0)) return 0;
 if (!g || g.hyd !== "sqrt") return F / G;
 const r = F / G, Pm = g.gas ? Math.max(0.05, (g.Pa + g.Pb) / 2) : 1; return r * r / Pm
}
export function strainerDrop(e, F) { return F / (e.p.G * (e.s.k || 1)) }
