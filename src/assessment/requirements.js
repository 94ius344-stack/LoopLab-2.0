/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Requirements: what an assignment asks of the plant, not how to reach it. A requirement names any measurable value
   (core/points.js) and a test. It is judged from the whole run, never from the equipment or the strategy used.
     { type: "req", n?: name, tag, k, test, ..., from?, to? (s of process time), when?: {tag, k, op, x}, w? }
       tag "@tank" means every tank on the sheet (GROUPS); a requirement on a group holds when it holds for each of them.
     test  range    lo and/or hi, need (% of the time, default 95)
           end      lo and/or hi, at the end of the run or window
           settle   x, tol, by: reaches x ± tol by this time after `from` and stays there
           dev      x, tol: never further than tol from x
           stable   tol: highest minus lowest at most tol
           recover  lo and/or hi, within: every excursion ends within this many seconds
           total    lo and/or hi: amount over the run, m³ for flows and kWh for duties
     { type: "spend", hi, w? }   operating cost at the instructor's prices at most hi
   Result: status "met" | "part" | "fail" | "none", share f (0…1) and the reason in words.
     part   at least half of what was asked    none   the value never existed, so there is no evidence: it is not guessed
   Process time inside the window that was not run counts as not achieved. */
import { byTag } from "../core/model.js";
import { TYPES } from "../core/types.js";
import { pointsOf, pointOf, valueOf, valueAt, unitOf } from "../core/points.js";

export const TESTS = {
 range: "stays between limits", end: "is between limits at the end", settle: "reaches a target and stays there", dev: "never strays from a value by more than",
 stable: "varies by no more than", recover: "comes back inside limits in time", total: "total amount is between limits"
};
export const GROUPS = { "@tank": "Every tank", "@cstr": "Every reactor", "@drum": "Every gas drum", "@product": "Every product", "@pid": "Every controller" };
export const STATUS = { met: "Achieved", part: "Partly achieved", near: "Just missed", fail: "Not achieved", none: "No evidence" };
export const isReq = o => o.type === "req" || o.type === "spend";
const fin = v => typeof v === "number" && Number.isFinite(v), N = v => String(+(+v).toPrecision(4)), MIN = 30;
const T = s => s < 120 ? `${Math.round(s)} s` : `${+(s / 60).toFixed(1)} min`;
const groupType = tag => tag && tag[0] === "@" ? tag.slice(1) : "";
const unitsFor = (fs, tag) => { const g = groupType(tag); if (g) return fs.units.filter(u => u.type === g); const u = byTag(fs, tag); return u ? [u] : [] };
/** Points offered for a tag or group of this sheet. */
export const pointsFor = (fs, tag) => { const g = groupType(tag); if (g) return TYPES[g] ? pointsOf({ type: g, p: TYPES[g].p }, fs) : []; const u = byTag(fs, tag); return u ? pointsOf(u, fs) : [] };
/** Amounts: factor and unit of the integral of a value over time. */
export const totalOf = u => u === "L/s" ? { f: 1e-3, u: "m³" } : u === "kW" ? { f: 1 / 3600, u: "kWh" } : null;

function unitText(fs, cmp, o) { const g = groupType(o.tag), u = g ? null : byTag(fs, o.tag); const p = g ? pointsFor(fs, o.tag).find(x => x.k === o.k) : u && pointOf(u, o.k); return u && cmp ? unitOf(cmp, u, o.k) : p ? p.u : o.u || "" }
const lim = (o, u) => { const s = u ? ` ${u}` : ""; return fin(o.lo) && fin(o.hi) ? `between ${N(o.lo)} and ${N(o.hi)}${s}` : fin(o.hi) ? `at most ${N(o.hi)}${s}` : `at least ${N(o.lo)}${s}` };
/** The requirement in words, for student and instructor. fs: the starting plant; cmp optional. */
export function reqLabel(o, fs, cmp) {
 if (o.type === "spend") return o.n || `Operating cost at most ${N(o.hi)}`;
 if (o.n) return o.n;
 const P = fs ? pointsFor(fs, o.tag).find(x => x.k === o.k) : null, u = fs ? unitText(fs, cmp, o) : o.u || "", U = u ? ` ${u}` : "", what = `${GROUPS[o.tag] || o.tag} ${P ? P.l.toLowerCase().replace(/^ph\b/, "pH") : o.l || o.k}`;
 const t = o.test === "range" ? `${lim(o, u)}${(o.need ?? 95) >= 100 ? " all the time" : ` at least ${N(o.need ?? 95)} % of the time`}` : o.test === "end" ? `${lim(o, u)} at the end` : o.test === "settle" ? `reaches ${N(o.x)} ± ${N(o.tol)}${U} within ${T(o.by)} and stays there`
  : o.test === "dev" ? `never more than ${N(o.tol)}${U} from ${N(o.x)}` : o.test === "stable" ? `varies by at most ${N(o.tol)}${U}` : o.test === "recover" ? `${lim(o, u)}, and back within ${T(o.within)} after any upset` : `in total ${lim(o, (totalOf(u) || { u }).u)}`;
 const w = (o.from || fin(o.to) ? `, ${o.from ? `from ${T(o.from)}` : ""}${o.from && fin(o.to) ? " " : ""}${fin(o.to) ? `until ${T(o.to)}` : ""}` : "") + (o.when ? `, while ${o.when.tag} ${o.when.k} is ${o.when.op === ">" ? "above" : "below"} ${N(o.when.x)}` : "");
 return what + " " + t + w
}

/** Problems of a requirement: {errors, notes}. later: the student may add equipment, so a missing tag is only a note. */
export function checkReq(o, fs, limit, later) {
 const E = [], W = []; if (o.w !== undefined && !(o.w >= 0)) E.push("weight cannot be below 0");
 if (o.type === "spend") { if (!(o.hi > 0)) E.push("enter the highest cost"); return { errors: E, notes: W } }
 if (!Object.hasOwn(TESTS, o.test)) { E.push("choose a test"); return { errors: E, notes: W } }
 const look = (tag, k, l) => {
  if (!tag) { E.push(`choose ${l}`); return null } const g = groupType(tag); if (g && !GROUPS[tag]) { E.push("unknown group"); return null }
  if (!g && !byTag(fs, tag)) { (later ? W : E).push(later ? `${tag} is not on the starting plant: the student must build it under exactly this tag` : `there is no ${tag} on the plant`); return null }
  const p = pointsFor(fs, tag).find(x => x.k === k); if (!p) E.push(`choose a value of ${GROUPS[tag] || tag}`); return p };
 const p = look(o.tag, o.k, "what is measured"), both = fin(o.lo) && fin(o.hi);
 if (["range", "end", "recover", "total"].includes(o.test)) { if (!fin(o.lo) && !fin(o.hi)) E.push("enter a low or a high limit"); if (both && !(o.hi > o.lo)) E.push("the high limit must be above the low limit") }
 if (o.test === "range" && o.need !== undefined && !(o.need > 0 && o.need <= 100)) E.push("the share of time must be 1–100 %");
 if ((o.test === "settle" || o.test === "dev") && !fin(o.x)) E.push("enter the target value");
 if (["settle", "dev", "stable"].includes(o.test) && !(o.tol > 0)) E.push("the tolerance must be above 0");
 if (o.test === "settle" && !(o.by > 0)) E.push("enter the time to reach the target"); if (o.test === "recover" && !(o.within > 0)) E.push("enter the time to recover");
 if (o.test === "total" && p && !totalOf(p.u)) E.push("a total needs a flow or a duty");
 const f = o.from || 0, to = o.to ?? limit; if (!(f >= 0 && f < limit)) E.push("the start must be inside the run"); if (!(to > f && to <= limit)) E.push("the end must be after the start and inside the run");
 if (o.test === "settle" && f + o.by > to) E.push("the time to reach the target ends after the run");
 if (o.when) { look(o.when.tag, o.when.k, "the condition"); if (groupType(o.when.tag)) E.push("a condition needs one unit, not a group"); if (![">", "<"].includes(o.when.op) || !fin(o.when.x)) E.push("complete the condition") }
 return { errors: E, notes: W }
}

/* ---------- measuring ---------- */
/** Statistics of one requirement; per unit for groups. */
export const startReq = () => ({ n: 0, skip: 0, last: null, U: {} });
const inside = (o, v) => !(fin(o.lo) && v < o.lo - 1e-9) && !(fin(o.hi) && v > o.hi + 1e-9);
const band = (o, v) => o.test === "settle" || o.test === "dev" ? Math.abs(v - o.x) <= o.tol + 1e-9 : o.test === "stable" ? true : inside(o, v);
/** Call after every step. t: process time in s. */
export function tickReq(fs, cmp, o, h, t, dt, limit) {
 if (o.type !== "req") return; const L = unitsFor(fs, o.tag); h.last = null;
 if (L.length) { if (h.u === undefined) h.u = unitOf(cmp, L[0], o.k); const V = L.map(u => valueOf(cmp, u, o.k)).filter(v => v !== undefined); if (V.length) h.last = V.reduce((a, v) => fin(o.hi) && v > o.hi ? Math.max(a, v) : fin(o.lo) && v < o.lo ? Math.min(a, v) : a, V[0]) }   // a group shows its worst member
 if (t <= (o.from || 0) + 1e-9 || t > (o.to ?? limit) + 1e-9) return;
 if (o.when) { const v = valueAt(fs, cmp, o.when.tag, o.when.k); if (v === undefined || !(o.when.op === ">" ? v > o.when.x : v < o.when.x)) { h.skip++; return } }
 h.n++;
 for (const id in h.U) if (!L.some(u => u.id === id)) delete h.U[id];             // removed by the student: it no longer counts
 for (const u of L) {
  const v = valueOf(cmp, u, o.k), s = h.U[u.id] || (h.U[u.id] = { tag: u.tag, n: 0, ok: 0, min: Infinity, max: -Infinity, sum: 0, at: null, tMin: 0, tMax: 0, ex: [], cur: null, back: 0, v: null });
  s.tag = u.tag; s.v = v === undefined ? null : v; if (v === undefined) { s.at = null; continue }
  const good = band(o, v); s.n++; if (good) s.ok++; s.sum += v * dt; if (v < s.min) { s.min = v; s.tMin = t } if (v > s.max) { s.max = v; s.tMax = t }
  if (good) { if (s.at === null) s.at = t } else s.at = null;                      // since when it has been inside without a break
  if (o.test === "recover") { if (!good) { if (!s.cur) { s.cur = { t0: t, t1: null }; s.ex.push(s.cur) } s.back = 0 } else if (s.cur) { s.back += dt; if (s.back >= MIN) { s.cur.t1 = t - s.back; s.cur = null } } }
 }
}
const clamp01 = x => Math.max(0, Math.min(1, x)), pct = x => `${Math.round(x * 100)} %`;
/** Judgement. limit: length of the run asked for; t: process time run; unit for the text. */
export function readReq(o, h, limit, t, unit = "") {
 const U = Object.values(h.U), used = U.filter(s => s.n), to = o.to ?? limit, from = o.from || 0, u = unit ? ` ${unit}` : "", done = t >= to - 1e-6, short = done ? "" : "; the run stopped before the end of the period";
 if (!used.length) return { status: "none", f: 0, why: h.skip && !h.n ? "the condition never became true, so there was nothing to judge" : t <= from + 1e-6 ? "the run stopped before this period" : `${GROUPS[o.tag] ? GROUPS[o.tag].toLowerCase() : o.tag}: no such measurement in the run`, val: null };
 const need = Math.max(1, Math.round((to - from) / 0.1) - h.skip), R = U.map(s => {
  const D = o.when ? (done ? 1 : clamp01((t - from) / (to - from))) : clamp01(s.n / need), who = U.length > 1 ? `${s.tag}: ` : "", r = (f, ok, why, near) => ({ f: clamp01(f), ok, why: who + why, near: ok ? 1 : near ?? clamp01(f) });
  switch (o.test) {
   case "range": { const f = o.when && done ? s.ok / Math.max(1, h.n) : s.ok / need, g = (o.need ?? 95) / 100; return r(f, f >= g - 1e-9, `inside ${pct(f)} of the time; lowest ${N(s.min)}, highest ${N(s.max)}${u}`, f / g) }
   case "end": { const ok = done && s.v !== null && inside(o, s.v); return r(ok ? 1 : 0, ok, s.v === null ? "no value at the end" : `${N(s.v)}${u} at the end`, done && s.v !== null ? 1 - (fin(o.hi) && s.v > o.hi ? s.v - o.hi : fin(o.lo) && s.v < o.lo ? o.lo - s.v : 0) / Math.max(1e-9, fin(o.lo) && fin(o.hi) ? o.hi - o.lo : Math.abs(fin(o.hi) ? o.hi : o.lo)) : 0) }
   case "settle": { const a = s.at === null ? null : s.at - from, ok = a !== null && a <= o.by + 1e-6 && done; return r(a === null ? 0 : (a <= o.by ? 1 : o.by / a) * D, ok, a === null ? `was not at ${N(o.x)} ± ${N(o.tol)}${u} at the end` : `there for good after ${T(a)} (asked: ${T(o.by)})`) }
   case "dev": { const d = Math.max(Math.abs(s.max - o.x), Math.abs(s.min - o.x)), ok = d <= o.tol + 1e-9; return r((ok ? 1 : o.tol / d) * D, ok && done, `furthest ${N(d)}${u} away, at ${T(Math.abs(s.max - o.x) >= Math.abs(s.min - o.x) ? s.tMax : s.tMin)}`) }
   case "stable": { const d = s.max - s.min, ok = d <= o.tol + 1e-9; return r((ok ? 1 : o.tol / d) * D, ok && done, `varied by ${N(d)}${u}`) }
   case "recover": { const E = s.ex, late = E.filter(e => (e.t1 ?? Math.min(t, to)) - e.t0 > o.within + 1e-6), open = E.filter(e => e.t1 === null), bad = new Set([...late, ...open.filter(() => !s.at)]), worst = Math.max(0, ...E.map(e => (e.t1 ?? Math.min(t, to)) - e.t0)); return r((E.length ? 1 - bad.size / E.length : 1) * D, !bad.size && done, E.length ? `${E.length} excursion${E.length > 1 ? "s" : ""}, longest ${T(worst)}${open.length && !s.at ? ", not back at the end" : ""}` : "never left the limits", open.length && !s.at ? 0 : worst ? o.within / worst : 1) }
   case "total": { const k = (totalOf(unit) || { f: 1, u: unit }), v = s.sum * k.f, lo = fin(o.lo) ? clamp01(o.lo > 0 ? v / o.lo : 1) : 1, hi = fin(o.hi) ? (v <= o.hi ? 1 : o.hi / v) : 1, ok = lo >= 1 - 1e-9 && hi >= 1; return r(Math.min(lo, hi) * (fin(o.lo) ? 1 : D), ok && done, `${N(v)} ${k.u} in total`) }
  }
 });
 const f = Math.min(...R.map(x => x.f)), ok = R.every(x => x.ok), worst = ok ? R : R.filter(x => !x.ok), near = Math.min(...R.map(x => x.near));
 return { status: ok ? "met" : f >= 0.5 ? "part" : "fail", f, near: done ? near : 0, why: worst.slice(0, 3).map(x => x.why).join("; ") + short, val: h.last }
}
/** Judgement of an operating-cost limit. */
export function readSpend(o, cost, t, limit, cur = "") { const D = limit ? clamp01(t / limit) : 1, c = `${N(cost)}${cur ? ` ${cur}` : ""}`; const ok = cost <= o.hi; return { near: D >= 0.999 ? (ok ? 1 : o.hi / cost) : 0, status: ok && D >= 0.999 ? "met" : D > 0.5 && (ok || o.hi / cost >= 0.5) ? "part" : "fail", f: (ok ? 1 : o.hi / cost) * D, why: `${c} spent (limit ${N(o.hi)})${D < 0.999 ? "; the run was not completed" : ""}`, val: cost } }
