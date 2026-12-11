/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Mechanical-draft cooling tower with its basin (type "ctower").
   Warm water enters at the top (in), falls through the fill against the air the fan draws up, and collects in the basin,
   which works like an open tank: level, mixing, outlet by its head (out), make-up water (mk).
   Fill: effectiveness–NTU method for wet cooling towers (Jaber and Webb, J. Heat Transfer 111, 1989), with the air enthalpy as
   driving force (Merkel). Tower characteristic: KaV/L = c·(L/G)^−n (Merkel; n about 0.6), so NTU = KaV/G = c·(L/G)^(1−n).
     Cs = (h_s(Tw,in) − h_s(Twb)) / (Tw,in − Twb)     slope of the saturated-air enthalpy, linear over the range
     m* = G·Cs / (L·cpw)                              ε = (1 − e^(−NTU(1−m*))) / (1 − m*·e^(−NTU(1−m*)))
     Q  = ε·G·(h_s(Tw,in) − h_a,in)                   heat (sensible and latent) taken by the air, kW
   Air: G = Gmax · fan % (kg/s dry air); with the fan stopped a natural draft of nat % remains. Inlet air from its dry-bulb and
   wet-bulb temperature (psychrometric equation, ASHRAE Fundamentals). The air leaves saturated at the enthalpy it reached; the
   difference in humidity is the water evaporated: E = G·(w_out − w_in). Evaporation leaves the salts behind, so dissolved
   substances concentrate in the basin until the bleed (blowdown) and the make-up balance them: cycles of concentration.
   Drift (droplets carried off by the air) is drift % of the circulating water and takes its salts with it.
   Saturation pressure of water: Antoine, as physics/water.js. Moist air at 1.01325 bar; 1 kg/L water, cp 4.18.
   Not modelled: fill fouling, icing, plume, recirculation of exhaust air, wind, fan motor heat. */
import { PATM, clamp, cOf } from "../core/constants.js";
import { fill } from "../physics/psychrometrics.js";
import { toMix, fromMix } from "../core/models.js";
import { mixHoldup } from "../physics/holdup.js";
import { teq } from "../physics/water.js";

export const type = "ctower";
const CPW = 4.18;

/** Basin volume when full, L. */
const fullOf = p => p.area * p.height * 1000;

export function init(u, s, force) { if (!(force || s.V === undefined)) return; s.V = u.p.L0 / 100 * fullOf(u.p); s.T = u.p.T0; s.c = cOf(7); s.x = 0; delete s.cq }
export function reset(u, s) { Object.assign(s, { evap: 0, drift: 0, spill: 0, Q: 0, E: 0, Tw: s.T, G: 0, fanp: 0 }) }
/** Fan speed, %: the wired signal or the setting; it stops without electrical power. */
export function actuate(u, c) { const v = c.sig(u, "fan"); u.s.fanp = c.noPower ? 0 : clamp(v === undefined ? u.p.fan : v, 0, 100) }

/** Outlet at the bottom of the basin: its head. Inlets at atmospheric pressure. */
export const pOut = u => PATM + 0.0981 * u.s.V / (u.p.area * 1000);
export const pIn = () => PATM;

export function integrate(u, io, dt, pm, sp) {
 const s = u.s, p = u.p, chem = sp.length > 0;
 const hot = io.ins.filter(g => g.b.port === "in"), L = hot.reduce((a, g) => a + g.F, 0), Tin = L > 1e-9 ? hot.reduce((a, g) => a + g.F * teq(g.out), 0) / L : s.T;
 const G = p.Gmax * Math.max(s.fanp || 0, p.nat) / 100, r = fill(p, L, Tin, G), D = L * p.drift / 100;
 const { Fin, Fout, V } = mixHoldup(u, io, dt, pm, sp, Math.max(s.V, 20), (Fin, Fout) => Math.max(s.V + (Fin - Fout) * dt, Fin * dt, 1e-9));
 /* the air took Q from the falling water (its enthalpy includes the vapour, so E leaves no liquid heat behind); E left as vapour
    without salts, D as drift with salts and with the heat of the basin water */
 const V1 = Math.max(1e-9, s.V + (Fin - Fout) * dt), V2 = Math.max(1e-9, V1 - (r.E + D) * dt), k = (V1 - D * dt) / V2;
 s.T = (V1 * s.T - r.Q * dt / CPW - D * dt * s.T) / V2;
 if (chem && s.cq && k > 0 && isFinite(k)) { const e0 = toMix(pm, s.c, s.cq, s.T), q = {}; for (const key in s.cq) q[key] = s.cq[key] * k; s.cq = q; s.c = fromMix(pm, e0 * k, q, s.T); s.x *= k }
 s.V = V2; s.evap += r.E * dt; s.drift += D * dt;
 s.Q = r.Q; s.E = r.E; s.Tw = r.Tout; s.G = G; s.Tair = r.Tair; s.ntu = r.ntu; s.eps = r.eps; s.L = L; s.Tin = Tin;
 s.range = L > 1e-6 ? Tin - r.Tout : 0; s.approach = s.T - Math.min(p.Twb, p.Tdb);
 const Vm = fullOf(p); s.over = s.V >= Vm; if (s.V > Vm) { s.spill += s.V - Vm; s.V = Vm } if (s.V < 0) s.V = 0; s.empty = s.V <= 0.5;
 s.lvl = s.V / Vm * 100
}

export function guard(u, s, bad, conc) {
 if (!isFinite(s.V)) { s.V = 0; bad(u, "level") }
 if (!isFinite(s.T)) { s.T = 20; bad(u, "temperature") }
 if (!(isFinite(s.c) && isFinite(s.x))) { s.c = cOf(7); s.x = 0; bad(u, "pH or composition") }
 conc(u, s.cq)
}
