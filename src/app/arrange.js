/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Align and distribute (no DOM). Works on unit centres; results are snapped to the drawing grid.
   Returns a map id → {x, y} of the new positions; the caller applies them (one undo step). */
const SNAP = 10, g = v => Math.round(v / SNAP) * SNAP;

export const ALIGN = { left: "Align left", center: "Align centres", right: "Align right", top: "Align top", middle: "Align middles", bottom: "Align bottom" };

/** units: [{id, x, y, box:[x0,y0,x1,y1]}] with box relative to the centre. */
export function align(units, how) {
 if (units.length < 2) return {};
 const L = u => u.x + u.box[0], R = u => u.x + u.box[2], T = u => u.y + u.box[1], B = u => u.y + u.box[3];
 const out = {};
 const minL = Math.min(...units.map(L)), maxR = Math.max(...units.map(R)), minT = Math.min(...units.map(T)), maxB = Math.max(...units.map(B));
 const cx = units.reduce((a, u) => a + u.x, 0) / units.length, cy = units.reduce((a, u) => a + u.y, 0) / units.length;
 for (const u of units) {
  let { x, y } = u;
  if (how === "left") x = minL - u.box[0]; else if (how === "right") x = maxR - u.box[2]; else if (how === "center") x = cx;
  else if (how === "top") y = minT - u.box[1]; else if (how === "bottom") y = maxB - u.box[3]; else if (how === "middle") y = cy;
  else throw new Error("unknown alignment " + how);
  out[u.id] = { x: g(x), y: g(y) }
 }
 return out
}
/** Even spacing between the outermost units, horizontally ("h") or vertically ("v"). Needs 3 or more. */
export function distribute(units, dir) {
 if (units.length < 3) return {};
 const k = dir === "h" ? "x" : "y", s = units.slice().sort((a, b) => a[k] - b[k]), a = s[0][k], b = s[s.length - 1][k], step = (b - a) / (s.length - 1), out = {};
 s.forEach((u, i) => { out[u.id] = { x: k === "x" ? g(a + i * step) : u.x, y: k === "y" ? g(a + i * step) : u.y } });
 return out
}
/** Units whose box intersects the rectangle (world coordinates). */
export function inRect(units, r) {
 const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
 return units.filter(u => u.x + u.box[2] >= x0 && u.x + u.box[0] <= x1 && u.y + u.box[3] >= y0 && u.y + u.box[1] <= y1).map(u => u.id)
}

/** Copy of a set of units with the streams and signals that run between them (for copy / paste / duplicate). */
export function extract(fs, ids) {
 const set = new Set(ids), clone = o => JSON.parse(JSON.stringify(o, (k, v) => k === "_p" ? undefined : v));
 const units = fs.units.filter(u => set.has(u.id)).map(u => { const c = clone(u); delete c.s; delete c.fault; return c });
 const streams = fs.streams.filter(s => set.has(s.a[0]) && set.has(s.b[0])).map(s => ({ a: s.a.slice(), b: s.b.slice(), id: s.id }));
 const signals = fs.signals.filter(x => set.has(x.a[0]) && set.has(x.b[0])).map(x => ({ a: x.a.slice(), b: x.b.slice() }));
 return { units, streams, signals }
}
/** Pastes an extract into fs using the model's add functions; returns the new unit ids.
    add = {addUnit, addStream, addSignal}; tags are generated fresh by addUnit. Sensors keep a target that was
    copied with them (remapped), otherwise they keep measuring the original target. */
export function paste(fs, clip, dx, dy, add) {
 const map = {}, smap = {}, made = [];
 for (const u of clip.units) { const n = add.addUnit(fs, u.type, g(u.x + dx), g(u.y + dy), JSON.parse(JSON.stringify(u.p))); n.flip = !!u.flip; if (u.sc) n.sc = u.sc; map[u.id] = n; made.push(n) }
 for (const s of clip.streams) { const n = add.addStream(fs, map[s.a[0]], s.a[1], map[s.b[0]], s.b[1]); smap[s.id] = n.id }
 for (const x of clip.signals) add.addSignal(fs, map[x.a[0]], x.a[1], map[x.b[0]], x.b[1]);
 for (const n of made) if (n.p.duty) n.p.duty = map[n.p.duty] ? map[n.p.duty].id : fs.units.some(u => u.id === n.p.duty) ? n.p.duty : "";   // a copied standby pump backs up the copied duty pump
 for (const n of made) if (n.type === "tx" && n.p.tg) { if (map[n.p.tg]) n.p.tg = map[n.p.tg].id; else if (smap[n.p.tg]) n.p.tg = smap[n.p.tg]; else if (!fs.units.some(u => u.id === n.p.tg) && !fs.streams.some(s => s.id === n.p.tg)) n.p.tg = null }
 for (const n of made) if (n.type === "tx" && n.p.sup && map[n.p.sup]) n.p.sup = map[n.p.sup].id;
 return made.map(n => n.id)
}
