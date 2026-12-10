/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Alarms, event log, design checks and the tag list (docked panels). */
import { unitBy, alarms } from "../engine.js";
import { esc } from "./symbols.js";
import { ui, $, building } from "./state.js";
import { select, ensureVisible, check, drawing } from "./edit.js";
import { chip } from "./toolbar.js";

const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
export function checkIssues(){if(!ui.fs)return;if(building()){const n=check();const sg=n.map(i=>i.id+i.l).join();if(sg!==ui.marks){ui.marks=sg;ui.dirty=true}ui.issues=n;chip();renderChecks();if(ui.alms.length){ui.alms=[];renderDock()}return}
 ui.alms=alarms(ui.fs);const sg=ui.alms.map(a=>a.id+a.sev).join();if(sg!==ui.marks){ui.marks=sg;ui.dirty=true}
 renderDock();renderTags();renderEvents()}
let lastA="",lastE="",lastC="";
export function renderDock(){const n=ui.alms.length;
 const h=n?ui.alms.slice().sort((p,q)=>q.sev-p.sev).map(a=>`<div class="ar s${a.sev}" data-id="${esc(a.id)}" title="Select ${esc((unitBy(ui.fs,a.id)||{}).tag||"")}"><i></i><span class="tm">${a.sev>=2?"CRIT":"HIGH"}</span><span class="msg">${esc(a.m)}</span></div>`).join(""):`<div class="empty">${building()?"Alarms show while the process runs (Run mode).":"No active alarms"}</div>`;
 if(h!==lastA){$("alm").innerHTML=h;lastA=h}}
export function renderEvents(){const ev=(ui.fs&&ui.fs.ev||[]).slice().reverse();
 const h=ev.length?ev.map(e=>`<div class="ar ev"><i></i><span class="tm">${mmss(e.t)}</span><span>${esc(e.l)}</span></div>`).join(""):`<div class="empty">No events yet. Operator actions, disturbances and faults are logged here.</div>`;
 if(h!==lastE){$("pEv").innerHTML=h;lastE=h}}
export function renderChecks(){const L=ui.issues||[];
 const h=L.length?`<div class="ph"><span>${L.filter(i=>i.l==="err").length} errors · ${L.filter(i=>i.l==="warn").length} warnings</span></div>`+L.map(i=>`<div class="iss" data-id="${esc(i.id||"")}"><i class="${i.l==="err"?"e":i.l==="info"?"k":""}"></i>${esc(i.m)}</div>`).join(""):`<div class="empty">${drawing()?"This is a drawing. Make it a simulation (Build tab) to have it checked.":"No problems found in the flowsheet."}</div>`;
 if(h!==lastC){$("pIss").innerHTML=h;lastC=h}}
$("pIss").onclick=e=>{const d=e.target.closest("[data-id]");if(d&&d.dataset.id){select({u:d.dataset.id});const u=unitBy(ui.fs,d.dataset.id);if(u)ensureVisible(u)}};
export const TG=[["Controllers",u=>u.type==="pid"||u.type==="hic"],["Measurements",u=>u.type==="tx"],["Safety",u=>u.type==="trip"||u.type==="esd"||u.type==="psv"],["Equipment",u=>["tank","drum","valve","pump","comp","hx","heater","furnace","cooler","filter"].includes(u.type)]];
export function renderTags(){const el=$("tagL");if(!ui.fs){el.innerHTML="";return}const am={};ui.alms.forEach(a=>{am[a.id]=Math.max(am[a.id]||0,a.sev)});
 const h=TG.map(([h,f])=>{const L=ui.fs.units.filter(f).sort((p,q)=>p.tag.localeCompare(q.tag));if(!L.length)return"";return`<div class="tg-h"><span>${h}</span><span>${L.length}</span></div>`+L.map(u=>{const v=document.getElementById("vt-"+u.id),a=am[u.id]||0;return`<button class="tg-r${ui.sel&&ui.sel.u===u.id?" sel":""}${a?" a"+Math.min(2,a):""}" data-tu="${u.id}"><span class="m"></span><span class="t">${esc(u.tag)}</span><span class="v">${esc(v?v.textContent:"")}</span></button>`}).join("")}).join("");
 el.innerHTML=h||`<div class="empty">No tagged items yet.</div>`}
$("tags").onclick=e=>{const b=e.target.closest("[data-tu]");if(!b)return;select({u:b.dataset.tu});const u=unitBy(ui.fs,b.dataset.tu);if(u)ensureVisible(u);renderTags()}
$("alm").onclick=e=>{const d=e.target.closest("[data-id]");if(d&&d.dataset.id){select({u:d.dataset.id});const u=unitBy(ui.fs,d.dataset.id);if(u)ensureVisible(u)}};
