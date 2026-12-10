/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Working on a design that LoopLab tests (exams/design.js): the built-in assignments, and instructors' assignments with
   judge "design". The plant on the screen is for experiments: nothing that happens in it is judged and it has no time
   limit. "Test my design" runs the standard test on a copy; "Watch the test" shows the same test in the plant.
   ui.exam is the run; ex.live marks this kind, ex.asg is the built-in assignment, ex.sol: the shown solution is open. */
import { compile } from "../engine.js";
import { initState } from "../core/model.js";
import { cleanRules } from "../core/rules.js";
import { esc } from "./symbols.js";
import { ui, $, sanitize } from "./state.js";
import { recents } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, confirmM, toast, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { sample } from "./sim.js";
import { openReport } from "./report-ui.js";
import { sync, budget, opWhy } from "./access.js";
import { describe } from "../scenarios/policy.js";
import { seal } from "../scenarios/run.js";
import { ASSIGNMENTS, STAGES, assignmentById, assignmentSheet, packageOf, briefOf, PARTS } from "../scenarios/assignments.js";
import { plantWith, designOf, testing, testReport, liveStep, settling } from "../exams/design.js";
import { objectiveLabel } from "../exams/package.js";
import { STATUS } from "../assessment/requirements.js";
import { mmss } from "../assessment/task.js";
import { show, examClock, builder } from "./exams.js";

/* ---------- what is kept on this computer ---------- */
const KEY = "looplab.assignments.v1";
const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); return o && typeof o === "object" ? o : {} } catch (_) { return {} } };
const mine = id => read()[id] || {};
function keep(id, patch) { const o = read(); o[id] = { ...o[id], ...patch }; try { localStorage.setItem(KEY, JSON.stringify(o)); return true } catch (_) { return false } }
export const resetAssignments = () => localStorage.removeItem(KEY);
export function asgProgress() { const o = read(), done = ASSIGNMENTS.filter(d => o[d.id] && o[d.id].solved); return { done: done.length, total: ASSIGNMENTS.length, next: ASSIGNMENTS.find(d => !(o[d.id] && o[d.id].solved)) || null } }
export const asgStatus = id => { const s = mine(id); return s.solved ? "✓ solved" : s.last ? `${s.last.filter(x => x === "met").length} of ${s.last.length}` : s.design ? "started" : "" };
export function asgRows() {
 return Object.entries(STAGES).map(([n, l]) => `<div class="lgrp">${esc(l)}</div>` + ASSIGNMENTS.filter(d => d.stage === +n).map(d => { const s = asgStatus(d.id); return `<button class="lr" data-task="${d.id}" title="${esc(d.goal)}"><span><span class="k">${d.n}</span>${esc(d.title)}</span><span class="st${mine(d.id).solved ? "" : " no"}">${esc(s || "not started")}</span></button>` }).join("")).join("")
}

/* ---------- opening ---------- */
export function openAssignment(id, fresh) {
 const d = assignmentById(id); if (!d) return goHome(); if (ui.exam && ui.exam.asg) { if (!ui.exam.sol) sync(); keepDesign(true) } const pkg = packageOf(d), S = mine(id); let run;
 try { run = plantWith(pkg, fresh ? null : S.design) } catch (_) { run = plantWith(pkg, null); toast("Your stored design could not be read. The plant is as it was given", "w") }
 openRun(run, { asg: d }); recents.touch({ kind: "task", ref: id, name: d.title })
}
function openRun({ fs, ex }, with_) {
 Object.assign(ex, { live: true }, with_); const d = ex.asg; fs.units.forEach(u => initState(u)); fs.trend = fs.trend || [];
 show(fs, ex, ex.pkg, d ? d.id : "exam"); if (d) { ui.file = { kind: "assignment", ref: d.id, name: d.title }; poke(); import("./shell.js").then(m => m.showPanel("task")) }
}
/** The process from its starting state, with the design as it is. */
export function restartAsg() { const ex = ui.exam; if (ex.sol) openSolution(ex); else openAssignment(ex.asg.id) }
const openSolution = ex => openRun(plantWith(ex.pkg, designOf(assignmentSheet(ex.asg, true))), { asg: ex.asg, sol: true });
const same = ex => ({ asg: ex.asg, trial: ex.trial, student: ex.student, resumes: ex.resumes, att: ex.att, saved: ex.saved, sol: ex.sol, res: ex.res, at: ex.at });

/** Replaces the plain stepping. */
export function liveSteps(n) {
 const ex = ui.exam, no = sync(); if (no.length) toast(no[0], "w"); if (ex.log.length > 4000) ex.log.length = 0;
 for (let i = 0; i < n; i++) { const end = liveStep(ui.fs, ui.cmp, ex, l => mark(l)); if (ui.fs.t - ui.lastSample >= 0.499) { sample(); ui.lastSample = ui.fs.t } if (end) { if (ui.running) toggleRun(true); mark("End of the test"); toast("End of the test. The plant is yours again"); renderLive(true); break } }
}
let lastKeep = 0;
/** Stores the design of a built-in assignment. */
export function keepDesign(force) { const ex = ui.exam; if (!ex || !ex.asg || ex.sol) return; const t = Date.now(); if (!force && t - lastKeep < 3000) return; lastKeep = t; if (!keep(ex.asg.id, { design: designOf(ui.fs), t }) && !ex.warned) { ex.warned = true; toast("This browser does not store your design. Use Open as project and save it as a file", "w") } }
setInterval(() => { if (ui.exam && ui.exam.asg && ui.fs) { sync(); keepDesign(false) } }, 3000);

/* ---------- the test ---------- */
/** Runs the standard test with a progress bar. Resolves to the result, or null when it was cancelled or failed. */
export async function runDesign(pkg, design, must) {
 modal(`<h3>Testing the design</h3><p class="msg">A fresh plant with this design first runs undisturbed, then goes through the test: ${Math.round(pkg.limit / 60)} min of process time, the same every time.</p><div class="bar"><i id="tstB" style="width:0"></i></div>${must ? "" : `<div class="btns"><button data-mclose>Cancel</button></div>`}`);
 const wait = () => new Promise(ok => setTimeout(ok, 0)); await new Promise(ok => setTimeout(ok, 40));
 try {
  const g = testing(pkg, design); for (;;) { const s = g.next(); if (s.done) { $("modal").classList.remove("on"); return s.value } const b = $("tstB"); if (!must && (!b || !$("modal").classList.contains("on"))) return null; if (b) b.style.width = `${Math.round(s.value * 100)}%`; await wait() }
 } catch (e) { console.error(e); modal(`<h3>The design could not be tested</h3><p class="msg">The simulation stopped: ${esc(e.message || e)}. This is not a verdict on the design.</p><div class="btns"><button data-mclose class="on">Close</button></div>`); return null }
}
/** May the student run the test as often as they like? */
export const canTest = ex => !!ex && !!ex.live && (!!ex.asg || !!ex.trial || (!!ex.pkg.showScore && ex.pkg.test !== false));
export const notesHTML = r => [...r.notes, ...r.refused.map(x => `Left out of the test: ${x}`)].map(x => `<p class="note w">${esc(x)}.</p>`).join("");
let busy = false;
async function testNow() {
 const ex = ui.exam; if (busy || !canTest(ex)) return; busy = true; sync(); const on = ui.running; if (on) toggleRun(true);
 const r = await runDesign(ex.pkg, designOf(ui.fs)); busy = false; const go = () => { if (on && ui.exam === ex && !ui.running) toggleRun(true) };
 if (!r || ui.exam !== ex) { go(); return }
 ex.res = r; ex.at = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
 if (ex.asg && !ex.sol) { const S = mine(ex.asg.id); keep(ex.asg.id, { last: r.lines.map(l => l.status), tests: (S.tests || 0) + 1, ...(r.solved ? { solved: true } : {}) }) }
 renderLive(true); showResult(go)
}
function showResult(onClose) {
 const ex = ui.exam, r = ex.res, d = ex.asg, p = ex.pkg, next = d && ASSIGNMENTS[ASSIGNMENTS.indexOf(d) + 1];
 openReport(testReport(r, {}), { title: p.title, sub: d ? `Assignment ${d.n} · ${d.topic} · design tested at ${ex.at}` : `${p.code} · design tested at ${ex.at}`, close: "Back to the plant", onClose, say: d ? i => d.say[i] : null, head: `${d && ex.sol ? `<p class="note">This is the shown solution, not your own design.</p>` : ""}${notesHTML(r)}`,
  ...(d && r.solved ? { tailName: "What it teaches", tail: teach(d) } : {}),
  buttons: [...(d && r.solved && next ? [{ l: "Next assignment", on: true, f: () => { $("page").classList.remove("on"); openAssignment(next.id) } }] : []), { l: "Watch the test", f: () => { $("page").classList.remove("on"); watch() } }, { l: "Print or save as PDF", f: () => window.print() }] })
}
const teach = d => `<h2>What it teaches</h2><p>${esc(d.why)}</p><h3>Think about it</h3><p>${esc(d.ask[0])}</p><details class="rp-d"><summary>Answer</summary><p>${esc(d.ask[1])}</p></details>`;
/** The same test, in the plant on the screen. */
function watch() {
 const ex = ui.exam; if (!canTest(ex)) return; sync(); const run = plantWith(ex.pkg, designOf(ui.fs)), { fs } = run, cmp = compile(fs);
 for (const _ of settling(ex.pkg, fs, cmp)); // the same lead-in as the test
 fs.t = 0; for (const u of fs.units) if (u.type === "tank") u.s.spill = u.s.leak = u.s.evap = 0; seal(fs, run.ex);
 openRun(run, { ...same(ex), watching: true }); if (!opWhy("speed")) ui.speed = 5; if (!ui.running) toggleRun(true); poke(); toast("The test now runs in your plant")
}

/* ---------- commands ---------- */
export const asgWhy = a => {
 const ex = ui.exam; if (!ex || !ex.live) return "Open an assignment first"; if (["hint", "sol", "reset", "copy", "project"].includes(a) && !ex.asg) return "Only in the built-in assignments";
 if (ex.done || ex.finished) return "The assignment has been handed in"; if (a === "test" || a === "watch") return canTest(ex) ? "" : "Your instructor tests the design after you hand it in";
 if (a === "result") return ex.res ? "" : "Test your design first"; if (a === "hint") return (mine(ex.asg.id).hints || 0) < ex.asg.hints.length ? "" : "All hints are shown"; return ""
};
export function asgAction(a) {
 const w = asgWhy(a); if (w) { toast(w, "w"); return } const ex = ui.exam, d = ex.asg;
 if (a === "test") testNow(); else if (a === "watch") watch(); else if (a === "result") showResult();
 else if (a === "hint") { keep(d.id, { hints: (mine(d.id).hints || 0) + 1 }); renderLive(true); poke() }
 else if (a === "sol") { if (ex.sol) { openAssignment(d.id); return } confirmM("Show one solution?", "LoopLab opens one design that passes the test. It is an example, not the answer: other designs pass too. Your own design is kept, and you can return to it.", "Show it", () => { if (ui.exam !== ex) return; sync(); keepDesign(true); openSolution(ex) }, "on") }
 else if (a === "reset") confirmM("Start over?", "Your design for this assignment is removed and the plant is as it was given.", "Start over", () => { if (ui.exam !== ex) return; ex.sol = true; keep(d.id, { design: null, last: null }); openAssignment(d.id, true) });
 else if (a === "copy") builder({ ...ex.pkg, objectives: ex.pkg.objectives.map(({ n, ...o }) => o) }); // the wording follows the limits again when they are changed
 else if (a === "project") { sync(); keepDesign(true); const f = sanitize(designOf(ui.fs)).f; f.name = d.title; f.brief = briefOf(d); f.events = cleanRules(ex.pkg.rules); openSheet(f, "build", null); ui.mod = true; history.replaceState(null, "", "#project"); poke(); toast("Now an ordinary project: everything can be changed. The test events are under Events") }
}

/* ---------- panel ---------- */
/** In the built-in assignments the process equipment stays; the list of every protected tag would say less. */
const mayDo = (A, d) => describe(A).map(x => d && x.startsWith("Change the original plant") ? `The process equipment stays as it is${d.keep && d.keep.length ? `, and so does ${d.keep.join(", ")}` : ""}. Other instruments, controllers and signals are yours to change` : x);
let sig = "";
export function renderLive(force) {
 const el = $("taskP"), ex = ui.exam; if (!ex || !ex.live) return; const p = ex.pkg, d = ex.asg, S = d ? mine(d.id) : {}, over = ex.done || ex.finished, c = examClock(), left = !d && c && c.left !== null ? c.left : null;
 const k = el.querySelector(".tk-c"), w = el.querySelector(".tk-w"); if (k && left !== null) { k.textContent = mmss(Math.ceil(left)); k.classList.toggle("low", left < 120 && !over) } if (w) w.textContent = `${mmss(ui.fs.t)} of ${mmss(p.limit)}`;
 const bu = budget(), s = [p.code, over, ex.saved, ex.watching, ex.at, S.hints, ex.sol, bu && bu.left, ui.openN].join(); if (!force && s === sig) return; sig = s;
 const R = ex.res ? ex.res.lines : !ex.sol && S.last && S.last.length === p.objectives.length ? S.last.map(status => ({ status })) : null, fs = { units: [...ex.all.values()] }, H = d ? d.hints.slice(0, S.hints || 0) : [], done = R && R.every(l => l.status === "met");
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>${d ? `Assignment ${d.n} · ${esc(d.topic)}` : `${ex.trial ? "Trial run" : "Assignment"} · ${esc(p.code)}`}</span></div><div class="tk-t">${esc(p.title)}</div>
${left !== null ? `<div class="tk-clk"><b class="tk-c">${mmss(Math.ceil(left))}</b><span>real time left</span></div>` : ""}${ex.sol ? `<div class="tk-st">One possible solution. Your own design is kept.</div>` : ""}${ex.watching ? `<div class="tk-st">Watching the test: <span class="tk-w">${mmss(ui.fs.t)} of ${mmss(p.limit)}</span></div>` : ""}
${d ? PARTS.map(([k, l]) => `<div class="tk-p1 ${k}"><b>${l}</b><p>${esc(d[k])}</p></div>`).join("") : p.brief ? `<p class="tk-b">${esc(p.brief)}</p>` : ""}<div class="tk-h2">${d ? "You pass when" : "The plant must achieve"}${R ? ` <span>${ex.at ? `tested ${esc(ex.at)}` : "last test"}</span>` : ""}</div>
<ul class="tk-o">${p.objectives.map((o, i) => { const l = R && R[i]; return `<li class="${l ? l.status : ""}"><span>${esc(objectiveLabel(o, fs, true))}</span>${l ? `<b>${STATUS[l.status]}</b>${d && l.status !== "met" && l.status !== "none" ? `<em>${esc(d.say[i])}</em>` : ""}` : ""}</li>` }).join("")}</ul>
${bu ? `<div class="tk-st" style="color:var(--tx-2)">Budget left: ${+bu.left.toFixed(2)} of ${bu.cap} ${esc(bu.cur)}</div>` : ""}
${over ? "" : `<div class="btns">${canTest(ex) ? `<button class="on" data-ak="test">Test my design</button><button data-ak="watch">Watch the test</button>` : ""}</div><p class="tk-h">${canTest(ex) ? `Try things freely: only the test counts. It runs ${Math.round(p.limit / 60)} min on a fresh plant, and you can repeat it.` : "Try things freely. Only the design you hand in is tested, on a fresh plant."}</p>`}
${d ? `${done && !ex.sol ? `<details class="tk-al" open><summary>What it teaches</summary><p>${esc(d.why)}</p><p><b>${esc(d.ask[0])}</b></p><details><summary>Answer</summary><p>${esc(d.ask[1])}</p></details></details>` : ""}${H.length ? `<ol class="tk-hi">${H.map(h => `<li>${esc(h)}</li>`).join("")}</ol>` : ""}<div class="btns">${H.length < d.hints.length ? `<button data-ak="hint">Hint ${H.length + 1} of ${d.hints.length}</button>` : ""}<button data-ak="sol">${ex.sol ? "Back to my design" : "Show one solution"}</button></div>`
  : `<label class="blk tk-y">Explain your design<textarea data-why maxlength="4000" rows="4"${over ? " readonly" : ""} placeholder="Why did you choose it? Your instructor reads this. LoopLab does not mark it.">${esc((ex.att && ex.att.text) || "")}</textarea></label>`}
<details class="tk-al"><summary>What you may do</summary><ul>${mayDo(p.allow, d).map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>
${d ? "" : `<div class="btns">${over ? `<button class="on" data-xk="result">${ex.trial ? "Report" : "Result"}</button>` : `<button data-xk="finish">${ex.trial ? "End trial" : "Finish and hand in"}</button>`}</div>`}</div>`
}
$("taskP").addEventListener("click", e => { const b = e.target.closest("[data-ak]"); if (b) asgAction(b.dataset.ak) });
$("taskP").addEventListener("input", e => { if (e.target.dataset.why !== undefined && ui.exam && ui.exam.att) ui.exam.att.text = e.target.value });
