/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* What the liquid in a vessel looks like: its colour and its surface. Display only: the model never reads it.
   Colour: every library fluid has its real colour at the strength in the library (core/chemicals.js `sol`): crude near
   black, light oil amber, 40 % ferric chloride red-brown, lime slurry milky white, 12 % hypochlorite pale yellow-green,
   wastewater turbid. Colourless liquids (water, the 10 % acids and bases, salt solutions, solvents) look like water,
   because that is what they look like. A vessel mixes the colours of what flows in, by volume, in absorbance
   (A = −ln of each colour channel), each weighted by its tinting strength: opaque crude (8) and ferric chloride (3)
   colour a liquid far more than their share, so a tenth of crude makes a tank of water dark brown and a tenth of water
   hardly lightens crude. A colour is carried as [s·A, s·A, s·A, s] per litre, which mixes linearly by volume.
   Surface: flat at rest; it moves with the inflow, the stirrer and boiling, and only while the simulation runs. */
import { CHEMICALS } from "../core/chemicals.js";

/** Colour of each library fluid in a vessel. */
export const FLUID_COLOR = {
 crude: "#1d1611",      // black-brown, opaque
 oil: "#c08a2a",        // light oil: amber
 fecl3: "#6a3212",      // 40 % ferric chloride: dark red-brown
 lime: "#e9e7df",       // lime slurry: milky white
 naocl: "#d3dc9a",      // 12 % hypochlorite: pale yellow-green
 acidw: "#8f9c80", alkw: "#8f9c80"   // wastewater: turbid grey-green
};
/** Clear liquid in a vessel: the faint blue of water seen through a depth of it. */
export const CLEAR = "#4f8fca";
const WATER = CLEAR, NAMED = "#8e9fac";        // a fluid named by the user: LoopLab does not know its colour, so neutral grey
for (const k of Object.keys(CHEMICALS)) if (!FLUID_COLOR[k]) FLUID_COLOR[k] = CLEAR;   // every other library fluid is colourless

/** Tinting strength: how strongly a fluid colours a mixture, against 1 for a clear liquid. */
export const STRENGTH = { crude: 8, oil: 2, fecl3: 3, lime: 2, acidw: 1.5, alkw: 1.5 };
const vec = (hex, s = 1) => [...[1, 3, 5].map(i => s * -Math.log(Math.max(0.02, parseInt(hex.slice(i, i + 2), 16) / 255))), s];
const toA = hex => vec(hex);
const toHex = v => "#" + [0, 1, 2].map(i => Math.round(Math.min(1, Math.exp(-v[i] / v[3])) * 255).toString(16).padStart(2, "0")).join("");
const lighter = (v, k) => [v[0] * k, v[1] * k, v[2] * k, v[3]];
/** Colour of a source. */
function feedA(u) { const p = u.p || {}, k = p.chem && FLUID_COLOR[p.chem] ? p.chem : ""; return vec(k ? FLUID_COLOR[k] : p.mat ? NAMED : WATER, STRENGTH[k] || 1) }

/* State per sheet: vessel colours (absorbance), the time they were last advanced, and the surface phase. */
const ST = new WeakMap();
function stateOf(fs) { let s = ST.get(fs); if (!s) { s = { v: new Map(), t: fs.t, ph: 0, wall: 0 }; ST.set(fs, s) } return s }

/** Colour of what flows in stream s, as absorbance: from its source, through inline equipment and mixers, by flow. */
function streamA(fs, s, st, seen) {
 const u = fs.units.find(x => x.id === s.a[0]); if (!u) return toA(WATER);
 if (u.type === "feed") return feedA(u);
 if (u.type === "tank" || u.type === "cstr") return vesselA(fs, u, st, seen);
 if (seen.has(u.id)) return toA(WATER); seen.add(u.id);
 const ins = fs.streams.filter(x => x.b[0] === u.id && (u.type !== "hx" || side(u, x.b[1]) === side(u, s.a[1])));
 const r = mixA(ins.map(x => [x.s && x.s.F > 0 ? x.s.F : 1e-6, streamA(fs, x, st, seen)])); seen.delete(u.id); return r
}
const side = (u, port) => /^s/.test(port) ? "s" : "t";      // exchanger: tube side and shell side do not mix
function mixA(list) { let w = 0; const A = [0, 0, 0, 0]; for (const [f, a] of list) { w += f; for (let i = 0; i < 4; i++) A[i] += f * a[i] } return w > 0 ? A.map(a => a / w) : toA(WATER) }
/** Inflows of a vessel: [flow, absorbance]; the jacket of a reactor is left out. */
const vesselIns = (fs, u, st, seen) => fs.streams.filter(x => x.b[0] === u.id && !/^j/.test(x.b[1])).map(x => [x.s ? x.s.F || 0 : 0, streamA(fs, x, st, seen)]);
function vesselA(fs, u, st, seen) {
 let a = st.v.get(u.id); if (a) return a.A;
 if (seen.has(u.id)) return toA(WATER); seen.add(u.id);
 const ins = vesselIns(fs, u, st, seen); seen.delete(u.id);
 a = { A: mixA(ins.map(([f, A]) => [f > 0 ? f : 1e-6, A])) }; st.v.set(u.id, a); return a.A    // starts as what reaches it
}

/** Advances the vessel colours to the sheet's time. Call once per frame before vesselColor. */
export function advanceLook(fs) {
 const st = stateOf(fs), dt = fs.t - st.t;
 if (dt < 0 || dt > 600) { st.v.clear(); st.t = fs.t; return }          // restart, rewind or a long jump: start from the inflows
 if (dt === 0) return; st.t = fs.t;
 for (const u of fs.units) if (u.type === "tank" || u.type === "cstr") {
  const A = vesselA(fs, u, st, new Set()), ins = vesselIns(fs, u, st, new Set()), V = Math.max(20, u.s.V || 0);
  for (const [f, a] of ins) if (f > 0) { const k = Math.min(1, f * dt / V); for (let i = 0; i < 4; i++) A[i] += k * (a[i] - A[i]) }
 }
}

/** Colour of a vessel's liquid and of its surface line. */
export function vesselColor(fs, u) { const A = vesselA(fs, u, stateOf(fs), new Set()); return { fill: toHex(A), line: toHex(lighter(A, 0.55)) } }

/** Height of the surface waves, in symbol units, from what stirs the liquid. */
export function waveAmp(u, Fin) { const z = u.s || {}; return Math.min(3, 0.25 + 0.9 * Math.sqrt(Math.max(0, Fin)) + (u.type === "cstr" ? 1.4 * (z.spd || 0) / 100 : 0) + (z.boil ? 1.6 : 0)) }
/** Advances the surface phase by real time while running; returns it. */
export function wavePhase(fs, running) { const st = stateOf(fs), now = performance.now(); if (running && st.wall) st.ph += Math.min(0.1, (now - st.wall) / 1000) * 3; st.wall = now; return st.ph }

/** Path of the liquid: from x0 to x1, bottom yb, depth h, surface wave of amplitude amp at phase ph. */
export function liquidPath(x0, x1, yb, h, amp = 0, ph = 0) {
 if (!(h > 0.05)) return ""; const top = yb - h, a = Math.min(amp, h / 2, 3), n = 16, pts = [];
 for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = top + a * (0.6 * Math.sin(ph + i * 0.9) + 0.4 * Math.sin(1.7 * ph - i * 0.55)); pts.push(`${x.toFixed(1)} ${y.toFixed(2)}`) }
 return `M${x0} ${yb}L${pts.join("L")}L${x1} ${yb}Z`
}
/** Bubbles of a boiling liquid: [x, y, r] inside the liquid, from the phase. */
export function bubbles(x0, x1, yb, h, ph) {
 if (!(h > 6)) return []; const out = [];
 for (let i = 0; i < 6; i++) { const f = ((ph * 0.35 + i * 0.37) % 1 + 1) % 1, x = x0 + (x1 - x0) * (0.12 + 0.15 * i) + 2 * Math.sin(ph * 2 + i); out.push([x, yb - 2 - f * (h - 4), 0.9 + 1.1 * f]) }
 return out
}
