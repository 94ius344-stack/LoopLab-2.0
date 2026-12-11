/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Display units (Settings › Engineering › Units). The model always computes in L/s, bar, °C and kW; only what is shown
   and typed in changes. Every value typed in a chosen unit is converted back before it is stored, so a project saved with
   one set of units opens the same with any other.
   Quantities: F flow, P gauge pressure, Pa absolute pressure, dP pressure difference (ΔP, pump head), T temperature,
   dT temperature difference, Q heat duty, V volume. Flows are volumes per time; LoopLab takes 1 kg per litre for every
   fluid, so there is no mass flow unit. */
/* The settings store is handed in by ui/state.js (useSettings), so this module needs no page and runs in tests. */
let settings = { get: () => undefined, set: () => false };
export function useSettings(s) { settings = s }
const fmt = (v, d) => v === undefined || v === null || isNaN(v) ? "—" : (+v).toFixed(Math.max(0, (d ?? 1) + (settings.get("precision") || 0)));

const BBL = 158.987294928;   // litres in an oil barrel
/** Unit choices per setting: key → [label, factor from the internal unit, offset]. The first is the default. */
export const UNITS = {
 uFlow: { "L/s": ["L/s", 1], "L/min": ["L/min", 60], "m3/h": ["m³/h", 3.6], "m3/d": ["m³/d", 86.4], "bbl/d": ["bbl/d", 86400 / BBL], "gpm": ["US gpm", 60 / 3.785411784] },
 uPres: { bar: ["bar", 1], kPa: ["kPa", 100], MPa: ["MPa", 0.1], kgcm2: ["kg/cm²", 1 / 0.980665], psi: ["psi", 14.5037738], atm: ["atm", 1 / 1.01325] },
 uTemp: { C: ["°C", 1, 0], F: ["°F", 1.8, 32], K: ["K", 1, 273.15] },
 uPower: { kW: ["kW", 1], MW: ["MW", 0.001], kcalh: ["kcal/h", 3600 / 4.1868], BTUh: ["BTU/h", 3412.14163] },
 uVol: { L: ["L", 1], m3: ["m³", 0.001], bbl: ["bbl", 1 / BBL], gal: ["US gal", 1 / 3.785411784] }
};
/** Sets of units used together (setting "units"). "si" is the default and what LoopLab always showed: bar, L/s, °C. */
export const PRESETS = {
 si: { l: "Iraq / metric (bar, L/s, °C)", v: { uFlow: "L/s", uPres: "bar", uTemp: "C", uPower: "kW", uVol: "L" } },
 plant: { l: "Metric plant (bar, m³/h, °C)", v: { uFlow: "m3/h", uPres: "bar", uTemp: "C", uPower: "kW", uVol: "m3" } },
 refinery: { l: "Refinery (kg/cm², m³/h, °C)", v: { uFlow: "m3/h", uPres: "kgcm2", uTemp: "C", uPower: "MW", uVol: "m3" } },
 kpa: { l: "SI with kPa (kPa, L/s, °C)", v: { uFlow: "L/s", uPres: "kPa", uTemp: "C", uPower: "kW", uVol: "L" } },
 oilfield: { l: "Oil field (psi, bbl/d, °F)", v: { uFlow: "bbl/d", uPres: "psi", uTemp: "F", uPower: "BTUh", uVol: "bbl" } }
};
const KEY = { F: "uFlow", P: "uPres", Pa: "uPres", dP: "uPres", T: "uTemp", dT: "uTemp", Q: "uPower", V: "uVol" };
const spec = q => { const k = KEY[q]; if (!k) return null; const c = UNITS[k], s = settings.get(k); return c[s] || Object.values(c)[0] };
/** The quantity of an internal unit text, or "" when it is not converted (%, pH, mol/L, s, m…). */
export const qOfUnit = u => ({ "L/s": "F", barg: "P", "bar(a)": "Pa", bar: "dP", "°C": "T", kW: "Q", L: "V" })[u] || "";
/** The quantity of a measured variable (VARS key). */
export const qOfVar = v => ({ F: "F", P: "P", T: "T" })[v] || "";

/** Display unit text of a quantity. */
export function un(q) {
 const s = spec(q); if (!s) return "";
 if (q === "P") return s[0] === "bar" ? "barg" : s[0] === "psi" ? "psig" : s[0] === "kg/cm²" ? "kg/cm²g" : `${s[0]}(g)`;
 if (q === "Pa") return s[0] === "bar" ? "bar(a)" : s[0] === "psi" ? "psia" : `${s[0]}(a)`;
 if (q === "dT") return s[0] === "K" ? "K" : s[0] === "°F" ? "°F" : "°C";
 return s[0]
}
/** Internal value → displayed value. */
export function cv(q, v) {
 const s = spec(q); if (!s || v === undefined || v === null || !isFinite(v)) return v;
 return v * s[1] + (q === "T" ? s[2] || 0 : 0)
}
/** Displayed value → internal value. */
export function back(q, v) {
 const s = spec(q); if (!s || v === undefined || v === null || !isFinite(v)) return v;
 return (v - (q === "T" ? s[2] || 0 : 0)) / s[1]
}
/** Decimals for a quantity: those of the internal unit, fewer when the number is larger. */
export function dd(q, d) { const s = spec(q); return s ? Math.max(0, d - Math.round(Math.log10(Math.max(1e-9, s[1])))) : d }
/** Number only, converted and rounded. */
export const fv = (q, v, d) => fmt(cv(q, v), dd(q, d));
/** "12.3 unit". */
export const fq = (q, v, d) => `${fv(q, v, d)} ${un(q)}`;
/** Step for a typed value: an internal step in display units, rounded to 1, 2 or 5. */
export function stepU(q, st) { const s = spec(q); if (!s) return st; const x = st * s[1], e = Math.pow(10, Math.floor(Math.log10(x))), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : 5) * e }
/** A label like "Flow L/s": the internal unit at its end is replaced by the display unit; returns [label, quantity]. */
export function relabel(l) {
 const m = /^(.*?)(?:\s)(L\/s|barg|bar\(a\)|bar|°C|kW|L)(?=$|\s|\))(.*)$/.exec(l); if (!m) return [l, ""];
 const q = qOfUnit(m[2]); return [`${m[1]} ${un(q)}${m[3]}`, q]
}
/** Applies a set of units. */
export function usePreset(k) { const p = PRESETS[k]; if (!p) return false; for (const [s, v] of Object.entries(p.v)) settings.set(s, v); settings.set("units", k); return true }
/** Name of the set the current units match, or "custom". */
export const matchPreset = () => Object.keys(PRESETS).find(k => Object.entries(PRESETS[k].v).every(([s, v]) => settings.get(s) === v)) || "custom";
/** Internal step d of a quantity in display units → internal step (no temperature offset). */
export function backD(q, d) { const s = spec(q); return s ? d / s[1] : d }
/* By the internal unit text (instrument and controller ranges carry it as u): number, unit, and the same for a difference. */
const dq = q => q === "P" || q === "Pa" ? "dP" : q === "T" ? "dT" : q;
export const fvU = (u, v, d) => { const q = qOfUnit(u); return q ? fv(q, v, d) : fmt(v, d) };
/** Value in the unit of an internal unit text → display value (instrument ranges, trends, CSV). */
export const cvU = (u, v) => { const q = qOfUnit(u); return q ? cv(q, v) : v };
export const backU = (u, v) => { const q = qOfUnit(u); return q ? back(q, v) : v };
export const unU = u => { const q = qOfUnit(u); return q ? un(q) : u };
export const fvD = (u, v, d) => { const q = dq(qOfUnit(u)); return q ? fv(q, v, d) : fmt(v, d) };
export const unD = u => { const q = dq(qOfUnit(u)); return q ? un(q) : u };
/** Quantity of a difference of q. */
export const diffQ = dq;
/** Text of the current choice, for a status line: "bar · L/s · °C". */
export const summary = () => ["P", "F", "T"].map(un).join(" · ");
