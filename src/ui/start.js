/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Start screen: projects as flowsheet thumbnails (recent, saved, examples), starting actions on the left, learning and
   exams on the right. The whole library opens as a page with filters. Every action button runs a command. */
import { ALL_SCN as SCN } from "../scenarios/catalog.js";
import { EXAMPLE_INFO, LEVEL, SUBJECTS } from "../scenarios/example-info.js";
import { esc } from "./symbols.js";
import { $ } from "./state.js";
import { ico } from "./icons.js";
import { brand } from "./logo.js";
import { C, ctx, poke } from "./registry.js";
import { recents, recovery, openRecent, recoverNow, guardUnsaved } from "./files.js";
import { learnProgress, learnRows, taskById } from "./tasks.js";
import { assignmentById, ASSIGNMENTS } from "../scenarios/assignments.js";
import { asgStatus } from "./assign.js";
import { examCount, attemptHTML } from "./exams.js";
import { openScenario, loadMine, exampleCopy } from "./sheets.js";
import { labRows, labDone, openLab } from "./lab.js";
import { LAB } from "../scenarios/lab.js";
import { exampleThumb, baseThumb, asgThumb, savedThumb, fileThumb, dropThumb } from "./thumbs.js";

const FIRST = ["level", "fb", "hx", "fffb", "cascade", "neutral"];      // shown on the start screen; the library has all
let ltab = "lab", lib = { subject: "", level: 0, q: "" };
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString() };
const act = (id, icon, label, sub) => { const k = C.keyOf(id), st = C.state(id, ctx()); return `<button class="sa" data-cmd="${id}"${st.enabled ? "" : ` aria-disabled="true" title="${esc(st.reason)}"`}>${ico(icon)}<span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${k ? `<kbd>${k}</kbd>` : "<span></span>"}</button>` };
const bar = (d, t) => `<div class="bar"><i style="width:${t ? d / t * 100 : 0}%"></i></div>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------- cards ---------- */
const exCard = s => { const i = EXAMPLE_INFO[s.id]; return `<button class="pcard" data-scn="${s.id}"><span class="th">${exampleThumb(s.id)}</span><b>${esc(s.title)}</b><span class="d">${esc(i ? i.d : "")}</span><span class="m">${exampleCopy(s.id) ? "Your version · " : ""}${i ? `${esc(i.subject)} · ${LEVEL[i.level]}` : esc(s.kind)}</span></button>` };
const asgCard = d => `<button class="pcard" data-task="${d.id}"><span class="th">${asgThumb(d.id)}</span><b>${esc(d.title)}</b><span class="d">${esc(d.goal)}</span><span class="m">Assignment ${d.n} · ${esc(d.topic)}${asgStatus(d.id) ? ` · ${esc(asgStatus(d.id))}` : ""}</span></button>`;
/** Three to go on with: the next ones that are not solved, or the first ones. */
const nextAsg = () => { const L = ASSIGNMENTS.filter(d => !/solved/.test(asgStatus(d.id))); return (L.length ? L : ASSIGNMENTS).slice(0, 3) };
const mineCard = m => `<button class="pcard" data-mine="${esc(m.name)}"><span class="th">${savedThumb(m)}</span><b>${esc(m.name)}</b><span class="m">Saved ${esc(ago(m.t))}</span></button>`;
function recentCard(e) {
 const t = e.kind === "task" ? taskById(e.ref) : null, mine = e.kind === "library" ? loadMine().find(x => x.name === e.ref) : null;
 const th = e.kind === "example" && SCN.some(s => s.id === e.ref) ? exampleThumb(e.ref) : t ? assignmentById(t.id) ? asgThumb(t.id) : baseThumb(t.base) : mine ? savedThumb(mine) : fileThumb(e.id);
 const k = t ? assignmentById(t.id) ? "Assignment" : "Lesson" : { file: e.file || "File", library: "Library", example: "Example" }[e.kind] || "";
 return `<div class="pcard"><button class="o" data-rec="${esc(e.id)}" title="Open ${esc(e.name)}"><span class="th">${th}</span><b>${esc(e.name)}</b><span class="m">${esc(k)} · ${esc(ago(e.t))}</span></button><span class="b"><button data-pin="${esc(e.id)}" class="${e.pinned ? "on" : ""}" title="${e.pinned ? "Unpin" : "Keep at the front"}" aria-label="${e.pinned ? "Unpin" : "Pin"} ${esc(e.name)}">${ico("pin")}</button><button data-unrec="${esc(e.id)}" title="Remove from this list (the project itself is not deleted)" aria-label="Remove ${esc(e.name)} from the list">${ico("x")}</button></span></div>`
}

export function renderStart() {
 const L = recents.list().filter(e => e.kind !== "task" || taskById(e.ref)), R = [...L.filter(e => e.pinned), ...L.filter(e => !e.pinned)], rc = recovery.load(), P = learnProgress(), nx = examCount(), M = loadMine();
 $("home").innerHTML = `<div class="start">
<section class="s1"><div class="sbrand">${brand()}<span class="v">2.0</span></div>
<div class="sbig">${act("file.new", "new", "New project", "Build and simulate a process")}${act("file.newDraw", "rename", "New diagram", "Draw only; simulate later if you like")}${act("file.open", "open", "Open…", "Project file")}${act("file.paste", "import", "Paste project text")}</div>
<h2>Exams</h2><div class="sbig">${act("exam.join", "join", "Join exam", "Code and exam file")}${act("exam.create", "exam", "Create assignment", "For instructors")}${nx ? act("exam.manage", "table", `Manage exams (${nx})`, "Files, results, review") : ""}</div>
<h2>Help</h2><div class="sbig">${act("help.start", "book", "Getting started")}${act("help.docs", "help", "Documentation")}${act("help.about", "info", "About")}</div>
<div class="sfoot">© 2026 Nour Mustafa. All rights reserved.<br>LoopLab — Process Control Training &amp; Simulation.</div></section>
<section class="s2">${attemptHTML()}${rc ? `<div class="recov"><b>Unsaved work found</b><p>“${esc(rc.name)}”, autosaved ${esc(ago(rc.t))} (${esc(new Date(rc.t).toLocaleString())}). LoopLab was closed before it was saved.</p><div class="btns"><button data-rcv="discard">Discard</button><button class="on" data-rcv="open">Recover</button></div></div>` : ""}
${R.length ? `<h2>Recent<span class="sp"></span><button data-recclear title="Clear the list (pinned projects stay)">Clear</button></h2><div class="pgrid">${R.map(recentCard).join("")}</div>` : ""}
${M.length ? `<h2>Saved projects<span class="sp"></span>${M.length > 4 ? `<button data-lib>All ${M.length}</button>` : ""}</h2><div class="pgrid">${M.slice(0, 4).map(mineCard).join("")}</div>` : ""}
<h2>Assignments<span class="sp"></span><button data-cmd="learn.asg">All ${ASSIGNMENTS.length}</button></h2><div class="pgrid">${nextAsg().map(asgCard).join("")}</div>
<h2>Examples<span class="sp"></span><button data-lib>Browse all ${SCN.length}</button></h2><div class="pgrid">${FIRST.map(id => exCard(SCN.find(s => s.id === id))).join("")}</div></section>
<section class="s3"><h2>Learning</h2>
${P.next || P.last ? act("learn.resume", "resume", "Resume learning", (P.next || P.last).title) : ""}
<div class="prog"><span>Lab</span><span class="n">${labDone()} / ${LAB.length}</span>${bar(labDone(), LAB.length)}<span>Lessons</span><span class="n">${P.lessons.done} / ${P.lessons.total}</span>${bar(P.lessons.done, P.lessons.total)}<span>Assignments</span><span class="n">${P.asg.done} / ${P.asg.total}</span>${bar(P.asg.done, P.asg.total)}</div>
<div class="ltabs"><button data-lt="lab" class="${ltab === "lab" ? "on" : ""}">Lab</button><button data-lt="lessons" class="${ltab === "lessons" ? "on" : ""}">Lessons</button><button data-lt="asg" class="${ltab === "asg" ? "on" : ""}">Assignments</button></div>
<div class="llist">${ltab === "lab" ? labRows() + `<button class="lr more" data-cmd="learn.lab">Open the Lab</button>` : learnRows(ltab)}</div></section></div>`
}

/* ---------- library page ---------- */
function list() {
 const q = lib.q.trim().toLowerCase(), hit = (...t) => !q || t.join(" ").toLowerCase().includes(q), M = loadMine().filter(m => lib.subject === "mine" || !lib.subject && !lib.level ? hit(m.name) : false);
 const E = lib.subject === "mine" ? [] : SCN.filter(s => { const i = EXAMPLE_INFO[s.id] || {}; return (!lib.subject || i.subject === lib.subject) && (!lib.level || i.level === lib.level) && hit(s.title, s.kind, i.subject, i.d) });
 return (M.length ? `<h3>Saved projects</h3><div class="pgrid">${M.map(mineCard).join("")}</div>` : "") + (E.length ? `<h3>${plural(E.length, "example")}</h3><div class="pgrid">${E.map(exCard).join("")}</div>` : "") || `<p>${lib.subject === "mine" && !q ? "Projects you save to the library appear here." : "Nothing matches."}</p>`
}
export function openLibrary() {
 const p = $("page"), nav = (k, v, l) => `<button data-f="${k}|${esc(v)}" class="${String(lib[k]) === String(v) ? "on" : ""}">${esc(l)}</button>`; p.dataset.kind = "library"; p.classList.add("on");
 p.innerHTML = `<nav aria-label="Library filters"><button class="back" data-libx>${ico("x")} Close library</button><h2>Library</h2>${nav("subject", "", "Everything")}${nav("subject", "mine", "Saved projects")}<div class="ng">Subject</div>${SUBJECTS.map(s => nav("subject", s, s)).join("")}<div class="ng">Difficulty</div>${nav("level", 0, "Any")}${[1, 2, 3].map(n => nav("level", n, LEVEL[n])).join("")}</nav><div class="pc lib"><input id="libq" type="search" placeholder="Search projects" aria-label="Search projects" value="${esc(lib.q)}"><div id="libL">${list()}</div></div>`; poke()
}
$("page").addEventListener("input", e => { if (e.target.id === "libq") { lib.q = e.target.value; $("libL").innerHTML = list() } });
$("page").addEventListener("click", e => {
 if ($("page").dataset.kind !== "library") return; const b = e.target.closest("button"); if (!b) return;
 if (b.dataset.libx !== undefined) { $("page").classList.remove("on"); poke() }
 else if (b.dataset.f) { const [k, v] = b.dataset.f.split("|"); lib[k] = k === "level" ? +v : v; openLibrary() }
 else if (b.dataset.scn || b.dataset.mine !== undefined) { $("page").classList.remove("on"); pick(b) }
});
function pick(b) {
 if (b.dataset.scn) guardUnsaved(() => openScenario(b.dataset.scn), "opening another project");
 else guardUnsaved(() => { const n = b.dataset.mine; openRecent(recents.touch({ kind: "library", ref: n, name: n }).id) }, "opening another project")
}
$("home").addEventListener("click", e => {
 const b = e.target.closest("button"); if (!b) return;
 if (b.dataset.rec) openRecent(b.dataset.rec);
 else if (b.dataset.pin) { recents.pin(b.dataset.pin); renderStart() }
 else if (b.dataset.unrec) { recents.remove(b.dataset.unrec); dropThumb(b.dataset.unrec); renderStart() }
 else if (b.dataset.recclear !== undefined) { recents.clear(true); renderStart() }
 else if (b.dataset.scn || b.dataset.mine !== undefined) pick(b);
 else if (b.dataset.lib !== undefined) { lib = { subject: "", level: 0, q: "" }; openLibrary() }
 else if (b.dataset.lt) { ltab = b.dataset.lt; renderStart() }
 else if (b.dataset.exp) openLab(b.dataset.exp);
 else if (b.dataset.rcv === "open") recoverNow();
 else if (b.dataset.rcv === "discard") { recovery.clear(); renderStart(); poke() }
});
