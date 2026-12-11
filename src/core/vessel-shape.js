/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Shape of a tank: how much liquid it holds at a level, and the level of a volume. No imports.
   p.shape:
   - "v" (or none): vertical cylinder, area p.area m², height p.height m. Volume = area · h. The v1 tank, unchanged.
   - "h": horizontal cylinder, diameter p.height m, length p.len m. Volume of a circular segment times the length:
          V(h) = len · (R²·acos((R − h)/R) − (R − h)·√(2Rh − h²)).
   - "s": sphere, diameter p.height m. Spherical cap: V(h) = π·h²·(3R − h)/3.
   - "c": cone bottom: a cone of height p.hc m under a vertical cylinder of area p.area m²; total height p.height m.
          V(h) = area·hc/3·(h/hc)³ in the cone, then area·hc/3 + area·(h − hc).
   Level is the height of the liquid as a percentage of the height of the vessel, as a level transmitter reads it.
   For "v" this equals volume over full volume, so nothing changes for existing tanks. */

export const SHAPES = ["v", "h", "s", "c"];
const shp = p => SHAPES.includes(p.shape) ? p.shape : "v";
const pos = (v, d) => v > 0 && isFinite(v) ? v : d;
/** Height of the vessel, m. */
export const heightOf = p => pos(p.height, 1);
/** Volume at a liquid height h (m), litres. */
export function volAt(p, h) {
 const s = shp(p), H = heightOf(p), x = Math.min(Math.max(h, 0), H);
 if (s === "h") { const R = H / 2, d = R - x; return pos(p.len, 1) * (R * R * Math.acos(Math.max(-1, Math.min(1, d / R))) - d * Math.sqrt(Math.max(0, 2 * R * x - x * x))) * 1000 }
 if (s === "s") { const R = H / 2; return Math.PI * x * x * (3 * R - x) / 3 * 1000 }
 if (s === "c") { const A = pos(p.area, 1), hc = Math.min(pos(p.hc, 0.5), H); return (x <= hc ? A * hc / 3 * Math.pow(x / hc, 3) : A * hc / 3 + A * (x - hc)) * 1000 }
 return pos(p.area, 1) * x * 1000
}
/** Volume when full, litres. */
export const fullOf = p => shp(p) === "v" ? p.area * p.height * 1000 : volAt(p, heightOf(p));
/** Liquid height of a volume V (L), m. */
export function depthAt(p, V) {
 const s = shp(p), H = heightOf(p); if (s === "v") return V / (p.area * 1000);
 const Vf = fullOf(p); if (!(V > 0)) return 0; if (V >= Vf) return H * V / Vf;           // above full (overflowing): in proportion
 if (s === "c") { const A = pos(p.area, 1), hc = Math.min(pos(p.hc, 0.5), H), Vc = A * hc / 3 * 1000; return V <= Vc ? hc * Math.cbrt(V / Vc) : hc + (V - Vc) / (A * 1000) }
 let lo = 0, hi = H; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (volAt(p, m) < V) lo = m; else hi = m } return (lo + hi) / 2
}
/** Level, % of the height. "v": V / full · 100 exactly as in v1. */
export const levelAt = (p, V) => shp(p) === "v" ? V / (p.area * p.height * 1000) * 100 : depthAt(p, V) / heightOf(p) * 100;
/** Volume at a level of pct % of the height, litres. "v": pct/100 · full, as in v1. */
export const volAtLevel = (p, pct) => shp(p) === "v" ? pct / 100 * (p.area * p.height * 1000) : volAt(p, pct / 100 * heightOf(p));
/** Liquid surface area at height h (m), m² (for evaporation and level speed). */
export function surfaceAt(p, h) {
 const s = shp(p), H = heightOf(p), x = Math.min(Math.max(h, 0), H);
 if (s === "h") return pos(p.len, 1) * 2 * Math.sqrt(Math.max(0, x * (H - x)));
 if (s === "s") return Math.PI * x * (H - x);
 if (s === "c") { const A = pos(p.area, 1), hc = Math.min(pos(p.hc, 0.5), H); return x < hc ? A * (x / hc) * (x / hc) : A }
 return pos(p.area, 1)
}
