/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Model options of a sheet (fs.model). They change physics, so they are stored with the project and
   exams replay with the options they were made with.

   hyd  "lin"  : every restriction is linear, F = G·ΔP (LoopLab 1.0 behaviour; all v1 examples, lessons and
                 exams use it, and the v1 regression depends on it).
        "sqrt" : valves, relief devices and orifices follow the turbulent orifice law. Liquid service:
                 F = G·f(x)·√ΔP (G = flow at 1 bar ΔP, fully open). Gas service (segment touching a gas
                 drum, or with a compressor): F = G·f(x)·√(ΔP·P̄/1 bar), with ΔP limited to 0.5·P1 (a simple
                 choked-flow limit). Pipes and strainers stay linear. Pumps keep their curves.
   pH   "smooth": the v1 teaching curve: streams mix c = 0.5·sinh((pH−7)/2) linearly (gentle titration).
        "strong": strong acid/strong base charge balance. Streams mix the excess base E = [OH⁻] − [H⁺]
                 (mol/L, Kw = 1e-14, 25 °C) linearly by volume, which is exact for strong electrolytes
                 without buffering. Gives the real, very steep titration curve near pH 7. Weak acids and
                 bases (acetic acid, ammonia, carbonate) are treated as strong ones with the same pH, which
                 under-estimates how much reagent they need (no buffering).
        "eq"   : acid/base equilibrium (core/acidbase.js, from 2.0.0-beta.15, default for new projects). Streams mix the net
                 charge of the strong ions and the totals of the weak acids; the pH follows from the charge balance with every
                 weak acid step (acetic, phosphoric, carbonic, citric, oxalic, boric acid, ammonium, hydrogen sulfate), so
                 buffers and weak acids titrate as they do in reality. Kw and every pK follow the temperature. The heat of
                 neutralisation follows from the same data. A stream or vessel without such substances behaves as "strong",
                 except that Kw depends on the temperature (pure water is pH 6.6 at 50 °C).
   dyn  absent : valves, pumps, heaters, coolers and pipes reach their new state within one step (LoopLab 1.0).
        true   : dynamic equipment. Valves travel at their stroke time; pumps and compressors run up and coast down;
                 heaters and furnaces hold liquid, so they heat up when the flow stops; coolers have a lag; pipes hold
                 liquid, so temperature and composition take time to arrive; vessels never give more than they hold.
                 The steady state is the same as without it. Flow itself stays quasi-steady (no water hammer).
   boil absent : heaters and furnaces heat as if nothing could happen to the fluid: outlet T = Tin + Q/(cp·F), capped at
                 400 °C (heater) and 600 °C (furnace) (LoopLab 1.0 and 2.0 before beta.13).
        true   : boiling and coking (physics/water.js, physics/coil.js). Water boils at the boiling point of the line
                 pressure and the stream carries steam; hydrocarbons coke above 400 °C, which cuts heat transfer and
                 chokes the coil; an overheated coil fails and stays failed until it is repaired.
   sig  absent : transmitters read the process value at once and without noise.
        true   : transmitters without values of their own get the noise and dead time in SIG. */
import { cOf, pHOf } from "./constants.js";
import { eOfPHq, pHOfEq } from "./acidbase.js";

export const MODEL_V1 = Object.freeze({ hyd: "lin", pH: "smooth" });
/** Defaults for a new blank project. */
export const MODEL_NEW = Object.freeze({ hyd: "sqrt", pH: "eq", dyn: true, boil: true });
export function modelOf(fs) { const m = (fs && fs.model) || {}; return { hyd: m.hyd === "sqrt" ? "sqrt" : "lin", pH: m.pH === "strong" ? "strong" : m.pH === "eq" ? "eq" : "smooth", ...(m.dyn === true ? { dyn: true } : {}), ...(m.sig === true ? { sig: true } : {}), ...(m.boil === true ? { boil: true } : {}) } }
/** Equipment times (s) and volumes (L) of the dynamic model, when the unit has no value of its own. */
export const DYN = Object.freeze({ stroke: 5, ramp: 5, pipe: 10, heater: 40, furnace: 200, cooler: 15 });
/** Real measurements: noise (1 σ in % of range, a new value every step) and the dead time of an analyser (s). */
export const SIG = Object.freeze({ noise: 0.2, dead: 10 });
/** Noise (%), dead time (s) and damping (s) of a transmitter: its own values, otherwise those of the model. */
export function signalOf(model, u) { const on = !!(model && model.sig), P = u.p; return { noise: P.noise ?? (on ? SIG.noise : 0), dead: P.dead ?? (on && P.k === "AT" ? SIG.dead : 0), damp: P.damp ?? 0 } }

export const KW = 1e-14;
/** Excess base (mol/L) of a strong acid/base solution with this pH. */
export const eOfPH = pH => Math.pow(10, pH - 14) - Math.pow(10, -pH);
/** pH of a solution with excess base E (mol/L), including water's own ions. */
export function pHOfE(E) {
 // [H+] = (−E + √(E² + 4Kw))/2, written in the cancellation-free form for basic solutions
 const r = Math.sqrt(E * E + 4 * KW), h = E > 0 ? 2 * KW / (E + r) : (r - E) / 2; return -Math.log10(h)
}
/** Stored c is always in the smooth units (so every reader of c keeps working); mixing happens in the
    model's own variable. toMix/fromMix convert between them. */
export const toMix = (pm, c, cq, T) => pm === "strong" ? eOfPH(pHOf(c)) : pm === "eq" ? eOfPHq(pHOf(c), T, cq) : c;
export const fromMix = (pm, v, cq, T) => pm === "strong" ? cOf(pHOfE(v)) : pm === "eq" ? cOf(pHOfEq(v, T, cq)) : v;
