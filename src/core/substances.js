/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Dissolved substances that streams can carry as concentrations (mol/L), and the sources of every value.
   Rules of this file:
   - every value has a source, a unit and the conditions it holds for; a value without a reliable source is left out;
   - molar masses are calculated from the formula and the standard atomic weights below, not typed in;
   - nothing here is fetched while LoopLab runs.
   A new substance needs a line in SUBSTANCES. A property that the simulation does not use must not be added as if it did. */
import { pHOfE } from "./models.js";
import { pHOfComp } from "./acidbase.js";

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
 goldberg: { t: "Thermodynamic quantities for the ionization reactions of buffers, J. Phys. Chem. Ref. Data 31 (2002) 231–370", by: "Goldberg, Kishore, Lennen (NIST)", url: "https://srd.nist.gov/JPCRD/jpcrd615.pdf", lic: "Evaluated reference data; pK and ΔrH at 25 °C and zero ionic strength, read on 11 December 2026" },
 iapws: { t: "IAPWS R11-24 (2024), Revised Release on the Ionization Constant of H2O, table 3", by: "International Association for the Properties of Water and Steam", url: "https://www.iapws.org/relguide/Ionization.pdf", lic: "Published release; pKw on the saturation line, 0 to 300 °C" },
 altiokka: { t: "Kinetics of ethylene oxide hydration, Ind. Eng. Chem. Res. 2009, 48(24), 10840–10844 (abstract)", by: "Altiokka, Akyalçın", url: "https://hero.epa.gov/hero/index.cfm/reference/details/reference_id/4719607", lic: "Values from the abstract (EPA HERO record); the paper itself was not read" },
 shatyn: { t: "Hydrolysis of acetic anhydride, M.S. thesis, New Jersey Institute of Technology, 1991 (abstract)", by: "J. J. Shatynski", url: "https://digitalcommons.njit.edu/theses/1282", lic: "Values from the abstract" },
 pgmicro: { t: "Kinetics of continuous-flow synthesis of propylene glycol in a spiral microchannel reactor, Processes 2026, 14(9), 1491", by: "Li, You, Qiu, Zheng, Jin, Mao", url: "https://doi.org/10.3390/pr14091491", lic: "CC BY 4.0" },
 nist: { t: "NIST Chemistry WebBook, standard enthalpies of formation of the liquids", by: "NIST (SRD 69)", url: "https://webbook.nist.gov/chemistry/", lic: "Reference data; used to calculate reaction heats, read on 10 and 11 December 2026" },
 looplab: { t: "Assumption of the LoopLab model", by: "LoopLab", url: "", lic: "Not a measured value" }
};

export const ATOMS = { H: 1.008, B: 10.81, C: 12.011, N: 14.007, O: 15.999, Na: 22.990, P: 30.974, S: 32.06, Cl: 35.45, K: 39.098 };
/** Atoms in a plain formula: "Na2S2O3" → {Na: 2, S: 2, O: 3}. */
export function atomsOf(f) { const a = {}; for (const [, e, n] of f.matchAll(/([A-Z][a-z]?)(\d*)/g)) { if (!ATOMS[e]) throw new Error(`no atomic weight for ${e}`); a[e] = (a[e] || 0) + (n ? +n : 1) } return a }

/** key (at most 6 characters) → n name, s short label, f formula with one count per element, show written formula, cid PubChem number, alt search words,
    ab  mol of OH⁻ (+) or H⁺ (−) one mol gives when it dissolves completely (strong bases and acids only; pH models "strong" and "smooth"),
    sat solubility.  For the pH model "eq" (acidbase.js):
    zs  net charge of the strong ions it gives, per mol (Na⁺, K⁺ +1; Cl⁻, NO₃⁻ −1)
    wk  weak acid systems it belongs to: { system: [mol of the system per mol, protons given away by the form written] }
        so that zs + Σ count·(z0 − protons) = 0 for every substance (a test checks it). */
export const SUBSTANCES = {
 etoac:  { n: "Ethyl acetate",       s: "Ester",        f: "C4H8O2",   show: "CH₃COOC₂H₅", cid: 8857, alt: "ester" },
 naoh:   { n: "Sodium hydroxide",    s: "NaOH",         f: "NaOH",     show: "NaOH",       cid: 14798, alt: "caustic soda base", ab: 1, zs: 1 },
 naoac:  { n: "Sodium acetate",      s: "Na acetate",   f: "C2H3NaO2", show: "CH₃COONa",   cid: 31372, zs: 1, wk: { ac: [1, 1] } },
 etoh:   { n: "Ethanol",             s: "Ethanol",      f: "C2H6O",    show: "C₂H₅OH",     cid: 702, alt: "alcohol" },
 meoh:   { n: "Methanol",            s: "Methanol",     f: "CH4O",     show: "CH₃OH",      cid: 887, alt: "methyl alcohol" },
 s2o3:   { n: "Sodium thiosulfate",  s: "Thiosulfate",  f: "Na2S2O3",  show: "Na₂S₂O₃",    cid: 24477 },
 h2o2:   { n: "Hydrogen peroxide",   s: "H₂O₂",         f: "H2O2",     show: "H₂O₂",       cid: 784, alt: "peroxide oxidiser" },
 s3o6:   { n: "Sodium trithionate",  s: "Trithionate",  f: "Na2S3O6",  show: "Na₂S₃O₆" },
 so4:    { n: "Sodium sulfate",      s: "Sulfate",      f: "Na2SO4",   show: "Na₂SO₄",     cid: 24436, zs: 2, wk: { hso4: [1, 1] } },
 cpd:    { n: "Cyclopentadiene",     s: "Cyclopentadiene", f: "C5H6",  show: "C₅H₆",       cid: 7612 },
 cpenol: { n: "Cyclopentenol",       s: "Cyclopentenol", f: "C5H8O",   show: "C₅H₇OH",     cid: 220164 },
 cpdiol: { n: "Cyclopentanediol",    s: "Diol",         f: "C5H10O2",  show: "C₅H₈(OH)₂",  cid: 95497 },
 dcpd:   { n: "Dicyclopentadiene",   s: "Dimer",        f: "C10H12",   show: "C₁₀H₁₂",     cid: 6492 },
 nacl:   { n: "Sodium chloride",     s: "Salt",         f: "NaCl",     show: "NaCl",       cid: 5234, alt: "salt", sat: { g: 35.96, T: 25, src: "pmcsol" } },
 glyc:   { n: "Glycerol",            s: "Glycerol",     f: "C3H8O3",   show: "C₃H₈O₃",     cid: 753, alt: "glycerine" },
 meg:    { n: "Ethylene glycol",     s: "Glycol",       f: "C2H6O2",   show: "C₂H₆O₂",     cid: 174, alt: "antifreeze" },
 sucr:   { n: "Sucrose",             s: "Sugar",        f: "C12H22O11", show: "C₁₂H₂₂O₁₁", cid: 5988, alt: "sugar" },
 urea:   { n: "Urea",                s: "Urea",         f: "CH4N2O",   show: "CO(NH₂)₂",   cid: 1176 },
 hcl:    { n: "Hydrochloric acid",   s: "HCl",          f: "HCl",      show: "HCl",        cid: 313, alt: "hydrogen chloride muriatic acid", ab: -1, zs: -1 },
 h2so4:  { n: "Sulfuric acid",       s: "H₂SO₄",        f: "H2SO4",    show: "H₂SO₄",      cid: 1118, alt: "sulphuric acid", ab: -2, wk: { hso4: [1, 0] } },
 // added in 2.0.0-beta.15: identity from PubChem (read 11 December 2026); acid/base data in acidbase.js
 hno3:   { n: "Nitric acid",         s: "HNO₃",         f: "HNO3",     show: "HNO₃",       cid: 944, alt: "strong acid", ab: -1, zs: -1 },
 koh:    { n: "Potassium hydroxide", s: "KOH",          f: "KOH",      show: "KOH",        cid: 14797, alt: "caustic potash base", ab: 1, zs: 1 },
 kcl:    { n: "Potassium chloride",  s: "KCl",          f: "KCl",      show: "KCl",        cid: 4873, alt: "salt" },
 nano3:  { n: "Sodium nitrate",      s: "NaNO₃",        f: "NaNO3",    show: "NaNO₃",      cid: 24268 },
 kno3:   { n: "Potassium nitrate",   s: "KNO₃",         f: "KNO3",     show: "KNO₃",       cid: 24434, alt: "saltpetre" },
 k2so4:  { n: "Potassium sulfate",   s: "K₂SO₄",        f: "K2SO4",    show: "K₂SO₄",      cid: 24507, zs: 2, wk: { hso4: [1, 1] } },
 nahso4: { n: "Sodium bisulfate",    s: "NaHSO₄",       f: "NaHSO4",   show: "NaHSO₄",     cid: 516919, alt: "sodium hydrogen sulfate", zs: 1, wk: { hso4: [1, 0] } },
 hac:    { n: "Acetic acid",         s: "Acetic acid",  f: "C2H4O2",   show: "CH₃COOH",    cid: 176, alt: "vinegar ethanoic weak acid", wk: { ac: [1, 0] } },
 nh3:    { n: "Ammonia",             s: "NH₃",          f: "NH3",      show: "NH₃",        cid: 222, alt: "weak base ammonium hydroxide", wk: { nh4: [1, 1] } },
 nh4cl:  { n: "Ammonium chloride",   s: "NH₄Cl",        f: "NH4Cl",    show: "NH₄Cl",      cid: 25517, zs: -1, wk: { nh4: [1, 0] } },
 nh4so4: { n: "Ammonium sulfate",    s: "(NH₄)₂SO₄",    f: "N2H8SO4",  show: "(NH₄)₂SO₄",  cid: 6097028, alt: "fertiliser", wk: { nh4: [2, 0], hso4: [1, 1] } },
 co2:    { n: "Carbon dioxide (dissolved)", s: "CO₂",   f: "CO2",      show: "CO₂",        cid: 280, alt: "carbonic acid", wk: { co3: [1, 0] } },
 nahco3: { n: "Sodium bicarbonate",  s: "NaHCO₃",       f: "NaHCO3",   show: "NaHCO₃",     cid: 516892, alt: "baking soda hydrogen carbonate", zs: 1, wk: { co3: [1, 1] } },
 na2co3: { n: "Sodium carbonate",    s: "Na₂CO₃",       f: "Na2CO3",   show: "Na₂CO₃",     cid: 10340, alt: "soda ash washing soda", zs: 2, wk: { co3: [1, 2] } },
 h3po4:  { n: "Phosphoric acid",     s: "H₃PO₄",        f: "H3PO4",    show: "H₃PO₄",      cid: 1004, alt: "orthophosphoric", wk: { po4: [1, 0] } },
 nah2p:  { n: "Sodium dihydrogen phosphate", s: "NaH₂PO₄", f: "NaH2PO4", show: "NaH₂PO₄",  cid: 23672064, alt: "monosodium phosphate buffer", zs: 1, wk: { po4: [1, 1] } },
 na2hp:  { n: "Disodium hydrogen phosphate", s: "Na₂HPO₄", f: "Na2HPO4", show: "Na₂HPO₄",  cid: 24203, alt: "disodium phosphate buffer", zs: 2, wk: { po4: [1, 2] } },
 na3po4: { n: "Trisodium phosphate", s: "Na₃PO₄",       f: "Na3PO4",   show: "Na₃PO₄",     cid: 24243, alt: "TSP", zs: 3, wk: { po4: [1, 3] } },
 h3bo3:  { n: "Boric acid",          s: "H₃BO₃",        f: "H3BO3",    show: "H₃BO₃",      cid: 7628, wk: { bor: [1, 0] } },
 citac:  { n: "Citric acid",         s: "Citric acid",  f: "C6H8O7",   show: "C₆H₈O₇",     cid: 311, wk: { cit: [1, 0] } },
 na3cit: { n: "Trisodium citrate",   s: "Na citrate",   f: "C6H5Na3O7", show: "Na₃C₆H₅O₇", cid: 6224, alt: "sodium citrate", zs: 3, wk: { cit: [1, 3] } },
 oxac:   { n: "Oxalic acid",         s: "Oxalic acid",  f: "C2H2O4",   show: "H₂C₂O₄",     cid: 971, wk: { ox: [1, 0] } },
 na2ox:  { n: "Sodium oxalate",      s: "Na oxalate",   f: "C2Na2O4",  show: "Na₂C₂O₄",    cid: 6125, zs: 2, wk: { ox: [1, 2] } },
 eo:     { n: "Ethylene oxide",      s: "EO",           f: "C2H4O",    show: "C₂H₄O",      cid: 6354, alt: "oxirane epoxide" },
 deg:    { n: "Diethylene glycol",   s: "DEG",          f: "C4H10O3",  show: "C₄H₁₀O₃",    cid: 8117 },
 teg:    { n: "Triethylene glycol",  s: "TEG",          f: "C6H14O4",  show: "C₆H₁₄O₄",    cid: 8172 },
 ac2o:   { n: "Acetic anhydride",    s: "Anhydride",    f: "C4H6O3",   show: "(CH₃CO)₂O",  cid: 7918 },
 po:     { n: "Propylene oxide",     s: "PO",           f: "C3H6O",    show: "C₃H₆O",      cid: 6378, alt: "methyloxirane epoxide" },
 pg:     { n: "Propylene glycol",    s: "PG",           f: "C3H8O2",   show: "C₃H₈O₂",     cid: 1030, alt: "1,2-propanediol" }
};
for (const k in SUBSTANCES) SUBSTANCES[k].M = +Object.entries(atomsOf(SUBSTANCES[k].f)).reduce((a, [e, n]) => a + ATOMS[e] * n, 0).toFixed(3);
/** The solvent. It is not tracked: its amount hardly changes in the diluted solutions LoopLab supports. */
export const SOLVENT = { key: "h2o", f: "H2O" };

export const isSubstance = k => Object.hasOwn(SUBSTANCES, k);
/** Excess base of a composition, mol/L: Σ ab·c. Exact for strong acids and bases; sulfuric acid is counted as giving both H⁺
    at once, although its second step is only partly complete in dilute solution (pKa about 2). */
export function baseOf(c) { let e = 0, any = false; for (const k in c) { const a = SUBSTANCES[k] && SUBSTANCES[k].ab; if (a) { e += a * c[k]; any = true } } return any ? e : undefined }
/** pH of a source: from its composition when that holds a strong acid or base, otherwise the pH typed for it. 25 °C, ideal solution. */
export function feedPH(u, pm) { if (u.p.comp) { if (pm === "eq") { const p = pHOfComp(compOf(u), u.p.T); if (p !== undefined) return p } else { const e = baseOf(compOf(u)); if (e !== undefined) return pHOfE(e) } } return u.p.pH }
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
