/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Acid/base equilibrium of the pH model "eq" (models.js). Ideal dilute solution, every concentration in mol/L.
   What mixes. Two things mix exactly by volume: E, the net charge of the strong ions (Na⁺, K⁺ positive, Cl⁻, NO₃⁻ negative,
   mol/L), and the total amount of each weak acid system (all its forms together). The pH is not mixed: it follows from them.
   Charge balance.   [H⁺] + E + Σ_s C_s·(z0_s − D_s) − [OH⁻] = 0
     C_s   total of system s; z0_s charge of its most protonated form (NH₄⁺ +1, HSO₄⁻ −1, the others 0)
     D_s   mean number of protons it has given away, Σ_j j·α_j, with α_j ∝ Π_{i≤j} Ka_i / [H⁺]^j
   The left side rises with [H⁺], so there is exactly one root. It is found by Newton's method on ln[H⁺] inside a bracket.
   Temperature. Ka from pK at 25 °C and the reaction enthalpy (van 't Hoff, ΔCp left out):
     pK(T) = pK25 + ΔrH/(R·ln10)·(1/T − 1/298.15).     Kw from the IAPWS table along the saturation line.
   Heat. The enthalpy of the acid/base state, kJ/L, relative to the strong ions and the fully protonated weak acids:
     Hc = Σ_s C_s·Σ_i D_s,i·ΔrH_s,i + ([OH⁻] − E)·ΔH_w          (D_s,i: fraction of system s past step i; ΔH_w = +55.815 kJ/mol)
   Mixing conserves Hc as an amount; the heat set free when a mixture settles is Hc(before) − Hc(after). This gives −55.8 kJ/mol
   for a strong acid with a strong base, −56.2 for acetic acid with NaOH, −51.95 for ammonia with HCl, and the partial heats of
   buffers, all from the same data.
   Not modelled: activity coefficients (pH off by about 0.1 above an ionic strength of about 0.1 mol/L), CO₂ leaving as gas,
   ΔCp of the steps, heats of dilution. */
import { SUBSTANCES } from "./substances.js";

/** Weak acid systems. st: [pK at 25 °C and zero ionic strength, ΔrH kJ/mol] per step. Source "goldberg" for all of them. */
export const SYSTEMS = {
 hso4: { n: "Hydrogen sulfate / sulfate", z0: -1, st: [[1.987, -22.4]] },
 po4:  { n: "Phosphoric acid / phosphates", z0: 0, st: [[2.148, -8.0], [7.198, 3.6], [12.35, 16.0]] },
 ox:   { n: "Oxalic acid / oxalates", z0: 0, st: [[1.27, -3.9], [4.266, 7.00]] },
 cit:  { n: "Citric acid / citrates", z0: 0, st: [[3.128, 4.07], [4.761, 2.23], [6.396, -3.38]] },
 ac:   { n: "Acetic acid / acetate", z0: 0, st: [[4.756, -0.41]] },
 co3:  { n: "Carbonic acid / bicarbonate / carbonate", z0: 0, st: [[6.351, 9.15], [10.329, 14.70]] },
 bor:  { n: "Boric acid / borate", z0: 0, st: [[9.237, 13.8]] },
 nh4:  { n: "Ammonium / ammonia", z0: 1, st: [[9.245, 51.95]] }
};
const SK = Object.keys(SYSTEMS);
/** Heat of H⁺ + OH⁻ → H₂O reversed, kJ/mol (CODATA key values: −285.830 − (−230.015) = −55.815 for the forward reaction). */
export const DHW = 55.815;
/** pKw of water along the saturation line, IAPWS R11-24 (2024) table 3: [°C, pKw]. */
export const PKW = [[0, 14.95], [25, 13.99], [50, 13.26], [75, 12.70], [100, 12.25], [150, 11.64], [200, 11.31], [250, 11.19], [300, 11.29]];
const RLN10 = 8.314462618e-3 * Math.LN10, T25 = 298.15;
/** pKw at T °C: linear between the table values, the end values outside. */
export function pKwOf(T) {
 if (!(T > PKW[0][0])) return PKW[0][1]; for (let i = 1; i < PKW.length; i++) if (T <= PKW[i][0]) { const [a, p] = PKW[i - 1], [b, q] = PKW[i]; return p + (q - p) * (T - a) / (b - a) } return PKW[PKW.length - 1][1]
}
/** pK of a step at T °C. */
export const pKAt = (pK25, dH, T) => pK25 + dH / RLN10 * (1 / (T + 273.15) - 1 / T25);

/** What a composition {key: mol/L} means for acid and base: E (strong ions), tot {system: mol/L}, rel (it holds anything that counts). */
export function ionsOf(cq) {
 let E = 0, rel = false; const tot = {};
 for (const k in cq) { const S = SUBSTANCES[k], c = cq[k]; if (!S || !(c > 0)) continue; if (S.zs) { E += S.zs * c; rel = true } if (S.wk) for (const s in S.wk) { tot[s] = (tot[s] || 0) + S.wk[s][0] * c; rel = true } }
 return { E, tot, rel }
}
/* ln Ka of every step of the systems present, at T */
function lnKa(tot, T) { const o = []; for (const s of SK) if (tot[s] > 0) o.push([SYSTEMS[s], tot[s], SYSTEMS[s].st.map(([p, h]) => -pKAt(p, h, T) * Math.LN10)]); return o }
/* fractions α_j of one system at ln[H⁺] = lh */
function alphas(lk, lh) { const t = [0]; let a = 0; for (let j = 0; j < lk.length; j++) { a += lk[j]; t.push(a - (j + 1) * lh) } const m = Math.max(...t); let S = 0; const f = t.map(v => { const e = Math.exp(v - m); S += e; return e }); return f.map(v => v / S) }
/* charge of the weak systems and its derivative by ln[H⁺] */
function weak(L, lh) { let q = 0, dq = 0; for (const [Y, C, lk] of L) { const f = alphas(lk, lh); let m = 0, m2 = 0; f.forEach((v, j) => { m += j * v; m2 += j * j * v }); q += C * (Y.z0 - m); dq += C * (m2 - m * m) } return [q, dq] }

/** E of a solution with this pH, T °C and composition: the inverse of pHOfEq. */
export function eOfPHq(pH, T = 25, cq) {
 const kw = Math.pow(10, -pKwOf(T)), h = Math.pow(10, -pH); let e = kw / h - h;
 if (cq) { const { tot } = ionsOf(cq), L = lnKa(tot, T); if (L.length) e -= weak(L, -pH * Math.LN10)[0] }
 return e
}
/** pH of a solution with strong-ion charge E (mol/L) and composition cq at T °C. */
export function pHOfEq(E, T = 25, cq) {
 const kw = Math.pow(10, -pKwOf(T)), L = cq ? lnKa(ionsOf(cq).tot, T) : [];
 if (!L.length) { const r = Math.sqrt(E * E + 4 * kw), h = E > 0 ? 2 * kw / (E + r) : (r - E) / 2; return -Math.log10(h) }
 // f(lh) = h + E + q − kw/h rises with lh; Newton with a bracket
 let lo = -40 * Math.LN10, hi = 3 * Math.LN10, x = -7 * Math.LN10;
 for (let i = 0; i < 100; i++) {
  const h = Math.exp(x), [q, dq] = weak(L, x), f = h + E + q - kw / h, d = h + kw / h + dq;
  if (f > 0) hi = x; else lo = x;
  let n = x - f / d; if (!(n > lo && n < hi)) n = (lo + hi) / 2;
  if (Math.abs(n - x) < 1e-12 || hi - lo < 1e-12) { x = n; break } x = n
 }
 return -x / Math.LN10
}
/** Enthalpy of the acid/base state, kJ/L (see the head of this file). */
export function hcOf(pH, T = 25, E = 0, cq) {
 const kw = Math.pow(10, -pKwOf(T)); let H = (kw / Math.pow(10, -pH) - E) * DHW;
 if (cq) { const L = lnKa(ionsOf(cq).tot, T); for (const [Y, C, lk] of L) { const f = alphas(lk, -pH * Math.LN10); let past = 1; for (let i = 0; i < Y.st.length; i++) { past -= f[i]; H += C * past * Y.st[i][1] } } }
 return H
}
/** A mixture settles: E and composition cq at T °C, hm the enthalpy it brought along (kJ/L, mixed from its parts). Returns
    the pH, the temperature after the heat of the acid/base reactions, and that heat Q (kJ/L, positive = set free). */
export function settle(E, T, cq, hm, cp = 4.18) { let pH = pHOfEq(E, T, cq); const Q = hm - hcOf(pH, T, E, cq); if (Q) { T += Q / cp; pH = pHOfEq(E, T, cq) } return { pH, T, Q } }
/** pH of a composition alone (a source or a tank's starting contents); undefined when nothing in it is an acid or a base. */
export function pHOfComp(cq, T = 25) { const { E, rel } = ionsOf(cq || {}); return rel ? pHOfEq(E, T, cq) : undefined }
/** Fractions of each form of the systems in cq at this pH: [{ s, n, C, f: [α0, α1, …] }]. */
export function speciesAt(cq, pH, T = 25) { const { tot } = ionsOf(cq || {}); return SK.filter(s => tot[s] > 0).map(s => ({ s, n: SYSTEMS[s].n, C: tot[s], f: alphas(SYSTEMS[s].st.map(([p, h]) => -pKAt(p, h, T) * Math.LN10), -pH * Math.LN10) })) }
