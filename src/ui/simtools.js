/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Free-sandbox tools for Run mode: step disturbances on operating values, and fault injection / repair using
   the same fault models as events and exams (core/faults.js). Not offered in lessons or exams. */
import { holdDesign } from "../core/materials.js";
import { FAULTS, faultsFor, setFault, repair, unitBy, setUtil, utilOff, UTILS } from "../engine.js";
import { modeWhy } from "../control/pid.js";
import { triggerRule } from "../core/rules.js";
import { openRules } from "./rules-ui.js";
import { OPERATING } from "../core/types.js";
import { limit } from "../storage/import-export.js";
import { esc } from "./symbols.js";
import { ui, $ } from "./state.js";
import { info, srcOf } from "../engine.js";
import { un, cv, back, qOfUnit } from "./units.js";
import { mark } from "./inspector.js";
import { changed, snap } from "./edit.js";
import { modal, toast } from "./sheets.js";
import { poke } from "./registry.js";

const FL0 = { F: "Flow (L/s)", P: "Pressure (barg)", T: "Temperature (°C)", q: "Duty / heat (%)", heater: "Heater on", open: "Opening (%)", on: "Running", spd: "Speed (%)", sp: "Set point", op: "Output (%)", mode: "Mode", byp: "Bypass", R: "Ratio", str: "Strength of the solution (%)" };
const valuesOf = u => [...OPERATING[u.type] || [], ...(u.type === "feed" && u.p.comp ? ["str"] : [])];
const BOOL = ["on", "byp", "heater"];
const NUMBER = k => !BOOL.includes(k) && k !== "mode";
export const sandbox = () => !!ui.fs && ui.mode === "sim" && !ui.task && !ui.exam;

/* ---------- events and utilities ---------- */
/** Event builder for the open project. */
export function eventsM() {
 if (!ui.fs || ui.task || ui.exam) return; const same = r => JSON.stringify(r) === JSON.stringify(ui.fs.events || []);
 openRules({ fs: ui.fs, rules: ui.fs.events, title: "Events", done: r => { if (same(r)) return; if (ui.mode === "build") snap(); if (r.length) ui.fs.events = r; else delete ui.fs.events; ui.mod = true; poke(); toast(r.length ? `${r.filter(e => e.on).length} of ${r.length} event${r.length > 1 ? "s" : ""} in use. They happen while the plant runs` : "No events") }, trigger: sandbox() ? e => { triggerRule(ui.fs, e); poke(); toast(ui.running ? `${e.n} triggered` : `${e.n} happens when you run the plant`) } : null })
}
export function toggleUtil(k) { if (!sandbox()) return; const on = utilOff(ui.fs, k); setUtil(ui.fs, k, on); mark(`${UTILS[k]} ${on ? "restored" : "lost"}`); ui.dirty = true; poke(); toast(`${UTILS[k]} ${on ? "restored" : "lost"}`, on ? "" : "w") }

/* ---------- disturbances ---------- */
export function disturbM(preTag) {
 if (!sandbox()) return;
 const U = ui.fs.units.filter(u => OPERATING[u.type]).sort((a, b) => a.tag.localeCompare(b.tag)); if (!U.length) { toast("Nothing on this sheet can be changed while running", "w"); return }
 const u0 = U.find(u => u.tag === preTag) || U[0];
 modal(`<h3>Apply a disturbance</h3><p class="msg">A step change to an operating value, applied now and logged in Events.</p>
<div class="row"><label>Unit</label><select id="dsU">${U.map(u => `<option value="${u.id}"${u === u0 ? " selected" : ""}>${esc(u.tag)}</option>`).join("")}</select></div>
<div class="row"><label>Value</label><select id="dsK"></select></div>
<div class="row"><label>New value</label><span id="dsV"></span></div><p class="note mu" id="dsNow"></p>
<div class="btns"><button data-mclose>Cancel</button><button class="on" data-dsgo>Apply</button></div>`); fillK()
}
/* Values in display units (ui/units.js): flow, pressure and temperature of a source, a controller set point. */
const qK = (u, k) => k === "F" || k === "P" || k === "T" ? k : k === "sp" && u && u.type === "pid" && ui.cmp ? qOfUnit(info(ui.cmp, srcOf(ui.cmp, u, "pv")).u) : "";
const FL = new Proxy(FL0, { get: (o, k) => k === "F" || k === "P" || k === "T" ? o[k].replace(/\(.*\)/, `(${un(k)})`) : o[k] });
const show = (u, k, v) => { const q = qK(u, k); return q && typeof v === "number" ? +cv(q, v).toFixed(4) : v };
function fillK() { const u = unitBy(ui.fs, $("dsU").value), K = valuesOf(u); $("dsK").innerHTML = K.map(k => `<option value="${k}">${esc(FL[k] || k)}</option>`).join(""); fillV() }
function fillV() { const u = unitBy(ui.fs, $("dsU").value), k = $("dsK").value, v = k === "sp" && u.p.nosp ? null : k === "str" ? u.p.str ?? 100 : u.p[k];
 $("dsV").innerHTML = BOOL.includes(k) ? `<select id="dsX"><option value="true"${v ? " selected" : ""}>On</option><option value="false"${v ? "" : " selected"}>Off</option></select>` : k === "mode" ? `<select id="dsX">${["MAN", "AUTO", "CAS"].map(m => `<option${m === v ? " selected" : ""}>${m}</option>`).join("")}</select>` : `<input id="dsX" class="num" type="number" step="any" value="${show(u, k, v) ?? ""}">`;
 $("dsNow").textContent = `Now: ${BOOL.includes(k) ? (v ? "on" : "off") : show(u, k, v) ?? "—"}${qK(u, k) && v != null ? " " + un(qK(u, k)) : ""}` }
$("mbx").addEventListener("change", e => { if (e.target.id === "dsU") fillK(); else if (e.target.id === "dsK") fillV() });
$("mbx").addEventListener("click", e => {
 if (!e.target.closest("[data-dsgo]") || !sandbox()) return; const u = unitBy(ui.fs, $("dsU").value), k = $("dsK").value, raw = $("dsX").value; if (!u || !k) return;
 let v = BOOL.includes(k) ? raw === "true" : k === "mode" ? raw : parseFloat(raw);
 if (NUMBER(k)) { if (!isFinite(v)) { toast("Enter a number", "w"); return } if (qK(u, k)) v = back(qK(u, k), v); v = limit(u, k, v) }
 if (k === "mode" && v === "CAS" && !ui.fs.signals.some(g => g.b[0] === u.id && g.b[1] === "sp")) { toast(`${u.tag} has no cascade set point input`, "w"); return }
 if (k === "mode") { const w = modeWhy(u, v, v === "CAS"); if (w) { toast(w, "w"); return } }
 const keep = holdDesign(ui.fs); u.p[k] = v; keep(); if (k === "sp" && u.p.nosp) u.p.nosp = false; if (k === "mode") u.s.shed = false; mark(`Disturbance: ${u.tag} ${FL[k] ? FL[k].replace(/ \(.*\)/, "").toLowerCase() : k} → ${BOOL.includes(k) ? (v ? "on" : "off") : show(u, k, v)}${qK(u, k) ? " " + un(qK(u, k)) : ""}`); changed(true);
 $("modal").classList.remove("on"); poke(); toast(`${u.tag}: ${FL[k] || k} set to ${BOOL.includes(k) ? (v ? "on" : "off") : show(u, k, v)}`)
});

/* ---------- faults ---------- */
export const faultable = u => !!u && faultsFor(u.type).length > 0;
/** Puts fault k on unit u now (default parameters). */
export function inject(u, k) {
 if (!sandbox() || !u || !FAULTS[k] || FAULTS[k].on !== u.type) return false;
 setFault(u, k, ui.fs.t); mark(`Fault injected: ${u.tag} ${FAULTS[k].l.toLowerCase()}`); ui.mod = true; ui.dirty = true; poke(); toast(`${u.tag}: ${FAULTS[k].l}`); return true
}
export function fix(u) { if (!sandbox() || !u || !u.fault) return false; const l = FAULTS[u.fault.k].l; repair(u); mark(`Repaired: ${u.tag} (${l.toLowerCase()})`); ui.dirty = true; poke(); toast(`${u.tag} repaired`); return true }
export function fixAll() { if (!sandbox()) return 0; const L = ui.fs ? ui.fs.units.filter(u => u.fault) : []; L.forEach(u => repair(u)); if (L.length) { mark(`Repaired all faults (${L.length})`); ui.dirty = true; poke(); toast(`${L.length} fault${L.length > 1 ? "s" : ""} repaired`) } return L.length }
export function faultM() {
 const U = ui.fs.units.filter(faultable).sort((a, b) => a.tag.localeCompare(b.tag)); if (!U.length) { toast("No equipment on this sheet can fail (add a transmitter, valve, pump or other equipment)", "w"); return }
 const sel = ui.sel && ui.sel.u && U.find(u => u.id === ui.sel.u) || U[0];
 modal(`<h3>Inject a fault</h3><p class="msg">The fault starts now, as it would in an event. Repair it from the Simulation tab or the unit's ribbon tab.</p>
<div class="row"><label>Unit</label><select id="fiU">${U.map(u => `<option value="${u.id}"${u === sel ? " selected" : ""}>${esc(u.tag)}${u.fault ? " (faulted)" : ""}</option>`).join("")}</select></div>
<div class="row"><label>Fault</label><select id="fiK"></select></div>
<div class="btns"><button data-mclose>Cancel</button><button class="bad" data-figo>Inject fault</button></div>`); fillF()
}
function fillF() { const u = unitBy(ui.fs, $("fiU").value); $("fiK").innerHTML = faultsFor(u.type).map(f => `<option value="${f.k}">${esc(f.l)}</option>`).join("") }
$("mbx").addEventListener("change", e => { if (e.target.id === "fiU") fillF() });
$("mbx").addEventListener("click", e => { if (!e.target.closest("[data-figo]")) return; const u = unitBy(ui.fs, $("fiU").value); if (inject(u, $("fiK").value)) $("modal").classList.remove("on") });
