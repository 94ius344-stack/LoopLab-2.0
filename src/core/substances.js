/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Dissolved substances that streams can carry as concentrations (mol/L), and the sources of every value.
   Rules of this file:
   - every value has a source, a unit and the conditions it holds for; a value without a reliable source is left out;
   - molar masses are calculated from the formula and the standard atomic weights below, not typed in;
   - nothing here is fetched while LoopLab runs.
   A new substance needs a line in SUBSTANCES. A property that the simulation does not use must not be added as if it did. */
import { pHOfE } from "./models.js";

/** Where values come from: t title, by authors or body, url, lic licence or terms, how it was read. */
export const SOURCES = {
 iupac: { t: "Standard atomic weights, abridged values", by: "IUPAC", url: "https://iupac.qmul.ac.uk/AtWt/", lic: "Facts; molar masses are calculated from them" },
 pubchem: { t: "PubChem compound identity (CID, formula)", by: "National Library of Medicine (US)", url: "https://pubchem.ncbi.nlm.nih.gov/", lic: "Identity data only, read on 10 December 2026" },
 borov: { t: "Saponification of ethyl acetate in a micro reactor, Applied Sciences 2019, 9, 532", by: "Borovinskaya et al.", url: "https://www.mdpi.com/2076-3417/9/3/532", lic: "CC BY 4.0" },
 lo: { t: "Lo and Cholette, listed in table 1 of Reactions 2022, 3, 525", by: "Frede, Greive, Kockmann (table)", url: "https://www.mdpi.com/2624-781X/3/4/35", lic: "CC BY 4.0; the original paper was not read" },
 salmi: { t: "Adiabatic stirred reactor experiment, Chemical Engineering Science 2022, 248, 117164", by: "Salmi et al.", url: "https://doi.org/10.1016/j.ces.2021.117164", lic: "CC BY 4.0" },
 klatt: { t: "Klatt and Engell reactor benchmark, as printed in JJECI 2019, 2(3)", by: "Hajaya, Shaqarin", url: "http://jjeci.net/wp-content/uploads/2020/06/MalekVol2No3.pdf", lic: "Values only; a published control benchmark, no raw measurements found" },
 codata: { t: "CODATA Key Values for Thermodynamics (1989): enthalpies of formation of H2O(l) and OH-(aq)", by: "Cox, Wagman, Medvedev", url: "https://www.codata.info/resources/databases/key1.html", lic: "Recommended values for general use; standard state, infinite dilution, 25 °C" },
 truman: { t: "Ionic strength dependence of the heat of neutralisation (laboratory page)", by: "Truman State University, chemistry laboratory", url: "https://chemlab.truman.edu/solution-calorimetry/", lic: "Read for comparison only; no value taken" },
 pmcsol: { t: "Solubility of sodium chloride in water, 0 to 40 °C (table 1 of an open-access article)", by: "PMC11079913", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC11079913/table/tbl1", lic: "Open-access article; one value taken: 35.96 g per 100 g water at 25 °C" },
 looplab: { t: "Assumption of the LoopLab model", by: "LoopLab", url: "", lic: "Not a measured value" }
};

export const ATOMS = { H: 1.008, C: 12.011, N: 14.007, O: 15.999, Na: 22.990, S: 32.06, Cl: 35.45 };
/** Atoms in a plain formula: "Na2S2O3" → {Na: 2, S: 2, O: 3}. */
export function atomsOf(f) { const a = {}; for (const [, e, n] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) { if (!ATOMS[e]) throw new Error(`no atomic weight for ${e}`); a[e] = (a[e] || 0) + (n ? +n : 1) } return a }

/** key (at most 6 characters) → n name, s short label, f formula with one count per element, show written formula, cid PubChem number, alt search words,
    ab  mol of OH⁻ (+) or H⁺ (−) one mol gives when it dissolves completely (strong bases and acids only), sat solubility */
export const SUBSTANCES = {
 etoac:  { n: "Ethyl acetate",       s: "Ester",        f: "C4H8O2",   show: "CH₃COOC₂H₅", cid: 8857, alt: "ester" },
 naoh:   { n: "Sodium hydroxide",    s: "NaOH",         f: "NaOH",     show: "NaOH",       cid: 14798, alt: "caustic soda base", ab: 1 },
 naoac:  { n: "Sodium acetate",      s: "Na acetate",   f: "C2H3NaO2", show: "CH₃COONa",   cid: 31372 },
 etoh:   { n: "Ethanol",             s: "Ethanol",      f: "C2H6O",    show: "C₂H₅OH",     cid: 702, alt: "alcohol" },
 s2o3:   { n: "Sodium thiosulfate",  s: "Thiosulfate",  f: "Na2S2O3",  show: "Na₂S₂O₃",    cid: 24477 },
 h2o2:   { n: "Hydrogen peroxide",   s: "H₂O₂",         f: "H2O2",     show: "H₂O₂",       cid: 784, alt: "peroxide oxidiser" },
 s3o6:   { n: "Sodium trithionate",  s: "Trithionate",  f: "Na2S3O6",  show: "Na₂S₃O₆" },
 so4:    { n: "Sodium sulfate",      s: "Sulfate",      f: "Na2SO4",   show: "Na₂SO₄",     cid: 24436 },
 cpd:    { n: "Cyclopentadiene",     s: "Cyclopentadiene", f: "C5H6",  show: "C₅H₆",       cid: 7612 },
 cpenol: { n: "Cyclopentenol",       s: "Cyclopentenol", f: "C5H8O",   show: "C₅H₇OH",     cid: 220164 },
 cpdiol: { n: "Cyclopentanediol",    s: "Diol",         f: "C5H10O2",  show: "C₅H₈(OH)₂",  cid: 95497 },
 dcpd:   { n: "Dicyclopentadiene",   s: "Dimer",        f: "C10H12",   show: "C₁₀H₁₂",     cid: 6492 },
 nacl:   { n: "Sodium chloride",     s: "Salt",         f: "NaCl",     show: "NaCl",       cid: 5234, alt: "salt", sat: { g: 35.96, T: 25, src: "pmcsol" } },
 glyc:   { n: "Glycerol",            s: "Glycerol",     f: "C3H8O3",   show: "C₃H₈O₃",     cid: 753, alt: "glycerine" },
 meg:    { n: "Ethylene glycol",     s: "Glycol",       f: "C2H6O2",   show: "C₂H₆O₂",     cid: 174, alt: "antifreeze" },
 sucr:   { n: "Sucrose",             s: "Sugar",        f: "C12H22O11", show: "C₁₂H₂₂O₁₁", cid: 5988, alt: "sugar" },
 urea:   { n: "Urea",                s: "Urea",         f: "CH4N2O",   show: "CO(NH₂)₂",   cid: 1176 },
 hcl:    { n: "Hydrochloric acid",   s: "HCl",          f: "HCl",      show: "HCl",        cid: 313, alt: "hydrogen chloride muriatic acid", ab: -1 },
 h2so4:  { n: "Sulfuric acid",       s: "H₂SO₄",        f: "H2SO4",    show: "H₂SO₄",      cid: 1118, alt: "sulphuric acid", ab: -2 }
};
for (const k in SUBSTANCES) SUBSTANCES[k].M = +Object.entries(atomsOf(SUBSTANCES[k].f)).reduce((a, [e, n]) => a + ATOMS[e] * n, 0).toFixed(3);
/** The solvent. It is not tracked: its amount hardly changes in the diluted solutions LoopLab supports. */
export const SOLVENT = { key: "h2o", f: "H2O" };

export const isSubstance = k => Object.hasOwn(SUBSTANCES, k);
/** Excess base of a composition, mol/L: Σ ab·c. Exact for strong acids and bases; sulfuric acid is counted as giving both H⁺
    at once, although its second step is only partly complete in dilute solution (pKa about 2). */
export function baseOf(c) { let e = 0, any = false; for (const k in c) { const a = SUBSTANCES[k] && SUBSTANCES[k].ab; if (a) { e += a * c[k]; any = true } } return any ? e : undefined }
/** pH of a source: from its composition when that holds a strong acid or base, otherwise the pH typed for it. 25 °C, ideal solution. */
export function feedPH(u) { if (u.p.comp) { const e = baseOf(compOf(u)); if (e !== undefined) return pHOfE(e) } return u.p.pH }
/** Molality, mol per kg of water, of a substance at c mol/L, with 1 kg per litre of solution as everywhere in LoopLab. */
export const molality = (k, c) => { const w = 1 - c * SUBSTANCES[k].M / 1000; return w > 0 ? c / w : Infinity };
/** Substances above their solubility at the measured temperature it was given for: [key]. Only substances with a sourced value. */
export const oversat = c => Object.keys(c || {}).filter(k => SUBSTANCES[k] && SUBSTANCES[k].sat && molality(k, c[k]) > SUBSTANCES[k].sat.g * 10 / SUBSTANCES[k].M);
/** Highest concentration that can be entered, mol/L. A limit of the form, not a solubility. */
export const CMAX = 10;
/** Most substances in one source. */
export const NMAX = 8;
/* The composition of a source is stored as one text, p.comp = "s2o3:0.8;h2o2:1.6" (mol/L), so that undo, events, assignments and
   exam files treat it like any other setting. Unknown substances, wrong numbers and zero amounts are left out when it is read. */
const MEMO = new Map();
export function parseComp(t) {
 if (typeof t !== "string" || !t) return {}; let o = MEMO.get(t); if (o) return o; o = {}; let n = 0;
 for (const q of t.slice(0, 200).split(";")) { const i = q.indexOf(":"), k = q.slice(0, i), v = i > 0 ? +q.slice(i + 1) : NaN; if (isSubstance(k) && !(k in o) && isFinite(v) && v > 0 && n < NMAX) { o[k] = Math.min(CMAX, v); n++ } }
 if (MEMO.size > 500) MEMO.clear(); MEMO.set(t, Object.freeze(o)); return o
}
export const compStr = c => Object.keys(c || {}).filter(k => isSubstance(k) && c[k] > 0).map(k => `${k}:${+(+c[k]).toPrecision(6)}`).join(";");
/** Concentrations a source delivers now, {key: mol/L}: its composition times its strength (p.str in %, 100 when absent). */
export function compOf(u) { const c = parseComp(u.p.comp), f = u.p.str ?? 100; if (f === 100) return c; const o = {}; for (const k in c) o[k] = c[k] * f / 100; return o }
/** "0.1 mol/L NaOH" */
export const compText = c => Object.keys(c || {}).filter(isSubstance).map(k => `${+(+c[k]).toPrecision(3)} mol/L ${SUBSTANCES[k].s}`).join(" + ");
