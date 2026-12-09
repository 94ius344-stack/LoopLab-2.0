/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Runs auto-tune in a module Web Worker so the page stays responsive.
   Falls back to the main thread if workers are unavailable or the worker fails (same result, brief freeze). */
import { bumpTest } from "./autotune.js";

let worker = null, seq = 0, broken = false;
const pending = new Map();
const plain = fs => JSON.parse(JSON.stringify(fs, (k, v) => k === "_p" ? undefined : v));

function getWorker() {
 if (broken || typeof Worker === "undefined") return null;
 if (worker) return worker;
 try {
  worker = new Worker(new URL("../workers/tune-worker.js", import.meta.url), { type: "module" });
  worker.onmessage = e => { const p = pending.get(e.data.id); if (p) { pending.delete(e.data.id); p.resolve(e.data.r) } };
  worker.onerror = ev => { ev.preventDefault?.(); broken = true; worker = null; for (const p of pending.values()) p.resolve(bumpTest(p.fs, p.pidId)); pending.clear() };
  return worker
 } catch (_) { broken = true; return null }
}

/** Resolves to the bumpTest result ({err} on failure). `where` tells which path ran (for tests/diagnostics). */
export function tuneAsync(fs, pidId) {
 const snap = plain(fs);
 const w = getWorker();
 if (!w) return new Promise(res => setTimeout(() => res(withWhere(bumpTest(snap, pidId), "main")), 0));
 return new Promise(resolve => {
  const id = ++seq; pending.set(id, { resolve: r => resolve(withWhere(r, broken ? "main" : "worker")), fs: snap, pidId });
  w.postMessage({ id, fs: snap, pidId })
 })
}
const withWhere = (r, where) => Object.assign(r || { err: "Tuning failed" }, { where });
