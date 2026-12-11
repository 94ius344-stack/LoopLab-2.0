/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Why a design did not pass. During the standard test (exams/design.js) the state of the loops is noted once a second. For
   every objective that was missed this gives the moment it went wrong, the disturbance before it, and what the record shows
   about the loops that measure or move that value, in the order in which it happened.
   Only recorded states are reported. Order is not proof of cause, and when the record shows nothing clear, it says so.
   One thing is not in the record: whether a controller acts in the right direction. It is found by a separate small test on
   a copy of the starting plant (directionOf), and only for designs that failed.
   It never changes a verdict. */
import { compile, srcOf, info, fromPct } from "../core/compile.js";
import { run } from "../core/simulation.js";
import { byTag, vmax } from "../core/model.js";
import { levelOf } from "../core/types.js";
import { FAULTS } from "../core/faults.js";
import { PATM } from "../core/constants.js";
import { pointOf, valueOf, valueAt, unitOf } from "../core/points.js";

const fin = v => typeof v === "number" && Number.isFinite(v), N = v => Math.abs(v) < 1e-4 ? "0" : String(+(+v).toPrecision(3));
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`, secs = s => s < 120 ? `${Math.round(s)} s` : `${+(s / 60).toFixed(1)} min`;
const LEAD = 1800;                                   // s of the undisturbed run before the test that are kept
const MOVERS = { valve: "open", pump: "spd", comp: "spd", heater: "q", furnace: "q", cooler: "q", tank: "q", cstr: "spd" };
const PASS = ["sum", "gain", "ratio", "split", "sel", "ll", "diff", "dead", "rlim"];

/* ---------- how the sheet is wired ---------- */
/** Transmitters behind input `port`, through calculation blocks. */
function sensors(cmp, u, port, seen = new Set()) {
 const s = srcOf(cmp, u, port); if (!s || seen.has(s.id)) return []; seen.add(s.id); if (s.type === "tx") return [s];
 return PASS.includes(s.type) ? ["in", "a", "b"].flatMap(p => sensors(cmp, s, p, seen)) : []
}
/** What the output of u reaches: { pids: controllers whose set point it gives, movers: valves, pumps, heaters }. */
function reach(cmp, u, port, R = { pids: [], movers: [] }, seen = new Set()) {
 for (const g of cmp.sigOut[`${u.id}:${port}`] || []) {
  const t = cmp.U[g.b[0]]; if (!t || seen.has(t.id)) continue; seen.add(t.id);
  if (t.type === "pid" && g.b[1] === "sp") { R.pids.push(t); reach(cmp, t, "op", R, seen) }
  else if (MOVERS[t.type] && (g.b[1] === "op" || g.b[1] === "q")) R.movers.push(t);
  else if (PASS.includes(t.type)) for (const p of t.type === "split" ? ["a", "b"] : ["out"]) reach(cmp, t, p, R, seen)
 }
 return R
}
/** Transmitters that measure value k of unit u. Flow is the same all along a line, so any place on it counts. */
function measuring(fs, cmp, u, k) {
 const v = k === "V" ? "L" : k === "To" ? "T" : k, on = new Set([u.id]), vessel = u.type === "tank" || u.type === "drum" || u.type === "cstr";
 for (const g of cmp.segs) { const here = g.a.u === u || (g.b && g.b.u === u) || g.items.some(x => x.el === u), leaves = g.a.u === u; if (here && (!vessel || (leaves && v !== "L" && v !== "P"))) for (const x of g.items) if (x.st) on.add(x.st.id) }
 return fs.units.filter(t => t.type === "tx" && t.p.v === v && on.has(t.p.tg))
}

/* ---------- the record ---------- */
/** lock: tags that are not the student's to change. Call before the undisturbed run. */
export function startWhy(fs, cmp, objectives, lock = []) {
 const pids = fs.units.filter(u => u.type === "pid").map(u => { const sel = (cmp.sigOut[`${u.id}:op`] || []).map(g => cmp.U[g.b[0]]).find(t => t && t.type === "sel"); return { u, own: !lock.includes(u.tag), tx: sensors(cmp, u, "pv"), out: reach(cmp, u, "op"), inf: info(cmp, srcOf(cmp, u, "pv")), sel } });
 return { fs, cmp, objectives, pids, start: structuredClone(fs), rows: [], n: 0, dt: 0.1,
  tx: fs.units.filter(u => u.type === "tx"), movers: [...new Set(pids.flatMap(p => p.out.movers))], pumps: fs.units.filter(u => u.type === "pump" || u.type === "comp"), vessels: fs.units.filter(u => u.type === "tank" || u.type === "drum" || u.type === "cstr"),
  obj: objectives.map(o => o.type !== "req" ? [] : o.tag[0] === "@" ? fs.units.filter(u => u.type === o.tag.slice(1)) : [byTag(fs, o.tag)].filter(Boolean)) }
}
const vesselV = u => u.type === "tank" ? levelOf(u) : u.type !== "drum" ? u.s.V / vmax(u) * 100 : u.s.P - PATM;
/** After every step, before and during the test. */
export function tickWhy(W) {
 if (++W.n % 10) return; const r = { t: W.n * W.dt, c: {}, m: {}, x: {}, p: {}, v: {}, o: null, w: null }, { cmp } = W;
 for (const { u, sel } of W.pids) r.c[u.tag] = { pv: u.s.pv, sp: u.s.spP, op: u.p.op, mode: u.p.mode, iman: !!u.s.iman, shed: !!u.s.shed, off: !!sel && sel.s.out && Math.abs(sel.s.out.out - u.p.op) > 0.5 ? sel.s.out.out : null };
 for (const u of W.movers) r.m[u.tag] = { v: u.s[MOVERS[u.type]], trip: !!u.s.trip };
 for (const u of W.tx) { const span = Math.max(1e-6, u.p.hi - u.p.lo); r.x[u.tag] = { v: u.s.bad ? null : u.s.v, tv: u.s.tv, d: u.s.bad ? 100 : Math.abs(u.s.v - u.s.tv) / span * 100 } }
 for (const u of W.pumps) r.p[u.tag] = valueOf(cmp, u, "run") > 0; for (const u of W.vessels) r.v[u.tag] = vesselV(u);
 r.o = W.obj.map((L, i) => L.map(u => valueOf(cmp, u, W.objectives[i].k)));
 r.w = W.objectives.map(o => { if (!o.when) return true; const v = valueAt(W.fs, cmp, o.when.tag, o.when.k); return v !== undefined && (o.when.op === ">" ? v > o.when.x : v < o.when.x) });
 W.rows.push(r)
}
/** The test starts now: what came before gets negative times. */
export function testWhy(W) { const t = W.n * W.dt; W.rows.forEach(r => { r.t -= t }); W.rows = W.rows.filter(r => r.t > -LEAD); W.n = 0 }

/* ---------- the moment ---------- */
const good = (o, v) => o.test === "settle" || o.test === "dev" ? Math.abs(v - o.x) <= o.tol + 1e-9 : !(fin(o.lo) && v < o.lo - 1e-9) && !(fin(o.hi) && v > o.hi + 1e-9);
const side = (o, v) => o.test === "settle" || o.test === "dev" ? (v > o.x ? 1 : -1) : fin(o.hi) && v > o.hi ? 1 : -1;
/** Where one series went wrong: { t, v, dir, end: judged at the end, always: wrong from the start } or null. at(r) gives the value. */
function moment(o, rows, at, i, limit) {
 const from = o.from || 0, to = o.to ?? limit, R = rows.filter(r => r.t > from && r.t <= to + 1e-6 && r.w[i] && fin(at(r))); if (!R.length) return null;
 if (o.test === "total") return { t: null };
 if (o.test === "stable") { let lo = R[0], hi = R[0]; for (const r of R) { if (at(r) < at(lo)) lo = r; if (at(r) > at(hi)) hi = r; if (at(hi) - at(lo) > o.tol) return { t: r.t, v: at(r), dir: r === hi ? 1 : -1 } } return null }
 const E = []; let c = null; for (const r of R) { if (good(o, at(r))) c = null; else { if (!c) E.push(c = { a: r, b: r }); c.b = r } } if (!E.length) return null;
 const last = R[R.length - 1], M = (e, x = {}) => ({ t: e.a.t, v: at(e.a), dir: side(o, at(e.a)), endDir: side(o, at(e.b)), until: e.b === last ? null : e.b.t, always: e.a === R[0], ...x }), long = E.reduce((a, b) => b.b.t - b.a.t > a.b.t - a.a.t ? b : a);
 if (o.test === "end") return E[E.length - 1].b === last ? { ...M(E[E.length - 1]), end: true } : null;
 if (o.test === "settle") return { ...M(E[E.length - 1]), end: true };
 return M(o.test === "dev" || (o.test === "range" && (o.need ?? 95) >= 99.9) ? E[0] : long)
}

/* ---------- what the loops did ---------- */
/** Does raising the output raise (1) or lower (−1) the measured value? 0: no clear effect. Two copies of the starting plant, one with the output moved. */
export function directionOf(start, tag) {
 for (const d of [10, -10]) {
  const [A, B] = [0, d].map(x => { const f = structuredClone(start), c = compile(f), u = byTag(f, tag); for (const t of f.units) if (t.type === "tx") t.p.noise = 0; u.p.mode = "MAN"; run(f, c, 5); u.p.op += x; return { f, c, u } });
  for (let i = 1; i <= 60; i++) { run(A.f, A.c, 5); run(B.f, B.c, 5); const y = B.u.s.pv - A.u.s.pv; if (!fin(y)) break; if (Math.abs(y) >= (i < 60 ? 1 : 0.3)) return Math.sign(y * d) }
 }
 return 0
}
/** A loop that swings by itself: at least five changes of side of the set point that do not die out, in a stretch without a disturbance. */
function swing(rows, tag) {
 const P = []; let s = 0, pk = 0, t0 = 0;
 for (const r of rows) { const c = r.c[tag], e = c.pv - c.sp; if (!fin(e) || c.mode === "MAN") { s = 0; P.length = 0; continue } if (Math.abs(e) > 0.5 && Math.sign(e) !== s) { if (s) P.push({ t: t0, a: pk }); s = Math.sign(e); pk = 0; t0 = r.t } pk = Math.max(pk, Math.abs(e)) }
 if (P.length < 6) return null; const L = P.slice(1), a = L.slice(-2).reduce((x, y) => x + y.a, 0) / 2, b = L.slice(0, 2).reduce((x, y) => x + y.a, 0) / 2;
 return a >= 1 && a >= 0.6 * b ? { t: L[0].t, a, per: 2 * (L[L.length - 1].t - L[0].t) / (L.length - 1) } : null
}
const since = (rows, i, ok) => { let j = i; while (j > 0 && ok(rows[j - 1])) j--; return { t: rows[j].t, all: j === 0 } };
const name = u => u.type === "pump" || u.type === "comp" || u.type === "cstr" ? ["was at full speed", "was at speed 0 %"] : u.type === "valve" ? ["was fully open", "was fully closed"] : ["was at full duty", "was at duty 0 %"];

/** Facts about the value k of unit u at moment m. Each: { k: kind, t: since when (null: already before the test), s: sentence }. */
function facts(W, u, k, m, marks, o, dir) {
 const rows = W.rows, F = [], add = (kind, t, s) => F.push({ k: kind, t: t === null || t <= 0 ? null : t, s }); let i = rows.length - 1; if (!m.end) while (i > 0 && rows[i].t > m.t + 1e-6) i--; const r = rows[i]; if (!r) return F;
 const pt = pointOf(u, k), what = `${pt ? pt.l.replace(/^(?!pH)./, c => c.toLowerCase()) : k} of ${u.tag}`, M = measuring(W.fs, W.cmp, u, k), direct = W.pids.filter(p => p.own && p.tx.some(t => M.includes(t)));
 const loops = direct.length ? W.pids.filter(p => direct.includes(p) || direct.some(d => d.out.pids.includes(p.u) || (d.sel && d.sel === p.sel))) : W.pids.filter(p => p.own);
 const wrong = p => { const D = r.c[p.u.tag].mode === "MAN" || !p.tx.length || !p.out.movers.length ? 0 : dir(p.u.tag); return !!D && (D > 0) !== (p.u.p.action === "reverse") ? D : 0 }, rival = p => direct.length > 0 && !direct.includes(p) && !direct.some(d => d.out.pids.includes(p.u));
 if (!direct.length) { const given = W.pids.filter(p => !p.own && p.tx.some(t => M.includes(t))).map(p => p.u.tag); if (!M.length) add("blind", null, `No transmitter measures the ${what}.`); else if (!given.length) add("blind", null, `${M.map(t => t.tag).join(" and ")} measure${M.length > 1 ? "" : "s"} the ${what}, but no controller uses it.`); else add("blind", null, `Only ${given.join(" and ")}, which came with the plant, uses the ${what}.`) }
 // readings that were not true
 const T = [...new Set([...M, ...loops.flatMap(p => p.tx)])]; for (const t of T) { const x = r.x[t.tag]; if (!x || !(x.d > 5)) continue; const s = since(rows, i, q => q.x[t.tag].d > 5), V = unitOf(W.cmp, t, "v"); add("reading", s.t, x.v === null ? `${t.tag} gave no valid signal.` : `${t.tag} did not show the true value: it showed ${N(x.v)} ${V} when the true value was ${N(x.tv)} ${V}.`.replace(/ +/g, " ")) }
 let moved = [];
 for (const p of loops) {
  const c = r.c[p.u.tag], tag = p.u.tag, P = p.u.p;
  if (!p.tx.length) { add("noin", null, `${tag} has no measurement: nothing is connected to its PV.`); continue }
  if (!p.out.movers.length) { add("open", null, `The output of ${tag} does not reach a valve, pump or heater.`); continue }
  if (P.nosp) { add("nosp", null, `${tag} had no set point, so it stayed in MAN.`); continue }
  if (c.mode === "MAN") { const s = since(rows, i, q => q.c[tag].mode === "MAN"); add("man", s.all ? null : s.t, c.shed ? `${tag} went to MAN because its measurement was lost.` : `${tag} was in MAN, so its output stayed at ${N(c.op)} %.`); continue }
  if (W.pids.some(q => p.out.pids.includes(q.u) && wrong(q))) continue;   // with a runaway loop below it, its own direction cannot be told
  const D = wrong(p); if (D) { add("action", null, `${tag} acts in the wrong direction. A higher output ${D > 0 ? "raises" : "lowers"} its measured value, and with ${P.action} action the controller then drives it further away from the set point.`); continue }
  if (rival(p)) continue;
  if (c.iman) { add("iman", since(rows, i, q => q.c[tag].iman).t, `${tag} had no effect: ${p.out.pids.length ? `${p.out.pids[0].tag} was not in CAS and did not take its set point` : "the equipment it moves was tripped"}.`); if (p.out.pids.length) continue }
  if (o && direct.includes(p) && c.mode === "AUTO" && p.tx.length === 1 && M.includes(p.tx[0]) && srcOf(W.cmp, p.u, "pv") === p.tx[0] && ["range", "end", "dev", "settle"].includes(o.test) && pt && pt.u === p.inf.u && k !== "V" && !good(o, fromPct(p.inf, c.sp))) { add("sp", null, `The set point of ${tag} is ${N(fromPct(p.inf, c.sp))} ${p.inf.u}. That is outside what is asked.`.replace(/ +\./, ".")); continue }
  if (c.off !== null) { const s = since(rows, i, q => q.c[tag].off !== null); add("unsel", s.all ? null : s.t, `${p.sel.tag} did not use ${tag}: it passed on the ${c.off > c.op ? "higher" : "lower"} signal of its other input.`); continue }
  const cuts = [-Infinity, ...marks.map(x => x.t), Infinity]; let sw = null; for (let j = 0; j + 1 < cuts.length && !sw; j++) if (cuts[j] < r.t) sw = swing(rows.filter(q => q.t > cuts[j] && q.t <= Math.min(cuts[j + 1], r.t)), tag);
  if (sw) { add("swing", sw.t, `${tag} kept swinging: about ±${N(sw.a * (p.inf.hi - p.inf.lo) / 100)} ${p.inf.u}, once every ${secs(sw.per)}, also while there was no disturbance.`.replace(/ +,/, ",")); continue }
  moved.push(p)
 }
 // trips and limits of what the loops move
 const E = [...new Set(loops.flatMap(p => p.out.movers))]; let stuck = false;
 for (const e of E) {
  const x = r.m[e.tag]; if (!x || !fin(x.v)) continue; if (x.trip) { add("trip", since(rows, i, q => q.m[e.tag].trip).t, `${e.tag} was held in its safe position by a trip.`); stuck = true; continue }
  const hi = x.v >= 99.5, lo = x.v <= 0.5; if (!hi && !lo) continue; if (!moved.some(p => p.out.movers.includes(e))) continue; if (moved.some(p => p.out.movers.length > 1 && p.out.movers.includes(e) && p.out.movers.some(z => z !== e && r.m[z.tag] && r.m[z.tag].v > 0.5 && r.m[z.tag].v < 99.5))) continue;   // split range: the other one is at work
  const s = since(rows, i, q => hi ? q.m[e.tag].v >= 99.5 : q.m[e.tag].v <= 0.5); add("limit", s.all ? null : s.t, `${e.tag} ${name(e)[hi ? 0 : 1]}, so the loop could do no more in that direction.`); stuck = true
 }
 // pumps that stood still or stopped
 for (const e of W.pumps) { if (r.p[e.tag] !== false || (r.m[e.tag] && !r.m[e.tag].trip && W.movers.includes(e))) continue; const s = since(rows, i, q => q.p[e.tag] === false), on = rows.slice(i).find(q => q.p[e.tag]); if (!s.all && (s.t <= 0 || marks.some(x => x.l.startsWith(`${e.tag}:`) && Math.abs(x.t - s.t) < 15))) continue; add("pump", s.all ? null : s.t, s.all ? on ? `${e.tag} was not running. It started only at ${clock(on.t)}.` : `${e.tag} never ran.` : `${e.tag} stopped.`) }
 // loops that were in order, but not good enough
 if (!direct.length && o && o.test === "stable") for (const p of moved) { const L = rows.filter(q => q.t > 0 && q.t <= m.t).map(q => q.c[p.u.tag].op); if (L.length && Math.max(...L) - Math.min(...L) > 5) add("passed", m.t, `${p.u.tag} had moved its output between ${N(Math.min(...L))} and ${N(Math.max(...L))} % by then.`) }
 if (!stuck && !direct.length && o && o.test !== "stable") for (const p of moved) { const c = r.c[p.u.tag], e = Math.abs(c.pv - c.sp); if (e > 2) add("off", r.t, `${p.u.tag} was ${N(e * (p.inf.hi - p.inf.lo) / 100)}${p.inf.u ? ` ${p.inf.u}` : ""} away from its set point at that moment.`) }
 if (!stuck && direct.length) for (const p of moved) { if (p.tx.some(x => r.x[x.tag].d > 5)) continue;
  const tag = p.u.tag, c = r.c[tag], e = (c.pv - c.sp) * (p.inf.hi - p.inf.lo) / 100, U = p.inf.u ? ` ${p.inf.u}` : "", b = marks.filter(x => x.t <= m.t).pop();
  if (m.end) { const q = rows[Math.max(0, i - 60)].c[tag], still = Math.abs(q.pv - c.pv) < 0.05; let x = 0, sg = 0; for (const z of rows) { if (b && z.t <= b.t) continue; const d = z.c[tag].pv - z.c[tag].sp; if (Math.abs(d) > 0.5 && Math.sign(d) !== sg) { if (sg) x++; sg = Math.sign(d) } } if (Math.abs(c.pv - c.sp) > 0.3) add(x > 1 ? "cross" : p.u.p.ti > 0 && !still ? "slow" : "offset", r.t, x > 1 ? `${tag} went past its set point ${x} times${b ? " after the last disturbance" : ""} and was still ${N(Math.abs(e))}${U} away from it at the end.` : p.u.p.ti > 0 ? `${tag} was still ${N(Math.abs(e))}${U} away from its set point at the end${still ? "" : ", and still moving"}.` : `${tag} ${still ? "came to rest" : "was still"} ${N(Math.abs(e))}${U} away from its set point${still ? "" : " at the end"}. It has no integral action (Ti is 0).`); continue }
  if (!b) { if (Math.abs(c.pv - c.sp) > 0.3) add("slow", m.t <= 1.5 ? null : r.t, `${tag} was still ${N(Math.abs(e))}${U} away from its set point, although nothing had disturbed the plant yet.`); continue }
  const a = rows.find(q => q.t >= b.t - 1e-6) || r, d = c.op - a.c[tag].op, w = r.t - b.t; if (w < 1) continue;
  add("weak", r.t, Math.abs(d) < 1 ? `${tag} was in ${c.mode} but had hardly moved its output (${N(a.c[tag].op)} to ${N(c.op)} %) in the ${secs(w)} since the disturbance.` : `${tag} did react: it moved its output from ${N(a.c[tag].op)} to ${N(c.op)} % in the ${secs(w)} since the disturbance. What it moves was not at a limit.`)
 }
 return F
}

/* ---------- where to look ---------- */
const LOOK = [
 ["noin", "Look at the PV input of the controller."], ["open", "Look at where the controller output goes."], ["nosp", "Enter a set point, then look at the mode."], ["man", "Look at the controller mode. In MAN it does not react to anything."],
 ["action", "Look at the controller action before you change any tuning."], ["sp", "Look at the set point."], ["iman", "Look at the mode of the controller that should follow."], ["reading", "Look at which transmitter each controller and each trip relies on."],
 ["swing", "Look at the tuning. A loop that keeps swinging usually reacts too strongly, or integrates too fast, for this process."], ["unsel", "Look at the selector: which signal does it pass on, and when?"], ["trip", "Look at the limit of the trip and at what it measures."],
 ["pump", "Look at what starts and stops the pump."],
 ["limit", "Look at the time between the disturbance and the limit. Was the loop late, or is there not enough capacity?"], ["cross", "Look at the tuning. The loop goes too far each time before it turns round."], ["offset", "Look at the integral action."], ["slow", "Look at how long the loop needs to come back: Kc and Ti."], ["off", "Look at how long that loop needs to reach its set point: Kc and Ti."],
 ["weak", "Look at the tuning. If tuning is not enough, ask whether the disturbance can be measured before it arrives."], ["passed", "Look at how strongly the controller passes the disturbance on to this value."], ["blind", "Look at what is measured, and at what that measurement moves."]
];
const NONE = "The record shows no clear cause. Use Watch the test and follow this value.";
const DOING = ["noin", "open", "nosp", "man", "action", "sp", "iman", "swing"];

/** One entry for each objective that was missed, the earliest first:
    { i, t, after: {t, n, l} | null, what, steps: [{t, s, k}], look, same: entry with the same findings, chart } */
export function readWhy(W, lines, ex, limit) {
 const marks = ex.plant.map(p => ({ t: p.t, n: p.n || "", l: p.l === "fault" ? `${p.tag}: ${FAULTS[p.k].l.toLowerCase()}` : p.l })), D = new Map(), dir = tag => { if (!D.has(tag)) D.set(tag, directionOf(W.start, tag)); return D.get(tag) }, out = [], test = W.rows.filter(r => r.t > 0); if (!test.length) return out;
 lines.forEach((l, i) => {
  if (l.status === "met" || l.status === "none") return; const o = W.objectives[i]; let u, k, m, at, req = null;
  if (o.type === "safety") {
   const x = ex.safetyLog.find(y => y.k !== "trip"); if (!x) return; u = byTag(W.fs, x.tag); if (u && u.type === "psv") { const g = W.cmp.segs.find(s => s.items.some(y => y.el === u)); u = g && g.a.u } if (!u || !W.vessels.includes(u)) return;
   k = u.type !== "drum" ? "L" : "P"; m = { t: x.t0, dir: 1, what: x.t0 < 1 ? `${x.tag} ${x.k === "over" ? "was already overflowing" : x.k === "relief" ? "was already open" : "had already burst"} when the test began` : x.k === "over" ? `${x.tag} overflowed` : x.k === "relief" ? `${x.tag} opened` : `${x.tag} burst` }; const tag = u.tag; at = r => r.v[tag]
  } else if (o.type === "req") {
   const C = W.obj[i].map((x, j) => ({ x, at: r => r.o[i][j] })).map(c => ({ ...c, m: moment(o, test, c.at, i, limit) })).filter(c => c.m).sort((a, b) => (a.m.t ?? 1e9) - (b.m.t ?? 1e9))[0]; if (!C) return; ({ x: u, at, m } = C); k = o.k; req = o
  } else return;
  const pt = pointOf(u, k), U = unitOf(W.cmp, u, k), val = `${u.tag} ${pt ? pt.l.replace(/^(?!pH)./, c => c.toLowerCase()) : k}`, u1 = U ? ` ${U}` : "";
  if (m.t === null) { out.push({ i, t: null, after: null, what: "This is an amount over the whole test, so there is no single moment when it went wrong.", steps: facts(W, u, k, { t: limit, end: true }, marks, null, dir).filter(f => DOING.includes(f.k)), look: "", chart: null }); return }
  const b = marks.filter(x => x.t <= m.t + 1e-6).pop() || null, what = m.what || (req.test === "stable" ? `${val} had moved by more than ${N(req.tol)}${u1}` : m.always ? `${val} was already wrong when the judged time began: ${N(m.v)}${u1}` : m.end && m.until === null && m.dir !== m.endDir ? `${val} left the limits, did not settle inside them again, and was too ${m.endDir > 0 ? "high" : "low"} at the end` : `${val} went too ${m.dir > 0 ? "high" : "low"}${m.until === null ? m.end ? ` and was still too ${m.endDir > 0 ? "high" : "low"} at the end` : " and did not come back" : m.end ? " for the last time" : ""}`);
  const F = facts(W, u, k, m, marks, req, dir).sort((x, y) => (x.t ?? -1) - (y.t ?? -1)), rank = f => LOOK.findIndex(x => x[0] === f.k), top = F.slice().sort((x, y) => rank(x) - rank(y)), keep = new Set(top.slice(0, 4)), L = F.filter(f => keep.has(f));
  const t0 = Math.max(0, Math.min(b && m.t - b.t < 900 ? b.t : m.t, m.t) - 60), t1 = Math.min(limit, m.end ? limit : m.t + Math.max(180, m.t - t0));
  const loop = W.pids.find(p => p.own && p.tx.some(t => measuring(W.fs, W.cmp, u, k).includes(t)) && p.out.movers.length) || null, R = test.filter(r => r.t >= t0 && r.t <= t1), th = Math.max(1, Math.ceil(R.length / 400));
  const lim = !req ? {} : req.test === "dev" || req.test === "settle" ? { lo: req.x - req.tol, hi: req.x + req.tol } : req.test === "stable" ? {} : { lo: req.lo, hi: req.hi };
  out.push({ i, t: m.t, after: b, what, steps: L, look: top.length ? LOOK[rank(top[0])][1] : NONE, chart: { l: val, u: U, t0, t1, at: m.t, ...lim, mover: loop ? loop.out.movers[0].tag : null, rows: R.filter((_, j) => j % th === 0).map(r => ({ t: r.t, v: at(r), op: loop ? r.m[loop.out.movers[0].tag].v : null })), marks: marks.filter(x => x.t >= t0 && x.t <= t1) } })
 });
 out.sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9)); const key = e => e.steps.map(s => s.s).join("|"); out.forEach((e, j) => { const s = out.slice(0, j).find(x => x.steps.length && key(x) === key(e)); if (s) e.same = s.i });
 return out
}
