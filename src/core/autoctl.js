/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Built-in temperature control of heat equipment (heater, furnace, cooler, heated tank).
   p.ctl "q": the duty comes from the Duty % setting or a signal on the q port (as before).
   p.ctl "T": the unit sets its own duty to hold p.Tsp, unless a controller already drives it:
   a signal on q, or (furnace with fuel) a controller on a valve of its fuel line. That controller
   then has the duty and the built-in control is locked off (s.ext holds its tag).
   Demand % = feedforward (the duty the present flow needs) + proportional (tank only) + integral trim.
   The trim acts only within 10 °C of the set point, so the feedforward makes the large moves and a
   set point change settles without overshoot. It is an idealised controller, not a model of a real one. */
import { TYPES } from "./types.js";

export const AUTO_TYPES = ["heater", "furnace", "cooler", "tank"];
const lim = (v, a, b) => Math.max(a, Math.min(b, v));

/** Tag of the controller (or other signal block) that drives this unit's duty, or "". */
export function extCtl(fs, u) {
 if (!fs || !u || !AUTO_TYPES.includes(u.type)) return "";
 const by = id => fs.units.find(x => x.id === id), into = (id, port) => fs.signals.find(g => g.b[0] === id && g.b[1] === port);
 const q = into(u.id, "q"); if (q) return (by(q.a[0]) || {}).tag || "?";
 if (u.type === "furnace" && u.p.fuel) {
  let id = u.id, port = "fuel";
  for (let i = 0; i < 20; i++) {
   const st = fs.streams.find(s => s.b[0] === id && s.b[1] === port), a = st && by(st.a[0]); if (!a) break;
   if (a.type === "valve") { const g = into(a.id, "op"); if (g) return (by(g.a[0]) || {}).tag || "?" }
   if (!TYPES[a.type] || !TYPES[a.type].inline) break; id = a.id; port = "in";
  }
 }
 return "";
}

/** The built-in control is on and has a set point. */
export function autoOn(e) {
 const sp = e.p.Tsp, on = e.p.ctl === "T" && !e.s.ext && sp !== null && sp !== undefined && isFinite(sp);
 if (!on) { delete e.s.dem; delete e.s.I } return on;
}

/** One step of the demand. ff: feedforward %; err: error in °C, positive when more duty is needed;
    gi: % of duty per °C (inverse process gain, 0 = no trim); tau: time constant s; kp: % per °C (tanks). */
export function trimDem(e, ff, err, gi, tau, dt, kp = 0) {
 const z = e.s; ff = lim(ff, 0, 100); const P = lim(kp * err, -100, 100);
 let I = z.I || 0; if (!z.hold && gi > 0 && Math.abs(err) < 10) I += err * gi * dt / (4 * Math.max(10, tau));
 z.I = lim(I, -ff - P, 100 - ff - P); z.dem = lim(ff + P + z.I, 0, 100);
}

/** Heater or furnace: outlet temperature Tout from inlet Tin at flow F. */
export function autoHeat(e, F, Tin, Tout, cp, dt, tau) {
 if (!autoOn(e)) return; const c = cp || 4.18, Qm = Math.max(1, e.p.Qmax), sp = e.p.Tsp, fl = F > 0.02;
 trimDem(e, fl ? F * c * (sp - Tin) / Qm * 100 : 0, sp - Tout, fl ? 100 * c * F / Qm : 0, tau, dt);
}

/** Cooler: T → T − (T − Tcw)·eff·f·q. f: fault factor. */
export function autoCool(e, Tin, Tout, f, dt, tau) {
 if (!autoOn(e)) return; const G = (Tin - e.p.Tcw) * e.p.eff * f / 100, sp = e.p.Tsp;   // °C per % of duty
 trimDem(e, G > 1e-6 ? (Tin - sp) / G : 0, Tout - sp, G > 1e-6 ? 1 / G : 0, tau, dt);
}

/** Heated tank: contents T, volume V, inflow Fin at mixed temperature Tin. Proportional action closes the loop in about 60 s. */
export function autoTank(u, Fin, Tin, cp, V, dt) {
 if (!autoOn(u)) return; const c = cp || 4.18, Qm = Math.max(1, u.p.Qmax), sp = u.p.Tsp;
 trimDem(u, Fin > 1e-3 ? Fin * c * (sp - Tin) / Qm * 100 : 0, sp - u.s.T, Fin > 1e-3 ? 100 * c * Fin / Qm : 0, V / Math.max(1e-3, Fin), dt, 100 * c * V / (Qm * 60));
}
