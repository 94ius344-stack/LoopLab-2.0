/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Checks of the chemistry on a sheet: what the models do not cover is said before the run, never passed over.
   Same form as validate.js: { l: "warn" | "info", id, m }. */
import { TYPES } from "../core/types.js";
import { SUBSTANCES, parseComp, compOf, oversat } from "../core/substances.js";
import { REACTIONS, INSTANT, reactionOf, speciesOf, reactantsOf, reactionsWith } from "../core/reactions.js";
import { sourcesOf, materialOf } from "../core/materials.js";

const N = k => SUBSTANCES[k].s;
/* substances that can reach a place: from its sources, and from reactors on the way */
function reaching(fs, cmp, id) {
 const S = new Set(), from = sourcesOf(fs, id); for (const f of from) for (const k in parseComp(f.p.comp)) S.add(k);
 return { S, from }
}
/** What is wrong with a composition by itself: [text]. */
export function feedNotes(c, gas) {
 const L = Object.values(REACTIONS).filter(r => r.with && reactantsOf(r).every(k => c[k] > 0)).map(r => `${reactantsOf(r).map(N).join(" and ")} are in the same stream. In reality they would react on the way; here they react only in a Reactor`);
 for (const R of Object.values(INSTANT)) { const a = Object.keys(R.nu).filter(k => R.nu[k] < 0); if (a.every(k => c[k] > 0)) L.push(`${a.map(N).join(" and ")} are in the same stream. They neutralise each other where the stream first meets a mixer, tank or reactor`) }
 const hi = oversat(c); if (hi.length) L.push(`${hi.map(N).join(", ")} is above its solubility at 25 °C. LoopLab keeps it dissolved; a real solution would form crystals`);
 if (gas && Object.keys(c).length) L.push("A gas cannot carry dissolved substances in this model"); return L
}
/** Substances that can be found at a place (unit or pipe): from the sources behind it and the reactors on the way, reactants first. */
export function solutesAt(fs, id) {
 const S = new Set(), seen = new Set(), jk = TYPES.cstr.pair, at = u => { if (u.type === "cstr") { const R = reactionOf(u); if (R) speciesOf(R).forEach(k => S.add(k)) } if (u.type === "feed") for (const k in parseComp(u.p.comp)) S.add(k) };
 const u0 = fs.units.find(u => u.id === id); if (u0) at(u0); const q = fs.streams.filter(s => s.id === id || (s.b[0] === id && !(u0 && u0.type === "cstr" && jk[s.b[1]])));
 while (q.length) {
  const s = q.shift(); if (seen.has(s.id)) continue; seen.add(s.id); const u = fs.units.find(x => x.id === s.a[0]); if (!u) continue;
  const pair = TYPES[u.type].pair, side = pair && Object.values(pair).includes(s.a[1]); if (!(side && u.type === "cstr")) at(u);
  q.push(...fs.streams.filter(t => t.b[0] === u.id && !(TYPES[u.type].sinks || []).includes(t.b[1]) && (!pair || (side ? pair[t.b[1]] === s.a[1] : !pair[t.b[1]]))))
 }
 return [...S]
}
export function chemIssues(fs, cmp) {
 const out = [], E = (u, l, m) => out.push({ l, id: u.id, m: `${u.tag} · ${m}` });
 for (const u of fs.units) {
  if (u.type === "feed") { const c = compOf(u), p = materialOf(u); for (const t of feedNotes(c, p.gas)) E(u, "warn", t); continue }
  if (!["cstr", "tank"].includes(u.type) && TYPES[u.type].node !== "junc") continue;
  const { S, from } = reaching(fs, cmp, u.id); if (!S.size && u.type !== "cstr") continue;
  if (u.type === "cstr") {
   const R = reactionOf(u);
   if (u.p.rx === "user" && !R) { E(u, "warn", "its own reaction cannot run. Open it with Own reaction… to see why"); continue }
   if (R && R.user) E(u, "info", `${R.n} is defined by the user. LoopLab has not checked its numbers`);
   if (!R) { const L = Object.values(REACTIONS).filter(r => reactantsOf(r).every(k => S.has(k))); if (S.size) E(u, "warn", L.length ? `no reaction chosen: ${reactantsOf(L[0]).map(N).join(" and ")} only mix` : "no reaction chosen, the contents only mix"); continue }
   const miss = reactantsOf(R).filter(k => !S.has(k)); if (miss.length) E(u, "warn", `${R.s} needs ${miss.map(N).join(" and ")}, but no source brings it. It will not react`);
   const other = [...S].filter(k => !speciesOf(R).includes(k)); if (other.length) E(u, "info", `${other.map(N).join(", ")} take${other.length > 1 ? "" : "s"} no part in this reaction. It flows and mixes, but does not react`);
   const more = Object.entries(REACTIONS).filter(([k, r]) => k !== u.p.rx && reactantsOf(r).every(x => S.has(x))); if (more.length) E(u, "warn", `${more.map(([, r]) => r.s).join(" and ")} could also take place here, but only the chosen reaction is calculated`);
   for (const f of from) { const c = compOf(f), hi = R.cm == null ? [] : reactantsOf(R).filter(k => c[k] > R.cm * 1.001); if (hi.length) E(f, "warn", `${hi.map(k => `${+c[k].toPrecision(3)} mol/L ${N(k)}`).join(", ")} is above ${R.cm} mol/L, the strongest feed behind the data of this reaction`) }
   const odd = from.filter(f => !Object.keys(parseComp(f.p.comp)).length && materialOf(f).lib && ![0, 3, 4].includes(materialOf(f).lib.g)); if (odd.length) E(u, "warn", `${odd.map(f => materialOf(f).s).join(", ")} has no composition. The reactor counts it as liquid without reactants`)
  } else {
   const L = Object.values(REACTIONS).filter(r => r.with && reactantsOf(r).every(k => S.has(k))); if (L.length) E(u, u.type === "tank" ? "warn" : "info", `${reactantsOf(L[0]).map(N).join(" and ")} meet here, but reactions are calculated only in a Reactor`)
  }
  if (S.has("naoh") && from.some(f => !parseComp(f.p.comp).naoh && materialOf(f).lib && materialOf(f).lib.g === 3)) E(u, "warn", "an acid without a composition meets NaOH here. The pH changes, but the NaOH concentration does not count the neutralisation. Use Dilute HCl or Dilute H₂SO₄, which carry their acid as a concentration")
 }
 return out
}
/** Text for a substance: can LoopLab let it react? */
export const reactText = k => { const L = reactionsWith(k); return L.length ? `Takes part in: ${L.map(x => x.R.s).join(", ")}` : "No supported reaction. It flows and mixes, but does not react." };
