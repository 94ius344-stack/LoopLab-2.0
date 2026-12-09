/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Start screen: compact, three columns. Start (new, open, examples), Recent and pinned projects with crash
   recovery, and Learning / Exams / Help. Every button runs a command from the registry. */
import { ALL_SCN as SCN } from "../scenarios/catalog.js";
import { esc } from "./symbols.js";
import { $ } from "./state.js";
import { ico } from "./icons.js";
import { C, ctx, poke } from "./registry.js";
import { recents, recovery, openRecent, recoverNow } from "./files.js";
import { learnProgress, learnRows } from "./tasks.js";
import { examCount } from "./exams.js";
import { openScenario } from "./sheets.js";

const KIND = { file: ["open", "File"], library: ["save", "Library"], example: ["book", "Example"], task: ["lesson", "Lesson"] };
let ltab = "lessons";
const ago = t => { const s = (Date.now() - t) / 1000; return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString() };
const act = (id, icon, label, sub) => { const k = C.keyOf(id), st = C.state(id, ctx()); return `<button class="sa" data-cmd="${id}"${st.enabled ? "" : ` aria-disabled="true" title="${esc(st.reason)}"`}>${ico(icon)}<span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${k ? `<kbd>${k}</kbd>` : "<span></span>"}</button>` };
const bar = (d, t) => `<div class="bar"><i style="width:${t ? d / t * 100 : 0}%"></i></div>`;

export function renderStart() {
 const R = recents.list(), pin = R.filter(e => e.pinned), rest = R.filter(e => !e.pinned), rc = recovery.load(), P = learnProgress(), nx = examCount();
 const row = e => { const [ic, k] = KIND[e.kind] || ["open", ""]; return `<div class="rr">${ico(ic)}<button class="o" data-rec="${esc(e.id)}" title="Open ${esc(e.name)}">${esc(e.name)}<small>${esc(k)}${e.file ? " · " + esc(e.file) : ""}</small></button><span class="w">${esc(ago(e.t))}</span><span class="b"><button data-pin="${esc(e.id)}" class="${e.pinned ? "on" : ""}" title="${e.pinned ? "Unpin" : "Pin to the top"}" aria-label="${e.pinned ? "Unpin" : "Pin"}">${ico(e.pinned ? "pin" : "pin")}</button><button data-unrec="${esc(e.id)}" title="Remove from this list (the project itself is not deleted)" aria-label="Remove from list">${ico("x")}</button></span></div>` };
 $("home").innerHTML = `<div class="start">
<section class="s1"><div class="sbrand"><span class="brand"><i></i>LoopLab</span><span class="v">2.0</span></div>
<h2>Start</h2><div class="sbig">${act("file.new", "new", "New project", "Blank flowsheet")}${act("file.open", "open", "Open…", "A .looplab project file")}${act("file.paste", "import", "Paste project text", "From Copy as text or LoopLab 1.0")}</div>
<div class="sfoot">© 2026 Nour Mustafa. All rights reserved.<br>LoopLab — Process Control Training &amp; Simulation.</div></section>
<section>${rc ? `<div class="recov"><b>${ico("recover")} Unsaved work found</b><p>“${esc(rc.name)}”, autosaved ${esc(ago(rc.t))} (${esc(new Date(rc.t).toLocaleString())}). LoopLab was closed before it was saved.</p><div class="btns"><button data-rcv="discard">Discard</button><button class="on" data-rcv="open">Recover</button></div></div>` : ""}
${pin.length ? `<h2>Pinned</h2><div class="rlist">${pin.map(row).join("")}</div>` : ""}
<h2>Recent<span class="sp"></span>${rest.length ? `<button data-recclear title="Clear the list (pinned projects stay)">Clear</button>` : ""}</h2>
<div class="rlist">${rest.length ? rest.map(row).join("") : `<div class="rempty">Projects you open or save appear here.</div>`}</div>
<h2>Examples</h2><div class="exl">${SCN.map(s => `<button class="lr" data-scn="${s.id}" title="Open the example “${esc(s.title)}”"><span class="k">${esc(s.kind)}</span><span class="t">${esc(s.title)}</span></button>`).join("")}</div></section>
<section><h2>Learning</h2>
${P.next || P.last ? act("learn.resume", "resume", "Resume learning", (P.next || P.last).title) : ""}
<div class="prog"><span>Lessons</span><span class="n">${P.lessons.done} / ${P.lessons.total}</span>${bar(P.lessons.done, P.lessons.total)}<span>Troubleshooting</span><span class="n">${P.faults.done} / ${P.faults.total}</span>${bar(P.faults.done, P.faults.total)}</div>
<div class="ltabs"><button data-lt="lessons" class="${ltab === "lessons" ? "on" : ""}">Lessons</button><button data-lt="faults" class="${ltab === "faults" ? "on" : ""}">Troubleshooting</button></div>
<div class="llist">${learnRows(ltab)}</div>
<h2>Exams</h2><div class="xgrid">${act("exam.join", "join", "Join exam", "Code + exam file")}${act("exam.create", "exam", "Create exam", "For instructors")}</div>
${nx ? act("exam.manage", "table", `Manage exams (${nx})`, "Exam files and results") : ""}
<h2>Help</h2><div class="xgrid">${act("help.start", "book", "Getting started")}${act("help.keys", "keys", "Shortcuts")}${act("help.docs", "help", "Documentation")}${act("help.about", "info", "About")}</div>
</section></div>`
}
$("home").addEventListener("click", e => {
 const b = e.target.closest("button"); if (!b) return;
 if (b.dataset.rec) openRecent(b.dataset.rec);
 else if (b.dataset.pin) { recents.pin(b.dataset.pin); renderStart() }
 else if (b.dataset.unrec) { recents.remove(b.dataset.unrec); renderStart() }
 else if (b.dataset.recclear !== undefined) { recents.clear(true); renderStart() }
 else if (b.dataset.scn) openScenario(b.dataset.scn);
 else if (b.dataset.lt) { ltab = b.dataset.lt; renderStart() }
 else if (b.dataset.rcv === "open") recoverNow();
 else if (b.dataset.rcv === "discard") { recovery.clear(); renderStart(); poke() }
});
