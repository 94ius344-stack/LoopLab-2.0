/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
import { clamp, vmax } from "../engine.js";
/* ISA-style symbols. Colours come from CSS classes (css/style.css → tokens.css). The parts that show a state carry an id
   (pb-, vb-, fb-, fz-, hz-) and get data-st from canvas.js setS. Port positions are those of core/types.js: change a drawing, never a port. */
import { materialOf, DESTS } from "../core/materials.js";
import { scaleOf, levelOf } from "../core/types.js";
import { liquidPath } from "./fluid-look.js";
const bub=(live,id)=>live?`<g id="bb-${id}" class="bubbles"></g>`:"";
export const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const numOf=tag=>{const m=/^([A-Za-z]+)-?(.*)$/.exec(tag||"");return m?[m[1],m[2]]:[String(tag||""),""]};
const BODY="M-14 -9V9L14 -9V9Z";
/** Liquid in a tank symbol of another shape: half width, bottom y, px per % of level. */
export const tankLook=u=>{const s=u.p.shape;return s==="h"?{w:40,yb:28,k:0.56}:s==="s"?{w:40,yb:40,k:0.8}:s==="c"?{w:40,yb:60,k:1.2}:null};
const HAND=`<path class="ln" d="M0 0V-14M-8 -14H8"/>`;
const DIAPH=`<path class="ln" d="M0 0V-12"/><path class="eq" d="M-10 -12a10 8 0 0 1 20 0z"/>`;
let clipN=0;
/** A unit's symbol, drawn at its symbol size (scaleOf). */
export function unitSvg(u,live,icon,sheet){const s=icon?1:scaleOf(u),r=symbolSvg(u,live,icon,sheet);return s===1?r:`<g transform="scale(${s})">${r}</g>`}
function symbolSvg(u,live,icon,sheet){const id=k=>live?` id="${k}-${u.id}"`:"";const f=u.flip?-1:1;const[t0,t1]=numOf(u.tag);const P=u.p||{},st=P.st||"";
 const lab=(y,cls)=>icon?"":`<text class="${cls||"lbl"}" y="${y}" text-anchor="middle">${esc(u.tag)}</text>`;
 const val=y=>icon?"":`<text class="val"${live?` id="vt-${u.id}"`:""} y="${y}" text-anchor="middle"></text>`;
 const tagIn=(y0,sz)=>icon?`<text y="3.5" text-anchor="middle" class="ico">${esc(t0)}</text>`:`<text y="${y0}" text-anchor="middle" class="ico">${esc(t0)}</text><text y="${y0+10}" text-anchor="middle" class="ino">${esc(t1)}</text>`;
 const body=`<path${id("vb")} d="${BODY}" class="eq" stroke-linejoin="round"/>`;
 switch(u.type){
 case"feed":case"product":{const lbl=icon?(P.ico||(u.type==="feed"?"IN":"OUT")):u.tag;return`<path class="eq" transform="scale(${f},1)" d="M-30 -12H16L30 0L16 12H-30Z"/><text class="${icon?"ico":"lbl fl"}" x="${-6*f}" y="3.5" text-anchor="middle">${esc(lbl)}</text>`+(()=>{const m=icon?"":u.type==="feed"?materialOf(u).s:P.dest?DESTS[P.dest]||"":"";return m?`<text class="mut mat" y="25" text-anchor="middle">${esc(m)}</text>`+val(38):val(26)})()}
 case"tank":{const L=clamp(u.s&&u.s.V!==undefined?levelOf(u):P.L0,0,100)*(P.style==="reactor"?1.18:1.08);
  if(P.style!=="reactor"&&P.shape&&P.shape!=="v"){const k=tankLook(u),sh=P.shape==="h"?"M-12 -28H12A28 28 0 0 1 12 28H-12A28 28 0 0 1 -12 -28Z":P.shape==="s"?"M-40 0A40 40 0 1 1 40 0A40 40 0 1 1 -40 0Z":"M-40 -60H40V0L0 60L-40 0Z",cid="cl-"+(live?u.id:"x"+(++clipN)),Lk=clamp(u.s&&u.s.V!==undefined?levelOf(u):P.L0,0,100)*k.k;
   const noz=P.shape==="h"?"M-20 -60V-26M20 -60V-26M-40 -30V-14M40 -30V-14M0 60V28M40 40H24V22M-20 60V27M20 60V27M-30 22L-34 46M30 22L34 46":P.shape==="s"?"M-20 -60V-35M20 -60V-35M-40 -30H-30M40 -30H30M0 60V40M40 40H25M-20 60V35M20 60V35M-28 28L-36 58M28 28L36 58":"M-20 -60V-56M20 -60V-56M0 60V56M40 40H20M-20 60V30M20 60V30";
   return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="${sh}"/><g clip-path="url(#${cid})"><path${id("lq")} d="${liquidPath(-k.w,k.w,k.yb,Lk)}" class="fluid fsurf"/>${bub(live,u.id)}</g><path class="eq2" d="${sh}"/><path class="ln" d="${noz}"/>`+(P.closed?`<path class="ln" d="M0 ${P.shape==="h"?-28:P.shape==="s"?-40:-60}v-10M-6 ${P.shape==="h"?-38:P.shape==="s"?-50:-70}H6" stroke-width=".9"/>`:"")+(P.heater?`<path${id("hz")} class="ln" d="M-24 ${k.yb-8}l8-8 8 8 8-8 8 8 8-8 8 8"/>`:"")+lab(74)+val(87)}
  if(P.style==="reactor"){const sh="M-40 -42A40 18 0 0 1 40 -42V42A40 18 0 0 1 -40 42Z",cid="cl-"+(live?u.id:"x"+(++clipN));
   return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="${sh}"/><g clip-path="url(#${cid})"><path${id("lq")} d="${liquidPath(-40,40,59,L)}" class="fluid fsurf"/>${bub(live,u.id)}</g><path class="eq2" d="${sh}"/>`+
   (P.heater?`<path${id("hz")} class="ln" d="M-46 -30V46M46 -30V46" stroke-width="3"/>`:"")+`<path class="ln" d="M0 -70V22M-14 22h28M-14 16v12M14 16v12"/><rect x="-7" y="-78" width="14" height="9" rx="2" class="eq"/>`+lab(76)+val(89)}
  return`<path class="eq" d="M-40 -50L0 -60L40 -50V60H-40Z"/><path${id("lq")} d="${liquidPath(-39.2,39.2,59,L)}" class="fluid fsurf"/>${bub(live,u.id)}<path class="eq2" d="M-40 -50L0 -60L40 -50V60H-40Z"/><path class="eq2" d="M-40 -50H40" stroke-width=".8" opacity=".6"/><path class="ln" d="M-20 -60V-54M20 -60V-54M-26 60V64M26 60V64"/>`+(P.closed?`<path class="ln" d="M0 -60V-70M-6 -70H6" stroke-width=".9"/>`:"")+(P.heater?`<path${id("hz")} class="ln" d="M-32 50l8-8 8 8 8-8 8 8 8-8 8 8 8-8"/>`:"")+lab(74)+val(87)}
 case"cstr":{const L=clamp(u.s&&u.s.V!==undefined?u.s.V/vmax(u)*100:P.L0,0,100)*1.14,sh="M-40 -42A40 18 0 0 1 40 -42V38A40 16 0 0 1 -40 38Z",cid="cl-"+(live?u.id:"x"+(++clipN));
  return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="M-40 -32H-50V40A50 20 0 0 0 50 40V-32H40"/><path class="eq" d="${sh}"/><g clip-path="url(#${cid})"><path${id("lq")} d="${liquidPath(-40,40,54,L)}" class="fluid fsurf"/>${bub(live,u.id)}</g><path class="eq2" d="${sh}"/><path class="ln" d="M-30 -60V-54M30 -60V-54M-50 -40H-40"/><path class="ln" d="M0 -70V22M-14 22h28M-14 16v12M14 16v12"/><rect${id("pb")} x="-7" y="-78" width="14" height="9" rx="2" class="eq"/>`+lab(76)+val(89)}
 case"column":{const LB=clamp(u.s&&u.s.LB!==undefined?u.s.LB:P.L0,0,100),LD=clamp(u.s&&u.s.LD!==undefined?u.s.LD:P.D0,0,100),sh="M-20 -104A20 14 0 0 1 20 -104V96A20 14 0 0 1 -20 96Z",cid="cl-"+(live?u.id:"x"+(++clipN));
  let tr="";for(let k=0;k<8;k++){const y=-88+k*20;tr+=k%2?`M20 ${y}H-8M-8 ${y}V${y+9}`:`M-20 ${y}H8M8 ${y}V${y+9}`}
  return`<clipPath id="${cid}"><path d="${sh}"/></clipPath><path class="eq" d="${sh}"/><g clip-path="url(#${cid})"><path${id("lq")} d="${liquidPath(-20,20,110,LB*0.3)}" class="fluid fsurf"/></g><path class="eq2" d="${sh}"/><path class="ln" d="${tr}" stroke-width=".9"/>`+
   `<path class="ln" d="M-40 0H-20M0 110V130M0 -118V-126H50V-109M50 -91V-59M80 -110H59M60 -41V-26M60 -14V-8H28V-96H20M80 -20H67M-20 86H-30V92M-30 108V118H-8V110M-40 100H-38"/>`+
   `<circle class="eq" cx="50" cy="-100" r="9"/><path class="ln" d="M43 -104l4 4-4 4M50 -104l4 4-4 4" stroke-width=".8"/><rect class="eq" x="36" y="-59" width="44" height="18" rx="9"/><rect${id("ld")} class="fluid" x="37" y="${-42-16*LD/100}" width="42" height="${16*LD/100}" rx="4"/>`+
   `<path class="eq" d="M54 -26L66 -14V-26L54 -14Z"/><rect class="eq" x="-38" y="92" width="16" height="16" rx="3"/><path class="ln" d="M-35 104l3-6 3 6 3-6 3 6" stroke-width=".8"/>`+lab(150)+val(163)}
 case"drum":
  if(P.style==="h")return`<path class="ln" d="M-30 -25H-24M-30 25H-24M30 -25H24M30 25H24"/><rect class="eq" x="-24" y="-28" width="48" height="56" rx="20"/>`+lab(42)+val(55);
  if(P.style==="s")return`<path class="ln" d="M-30 -25H-20M-30 25H-20M30 -25H20M30 25H20M-18 18L-24 50M18 18L24 50"/><circle class="eq" r="28"/>`+lab(64)+val(77);
  return`<rect class="eq" x="-30" y="-50" width="60" height="100" rx="26"/><path class="eq2" d="M-30 -26H30M-30 26H30" stroke-width=".8" opacity=".6"/>`+lab(64)+val(77);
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
  if(st==="pd")return`<path class="eq" d="M-9 10L-14 18H14L9 10Z"/><g${id("pb")}><circle r="14" class="eq"/><circle r="4" class="eq2" cx="-4"/><circle r="4" class="eq2" cx="4"/></g>`+lab(31)+val(43);
  return`<path class="eq" d="M-9 10L-14 18H14L9 10Z"/><g${id("pb")}><circle r="14" class="eq"/><path class="eq2" d="M14 0H9" stroke-width="2"/><path d="M-5 -7.5L8.5 0L-5 7.5Z" class="impt"/></g>`+lab(31)+val(43);
 case"comp":
  if(st==="fan")return`<g${id("pb")}><circle r="15" class="eq"/><path class="ln" d="M0 0L-4 -12A12 12 0 0 1 8 -9ZM0 0L12 4A12 12 0 0 1 4 12ZM0 0L-9 8A12 12 0 0 1 -12 -4Z"/></g>`+lab(29)+val(41);
  return`<g${id("pb")}><path class="eq" d="M-16 -15L16 -7V7L-16 15Z" stroke-linejoin="round"/><path class="eq2" d="M-16 0H16" stroke-width=".8" opacity=".6"/></g>`+lab(29)+val(41);
 case"ctower":{const L=clamp(u.s&&u.s.lvl!==undefined?u.s.lvl:P.L0,0,100)*0.18,cid="cl-"+(live?u.id:"x"+(++clipN));return`<path class="eq" d="M-30 -40H30L38 42H-38Z"/><path class="eq" d="M-40 42H40V60H-40Z"/><clipPath id="${cid}"><path d="M-40 42H40V60H-40Z"/></clipPath><g clip-path="url(#${cid})"><path${id("lq")} d="${liquidPath(-40,40,60,L)}" class="fluid fsurf"/></g><path class="eq2" d="M-40 42H40V60H-40Z"/><path class="ln" d="M-16 -40V-52H16V-40M-20 -60V-30M-26 -30H26M-32 -10L32 -10M-33 0L33 0M-34 10L34 10" stroke-width=".9"/><path${id("fan")} class="ln" d="M-14 -52Q0 -60 14 -52"/><path class="ln" d="M-40 30H-36M40 45H38M40 -50H16" stroke-width=".9"/>`+lab(74)+val(87)}
 case"pfr":return`<rect class="eq" x="-44" y="-13" width="88" height="26" rx="12"/><path class="eq2" d="M-34 -11V11M34 -11V11" stroke-width=".9"/><path class="ln" d="M-50 0H-44M44 0H50M-32 -5H32M-32 0H32M-32 5H32" stroke-width=".9"/><path class="ln" d="M30 -13V-16M-30 13V16" />`+lab(29)+val(41);
 case"hx":
  if(st==="plate")return`<path class="ln" d="M-30 0H-20M20 0H30M15 -15V-12M-15 15V12"/><rect class="eq" x="-20" y="-12" width="40" height="24"/><path class="ln" d="M-12 -12V12M-6 -12V12M0 -12V12M6 -12V12M12 -12V12" stroke-width="1"/>`+lab(31)+val(43);
  return`<rect class="eq" x="-30" y="-15" width="60" height="30" rx="14"/><path class="eq2" d="M-21 -12.5V12.5M21 -12.5V12.5" stroke-width=".9"/><path class="ln" d="M-30 0H-20L-15 -8L-5 8L5 -8L15 8L20 0H30"/><path class="ln" d="M15 -15V-19M-15 15V19"/>`+lab(31)+val(43);
 case"heater":
  if(st==="steam")return`<rect class="eq" x="-20" y="-12" width="40" height="24" rx="3"/><path${id("hz")} class="ln" d="M-14 0c0-8 6-8 6 0s6 8 6 0 6-8 6 0 6 8 6 0"/><text y="-3" x="13" class="mtag">S</text>`+lab(26)+val(38);
  return`<rect class="eq" x="-20" y="-12" width="40" height="24" rx="3"/><path${id("hz")} class="ln" d="M-15 6l5-12 5 12 5-12 5 12 5-12 5 12"/>`+lab(26)+val(38);
 case"furnace":return`<g${id("fb")}><path class="eq" d="M-24 30V-8L-10 -22H10L24 -8V30Z"/><rect class="eq" x="-5" y="-34" width="10" height="12"/></g><path class="ln" d="M-24 18H-16V-6H-8V12H0V-6H8V12H16V-12H24" stroke-width="1.2"/><g${id("fz")}><path class="flm" d="M-10 29c-3.5-3-1.5-6.5 0-10c1.5 3.5 3.5 7 0 10ZM0 29c-4-3.5-1.5-8 0-12c1.5 4 4 8.5 0 12ZM10 29c-3.5-3-1.5-6.5 0-10c1.5 3.5 3.5 7 0 10Z"/></g>`+lab(44)+val(56);
 case"cooler":
  if(st==="air")return`<path class="ln" d="M-16 0H-14M14 0H16"/><rect class="eq" x="-14" y="-4" width="28" height="14"/><path class="ln" d="M-10 3H10" stroke-dasharray="3 2"/><circle class="eq2" cy="-11" r="6"/><path class="ln" d="M-5 -11H5M0 -16V-6" stroke-width="1"/>`+lab(28)+val(40);
  return`<circle class="eq" r="16"/><path class="ln" d="M0 16V10l-8-5 16-5-16-5 8-5V-16"/>`+lab(30)+val(42);
 case"filter":return`<path class="ln" d="M-14 0H-9M9 0H14"/><path class="eq" d="M-9 -5H9V5H-9Z"/><path class="eq" d="M-3 5L4 12H9L2 5Z"/><path class="ln" d="M-1 5L5 11" stroke-width=".9" stroke-dasharray="1.5 1.5"/>`+lab(24)+val(36);
 case"tx":return`<circle class="eq" r="14"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">${esc(t0)}</text>`:`<text y="-3" text-anchor="middle" class="ico">${esc(t0)}</text><text y="10" text-anchor="middle" class="ino">${esc(t1)}</text>`)+val(-20);
 case"pid":case"hic":return`<rect x="-18" y="-18" width="36" height="36" class="eq" stroke-width="1.3"/><circle r="17" class="eq2"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">${u.type==="pid"?"PID":"HIC"}</text>`:`<path class="ln" d="M-17 0H17" stroke-width="1"/><text y="-4" text-anchor="middle" class="ico">${esc(t0)}</text><text y="11" text-anchor="middle" class="ino">${esc(t1)}</text>`)+val(32)+(icon?"":`<text class="mut"${live?` id="vm-${u.id}"`:""} y="44" text-anchor="middle"></text>`);
 case"trip":if(P.role==="ilk")return`<path${id("vb")} class="eq" d="M0 -16L16 0L0 16L-16 0Z"/><text y="4" text-anchor="middle" class="ico">I</text>`+lab(29,"mut")+val(41);return`<rect${id("vb")} x="-16" y="-16" width="32" height="32" class="eq"/><path class="eq2" d="M0 -15L15 0L0 15L-15 0Z"/>`+(icon?`<text y="3.5" text-anchor="middle" class="ico">SIS</text>`:`<text y="0" text-anchor="middle" class="ico sm">${esc(t0)}</text><text y="8.5" text-anchor="middle" class="ino">${esc(t1)}</text>`)+lab(29,"mut")+val(41);
 case"esd":return`<rect${id("vb")} x="-16" y="-16" width="32" height="32" rx="16" class="eq"/><text y="3.5" text-anchor="middle" class="ico">ESD</text>`+lab(29,"mut")+val(41);
 case"gen":return`<rect class="eq" x="-40" y="-30" width="80" height="60" rx="3" stroke-dasharray="${icon?"none":"7 3"}"/><text y="4" text-anchor="middle" class="lbl fl">${esc(icon?"":String(P.txt||"").slice(0,16))}</text>`+lab(44);
 case"note":{const z=icon?22:+P.size||14,L=icon?["Text"]:String(P.txt||"").split("\n");return`<text class="ntx" font-size="${z}" text-anchor="middle">${L.map((t,i)=>`<tspan x="0" y="${((i-(L.length-1)/2)*1.3+.35)*z}">${esc(t)||" "}</tspan>`).join("")}</text>`}
 case"area":{const w=+P.w||240,h=+P.h||160;return`<rect class="area" x="${-w/2}" y="${-h/2}" width="${w}" height="${h}"${icon?` stroke-width="6"`:""}/>`+(icon||!P.txt?"":`<text class="atx" x="${-w/2+8}" y="${-h/2+17}">${esc(P.txt)}</text>`)}
 case"arrow":{const w=(+P.w||100)/2;return`<g transform="rotate(${+P.rot||0})"><path class="arw" d="M${-w} 0H${w-9}"/><path class="fk" d="M${w} 0L${w-12} -5V5Z"/></g>`+(icon||!P.txt?"":`<text class="mut" y="-8" text-anchor="middle">${esc(P.txt)}</text>`)}
 case"wave":return`<rect${id("vb")} x="-14" y="-14" width="28" height="28" rx="4" class="blk"/><path class="blkt" fill="none" stroke="currentColor" stroke-width="1.6" d="M-9 0C-6 -10 -3 -10 0 0S6 10 9 0"/>`+lab(27,"mut")+val(39);
 case"onoff":return`<rect${id("vb")} x="-14" y="-14" width="28" height="28" rx="4" class="blk"/><path class="blkt" fill="none" stroke="currentColor" stroke-width="1.4" d="M-10 6H3V-6M-3 6V-6H10"/>`+lab(27,"mut")+val(39);
 default:{const g={sum:"Σ",gain:"K",ratio:"×",split:"SR",diff:"Δ",ll:"f(t)",dead:"θ",rlim:"d/dt",logic:{AND:"&",OR:"≥1",NOT:"1",LATCH:"SR",DLY:"t"}[P.fn]||"&",sel:P.fn==="LS"?"<":">"}[u.type]||"?";return`<rect${id("vb")} x="-14" y="-14" width="28" height="28" rx="4" class="blk"/><text y="5" text-anchor="middle" font-size="${g.length>1?10:14}" font-weight="700" class="blkt">${esc(g)}</text>`+lab(27,"mut")+val(39)}}}
