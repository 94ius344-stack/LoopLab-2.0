/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Tank (type "tank"): engine behaviour. Definition (ports, defaults) is still TYPES.tank in core/types.js.
   dV/dt = Fin − Fout; perfectly mixed T, c, x, cp and concentrations (physics/holdup.js), density 1 kg/L; optional heater
   with its own temperature control; boils at 100 °C (open, atmospheric: excess sensible heat evaporates water, latent
   heat 2257 kJ/kg); overflow spills; a leak fault drains it. Outlet pressure: hydrostatic head 0.0981 bar per metre of
   water above the nozzle (out2 sits at 80 % depth); inlets are at atmospheric pressure.
   Shape (p.shape, core/vessel-shape.js): upright cylinder as in v1, horizontal cylinder, sphere or cone bottom. The level
   and the head follow the liquid height, so a horizontal or spherical tank fills fastest at half height.
   Closed tank (p.closed): a gas blanket held at Pb barg by its pressure regulator (padding and venting); Pb is added to
   every nozzle pressure, and the contents boil at the boiling point of water at that pressure (physics/water.js). */
import { PATM, cOf, clamp } from "../core/constants.js";
import { parseComp, baseOf } from "../core/substances.js";
import { pHOfE } from "../core/models.js";
import { vmax, depthOf } from "../core/types.js";
import { volAtLevel } from "../core/vessel-shape.js";
import { boilAt, latent } from "../physics/water.js";
import { failed } from "../core/faults.js";
import { autoTank } from "../core/autoctl.js";
import { mixHoldup } from "../physics/holdup.js";

export const type = "tank";

/** Contents at the start of a run, or when missing: the initial level, temperature, pH, tracer and composition. */
export function init(u, s, force) {
 if (!(force || s.V === undefined)) return;
 s.V = volAtLevel(u.p, u.p.L0); s.T = u.p.T0; s.c = cOf(u.p.pH0); s.x = u.p.x0;
 if (u.p.comp0) { s.cq = { ...parseComp(u.p.comp0) }; const e = baseOf(s.cq); if (e !== undefined) s.c = cOf(pHOfE(e)) } else delete s.cq
}
/** Start of a run: counters of what was lost. */
export function reset(u, s) { s.spill = 0; s.leak = 0; s.evap = 0 }

/** Heater duty: built-in temperature control, else the wired signal, else the set duty. */
export function actuate(u, c) {
 const d = u.p.heater ? c.auto(u) : undefined, v = !u.p.heater ? undefined : d !== undefined ? d : c.sig(u, "q");
 u.s.q = u.p.heater ? clamp(v === undefined ? u.p.q : v, 0, 100) : 0
}

/** Pressure at an outlet, bar(a). */
export const pOut = (u, g) => (u.p.closed ? PATM + u.p.Pb : PATM) + (u.p.shape && u.p.shape !== "v" ? 0.0981 * depthOf(u) : 0.0981 * u.s.V / (u.p.area * 1000)) * (g.a.port === "out2" ? 0.8 : 1);
/** Pressure at an inlet, bar(a): atmospheric, or the blanket pressure of a closed tank. */
export const pIn = u => u.p.closed ? PATM + u.p.Pb : PATM;

export function integrate(u, io, dt, pm, sp) {
 const s = u.s, chem = sp.length > 0;
 // mixing volume floored so an almost empty tank stays numerically stable
 const { Fin, Fout, aT, V } = mixHoldup(u, io, dt, pm, sp, Math.max(s.V, 20), (Fin, Fout) => Math.max(s.V + (Fin - Fout) * dt, Fin * dt, 1e-9));
 const cp = s.cp || 4.18;
 if (u.p.heater) { s.T += u.p.Qmax * s.q / 100 / (cp * V) * dt; autoTank(u, Fin, Fin > 1e-3 ? aT / Fin : s.T, cp, V, dt) }
 const Tb = u.p.closed ? boilAt(PATM + u.p.Pb) : 100, Lh = u.p.closed ? latent(Tb) : 2257;
 s.boil = s.T > Tb; if (s.boil) { const V0 = s.V; s.V = Math.max(0, s.V - (s.T - Tb) * cp * V / Lh); s.evap = (s.evap || 0) + V0 - s.V; s.T = Tb; if (chem && s.V > 20) for (const k of sp) s.cq[k] *= V0 / s.V }
 s.V += (Fin - Fout) * dt; if (u.fault && failed(u, "vleak")) { const l = Math.min(Math.max(0, s.V), u.fault.rate * dt); s.V -= l; s.leak = (s.leak || 0) + l }
 const Vm = vmax(u); s.over = s.V >= Vm; if (s.V > Vm) { s.spill = (s.spill || 0) + (s.V - Vm); s.V = Vm } if (s.V < 0) s.V = 0; s.empty = s.V <= 0.5
}

/** Non-finite values are reset and reported with bad(u, what); conc repairs concentrations. */
export function guard(u, s, bad, conc) {
 if (!isFinite(s.V)) { s.V = 0; bad(u, "level") }
 if (!isFinite(s.T)) { s.T = 20; bad(u, "temperature") }
 if (!(isFinite(s.c) && isFinite(s.x))) { s.c = 0; s.x = 0; bad(u, "pH or composition") }
 conc(u, s.cq)
}
