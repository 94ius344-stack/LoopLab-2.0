/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Tubular reactor and cooling tower in the inspector. Only values the engine calculates (equipment/pfr.js, equipment/ctower.js). */
import { fmt } from "./state.js";
import { fq, fv, un } from "./units.js";
import { esc } from "./symbols.js";
import { SUBSTANCES } from "../core/substances.js";
import { reactionOf } from "../core/reactions.js";
import { H, bar } from "./inspector.js";

/** Basin, fill and air of a cooling tower. */
export function ctowerHTML(u) {
 const z = u.s; if (z.V === undefined) return "";
 const h = `<div class="hero">${H("BASIN", fmt(z.lvl, 1), "%") + H("COLD WATER", fv("T", z.T, 1), un("T")) + H("RANGE", fmt(z.range, 1), "K") + H("APPROACH", fmt(z.approach, 1), "K")}</div>${bar(z.lvl, "pv")}`;
 const R = [], ad = (l, v) => R.push(`<tr><td>${l}</td><td class="n">${v}</td></tr>`);
 ad("Warm water in", z.L > 1e-6 ? `${fq("F", z.L, 2)} at ${fq("T", z.Tin, 1)}` : "none"); ad("Water leaving the fill", fq("T", z.Tw, 1)); ad("Heat rejected", fq("Q", z.Q, 0));
 ad("Fan", `${fmt(z.fanp, 0)} %, air ${fmt(z.G, 1)} kg/s`); if (z.L > 1e-6) { ad("Air leaves saturated at", fq("T", z.Tair, 1)); ad("NTU, effectiveness", `${fmt(z.ntu, 2)}, ${fmt((z.eps || 0) * 100, 0)} %`) }
 ad("Evaporation", `${fq("F", z.E, 3)} (${z.L > 1e-6 ? fmt(z.E / z.L * 100, 2) : "0"} % of the water)`); ad("Evaporated so far", fq("V", z.evap, 0)); ad("Drift so far", fq("V", z.drift, 1));
 const W = []; if ((z.fanp || 0) < 1) W.push("Fan stopped: only natural draft moves air through the fill."); if (z.empty) W.push("Basin empty: add make-up water."); if (z.over) W.push("Basin overflowing.");
 return h + W.map(t => `<p class="note mu">${esc(t)}</p>`).join("") + `<div class="sub">TOWER</div><table class="kv ct">${R.join("")}</table>`
}

/** Hero and profile of a tubular reactor. */
export function pfrHTML(u) {
 const z = u.s; if (!z.Tp) return "";
 const h = `<div class="hero">${H("OUT", fv("T", z.Tout, 1), un("T")) + H("HOT SPOT", fv("T", z.Tmax, 1), un("T")) + H("AT", fmt(z.zmax, 0), "% of length") + (z.conv !== undefined ? H("CONVERSION", fmt(z.conv, 1), "%") : "")}</div>`;
 const R = [], ad = (l, v) => R.push(`<tr><td>${l}</td><td class="n">${v}</td></tr>`);
 ad("Heat made by the reaction", fq("Q", z.Qr, 1)); ad("Heat to the cooling water", fq("Q", z.Qc, 1)); ad("Cooling water", `${fq("F", z.Fc || 0, 3)}, out at ${fq("T", z.Tcout, 1)}`);
 ad("Residence time", z.tau !== undefined ? `${fmt(z.tau, 0)} s` : "no flow");
 const W = []; if (z.Tmax > 95) W.push("Hot spot near the boiling point of water. The model keeps the liquid in the tube; a real tube needs the pressure for it.");
 if (!reactionOf(u)) W.push("No reaction chosen: the tube only heats or cools the liquid.");
 const K = reactionOf(u) && reactionOf(u).key, zi = z.z, ki = zi && K ? zi.sp.indexOf(K) : -1, N = z.Tp.length, every = Math.max(1, Math.round(N / 10)), rows = [];
 for (let i = 0; i < N; i += every) {
  const j = Math.min(N - 1, i + every - 1), c = ki >= 0 ? zi.a[j][4 + ki] : undefined;
  rows.push(`<tr><td>${fmt((j + 1) / N * 100, 0)} %</td><td class="n">${fq("T", z.Tp[j], 1)}</td><td class="n">${fq("T", z.Tc[j], 1)}</td>${ki >= 0 ? `<td class="n">${fmt(c, 3)}</td>` : ""}</tr>`)
 }
 const head = `<tr><td>At</td><td class="n">Liquid</td><td class="n">Water</td>${ki >= 0 ? `<td class="n">${esc(SUBSTANCES[K].show || SUBSTANCES[K].s)}</td>` : ""}</tr>`;
 return h + W.map(t => `<p class="note mu">${esc(t)}</p>`).join("") + `<div class="sub">TUBE</div><table class="kv ct">${R.join("")}</table><div class="sub">PROFILE ALONG THE TUBE${ki >= 0 ? ", MOL/L" : ""}</div><table class="kv ct">${head}${rows.join("")}</table>`
}
