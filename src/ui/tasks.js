/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Lessons in the app: list, task panel, debrief and saved progress. The built-in assignments are in assign.js; both open
   through openTask. */
import { esc } from "./symbols.js";
import { ui, $ } from "./state.js";
import { changed } from "./edit.js";
import { recents, guardUnsaved } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { LESSONS } from "../scenarios/lessons.js";
import { startTask, tickTask, result, mmss } from "../assessment/task.js";
import { assignmentById } from "../scenarios/assignments.js";
import { openAssignment, asgProgress, asgRows, resetAssignments } from "./assign.js";

export const lessonById = id => LESSONS.find(t => t.id === id);
/** A lesson or a built-in assignment. */
export const taskById = id => lessonById(id) || assignmentById(id);
/** True when the lesson was completed on this computer. */
export const lessonDone = id => !!loadProg()[id];
const PKEY = "looplab.progress.v1";
const loadProg = () => { try { return JSON.parse(localStorage.getItem(PKEY) || "{}") } catch (_) { return {} } };
function saveProg(id) { const p = loadProg(); p[id] = { done: true, t: Date.now() }; try { localStorage.setItem(PKEY, JSON.stringify(p)) } catch (_) { /* storage blocked: progress not kept */ } }

/* ---------- start screen ---------- */
/** Progress for the start screen: done / total, and the next lesson to resume. */
export function learnProgress() {
 const prog = loadProg(), dl = LESSONS.filter(d => prog[d.id]).length, A = asgProgress();
 const last = Object.entries(prog).filter(([id]) => lessonById(id)).sort((a, b) => (b[1].t || 0) - (a[1].t || 0))[0];
 return { lessons: { done: dl, total: LESSONS.length }, asg: A, next: LESSONS.find(d => !prog[d.id]) || A.next, last: last ? lessonById(last[0]) : null }
}
/** Compact list rows (no previews): "lessons" or "asg". */
export function learnRows(kind) {
 if (kind !== "lessons") return asgRows(); const prog = loadProg();
 return LESSONS.map(d => { const p = prog[d.id]; return `<button class="lr" data-task="${d.id}" title="${esc(d.brief || "")}"><span><span class="k">L${d.n}</span>${esc(d.title)}</span><span class="st${p ? "" : " no"}">${p ? "✓ done" : "not started"}</span></button>` }).join("")
}
export function resetProgress() { try { localStorage.removeItem(PKEY); localStorage.removeItem("looplab.best.v1"); resetAssignments(); return true } catch (_) { return false } }
document.addEventListener("click", e => { const b = e.target.closest("[data-task]"); if (b && (b.closest("#home") || b.closest("#page") || b.closest("#mbx"))) { $("modal").classList.remove("on"); guardUnsaved(() => openTask(b.dataset.task), "opening another project") } });

/* ---------- open / run ---------- */
export function openTask(id) {
 if (assignmentById(id)) return openAssignment(id); const def = lessonById(id); if (!def) return goHome();
 const { fs, task } = startTask(def); fs.name = def.title; fs.ev = [];
 openSheet(fs, "sim", task); ui.file = { kind: "task", ref: id, name: def.title }; recents.touch({ kind: "task", ref: id, name: def.title }); renderTaskPanel(true); poke();
 if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id)
}
/** Called after each simulation step. */
export function taskStep() { const t = ui.task; if (t) tickTask(ui.fs, t, 0.1, l => mark(l)) }
/** Called every animation frame: panel refresh, debrief when complete. */
export function taskFrame() {
 const t = ui.task; if (!t) return;
 if (t.done && !t.shown) { t.shown = true; saveProg(t.def.id); renderTaskPanel(true); debriefM(); return }
 renderTaskPanel(false)
}
let sig = "";
export function renderTaskPanel(force) {
 const el = $("taskP"), t = ui.task; if (!el) return;
 if (!t) { if (el.innerHTML) el.innerHTML = ""; sig = ""; return }
 const d = t.def, el2 = ui.fs.t - t.t0;
 const s = [d.id, t.cur, t.done, t.gaveUp].join();
 const clock = el.querySelector(".tk-c"); if (clock) clock.textContent = mmss(el2);
 if (!force && s === sig) return; sig = s;
 const k = `Lesson ${d.n}`, over = t.done || t.gaveUp;
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>${esc(k)}</span><span class="tk-c">${mmss(el2)}</span></div><div class="tk-t">${esc(d.title)}</div><p class="tk-b">${esc(d.brief)}</p>
<ol class="tk-s">${t.steps.map((x, i) => `<li class="${x.done ? "done" : i === t.cur && !t.done ? "cur" : ""}">${esc(x.text)}</li>`).join("")}</ol>
<div class="btns">${over ? `<button data-tk="debrief" class="on">Debrief</button>` : `<button data-tk="giveup">Show debrief</button>`}<button data-tk="restart">Restart</button></div></div>`
}
$("taskP").addEventListener("click", e => {
 const b = e.target.closest("[data-tk]"); if (b) taskAction(b.dataset.tk)
});
/** Task actions (panel buttons and Learning ribbon commands). */
export function taskAction(a) {
 if (!ui.task) return;
 if (a === "debrief") debriefM();
 else if (a === "giveup") { const t = ui.task; if (t.done) return; t.gaveUp = true; mark("Stopped"); renderTaskPanel(true); debriefM() }
 else if (a === "restart") openTask(ui.task.def.id)
}

/** Lesson buttons in the acts bar. Returns the HTML, or null when the sheet is not a lesson. */
export function taskActs() { const d = ui.task && ui.task.def; return d ? (d.acts || []).map((x, i) => `<button data-x="${i}">⚡ ${esc(x.l)}</button>`).join("") : null }
export function taskAct(i) { const x = ui.task.def.acts[i]; if (!x) return; x.f(ui.fs); mark(x.l); changed(true); if (!ui.running) toggleRun() }

/* ---------- debrief ---------- */
export function debriefM() {
 const t = ui.task; if (!t) return; const d = t.def, r = result(ui.fs, t), T = s => s === null || s === undefined ? "—" : mmss(s - t.t0);
 let h = `<h3>${esc(d.title)}</h3>`;
  h += `<table class="db-t">${r.steps.map(s => `<tr><td>${esc(s.text)}</td><td class="n">${s.done ? T(s.t) : "—"}</td></tr>`).join("")}</table>`;
  const F = d.found ? d.found(t.mem).filter(Boolean) : []; if (F.length) h += `<div class="sub">What you measured</div>${F.map(x => `<p>${esc(x)}</p>`).join("")}`;
  h += `<div class="sub">What happened</div><p>${esc(d.debrief)}</p>`;
 if (r.safety.length) h += `<div class="sub">Safety events</div><table class="db-t">${r.safety.map(s => `<tr><td>${esc(s.l)}</td><td class="n">${T(s.t)}</td></tr>`).join("")}</table>`;
 h += `<div class="sub">Timeline</div><table class="db-t">${t.events.map(e => `<tr><td>${esc(e.l)}</td><td class="n">${T(e.t)}</td></tr>`).join("") || `<tr><td>—</td></tr>`}</table>`;
 const A = (d.leads || []).map(assignmentById).filter(Boolean);
 if (A.length) h += `<div class="sub">Use it</div><div class="btns l">${A.map((a, i) => `<button data-tkm="go" data-go="${a.id}" class="${t.done && !i ? "on" : ""}">Assignment ${a.n}: ${esc(a.title)}</button>`).join("")}</div>`;
 modal(h + `<div class="btns"><button data-tkm="home">Home</button><button data-tkm="restart">Restart</button><button data-mclose class="${t.done && A.length ? "" : "on"}">Close</button></div>`)
}
$("mbx").addEventListener("click", e => {
 const b = e.target.closest("[data-tkm]"); if (!b) return; $("modal").classList.remove("on");
 if (b.dataset.tkm === "home") goHome(); else if (b.dataset.tkm === "go") openTask(b.dataset.go); else if (ui.task) openTask(ui.task.def.id)
});
