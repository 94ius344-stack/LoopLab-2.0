/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Water and steam for the boiling model (fs.model.boil, docs/ENGINEERING_MODEL.md "Boiling and coking").
   Engineering estimates, not steam tables:
     boiling point  Antoine equation for water, 1 to 374 °C (within 0.2 % of IAPWS-IF97 from 1 to 5 bar(a))
     latent heat    Watson correlation from 2257 kJ/kg at 100 °C: L = 2257·((647.1 − T)/(647.1 − 373.15))^0.38
                    (5 bar(a): 2084 kJ/kg against 2107 in the steam tables, −1.1 %)
     liquid         cp of the stream, 1 kg/L (as everywhere in LoopLab)
     steam          cp 2.0 kJ/(kg·K) above the boiling point, only once all of it is steam
   A stream with steam carries its temperature T, the mass fraction that is steam vf, and its heat content per kg counted as
   the temperature the liquid alone would have, te (= T + vf·L/cp below full evaporation). flash() turns te into T and vf
   at a pressure. A stream without steam has no vf and no te: everything that existed before reads it unchanged. */
import { clamp } from "../core/constants.js";

export const TCRIT = 647.1, CP_STEAM = 2.0;
/** Boiling point of water at P bar(a), °C (Antoine, 1 to 374 °C). */
export function boilAt(P) { const L = Math.log10(Math.max(0.05, P) * 750.062); return P > 1.01325 ? 1810.94 / (8.14019 - L) - 244.485 : 1730.63 / (8.07131 - L) - 233.426 }
/** Latent heat of water at T °C, kJ/kg (Watson). */
export const latent = T => 2257 * Math.pow(Math.max(0, TCRIT - (T + 273.15)) / (TCRIT - 373.15), 0.38);
/** Liquid-equivalent temperature of stream properties pr (its heat content per kg divided by cp). */
export const teq = pr => pr.vf > 0 && isFinite(pr.te) ? pr.te : pr.T;
/** Temperature, steam fraction and te of water with liquid-equivalent temperature Teq at P bar(a). */
export function flash(Teq, P, cp) {
 const c = cp || 4.18, Ts = boilAt(P); if (!(Teq > Ts)) return { T: Teq, vf: 0, te: Teq };
 const L = latent(Ts), e = c * (Teq - Ts); if (e <= L) return { T: Ts, vf: clamp(e / L, 0, 1), te: Teq };
 return { T: Ts + (e - L) / CP_STEAM, vf: 1, te: Teq }
}
