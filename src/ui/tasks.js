/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Learn and Troubleshoot in the app: home cards, the task panel (left column in Run), diagnosis form,
   debrief, and saved progress. The task logic itself is in assessment/task.js. */
import { FAULTS, faultsFor, unitBy } from "../engine.js";
import { esc } from "./symbols.js";
import { ui, $ } from "./state.js";
import { changed } from "./edit.js";
import { recents } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, toast, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { LESSONS } from "../scenarios/lessons.js";
import { FAULT_TASKS, DIFF } from "../scenarios/troubleshoot.js";
import { baseSheet } from "../scenarios/bases.js";
import { startTask, tickTask, diagnose, result, ACTIONS, REPAIR_DELAY, mmss } from "../assessment/task.js";

export const TASKS = [...LESSONS, ...FAULT_TASKS];
export const taskById = id => TASKS.find(t => t.id === id);
const PKEY = "looplab.progress.v1";
const loadProg = () => { try { return JSON.parse(localStorage.getItem(PKEY) || "{}") } catch (_) { return {} } };
function saveProg(id, score) { const p = loadProg(), o = p[id] || {}; p[id] = { done: true, score: Math.max(o.score ?? 0, score ?? 0), t: Date.now() }; try { localStorage.setItem(PKEY, JSON.stringify(p)) } catch (_) { /* storage blocked: progress not kept */ } }

/* ---------- start screen ---------- */
/** Progress for the start screen: done / total, and the next lesson to resume. */
export function learnProgress() {
 const prog = loadProg(), dl = LESSONS.filter(d => prog[d.id]).length, df = FAULT_TASKS.filter(d => prog[d.id]).length;
 const last = Object.entries(prog).sort((a, b) => (b[1].t || 0) - (a[1].t || 0))[0];
 const next = LESSONS.find(d => !prog[d.id]) || FAULT_TASKS.find(d => !prog[d.id]) || null;
 return { lessons: { done: dl, total: LESSONS.length }, faults: { done: df, total: FAULT_TASKS.length }, next, last: last ? taskById(last[0]) : null }
}
/** Compact list rows (no previews) for lessons or troubleshooting. */
export function learnRows(kind) {
 const prog = loadProg();
 const row = (d, k) => { const p = prog[d.id]; return `<button class="lr" data-task="${d.id}" title="${esc(d.brief || "")}"><span><span class="k">${esc(k)}</span>${esc(d.title)}</span><span class="st${p ? "" : " no"}">${p ? (d.kind === "fault" ? `✓ ${p.score}` : "✓ done") : "not started"}</span></button>` };
 if (kind === "lessons") return LESSONS.map(d => row(d, `L${d.n}`)).join("");
 return [1, 2, 3, 4].map(n => { const L = FAULT_TASKS.filter(d => d.diff === n); return L.length ? `<div class="lgrp">${DIFF[n]}</div>` + L.map(d => row(d, "")).join("") : "" }).join("")
}
export function resetProgress() { try { localStorage.removeItem(PKEY); localStorage.removeItem("looplab.best.v1"); return true } catch (_) { return false } }
document.addEventListener("click", e => { const b = e.target.closest("[data-task]"); if (b && (b.closest("#home") || b.closest("#page") || b.closest("#mbx"))) { $("modal").classList.remove("on"); openTask(b.dataset.task) } });

/* ---------- open / run ---------- */
export function openTask(id) {
 const def = taskById(id); if (!def) return goHome();
 const { fs, task } = startTask(def); fs.name = def.title; fs.ev = [];
 openSheet(fs, "sim", task); ui.file = { kind: "task", ref: id, name: def.title }; recents.touch({ kind: "task", ref: id, name: def.title }); renderTaskPanel(true); poke();
 if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id)
}
/** Called after each simulation step. */
export function taskStep() { if (ui.task) tickTask(ui.fs, ui.task, 0.1, l => mark(l)) }
/** Called every animation frame: panel refresh, debrief when complete. */
export function taskFrame() {
 const t = ui.task; if (!t) return;
 if (t.done && !t.shown) { t.shown = true; const r = result(ui.fs, t); saveProg(t.def.id, r.score); renderTaskPanel(true); debriefM(); return }
 renderTaskPanel(false)
}
let sig = "";
export function renderTaskPanel(force) {
 const el = $("taskP"), t = ui.task; if (!el) return;
 if (!t) { if (el.innerHTML) el.innerHTML = ""; sig = ""; return }
 const d = t.def, el2 = ui.fs.t - t.t0, rep = t.repairAt !== null && !t.repaired ? Math.max(0, t.repairAt - ui.fs.t) : null;
 const s = [t.cur, t.done, t.gaveUp, t.diagOk, !!t.repaired, t.diags.length, rep === null ? "" : Math.ceil(rep)].join();
 const clock = el.querySelector(".tk-c"); if (clock) clock.textContent = mmss(el2);
 if (!force && s === sig) return; sig = s;
 const k = d.kind === "fault" ? `Troubleshoot · ${DIFF[d.diff]}` : `Lesson ${d.n}`;
 const status = d.kind !== "fault" ? "" : t.done ? "Recovered" : rep !== null ? `Repair crew arriving in ${mmss(rep)}` : t.repaired ? "Repaired: bring the process back" : t.diags.length && !t.diagOk ? `${t.diags.length} diagnosis${t.diags.length > 1 ? "es" : ""} not confirmed` : "";
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>${esc(k)}</span><span class="tk-c">${mmss(el2)}</span></div><div class="tk-t">${esc(d.title)}</div><p class="tk-b">${esc(d.brief)}</p>
<ol class="tk-s">${t.steps.map((x, i) => `<li class="${x.done ? "done" : i === t.cur && !t.done ? "cur" : ""}">${esc(x.text)}</li>`).join("")}</ol>
${status ? `<div class="tk-st">${esc(status)}</div>` : ""}
<div class="btns">${d.kind === "fault" && !t.diagOk && !t.done && !t.gaveUp ? `<button class="on" data-tk="diag">Diagnose</button>` : ""}${t.done || t.gaveUp ? `<button data-tk="debrief" class="on">Debrief</button>` : `<button data-tk="giveup">${d.kind === "fault" ? "Give up" : "Show debrief"}</button>`}<button data-tk="restart">Restart</button></div></div>`
}
$("taskP").addEventListener("click", e => {
 const b = e.target.closest("[data-tk]"); if (b) taskAction(b.dataset.tk)
});
/** Task actions (panel buttons and Learning ribbon commands). */
export function taskAction(a) {
 if (!ui.task) return;
 if (a === "diag") diagnoseM();
 else if (a === "debrief") debriefM();
 else if (a === "giveup") { ui.task.gaveUp = true; mark("Gave up"); renderTaskPanel(true); debriefM() }
 else if (a === "restart") openTask(ui.task.def.id)
}

/** Lesson buttons in the acts bar. Returns the HTML, or null when the sheet is not a lesson. */
export function taskActs() { const d = ui.task && ui.task.def; return d ? (d.acts || []).map((x, i) => `<button data-x="${i}">⚡ ${esc(x.l)}</button>`).join("") : null }
export function taskAct(i) { const x = ui.task.def.acts[i]; if (!x) return; x.f(ui.fs); mark(x.l); changed(true); if (!ui.running) toggleRun() }

/* ---------- diagnosis ---------- */
function diagnoseM() {
 const units = ui.fs.units.filter(u => faultsFor(u.type).length).sort((a, b) => a.tag.localeCompare(b.tag));
 const evid = ui.fs.units.filter(u => u.type === "tx" || u.type === "pid").sort((a, b) => a.tag.localeCompare(b.tag));
 modal(`<h3>Diagnosis</h3>
<div class="row"><label>Faulty equipment</label><select id="dgU"><option value="">Choose…</option>${units.map(u => `<option value="${esc(u.tag)}">${esc(u.tag)}</option>`).join("")}</select></div>
<div class="row"><label>What is wrong</label><select id="dgK" disabled><option value="">—</option></select></div>
<div class="row"><label>Corrective action</label><select id="dgA"><option value="">Choose…</option>${Object.entries(ACTIONS).map(([k, a]) => `<option value="${k}">${esc(a.l)}</option>`).join("")}</select></div>
<div class="sub">Evidence (readings that show it)</div><div class="dgE">${evid.map(u => `<label><input type="checkbox" value="${esc(u.tag)}">${esc(u.tag)}</label>`).join("")}</div>
<div class="btns"><button data-mclose>Cancel</button><button data-dgo class="on" disabled>Submit</button></div>`)
}
const dgReady = () => { const go = document.querySelector("[data-dgo]"); if (go) go.disabled = !($("dgU").value && $("dgK").value && $("dgA").value) };
$("mbx").addEventListener("change", e => {
 if (e.target.id === "dgU") { const u = ui.fs.units.find(x => x.tag === e.target.value), k = $("dgK"); k.innerHTML = `<option value="">Choose…</option>` + (u ? faultsFor(u.type).map(f => `<option value="${f.k}">${esc(f.l)}</option>`).join("") : ""); k.disabled = !u }
 if (["dgU", "dgK", "dgA"].includes(e.target.id)) dgReady()
});
$("mbx").addEventListener("click", e => {
 if (!e.target.closest("[data-dgo]") || !ui.task) return;
 const d = { tag: $("dgU").value, k: $("dgK").value, action: $("dgA").value, evidence: [...document.querySelectorAll(".dgE input:checked")].map(x => x.value) };
 const r = diagnose(ui.fs, ui.task, d); mark(`Diagnosis: ${d.tag} ${FAULTS[d.k].l.toLowerCase()}`);
 $("modal").classList.remove("on"); renderTaskPanel(true);
 toast(r.correct ? `Confirmed · repair crew in ${REPAIR_DELAY} s` : "Not confirmed · keep looking", r.correct ? "" : "w")
});

/* ---------- debrief ---------- */
export function debriefM() {
 const t = ui.task; if (!t) return; const d = t.def, r = result(ui.fs, t), T = s => s === null || s === undefined ? "—" : mmss(s - t.t0);
 let h = `<h3>${esc(d.title)}</h3>`;
 if (d.kind === "fault") {
  h += `<div class="db-score"><b>${r.score}</b><span>/ 100 · ${t.done ? "recovered" : t.gaveUp ? "gave up" : "in progress"}</span></div>
<table class="db-t">${r.lines.map(l => `<tr><td>${esc(l.l)}</td><td class="w">${esc(l.why)}</td><td class="n">${l.v} / ${l.max}</td></tr>`).join("")}</table>
<div class="sub">The fault</div><p>${esc(r.fault.tag)}: ${esc(r.fault.l)}, from ${mmss(r.fault.at)}</p>
<div class="sub">Symptoms</div><table class="db-t">${r.symptoms.map(s => `<tr><td>${esc(s.text)}</td><td class="n">${s.t === null ? "not seen" : T(s.t)}</td></tr>`).join("")}</table>
<div class="sub">Model answer</div><p>${esc(d.solution)}</p>`
 } else {
  h += `<table class="db-t">${r.steps.map(s => `<tr><td>${esc(s.text)}</td><td class="n">${s.done ? T(s.t) : "—"}</td></tr>`).join("")}</table>`;
  if (d.id === "l-feedforward") h += `<p>Largest pressure deviation: with feedforward <b>${t.mem.on === undefined ? "—" : t.mem.on.toFixed(2) + " bar"}</b>, without <b>${t.mem.off === undefined ? "—" : t.mem.off.toFixed(2) + " bar"}</b>.</p>`;
  if (d.id === "l-integral" && t.mem.off !== undefined) h += `<p>Offset with proportional only: <b>${t.mem.off.toFixed(1)} %</b>.</p>`;
  h += `<div class="sub">What happened</div><p>${esc(d.debrief)}</p>`
 }
 if (r.safety.length) h += `<div class="sub">Safety events</div><table class="db-t">${r.safety.map(s => `<tr><td>${esc(s.l)}</td><td class="n">${T(s.t)}</td></tr>`).join("")}</table>`;
 h += `<div class="sub">Timeline</div><table class="db-t">${t.events.map(e => `<tr><td>${esc(e.l)}</td><td class="n">${T(e.t)}</td></tr>`).join("") || `<tr><td>—</td></tr>`}</table>`;
 modal(h + `<div class="btns"><button data-tkm="home">Home</button><button data-tkm="restart">Restart</button><button data-mclose class="on">Close</button></div>`)
}
$("mbx").addEventListener("click", e => {
 const b = e.target.closest("[data-tkm]"); if (!b) return; $("modal").classList.remove("on");
 if (b.dataset.tkm === "home") goHome(); else if (ui.task) openTask(ui.task.def.id)
});
export { unitBy };
