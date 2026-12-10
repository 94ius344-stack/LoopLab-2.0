/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Pumps and compressors.
   Centrifugal (affinity laws, speed fraction s): head H(F) = H0·s²·(1 − F/(Fr·s)).
     In the linear network this is a head source H0·s² in series with a resistance H0·s/Fr.
   Positive displacement: a large head (60 bar) with conductance GPUMP and a flow cap Fpd·s.
   Dry run: the suction tank is empty while the pump runs. */
import { GPUMP } from "../core/constants.js";
import { headFactor } from "../core/faults.js";

/** Contribution of a pump to its segment: {zero} when stopped, else {H, inv, cap?}. */
export function pumpTerms(e, g) {
 const up = g.a.u; e.s.dry = pumpRunning(e) && (up.type === "tank" || up.type === "cstr") && up.s.V <= 0.5;
 const sf = (e.s.spd ?? 100) / 100;
 if (!pumpRunning(e) || sf <= 0.01) return { zero: true };
 if (e.p.st === "pd") return { H: 60, inv: 1 / GPUMP, cap: e.p.Fpd * sf };
 const hf = e.fault ? headFactor(e) : 1; return { H: e.p.head * sf * sf * hf, inv: e.p.head * sf / Math.max(0.1, e.p.Fr || 20) }
}
/** Pressure rise across a running centrifugal pump at flow F (display pass). */
export function pumpRise(e, F) { const sf = (e.s.spd ?? 100) / 100; return e.p.head * sf * sf * (1 - F / Math.max(0.1, (e.p.Fr || 20) * sf)) }
/** Turning. With the dynamic model a stopped machine still turns while it coasts down.
    A machine that does not turn blocks its line (as if it had a check valve and no leakage). */
export const pumpRunning = e => e.s.dyn ? e.s.spd > 1 : e.p.on && !e.s.trip && e.s.run !== false;
