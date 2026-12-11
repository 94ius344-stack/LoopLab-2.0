/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Scenario permissions. A policy is plain data, so an exam file can carry it:
     { ops: [operation keys], add: [addition groups], maint: true|false, lock: [tags] }
   ops    what may be changed on the original plant while it runs (OPS)
   add    what may be added (ADDS). Added items belong to the student: they can be set up, moved and removed
   maint  the field crew may be sent to equipment: only in exam files made before 2.0.0-beta.2; new work has it off
   lock   original units that may not be operated or worked on at all
   Assignments (exam format 3) may add:
     edit   true: the student may remove, move and redesign the original plant, except units in keep and lock
     keep   original units that must stay as designed, but may be operated as ops allows
     pipes  true (with edit): the original pipes may be removed and redrawn, so that new equipment fits in. Only a pipe between two units in lock stays
     max    { unit type: how many of it may be added } (0 = none; absent = no limit)
     budget { cap, cur, price: { unit type: cost } } for added equipment
     see    true: process values are shown everywhere, not only where an instrument measures them
   Without edit, everything on the sheet when the scenario starts is protected: it cannot be deleted, moved, renamed, rewired or
   re-configured, whatever the policy says. No policy (null) means no restrictions: the sandbox.
   Every function returns "" when the action is allowed, or the reason it is not. */

import { TYPES } from "../core/types.js";

export const OPS = {
 sp: "Set points and ratios",
 mode: "Controller modes (MAN, AUTO, CAS)",
 op: "Controller outputs and hand stations",
 tune: "PID tuning",
 autotune: "Auto-tune",
 valve: "Valves without a controller",
 pump: "Pumps, compressors and stirrers",
 heat: "Heater, furnace and cooler duty",
 feed: "Feed and product conditions",
 safety: "Trip bypass, trip reset and ESD",
 alarm: "Alarm limits and settings",
 pause: "Pause the process",
 speed: "Simulation speed",
 auto: "Built-in temperature control of heat equipment"
};
export const ADDS = {
 inst: "Instruments",
 ctl: "Controllers and signal blocks",
 aux: "Valves, pumps, exchangers, piping",
 plant: "Vessels, feeds and products"
};
const ALL_OPS = Object.keys(OPS);
/** Starting point for a new exam. Feeds are off: otherwise a disturbance can simply be typed away. */
export const EXAM_DEFAULT = { ops: ["sp", "mode", "op", "tune", "valve", "pump", "heat", "safety", "pause", "speed"], add: ["inst", "ctl"], maint: false, lock: [] };
/** Format 1 exams: what the student could change then. */
export const EXAM_V1 = { ops: ALL_OPS.filter(k => k !== "alarm" && k !== "autotune" && k !== "auto"), add: [], maint: true, lock: [] };

const F = {
 pid: { sp: "sp", mode: "mode", op: "op", kc: "tune", ti: "tune", td: "tune", action: "tune", cm: "tune", trk: "tune", nosp: "sp" },
 ratio: { R: "sp" }, hic: { op: "op" }, valve: { open: "valve" }, pump: { on: "pump", spd: "pump" }, comp: { on: "pump", spd: "pump" },
 heater: { q: "heat", ctl: "auto", Tsp: "auto" }, furnace: { q: "heat", ctl: "auto", Tsp: "auto" }, cooler: { q: "heat", ctl: "auto", Tsp: "auto" }, tank: { q: "heat", heater: "heat", ctl: "auto", Tsp: "auto" }, cstr: { on: "pump", spd: "pump" },
 feed: { F: "feed", P: "feed", T: "feed" }, product: { P: "feed" }, trip: { byp: "safety" }, esd: { on: "safety" },
 tx: { hh: "alarm", h: "alarm", l: "alarm", ll: "alarm", adb: "alarm", adl: "alarm", aof: "alarm", prh: "alarm", prhh: "alarm", act: "alarm", sup: "alarm", aos: "alarm", damp: "tune" }
};
const STATE_OP = { I: "op", shed: "mode", tr: "safety" };
/** Operation key behind a parameter (w "p") or state field (w "s") of a unit type; null = design value. */
export const opOf = (type, f, w = "p") => w === "s" ? STATE_OP[f] || null : (F[type] && F[type][f]) || null;

const INST = ["tx"], CTL = ["pid", "hic", "sum", "gain", "ratio", "split", "diff", "sel", "ll", "trip", "esd", "logic", "dead", "rlim", "wave", "onoff"], PLANT = ["tank", "cstr", "drum", "feed", "product"];
export const addGroup = type => INST.includes(type) ? "inst" : CTL.includes(type) ? "ctl" : PLANT.includes(type) ? "plant" : "aux";

const no = what => `${what} is not allowed in this scenario`;
/** May this kind of operation be used at all? */
export const canOp = (pol, key) => !pol || pol.ops.includes(key) ? "" : no(OPS[key]);
/** May field f of an original unit be changed? */
export function canSet(pol, u, f, w) {
 if (!pol) return "";
 const k = opOf(u.type, f, w); if (!k) return `${u.tag} is part of the original plant: its design cannot be changed`;
 if (pol.lock.includes(u.tag)) return `${u.tag} may not be operated in this scenario`;
 if (w === "s" && f === "I" && pol.ops.includes("mode")) return "";      // a bumpless mode change sets the integral
 return canOp(pol, k)
}
export const canAdd = (pol, type) => !pol || pol.add.includes(addGroup(type)) ? "" : no(`Adding ${ADDS[addGroup(type)].toLowerCase()}`);
export const canMaintain = (pol, u) => !pol ? "" : !pol.maint ? no("Field work") : pol.lock.includes(u.tag) ? `${u.tag} may not be worked on in this scenario` : "";

/** Driving an input of an original unit needs the same permission as operating it by hand. */
const PORT_OP = { op: { valve: "valve", pump: "pump", comp: "pump", cstr: "pump" }, q: "heat", ts: "safety", sp: "sp", r: "sp" };
function portOp(u, port) { const o = PORT_OP[port]; return (o && typeof o === "object" ? o[u.type] : o) || "tune" }
/** May a pipe (k "p") or signal (k "s") be added from unit a to port bp of unit b? own(id) tells added units. */
export function canLink(pol, k, a, b, bp, own, taken) {
 if (!pol) return "";
 if (!pol.edit && !own(a.id) && !own(b.id)) return "Both ends belong to the original plant: it cannot be rewired";
 if (taken) return "That port already has an original connection";
 const ends = [a, b].filter(u => !own(u.id)); if (k === "p" && pol.edit && pol.pipes && !(pol.lock.includes(a.tag) && pol.lock.includes(b.tag))) return ""; for (const u of ends) if (pol.lock.includes(u.tag) && !(k === "s" && u === a)) return `${u.tag} may not be changed in this scenario`;
 if (k === "p") return pol.edit || pol.add.includes("aux") || pol.add.includes("plant") ? "" : no("Adding pipes");
 if (!pol.edit && !pol.add.includes("ctl") && ![a, b].every(u => own(u.id) || u.type === "tx")) return no("Adding signals");
 return own(b.id) ? "" : canOp(pol, portOp(b, bp))
}

/** Checks a policy read from a file. Returns a list of problems. */
export function checkPolicy(p, tags) {
 const e = []; if (!p || typeof p !== "object") return ["Permissions are missing"];
 if (!Array.isArray(p.ops) || p.ops.some(k => !OPS[k])) e.push("Permissions: unknown operation");
 if (!Array.isArray(p.add) || p.add.some(k => !ADDS[k])) e.push("Permissions: unknown equipment group");
 if (typeof p.maint !== "boolean") e.push("Permissions: field work must be on or off");
 if (!Array.isArray(p.lock) || p.lock.some(t => !tags.includes(t))) e.push("Permissions: locked unit not found");
 if (p.edit !== undefined && typeof p.edit !== "boolean") e.push("Permissions: editing must be on or off");
 if (p.pipes !== undefined && typeof p.pipes !== "boolean") e.push("Permissions: changing pipes must be on or off");
 if (p.keep !== undefined && (!Array.isArray(p.keep) || p.keep.some(t => !tags.includes(t)))) e.push("Permissions: protected unit not found");
 if (p.max !== undefined && (!p.max || typeof p.max !== "object" || Object.entries(p.max).some(([k, n]) => !Object.hasOwn(TYPES, k) || !(Number.isInteger(n) && n >= 0)))) e.push("Permissions: the number of items must be 0 or more");
 if (p.budget !== undefined && (!p.budget || !(p.budget.cap >= 0) || !p.budget.price || typeof p.budget.price !== "object" || Object.entries(p.budget.price).some(([k, n]) => !Object.hasOwn(TYPES, k) || !(Number.isFinite(n) && n >= 0)))) e.push("Budget: enter a limit and prices of 0 or more");
 return e
}
/** Short lines for the student: what may be done here. */
export function describe(p) {
 const low = s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
 if (!p) return ["No restrictions"];
 const L = [`Operate: ${p.ops.filter(k => k !== "pause" && k !== "speed").map(k => low(OPS[k])).join(", ") || "nothing"}`];
 L.push(`Add: ${p.add.map(k => low(ADDS[k])).join("; ") || "nothing"}`);
 if (p.maint) L.push("Field crew: available");
 if (p.edit) L.push(`Change the original plant: yes${(p.keep || []).length ? `, except ${p.keep.join(", ")}` : ""}`); if (p.edit && p.pipes) L.push("Remove and redraw pipes: yes");
 const M = Object.entries(p.max || {}); if (M.length) L.push(`At most: ${M.map(([k, n]) => `${n} × ${low(TYPES[k].n)}`).join(", ")}`);
 if (p.budget) L.push(`Budget for new equipment: ${p.budget.cap}${p.budget.cur ? ` ${p.budget.cur}` : ""}`);
 if (p.lock.length) L.push(`Locked: ${p.lock.join(", ")}`);
 if (!p.ops.includes("pause")) L.push("The process cannot be paused");
 return L
}
