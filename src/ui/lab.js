/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The Lab: the twelve experiments of scenarios/lab.js as a list on the start screen and as a page with the parts of each
   experiment. Status is read from the progress of the lessons and assignments; the Lab keeps nothing of its own. */
import { LAB, labStatus } from "../scenarios/lab.js";
import { ALL_SCN } from "../scenarios/catalog.js";
import { assignmentById } from "../scenarios/assignments.js";
import { esc } from "./symbols.js";
import { $ } from "./state.js";
import { ico } from "./icons.js";
import { poke } from "./registry.js";
import { lessonById, lessonDone } from "./tasks.js";
import { asgStatus } from "./assign.js";
import { guardUnsaved } from "./files.js";
import { openScenario } from "./sheets.js";

const solved = id => /solved/.test(asgStatus(id)), started = id => !!asgStatus(id) && !solved(id);
export const expStatus = x => labStatus(x, lessonDone, solved, started);
const stTxt = s => s.state === "done" ? "✓ done" : s.state === "going" ? `${s.done} of ${s.total}` : "not started";
let cur = 1;

/** Rows for the Lab tab of the start screen. */
export function labRows() {
 return LAB.map(x => { const s = expStatus(x); return `<button class="lr" data-exp="${x.n}" title="${esc(x.aim)}"><span><span class="k">Exp ${x.n}</span>${esc(x.title)}</span><span class="st${s.state === "done" ? "" : " no"}">${stTxt(s)}</span></button>` }).join("")
}
/** How many experiments are done, for the progress bar. */
export const labDone = () => LAB.filter(x => expStatus(x).state === "done").length;

const part = (kind, k, title, st, ok, data) => `<button class="lr" ${data}><span><span class="k">${k}</span>${esc(title)}<small>${kind}</small></span><span class="st${ok ? "" : " no"}">${esc(st)}</span></button>`;
function detail(x) {
 const s = expStatus(x), ex = x.ex && ALL_SCN.find(e => e.id === x.ex);
 const L = x.lessons.map(id => { const d = lessonById(id), ok = lessonDone(id); return part("Lesson · guided", `L${d.n}`, d.title, ok ? "✓ done" : "not started", ok, `data-task="${id}"`) });
 const A = x.asg.map(id => { const d = assignmentById(id), st = asgStatus(id); return part("Assignment · your design, tested", `A${d.n}`, d.title, st || "not started", solved(id), `data-task="${id}"`) });
 const E = ex ? [part("Example · explore, no test", "EX", ex.title, "", true, `data-scn="${ex.id}"`)] : [];
 return `<div class="labx"><div class="k">Experiment ${x.n} of ${LAB.length}</div><h2>${esc(x.title)}</h2><p class="aim"><b>Aim.</b> ${esc(x.aim)}</p>
<div class="prog"><span>Done</span><span class="n">${s.done} / ${s.total}</span><div class="bar"><i style="width:${s.total ? s.done / s.total * 100 : 0}%"></i></div></div>
<h3>Work in this order</h3><div class="llist">${[...L, ...A, ...E].join("")}</div>
<p class="mut">The experiment is done when its lessons are done and its assignments are solved. Progress is kept on this computer.</p></div>`
}
/** Opens the Lab page on experiment n. */
export function openLab(n = cur) {
 cur = LAB.some(x => x.n === +n) ? +n : 1; const p = $("page"); p.dataset.kind = "lab"; p.classList.add("on");
 p.innerHTML = `<nav aria-label="Experiments"><button class="back" data-libx>${ico("x")} Close the Lab</button><h2>Lab · ${labDone()} / ${LAB.length}</h2>${LAB.map(x => { const s = expStatus(x); return `<button data-exp="${x.n}" class="${x.n === cur ? "on" : ""}"><span class="xn">${x.n}</span><span class="xt">${esc(x.title)}</span><span class="xs ${s.state}">${s.state === "done" ? "✓" : s.state === "going" ? "•" : ""}</span></button>` }).join("")}</nav><div class="pc">${detail(LAB.find(x => x.n === cur))}</div>`; poke()
}
$("page").addEventListener("click", e => {
 if ($("page").dataset.kind !== "lab") return; const b = e.target.closest("button"); if (!b) return;
 if (b.dataset.libx !== undefined) { $("page").classList.remove("on"); poke() }
 else if (b.dataset.exp) openLab(b.dataset.exp);
 else if (b.dataset.task) $("page").classList.remove("on");       // tasks.js opens it
 else if (b.dataset.scn) { $("page").classList.remove("on"); guardUnsaved(() => openScenario(b.dataset.scn), "opening the example") }
});
