/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Reactions of the stirred reactor. A reaction is data; the reactor model (physics/reactor.js) has no reaction of its own.
     n, s        name and short name              eq   equation as text
     key         reactant that conversion, yield and selectivity refer to
     with        second reactant, or ""           need  mol of it per mol of key
     want        wanted product                   eqv  mol of key that went into 1 mol of each substance made from it
     steps       [{ n, nu, ord, k0, Ea, dH, src }] elementary steps of the form r = k0·exp(−Ea/RT)·Π c^ord, mol/(L s)
                 nu  mol made (+) or used (−) per mol of this step; h2o is written so that the atoms balance, but not tracked
                 ord reaction orders; k0 in L and mol and s; Ea kJ/mol; dH kJ per mol of this step, null = no reliable value found
     T           range of temperatures the data were made for or used in, °C, or null when the source does not state it
     cm          highest feed concentration covered, mol/L, or null when the source does not state it
                 ord may name h2o: its concentration is then the water in the liquid, (1000 − Σ c·M)/18.015 mol/L at 1 kg/L
     facts       [what, value, conditions, source key] shown to the user; notes: limits in plain words
   A new reaction of this kind needs no new code. A test checks the atoms, the units in use and the sources. */
import { SUBSTANCES, SOLVENT, CMAX, atomsOf } from "./substances.js";

export const RGAS = 8.314462618e-3;   // kJ/(mol K)
const H = 3600;

export const REACTIONS = {
 sapon: {
  n: "Ethyl acetate + sodium hydroxide", s: "Saponification", eq: "CH₃COOC₂H₅ + NaOH → CH₃COONa + C₂H₅OH",
  key: "etoac", with: "naoh", need: 1, want: "naoac", eqv: { naoac: 1 },
  steps: [{ n: "Saponification", nu: { etoac: -1, naoh: -1, naoac: 1, etoh: 1 }, ord: { etoac: 1, naoh: 1 }, k0: 1.001e7, Ea: 45.38, dH: null, src: "borov" }],
  T: [17, 32], cm: 0.1,
  facts: [["Rate constant k₀", "1.001·10⁷ L/(mol s)", "fitted at 17 to 32 °C, both solutions 0.1 mol/L", "borov"], ["Activation energy", "45.38 kJ/mol", "same measurements", "borov"], ["Reaction heat", "not included", "no measured value was found, so the reaction makes no heat here", ""]],
  notes: ["Heat of this reaction is not included."]
 },
 thio: {
  n: "Sodium thiosulfate + hydrogen peroxide", s: "Thiosulfate oxidation", eq: "2 Na₂S₂O₃ + 4 H₂O₂ → Na₂S₃O₆ + Na₂SO₄ + 4 H₂O",
  key: "s2o3", with: "h2o2", need: 2, want: "s3o6", eqv: { s3o6: 2 },
  steps: [{ n: "Oxidation", nu: { s2o3: -1, h2o2: -2, s3o6: 0.5, so4: 0.5, h2o: 2 }, ord: { s2o3: 1, h2o2: 1 }, k0: 2.13e10, Ea: 68.5, dH: -586.2, src: "lo" }],
  T: [20, 60], cm: 2.2,
  facts: [["Rate constant k₀", "2.13·10¹⁰ L/(mol s)", "dilute solution in water, constant pH", "lo"], ["Activation energy", "68.5 kJ/mol", "same data set", "lo"], ["Reaction heat", "−586.2 kJ per mol thiosulfate", "same data set", "lo"], ["Check", "final temperature 51.5 °C, measured about 52 °C", "small insulated reactor; start-up not confirmed", "salmi"]],
  notes: ["Above 60 °C hydrogen peroxide also breaks down and makes oxygen gas. That is not in the model."]
 },
 cpenol: {
  n: "Cyclopentadiene to cyclopentenol", s: "Cyclopentenol synthesis", eq: "C₅H₆ + H₂O → C₅H₇OH",
  key: "cpd", with: "", need: 0, want: "cpenol", eqv: { cpenol: 1, cpdiol: 1, dcpd: 2 },
  steps: [
   { n: "Cyclopentenol forms", nu: { cpd: -1, h2o: -1, cpenol: 1 }, ord: { cpd: 1 }, k0: 1.287e12 / H, Ea: 9758.3 * RGAS, dH: 4.2, src: "klatt" },
   { n: "Cyclopentenol reacts on to the diol", nu: { cpenol: -1, h2o: -1, cpdiol: 1 }, ord: { cpenol: 1 }, k0: 1.287e12 / H, Ea: 9758.3 * RGAS, dH: -11.0, src: "klatt" },
   { n: "Two cyclopentadiene join", nu: { cpd: -1, dcpd: 0.5 }, ord: { cpd: 2 }, k0: 9.043e9 / H, Ea: 8560 * RGAS, dH: -41.85, src: "klatt" }],
  T: [100, 140], cm: 5.7,
  facts: [["Rate constants 1 and 2", "1.287·10¹² 1/h", "benchmark operated near 110 to 135 °C", "klatt"], ["Ea/R of 1 and 2", "9758.3 K", "same", "klatt"], ["Rate constant 3", "9.043·10⁹ L/(mol h)", "same", "klatt"], ["Ea/R of 3", "8560 K", "same", "klatt"], ["Reaction heats", "+4.2, −11.0, −41.85 kJ/mol", "± 2.36, 1.92, 1.41", "klatt"], ["Heat capacity of the liquid", "2.812 kJ/(L K)", "0.9342 kg/L × 3.01 kJ/(kg K)", "klatt"]],
  notes: ["Published data of a control benchmark, not measurements.", "The acid catalyst is part of the constants and is not shown."]
 },
 // added in 2.0.0-beta.15 (docs/REPORT_01_RESEARCH.txt)
 eoh: {
  n: "Ethylene oxide hydration", s: "Glycol synthesis", eq: "C₂H₄O + H₂O → C₂H₆O₂ (and on to DEG and TEG)",
  key: "eo", with: "", need: 0, want: "meg", eqv: { meg: 1, deg: 2, teg: 3 },
  steps: [
   { n: "Ethylene glycol forms", nu: { eo: -1, h2o: -1, meg: 1 }, ord: { eo: 1, h2o: 1 }, k0: Math.exp(13.62) / 60, Ea: 8220 * RGAS, dH: -78.47, src: "altiokka" },
   { n: "Glycol takes a second oxide: diethylene glycol", nu: { meg: -1, eo: -1, deg: 1 }, ord: { meg: 1, eo: 1 }, k0: Math.exp(15.57) / 60, Ea: 8700 * RGAS, dH: -72.8, src: "altiokka" },
   { n: "Diethylene glycol takes a third: triethylene glycol", nu: { deg: -1, eo: -1, teg: 1 }, ord: { deg: 1, eo: 1 }, k0: Math.exp(16.06) / 60, Ea: 8900 * RGAS, dH: -80.0, src: "altiokka" }],
  T: null, cm: null,
  facts: [["Rate law", "−r(EO) = k₁·c(water)·c(EO) + k₂·c(MEG)·c(EO) + k₃·c(DEG)·c(EO)", "without catalyst", "altiokka"], ["k₁", "exp(13.62 − 8220/T) L/(mol min)", "T in K", "altiokka"], ["k₂", "exp(15.57 − 8700/T) L/(mol min)", "T in K", "altiokka"], ["k₃", "exp(16.06 − 8900/T) L/(mol min)", "T in K", "altiokka"], ["Reaction heats", "−78.47, −72.8, −80.0 kJ/mol", "calculated from the formation enthalpies of the liquids; heat of mixing not included", "nist"]],
  notes: ["The temperatures and strengths the constants were measured at are not given in the abstract that was read.", "Ethylene oxide boils at about 11 °C. Real plants keep it in solution under pressure; LoopLab does not model it leaving as gas.", "More water gives more ethylene glycol and less DEG and TEG: the water competes for the oxide."]
 },
 ac2o: {
  n: "Acetic anhydride hydrolysis", s: "Anhydride hydrolysis", eq: "(CH₃CO)₂O + H₂O → 2 CH₃COOH",
  key: "ac2o", with: "", need: 0, want: "hac", eqv: { hac: 0.5 },
  steps: [{ n: "Hydrolysis", nu: { ac2o: -1, h2o: -1, hac: 2 }, ord: { ac2o: 1 }, k0: Math.exp(12.74), Ea: 11.2 * 4.184, dH: -14.4 * 4.184, src: "shatyn" }],
  T: null, cm: null,
  facts: [["Rate constant k₀", "exp(12.74 ± 0.94) = 3.4·10⁵ 1/s", "first order, excess water", "shatyn"], ["Activation energy", "11.2 ± 0.5 kcal/mol = 46.9 kJ/mol", "same work", "shatyn"], ["Reaction heat", "−14.4 ± 0.2 kcal/mol = −60.3 kJ/mol", "measured in the same work", "shatyn"], ["Check", "−56.2 kJ/mol from formation enthalpies", "2·(−483.52) − (−625.0) − (−285.83)", "nist"]],
  notes: ["The acetic acid it makes is a weak acid: with the pH model Equilibrium the pH falls as the reaction goes on.", "First order holds in excess water only. The temperatures of the measurements are not given in the abstract that was read."]
 },
 poh: {
  n: "Propylene oxide hydration (acid catalysed)", s: "Propylene glycol synthesis", eq: "C₃H₆O + H₂O → C₃H₈O₂",
  key: "po", with: "", need: 0, want: "pg", eqv: { pg: 1 },
  steps: [{ n: "Propylene glycol forms", nu: { po: -1, h2o: -1, pg: 1 }, ord: { po: 1 }, k0: 36.89, Ea: 23.731, dH: -92.57, src: "pgmicro" }],
  T: [10, 25], cm: null,
  facts: [["Rate constant A", "36.89 1/s", "apparent, first order in propylene oxide, HCl catalyst included", "pgmicro"], ["Activation energy", "2.3731·10⁴ J/mol", "283.15 to 298.15 K, PO : water = 1 : 3.73 mol", "pgmicro"], ["Reaction heat", "−92.6 kJ/mol", "calculated from the formation enthalpies of the liquids", "nist"]],
  notes: ["Apparent constants of one microchannel reactor with hydrochloric acid as catalyst. The acid is part of the constants and is not shown.", "Without the catalyst the authors saw no substantial reaction.", "Propylene oxide boils at about 34 °C; LoopLab does not model it leaving as gas."]
 }
};
/* Reactions that are complete at once wherever the substances meet: in pipes, mixers, tanks and reactors. Proton transfer between a
   strong acid and a strong base is faster than any mixing (about 1.4·10¹¹ L/(mol s)), so a rate would only make the model stiff.
   dH is per mol of the step. It is the standard value at infinite dilution from the CODATA key values, ΔfH(H₂O,l) − ΔfH(OH⁻,aq) =
   −285.830 − (−230.015) = −55.815 kJ per mol of water. Measured values at finite strength are about −57 kJ/mol; the difference is the
   heat of dilution, which LoopLab does not model. For sulfuric acid the heat of its second step and of dilution are left out too. */
export const INSTANT = {
 neuhcl: { n: "Hydrochloric acid + sodium hydroxide", s: "Neutralisation", eq: "HCl + NaOH → NaCl + H₂O", nu: { hcl: -1, naoh: -1, nacl: 1, h2o: 1 }, dH: -55.815, src: "codata" },
 neuh2so4: { n: "Sulfuric acid + sodium hydroxide", s: "Neutralisation", eq: "H₂SO₄ + 2 NaOH → Na₂SO₄ + 2 H₂O", nu: { h2so4: -1, naoh: -2, so4: 1, h2o: 2 }, dH: -111.63, src: "codata", hso4: true },
 /* Added in 2.0.0-beta.15. In the order a base meets acids: strong acids first, then the weak acids from the strongest (lowest pK).
    dH = Σ ΔrH of the acid steps (goldberg) − 55.815 kJ per mol of H⁺ + OH⁻ (codata). For the pH model "eq" these reactions only
    rename what is dissolved; the pH and the heat there come from acidbase.js, which also covers steps that are not complete. */
 neuhno3: { n: "Nitric acid + sodium hydroxide", s: "Neutralisation", eq: "HNO₃ + NaOH → NaNO₃ + H₂O", nu: { hno3: -1, naoh: -1, nano3: 1, h2o: 1 }, dH: -55.815, src: "codata" },
 neukcl: { n: "Hydrochloric acid + potassium hydroxide", s: "Neutralisation", eq: "HCl + KOH → KCl + H₂O", nu: { hcl: -1, koh: -1, kcl: 1, h2o: 1 }, dH: -55.815, src: "codata" },
 neukno3: { n: "Nitric acid + potassium hydroxide", s: "Neutralisation", eq: "HNO₃ + KOH → KNO₃ + H₂O", nu: { hno3: -1, koh: -1, kno3: 1, h2o: 1 }, dH: -55.815, src: "codata" },
 neuk2so4: { n: "Sulfuric acid + potassium hydroxide", s: "Neutralisation", eq: "H₂SO₄ + 2 KOH → K₂SO₄ + 2 H₂O", nu: { h2so4: -1, koh: -2, k2so4: 1, h2o: 2 }, dH: -111.63, src: "codata", hso4: true },
 neuhso4: { n: "Sodium bisulfate + sodium hydroxide", s: "Neutralisation", eq: "NaHSO₄ + NaOH → Na₂SO₄ + H₂O", nu: { nahso4: -1, naoh: -1, so4: 1, h2o: 1 }, dH: -78.215, src: "goldberg" },
 neuh3po4: { n: "Phosphoric acid + sodium hydroxide", s: "Neutralisation, step 1", eq: "H₃PO₄ + NaOH → NaH₂PO₄ + H₂O", nu: { h3po4: -1, naoh: -1, nah2p: 1, h2o: 1 }, dH: -63.815, src: "goldberg" },
 neuox: { n: "Oxalic acid + sodium hydroxide", s: "Neutralisation", eq: "H₂C₂O₄ + 2 NaOH → Na₂C₂O₄ + 2 H₂O", nu: { oxac: -1, naoh: -2, na2ox: 1, h2o: 2 }, dH: -108.53, src: "goldberg" },
 neucit: { n: "Citric acid + sodium hydroxide", s: "Neutralisation", eq: "C₆H₈O₇ + 3 NaOH → Na₃C₆H₅O₇ + 3 H₂O", nu: { citac: -1, naoh: -3, na3cit: 1, h2o: 3 }, dH: -164.525, src: "goldberg" },
 neuhac: { n: "Acetic acid + sodium hydroxide", s: "Neutralisation", eq: "CH₃COOH + NaOH → CH₃COONa + H₂O", nu: { hac: -1, naoh: -1, naoac: 1, h2o: 1 }, dH: -56.225, src: "goldberg" },
 neunah2p: { n: "Sodium dihydrogen phosphate + sodium hydroxide", s: "Neutralisation, step 2", eq: "NaH₂PO₄ + NaOH → Na₂HPO₄ + H₂O", nu: { nah2p: -1, naoh: -1, na2hp: 1, h2o: 1 }, dH: -52.215, src: "goldberg" },
 neuco2: { n: "Carbon dioxide + sodium hydroxide", s: "Absorption", eq: "CO₂ + NaOH → NaHCO₃", nu: { co2: -1, naoh: -1, nahco3: 1 }, dH: -46.665, src: "goldberg" },
 neunh4: { n: "Ammonium chloride + sodium hydroxide", s: "Ammonia set free", eq: "NH₄Cl + NaOH → NH₃ + NaCl + H₂O", nu: { nh4cl: -1, naoh: -1, nh3: 1, nacl: 1, h2o: 1 }, dH: -3.865, src: "goldberg" },
 neuhco3: { n: "Sodium bicarbonate + sodium hydroxide", s: "Neutralisation", eq: "NaHCO₃ + NaOH → Na₂CO₃ + H₂O", nu: { nahco3: -1, naoh: -1, na2co3: 1, h2o: 1 }, dH: -41.115, src: "goldberg" },
 neuna2hp: { n: "Disodium hydrogen phosphate + sodium hydroxide", s: "Neutralisation, step 3", eq: "Na₂HPO₄ + NaOH → Na₃PO₄ + H₂O", nu: { na2hp: -1, naoh: -1, na3po4: 1, h2o: 1 }, dH: -39.815, src: "goldberg" },
 acdco3: { n: "Sodium carbonate + hydrochloric acid", s: "Carbonate to bicarbonate", eq: "Na₂CO₃ + HCl → NaHCO₃ + NaCl", nu: { na2co3: -1, hcl: -1, nahco3: 1, nacl: 1 }, dH: -14.70, src: "goldberg" },
 acdnh3: { n: "Ammonia + hydrochloric acid", s: "Neutralisation", eq: "NH₃ + HCl → NH₄Cl", nu: { nh3: -1, hcl: -1, nh4cl: 1 }, dH: -51.95, src: "goldberg" },
 acdnh3s: { n: "Ammonia + sulfuric acid", s: "Ammonium sulfate", eq: "2 NH₃ + H₂SO₄ → (NH₄)₂SO₄", nu: { nh3: -2, h2so4: -1, nh4so4: 1 }, dH: -126.3, src: "goldberg" },
 acdhco3: { n: "Sodium bicarbonate + hydrochloric acid", s: "Carbon dioxide set free", eq: "NaHCO₃ + HCl → CO₂ + NaCl + H₂O", nu: { nahco3: -1, hcl: -1, co2: 1, nacl: 1, h2o: 1 }, dH: -9.15, src: "goldberg" },
 acdac: { n: "Sodium acetate + hydrochloric acid", s: "Acetic acid set free", eq: "CH₃COONa + HCl → CH₃COOH + NaCl", nu: { naoac: -1, hcl: -1, hac: 1, nacl: 1 }, dH: 0.41, src: "goldberg", eqOnly: true }
};
const INST = Object.values(INSTANT);
/** Runs the instant reactions to completion in c {key: mol/L} (changed in place). Returns the heat set free, kJ per litre.
    The list is run again while something still reacts (a product of a later reaction can meet an earlier one), at most 4 times.
    pm: pH model; reactions marked eqOnly run only with "eq", so projects made before 2.0.0-beta.15 keep their results. */
export function neutralise(c, pm) {
 let q = 0;
 for (let pass = 0; pass < 4; pass++) {
  let any = false;
  for (const R of INST) {
   if (R.eqOnly && pm !== "eq") continue;
   let x = Infinity; for (const k in R.nu) if (R.nu[k] < 0) x = Math.min(x, Math.max(0, c[k] || 0) / -R.nu[k]); if (!(x > 1e-15)) continue;
   for (const k in R.nu) if (k !== SOLVENT.key) c[k] = R.nu[k] < 0 ? Math.max(0, (c[k] || 0) + R.nu[k] * x) : (c[k] || 0) + R.nu[k] * x; q -= R.dH * x; any = true
  }
  if (!any) break
 }
 return q
}
/** Products the instant reactions can make from substances s, and the substances on a sheet with them. */
export const instantFrom = s => { const o = new Set(); for (const R of INST) if (Object.keys(R.nu).filter(k => R.nu[k] < 0).every(k => s.has(k))) for (const k in R.nu) if (R.nu[k] > 0 && k !== SOLVENT.key) o.add(k); return o };
/* ---------- a reaction of the user's own (Advanced, for a teacher) ----------
   Stored in the project on the reactor: p.rx = "user", p.rxd = { n, nu, ord, k0, Ea, dH, T: [lo, hi], src }. One elementary step,
   r = k0·exp(−Ea/RT)·Π c^ord, between substances LoopLab knows. It is refused, never run, when its atoms do not balance, a number is
   out of range, it names no source, or it is so fast that the reactor model could not follow it. LoopLab checks the form, not the
   numbers: such a reaction is always shown as defined by the user and not checked. */
export const UMAX = { k0: 1e25, Ea: 250, dH: 1500, nu: 10, ord: 3, T: [-20, 250], rate: 500 };
const fin = v => typeof v === "number" && Number.isFinite(v);
export const isSp = k => k === SOLVENT.key || Object.hasOwn(SUBSTANCES, k);
const sname = k => k === SOLVENT.key ? "water" : SUBSTANCES[k].n.toLowerCase();
const coef = v => v === 1 ? "" : `${+v.toPrecision(4)} `;
/** Text of an equation {key: nu}. */
export const eqText = nu => { const sh = k => k === SOLVENT.key ? "H₂O" : SUBSTANCES[k].show, E = Object.entries(nu); return `${E.filter(([, v]) => v < 0).map(([k, v]) => coef(-v) + sh(k)).join(" + ")} → ${E.filter(([, v]) => v > 0).map(([k, v]) => coef(v) + sh(k)).join(" + ")}` };
const memo = new WeakMap();
/** Checks a user reaction. { R } when it can run, { errs: [text] } when not. */
export function userReaction(d) {
 if (!d || typeof d !== "object") return { errs: ["No reaction is defined"] };
 if (memo.has(d)) return memo.get(d);
 const out = build(d); memo.set(d, out); return out
}
function build(d) {
 const E = [], nu = d.nu && typeof d.nu === "object" ? d.nu : {}, ord = d.ord && typeof d.ord === "object" ? d.ord : {}, n = typeof d.n === "string" ? d.n.trim() : "", src = typeof d.src === "string" ? d.src.trim() : "";
 const K = Object.keys(nu); if (K.some(k => !isSp(k))) E.push("A substance is not known to LoopLab");
 if (K.some(k => !fin(nu[k]) || nu[k] === 0 || Math.abs(nu[k]) > UMAX.nu)) E.push(`Each amount in the equation must be a number from 0.01 to ${UMAX.nu}`);
 const re = K.filter(k => k !== SOLVENT.key && nu[k] < 0), pr = K.filter(k => k !== SOLVENT.key && nu[k] > 0);
 if (re.length < 1 || re.length > 2) E.push("Use one or two reactants"); if (pr.length < 1 || pr.length > 3) E.push("Use one to three products");
 if (!E.length) { const a = atomError({ nu }), off = Object.entries(a).filter(([, v]) => Math.abs(v) > 1e-9); if (off.length) E.push(`The atoms do not balance: ${off.map(([e, v]) => `${+Math.abs(v).toPrecision(3)} ${e} more on the ${v > 0 ? "right" : "left"}`).join(", ")}`) }
 if (!n) E.push("Give the reaction a name");
 const O = Object.keys(ord); if (O.some(k => !re.includes(k)) || re.some(k => !fin(ord[k]) || ord[k] < 0 || ord[k] > UMAX.ord)) E.push(`Give each reactant an order from 0 to ${UMAX.ord}`);
 if (!fin(d.k0) || d.k0 <= 0 || d.k0 > UMAX.k0) E.push("k₀ must be above 0 and at most 10²⁵");
 if (!fin(d.Ea) || d.Ea < 0 || d.Ea > UMAX.Ea) E.push(`Ea must be from 0 to ${UMAX.Ea} kJ/mol`);
 if (d.dH !== null && d.dH !== undefined && (!fin(d.dH) || Math.abs(d.dH) > UMAX.dH)) E.push(`ΔH must be from −${UMAX.dH} to ${UMAX.dH} kJ/mol, or left empty`);
 const T = Array.isArray(d.T) ? d.T : []; if (!fin(T[0]) || !fin(T[1]) || T[0] >= T[1] || T[0] < UMAX.T[0] || T[1] > UMAX.T[1]) E.push(`Give the temperatures the data hold for, lowest below highest, within ${UMAX.T[0]} to ${UMAX.T[1]} °C`);
 if (src.length < 3) E.push("Name the source of the numbers");
 if (E.length) return { errs: E };
 const on = re.reduce((a, k) => a + ord[k], 0), q = { n, nu: { ...nu }, ord: Object.fromEntries(re.map(k => [k, ord[k]])), k0: d.k0, Ea: d.Ea, dH: fin(d.dH) ? d.dH : null, src: "" };
 const fast = kOf(q, T[1]) * Math.pow(CMAX, Math.max(0, on - 1)) * Math.max(...re.map(k => -nu[k]));
 if (fast > UMAX.rate) return { errs: [`Too fast for the reactor model: at ${T[1]} °C and ${CMAX} mol/L it would be half over in ${+(Math.LN2 / fast * 1000).toPrecision(2)} ms. LoopLab follows reactions that take longer than about 1/${UMAX.rate} s`] };
 const key = re[0], w = re[1] || "", want = pr[0], ku = `${on === 1 ? "1/s" : on === 0 ? "mol/(L s)" : `L${on > 2 ? `^${+(on - 1).toPrecision(3)}` : ""}/(mol${on > 2 ? `^${+(on - 1).toPrecision(3)}` : ""} s)`}`;
 const R = { n, s: n, eq: eqText(nu), key, with: w, need: w ? -nu[w] / -nu[key] : 0, want, eqv: { [want]: -nu[key] / nu[want] }, steps: [q], T: [T[0], T[1]], cm: CMAX, user: true, src,
  facts: [["Rate constant k₀", `${+d.k0.toPrecision(4)} ${ku}`, "given by the user", ""], ["Activation energy", `${+d.Ea.toPrecision(4)} kJ/mol`, "given by the user", ""], ["Reaction heat", q.dH === null ? "not included" : `${+q.dH.toPrecision(4)} kJ per mol of the equation as written`, q.dH === null ? "the reaction makes no heat here" : "given by the user", ""], ["Orders", re.map(k => `${sname(k)} ${ord[k]}`).join(", "), "rate = k·Π c^order", ""]],
  notes: ["Defined by the user. LoopLab checked the atoms, the units and the ranges of the numbers, not the numbers themselves.", `Source given: ${src}.`] };
 return { R }
}
export const reactionOf = u => !u || (u.type !== "cstr" && u.type !== "pfr") || !u.p.rx ? null : u.p.rx === "user" ? userReaction(u.p.rxd).R || null : Object.hasOwn(REACTIONS, u.p.rx) ? REACTIONS[u.p.rx] : null;
/** Substances of a reaction that are tracked, reactants first. */
export function speciesOf(R) { const s = new Set([R.key]); if (R.with) s.add(R.with); s.add(R.want); for (const q of R.steps) for (const k in q.nu) if (k !== SOLVENT.key) s.add(k); return [...s] }
/** Reactions a substance takes part in. */
export const reactionsWith = k => [...Object.entries(REACTIONS).filter(([, R]) => speciesOf(R).includes(k)), ...Object.entries(INSTANT).filter(([, R]) => k in R.nu)].map(([id, R]) => ({ id, R }));
export const reactantsOf = R => R.with ? [R.key, R.with] : [R.key];
/** Range of the data in words: "17 to 32 °C", or that the source does not state it. Same for the feed strength. */
export const rangeText = R => R.T ? `${R.T[0]} to ${R.T[1]} °C` : "temperatures not stated by the source";
export const cmText = R => R.cm == null ? "feed strength not stated by the source" : `feeds up to ${R.cm} mol/L`;
/** Rate constant of a step at T °C. */
export const kOf = (q, T) => q.k0 * Math.exp(-q.Ea / (RGAS * (T + 273.15)));
/** Atoms gained or lost by a step. All zero when its equation balances. */
export function atomError(q) { const d = {}; for (const k in q.nu) { const a = atomsOf(k === SOLVENT.key ? SOLVENT.f : SUBSTANCES[k].f); for (const e in a) d[e] = (d[e] || 0) + q.nu[k] * a[e] } return d }

/** What the contents c {key: mol/L} say about the reaction, all in %, undefined when there is nothing to judge:
    conversion = key reactant used / key reactant that came in; yield = turned into the wanted product; selectivity = wanted
    product per reactant used; purity = wanted product among all dissolved substances (mol %). The amount that came in is
    counted back from the products, so the numbers also hold while the reactor is not steady. */
export function quality(R, c) {
 const a = Math.max(0, c[R.key] || 0); let used = 0, all = 0; for (const k in R.eqv) used += R.eqv[k] * Math.max(0, c[k] || 0); for (const k in c) all += Math.max(0, c[k] || 0);
 const a0 = a + used, w = (R.eqv[R.want] || 0) * Math.max(0, c[R.want] || 0);
 return { conv: a0 > 1e-9 ? 100 * used / a0 : undefined, yld: a0 > 1e-9 ? 100 * w / a0 : undefined, sel: used > 1e-9 ? 100 * w / used : undefined, pur: all > 1e-9 ? 100 * Math.max(0, c[R.want] || 0) / all : undefined }
}
