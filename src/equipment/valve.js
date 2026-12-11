/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Control and hand valve (type "valve"): engine behaviour. Definition (ports, defaults) is still TYPES.valve in core/types.js.
   Position: the op signal or the hand setting; on/off valves (xv) snap; check valves and orifices are always open.
   A trip, or a lost air supply on a valve with an actuator, sends it to its fail position. Faults act on the command.
   With the dynamic model the stem travels at its stroke time. Flow: G = Gmax · f(x) (physics/valves.js). */
import { clamp } from "../core/constants.js";
import { MANV } from "../core/types.js";
import { DYN } from "../core/models.js";
import { valveFault, failed } from "../core/faults.js";
import { vchar, valveDrop } from "../physics/valves.js";
import { toward } from "./common.js";

export const type = "valve";

/** Start of a run: the stem starts at its commanded position. */
export function reset(u, s) { delete s.open }

export function actuate(u, c) {
 const v = c.sig(u, "op"); let o = clamp(v === undefined ? u.p.open : v, 0, 100); if (u.p.st === "xv") o = o > 50 ? 100 : 0; if (u.p.st === "check" || u.p.st === "orifice") o = 100;
 const act = !MANV.has(u.p.st), cmd = u.s.trip || (act && (c.noAir || failed(u, "air"))) ? (u.p.fail === "FO" ? 100 : 0) : o, to = u.fault && u.s.fon ? valveFault(u, cmd) : cmd;
 u.s.open = c.dyn ? toward(u.s.open, to, 100 / Math.max(0.1, u.p.stroke ?? DYN.stroke), c.dt) : to
}

/** Flow coefficient now, L/s at 1 bar. */
export const restrict = e => e.p.Gmax * vchar(e);

/** Pressure drop at flow F, bar. */
export const drop = (e, F, g) => valveDrop(e, F, g);
