/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Vapour–liquid equilibrium of water, ethanol and methanol, for the distillation column (equipment/column.js).
   Modified Raoult law: y_i·P = x_i·γ_i·Psat_i(T). Ideal vapour; the Poynting factor is left out (below 3 bar it changes
   K by less than 0.5 %).

   Activity coefficients γ: original UNIFAC (Fredenslund, Jones and Prausnitz 1975), with the group volumes and areas
   R, Q and the main-group interaction parameters a_nm (K) of the published revisions: Skjold-Jørgensen et al., Ind. Eng.
   Chem. Process Des. Dev. 18 (1979) 714; Gmehling et al., ibid. 21 (1982) 118; Macedo et al., ibid. 22 (1983) 676;
   Tiegs et al., Ind. Eng. Chem. Res. 26 (1987) 159; Hansen et al., ibid. 30 (1991) 2352; Wittig et al., ibid. 42 (2003) 183.
   UNIFAC is a prediction from groups, not a fit to these mixtures. For ethanol–water it gives the azeotrope at
   0.894 mol/mol ethanol and 78.06 °C at 1 atm (measured: 0.894 at 78.15 °C), see tests/column.test.js.

   Vapour pressure:
   - water: the Antoine constants LoopLab uses for boiling up to 100 °C (physics/water.js boilAt: A 8.07131,
     B 1730.63, C 233.426, mmHg and °C), also above 100 °C: one smooth curve, without the 0.5 % step that switching to the
     second set at 100 °C would make. At 120 °C it gives 1.993 bar (steam tables 1.985 bar);
   - ethanol: NIST WebBook, Antoine (bar, K) of Ambrose and Sprake (1970), 292.77–366.63 K;
   - methanol: NIST WebBook, Antoine (bar, K) of Ambrose and Sprake (1970), 288.1–356.83 K.
   Above those ranges the equations are extrapolated; the column limits its pressure (0.3 to 2.5 bar a) so that trays stay
   below about 130 °C.

   Heat of vaporisation, J/mol: water from physics/water.js latent (2257 kJ/kg at 100 °C, Watson exponent 0.38);
   ethanol and methanol from the NIST WebBook correlation ΔvapH = A·exp(−α·Tr)·(1 − Tr)^β (Majer and Svoboda 1985):
   ethanol A 50.43 kJ/mol, α −0.4475, β 0.4989, Tc 513.9 K; methanol A 45.3, α −0.31, β 0.4241, Tc 512.6 K.

   Liquid heat capacity, J/(mol·K), NIST WebBook: water Shomate equation (Chase 1998, 298–500 K); ethanol
   98.39 + 0.5368·(T − 273.25) (Pedersen et al. 1975, 298–348 K); methanol 81.13 at 298.15 K (Carlson and Westrum 1971)
   and 86.2 at 323 K (Hough et al. 1950), joined by a straight line. Outside the ranges the end value is kept. Dissolved
   substances that do not evaporate are given the heat capacity of water per mole. */
import { latent } from "./water.js";

/** Volatile components, in this order. Keys are LoopLab substance keys; "h2o" is the solvent. */
export const VOLATILE = ["h2o", "etoh", "meoh"];
export const MW = { h2o: 18.015, etoh: 46.069, meoh: 32.042 };

/* ---------- UNIFAC ---------- */
/* subgroups: [main group, R, Q] */
const SUB = { CH3: [1, 0.9011, 0.848], CH2: [1, 0.6744, 0.54], OH: [5, 1.0, 1.2], CH3OH: [6, 1.4311, 1.432], H2O: [7, 0.92, 1.4] };
/* main-group interaction parameters a(n, m), K */
const A = { 1: { 1: 0, 5: 986.5, 6: 697.2, 7: 1318 }, 5: { 1: 156.4, 5: 0, 6: -137.1, 7: 353.5 }, 6: { 1: 16.51, 5: 249.1, 6: 0, 7: -180.95 }, 7: { 1: 300, 5: -229.1, 6: 289.6, 7: 0 } };
const GROUPS = { h2o: { H2O: 1 }, etoh: { CH3: 1, CH2: 1, OH: 1 }, meoh: { CH3OH: 1 } };
const SG = Object.keys(SUB), NC = VOLATILE.length;
const NU = VOLATILE.map(c => SG.map(g => GROUPS[c][g] || 0));          // ν_k(i)
const RI = NU.map(v => v.reduce((a, n, k) => a + n * SUB[SG[k]][1], 0)), QI = NU.map(v => v.reduce((a, n, k) => a + n * SUB[SG[k]][2], 0));
const QK = SG.map(g => SUB[g][2]), MAIN = SG.map(g => SUB[g][0]);

function lnGammaGroups(X, psi) {                                        // ln Γ_k for group mole fractions X
 let s = 0; const th = X.map((x, k) => { const v = QK[k] * x; s += v; return v }); for (let k = 0; k < th.length; k++) th[k] = s > 0 ? th[k] / s : 0;
 const den = SG.map((_, m) => { let d = 0; for (let n = 0; n < SG.length; n++) d += th[n] * psi[n][m]; return d });
 return SG.map((_, k) => { let t = 0; for (let m = 0; m < SG.length; m++) if (th[m] > 0) t += th[m] * psi[k][m] / den[m]; return QK[k] * (1 - Math.log(den[k]) - t) })
}
/* pure-component ln Γ_k(i) do not depend on composition: cached per temperature */
let cacheT = NaN, cachePsi = null, cachePure = null;
function psiAt(T) {
 if (T === cacheT) return; cacheT = T;
 cachePsi = SG.map((_, n) => SG.map((_, m) => Math.exp(-A[MAIN[n]][MAIN[m]] / T)));
 cachePure = NU.map(v => { const tot = v.reduce((a, b) => a + b, 0); return lnGammaGroups(v.map(n => n / tot), cachePsi) })
}

/** Activity coefficients of the volatile components at T (K) and liquid mole fractions x (array in VOLATILE order,
    of the volatile part only; it is normalised here). */
export function gammas(T, x) {
 psiAt(T); let sx = 0; for (const v of x) sx += v; const z = x.map(v => sx > 0 ? v / sx : 1 / NC);
 let sr = 0, sq = 0; for (let i = 0; i < NC; i++) { sr += z[i] * RI[i]; sq += z[i] * QI[i] }
 let nt = 0; const X = SG.map((_, k) => { let a = 0; for (let i = 0; i < NC; i++) a += z[i] * NU[i][k]; nt += a; return a }); for (let k = 0; k < X.length; k++) X[k] /= nt;
 const lnG = lnGammaGroups(X, cachePsi);
 return z.map((_, i) => {
  const V = RI[i] / sr, F = QI[i] / sq, comb = 1 - V + Math.log(V) - 5 * QI[i] * (1 - V / F + Math.log(V / F));
  let res = 0; for (let k = 0; k < SG.length; k++) if (NU[i][k]) res += NU[i][k] * (lnG[k] - cachePure[i][k]);
  return Math.exp(comb + res)
 })
}

/* ---------- pure components ---------- */
const ANT = { etoh: [5.24677, 1598.673, -46.424], meoh: [5.20409, 1581.341, -33.5] };
/** Vapour pressure, bar, at T in K. */
export function psat(c, T) {
 if (c === "h2o") return Math.pow(10, 8.07131 - 1730.63 / (233.426 + T - 273.15)) / 750.062;
 const [a, b, cc] = ANT[c]; return Math.pow(10, a - b / (T + cc))
}
/* d ln Psat / dT, 1/K */
function dlnPsat(c, T) { if (c === "h2o") { const t = T - 273.15 + 233.426; return Math.LN10 * 1730.63 / (t * t) } const [, b, cc] = ANT[c]; return Math.LN10 * b / ((T + cc) * (T + cc)) }
const DH = { etoh: [50.43e3, -0.4475, 0.4989, 513.9], meoh: [45.3e3, -0.31, 0.4241, 512.6] };
/** Heat of vaporisation, J/mol, at T in K. */
export function hvap(c, T) {
 if (c === "h2o") return latent(T - 273.15) * MW.h2o;
 const [a, al, be, tc] = DH[c], tr = Math.min(0.999, T / tc); return a * Math.exp(-al * tr) * Math.pow(1 - tr, be)
}
const lim = (T, a, b) => Math.min(b, Math.max(a, T));
/** Liquid heat capacity, J/(mol·K), at T in K. Any key that is not volatile: that of water. */
export function cpL(c, T) {
 if (c === "etoh") return 98.39 + 0.5368 * (lim(T, 298.15, 348.15) - 273.25);
 if (c === "meoh") return 81.13 + (86.2 - 81.13) / (323 - 298.15) * (lim(T, 298.15, 323) - 298.15);
 const t = lim(T, 298, 500) / 1000; return -203.606 + 1523.29 * t - 3196.413 * t * t + 2474.455 * t * t * t + 3.855326 / (t * t)
}

/** Bubble point. x: liquid moles (or mole fractions) per VOLATILE component; nv: moles of dissolved substances that do not
    evaporate (they dilute the liquid, ideal); P: bar(a); T0: start guess, K.
    Returns { T, K } with K_i = γ_i·Psat_i/P, or null without volatile liquid. Newton on ln Σ x_i·γ_i·Psat_i = ln P. */
export function bubble(x, nv, P, T0 = 360) {
 let sv = 0; for (const v of x) sv += v; if (!(sv > 0)) return null; const tot = sv + Math.max(0, nv);
 let T = isFinite(T0) ? lim(T0, 250, 480) : 360, K = null;
 for (let it = 0; it < 30; it++) {
  const g = gammas(T, x); let s = 0, d = 0; K = VOLATILE.map((c, i) => g[i] * psat(c, T) / P);
  for (let i = 0; i < NC; i++) { const v = x[i] / tot * K[i]; s += v; d += v * dlnPsat(VOLATILE[i], T) }
  const f = Math.log(s), step = lim(-f / (d / s), -25, 25); T = lim(T + step, 250, 480);
  if (Math.abs(step) < 1e-6) break
 }
 return { T, K }
}
