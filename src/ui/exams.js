/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Exams in the app: exam list, joining, the student's run in the shared workspace with its real-time clock, result files,
   and the instructor's grading and review. The builder is in exam-builder.js; engine side: src/exams/. */
import { alarmTick } from "./alarm-ui.js";
import { FAULTS, compile } from "../engine.js";
import { esc } from "./symbols.js";
import { ui, $, settings } from "./state.js";
import { saveTextAs, openText } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, toast, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { sample } from "./sim.js";
import { ALL_SCN } from "../scenarios/catalog.js";
import { baseSheet } from "../scenarios/bases.js";
import { describe } from "../scenarios/policy.js";
import { eventLabel, objectiveLabel } from "../exams/package.js";
import { startExam, advance, resumeExam, isV2, DT } from "../exams/runner.js";
import { createAttempts, createClock, sessionRecord } from "../exams/session.js";
import { scoreRun, gradeResult } from "../exams/grader.js";
import { encodeExam, makeResult, encodeResult, decodeResult, createExamStore, joinExam, normCode } from "../exams/transport-file.js";
import { reportOf } from "../assessment/report.js";
import { mmss } from "../assessment/task.js";
import { openReport } from "./report-ui.js";
import { sync, crewLine, opWhy, budget } from "./access.js";
import { startOf } from "../exams/package.js";
import { replay } from "../exams/runner.js";
import { ruleText } from "./rules-ui.js";
import { sanitize, ser } from "../storage/import-export.js";
import { openBuilder } from "./exam-builder.js";
import { isDesign, plantWith, designOf, testReport, settled } from "../exams/design.js";
import { liveSteps, renderLive, keepDesign, runDesign, notesHTML } from "./assign.js";
import { STATUS } from "../assessment/requirements.js";
import { cleanRules } from "../core/rules.js";

export const store = createExamStore(globalThis.localStorage);
const env = { storage: globalThis.localStorage, now: () => Date.now(), mono: () => performance.now() }, attempts = createAttempts(env), WIN = `${Date.now().toString(36)}-${Math.round(performance.now() * 1000).toString(36)}`;
export const baseName = p => p.base === "own" ? (p.sheet && p.sheet.name) || "Instructor's flowsheet" : (ALL_SCN.find(s => s.id === p.base) || {}).title || baseSheet(p.base).name;
const wide = () => $("mbx").classList.add("wide"), min = s => `${Math.round(s / 60)} min`, off = () => $("modal").classList.remove("on");
export const builder = from => openBuilder(from);

/* ---------- files ---------- */
const EXAM_T = [{ description: "LoopLab exam", accept: { "application/json": [".looplab-exam", ".json"] } }];
const RES_T = [{ description: "LoopLab exam result", accept: { "application/json": [".looplab-result", ".json"] } }];
const slug = s => String(s).trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").slice(0, 40) || "exam";
/** Saves an exam file; the message appears only once the file is written (or the download has started). */
export async function saveExamFile(p) {
 const r = await saveTextAs(`${slug(p.title)}-${p.code}.looplab-exam.json`, encodeExam(p), EXAM_T, "looplab-exams");
 if (r.ok) toast(r.download ? `Download started: ${r.name}` : `Exam file saved: ${r.name}`); else if (!r.cancelled) toast(`Could not save the exam file: ${r.error}`, "w")
}

/* ---------- exam manager (instructor) ---------- */
export const examCount = () => store.exams().length;
export function examsM() {
 const L = store.exams();
 modal(`<h3>Exams on this computer</h3><p class="msg">Exams you created here, with the results you have graded. Students need the exam file and its code.</p>
${L.length ? `<table class="exT">${L.map(p => `<tr><td><b>${esc(p.title)}</b><br><span class="mu">${esc(baseName(p))} · ${p.v >= 2 && p.clock ? `${min(p.clock)} real time` : `${min(p.limit)} process time`}</span></td><td class="code">${esc(p.code)}</td><td class="n">${store.results(p.id).length} results</td><td class="b"><button data-ex="res" data-id="${p.id}">Results</button><button data-ex="file" data-id="${p.id}">Save exam file</button><button data-ex="try" data-id="${p.id}" title="Run the exam yourself. Nothing is recorded.">Try it</button><button data-ex="edit" data-id="${p.id}">Copy &amp; edit</button><button data-ex="del" data-id="${p.id}" class="bad">Delete</button></td></tr>`).join("")}</table>` : `<p class="mu">No exams yet.</p>`}
<div class="btns"><button data-mclose>Close</button><button class="on" data-ex="new">Create assignment…</button></div>`); wide()
}
document.addEventListener("click", e => {
 const b = e.target.closest("[data-ex]"); if (!b || !(b.closest("#home") || b.closest("#mbx") || b.closest("#page"))) return;
 const a = b.dataset.ex, p = b.dataset.id && store.exams().find(x => x.id === b.dataset.id);
 if (a === "take" || a === "join") joinM();
 else if (a === "new") { off(); builder(null) }
 else if (a === "manage") examsM();
 else if (a === "cont") enter(b.dataset.code);
 else if (a === "file" && p) saveExamFile(p);
 else if (a === "res" && p) resultsM(p);
 else if (a === "try" && p) tryOut(p);
 else if (a === "edit" && p) { off(); builder(p) }
 else if (a === "del" && p) modal(`<h3>Delete exam?</h3><p class="msg">“${esc(p.title)}” and its ${store.results(p.id).length} graded results will be removed from this computer. Exam files you already gave out still work for students, but you could no longer grade them here.</p><div class="btns"><button data-mclose>Cancel</button><button class="bad" data-exdel="${p.id}">Delete</button></div>`)
});
$("mbx").addEventListener("click", e => {
 const d = e.target.closest("[data-exdel]"), f = e.target.closest("[data-exf]");
 if (d) { if (store.removeExam(d.dataset.exdel) === false) { toast("Could not delete: storage is blocked", "w"); return } examsM(); toast("Exam deleted"); poke() }
 if (f) { const p = store.exams().find(x => x.id === f.dataset.exf); if (p) saveExamFile(p) }
});

/* ---------- student: join an exam ----------
   1 enter the code from the instructor · 2 open the exam file they gave you (checked against the code)
   3 read the instructions, enter your name, start. A code alone cannot bring an exam onto this computer:
   LoopLab works offline, so the exam always arrives as a file. */
let pend = null, joinCode = "";
const steps = n => `<div class="steps">${["1 Code", "2 Exam file", "3 Start"].map((s, i) => `<span class="${i + 1 === n ? "on" : i + 1 < n ? "done" : ""}">${s}</span>`).join("<span>›</span>")}</div>`;
export function joinM(err) {
 modal(`<h3>Join an exam</h3>${steps(1)}<p class="msg">Enter the exam code your instructor gave you.</p>
<div class="excode"><input id="exCode" maxlength="16" placeholder="LOOP-XXXX-XXX" value="${esc(joinCode)}" autocomplete="off" spellcheck="false" aria-label="Exam code"></div>
${err ? `<div class="errs">${esc(err)}</div>` : ""}<p class="note mu">Next you open the exam file from your instructor. LoopLab checks that the file belongs to this code.</p>
<div class="btns"><button data-mclose>Cancel</button><button class="on" data-jn1>Next</button></div>`)
}
function joinFileM(err) {
 modal(`<h3>Join an exam</h3>${steps(2)}<p class="msg">Code <b class="code">${esc(joinCode)}</b>. Now open the exam file your instructor gave you (it ends in <code>.looplab-exam.json</code>).</p>
${err ? `<div class="errs">${esc(err)}</div>` : ""}
<div class="btns"><button data-jnback>Back</button><button class="on" data-jn2>Open exam file…</button></div>`)
}
async function joinPick() {
 let f; try { f = await openText(EXAM_T, false, "looplab-exams") } catch (e) { joinFileM(e.message); return } if (!f || !f[0]) return;
 const r = joinExam(f[0].text, joinCode); if (r.error) { joinFileM(r.error); return }
 takeFile(r.pkg)
}
function takeFile(pkg) {
 pend = pkg; const p = pkg, a = attempts.get(p.code), two = p.v >= 2;
 if (a) return a.status === "running" ? modal(`<h3>${esc(p.title)}</h3><p>You started this exam at ${esc(new Date(a.start).toLocaleString())} as ${esc(a.student)}.</p><p class="msg">${a.clock ? "Its clock has been running since then. Continue where you stopped." : "Continue where you stopped."}</p><div class="btns"><button data-mclose>Cancel</button><button class="on" data-ex="cont" data-code="${esc(a.code)}">Continue exam</button></div>`)
  : modal(`<h3>You have already taken this exam</h3><p>${esc(p.title)} · ${esc(a.student)} · ended ${esc(new Date(a.end || a.seen).toLocaleString())}</p><p class="msg">An exam can be taken once on this computer. You can save its result file again.</p><div class="btns"><button data-mclose>Close</button><button class="on" data-ex="cont" data-code="${esc(a.code)}">Open result</button></div>`);
 modal(`<h3>${esc(p.title)}</h3>${steps(3)}<div class="okline">✓ The exam file matches code ${esc(p.code)}.</div>
${p.brief ? `<p class="pre">${esc(p.brief)}</p>` : ""}
<dl class="exI"><dt>Process</dt><dd>${esc(baseName(p))}</dd>${two ? `<dt>Time allowed</dt><dd>${p.clock ? `${min(p.clock)} of real time, from Start. It does not stop when you pause, close or reload LoopLab.` : "No time limit. You can close LoopLab and continue later."}</dd>${isDesign(p) ? `<dt>What is judged</dt><dd>The design you hand in, in a standard test of ${min(p.limit)} process time on a fresh plant. What you try out before costs nothing.</dd>` : `<dt>Process run</dt><dd>${min(p.limit)} of process time. Time you do not run counts as not achieved.</dd>`}` : `<dt>Length</dt><dd>${min(p.limit)} of process time</dd>`}</dl>
<div class="sub">${p.v >= 3 ? "What the plant must achieve" : "You will be marked on"}</div><ul class="obl">${objList(p)}</ul>
${two ? `<div class="sub">What you may do</div><ul class="obl">${describe(p.allow).map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
<label class="blk">Your name<input id="exName" maxlength="60" autocomplete="name" value="${esc(settings.get("studentName"))}"></label>
<div class="btns"><button data-mclose>Cancel</button><button class="on" data-exgo${settings.get("studentName") ? "" : " disabled"}>Start exam</button></div>`)
}
const plants = new Map(), plantOf = p => { if (p.v < 3) return undefined; if (!plants.has(p.code)) { plants.clear(); plants.set(p.code, startOf({ ...p, sheet: p.sheet && { ...p.sheet, start: "initial" } })) } return plants.get(p.code) };
const studentObj = (o, p) => o.type === "diag" ? "Find and repair every fault" : objectiveLabel(o, plantOf(p), isDesign(p));
const objList = p => { const W = p.objectives.reduce((a, o) => a + (o.w || 0), 0); return p.objectives.map(o => `<li>${esc(studentObj(o, p))}${W && (p.v < 3 || p.marks) ? ` <span class="mu">${Math.round((o.w || 0) / W * 100)} %</span>` : ""}</li>`).join("") };
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-jn1]")) { const v = $("exCode").value, c = normCode(v); joinCode = v.trim(); if (!c) { joinM(v.trim() ? "That is not an exam code. Codes look like LOOP-7KQ2-M9X (letters and digits; no I, L, O or U)." : "Enter the exam code."); return } joinCode = c; joinFileM() }
 if (e.target.closest("[data-jnback]")) joinM();
 if (e.target.closest("[data-jn2]")) joinPick()
});
$("mbx").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "exCode") { e.preventDefault(); const b = document.querySelector("[data-jn1]"); if (b) b.click() } });
$("mbx").addEventListener("input", e => { if (e.target.id === "exName") { const g = document.querySelector("[data-exgo]"); if (g) g.disabled = !e.target.value.trim() } });
$("mbx").addEventListener("click", e => {
 if (!e.target.closest("[data-exgo]") || !pend) return;
 const student = $("exName").value.trim(); if (!student) return; const p = pend; pend = null;
 const r = attempts.begin(p, student, encodeExam(p));
 if (r.fresh && !r.stored) { modal(`<h3>The exam cannot start</h3><p class="msg">This browser does not let LoopLab store the attempt, so it could not be continued after a crash. Allow storage for LoopLab, or free some space, and join again.</p><div class="btns"><button data-mclose class="on">Close</button></div>`); return }
 enter(p.code, true)
});

/* ---------- the attempt ----------
   One attempt per exam on this computer (exams/session.js). The exam file, the action log and the step reached are stored
   every 5 s of process time and after each crew order; reopening rebuilds the run by replaying the log, so it continues
   exactly where it stopped, while the real-time clock has kept running. Only one window holds an attempt: opening it in a
   second one takes it over. */
export const examClock = () => clock ? clock.state() : null;
let clock = null, lastPersist = -1e9;
/** Opens the attempt for this code: start, continue, or look at the finished result. */
function enter(code, fresh) {
 const a = attempts.get(code), r = a && joinExam(a.file, a.code);
 if (!a || r.error) { modal(`<h3>This exam cannot be opened</h3><p class="msg">The copy stored on this computer is damaged (${esc(r ? r.error : "not found")}). Tell your instructor.</p><div class="btns"><button data-mclose class="on">Close</button></div>`); return }
 const p = r.pkg; let run; try { run = isDesign(p) ? plantWith(p, a.design || null) : a.n || a.log.length ? resumeExam(p, a.log, a.n, compile) : startExam(p) } catch (err) { modal(`<h3>Could not continue the exam</h3><p class="msg">${esc(err.message || err)}</p><div class="btns"><button data-mclose class="on">Close</button></div>`); return }
 const { fs, ex } = run; clock = createClock(a, env); if (!fresh && a.status === "running" && !clock.state().over) a.resumes.push({ n: a.n, at: new Date().toISOString() });
 ex.student = a.student; ex.resumes = a.resumes; ex.att = a; ex.saved = a.saved; ex.finished = a.status !== "running"; a.win = WIN; if (isDesign(p)) ex.live = true;
 show(fs, ex, p); attempts.save(a);
 if (ex.finished || ex.done) { finish(); return } if (clock.tick().over) { expire(); return }
 if (!fresh) toast(ex.live ? "Your design is as you left it" : `Exam continued at ${mmss(ex.n * DT)} process time`)
}
export function show(fs, ex, p, hash = "exam") {
 off(); $("page").classList.remove("on"); openSheet(fs, "sim", null);
 ui.exam = ex; ui.file = { kind: "exam", name: p.title }; document.documentElement.classList.add("tasking"); ui.hist = []; ui.cmp = compile(fs); if (opWhy("speed")) ui.speed = 1; renderExamPanel(true); poke();
 if (!fs.units.length && ui.running && !opWhy("pause")) { toggleRun(true); toast("The process is paused while you build. Start it when the plant is ready") }
 if (location.hash !== "#" + hash) history.replaceState(null, "", "#" + hash); lastPersist = -1e9
}
/** The instructor runs the exam: same plant, rules and clock, no attempt and no result file. */
function tryOut(p) { const { fs, ex } = isDesign(p) ? plantWith(p, null) : startExam(p), t = env.now(); ex.live = isDesign(p); ex.student = "Trial run"; ex.trial = true; ex.att = { code: p.code, start: t, clock: p.clock || 0, used: 0, seen: t, status: "running", end: null, flags: [] }; clock = createClock(ex.att, env); show(fs, ex, p) }
export function persist(force) {
 const ex = ui.exam; if (!ex) return; if (ex.asg) { if (force) sync(); keepDesign(force); return } if (ex.trial) return; if (!force && ex.n - lastPersist < 50) return;
 const a = ex.att, s = attempts.get(a.code); if (s && s.win && s.win !== WIN) { taken(); return }
 lastPersist = ex.n; if (ex.live) { if (!ex.finished) a.design = designOf(ui.fs) } else { a.n = ex.n; a.log = ex.log } a.saved = !!ex.saved; if (!attempts.save(a) && !ex.warned) { ex.warned = true; toast("The exam cannot be stored in this browser any more. Do not close LoopLab before saving the result.", "w") }
}
function taken() { ui.exam = null; clock = null; goHome(); modal(`<h3>Exam opened in another window</h3><p class="msg">This exam continues in the LoopLab window where it was opened last.</p><div class="btns"><button data-mclose class="on">Close</button></div>`) }
window.addEventListener("pagehide", () => persist(true));
/** Called before another sheet or the start screen replaces an exam. */
export function examLeaving() { if (ui.exam) { if (clock && ui.exam.att && !ui.exam.asg) clock.tick(); persist(true) } }
setInterval(() => { const ex = ui.exam; if (!ex || ex.asg || !clock || ex.finished || ex.done) return; if (!ex.trial) { const s = attempts.get(ex.att.code); if (s && s.win && s.win !== WIN) { taken(); return } } const st = clock.tick(); if (st.over) expire(); else { if (Math.floor(st.used) % 5 === 0) persist(true); renderExamPanel(false) } }, 1000);
function expire() { const ex = ui.exam; if (!ex || ex.finished || ex.done) return; sync(); ex.finished = true; clock.stop("expired"); mark("Time is up"); finish() }

/* exams left open by LoopLab before format 2 */
const SKEY = "looplab.exam.session.v1";
function migrate() {
 let s = null; try { s = JSON.parse(localStorage.getItem(SKEY)) } catch (_) { /* unreadable: nothing to keep */ }
 if (!s || s.v !== 1 || typeof s.file !== "string" || !Array.isArray(s.log) || !Number.isInteger(s.n)) return; const r = joinExam(s.file, s.code); if (r.error) return;
 const t = Date.parse(s.at) || Date.now(), { a, fresh } = attempts.begin(r.pkg, s.student, s.file);
 if (fresh) { Object.assign(a, { start: t, seen: t, n: s.n, log: s.log, resumes: s.resumes || [], saved: !!s.saved }); if (s.finished || s.n * DT >= r.pkg.limit - 1e-9) { a.status = "submitted"; a.end = t } if (!attempts.save(a)) return }
 try { localStorage.removeItem(SKEY) } catch (_) { /* stays; begin() will find the attempt next time */ }
}
/** Attempts that still need the student: running, or ended without a saved result. */
export const openAttempts = () => attempts.all().filter(a => a.status === "running" || !a.saved);
const leftOf = a => a.clock ? a.clock - Math.max(a.used, (Date.now() - a.start) / 1000) : null;
/** Notice on the start screen. */
export function attemptHTML() {
 return openAttempts().map(a => { const l = leftOf(a), run = a.status === "running" && (l === null || l > 0); return `<div class="recov"><b>${run ? "Exam in progress" : "Exam result not saved"}</b><p>${esc(a.title)} · ${esc(a.student)}${run ? l === null ? "" : `. ${Math.ceil(l / 60)} min left; the clock is running.` : ". Your instructor needs the result file."}</p><div class="btns"><button class="on" data-ex="cont" data-code="${esc(a.code)}">${run ? "Continue exam" : "Open and save result"}</button></div></div>` }).join("")
}
/** Called once at start-up: an exam whose clock is running is offered at once. */
export function offerResume() {
 migrate(); const a = openAttempts()[0]; if (!a || ui.exam) return false; const l = leftOf(a), run = a.status === "running" && (l === null || l > 0);
 modal(`<h3>${run ? "Exam in progress" : "Exam result not saved"}</h3><p>${esc(a.title)} · ${esc(a.student)}</p><p class="msg">${run ? l === null ? `LoopLab was closed at ${mmss(a.n * DT)} of process time. The exam continues exactly where it stopped.` : `The exam clock kept running: ${Math.ceil(l / 60)} min left. The plant continues exactly where it stopped.` : "The exam has ended. Open it to save the result file for your instructor."}</p><div class="btns"><button data-mclose>Not now</button><button class="on" data-ex="cont" data-code="${esc(a.code)}">${run ? "Continue exam" : "Open and save result"}</button></div>`);
 return true
}

/** Replaces the plain stepping while an exam runs. */
export function examSteps(n) {
 const ex = ui.exam; if (ex.done || ex.finished) return; if (ex.live) { liveSteps(n); persist(false); return }
 const no = sync(); if (no.length) toast(no[0], "w");
 for (let i = 0; i < n && !ex.done; i++) { advance(ui.fs, ui.cmp, ex, l => mark(l)); alarmTick(); if (ui.fs.t - ui.lastSample >= 0.499) { sample(); ui.lastSample = ui.fs.t } }
 persist(false); if (ui.exam && ex.done) finish()
}
export function examFrame() { if (ui.exam) renderExamPanel(false) }
let sig = "";
function renderExamPanel(force) {
 const el = $("taskP"), ex = ui.exam; if (!ex) return; if (ex.live) { renderLive(force); return } const p = ex.pkg, two = isV2(ex), over = ex.done || ex.finished, left = Math.max(0, p.limit - ex.n * DT), st = clock ? clock.state() : { left: null }, crew = crewLine(), R = (ex.gate || ex).reports, rep = R[R.length - 1];
 const c = el.querySelector(".tk-c"), q = el.querySelector(".tk-p"), real = st.left === null ? mmss(left) : mmss(Math.ceil(st.left)), low = st.left !== null && st.left < 120 && !over; if (c) { if (c.textContent !== real) c.textContent = real; c.classList.toggle("low", low) } if (q) q.textContent = `Process ${mmss(ex.n * DT)} of ${mmss(p.limit)}`;
 const bu = budget(), s = [p.code, R.length, crew, over, ex.saved, bu && bu.left].join(); if (!force && s === sig) return; sig = s;
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>${ex.trial ? "Trial run" : "Exam"} · ${esc(p.code)}</span></div><div class="tk-t">${esc(p.title)}</div>
<div class="tk-clk"><b class="tk-c">${real}</b><span>${two && st.left !== null ? "real time left" : "process time left"}</span>${two ? `<span class="tk-p">Process ${mmss(ex.n * DT)} of ${mmss(p.limit)}</span>` : ""}</div>${p.brief ? `<p class="tk-b">${esc(p.brief)}</p>` : ""}
<ul class="tk-s">${p.objectives.map(o => `<li>${esc(studentObj(o, p))}</li>`).join("")}</ul>${bu ? `<div class="tk-st" style="color:var(--tx-2)">Budget left: ${+bu.left.toFixed(2)} of ${bu.cap} ${esc(bu.cur)}</div>` : ""}
${two ? `<details class="tk-al"><summary>What you may do</summary><ul>${describe(p.allow).map(x => `<li>${esc(x)}</li>`).join("")}</ul></details>` : ""}
${crew ? `<div class="tk-st">${esc(crew)}</div>` : rep ? `<div class="tk-r"><b>${esc(rep.tag)}</b> ${esc(rep.text)}</div>` : ""}
<div class="btns">${over ? `<button class="on" data-xk="result">${ex.trial ? "Report" : "Result"}</button>` : `<button data-xk="finish">${ex.trial ? "End trial" : "Finish and hand in"}</button>`}</div></div>`
}
$("taskP").addEventListener("click", e => { const b = e.target.closest("[data-xk]"); if (b) examAction(b.dataset.xk) });
/** Finish early and save result: exam panel and Exams ribbon. */
export function examAction(a) {
 const ex = ui.exam; if (!ex) return;
 if (a === "finish") modal(`<h3>${ex.trial ? "End the trial run?" : "Finish the exam now?"}</h3><p class="msg">You cannot continue afterwards. ${ex.live ? ex.trial ? "The design is tested as it is now." : "Your design is handed in and tested as it is now." : isV2(ex) ? `${mmss(Math.max(0, ex.pkg.limit - ex.n * DT))} of process time has not been run and counts as not achieved.` : "Objectives that run to the end of the exam are marked on the time you ran."}</p><div class="btns"><button data-mclose>Keep going</button><button class="on" data-xfin>Finish</button></div>`);
 else if (a === "result" && (ex.done || ex.finished)) finish()
}
$("mbx").addEventListener("click", e => { if (e.target.closest("[data-xfin]") && ui.exam) { off(); if (ui.exam.done || ui.exam.finished) return; sync(); ui.exam.finished = true; clock.stop("submitted"); finish() } });
function finish() {
 const ex = ui.exam; if (!ex) return; if (ui.running) toggleRun(true); if (ex.done) clock.stop("completed"); persist(true); if (!ui.exam) return; renderExamPanel(true); if (ex.live) { finishDesign(ex); return }
 const a = ex.att, p = ex.pkg, two = isV2(ex), s = scoreRun(ex), sub = `${p.code} · ${ex.student}`;
 const why = { completed: "The process run is complete", submitted: "Exam handed in", expired: "Time is up" }[a.status] || "Exam finished";
 if (two && (p.showScore || ex.trial)) { openReport(reportOf(ex, s, { student: ex.student, session: sessionRecord(a) }), { title: p.title, sub: `${sub} · ${why}`, close: "Back to the plant", head: ex.trial ? `<p class="note">Trial run: nothing was recorded.</p>` : `<p class="note">Save the result file and give it to your instructor, who replays it to mark the exam.</p>`, buttons: [...(ex.trial ? [] : [{ l: "Save result file", on: true, f: saveResult }]), { l: "Start screen", f: () => leaveExam(leave) }] }); return }
 modal(`<h3>${why}</h3><p>${esc(p.title)} · ${esc(sub)}</p>
${two ? "" : p.showScore ? `<div class="db-score"><b>${s.score}</b><span>/ 100</span></div><table class="db-t">${s.lines.map(l => `<tr><td>${esc(l.l)}</td><td class="w">${esc(l.why)}</td></tr>`).join("")}</table>` : ""}
<p class="msg">Save your result file and give it to your instructor. The instructor's LoopLab replays your actions to mark them.</p>
<div class="btns"><button data-xhome>Start screen</button>${ex.trial ? "" : `<button class="on" data-xsave>Save result file…</button>`}</div>`)
}
/** The design handed in goes through the test once; the student sees the report when the instructor allows it. */
async function finishDesign(ex) {
 const a = ex.att, p = ex.pkg, sub = `${p.code} · ${ex.student}`, why = { submitted: "Handed in", expired: "Time is up" }[a.status] || "Finished", D = ex.trial ? designOf(ui.fs) : a.design;
 if (p.showScore || ex.trial) {
  const r = await runDesign(p, D, true); if (ui.exam !== ex) return;
  if (r) { openReport(testReport(r, { student: ex.student, session: sessionRecord(a) }), { why: !!ex.trial, title: p.title, sub: `${sub} · ${why}`, close: "Back to the plant", head: `${ex.trial ? `<p class="note">Trial run: nothing was recorded.</p>` : `<p class="note">Save the result file and give it to your instructor, who tests the same design and has the final word.</p>`}${notesHTML(r)}`, buttons: [...(ex.trial ? [] : [{ l: "Save result file", on: true, f: saveResult }]), { l: "Start screen", f: () => leaveExam(leave) }] }); return }
 }
 modal(`<h3>${why}</h3><p>${esc(p.title)} · ${esc(sub)}</p><p class="msg">Save your result file and give it to your instructor. It contains your design and your explanation.</p><div class="btns"><button data-xhome>Start screen</button>${ex.trial ? "" : `<button class="on" data-xsave>Save result file…</button>`}</div>`)
}
function saveResult() {
 const ex = ui.exam; if (!ex || ex.trial) return; const p = ex.pkg, a = ex.att, at = new Date(a.end || Date.now()).toISOString();
 const text = encodeResult(ex.live ? makeResult(p, { n: 0, done: true, log: [], resumes: ex.resumes }, ex.student, null, at, sessionRecord(a), { design: a.design, text: a.text || "" }) : makeResult(p, ex, ex.student, scoreRun(ex).score, at, isV2(ex) ? sessionRecord(a) : undefined));
 saveTextAs(`${slug(p.title)}-${slug(ex.student)}.looplab-result.json`, text, RES_T, "looplab-exams").then(r => { if (r.ok) { ex.saved = true; if (ui.exam === ex) { persist(true); renderExamPanel(true) } else { a.saved = true; attempts.save(a) } toast(r.download ? `Download started: ${r.name}` : `Result file saved: ${r.name}`) } else if (!r.cancelled) toast(`Could not save the result file: ${r.error}`, "w") })
}
function leave() { $("page").classList.remove("on"); off(); goHome() }
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-xsave]")) saveResult();
 if (e.target.closest("[data-xleave]")) leave();
 if (e.target.closest("[data-xhome]")) leaveExam(leave);
 if (e.target.closest("[data-xres]")) finish()
});
/** Leaving does not end an exam: its clock runs on, and the start screen offers to continue. */
export function leaveExam(next) {
 const ex = ui.exam; if (!ex || ex.trial || ex.asg) { next(); return }
 if (!ex.done && !ex.finished) { modal(`<h3>Leave the exam?</h3><p class="msg">${ex.att.clock ? "The exam clock keeps running while you are away, and the plant waits." : "The exam waits for you."} You can continue from the start screen. To end the exam, use Finish and hand in.</p><div class="btns"><button data-mclose class="on">Stay</button><button data-xleave>Leave</button></div>`); return }
 if (!ex.saved) { modal(`<h3>Result not saved</h3><p class="msg">You have not saved your result file yet. Your instructor needs it to mark the exam. It stays available on the start screen.</p><div class="btns"><button data-xleave>Leave without saving</button><button class="on" data-xsave>Save result file…</button></div>`); return }
 next()
}

/* ---------- instructor: grade and review ---------- */
function resultsM(p, note) {
 const R = store.results(p.id).slice().sort((a, b) => (b.score ?? b.met ?? 0) - (a.score ?? a.met ?? 0));
 modal(`<h3>Results · ${esc(p.title)}</h3><div class="codeB sm">${esc(p.code)}</div>
<div class="sub">Exam (instructor view)</div><p>${esc(baseName(p))} · ${p.v >= 2 && p.clock ? `${min(p.clock)} real time · ` : ""}${min(p.limit)} process time · seed ${p.seed}</p>
<table class="db-t">${(p.v >= 3 ? (p.rules || []).filter(e => e.on).map(e => `<tr><td><b>${esc(e.n)}</b> ${esc(ruleText(plantOf(p), p.rules, e))}</td></tr>`) : p.events.map(e => `<tr><td>${esc(eventLabel(e))}</td><td class="n">${mmss(e.t)}</td></tr>`)).join("") || "<tr><td>No events</td></tr>"}</table>
<div class="sub">Students</div>${note ? `<div class="errs">${note}</div>` : ""}
${R.length ? `<table class="db-t rs">${R.map(r => `<tr data-rk="${esc(r.key)}"><td><b>${esc(r.student)}</b>${r.problems.length ? ` <span class="warnT" title="${esc(r.problems.join("; "))}">⚠</span>` : ""}</td><td class="w">${r.minutes} min${r.finished ? "" : " (stopped early)"}</td><td class="n">${r.design ? `<b>${(r.fin || r).met} of ${(r.fin || r).of}</b> achieved${(r.fin || r).score === null ? "" : `, ${(r.fin || r).score} points`}${r.fin ? "" : `<br><span class="${r.open ? "warnT" : "mu"}">${r.open ? `${r.open} to decide` : "not reviewed"}</span>`}` : r.score === null ? `<b>${r.met} of ${r.of}</b> achieved` : `<b>${r.score}</b> measured`}</td><td class="n">${r.fb && Number.isFinite(r.fb.mark) ? `<b>${r.fb.mark}</b> your mark` : ""}</td><td class="n"><button data-rv="${esc(r.key)}">Review</button></td></tr>`).join("")}</table>` : `<p class="mu">No results yet.</p>`}
<div class="btns"><button data-mclose>Close</button><button class="on" data-radd="${p.id}">Add result files…</button></div>`);
 wide()
}
$("mbx").addEventListener("click", e => {
 const add = e.target.closest("[data-radd]"), rv = e.target.closest("[data-rv]"), bk = e.target.closest("[data-rback]");
 if (add) addResults(store.exams().find(x => x.id === add.dataset.radd));
 if (rv) { const p = currentExam(rv); const r = p && store.results(p.id).find(x => x.key === rv.dataset.rv); if (r) { if (r.v >= 2) review2(p, r); else reviewM(p, r) } }
 if (bk) { const p = store.exams().find(x => x.id === bk.dataset.rback); if (p) resultsM(p) }
});
const currentExam = el => { const id = (el.closest("#mbx").querySelector("[data-radd],[data-rback]") || {}).dataset; return id && store.exams().find(x => x.id === (id.radd || id.rback)) };
/** Replays and stores each result file. One at a time, so the window keeps responding. */
async function addResults(p) {
 let files; try { files = await openText(RES_T, true, "looplab-exams") } catch (er) { toast(er.message, "w"); return } if (!files || !files.length) return;
 const msgs = []; let n = 0;
 for (const [i, f] of files.entries()) {
  modal(`<h3>Marking</h3><p class="msg">${isDesign(p) ? "Testing design" : "Replaying"} ${i + 1} of ${files.length}: ${esc(f.name)}</p>`); await new Promise(ok => setTimeout(ok, 30));
  const d = decodeResult(f.text); if (d.error) { msgs.push(`${esc(f.name)}: ${esc(d.error)}`); continue }
  let g; try { g = gradeResult(p, d.res) } catch (er) { msgs.push(`${esc(f.name)}: could not be replayed (${esc(er.message)})`); continue } if (!g.ok) { msgs.push(`${esc(f.name)}: ${esc(g.problems.join("; "))}`); continue }
  const { fs, ex, report, ...keep } = g, { log, endN, session, claimed, resumes } = d.res, old = store.results(p.id).find(x => x.student === g.student && JSON.stringify(x.design || x.log) === JSON.stringify(g.design || log));
  if (keep.v >= 2) { delete keep.lines; keep.file = { session, claimed, resumes } }
  if (store.saveResult(p.id, { ...keep, log, endN, ...(old && old.fb ? { fb: old.fb } : {}) }) === false) msgs.push(`${esc(f.name)}: replayed, but this browser's storage is full, so it was not kept`); else n++
 }
 resultsM(p, (n ? `${n} result${n > 1 ? "s" : ""} marked.` : "") + (msgs.length ? `<br>${msgs.join("<br>")}` : ""))
}
/** Review of a format 2 result: replayed again from the stored log, shown as the report, with room for the instructor. */
async function review2(p, r) {
 modal(`<h3>${esc(r.student)}</h3><p class="msg">${r.design ? "Testing the design" : "Replaying the exam"}…</p>`); await new Promise(ok => setTimeout(ok, 30));
 let g; try { g = gradeResult(p, { examId: p.id, code: p.code, student: r.student, at: r.at, endN: r.endN, log: r.log, design: r.design, text: r.text, ...(r.file || {}) }) } catch (er) { modal(`<h3>Could not replay</h3><p class="msg">${esc(er.message)}</p><div class="btns"><button data-mclose class="on">Close</button></div>`); return }
 off(); if (isDesign(p)) { reviewDesign(p, r, g); return } const fb = r.fb || {}, se = g.report.session || {}, D = x => x ? new Date(x).toLocaleString() : "—";
 openReport(g.report, { review: true, title: r.student, sub: `${p.title} · ${p.code}`, close: "Back to results", onClose: () => resultsM(p),
  head: `${g.problems.length ? `<div class="errs">${g.problems.map(esc).join("<br>")}</div>` : ""}<p class="note">Replayed and marked on this computer. Started ${esc(D(se.start))}, ended ${esc(D(se.end))}, as recorded by the student's computer${g.resumes ? `; LoopLab was reopened ${g.resumes} time${g.resumes > 1 ? "s" : ""}` : ""}.</p>
<div class="rp-fb"><label class="blk">Your feedback<textarea id="fbT" maxlength="2000" placeholder="Discussion notes, questions to ask, comments for the student">${esc(fb.text || "")}</textarea></label><div class="r"><label>Your mark <input id="fbM" type="number" min="0" max="100" step="1" value="${fb.mark ?? ""}" placeholder="—"> / 100</label><span class="mu">Optional.${g.score === null ? "" : ` The measured score (${g.score}) is kept beside it.`}</span></div><div class="r"><label>Open the student's plant as it was at minute <input id="fbN" type="number" min="0" step="0.5" value="${g.minutes}"></label><button id="fbO">Open in the sandbox</button></div></div>`,
  buttons: [{ l: "Save feedback", on: true, f: () => { const m = $("fbM").value.trim(), v = m === "" ? null : +m; if (v !== null && !(v >= 0 && v <= 100)) { toast("The mark must be between 0 and 100", "w"); return } r.fb = { text: $("fbT").value.trim(), mark: v, at: new Date().toISOString() }; if (store.saveResult(p.id, r) === false) toast("Could not save: storage is full or blocked", "w"); else toast("Feedback saved") } }, { l: "Print or save as PDF", f: () => window.print() }] });
 $("fbO").onclick = () => openAt(p, r, +$("fbN").value)
}
/** Review of a design: LoopLab's verdicts are a proposal, the instructor's are final and the mark follows them. */
function reviewDesign(p, r, g) {
 const fb = r.fb || {}, over = { ...(fb.over || {}) }, se = g.report.session || {}, D = x => x ? new Date(x).toLocaleString() : "—", now = () => settled(g.lines, over, p.marks);
 const sum = () => { const s = now(); return `<b>${s.met} of ${s.of}</b> achieved${s.score === null ? "" : ` · <b>${s.score}</b> / 100`}${s.open ? ` · ${s.open} still to decide` : ""}` };
 openReport(g.report, { review: true, why: true, title: r.student, sub: `${p.title} · ${p.code}`, close: "Back to results", onClose: () => resultsM(p),
  head: `${g.problems.length ? `<div class="errs">${g.problems.map(esc).join("<br>")}</div>` : ""}<p class="note">The design was tested on this computer. Started ${esc(D(se.start))}, handed in ${esc(D(se.end))}, as recorded by the student's computer.</p>${g.notes.map(x => `<p class="note w">${esc(x)}.</p>`).join("")}
<div class="rp-fb"><h3>The student's explanation</h3><p class="pre">${g.text ? esc(g.text) : `<span class="mu">None given.</span>`}</p>
<h3>Your verdict</h3><table class="rp-t vd"><tbody>${g.lines.map((l, i) => `<tr><td>${esc(l.l)}<small>${esc(l.why)}</small></td><td><select data-vd="${i}" aria-label="Verdict">${["met", "near", "fail", "none"].map(k => `<option value="${k}"${(over[i] || l.status) === k ? " selected" : ""}>${k === "none" ? "Cannot be judged" : STATUS[k]}${k === l.status ? " (LoopLab)" : ""}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table><p id="vdS">${sum()}</p>
<label class="blk">Your feedback<textarea id="fbT" maxlength="2000" placeholder="Discussion notes, questions to ask, comments for the student">${esc(fb.text || "")}</textarea></label><div class="r"><label>Your mark <input id="fbM" type="number" min="0" max="100" step="1" value="${fb.mark ?? ""}" placeholder="—"> / 100</label><span class="mu">Optional. It stands beside the verdicts.</span></div></div>`,
  buttons: [{ l: "Save review", on: true, f: () => { const m = $("fbM").value.trim(), v = m === "" ? null : +m; if (v !== null && !(v >= 0 && v <= 100)) { toast("The mark must be between 0 and 100", "w"); return } const s = now(); r.fb = { text: $("fbT").value.trim(), mark: v, over, at: new Date().toISOString() }; r.fin = { met: s.met, of: s.of, score: s.score }; if (store.saveResult(p.id, r) === false) toast("Could not save: storage is full or blocked", "w"); else toast("Review saved") } }, { l: "Open the design", f: () => openDesign(p, r) }, { l: "Print or save as PDF", f: () => window.print() }] });
 $("page").querySelector(".vd").addEventListener("change", e => { const i = e.target.dataset.vd; if (e.target.value === g.lines[i].status) delete over[i]; else over[i] = e.target.value; $("vdS").innerHTML = sum() })
}
/** The student's design as a project of the instructor's, with the events of the test. */
function openDesign(p, r) { const f = sanitize(JSON.parse(ser(plantWith(p, r.design).fs))).f; f.name = `${r.student}: ${p.title}`.slice(0, 60); f.events = cleanRules(p.rules); $("page").classList.remove("on"); openSheet(f, "build", null); ui.mod = true; poke(); toast(`Design of ${r.student}. The test events are under Events; changes here do not affect the result`) }
/** The replayed plant at a chosen minute, as a project of the instructor's: to look at it, run on from there or try alternatives. */
function openAt(p, r, m) {
 if (!(m >= 0)) { toast("Enter a minute of process time", "w"); return } const { fs } = replay(p, r.log, Math.min(r.endN, Math.round(m * 600)), compile), f = sanitize(JSON.parse(ser(fs))).f;
 for (const L of ["units", "streams"]) f[L].forEach(o => { const q = fs[L].find(x => x.id === o.id); if (q) { o.s = JSON.parse(JSON.stringify(q.s)); if (q.fault) o.fault = q.fault } }); f.name = `${r.student}: ${p.title}`.slice(0, 60); f.t = fs.t; f.ev = [];
 $("page").classList.remove("on"); openSheet(f, "sim", null); ui.mod = true; poke(); toast(`Plant of ${r.student} at ${mmss(Math.round(fs.t))}. Changes here do not affect the result`)
}
function reviewM(p, r) {
 const st = r.stats, T = t => t === null || t === undefined ? "—" : mmss(t);
 const tags = Object.keys(r.traj[0] || {}).filter(k => k !== "t");
 modal(`<h3>${esc(r.student)} · ${esc(p.title)}</h3><div class="db-score"><b>${r.score}</b><span>/ 100 · ${r.minutes} min · replayed and re-marked</span></div>
${r.problems.length ? `<div class="errs">${r.problems.map(esc).join("<br>")}</div>` : ""}${r.resumes ? `<p class="note">LoopLab was closed and the exam resumed ${r.resumes} time${r.resumes > 1 ? "s" : ""} during this attempt. Resuming continues the same run, so the marking is unaffected.</p>` : ""}
<table class="db-t">${r.lines.map(l => `<tr><td>${esc(l.l)}</td><td class="w">${esc(l.why)}</td><td class="n">${(l.v).toFixed(1)} / ${l.w}</td></tr>`).join("")}</table>
<div class="sub">Faults</div><table class="db-t">${r.faults.map(f => `<tr><td>${esc(f.tag)}: ${esc(FAULTS[f.k].l)}</td><td class="w">from ${T(f.t)}</td><td class="n">${f.diagT === null ? "not found" : "found " + T(f.diagT)}</td></tr>`).join("") || "<tr><td>None</td></tr>"}</table>
<div class="sub">Operator</div><table class="db-t"><tr><td>Changes made</td><td class="n">${st.actions}</td></tr><tr><td>Mode changes · SP changes · manual OP moves</td><td class="n">${st.modeChanges} · ${st.spChanges} · ${st.opMoves}</td></tr><tr><td>Fault reports (wrong)</td><td class="n">${st.diagnoses} (${st.wrongDiagnoses})</td></tr><tr><td>Time with alarms active · most at once</td><td class="n">${mmss(st.alarmTime)} · ${st.alarmMax}</td></tr></table>
<div class="sub">Trends</div><div class="spk">${tags.map(t => spark(r.traj, t, p)).join("")}</div>
<div class="sub">Timeline</div><table class="db-t">${r.events.map(e => `<tr><td>${esc(e.l)}</td><td class="n">${T(e.t)}</td></tr>`).join("")}</table>
<div class="btns"><button data-rback="${p.id}">Back</button><button data-mclose class="on">Close</button></div>`);
 wide()
}
/** Small trend chart: measurement (or PV with dashed SP) over the run; hold bands shaded. */
function spark(tr, tag, p) {
 const W = 380, H = 70, pid = Array.isArray(tr[0][tag]), v = r => pid ? r[tag][0] : r[tag], sp = r => r[tag][1];
 const all = tr.flatMap(r => pid ? [r[tag][0], r[tag][1]] : [r[tag]]).filter(Number.isFinite), bands = p.objectives.filter(o => o.type === "hold" && o.tag === tag);
 bands.forEach(o => all.push(o.lo, o.hi));
 let lo = Math.min(...all), hi = Math.max(...all); if (hi - lo < 1e-6) { hi += 1; lo -= 1 }
 const T1 = tr[tr.length - 1].t || 1, X = t => t / T1 * W, Y = y => H - 4 - (y - lo) / (hi - lo) * (H - 8);
 const path = f => tr.map((r, i) => `${i ? "L" : "M"}${X(r.t).toFixed(1)},${Y(f(r)).toFixed(1)}`).join("");
 return `<div class="sk"><div class="mu">${esc(tag)}<span>${+lo.toFixed(2)} – ${+hi.toFixed(2)}</span></div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bands.map(o => `<rect class="band" x="0" width="${W}" y="${Y(o.hi)}" height="${Y(o.lo) - Y(o.hi)}"/>`).join("")}${pid ? `<path class="sp" d="${path(sp)}"/>` : ""}<path class="pv" d="${path(v)}"/></svg></div>`
}
/** Grade results for an exam chosen from a list (Exams › Grade results). */
export function gradeM() { const L = store.exams(); if (!L.length) { modal(`<h3>Grade results</h3><p class="msg">There are no exams on this computer. Results can only be graded on the computer where the exam was created.</p><div class="btns"><button data-mclose>Close</button><button class="on" data-ex="new">Create assignment…</button></div>`); return } if (L.length === 1) { resultsM(L[0]); return } examsM() }
