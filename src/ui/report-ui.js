/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Report of an assignment or exam, and the instructor's review of it (same page).
   It only shows what assessment/report.js computed from the run; a figure that was not measured is left out. */
import { $ } from "./state.js";
import { ico } from "./icons.js";
import { esc } from "./symbols.js";
import { poke } from "./registry.js";
import { EFFECT, costCurve } from "../assessment/report.js";
import { STATUS as RS } from "../assessment/requirements.js";

const T = s => s === null || s === undefined ? "—" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const P = x => x === null || x === undefined ? "—" : `${Math.round(x * 100)} %`;
const N = (v, d = 3) => v === null || v === undefined || !isFinite(v) ? "—" : Math.abs(v) >= 1000 ? Math.round(v).toLocaleString("en") : String(+(+v).toPrecision(d));
const STATUS = { recovered: "Plant recovered", "gave up": "Stopped before recovery", completed: "Completed", submitted: "Handed in early", expired: "Time ran out", stopped: "Stopped early" };
const tbl = (head, rows, cls = "") => rows.length ? `<table class="rp-t ${cls}">${head ? `<thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead>` : ""}<tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>` : "";

/* ---------- charts ---------- */
const CH = new Map(); let chN = 0;
const W = 780, L = 46, RR = 10, TP = 8, B = 20;
const ticks = (lo, hi, n) => { const raw = (hi - lo) / n, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map(k => k * m).find(k => k >= raw), out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9; v += s) out.push(+v.toPrecision(10)); return out };
/** c: { title, unit, s: [{l, cls, f(record)}], rows: records with t, band?, lo?, hi?, marks: [{t, n}], h?, t0?: start of the time axis, gap?: least distance of two mark labels, edge?: lines at the limits and a strip for the mark labels above the plot } */
function chart(c) {
 const H = c.h || 150, all = c.rows.flatMap(r => c.s.map(s => s.f(r))).filter(v => Number.isFinite(v)); if (!all.length) return "";
 if (c.band) all.push(c.band.lo, c.band.hi);
 let lo = c.lo ?? Math.min(...all), hi = c.hi ?? Math.max(...all); if (hi - lo < 1e-9) { hi += 1; lo -= 1 } if (c.lo === undefined) { const p = (hi - lo) * 0.06; lo -= p; hi += p }
 const t0 = c.t0 || 0, t1 = Math.max(t0 + 1, c.rows[c.rows.length - 1].t), X = t => L + (t - t0) / (t1 - t0) * (W - L - RR), tp = c.edge ? TP + 27 : TP, Y = v => tp + (1 - (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (H - tp - B), id = "c" + chN++;
 const path = s => { let d = "", on = false; for (const r of c.rows) { const v = s.f(r); if (!Number.isFinite(v)) { on = false; continue } d += `${on ? "L" : "M"}${X(r.t).toFixed(1)} ${Y(v).toFixed(1)}`; on = true } return d };
 const st = [...(t0 ? [10, 30] : []), 60, 120, 300, 600, 900, 1800].find(s => (t1 - t0) / s <= 9) || 3600, xt = []; for (let t = Math.ceil(t0 / st) * st; t <= t1 + 1; t += st) xt.push(t);
 let last = -99; const mk = (c.marks || []).filter(m => m.t >= t0 && m.t <= t1).map(m => { const x = X(m.t), show = m.miss || x - last > (c.gap || 12), end = c.gap && x > W * 0.75; if (show && !m.miss) last = x; return `<line class="mk${m.miss ? " ms" : ""}" x1="${x}" x2="${x}" y1="${TP}" y2="${H - B}"/>${show ? `<text class="mn" x="${end ? x - 3 : x + 3}"${end ? ` text-anchor="end"` : ""} y="${m.miss ? TP + 21 : TP + 8}">${esc(m.n)}</text>` : ""}` }).join("");
 CH.set(id, { ...c, t0, t1, X, Y, H });
 return `<figure class="rp-c"><figcaption><b>${esc(c.title)}</b><span>${esc(c.unit || "")}</span>${c.s.length > 1 || c.band ? `<span class="lg">${c.s.map(s => `<i class="${s.cls}"></i>${esc(s.l)}`).join(" ")}${c.band ? `<i class="bd"></i>limits ${N(c.band.lo)}–${N(c.band.hi)}` : ""}</span>` : ""}</figcaption>
<svg viewBox="0 0 ${W} ${H}" data-ch="${id}" role="img" aria-label="${esc(c.title)} against time">${c.band ? `<rect class="bd" x="${X(Math.min(t1, c.band.from || 0))}" width="${X(t1) - X(Math.min(t1, c.band.from || 0))}" y="${Y(c.band.hi)}" height="${Math.max(1, Y(c.band.lo) - Y(c.band.hi))}"/>${c.edge && c.band ? [c.band.lo, c.band.hi].map(v => `<line class="ed" x1="${L}" x2="${W - RR}" y1="${Y(v)}" y2="${Y(v)}"/>`).join("") : ""}` : ""}
${ticks(lo, hi, 3).map(v => `<line class="gr" x1="${L}" x2="${W - RR}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${L - 6}" y="${Y(v) + 3.5}" text-anchor="end">${N(v, 4)}</text>`).join("")}${xt.map(t => `<text class="ax" x="${X(t)}" y="${H - 5}" text-anchor="${X(t) > W - RR - 14 ? "end" : "middle"}">${T(t)}</text>`).join("")}${mk}${c.s.map(s => `<path class="ln ${s.cls}" d="${path(s)}"/>`).join("")}<g class="hv"></g></svg><div class="rp-tip"></div></figure>`
}
document.addEventListener("pointermove", e => {
 const v = e.target.closest && e.target.closest("svg[data-ch]"); document.querySelectorAll(".rp-tip.on").forEach(x => { if (!v || x.previousElementSibling !== v) { x.classList.remove("on"); const h = x.previousElementSibling.querySelector(".hv"); if (h) h.innerHTML = "" } }); if (!v) return;
 const c = CH.get(v.dataset.ch); if (!c) return; const b = v.getBoundingClientRect(), t = ((e.clientX - b.left) / b.width * W - L) / (W - L - RR) * (c.t1 - c.t0) + c.t0;
 const r = c.rows.reduce((p, q) => Math.abs(q.t - t) < Math.abs(p.t - t) ? q : p), x = c.X(r.t);
 v.querySelector(".hv").innerHTML = `<line x1="${x}" x2="${x}" y1="${TP}" y2="${c.H - B}"/>` + c.s.map(s => Number.isFinite(s.f(r)) ? `<circle class="${s.cls}" cx="${x}" cy="${c.Y(s.f(r))}" r="4"/>` : "").join("");
 const tip = v.nextElementSibling; tip.innerHTML = `<b>${T(r.t)}</b>${c.s.map(s => `<span><i class="${s.cls}"></i>${esc(s.l)}: ${N(s.f(r), 4)}</span>`).join("")}`; tip.classList.add("on");
 tip.style.left = `${Math.min(b.width - tip.offsetWidth - 4, Math.max(0, x / W * b.width + 10))}px`
});
const meter = f => `<span class="rp-m"><i style="width:${Math.round(Math.max(0, Math.min(1, f)) * 100)}%"></i></span>`;

/* ---------- sections ---------- */
/** Missed objectives: when, after what, what the record shows, where to look (assessment/why.js). */
function whySec(R) {
 const L = R.why || [], before = w => { const M = w.chart ? w.chart.marks.filter(m => m.t <= w.t) : []; return M.length || !w.after ? M : [w.after] }; if (!L.length) return "";
 return `<section id="rp-why"><h2>What went wrong, in order of time</h2>${L.map(w => {
  const c = w.chart, first = w.same !== undefined && R.lines[w.same], S = [...(first ? [] : w.steps.map(s => ({ t: s.t, s: s.s }))), ...before(w).map(m => ({ t: m.t, s: m.n ? `${m.n} (${m.l}).` : `${m.l}.` })), ...(w.t === null ? [] : [{ t: w.t, s: `${w.what}.`, miss: true }])].map((s, i) => ({ ...s, i })).sort((a, b) => (a.t ?? -1) - (b.t ?? -1) || !!a.miss - !!b.miss || a.i - b.i), both = c && Number.isFinite(c.lo) && Number.isFinite(c.hi), M = c ? [...c.marks.map(m => ({ t: m.t, n: m.n || m.l })), { t: c.at, n: "missed here", miss: true }] : [];
  return `<article class="rp-w"><h3>${esc(R.lines[w.i].l)}</h3>${w.t === null ? `<p>${esc(w.what)}</p>` : ""}${S.length ? `<table class="rp-t rp-l"><tbody>${S.map(s => `<tr class="${s.miss ? "miss" : ""}"><td>${s.t === null ? "Before" : T(s.t)}</td><td>${esc(s.s)}</td></tr>`).join("")}</tbody></table>` : ""}
${first ? `<p>The loops show the same as for “${esc(first.l)}”.</p>` : w.look ? `<p class="lk"><b>Where to look.</b> ${esc(w.look)}</p>` : ""}${c && c.rows.length > 1 ? chart({ title: c.l, unit: c.u, t0: c.t0, gap: 150, rows: c.rows, marks: M, ...(both ? { band: { lo: c.lo, hi: c.hi } } : {}), edge: true, h: 175, s: [{ l: "process", cls: "p1", f: r => r.v }, ...(both ? [] : [["low limit", c.lo], ["high limit", c.hi]].filter(x => Number.isFinite(x[1])).map(([l, v]) => ({ l, cls: "sp", f: () => v })))] }) + (c.mover ? chart({ title: c.mover, unit: "% (what the controller moves)", t0: c.t0, gap: 1e9, h: 90, lo: 0, hi: 100, rows: c.rows, marks: M.map(m => ({ t: m.t, n: "", miss: m.miss })), s: [{ l: c.mover, cls: "p3", f: r => r.op }] }) : "") : ""}</article>` }).join("")}
<p class="note">This comes from the record of the test. “Before” means already so when the test began. The record shows what happened and in which order; that is not always the cause. The direction of a controller is checked separately, by moving its output on a copy of the plant.</p></section>`
}
function marks(R) { const M = [...R.faults.map(f => ({ t: f.t, l: `${f.tag}: ${f.l.toLowerCase()} began` })), ...R.faults.filter(f => f.repaired !== null).map(f => ({ t: f.repaired, l: `${f.tag} repaired` })), ...R.line.filter(x => x.k === "plant" && /^Dist/.test(x.l)).map(x => ({ t: x.t, l: x.l }))].sort((a, b) => a.t - b.t); M.forEach((m, i) => { m.n = i + 1 }); return M }
/** Assignments: each objective with its judgement and reason, then safety. No figure that the assignment did not ask for. */
function overview3(R, o) {
 const J = R.judge === "design", n = k => R.lines.filter(l => l.status === k).length, k = [["Achieved", n("met")], ["Partly achieved", n("part")], ["Just missed", n("near")], ["Not achieved", n("fail")], [J ? "Cannot be judged" : "No evidence", n("none")]].filter((x, i) => !i || x[1]), W = R.score !== null;
 return `<section id="rp-over"><div class="rp-top">${W ? `<div class="rp-g"><span>${o.review ? (J ? "Proposed score" : "Measured score") : J ? "Provisional score" : "Score"}</span><b>${R.score}</b><em>/ 100</em></div>` : ""}<dl class="rp-k o">${k.map(([l, v]) => `<div><dt>${l}</dt><dd>${v} of ${R.lines.length}</dd></div>`).join("")}<div><dt>${J ? "Test" : "Process time"}</dt><dd>${T(R.t)}</dd><small>${J ? "of process time" : `of ${T(R.limit)}`}</small></div>${R.session && Number.isFinite(R.session.used) && R.session.allowed ? `<div><dt>Real time</dt><dd>${T(R.session.used)}</dd><small>of ${T(R.session.allowed)}</small></div>` : ""}</dl></div>
<table class="rp-t ob"><thead><tr><th>Objective</th><th>Judgement</th><th>Evidence</th>${W ? "<th>Points</th>" : ""}</tr></thead><tbody>${R.lines.map((l, i) => `<tr><td>${esc(l.l)}</td><td><span class="rs ${l.status}">${RS[l.status]}</span></td><td>${esc(l.why)}${o.say && (l.status === "fail" || l.status === "near") && o.say(i) ? `<em class="say">${esc(o.say(i))}</em>` : ""}</td>${W ? `<td>${N(l.v)} / ${N(l.w)}</td>` : ""}</tr>`).join("")}</tbody></table>
<h3>Safety violations</h3>${R.safety.length ? tbl(["Event", "Start", "End"], R.safety.map(x => [`${esc(x.l)}: ${esc(x.tag)}`, T(x.t0), x.t1 === null ? "still active" : T(x.t1)])) : "<p>None.</p>"}
<p class="note">${J ? "The design was put on a fresh plant, left alone until it was steady, and tested with the same disturbances every time. Only the objectives count, not how they were reached and nothing you tried before. “Just missed” is within 10 % of what was asked: it counts as not achieved until a person decides otherwise." : `Judged by replaying the run against the objectives only; the way they were reached does not matter. “Partly achieved” means at least half of what was asked. “No evidence” means the value did not exist in the run.`} ${o.say ? "" : "The instructor makes the final judgement."}</p></section>`
}
const design = R => { const D = R.design; if (!D) return ""; const none = !D.add.length && !D.del.length && !D.set.length && !D.links; return `<section id="rp-des"><h2>Changes to the plant</h2>${none ? "<p>The plant was not changed.</p>" : ""}${D.add.length ? `<h3>Added</h3>${tbl(null, D.add.map(x => [esc(x.tag), esc(x.l), x.cost === null ? "" : N(x.cost)]))}` : ""}${D.del.length ? `<h3>Removed from the original plant</h3>${tbl(null, D.del.map(x => [esc(x.tag), esc(x.l)]))}` : ""}${D.set.length ? `<h3>Design values set</h3>${tbl(["Unit", "Value", "Last setting"], D.set.slice(0, 80).map(x => [esc(x.tag), esc(x.f), esc(x.v)]))}` : ""}${D.cost !== null ? `<p>Equipment cost ${N(D.cost, 4)} of ${N(D.cap, 4)} ${esc(D.cur)}.</p>` : ""}</section>` };
/** Trends of what was judged and of the further values the instructor asked for. */
const reqCharts = (R, M) => (R.reqs || []).map(q => chart({ title: q.l, unit: q.u, rows: R.ser, marks: M, ...(q.lo !== null && q.hi !== null ? { band: { lo: q.lo, hi: q.hi, from: q.from } } : {}), s: [{ l: "process", cls: "p1", f: r => r.r ? r.r[q.i] : null }, ...(q.lo !== null && q.hi !== null ? [] : [["low limit", q.lo], ["high limit", q.hi]].filter(x => x[1] !== null).map(([l, v]) => ({ l, cls: "sp", f: () => v })))] })).join("") + (R.watch || []).map((w, i) => chart({ title: w.l, unit: w.u, rows: R.ser, marks: M, s: [{ l: w.l, cls: "p1", f: r => r.w ? r.w[i] : null }] })).join("");
function overview(R, o) {
 const nF = R.faults.length, fixed = R.faults.filter(f => f.repaired !== null).length, k = [["Process time", T(R.t), R.limit && !/recovered|gave/.test(R.status) ? `of ${T(R.limit)}` : ""]];
 if (R.session && Number.isFinite(R.session.used)) k.push(["Real time", T(R.session.used), R.session.allowed ? `of ${T(R.session.allowed)}` : ""]);
 if (R.quality !== null) k.push(["Product quality", P(R.quality), R.t < R.limit - 1 ? "of the required time on specification" : "of the time on specification"]);
 if (R.steady !== null) k.push(["Inside all limits", P(R.steady), "of the time run"]);
 if (nF) k.push(["Faults repaired", `${fixed} / ${nF}`, ""]);
 k.push(["Safety events", String(R.safety.length), R.safety.length ? R.safety.map(s => s.tag).join(", ") : "none"]);
 if (R.econ) k.push(["Operating cost", `${N(R.econ.total, 4)} ${esc(R.econ.cur)}`, R.econ.on > 0 ? `${N(R.econ.total / R.econ.on)} per m³ of good product` : "no product on specification"]);
 return `<section id="rp-over"><div class="rp-top"><div class="rp-g"><span>${o.review ? "Measured score" : "Grade"}</span><b>${R.score}</b><em>/ 100</em><small>${esc(STATUS[(R.session && R.session.status) || R.status] || R.status)}</small></div>
<div class="rp-cat">${R.cats.map(c => `<div><span>${esc(c.cat)}</span>${meter(c.f)}<b>${P(c.f)}</b><em>weight ${N(c.w)}</em></div>`).join("")}</div></div>
<dl class="rp-k">${k.map(([l, v, s]) => `<div><dt>${l}</dt><dd>${v}</dd><small>${esc(s)}</small></div>`).join("")}</dl>
${R.good.length || R.weak.length ? `<div class="rp-2"><div><h3>Went well</h3><ul>${R.good.map(x => `<li>${esc(x)}</li>`).join("") || "<li>Nothing recorded</li>"}</ul></div><div><h3>To improve</h3><ul>${R.weak.map(x => `<li>${esc(x)}</li>`).join("") || "<li>Nothing recorded</li>"}</ul></div></div>` : ""}
<h3>How the score is made up</h3>${tbl(["Objective", "Result", "Points"], R.lines.map(l => [esc(l.l), esc(l.why), `${N(l.v)} / ${N(l.w)}`]), "n3")}</section>`
}
function operation(R, M) {
 const C = R.bands.map(b => chart({ title: b.tag + (b.type === "quality" ? " (product quality)" : ""), unit: b.u, band: b, rows: R.ser, marks: M, s: [{ l: "process", cls: "p1", f: r => r.x[b.tag] && r.x[b.tag][0] }, ...(R.ser.some(r => r.x[b.tag] && r.x[b.tag][1] !== null && Math.abs(r.x[b.tag][1] - r.x[b.tag][0]) > (b.hi - b.lo) * 0.1) ? [{ l: "instrument showed", cls: "p4", f: r => r.x[b.tag] ? r.x[b.tag][1] : null }] : [])] })).join("");
 const loops = Object.keys((R.ser[R.ser.length - 1] || { c: {} }).c), C3 = reqCharts(R, M);
 const L2 = loops.map(tag => chart({ title: tag, unit: "% of range", lo: 0, hi: 100, h: 120, rows: R.ser, marks: M, s: [{ l: "PV", cls: "p1", f: r => r.c[tag] && r.c[tag][0] }, { l: "set point", cls: "sp", f: r => r.c[tag] && r.c[tag][1] }, { l: "output", cls: "p3", f: r => r.c[tag] && r.c[tag][2] }] })).join("");
 if (!C && !L2 && !C3) return "";
 return `<section id="rp-op"><h2>Operation</h2>${C3}${C}${M.length ? `<ol class="rp-mk">${M.map(m => `<li>${T(m.t)} ${esc(m.l)}</li>`).join("")}</ol>` : ""}
${tbl(["Measurement", "Limits", "Lowest", "Highest", "Time outside", "Counted inside"], R.bands.map(b => [esc(b.tag), `${N(b.lo)} – ${N(b.hi)} ${esc(b.u)}`, N(b.min), N(b.max), T(b.out) + (b.excused > 1 ? ` (${T(b.excused)} excused)` : ""), P(b.f)]))}
${R.bands.some(b => b.excused > 1) ? `<p class="note">Time outside the limits during the first 2 min after an upset or a repair is excused: nobody can prevent it.</p>` : ""}
${R.eps.length ? `<h3>Excursions and recoveries</h3>${tbl(["Measurement", "Left limits", "Back inside", "Furthest value"], R.eps.map(e => [esc(e.tag), T(e.t0), e.t1 === null ? "not recovered" : `${T(e.t1)} (after ${T(e.t1 - e.t0)})`, `${N(e.peak)} ${esc(e.u)}`]))}` : ""}
${L2 ? `<details class="rp-d"><summary>Controllers (${loops.length})</summary>${L2}</details>` : ""}</section>`
}
function faults(R) {
 const s = R.stats, eff = R.acts.filter(a => a.effect);
 return `<section id="rp-act"><h2>Faults and actions</h2>
${R.faults.length ? tbl(["Fault", "Began", "Checked in field", "Repair ordered", "Repaired", "Limits held meanwhile"], R.faults.map(f => [`${esc(f.tag)}: ${esc(f.l.toLowerCase())}`, T(f.t), T(f.checked), T(f.ordered), f.repaired === null ? "not repaired" : T(f.repaired), P(f.held)])) : `<p>No fault occurred in this run.</p>`}
${R.jobs.length ? `<h3>Field repairs</h3>${tbl(["Job", "Ordered", "Result"], R.jobs.map(j => [`${esc(j.tag)}: ${esc(j.l.toLowerCase())}`, T(j.t0), j.fixed ? "Fixed the fault" : j.needed ? "Useful" : "Not needed"]))}` : ""}
${eff.length ? `<h3>Operating changes and what followed</h3>${tbl(["Time", "Change", "What followed"], eff.map(a => [T(a.t), esc(a.l), `<span class="ef ${a.effect}">${EFFECT[a.effect]}</span>`]))}<p class="note">“What followed” compares the average distance from the limits before and after a change. It shows sequence, not proof of cause, and it does not change the score.</p>` : ""}
<h3>Statistics</h3>${tbl(null, [["Set point changes", s.spChanges], ["Mode changes", s.modeChanges], ["Manual output, valve and speed moves", s.opMoves], ["Items added", s.added], ["Field checks", s.checks], ["Time with an alarm active", `${T(s.alarmTime)} (most at once: ${s.alarmMax})`], ...(s.refused ? [["Actions refused by the scenario", s.refused]] : [])], "n2")}
${R.safety.length ? `<h3>Safety events</h3>${tbl(["Event", "Start", "End"], R.safety.map(x => [`${esc(x.l)}: ${esc(x.tag)}`, T(x.t0), x.t1 === null ? "still active" : T(x.t1)]))}` : ""}</section>`
}
function cost(R) {
 const E = R.econ, used = R.use.filter(u => u.qty > 0);
 if (!E) return used.length ? `<section id="rp-eco"><h2>Consumption</h2>${tbl(["Resource", "Used"], used.map(u => [esc(u.l), `${N(u.qty)} ${u.unit}`]), "n2")}<p class="note">Metered by the simulation. ${R.v3 ? "No prices were set." : "Cost was not part of this score."}</p></section>` : "";
 const S = E.score, mx = Math.max(...E.lines.map(l => l.cost), 1e-9), c = costCurve(R), cur = esc(E.cur);
 return `<section id="rp-eco"><h2>Economics</h2>
<table class="rp-t rp-bar"><thead><tr><th>Category</th><th>Used</th><th>Price</th><th></th><th>Cost (${cur || "units"})</th></tr></thead><tbody>${E.lines.slice().sort((a, b) => b.cost - a.cost).map(l => `<tr title="${esc(l.l)}: ${N(l.cost, 4)} ${cur}"><td>${esc(l.l)}</td><td>${N(l.qty)} ${l.unit}</td><td>${N(l.price)}</td><td>${meter(l.cost / mx)}</td><td>${N(l.cost, 4)}</td></tr>`).join("")}<tr class="sum"><td>Total</td><td></td><td></td><td></td><td>${N(E.total, 4)}</td></tr></tbody></table>
${c && c.length > 1 ? chart({ title: "Cumulative operating cost", unit: E.cur, rows: c.map(([t, v]) => ({ t, v })), lo: 0, h: 130, hi: Math.max(...c.map(x => x[1])) * 1.05 || 1, s: [{ l: "cost", cls: "p1", f: r => r.v }] }) : ""}
${!S ? "</section>" : `<h3>Economic score: ${P(S.f)}</h3>${tbl(["", "This run", S.kind === "reference" ? "Reference solution" : "Undisturbed plant, no operator"], [["Cost per m³ of product on specification", N(S.c), N(S.cr)], ["Product on specification, m³", N(E.on), S.on ? N(S.on) : "—"]])}
<p>${S.c === null || S.c === undefined ? "" : `Cost ratio ${N(S.ratio)}. Full marks at ${N(S.full)} or less, none at ${N(S.zero)} or more: price part ${P(S.price)}. `}${S.f > 0 ? `Score = price part ${P(S.price)} × quality ${P(S.quality)} × production ${P(S.prodF)} = ${P(S.f)}.` : esc(S.why) + "."}</p>
<p class="note">${S.kind === "baseline" ? "The comparison is the same plant with its disturbances but without faults or operator. It is a yardstick, not the cheapest possible operation. " : ""}Cost counts only when the product was on specification at least ${P(S.gate)} of the time and nothing was released, so shutting down or making poor product never pays.</p></section>`}`
}
const LK = { plant: "Plant", act: "Student", crew: "Crew", report: "Report", safety: "Safety", alarm: "Alarm", ok: "Recovered", note: "" };
const timeline = R => `<section id="rp-line"><h2>Timeline</h2><table class="rp-t rp-l"><tbody>${R.line.map(x => `<tr class="k-${x.k}"><td>${T(x.t)}</td><td>${LK[x.k] ?? ""}</td><td>${esc(x.l)}${x.effect && x.effect !== "none" ? ` <span class="ef ${x.effect}">${EFFECT[x.effect]}</span>` : ""}</td></tr>`).join("")}</tbody></table></section>`;

/** Opens the report. o: { title, sub, review, why: show what went wrong, head (HTML before), tail (HTML after the overview), buttons: [{l, f, on}], onClose } */
let cur = null;
export function openReport(R, o) {
 const on = k => !R.evidence || R.evidence.includes(k); CH.clear(); cur = o; const M = marks(R), S = [["rp-over", "Result", R.v3 ? overview3(R, o) : overview(R, o)], ["rp-why", "What went wrong", o.why && whySec(R)], ["rp-op", "Operation", on("op") && operation(R, M)], ["rp-des", "Changes to the plant", on("des") && design(R)], ["rp-act", "Faults and actions", on("act") && faults(R)], ["rp-eco", R.econ ? "Economics" : "Consumption", on("eco") && cost(R)], ["rp-sol", o.tailName || "", o.tail ? `<section id="rp-sol">${o.tail}</section>` : ""], ["rp-line", "Timeline", on("line") && timeline(R)]].filter(s => s[2]);
 const p = $("page"); p.dataset.kind = "report"; p.innerHTML = `<nav aria-label="Report sections"><button class="back" data-rpclose>${ico("x")} ${esc(o.close || "Close report")}</button><h2>Report</h2>${S.map(([id, l]) => `<button data-rpgo="${id}">${esc(l)}</button>`).join("")}<div class="rp-b">${(o.buttons || []).map((b, i) => `<button data-rpb="${i}" class="${b.on ? "on" : ""}">${esc(b.l)}</button>`).join("")}</div></nav>
<div class="pc rp"><div><h1>${esc(o.title)}</h1><p class="lead">${esc(o.sub || "")}</p>${o.head || ""}${S.map(s => s[2]).join("")}</div></div>`;
 p.classList.add("on"); p.querySelector(".pc").scrollTop = 0; poke()
}
export function closeReport() { $("page").classList.remove("on"); const o = cur; cur = null; poke(); if (o && o.onClose) o.onClose() }
$("page").addEventListener("click", e => {
 if ($("page").dataset.kind !== "report") return;
 if (e.target.closest("[data-rpclose]")) return closeReport();
 const g = e.target.closest("[data-rpgo]"); if (g) { const s = $(g.dataset.rpgo); if (s) s.scrollIntoView({ behavior: "smooth", block: "start" }); return }
 const b = e.target.closest("[data-rpb]"); if (b && cur) cur.buttons[+b.dataset.rpb].f()
});
/* Paper is white: print with the light theme, whatever the screen uses. */
let was;
addEventListener("beforeprint", () => { was = document.documentElement.dataset.theme; document.documentElement.dataset.theme = "light" });
addEventListener("afterprint", () => { if (was === undefined) delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = was });
