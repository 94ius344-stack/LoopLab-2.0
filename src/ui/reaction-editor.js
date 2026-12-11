/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Editor of a reactor's own reaction (Advanced). Meant for a teacher who has published kinetic data. Nothing here simulates:
   reactions.js userReaction() decides what may run, and this editor only shows its verdict. */
import { SUBSTANCES, SOLVENT } from "../core/substances.js";
import { userReaction, kOf, eqText } from "../core/reactions.js";
import { ui, $ } from "./state.js";
import { esc } from "./symbols.js";
import { modal, closeModal, toast } from "./sheets.js";
import { snap, changed } from "./edit.js";
import { unitBy } from "../engine.js";

const NR = 2, NP = 3, W = SOLVENT.key;
let D = null;   // draft: { id, r: [[key, coef, order]], p: [[key, coef]], n, k0, Ea, dH, lo, hi, src } as typed
const opts = (v, water) => `<option value="">—</option>${water ? `<option value="${W}"${v === W ? " selected" : ""}>Water (not tracked)</option>` : ""}${Object.entries(SUBSTANCES).map(([k, s]) => `<option value="${k}"${v === k ? " selected" : ""}>${esc(s.n)}</option>`).join("")}`;
const n = v => String(v).trim() === "" ? NaN : +v;
/** The draft as the data that is stored. */
function data() {
 const nu = {}, ord = {};
 for (const [k, c, o] of D.r) if (k) { nu[k] = (nu[k] || 0) - n(c); if (k !== W) ord[k] = n(o) }
 for (const [k, c] of D.p) if (k) nu[k] = (nu[k] || 0) + n(c);
 return { n: D.n.trim().slice(0, 40), nu, ord, k0: n(D.k0), Ea: n(D.Ea), dH: String(D.dH).trim() === "" ? null : n(D.dH), T: [n(D.lo), n(D.hi)], src: D.src.trim().slice(0, 200) }
}
const g = v => +v.toPrecision(3);
function verdict() {
 const d = data(), dup = [...D.r, ...D.p].map(x => x[0]).filter(Boolean), v = dup.length !== new Set(dup).size ? { errs: ["Use each substance once"] } : userReaction(d);
 if (v.errs) return `<div class="rxv bad" role="status"><b>Not ready</b><ul>${v.errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>`;
 const q = v.R.steps[0], T = v.R.T;
 return `<div class="rxv ok" role="status"><b>Ready</b><p>${esc(v.R.eq)}. The atoms balance.</p><p>k = ${g(kOf(q, T[0]))} at ${T[0]} °C and ${g(kOf(q, T[1]))} at ${T[1]} °C, in the units of k₀.</p></div>`
}
function draw() {
 const a = document.activeElement, id = a && a.dataset ? a.dataset.rf : null, at = a && a.selectionStart;
 const row = (x, i, side) => `<tr><td><select data-rf="${side}s${i}" aria-label="${side === "r" ? "Reactant" : "Product"} ${i + 1}">${opts(x[0], true)}</select></td><td><input class="num" inputmode="decimal" data-rf="${side}c${i}" aria-label="Amount" value="${esc(x[1])}"></td>${side === "r" ? `<td>${x[0] && x[0] !== W ? `<input class="num" inputmode="decimal" data-rf="ro${i}" aria-label="Order" value="${esc(x[2])}">` : ""}</td>` : ""}</tr>`;
 $("mbx").className = "bx"; $("mbx").innerHTML = `<div class="ms rxe"><h3>Own reaction</h3>
<p class="msg">One step, rate = k₀·exp(−Ea/RT)·Π c<sup>order</sup> in mol/(L s). For data you have from a source. LoopLab checks the form, not the numbers.</p>
<label class="mf"><span>Name</span><input data-rf="n" maxlength="40" value="${esc(D.n)}"></label>
<h4>Reactants</h4><table class="mp"><tr><th>Substance</th><th>mol</th><th>Order</th></tr>${D.r.map((x, i) => row(x, i, "r")).join("")}</table>
<h4>Products</h4><table class="mp"><tr><th>Substance</th><th>mol</th></tr>${D.p.map((x, i) => row(x, i, "p")).join("")}</table>
<h4>Kinetics</h4><div class="mg"><label class="mf"><span>k₀, L, mol, s</span><input class="num" data-rf="k0" inputmode="decimal" placeholder="e.g. 2.1e10" value="${esc(D.k0)}"></label><label class="mf"><span>Ea, kJ/mol</span><input class="num" data-rf="Ea" inputmode="decimal" value="${esc(D.Ea)}"></label><label class="mf"><span>ΔH, kJ/mol of equation</span><input class="num" data-rf="dH" inputmode="decimal" placeholder="empty: no heat" value="${esc(D.dH)}"></label><label class="mf"><span>Data from, °C</span><input class="num" data-rf="lo" inputmode="decimal" value="${esc(D.lo)}"></label><label class="mf"><span>to, °C</span><input class="num" data-rf="hi" inputmode="decimal" value="${esc(D.hi)}"></label></div>
<label class="mf"><span>Source of the numbers</span><input data-rf="src" maxlength="200" placeholder="Author, title, year" value="${esc(D.src)}"></label>
<div id="rxV">${verdict()}</div>
<div class="btns"><button data-mclose>Cancel</button>${unitBy(ui.fs, D.id).p.rx === "user" ? `<button data-rxo="del">Remove own reaction</button>` : ""}<button class="on" data-rxo="ok">Use this reaction</button></div></div>`;
 $("modal").classList.add("on");
 if (id) { const e = $("mbx").querySelector(`[data-rf="${id}"]`); if (e) { e.focus(); if (at !== undefined && e.setSelectionRange) try { e.setSelectionRange(at, at) } catch { } } }
}
/** Opens the editor for reactor u. */
export function reactionEditor(u) {
 const d = u.p.rxd || {}, nu = d.nu || {}, r = Object.keys(nu).filter(k => nu[k] < 0), p = Object.keys(nu).filter(k => nu[k] > 0), num = v => v === null || v === undefined || Number.isNaN(v) ? "" : String(v);
 D = { id: u.id, n: d.n || "", r: [...Array(NR)].map((_, i) => r[i] ? [r[i], num(-nu[r[i]]), num(d.ord && d.ord[r[i]] !== undefined ? d.ord[r[i]] : 1)] : ["", "1", "1"]), p: [...Array(NP)].map((_, i) => p[i] ? [p[i], num(nu[p[i]])] : ["", "1"]), k0: num(d.k0), Ea: num(d.Ea), dH: num(d.dH), lo: num(d.T ? d.T[0] : 20), hi: num(d.T ? d.T[1] : 60), src: d.src || "" };
 modal(""); draw()
}
function take(e) {
 const f = e.target.dataset.rf; if (!D || !f) return false; const v = e.target.value, m = /^([rp])([sc])(\d)$/.exec(f);
 if (m) { D[m[1]][+m[3]][m[2] === "s" ? 0 : 1] = v; if (m[2] === "s") { draw(); return true } }
 else if (f[0] === "r" && f[1] === "o") D.r[+f[2]][2] = v; else D[f] = v;
 $("rxV").innerHTML = verdict(); return true
}
$("mbx").addEventListener("input", e => { if (D && $("mbx").querySelector(".rxe")) take(e) });
$("mbx").addEventListener("change", e => { if (D && $("mbx").querySelector(".rxe") && e.target.tagName === "SELECT") take(e) });
$("mbx").addEventListener("click", e => {
 const b = e.target.closest("[data-rxo]"); if (!b || !D || !$("mbx").querySelector(".rxe")) return; const u = unitBy(ui.fs, D.id); if (!u) return;
 if (b.dataset.rxo === "del") { snap(); delete u.p.rxd; u.p.rx = ""; D = null; closeModal(); changed(true); toast(`${u.tag}: own reaction removed`); return }
 const d = data(), dup = [...D.r, ...D.p].map(x => x[0]).filter(Boolean); if (dup.length !== new Set(dup).size || userReaction(d).errs) { $("rxV").innerHTML = verdict(); return }
 snap(); u.p.rxd = d; u.p.rx = "user"; D = null; closeModal(); changed(true); toast(`${u.tag}: ${eqText(d.nu)}`)
});
