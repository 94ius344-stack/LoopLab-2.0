/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Tubular reactor, plug flow (type "pfr"): inline equipment, the liquid runs through it on its way along a line.
   The tube (nt tubes of inner diameter d and length L, liquid full) is split into N equal cells in series. N stirred cells in
   series are the standard tanks-in-series picture of a plug-flow reactor (Levenspiel, Chemical Reaction Engineering, 3rd ed.,
   ch. 14): N = 20 behaves close to plug flow and leaves a little back-mixing, as a real tube has.
   Per cell i, volume Vc, flow F (L/s), concentrations c (mol/L), heat content H = cp·T (kJ/L, reference 0 °C, 1 kg/L):
     dc_i/dt  = F/Vc·(c_{i−1} − c_i) + Σ_j ν_ij·r_j          r_j = k0·exp(−Ea/RT)·Π c^ord   (the same rate data as the stirred reactor)
     dH_i/dt  = F/Vc·(H_{i−1} − H_i) + Σ_j (−ΔH_j)·r_j − UAc·(T_i − Tc_i)/Vc
   Shell: cooling water, counter-current (it enters at the outlet end), flow Fc = Fcmax·cw %, inlet Tcw, volume Vs split into N cells:
     dTc_i/dt = Fc/Vsc·(Tc_{i+1} − Tc_i) + UAc·(T_i − Tc_i)/(Vsc·4.18)
   UAc = U·π·d·(L/N)·nt. Strong acid and base neutralise at once in each cell (reactions.js INSTANT) and give their heat.
   Pressure drop: the tube is a fixed conductance G (L/s at 1 bar in the linear model, at √bar in the square-root model).
   Numerics: Bogacki–Shampine 3(2) with step control over the engine step, as in physics/reactor.js.
   Not modelled: boiling in the tube (it is assumed to be under enough pressure), axial heat conduction, radial gradients,
   wall heat capacity, fouling. In the pH model "eq" the heat of the instant reactions is taken from their ΔH. */
import { clamp, cOf } from "../core/constants.js";
import { toMix, fromMix } from "../core/models.js";
import { reactionOf, RGAS, neutralise } from "../core/reactions.js";
import { SOLVENT, SUBSTANCES, baseOf } from "../core/substances.js";

export const type = "pfr";
const CPW = 4.18;

/** Tube volume, L, and heat-transfer area, m². */
const volOf = p => Math.max(1e-6, p.nt * Math.PI * p.d * p.d / 4 * p.L * 1000);
const areaOf = p => p.nt * Math.PI * p.d * p.L;
const cellsOf = p => clamp(Math.round(p.N) || 20, 2, 40);

/** Start of a run: water at T0 in tube and shell. The substances on the sheet are only known in the first step. */
export function init(u, s, force) { if (force || !s.z) fresh(u, s) }
function fresh(u, s) { const N = cellsOf(u.p), T0 = u.p.T0; s.z = null; s.N = N; s.Tp = new Array(N).fill(T0); s.Tc = new Array(N).fill(T0); Object.assign(s, { T: T0, Tout: T0, Tmax: T0, zmax: 0, conv: undefined, Qr: 0, Qc: 0, F: 0, cw: 0, dP: 0, Fc: 0, Tcout: T0 }) }
export function reset(u, s) { fresh(u, s) }

/** Cooling-water flow, % of Fcmax: the wired signal or the setting; none without the cooling-water utility. */
export function actuate(u, c) { const v = c.sig(u, "cw"); u.s.cw = c.noCw ? 0 : clamp(v === undefined ? u.p.cw : v, 0, 100) }

/** Conductance of the tube. */
export const restrict = e => Math.max(1e-6, e.p.G);
/** Pressure drop at flow F, bar. */
export const drop = (e, F, g) => { const r = F / Math.max(1e-6, e.p.G); return g && g.hyd === "sqrt" ? r * Math.abs(r) : r };

/* state vector: per cell [H, cp, E, x, c_1..c_m], then the shell temperatures */
const B = 4;
function load(u, s, sp, pm) {
 const N = s.N, m = sp.length, n = B + m, y = new Float64Array(N * n + N), old = s.z;
 for (let i = 0; i < N; i++) {
  const o = i * n;
  if (old && old.N === N) { const a = old.a[i]; for (let j = 0; j < B; j++) y[o + j] = a[j]; sp.forEach((k, j) => { const q = old.sp.indexOf(k); if (q >= 0) y[o + B + j] = a[B + q] }); if (old.pm !== pm) y[o + 2] = toMix(pm, old.c[i], cqOf(a, old.sp), a[0] / a[1]) }
  else { y[o] = CPW * s.Tp[i]; y[o + 1] = CPW; y[o + 2] = toMix(pm, cOf(7), {}, s.Tp[i]); y[o + 3] = 0 }
  y[N * n + i] = s.Tc[i]
 }
 return y
}
const cqOf = (a, sp) => { const q = {}; sp.forEach((k, j) => { q[k] = a[B + j] }); return q };
const zsOf = nu => { let e = 0; for (const k in nu) if (SUBSTANCES[k]) e += nu[k] * (SUBSTANCES[k].zs || 0); return e };

/** Inline hook (physics/streams.js): pr is what enters; it leaves as the last cell holds it. On pass 2 the tube moves on by dt. */
export function through(e, g, pr, pass, dt, pm, sp) {
 const s = e.s, p = e.p; if (!s.Tp || s.N !== cellsOf(p)) fresh(e, s);
 if (pass === 2) step(e, g.F, { ...pr }, dt, pm, sp);
 const N = s.N, z = s.z, last = z ? z.a[N - 1] : null;
 if (!last) { pr.T = s.Tp[N - 1]; delete pr.vf; delete pr.te; return }
 pr.T = last[0] / last[1]; pr.cp = last[1]; pr.x = last[3]; if (sp.length) pr.cq = cqOf(last, z.sp); pr.c = z.c[N - 1]; delete pr.vf; delete pr.te
}

function step(e, F, pin, dt, pm, sp) {
 const s = e.s, p = e.p, N = s.N, m = sp.length, n = B + m, M = N * n, y = load(e, s, sp, pm), R = reactionOf(e);
 const V = volOf(p), Vc = V / N, Vsc = Math.max(1e-3, p.Vs) / N, UAc = p.U * areaOf(p) / N, Fc = (p.Fcmax || 0) * (s.cw || 0) / 100, f = Math.max(0, F) / Vc, fc = Fc / Vsc;
 /* inlet */
 const cpi = pin.cp || CPW, Ti = pin.T ?? p.T0, qi = pin.cq || {}, inl = new Float64Array(n); inl[0] = cpi * Ti; inl[1] = cpi; inl[2] = toMix(pm, pin.c ?? cOf(7), qi, Ti); inl[3] = pin.x || 0; for (let j = 0; j < m; j++) inl[B + j] = qi[sp[j]] || 0;
 const eq = pm === "eq" && m > 0;
 const ST = R ? R.steps.map(q => ({ lk: Math.log(q.k0), e: q.Ea / RGAS, ord: Object.entries(q.ord).map(([k, o]) => [sp.indexOf(k), o]), nu: Object.entries(q.nu).filter(([k]) => k !== SOLVENT.key).map(([k, v]) => [sp.indexOf(k), v]), h: -(q.dH || 0), oh: pm === "strong" ? baseOf(q.nu) || 0 : eq ? zsOf(q.nu) : 0 })) : [];
 const MW = sp.map(k => SUBSTANCES[k].M), obs = { Qr: 0, Qc: 0 };
 const water = (y, o) => { let gm = 0; for (let j = 0; j < m; j++) gm += Math.max(0, y[o + B + j]) * MW[j]; return Math.max(0, (1000 - gm) / 18.015) };
 function rhs(y, d, see) {
  if (see) { obs.Qr = 0; obs.Qc = 0 }
  for (let i = 0; i < N; i++) {
   const o = i * n, up = i ? (i - 1) * n : -1, T = y[o] / y[o + 1], Tc = y[M + i];
   for (let j = 0; j < n; j++) d[o + j] = f * ((up < 0 ? inl[j] : y[up + j]) - y[o + j]);
   const iT = 1 / Math.max(150, T + 273.15);
   for (const q of ST) {
    let r = Math.exp(q.lk - q.e * iT); for (const [k, ex] of q.ord) { const c = k < 0 ? water(y, o) : y[o + B + k]; r = c > 0 ? r * (ex === 1 ? c : Math.pow(c, ex)) : 0; if (!r) break }
    if (!r) continue; for (const [k, v] of q.nu) if (k >= 0) d[o + B + k] += v * r; d[o] += q.h * r; if (q.oh) d[o + 2] += q.oh * r; if (see) obs.Qr += q.h * r * Vc
   }
   const Q = UAc * (T - Tc); d[o] -= Q / Vc; if (see) obs.Qc += Q;
   d[M + i] = fc * ((i === N - 1 ? p.Tcw : y[M + i + 1]) - Tc) + Q / (Vsc * CPW)
  }
 }
 const L = M + N, k1 = new Float64Array(L), k2 = new Float64Array(L), k3 = new Float64Array(L), k4 = new Float64Array(L), w = new Float64Array(L), v = new Float64Array(L);
 let t = 0, h = dt, guard = 0; rhs(y, k1, true); const Qr0 = obs.Qr, Qc0 = obs.Qc;
 while (t < dt * (1 - 1e-9) && guard++ < 4000) {
  h = Math.min(h, dt - t);
  for (let i = 0; i < L; i++) w[i] = y[i] + h * k1[i] / 2; rhs(w, k2);
  for (let i = 0; i < L; i++) w[i] = y[i] + h * 3 / 4 * k2[i]; rhs(w, k3);
  for (let i = 0; i < L; i++) v[i] = y[i] + h * (2 / 9 * k1[i] + 1 / 3 * k2[i] + 4 / 9 * k3[i]); rhs(v, k4);
  let err = 0; const E = i => h * Math.abs(-5 / 72 * k1[i] + 1 / 12 * k2[i] + 1 / 9 * k3[i] - 1 / 8 * k4[i]);
  for (let i = 0; i < N; i++) { const o = i * n; err = Math.max(err, E(o) / v[o + 1] / 1e-4); for (let j = 0; j < m; j++) err = Math.max(err, E(o + B + j) / (1e-7 + 1e-5 * Math.abs(v[o + B + j]))); err = Math.max(err, E(M + i) / 1e-4) }
  if (err <= 1 || h < 1e-5) { t += h; y.set(v); k1.set(k4) }
  h *= clamp(0.9 * Math.pow(Math.max(err, 1e-6), -1 / 3), 0.2, 4)
 }
 /* store: amounts cannot be negative (rounding only); instant acid/base reactions per cell */
 const a = [], cc = []; let Tmax = -1e9, zmax = 0, Qn = 0;
 for (let i = 0; i < N; i++) {
  const o = i * n; for (let j = 0; j < m; j++) if (y[o + B + j] < 0) y[o + B + j] = 0;
  if (m) { const q = {}; for (let j = 0; j < m; j++) q[sp[j]] = y[o + B + j]; const hq = neutralise(q, pm); for (let j = 0; j < m; j++) y[o + B + j] = q[sp[j]]; if (hq) { y[o] += hq; Qn += hq * Vc / dt } }
  const T = y[o] / y[o + 1]; s.Tp[i] = T; s.Tc[i] = y[M + i]; if (T > Tmax) { Tmax = T; zmax = (i + 0.5) / N * 100 }
  const row = Array.from(y.subarray(o, o + n)); a.push(row); cc.push(fromMix(pm, y[o + 2], cqOf(row, sp), T))
 }
 s.z = { N, sp: sp.slice(), pm, a, c: cc };
 s.F = F; s.T = s.Tp[N - 1]; s.Tout = s.T; s.Tmax = Tmax; s.zmax = zmax; s.Qr = Qr0 + Qn; s.Qc = Qc0; s.Tcout = s.Tc[0]; s.Fc = Fc; s.tau = F > 1e-9 ? V / F : undefined;
 const K = R && R.key, ci = K ? qi[K] || 0 : 0, co = K ? a[N - 1][B + sp.indexOf(K)] : 0; s.conv = K && ci > 1e-9 && sp.includes(K) ? clamp(100 * (1 - co / ci), -100, 100) : undefined
}

/** Non-finite values are reset and reported. */
export function guard(u, s, bad) {
 if (!s.Tp) return; if (s.Tp.some(v => !isFinite(v)) || s.Tc.some(v => !isFinite(v))) { fresh(u, s); bad(u, "temperature") }
}
