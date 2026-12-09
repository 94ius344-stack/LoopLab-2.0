/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Seeded pseudo-random numbers (sfc32, 128-bit state). Every random effect in the simulation
   (instrument noise, random faults) must come from here so a run can be replayed exactly from
   its seed and action log. Math.random is not allowed in src/ (checked by tests/rng.test.js).
   The state is a plain array so it is saved in snapshots and projects. */

/** Advance state s = [a, b, c, d] (uint32) and return a float in [0, 1). */
export function sfc32Next(s) {
 let [a, b, c, d] = s;
 const t = (((a + b) | 0) + d) | 0;
 d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
 s[0] = a; s[1] = b; s[2] = c; s[3] = d;
 return (t >>> 0) / 4294967296
}
/** New generator state from a 32-bit seed (mixed and warmed up). */
export function seedState(seed) {
 const s = [0x9e3779b9 | 0, 0x243f6a88 | 0, 0xb7e15162 | 0, (seed >>> 0) | 0];
 for (let i = 0; i < 15; i++) sfc32Next(s);
 return s
}
export function createRng(seedOrState) {
 const s = Array.isArray(seedOrState) ? seedOrState.slice() : seedState(seedOrState ?? 1);
 return {
  state: s,
  next: () => sfc32Next(s),
  /** Standard normal via Box–Muller (uses two draws). */
  normal() { const u = Math.max(1e-12, sfc32Next(s)), v = sfc32Next(s); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) },
  range: (lo, hi) => lo + (hi - lo) * sfc32Next(s),
  int: n => Math.floor(sfc32Next(s) * n)
 }
}
/** A seed from the clock, for new projects (not used inside the simulation step). */
export const freshSeed = () => (Date.now() ^ (performance.now() * 1000)) >>> 0;
