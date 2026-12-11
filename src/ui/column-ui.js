/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Distillation column in the inspector: the top, bottom and drum, warnings, and the tray profile. Only values the engine
   calculates (equipment/column.js). */
import { equip } from "../equipment/registry.js";
import { ui, fmt } from "./state.js";
import { fq, fv, un } from "./units.js";
import { esc } from "./symbols.js";
import { modelOf } from "../core/models.js";
import { SUBSTANCES } from "../core/substances.js";
import { H, bar } from "./inspector.js";

/** Warnings for the column now, in words. */
export function columnWarnings(u) {
 const z = u.s, W = [];
 if (z.flood) W.push(`Vapour load F-factor ${fmt(z.Fs, 2)} Pa^0.5: above 2.5 a sieve tray of this kind is near flooding. Lower the reboiler duty or raise the pressure.`);
 if (z.back) W.push("Liquid is backing up: the sump or a tray is full. Open the bottoms outlet.");
 if (z.dry) W.push("Reboiler dry: the sump is almost empty and the duty does not reach the liquid.");
 if (z.venting) W.push("Condenser overloaded: vapour that it cannot condense goes to the vent.");
 return W
}
/** Hero, warnings and tray profile of a column. */
export function columnHTML(u) {
 const z = u.s, m = equip("column"), pm = modelOf(ui.fs).pH; if (!z.st) return "";
 const T = at => m.read(u, "T", at, pm), al = at => m.read(u, "y:etoh", at, pm) + m.read(u, "y:meoh", at, pm);
 const h = `<div class="hero">${H("TOP", fv("T", T("top"), 1), un("T")) + H("BOTTOM", fv("T", T("bot"), 1), un("T")) + H("REBOILER", fv("Q", z.Qr, 0), un("Q")) + H("REFLUX", fv("F", z.R, 3), un("F"))}</div>`;
 const lv = `<div class="hero">${H("DRUM", fmt(z.LD, 1), "%") + H("SUMP", fmt(z.LB, 1), "%") + H("x DIST.", fmt(al("drum"), 1), "mol %") + H("x BOTTOMS", fmt(al("bot"), 2), "mol %")}</div>${bar(z.LB, "pv")}`;
 const W = `<p class="note mu">x: ethanol + methanol in the liquid, mol %.</p>` + columnWarnings(u).map(t => `<p class="note bad">${esc(t)}</p>`).join("");
 const R = [], ad = (l, v) => R.push(`<tr><td>${l}</td><td class="n">${v}</td></tr>`);
 ad("Condenser duty", fq("Q", z.Qc, 0)); ad("Boil-up", `${fmt(z.Vb, 2)} mol/s`); ad("Vapour load at the top", `F-factor ${fmt(z.Fs, 2)} Pa^0.5`);
 if (z.vent > 0.05) ad("Vented so far", `${fmt(z.vent, 1)} mol`); if (z.spill > 0.05) ad("Drum overfilled so far", fq("V", z.spill, 0));
 const nv = z.comps.filter(k => k !== "h2o" && k !== "etoh" && k !== "meoh"); if (nv.length) ad("Stay in the liquid", esc(nv.map(k => SUBSTANCES[k].s).join(", ")));
 const NS = z.st.length, rows = [];
 for (let j = 0; j < NS; j++) {
  const name = j === 0 ? "Drum" : j === NS - 1 ? "Sump" : `Tray ${j}${j === Math.round(u.p.nf) ? " (feed)" : ""}`, n = z.st[j].n; let t = 0; for (const v of n) t += v;
  const a = (k => { const i = z.comps.indexOf(k); return i >= 0 && t > 0 ? n[i] / t * 100 : 0 }); rows.push(`<tr><td>${name}</td><td class="n">${fq("T", z.st[j].T - 273.15, 1)}</td><td class="n">${fmt(a("etoh") + a("meoh"), 2)} %</td></tr>`)
 }
 return h + lv + W + `<div class="sub">COLUMN</div><table class="kv ct">${R.join("")}</table><div class="sub">TRAY PROFILE: LIQUID, ALCOHOL MOL %</div><table class="kv ct">${rows.join("")}</table>`
}
