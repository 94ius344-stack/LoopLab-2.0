/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Parts palette (Build mode) and drag-to-place. */
import { TYPES } from "../engine.js";
import { unitSvg } from "./symbols.js";
import { ITEMS, SECTIONS,SHOWN,DESC } from "./library.js";
import { ui, $, mobile, cv } from "./state.js";
import { esc } from "./symbols.js";
import { CHEMICALS } from "../core/chemicals.js";
import { toWorld } from "./edit.js";
import { smartAdd, placeAt } from "./build.js";

export function iconUnit(it){const I=ITEMS[it],t=I.t;const p={...TYPES[t].p,...(I.p||{})};return{id:"pal",type:t,x:0,y:0,tag:I.t==="tx"?(p.pre||p.k)+"-":(p.ico||""),p,s:{}}}
export function palIcon(it){const u=iconUnit(it),b=TYPES[u.type].box,pad=4,top=u.p.style==="reactor"||u.type==="cstr"?-80:b[1]-(u.type==="psv"?4:0);
 return`<svg viewBox="${b[0]-pad} ${top-pad} ${b[2]-b[0]+2*pad} ${b[3]-top+2*pad}" aria-hidden="true">${unitSvg(u,false,true)}</svg>`}
/* The panel: a search box, then every group as a header that opens and closes, with its equipment as tiles.
   ui.palTab is the group that commands (Build › Equipment, build.sec.N) open; it is always open and scrolled into view. */
const open=new Set([0]);let q="";
const name=i=>{const h=SECTIONS[i][0];return h.charAt(0)+h.slice(1).toLowerCase()};
/* tag prefix as on the sheet (ISA 5.1): TK, FV, PT …; none for streams and drawing objects */
const pre=k=>{const I=ITEMS[k],p={...TYPES[I.t].p,...(I.p||{})};if(I.t==="feed"||I.t==="product"||TYPES[I.t].draw)return"";return I.t==="tx"?p.k||"":p.pre||(I.t==="tank"&&p.style==="reactor"?"R":TYPES[I.t].pre)||""};
const tile=k=>`<button class="it" data-it="${k}" title="${esc(ITEMS[k].l)}. ${esc(DESC[k]||"")}\nClick to add, or drag onto the sheet"><i class="sym">${palIcon(k)}</i><span class="nm">${esc(ITEMS[k].l)}</span>${pre(k)?`<em class="pf">${esc(pre(k))}</em>`:""}</button>`;
const find=s=>{const w=s.toLowerCase().split(/\s+/).filter(Boolean);return SHOWN.map(i=>[i,SECTIONS[i][1].filter(k=>{const t=`${ITEMS[k].l} ${name(i)} ${TYPES[ITEMS[k].t].n||""} ${DESC[k]||""}`.toLowerCase();return w.every(x=>t.includes(x))})]).filter(([,L])=>L.length)};
/* the search is for equipment; say where fluids are chosen when the words name one */
const fluid=s=>{const w=s.toLowerCase().split(/\s+/).filter(Boolean);return Object.values(CHEMICALS).some(c=>{const t=`${c.n} ${c.s||""} ${c.f||""} ${c.alt||""}`.toLowerCase();return w.every(x=>t.includes(x))})};
function drawItems(){const el=$("its");
 if(q.trim()){const R=find(q);el.innerHTML=R.length?R.map(([i,L])=>`<div class="pg"><div class="pg-c">${name(i)}</div><div class="pg-b">${L.map(tile).join("")}</div></div>`).join(""):`<p class="pg-none">Nothing matches “${esc(q.trim())}”.${fluid(q)?" Fluids are chosen in a Material stream: add one from Streams, then pick the fluid in its Properties.":""}</p>`;return}
 el.innerHTML=SHOWN.map(i=>{const on=open.has(i),L=SECTIONS[i][1];return`<div class="pg${on?" on":""}"><button type="button" class="pg-h" data-sec="${i}" aria-expanded="${on}"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M3 2l4 3-4 3"/></svg><b>${name(i)}</b><span>${L.length}</span></button>${on?`<div class="pg-b">${L.map(tile).join("")}</div>`:""}</div>`}).join("")}
export function renderPal(jump=true){
 if(!$("palq")){$("tabs").innerHTML=`<label class="pq"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg><input id="palq" type="search" placeholder="Search equipment" aria-label="Search equipment" autocomplete="off" spellcheck="false"></label>`;
  $("palq").addEventListener("input",e=>{q=e.target.value;drawItems();$("its").scrollTop=0});
  $("palq").addEventListener("keydown",e=>{if(e.key==="Escape"&&q){e.stopPropagation();e.preventDefault();e.target.value=q="";drawItems()}else if(e.key==="Enter"){const b=$("its").querySelector("[data-it]");if(b){e.preventDefault();smartAdd(b.dataset.it)}}})}
 if(jump)open.add(ui.palTab);
 if(jump&&q){q="";$("palq").value=""}
 const top=$("its").scrollTop;drawItems();
 if(jump){const h=$("its").querySelector(`[data-sec="${ui.palTab}"]`);if(h)$("its").scrollTop=h.parentElement.offsetTop-$("its").offsetTop}else $("its").scrollTop=top}
$("its").addEventListener("click",e=>{const b=e.target.closest("[data-sec]");if(!b)return;const i=+b.dataset.sec;if(open.has(i)){open.delete(i);if(ui.palTab===i)ui.palTab=[...open][0]??i}else{open.add(i);ui.palTab=i}renderPal(false);if(open.has(i)){const g=$("its").querySelector(`[data-sec="${i}"]`);if(g){const E=$("its"),b=g.parentElement.getBoundingClientRect(),v=E.getBoundingClientRect();if(b.bottom>v.bottom)E.scrollTop+=Math.min(b.top-v.top,b.bottom-v.bottom)}}});
export let pdrag=null;
$("its").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-it]");if(!b||!ui.fs)return;pdrag={it:b.dataset.it,b,x:e.clientX,y:e.clientY,id:e.pointerId,on:false};if(e.pointerType==="mouse")try{b.setPointerCapture(e.pointerId)}catch(_){}});
$("its").addEventListener("pointermove",e=>{if(!pdrag||pdrag.id!==e.pointerId)return;const dx=e.clientX-pdrag.x,dy=e.clientY-pdrag.y;
 if(!pdrag.on){if(mobile()?dy<-14&&Math.abs(dy)>Math.abs(dx)*1.5:Math.hypot(dx,dy)>8){pdrag.on=true;try{pdrag.b.setPointerCapture(e.pointerId)}catch(_){}}else return}
 const w=toWorld(e.clientX,e.clientY);$("ghost").innerHTML=`<g transform="translate(${w.x} ${w.y})" opacity=".6">${unitSvg(iconUnit(pdrag.it),false,true)}</g>`});
export function palUp(e){if(!pdrag||pdrag.id!==e.pointerId)return;const d=pdrag;pdrag=null;$("ghost").innerHTML="";if(e.type==="pointercancel")return;
 if(!d.on){smartAdd(d.it);return}const r=cv.getBoundingClientRect();if(e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom){const w=toWorld(e.clientX,e.clientY);placeAt(d.it,w.x,w.y)}}
$("its").addEventListener("pointerup",palUp);
/* description line under the list: what the item under the pointer (or with keyboard focus) does */
const itd=e=>{const b=e.target.closest&&e.target.closest("[data-it]"),d=$("itd");if(!b||!d)return;const k=b.dataset.it;d.innerHTML=`<b>${esc(ITEMS[k].l)}</b>. ${esc(DESC[k]||"")}`};
$("its").addEventListener("pointerover",itd);$("its").addEventListener("focusin",itd);$("its").addEventListener("pointercancel",palUp);

/* ---------- canvas pointer ---------- */
