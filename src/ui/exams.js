/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Exams in the app: instructor builder, exam files, the student's timed run, result files,
   and the instructor's grading and review. Engine side: src/exams/. */
import { faultsFor, FAULTS } from "../engine.js";
import { OPERATING } from "../core/types.js";
import { esc } from "./symbols.js";
import { ui, $, settings } from "./state.js";
import { saveTextAs, openText } from "./files.js";
import { poke } from "./registry.js";
import { mark } from "./inspector.js";
import { openSheet, modal, toast, goHome } from "./sheets.js";
import { toggleRun } from "./toolbar.js";
import { sample } from "./sim.js";
import { SCN } from "../scenarios/examples.js";
import { BASE_IDS, baseSheet } from "../scenarios/bases.js";
import { finalize, validateExam, newId, OBJECTIVES, eventLabel, objectiveLabel } from "../exams/package.js";
import { startExam, recordUI, advance, diagnoseExam, resumeExam, DT } from "../exams/runner.js";
import { compile } from "../engine.js";
import { scoreRun, gradeResult } from "../exams/grader.js";
import { encodeExam, makeResult, encodeResult, decodeResult, createExamStore, joinExam, normCode } from "../exams/transport-file.js";
import { mmss } from "../assessment/task.js";

const store = createExamStore(globalThis.localStorage);
const baseName = id => (SCN.find(s => s.id === id) || {}).title || baseSheet(id).name;
const wide = () => $("mbx").classList.add("wide");
const FL = { F: "Flow", P: "Pressure", T: "Temperature", q: "Duty", heater: "Heater", open: "Opening", on: "Running", spd: "Speed", sp: "Set point", op: "Output", mode: "Mode", byp: "Bypass", R: "Ratio" }, BOOLF = ["on", "byp"];
const num = v => v === "" || v === null || v === undefined ? NaN : +v;

/* ---------- files ---------- */
const EXAM_T = [{ description: "LoopLab exam", accept: { "application/json": [".looplab-exam", ".json"] } }];
const RES_T = [{ description: "LoopLab exam result", accept: { "application/json": [".looplab-result", ".json"] } }];
const slug = s => String(s).trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").slice(0, 40) || "exam";
/** Saves an exam file; the message appears only once the file is written (or the download has started). */
async function saveExamFile(p) {
 const r = await saveTextAs(`${slug(p.title)}-${p.code}.looplab-exam.json`, encodeExam(p), EXAM_T, "looplab-exams");
 if (r.ok) toast(r.download ? `Download started: ${r.name}` : `Exam file saved: ${r.name}`); else if (!r.cancelled) toast(`Could not save the exam file: ${r.error}`, "w")
}

/* ---------- exam manager (instructor) ---------- */
export const examCount = () => store.exams().length;
export function examsM() {
 const L = store.exams();
 modal(`<h3>Exams on this computer</h3><p class="msg">Exams you created here, with the results you have graded. Students need the exam file and its code.</p>
${L.length ? `<table class="exT">${L.map(p => `<tr><td><b>${esc(p.title)}</b><span class="mu"> · ${esc(baseName(p.base))} · ${Math.round(p.limit / 60)} min</span></td><td class="code">${esc(p.code)}</td><td class="n">${store.results(p.id).length} results</td><td class="b"><button data-ex="file" data-id="${p.id}">Save exam file</button><button data-ex="res" data-id="${p.id}">Results</button><button data-ex="edit" data-id="${p.id}">Copy &amp; edit</button><button data-ex="del" data-id="${p.id}" class="bad">Delete</button></td></tr>`).join("")}</table>` : `<p class="mu">No exams yet.</p>`}
<div class="btns"><button data-mclose>Close</button><button class="on" data-ex="new">Create exam…</button></div>`); wide()
}
document.addEventListener("click", e => {
 const b = e.target.closest("[data-ex]"); if (!b || !(b.closest("#home") || b.closest("#mbx") || b.closest("#page"))) return;
 const a = b.dataset.ex, p = b.dataset.id && store.exams().find(x => x.id === b.dataset.id);
 if (a === "take" || a === "join") joinM();
 else if (a === "new") builder(null);
 else if (a === "manage") examsM();
 else if (a === "file" && p) saveExamFile(p);
 else if (a === "res" && p) resultsM(p);
 else if (a === "edit" && p) builder(p);
 else if (a === "del" && p) modal(`<h3>Delete exam?</h3><p class="msg">“${esc(p.title)}” and its ${store.results(p.id).length} graded results will be removed from this computer. Exam files you already gave out still work for students, but you could no longer grade them here.</p><div class="btns"><button data-mclose>Cancel</button><button class="bad" data-exdel="${p.id}">Delete</button></div>`)
});

/* ---------- builder ---------- */
let dr = null;
const blankEv = () => ({ t: 60, kind: "fault", tag: "", k: "" });
export function builder(from) {
 dr = from ? JSON.parse(JSON.stringify(from)) : { title: "", brief: "", base: "level", seed: 1, limit: 900, showScore: false, events: [], objectives: [{ type: "safety", w: 1 }] };
 if (from) { dr.title = from.title + " (copy)"; delete dr.id; delete dr.code }
 renderBuilder()
}
function renderBuilder(errs) {
 const fs = baseSheet(dr.base), U = f => fs.units.filter(f).sort((a, b) => a.tag.localeCompare(b.tag));
 const opt = (L, v) => `<option value="">Choose…</option>` + L.map(([k, l]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}>${esc(l)}</option>`).join("");
 const fu = U(u => faultsFor(u.type).length), su = U(u => OPERATING[u.type]), tx = U(u => u.type === "tx"), pid = U(u => u.type === "pid");
 const ev = dr.events.map((e, i) => {
  const u = fs.units.find(x => x.tag === e.tag), units = e.kind === "fault" ? fu : su;
  let what = "";
  if (e.kind === "fault") what = `<select data-e="${i}|k">${opt(u ? faultsFor(u.type).map(f => [f.k, f.l]) : [], e.k)}</select>`;
  else { const F = u ? OPERATING[u.type] : []; what = `<select data-e="${i}|field">${opt(F.map(f => [f, FL[f] || f]), e.field)}</select>` + (BOOLF.includes(e.field) ? `<select data-e="${i}|value"><option value="true"${e.value === true ? " selected" : ""}>On</option><option value="false"${e.value === false ? " selected" : ""}>Off</option></select>` : e.field === "mode" ? `<select data-e="${i}|value">${opt(["MAN", "AUTO", "CAS"].map(m => [m, m]), e.value)}</select>` : `<input data-e="${i}|value" type="number" step="any" value="${e.value ?? ""}" placeholder="value">`) }
  return `<tr><td><input data-e="${i}|t" type="number" min="0" step="0.5" value="${e.t / 60}"></td><td><select data-e="${i}|kind"><option value="fault"${e.kind === "fault" ? " selected" : ""}>Fault</option><option value="set"${e.kind === "set" ? " selected" : ""}>Disturbance</option></select></td><td><select data-e="${i}|tag">${opt(units.map(x => [x.tag, x.tag]), e.tag)}</select></td><td class="wh">${what}</td><td><button data-bx="delE" data-i="${i}" title="Remove">✕</button></td></tr>`
 }).join("");
 const ob = dr.objectives.map((o, i) => {
  const tags = o.type === "hold" ? tx : o.type === "auto" || o.type === "iae" ? pid : null;
  const extra = o.type === "hold" ? `<input data-o="${i}|lo" type="number" step="any" value="${o.lo ?? ""}" placeholder="low"><input data-o="${i}|hi" type="number" step="any" value="${o.hi ?? ""}" placeholder="high">` : o.type === "iae" ? `<input data-o="${i}|ref" type="number" step="any" value="${o.ref ?? ""}" placeholder="limit">` : "";
  const from = o.type === "hold" || o.type === "auto" ? `<input data-o="${i}|from" type="number" min="0" step="0.5" value="${(o.from || 0) / 60}" title="from minute">` : "";
  return `<tr><td><select data-o="${i}|type">${Object.entries(OBJECTIVES).map(([k, l]) => `<option value="${k}"${k === o.type ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></td><td>${tags ? `<select data-o="${i}|tag">${opt(tags.map(x => [x.tag, x.tag]), o.tag)}</select>` : ""}</td><td class="wh">${extra}</td><td>${from}</td><td><input data-o="${i}|w" type="number" min="0.5" step="0.5" value="${o.w}"></td><td><button data-bx="delO" data-i="${i}" title="Remove">✕</button></td></tr>`
 }).join("");
 modal(`<h3>${dr.id ? "Edit exam" : "Create an exam"}</h3>
<div class="bgrid"><label>Title<input data-x="title" value="${esc(dr.title)}" maxlength="80"></label>
<label>Process<select data-x="base">${BASE_IDS.map(b => `<option value="${b}"${b === dr.base ? " selected" : ""}>${esc(baseName(b))}</option>`).join("")}</select></label>
<label>Duration (min)<input data-x="limit" type="number" min="1" max="120" value="${dr.limit / 60}"></label>
<label>Seed<input data-x="seed" type="number" step="1" value="${dr.seed}"></label></div>
<label class="blk">Brief for the student<textarea data-x="brief" rows="2" maxlength="600">${esc(dr.brief)}</textarea></label>
<label class="chk"><input type="checkbox" data-x="showScore"${dr.showScore ? " checked" : ""}> Show the student their score when they finish</label>
<div class="sub">Events (hidden from the student)</div>
<table class="bt"><tr><th>Minute</th><th>Type</th><th>Unit</th><th>What</th><th></th></tr>${ev || `<tr><td colspan="5" class="mu">No events. The process runs undisturbed.</td></tr>`}</table>
<div><button data-bx="addE">+ Event</button></div>
<div class="sub">Objectives (shown to the student, weighted)</div>
<table class="bt"><tr><th>Objective</th><th>Tag</th><th>Limits</th><th>From min</th><th>Weight</th><th></th></tr>${ob}</table>
<div><button data-bx="addO">+ Objective</button></div>
${errs && errs.length ? `<div class="errs">${errs.map(m => `<div>${esc(m)}</div>`).join("")}</div>` : ""}
<div class="btns"><button data-mclose>Cancel</button><button data-bx="save" class="on">Save exam</button></div>`);
 wide()
}
$("mbx").addEventListener("change", e => {
 if (!dr || !$("mbx").classList.contains("wide") || !document.querySelector("[data-bx]")) return;
 const el = e.target, v = el.type === "checkbox" ? el.checked : el.value;
 if (el.dataset.x) { const k = el.dataset.x; dr[k] = k === "limit" ? Math.round(num(v) * 60) : k === "seed" ? Math.round(num(v)) : v; if (k === "base") { dr.events = []; dr.objectives = dr.objectives.filter(o => !o.tag) } if (k === "base") renderBuilder() }
 else if (el.dataset.e) { const [i, k] = el.dataset.e.split("|"), x = dr.events[+i];
  if (k === "t") x.t = Math.round(num(v) * 60); else if (k === "value") x.value = x.field === "mode" ? v : BOOLF.includes(x.field) ? v === "true" : num(v); else x[k] = v;
  if (k === "kind") { dr.events[+i] = { t: x.t, kind: v, tag: "" }; renderBuilder() } else if (k === "tag") { delete x.k; delete x.field; delete x.value; renderBuilder() } else if (k === "field") { x.value = v === "mode" ? "MAN" : BOOLF.includes(v) ? true : undefined; renderBuilder() } }
 else if (el.dataset.o) { const [i, k] = el.dataset.o.split("|"), o = dr.objectives[+i];
  if (k === "type") { dr.objectives[+i] = { type: v, w: o.w }; renderBuilder() } else if (k === "tag") o.tag = v; else if (k === "from") o.from = Math.round(num(v) * 60); else o[k] = num(v) }
});
$("mbx").addEventListener("click", e => {
 const b = e.target.closest("[data-bx],[data-exdel]"); if (!b) return;
 if (b.dataset.exdel) { if (store.removeExam(b.dataset.exdel) === false) { toast("Could not delete: storage is blocked", "w"); return } examsM(); toast("Exam deleted"); poke(); return }
 const a = b.dataset.bx, i = +b.dataset.i;
 if (a === "addE") { dr.events.push(blankEv()); renderBuilder() }
 else if (a === "delE") { dr.events.splice(i, 1); renderBuilder() }
 else if (a === "addO") { dr.objectives.push({ type: "hold", w: 1 }); renderBuilder() }
 else if (a === "delO") { dr.objectives.splice(i, 1); renderBuilder() }
 else if (a === "save") {
  const p = finalize({ ...dr, id: dr.id || newId(), title: String(dr.title).trim(), events: dr.events.map(x => { const y = { ...x }; if (y.kind === "fault") { delete y.field; delete y.value } else delete y.k; return y }) });
  const errs = validateExam(p); if (errs.length) { renderBuilder(errs); return }
  if (!store.saveExam(p)) { renderBuilder(["Could not save on this computer (storage blocked or full)"]); return }
  dr = null; poke();
  modal(`<h3>Exam saved</h3><p>${esc(p.title)}</p><div class="codeB">${esc(p.code)}</div><p class="msg">Give each student the exam file and this code. When they join, LoopLab checks that the file matches the code, so an edited or wrong file is refused. This is a consistency check, not encryption: the file is only scrambled, and someone with the LoopLab source could read it.</p><div class="btns"><button data-mclose>Close</button><button data-ex="manage">All exams</button><button class="on" data-exf="${p.id}">Save exam file…</button></div>`)
 }
});
$("mbx").addEventListener("click", e => { const b = e.target.closest("[data-exf]"); if (!b) return; const p = store.exams().find(x => x.id === b.dataset.exf); if (p) saveExamFile(p) });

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
 pend = pkg; const p = pend;
 modal(`<h3>${esc(p.title)}</h3>${steps(3)}<div class="okline">✓ The exam file matches code ${esc(p.code)}.</div>
<p>${esc(baseName(p.base))} · ${Math.round(p.limit / 60)} min of process time</p>${p.brief ? `<p>${esc(p.brief)}</p>` : ""}
<div class="sub">You will be marked on</div><ul class="obl">${p.objectives.map(o => `<li>${esc(studentObj(o))}</li>`).join("")}</ul>
<p class="msg">Faults and disturbances may be added during the run. Report faults with Diagnose. When time is up, save your result file and give it to your instructor.</p>
<label class="blk">Your name<input id="exName" maxlength="60" autocomplete="name" value="${esc(settings.get("studentName"))}"></label>
<div class="btns"><button data-mclose>Cancel</button><button class="on" data-exgo${settings.get("studentName") ? "" : " disabled"}>Start exam</button></div>`)
}
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-jn1]")) { const v = $("exCode").value, c = normCode(v); joinCode = v.trim(); if (!c) { joinM(v.trim() ? "That is not an exam code. Codes look like LOOP-7KQ2-M9X (letters and digits; no I, L, O or U)." : "Enter the exam code."); return } joinCode = c; joinFileM() }
 if (e.target.closest("[data-jnback]")) joinM();
 if (e.target.closest("[data-jn2]")) joinPick()
});
$("mbx").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "exCode") { e.preventDefault(); const b = document.querySelector("[data-jn1]"); if (b) b.click() } });
const studentObj = o => o.type === "diag" ? "Find and report every fault (Diagnose)" : objectiveLabel(o);
$("mbx").addEventListener("input", e => { if (e.target.id === "exName") { const g = document.querySelector("[data-exgo]"); if (g) g.disabled = !e.target.value.trim() } });
$("mbx").addEventListener("click", e => {
 if (!e.target.closest("[data-exgo]") || !pend) return;
 const student = $("exName").value.trim(); if (!student) return;
 const pkg0 = pend, { fs, ex } = startExam(pend); ex.student = student; pend = null; enterExam(fs, ex, pkg0.title)
});
function enterExam(fs, ex, title) {
 $("modal").classList.remove("on"); openSheet(fs, "sim", null);
 ui.exam = ex; ui.file = { kind: "exam", name: title }; document.documentElement.classList.add("tasking"); ui.hist = []; renderExamPanel(true); poke();
 if (location.hash !== "#exam") history.replaceState(null, "", "#exam");
 lastPersist = -1e9; persist(true)
}

/* ---------- interrupted exams ----------
   While an exam runs, its file, the student's action log and the step reached are kept in this browser's
   storage (every 5 s of process time and after every report). If LoopLab closes or crashes, the next start
   offers to resume: the run is rebuilt by replaying the log, so it continues exactly where it stopped and
   the instructor's replay grading is unaffected. Process time does not run while LoopLab is closed. Each
   interruption is written into the result file, so the instructor can see it. This is a convenience, not a
   security measure: a student who controls the computer can always abandon an attempt and start over. */
const SKEY = "looplab.exam.session.v1"; let lastPersist = -1e9;
function persist(force) {
 const ex = ui.exam; if (!ex) return; if (!force && ex.n - lastPersist < 50) return; lastPersist = ex.n;
 try { localStorage.setItem(SKEY, JSON.stringify({ v: 1, file: encodeExam(ex.pkg), code: ex.pkg.code, title: ex.pkg.title, student: ex.student, n: ex.n, log: ex.log, finished: !!ex.finished, saved: !!ex.saved, resumes: ex.resumes || [], at: new Date().toISOString() })) } catch (_) { }
}
function clearSession() { try { localStorage.removeItem(SKEY) } catch (_) { } }
function readSession() { try { const o = JSON.parse(localStorage.getItem(SKEY)); return o && o.v === 1 && typeof o.file === "string" && Array.isArray(o.log) && Number.isInteger(o.n) && o.n >= 0 ? o : null } catch (_) { return null } }
window.addEventListener("pagehide", () => persist(true));
/** Called once at start-up. Returns true if it opened the resume dialog. */
export function offerResume() {
 const s = readSession(); if (!s || ui.exam) return false;
 if (s.saved) { clearSession(); return false }
 const r = joinExam(s.file, s.code);
 if (r.error) { modal(`<h3>Interrupted exam cannot be resumed</h3><p class="msg">The saved copy of “${esc(s.title || "exam")}” is damaged (${esc(r.error)}). Start it again from the exam file your instructor gave you.</p><div class="btns"><button class="on" data-xsdrop>Remove it</button></div>`); return true }
 const p = r.pkg, done = s.finished || s.n * DT >= p.limit - 1e-9;
 modal(done ? `<h3>Exam result not saved</h3><p>${esc(p.title)} · ${esc(s.student)}</p><p class="msg">This exam had finished, but its result file was never saved. Open it again to save the result for your instructor.</p><div class="btns"><button data-xsdis>Discard</button><button class="on" data-xsres>Open and save result</button></div>`
  : `<h3>Exam interrupted</h3><p>${esc(p.title)} · ${esc(s.student)}</p><p class="msg">LoopLab closed during this exam, at ${mmss(s.n * DT)} of ${mmss(p.limit)} process time. Resume continues exactly where it stopped (process time does not run while LoopLab is closed). The interruption is noted in your result.</p><div class="btns"><button data-xsdis>Discard attempt</button><button class="on" data-xsres>Resume exam</button></div>`);
 return true
}
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-xsdrop]")) { clearSession(); $("modal").classList.remove("on"); return }
 if (e.target.closest("[data-xsdis]")) { modal(`<h3>Discard this exam attempt?</h3><p class="msg">Your progress and actions are deleted from this computer. You would have to start again from the exam file, and your instructor gets no result for this attempt.</p><div class="btns"><button data-xsback>Back</button><button class="bad" data-xsdrop>Discard</button></div>`); return }
 if (e.target.closest("[data-xsback]")) { offerResume(); return }
 if (!e.target.closest("[data-xsres]")) return;
 const s = readSession(), r = s && joinExam(s.file, s.code); if (!s || r.error) { offerResume(); return }
 let run; try { run = resumeExam(r.pkg, s.log, s.n, compile) } catch (err) { modal(`<h3>Could not resume</h3><p class="msg">${esc(err.message || err)}</p><div class="btns"><button data-mclose>Close</button><button class="bad" data-xsdrop>Remove it</button></div>`); return }
 const { fs, ex } = run; ex.student = s.student; ex.finished = !!s.finished; ex.resumes = [...(s.resumes || []), { n: s.n, at: new Date().toISOString() }];
 enterExam(fs, ex, r.pkg.title); if (ex.done || ex.finished) finish(); else toast(`Exam resumed at ${mmss(ex.n * DT)}`)
});

/** Replaces the plain stepping while an exam runs. */
export function examSteps(n) {
 const ex = ui.exam; if (ex.done || ex.finished) return;
 recordUI(ui.fs, ex);
 for (let i = 0; i < n && !ex.done; i++) { advance(ui.fs, ui.cmp, ex, l => mark(l)); if (ui.fs.t - ui.lastSample >= 0.499) { sample(); ui.lastSample = ui.fs.t } }
 persist(false); if (ex.done) finish()
}
export function examFrame() { if (ui.exam) renderExamPanel(false) }
let sig = "";
function renderExamPanel(force) {
 const el = $("taskP"), ex = ui.exam; if (!ex) return; const p = ex.pkg, left = Math.max(0, p.limit - ex.n * DT);
 const c = el.querySelector(".tk-c"); if (c) c.textContent = mmss(left);
 const s = [ex.diags.length, ex.faults.filter(f => f.repairAt !== null && f.repaired === null).length, ex.done, ex.finished].join();
 if (!force && s === sig) return; sig = s;
 const rep = ex.faults.filter(f => f.repairAt !== null && f.repaired === null);
 el.innerHTML = `<div class="tk"><div class="tk-k"><span>Exam · ${esc(p.code)}</span><span class="tk-c">${mmss(left)}</span></div><div class="tk-t">${esc(p.title)}</div>${p.brief ? `<p class="tk-b">${esc(p.brief)}</p>` : ""}
<ol class="tk-s">${p.objectives.map(o => `<li>${esc(studentObj(o))}</li>`).join("")}</ol>
${rep.length ? `<div class="tk-st">Repair crew on the way</div>` : ex.diags.length ? `<div class="tk-st">${ex.diags.length} diagnosis report${ex.diags.length > 1 ? "s" : ""} sent</div>` : ""}
<div class="btns">${ex.done || ex.finished ? `<button class="on" data-xk="result">Save result</button>` : `<button class="on" data-xk="diag">Diagnose</button><button data-xk="finish">Finish early</button>`}</div></div>`
}
$("taskP").addEventListener("click", e => {
 const b = e.target.closest("[data-xk]"); if (!b || !ui.exam) return; const a = b.dataset.xk;
 if (a === "diag") diagM();
 else if (a === "finish") modal(`<h3>Finish the exam now?</h3><p class="msg">You cannot continue afterwards. Objectives that run to the end of the exam are marked on the time you ran.</p><div class="btns"><button data-mclose>Keep going</button><button class="on" data-xfin>Finish</button></div>`);
 else if (a === "result") finish()
});
function diagM() {
 const units = ui.fs.units.filter(u => faultsFor(u.type).length).sort((a, b) => a.tag.localeCompare(b.tag));
 modal(`<h3>Report a fault</h3>
<div class="row"><label>Faulty equipment</label><select id="dgU"><option value="">Choose…</option>${units.map(u => `<option value="${esc(u.tag)}">${esc(u.tag)}</option>`).join("")}</select></div>
<div class="row"><label>What is wrong</label><select id="dgK" disabled><option value="">—</option></select></div>
<p class="msg">If the report is right, a repair crew fixes it ${60} s later. Wrong reports cost marks.</p>
<div class="btns"><button data-mclose>Cancel</button><button data-xgo class="on">Report</button></div>`)
}
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-xfin]") && ui.exam) { ui.exam.finished = true; $("modal").classList.remove("on"); finish(); return }
 if (!e.target.closest("[data-xgo]") || !ui.exam) return;
 const d = { tag: $("dgU").value, k: $("dgK").value }; if (!d.tag || !d.k) { toast("Choose the equipment and the fault", "w"); return }
 recordUI(ui.fs, ui.exam); const r = diagnoseExam(ui.fs, ui.exam, d, l => mark(l));
 $("modal").classList.remove("on"); renderExamPanel(true); persist(true);
 toast(r.correct ? "Report accepted · repair crew on the way" : "Report not confirmed", r.correct ? "" : "w")
});
function finish() {
 const ex = ui.exam; if (!ex) return; if (ui.running) toggleRun(); renderExamPanel(true);
 persist(true); const s = scoreRun(ex), p = ex.pkg, res = makeResult(p, ex, ex.student, s.score, new Date().toISOString());
 modal(`<h3>${ex.done ? "Time up" : "Exam finished"}</h3><p>${esc(p.title)} · ${esc(p.code)} · ${esc(ex.student)}</p>
${p.showScore ? `<div class="db-score"><b>${s.score}</b><span>/ 100</span></div><table class="db-t">${s.lines.map(l => `<tr><td>${esc(l.l)}</td><td class="w">${esc(l.why)}</td></tr>`).join("")}</table>` : ""}
<p class="msg">Save your result file and give it to your instructor. Your instructor's copy re-runs your actions to mark it.</p>
<div class="btns"><button data-xhome>Home</button><button class="on" data-xsave>Save result file</button></div>`);
 $("mbx").dataset.res = encodeResult(res);
 $("mbx").dataset.resName = `${slug(p.title)}-${slug(ex.student)}.looplab-result.json`
}
$("mbx").addEventListener("click", e => {
 if (e.target.closest("[data-xsave]")) { const name = $("mbx").dataset.resName, text = $("mbx").dataset.res;
  saveTextAs(name, text, RES_T, "looplab-exams").then(r => { if (r.ok) { if (ui.exam) { ui.exam.saved = true; persist(true) } toast(r.download ? `Download started: ${r.name}` : `Result file saved: ${r.name}`) } else if (!r.cancelled) toast(`Could not save the result file: ${r.error}`, "w") }) }
 if (e.target.closest("[data-xhome]")) { $("modal").classList.remove("on"); ui.exam = null; clearSession(); goHome() }
});
/** Leaving a running exam loses it: ask first. Leaving a finished exam whose result was not saved: ask too. */
export function leaveExam(next) {
 const ex = ui.exam; if (!ex) { next(); return }
 if (!ex.done && !ex.finished) { modal(`<h3>Leave the exam?</h3><p class="msg">The exam stops and no result file is made. You would have to start it again from the exam file.</p><div class="btns"><button data-mclose>Stay</button><button class="bad" data-xhome>Leave</button></div>`); return }
 if (!ex.saved) { modal(`<h3>Result not saved</h3><p class="msg">You have not saved your result file yet. Your instructor needs it to mark the exam.</p><div class="btns"><button data-xhome>Leave without saving</button><button class="on" data-xres>Save result file…</button></div>`); return }
 next()
}
$("mbx").addEventListener("click", e => { if (e.target.closest("[data-xres]")) finish() });

/* ---------- instructor: grade and review ---------- */
function resultsM(p, note) {
 const R = store.results(p.id).slice().sort((a, b) => b.score - a.score);
 modal(`<h3>Results · ${esc(p.title)}</h3><div class="codeB sm">${esc(p.code)}</div>
<div class="sub">Exam (instructor view)</div><p>${esc(baseName(p.base))} · ${Math.round(p.limit / 60)} min · seed ${p.seed}</p>
<table class="db-t">${p.events.map(e => `<tr><td>${esc(eventLabel(e))}</td><td class="n">${mmss(e.t)}</td></tr>`).join("") || "<tr><td>No events</td></tr>"}</table>
<div class="sub">Students</div>${note ? `<div class="errs">${note}</div>` : ""}
${R.length ? `<table class="db-t rs">${R.map(r => `<tr data-rk="${esc(r.key)}"><td><b>${esc(r.student)}</b>${r.problems.length ? ` <span class="warnT" title="${esc(r.problems.join("; "))}">⚠</span>` : ""}</td><td class="w">${r.minutes} min${r.finished ? "" : " (stopped early)"}</td><td class="n"><b>${r.score}</b></td><td class="n"><button data-rv="${esc(r.key)}">Review</button></td></tr>`).join("")}</table>` : `<p class="mu">No results yet.</p>`}
<div class="btns"><button data-mclose>Close</button><button class="on" data-radd="${p.id}">Add result files…</button></div>`);
 wide()
}
$("mbx").addEventListener("click", e => {
 const add = e.target.closest("[data-radd]"), rv = e.target.closest("[data-rv]"), bk = e.target.closest("[data-rback]");
 if (add) { const p = store.exams().find(x => x.id === add.dataset.radd); openText(RES_T, true, "looplab-exams").then(files => { if (!files || !files.length) return;
  const msgs = []; let n = 0;
  for (const f of files) { const d = decodeResult(f.text); if (d.error) { msgs.push(`${esc(f.name)}: ${esc(d.error)}`); continue }
   const g = gradeResult(p, d.res); if (!g.ok) { msgs.push(`${esc(f.name)}: ${esc(g.problems.join("; "))}`); continue }
   const { fs, ...keep } = g; store.saveResult(p.id, { ...keep, log: d.res.log, endN: d.res.endN }); n++ }
  resultsM(p, (n ? `${n} graded.` : "") + (msgs.length ? `<br>${msgs.join("<br>")}` : ""))
 }) }
 if (rv) { const p = currentExam(rv); const r = p && store.results(p.id).find(x => x.key === rv.dataset.rv); if (r) reviewM(p, r) }
 if (bk) { const p = store.exams().find(x => x.id === bk.dataset.rback); if (p) resultsM(p) }
});
const currentExam = el => { const id = (el.closest("#mbx").querySelector("[data-radd],[data-rback]") || {}).dataset; return id && store.exams().find(x => x.id === (id.radd || id.rback)) };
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
export function examActive() { return !!ui.exam }
/** Exams ribbon: report a fault, finish early, save result (same actions as the exam panel). */
export function examAction(a) { if (!ui.exam) return; if (a === "diag") diagM(); else if (a === "finish") modal(`<h3>Finish the exam now?</h3><p class="msg">You cannot continue afterwards. Objectives that run to the end of the exam are marked on the time you ran.</p><div class="btns"><button data-mclose>Keep going</button><button class="on" data-xfin>Finish</button></div>`); else if (a === "result") finish() }
/** Grade results for an exam chosen from a list (Exams › Grade results). */
export function gradeM() { const L = store.exams(); if (!L.length) { modal(`<h3>Grade results</h3><p class="msg">There are no exams on this computer. Results can only be graded on the computer where the exam was created.</p><div class="btns"><button data-mclose>Close</button><button class="on" data-ex="new">Create exam…</button></div>`); return } if (L.length === 1) { resultsM(L[0]); return } examsM() }
