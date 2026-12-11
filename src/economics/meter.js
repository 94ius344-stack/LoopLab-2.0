/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Economic evaluation. Quantities are integrated over process time from what the simulation really moved:
     elec        kWh  pumps and compressors: flow × pressure rise ÷ efficiency; electric inline heaters: duty
     steam       kg   steam heaters: duty ÷ latent heat 2257 kJ/kg (steam itself is not simulated there)
     heat        kWh  vessel heaters and furnaces: duty delivered
     cool        kWh  coolers: heat removed (the cooler model has no water flow, so no water volume is claimed)
     in:<feed>   m³   liquid or gas drawn from that feed (chemicals, hot oil, cooling water, steam lines, raw material)
     out:<prod>  m³   sent to that product, flare or drain
     spill       m³   tank or reactor overflow
     jobs        —    repairs done by the field crew
   Nothing else is charged. Prices come from the instructor.
   econ: { cur, eff, items: [{k, l, price}], product: tag, gate, full?, zero?, ref?, base? }
     gate  share of time on specification below which the economic score is 0
     base  { cost, on, prod, t } the simulated baseline   ref  { cost, on, q?, note? } the instructor's solution */
export const LATENT = 2257, EFF = 0.7;
const R = { elec: ["Electricity", "kWh"], steam: ["Steam (from heater duty)", "kg"], heat: ["Furnace and vessel heat", "kWh"], cool: ["Cooling (heat removed)", "kWh"], spill: ["Overflow lost", "m³"], jobs: ["Field repairs", "jobs"] };
const isSteamH = u => u.type === "heater" && u.p.st === "steam";

/** What this flowsheet can be charged for: [{k, l, unit}]. */
export function resources(fs) {
 const L = [], has = f => fs.units.some(f), add = k => L.push({ k, l: R[k][0], unit: R[k][1] });
 if (has(u => u.type === "pump" || u.type === "comp" || (u.type === "heater" && !isSteamH(u)))) add("elec");
 if (has(isSteamH)) add("steam");
 if (has(u => u.type === "furnace" || (u.type === "tank" && u.p.heater))) add("heat");
 if (has(u => u.type === "cooler")) add("cool");
 for (const u of fs.units) if (u.type === "feed") L.push({ k: `in:${u.tag}`, l: `${u.tag} used`, unit: "m³" });
 for (const u of fs.units) if (u.type === "product") L.push({ k: `out:${u.tag}`, l: `Sent to ${u.tag}`, unit: "m³" });
 if (has(u => u.type === "tank" || u.type === "cstr")) add("spill");
 add("jobs"); return L
}
export const unitOf = k => R[k] ? R[k][1] : "m³";

export const createMeter = () => ({ q: {}, spill0: {} });
const add = (m, k, v) => { if (v > 0 && isFinite(v)) m.q[k] = (m.q[k] || 0) + v };
/** Adds one step of dt seconds. Call after the engine step. */
export function meterStep(fs, cmp, m, dt, eff = EFF) {
 const h = dt / 3600;
 for (const g of cmp.segs) {
  const F = g.F || 0; if (F <= 0) continue;
  if (g.a.u.type === "feed") add(m, `in:${g.a.u.tag}`, F * dt / 1000);
  if (g.b && g.b.u.type === "product") add(m, `out:${g.b.u.tag}`, F * dt / 1000);
  for (let i = 1; i < g.items.length - 1; i++) {
   const e = g.items[i].el; if (!e) continue; const a = g.items[i - 1].st, b = g.items[i + 1].st; if (!a || !b) continue;
   // bar × L/s = 0.1 kW
   if (e.type === "pump" || e.type === "comp") { if (e.p.on && !e.s.trip) add(m, "elec", Math.max(0, b.s.P - a.s.P) * F * 0.1 / eff * h) }
   else if (e.type === "cooler") add(m, "cool", (g.out.cp || 4.18) * F * (a.s.T - b.s.T) * h)
  }
 }
 for (const u of fs.units) {
  if (u.type === "heater") { const Q = u.s.Q || 0; if (isSteamH(u)) add(m, "steam", Q * dt / LATENT); else add(m, "elec", Q * h) }
  else if (u.type === "furnace") add(m, "heat", (u.s.Q || 0) * h);
  else if (u.type === "column") add(m, "heat", (u.s.Qr || 0) * h);   // reboiler duty
  else if (u.type === "tank" || u.type === "cstr") { if (u.p.heater) add(m, "heat", u.p.Qmax * (u.s.q || 0) / 100 * h); const s = u.s.spill || 0, p = m.spill0[u.id]; m.spill0[u.id] = s; if (p !== undefined) add(m, "spill", (s - p) / 1000) }
 }
}
/** Cost of the metered quantities at the instructor's prices. A resource that was not used costs nothing. */
export function costOf(econ, q) {
 const lines = econ.items.map(i => ({ k: i.k, l: i.l, unit: unitOf(i.k), qty: q[i.k] || 0, price: i.price, cost: (q[i.k] || 0) * i.price }));
 return { lines, total: lines.reduce((a, x) => a + x.cost, 0) }
}
const clamp01 = x => Math.max(0, Math.min(1, x));
/** Economic score, 0…1, with every factor shown.
      unit cost c = cost ÷ m³ of product delivered on specification;  reference cr likewise
      price part = 1 at c/cr ≤ full, 0 at c/cr ≥ zero, linear between
      score = price part × quality × production,  0 when quality < gate or containment was lost.
    run: { cost, on, prod, t (s), quality 0…1, unsafe } */
export function econScore(econ, run) {
 const R0 = econ.ref && econ.ref.cost > 0 && econ.ref.on > 0 ? econ.ref : null, B = econ.base, r = R0 || B;
 const full = econ.full ?? (R0 ? 1 : 0.8), zero = econ.zero ?? 2, out = { kind: R0 ? "reference" : "baseline", full, zero, quality: run.quality, gate: econ.gate };
 if (!r || !(r.cost > 0) || !(r.on > 0)) return { ...out, f: 0, why: "There is no reference cost to compare with" };
 out.cr = r.cost / r.on; out.on = r.on; out.c = run.on > 0 ? run.cost / run.on : null;
 // production is compared with 90 % of what the baseline plant made in the same time (t = the whole run, finished or not)
 out.prodF = B && B.prod > 0 && B.t > 0 ? clamp01(run.prod / (0.9 * B.prod * run.t / B.t || Infinity)) : 1;
 if (out.c === null) return { ...out, f: 0, price: 0, why: "No product was delivered on specification" };
 out.ratio = out.c / out.cr; out.price = clamp01((zero - out.ratio) / (zero - full));
 if (run.quality < econ.gate) return { ...out, f: 0, why: `Product was on specification ${Math.round(run.quality * 100)} % of the time; at least ${Math.round(econ.gate * 100)} % is needed before cost counts` };
 if (run.unsafe) return { ...out, f: 0, why: "Containment was lost (overflow, relief or rupture), so cost does not count" };
 return { ...out, f: out.price * run.quality * out.prodF, why: `${out.ratio.toFixed(2)} × the ${out.kind} cost per m³` }
}
/** Checks econ data from a file against the base sheet. */
export function checkEcon(e, fs) {
 const err = []; if (!e || typeof e !== "object") return ["Economic settings are missing"];
 const keys = resources(fs).map(r => r.k); if (!Array.isArray(e.items) || !e.items.length) err.push("Economics: add at least one cost category");
 (e.items || []).forEach(i => { if (!keys.includes(i.k)) err.push(`Economics: ${i.l || i.k} cannot be measured on this process`); else if (!(Number.isFinite(i.price) && i.price >= 0)) err.push(`Economics: enter a price for ${i.l}`) });
 if (!fs.units.some(u => u.type === "product" && u.tag === e.product)) err.push("Economics: choose the product");
 if (!(e.gate >= 0 && e.gate <= 1)) err.push("Economics: minimum quality must be 0–100 %");
 if (!(e.eff > 0 && e.eff <= 1)) err.push("Economics: pump efficiency must be above 0 and at most 100 %");
 const full = e.full ?? 0.8, zero = e.zero ?? 2; if (!(zero > full && full > 0)) err.push("Economics: the zero-marks cost must be above the full-marks cost");
 if (e.ref && !(e.ref.cost > 0 && e.ref.on > 0)) err.push("Economics: the reference solution needs a total cost and a product amount above 0");
 return err
}
