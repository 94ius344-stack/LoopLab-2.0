/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Instructor's exam builder (format 2): process, time, hidden events, weighted objectives, permissions, operating cost.
   Prices are always the instructor's; none are suggested. */
import { faultsFor, compile } from "../engine.js";
import { OPERATING } from "../core/types.js";
import { VARS } from "../core/constants.js";
import { esc } from "./symbols.js";
import { ico } from "./icons.js";
import { ui, $ } from "./state.js";
import { poke } from "./registry.js";
import { modal, toast } from "./sheets.js";
import { openText, sheetFrom } from "./files.js";
import { store, baseName } from "./exams.js";
import { BASE_IDS } from "../scenarios/bases.js";
import { OPS, ADDS, EXAM_DEFAULT } from "../scenarios/policy.js";
import { resources, checkEcon } from "../economics/meter.js";
import { finalize, validateExam, newId, OBJ2, baseOf, V2 } from "../exams/package.js";
import { baseline } from "../exams/runner.js";
import { ser } from "../storage/import-export.js";

const FL = { F: "Flow", P: "Pressure", T: "Temperature", q: "Duty", heater: "Heater", open: "Opening", on: "Running", spd: "Speed", sp: "Set point", op: "Output", mode: "Mode", byp: "Bypass", R: "Ratio" }, BOOLF = ["on", "byp", "heater"];
const num = v => v === "" || v === null || v === undefined ? NaN : +v, clone = o => JSON.parse(JSON.stringify(o)), show = v => Number.isFinite(v) ? v : "";
let dr = null, errs = [], seen = null;

/** from: an exam to copy (format 1 exams are copied into format 2), or null. */
export function openBuilder(from) {
 dr = from ? clone(from) : { title: "", brief: "", base: "hx", seed: 1, limit: 900, showScore: true, events: [], objectives: [{ type: "safety", w: 1 }] };
 if (from) { dr.title = `${from.title} (copy)`.slice(0, 80); delete dr.id; delete dr.code; if (from.v !== V2) dr.clock = Math.min(14400, from.limit * 2) }
 dr.v = V2; dr.clock = dr.clock || 1800; dr.allow = dr.allow || clone(EXAM_DEFAULT); if (dr.econ) delete dr.econ.base; errs = []; seen = null;
 const p = $("page"); p.dataset.kind = "builder"; p.classList.add("on"); render(); p.querySelector(".pc").scrollTop = 0; poke()
}
const close = () => { dr = null; $("page").classList.remove("on"); poke() };
const sheet = () => baseOf(dr);
const own = f => { const s = JSON.parse(ser(f)); s.units.forEach(u => { delete u.fault }); delete s.ev; delete s.scn; return s };

const opt = (L, v, none = "Choose…") => `<option value="">${none}</option>` + L.map(([k, l]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}>${esc(l)}</option>`).join("");
const chk = (attr, on, l) => `<label class="chk"><input type="checkbox" ${attr}${on ? " checked" : ""}> ${esc(l)}</label>`;
function render() {
 const fs = sheet(), U = f => fs.units.filter(f).sort((a, b) => a.tag.localeCompare(b.tag)), fu = U(u => faultsFor(u.type).length), su = U(u => OPERATING[u.type]), tx = U(u => u.type === "tx"), pid = U(u => u.type === "pid");
 const ev = dr.events.map((e, i) => {
  const u = fs.units.find(x => x.tag === e.tag); let what = "";
  if (e.kind === "fault") what = `<select data-e="${i}|k" aria-label="Fault">${opt(u ? faultsFor(u.type).map(f => [f.k, f.l]) : [], e.k)}</select>`;
  else what = `<select data-e="${i}|field" aria-label="Setting">${opt((u ? OPERATING[u.type] : []).map(f => [f, FL[f] || f]), e.field)}</select>` + (BOOLF.includes(e.field) ? `<select data-e="${i}|value" aria-label="Value"><option value="true"${e.value === true ? " selected" : ""}>On</option><option value="false"${e.value === false ? " selected" : ""}>Off</option></select>` : e.field === "mode" ? `<select data-e="${i}|value" aria-label="Value">${opt(["MAN", "AUTO", "CAS"].map(m => [m, m]), e.value)}</select>` : `<input data-e="${i}|value" type="number" step="any" value="${show(e.value)}" placeholder="${u && e.field && u.p[e.field] !== undefined ? `now ${esc(u.p[e.field])}` : "value"}" aria-label="Value">`);
  return `<tr><td><input data-e="${i}|t" type="number" min="0" step="0.5" value="${show(e.t / 60)}" aria-label="Minute"></td><td><select data-e="${i}|kind" aria-label="Type"><option value="fault"${e.kind === "fault" ? " selected" : ""}>Fault</option><option value="set"${e.kind === "set" ? " selected" : ""}>Disturbance</option></select></td><td><select data-e="${i}|tag" aria-label="Unit">${opt((e.kind === "fault" ? fu : su).map(x => [x.tag, x.tag]), e.tag)}</select></td><td class="wh">${what}</td><td><button data-b="delE" data-i="${i}" aria-label="Remove event">✕</button></td></tr>`
 }).join("");
 const WT = dr.objectives.reduce((a, o) => a + (o.w > 0 ? o.w : 0), 0) || 1;
 const ob = dr.objectives.map((o, i) => {
  const band = o.type === "hold" || o.type === "quality", tags = band ? tx : o.type === "auto" || o.type === "iae" ? pid : null, t = band && fs.units.find(x => x.tag === o.tag);
  const extra = band ? `<input data-o="${i}|lo" type="number" step="any" value="${show(o.lo)}" placeholder="low" aria-label="Low limit"><input data-o="${i}|hi" type="number" step="any" value="${show(o.hi)}" placeholder="high" aria-label="High limit"><span class="mu">${t ? esc(VARS[t.p.v].u) : ""}</span>` : o.type === "iae" ? `<input data-o="${i}|ref" type="number" step="any" value="${show(o.ref)}" placeholder="limit" aria-label="IAE limit">` : "";
  return `<tr><td><select data-o="${i}|type" aria-label="Objective">${Object.entries(OBJ2).filter(([k]) => k !== "cost" || o.type === "cost").map(([k, x]) => `<option value="${k}"${k === o.type ? " selected" : ""}>${esc(x.l)}</option>`).join("")}</select></td><td>${tags ? `<select data-o="${i}|tag" aria-label="Tag">${opt(tags.map(x => [x.tag, x.tag]), o.tag)}</select>` : ""}</td><td class="wh">${extra}</td><td>${band || o.type === "auto" ? `<input data-o="${i}|from" type="number" min="0" step="0.5" value="${show((o.from || 0) / 60)}" aria-label="From minute">` : ""}</td><td class="wh"><input data-o="${i}|w" type="number" min="0.5" step="0.5" value="${show(o.w)}" aria-label="Weight"><span class="mu">${Math.round((o.w || 0) / WT * 100)} %</span></td><td><button data-b="delO" data-i="${i}" aria-label="Remove objective">✕</button></td></tr>`
 }).join("");
 const cost = dr.objectives.some(o => o.type === "cost"), E = dr.econ, RS = resources(fs), prods = U(u => u.type === "product");
 const eco = cost && E ? `<div class="xb-g"><label>Currency<input data-c="cur" maxlength="8" value="${esc(E.cur)}" placeholder="e.g. USD"></label><label>Product<select data-c="product">${opt(prods.map(u => [u.tag, u.tag]), E.product)}</select></label><label>Pump efficiency (%)<input data-c="eff" type="number" min="1" max="100" value="${show(E.eff * 100)}"></label><label>Quality needed before cost counts (%)<input data-c="gate" type="number" min="0" max="100" value="${show(Math.round(E.gate * 100))}"></label></div>
<h3>Cost categories and prices</h3><table class="bt"><tr><th>Include</th><th>Resource</th><th>Price per unit</th></tr>${RS.map(r => { const it = E.items.find(x => x.k === r.k); return `<tr><td><input type="checkbox" data-ci="${esc(r.k)}"${it ? " checked" : ""} aria-label="Include ${esc(r.l)}"></td><td>${it ? `<input data-cl="${esc(r.k)}" maxlength="40" value="${esc(it.l)}" aria-label="Name">` : esc(r.l)}</td><td class="wh">${it ? `<input data-cp="${esc(r.k)}" type="number" min="0" step="any" value="${show(it.price)}" aria-label="Price of ${esc(r.l)}">` : ""}<span class="mu">per ${r.unit === "jobs" ? "job" : r.unit}</span></td></tr>` }).join("")}</table>
<p class="note">Quantities are metered by the simulation. Cooling is the heat removed: the cooler model has no water flow. Feeds and products are charged by volume.</p>
<h3>What the cost is compared with</h3><p>LoopLab runs the plant once with your disturbances, without faults or operator, and uses that cost per m³ of good product as the yardstick. If you have a better solution, enter it and it is used instead.</p>
<div class="xb-g"><label>Reference total cost<input data-c="refCost" type="number" min="0" step="any" value="${show(E.ref && E.ref.cost)}" placeholder="optional"></label><label>Its product on specification (m³)<input data-c="refOn" type="number" min="0" step="any" value="${show(E.ref && E.ref.on)}" placeholder="optional"></label><label>Full marks at cost ratio<input data-c="full" type="number" min="0.1" step="0.05" value="${show(E.full)}" placeholder="${E.ref ? 1 : 0.8}"></label><label>No marks at cost ratio<input data-c="zero" type="number" min="0.1" step="0.05" value="${show(E.zero)}" placeholder="2"></label></div>
<div class="btns l"><button data-b="base">Calculate the yardstick now</button></div>${seen ? `<p>${esc(seen)}</p>` : ""}
<p class="note">Score = price part × quality × production. It is zero when quality is below the level above or something was released, so stopping production or making poor product never pays.</p>` : "";
 const inOwn = dr.base === "own", cur = ui.fs && !ui.task && !ui.exam && $("sheet").classList.contains("on");
 const p = $("page"), st = p.querySelector(".pc"), top = st ? st.scrollTop : 0;
 p.innerHTML = `<nav aria-label="Exam sections"><button class="back" data-b="close">${ico("x")} Close without saving</button><h2>${dr.title ? esc(dr.title) : "New exam"}</h2>${[["xb-a", "Exam"], ["xb-e", "Events"], ["xb-o", "Objectives"], ["xb-p", "Permissions"], ["xb-c", "Operating cost"]].map(([id, l]) => `<button data-go="${id}">${l}</button>`).join("")}<div class="rp-b"><button class="on" data-b="save">Save exam</button></div></nav>
<div class="pc rp xb"><div>${errs.length ? `<div class="errs" id="xb-err">${errs.map(m => `<div>${esc(m)}</div>`).join("")}</div>` : ""}
<section id="xb-a"><h2>Exam</h2><label class="blk">Title<input data-x="title" value="${esc(dr.title)}" maxlength="80"></label>
<label class="blk">Instructions for the student<textarea data-x="brief" rows="3" maxlength="600" placeholder="The situation and what is expected. Do not name the faults.">${esc(dr.brief)}</textarea></label>
<div class="xb-g"><label>Process<select data-x="base">${inOwn ? `<option value="own" selected>${esc(dr.sheet.name)} (your flowsheet)</option>` : ""}${BASE_IDS.map(b => `<option value="${b}"${b === dr.base ? " selected" : ""}>${esc(baseName({ base: b }))}</option>`).join("")}</select></label><label>Real time allowed (min)<input data-x="clock" type="number" min="1" max="240" value="${show(dr.clock / 60)}"></label><label>Process time to run (min)<input data-x="limit" type="number" min="1" max="120" value="${show(dr.limit / 60)}"></label><label>Noise seed<input data-x="seed" type="number" step="1" value="${show(dr.seed)}"></label></div>
<div class="btns l">${cur ? `<button data-b="cur">Use the open project “${esc(ui.fs.name)}”</button>` : ""}<button data-b="file">Use a project file…</button></div>
<p class="note">Real time starts when the student starts and never stops. Process time is how long the plant has to be run; events and objectives follow it.</p>
${chk(`data-x="showScore"`, dr.showScore, "Show the student the full report at the end (it names the faults)")}</section>
<section id="xb-e"><h2>Events</h2><p>Hidden from the student.</p><table class="bt"><tr><th>Process minute</th><th>Type</th><th>Unit</th><th>What happens</th><th></th></tr>${ev || `<tr><td colspan="5" class="mu">No events: the process runs undisturbed.</td></tr>`}</table><div class="btns l"><button data-b="addE">Add event</button></div></section>
<section id="xb-o"><h2>Objectives</h2><p>Shown to the student, with their weights.</p><table class="bt"><tr><th>Objective</th><th>Tag</th><th>Limits</th><th>From minute</th><th>Weight</th><th></th></tr>${ob}</table><div class="btns l"><button data-b="addO">Add objective</button></div><p class="note">The first 2 min outside a limit after an upset or a repair are not held against the student, nor is manual control while a fault is active.</p></section>
<section id="xb-p"><h2>Permissions</h2><p>The plant you give out can never be deleted, moved or rewired. The student may:</p><div class="xb-c">${Object.entries(OPS).map(([k, l]) => chk(`data-op="${k}"`, dr.allow.ops.includes(k), l)).join("")}</div><h3>Add</h3><div class="xb-c">${Object.entries(ADDS).map(([k, l]) => chk(`data-ad="${k}"`, dr.allow.add.includes(k), l)).join("")}</div><h3>Repairs</h3>${chk(`data-mt`, dr.allow.maint, "Send the field crew to check and repair equipment")}
<details class="rp-d"${dr.allow.lock.length ? " open" : ""}><summary>Units that may not be touched (${dr.allow.lock.length})</summary><div class="xb-c">${U(() => true).map(u => chk(`data-lk="${esc(u.tag)}"`, dr.allow.lock.includes(u.tag), u.tag)).join("")}</div></details></section>
<section id="xb-c"><h2>Operating cost</h2>${chk(`data-cost`, cost, "Score the operating cost (give it a weight under Objectives)")}${eco}</section></div></div>`;
 p.querySelector(".pc").scrollTop = top
}
const econNew = fs => { const p = fs.units.filter(u => u.type === "product"); return { cur: "", eff: 0.7, items: [], product: p.length === 1 ? p[0].tag : "", gate: 0.8 } };
function setBase(id, s) { dr.base = id; if (s) dr.sheet = s; else delete dr.sheet; dr.events = []; dr.objectives = dr.objectives.filter(o => !o.tag && o.type !== "cost"); delete dr.econ; dr.allow.lock = []; seen = null; render() }
const put = (L, k, on) => { const i = L.indexOf(k); if (on && i < 0) L.push(k); if (!on && i >= 0) L.splice(i, 1) };
$("page").addEventListener("change", e => {
 if (!dr || $("page").dataset.kind !== "builder") return; const el = e.target, D = el.dataset, v = el.type === "checkbox" ? el.checked : el.value, E = dr.econ;
 if (D.x) { if (D.x === "base") { if (v !== "own") setBase(v); return } dr[D.x] = D.x === "limit" || D.x === "clock" ? Math.round(num(v) * 60) : D.x === "seed" ? Math.round(num(v)) : v; return }
 if (D.e) {
  const [i, k] = D.e.split("|"), x = dr.events[+i]; seen = null;
  if (k === "t") x.t = Math.round(num(v) * 60); else if (k === "value") x.value = x.field === "mode" ? v : BOOLF.includes(x.field) ? v === "true" : num(v); else x[k] = v;
  if (k === "kind") dr.events[+i] = { t: x.t, kind: v, tag: "" }; else if (k === "tag") { delete x.k; delete x.field; delete x.value } else if (k === "field") x.value = v === "mode" ? "MAN" : BOOLF.includes(v) ? true : undefined;
  if (["kind", "tag", "field"].includes(k)) render(); return
 }
 if (D.o) { const [i, k] = D.o.split("|"), o = dr.objectives[+i]; if (k === "type") { if (o.type === "cost") delete dr.econ; dr.objectives[+i] = { type: v, w: o.w } } else if (k === "tag") o.tag = v; else if (k === "from") o.from = Math.round(num(v) * 60); else o[k] = num(v); if (["type", "tag", "w"].includes(k)) render(); return }
 if (D.op) put(dr.allow.ops, D.op, v); else if (D.ad) put(dr.allow.add, D.ad, v); else if (D.mt !== undefined) dr.allow.maint = v; else if (D.lk) put(dr.allow.lock, D.lk, v);
 else if (D.cost !== undefined) { dr.objectives = dr.objectives.filter(o => o.type !== "cost"); if (v) { dr.objectives.push({ type: "cost", w: 1 }); dr.econ = econNew(sheet()) } else delete dr.econ; render() }
 else if (D.ci) { if (v) { const r = resources(sheet()).find(x => x.k === D.ci); E.items.push({ k: r.k, l: r.l, price: NaN }) } else E.items = E.items.filter(x => x.k !== D.ci); seen = null; render() }
 else if (D.cl) E.items.find(x => x.k === D.cl).l = v; else if (D.cp) { E.items.find(x => x.k === D.cp).price = num(v); seen = null }
 else if (D.c) {
  if (D.c === "cur" || D.c === "product") E[D.c] = v.trim(); else if (D.c === "eff" || D.c === "gate") E[D.c] = num(v) / 100;
  else if (D.c === "full" || D.c === "zero") { if (v.trim() === "") delete E[D.c]; else E[D.c] = num(v) }
  else { E.ref = E.ref || {}; E.ref[D.c === "refCost" ? "cost" : "on"] = num(v); if (!Number.isFinite(E.ref.cost) && !Number.isFinite(E.ref.on)) delete E.ref; else if (E.ref.cost === undefined) E.ref.cost = NaN; else if (E.ref.on === undefined) E.ref.on = NaN } seen = null
 }
});
/** The draft as an exam package. The yardstick is simulated here, because it depends on everything else. */
function pack() {
 const p = { ...clone(dr), id: dr.id || newId(), title: String(dr.title).trim(), events: dr.events.map(x => { const y = { ...x }; if (y.kind === "fault") { delete y.field; delete y.value } else delete y.k; return y }), objectives: dr.objectives.map(o => ({ ...o })) };
 if (p.objectives.some(o => o.type === "cost")) { p.econ = { ...clone(dr.econ), items: dr.econ.items.map(i => ({ ...i })), ...(dr.econ.ref ? { ref: { ...dr.econ.ref } } : {}) }; delete p.econ.base } else delete p.econ; return p
}
function fill(p) {
 const q = { ...p, objectives: p.objectives.filter(o => o.type !== "cost") }; delete q.econ;
 if (!p.econ || validateExam(finalize(q)).length || checkEcon(p.econ, baseOf(p)).length) return; p.econ.base = baseline(p, compile)
}
async function busy(b, l) { b.disabled = true; b.textContent = l; await new Promise(ok => setTimeout(ok, 30)) }
$("page").addEventListener("click", async e => {
 if (!dr || $("page").dataset.kind !== "builder") return;
 const g = e.target.closest("[data-go]"); if (g) { $(g.dataset.go).scrollIntoView({ behavior: "smooth" }); return }
 const b = e.target.closest("[data-b]"); if (!b) return; const a = b.dataset.b, i = +b.dataset.i;
 if (a === "close") close();
 else if (a === "addE") { dr.events.push({ t: 60, kind: "fault", tag: "", k: "" }); render() }
 else if (a === "delE") { dr.events.splice(i, 1); seen = null; render() }
 else if (a === "addO") { dr.objectives.push({ type: "hold", w: 1 }); render() }
 else if (a === "delO") { if (dr.objectives[i].type === "cost") delete dr.econ; dr.objectives.splice(i, 1); render() }
 else if (a === "cur") setBase("own", own(ui.fs));
 else if (a === "file") { let r; try { r = await openText(); if (!r || !r[0] || !dr) return; setBase("own", own(sheetFrom(r[0].text).f)) } catch (er) { toast(er.message, "w") } }
 else if (a === "base") {
  await busy(b, "Running the plant…"); const p = pack(); fill(p); const B = p.econ.base;
  if (!B) { p.econ.base = { cost: 1, on: 1 }; errs = validateExam(finalize(p)); seen = null; render(); $("page").querySelector(".pc").scrollTop = 0; return }
  errs = []; seen = B.on > 0 ? `Undisturbed plant: ${+B.cost.toPrecision(4)} ${p.econ.cur} for ${+B.on.toPrecision(3)} m³ on specification (${+B.prod.toPrecision(3)} m³ made), ${+(B.cost / B.on).toPrecision(3)} per m³.` : "The undisturbed plant makes no product on specification. Check the quality limits, or enter a reference solution."; render()
 }
 else if (a === "save") {
  await busy(b, "Checking…"); const p0 = pack(); fill(p0); const p = finalize(p0); errs = validateExam(p);
  if (errs.length) { render(); $("page").querySelector(".pc").scrollTop = 0; return }
  if (!store.saveExam(p)) { errs = ["Could not save on this computer (storage blocked or full)"]; render(); $("page").querySelector(".pc").scrollTop = 0; return }
  close();
  modal(`<h3>Exam saved</h3><p>${esc(p.title)}</p><div class="codeB">${esc(p.code)}</div><p class="msg">Give each student the exam file and this code. LoopLab checks that the file matches the code, so an edited or wrong file is refused. This is a consistency check, not encryption: the file is only scrambled, and someone with the LoopLab source could read it. The exam clock runs on the student's computer, so supervise exams that count.</p><div class="btns"><button data-mclose>Close</button><button data-ex="try" data-id="${p.id}">Try it</button><button class="on" data-exf="${p.id}">Save exam file…</button></div>`)
 }
});
