/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Flowsheet SVG rendering and live value updates. */
import { worst, almBadge } from "./alarm-ui.js";
import { TYPES, VARS, PATM, clamp, pHOf, unitBy, vmax, ports, boxOf, route, nearestOnPoly, srcOf, info, fromPct, boxFor, hasNozzles } from "../engine.js";
import { wants, openPorts, portLabel } from "../flowsheet/wiring.js";
import { unitSvg, esc, tankLook } from "./symbols.js";
import { levelOf } from "../core/types.js";
import { ui, $, fmt, pd, building, mobile, settings } from "./state.js";
import { fq, fv, un, fvU, unU } from "./units.js";
import { board, editable, linkWhy, boardLevel, boardText, command } from "./access.js";
import { inkSvg } from "./ink.js";
import { advanceLook, vesselColor, waveAmp, wavePhase, liquidPath, bubbles } from "./fluid-look.js";

/* ---------- rendering ---------- */
export function preview(f){let h="";
 for(const s of f.streams){const p=route(f,s.a,s.b);if(p.length>1)h+=`<path class="st" d="${pd(p)}"/>`}
 for(const g of f.signals){const p=route(f,g.a,g.b);if(p.length>1)h+=`<path class="sgl" d="${pd(p)}"/>`}
 for(const u of f.units)h+=`<g transform="translate(${u.x} ${u.y})">${unitSvg(u,false,false,f)}</g>`;
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const u of f.units){const b=boxOf(u,22);x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]-10);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3]+24)}
 return`<svg viewBox="${x0} ${y0} ${x1-x0} ${y1-y0}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${h}</svg>`}
export function isFree(u,p){if(p.k==="p")return!ui.fs.streams.some(s=>(s.a[0]===u.id&&s.a[1]===p.n)||(s.b[0]===u.id&&s.b[1]===p.n));return p.d==="out"?true:!ui.fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===p.n)}
export function compatible(c,u,p){return!whyNot(c,u,p)}
/** Why port p of unit u cannot take the connection being drawn (c), or "" if it can. */
export function whyNot(c,u,p){if(u.id===c.u)return"A unit cannot be piped or wired to itself";if(p.k!==c.k)return c.k==="p"?"That is a signal port · pipes join process ports":"That is a process port · signals join signal ports";
 if(p.d===c.d)return c.d==="out"?"Outlet to outlet · end on an inlet":"Inlet to inlet · start from an outlet";if(p.k==="p"&&!isFree(u,p))return"That port already has a pipe · drop the line on that pipe to join it";const me=[c.u,c.n],it=[u.id,p.n];return c.d==="out"?linkWhy(p.k,me,it):linkWhy(p.k,it,me)}
export function midOf(pts){let best=-1,bi=0;for(let i=0;i<pts.length-1;i++){const l=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y);if(l>best){best=l;bi=i}}const A=pts[bi],B=pts[bi+1];return{x:(A.x+B.x)/2,y:(A.y+B.y)/2,h:A.y===B.y}}
export function anchorOf(tx){const id=tx.p.tg;const s=ui.fs.streams.find(x=>x.id===id);if(s){s._p=route(ui.fs,s.a,s.b);if(s._p.length<2)return null;const n=nearestOnPoly(s._p,tx.x,tx.y);return{x:n.x,y:n.y}}
 const t=unitBy(ui.fs,id);if(!t)return null;const b=boxOf(t);return{x:clamp(tx.x,b[0],b[2]),y:clamp(tx.y,b[1],b[3])}}
/* Signal ports under a unit are drawn from the side: the tag is written below. */
/* Ports. An output is a solid arrow that leaves the unit, an input a hollow arrow that enters it; signal ports carry their name.
   Shown for the selected unit, for control blocks with open ends, for everything while Ctrl is held; while a line is drawn, only where it can end. */
function portsSvg(){const c=ui.connecting,all=ui.ports||settings.get("ports")==="always",k=ui.cam.k,from=c&&unitBy(ui.fs,c.u),W=c&&c.k==="s"&&c.d==="out"&&from?wants(ui.fs,from):null;let h="";
 for(const u of ui.fs.units){const me=ui.sel&&ui.sel.u===u.id&&!ui.msel.some(id=>id!==u.id),nz=ui.noz===u.id||(ui.noz===true&&hasNozzles(u));if(ui.noz&&!c&&!nz)continue;
  const open=!c&&!nz&&!all&&!me&&ui.fs.view!=="draw"?openPorts(ui.fs,u).map(p=>p.n):null;if(open&&!open.length)continue;
  for(const p0 of ports(u)){const p=p0.k==="s"&&p0.ny>0?{...p0,nx:1,ny:0,x:p0.x+3,y:p0.y+2}:p0,org=c&&c.u===u.id&&c.n===p.n,ok=c&&!org&&compatible(c,u,p);if(open&&!open.includes(p.n))continue;if(nz&&!c&&p.k!=="p")continue;if(!c&&!nz&&p.k==="p"&&!isFree(u,p))continue;
   if(c&&!ok&&!org&&(p.k!==c.k||u.id===c.u))continue;const faint=c&&!ok&&!org,good=ok&&(!W||W.includes(p.n)),z=good||org?1.35:1,r=c||nz?Math.max(11,(nz&&!c?13:20)/k):mobile()?Math.max(11,18/k):Math.max(8,9/k),o=c||nz?0:r;
   if(!faint&&(!ok||good)){const a=Math.atan2(p.ny,p.nx)*180/Math.PI+(p.d==="in"?180:0),q=7*z,t=portLabel(u,p),tx=p.x+p.nx*(q*2+3),ty=p.y+p.ny*(q*2+3)+(p.ny>0?6:p.ny<0?0:2.8);
    h+=`<path class="pt ${p.k} ${p.d}${good||org?" ok":""}" transform="translate(${p.x+p.nx*q} ${p.y+p.ny*q}) rotate(${a}) scale(${z})" d="M-4.5 -4.5L5 0L-4.5 4.5Z"/>`;
    if(t)h+=`<text class="ptl${good||org?" ok":""}" x="${tx}" y="${ty}" text-anchor="${p.nx>0?"start":p.nx<0?"end":"middle"}">${esc(t)}</text>`}
   h+=`<circle class="pth${nz?" nz":""}" data-pt="${u.id}|${p.n}" cx="${p.x+p.nx*o}" cy="${p.y+p.ny*o}" r="${faint||(ok&&!good)?Math.max(6,10/k):r}"><title>${esc(u.tag)} · ${p.k==="p"?portLabel(u,p)||(p.d==="out"?"outlet":"inlet"):`${esc(portLabel(u,p))} · ${p.d==="out"?"output":"input"}`}</title></circle>`}}
 return h}
export const candU=u=>ui.pick&&ui.pick.ok({u}),candS=s=>ui.pick&&ui.pick.ok({s});
export function renderAll(){if(!ui.fs)return;let h=`<rect x="-8000" y="-8000" width="16000" height="16000" fill="url(#gp)"/>`;
 const badge={};if(building())ui.issues.forEach(i=>{if(i.id&&i.l!=="info")badge[i.id]=badge[i.id]==="err"?"err":i.l});const am=worst();
 const back=ui.fs.units.filter(u=>u.type==="area"),draw1=u=>{const b=boxFor(u),f=u.flip?-1:1,x0=Math.min(b[0]*f,b[2]*f),w=b[2]-b[0],cls=(ui.sel&&ui.sel.u===u.id?" sel":"")+(ui.msel.includes(u.id)?" msel":"");return`<g class="un bk${cls}" data-u="${u.id}" transform="translate(${u.x} ${u.y})"><rect class="hl" x="${x0-5}" y="${b[1]-5}" width="${w+10}" height="${b[3]-b[1]+10}" rx="4"/>${unitSvg(u,true,false,ui.fs)}</g>`};
 for(const u of back)h+=draw1(u);
 for(const s of ui.fs.streams){const p=route(ui.fs,s.a,s.b);s._p=p;if(p.length<2)continue;const d=pd(p),m=midOf(p);
  h+=`<g class="sg${(ui.sel&&ui.sel.s===s.id)||ui.lsel.includes(s.id)?" sel":""}${candS(s)?" cand":""}" data-s="${s.id}"><path class="hitw" d="${d}"/><path class="st" d="${d}" marker-end="url(#ar)"/><text class="mut" id="sv-${s.id}" x="${m.x+(m.h?0:6)}" y="${m.y+(m.h?-6:3)}" text-anchor="${m.h?"middle":"start"}"></text></g>`}
 for(const g of ui.fs.signals){const p=route(ui.fs,g.a,g.b);if(p.length<2)continue;const d=pd(p);h+=`<g class="gg${(ui.sel&&ui.sel.g===g.id)||ui.lsel.includes(g.id)?" sel":""}" data-g="${g.id}"><path class="hitw" d="${d}"/><path class="sgl" d="${d}" marker-end="url(#ac)"/></g>`}
 for(const u of ui.fs.units)if(u.type==="tx"&&u.p.tg){const a=anchorOf(u);if(a){const dx=a.x-u.x,dy=a.y-u.y,L=Math.hypot(dx,dy)||1;if(L>15)h+=`<path class="imp" d="M${u.x+dx/L*14} ${u.y+dy/L*14}L${a.x} ${a.y}"/><circle cx="${a.x}" cy="${a.y}" r="2" class="impd"/>`}}
 for(const u of ui.fs.units){if(u.type==="area")continue;const b=boxFor(u),f=u.flip?-1:1,x0=Math.min(b[0]*f,b[2]*f),w=b[2]-b[0],cls=(ui.sel&&ui.sel.u===u.id?" sel":"")+(ui.msel.includes(u.id)?" msel":"")+(candU(u)?" cand":"");
  h+=`<g class="un${cls}" data-u="${u.id}" transform="translate(${u.x} ${u.y})"><rect class="hl" x="${x0-7}" y="${b[1]-7}" width="${w+14}" height="${b[3]-b[1]+14}" rx="6"/>${unitSvg(u,true,false,ui.fs)}`;
  const bx=x0+w+3,by=b[1]-3;
  if(badge[u.id])h+=`<g class="badge" transform="translate(${bx} ${by})"><rect x="-7" y="-7" width="14" height="14" rx="2" class="${badge[u.id]==="err"?"f-crit":"bg-panel"}" style="stroke:var(--${badge[u.id]==="err"?"crit":"warn"});stroke-width:1.5"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" style="fill:var(--${badge[u.id]==="err"?"bg-panel":"warn"})">!</text></g>`;
  if(am[u.id])h+=almBadge(am[u.id],bx,by);
  h+=`</g>`}
 h+=inkSvg();   // the sketch lies over the drawing and takes no clicks
 if(editable()&&!ui.pick&&!ui.ink)h+=portsSvg();
 $("world").innerHTML=h;applyCam();ui.dirty=false;updateDyn()}
export function applyCam(){const t=`translate(${ui.cam.x} ${ui.cam.y}) scale(${ui.cam.k})`;$("world").setAttribute("transform",t);$("ghost").setAttribute("transform",t)}
export const setT=(id,t,c)=>{const e=document.getElementById(id);if(e){if(e.textContent!==t)e.textContent=t;if(c)e.style.fill=c}};
/** Shows the state of a symbol part: "on", "stby", "ilk", "trip", "hot" or "" (css/style.css). */
export const setS=(id,s)=>{const e=document.getElementById(id);if(e&&e.getAttribute("data-st")!==(s||""))e.setAttribute("data-st",s||"")};
export const setF=(id,on)=>setS(id,on?"on":"");
export const sumF=l=>(l||[]).reduce((a,g)=>a+g.F,0);
export const outS=(u,p)=>ui.fs.streams.find(s=>s.a[0]===u.id&&s.a[1]===(p||"out"));
/** Liquid in a vessel symbol: depth hh, its real colour (ui/fluid-look.js) and a surface that moves while the plant runs.
    On the board (DCS view) the level is the measured one and the colour stays that of the fluid. */
function liquid(u,io,hh,w,yb){const lq=document.getElementById("lq-"+u.id);if(!lq)return;const run=ui.running&&!building(),Fin=sumF(io&&io.ins),amp=run?waveAmp(u,Fin):0,ph=wavePhase(ui.fs,run),c=vesselColor(ui.fs,u);
 lq.setAttribute("d",liquidPath(-w,w,yb,hh,amp,ph));if(lq.style.fill!==c.fill){lq.style.fill=c.fill;lq.style.stroke=c.line}
 const bb=document.getElementById("bb-"+u.id);if(bb){const b=run&&u.s.boil?bubbles(-w,w,yb,hh,ph):[];bb.innerHTML=b.map(([x,y,r])=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}"/>`).join("")}}
export function updateDyn(){if(!ui.fs||!ui.cmp)return;const R=board();if(ui.fs.view==="draw"){$("clk").textContent="";return}advanceLook(ui.fs);
 const dry=!building()&&!R;for(const s of ui.fs.streams){setT("sv-"+s.id,!R&&s.s.F>0.005?fq("F",s.s.F,2):"");const g=document.querySelector(`[data-s="${s.id}"]`);if(g)g.setAttribute("data-st",dry&&!(s.s.F>0.005)?"dry":"")}
 for(const u of ui.fs.units){const z=u.s,io=ui.cmp.io[u.id];let t="";
  switch(u.type){
  case"feed":t=(u.p.mode==="F"?`${fq("F",sumF(io&&io.outs),2)}`:`${fq("P",u.p.P,1)}`)+` · ${fq("T",u.p.T,0)}`;break;
  case"product":t=`${fq("F",sumF(io&&io.ins),2)}`;break;
  case"tank":{const L=R?boardLevel(u)??0:levelOf(u),k=u.p.style!=="reactor"&&tankLook(u);if(k)liquid(u,io,clamp(L,0,100)*k.k,k.w,k.yb);else liquid(u,io,clamp(L,0,100)*(u.p.style==="reactor"?1.18:1.08),u.p.style==="reactor"?40:39.2,59);
   const ph=pHOf(z.c);t=`${fmt(L,0)}% · ${fq("T",z.T,0)}`+(Math.abs(ph-7)>0.05?` · pH ${fmt(ph,1)}`:"");const hz=document.getElementById("hz-"+u.id);if(hz)setS("hz-"+u.id,z.q>1?"hot":"");break}
  case"cstr":{const L=R?boardLevel(u)??0:z.V/vmax(u)*100;liquid(u,io,clamp(L,0,100)*1.14,40,54);setS("pb-"+u.id,z.trip?"trip":(z.spd||0)>1?"on":"");t=`${fmt(L,0)}% · ${fq("T",z.T,1)}`+(z.trip?" · TRIP":!building()&&!((z.spd||0)>1)?" · stirrer off":"");break}
  case"column":{if(!z.st)break;liquid(u,io,clamp(z.LB,0,100)*0.3,20,110);const ld=document.getElementById("ld-"+u.id);if(ld){const h=16*clamp(z.LD,0,100)/100;ld.setAttribute("y",(-42-h).toFixed(1));ld.setAttribute("height",h.toFixed(1))}
   t=z.flood?"FLOODING":z.back?"BACKING UP":z.dry?"REBOILER DRY":z.venting?"VENTING":`${fq("T",z.st[1].T-273.15,0)} / ${fq("T",z.T,0)}`;break}
  case"drum":t=z.rup?"RUPTURED":`${fq("P",z.P-PATM,2)}`;break;
  case"valve":{const ck=u.p.st==="check",o=ck?z.F:(R?command(u):z.open),open=ck?(o||0)>0.005:o>0.5;/* a check valve is open while liquid passes */
  setS("vb-"+u.id,z.trip?"trip":open?"on":o===undefined||u.p.st==="orifice"?"":"shut");/* closed: solid body, the P&ID sign for a closed valve */
  t=z.trip?"TRIP":u.p.st==="orifice"?`${fq("F",z.F,2)}`:ck?(open?`${fq("F",z.F,2)}`:"CLOSED"):!open&&z.open!==undefined?"CLOSED":`${fmt(z.open,0)}%`;break}
  case"psv":setS("vb-"+u.id,z.burst?"trip":z.open>0.5?"ilk":"");t=z.burst?"BURST":z.open>0.5?(u.p.st==="prv"||u.p.st==="bpr"?`${fmt(z.open,0)}%`:"OPEN"):`${fq("P",u.p.set,1)}`;break;
  case"pump":case"comp":{const on=!!(z.out&&z.out.rs>50);setS("pb-"+u.id,z.trip?"trip":on&&(!!R||(z.F||0)>0.01)?"on":u.p.on&&z.run===false?"stby":"");t=z.trip?"TRIP":!u.p.on?"STOP":z.run===false?"STANDBY":`${fq("F",z.F,2)}`+((z.spd??100)<99.5?` · ${fmt(z.spd,0)}%`:"");break}
  case"hx":t=`${fq("Q",Math.abs(z.Q||0),0)}`;break;
  case"ctower":{const k=R?boardLevel(u)??0:z.lvl||0;liquid(u,io,clamp(k,0,100)*0.18,40,60);t=`${fmt(z.lvl,0)}% · ${fq("T",z.T,1)}`+(z.L>1e-3?` · ${fq("Q",z.Q,0)}`:"")+((z.fanp||0)<1?" · FAN OFF":"");break}
  case"pfr":t=`${fq("T",z.Tout,0)} · max ${fq("T",z.Tmax,0)}`+(z.conv!==undefined?` · ${fmt(z.conv,0)}%`:"");break;
  case"heater":case"furnace":{setS((u.type==="furnace"?"fz-":"hz-")+u.id,!z.trip&&z.q>1?"hot":"");if(u.type==="furnace")setS("fb-"+u.id,z.trip?"trip":"");const o=outS(u);t=z.fail?(z.boom?"EXPLOSION":u.type==="furnace"?"TUBE RUPTURED":"BURNT OUT"):z.trip?"TRIP":z.raw?"NO FLAME":`${fq("Q",z.Q,0)}`+(o?` · ${fq("T",o.s.T,0)}`:"")+(z.vf>0.001?` · ${fmt(z.vf*100,0)}% steam`:"")+(z.coke>0.02?` · ${fmt(z.coke*100,0)}% coked`:"");if(z.fail)setS((u.type==="furnace"?"fb-":"hz-")+u.id,"trip");break}
  case"cooler":{const o=outS(u);t=o?`${fq("T",o.s.T,0)}`:"";break}
  case"filter":t=`ΔP ${fmt(z.dP,2)}`;break;
  case"tx":{const V=VARS[u.p.v];t=z.bad||z.v===undefined?"BAD":`${fvU(V.u,z.v,V.d)} ${unU(V.u)}`;break}
  case"pid":{const inf=info(ui.cmp,srcOf(ui.cmp,u,"pv"));t=z.pv===undefined?"—":`${fvU(inf.u,fromPct(inf,z.pv),inf.d)} → ${fvU(inf.u,u.p.nosp?undefined:u.p.sp,inf.d)}`;const m=z.iman?"IMAN":u.p.mode;setT("vm-"+u.id,`${m} ${fmt(u.p.op,0)}%`,m==="AUTO"||m==="CAS"?"var(--tx-3)":"var(--warn)");break}
  case"hic":setT("vm-"+u.id,`OP ${fmt(u.p.op,0)}%`,"var(--tx-3)");break;
  case"logic":setS("vb-"+u.id,z.q?"ilk":"");t=z.q?"ON":"off";break;
  case"trip":{const tu=info(ui.cmp,srcOf(ui.cmp,u,"in")).u,lm=`${u.p.dir} ${fvU(tu,u.p.lim,1)}`;setS("vb-"+u.id,u.p.role==="ilk"?(z.tr&&!u.p.byp?"ilk":""):z.tr?"trip":"");if(u.p.role==="ilk"){t=u.p.byp?"BYPASS":z.tr?"ON":lm;break}t=z.tr?(u.p.byp?"BYP·TRIP":"TRIP"):u.p.byp?"BYPASS":lm;break}
  case"esd":setS("vb-"+u.id,u.p.on?"trip":"");t=u.p.on?"ACTIVE":"";break;
  case"sum":case"gain":case"sel":case"ll":case"dead":case"rlim":case"wave":t=`${fmt(z.out&&z.out.out,1)}%`;break;
  case"onoff":t=z.q?"ON":"OFF";break;
  case"ratio":t=`R ${fmt(z.R,2)}`;break;
  case"split":t=`${fmt(z.out&&z.out.a,0)} / ${fmt(z.out&&z.out.b,0)}`;break;
  case"diff":{const inf=info(ui.cmp,u);t=`Δ ${fmt((z.out&&z.out.out||0)/100*(inf.hi-inf.lo),2)}`;break}}
  if(R)t=boardText(u)??t;setT("vt-"+u.id,t)}
 const m=Math.floor(ui.fs.t/60),sc=Math.floor(ui.fs.t%60);$("clk").textContent=`${m}:${String(sc).padStart(2,"0")}`}

/* ---------- editing core ---------- */
