/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Evaluates one signal block per call. All signals are % of span (0–100).
   Known limitation: ratio/sum/diff work in % of span, not engineering units. */
import { clamp } from "../core/constants.js";
import { sig, srcOf, info, toPct } from "../core/compile.js";
import { evalTx } from "../instruments/transmitters.js";
import { evalPid } from "./pid.js";
import { evalTrip, evalEsd } from "../safety/trips.js";

export function evalSig(cmp, u, dt) {
 const s = u.s;
 switch (u.type) {
 case "tx": evalTx(cmp, u, dt); break;
 case "pid": evalPid(cmp, u, dt); break;
 case "sum": { const a = sig(cmp, u, "a"), b = sig(cmp, u, "b"); s.out = { out: (a === undefined ? 0 : u.p.ka * a) + (b === undefined ? 0 : u.p.kb * (b - u.p.b0)) }; break }
 case "gain": { const a = sig(cmp, u, "in"); s.out = { out: a === undefined ? 0 : u.p.k * a + u.p.b }; break }
 case "ratio": { const a = sig(cmp, u, "in"), r = sig(cmp, u, "r"); s.R = r === undefined ? u.p.R : u.p.rlo + (u.p.rhi - u.p.rlo) * clamp(r, 0, 100) / 100; s.out = { out: a === undefined ? 0 : s.R * a }; break }
 // split range: input 0–50 % drives A from 100→0, 50–100 % drives B from 0→100
 case "split": { const a = sig(cmp, u, "in"); const v = a === undefined ? 50 : a; s.out = { a: clamp((50 - v) * 2, 0, 100), b: clamp((v - 50) * 2, 0, 100) }; break }
 case "diff": { const a = sig(cmp, u, "a"), b = sig(cmp, u, "b"); s.out = { out: (a || 0) - (b || 0) }; break }
 case "sel": { const a = sig(cmp, u, "a"), b = sig(cmp, u, "b"), v = [a, b].filter(x => x !== undefined); s.out = { out: v.length ? (u.p.fn === "LS" ? Math.min(...v) : Math.max(...v)) : 0 }; break }
 // lead-lag: y → k·(x + lead·dx/dt) with first-order lag
 case "ll": { const x = sig(cmp, u, "in") || 0; if (s.y === undefined) { s.y = u.p.k * x; s.lx = x } const dx = (x - s.lx) / dt; s.y += (u.p.k * (x + u.p.lead * dx) - s.y) * Math.min(1, dt / Math.max(u.p.lag, dt)); s.lx = x; s.out = { out: s.y }; break }
 // logic: true = above 50 %. LATCH: a sets, b resets (reset wins). On and off delays in seconds
 case "logic": {
  const a = sig(cmp, u, "a") > 50, b = sig(cmp, u, "b") > 50, f = u.p.fn, r = f === "OR" ? a || b : f === "NOT" ? !a : f === "LATCH" ? !b && (a || !!s.q) : f === "AND" ? a && b : a;
  if (r) { s.toff = 0; s.ton = (s.ton || 0) + dt } else { s.ton = 0; s.toff = (s.toff || 0) + dt }
  if (r && !s.q && s.ton >= (u.p.ton || 0)) s.q = true; else if (!r && s.q && s.toff >= (u.p.toff || 0)) s.q = false;
  s.out = { out: s.q ? 100 : 0 }; break }
 // dead time: the input as it was td seconds ago (linear between samples); until then the first input
 case "dead": {
  const x = sig(cmp, u, "in") ?? 0, td = clamp(+u.p.td || 0, 0, 500);
  if (!s.buf) { s.buf = []; s.tt = 0; s.h = 0 }
  s.buf.push(s.tt, x); const tq = s.tt - td, b = s.buf;
  while (s.h + 2 < b.length && b[s.h + 2] <= tq) s.h += 2;
  if (s.h > 4000) { b.splice(0, s.h); s.h = 0 }
  const i = s.h, y = tq <= b[i] || i + 2 >= b.length ? b[i + 1] : b[i + 1] + (b[i + 3] - b[i + 1]) * (tq - b[i]) / (b[i + 2] - b[i]);
  s.tt += dt; s.out = { out: y }; break }
 // rate limiter: the output follows the input at no more than up / dn % per second
 case "rlim": { const x = sig(cmp, u, "in") ?? 0; if (s.y === undefined) s.y = x; s.y += clamp(x - s.y, -Math.max(0, u.p.dn) * dt, Math.max(0, u.p.up) * dt); s.out = { out: s.y }; break }
 // signal generator: bias b ± amplitude A with period per s (sine, square, triangle, PRBS), or a step of A at t0 s
 case "wave": {
  const t = s.tt || 0, P = Math.max(0.2, +u.p.per || 60), A = +u.p.A || 0, b = +u.p.b || 0, f = u.p.fn; let y = b;
  if (u.p.on) {
   if (f === "sine") y = b + A * Math.sin(2 * Math.PI * t / P);
   else if (f === "square") y = b + (t % P < P / 2 ? A : -A);
   else if (f === "tri") { const q = (t % P) / P; y = b + A * (q < 0.25 ? 4 * q : q < 0.75 ? 2 - 4 * q : 4 * q - 4) }
   else if (f === "step") y = t >= (+u.p.t0 || 0) ? b + A : b;
   else if (f === "prbs") { const k = Math.floor(t / P); if (s.k !== k) { s.k = k; let r = s.r || 0x5a; for (let j = 0; j < (s.k0 === undefined ? 0 : k - s.k0); j++) r = ((r << 1) | (((r >> 6) ^ (r >> 5)) & 1)) & 0x7f; s.r = r || 1; s.k0 = k } y = b + (s.r & 1 ? A : -A) }
  }
  s.tt = t + dt; s.out = { out: clamp(y, 0, 100) }; break }
 // on/off controller with a dead band: reverse acting is on below sp − db/2 and off above sp + db/2 (a thermostat on a heater)
 case "onoff": {
  const pv = sig(cmp, u, "pv"); if (pv === undefined || u.p.sp === null || u.p.sp === undefined) { s.q = false; s.out = { out: 0 }; break }
  const i = info(cmp, srcOf(cmp, u, "pv")), sp = toPct(i, +u.p.sp), db = Math.abs(+u.p.db || 0) / Math.max(1e-9, i.hi - i.lo) * 100, rev = u.p.act !== "dir";
  const on = rev ? pv < sp - db / 2 : pv > sp + db / 2, off = rev ? pv > sp + db / 2 : pv < sp - db / 2;
  if (!s.q && on) { s.q = true; s.n = (s.n || 0) + 1 } else if (s.q && off) s.q = false;
  s.out = { out: s.q ? 100 : 0 }; break }
 case "hic": s.out = { out: clamp(u.p.op, 0, 100) }; break;
 case "esd": evalEsd(u); break;
 case "trip": evalTrip(cmp, u, dt); break;
 }
}
