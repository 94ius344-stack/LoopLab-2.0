/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Snapshots (full config + runtime state) and a rewind buffer, as on an operator-training instructor station.
   A snapshot is a deep copy without cached route geometry (_p). Restoring gives an independent sheet whose
   continuation is identical to the original's (the engine is deterministic). */

const strip = (k, v) => k === "_p" ? undefined : v;
export function takeSnapshot(fs, label) { return { t: fs.t, label: label || "", fs: JSON.parse(JSON.stringify(fs, strip)) } }
export function restoreSnapshot(snap) { return JSON.parse(JSON.stringify(snap.fs)) }

/** Ring buffer: keeps up to `cap` snapshots, one every `every` seconds of simulated time. */
export function createRewind(cap = 30, every = 10) {
 let buf = [], lastT = -Infinity;
 return {
  /** Call after each step; stores a snapshot when `every` seconds have passed. */
  tick(fs) { if (fs.t - lastT >= every - 1e-9) { buf.push(takeSnapshot(fs)); lastT = fs.t; if (buf.length > cap) buf.shift() } },
  list: () => buf.map((s, i) => ({ i, t: s.t })),
  /** Sheet as it was at entry i; later entries are dropped (time moves forward again from there). */
  rewindTo(i) { const s = buf[i]; if (!s) return null; buf = buf.slice(0, i + 1); lastT = s.t; return restoreSnapshot(s) },
  clear() { buf = []; lastT = -Infinity },
  get size() { return buf.length }
 }
}
