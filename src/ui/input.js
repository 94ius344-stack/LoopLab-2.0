/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Canvas pointer input: select (click, Ctrl/Shift+click, rectangle over units, pipes and signals), drag one or many
   units, move nozzles, pan (middle or right button; touch), pinch, wheel zoom. Keyboard shortcuts are handled centrally (shell.js → commands). */
import { clamp, unitBy, boxOf, attachNearest, boxFor, portOf, ports, route, segHits, hasNozzles, shellAt } from "../engine.js";
import { ui, $, mobile, building, cv, settings } from "./state.js";
import { applyCam, whyNot, isFree } from "./canvas.js";
import { snap, changed, select, selectedUnits, selectedLinks, toggleSel, toggleLink, setSel, toWorld } from "./edit.js";
import { pill, pickTap, handlePort, dropOpen, freshRange } from "./build.js";
import { inRect } from "../app/arrange.js";
import { poke } from "./registry.js";
import { editable, editWhy } from "./access.js";
import { openSpec } from "./stream-spec.js";
import { toast } from "./sheets.js";
let last={id:"",t:0};

export const ptrs=new Map();let drag=null,pan=null,pinch=null,portDown=null,box=null,noz=null,panned=false;
/** Position on the snap grid chosen in Settings. */
const grid=v=>{const g=settings.get("snapStep");return Math.round(v/g)*g};
export function zoomAt(cx,cy,k,c0){const r=cv.getBoundingClientRect();const wx=(cx-r.left-c0.x)/c0.k,wy=(cy-r.top-c0.y)/c0.k;ui.cam={k,x:cx-r.left-wx*k,y:cy-r.top-wy*k};applyCam();if(building())ui.dirty=true;poke()}
export function zoomBy(f){const r=cv.getBoundingClientRect();zoomAt(r.left+r.width/2,r.top+r.height/2,clamp(ui.cam.k*f,0.25,3),ui.cam)}
const boxes=()=>ui.fs.units.map(u=>{const b=boxFor(u),f=u.flip?-1:1;return{id:u.id,x:u.x,y:u.y,box:[Math.min(b[0]*f,b[2]*f),b[1],Math.max(b[0]*f,b[2]*f),b[3]]}});
function drawBand(){const r=$("band");if(!box){r.setAttribute("width",0);r.setAttribute("height",0);return}const a=toWorld(box.x0,box.y0),b=toWorld(box.x1,box.y1),t=`translate(${ui.cam.x} ${ui.cam.y}) scale(${ui.cam.k})`;
 r.setAttribute("transform",t);r.setAttribute("x",Math.min(a.x,b.x));r.setAttribute("y",Math.min(a.y,b.y));r.setAttribute("width",Math.abs(a.x-b.x));r.setAttribute("height",Math.abs(a.y-b.y))}
/* Pipes and signals crossed by a rectangle. */
function linksIn(r){const B=[Math.min(r.x0,r.x1),Math.min(r.y0,r.y1),Math.max(r.x0,r.x1),Math.max(r.y0,r.y1)];return[...ui.fs.streams,...ui.fs.signals].filter(s=>{const p=route(ui.fs,s.a,s.b);for(let i=0;i<p.length-1;i++)if(segHits(p[i].x,p[i].y,p[i+1].x,p[i+1].y,B))return true;return false}).map(s=>s.id)}
/* An area is selected when the rectangle crosses its border or holds all of it, not from inside it. */
const unitsIn=r=>{const x0=Math.min(r.x0,r.x1),y0=Math.min(r.y0,r.y1),x1=Math.max(r.x0,r.x1),y1=Math.max(r.y0,r.y1);return inRect(boxes(),r).filter(id=>{const u=unitBy(ui.fs,id);if(u.type!=="area")return true;const b=boxOf(u);return!(x0>b[0]&&x1<b[2]&&y0>b[1]&&y1<b[3])})};
/* Lines through units that are level with the one being moved. */
function drawGuides(u){if(!settings.get("guides")){return}const o=ui.fs.units.filter(x=>!drag.group.includes(x)&&x.type!=="area"),v=o.filter(x=>x.x===u.x),h=o.filter(x=>x.y===u.y);let s="";
 if(v.length){const Y=[u.y,...v.map(x=>x.y)];s+=`<line class="gd" x1="${u.x}" x2="${u.x}" y1="${Math.min(...Y)-30}" y2="${Math.max(...Y)+30}"/>`}if(h.length){const X=[u.x,...h.map(x=>x.x)];s+=`<line class="gd" y1="${u.y}" y2="${u.y}" x1="${Math.min(...X)-30}" x2="${Math.max(...X)+30}"/>`}$("ghost").innerHTML=s}
cv.addEventListener("contextmenu",e=>{if(panned){panned=false;e.preventDefault();e.stopImmediatePropagation()}},true);
cv.addEventListener("pointerdown",e=>{if(!ui.fs)return;if(e.pointerType==="mouse")ptrs.clear();panned=false;
 if(e.button===1||e.button===2){if(e.button===1)e.preventDefault();ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});pan={x:e.clientX,y:e.clientY,cx:ui.cam.x,cy:ui.cam.y,moved:false,btn:e.button};return}try{cv.setPointerCapture(e.pointerId)}catch(_){}ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,c:{...ui.cam}};drag=null;pan=null;box=null;return}
 const t=e.target,multi=e.ctrlKey||e.metaKey||e.shiftKey;
 if(ui.pick){pan={x:e.clientX,y:e.clientY,cx:ui.cam.x,cy:ui.cam.y,moved:false,tap:t};return}
 const pt=t.closest("[data-pt]");if(pt&&editable()){const[a,b]=pt.dataset.pt.split("|");if(ui.noz&&!ui.connecting){const u=unitBy(ui.fs,a),w=editWhy(u);if(w){toast(w,"w");return}noz={u,n:b,moved:false};return}const was=ui.connecting;handlePort(a,b);if(!was&&ui.connecting)portDown={u:a,n:b,sx:e.clientX,sy:e.clientY,moved:false};return}
 const un=t.closest("[data-u]");if(un){const u=unitBy(ui.fs,un.dataset.u);if(u){
  if(multi){toggleSel(u.id);return}
  const group=selectedUnits().some(x=>x.id===u.id)&&selectedUnits().length>1?selectedUnits():[u];
  drag={u,group,start:group.map(x=>({u:x,x:x.x,y:x.y})),sx:e.clientX,sy:e.clientY,moved:false};return}}
 const st=t.closest("[data-s]");if(st){if(multi)toggleLink(st.dataset.s);else select({s:st.dataset.s});return}
 const sg=t.closest("[data-g]");if(sg){if(multi)toggleLink(sg.dataset.g);else select({g:sg.dataset.g});return}
 if(e.pointerType!=="touch"&&(e.shiftKey||settings.get("canvasDrag")==="select")){box={x0:e.clientX,y0:e.clientY,x1:e.clientX,y1:e.clientY,add:e.ctrlKey||e.metaKey||e.shiftKey,moved:false};return}
 pan={x:e.clientX,y:e.clientY,cx:ui.cam.x,cy:ui.cam.y,moved:false}});
cv.addEventListener("pointermove",e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&ptrs.size===2){const[a,b]=[...ptrs.values()];zoomAt(pinch.cx,pinch.cy,clamp(pinch.c.k*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,0.25,3),pinch.c);return}
 if(box){if(!box.moved&&Math.hypot(e.clientX-box.x0,e.clientY-box.y0)<4)return;box.moved=true;box.x1=e.clientX;box.y1=e.clientY;drawBand();return}
 if(noz){const w=toWorld(e.clientX,e.clientY);if(!noz.moved){snap();noz.moved=true}noz.u.np={...noz.u.np,[noz.n]:shellAt(noz.u,w.x,w.y)};ui.dirty=true;return}
 if(portDown){if(!portDown.moved&&Math.hypot(e.clientX-portDown.sx,e.clientY-portDown.sy)<6)return;portDown.moved=true;drawWire(e);return}
 if(drag){if(!editable()||drag.group.some(editWhy))return;const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;if(!drag.moved&&Math.hypot(dx,dy)<6)return;if(!drag.moved){snap();drag.moved=true}
  const p0=drag.start.find(s=>s.u===drag.u),mx=grid(p0.x+dx/ui.cam.k)-p0.x,my=grid(p0.y+dy/ui.cam.k)-p0.y;for(const s of drag.start){s.u.x=s.x+mx;s.u.y=s.y+my}drawGuides(drag.u);ui.dirty=true;return}   // one step for the whole group, so it keeps its shape
 if(pan){const dx=e.clientX-pan.x,dy=e.clientY-pan.y;if(!pan.moved&&Math.hypot(dx,dy)<6)return;if(!pan.moved&&pan.btn){try{cv.setPointerCapture(e.pointerId)}catch(_){}panned=pan.btn===2}pan.moved=true;ui.cam.x=pan.cx+dx;ui.cam.y=pan.cy+dy;applyCam()}});
/* rubber-band wire while a port is dragged. Port under the pointer, looking through overlays (prompt banner, ghost). */
const portAt=(x,y)=>{for(const el of document.elementsFromPoint(x,y)){const p=el.closest&&el.closest("[data-pt]");if(p)return p}return null};
/* The wire being drawn snaps to the port under the pointer: accent = will connect, red = will not (reason in the pill). */
function drawWire(e){const c=ui.connecting;if(!c)return;const u=unitBy(ui.fs,c.u),p=u&&portOf(u,c.n);if(!p)return;let w=toWorld(e.clientX,e.clientY),st="";
 const hit=portAt(e.clientX,e.clientY);
 if(hit){const[a,b]=hit.dataset.pt.split("|"),tu=unitBy(ui.fs,a),tp=tu&&portOf(tu,b);if(tp&&!(a===c.u&&b===c.n)){const why=whyNot(c,tu,tp);w={x:tp.x,y:tp.y};st=why?" bad":" good";$("pillT").textContent=why||"Release to connect"}}
 else pill();
 $("ghost").innerHTML=`<line class="wire ${c.k}${st}" x1="${p.x}" y1="${p.y}" x2="${w.x}" y2="${w.y}"/>`}
/* Hold Ctrl while the sheet can be edited to show every port. */
const setNoz=on=>{on=!!(on&&ui.fs&&editable()&&$("sheet").classList.contains("on"));if((ui.noz===true)!==on&&!(ui.noz&&ui.noz!==true)){ui.noz=on||null;ui.dirty=true}};
const setPorts=on=>{on=!!(on&&ui.fs&&editable()&&$("sheet").classList.contains("on"));if(ui.ports!==on){ui.ports=on;ui.dirty=true}};
window.addEventListener("keydown",e=>{if(e.key==="Alt"&&ui.fs&&$("sheet").classList.contains("on")){e.preventDefault();setNoz(true);return}if(e.key==="Control"&&!e.repeat){const t=e.target;if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.isContentEditable))return;setPorts(true)}else if(!e.ctrlKey)setPorts(false)});
window.addEventListener("keyup",e=>{if(e.key==="Control")setPorts(false);if(e.key==="Alt")setNoz(false)});
window.addEventListener("blur",()=>{setPorts(false);setNoz(false)});
/* A pipe released on a vessel takes a free nozzle of the right direction and moves it to that point of the shell. */
function dropVessel(el,w){const d=el&&el.closest&&el.closest("[data-u]"),u=d&&unitBy(ui.fs,d.dataset.u),c=ui.connecting;if(!u||!c||c.k!=="p"||u.id===c.u||!hasNozzles(u))return false;
 const L=ports(u).filter(p=>p.k==="p"&&p.d!==c.d&&isFree(u,p)).sort((a,b)=>Math.hypot(a.x-w.x,a.y-w.y)-Math.hypot(b.x-w.x,b.y-w.y));if(!L.length){toast(`Every ${c.d==="out"?"inlet":"outlet"} of ${u.tag} is in use`,"w");return false}
 const n=ui.fs.streams.length;handlePort(u.id,L[0].n);if(ui.fs.streams.length===n)return false;if(!editWhy(u)&&Math.hypot(L[0].x-w.x,L[0].y-w.y)>12){u.np={...u.np,[L[0].n]:shellAt(u,w.x,w.y)};ui.dirty=true}return true}
export function pUp(e){ptrs.delete(e.pointerId);if(pinch){if(ptrs.size<2)pinch=null;return}
 if(noz){const m=noz.moved;noz=null;if(m)changed(true);return}
 if(box){const q=box;box=null;drawBand();if(!q.moved){if(ui.connecting){ui.connecting=null;ui.dirty=true;pill()}else if(!q.add&&(ui.sel||ui.msel.length||ui.noz))select(null);return}
  const a=toWorld(q.x0,q.y0),b=toWorld(q.x1,q.y1),r={x0:a.x,y0:a.y,x1:b.x,y1:b.y},u0=q.add?selectedUnits().map(u=>u.id):[],l0=q.add?selectedLinks():[];setSel([...new Set([...u0,...unitsIn(r)])],null,[...new Set([...l0,...linksIn(r)])]);return}
 if(portDown){const p0=portDown;portDown=null;$("ghost").innerHTML="";const el=document.elementFromPoint(e.clientX,e.clientY),pt=portAt(e.clientX,e.clientY);
  if(pt&&ui.connecting){const[a,b]=pt.dataset.pt.split("|");if(a!==p0.u||b!==p0.n){handlePort(a,b);if(p0.moved&&ui.connecting){ui.connecting=null;ui.dirty=true;pill()}}return}
  if(p0.moved&&ui.connecting){const w=toWorld(e.clientX,e.clientY),open=el&&el.closest&&el.closest("#cv")&&!el.closest("[data-u]");if(!(open&&dropOpen(w.x,w.y))&&!dropVessel(el,w)){ui.connecting=null;ui.dirty=true;pill()}}
  return}
 if(drag){const u=drag.u;$("ghost").innerHTML="";if(!drag.moved){select({u:u.id});const now=performance.now(),twice=last.id===u.id&&now-last.t<400;last={id:twice?"":u.id,t:now};if(twice)openSpec(u)}else{for(const s of drag.start){const x=s.u;if(x.type==="tx"){const old=x.p.tg;if(!attachNearest(ui.fs,x,x.x,x.y,200))x.p.tg=old;else if(!old)freshRange(x)}}changed(true)}drag=null}
 else if(pan){if(!pan.moved&&!pan.btn){if(pan.tap){const t=pan.tap,un=t.closest&&t.closest("[data-u]"),st=t.closest&&t.closest("[data-s]");if(un)pickTap({u:unitBy(ui.fs,un.dataset.u)});else if(st)pickTap({s:ui.fs.streams.find(x=>x.id===st.dataset.s)})}
  else if(ui.connecting){ui.connecting=null;ui.dirty=true;pill()}else if(ui.sel||ui.msel.length)select(null)}pan=null}}
cv.addEventListener("pointerup",pUp);cv.addEventListener("pointercancel",pUp);
cv.addEventListener("wheel",e=>{e.preventDefault();const zoom=e.ctrlKey||e.metaKey||settings.get("wheelZoom")==="always";
 if(zoom)zoomAt(e.clientX,e.clientY,clamp(ui.cam.k*Math.exp(-e.deltaY*0.0015),0.25,3),ui.cam);
 else{ui.cam.x-=e.shiftKey?e.deltaY:e.deltaX;ui.cam.y-=e.shiftKey?0:e.deltaY;applyCam()}},{passive:false});
export function fit(){if(!ui.fs)return;const W=cv.clientWidth,Hh=cv.clientHeight;if(!W||!Hh)return;if(!ui.fs.units.length){ui.cam={x:W/2,y:Hh/2,k:1};applyCam();poke();return}
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const u of ui.fs.units){const b=boxOf(u,24);x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]-14);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3]+30)}
 const top=!building()&&$("acts").children.length?44:10,bot=10;const k=clamp(Math.min(W/(x1-x0),(Hh-top-bot)/(y1-y0)),mobile()?0.5:0.3,1.4);ui.cam={k,x:(W-(x1-x0)*k)/2-x0*k,y:top+(Hh-top-bot-(y1-y0)*k)/2-y0*k};applyCam();ui.dirty=true;poke()}
$("zin").onclick=()=>zoomBy(1.25);
$("zout").onclick=()=>zoomBy(1/1.25);
$("zfit").onclick=fit;
