/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Chemistry in the interface: reaction data sheet, substance data and the
   composition part of the stream specification. No simulation here. */
import { SUBSTANCES, SOURCES, NMAX, compText, baseOf } from "../core/substances.js";
import { pHOfE, modelOf } from "../core/models.js";
import { pHOfComp } from "../core/acidbase.js";
import { ui } from "./state.js";
import { REACTIONS, reactantsOf, userReaction, rangeText, cmText } from "../core/reactions.js";
import { reactText, feedNotes } from "../flowsheet/chem-check.js";
import { CU, shown } from "../storage/mixtures.js";
import { esc } from "./symbols.js";
import { modal } from "./sheets.js";

const N = k => SUBSTANCES[k].n, num = v => +(+v).toPrecision(5);
const srcLine = k => { const s = SOURCES[k]; return s ? `<li><b>${esc(s.t)}</b>. ${esc(s.by)}. ${esc(s.lic)}.${s.url ? ` <span class="url">${esc(s.url)}</span>` : ""}</li>` : "" };

/* ---------- reaction data ---------- */
/** Data sheet of reaction R (a built-in one or the reactor's own). */
export function reactionM(R) {
 if (!R) return; const S = [...new Set(R.facts.map(f => f[3]).filter(Boolean))];
 modal(`<div class="rxd"><h3>${esc(R.n)}</h3><p class="eqn">${esc(R.eq)}</p>${R.steps.length > 1 ? `<p class="msg">Calculated steps: ${R.steps.map(s => esc(s.n)).join("; ")}.</p>` : ""}
<table class="ktab"><tr><th>Value</th><th>Used in LoopLab</th><th>Conditions</th></tr>${R.facts.map(([l, v, c]) => `<tr><td>${esc(l)}</td><td>${esc(v)}</td><td class="g">${esc(c)}</td></tr>`).join("")}<tr><td>Range of the data</td><td>${rangeText(R)}</td><td class="g">${cmText(R)}</td></tr></table>
<p class="msg">${R.notes.map(esc).join(" ")}</p><h4>Sources</h4><ul class="srcs">${R.user ? `<li><b>Given by the user</b>. ${esc(R.src)}. Not checked by LoopLab.</li>` : S.map(srcLine).join("")}</ul><div class="btns"><button class="on" data-mclose>Close</button></div></div>`)
}
export const reactionOptions = u => { const o = userReaction(u && u.p.rxd).R; return [["", "No reaction, mixing only"], ...Object.entries(REACTIONS).map(([k, R]) => [k, R.s]), ...(o ? [["user", `Own: ${o.n}`]] : [])] };
export const needsText = R => { return R ? `Needs ${reactantsOf(R).map(k => N(k).toLowerCase()).join(" and ")}${R.with ? `, ${R.need} mol per mol ${N(R.key).toLowerCase()}` : ""}.` : "" };

/* ---------- composition editor ---------- */
const found = D => { const q = D.sq.trim().toLowerCase(); return Object.entries(SUBSTANCES).filter(([k, s]) => !(k in D.comp) && (!q || [s.n, s.s.normalize("NFKD"), s.f, s.show.normalize("NFKD"), s.alt || "", s.cid || ""].join(" ").toLowerCase().includes(q))) };
export const foundHTML = D => found(D).map(([k, s]) => `<button type="button" data-sadd="${k}"><span>${esc(s.n)}</span><em>${esc(s.show)}</em></button>`).join("") || `<p class="msg">No substance matches. LoopLab knows ${Object.keys(SUBSTANCES).length} substances.</p>`;
function info(k) {
 const s = SUBSTANCES[k]; return `<tr class="sinf"><td colspan="4"><table class="mp"><tr><th>Formula</th><td>${esc(s.show)}</td><td class="src">${s.cid ? `PubChem CID ${s.cid}` : "From the reaction equation; no database entry was found"}</td></tr><tr><th>Molar mass</th><td>${s.M} g/mol</td><td class="src">Calculated from IUPAC atomic weights</td></tr><tr><th>Density, viscosity, boiling point</th><td>—</td><td class="src">Not used by the simulation, so not listed</td></tr></table><p class="msg">${esc(reactText(k))}</p></td></tr>`
}
/** The composition part. D: the draft of the specification with comp {key: mol/L}, adv open, cu unit, sq search, si open data, ct typed text, mxn name. */
export function compHTML(D, c) {
 const K = Object.keys(D.comp), gas = !!(c && c.gas); if (D.ro) return K.length ? `<p class="msg">Contains ${esc(compText(D.comp))}.</p>` : "";
 const head = `${K.length ? `<p class="msg">Contains <b>${esc(compText(D.comp))}</b>. LoopLab calculates these concentrations through the plant.</p>` : ""}${feedNotes(D.comp, gas).map(t => `<p class="msg hz">${esc(t)}.</p>`).join("")}`;
 if (!D.adv) return `${head}<div class="btns l"><button type="button" data-adv="1" aria-expanded="false">Advanced: composition…</button></div>`;
 const e = baseOf(D.comp), U = CU[D.cu][0], eqm = !!ui.fs && modelOf(ui.fs).pH === "eq", pq = eqm ? pHOfComp(D.comp, 25) : undefined;
 return `<h4>Composition <button type="button" class="lnk" data-adv="0" aria-expanded="true">Close Advanced</button></h4>${head}${gas ? `<p class="msg">This fluid is a gas. Choose a liquid to dissolve substances in it.</p>${K.map(k => `<button type="button" data-sdel="${k}">Remove ${esc(N(k))}</button>`).join("")}` : `<div class="segw" role="group" aria-label="Unit">${Object.entries(CU).map(([k, [l]]) => `<button type="button" data-cu="${k}" class="${D.cu === k ? "on" : ""}">${l}</button>`).join("")}</div>
${K.length ? `<table class="mp cmp">${K.map(k => `<tr><th>${esc(N(k))}</th><td class="mi"><input class="num" inputmode="decimal" data-sc="${k}" aria-label="${esc(N(k))}, ${U}" value="${D.ct && k in D.ct ? esc(D.ct[k]) : shown(D, k)}"><em>${U}</em></td><td><button type="button" data-sinf="${k}" aria-expanded="${D.si === k}">Data</button></td><td><button type="button" data-sdel="${k}" aria-label="Remove ${esc(N(k))}">×</button></td></tr>${D.si === k ? info(k) : ""}`).join("")}</table>` : `<p class="msg">No dissolved substances.</p>`}
${eqm ? (pq !== undefined ? `<p class="msg">pH ${pq.toFixed(2)} at 25 °C follows from the acids, bases and buffers in it (equilibrium, ideal solution). At other temperatures LoopLab calculates it again.</p>` : "") : e !== undefined ? `<p class="msg">pH ${pHOfE(e).toFixed(1)} follows from the acid and base in it. Strong acids and bases only, 25 °C.</p>` : ""}
${K.length < NMAX ? `<input id="msS" type="search" placeholder="Add a substance: name, formula or CID" aria-label="Add a substance" value="${esc(D.sq)}"><div class="sfl">${foundHTML(D)}</div>` : `<p class="msg">A stream can carry ${NMAX} substances.</p>`}
${K.length ? `<div class="msv"><input data-mxn maxlength="24" placeholder="Name of this mixture" aria-label="Name of this mixture" value="${esc(D.mxn)}"><button type="button" data-mxs>Save mixture</button></div>` : ""}<p class="msg">Concentrations are per litre of solution, with 1 kg/L as everywhere in LoopLab. Solubility is checked only for salt. Saved mixtures stay on this computer and can be used in every project.</p>`}`
}
