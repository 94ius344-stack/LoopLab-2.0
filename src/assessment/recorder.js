/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Action recorder: one ordered log of what the operator (or a scenario/instructor) changed, stamped with
   simulation time. It feeds trend event markers, scoring, exam replay and debriefs.
   Entry: {t, src: "operator"|"scenario"|"instructor", unit, tag, field, from, to, label} */
import { isOperating } from "../core/types.js";

export function createRecorder(limit = 5000) {
 const log = [];
 const api = {
  log,
  /** Record a change. Values are copied as plain JSON values. */
  record(e) { const x = { t: +(e.t ?? 0), src: e.src || "operator", unit: e.unit ?? null, tag: e.tag ?? null, field: e.field ?? null, from: e.from ?? null, to: e.to ?? null, label: e.label || "" }; log.push(x); if (log.length > limit) log.shift(); return x },
  /** Set an operating field on a unit and record it in one call. Refuses design fields (returns false). */
  set(fs, u, field, value, src) {
   if (!isOperating(u.type, field)) return false;
   const from = u.p[field]; if (from === value) return true;
   u.p[field] = value; api.record({ t: fs.t, src, unit: u.id, tag: u.tag, field, from, to: value, label: `${u.tag} ${field} ${fmtV(value)}` }); return true
  },
  since: t => log.filter(e => e.t >= t),
  operatorActions: () => log.filter(e => e.src === "operator"),
  clear() { log.length = 0 },
  toJSON: () => log.slice()
 };
 return api
}
const fmtV = v => typeof v === "number" ? +v.toFixed(3) : String(v);
