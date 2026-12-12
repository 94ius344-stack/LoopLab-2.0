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
     dry-out  held water that boils with no flow through the coil leaves as steam; a dry coil has little heat capacity left.
     film     oil next to the tube wall is hotter than the oil in the middle of the tube. Film ΔT = 20 °C × firing at the
              design flow, rising as (design flow / flow)^0.8 when the flow falls (heat transfer coefficient ∝ velocity^0.8),
              at most 150 °C. Design flow: the flow that full firing heats by 250 °C. Coke forms in this film, so low flow
              cokes a coil whose average temperature is still below 400 °C. Hydrocarbons only; boiling water is not judged.
              The tube metal holds heat, so the film follows a change with a 20 s lag.
     impinge  a burner flame that touches the tubes (fault "impinge") makes a hot spot 150 °C × firing above the film.
   Real furnaces show film ΔT of tens of degrees in normal service (API 530 limits the tube metal temperature for
   this reason); the numbers here are chosen for teaching, not taken from a design. */
export const COKE = Object.freeze({ onset: 400, dbl: 20, k0: 1 / 3600, cut: 0.6, film: 150, dry: 0.05, film0: 20, filmMax: 150, dTd: 250, spot: 150, lag: 20 });
export const TMAX = Object.freeze({ heater: 650, furnace: 700 });
/** Firebox (fuel mode, boiling-and-coking model). Fuel that reaches the burner without a flame collects in the firebox:
    ub counts it as seconds of full-firing fuel. Air purges it with a time constant of 30 s. A flame that lights while
    more than 3 s of fuel is in the firebox ignites it all at once: a firebox explosion, which wrecks the furnace.
    This is why a burner management system closes the fuel at once when the flame goes out, and purges the firebox before
    any relight (NFPA 85 and 86 require a purge of several volume changes). Teaching numbers, not a design. */
export const FIREBOX = Object.freeze({ lim: 3, purge: 30 });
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

/** Film ΔT of a hydrocarbon coil, °C: how much hotter the oil at the wall is than the coil average (see the header). */
export function filmDT(e, kind, F, cp) {
 if (kind !== "coke") return 0;
 const q = (e.s.q || 0) / 100, Fd = Math.max(1e-3, (e.p.Qmax || 0) / ((cp || 2) * COKE.dTd));
 const spot = e.fault && e.s.fon && e.fault.k === "impinge" ? COKE.spot * q : 0;
 return Math.min(COKE.filmMax, COKE.film0 * q * Math.pow(Fd / Math.max(Fd / 1000, F || 0), 0.8)) + spot;
}
/** One step of coke growth and of the failure check. kind: "boil" | "coke" | "". F flow L/s, cp of the fluid. */
export function wear(e, kind, Tc, dt, F, cp) {
 const z = e.s, ft = filmDT(e, kind, F, cp); if (ft || z.fd) z.fd = z.fd === undefined ? ft : z.fd + (ft - z.fd) * Math.min(1, dt / COKE.lag);
 const film = z.fd || 0, Tf = Tc + film, Tw = wallT(z, Tc, z.q) + film; z.Tw = Tw; if (film) z.Tf = Tf; else delete z.Tf;
 if (kind === "coke" && Tf > COKE.onset) z.coke = Math.min(1, (z.coke || 0) + COKE.k0 * Math.pow(2, (Tf - COKE.onset) / COKE.dbl) * dt);
 if (!z.fail && Tw > TMAX[e.type]) z.fail = true;
 z.hot = !z.fail && Tw >= TMAX[e.type] - 50
}
