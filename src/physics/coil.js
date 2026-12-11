/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Coil of a heater or furnace in the boiling-and-coking model (fs.model.boil). Teaching approximations: the numbers below
   are not measured; they are chosen so the consequences appear in minutes and in the right order.
     coke     grows when the coil is above 400 °C and the fluid is a hydrocarbon. Rate: 1/3600 per s at 400 °C, doubling
              every 20 °C (crude starts to crack and leave coke from about 400 °C). 0 = clean, 1 = blocked.
     effect   heat reaching the fluid falls to (1 − 0.6·coke) of the firing; the coil's flow conductance falls with
              (1 − coke)²; the tube wall runs hotter than the fluid by 150 °C × coke × firing.
     failure  a wall above 700 °C (furnace tube) or 650 °C (heater element) fails. A furnace tube ruptures: the coil is open
              to the firebox, no process flow passes, and the leak is not modelled. A heater element burns out: no heat.
              Both stay failed, and coke stays, until a crew repairs it (scenarios/maintenance.js) or the run restarts.
     dry-out  held water that boils with no flow through the coil leaves as steam; a dry coil has little heat capacity left. */
export const COKE = Object.freeze({ onset: 400, dbl: 20, k0: 1 / 3600, cut: 0.6, film: 150, dry: 0.05 });
export const TMAX = Object.freeze({ heater: 650, furnace: 700 });
/** Highest number the coil temperature may take (a numeric guard, not physics). */
export const TNUM = 1500;

/** Kind of heating behaviour of a fluid source: "boil" (water and aqueous solutions), "coke" (hydrocarbons) or "" (not judged). */
export function kindOf(mat, p) {
 const L = mat.lib;
 if (L) { if (L.gas) return ""; if (L.g === 1) return "coke"; if ([0, 3, 4, 5, 7].includes(L.g)) return L.noPH ? "" : "boil"; return mat.key === "co2w" ? "boil" : "" }
 if (p.mat) return "";                  // a fluid named by the user: LoopLab does not know how it behaves
 return "boil"                          // unspecified fluid, steam and cooling water: water, as everywhere in LoopLab
}
/** Kind of a coil from the kinds of the sources that reach it: hydrocarbons coke, water alone boils, anything else is not judged. */
export const kindOfMix = kinds => kinds.includes("coke") ? "coke" : kinds.length && kinds.every(k => k === "boil") ? "boil" : "";

/** Tube wall temperature, °C, from the coil temperature Tc and the firing q %. */
export const wallT = (z, Tc, q) => Tc + COKE.film * (z.coke || 0) * (q || 0) / 100;
/** Share of the firing that reaches the fluid. */
export const heatShare = z => 1 - COKE.cut * (z.coke || 0);
/** Conductance factor of the coil (1 clean). */
export const flowShare = z => Math.max(1e-4, Math.pow(1 - Math.min(1, z.coke || 0), 2));

/** One step of coke growth and of the failure check. kind: "boil" | "coke" | "". */
export function wear(e, kind, Tc, dt) {
 const z = e.s, Tw = wallT(z, Tc, z.q); z.Tw = Tw;
 if (kind === "coke" && Tc > COKE.onset) z.coke = Math.min(1, (z.coke || 0) + COKE.k0 * Math.pow(2, (Tc - COKE.onset) / COKE.dbl) * dt);
 if (!z.fail && Tw > TMAX[e.type]) z.fail = true;
 z.hot = !z.fail && Tw >= TMAX[e.type] - 50
}
