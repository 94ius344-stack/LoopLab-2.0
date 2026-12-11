/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Material stream specification: one dialog for every source (fluid, source type, conditions, properties) and a short one
   for products. It edits a draft; Apply writes it as one undo step. Design data needs Build mode (or a stream the student
   added in a scenario); otherwise the dialog is read-only and operating values are changed in Properties. */
import { unitBy, PATM } from "../engine.js";
import { CHEMICALS, CHEM_GROUPS } from "../core/chemicals.js";
import { PROPS, NOT_MODELLED, GAS_NOTE, DESTS, materialOf, destOf, designOf, setDesign, mixText } from "../core/materials.js";
import { parseComp, compStr, compOf, baseOf } from "../core/substances.js";
import { pHOfE, modelOf } from "../core/models.js";
import { ionsOf } from "../core/acidbase.js";
import { feedPH } from "../core/substances.js";
import { compHTML, foundHTML } from "./chem-ui.js"; import { setConc, mixtures, saveMixture, dropMixture } from "../storage/mixtures.js";
import { limit } from "../storage/import-export.js";
import { ui, $, fmt, building } from "./state.js";
import { fq, fv, un, cv, back, qOfUnit } from "./units.js";
import { esc } from "./symbols.js";
import { modal, toast } from "./sheets.js";
import { snap, changed, select } from "./edit.js";
import { scn, mine, editWhy } from "./access.js";

let D = null;                                                  // open draft; F, P and T in display units (ui/units.js)
const dv = (k, v) => num(cv(k, +v));                           // internal → shown

const canEdit = u => building() || (!!scn() && mine(u) && !editWhy(u));
const num = v => v === null || v === undefined || !Number.isFinite(+v) ? "" : +(+v).toFixed(4);
const open = () => D && $("modal").classList.contains("on") && !!$("mbx").querySelector(".ms");

/** Opens the specification of a source or product. fresh: just placed, so Cancel takes it off the sheet again. */
export function openSpec(u, fresh = false) {
 if (!u || (u.type !== "feed" && u.type !== "product")) return;
 const m = materialOf(u), p = u.p;
 D = { id: u.id, type: u.type, fresh, ro: !canEdit(u), tag: u.tag, err: "", q: "", P: dv("P", designOf(u, "P")) };
 if (u.type === "product") D.dest = destOf(u);
 else Object.assign(D, { key: m.key || (m.s ? "custom" : fresh ? "" : "custom"), mat: m.key ? "" : m.s, mode: p.mode, F: dv("F", designOf(u, "F")), T: dv("T", designOf(u, "T")), pH: num(p.pH), cp: num(p.cp ?? 4.18), x: num(p.x ?? 0), cat: m.lib ? m.lib.g : m.s || !fresh ? "c" : 0, comp: { ...parseComp(p.comp) }, adv: false, cu: "mol", sq: "", si: "", mxn: m.key ? "" : m.s, ct: null });
 if (fresh && u.type === "feed") { if (!D.key) pick("water"); const g = ui.cmp.segs.find(s => s.a.u.id === u.id); if (g && g.items.some(i => i.el && ["valve", "pump", "comp", "psv"].includes(i.el.type))) D.mode = "P" }
 modal(""); $("mbx").className = "bx wide"; draw(); const f = $("mbx").querySelector(fresh ? "#msQ" : "[data-m=tag]"); if (f && !D.ro) setTimeout(() => f.focus(), 30)
}
function pick(key) {
 const c = CHEMICALS[key]; D.key = key; if (!c) { D.cat = "c"; return }
 D.cat = c.g; D.pH = c.pH; D.cp = c.cp; D.T = dv("T", c.T); D.comp = { ...parseComp(c.comp) }; D.ct = null; D.mxn = ""
}
function pickMix(m) { Object.assign(D, { key: "custom", cat: "m", mat: m.n, mxn: m.n, pH: m.pH, cp: m.cp, T: dv("T", m.T), comp: { ...parseComp(m.comp) }, ct: null }) }

/* ---------- views ---------- */
const dis = () => D.ro ? " disabled" : "";
const field = (k, l, u, hint) => `<label class="mf"><span>${l}</span><span class="mi"><input class="num" inputmode="decimal" data-m="${k}" value="${esc(D[k])}"${dis()}><em>${u}</em></span>${hint ? `<small>${hint}</small>` : ""}</label>`;
const calc = (l, v, u) => `<div class="mf calc"><span>${l}</span><span class="mi"><b>${v}</b><em>${u}</em></span><small>Calculated by the network</small></div>`;
const tagField = () => `<label class="mf"><span>Tag</span><input data-m="tag" maxlength="24" value="${esc(D.tag)}"${building() ? dis() : " disabled"}></label>`;
function list() {
 const q = D.q.trim().toLowerCase(), all = Object.entries(CHEMICALS), L = q ? all.filter(([, c]) => [c.n, c.f.normalize("NFKD"), c.s.normalize("NFKD"), c.alt || "", CHEM_GROUPS[c.g]].join(" ").toLowerCase().includes(q)) : all.filter(([, c]) => c.g === D.cat);
 const M = q ? mixtures().filter(m => m.n.toLowerCase().includes(q)) : D.cat === "m" ? mixtures() : [], own1 = M.map(m => `<span class="mxr"><button type="button" data-mxp="${esc(m.n)}" class="${D.key === "custom" && D.mat === m.n ? "on" : ""}"${dis()}><span>${esc(m.n)}</span><em>your mixture</em></button><button type="button" data-mxd="${esc(m.n)}" aria-label="Delete ${esc(m.n)}" title="Delete this mixture">×</button></span>`).join("");
 if (!q && D.cat === "m") return own1 || `<p class="msg">No mixtures yet. Open Advanced, set a composition and save it.</p>`;
 const own = !q && D.cat === "c" || q && "custom fluid".includes(q);
 return (own1 + L.map(([k, c]) => `<button type="button" data-fl="${k}" class="${D.key === k ? "on" : ""}" aria-pressed="${D.key === k}"${dis()}><span>${esc(c.n)}</span><em>${esc(c.f)}</em></button>`).join("") + (own ? `<button type="button" data-fl="custom" class="${D.key === "custom" ? "on" : ""}" aria-pressed="${D.key === "custom"}"${dis()}><span>Custom fluid</span><em>your values</em></button>` : "")) || `<p class="msg">No fluid matches.</p>`
}
const cats = () => [...CHEM_GROUPS.map((n, i) => [i, n]), ["c", "Custom fluid"], ["m", "My mixtures"]].map(([i, n]) => `<button type="button" data-ct="${i}" class="${!D.q && D.cat === i ? "on" : ""}"${dis()}>${esc(n)}</button>`).join("");
function ident() {
 const c = CHEMICALS[D.key];
 if (!c && D.ro) return `<div class="mid"><b>${esc(D.mat || "Unspecified fluid")}</b></div>${scn() && !mine(unitBy(ui.fs, D.id)) ? "" : compHTML(D, c)}`;
 if (!c) return `<label class="mf"><span>Fluid name</span><input data-m="mat" maxlength="24" placeholder="e.g. Process liquid" value="${esc(D.mat)}"${dis()}></label>${compHTML(D, c)}`;
 return `<div class="mid"><b>${esc(c.n)}</b>${c.f ? `<span>${esc(c.f)}</span>` : ""}${c.haz ? `<span class="hz">${esc(c.haz)}</span>` : ""}${c.sol ? `<p>Property values are typical of a ${esc(c.sol)}. The concentration itself is not simulated.</p>` : ""}${c.gas ? `<p>${GAS_NOTE}</p>` : ""}</div>${scn() && !mine(unitBy(ui.fs, D.id)) ? "" : compHTML(D, c)}`
}
function live(u) {                                             // solved values of the outlet pipe; hidden in a scenario
 const s = !scn() && ui.fs.streams.find(x => x.a[0] === u.id); return s ? { F: s.s.F, P: s.s.P - PATM } : null
}
function conditions(u) {
 const z = live(u), same = D.mode === u.p.mode && z, v = k => same ? fv(k, z[k], 2) : "—";
 return `<div class="segw" role="group" aria-label="Source type">${[["F", "Fixed flow"], ["P", "Supply pressure"]].map(([k, l]) => `<button type="button" data-md="${k}" class="${D.mode === k ? "on" : ""}"${dis()}>${l}</button>`).join("")}</div>
<p class="msg">${D.mode === "F" ? "You set the flow. An idealised source, not a pump: it delivers this flow at whatever pressure the line needs, unless the line cannot pass it." : "You set the pressure. The flow follows from the valves, pumps and pipes downstream."}</p>
<div class="mg">${D.mode === "F" ? field("F", "Flow", un("F")) + calc("Pressure", v("P"), un("P")) : field("P", "Supply pressure", un("P")) + calc("Flow", v("F"), un("F"))}${field("T", "Temperature", un("T"))}</div>`
}
function props(u) {
 if (scn() && !mine(u)) return "";                              // a hidden disturbance may have changed them
 const c = CHEMICALS[D.key], L = PROPS.filter(a => !(a.k === "pH" && c && c.noPH)), e = baseOf(D.comp), eqm = modelOf(ui.fs).pH === "eq", byC = a => a.k === "pH" && (eqm ? ionsOf(D.comp).rel : e !== undefined);
 return `<h4>Fluid properties</h4><table class="mp">${L.map(a => { const d = c && c[a.k] !== undefined ? c[a.k] : null, ed = d !== null && +D[a.k] !== d; if (byC(a)) return `<tr><th title="${esc(a.d)}">${a.l}</th><td class="mi"><input class="num" aria-label="${a.l}" value="${pHOfE(e).toFixed(2)}" disabled><em>${a.u}</em></td><td class="src">From the composition</td></tr>`; return `<tr><th title="${esc(a.d)}">${a.l}</th><td class="mi"><input class="num" inputmode="decimal" data-m="${a.k}" aria-label="${a.l}" value="${esc(D[a.k])}"${dis()}><em>${a.u}</em></td><td class="src">${d === null ? "Set by you" : ed ? `Changed · library ${d}${D.ro ? "" : ` <button type="button" data-lr="${a.k}">Reset</button>`}` : "From library"}</td></tr>` }).join("")}</table>
${c && c.noPH ? `<p class="msg">pH does not apply to this fluid. It is carried as neutral.</p>` : ""}<p class="msg">${NOT_MODELLED}</p>`
}
const foot = () => D.ro ? `<p class="msg">${scn() ? "The design of this stream cannot be changed in this scenario." : "Design data is changed in Build mode. Flow, pressure and temperature can be changed in Properties while the plant runs."}</p><div class="btns"><button class="on" data-mclose>Close</button></div>` : `<p class="merr" role="alert">${esc(D.err)}</p><div class="btns"><button data-mx>Cancel</button><button class="on" data-ma>${D.fresh ? "Add stream" : "Apply"}</button></div>`;
function draw() {
 const u = unitBy(ui.fs, D.id), b = $("mbx"); if (!u) return;
 if (D.type === "product") {
  const z = !scn() && ui.fs.streams.find(s => s.b[0] === u.id), from = mixText(ui.fs, u.id); b.className = "bx";
  b.innerHTML = `<div class="ms"><h3>Product stream</h3>${tagField()}<label class="mf"><span>Destination</span><select data-m="dest"${dis()}>${Object.entries(DESTS).map(([k, l]) => `<option value="${k}"${D.dest === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>${field("P", "Back pressure", un("P"))}
<p class="msg">The destination holds this pressure whatever flows into it. Its name is a label and does not change the simulation.</p>${from ? `<p class="msg">Connected sources: <b>${esc(from)}</b></p>` : ""}${z ? `<p class="msg">Now: ${fq("F",z.s.F,2)} at ${fq("T",z.s.T,1)}</p>` : ""}${foot()}</div>`; return
 }
 if (D.ro) { b.className = "bx"; b.innerHTML = `<div class="ms"><h3>Material stream</h3><div class="mr">${tagField()}${ident()}<h4>Source and conditions (design)</h4>${conditions(u)}${props(u)}</div>${foot()}</div>`; return }
 const a = document.activeElement, keep = a && a.id === "msQ" ? a.selectionStart : null, top = b.querySelector(".mr") ? b.querySelector(".mr").scrollTop : 0;
 b.innerHTML = `<div class="ms"><h3>Material stream</h3><div class="m2"><div class="ml"><input id="msQ" type="search" placeholder="Search fluids" aria-label="Search fluids" value="${esc(D.q)}"${dis()}><div class="mc">${cats()}</div><div class="mls">${list()}</div></div>
<div class="mr">${tagField()}${ident()}<h4>Source and conditions</h4>${conditions(u)}${props(u)}</div></div>${foot()}</div>`;
 b.querySelector(".mr").scrollTop = top;
 if (keep !== null) { const q = $("msQ"); q.focus(); q.setSelectionRange(keep, keep) }
}

/* ---------- apply ---------- */
const NUMS = { F: "Flow", P: "Supply pressure", T: "Temperature", pH: "pH", cp: "Heat capacity", x: "Composition tracer" };
function apply() {
 const u = unitBy(ui.fs, D.id); if (!u || !canEdit(u)) return; const fail = (m, k) => { D.err = m; draw(); const e = $("mbx").querySelector(`[data-m=${k}]`); if (e) { e.classList.add("err"); e.focus() } };
 const tag = D.tag.trim(); if (!tag) return fail("Enter a tag", "tag"); if (ui.fs.units.some(x => x !== u && x.tag === tag)) return fail(`${tag} is already used`, "tag");
 const keys = D.type === "product" ? ["P"] : Object.keys(NUMS), val = {};
 for (const k of keys) { const v = String(D[k]).trim() === "" ? NaN : +D[k], used = !(k === "F" && D.mode === "P") && !(k === "P" && D.mode === "F" && D.type === "feed"); if (!Number.isFinite(v)) { if (!used) { val[k] = u.p[k]; continue } return fail(`${D.type === "product" ? "Back pressure" : NUMS[k]}: enter a number`, k) } const w = back(k, v), c = limit(u, k, w); if (Math.abs(c - w) > 1e-9 * Math.max(1, Math.abs(w))) return fail(`${D.type === "product" ? "Back pressure" : NUMS[k]}: the nearest allowed value is ${+cv(k, c).toFixed(4)} ${un(k)}`, k); val[k] = c }
 if (D.type === "feed" && !CHEMICALS[D.key] && !D.mat.trim()) return fail("Name the custom fluid", "mat");
 if (D.type === "feed" && !takeConc()) return;
 if (!D.fresh) snap();
 if (building()) u.tag = tag;
 const put = k => { if (!D.fresh && val[k] === designOf(u, k) && u.p[k] !== val[k]) u.p["d" + k] = val[k]; else setDesign(u, k, val[k]) };   // an unchanged design leaves the operating value alone
 if (D.type === "product") { u.p.dest = D.dest; put("P") }
 else {
  const c = CHEMICALS[D.key]; u.p.mode = D.mode; for (const k of ["F", "P", "T"]) put(k); for (const a of PROPS) u.p[a.k] = val[a.k];
  if (c) { u.p.chem = D.key; u.p.ico = c.ico; u.p.mat = ""; if (c.noPH) u.p.pH = c.pH } else { u.p.chem = ""; u.p.ico = ""; u.p.mat = D.mat.trim() }
  { const t = compStr(D.comp); if (t !== (u.p.comp || "")) delete u.p.str; if (t) u.p.comp = t; else delete u.p.comp; const pm = modelOf(ui.fs).pH, e = baseOf(compOf(u)); if (pm === "eq") { if (ionsOf(compOf(u)).rel) u.p.pH = +feedPH(u, pm).toFixed(2) } else if (e !== undefined) u.p.pH = +pHOfE(e).toFixed(2) }   // the pH that the engine uses
 }
 D = null; $("modal").classList.remove("on"); changed(true); select({ u: u.id })
}
function cancel() {
 const d = D; D = null; $("modal").classList.remove("on"); if (!d || !d.fresh) return; const u = unitBy(ui.fs, d.id); if (!u) return;
 ui.fs.streams = ui.fs.streams.filter(s => s.a[0] !== u.id && s.b[0] !== u.id); ui.fs.units = ui.fs.units.filter(x => x !== u);
 const ids = new Set([...ui.fs.units, ...ui.fs.streams].map(x => x.id)); for (const t of ui.fs.units) if (t.type === "tx" && t.p.tg && !ids.has(t.p.tg)) t.p.tg = null;
 ui.undoS.pop(); select(null); changed(true)
}

/* ---------- events ---------- */
$("mbx").addEventListener("input", e => {
 if (!open()) return; const k = e.target.dataset.m;
 if (e.target.id === "msQ") { D.q = e.target.value; $("mbx").querySelector(".mls").innerHTML = list(); $("mbx").querySelector(".mc").innerHTML = cats() }
 else if (e.target.id === "msS") { D.sq = e.target.value; $("mbx").querySelector(".sfl").innerHTML = foundHTML(D) }
 else if (e.target.dataset.sc) { D.ct = { ...D.ct, [e.target.dataset.sc]: e.target.value }; e.target.classList.remove("err") }
 else if (e.target.dataset.mxn !== undefined) D.mxn = e.target.value;
 else if (k) { D[k] = e.target.value.replace(",", k === "tag" || k === "mat" ? "," : "."); e.target.classList.remove("err") }
});
$("mbx").addEventListener("change", e => { if (open() && D.type === "feed" && PROPS.some(a => a.k === e.target.dataset.m)) { const to = document.activeElement; if (!to || !to.closest(".ms")) draw(); else setTimeout(() => { if (!open()) return; const k = document.activeElement && document.activeElement.dataset.m; draw(); const n = k && $("mbx").querySelector(`[data-m=${k}]`); if (n) n.focus() }, 0) } });
/* Typed concentrations are taken over when something needs them. Returns false and says why when one is wrong. */
function takeConc() {
 for (const k in D.ct || {}) if (k in D.comp) { const w = setConc(D, k, D.ct[k]); if (w) { D.adv = true; D.err = w; draw(); const e = $("mbx").querySelector(`[data-sc="${k}"]`); if (e) { e.classList.add("err"); e.focus() } return false } }
 D.ct = null; D.err = ""; return true
}
function saveMix() {
 const n = D.mxn.trim(), bad = [["pH", "pH"], ["cp", "Heat capacity"], ["T", "Temperature"]].find(([k]) => String(D[k]).trim() === "" || !isFinite(+D[k]));
 D.err = !n ? "Name the mixture" : !compStr(D.comp) ? "Enter a concentration above zero" : bad ? `${bad[1]}: enter a number` : saveMixture({ n, comp: compStr(D.comp), pH: +D.pH, cp: +D.cp, T: +D.T });
 if (!D.err) { const m = mixtures().find(x => x.n === n); if (m) pickMix(m); toast(`${n} saved. Find it under My mixtures`) } draw(); if (!n) { const e = $("mbx").querySelector("[data-mxn]"); if (e) e.focus() }
}
/* Buttons of the composition part. True when d was one of them. */
function advClick(d) {
 if (d.mxp) { const m = mixtures().find(x => x.n === d.mxp); if (m) pickMix(m); draw(); return true }
 if (d.mxd) { if (dropMixture(d.mxd)) toast(`${d.mxd} deleted from your mixtures`); draw(); return true }
 if (d.sdel) { delete D.comp[d.sdel]; if (D.ct) delete D.ct[d.sdel]; D.err = ""; draw(); return true }
 if (!["adv", "cu", "sadd", "sinf", "mxs"].some(k => d[k] !== undefined)) return false; if (!takeConc()) return true;
 if (d.mxs !== undefined) { saveMix(); return true }
 if (d.adv !== undefined) D.adv = d.adv === "1"; else if (d.cu) D.cu = d.cu; else if (d.sinf) D.si = D.si === d.sinf ? "" : d.sinf; else { D.comp[d.sadd] = 0.1; D.sq = ""; D.si = "" }
 draw(); if (d.sadd) { const e = $("mbx").querySelector(`[data-sc="${d.sadd}"]`); if (e) { e.focus(); e.select() } } return true
}
$("mbx").addEventListener("click", e => {
 if (!open()) return; const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
 if (D.type === "feed" && !D.ro && advClick(d)) return;
 if (d.ma !== undefined) apply(); else if (d.mx !== undefined) cancel();
 else if (d.ct !== undefined) { D.cat = d.ct === "c" || d.ct === "m" ? d.ct : +d.ct; D.q = ""; if (d.ct === "c") D.key = "custom"; draw() }
 else if (d.fl) { pick(d.fl); draw() } else if (d.md) { D.mode = d.md; draw() } else if (d.lr) { D[d.lr] = CHEMICALS[D.key][d.lr]; draw() }
});
$("mbx").addEventListener("keydown", e => { if (open() && !D.ro && e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); if (e.target.id === "msS") { const b = $("mbx").querySelector("[data-sadd]"); if (b && D.sq.trim()) b.click() } else if (e.target.dataset.mxn !== undefined) { if (takeConc()) saveMix() } else apply() } });
$("modal").addEventListener("click", e => { if (e.target.id === "modal" && open()) e.stopImmediatePropagation() }, true);   // a drag that ends outside is not Cancel
/* Escape and a click beside the dialog are Cancel. Registered before the general dialog handler closes it. */
window.addEventListener("keydown", e => { if (e.key === "Escape" && open()) { e.stopPropagation(); e.preventDefault(); cancel() } }, true);
$("modal").addEventListener("pointerdown", e => { if (e.target.id === "modal" && open()) cancel() });
