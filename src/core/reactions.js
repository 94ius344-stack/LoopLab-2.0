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
     T           range of temperatures the data were made for or used in, °C      cm  highest feed concentration covered, mol/L
     facts       [what, value, conditions, source key] shown to the user; notes: limits in plain words
   A new reaction of this kind needs no new code. A test checks the atoms, the units in use and the sources. */
import { SUBSTANCES, SOLVENT, atomsOf } from "./substances.js";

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
 }
};
export const reactionOf = u => u && u.type === "cstr" && u.p.rx && Object.hasOwn(REACTIONS, u.p.rx) ? REACTIONS[u.p.rx] : null;
/** Substances of a reaction that are tracked, reactants first. */
export function speciesOf(R) { const s = new Set([R.key]); if (R.with) s.add(R.with); s.add(R.want); for (const q of R.steps) for (const k in q.nu) if (k !== SOLVENT.key) s.add(k); return [...s] }
/** Reactions a substance takes part in. */
export const reactionsWith = k => Object.entries(REACTIONS).filter(([, R]) => speciesOf(R).includes(k)).map(([id, R]) => ({ id, R }));
export const reactantsOf = R => R.with ? [R.key, R.with] : [R.key];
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
