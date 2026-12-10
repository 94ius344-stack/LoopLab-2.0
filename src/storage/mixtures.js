/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The user's own mixtures, kept on this computer, and the units in which a composition is typed. */
import { SUBSTANCES, CMAX, parseComp, compStr } from "../core/substances.js";
import { limit } from "./import-export.js";

const N = k => SUBSTANCES[k].n;
const KEY = "looplab.mixtures.v1", MAX = 60;
/** [{ n, comp, pH, cp, T }]. Anything unreadable is left out. */
export function mixtures() {
 try {
  const L = JSON.parse(localStorage.getItem(KEY) || "[]"); if (!Array.isArray(L)) return [];
  return L.filter(m => m && typeof m.n === "string" && m.n.trim() && compStr(parseComp(m.comp))).slice(0, MAX).map(m => { const v = (k, d) => typeof m[k] === "number" && isFinite(m[k]) ? limit({ type: "feed", p: {} }, k, m[k]) : d; return { n: m.n.trim().slice(0, 24), comp: compStr(parseComp(m.comp)), pH: v("pH", 7), cp: v("cp", 4.18), T: v("T", 20) } })
 } catch (_) { return [] }
}
const write = L => { try { localStorage.setItem(KEY, JSON.stringify(L)); return true } catch (_) { return false } };
/** Saves under its name; a mixture with the same name is replaced. Returns "" or the reason it was not saved. */
export function saveMixture(m) { const L = mixtures().filter(x => x.n !== m.n); if (L.length >= MAX) return `You have ${MAX} mixtures. Delete one first`; return write([...L, m].sort((a, b) => a.n.localeCompare(b.n))) ? "" : "This computer does not let LoopLab store data" }
export const dropMixture = n => write(mixtures().filter(x => x.n !== n));

/* Units: 1 litre of solution is 1 kg in LoopLab, so 10 g/L is 1 mass %. */
export const CU = { mol: ["mol/L", () => 1], g: ["g/L", k => SUBSTANCES[k].M], wt: ["mass %", k => SUBSTANCES[k].M / 10] };
const num = v => +(+v).toPrecision(5);
export const shown = (D, k) => num(D.comp[k] * CU[D.cu][1](k));
/** Sets a concentration from typed text in the unit of the form. Returns "" or what is wrong. */
export function setConc(D, k, t) {
 const v = String(t).trim() === "" ? NaN : +String(t).replace(",", "."), f = CU[D.cu][1](k); if (!isFinite(v) || v < 0) return `${N(k)}: enter a number, 0 or more`;
 if (v / f > CMAX * 1.00001) return `${N(k)}: the highest value is ${num(CMAX * f)} ${CU[D.cu][0]}`; D.comp[k] = v / f; return ""
}
