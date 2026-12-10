/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
import { clamp, vmax } from "../engine.js";
/* ISA-style symbols. Colours come from CSS classes (css/style.css → tokens.css); state only through fill. Alarms are drawn by the app. */
import { materialOf, DESTS } from "../core/materials.js";
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const numOf=tag=>{const m=/^([A-Za-z]+)-?(.*)$/.exec(tag||"");return m?[m[1],m[2]]:[String(tag||""),""]};
const BODY="M-14 -9V9L14 -9V9Z";
const HAND=`<path class="ln" d="M0 0V-14M-8 -14H8"/>`;
const DIAPH=`<path class="ln" d="M0 0V-12"/><path class="eq" d="M-10 -12a10 8 0 0 1 20 0z"/>`;
let clipN=0;
export function unitSvg(u,live,icon,sheet){const id=k=>live?` id="${k}-${u.id}"`:"";const f=u.flip?-1:1;const[t0,t1]=numOf(u.tag);const P=u.p||{},st=P.st||"";
 const lab=(y,cls)=>icon?"":`<text class="${cls||"lbl"}" y="${y}" text-anchor="middle">${esc(u.tag)}</text>`;
 const val=y=>icon?"":`<text class="val"${live?` id="vt-${u.id}"`:""} y="${y}" text-anchor="middle"></text>`;
 const tagIn=(y0,sz)=>icon?`<text y="3.5" text-anchor="middle" class="ico">${esc(t0)}</text>`:`<text y="${y0}" text-anchor="middle" class="ico">${esc(t0)}</text><text y="${y0+10}" text-anchor="middle" class="ino">${esc(t1)}</text>`;
 const body=`<path${id("vb")} d="${BODY}" class="eq" stroke-linejoin="round"/>`;
 switch(u.type){
 case"feed":case"product":{const lbl=icon?(P.ico||(u.type==="feed"?"IN":"OUT")):u.tag;return`<path class="eq" transform="scale(${f},1)" d="M-30 -12H16L30 0L16 12H-30Z"/><text class="${icon?"ico":"lbl fl"}" x="${-6*f}" y="3.5" text-anchor="middle">${esc(lbl)}</text>`+(()=>{const m=icon?"":u.type==="feed"?materialOf(u).s:P.dest?DESTS[P.dest]||"":"";return m?`<text class="mut mat" y="25" text-anchor="middle">${esc(m)}</text>`+val(38):val(26)})()}
 case"tank":{const L=clamp(u.s&&u.s.V!==undefined?u.s.V/vmax(u)*100:P.L0,0,100)*(P.style==="reactor"?1.18:1.08);
  if(P.style==="reactor"){const sh="M-40 -42A40 18 0 0 1 40 -42V42A40 18 0 0 1 -40 42Z",cid="cl-"+(live?u.id:"x"+(++clipN));
   return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="${sh}"/><rect${id("lq")} clip-path="url(#${cid})" x="-40" y="${59-L}" width="80" height="${L}" class="fluid"/><path class="eq2" d="${sh}"/>`+
   (P.heater?`<path${id("hz")} class="ln" d="M-46 -30V46M46 -30V46" stroke-width="3"/>`:"")+`<path class="ln" d="M0 -70V22M-14 22h28M-14 16v12M14 16v12"/><rect x="-7" y="-78" width="14" height="9" rx="2" class="eq"/>`+lab(76)+val(89)}
  return`<path class="eq" d="M-40 -50L0 -60L40 -50V60H-40Z"/><rect${id("lq")} x="-39.2" y="${59-L}" width="78.4" height="${L}" class="fluid"/><path class="eq2" d="M-40 -50L0 -60L40 -50V60H-40Z M-20 -60V-55 M20 -60V-55"/>`+(P.heater?`<path${id("hz")} class="ln" d="M-32 50l8-8 8 8 8-8 8 8 8-8 8 8 8-8"/>`:"")+lab(74)+val(87)}
 case"cstr":{const L=clamp(u.s&&u.s.V!==undefined?u.s.V/vmax(u)*100:P.L0,0,100)*1.14,sh="M-40 -42A40 18 0 0 1 40 -42V38A40 16 0 0 1 -40 38Z",cid="cl-"+(live?u.id:"x"+(++clipN));
  return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="M-40 -32H-50V40A50 20 0 0 0 50 40V-32H40"/><path class="eq" d="${sh}"/><rect${id("lq")} clip-path="url(#${cid})" x="-40" y="${54-L}" width="80" height="${L}" class="fluid"/><path class="eq2" d="${sh}"/><path class="ln" d="M-30 -60V-54M30 -60V-54M-50 -40H-40"/><path class="ln" d="M0 -70V22M-14 22h28M-14 16v12M14 16v12"/><rect${id("pb")} x="-7" y="-78" width="14" height="9" rx="2" class="eq"/>`+lab(76)+val(89)}
 case"drum":
  if(P.style==="h")return`<path class="ln" d="M-30 -25H-24M-30 25H-24M30 -25H24M30 25H24"/><rect class="eq" x="-24" y="-28" width="48" height="56" rx="20"/>`+lab(42)+val(55);
  if(P.style==="s")return`<path class="ln" d="M-30 -25H-20M-30 25H-20M30 -25H20M30 25H20M-18 18L-24 50M18 18L24 50"/><circle class="eq" r="28"/>`+lab(64)+val(77);
  return`<rect class="eq" x="-30" y="-50" width="60" height="100" rx="26"/>`+lab(64)+val(77);
 case"mixer":return`<circle class="eq" r="11"/><path class="ln" d="M-6 0H6M0 -6V6"/>`+lab(25,"mut");
 case"splitter":return`<circle class="eq" r="11"/><path class="ln" d="M-6 -2H6M0 -2V6"/>`+lab(25,"mut");
 case"valve":{
  if(st==="orifice")return`<path class="ln" d="M-14 0H-4M4 0H14"/><path class="ln" d="M-4 -11V11M4 -11V11" stroke-width="2.2"/>`+lab(24)+val(36);
  if(st==="check")return`<path${id("vb")} class="eq" d="${BODY}"/><path d="M0 0L14 -9V9Z" class="fk"/><path class="ln" d="M0 -12V12"/>`+lab(22)+val(34);
  let top=HAND,mid="";
  if(!st||st==="globe"||st==="butterfly")top=DIAPH;
  if(st==="xv")top=`<path class="ln" d="M0 0V-10"/><rect class="eq" x="-8" y="-22" width="16" height="12"/><text y="-12.5" text-anchor="middle" class="ico">S</text>`;
  if(st==="diaphragm")top=`<path class="ln" d="M-9 -9a9 7 0 0 1 18 0"/>`+HAND;
  if(st==="hand")mid=`<circle r="3.5" class="fk"/>`;
  if(st==="ball")mid=`<circle r="4.5" class="eq"/>`;
  if(st==="plug")mid=`<rect x="-3.5" y="-3.5" width="7" height="7" class="fk"/>`;
  if(st==="needle")mid=`<path d="M-3 -6L3 -6L0 2Z" class="fk"/>`;
  if(st==="butterfly")mid=`<path class="ln" d="M-5 6L5 -6"/><circle r="2" class="fk"/>`;
  return body+mid+top+lab(22)+val(34)}
 case"psv":{
  if(st==="rd")return`<path class="ln" d="M-14 0H-4M4 0H14"/><path class="ln" d="M-4 -11V11"/><path class="ln" d="M4 -11V11"/><path${id("vb")} class="ln" d="M-3 -9Q7 0 -3 9" stroke-width="1.8"/>`+lab(24)+val(36);
  if(st==="bpr"||st==="prv"){const x=st==="bpr"?-22:22;return body+DIAPH+`<path class="sgl" d="M${x/2} -16H${x}V-2"/>`+lab(22)+val(34)}
  return`<path${id("vb")} class="eq" d="M-14 -9V9L0 0Z M0 0L-9 12H9Z" stroke-linejoin="round"/><path class="ln" d="M0 0L14 0"/><path class="ln" d="M0 -2V-6l-5-2 10-3-10-3 10-3-5-2V-22"/>`+lab(25)+val(37)}
 case"pump":
  if(st==="pd")return`<path class="ln" d="M-9 10L-13 18H13L9 10"/><circle${id("pb")} r="14" class="eq"/><circle r="4" class="eq2" cx="-4"/><circle r="4" class="eq2" cx="4"/>`+lab(31)+val(43);
  return`<path class="ln" d="M-9 10L-13 18H13L9 10"/><circle${id("pb")} r="14" class="eq"/><path d="M-5 -7L8 0L-5 7Z" class="impt"/>`+lab(31)+val(43);
 case"comp":
  if(st==="fan")return`<circle${id("pb")} r="15" class="eq"/><path class="ln" d="M0 0L-4 -12A12 12 0 0 1 8 -9ZM0 0L12 4A12 12 0 0 1 4 12ZM0 0L-9 8A12 12 0 0 1 -12 -4Z"/>`+lab(29)+val(41);
  return`<path${id("pb")} class="eq" d="M-16 -15L16 -7V7L-16 15Z" stroke-linejoin="round"/>`+lab(29)+val(41);
 case"hx":
  if(st==="plate")return`<path class="ln" d="M-30 0H-20M20 0H30M15 -15V-12M-15 15V12"/><rect class="eq" x="-20" y="-12" width="40" height="24"/><path class="ln" d="M-12 -12V12M-6 -12V12M0 -12V12M6 -12V12M12 -12V12" stroke-width="1"/>`+lab(31)+val(43);
  return`<rect class="eq" x="-30" y="-15" width="60" height="30" rx="14"/><path class="ln" d="M-30 0H-20L-15 -8L-5 8L5 -8L15 8L20 0H30"/><path class="ln" d="M15 -15V-19M-15 15V19"/>`+lab(31)+val(43);
 case"heater":
  if(st==="steam")return`<rect class="eq" x="-20" y="-12" width="40" height="24" rx="3"/><path${id("hz")} class="ln" d="M-14 0c0-8 6-8 6 0s6 8 6 0 6-8 6 0 6 8 6 0"/><text y="-3" x="13" class="mtag">S</text>`+lab(26)+val(38);
  return`<rect class="eq" x="-20" y="-12" width="40" height="24" rx="3"/><path${id("hz")} class="ln" d="M-15 6l5-12 5 12 5-12 5 12 5-12 5 12"/>`+lab(26)+val(38);
 case"furnace":return`<path class="eq" d="M-24 30V-8L-10 -24H10L24 -8V30Z"/><rect class="eq" x="-5" y="-34" width="10" height="10"/><path class="ln" d="M-14 18V-2H-6V18H2V-2H10V18" stroke-width="1.2"/><path${id("fz")} class="ln" d="M-10 28q3-8 0-12q6 5 3 12M6 28q3-8 0-12q6 5 3 12"/>`+lab(44)+val(56);
 case"cooler":
  if(st==="air")return`<path class="ln" d="M-16 0H-14M14 0H16"/><rect class="eq" x="-14" y="-4" width="28" height="14"/><path class="ln" d="M-10 3H10" stroke-dasharray="3 2"/><circle class="eq2" cy="-11" r="6"/><path class="ln" d="M-5 -11H5M0 -16V-6" stroke-width="1"/>`+lab(28)+val(40);
  return`<circle class="eq" r="16"/><path class="ln" d="M0 16V10l-8-5 16-5-16-5 8-5V-16"/>`+lab(30)+val(42);
 case"filter":return`<path class="ln" d="M-14 0H-9M9 0H14"/><rect class="eq" x="-9" y="-8" width="18" height="16"/><path class="ln" d="M-6 -8L6 8" stroke-dasharray="2 2"/>`+lab(24)+val(36);
 case"tx":return`<circle class="eq" r="14"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">${esc(t0)}</text>`:`<text y="-3" text-anchor="middle" class="ico">${esc(t0)}</text><text y="10" text-anchor="middle" class="ino">${esc(t1)}</text>`)+val(-20);
 case"pid":case"hic":return`<rect x="-18" y="-18" width="36" height="36" class="eq" stroke-width="1.3"/><circle r="17" class="eq2"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">${u.type==="pid"?"PID":"HIC"}</text>`:`<path class="ln" d="M-17 0H17" stroke-width="1"/><text y="-4" text-anchor="middle" class="ico">${esc(t0)}</text><text y="11" text-anchor="middle" class="ino">${esc(t1)}</text>`)+val(32)+(icon?"":`<text class="mut"${live?` id="vm-${u.id}"`:""} y="44" text-anchor="middle"></text>`);
 case"trip":if(P.role==="ilk")return`<path${id("vb")} class="eq" d="M0 -16L16 0L0 16L-16 0Z"/><text y="4" text-anchor="middle" class="ico">I</text>`+lab(29,"mut")+val(41);return`<rect x="-16" y="-16" width="32" height="32" class="eq"/><path class="eq2" d="M0 -15L15 0L0 15L-15 0Z"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">SIS</text>`:`<text y="0" text-anchor="middle" class="ico sm">${esc(t0)}</text><text y="8.5" text-anchor="middle" class="ino">${esc(t1)}</text>`)+lab(29,"mut")+val(41);
 case"esd":return`<rect${id("vb")} x="-16" y="-16" width="32" height="32" rx="16" class="eq"/><text y="3.5" text-anchor="middle" class="ico">ESD</text>`+lab(29,"mut")+val(41);
 case"gen":return`<rect class="eq" x="-40" y="-30" width="80" height="60" rx="3" stroke-dasharray="${icon?"none":"7 3"}"/><text y="4" text-anchor="middle" class="lbl fl">${esc(icon?"":String(P.txt||"").slice(0,16))}</text>`+lab(44);
 case"note":{const z=icon?22:+P.size||14,L=icon?["Text"]:String(P.txt||"").split("\n");return`<text class="ntx" font-size="${z}" text-anchor="middle">${L.map((t,i)=>`<tspan x="0" y="${((i-(L.length-1)/2)*1.3+.35)*z}">${esc(t)||" "}</tspan>`).join("")}</text>`}
 case"area":{const w=+P.w||240,h=+P.h||160;return`<rect class="area" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}"${icon?` stroke-width="6"`:""}/>`+(icon||!P.txt?"":`<text class="atx" x="${-w/2+8}" y="${-h/2+17}">${esc(P.txt)}</text>`)}
 case"arrow":{const w=(+P.w||100)/2;return`<g transform="rotate(${+P.rot||0})"><path class="arw" d="M${-w} 0H${w-9}"/><path class="fk" d="M${w} 0L${w-12} -5V5Z"/></g>`+(icon||!P.txt?"":`<text class="mut" y="-8" text-anchor="middle">${esc(P.txt)}</text>`)}
 default:{const g={sum:"Σ",gain:"K",ratio:"×",split:"SR",diff:"Δ",ll:"f(t)",logic:{AND:"&",OR:"≥1",NOT:"1",LATCH:"SR",DLY:"t"}[P.fn]||"&",sel:P.fn==="LS"?"<":">"}[u.type]||"?";return`<rect x="-14" y="-14" width="28" height="28" rx="4" class="blk"/><text y="5" text-anchor="middle" font-size="${g.length>1?10:14}" font-weight="700" class="blkt">${esc(g)}</text>`+lab(27,"mut")+val(39)}}}
