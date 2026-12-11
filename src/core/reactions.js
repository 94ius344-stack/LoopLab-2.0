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
 }
};
/* Reactions that are complete at once wherever the substances meet: in pipes, mixers, tanks and reactors. Proton transfer between a
   strong acid and a strong base is faster than any mixing (about 1.4·10¹¹ L/(mol s)), so a rate would only make the model stiff.
   dH is per mol of the step. It is the standard value at infinite dilution from the CODATA key values, ΔfH(H₂O,l) − ΔfH(OH⁻,aq) =
   −285.830 − (−230.015) = −55.815 kJ per mol of water. Measured values at finite strength are about −57 kJ/mol; the difference is the
   heat of dilution, which LoopLab does not model. For sulfuric acid the heat of its second step and of dilution are left out too. */
export const INSTANT = {
 neuhcl: { n: "Hydrochloric acid + sodium hydroxide", s: "Neutralisation", eq: "HCl + NaOH → NaCl + H₂O", nu: { hcl: -1, naoh: -1, nacl: 1, h2o: 1 }, dH: -55.815, src: "codata" },
 neuh2so4: { n: "Sulfuric acid + sodium hydroxide", s: "Neutralisation", eq: "H₂SO₄ + 2 NaOH → Na₂SO₄ + 2 H₂O", nu: { h2so4: -1, naoh: -2, so4: 1, h2o: 2 }, dH: -111.63, src: "codata" }
};
const INST = Object.values(INSTANT);
/** Runs the instant reactions to completion in c {key: mol/L} (changed in place). Returns the heat set free, kJ per litre. */
export function neutralise(c) {
 let q = 0;
 for (const R of INST) {
  let x = Infinity; for (const k in R.nu) if (R.nu[k] < 0) x = Math.min(x, Math.max(0, c[k] || 0) / -R.nu[k]); if (!(x > 1e-15)) continue;
  for (const k in R.nu) if (k !== SOLVENT.key) c[k] = R.nu[k] < 0 ? Math.max(0, (c[k] || 0) + R.nu[k] * x) : (c[k] || 0) + R.nu[k] * x; q -= R.dH * x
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
export const reactionOf = u => !u || u.type !== "cstr" || !u.p.rx ? null : u.p.rx === "user" ? userReaction(u.p.rxd).R || null : Object.hasOwn(REACTIONS, u.p.rx) ? REACTIONS[u.p.rx] : null;
/** Substances of a reaction that are tracked, reactants first. */
export function speciesOf(R) { const s = new Set([R.key]); if (R.with) s.add(R.with); s.add(R.want); for (const q of R.steps) for (const k in q.nu) if (k !== SOLVENT.key) s.add(k); return [...s] }
/** Reactions a substance takes part in. */
export const reactionsWith = k => [...Object.entries(REACTIONS).filter(([, R]) => speciesOf(R).includes(k)), ...Object.entries(INSTANT).filter(([, R]) => k in R.nu)].map(([id, R]) => ({ id, R }));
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
