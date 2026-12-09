/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Minimal synchronous event emitter. A throwing listener is reported and does not stop the others. */
export function createEmitter() {
 const map = new Map();
 return {
  on(type, fn) { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn); return () => map.get(type)?.delete(fn) },
  off(type, fn) { map.get(type)?.delete(fn) },
  emit(type, data) { for (const fn of [...(map.get(type) || [])]) { try { fn(data) } catch (err) { console.error(`[LoopLab] listener for "${type}" failed:`, err) } } },
  count: type => map.get(type)?.size || 0
 }
}
