/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Compiles a sheet into solver structures:
   - segments: a run from a node (feed/tank/drum/junction) through inline equipment to the next node, or to a sink port
     of inline equipment (the fuel inlet of a furnace), where it ends
   - io: segments entering/leaving each node
   - order: signal blocks in topological order (cycles appended, flagged)
   Also the signal-wiring helpers used by every block. */
import { VARS, KINDS } from "./constants.js";
import { TYPES } from "./types.js";
import { modelOf } from "./models.js";
import { reactionOf, speciesOf, instantFrom } from "./reactions.js";
import { parseComp } from "./substances.js";

/** Substances on a sheet, in a fixed order: what its sources contain and what its reactors can make. Empty without chemistry. */
export function speciesIn(fs) { const s = new Set(); for (const u of fs.units) { if (u.type === "feed" && u.p.comp) for (const k in parseComp(u.p.comp)) s.add(k); if ((u.type === "tank" || u.type === "column") && u.p.comp0) for (const k in parseComp(u.p.comp0)) s.add(k); const R = reactionOf(u); if (R) speciesOf(R).forEach(k => s.add(k)) } for (const k of instantFrom(s)) s.add(k); return [...s].sort() }

/* sources that stop with the utility Cooling water; only on sheets with a reactor, so that sheets from before it behave as they did */
const waterSources = fs => new Set(fs.units.some(u => u.type === "cstr") ? fs.units.filter(u => u.type === "feed" && (u.p.chem ? u.p.chem === "coolw" : u.p.ico === "CW")).map(u => u.id) : []);

export function compile(fs) {
 const U = {}, S = {}; fs.units.forEach(u => U[u.id] = u); fs.streams.forEach(s => S[s.id] = s);
 const outS = {}, inS = {}; fs.streams.forEach(s => { outS[s.a[0] + ":" + s.a[1]] = s; inS[s.b[0] + ":" + s.b[1]] = s });
 const sigIn = {}, sigOut = {}; fs.signals.forEach(g => { sigIn[g.b[0] + ":" + g.b[1]] = g; (sigOut[g.a[0] + ":" + g.a[1]] || (sigOut[g.a[0] + ":" + g.a[1]] = [])).push(g) });
 const model = modelOf(fs), segs = [], io = {}; fs.units.forEach(u => io[u.id] = { ins: [], outs: [] });
 for (const u of fs.units) {
  const T = TYPES[u.type]; if (T.inline || T.sig || T.draw) continue;
  for (const p of T.ports) {
   if (p[3] !== "p" || p[4] !== "out" || (T.pair && Object.values(T.pair).includes(p[0]))) continue; let s = outS[u.id + ":" + p[0]]; if (!s) continue;
   const g = { a: { u, port: p[0] }, items: [], b: null, F: 0, G: 0, H: 0, hyd: model.hyd, out: { T: 20, c: 0, x: 0, cp: 4.18 } }; let guard = 0;
   while (s && guard++ < 60) {
    g.items.push({ st: s }); const t = U[s.b[0]]; if (!t) break;
    const jk = !TYPES[t.type].inline && TYPES[t.type].pair && TYPES[t.type].pair[s.b[1]];   // through the jacket of a reactor
    if (jk) { g.items.push({ el: t, side: "j" }); s = outS[t.id + ":" + jk]; if (!s) break }
    else if ((TYPES[t.type].sinks || []).includes(s.b[1])) { g.b = { u: t, port: s.b[1] }; break }   // fuel to a burner: used up there
    else if (TYPES[t.type].inline) { const ip = s.b[1], pr = TYPES[t.type].pair, op = pr ? pr[ip] : "out"; g.items.push({ el: t, side: ip === "sin" ? "s" : "t" }); s = op && outS[t.id + ":" + op]; if (!s) break }
    else { if (!TYPES[t.type].draw) g.b = { u: t, port: s.b[1] }; break }   // a drawing object is a dead end
   }
   segs.push(g); io[u.id].outs.push(g); if (g.b) io[g.b.u.id].ins.push(g)
  }
 }
 const juncs = fs.units.filter(u => TYPES[u.type].node === "junc");
 // topological order of signal blocks
 const sigU = fs.units.filter(u => TYPES[u.type].sig), deg = {}, adj = {}; sigU.forEach(u => { deg[u.id] = 0; adj[u.id] = [] });
 for (const g of fs.signals) { if (deg[g.b[0]] !== undefined && adj[g.a[0]]) { adj[g.a[0]].push(g.b[0]); deg[g.b[0]]++ } }
 const q = sigU.filter(u => !deg[u.id]), order = []; while (q.length) { const u = q.shift(); order.push(u); for (const v of adj[u.id]) { if (--deg[v] === 0) q.push(U[v]) } }
 const cyclic = order.length < sigU.length; if (cyclic) sigU.forEach(u => { if (!order.includes(u)) order.push(u) });
 return { U, S, outS, inS, sigIn, sigOut, segs, io, juncs, order, cyclic, model, sp: speciesIn(fs), cws: waterSources(fs) }
}

/** Value arriving at input `port` of unit u (from the source block's last output), or undefined. */
export function sig(cmp, u, port) { const g = cmp.sigIn[u.id + ":" + port]; if (!g) return undefined; const src = cmp.U[g.a[0]]; if (!src || !src.s.out) return undefined; return src.s.out[g.a[1]] }
export function srcOf(cmp, u, port) { const g = cmp.sigIn[u.id + ":" + port]; return g ? cmp.U[g.a[0]] : null }
/** Engineering range and unit behind a signal (follows diff/ratio/sum/gain back to a transmitter). */
export function info(cmp, u, depth) {
 depth = (depth || 0) + 1; if (!u || depth > 6) return { lo: 0, hi: 100, u: "%", l: "X", d: 1 };
 if (u.type === "tx") { const V = VARS[u.p.v] || VARS.F; return { lo: u.p.lo, hi: u.p.hi, u: V.u, l: KINDS[u.p.k].l, d: V.d } }
 if (u.type === "diff") { const a = info(cmp, srcOf(cmp, u, "a"), depth); return { lo: 0, hi: a.hi - a.lo, u: a.u, l: a.l + "D", d: a.d } }
 if (u.type === "ratio") return info(cmp, srcOf(cmp, u, "in"), depth);
 if (u.type === "sum") return info(cmp, srcOf(cmp, u, "a"), depth);
 if (u.type === "gain" || u.type === "dead" || u.type === "rlim") return info(cmp, srcOf(cmp, u, "in"), depth);
 return { lo: 0, hi: 100, u: "%", l: "X", d: 1 }
}
export const toPct = (i, v) => (v - i.lo) / (i.hi - i.lo) * 100, fromPct = (i, p) => i.lo + p / 100 * (i.hi - i.lo);
