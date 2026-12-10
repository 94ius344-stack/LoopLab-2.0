/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Auto-tune: open-loop bump test on a copy of the sheet, SIMC rules, then a closed-loop check on a copy.
   Bump: PID in MAN, OP stepped ±15 %; a second copy without the step removes drift (tr = difference).
   Model fit: integrating if the response keeps ramping (also a slow ramp, which takes minutes to cross the range); else first order + dead time
     θ = time to 5 % of the change, τ = time to 63.2 % − θ, K = ΔPV/ΔOP (both in %).
   SIMC (Skogestad 2003):
     self-regulating: τc = max(2θ, τ/6, 2 s), Kc = τ/(K(τc+θ)), Ti = min(τ, 4(τc+θ))
     integrating:     τc = max(3θ, 15 s),    Kc = 1/(k′(τc+θ)), Ti = 4(τc+θ)
   Noise is left out of the copies: a small bump could not be read in one run, and in a plant it is averaged out.
   Dead time and damping stay in, because the tuning must allow for them.
   Check: SP step of 5 % on a copy; while overshoot > 15 %, Kc × 0.6 and Ti × 1.2 (up to 4 times). */
import { clamp } from "../core/constants.js";
import { unitBy } from "../core/model.js";
import { compile, srcOf, info, fromPct } from "../core/compile.js";
import { run } from "../core/simulation.js";

/** A copy of the sheet with quiet transmitters. */
const quiet = fs => { const f = structuredClone(fs); for (const u of f.units) if (u.type === "tx") u.p.noise = 0; return f };
export function bumpTest(fs, pidId) {
 const f2 = quiet(fs); const c2 = compile(f2); const p = unitBy(f2, pidId); if (!p) return { err: "no controller" };
 if (!srcOf(c2, p, "pv")) return { err: "No PV" };
 const g = f2.signals.find(x => x.a[0] === p.id && x.a[1] === "op"); if (!g) return { err: "No OP" };
 p.p.mode = "MAN"; run(f2, c2, 20); const op0 = p.p.op; const d = op0 < 70 ? 15 : -15;
 const f3 = structuredClone(f2), c3 = compile(f3), p3 = unitBy(f3, pidId); p.p.op = op0 + d;
 const tr = []; for (let i = 0; i < 1600; i++) { run(f2, c2, 0.5); run(f3, c3, 0.5); tr.push(p.s.pv - p3.s.pv); if (i > 40 && (p.s.pv < 1 || p.s.pv > 99 || p3.s.pv < 1 || p3.s.pv > 99)) break }
 const N = tr.length, w = Math.max(10, Math.floor(N / 6)), dpv = tr[N - 1];
 if (Math.abs(dpv) < 0.05 && Math.abs(tr[Math.min(200, N - 1)]) < 0.05) return { err: "OP has no effect on PV" };
 const late = (tr[N - 1] - tr[Math.max(0, N - 1 - w)]) * 200 / w; const ramp = late / 100 * N * 0.5 / dpv;   // slope at the end against the average slope: 1 = a straight ramp, 0 = settled
 const integ = Math.abs(dpv) > 1 && (Math.abs(late) > 0.25 * Math.abs(dpv) || ramp > 0.7);
 const first = th => { const i = tr.findIndex(v => Math.abs(v) >= th); return i < 0 ? N - 1 : i };
 let res;
 if (integ) {
  const th = Math.max(0.5, (first(0.2) + 1) * 0.5), r = Math.abs(late / 100 / d), tc = Math.max(3 * th, 15);
  res = { integ: true, K: late / 100 / d, kc: clamp(1 / (r * (tc + th)), 0.05, 20), ti: clamp(4 * (tc + th), 5, 1500), tau: 0, th, tc }
 } else {
  const th = Math.max(0.5, (first(Math.max(0.1, 0.05 * Math.abs(dpv))) + 1) * 0.5), K = dpv / d, tau = Math.max(0.5, (first(0.632 * Math.abs(dpv)) + 1) * 0.5 - th), tc = Math.max(2 * th, tau / 6, 2);
  res = { integ: false, K, kc: clamp(tau / (Math.abs(K) * (tc + th)), 0.05, 20), ti: clamp(Math.min(tau, 4 * (tc + th)), 0.5, 1500), tau, th, tc }
 }
 const sign = integ ? Math.sign(late * d) : Math.sign(dpv * d); res.action = sign > 0 ? "reverse" : "direct";
 for (let k = 0; k < 4; k++) { const v = checkTune(fs, pidId, res); res.os = v.os; res.settle = v.settle; if (v.os <= 0.15) break; res.kc = +(res.kc * 0.6).toFixed(3); res.ti = +(res.ti * 1.2).toFixed(1) }
 return res
}
/** Closed-loop SP step on a copy, from the present value (whatever set point is entered, or none): overshoot fraction and settle time (last time outside ±5 % of the step). */
export function checkTune(fs, pidId, r) {
 const f = quiet(fs), c = compile(f), p = unitBy(f, pidId);
 p.p.mode = "MAN"; delete p.p.trk; delete p.p.nosp; run(f, c, 1); Object.assign(p.p, { action: r.action, kc: r.kc, ti: r.ti, td: 0, mode: "AUTO" }); run(f, c, 30);
 const inf = info(c, srcOf(c, p, "pv")), span = inf.hi - inf.lo, sp0 = p.s.spP === undefined ? 50 : p.s.spP, stp = sp0 > 70 ? -5 : 5;
 p.p.sp = +(fromPct(inf, sp0 + stp)).toFixed(6); const T = clamp(8 * ((r.tc || 10) + r.th), 120, 1500); let mx = 0, last = 0;
 for (let t = 0; t < T; t += 0.5) { run(f, c, 0.5); const e = (p.s.pv - sp0) / stp; if (e - 1 > mx) mx = e - 1; if (Math.abs(e - 1) > 0.05) last = t }
 return { os: Math.max(0, mx), settle: last, span }
}
