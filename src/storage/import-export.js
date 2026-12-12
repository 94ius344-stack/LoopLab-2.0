/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Sheet serialisation, input limits, and safe import (v1 sheets included).
   Format history:
     v1 (LoopLab 1.0): bare sheet JSON {name, units, streams, signals, t, n, trend, scn?, ev?}
     v2: the same sheet plus {format: 2, app: "LoopLab", copyright}
   sanitize() accepts both and never trusts the input: unknown types, bad ids, non-finite numbers and
   dangling references are dropped and counted. */
import { PATM, clamp } from "../core/constants.js";
import { TYPES } from "../core/types.js";
import { newSheet, initState } from "../core/model.js";
import { modelOf } from "../core/models.js";
import { cleanRules } from "../core/rules.js";
import { parseComp, compStr } from "../core/substances.js";
/* a composition text lost a part on reading (unknown substance, bad number): counted as dropped */
const cut = (raw, c) => !!raw && String(raw).split(";").filter(Boolean).length !== (c ? c.split(";").length : 0);
import { REACTIONS, userReaction, isSp } from "../core/reactions.js";
import { hasNozzles } from "../flowsheet/geometry.js";

export const FORMAT = 2;
export const COPYRIGHT = "© 2026 Nour Mustafa. All rights reserved. LoopLab — Process Control Training & Simulation.";
export const SNAP = 10, snapG = v => Math.round(v / SNAP) * SNAP;

/** Full serialisation (config + runtime state), without cached route geometry. */
export const ser = f => JSON.stringify(f, (k, v) => k === "_p" ? undefined : v);
/** Topology + parameters only (no runtime state, clock or events): used for undo. */
export const serT = f => JSON.stringify(f, function (k, v) { if (k === "_p" || k === "s") return undefined; if (this === f && (k === "t" || k === "ev")) return undefined; return v });
/** Export file content (v2 envelope). */
export const exportText = f => JSON.stringify({ format: FORMAT, app: "LoopLab", copyright: COPYRIGHT, ...JSON.parse(ser(f)) });

/** Allowed ranges for numeric inputs (engineering units). */
export const LIM = {area:[0.05,100],height:[0.1,50],C:[1,1e4],Gmax:[0.001,5000],Qmax:[0,1e5],UA:[0.1,1000],ti:[0,5000],kc:[0.01,100],td:[0,500],eff:[0,1],pH:[0,14],F:[0,1000],P:[0,100],T:[-50,600],set:[0.1,100],head:[0,100],Fr:[0.1,1000],Fpd:[0,1000],x:[0,1],op:[0,100],open:[0,100],q:[0,100],cp:[0.5,10],mawp:[0.1,200],spd:[0,100],k:[-100,100],R:[-100,100],lag:[0,1000],lead:[0,1000],foul:[0,100],ka:[-10,10],kb:[-10,10],b0:[-100,200],b:[-100,100],rlo:[-100,100],rhi:[-100,100],L0:[0,100],T0:[-50,350],P0:[0,100],Tcw:[-20,100],G:[0.01,5000],lim:[-1e6,1e6],stroke:[0.1,600],ramp:[0.1,600],vol:[1,1e5],noise:[0,10],dead:[0,300],damp:[0,300],adb:[0,20],adl:[0,300],aof:[0,300],prh:[1,3],prhh:[1,3],ton:[0,3600],toff:[0,3600],w:[40,4000],h:[-1e6,1e6],size:[8,60],rot:[-360,360],str:[0,200],Pg:[0,20],Vj:[5,1e4],tmix:[1,600],Ffull:[0.001,1000],Tsp:[0,600],Pburn:[0,20],Twb:[-10,40],Tdb:[-20,50],fan:[0,100],nat:[0,100],c:[0.2,5],n:[0.2,1],drift:[0,1],L:[0.1,500],d:[0.005,1],nt:[1,2000],U:[0.01,5],Vs:[0.1,1e5],Fcmax:[0,100],cw:[0,100],A:[-100,100],per:[0.2,3600],t0:[0,1e5],up:[0,100],dn:[0,100],db:[0,1e6],len:[0.2,50],hc:[0.05,20],Pb:[-0.5,10],N:[2,40],nf:[1,40],ct:[1,40],D:[0.1,6],hw:[0.01,0.3],ts:[0.2,1.5],E:[0.05,1],Pt:[-0.7,1.4],dp:[0,0.05],Qcmax:[0,1e5],sub:[0,30],Rmax:[0,1000],Vd:[5,1e5],hs:[0.2,10],D0:[0,100],qr:[0,100],rr:[0,100],qc:[0,100]};
/** Clamp a numeric input to its limits; transmitter range ends may not cross. Non-finite → null. */
export function limit(u, k, v) {
 if (typeof v !== "number") return v; if (!isFinite(v)) return null; const L = LIM[k]; if (L) v = clamp(v, L[0], L[1]);
 if (u.type === "tx" && (k === "hi" || k === "lo")) { const o = k === "hi" ? u.p.lo : u.p.hi, gap = 1e-3 * Math.max(1, Math.abs(o)); v = k === "hi" ? Math.max(v, o + gap) : Math.min(v, o - gap) } return v
}

/** Build a clean sheet from untrusted JSON. opts.scnIds: known example ids (keeps the link to an example).
    Returns {f, drop} (number of dropped items); throws on input that is not a sheet at all. */
/* a user reaction from a file: only its known fields, as numbers and short texts; userReaction() then decides whether it can run */
function cleanRxd(d) {
 if (!d || typeof d !== "object") return null; const num = v => typeof v === "number" && Number.isFinite(v) ? v : NaN;
 const obj = o => { const r = {}; if (o && typeof o === "object") for (const k of Object.keys(o).slice(0, 8)) if (isSp(k)) r[k] = num(o[k]); return r };
 return { n: String(d.n || "").slice(0, 40), nu: obj(d.nu), ord: obj(d.ord), k0: num(d.k0), Ea: num(d.Ea), dH: d.dH === null || d.dH === undefined ? null : num(d.dH), T: Array.isArray(d.T) ? [num(d.T[0]), num(d.T[1])] : [], src: String(d.src || "").slice(0, 200) }
}
/** A sketch (ui/ink.js): at most 500 strokes of at most 2000 points, finite coordinates, a known colour, a width from 1 to 12. */
const INK_C = ["ink", "blue", "red", "amber"];
export function cleanInk(L) {
 if (!Array.isArray(L)) return [];
 const out = []; for (const s of L.slice(-500)) {
  if (!s || !Array.isArray(s.p)) continue; const p = [];
  for (const v of s.p.slice(0, 4000)) { if (typeof v !== "number" || !isFinite(v)) { p.length = 0; break } p.push(Math.round(clamp(v, -50000, 50000) * 2) / 2) }
  if (p.length < 4 || p.length % 2) continue;
  out.push({ c: INK_C.includes(s.c) ? s.c : "ink", w: isFinite(+s.w) ? clamp(Math.round(+s.w), 1, 12) : 2, p })
 } return out
}
export function sanitize(raw, opts = {}) {
 if (!raw || !Array.isArray(raw.units) || !Array.isArray(raw.streams)) throw new Error("Not a LoopLab sheet");
 let drop = 0; const f = newSheet(String(raw.name || "Imported").slice(0, 60)); const ids = new Set();
 if (raw.model && typeof raw.model === "object") f.model = modelOf(raw);   // absent → LoopLab 1.0 physics
 // a file saved in the middle of an experiment holds values that events had changed: take the designed ones
 const orig = raw.s && raw.s.orig && typeof raw.s.orig === "object" ? raw.s.orig : {};
 for (const r of raw.units) {
  if (r && r.p) for (const k in orig) { const i = k.indexOf("|"); if (k.slice(0, i) === r.id) { r.p = { ...r.p }; if (orig[k] === null) delete r.p[k.slice(i + 1)]; else r.p[k.slice(i + 1)] = orig[k] } }
  if (!r || !TYPES[r.type] || !/^u\d+$/.test(r.id) || ids.has(r.id) || !isFinite(+r.x) || !isFinite(+r.y)) { drop++; continue }
  const D = TYPES[r.type].p, p = {}; for (const k in D) { const dv = D[k], rv = r.p ? r.p[k] : undefined; p[k] = rv === undefined ? dv : typeof dv === "number" ? (isFinite(+rv) ? limit({ type: r.type, p: { ...D, ...r.p } }, k, +rv) : dv) : typeof dv === "boolean" ? !!rv : dv === null ? (rv === null || rv === "" ? null : isFinite(+rv) ? +rv : null) : String(rv).slice(0, k === "txt" ? 600 : 40) }
  if ("ctl" in D && p.ctl !== "T") p.ctl = "q";
  for (const k of ["st", "style", "pre", "ico", "fn", "dir", "ch", "fail", "tg", "chem", "mat", "dest", "role", "duty"]) if (r.p && typeof r.p[k] === "string") p[k] = r.p[k].slice(0, 40);
  for (const k of ["heater", "sw", "ind", "trk", "byp", "latch", "on", "cm", "nosp"]) if (r.p && typeof r.p[k] === "boolean") p[k] = r.p[k];
  for (const k of ["hh", "h", "l", "ll", "lim", "Fpd", "spd", "cp"]) if (r.p && r.p[k] !== undefined && !(k in D)) p[k] = r.p[k] === null ? null : isFinite(+r.p[k]) ? +r.p[k] : null;
  for (const k of ["F", "P", "T"]) { const v = r.p && r.p["d" + k]; if ((r.type === "feed" || (r.type === "product" && k === "P")) && typeof v === "number" && isFinite(v)) p["d" + k] = limit({ type: r.type, p }, k, v) }   // design values (materials.js)
  for (const k of ["stroke", "ramp", "vol"]) { const v = r.p && r.p[k]; if (typeof v === "number" && isFinite(v)) p[k] = limit({ type: r.type, p }, k, v) }   // dynamic model (models.js)
  if (r.type === "tx" && r.p && ["drum", "top", "ctl", "bot"].includes(r.p.at)) p.at = r.p.at;
 if (r.type === "tank" && !["v", "h", "s", "c"].includes(p.shape)) p.shape = "v";   // core/vessel-shape.js   // where on a column it measures
 if (r.type === "tx") for (const k of ["noise", "dead", "damp"]) { const v = r.p && r.p[k]; if (typeof v === "number" && isFinite(v)) p[k] = limit({ type: r.type, p }, k, v) }   // real measurements (models.js)
  if (r.type === "tx" && r.p) {   // alarm settings (safety/alarm-system.js); sup is checked below, when all units are known
   for (const k of ["adb", "adl", "aof", "prh", "prhh"]) { const v = r.p[k]; if (typeof v === "number" && isFinite(v)) p[k] = limit({ type: r.type, p }, k, k[0] === "p" ? Math.round(v) : v) }
   if (r.p.aos === true) p.aos = true; if (typeof r.p.act === "string" && r.p.act.trim()) p.act = r.p.act.slice(0, 200); if (typeof r.p.sup === "string" && r.p.sup) p.sup = r.p.sup.slice(0, 12)
  }
  if (r.type === "feed" && r.p) { const c = compStr(parseComp(r.p.comp)); if (cut(r.p.comp, c)) drop++; if (c) { p.comp = c; if (typeof r.p.str === "number" && isFinite(r.p.str)) p.str = limit({ type: r.type, p }, "str", r.p.str) } }   // dissolved substances (substances.js)
 if (r.type === "tank" && r.p) { const c = compStr(parseComp(r.p.comp0)); if (cut(r.p.comp0, c)) drop++; if (c) p.comp0 = c }   // contents at start
  if ((r.type === "cstr" || r.type === "pfr") && p.rx === "user") { const d = cleanRxd(r.p && r.p.rxd); if (d && userReaction(d).R) p.rxd = d; else { p.rx = ""; drop++ } }   // a reaction of the user's own, checked again
  else if (r.type === "cstr" && p.rx && !Object.hasOwn(REACTIONS, p.rx)) { p.rx = ""; drop++ }
  ids.add(r.id); const nu = { id: r.id, type: r.type, x: Math.round(+r.x), y: Math.round(+r.y), flip: !!r.flip, tag: String(r.tag || r.type).slice(0, 24), p, s: {} }; f.units.push(nu);
  if (isFinite(+r.sc) && +r.sc !== 1) nu.sc = clamp(+r.sc, 0.5, 2);   // symbol size, drawing only
  if (r.np && typeof r.np === "object" && hasNozzles(nu)) { const np = {}, [x0, y0, x1, y1] = TYPES[r.type].box; for (const q of TYPES[r.type].ports) { const v = r.np[q[0]]; if (q[3] === "p" && Array.isArray(v) && isFinite(+v[0]) && isFinite(+v[1])) np[q[0]] = [clamp(+v[0], x0, x1), clamp(+v[1], y0, y1)] } if (Object.keys(np).length) nu.np = np }
 }
 const pOK = (id, n, k) => { const u = f.units.find(x => x.id === id); return u && TYPES[u.type].ports.some(q => q[0] === n && q[3] === k) }; const sids = new Set();
 for (const r of raw.streams) { if (!r || !/^s\d+$/.test(r.id) || !Array.isArray(r.a) || !Array.isArray(r.b) || !pOK(r.a[0], r.a[1], "p") || !pOK(r.b[0], r.b[1], "p")) { drop++; continue } sids.add(r.id); f.streams.push({ id: r.id, a: [r.a[0], r.a[1]], b: [r.b[0], r.b[1]], ...(typeof r.vol === "number" && isFinite(r.vol) ? { vol: clamp(r.vol, 0.5, 1e5) } : {}), s: { F: 0, T: 20, c: 0, x: 0, P: PATM } }) }
 for (const r of raw.signals || []) { if (!r || !/^g\d+$/.test(r.id) || !Array.isArray(r.a) || !Array.isArray(r.b) || !pOK(r.a[0], r.a[1], "s") || !pOK(r.b[0], r.b[1], "s")) { drop++; continue } f.signals.push({ id: r.id, a: [r.a[0], r.a[1]], b: [r.b[0], r.b[1]] }) }
 f.units.forEach(u => { if (u.type === "tx" && u.p.tg && !ids.has(u.p.tg) && !sids.has(u.p.tg)) u.p.tg = null; if (u.p.sup !== undefined && !f.units.some(m => m.id === u.p.sup && (m.type === "pump" || m.type === "comp"))) delete u.p.sup; initState(u, true) });
 const all = [...f.units, ...f.streams, ...f.signals].map(o => +o.id.slice(1)); f.n = (all.length ? Math.max(...all) : 0) + 1;
 const ev = cleanRules(raw.events); if (ev.length) f.events = ev;
 if (typeof raw.brief === "string" && raw.brief.trim()) f.brief = raw.brief.slice(0, 4000); if (raw.view === "draw") f.view = "draw"; const ink = cleanInk(raw.ink); if (ink.length) f.ink = ink; if (raw.start === "initial") f.start = "initial";
 f.trend = (raw.trend || []).filter(id => ids.has(id)); if ((opts.scnIds || []).includes(raw.scn)) f.scn = raw.scn; return { f, drop }
}
