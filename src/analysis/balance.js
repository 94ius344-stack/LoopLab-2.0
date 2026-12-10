/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Material balance of a run, computed from the outside: what crossed the boundary against what is in the vessels.
   in (feeds) − out (products) − lost (overflow, leaks, boil-off, burst vessels) − change of inventory = error.
   Litres. Gas drums count C × P, the same measure the drum model uses. Pipes are full and hold a constant volume. */
const held = fs => fs.units.reduce((a, u) => a + (u.type === "tank" || u.type === "cstr" ? u.s.V || 0 : u.type === "drum" ? u.p.C * (u.s.P || 0) : 0), 0);
const lost = fs => fs.units.reduce((a, u) => a + (u.type === "tank" || u.type === "cstr" ? (u.s.spill || 0) + (u.s.leak || 0) + (u.s.evap || 0) : u.type === "drum" ? u.s.vent || 0 : 0), 0);

export const startBalance = fs => ({ in: 0, out: 0, held0: held(fs), lost0: lost(fs) });
/** Call after each step. */
export function tickBalance(b, cmp, dt) { for (const g of cmp.segs) { if (!g.b) continue; if (g.a.u.type === "feed") b.in += g.F * dt; if (g.b.u.type === "product") b.out += g.F * dt } }
export function readBalance(b, fs) {
 const inv = held(fs) - b.held0, l = lost(fs) - b.lost0, err = b.in - b.out - l - inv, ref = Math.max(1, b.in, b.out, Math.abs(inv));
 return { in: b.in, out: b.out, lost: l, inv, err, pct: 100 * err / ref }
}
