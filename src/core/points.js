/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Points: every value of a unit that can be used in an event condition or an assignment objective.
   A point is named by tag and key, so it does not depend on ids or layout. Values are read from the simulation state.
   valueAt returns undefined when the unit does not exist or the value is not available; it never guesses. */
import { PATM, VARS, pHOf, concVar, concKey } from "./constants.js";
import { SUBSTANCES } from "./substances.js";
import { reactionOf, speciesOf, quality } from "./reactions.js";
import { byTag, vmax } from "./model.js";
import { levelOf } from "./types.js";
import { srcOf, info, fromPct, speciesIn } from "./compile.js";
import { equip } from "../equipment/registry.js";

const P = (k, l, u, d = 1) => ({ k, l, u, d });
const FLOW = P("F", "Flow", "L/s", 2), T = P("T", "Temperature", "°C"), PR = P("P", "Pressure", "barg", 2), PH = P("pH", "pH", "", 2), X = P("x", "Composition", "%"), RUN = P("run", "Running (1 or 0)", "", 0);
const LIST = {
 feed: [FLOW, PR, T], product: [FLOW, T, PH, X, PR], tank: [P("L", "Level", "%"), P("V", "Volume", "L", 0), T, PH, X, P("spill", "Overflow so far", "L", 0)], drum: [PR, T],
 cstr: [P("L", "Level", "%"), P("V", "Volume", "L", 0), T, P("Tj", "Jacket temperature", "°C"), PH, P("conv", "Conversion", "%"), P("yld", "Yield", "%"), P("sel", "Selectivity", "%"), P("pur", "Purity of the product", "mol %"), P("Qr", "Heat made by the reaction", "kW", 0), P("Qj", "Heat taken by the jacket", "kW", 0), RUN, P("spd", "Stirrer speed", "%", 0), P("spill", "Overflow so far", "L", 0)],
 mixer: [PR, T, PH, X], splitter: [PR, T, PH, X], valve: [P("open", "Position", "%", 0), FLOW], psv: [P("open", "Opening", "%", 0), FLOW],
 pump: [RUN, FLOW, P("spd", "Speed", "%", 0)], comp: [RUN, FLOW, P("spd", "Speed", "%", 0)], filter: [P("dP", "Pressure drop", "bar", 2), FLOW],
 hx: [P("Q", "Duty", "kW", 0), P("tO", "Tube outlet", "°C"), P("sO", "Shell outlet", "°C")], heater: [P("Q", "Duty", "kW", 0), P("To", "Outlet temperature", "°C")], furnace: [P("Q", "Duty", "kW", 0), P("To", "Outlet temperature", "°C"), P("Th", "Temperature in the tubes", "°C"), P("fuel", "Fuel flow", "L/s", 2), P("flame", "Flame (1 or 0)", "", 0)], cooler: [P("To", "Outlet temperature", "°C")],
 pid: [P("pv", "Measured value", ""), P("sp", "Set point", ""), P("err", "Deviation from set point", "% of span"), P("op", "Output", "%", 0), P("auto", "In AUTO or CAS (1 or 0)", "", 0)],
 column: [P("Tt", "Top tray temperature", "°C"), P("Tc", "Control tray temperature", "°C"), P("Tb", "Bottom temperature", "°C"), P("LD", "Reflux drum level", "%"), P("LB", "Bottom level", "%"), P("xD", "Alcohol in the distillate (ethanol + methanol)", "mol %", 2), P("xB", "Alcohol in the bottoms (ethanol + methanol)", "mol %", 3), P("Qr", "Reboiler duty", "kW", 0), P("Qc", "Condenser duty", "kW", 0), P("Vb", "Boil-up", "mol/s", 2), P("R", "Reflux", "L/s", 3), P("Fs", "Vapour load (F-factor)", "Pa^0.5", 2), P("vent", "Vented so far", "mol", 1)],
 ctower: [P("lvl", "Basin level", "%"), P("T", "Basin temperature", "°C"), P("Tw", "Water leaving the fill", "°C"), P("range", "Range (in − out of the fill)", "K"), P("approach", "Approach to wet bulb", "K"), P("Q", "Heat rejected", "kW", 0), P("E", "Evaporation", "L/s", 3), P("evap", "Evaporated so far", "L", 0), P("fanp", "Fan speed", "%", 0), PH],
 pfr: [P("Tout", "Outlet temperature", "°C"), P("Tmax", "Hot spot temperature", "°C"), P("zmax", "Hot spot position, % of the length", "%", 0), P("conv", "Conversion", "%"), P("Qr", "Heat made by the reaction", "kW", 1), P("Qc", "Heat taken by the cooling water", "kW", 1), P("Tcout", "Cooling water out", "°C"), P("tau", "Residence time", "s", 0)],
 trip: [P("act", "Activated (1 or 0)", "", 0)], esd: [P("act", "Activated (1 or 0)", "", 0)], logic: [P("act", "True (1 or 0)", "", 0)]
};
/** Points of a unit: [{k, l, u, d}]. A transmitter offers its reading, and the true value behind it. With the sheet, vessels and
    products offer every substance on it, also before the first run. */
export function pointsOf(u, fs) {
 if (u.type === "tx") { const V = VARS[u.p.v] || VARS.F; return [P("v", `${V.n} reading`, V.u, V.d), P("tv", `${V.n}, true value`, V.u, V.d), P("alm", "In alarm (1 or 0)", "", 0)] }
 const L = LIST[u.type] || []; if (!["cstr", "tank", "product", "ctower"].includes(u.type)) return L;
 const R = reactionOf(u), K = fs ? speciesIn(fs) : R ? speciesOf(R) : u.s && u.s.cq ? Object.keys(u.s.cq) : []; return K.length ? [...L, ...K.map(k => P(concVar(k), `${SUBSTANCES[k].s} concentration`, "mol/L", 3))] : L
}
export const pointOf = (u, k) => pointsOf(u).find(p => p.k === k) || (["cstr", "tank", "product"].includes(u.type) && SUBSTANCES[concKey(k)] ? P(k, `${SUBSTANCES[concKey(k)].s} concentration`, "mol/L", 3) : undefined);
const num = v => typeof v === "number" && isFinite(v) ? v : undefined;
const bit = v => v ? 1 : 0;

export function valueOf(cmp, u, k) {
 const s = u.s || {}, io = cmp.io[u.id] || { ins: [], outs: [] }, sum = L => L.reduce((a, g) => a + g.F, 0);
 switch (u.type) {
  case "tx": return k === "alm" ? bit(s.alm) : num(k === "tv" ? s.tv : s.bad ? undefined : s.v);
  case "feed": return k === "F" ? sum(io.outs) : k === "P" ? (io.outs[0] ? num(io.outs[0].items[0].st.s.P - PATM) : undefined) : num(u.p.T);
  case "product": {
   if (k === "P") return u.p.P; const F = sum(io.ins); if (k === "F") return io.ins.length ? F : undefined; if (!(F > 1e-6)) return undefined;
   const g = io.ins.find(x => x.F > 0); if (concKey(k)) return g.out.cq && g.out.cq[concKey(k)] || 0; return k === "T" ? g.out.T : k === "pH" ? pHOf(g.out.c) : g.out.x * 100 }
  case "cstr": if (k === "L") return num(s.V / vmax(u) * 100); if (k === "pH") return num(pHOf(s.c)); if (k === "run") return bit(s.spd > 1); if (concKey(k)) return s.cq && s.cq[concKey(k)] || 0; if (["conv", "yld", "sel", "pur"].includes(k)) { const R = reactionOf(u); return R ? num(quality(R, s.cq || {})[k]) : undefined } return num(s[k]);
  case "ctower": if (concKey(k)) return s.cq && s.cq[concKey(k)] || 0; return k === "pH" ? num(pHOf(s.c)) : num(s[k]);
  case "tank": if (concKey(k)) return s.cq && s.cq[concKey(k)] || 0; return k === "L" ? num(levelOf(u)) : k === "V" ? num(s.V) : k === "T" ? num(s.T) : k === "pH" ? num(pHOf(s.c)) : k === "x" ? num(s.x * 100) : s.spill || 0;
  case "drum": case "mixer": case "splitter": return k === "P" ? num(s.P - PATM) : k === "T" ? num(s.T) : k === "pH" ? num(pHOf(s.c)) : num(s.x * 100);
  case "pump": case "comp": return k === "run" ? bit((s.out && s.out.rs) > 50) : num(k === "spd" ? s.spd : s.F || 0);
  case "furnace": if (k === "fuel") return u.p.fuel ? num(s.fuel || 0) : undefined; if (k === "flame") return bit((s.out && s.out.fl) > 50); if (k === "To") { const o = cmp.outS[u.id + ":out"]; return o ? num(o.s.T) : undefined } return num(k === "Th" ? s.Th : s.Q);
  case "heater": case "cooler": if (k === "To") { const o = cmp.outS[u.id + ":out"]; return o ? num(o.s.T) : undefined } return num(k === "Th" ? s.Th : s.Q);
  case "pid": { if (k === "auto") return bit(u.p.mode !== "MAN"); if (u.p.nosp && (k === "sp" || k === "err")) return undefined; if (k === "op" || k === "sp") return num(u.p[k]); if (s.pv === undefined) return undefined; return k === "err" ? Math.abs(s.pv - s.spP) : num(fromPct(info(cmp, srcOf(cmp, u, "pv")), s.pv)) }
  case "column": { const m = equip("column"), pm = cmp.model && cmp.model.pH, at = { Tt: "top", Tc: "ctl", Tb: "bot" }; if (!s.st) return undefined;
   if (at[k]) return num(m.read(u, "T", at[k], pm)); if (k === "LD" || k === "LB") return num(s[k]);
   if (k === "xD" || k === "xB") { const w = k === "xD" ? "drum" : "bot"; return num(m.read(u, "y:etoh", w, pm) + m.read(u, "y:meoh", w, pm)) } return num(s[k]) }
  case "trip": return bit(s.tr && !u.p.byp);
  case "esd": return bit(u.p.on);
  case "logic": return bit((s.out && s.out.out) > 50);
 }
 return num(s[k])
}
export function valueAt(fs, cmp, tag, k) { const u = byTag(fs, tag); return u && pointOf(u, k) ? valueOf(cmp, u, k) : undefined }
/** Unit of a point, for display: controllers take the unit of what they measure. */
export function unitOf(cmp, u, k) { const p = pointOf(u, k); return !p ? "" : u.type === "pid" && (k === "pv" || k === "sp") ? info(cmp, srcOf(cmp, u, "pv")).u : p.u }
