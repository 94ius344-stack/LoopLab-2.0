/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Shared physical constants, units and small numeric helpers. */
import { SUBSTANCES } from "./substances.js";

/** Atmospheric pressure, bar(a). Absolute pressures are used inside the engine; UI shows barg. */
export const PATM = 1.013;
/** Conductance of a plain pipe run, L/s per bar. Pipes are almost free compared with valves. */
export const GPIPE = 1000;
/** Internal conductance of a positive-displacement pump, L/s per bar. */
export const GPUMP = 500;

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* pH model. `c` is a signed "excess base" concentration: c = 0.5·sinh((pH−7)/2).
   Streams mix `c` linearly, which gives a smooth titration-like curve
   (gentler than a real strong acid / strong base curve — see KNOWN_LIMITATIONS). */
export const cOf = pH => 0.5 * Math.sinh((pH - 7) / 2);
export const pHOf = c => 7 + 2 * Math.asinh(c / 0.5);

/** Measured variables: name, engineering unit, display decimals. */
export const VARS = {
  F: { n: "Flow", u: "L/s", d: 2 }, L: { n: "Level", u: "%", d: 1 }, P: { n: "Pressure", u: "barg", d: 2 },
  T: { n: "Temperature", u: "°C", d: 1 }, pH: { n: "pH", u: "pH", d: 2 }, x: { n: "Composition", u: "%", d: 1 }
};
/* A concentration is the variable "c_" + substance key. */
export const concVar = k => "c_" + k, concKey = v => typeof v === "string" && v.startsWith("c_") ? v.slice(2) : "";
for (const k in SUBSTANCES) VARS[concVar(k)] = { n: `${SUBSTANCES[k].s} concentration`, u: "mol/L", d: 3 };
/** Transmitter kinds: ISA first letter, variables it can measure, name. */
export const KINDS = {
  FT: { l: "F", v: ["F"], n: "Flow transmitter" }, LT: { l: "L", v: ["L"], n: "Level transmitter" },
  PT: { l: "P", v: ["P"], n: "Pressure transmitter" }, TT: { l: "T", v: ["T"], n: "Temperature transmitter" },
  AT: { l: "A", v: ["pH", "x", ...Object.keys(SUBSTANCES).map(concVar)], n: "Analyser" }
};

/** Round up to 1, 2, 2.5, 5 or 10 × a power of ten (used for transmitter ranges). */
export function niceCeil(v) { if (v <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e }
