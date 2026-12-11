/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Holdup balances, one step. Equipment with a module (src/equipment/) integrates itself: the tank (equipment/tank.js).
   Reactor: physics/reactor.js. Drums (gas, linear capacitance C L/bar) mix like every holdup (physics/holdup.js), and:
   Drum: dP/dt = (Fin − Fout)/C; ruptures above 1.5 × MAWP. Known limitation: not a gas law. */
import { PATM, clamp } from "../core/constants.js";
import { TYPES } from "../core/types.js";
import { initReactor } from "./reactor.js";
import { stepReactor } from "./reactor.js";
import { mixHoldup } from "./holdup.js";
import { equip } from "../equipment/registry.js";

/** sp: substances on the sheet (compile.js). Without any, concentrations are not calculated at all. */
export function integrateVessels(fs, io, dt, model, sp = []) {
 const pm = model && model.pH;
 for (const u of fs.units) {
  if (u.type === "cstr") { stepReactor(u, io[u.id], sp, dt, pm); continue }
  const m = equip(u.type); if (m && m.integrate) { m.integrate(u, io[u.id], dt, pm, sp); continue }
  if (u.type !== "drum") continue; const s = u.s;
  // gas drum: mixing volume C·P (floored so an almost empty vessel stays numerically stable)
  const { Fin, Fout } = mixHoldup(u, io[u.id], dt, pm, sp, Math.max(u.p.C * s.P, 5));
  if (s.rup) { s.vent = (s.vent || 0) + (Fin - Fout) * dt + u.p.C * (s.P - PATM); s.P = PATM } else { s.P = clamp(s.P + (Fin - Fout) / u.p.C * dt, 0.05, 200); if (u.p.mawp > 0 && s.P - PATM > 1.5 * u.p.mawp) s.rup = true }
 }
}
/* Values that the guards had to repair, per sheet, until the interface reads them with repairs(). */
const REP = new WeakMap();
/** What the guards repaired since the last call: [{ tag, what, t }]. The interface stops the run and says so. */
export const repairs = fs => { const L = REP.get(fs) || []; REP.delete(fs); return L };
/** NaN/Infinity guards: keep a bad value from poisoning the whole run, and record it, so that it is never passed over. */
export function guards(fs) {
 const bad = (u, what) => { let L = REP.get(fs); if (!L) REP.set(fs, L = []); if (L.length < 20) L.push({ tag: u.tag, what, t: fs.t }) };
 const conc = (u, q) => { if (q) for (const k in q) { const v = q[k]; if (!(v >= -1e-9) || !isFinite(v)) { bad(u, "concentration"); q[k] = 0 } else if (v < 0) q[k] = 0 } };
 for (const u of fs.units) {
  const s = u.s, T = u.type, m = equip(T); if (m && m.guard) { m.guard(u, s, bad, conc); continue }
  if (T === "pid" && !isFinite(s.I)) { s.I = u.p.op; bad(u, "controller output") }
  if (T === "cstr" && !(isFinite(s.V) && isFinite(s.T) && isFinite(s.Tj))) { initReactor(u); bad(u, "reactor contents") }
  if (T === "drum" && !isFinite(s.T)) { s.T = 20; bad(u, "temperature") }
  if (T === "drum" && !isFinite(s.P)) { s.P = PATM; bad(u, "pressure") }
  if (TYPES[T].node === "junc" && !(isFinite(s.c) && isFinite(s.x))) { s.c = 0; s.x = 0; bad(u, "pH or composition") }
  if (TYPES[T].node === "junc" && !isFinite(s.T)) { s.T = 20; bad(u, "temperature") }
  if (T === "cstr" || TYPES[T].node === "junc") conc(u, s.cq)
 }
}
