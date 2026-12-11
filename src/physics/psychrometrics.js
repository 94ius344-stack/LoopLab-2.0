/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Moist air and the fill of a wet cooling tower (used by equipment/ctower.js; method and sources there).
   Moist air at 1.01325 bar; water 1 kg/L, cp 4.18 kJ/(kg K). */
import { PATM, clamp } from "../core/constants.js";

const CPW = 4.18;
/** Saturation pressure of water at T °C, bar (Antoine, 8.07131 / 1730.63 / 233.426, mmHg). */
export const psatW = T => Math.pow(10, 8.07131 - 1730.63 / (233.426 + T)) / 750.062;
/** Humidity of saturated air, kg water per kg dry air, at T °C and P bar. */
export const wsat = (T, P = PATM) => { const p = Math.min(psatW(T), 0.99 * P); return 0.622 * p / (P - p) };
/** Enthalpy of moist air, kJ/kg dry air (0 °C dry air and liquid water as reference). */
export const hAir = (T, w) => 1.006 * T + w * (2501 + 1.86 * T);
/** Enthalpy of saturated air at T °C. */
export const hSat = T => hAir(T, wsat(T));
/** Humidity of air from dry-bulb and wet-bulb temperature (ASHRAE psychrometric equation, above 0 °C). */
export const wFrom = (Tdb, Twb) => Math.max(0, ((2501 - 2.326 * Twb) * wsat(Twb) - 1.006 * (Tdb - Twb)) / (2501 + 1.86 * Tdb - 4.186 * Twb));
/** Temperature of saturated air of enthalpy h. */
export function tSat(h) { let lo = -20, hi = 100; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (hSat(m) < h) lo = m; else hi = m } return (lo + hi) / 2 }

/** Fill: water L kg/s at Tin, air G kg/s with dry bulb Tdb and wet bulb Twb. Returns heat Q kW, evaporation E kg/s, water out T. */
export function fill(p, L, Tin, G) {
 const Twb = Math.min(p.Twb, p.Tdb), win = wFrom(p.Tdb, Twb), hin = hAir(p.Tdb, win);
 if (!(L > 1e-6) || !(G > 1e-6) || Tin <= Twb + 1e-6) return { Q: 0, E: 0, Tout: Tin, ntu: 0, eps: 0, Tair: p.Tdb };
 const ntu = Math.max(1e-6, p.c * Math.pow(L / G, 1 - p.n)), Cs = (hSat(Tin) - hSat(Twb)) / (Tin - Twb), m = G * Cs / (L * CPW);
 const e = Math.abs(1 - m) < 1e-6 ? ntu / (1 + ntu) : (1 - Math.exp(-ntu * (1 - m))) / (1 - m * Math.exp(-ntu * (1 - m)));
 let Q = e * G * (hSat(Tin) - hin); Q = clamp(Q, 0, L * CPW * (Tin - Twb));
 const hout = hin + Q / G, Tair = tSat(hout), E = clamp(G * (wsat(Tair) - win), 0, 0.2 * L);
 return { Q, E, Tout: (L * CPW * Tin - Q) / ((L - E) * CPW), ntu, eps: e, Tair }
}

