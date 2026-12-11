/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab â€” Process Control Training & Simulation. */
/* Distillation column (type "column"): trays, a reboiler at the bottom and a total condenser with a reflux drum at the top.
   Stages, top down: 0 the reflux drum, 1â€¦N the trays, N + 1 the sump with the reboiler. The feed enters tray nf.

   Each stage holds liquid: moles of water and of every substance on the sheet, and a temperature. Vapour holds nothing:
   in each step it is worked out from the bottom up, so the vapour that leaves a stage reaches the one above in the same
   step. Liquid leaves a tray over its weir (Francis formula, Q = 1.84Â·lwÂ·how^1.5 mÂ³/s; how = height of the clear liquid
   above the weir). The weir is 73 % of the column diameter long and the trays have 80 % of the column area active. A full
   sump, or a tray whose clear liquid reaches the tray spacing ts, takes no more liquid from above: it backs up (s.back).
   Model description and sources: docs/COLUMN_MODEL.md.

   Energy balance of a stage: liquid, vapour and feed coming in, the reboiler duty in the sump. All vapour coming in first
   condenses into the liquid. If the stage then lies above its bubble point at its pressure, the surplus heat boils off
   vapour at the bubble point. Below the bubble point the vapour stays condensed: a cold column warms up tray by tray
   from the bottom, as a real one does at start-up. Heat of vaporisation and heat capacities: physics/vle.js. The sensible
   heat of vapour is neglected (vapour is taken at the temperature of the stage it reaches).

   Separation: vapour leaving a tray follows the Murphree efficiency E (default 0.7): y = y_in + EÂ·(y* âˆ’ y_in), with y* in
   equilibrium with the tray liquid (modified Raoult law, UNIFAC, physics/vle.js). The sump is an equilibrium stage.
   Water, ethanol and methanol evaporate; every other substance stays in the liquid and leaves with the bottoms.

   Pressure: the top pressure is set (barg); each tray adds dp. The condenser condenses what its cooling (signal qc,
   % of the condenser size) can take; the rest goes to the vent and is counted. The condensate is cooled by "sub" K below
   its bubble point. Reflux is a flow (signal rr, % of the largest reflux), drawn from the drum. Distillate and bottoms leave
   through the outlets, by the head of the drum and the sump, as from a tank.

   Not modelled: entrainment and weeping (the vapour load is reported as an F-factor, and a load above 2.5 Pa^0.5 is
   flagged as a flooding risk), pressure that builds up when the condenser cannot cope, reactions on the trays, foaming.
   Volumes use 1 kg/L like every stream in LoopLab, so liquid rich in alcohol takes about a fifth less room than in reality. */
import { PATM, cOf, clamp } from "../core/constants.js";
import { SUBSTANCES, parseComp } from "../core/substances.js";
import { toMix, fromMix } from "../core/models.js";
import { pHOfComp } from "../core/acidbase.js";
import { VOLATILE, MW, bubble, cpL, hvap } from "../physics/vle.js";
import { teq } from "../physics/water.js";

export const type = "column";

const RG = 8.314, K0 = 273.15;
const molar = k => k === "h2o" ? MW.h2o : SUBSTANCES[k] ? SUBSTANCES[k].M : 18.015;
const geo = p => { const D = clamp(p.D, 0.1, 6), A = Math.PI * D * D / 4; return { A, Aa: 0.8 * A, lw: 0.73 * D, hw: clamp(p.hw, 0.01, 0.3) } };
/** Pressures, bar(a): top, and stage j. */
const pTop = p => clamp(PATM + (p.Pt ?? 0), 0.3, 2.5);
const pAt = (p, j) => pTop(p) + Math.max(0, p.dp ?? 0) * j;
const vol = (n, M) => { let m = 0; for (let i = 0; i < n.length; i++) m += n[i] * M[i]; return m / 1000 };     // L (1 kg/L)
const sumpMax = p => geo(p).A * clamp(p.hs, 0.2, 10) * 1000, drumMax = p => clamp(p.Vd, 5, 1e5);

/* moles per litre of liquid of concentration cq (mol/L of solutes), water by difference at 1 kg/L */
function molesOf(cq, comps, M) { const n = new Float64Array(comps.length); let ms = 0; for (let i = 1; i < comps.length; i++) { const c = cq && cq[comps[i]] || 0; n[i] = c; ms += c * M[i] } n[0] = Math.max(0, (1000 - ms) / MW.h2o); return n }

/** Contents at the start of a run: trays filled to the weir, sump and drum at their start levels, all with the start
    composition (comp0, else water) at T0. */
export function init(u, s, force) {
 if (!(force || s.st === undefined)) return; const p = u.p, N = Math.round(clamp(p.N, 2, 40)), g = geo(p), c0 = parseComp(p.comp0 || "");
 const comps = ["h2o", ...Object.keys(c0)], M = comps.map(molar), per = molesOf(c0, comps, M), T = (p.T0 ?? 20) + K0;
 const L = j => j === 0 ? drumMax(p) * clamp(p.D0 ?? 30, 0, 100) / 100 : j === N + 1 ? sumpMax(p) * clamp(p.L0 ?? 50, 0, 100) / 100 : g.Aa * g.hw * 1000;
 s.comps = comps; s.st = []; for (let j = 0; j <= N + 1; j++) s.st.push({ n: per.map(v => v * L(j)), T, m: 0, x: 0 });
 s.T = T - K0; s.LD = clamp(p.D0 ?? 30, 0, 100); s.LB = clamp(p.L0 ?? 50, 0, 100); s.vent = 0; s.spill = 0; s.Qr = 0; s.Qc = 0; s.Vb = 0; s.R = 0; s.Fs = 0; s.flood = false; s.dry = false
}
export function reset(u, s) { s.vent = 0; s.spill = 0 }

export function actuate(u, c) {
 const v = k => { const x = c.sig(u, k); return clamp(x === undefined ? u.p[k] : x, 0, 100) };
 u.s.qr = v("qr"); u.s.rr = v("rr"); u.s.qc = c.noCw ? 0 : v("qc")
}

/* head of liquid, bar: sump over the column area, drum as a horizontal vessel 1 m high */
const headB = u => 0.0981 * vol(u.s.st[u.s.st.length - 1].n, Mof(u)) / (geo(u.p).A * 1000);
const headD = u => 0.0981 * Math.min(1, vol(u.s.st[0].n, Mof(u)) / drumMax(u.p));
const Mof = u => u.s.comps.map(molar);
/** Pressure at an outlet, bar(a). */
export const pOut = (u, g) => !u.s.st ? PATM : g.a.port === "dist" ? pTop(u.p) + headD(u) : pAt(u.p, u.s.st.length - 1) + headB(u);
/** Pressure at the feed nozzle, bar(a). */
export const pIn = u => pAt(u.p, clamp(Math.round(u.p.nf), 1, Math.round(clamp(u.p.N, 2, 40))));
/** Liquid that an outlet can give in a step, L. */
export const avail = (u, port) => !u.s.st ? 0 : vol(u.s.st[port === "dist" ? 0 : u.s.st.length - 1].n, Mof(u));

/** What leaves through an outlet: temperature, pH variable, tracer, heat capacity (kJ/(kgÂ·K)) and concentrations. */
export const outlet = (u, port, pm) => outletOf(u, port === "dist" ? 0 : u.s.st.length - 1, pm);
function outletOf(u, j, pm) {
 const s = u.s, z = s.st[j], M = Mof(u), V = vol(z.n, M), T = z.T - K0, cq = {};
 let C = 0, m = 0; for (let i = 0; i < z.n.length; i++) { C += z.n[i] * cpL(s.comps[i], z.T); m += z.n[i] * M[i] }
 for (let i = 1; i < z.n.length; i++) cq[s.comps[i]] = V > 1e-9 ? z.n[i] / V : 0;
 let c; if (pm === "eq") { const p = pHOfComp(cq, T); c = p === undefined ? 0 : cOf(p) } else c = fromMix(pm, V > 1e-9 ? z.m / V : 0, cq, T);
 return { T, c, x: V > 1e-9 ? z.x / V : 0, cp: m > 0 ? C / m : 4.18, cq }
}

/* the composition list follows the substances on the sheet; amounts of substances no longer there are dropped */
function remap(s, sp) {
 const comps = ["h2o", ...sp.filter(k => k !== "h2o")]; if (comps.join() === s.comps.join()) return;
 for (const z of s.st) { const n = new Float64Array(comps.length); comps.forEach((k, i) => { const o = s.comps.indexOf(k); if (o >= 0) n[i] = z.n[o] }); z.n = n }
 s.comps = comps
}

export function integrate(u, io, dt, pm, sp) {
 const p = u.p, s = u.s; if (!s.st) init(u, s, true); remap(s, sp);
 const st = s.st, NS = st.length, N = NS - 2, comps = s.comps, K = comps.length, M = comps.map(molar), g = geo(p);
 const vi = VOLATILE.map(c => comps.indexOf(c)), nf = clamp(Math.round(p.nf), 1, N), E = clamp(p.E ?? 0.7, 0.05, 1);
 const Rmax = Math.max(0, p.Rmax), Qmax = Math.max(0, p.Qmax) * 1000, Qcap = Math.max(0, p.Qcmax) * 1000, sub = clamp(p.sub ?? 0, 0, 30);
 // feed: moles per second and heat (relative to the stage temperature, added below), the pH variable and the tracer
 const fn = new Float64Array(K), feeds = []; let fm = 0, fx = 0;
 for (const gi of io.ins) { const F = gi.F; if (!(F > 0)) continue; const o = gi.out, per = molesOf(o.cq, comps, M); for (let i = 0; i < K; i++) fn[i] += F * per[i]; feeds.push({ F, cp: o.cp || 4.18, T: teq(o) + K0 }); fm += F * toMix(pm, o.c, o.cq, o.T); fx += F * (o.x || 0) }
 let Fd = 0, Fb = 0; for (const go of io.outs) { if (go.a.port === "dist") Fd += go.F; else Fb += go.F }
 const nsub = clamp(Math.ceil(dt / 0.05), 1, 50), h = dt / nsub;
 let Qr = 0, Qc = 0, Vb = 0, Rf = 0, vent = 0, Vtop = 0, Ttop = 0, Mvtop = 0; s.dry = false;
 const ts = clamp(p.ts ?? 0.6, 0.2, 1.5), full = new Array(NS).fill(false); let back = false;
 const x3 = new Float64Array(3), lout = st.map(() => new Float64Array(K)), lq = new Float64Array(NS);
 for (let k = 0; k < nsub; k++) {
  // liquid leaving each stage over the substep (from the state at its start). A full sump, or a tray whose clear liquid
  // reaches the tray above (spacing ts), takes nothing more from above
  for (let j = 1; j < NS; j++) { const V = vol(st[j].n, M); full[j] = j === NS - 1 ? V >= sumpMax(p) : V / 1000 / g.Aa >= ts }
  if (full.some(Boolean)) back = true;
  for (let j = 0; j < NS; j++) {
   const z = st[j], V = vol(z.n, M); let q;
   if (j === 0) q = Fd + Math.max(0, Math.min(Rmax * s.rr / 100, V / h - Fd));      // distillate first (the flow solver keeps it within the drum), reflux from what is left
   else if (j === NS - 1) q = Fb;                                                       // within the sump: flow solver
   else if (full[j + 1]) q = 0;                                                         // the stage below is full: liquid backs up
   else { const how = Math.max(0, V / 1000 / g.Aa - g.hw); q = Math.min(1.84 * g.lw * Math.pow(how, 1.5) * 1000, 0.5 * V / h) }
   lq[j] = q; const f = V > 1e-12 ? q / V : 0; for (let i = 0; i < K; i++) lout[j][i] = z.n[i] * f
  }
  const rF = lq[0] > 0 ? (lq[0] - Fd) / lq[0] : 0; Rf = lq[0] - Fd;                   // reflux share of what leaves the drum
  const pm0 = st.map(z => { const V = vol(z.n, M); return V > 1e-12 ? [z.m / V, z.x / V] : [0, 0] }), T0 = st.map(z => z.T);
  // bottom up: sump, trays; vapour from each stage reaches the next one up
  let vin = new Float64Array(3), Tv = 0;
  for (let j = NS - 1; j >= 1; j--) {
   const z = st[j], up = j === 1 ? 0 : j - 1, Lin = lout[up], Tin = T0[up], c = up === 0 ? rF : 1;
   let heat = 0; const n = z.n;
   for (let i = 0; i < K; i++) { const a = c * Lin[i]; n[i] += h * (a - lout[j][i]); heat += a * cpL(comps[i], z.T) * (Tin - z.T) }
   const Lv = up === 0 ? lq[0] * rF : lq[up]; z.m += h * (Lv * pm0[up][0] - lq[j] * pm0[j][0]); z.x += h * (Lv * pm0[up][1] - lq[j] * pm0[j][1]);
   for (let i = 0; i < 3; i++) if (vin[i] > 0) { n[vi[i]] += h * vin[i]; heat += vin[i] * hvap(VOLATILE[i], z.T) }
   if (j === nf) { for (let i = 0; i < K; i++) n[i] += h * fn[i]; for (const f of feeds) heat += f.F * f.cp * 1000 * (f.T - z.T); z.m += h * fm; z.x += h * fx }
   const Vz = vol(n, M);
   if (j === NS - 1) { const q = s.qr / 100 * Qmax; if (Vz > 0.02 * sumpMax(p) && q > 0) { heat += q; Qr = q } else { s.dry = q > 0; Qr = 0 } }
   let C = 0, nv = 0; for (let i = 0; i < K; i++) { if (n[i] < 0) n[i] = 0; C += n[i] * cpL(comps[i], z.T); if (!vi.includes(i)) nv += n[i] }
   for (let i = 0; i < 3; i++) x3[i] = vi[i] >= 0 ? n[vi[i]] : 0;
   const Tn = C > 0 ? z.T + heat * h / C : z.T, b = C > 0 ? bubble(x3, nv, pAt(p, j), z.Tb ?? Tn) : null; if (b) z.Tb = b.T;
   const out = new Float64Array(3);
   if (b && Tn > b.T) {
    let sx = nv; for (const v of x3) sx += v; let sy = 0; const y = new Float64Array(3), ys = vin[0] + vin[1] + vin[2];
    for (let i = 0; i < 3; i++) { const ye = b.K[i] * x3[i] / sx; y[i] = j < NS - 1 && ys > 0 ? vin[i] / ys + E * (ye - vin[i] / ys) : ye; if (y[i] < 0) y[i] = 0; sy += y[i] }
    let lam = 0; for (let i = 0; i < 3; i++) { y[i] /= sy; lam += y[i] * hvap(VOLATILE[i], b.T) }
    let V = C * (Tn - b.T) / (h * lam);                                                                  // mol/s boiled off
    for (let i = 0; i < 3; i++) if (y[i] > 0) V = Math.min(V, 0.9 * x3[i] / (h * y[i]));
    for (let i = 0; i < 3; i++) { out[i] = V * y[i]; if (vi[i] >= 0) n[vi[i]] -= h * out[i] }
    z.T = b.T + Math.max(0, C * (Tn - b.T) - V * h * lam) / C; if (j === NS - 1) Vb = V
   } else z.T = Tn;
   if (j === NS - 1 && !(b && Tn > b.T)) Vb = 0;
   vin = out; Tv = z.T
  }
  // condenser and drum
  const d = st[0], vt = vin[0] + vin[1] + vin[2]; Vtop = vt; Ttop = Tv;
  let Mv = 0; for (let i = 0; i < 3; i++) Mv += vt > 0 ? vin[i] / vt * MW[VOLATILE[i]] : 0; Mvtop = Mv;
  for (let i = 0; i < K; i++) d.n[i] -= h * lout[0][i];
  const dm = lq[0] * pm0[0][0], dx = lq[0] * pm0[0][1]; d.m -= h * dm; d.x -= h * dx;
  if (vt > 0) {
   const bt = bubble(vin, 0, pTop(p), d.Tb ?? Tv); d.Tb = bt ? bt.T : Tv; const Td = Math.min(Tv, d.Tb - sub);
   let need = 0; for (let i = 0; i < 3; i++) need += vin[i] * (hvap(VOLATILE[i], Tv) + cpL(VOLATILE[i], Tv) * (Tv - Td));
   const cap = Qcap * s.qc / 100, fr = need > 0 ? Math.min(1, cap / need) : 1; Qc = fr * need;
   let C = 0; for (let i = 0; i < K; i++) { if (d.n[i] < 0) d.n[i] = 0; C += d.n[i] * cpL(comps[i], d.T) }
   let Cin = 0; for (let i = 0; i < 3; i++) if (vi[i] >= 0) { const a = fr * vin[i] * h; d.n[vi[i]] += a; Cin += a * cpL(VOLATILE[i], Td) }
   d.T = C + Cin > 0 ? (C * d.T + Cin * Td) / (C + Cin) : Td; vent += (1 - fr) * vt * h
  } else { Qc = 0; for (let i = 0; i < K; i++) if (d.n[i] < 0) d.n[i] = 0 }
  const Vd = vol(d.n, M), Vm = drumMax(p); if (Vd > Vm) { const f = Vm / Vd; for (let i = 0; i < K; i++) d.n[i] *= f; d.m *= f; d.x *= f; s.spill += Vd - Vm }
 }
 // what the operator and the transmitters see
 const sb = st[NS - 1]; s.Qr = Qr / 1000; s.Qc = Qc / 1000; s.Vb = Vb; s.R = Rf; s.vent += vent; s.venting = vent > 1e-9;
 s.T = sb.T - K0; s.LB = vol(sb.n, M) / sumpMax(p) * 100; s.LD = vol(st[0].n, M) / drumMax(p) * 100;
 const P = pTop(p), u1 = Vtop * RG * Ttop / (P * 1e5) / (0.9 * g.A), rho = P * 1e5 * Mvtop / 1000 / (RG * Math.max(1, Ttop)); s.Fs = Vtop > 0 ? u1 * Math.sqrt(rho) : 0; s.flood = s.Fs > 2.5; s.back = back
}

/* stage of a measuring point: "drum", "top" (tray 1), "ctl" (tray ct), "bot" (sump, the default) */
const stageOf = (u, at) => { const NS = u.s.st.length; return at === "drum" ? 0 : at === "top" ? 1 : at === "ctl" ? clamp(Math.round(u.p.ct ?? 1), 1, NS - 2) : NS - 1 };
/** A value measured at a point of the column, or undefined. k: "L" level % (drum or sump), "T" Â°C, "P" barg, "pH",
    "x" tracer %, "y:<substance>" mole % in the liquid (water and every substance counted), "c:<substance>" mol/L.
    at: "drum", "top", "ctl", "bot". pm: the pH model. */
export function read(u, k, at, pm) {
 const s = u.s; if (!s.st) return undefined; const j = stageOf(u, at), z = s.st[j];
 if (k === "L") return j === 0 ? s.LD : s.LB;
 if (k === "T") return z.T - K0;
 if (k === "P") return pAt(u.p, j) - PATM;
 if (k === "pH" || k === "x" || k.startsWith("c:")) { const o = outletOf(u, j, pm); return k === "x" ? o.x * 100 : k === "pH" ? 7 + 2 * Math.asinh(o.c / 0.5) : o.cq[k.slice(2)] || 0 }
 if (k.startsWith("y:")) { const i = s.comps.indexOf(k.slice(2)); let t = 0; for (const v of z.n) t += v; return i >= 0 && t > 0 ? z.n[i] / t * 100 : 0 }
 return undefined
}

export function guard(u, s, bad) {
 const ok = s.st && s.st.every(z => isFinite(z.T) && isFinite(z.m) && isFinite(z.x) && z.n.every(isFinite));
 if (!ok) { init(u, s, true); bad(u, "column contents") }
}
