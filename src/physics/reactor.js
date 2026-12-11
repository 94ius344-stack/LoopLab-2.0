/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Continuous stirred reactor with a jacket (unit type "cstr").
   Contents are kept as amounts, so material and heat are conserved by construction:
     bulk          the stirred liquid; here the temperature, level and analyser readings are taken, and the jacket acts on it
     pools 1 to 3  liquid that came in through feed nozzle 1, 2 or 3 and is not mixed in yet
   Balances, for each zone and substance i:   dn_i/dt = in − out + mixing + V·Σ_j ν_ij·r_j        r_j = k0·exp(−Ea/RT)·Π c^ord
   Heat (reference 0 °C, 1 kg/L, K = V·cp):   d(K·T)/dt = in − out + mixing + V·Σ_j (−ΔH_j)·r_j − UA·(T − Tj)      (bulk only for UA)
   Jacket, mixed, constant volume Vj:         Vj·cp·dTj/dt = Fj·cp·(Tin − Tj) + UA·(T − Tj)
   Stirrer. It has no factor on the reaction. Its speed N (0 to 1) does two things:
     mixing   a pool empties into the bulk at the rate N/tmix + 1/STILL. With the stirrer off the feed collects unmixed; reactants
              in different pools do not meet, so the reaction slows down by itself. Restarting mixes them, and then they react.
     heat     1/UA is half wall and jacket, half liquid film at full speed; the film coefficient follows N^(2/3), but not below 10 %.
   The outlets take bulk and pools in proportion to their volume. Wetted area, and with it UA, is proportional to the bulk level.
   The gas space keeps a set pressure. Above the boiling point of water at that pressure, water evaporates and holds the temperature.
   Numerics: feed, outlet and jacket flow are constant during a step of the engine (0.1 s), as everywhere in LoopLab. Reaction,
   mixing and heat transfer inside it are integrated with the Bogacki–Shampine 3(2) method, which shortens its own steps until the
   estimated error is below TOL. Runge–Kutta methods keep linear balances exactly, so no amount is lost by the step control.
   Assumptions that are not measured: tmix, STILL, the film share, the split into bulk and pools, no heat loss to the surroundings,
   volumes add up, the heat capacity does not change by reaction. */
import { PATM, clamp } from "../core/constants.js";
import { vmax } from "../core/model.js";
import { toMix, fromMix } from "../core/models.js";
import { pHOf } from "../core/constants.js";
import { hcOf, pHOfEq, DHW, SYSTEMS as SYS } from "../core/acidbase.js";
import { REACTIONS, reactionOf, kOf, RGAS, neutralise } from "../core/reactions.js";
import { SOLVENT, SUBSTANCES, baseOf } from "../core/substances.js";
import { failed } from "../core/faults.js";

/** Mixing time without stirrer, s; share of the film in the heat resistance at full speed; lowest film coefficient (fraction). */
export const STILL = 1800, FILM = 0.5, FILM0 = 0.1;
/** Allowed error of one inner step: K for temperatures, mol/L for concentrations (plus 1e-5 of the value). */
export const TOL = { T: 1e-4, c: 1e-7, rel: 1e-5 };
const POOLS = ["in1", "in2", "in3"], Z = 4, B = 5;             // zones; V K H E X, then the substances

/** Boiling point of water at P bar(a), °C: physics/water.js. */
import { boilAt, teq } from "./water.js";
export { boilAt };
/** Heat transfer of the jacket now, kW/K: stirrer speed n (0 to 1), wetted share w, clean share. */
export const uaNow = (UA, n, w, clean = 1) => UA * clean * w / (1 - FILM + FILM / Math.max(FILM0, Math.pow(clamp(n, 0, 1), 2 / 3)));
export const mixRate = (tmix, n) => clamp(n, 0, 1) / Math.max(0.5, tmix) + 1 / STILL;

/** Contents at the start of a run: water at T0. */
export function initReactor(u) {
 const s = u.s, V = u.p.L0 / 100 * vmax(u), cp = 4.18;
 Object.assign(s, { V, T: u.p.T0, c: 0, x: 0, cp, cq: {}, Tj: u.p.T0, jF: 0, jT: u.p.T0, jcp: 4.18, Fin: 0, Fout: 0, Qr: 0, Qj: 0, Qf: 0, ua: 0, r: [], pool: [0, 0, 0], spill: 0, evap: 0, boil: false, over: false, dT: 0, z: null });
 s.o = { T: s.T, c: 0, x: 0, cp, cq: {} }; delete s.spd
}
/* zone amounts of a fresh reactor, or of one that was made before the substances on the sheet changed */
function load(s, sp, pm, n) {
 const y = new Float64Array(Z * n + 1), old = s.z;
 if (old) for (let z = 0; z < Z; z++) { const a = old.a[z]; for (let i = 0; i < B; i++) y[z * n + i] = a[i]; sp.forEach((k, i) => { const j = old.sp.indexOf(k); if (j >= 0) y[z * n + B + i] = a[B + j] }); if (old.pm !== pm) y[z * n + 3] = a[0] * toMix(pm, s.c, s.cq, s.T) }
 else { y[0] = s.V; y[1] = s.V * s.cp; y[2] = y[1] * s.T; y[3] = s.V * toMix(pm, s.c, s.cq, s.T); y[4] = s.V * s.x; sp.forEach((k, i) => { y[B + i] = s.V * (s.cq[k] || 0) }) }
 y[Z * n] = s.Tj; return y
}

/** One engine step of a reactor. io: its segments, sp: substances on the sheet, pm: pH model. */
export function stepReactor(u, io, sp, dt, pm) {
 const s = u.s, P = u.p, R = reactionOf(u), m = sp.length, eq = pm === "eq" && m > 0, n = B + m + (eq ? 1 : 0), N = Z * n, y = load(s, sp, pm, n), src = new Float64Array(N + 1), Vm = vmax(u);
 if (eq) for (let z = 0; z < Z; z++) { const o = z * n, V = y[o]; if (!(V > 1e-9)) continue; const c = {}; for (let i = 0; i < m; i++) c[sp[i]] = y[o + B + i] / V; const T = y[o + 2] / y[o + 1], E = y[o + 3] / V; y[o + B + m] = V * gOf(pHOfEq(E, T, c), T, E, c) }
 /* flows in and out, constant during the step */
 let Fin = 0, Fout = 0; const T0 = s.T;
 for (const g of io.ins) {
  const z = 1 + Math.max(0, POOLS.indexOf(g.b.port)), o = z * n, F = g.F, cp = g.out.cp || 4.18; Fin += F;
  src[o] += F; src[o + 1] += F * cp; src[o + 2] += F * cp * teq(g.out); const e = toMix(pm, g.out.c, g.out.cq, g.out.T); src[o + 3] += F * e; src[o + 4] += F * g.out.x; const q = g.out.cq; if (q) for (let i = 0; i < m; i++) src[o + B + i] += F * (q[sp[i]] || 0); if (eq) src[o + B + m] += F * gOf(pHOf(g.out.c), g.out.T, e, q || {})
 }
 for (const g of io.outs) Fout += g.F;
 let V0 = 0; for (let z = 0; z < Z; z++) V0 += y[z * n]; const f = V0 > 1e-9 ? Math.min(Fout, V0 / dt) / V0 : 0; for (let i = 0; i < N; i++) src[i] -= f * y[i];
 /* stirrer, jacket, kinetics */
 const spd = (s.spd ?? 0) / 100, kx = mixRate(P.tmix, spd), clean = u.fault && failed(u, "jfoul") ? s.fua ?? 1 : 1, kua = uaNow(P.UA, spd, 1 / Vm, clean), jF = s.jF || 0, Kj = Math.max(1, P.Vj, 2 * jF * dt) * (s.jcp || 4.18); src[N] = jF * (s.jcp || 4.18) * (s.jT - s.Tj);   // the water leaves as it was at the start of the step, like the line shows it
 const ST = R ? R.steps.map(q => ({ lk: Math.log(q.k0), e: q.Ea / RGAS, ord: Object.entries(q.ord).map(([k, o]) => [sp.indexOf(k), o]), nu: Object.entries(q.nu).filter(([k]) => k !== SOLVENT.key).map(([k, v]) => [sp.indexOf(k), v]), h: -(q.dH || 0), oh: pm === "strong" ? baseOf(q.nu) || 0 : eq ? zsOf(q.nu) : 0 })) : [];
 const MW = sp.map(k => SUBSTANCES[k].M);
 const obs = { Qr: 0, Qj: 0, r: ST.map(() => 0) };
 function rhs(y, d, see) {
  d.set(src); const Vb = y[0], Tb = y[1] > 1e-9 ? y[2] / y[1] : s.T, Tj = y[N];
  for (let z = 1; z < Z; z++) { const o = z * n; if (y[o] > 0) for (let i = 0; i < n; i++) { const w = kx * y[o + i]; d[o + i] -= w; d[i] += w } }
  if (see) { obs.Qr = 0; obs.r.fill(0) }
  for (let z = 0; z < Z; z++) {
   const o = z * n, V = y[o]; if (!(V > 1e-9)) continue; const iT = 1 / Math.max(150, y[o + 2] / y[o + 1] + 273.15);
   for (let j = 0; j < ST.length; j++) {
    const q = ST[j]; let r = Math.exp(q.lk - q.e * iT) * V; for (const [i, e] of q.ord) { const c = i < 0 ? water(y, o, V, m, MW) : y[o + B + i] / V; r = c > 0 ? r * (e === 1 ? c : Math.pow(c, e)) : 0; if (!r) break }
    if (!r) continue; for (const [i, v] of q.nu) d[o + B + i] += v * r; d[o + 2] += q.h * r; if (q.oh) d[o + 3] += q.oh * r; if (see) { obs.Qr += q.h * r; obs.r[j] += r }
   }
  }
  const Q = kua * Math.max(0, Vb) * (Tb - Tj); d[2] -= Q; d[N] = (src[N] + Q) / Kj; if (see) obs.Qj = Q
 }
 /* Bogacki–Shampine 3(2) with step control */
 const k1 = new Float64Array(N + 1), k2 = new Float64Array(N + 1), k3 = new Float64Array(N + 1), k4 = new Float64Array(N + 1), w = new Float64Array(N + 1), v = new Float64Array(N + 1);
 let t = 0, h = dt, guard = 0; rhs(y, k1, true);
 while (t < dt * (1 - 1e-9) && guard++ < 4000) {
  h = Math.min(h, dt - t);
  for (let i = 0; i <= N; i++) w[i] = y[i] + h * k1[i] / 2; rhs(w, k2);
  for (let i = 0; i <= N; i++) w[i] = y[i] + h * 3 / 4 * k2[i]; rhs(w, k3);
  for (let i = 0; i <= N; i++) v[i] = y[i] + h * (2 / 9 * k1[i] + 1 / 3 * k2[i] + 4 / 9 * k3[i]); rhs(v, k4);
  let err = 0; const E = i => h * Math.abs(-5 / 72 * k1[i] + 1 / 12 * k2[i] + 1 / 9 * k3[i] - 1 / 8 * k4[i]);
  for (let z = 0; z < Z; z++) { const o = z * n, V = Math.max(v[o], 0.01 * (v[0] + 1)), K = V * 4; err = Math.max(err, E(o + 2) / K / TOL.T); for (let i = 0; i < m; i++) err = Math.max(err, E(o + B + i) / V / (TOL.c + TOL.rel * Math.abs(v[o + B + i]) / V)) }
  err = Math.max(err, E(N) / TOL.T);
  if (err <= 1 || h < 1e-5) { t += h; y.set(v); k1.set(k4) }
  h *= clamp(0.9 * Math.pow(Math.max(err, 1e-6), -1 / 3), 0.2, 4)
 }
 for (let i = 0; i < N; i++) if (i % n !== 2 && i % n !== 3 && i % n !== B + m && y[i] < 0) y[i] = 0;              // rounding only: amounts cannot be negative
 for (let z = 1; z < Z; z++) { const o = z * n; if (y[o] < 1e-6 && y[o] !== 0) for (let i = 0; i < n; i++) { y[i] += y[o + i]; y[o + i] = 0 } }
 /* strong acid and base: complete at once in each zone (reactions.js INSTANT); the heat goes to that zone and counts as reaction heat */
 let Qn = 0; if (m) for (let z = 0; z < Z; z++) { const o = z * n, V = y[o]; if (!(V > 1e-9)) continue; const c = {}; for (let i = 0; i < m; i++) c[sp[i]] = y[o + B + i] / V; const h = neutralise(c, pm); if (eq) { for (let i = 0; i < m; i++) y[o + B + i] = c[sp[i]] * V; const T = y[o + 2] / y[o + 1], E = y[o + 3] / V, Q = y[o + B + m] / V - gOf(pHOfEq(E, T, c), T, E, c); y[o + 2] += Q * V; Qn += Q * V / dt; continue } if (!h) continue; for (let i = 0; i < m; i++) y[o + B + i] = c[sp[i]] * V; y[o + 2] += h * V; Qn += h * V / dt }
 /* boiling at the set pressure */
 const Tb = boilAt(PATM + P.Pg); s.boil = false;
 if (y[1] > 1e-6 && y[2] / y[1] > Tb) { const l = Math.min(y[0] * 0.5, (y[2] - Tb * y[1]) / 2257); y[0] -= l; y[1] = Math.max(1e-9, y[1] - 4.18 * l); y[2] = y[1] * Tb; s.evap += l; s.boil = true }
 /* full vessel: what does not fit leaves through the overflow */
 let V = 0; for (let z = 0; z < Z; z++) V += y[z * n]; s.over = V >= Vm; if (V > Vm) { s.spill += V - Vm; for (let i = 0; i < N; i++) y[i] *= Vm / V; V = Vm }
 store(s, y, sp, pm, V, n);
 /* heat that the feed takes from the bulk as it is mixed in; feed that leaves unmixed, or is not mixed in yet, takes none */
 let Qm = 0; for (let z = 1; z < Z; z++) Qm += kx * (y[z * n + 1] * s.T - y[z * n + 2]);
 s.Fin = Fin; s.Fout = Fout; s.Qr = obs.Qr + Qn; s.Qj = obs.Qj; s.Qf = Qm; s.dT = 60 * (s.T - T0) / dt; s.r = obs.r; s.ua = kua * y[0]; s.empty = V <= 0.5
}
/* amounts → what instruments and outlets see */
function store(s, y, sp, pm, V, n = B + sp.length) {
 const m = sp.length, N = Z * n, a = []; for (let z = 0; z < Z; z++) a.push(Array.from(y.subarray(z * n, z * n + n))); s.z = { sp: sp.slice(), pm, a }; s.V = V; s.Tj = y[N]; s.pool = a.slice(1).map(p => p[0]);
 const look = (b, o) => { if (!(b[0] > 1e-6)) return; o.T = b[2] / b[1]; o.cp = b[1] / b[0]; o.x = b[4] / b[0]; const q = {}; for (let i = 0; i < m; i++) q[sp[i]] = b[B + i] / b[0]; o.cq = q; o.c = fromMix(pm, b[3] / b[0], q, o.T) };
 look(a[0], s); const sum = new Array(n).fill(0); for (const b of a) b.forEach((v, i) => { sum[i] += v }); if (!s.o) s.o = { T: s.T, c: s.c, x: s.x, cp: s.cp, cq: {} }; look(sum, s.o)
}
/* Model "eq": G = Hc − Σ c·h0, the acid/base enthalpy (acidbase.js) less what each substance brings as written, kJ/L. It mixes as an
   amount (one more slot per zone, after the substances); a step of a rate reaction leaves it alone, because its own ΔH holds the
   heat of the reaction as written. At the end of the engine step each zone settles: G(before) − G(after) is set free. So the
   heats of neutralisation and of buffers come from the acid/base data, and no heat is counted twice. h0 of a substance:
   its weak-acid steps as written plus (OH⁻ it brings − strong-ion charge)·ΔHw; only the strong bases bring OH⁻ (ab > 0). */
const h0Of = k => { const S = SUBSTANCES[k]; let h = (Math.max(0, S.ab || 0) - (S.zs || 0)) * DHW; if (S.wk) for (const sy in S.wk) { const [cnt, d] = S.wk[sy], st = SYS[sy].st; for (let i = 0; i < d; i++) h += cnt * st[i][1] } return h };
function gOf(pH, T, E, c) { let g = hcOf(pH, T, E, c); for (const k in c) if (c[k] > 0 && SUBSTANCES[k]) g -= c[k] * h0Of(k); return g }
const zsOf = nu => { let e = 0; for (const k in nu) if (SUBSTANCES[k]) e += nu[k] * (SUBSTANCES[k].zs || 0); return e };
/* water, mol/L, of a zone: what is not a dissolved substance, at 1 kg/L */
const water = (y, o, V, m, MW) => { let g = 0; for (let i = 0; i < m; i++) g += y[o + B + i] * MW[i]; return Math.max(0, (1000 * V - g) / V / 18.015) };
/** Total amounts of substances in the reactor, mol, unmixed feed included. */
export function heldMol(u) { const o = {}, z = u.s.z; if (z) z.sp.forEach((k, i) => { o[k] = z.a.reduce((a, b) => a + b[B + i], 0) }); return o }
/** Unmixed feed, % of the contents. */
export const unmixed = u => u.s.V > 0.5 ? 100 * u.s.pool.reduce((a, b) => a + b, 0) / u.s.V : 0;
export { REACTIONS, kOf }
