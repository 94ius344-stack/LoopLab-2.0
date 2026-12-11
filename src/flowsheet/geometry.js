/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Layout geometry: port positions, bounding boxes, orthogonal pipe routing. No physics here. */
import { clamp } from "../core/constants.js";
import { TYPES, MANV, boxFor, scaleOf } from "../core/types.js";
import { unitBy } from "../core/model.js";

/** Visible ports of a unit in world coordinates, with outward normal (nx, ny). */
export function ports(u) {
 const T = TYPES[u.type], f = u.flip ? -1 : 1, s = scaleOf(u), [x0, y0, x1, y1] = T.box, at = u.np || {};
 return T.ports.filter(p => !(u.type === "tank" && p[0] === "q" && !u.p.heater) && !(u.type === "valve" && (p[0] === "op" || p[0] === "ts") && MANV.has(u.p.st)) && !(u.type === "tx" && p[0] === "out" && u.p.ind) && !(u.type === "pump" && p[0] === "op" && u.p.st === "pd") && !(u.type === "furnace" && (p[0] === "q" ? u.p.fuel : !u.p.fuel && (p[0] === "fuel" || p[0] === "fl"))) && !(p[0] === "q" && u.p.ctl === "T" && (u.type === "furnace" || u.type === "heater" || u.type === "cooler" || u.type === "tank"))).map(([n, dx, dy, k, d]) => {
  if (at[n]) [dx, dy] = at[n];                                          // nozzle moved by the user (drawing only)
  const ds = [[Math.abs(dx - x0), -1, 0], [Math.abs(dx - x1), 1, 0], [Math.abs(dy - y0), 0, -1], [Math.abs(dy - y1), 0, 1]].sort((a, b) => a[0] - b[0])[0];
  return { n, x: u.x + dx * s * f, y: u.y + dy * s, k, d, nx: ds[1] * f, ny: ds[2] }
 })
}
export function portOf(u, n) { return ports(u).find(p => p.n === n) }
export function boxOf(u, pad) { const [x0, y0, x1, y1] = boxFor(u), f = u.flip ? -1 : 1, a = u.x + x0 * f, b = u.x + x1 * f; pad = pad || 0; return [Math.min(a, b) - pad, u.y + y0 - pad, Math.max(a, b) + pad, u.y + y1 + pad] }
/** Does an axis-aligned segment cross the inside of box B? */
export function segHits(ax, ay, bx, by, B) {
 const [x0, y0, x1, y1] = B;
 if (ay === by) { if (ay <= y0 || ay >= y1) return false; return Math.max(ax, bx) > x0 && Math.min(ax, bx) < x1 }
 if (ax === bx) { if (ax <= x0 || ax >= x1) return false; return Math.max(ay, by) > y0 && Math.min(ay, by) < y1 }
 return false
}
/** Orthogonal route between two ports: tries Z-shaped candidates, scores crossings, length and bends. */
export function route(fs, a, b) {
 const ua = unitBy(fs, a[0]), ub = unitBy(fs, b[0]); if (!ua || !ub) return [];
 const pa = portOf(ua, a[1]), pb = portOf(ub, b[1]); if (!pa || !pb) return [];
 const S = 12, p0 = { x: pa.x + pa.nx * S, y: pa.y + pa.ny * S }, p1 = { x: pb.x + pb.nx * S, y: pb.y + pb.ny * S };
 const boxes = fs.units.filter(u => !TYPES[u.type].draw || u.type === "gen").map(u => boxOf(u, 3));
 const ba = boxOf(ua, 16), bb = boxOf(ub, 16);
 const ys = [(p0.y + p1.y) / 2, Math.min(ba[1], bb[1]), Math.max(ba[3], bb[3]), p0.y, p1.y], xs = [(p0.x + p1.x) / 2, Math.min(ba[0], bb[0]), Math.max(ba[2], bb[2]), p0.x, p1.x];
 const cands = [];
 for (const y of ys) cands.push([p0, { x: p0.x, y }, { x: p1.x, y }, p1]);
 for (const x of xs) cands.push([p0, { x, y: p0.y }, { x, y: p1.y }, p1]);
 let best = null, bs = 1e18;
 for (const c of cands) {
  let sc = 0, len = 0, bends = 0;
  for (let i = 0; i < c.length - 1; i++) { const A = c[i], B = c[i + 1]; if (A.x === B.x && A.y === B.y) continue; bends++; len += Math.abs(A.x - B.x) + Math.abs(A.y - B.y); for (const bx of boxes) if (segHits(A.x, A.y, B.x, B.y, bx)) sc += 1 }
  const v = sc * 2000 + len + bends * 25; if (v < bs) { bs = v; best = c }
 }
 const pts = [{ x: pa.x, y: pa.y }, ...best, { x: pb.x, y: pb.y }];
 const out = []; for (const p of pts) { const l = out[out.length - 1]; if (l && l.x === p.x && l.y === p.y) continue; out.push(p) }
 for (let i = out.length - 2; i > 0; i--) { const A = out[i - 1], B = out[i], C = out[i + 1]; if ((A.x === B.x && B.x === C.x) || (A.y === B.y && B.y === C.y)) out.splice(i, 1) }
 return out
}
export function nearestOnPoly(pts, x, y) { let best = { d: 1e18, x: 0, y: 0, i: 0 }; for (let i = 0; i < pts.length - 1; i++) { const A = pts[i], B = pts[i + 1], dx = B.x - A.x, dy = B.y - A.y, L = dx * dx + dy * dy || 1; const t = clamp(((x - A.x) * dx + (y - A.y) * dy) / L, 0, 1), px = A.x + t * dx, py = A.y + t * dy, d = Math.hypot(px - x, py - y); if (d < best.d) best = { d, x: px, y: py, i } } return best }

/** Vessels whose nozzles can be moved around the shell. The position is drawing only: inlets stay inlets, outlets outlets. */
export const hasNozzles = u => u.type === "tank" || u.type === "cstr" || u.type === "drum" || u.type === "gen";
/** Nearest allowed nozzle position [dx, dy] on the shell for a world point. */
export function shellAt(u, x, y) {
 const [x0, y0, x1, y1] = TYPES[u.type].box, f = u.flip ? -1 : 1, g = v => Math.round(v / 10) * 10, sx = u.type === "drum" ? 0 : x1 - 20, sy = u.type === "drum" ? y1 - 25 : y1 - 20;
 const s = scaleOf(u), px = (x - u.x) * f / s, py = (y - u.y) / s, c = [[x0, clamp(g(py), -sy, sy)], [x1, clamp(g(py), -sy, sy)], [clamp(g(px), -sx, sx), y0], [clamp(g(px), -sx, sx), y1]];
 return c.sort((a, b) => Math.hypot(a[0] - px, a[1] - py) - Math.hypot(b[0] - px, b[1] - py))[0]
}
