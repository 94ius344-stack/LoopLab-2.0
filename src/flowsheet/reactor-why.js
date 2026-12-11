/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* "Why?" of a reactor: what its present state says about conversion, heat and product. Every sentence is made from values the
   engine calculated in the last step; nothing is looked up by scenario. It explains, it does not say what to change.
   Result: [{ k, t title, m text }], the most important first. k names the cause, for tests. */
import { vmax } from "../core/model.js";
import { SUBSTANCES } from "../core/substances.js";
import { reactionOf, reactantsOf, quality } from "../core/reactions.js";
import { unmixed } from "../physics/reactor.js";

const N = k => SUBSTANCES[k].s, r3 = v => +(+v).toPrecision(3), kW = v => `${Math.round(v)} kW`;
const dur = s => s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${r3(s / 60)} min` : `${r3(s / 3600)} h`;

/** Mol/s of each substance that flows in now. */
export function feedRates(cmp, u) { const o = {}; for (const g of (cmp.io[u.id] || { ins: [] }).ins) for (const k in g.out && g.out.cq || {}) o[k] = (o[k] || 0) + g.F * g.out.cq[k]; return o }

export function whyReactor(cmp, u) {
 const s = u.s, R = reactionOf(u), out = [], add = (p, k, t, m) => out.push({ p, k, t, m }), V = s.V;
 if (!(V > 0.02 * vmax(u))) return [{ k: "empty", t: "Almost empty", m: "There is too little liquid to react or to cool." }];
 if (!R) return [{ k: "none", t: "No reaction chosen", m: "The contents only mix. Choose a reaction in Build mode." }];
 const c = s.cq || {}, q = quality(R, c), A = R.key, a = c[A] || 0, Fr = feedRates(cmp, u), nA = Fr[A] || 0, nB = R.with ? Fr[R.with] || 0 : 0, rates = R.steps.map((_, j) => s.r && s.r[j] || 0);
 const used = R.steps.reduce((x, st, j) => x - (st.nu[A] || 0) * rates[j], 0);                          // key reactant used now, mol/s
 const a0 = q.conv < 100 ? a / (1 - q.conv / 100) : a, gone = q.conv > 97, pool = unmixed(u), short = !!R.with && nA > 1e-9 && nB / nA < 0.97 * R.need;
 /* what is there to react */
 const miss = reactantsOf(R).filter(k => !(c[k] > 1e-6) && !(Fr[k] > 1e-9));
 if (miss.length) add(100, "missing", `No ${miss.map(N).join(", no ")}`, `${miss.map(N).join(" and ")} ${miss.length > 1 ? "are" : "is"} neither in the reactor nor in the feed, so nothing can react.`);
 else {
  if (pool > 15) add(95, "unmixed", "Feed is not mixed in", `${Math.round(pool)} % of the contents is feed that has not been mixed in. Reactants in different places do not meet. The stirrer runs at ${Math.round(s.spd || 0)} %.`);
  if (short) add(90, "short", `${N(R.with)} is short`, `The feeds bring ${r3(nB / nA)} mol ${N(R.with)} per mol ${N(A)}. The reaction needs ${R.need}. At most ${Math.round(100 * nB / nA / R.need)} % of the ${N(A)} can react.`);
  else if (R.with && nA > 1e-9 && nB / nA > 1.1 * R.need) add(40, "excess", `More ${N(R.with)} than needed`, `The feeds bring ${r3(nB / nA)} mol ${N(R.with)} per mol ${N(A)}. The reaction needs ${R.need}. ${r3(c[R.with] || 0)} mol/L ${N(R.with)} is left in the product.`);
  if (gone) add(60, "depleted", `${N(A)} is nearly used up`, `${r3(a)} mol/L is left. The reaction can only go as fast as new ${N(A)} comes in.`);
  else if (R.with && !short && (c[R.with] || 0) < 0.03 * R.need * a0) add(60, "depleted", `${N(R.with)} is nearly used up`, `${r3(c[R.with] || 0)} mol/L is left, so the rest of the ${N(A)} has nothing to react with.`);
  if (s.Fout > 1e-3 && used > 1e-12 && a > 1e-9 && q.conv < 85 && pool <= 15 && !short) {
   const tau = V / s.Fout, need = a * V / used;                                                         // time to use up what is there at the present speed
   if (need > 0.25 * tau) add(70, "time", "Too little time at this temperature", `The liquid stays ${dur(tau)} on average. At ${r3(s.T)} °C and the present speed, the reaction needs ${dur(need)} to use as much ${N(A)} as the reactor holds now.`)
  }
 }
 /* heat */
 const rate = s.dT || 0, any = Math.max(Math.abs(s.Qr), Math.abs(s.Qj), Math.abs(s.Qf)), heat = R.steps.some(x => x.dH);
 const cool = s.Qj >= -0.5 ? `The jacket takes ${kW(Math.max(0, s.Qj))}` : `The jacket brings ${kW(-s.Qj)}`, feed = s.Qf >= -0.5 ? `warming the feed takes ${kW(Math.max(0, s.Qf))}` : `the hot feed brings ${kW(-s.Qf)}`;
 const makes = s.Qr >= -0.5 ? `The reaction makes ${kW(Math.max(0, s.Qr))}` : `The reaction takes up ${kW(-s.Qr)}`;
 if (s.boil) add(98, "boil", "The contents boil", `The liquid has reached ${r3(s.T)} °C, the boiling point at this pressure. Evaporation now takes the heat.`);
 else if (any > 1 && rate > 0.1) add(s.Qr > s.Qj + Math.max(0, s.Qf) ? 92 : 45, "heating", `The temperature rises ${r3(rate)} °C per minute`, `${makes}. ${cool}, ${feed}. The difference heats the contents, and a hotter reaction is a faster one.`);
 else if (any > 1 && rate < -0.1) add(50, "cooling", `The temperature falls ${r3(-rate)} °C per minute`, `${makes}. ${cool}, ${feed}. More heat leaves than is made, and a colder reaction is a slower one.`);
 else if (heat && Math.abs(s.Qr) > 1) add(20, "balance", "Heat is in balance", `${makes}. ${cool}, ${feed}.`);
 if (!heat) add(10, "noheat", "No reaction heat", "No reliable value was found for the heat of this reaction, so it is not included.");
 const jacket = Object.values(cmp.S).some(x => x.b[0] === u.id && x.b[1] === "jin"), hot = s.Qr > 5 && jacket && s.T > s.Tj;
 if (hot && s.jF < 1e-3) add(91, "nowater", "No water flows through the jacket", `The water that stands in the jacket is at ${r3(s.Tj)} °C. Once it is as hot as the contents, it takes no more heat.`);
 const full = u.p.UA * V / vmax(u);
 if (hot && s.ua < 0.7 * full) add(65, "poorua", "Poor heat transfer to the jacket", `It is ${r3(s.ua)} kW/K now. With full stirring and a clean wall it would be ${r3(full)} kW/K at this level.`);
 /* product */
 if (q.sel !== undefined && q.sel < 97) {
  const side = R.steps.map((st, j) => ({ st, r: rates[j] })).filter(x => !(x.st.nu[R.want] > 0) && x.r > 0), par = side.find(x => x.st.nu[A] < 0), on = side.find(x => x.st.nu[R.want] < 0), made = R.steps.reduce((x, st, j) => x + Math.max(0, st.nu[R.want] || 0) * rates[j], 0), L = [];
  if (par && used > 0) L.push(`Of the ${N(A)} that reacts now, ${Math.round(100 * -par.st.nu[A] * par.r / used)} % goes into a by-product (${par.st.n.charAt(0).toLowerCase() + par.st.n.slice(1)}).`);
  if (on && made > 0) L.push(`For every 100 mol ${N(R.want)} made, ${Math.round(100 * on.r / made)} mol react on.`);
  if (L.length) add(75, "side", "Side reactions take a share", `${L.join(" ")} Selectivity is ${Math.round(q.sel)} %.`)
 }
 if (R.T && (s.T > R.T[1] + 0.5 || s.T < R.T[0] - 0.5)) add(s.T > R.T[1] + 10 ? 80 : 30, "range", "Outside the data", `The data of this reaction cover ${R.T[0]} to ${R.T[1]} °C. At ${r3(s.T)} °C the numbers are an extrapolation.`);
 return out.sort((x, y) => y.p - x.p).map(({ k, t, m }) => ({ k, t, m }))
}
