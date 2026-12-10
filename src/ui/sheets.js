/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Opening sheets (blank, examples, files), the start screen switch, dialogs, text import/export, routing. */
import { holdDesign } from "../core/materials.js";
import { PATM, newSheet, unitBy, initState, initAll, compile, settle } from "../engine.js";
import { ALL_SCN as SCN } from "../scenarios/catalog.js";
import { MODEL_NEW, modelOf } from "../core/models.js";
import { esc } from "./symbols.js";
import { exportText } from "../storage/import-export.js";
import { ui, $, KEY, scnOf, rec, sanitize, settings } from "./state.js";
import { renderAll } from "./canvas.js";
import { updUndo, changed, select, openInsp, ensureVisible } from "./edit.js";
import { pill } from "./build.js";
import { mark } from "./inspector.js";
import { fit } from "./input.js";
import { setMode, startScore, drawTrend } from "./sim.js";
import { toggleRun } from "./toolbar.js";
import { taskActs, taskAct, openTask, taskById, renderTaskPanel } from "./tasks.js";
import { renderStart } from "./start.js";
import { poke } from "./registry.js";
import { recents, guardUnsaved, sheetFrom } from "./files.js";
import { examLeaving, leaveExam } from "./exams.js";

export function show(id){document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("on",s.id===id));poke()}
export function actsBar(){const ta=taskActs();if(ta!==null){$("acts").innerHTML=ta;return}const s=scnOf();$("acts").innerHTML=s?s.lesson.exps.map((x,i)=>`<button data-x="${i}" title="Apply this disturbance">⚡ ${esc(x.l)}</button>`).join("")+`<button data-x="r" aria-label="Restart" title="Restart the process. Your changes are kept">↺</button><button data-x="e" title="Change anything on this flowsheet (F6)">Edit example</button>${exampleCopy(s.id)?`<button data-x="o" title="Remove your version and open the example as it came">Restore original</button>`:""}`:""}
$("acts").onclick=e=>{const b=e.target.closest("[data-x]");if(!b)return;if(ui.task){taskAct(+b.dataset.x);return}const s=scnOf();if(!s)return;if(b.dataset.x==="e"){setMode("build");return}if(b.dataset.x==="r"){import("./shell.js").then(m=>m.runCmd("sim.restart"));return}if(b.dataset.x==="o"){confirmM("Restore the original example?","Your saved version of this example is removed and the original opens. Use Save As first if you want to keep it.","Restore original",()=>{dropExample(s.id);openScenario(s.id)});return}const x=s.lesson.exps[+b.dataset.x];const keep=holdDesign(ui.fs);try{x.f(ui.fs)}catch(_){keep();toast(`“${x.l}” needs equipment that is no longer on this sheet`,"w");return}keep();mark(x.l);changed(true);startScore(x.l);if(!ui.running)toggleRun()};
/** Shows a sheet. Callers that know where it came from set ui.file afterwards. */
export function openSheet(f,m,task){examLeaving();rec.clear();ui.task=task||null;ui.exam=null;document.documentElement.classList.toggle("tasking",!!ui.task);ui.fs=f;ui.fs.trend=ui.fs.trend||[];ui.fs.signals=ui.fs.signals||[];ui.fs.n=ui.fs.n||999;ui.fs.units.forEach(u=>initState(u));ui.fs.streams.forEach(s=>{s.s=s.s||{F:0,T:20,c:0,x:0,P:PATM}});
 ui.openN=(ui.openN||0)+1;ui.cmp=compile(ui.fs);ui.hist=[];ui.undoS=[];ui.redoS=[];ui.msel=[];ui.lsel=[];ui.noz=null;ui.bal=null;ui.snaps=[];ui.ref=null;ui.engErr=null;ui.rw=null;ui.mod=false;ui.file=null;updUndo();ui.sel=null;ui.pick=null;ui.connecting=null;ui.lastSample=ui.fs.t;ui.speed=settings.get("speed");ui.score=null;$("score").classList.remove("on");$("ebar").classList.remove("on");
 $("nmI").value=ui.fs.name;show("sheet");openInsp(false);actsBar();renderTaskPanel(true);pill();ui.mode="";/* not a change from Build to Run: the plant keeps the state it was opened with */setMode(m||"build");requestAnimationFrame(()=>{fit();renderAll()})}
export function openScenario(id){const s=SCN.find(x=>x.id===id);if(!s)return goHome();let f=null;const own=exampleCopy(id);if(own)try{f=sanitize(JSON.parse(own.data)).f;initAll(f);if(f.start!=="initial")settle(f,900)}catch(_){f=null;toast("Your version of this example could not be read. This is the original","w")}if(!f){f=s.build();f.model={...modelOf(f),dyn:true};settle(f,900)}f.scn=id;f.ev=[];openSheet(f,"sim");ui.file={kind:"example",ref:id,name:s.title};recents.touch({kind:"example",ref:id,name:s.title});poke();if(location.hash!=="#"+id)history.replaceState(null,"","#"+id)}
/* Examples can be changed like any project. Save keeps your version on this computer; the original is never lost. */
const XKEY="looplab.examples.v1",readX=()=>{try{const o=JSON.parse(localStorage.getItem(XKEY)||"{}");return o&&typeof o==="object"?o:{}}catch(_){return{}}},writeX=o=>{try{localStorage.setItem(XKEY,JSON.stringify(o));return true}catch(_){return false}};
export const exampleCopy=id=>{const x=readX()[id];return x&&typeof x.data==="string"?x:null};
export const keepExample=(id,data)=>writeX({...readX(),[id]:{data,t:Date.now()}});
export const dropExample=id=>{const o=readX();delete o[id];return writeX(o)};
/** A new project. draw: start as a plain diagram (no checks, no values); it can become a simulation later. */
export function newBlank(draw){const f=newSheet(draw===true?"New diagram":"New project");f.model={...MODEL_NEW};f.start="initial";if(draw===true)f.view="draw";openSheet(f,"build");if(location.hash!=="#blank")history.replaceState(null,"","#blank")}
/** Back to the start screen (the project closes). */
export function goHome(){examLeaving();if(ui.task||ui.exam)ui.mod=false;ui.exam=null;ui.task=null;ui.running=false;document.documentElement.classList.remove("tasking");show("home");renderStart();if(location.hash&&location.hash!=="#home")history.replaceState(null,"","#home")}
/** Close the project, asking about unsaved work first. */
export function closeProject(){guardUnsaved(()=>{ui.mod=false;goHome()},"closing the project")}
export const loadMine=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(a)?a.filter(x=>x&&typeof x.name==="string"&&typeof x.data==="string"):[]}catch(_){return[]}};
export const saveMine=a=>{try{localStorage.setItem(KEY,JSON.stringify(a));return true}catch(_){return false}};
/** Runs fn at once, or after a confirm dialog when "Confirm before deleting" is on. */
let askFn=null;
export function askDelete(title,body,fn,label){if(!settings.get("confirmDelete")){fn();return}askFn=fn;modal(`<h3>${esc(title)}</h3><p class="msg">${esc(body)}</p><div class="btns"><button data-mclose>Cancel</button><button data-askok class="bad">${esc(label||"Delete")}</button></div>`)}
/** Always asks (for actions that cannot be undone). */
export function confirmM(title,body,label,fn,cls="bad"){askFn=fn;modal(`<h3>${esc(title)}</h3><p class="msg">${esc(body)}</p><div class="btns"><button data-mclose>Cancel</button><button data-askok class="${cls}">${esc(label)}</button></div>`)}
export function modal(h){$("mbx").className="bx";$("mbx").innerHTML=h;$("modal").classList.add("on");setTimeout(()=>{const f=$("mbx").querySelector("[autofocus],input:not([type=checkbox]):not([readonly]),select,textarea:not([readonly])")||$("mbx").querySelector(".btns .on");if(f)f.focus()},20)}
export const closeModal=()=>$("modal").classList.remove("on");
$("modal").addEventListener("click",e=>{if(e.target.id==="modal"||e.target.closest("[data-mclose]"))$("modal").classList.remove("on");
 const is=e.target.closest(".iss[data-id]");if(is&&is.dataset.id){$("modal").classList.remove("on");select({u:is.dataset.id});const u=unitBy(ui.fs,is.dataset.id);if(u)ensureVisible(u)}
 if(e.target.closest("[data-askok]")){$("modal").classList.remove("on");const f=askFn;askFn=null;if(f)f()}
 if(e.target.closest("[data-runany]")){$("modal").classList.remove("on");setMode("sim")}
 if(e.target.closest("[data-copy]")){const t=$("mta");try{navigator.clipboard.writeText(t.value).then(()=>toast("Copied to the clipboard")).catch(()=>{t.select();toast("Select and copy with Ctrl+C","w")})}catch(_){t.select()}}
 if(e.target.closest("[data-load]")){let r;try{r=sheetFrom($("mta").value)}catch(er){toast(er.message,"w");return}$("modal").classList.remove("on");openSheet(r.f,"build");ui.mod=true;poke();if(r.drop)toast(`Imported · ${r.drop} damaged item${r.drop>1?"s":""} left out`,"w")}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("modal").classList.contains("on")){e.stopPropagation();$("modal").classList.remove("on")}},true);
export function exportM(){modal(`<h3>Copy as text</h3><p class="msg">The project as JSON text, for pasting into a message or another LoopLab.</p><textarea id="mta" readonly>${esc(exportText(ui.fs))}</textarea><div class="btns"><button data-mclose>Close</button><button data-copy class="on">Copy</button></div>`)}
export function importM(){modal(`<h3>Paste project text</h3><p class="msg">Paste a LoopLab project (from Copy as text, or a LoopLab 1.0 export).</p><textarea id="mta" placeholder="Paste here"></textarea><div class="btns"><button data-mclose>Cancel</button><button data-load class="on">Open</button></div>`)}
export function toast(m,w){const d=document.createElement("div");d.className="toast"+(w?" "+w:"");d.textContent=m;d.setAttribute("role",w?"alert":"status");const T=$("toasts");T.appendChild(d);while(T.children.length>3)T.firstChild.remove();setTimeout(()=>d.remove(),w?4200:2800)}

window.addEventListener("resize",()=>{if(ui.fs&&$("sheet").classList.contains("on"))drawTrend()});
export function route_(){const h=location.hash.slice(1);if(ui.exam&&!ui.exam.asg){if(h!=="exam"){history.replaceState(null,"","#exam");leaveExam(goHome)}return}
 if(taskById(h)){const d=ui.task?ui.task.def:ui.exam&&ui.exam.asg;if(!d||d.id!==h||!$("sheet").classList.contains("on"))openTask(h)}else if(SCN.some(s=>s.id===h)){if(!ui.fs||ui.fs.scn!==h||!$("sheet").classList.contains("on"))openScenario(h)}else if(h==="blank"){if(!ui.fs||ui.fs.scn||!$("sheet").classList.contains("on"))newBlank()}else goHome()}
