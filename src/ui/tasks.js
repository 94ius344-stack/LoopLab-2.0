/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Learn and Troubleshoot in the app: lists, the task panel, debrief / report and saved progress.
   Troubleshooting happens in the plant itself: the student operates it, sends the field crew from Properties and has the
   fault repaired. The task logic is in assessment/task.js, the rules in scenarios/run.js. */
import { esc } from "./symbols.js";
import { ui, $ } from "./state.js";
import { changed } from "./edit.js";
import { recents } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, confirmM, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { LESSONS } from "../scenarios/lessons.js";
import { FAULT_TASKS, DIFF } from "../scenarios/troubleshoot.js";
import { startTask, tickTask, tickLive, result, mmss } from "../assessment/task.js";
import { openReport } from "./report-ui.js";
import { crewLine } from "./access.js";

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
 const { fs, task } = startTask(def, { live: true }); fs.name = def.title; fs.ev = [];
 openSheet(fs, "sim", task); ui.file = { kind: "task", ref: id, name: def.title }; recents.touch({ kind: "task", ref: id, name: def.title }); renderTaskPanel(true); poke();
 if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id)
}
/** Called after each simulation step. */
export function taskStep() { const t = ui.task; if (!t) return; if (!t.run) tickTask(ui.fs, t, 0.1, l => mark(l)); else if (!t.gaveUp) { tickLive(ui.fs, ui.cmp, t, l => mark(l)); if (t.done && !t.res) t.res = result(ui.fs, t) } }
/** Called every animation frame: panel refresh, debrief when complete. */
export function taskFrame() {
 const t = ui.task; if (!t) return;
 if (t.done && !t.shown) { t.shown = true; if (t.run && ui.running) toggleRun(true); const r = t.res || result(ui.fs, t); saveProg(t.def.id, r.score); renderTaskPanel(true); debriefM(); return }
 renderTaskPanel(false)
}
let sig = "";
export function renderTaskPanel(force) {
 const el = $("taskP"), t = ui.task; if (!el) return;
 if (!t) { if (el.innerHTML) el.innerHTML = ""; sig = ""; return }
 const d = t.def, el2 = ui.fs.t - t.t0, crew = t.run ? crewLine() : "", rep = t.run ? t.run.reports[t.run.reports.length - 1] : null;
 const s = [d.id, t.cur, t.done, t.gaveUp, t.run ? t.run.reports.length : "", crew].join();
 const clock = el.querySelector(".tk-c"); if (clock) clock.textContent = mmss(el2);
 if (!force && s === sig) return; sig = s;
 const k = t.run ? `Troubleshoot · ${DIFF[d.diff]}` : `Lesson ${d.n}`, over = t.done || t.gaveUp;
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>${esc(k)}</span><span class="tk-c">${mmss(el2)}</span></div><div class="tk-t">${esc(d.title)}</div><p class="tk-b">${esc(d.brief)}</p>
<ol class="tk-s">${t.steps.map((x, i) => `<li class="${x.done ? "done" : i === t.cur && !t.done ? "cur" : ""}">${esc(x.text)}</li>`).join("")}</ol>
${t.run ? `<p class="tk-h">${over ? t.done ? "The plant has recovered." : "Stopped." : `Operate the plant as usual. Select equipment to send the field crew there, or add instruments from Equipment.`}</p>${crew ? `<div class="tk-st">${esc(crew)}</div>` : rep ? `<div class="tk-r"><b>${esc(rep.tag)}</b> ${esc(rep.text)}</div>` : ""}` : ""}
<div class="btns">${over ? `<button data-tk="debrief" class="on">${t.run ? "Report" : "Debrief"}</button>` : `<button data-tk="giveup">${t.run ? "Stop and see report" : "Show debrief"}</button>`}<button data-tk="restart">Restart</button></div></div>`
}
$("taskP").addEventListener("click", e => {
 const b = e.target.closest("[data-tk]"); if (b) taskAction(b.dataset.tk)
});
/** Task actions (panel buttons and Learning ribbon commands). */
export function taskAction(a) {
 if (!ui.task) return;
 if (a === "debrief") debriefM();
 else if (a === "giveup") { const t = ui.task, stop = () => { if (ui.task !== t || t.done) return; t.gaveUp = true; if (t.run) { if (ui.running) toggleRun(true); t.res = result(ui.fs, t) } mark("Stopped"); renderTaskPanel(true); debriefM() }; if (t.run) confirmM("Stop this scenario?", "The report shows what was wrong. You can restart the scenario afterwards.", "Stop", stop, "on"); else stop() }
 else if (a === "restart") openTask(ui.task.def.id)
}

/** Lesson buttons in the acts bar. Returns the HTML, or null when the sheet is not a lesson. */
export function taskActs() { const d = ui.task && ui.task.def; return d ? (d.acts || []).map((x, i) => `<button data-x="${i}">⚡ ${esc(x.l)}</button>`).join("") : null }
export function taskAct(i) { const x = ui.task.def.acts[i]; if (!x) return; x.f(ui.fs); mark(x.l); changed(true); if (!ui.running) toggleRun() }

/* ---------- debrief ---------- */
function reportM() {
 const t = ui.task, d = t.def, r = t.res || (t.res = result(ui.fs, t));
 openReport(r.report, { title: d.title, sub: `Troubleshooting · ${DIFF[d.diff]}`, close: "Back to the plant", tailName: "Model answer",
  tail: `<h2>Model answer</h2><p>${esc(d.solution)}</p><h3>Signs that could be seen</h3><table class="rp-t n2"><tbody>${r.symptoms.map(s => `<tr><td>${esc(s.text)}</td><td>${s.t === null ? "did not appear in this run" : mmss(s.t - t.t0)}</td></tr>`).join("")}</tbody></table>`,
  buttons: [{ l: "Restart", f: () => { $("page").classList.remove("on"); openTask(d.id) } }, { l: "Start screen", f: () => { $("page").classList.remove("on"); goHome() } }] })
}
export function debriefM() {
 const t = ui.task; if (!t) return; if (t.run) return reportM(); const d = t.def, r = result(ui.fs, t), T = s => s === null || s === undefined ? "—" : mmss(s - t.t0);
 let h = `<h3>${esc(d.title)}</h3>`;
  h += `<table class="db-t">${r.steps.map(s => `<tr><td>${esc(s.text)}</td><td class="n">${s.done ? T(s.t) : "—"}</td></tr>`).join("")}</table>`;
  if (d.id === "l-feedforward") h += `<p>Largest pressure deviation: with feedforward <b>${t.mem.on === undefined ? "—" : t.mem.on.toFixed(2) + " bar"}</b>, without <b>${t.mem.off === undefined ? "—" : t.mem.off.toFixed(2) + " bar"}</b>.</p>`;
  if (d.id === "l-integral" && t.mem.off !== undefined) h += `<p>Offset with proportional only: <b>${t.mem.off.toFixed(1)} %</b>.</p>`;
  h += `<div class="sub">What happened</div><p>${esc(d.debrief)}</p>`;
 if (r.safety.length) h += `<div class="sub">Safety events</div><table class="db-t">${r.safety.map(s => `<tr><td>${esc(s.l)}</td><td class="n">${T(s.t)}</td></tr>`).join("")}</table>`;
 h += `<div class="sub">Timeline</div><table class="db-t">${t.events.map(e => `<tr><td>${esc(e.l)}</td><td class="n">${T(e.t)}</td></tr>`).join("") || `<tr><td>—</td></tr>`}</table>`;
 modal(h + `<div class="btns"><button data-tkm="home">Home</button><button data-tkm="restart">Restart</button><button data-mclose class="on">Close</button></div>`)
}
$("mbx").addEventListener("click", e => {
 const b = e.target.closest("[data-tkm]"); if (!b) return; $("modal").classList.remove("on");
 if (b.dataset.tkm === "home") goHome(); else if (ui.task) openTask(ui.task.def.id)
});
