/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* PID controller block (positional form, all signals in % of span).
   OP = I + Kc·e + D, with I += Kc·e·dt/Ti and derivative on PV, filtered with Tf = Td/10.
   - reverse action: e = SP − PV; direct: e = PV − SP
   - anti-windup: when OP saturates, I is back-calculated so OP sits exactly at the limit
   - MAN: OP is the operator's; I tracks so the switch to AUTO is bumpless; SP tracks PV (unless trk === false)
   - CAS: SP comes from the remote SP input
   - IMAN: when the secondary is not in CAS (or the final element is tripped), OP follows it (initialisation)
   - bad PV: sheds to MAN (s.shed)
   - p.nosp: no set point has been entered yet. The controller then stays in MAN; a remote set point in CAS counts as entered */
import { clamp } from "../core/constants.js";
import { sig, srcOf, info, toPct, fromPct } from "../core/compile.js";

/** No set point yet: neither typed nor received from a master controller. */
export const noSp = u => u.type === "pid" && u.p.nosp === true;
/** Why the controller cannot be put in this mode: "" or the reason. */
export const modeWhy = (u, m, remote) => noSp(u) && m !== "MAN" && !(m === "CAS" && remote) ? `${u.tag} has no set point. Enter SP first` : "";

export function evalPid(cmp, u, dt) {
 const s = u.s;
 if (u.fault && s.fon && (u.fault.k === "chold" || u.fault.k === "cfail")) { const x = sig(cmp, u, "pv"); s.pv = x; if (s.fop === undefined) s.fop = u.fault.k === "cfail" ? 0 : s.out && s.out.op !== undefined ? s.out.op : u.p.op; u.p.op = s.fop; s.I = s.fop; s.out = { op: s.fop }; return }   // the card has failed
 const pv = sig(cmp, u, "pv"), rsp = sig(cmp, u, "sp"), inf = info(cmp, srcOf(cmp, u, "pv")); s.pv = pv;
 if (u.p.nosp) { if (u.p.mode === "CAS" && rsp !== undefined) u.p.nosp = false; else u.p.mode = "MAN" }
 let spP; if (u.p.mode === "CAS" && rsp !== undefined) { spP = rsp; u.p.sp = +fromPct(inf, rsp).toFixed(4) } else spP = toPct(inf, u.p.sp); s.spP = spP;
 if (pv === undefined) { if (u.p.mode !== "MAN") { u.p.mode = "MAN"; s.shed = true } s.out = { op: u.p.op }; return }
 if (u.p.mode === "MAN" && u.p.trk !== false && rsp === undefined) { u.p.sp = +fromPct(inf, pv).toFixed(inf.d + 1); spP = pv; s.spP = pv }
 if (u.p.nosp) { spP = pv; s.spP = pv }
 const rev = u.p.action === "reverse"; let e = rev ? spP - pv : pv - spP; s.e = e;
 let iman = null; for (const g of (cmp.sigOut[u.id + ":op"] || [])) { const t = cmp.U[g.b[0]]; if (!t) continue; if (t.type === "pid" && g.b[1] === "sp" && t.p.mode !== "CAS") iman = t.s.spP; else if (t.s && t.s.trip) iman = u.p.op }
 s.iman = iman !== null && u.p.mode !== "MAN";
 if (u.p.mode === "MAN") { s.I = u.p.op - u.p.kc * e }
 else if (s.iman) { u.p.op = clamp(iman, 0, 100); s.I = u.p.op - u.p.kc * e }
 else {
  if (u.p.ti > 0) s.I += u.p.kc * e * dt / u.p.ti;
  // derivative on PV through a first-order filter (Tf = Td/10), so measurement noise does not kick the OP
  const dpv = s.lpv === undefined ? 0 : (pv - s.lpv) / dt; if (u.p.td > 0) s.df = (s.df || 0) + (dpv - (s.df || 0)) * Math.min(1, dt / (u.p.td / 10)); else s.df = 0;
  const d = u.p.td > 0 ? u.p.kc * u.p.td * s.df * (rev ? -1 : 1) : 0;
  let op = s.I + u.p.kc * e + d; if (op > 100 || op < 0) { op = clamp(op, 0, 100); s.I = op - u.p.kc * e - d } u.p.op = op;
  s.sat = (op >= 99.9 || op <= 0.1) ? (s.sat || 0) + dt : 0
 }
 s.lpv = pv; s.out = { op: u.p.op }
}
