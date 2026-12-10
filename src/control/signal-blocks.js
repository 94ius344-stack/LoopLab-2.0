/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Evaluates one signal block per call. All signals are % of span (0–100).
   Known limitation: ratio/sum/diff work in % of span, not engineering units. */
import { clamp } from "../core/constants.js";
import { sig } from "../core/compile.js";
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
 case "hic": s.out = { out: clamp(u.p.op, 0, 100) }; break;
 case "esd": evalEsd(u); break;
 case "trip": evalTrip(cmp, u, dt); break;
 }
}
