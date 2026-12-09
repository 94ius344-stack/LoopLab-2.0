/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Control performance from the recorded trend history (no DOM).
   hist: [{t, v:{"<id>:pv": %, "<id>:sp": %, "<id>:op": %, "<id>:tx": %}}] sampled every 0.5 s, values in % of range.
   All error measures are in % of the transmitter span, so loops with different units can be compared. */

/** Metrics for one controller over [t0, t1]. */
export function loopMetrics(hist, id, t0 = -Infinity, t1 = Infinity) {
 const P = hist.filter(h => h.t >= t0 && h.t <= t1 && isFinite(h.v[id + ":pv"]) && isFinite(h.v[id + ":sp"]));
 if (P.length < 2) return null;
 let iae = 0, ise = 0, emax = 0, travel = 0, reversals = 0, lastDir = 0, inBand = 0, over = 0;
 for (let i = 1; i < P.length; i++) {
  const a = P[i - 1], b = P[i], dt = b.t - a.t; if (!(dt > 0)) continue;
  const e = b.v[id + ":pv"] - b.v[id + ":sp"]; iae += Math.abs(e) * dt; ise += e * e * dt; emax = Math.max(emax, Math.abs(e));
  if (Math.abs(e) <= 2) inBand += dt;
  const o0 = a.v[id + ":op"], o1 = b.v[id + ":op"];
  if (isFinite(o0) && isFinite(o1)) { const d = o1 - o0; travel += Math.abs(d); const dir = Math.abs(d) < 0.05 ? 0 : Math.sign(d); if (dir && lastDir && dir !== lastDir) reversals++; if (dir) lastDir = dir }
 }
 /* overshoot: after the last set-point change, largest excursion past the new set point, as % of the step */
 let k = 0, settle = null; for (let i = 1; i < P.length; i++) if (Math.abs(P[i].v[id + ":sp"] - P[i - 1].v[id + ":sp"]) > 0.5) k = i;
 if (k > 0) { const sp0 = P[k - 1].v[id + ":sp"], sp1 = P[k].v[id + ":sp"], step = sp1 - sp0;
  for (let i = k; i < P.length; i++) { const past = (P[i].v[id + ":pv"] - sp1) * Math.sign(step); over = Math.max(over, past) }
  over = Math.abs(step) > 0.5 ? over / Math.abs(step) * 100 : 0;
  // settling time: from the set-point change until PV last leaves the band ±max(2 % of the step, 0.5 % of span);
  // null while it is still outside the band at the end of the window (not settled yet)
  const band = Math.max(0.02 * Math.abs(step), 0.5); let lastOut = -1;
  for (let i = k; i < P.length; i++) if (Math.abs(P[i].v[id + ":pv"] - sp1) > band) lastOut = i;
  settle = lastOut === P.length - 1 ? null : lastOut < 0 ? 0 : P[lastOut + 1].t - P[k].t }
 const span = P[P.length - 1].t - P[0].t;
 return { span, iae, ise, emax, travel, reversals, inBand: span > 0 ? inBand / span * 100 : 0, overshoot: k > 0 ? over : null, settle: k > 0 ? settle : null, spStep: k > 0 }
}
export const METRIC_LABELS = { iae: "IAE (%·s)", ise: "ISE (%²·s)", emax: "Max error (%)", overshoot: "Overshoot (% of SP step)", settle: "Settling time, ±2 % (s)", inBand: "Time within ±2 % (%)", travel: "Valve travel (%)", reversals: "OP reversals" };

/** CSV of the history in engineering units. cols: [{key, label, conv(pct) → value}] */
export function toCSV(hist, cols, t0 = -Infinity) {
 const q = s => /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
 const rows = [["time_s", ...cols.map(c => q(c.label))].join(",")];
 for (const h of hist) { if (h.t < t0) continue; rows.push([h.t.toFixed(1), ...cols.map(c => { const v = h.v[c.key]; return v === undefined || v === null || !isFinite(v) ? "" : String(+c.conv(v).toPrecision(6)) })].join(",")) }
 return rows.join("\r\n") + "\r\n"
}
