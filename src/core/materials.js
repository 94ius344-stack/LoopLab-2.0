/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Material streams: what a source or product is, apart from how the engine solves it. No DOM.
   Stored in unit.p beside the engine's own fields, all optional, so sheets of every version load unchanged:
     feed     chem  fluid key (chemicals.js), "" = custom      mat  custom fluid name
              comp str  dissolved substances and their strength in % (substances.js)
              dF dP dT  design flow, supply pressure, temperature. F, P, T stay the operating values the engine uses.
     product  dest  destination (DESTS)                        dP   design back pressure
   Properties are described once, in PROPS. A new property needs a row there, a library value and engine support. */
import { CHEMICALS, CHEM_GROUPS } from "./chemicals.js";
import { TYPES } from "./types.js";
import { compOf, compText, parseComp } from "./substances.js";

/** Fluid properties the engine carries from a source through the plant. Nothing else may be shown as a property. */
export const PROPS = [
 { k: "pH", l: "pH", u: "", st: 0.5, d: "Mixed with the project's pH model" },
 { k: "cp", l: "Heat capacity", u: "kJ/kg·K", st: 0.1, d: "Used in every heat balance" },
 { k: "x", l: "Composition tracer", u: "0–1", st: 0.1, d: "A generic fraction that mixes by flow; not a concentration of the fluid", def: 0 }
];
export const NOT_MODELLED = "Not modelled: density (1 kg/L for every fluid) and viscosity. Phase change is modelled only for water boiling in heaters and furnaces (Model options, on in new projects); other fluids do not boil or freeze. Concentrations are calculated only for the substances in the composition; acid and base neutralise wherever they meet; other reactions take place only in the Reactor.";
export const GAS_NOTE = "Gas: use it with drums, compressors and gas valves. Heat balances take 1 kg per litre, so heater and cooler duties are not realistic for a gas.";
export const DESTS = { "": "Not specified", storage: "Storage", process: "Process unit", header: "Header", drain: "Drain", flare: "Flare", atm: "Atmosphere" };

/** Identity of a source: {key, n name, s short label ("" = unspecified), f, g group name, haz, sol, gas, noPH, lib}. */
export function materialOf(u) {
 const p = u.p, c = p.chem && Object.hasOwn(CHEMICALS, p.chem) ? CHEMICALS[p.chem] : null;
 if (c) return { key: p.chem, n: c.n, s: c.s, f: c.f, g: CHEM_GROUPS[c.g], haz: c.haz, sol: c.sol || "", gas: !!c.gas, noPH: !!c.noPH, lib: c };
 const o = (n, s = n, note) => ({ key: "", n, s, f: "", g: "", haz: "", sol: "", gas: false, noPH: false, lib: null, note });
 if (p.mat) return o(String(p.mat));
 if (p.ico === "STM") return o("Steam", "Steam", "Modelled as a hot liquid without latent heat. For steam heating use a steam heater.");
 if (p.ico === "CW") return o("Cooling water");
 return o("Unspecified fluid", "")
}
/** True when property k of a library fluid was changed by the user. */
export const isEdited = (u, k) => { const L = materialOf(u).lib; return !!L && L[k] !== undefined && u.p[k] !== L[k] };
export const destOf = u => u.p.dest && Object.hasOwn(DESTS, u.p.dest) ? u.p.dest : { FLR: "flare", DRN: "drain" }[u.p.ico] || "";

/* ---------- design and operating values ---------- */
const OPV = { feed: ["F", "P", "T"], product: ["P"] }, D = k => "d" + k;
export const isStream = u => !!OPV[u.type];
/** The operating values in use: the one that is specified for this source, then temperature. */
export const operatingKeys = u => u.type === "product" ? ["P"] : [u.p.mode === "F" ? "F" : "P", "T"];
export const designOf = (u, k) => Number.isFinite(u.p[D(k)]) ? u.p[D(k)] : u.p[k];
export const offDesign = u => isStream(u) ? operatingKeys(u).filter(k => designOf(u, k) !== u.p[k]) : [];
/** Engineering change: design and operating value move together. */
export function setDesign(u, k, v) { u.p[k] = v; if (OPV[u.type] && OPV[u.type].includes(k)) u.p[D(k)] = v }
/** Call before operating values change; the returned function records the old value as design where none was set. */
export function holdDesign(fs) {
 const old = fs.units.filter(isStream).map(u => [u, OPV[u.type].map(k => [k, u.p[k]])]);
 return () => { for (const [u, L] of old) for (const [k, v] of L) if (u.p[k] !== v && !Number.isFinite(u.p[D(k)])) u.p[D(k)] = v }
}
export const toDesign = u => { for (const k of OPV[u.type] || []) u.p[k] = designOf(u, k) };
/** The user chose the source type in the specification, so nothing may switch it behind their back. */
export const isSpecified = u => u.type === "feed" && Number.isFinite(u.p.dF) && !!(u.p.chem || u.p.mat);

/** Sources that can reach a stream or unit, following the pipes backwards (each exchanger side on its own).
    Topology only: it says nothing about amounts. */
export function sourcesOf(fs, id) {
 const U0 = fs.units.find(x => x.id === id), jk = U0 && U0.type === "cstr" ? TYPES.cstr.pair : {};
 const sk = U0 ? TYPES[U0.type].sinks || [] : [], q = fs.streams.filter(s => s.id === id || (s.b[0] === id && !jk[s.b[1]] && !sk.includes(s.b[1]))), seen = new Set(), hit = new Set();
 while (q.length) {
  const s = q.pop(); if (seen.has(s.id)) continue; seen.add(s.id);
  const u = fs.units.find(x => x.id === s.a[0]); if (!u) continue; if (u.type === "feed") { hit.add(u); continue }
  const pair = TYPES[u.type].pair, side = pair && Object.values(pair).includes(s.a[1]);          // a reactor: the jacket is apart from the contents
  q.push(...fs.streams.filter(t => t.b[0] === u.id && !(TYPES[u.type].sinks || []).includes(t.b[1]) && (!pair || (side ? pair[t.b[1]] === s.a[1] : !pair[t.b[1]]))))
 }
 return fs.units.filter(u => hit.has(u))
}
/** Short text for what reaches a place: "Water, NaOH". Unspecified sources go by their tag. */
export const mixText = (fs, id) => [...new Set(sourcesOf(fs, id).map(u => materialOf(u).s || u.tag))].join(", ");
/** Dissolved substances of a source as text, "" without any. */
export const solutes = u => compText(compOf(u));
/** True when the composition of a library fluid was changed by the user. */
export const compEdited = u => { const L = materialOf(u).lib; return !!L && compKey(L.comp) !== compKey(u.p.comp) };
const compKey = t => JSON.stringify(Object.entries(parseComp(t)).sort());
