/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Parts palette (Build mode) and drag-to-place. */
import { TYPES } from "../engine.js";
import { unitSvg } from "./symbols.js";
import { ITEMS, SECTIONS,SHOWN } from "./library.js";
import { ui, $, mobile, cv } from "./state.js";
import { toWorld } from "./edit.js";
import { smartAdd, placeAt } from "./build.js";

export function iconUnit(it){const I=ITEMS[it],t=I.t;const p={...TYPES[t].p,...(I.p||{})};return{id:"pal",type:t,x:0,y:0,tag:I.t==="tx"?(p.pre||p.k)+"-":(p.ico||""),p,s:{}}}
export function palIcon(it){const u=iconUnit(it),b=TYPES[u.type].box,pad=4,top=u.p.style==="reactor"||u.type==="cstr"?-80:b[1]-(u.type==="psv"?4:0);
 return`<svg viewBox="${b[0]-pad} ${top-pad} ${b[2]-b[0]+2*pad} ${b[3]-top+2*pad}" aria-hidden="true">${unitSvg(u,false,true)}</svg>`}
export function renderPal(){$("tabs").innerHTML=SHOWN.map(i=>`<button data-tab="${i}" class="${i===ui.palTab?"on":""}">${SECTIONS[i][0]}</button>`).join("");
 $("its").innerHTML=SECTIONS[ui.palTab][1].map(k=>`<button class="it" data-it="${k}" title="${ITEMS[k].l}">${palIcon(k)}<span>${ITEMS[k].l}</span></button>`).join("");$("its").scrollLeft=0;$("its").scrollTop=0}
$("tabs").onclick=e=>{const b=e.target.closest("[data-tab]");if(!b)return;ui.palTab=+b.dataset.tab;renderPal()};
export let pdrag=null;
$("its").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-it]");if(!b||!ui.fs)return;pdrag={it:b.dataset.it,b,x:e.clientX,y:e.clientY,id:e.pointerId,on:false};if(e.pointerType==="mouse")try{b.setPointerCapture(e.pointerId)}catch(_){}});
$("its").addEventListener("pointermove",e=>{if(!pdrag||pdrag.id!==e.pointerId)return;const dx=e.clientX-pdrag.x,dy=e.clientY-pdrag.y;
 if(!pdrag.on){if(mobile()?dy<-14&&Math.abs(dy)>Math.abs(dx)*1.5:Math.hypot(dx,dy)>8){pdrag.on=true;try{pdrag.b.setPointerCapture(e.pointerId)}catch(_){}}else return}
 const w=toWorld(e.clientX,e.clientY);$("ghost").innerHTML=`<g transform="translate(${w.x} ${w.y})" opacity=".6">${unitSvg(iconUnit(pdrag.it),false,true)}</g>`});
export function palUp(e){if(!pdrag||pdrag.id!==e.pointerId)return;const d=pdrag;pdrag=null;$("ghost").innerHTML="";if(e.type==="pointercancel")return;
 if(!d.on){smartAdd(d.it);return}const r=cv.getBoundingClientRect();if(e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom){const w=toWorld(e.clientX,e.clientY);placeAt(d.it,w.x,w.y)}}
$("its").addEventListener("pointerup",palUp);$("its").addEventListener("pointercancel",palUp);

/* ---------- canvas pointer ---------- */
