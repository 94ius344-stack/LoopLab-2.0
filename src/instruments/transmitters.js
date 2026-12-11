/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Transmitters: what they measure, their alarm logic and 4–20 mA-style % output, auto-ranging and attachment. */
import { PATM, KINDS, clamp, pHOf, niceCeil, concKey } from "../core/constants.js";
import { TYPES, levelOf, depthOf } from "../core/types.js";
import { vmax } from "../core/model.js";
import { info, srcOf } from "../core/compile.js";
import { route, nearestOnPoly, boxOf } from "../flowsheet/geometry.js";
import { measuredOf } from "../core/faults.js";
import { signalOf } from "../core/models.js";
import { parseComp } from "../core/substances.js";
import { equip } from "../equipment/registry.js";

/** TRUE process value at the transmitter's target, in engineering units. The measured value (s.v) is this unless the
    transmitter has dead time, noise or damping (sensed) or an instrument failure is active (core/faults.js). */
export function measure(cmp, u) {
 const id = u.p.tg; if (!id) return undefined; const v = u.p.v, ck = concKey(v);
 { const t = cmp.U[id]; if (t && t.type === "column") return equip("column").read(t, ck ? "c:" + ck : v, u.p.at || (v === "L" ? "bot" : "top"), cmp.model && cmp.model.pH) }   // where on the column: u.p.at
 if (ck) { const o = cmp.S[id] || cmp.U[id]; return !o || (cmp.U[id] && !["tank", "cstr", "ctower"].includes(o.type) && TYPES[o.type].node !== "junc") ? undefined : o.s.cq && o.s.cq[ck] || 0 }
 const s = cmp.S[id]; if (s) { const z = s.s; return v === "F" ? z.F : v === "T" ? z.T : v === "P" ? z.P - PATM : v === "pH" ? pHOf(z.c) : v === "x" ? z.x * 100 : undefined }
 const t = cmp.U[id]; if (!t) return undefined; const z = t.s;
 // tank pressure = hydrostatic head at the bottom: 0.0981 bar per metre of water
 if (t.type === "tank") { const L = levelOf(t); return v === "L" ? L : v === "T" ? z.T : v === "pH" ? pHOf(z.c) : v === "x" ? z.x * 100 : v === "P" ? (t.p.closed ? t.p.Pb : 0) + (t.p.shape && t.p.shape !== "v" ? 0.0981 * depthOf(t) : 0.0981 * z.V / (t.p.area * 1000)) : undefined }   // P: at the bottom, gas blanket included
 if (t.type === "pfr") return v === "T" ? z.Tmax : undefined;   // multipoint thermocouple along the tube: the hottest point
 if (t.type === "ctower") return v === "L" ? z.lvl : v === "T" ? z.T : v === "pH" ? pHOf(z.c) : v === "x" ? z.x * 100 : v === "P" ? 0.0981 * z.V / (t.p.area * 1000) : undefined;   // in the basin
 if (t.type === "cstr") return v === "L" ? z.V / vmax(t) * 100 : v === "T" ? z.T : v === "pH" ? pHOf(z.c) : v === "x" ? z.x * 100 : v === "P" ? t.p.Pg : undefined;   // in the stirred liquid; P in the gas space
 if (t.type === "drum" || TYPES[t.type].node === "junc") return v === "P" ? z.P - PATM : v === "T" ? z.T : v === "pH" ? pHOf(z.c) : v === "x" ? z.x * 100 : undefined;
 return undefined
}

/** What a real transmitter makes of the true value tv: first it arrives late (dead time, s.dq holds what is on its way),
    then noise is added, then the damping filter (first order) smooths both. Another target or dead time starts afresh. */
function sensed(u, R, tv, dt) {
 const s = u.s, n = Math.round(R.dead / dt), key = `${u.p.tg}|${u.p.v}|${n}`; let v = tv;
 if (s.sk !== key) { s.sk = key; delete s.dv; if (n) { s.dq = new Array(n).fill(tv); s.di = 0 } else delete s.dq }
 if (n) { v = s.dq[s.di]; s.dq[s.di] = tv; s.di = (s.di + 1) % n }
 if (R.noise > 0) v += R.noise / 100 * Math.max(1e-6, u.p.hi - u.p.lo) * (s.nz || 0);
 if (R.damp > 0) { s.dv = s.dv === undefined ? v : s.dv + (v - s.dv) * Math.min(1, dt / R.damp); v = s.dv } else delete s.dv;
 return v
}
/** Transmitter block: reading, HH/H/L/LL alarm (deadband on clear: adb, 1 % of span; on delay: adl, 2 s; off delay: aof, none), filtered % output. */
export function evalTx(cmp, u, dt) {
 const s = u.s; const tv = measure(cmp, u); s.tv = tv; let v = tv, flt = null; const R = signalOf(cmp.model, u);
 if (R.noise > 0 || R.dead > 0 || R.damp > 0) { if (Number.isFinite(tv)) v = sensed(u, R, tv, dt); else delete s.sk } else if (s.sk) { delete s.sk; delete s.dq; delete s.dv }
 if (u.fault && s.fon) { flt = measuredOf(u, v); v = flt.v } s.v = v; s.oor = !!(flt && flt.oor); const P = u.p, span = Math.max(1e-6, P.hi - P.lo);
 if (v === undefined || !isFinite(v) || (flt && flt.bad)) { s.bad = true; s.alm = null; s.out = { out: undefined }; return } s.bad = false;
 {
  const on = x => x !== null && x !== undefined && x !== "" && !isNaN(x), db = (P.adb ?? 1) / 100 * span, cur = s.alm, sev = a => a ? a.length : 0;
  const hi = (lim, c) => on(lim) && v >= lim - (c ? db : 0), lo = (lim, c) => on(lim) && v <= lim + (c ? db : 0); let a = null;
  if (hi(P.hh, cur === "HH")) a = "HH"; else if (lo(P.ll, cur === "LL")) a = "LL"; else if (hi(P.h, cur === "H" || cur === "HH")) a = "H"; else if (lo(P.l, cur === "L" || cur === "LL")) a = "L";
  if (a !== cur) { if (a && sev(a) >= sev(cur)) { s.pt = s.pend === a ? (s.pt || 0) + dt : dt; s.pend = a; if (s.pt >= (P.adl ?? 2)) { s.alm = a; s.pend = null } delete s.qt } else if (P.aof > 0 && (s.qt = (s.qt || 0) + dt) < P.aof) s.pend = null; else { s.alm = a; s.pend = null; delete s.qt } } else { s.pend = null; delete s.qt }
 }
 // output: % of range, clamped to −2.5…102.5 % (under/over-range), first-order filter τ = 0.6 s
 const pct = clamp((v - P.lo) / span * 100, -2.5, 102.5); s.f = s.f === undefined || !isFinite(s.f) ? pct : s.f + (pct - s.f) * Math.min(1, dt / 0.6); s.out = { out: P.sw ? (s.alm ? 100 : 0) : s.f }
}

/* Strongest source of substance k; for a product, the strongest source of anything. Used for ranges. */
const concAt = (cmp, k) => { const C = Object.values(cmp.U).filter(x => x.type === "feed" && x.p.comp).map(x => parseComp(x.p.comp)), own = Math.max(0, ...C.map(c => c[k] || 0)); return own || Math.max(0, ...C.flatMap(c => Object.values(c))) };
/** Default range for a transmitter from the current value (and default H/L for levels). */
export function autoRange(cmp, u) {
 if (u.s) u.s.f = undefined; const v = measure(cmp, u); const k = u.p.v;
 if (k === "L" && u.p.hh == null && u.p.h == null && u.p.l == null && u.p.ll == null) Object.assign(u.p, { h: 80, l: 20 });
 if (k === "L" || k === "x") { u.p.lo = 0; u.p.hi = 100; return } if (k === "pH") { u.p.lo = 0; u.p.hi = 14; return }
 if (concKey(k)) { u.p.lo = 0; u.p.hi = niceCeil(Math.max(0.02, (v || 0) * 1.5, concAt(cmp, concKey(k)))); return }
 u.p.lo = 0; const base = k === "T" ? 100 : k === "P" ? 5 : 10; u.p.hi = niceCeil(Math.max(base, (v || 0) * 2))
}
/** What a transmitter kind can be attached to. */
export function targetsFor(fs, kind, v) {
const out = []; const tanks = t => t.type === "tank" || t.type === "cstr" || t.type === "column" || t.type === "ctower", drums = t => t.type === "drum", juncs = t => TYPES[t.type].node === "junc";
 const addU = f => fs.units.filter(f).forEach(u => out.push({ kind: "unit", u }));
 const addS = () => fs.streams.forEach(s => out.push({ kind: "stream", s }));
 if (kind === "FT") addS();
 else if (kind === "LT") addU(tanks);
 else if (kind === "PT") { addU(drums); addU(tanks); addU(juncs); addS() }
 else if (kind === "TT") { addU(tanks); addU(drums); addU(t => t.type === "pfr"); addS() }
 else if (kind === "AT") { addU(tanks); addS() }
 return out
}
export function defaultVar(kind, target) { if (kind === "AT") return "pH"; return KINDS[kind].v[0] }
export function attachNearest(fs, tx, x, y, maxD) {
 const c = targetsFor(fs, tx.p.k); let best = null, bd = maxD || 1e9;
 for (const t of c) {
  let d; if (t.kind === "unit") { const b = boxOf(t.u); const cx = clamp(x, b[0], b[2]), cy = clamp(y, b[1], b[3]); d = Math.hypot(cx - x, cy - y) }
  else { const pts = route(fs, t.s.a, t.s.b); if (pts.length < 2) continue; d = nearestOnPoly(pts, x, y).d }
  if (t.kind === "unit" && tx.p.k === "PT") d -= 8; if (d < bd) { bd = d; best = t }
 }
 if (!best) return false; tx.p.tg = best.kind === "unit" ? best.u.id : best.s.id;
 if (!KINDS[tx.p.k].v.includes(tx.p.v)) tx.p.v = defaultVar(tx.p.k); return true
}
export function letterOf(cmp, pidU) { return info(cmp, srcOf(cmp, pidU, "pv")).l }
