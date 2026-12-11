/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Geometry of the sketch (ui/ink.js), without the page: rounding, the smooth path and the eraser's hit test. */
export const r1 = v => Math.round(v * 2) / 2;
/** Smooth path through the points: straight to the first midpoint, then quadratic curves through the midpoints. */
export function inkPath(p) {
 if (p.length < 4) return "";
 if (p.length === 4) return `M${p[0]} ${p[1]}L${p[2]} ${p[3]}`;
 let d = `M${p[0]} ${p[1]}L${r1((p[0] + p[2]) / 2)} ${r1((p[1] + p[3]) / 2)}`;
 for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${r1((p[i] + p[i + 2]) / 2)} ${r1((p[i + 1] + p[i + 3]) / 2)}`;
 return d + `L${p[p.length - 2]} ${p[p.length - 1]}`;
}
export const dist2 = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0, x = ax + t * dx - px, y = ay + t * dy - py; return x * x + y * y };
/** Index of the strokes within r of (x, y). */
export function inkHits(L, x, y, r) {
 const out = []; L.forEach((s, i) => { const R = r + s.w / 2, p = s.p;
  for (let j = 0; j < p.length; j += 2) { const n = j + 2 < p.length; if (dist2(x, y, p[j], p[j + 1], n ? p[j + 2] : p[j], n ? p[j + 3] : p[j + 1]) <= R * R) { out.push(i); break } } });
 return out }
