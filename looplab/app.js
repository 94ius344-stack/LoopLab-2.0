"use strict";
{
const $=id=>document.getElementById(id);
const COL=["#38c8e4","#c7a6ff","#9fd8a8","#e0c48c","#ff9fc7","#8fb8ff"];
const SNAP=10,snapG=v=>Math.round(v/SNAP)*SNAP;
const fmt=(v,d)=>v===undefined||v===null||isNaN(v)?"—":(+v).toFixed(d??1);
const pd=pts=>pts.map((p,i)=>(i?"L":"M")+(+p.x).toFixed(1)+" "+(+p.y).toFixed(1)).join("");
const KEY="looplab.sheets.v1",BEST="looplab.best.v1";
let fs=null,cmp=null,mode="build",running=false,speed=1,sel=null,pick=null,connecting=null,cam={x:0,y:0,k:1},undoS=[],redoS=[],hist=[],dirty=true,issues=[],alms=[],marks="",lastSample=0,palTab=0,score=null;
const scnOf=()=>fs&&SCN.find(s=>s.id===fs.scn);
const ser=f=>JSON.stringify(f,(k,v)=>k==="_p"?undefined:v);
const serT=f=>JSON.stringify(f,function(k,v){if(k==="_p"||k==="s")return undefined;if(this===f&&(k==="t"||k==="ev"))return undefined;return v});
const mobile=()=>matchMedia("(max-width:820px)").matches;
const building=()=>mode==="build";

/* ---------- limits and import safety ---------- */
const LIM={area:[0.05,100],height:[0.1,50],C:[1,1e4],Gmax:[0.001,5000],Qmax:[0,1e5],UA:[0.1,1000],ti:[0,5000],kc:[0.01,100],td:[0,500],eff:[0,1],pH:[0,14],F:[0,1000],P:[0,100],T:[-50,600],set:[0.1,100],head:[0,100],Fr:[0.1,1000],Fpd:[0,1000],x:[0,1],op:[0,100],open:[0,100],q:[0,100],cp:[0.5,10],mawp:[0.1,200],spd:[0,100],k:[-100,100],R:[-100,100],lag:[0,1000],lead:[0,1000],foul:[0,100],ka:[-10,10],kb:[-10,10],b0:[-100,200],b:[-100,100],rlo:[-100,100],rhi:[-100,100],L0:[0,100],T0:[-50,350],P0:[0,100],Tcw:[-20,100],G:[0.01,5000],lim:[-1e6,1e6]};
function limit(u,k,v){if(typeof v!=="number")return v;if(!isFinite(v))return null;const L=LIM[k];if(L)v=clamp(v,L[0],L[1]);
 if(u.type==="tx"&&(k==="hi"||k==="lo")){const o=k==="hi"?u.p.lo:u.p.hi,gap=1e-3*Math.max(1,Math.abs(o));v=k==="hi"?Math.max(v,o+gap):Math.min(v,o-gap)}return v}
function sanitize(raw){if(!raw||!Array.isArray(raw.units)||!Array.isArray(raw.streams))throw 0;let drop=0;const f=newSheet(String(raw.name||"Imported").slice(0,60));const ids=new Set();
 for(const r of raw.units){if(!r||!TYPES[r.type]||!/^u\d+$/.test(r.id)||ids.has(r.id)||!isFinite(+r.x)||!isFinite(+r.y)){drop++;continue}
  const D=TYPES[r.type].p,p={};for(const k in D){const dv=D[k],rv=r.p?r.p[k]:undefined;p[k]=rv===undefined?dv:typeof dv==="number"?(isFinite(+rv)?limit({type:r.type,p:{...D,...r.p}},k,+rv):dv):typeof dv==="boolean"?!!rv:dv===null?(rv===null||rv===""?null:isFinite(+rv)?+rv:null):String(rv).slice(0,40)}
  for(const k of["st","style","pre","ico","fn","dir","ch","fail","tg"])if(r.p&&typeof r.p[k]==="string")p[k]=r.p[k].slice(0,40);
  for(const k of["heater","sw","ind","trk","byp","latch","on","cm"])if(r.p&&typeof r.p[k]==="boolean")p[k]=r.p[k];
  for(const k of["hh","h","l","ll","lim","Fpd","spd","cp"])if(r.p&&r.p[k]!==undefined&&!(k in D))p[k]=r.p[k]===null?null:isFinite(+r.p[k])?+r.p[k]:null;
  ids.add(r.id);f.units.push({id:r.id,type:r.type,x:snapG(+r.x),y:snapG(+r.y),flip:!!r.flip,tag:String(r.tag||r.type).slice(0,24),p,s:{}})}
 const pOK=(id,n,k)=>{const u=f.units.find(x=>x.id===id);return u&&TYPES[u.type].ports.some(q=>q[0]===n&&q[3]===k)};const sids=new Set();
 for(const r of raw.streams){if(!r||!/^s\d+$/.test(r.id)||!Array.isArray(r.a)||!Array.isArray(r.b)||!pOK(r.a[0],r.a[1],"p")||!pOK(r.b[0],r.b[1],"p")){drop++;continue}sids.add(r.id);f.streams.push({id:r.id,a:[r.a[0],r.a[1]],b:[r.b[0],r.b[1]],s:{F:0,T:20,c:0,x:0,P:PATM}})}
 for(const r of raw.signals||[]){if(!r||!/^g\d+$/.test(r.id)||!Array.isArray(r.a)||!Array.isArray(r.b)||!pOK(r.a[0],r.a[1],"s")||!pOK(r.b[0],r.b[1],"s")){drop++;continue}f.signals.push({id:r.id,a:[r.a[0],r.a[1]],b:[r.b[0],r.b[1]]})}
 f.units.forEach(u=>{if(u.type==="tx"&&u.p.tg&&!ids.has(u.p.tg)&&!sids.has(u.p.tg))u.p.tg=null;initState(u,true)});
 const all=[...f.units,...f.streams,...f.signals].map(o=>+o.id.slice(1));f.n=(all.length?Math.max(...all):0)+1;
 f.trend=(raw.trend||[]).filter(id=>ids.has(id));if(SCN.some(s=>s.id===raw.scn))f.scn=raw.scn;return{f,drop}}

/* ---------- rendering ---------- */
function preview(f){let h="";
 for(const s of f.streams){const p=route(f,s.a,s.b);if(p.length>1)h+=`<path class="st" d="${pd(p)}"/>`}
 for(const g of f.signals){const p=route(f,g.a,g.b);if(p.length>1)h+=`<path class="sgl" d="${pd(p)}"/>`}
 for(const u of f.units)h+=`<g transform="translate(${u.x} ${u.y})">${unitSvg(u,false,false,f)}</g>`;
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const u of f.units){const b=boxOf(u,22);x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]-10);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3]+24)}
 return`<svg viewBox="${x0} ${y0} ${x1-x0} ${y1-y0}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${h}</svg>`}
function isFree(u,p){if(p.k==="p")return!fs.streams.some(s=>(s.a[0]===u.id&&s.a[1]===p.n)||(s.b[0]===u.id&&s.b[1]===p.n));return p.d==="out"?true:!fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===p.n)}
function compatible(c,u,p){if(u.id===c.u||p.k!==c.k||p.d===c.d)return false;return p.k==="p"?isFree(u,p):true}
function midOf(pts){let best=-1,bi=0;for(let i=0;i<pts.length-1;i++){const l=Math.abs(pts[i+1].x-pts[i].x)+Math.abs(pts[i+1].y-pts[i].y);if(l>best){best=l;bi=i}}const A=pts[bi],B=pts[bi+1];return{x:(A.x+B.x)/2,y:(A.y+B.y)/2,h:A.y===B.y}}
function anchorOf(tx){const id=tx.p.tg;const s=fs.streams.find(x=>x.id===id);if(s){s._p=route(fs,s.a,s.b);if(s._p.length<2)return null;const n=nearestOnPoly(s._p,tx.x,tx.y);return{x:n.x,y:n.y}}
 const t=unitBy(fs,id);if(!t)return null;const b=boxOf(t);return{x:clamp(tx.x,b[0],b[2]),y:clamp(tx.y,b[1],b[3])}}
const candU=u=>pick&&pick.ok({u}),candS=s=>pick&&pick.ok({s});
function renderAll(){if(!fs)return;let h=`<rect x="-8000" y="-8000" width="16000" height="16000" fill="url(#gp)"/>`;
 const badge={};if(building())issues.forEach(i=>{if(i.id&&i.l!=="info")badge[i.id]=badge[i.id]==="err"?"err":i.l});const am={};if(!building())alms.forEach(a=>{am[a.id]=Math.max(am[a.id]||0,a.sev)});
 for(const s of fs.streams){const p=route(fs,s.a,s.b);s._p=p;if(p.length<2)continue;const d=pd(p),m=midOf(p);
  h+=`<g class="sg${sel&&sel.s===s.id?" sel":""}${candS(s)?" cand":""}" data-s="${s.id}"><path class="hitw" d="${d}"/><path class="st" d="${d}" marker-end="url(#ar)"/><text class="mut" id="sv-${s.id}" x="${m.x+(m.h?0:6)}" y="${m.y+(m.h?-6:3)}" text-anchor="${m.h?"middle":"start"}"></text></g>`}
 for(const g of fs.signals){const p=route(fs,g.a,g.b);if(p.length<2)continue;const d=pd(p);h+=`<g class="gg${sel&&sel.g===g.id?" sel":""}" data-g="${g.id}"><path class="hitw" d="${d}"/><path class="sgl" d="${d}" marker-end="url(#ac)"/></g>`}
 for(const u of fs.units)if(u.type==="tx"&&u.p.tg){const a=anchorOf(u);if(a){const dx=a.x-u.x,dy=a.y-u.y,L=Math.hypot(dx,dy)||1;if(L>15)h+=`<path class="imp" d="M${u.x+dx/L*14} ${u.y+dy/L*14}L${a.x} ${a.y}"/><circle cx="${a.x}" cy="${a.y}" r="2" fill="#56616a"/>`}}
 for(const u of fs.units){const b=TYPES[u.type].box,f=u.flip?-1:1,x0=Math.min(b[0]*f,b[2]*f),w=b[2]-b[0],cls=(sel&&sel.u===u.id?" sel":"")+(candU(u)?" cand":"");
  h+=`<g class="un${cls}" data-u="${u.id}" transform="translate(${u.x} ${u.y})"><rect class="hl" x="${x0-7}" y="${b[1]-7}" width="${w+14}" height="${b[3]-b[1]+14}" rx="6"/>${unitSvg(u,true,false,fs)}`;
  const bx=x0+w+3,by=b[1]-3;
  if(badge[u.id])h+=`<g class="badge" transform="translate(${bx} ${by})"><rect x="-7" y="-7" width="14" height="14" rx="3" fill="${badge[u.id]==="err"?"#38c8e4":"#08090b"}" stroke="#38c8e4" stroke-width="1.5"/><text y="4" text-anchor="middle" font-size="10" font-weight="800" fill="${badge[u.id]==="err"?"#041016":"#38c8e4"}">!</text></g>`;
  if(am[u.id])h+=am[u.id]>=2?`<g class="badge" transform="translate(${bx} ${by})"><path d="M0 -9L9 0L0 9L-9 0Z" fill="#f0524f"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="800" fill="#08090b">!</text></g>`:`<g class="badge" transform="translate(${bx} ${by})"><path d="M0 -9L9 7H-9Z" fill="#f5b83d"/><text y="5" text-anchor="middle" font-size="9" font-weight="800" fill="#08090b">!</text></g>`;
  h+=`</g>`}
 if(building()&&!pick){const rr=Math.max(11,22/cam.k);for(const u of fs.units){const me=sel&&sel.u===u.id;if(!me&&!connecting)continue;for(const p of ports(u)){const ok=connecting&&compatible(connecting,u,p),org=connecting&&connecting.u===u.id&&connecting.n===p.n;if(connecting&&!ok&&!org)continue;if(!connecting&&!isFree(u,p)&&p.k==="p")continue;
   h+=`<circle class="pt ${p.k}${ok||org?" ok":""}" cx="${p.x}" cy="${p.y}" r="${ok||org?6:p.k==="p"?4:3.2}"/><circle class="pth" data-pt="${u.id}|${p.n}" cx="${p.x}" cy="${p.y}" r="${rr}"/>`}}}
 $("world").innerHTML=h;applyCam();dirty=false;updateDyn()}
function applyCam(){const t=`translate(${cam.x} ${cam.y}) scale(${cam.k})`;$("world").setAttribute("transform",t);$("ghost").setAttribute("transform",t)}
const setT=(id,t,c)=>{const e=document.getElementById(id);if(e){e.textContent=t;if(c)e.setAttribute("fill",c)}};
const setF=(id,on)=>{const e=document.getElementById(id);if(e)e.style.fill=on?"#3d464e":""};
const sumF=l=>(l||[]).reduce((a,g)=>a+g.F,0);
const outS=(u,p)=>fs.streams.find(s=>s.a[0]===u.id&&s.a[1]===(p||"out"));
function updateDyn(){if(!fs||!cmp)return;
 for(const s of fs.streams)setT("sv-"+s.id,s.s.F>0.005?fmt(s.s.F,2)+" L/s":"");
 for(const u of fs.units){const z=u.s,io=cmp.io[u.id];let t="";
  switch(u.type){
  case"feed":t=`${fmt(sumF(io&&io.outs),2)} L/s · ${fmt(u.p.T,0)}°C`;break;
  case"product":t=`${fmt(sumF(io&&io.ins),2)} L/s`;break;
  case"tank":{const L=z.V/vmax(u)*100,lq=document.getElementById("lq-"+u.id);if(lq){const hh=clamp(L,0,100)*1.18;lq.setAttribute("y",59-hh);lq.setAttribute("height",hh)}
   const ph=pHOf(z.c);t=`${fmt(L,0)}% · ${fmt(z.T,0)}°C`+(Math.abs(ph-7)>0.05?` · pH ${fmt(ph,1)}`:"");const hz=document.getElementById("hz-"+u.id);if(hz)hz.style.stroke=z.q>1?"#e6ebef":"";break}
  case"drum":t=z.rup?"RUPTURED":`${fmt(z.P-PATM,2)} barg`;break;
  case"valve":setF("vb-"+u.id,z.open>0.5);t=z.trip?"TRIP":u.p.st==="check"||u.p.st==="orifice"?`${fmt(z.F,2)} L/s`:`${fmt(z.open,0)}%`;break;
  case"psv":setF("vb-"+u.id,z.open>0.5);t=z.burst?"BURST":z.open>0.5?(u.p.st==="prv"||u.p.st==="bpr"?`${fmt(z.open,0)}%`:"OPEN"):`${fmt(u.p.set,1)} barg`;break;
  case"pump":case"comp":{const on=u.p.on&&!z.trip;setF("pb-"+u.id,on&&(z.F||0)>0.01);t=z.trip?"TRIP":!u.p.on?"STOP":`${fmt(z.F,2)} L/s`+((z.spd??100)<99.5?` · ${fmt(z.spd,0)}%`:"");break}
  case"hx":t=`${fmt(Math.abs(z.Q||0),0)} kW`;break;
  case"heater":case"furnace":{const e=document.getElementById((u.type==="furnace"?"fz-":"hz-")+u.id);if(e)e.style.stroke=z.q>1?"#e6ebef":"";const o=outS(u);t=z.trip?"TRIP":`${fmt(z.Q,0)} kW`+(o?` · ${fmt(o.s.T,0)}°C`:"");break}
  case"cooler":{const o=outS(u);t=o?`${fmt(o.s.T,0)}°C`:"";break}
  case"filter":t=`ΔP ${fmt(z.dP,2)}`;break;
  case"tx":{const V=VARS[u.p.v];t=z.bad||z.v===undefined?"BAD":`${fmt(z.v,V.d)} ${V.u}`;break}
  case"pid":{const inf=info(cmp,srcOf(cmp,u,"pv"));t=z.pv===undefined?"—":`${fmt(fromPct(inf,z.pv),inf.d)} → ${fmt(u.p.sp,inf.d)}`;const m=z.iman?"IMAN":u.p.mode;setT("vm-"+u.id,`${m} ${fmt(u.p.op,0)}%`,m==="AUTO"||m==="CAS"?"#7f8a93":"#e6ebef");break}
  case"hic":setT("vm-"+u.id,`OP ${fmt(u.p.op,0)}%`,"#7f8a93");break;
  case"trip":t=z.tr?(u.p.byp?"BYP·TRIP":"TRIP"):u.p.byp?"BYPASS":`${u.p.dir} ${fmt(u.p.lim,1)}`;break;
  case"esd":setF("vb-"+u.id,u.p.on);t=u.p.on?"ACTIVE":"";break;
  case"sum":case"gain":case"sel":case"ll":t=`${fmt(z.out&&z.out.out,1)}%`;break;
  case"ratio":t=`R ${fmt(z.R,2)}`;break;
  case"split":t=`${fmt(z.out&&z.out.a,0)} / ${fmt(z.out&&z.out.b,0)}`;break;
  case"diff":{const inf=info(cmp,u);t=`Δ ${fmt((z.out&&z.out.out||0)/100*(inf.hi-inf.lo),2)}`;break}}
  setT("vt-"+u.id,t)}
 const m=Math.floor(fs.t/60),sc=Math.floor(fs.t%60);$("clk").textContent=`${m}:${String(sc).padStart(2,"0")}`}

/* ---------- editing core ---------- */
function snap(){undoS.push(serT(fs));if(undoS.length>60)undoS.shift();redoS=[];updUndo()}
function updUndo(){$("undoB").disabled=!undoS.length;$("redoB").disabled=!redoS.length}
function restore(json){const old=fs,nf=JSON.parse(json);nf.t=old.t;nf.ev=old.ev;nf.scn=nf.scn||old.scn;
 for(const u of nf.units){const o=unitBy(old,u.id);u.s=o&&o.type===u.type?o.s:{};initState(u)}
 for(const s of nf.streams){const o=old.streams.find(x=>x.id===s.id);s.s=o?o.s:{F:0,T:20,c:0,x:0,P:PATM}}
 fs=nf;sel=null;connecting=null;pick=null;pill();openInsp(false);changed(true)}
function undo(){if(!building()||!undoS.length)return;redoS.push(serT(fs));restore(undoS.pop());updUndo()}
function redo(){if(!building()||!redoS.length)return;undoS.push(serT(fs));restore(redoS.pop());updUndo()}
function feedRule(){let msg=null;for(const g of cmp.segs){const a=g.a.u;if(a.type!=="feed"||a.p.mode!=="F")continue;
  const els=g.items.filter(i=>i.el).map(i=>i.el),v=els.find(e=>e.type==="valve"&&e.p.st!=="check"&&e.p.st!=="orifice"),pm=els.find(e=>e.type==="pump"||e.type==="comp");
  if(!v&&!pm&&!els.some(e=>e.type==="psv"))continue;const F=a.p.F;a.p.mode="P";a.p.P=pm&&!v?0.5:3;cmp=compile(fs);if(v)sizeValve(v,F);msg=`${a.tag} → ${a.p.P} barg`}
 if(msg){cmp=compile(fs);toast(msg)}}
let psT=0;function preSolve(){if(!fs||!building()||!fs.units.length)return;initAll(fs);cmp=compile(fs);run(fs,cmp,600);fs.t=0;fs.ev=[];hist=[];lastSample=0;issues=validate(fs,cmp);chip();dirty=true;liveInsp()}
function changed(quiet){cmp=compile(fs);fs.units.forEach(u=>initState(u));if(!quiet)feedRule();dirty=true;issues=validate(fs,cmp);chip();renderInsp();if(building()){clearTimeout(psT);psT=setTimeout(preSolve,250)}}
function select(o){sel=o;connecting=null;dirty=true;openInsp(!!o);renderInsp();if(o&&mobile())setTimeout(()=>{const u=o.u?unitBy(fs,o.u):null;if(u)ensureVisible(u)},60)}
function openInsp(on){$("work").classList.toggle("open",on);if(!on)sel=null;setTimeout(()=>{if(fs)drawTrend()},220)}
const cv=$("cv");
const toWorld=(cx,cy)=>{const r=cv.getBoundingClientRect();return{x:(cx-r.left-cam.x)/cam.k,y:(cy-r.top-cam.y)/cam.k}};
function viewCenter(){const r=cv.getBoundingClientRect();return toWorld(r.left+r.width/2,r.top+r.height/2)}
function ensureVisible(u){const r=cv.getBoundingClientRect();const sx=u.x*cam.k+cam.x,sy=u.y*cam.k+cam.y,m=60;if(sx<m||sy<m||sx>r.width-m||sy>r.height-m){cam.x=r.width/2-u.x*cam.k;cam.y=r.height/2-u.y*cam.k;applyCam()}}
function streamAt(x,y,tol){let best=null;for(const s of fs.streams){s._p=route(fs,s.a,s.b);if(s._p.length<2)continue;const n=nearestOnPoly(s._p,x,y);if(n.d<tol&&(!best||n.d<best.n.d))best={s,n}}return best}
function mk(it,x,y){const I=ITEMS[it];const p={...(I.p||{})};if(I.t==="tx"){p.v=p.v||KINDS[p.k].v[0]}if(I.t==="pid")p.cm=false;return addUnit(fs,I.t,snapG(x),snapG(y),p)}
function findFree(type,x,y){const b=TYPES[type].box;const segs=[];for(const s of fs.streams){const p=s._p||route(fs,s.a,s.b);for(let i=0;i<p.length-1;i++)segs.push([p[i],p[i+1]])}
 const hits=(cx,cy)=>{const B=[cx+b[0]-8,cy+b[1]-8,cx+b[2]+8,cy+b[3]+8];return fs.units.some(o=>{const O=boxOf(o,18);return B[0]<O[2]&&B[2]>O[0]&&B[1]<O[3]&&B[3]>O[1]})||segs.some(([A,C])=>segHits(A.x,A.y,C.x,C.y,B))};
 const offs=[[0,0],[0,90],[0,-90],[100,0],[0,180],[0,-180],[100,90],[100,-90],[200,0],[-100,90],[0,270],[200,180],[-100,-90]];for(const[dx,dy]of offs)if(!hits(x+dx,y+dy))return{x:snapG(x+dx),y:snapG(y+dy)};return{x:snapG(x),y:snapG(y+300)}}
function flowsNow(){const f2=structuredClone(fs),c2=compile(f2);f2.units.forEach(x=>initState(x));run(f2,c2,1);return f2}
function insertInline(it,hit){const p=hit.s._p,A=p[hit.n.i],B=p[hit.n.i+1],hz=A.y===B.y;
 let target=0;{const f2=flowsNow(),s2=f2.streams.find(x=>x.id===hit.s.id),up=unitBy(f2,hit.s.a[0]);target=s2&&s2.s?s2.s.F:0;if(up&&(up.type==="tank"||up.type==="drum")&&up.s.Fin>0.01)target=up.s.Fin}
 const u=mk(it,hit.n.x,hit.n.y);if(hz)u.y=Math.round(hit.n.y);else u.x=Math.round(hit.n.x);
 const oldB=hit.s.b.slice();hit.s.b=[u.id,"in"];const ns=addStream(fs,u,"out",unitBy(fs,oldB[0]),oldB[1]);
 fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg===hit.s.id){const P=route(fs,ns.a,ns.b);if(P.length>1&&nearestOnPoly(P,t.x,t.y).d<nearestOnPoly(route(fs,hit.s.a,hit.s.b),t.x,t.y).d)t.p.tg=ns.id}});
 cmp=compile(fs);if(u.type==="valve"&&!["check","orifice"].includes(u.p.st))feedRule();if(u.type==="valve"&&target>0.01&&unitBy(fs,hit.s.a[0]).type!=="feed")sizeValve(u,target);return u}
function sizeValve(u,target){if(!(target>0.01))return false;for(let k=0;k<10;k++){const f2=structuredClone(fs),c2=compile(f2);f2.units.forEach(x=>initState(x));const v=unitBy(f2,u.id);step(f2,c2,0.1);const F=v.s.F||0;if(F<1e-4)return false;const r=target/F;if(Math.abs(r-1)<0.02)break;u.p.Gmax=+clamp(u.p.Gmax*Math.pow(r,1.3),0.001,5000).toPrecision(3)}return true}
function freshRange(tx){const f2=flowsNow(),c2=compile(f2),t2=unitBy(f2,tx.id);autoRange(c2,t2);for(const k of["lo","hi","h","l","hh","ll"])if(t2.p[k]!==undefined)tx.p[k]=t2.p[k];tx.s.f=undefined}
function finals(u,kind){const out=[];const T=TYPES[u.type];if(kind==="ts"){if(T.ports.some(p=>p[0]==="ts")&&!(u.type==="valve"&&MANV.has(u.p.st)))out.push("ts");return out}
 if(u.type==="valve"&&!MANV.has(u.p.st))out.push("op");if(["heater","cooler","furnace"].includes(u.type))out.push("q");if(u.type==="tank"&&u.p.heater)out.push("q");
 if((u.type==="pump"&&u.p.st!=="pd")||u.type==="comp")out.push("op");if(u.type==="pid")out.push("sp");if(u.type==="sum")out.push("a");if(u.type==="split")out.push("in");if(u.type==="ratio")out.push("r");return out}
const freeIn=(u,n)=>!fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===n);
function finalPorts(u,kind,self){if(self&&u.id===self.id)return[];return finals(u,kind).filter(n=>freeIn(u,n))}
function targetName(u){const s=fs.streams.find(x=>x.id===u.p.tg);if(s){const a=unitBy(fs,s.a[0]),b=unitBy(fs,s.b[0]);return`${a?a.tag:"?"} → ${b?b.tag:"?"}`}const t=unitBy(fs,u.p.tg);return t?t.tag:"—"}
function commission(p,cb){cmp=compile(fs);const pvSrc=srcOf(cmp,p,"pv"),og=fs.signals.find(g=>g.a[0]===p.id&&g.a[1]==="op");if(!pvSrc||!og)return;
 const inf=info(cmp,pvSrc),num=numOf(pvSrc.tag)[1]||String(loopNo(fs));
 if(/^XIC-/.test(p.tag))p.tag=`${inf.l}IC-${num}`;
 const tgt=unitBy(fs,og.b[0]);if(tgt&&tgt.type==="valve"&&/^HV-/.test(tgt.tag))tgt.tag=`${inf.l}V-${num}`;
 if(tgt&&tgt.type==="valve")p.p.op=tgt.p.open;else if(tgt&&finals(tgt).includes("q")&&og.b[1]==="q"){if(!(tgt.p.q>5))tgt.p.q=50;p.p.op=tgt.p.q}else if(tgt&&og.b[1]==="op"&&(tgt.type==="pump"||tgt.type==="comp"))p.p.op=tgt.p.spd??100;
 p.p.cm=true;toast(`${p.tag} · tuning…`);
 setTimeout(()=>{const f2=structuredClone(fs),c2=compile(f2);f2.units.forEach(x=>initState(x));const p2=unitBy(f2,p.id);p2.p.mode="MAN";run(f2,c2,600);const pv2=unitBy(f2,pvSrc.id);
  if(!srcOf(cmp,p,"sp")){const mv=pv2.type==="tx"?measure(c2,pv2):undefined;if(mv!==undefined&&isFinite(mv))p.p.sp=+mv.toFixed(inf.d)}
  const r=bumpTest(fs,p.id);if(r.err){toast(`${p.tag}: ${r.err}`,"w");changed(true);return}
  Object.assign(p.p,{action:r.action,kc:+r.kc.toFixed(2),ti:+r.ti.toFixed(1),td:0,mode:srcOf(cmp,p,"sp")?"CAS":"AUTO"});p.s.tune=r;
  toast(`${p.tag} ✓ ${r.action} · Kc ${p.p.kc} · Ti ${p.p.ti}s`);changed(true);if(cb)cb()},40)}

/* ---------- pick mode (tap a target) ---------- */
function startPick(prompt,ok,done){pick={prompt,ok,done};sel=null;connecting=null;openInsp(false);pill();dirty=true}
function endPick(){pick=null;pill();dirty=true}
function pill(){const t=pick?pick.prompt:connecting?"Tap a matching port":"";$("pillT").textContent=t;$("pill").classList.toggle("on",!!t)}
$("pillX").onclick=()=>{pick=null;connecting=null;pill();dirty=true};
function pickTap(o){if(!pick)return false;if(!pick.ok(o)){toast("Not that one","w");return true}const p=pick;pick=null;pill();p.done(o);dirty=true;return true}

/* ---------- add parts ---------- */
const anchorU=()=>sel&&sel.u?unitBy(fs,sel.u):null;
const freeP=(u,d)=>ports(u).filter(p=>p.k==="p"&&p.d===d&&isFree(u,p));
const offP=(p,dir)=>({x:p.x+(p.nx?p.nx*170:170*dir),y:p.y+(p.ny?p.ny*90:0)});
const nearestPort=(list,pt)=>list.slice().sort((a,b)=>Math.hypot(a.x-pt.x,a.y-pt.y)-Math.hypot(b.x-pt.x,b.y-pt.y))[0];
function placeFree(it){const v=viewCenter(),z=findFree(ITEMS[it].t,v.x,v.y);return mk(it,z.x,z.y)}
function done(u){if(!u)return;dirty=true;changed();select({u:u.id});ensureVisible(u)}
function addDown(it,A){const T=TYPES[ITEMS[it].t];const q=nearestPort(freeP(A,"out"),{x:A.x+999,y:A.y+999});
 if(q){const c=offP(q,1),z=findFree(ITEMS[it].t,c.x,c.y),u=mk(it,z.x,z.y);const ip=nearestPort(freeP(u,"in"),q);if(ip)addStream(fs,A,q.n,u,ip.n);return u}
 if(T.inline){const s=fs.streams.find(x=>x.a[0]===A.id);if(s){s._p=route(fs,s.a,s.b);if(s._p.length>1){const m=midOf(s._p);return insertInline(it,{s,n:nearestOnPoly(s._p,m.x,m.y)})}}}
 return null}
function addUp(it,A){const p=nearestPort(freeP(A,"in"),{x:A.x-999,y:A.y});if(!p)return null;const c=offP(p,-1),z=findFree(ITEMS[it].t,c.x,c.y),u=mk(it,z.x,z.y);addStream(fs,u,"out",A,p.n);return u}
function smartAdd(it){if(!fs||!building())return;const I=ITEMS[it];if(!I)return;const T=TYPES[I.t],A=anchorU();
 if(I.t==="tx")return addSensor(it,A,sel&&sel.s?fs.streams.find(s=>s.id===sel.s):null);
 if(I.t==="pid"||I.t==="hic")return addCtl(it,A&&(A.type==="tx"||A.type==="diff")?A:null);
 if(I.t==="trip")return addTrip(A);
 if(I.t==="esd"){snap();const u=placeFree(it);changed();return pickFinal("ts",null,"Tap what ESD stops",t=>{snap();addSignal(fs,u,"out",t.u,t.n);done(u)},()=>done(u))}
 snap();let u=null;
 if(T.sig)u=A?(z=>mk(it,z.x,z.y))(findFree(I.t,A.x+100,A.y-90)):placeFree(it);
 else if(T.inline&&sel&&sel.s){const s=fs.streams.find(x=>x.id===sel.s);if(s){s._p=route(fs,s.a,s.b);const m=midOf(s._p);u=insertInline(it,{s,n:nearestOnPoly(s._p,m.x,m.y)})}}
 else if(A&&I.t==="feed")u=addUp(it,A);
 else if(A)u=addDown(it,A);
 if(!u)u=placeFree(it);done(u)}
function sensorTargets(k){return targetsFor(fs,k)}
function addSensor(it,A,S){const I=ITEMS[it],k=I.p.k,c=sensorTargets(k);if(!c.length){toast("Nothing to measure","w");return}
 let tgt=null;const st=c.filter(x=>x.kind==="stream");
 if(S)tgt=st.find(x=>x.s.id===S.id)||null;
 if(!tgt&&A)tgt=c.find(x=>x.kind==="unit"&&x.u===A)||st.find(x=>x.s.a[0]===A.id)||st.find(x=>x.s.b[0]===A.id)||null;
 const make=tg=>{snap();let pos;if(tg.kind==="unit"){const b=boxOf(tg.u);pos={x:b[2]+44,y:b[1]+24}}else{const p=route(fs,tg.s.a,tg.s.b),m=midOf(p);pos=m.h?{x:m.x,y:m.y-64}:{x:m.x+64,y:m.y}}
  const z=findFree("tx",pos.x,pos.y),u=mk(it,z.x,z.y);u.p.tg=tg.kind==="unit"?tg.u.id:tg.s.id;if(!KINDS[k].v.includes(u.p.v))u.p.v=defaultVar(k);freshRange(u);
  if(u.p.sw&&u.p.v==="L"){u.p.h=80;u.p.l=null}done(u)};
 if(tgt)return make(tgt);
 startPick(`Tap what ${I.l.toLowerCase()} measures`,o=>o.u?c.some(x=>x.kind==="unit"&&x.u.id===o.u.id):o.s?st.some(x=>x.s.id===o.s.id):false,o=>make(o.u?{kind:"unit",u:o.u}:{kind:"stream",s:o.s}))}
const pvOK=u=>u&&(u.type==="tx"&&!u.p.ind||u.type==="diff"||u.type==="sel"||u.type==="ll")&&!fs.signals.some(g=>g.a[0]===u.id&&unitBy(fs,g.b[0])&&unitBy(fs,g.b[0]).type==="pid"&&g.b[1]==="pv");
function pickFinal(kind,self,prompt,ok,cancel){const all=[];for(const u of fs.units)for(const n of finalPorts(u,kind,self))all.push({u,n});
 if(!all.length){toast(kind==="ts"?"Add a valve, pump or heater first":"Add a valve or heater first","w");if(cancel)cancel();return}
 if(all.length===1)return ok(all[0]);
 startPick(prompt,o=>!!o.u&&all.some(a=>a.u.id===o.u.id),o=>{const a=all.find(x=>x.u.id===o.u.id);ok(a)})}
function addCtl(it,pv){const isP=ITEMS[it].t==="pid";
 const withPV=pvU=>{const finish=t=>{snap();const ref=t.u,z=findFree(ITEMS[it].t,pvU?(pvU.x+ref.x)/2+30:ref.x+60,(pvU?Math.min(pvU.y,ref.y):ref.y)-50),p=mk(it,z.x,z.y);
   if(pvU)addSignal(fs,pvU,"out",p,"pv");addSignal(fs,p,isP?"op":"out",t.u,t.n);if(!isP){p.p.op=t.n==="op"&&t.u.type==="valve"?t.u.p.open:50}done(p);if(isP&&pvU)commission(p,()=>{dirty=true})};
  pickFinal("op",null,"Tap the valve, heater or pump it moves",finish)};
 if(!isP)return withPV(null);
 if(pvOK(pv))return withPV(pv);
 const c=fs.units.filter(pvOK);if(!c.length){toast("Add a sensor first","w");return}if(c.length===1)return withPV(c[0]);
 startPick("Tap the sensor",o=>!!o.u&&pvOK(o.u),o=>withPV(o.u))}
function addTrip(A){const go=sen=>pickFinal("ts",null,"Tap what the trip shuts",t=>{snap();const z=findFree("trip",(sen.x+t.u.x)/2,Math.min(sen.y,t.u.y)-60),tp=mk("trip",z.x,z.y);
   const v=sen.s.v,l=KINDS[sen.p.k].l;tp.p.dir=">";tp.p.lim=sen.p.v==="L"?90:+niceCeil(Math.max(1,(v||0)*1.25)).toPrecision(3);tp.tag=`${l}SHH-${numOf(sen.tag)[1]||loopNo(fs)}`;
   addSignal(fs,sen,"out",tp,"in");addSignal(fs,tp,"out",t.u,t.n);done(tp)});
 if(A&&A.type==="tx")return go(A);
 if(A&&(A.type==="tank"||A.type==="drum")){snap();const k=A.type==="tank"?"tx:LT":"tx:PT",b=boxOf(A),z=findFree("tx",b[0]-44,b[1]+24),u=mk(k,z.x,z.y);u.p.tg=A.id;freshRange(u);u.p.h=null;u.p.l=null;changed();return go(u)}
 const c=fs.units.filter(u=>u.type==="tx"&&!u.p.ind);if(!c.length){toast("Add a sensor first","w");return}if(c.length===1)return go(c[0]);
 startPick("Tap the sensor",o=>!!o.u&&o.u.type==="tx"&&!o.u.p.ind,o=>go(o.u))}
function nextAct(a){const A=anchorU();if(!A)return;
 if(a.startsWith("it:"))return smartAdd(a.slice(3));
 if(a==="inlet"){snap();return done(addUp("feed",A))}
 if(a==="pid")return addCtl("pid",A);
 if(a==="trip")return addTrip(A);
 if(a==="outlet"||a==="pumpout"||a==="relief"){snap();const q=nearestPort(freeP(A,"out"),{x:A.x+999,y:A.y+(a==="relief"?-999:999)});if(!q){undoS.pop();toast("No free outlet","w");return}
  const c=offP(q,1),pr=(z=>mk(a==="relief"?"flare":"product",z.x+120,z.y))(findFree("product",c.x,c.y));const s=addStream(fs,A,q.n,pr,"in");s._p=route(fs,s.a,s.b);const m=midOf(s._p);
  const el=insertInline(a==="relief"?"psv":a==="pumpout"?"pump":"valve",{s,n:nearestOnPoly(s._p,m.x,m.y)});
  if(a==="relief"){const P=A.s.P!==undefined?A.s.P-PATM:3;el.p.set=+Math.max(1,P+1.5).toFixed(1);if(A.type==="drum")A.p.mawp=+(el.p.set*1.1).toFixed(2)}
  if(a==="pumpout"){const s2=fs.streams.find(x=>x.a[0]===el.id);s2._p=route(fs,s2.a,s2.b);const m2=midOf(s2._p);const v=insertInline("valve",{s:s2,n:nearestOnPoly(s2._p,m2.x+20,m2.y)});v.x=snapG(v.x+40)}
  return done(el)}}
function placeAt(it,x,y){if(!building())return;const I=ITEMS[it],T=TYPES[I.t];snap();let u=null;
 if(I.t==="tx"){u=mk(it,x,y);if(attachNearest(fs,u,x,y,280))freshRange(u);else toast("Not attached","w")}
 else{if(T.inline){const h=streamAt(x,y,50);if(h)u=insertInline(it,h)}if(!u)u=mk(it,x,y)}
 done(u)}
function handlePort(uid,pn){const u=unitBy(fs,uid),p=portOf(u,pn);if(!p)return;
 if(!connecting){connecting={u:uid,n:pn,k:p.k,d:p.d};pill();dirty=true;return}
 if(connecting.u===uid&&connecting.n===pn){connecting=null;dirty=true;pill();return}
 if(!compatible(connecting,u,p)){toast("Can't connect","w");return}
 snap();const c=connecting,A=c.d==="out"?{u:c.u,n:c.n}:{u:uid,n:pn},B=c.d==="out"?{u:uid,n:pn}:{u:c.u,n:c.n};const ua=unitBy(fs,A.u),ub=unitBy(fs,B.u);
 if(p.k==="p")addStream(fs,ua,A.n,ub,B.n);
 else{addSignal(fs,ua,A.n,ub,B.n);for(const q of[ua,ub])if(q.type==="pid"&&q.p.cm===false){cmp=compile(fs);if(srcOf(cmp,q,"pv")&&fs.signals.some(g=>g.a[0]===q.id&&g.a[1]==="op"))commission(q)}}
 connecting=null;changed();pill()}
function del(){if(!sel||!building())return;snap();
 if(sel.u){const u=unitBy(fs,sel.u);if(u){
  if(TYPES[u.type].inline){const si=fs.streams.find(s=>s.b[0]===u.id&&s.b[1]==="in"),so=fs.streams.find(s=>s.a[0]===u.id&&s.a[1]==="out");if(si&&so){si.b=so.b.slice();fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg===so.id)t.p.tg=si.id});fs.streams=fs.streams.filter(s=>s!==so)}}
  fs.streams=fs.streams.filter(s=>s.a[0]!==u.id&&s.b[0]!==u.id);fs.signals=fs.signals.filter(g=>g.a[0]!==u.id&&g.b[0]!==u.id);fs.units=fs.units.filter(x=>x!==u)}}
 if(sel.s)fs.streams=fs.streams.filter(s=>s.id!==sel.s);
 if(sel.g)fs.signals=fs.signals.filter(g=>g.id!==sel.g);
 const sid=new Set(fs.streams.map(s=>s.id)),uid=new Set(fs.units.map(u=>u.id));fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg&&!sid.has(t.p.tg)&&!uid.has(t.p.tg))t.p.tg=null});
 fs.trend=(fs.trend||[]).filter(id=>uid.has(id));sel=null;openInsp(false);changed(true)}

/* ---------- inspector ---------- */
const H=(l,v,u,c)=>`<div${c?` class="${c}"`:""}><span>${l}</span><b>${v}</b>${u?`<em>${u}</em>`:""}</div>`;
const bar=(pct,cls,mark)=>`<div class="bar${cls?" "+cls:""}"><i style="width:${clamp(pct||0,0,100)}%"></i>${mark!==undefined?`<em style="left:${clamp(mark,0,100)}%"></em>`:""}</div>`;
function heroHTML(){if(!sel||!fs)return"";
 if(sel.s){const s=fs.streams.find(x=>x.id===sel.s);if(!s)return"";const z=s.s;return`<div class="hero">${H("FLOW",fmt(z.F,2),"L/s")+H("TEMP",fmt(z.T,1),"°C")+H("PRESS",fmt(z.P-PATM,2),"barg")+H("pH",fmt(pHOf(z.c),2))}</div>`}
 if(sel.g)return"";const u=unitBy(fs,sel.u);if(!u)return"";const z=u.s,io=cmp.io[u.id]||{},o=outS(u);let h="";
 switch(u.type){
 case"feed":h=H("FLOW",fmt(sumF(io.outs),2),"L/s")+H("TEMP",fmt(u.p.T,0),"°C")+(u.p.mode==="P"?H("SUPPLY",fmt(u.p.P,1),"barg"):"");break;
 case"product":h=H("FLOW",fmt(sumF(io.ins),2),"L/s");break;
 case"tank":{const L=z.V/vmax(u)*100;return`<div class="hero">${H("LEVEL",fmt(L,1),"%")+H("TEMP",fmt(z.T,1),"°C")+H("IN",fmt(z.Fin,2),"L/s")+H("OUT",fmt(z.Fout,2),"L/s")}</div>${bar(L,"pv")}`}
 case"drum":h=H("PRESS",z.rup?"RUPT":fmt(z.P-PATM,2),"barg")+H("IN",fmt(z.Fin,2),"L/s")+H("OUT",fmt(z.Fout,2),"L/s");break;
 case"valve":return`<div class="hero">${H("OPEN",z.trip?"TRIP":fmt(z.open,0),"%")+H("FLOW",fmt(z.F,2),"L/s")+H("ΔP",fmt(z.dP,2),"bar")}</div>${bar(z.open)}`;
 case"psv":h=H("STATE",z.burst?"BURST":z.open>0.5?"OPEN":"SHUT")+H("FLOW",fmt(z.F,2),"L/s")+H("SET",fmt(u.p.set,1),"barg");break;
 case"pump":case"comp":h=H("STATE",z.trip?"TRIP":u.p.on?"RUN":"STOP")+H("FLOW",fmt(z.F,2),"L/s")+H("SPEED",fmt(z.spd??100,0),"%");break;
 case"hx":h=H("DUTY",fmt(Math.abs(z.Q||0),0),"kW")+H("TUBE OUT",fmt(z.tO,1),"°C")+H("SHELL OUT",fmt(z.sO,1),"°C");break;
 case"heater":case"furnace":h=H("DUTY",fmt(z.Q,0),"kW")+(o?H("OUT",fmt(o.s.T,1),"°C"):"");break;
 case"cooler":h=o?H("OUT",fmt(o.s.T,1),"°C"):"";break;
 case"filter":h=H("ΔP",fmt(z.dP,2),"bar")+H("CLEAN",fmt((z.k??1)*100,0),"%");break;
 case"tx":{const V=VARS[u.p.v],pc=z.out&&z.out.out;return`<div class="hero">${H(V.n.toUpperCase(),z.bad?"BAD":fmt(z.v,V.d),V.u,"pv")+H("ALARM",z.alm||"—")}</div>${bar(pc,"pv")}`}
 case"pid":{const inf=info(cmp,srcOf(cmp,u,"pv"));const pv=z.pv===undefined?undefined:fromPct(inf,z.pv);
  return`<div class="hero">${H("PV",fmt(pv,inf.d),esc(inf.u),"pv")+H("SP",fmt(u.p.sp,inf.d),esc(inf.u))+H("OP",fmt(u.p.op,0),"%","op")}</div>${bar(z.pv,"pv",z.spP)}${bar(u.p.op)}`}
 case"hic":h=H("OP",fmt(u.p.op,0),"%","op");break;
 case"trip":return`<div class="st0${z.tr?" t":""}">${z.tr?"TRIPPED":"NORMAL"}${u.p.byp?" · BYPASSED":""}</div>`;
 case"esd":return`<div class="st0${u.p.on?" t":""}">${u.p.on?"ESD ACTIVE":"ARMED"}</div>`;
 case"sum":case"gain":case"sel":case"ll":h=H("OUT",fmt(z.out&&z.out.out,1),"%");break;
 case"ratio":h=H("RATIO",fmt(z.R,3))+H("OUT",fmt(z.out&&z.out.out,1),"%");break;
 case"split":h=H("A",fmt(z.out&&z.out.a,0),"%")+H("B",fmt(z.out&&z.out.b,0),"%");break;
 case"diff":{const inf=info(cmp,u);h=H("Δ",fmt((z.out&&z.out.out||0)/100*(inf.hi-inf.lo),2),esc(inf.u));break}}
 return h?`<div class="hero">${h}</div>`:""}
const has=(u,n)=>fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===n);
const NUM=(l,k,u,st,dis)=>`<div class="row"><label>${l}</label><div class="stp"><button data-st="${k}" data-d="${-st}"${dis?" disabled":""}>−</button><input class="num" inputmode="decimal" data-k="${k}" value="${u.p[k]===null||u.p[k]===undefined?"":+(+u.p[k]).toFixed(4)}"${dis?" disabled":""}><button data-st="${k}" data-d="${st}"${dis?" disabled":""}>+</button></div></div>`;
const OPT=(l,k,u)=>`<div class="row"><label>${l}</label><input class="num" inputmode="decimal" data-k="${k}" data-opt="1" placeholder="off" value="${u.p[k]===null||u.p[k]===undefined?"":u.p[k]}"></div>`;
const SL=(l,k,u)=>`<div class="row"><label>${l}</label><div class="sl"><input type="range" min="0" max="100" step="1" data-k="${k}" value="${clamp(+u.p[k]||0,0,100)}"><b>${fmt(u.p[k],0)}</b></div></div>`;
const SW=(l,k,u)=>`<div class="row"><label>${l}</label><button class="sw${u.p[k]?" on":""}" data-sw="${k}" aria-label="${l}"></button></div>`;
const SEL=(l,k,u,opts)=>`<div class="row"><label>${l}</label><select data-k="${k}">${opts.map(([a,b])=>`<option value="${a}"${String(u.p[k])===String(a)?" selected":""}>${b}</option>`).join("")}</select></div>`;
const MORE=h=>h?`<details><summary>More</summary>${h}</details>`:"";
const BT=(a,l,cls,dis)=>`<button data-act="${a}"${cls?` class="${cls}"`:""}${dis?" disabled":""}>${l}</button>`;
function stepOf(v){const a=Math.abs(v||0);return a>=200?10:a>=50?5:a>=10?1:a>=2?0.5:0.1}
const isManV=u=>u.type==="valve"&&MANV.has(u.p.st);
function opHTML(u){/* operating controls: both modes */
 switch(u.type){
 case"feed":return(u.p.mode==="F"?NUM("Flow L/s","F",u,stepOf(u.p.F)):NUM("Supply barg","P",u,0.5))+NUM("Temp °C","T",u,5);
 case"product":return NUM("Back press. barg","P",u,0.5);
 case"tank":return SW("Heater","heater",u)+(u.p.heater&&!has(u,"q")?SL("Heat %","q",u):"");
 case"drum":return u.s.rup?`<div class="btns">${BT("repair","Repair vessel","bad")}</div>`:"";
 case"valve":if(u.p.st==="check"||u.p.st==="orifice")return"";if(u.p.st==="xv"&&!has(u,"op"))return`<div class="segw">${BT("xvc","CLOSE",u.p.open<50?"on":"")}${BT("xvo","OPEN",u.p.open>=50?"on":"")}</div>`;return has(u,"op")?"":SL("Open %","open",u);
 case"psv":return u.s.burst?`<div class="btns">${BT("rdnew","Replace disk")}</div>`:"";
 case"pump":case"comp":return SW("Run","on",u)+(u.p.st!=="pd"&&!has(u,"op")?SL("Speed %","spd",u):"");
 case"heater":case"furnace":return has(u,"q")?"":SL("Duty %","q",u);
 case"cooler":return has(u,"q")?"":SL("Cooling %","q",u);
 case"filter":return`<div class="btns">${BT("clean","Clean")}</div>`;
 case"tx":return`<div class="btns">${BT("trend",(fs.trend||[]).includes(u.id)?"Un-trend":"Trend")}</div>`;
 case"pid":{const inf=info(cmp,srcOf(cmp,u,"pv"));const st=+niceCeil((inf.hi-inf.lo)/50).toPrecision(2),r=u.s.tune;
  return`<div class="segw">${["MAN","AUTO","CAS"].map(m=>`<button data-act="mode" data-m="${m}" class="${u.p.mode===m?"on":""}">${m}</button>`).join("")}</div>`+
  NUM(`SP ${esc(inf.u)}`,"sp",u,st,u.p.mode==="CAS")+(u.p.mode==="MAN"?SL("OP %","op",u):"")+
  `<div class="btns">${BT("tune","⚡ Auto-tune","go")}</div><div class="tune" id="tuneR">${u.p.action} · Kc ${u.p.kc} · Ti ${u.p.ti}s${r&&r.K!==undefined?`<br>K ${fmt(r.K,2)} · τ ${fmt(r.tau,0)}s · θ ${fmt(r.th,1)}s · OS ${fmt((r.os||0)*100,0)}%`:""}</div>`}
 case"hic":return SL("OP %","op",u);
 case"trip":return`<div class="btns">${BT("reset","RESET","",!u.s.tr||u.s.hit)}</div>`+SW("Bypass","byp",u);
 case"esd":return`<div class="btns">${u.p.on?BT("esd","RESET ESD"):BT("esd","ACTIVATE ESD","bad")}</div>`;
 case"ratio":return NUM("Ratio","R",u,0.05)}
 return""}
function designHTML(u){/* build-only settings */
 switch(u.type){
 case"feed":return SEL("Type","mode",u,[["F","Fixed flow"],["P","Pressure"]])+MORE(NUM("pH","pH",u,0.5)+NUM("Comp. x","x",u,0.1)+NUM("cp kJ/kg·K","cp",u,0.1));
 case"tank":return MORE(NUM("Area m²","area",u,0.5)+NUM("Height m","height",u,0.5)+NUM("Start level %","L0",u,5)+(u.p.heater?NUM("Heat max kW","Qmax",u,100):""));
 case"drum":return MORE(NUM("Capacity L/bar","C",u,10)+NUM("MAWP barg","mawp",u,0.5));
 case"valve":return(u.p.st==="check"?"":MORE(NUM("Size L/s·bar","Gmax",u,stepOf(u.p.Gmax))+(MANV.has(u.p.st)?"":SEL("Trim","ch",u,[["lin","Linear"],["eq","Equal %"]])+SEL("Fail","fail",u,[["FC","Fail closed"],["FO","Fail open"]]))));
 case"psv":return NUM(u.p.st==="prv"?"Outlet barg":"Set barg","set",u,0.5)+MORE(NUM("Size L/s·bar","Gmax",u,1));
 case"pump":return MORE(u.p.st==="pd"?NUM("Rate L/s","Fpd",u,0.5):NUM("Head bar","head",u,0.5)+NUM("Max flow L/s","Fr",u,1));
 case"comp":return MORE(NUM("Head bar","head",u,0.5)+NUM("Max flow L/s","Fr",u,5));
 case"hx":return MORE(NUM("UA kW/K","UA",u,1));
 case"heater":case"furnace":return MORE(NUM("Max kW","Qmax",u,100));
 case"cooler":return MORE(NUM("Coolant °C","Tcw",u,5)+NUM("Effectiveness","eff",u,0.05));
 case"filter":return MORE(NUM("Size L/s·bar","G",u,5)+NUM("Fouling","foul",u,0.5));
 case"tx":{const V=VARS[u.p.v];return`<div class="row"><label>On</label><b class="tune">${esc(targetName(u))}</b></div><div class="btns">${BT("reatt","Re-attach")}</div>`+
  `<div class="sub">ALARMS ${esc(V.u)}</div>`+OPT("HH","hh",u)+OPT("H","h",u)+OPT("L","l",u)+OPT("LL","ll",u)+
  MORE(NUM("Range low","lo",u,stepOf(u.p.hi))+NUM("Range high","hi",u,stepOf(u.p.hi))+(KINDS[u.p.k].v.length>1?SEL("Measures","v",u,KINDS[u.p.k].v.map(v=>[v,VARS[v].n])):"")+`<div class="btns">${BT("arange","Auto range")}</div>`)}
 case"pid":return MORE(NUM("Kc","kc",u,0.1)+NUM("Ti s","ti",u,stepOf(u.p.ti))+NUM("Td s","td",u,1)+SEL("Action","action",u,[["reverse","Reverse"],["direct","Direct"]])+SW("SP tracks PV in MAN","trk",u));
 case"trip":return SEL("Trips when","dir",u,[[">","above"],["<","below"]])+NUM("Limit","lim",u,stepOf(u.p.lim))+SW("Latch","latch",u);
 case"sum":return MORE(NUM("ka","ka",u,0.1)+NUM("kb","kb",u,0.1)+NUM("b0 %","b0",u,1)+`<div class="btns">${BT("zero","Zero b0")}</div>`);
 case"gain":return NUM("k","k",u,0.1)+NUM("Bias %","b",u,1);
 case"ratio":return MORE(NUM("R @ 0%","rlo",u,0.1)+NUM("R @ 100%","rhi",u,0.1));
 case"sel":return SEL("Pick","fn",u,[["HS","Higher"],["LS","Lower"]]);
 case"ll":return NUM("Gain","k",u,0.1)+NUM("Lead s","lead",u,1)+NUM("Lag s","lag",u,1)}
 return""}
function typeName(u){const it=Object.values(ITEMS).find(I=>I.t===u.type&&(I.p&&I.p.st?I.p.st===u.p.st:!u.p.st)&&(I.p&&I.p.style?I.p.style===u.p.style:!u.p.style));if(u.type==="tx")return u.p.sw?"Switch":u.p.ind?"Gauge":KINDS[u.p.k].n.replace(" transmitter","");return it?it.l:TYPES[u.type].n}
function renderInsp(){const el=$("insp");if(!fs||!sel){el.innerHTML="";return}const B=building();
 const head=(t,ty,ed)=>`<div class="ih">${ed?`<input class="tg" data-k="tag" value="${esc(t)}" aria-label="Tag"${B?"":" readonly"}>`:`<span class="tg">${esc(t)}</span>`}<span class="sp"></span><span class="ty">${esc(ty)}</span><button class="ib" data-act="close" aria-label="Close">×</button></div>`;
 if(sel.s){const s=fs.streams.find(x=>x.id===sel.s);if(!s){el.innerHTML="";return}const a=unitBy(fs,s.a[0]),b=unitBy(fs,s.b[0]);
  el.innerHTML=head(`${a&&a.tag} → ${b&&b.tag}`,"Stream")+`<div class="ib2"><div id="live">${heroHTML()}</div>`+(B?`<div class="sub">INSERT</div><div class="nx">${[["Valve","valve"],["Pump","pump"],["Exch.","hx"],["Check","check"],["Strainer","filter"],["Orifice","orifice"]].map(([l,i])=>`<button data-ins="${i}">+ ${l}</button>`).join("")}</div><div class="sub">MEASURE</div><div class="nx">${[["Flow","tx:FT"],["Temp.","tx:TT"],["Press.","tx:PT"]].map(([l,i])=>`<button data-sen="${i}">+ ${l}</button>`).join("")}</div><div class="btns">${BT("del","Delete","bad")}</div>`:"")+`</div>`;return}
 if(sel.g){const g=fs.signals.find(x=>x.id===sel.g);if(!g){el.innerHTML="";return}const a=unitBy(fs,g.a[0]),b=unitBy(fs,g.b[0]);
  el.innerHTML=head(`${a&&a.tag} → ${b&&b.tag}`,"Signal")+`<div class="ib2">${B?`<div class="btns">${BT("del","Delete","bad")}</div>`:""}</div>`;return}
 const u=unitBy(fs,sel.u);if(!u){el.innerHTML="";return}const nx=B&&NEXT[u.type==="tx"&&u.p.ind?"_":u.type];
 el.innerHTML=head(u.tag,typeName(u),true)+`<div class="ib2"><div id="live">${heroHTML()}</div>`+(nx?`<div class="sub">ADD NEXT</div><div class="nx">${nx.map(([l,a])=>`<button data-nx="${a}">+ ${l}</button>`).join("")}</div>`:"")+
  opHTML(u)+(B?designHTML(u)+`<div class="btns">${BT("flip","⇋ Flip")}${BT("del","Delete","bad")}</div>`:"")+`</div>`}
function liveInsp(){if(!sel)return;const e=$("live");if(e)e.innerHTML=heroHTML();const u=sel.u&&unitBy(fs,sel.u);if(u&&u.type==="trip"){const r=document.querySelector('#insp [data-act="reset"]');if(r)r.disabled=!u.s.tr||u.s.hit}}
const ins=$("insp");
ins.addEventListener("pointerdown",e=>{if(e.target.type==="range"&&building())snap()});
ins.addEventListener("input",e=>{const el=e.target;if(el.type!=="range"||!sel||!sel.u)return;const u=unitBy(fs,sel.u),v=+el.value;u.p[el.dataset.k]=v;if(u.type==="pid"&&el.dataset.k==="op")u.s.I=v-(u.p.kc*(u.s.e||0));const b=el.nextElementSibling;if(b)b.textContent=v});
ins.addEventListener("change",e=>{const el=e.target,k=el.dataset.k;if(!k||!fs||!sel||!sel.u)return;const u=unitBy(fs,sel.u);if(!u)return;
 if(el.type==="range"){if(!building())mark(`${u.tag} ${k} ${el.value}`);changed(true);return}
 if(k==="tag"){const t=el.value.trim().slice(0,24);if(!t){el.value=u.tag;return}if(fs.units.some(x=>x!==u&&x.tag===t)){el.classList.add("err");toast("Tag in use","w");return}snap();u.tag=t;el.classList.remove("err");changed(true);return}
 if(building())snap();let v;
 if(el.tagName==="SELECT")v=el.value;else if(el.dataset.opt&&el.value.trim()==="")v=null;else{v=parseFloat(el.value);if(isNaN(v)){renderInsp();return}v=limit(u,k,v)}
 u.p[k]=v;if(u.type==="tx"&&k==="v")freshRange(u);if(!building())mark(`${u.tag} ${k} ${fmt(v,2)}`);changed(true)});
ins.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!fs)return;const u=sel&&sel.u?unitBy(fs,sel.u):null;
 if(b.dataset.nx)return nextAct(b.dataset.nx);
 if(b.dataset.ins&&sel&&sel.s){const s=fs.streams.find(x=>x.id===sel.s);if(!s)return;snap();s._p=route(fs,s.a,s.b);const m=midOf(s._p);return done(insertInline(b.dataset.ins,{s,n:nearestOnPoly(s._p,m.x,m.y)}))}
 if(b.dataset.sen&&sel&&sel.s)return addSensor(b.dataset.sen,null,fs.streams.find(x=>x.id===sel.s));
 if(b.dataset.st&&u){if(building())snap();const k=b.dataset.st;let v=limit(u,k,+((+u.p[k]||0)+(+b.dataset.d)).toFixed(4));u.p[k]=v;if(!building())mark(`${u.tag} ${k} ${fmt(v,2)}`);changed(true);return}
 if(b.dataset.sw&&u){if(building())snap();const k=b.dataset.sw;u.p[k]=!u.p[k];if(u.type==="tank"&&k==="heater"&&!u.p.heater)fs.signals=fs.signals.filter(g=>!(g.b[0]===u.id&&g.b[1]==="q"));if(!building())mark(`${u.tag} ${k} ${u.p[k]?"on":"off"}`);changed(true);return}
 const a=b.dataset.act;if(!a)return;
 if(a==="close")select(null);
 else if(a==="del")del();
 else if(a==="flip"&&u){snap();u.flip=!u.flip;changed(true)}
 else if(a==="trend"&&u){fs.trend=fs.trend||[];const i=fs.trend.indexOf(u.id);i>=0?fs.trend.splice(i,1):fs.trend.push(u.id);renderInsp()}
 else if(a==="mode"&&u){u.p.mode=b.dataset.m;u.s.shed=false;mark(`${u.tag} ${u.p.mode}`);changed(true)}
 else if(a==="tune"&&u){$("tuneR").textContent="tuning…";setTimeout(()=>{const r=bumpTest(fs,u.id);if(r.err){$("tuneR").textContent=r.err;return}Object.assign(u.p,{action:r.action,kc:+r.kc.toFixed(2),ti:+r.ti.toFixed(1),td:0});if(u.p.mode==="MAN")u.p.mode="AUTO";u.p.cm=true;u.s.tune=r;changed(true);toast(`${u.tag} ✓ Kc ${u.p.kc} · Ti ${u.p.ti}s`)},30)}
 else if(a==="arange"&&u){snap();freshRange(u);changed(true)}
 else if(a==="reatt"&&u){const c=targetsFor(fs,u.p.k);startPick("Tap what it measures",o=>o.u?c.some(x=>x.kind==="unit"&&x.u.id===o.u.id):o.s?c.some(x=>x.kind==="stream"&&x.s.id===o.s.id):false,o=>{snap();u.p.tg=o.u?o.u.id:o.s.id;freshRange(u);changed(true);select({u:u.id})})}
 else if(a==="zero"&&u){snap();const v=sig(cmp,u,"b");if(v!==undefined)u.p.b0=+v.toFixed(2);changed(true)}
 else if(a==="reset"&&u){u.s.tr=false;mark(`${u.tag} reset`);changed(true)}
 else if(a==="esd"&&u){u.p.on=!u.p.on;if(!u.p.on)fs.units.forEach(t=>{if(t.type==="trip")t.s.tr=t.s.hit||false});mark(u.p.on?"ESD":"ESD reset");changed(true)}
 else if(a==="xvo"&&u){u.p.open=100;mark(`${u.tag} open`);changed(true)}else if(a==="xvc"&&u){u.p.open=0;mark(`${u.tag} close`);changed(true)}
 else if(a==="rdnew"&&u){u.s.burst=false;changed(true)}
 else if(a==="repair"&&u){initState(u,true);changed(true)}
 else if(a==="clean"&&u){u.s.k=1;mark(`${u.tag} cleaned`);changed(true)}});
function mark(l){fs.ev=fs.ev||[];fs.ev.push({t:fs.t,l});if(fs.ev.length>30)fs.ev.shift()}

/* ---------- palette ---------- */
function iconUnit(it){const I=ITEMS[it],t=I.t;const p={...TYPES[t].p,...(I.p||{})};return{id:"pal",type:t,x:0,y:0,tag:I.t==="tx"?(p.pre||p.k)+"-":(p.ico||""),p,s:{}}}
function palIcon(it){const u=iconUnit(it),b=TYPES[u.type].box,pad=4,top=u.p.style==="reactor"?-80:b[1]-(u.type==="psv"?4:0);
 return`<svg viewBox="${b[0]-pad} ${top-pad} ${b[2]-b[0]+2*pad} ${b[3]-top+2*pad}" aria-hidden="true">${unitSvg(u,false,true)}</svg>`}
function renderPal(){$("tabs").innerHTML=SECTIONS.map(([h],i)=>`<button data-tab="${i}" class="${i===palTab?"on":""}">${h}</button>`).join("");
 $("its").innerHTML=SECTIONS[palTab][1].map(k=>`<button class="it" data-it="${k}" title="${ITEMS[k].l}">${palIcon(k)}<span>${ITEMS[k].l}</span></button>`).join("");$("its").scrollLeft=0;$("its").scrollTop=0}
$("tabs").onclick=e=>{const b=e.target.closest("[data-tab]");if(!b)return;palTab=+b.dataset.tab;renderPal()};
renderPal();
let pdrag=null;
$("its").addEventListener("pointerdown",e=>{const b=e.target.closest("[data-it]");if(!b||!fs)return;pdrag={it:b.dataset.it,b,x:e.clientX,y:e.clientY,id:e.pointerId,on:false}});
$("its").addEventListener("pointermove",e=>{if(!pdrag||pdrag.id!==e.pointerId)return;const dx=e.clientX-pdrag.x,dy=e.clientY-pdrag.y;
 if(!pdrag.on){if(mobile()?dy<-14&&Math.abs(dy)>Math.abs(dx)*1.5:Math.hypot(dx,dy)>8){pdrag.on=true;try{pdrag.b.setPointerCapture(e.pointerId)}catch(_){}}else return}
 const w=toWorld(e.clientX,e.clientY);$("ghost").innerHTML=`<g transform="translate(${w.x} ${w.y})" opacity=".6">${unitSvg(iconUnit(pdrag.it),false,true)}</g>`});
function palUp(e){if(!pdrag||pdrag.id!==e.pointerId)return;const d=pdrag;pdrag=null;$("ghost").innerHTML="";if(e.type==="pointercancel")return;
 if(!d.on){smartAdd(d.it);return}const r=cv.getBoundingClientRect();if(e.clientX>r.left&&e.clientX<r.right&&e.clientY>r.top&&e.clientY<r.bottom){const w=toWorld(e.clientX,e.clientY);placeAt(d.it,w.x,w.y)}}
$("its").addEventListener("pointerup",palUp);$("its").addEventListener("pointercancel",palUp);

/* ---------- canvas pointer ---------- */
const ptrs=new Map();let drag=null,pan=null,pinch=null,portDown=null;
function zoomAt(cx,cy,k,c0){const r=cv.getBoundingClientRect();const wx=(cx-r.left-c0.x)/c0.k,wy=(cy-r.top-c0.y)/c0.k;cam={k,x:cx-r.left-wx*k,y:cy-r.top-wy*k};applyCam();if(building())dirty=true}
cv.addEventListener("pointerdown",e=>{if(!fs)return;try{cv.setPointerCapture(e.pointerId)}catch(_){}ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(ptrs.size===2){const[a,b]=[...ptrs.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,c:{...cam}};drag=null;pan=null;return}
 const t=e.target;
 if(pick){pan={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false,tap:t};return}
 const pt=t.closest("[data-pt]");if(pt&&building()){const[a,b]=pt.dataset.pt.split("|");const was=connecting;handlePort(a,b);if(!was&&connecting)portDown={u:a,n:b};return}
 const un=t.closest("[data-u]");if(un){const u=unitBy(fs,un.dataset.u);if(u){drag={u,sx:e.clientX,sy:e.clientY,ux:u.x,uy:u.y,moved:false};return}}
 const st=t.closest("[data-s]");if(st){select({s:st.dataset.s});return}
 const sg=t.closest("[data-g]");if(sg){select({g:sg.dataset.g});return}
 pan={x:e.clientX,y:e.clientY,cx:cam.x,cy:cam.y,moved:false}});
cv.addEventListener("pointermove",e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&ptrs.size===2){const[a,b]=[...ptrs.values()];zoomAt(pinch.cx,pinch.cy,clamp(pinch.c.k*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,0.25,3),pinch.c);return}
 if(drag){if(!building())return;const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;if(!drag.moved&&Math.hypot(dx,dy)<6)return;if(!drag.moved){snap();drag.moved=true}drag.u.x=snapG(drag.ux+dx/cam.k);drag.u.y=snapG(drag.uy+dy/cam.k);dirty=true;return}
 if(pan){const dx=e.clientX-pan.x,dy=e.clientY-pan.y;if(!pan.moved&&Math.hypot(dx,dy)<6)return;pan.moved=true;cam.x=pan.cx+dx;cam.y=pan.cy+dy;applyCam()}});
function pUp(e){ptrs.delete(e.pointerId);if(pinch){if(ptrs.size<2)pinch=null;return}
 if(portDown){const p0=portDown;portDown=null;const el=document.elementFromPoint(e.clientX,e.clientY),pt=el&&el.closest&&el.closest("[data-pt]");if(pt&&connecting){const[a,b]=pt.dataset.pt.split("|");if(a!==p0.u||b!==p0.n)handlePort(a,b)}return}
 if(drag){const u=drag.u;if(!drag.moved)select({u:u.id});else{if(u.type==="tx"){const old=u.p.tg;if(!attachNearest(fs,u,u.x,u.y,200))u.p.tg=old}changed(true)}drag=null}
 else if(pan){if(!pan.moved){if(pan.tap){const t=pan.tap,un=t.closest&&t.closest("[data-u]"),st=t.closest&&t.closest("[data-s]");if(un)pickTap({u:unitBy(fs,un.dataset.u)});else if(st)pickTap({s:fs.streams.find(x=>x.id===st.dataset.s)})}
  else if(connecting){connecting=null;dirty=true;pill()}else if(sel)select(null)}pan=null}}
cv.addEventListener("pointerup",pUp);cv.addEventListener("pointercancel",pUp);
cv.addEventListener("wheel",e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,clamp(cam.k*Math.exp(-e.deltaY*0.0015),0.25,3),cam)},{passive:false});
function fit(){const W=cv.clientWidth,Hh=cv.clientHeight;if(!W||!Hh)return;if(!fs.units.length){cam={x:W/2,y:Hh/2,k:1};applyCam();return}
 let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const u of fs.units){const b=boxOf(u,24);x0=Math.min(x0,b[0]);y0=Math.min(y0,b[1]-14);x1=Math.max(x1,b[2]);y1=Math.max(y1,b[3]+30)}
 const top=!building()&&$("acts").children.length?44:10,bot=!building()?34:0;const k=clamp(Math.min(W/(x1-x0),(Hh-top-bot)/(y1-y0)),mobile()?0.5:0.3,1.4);cam={k,x:(W-(x1-x0)*k)/2-x0*k,y:top+(Hh-top-bot-(y1-y0)*k)/2-y0*k};applyCam();dirty=true}
$("zin").onclick=()=>{const r=cv.getBoundingClientRect();zoomAt(r.left+r.width/2,r.top+r.height/2,clamp(cam.k*1.25,0.25,3),cam)};
$("zout").onclick=()=>{const r=cv.getBoundingClientRect();zoomAt(r.left+r.width/2,r.top+r.height/2,clamp(cam.k/1.25,0.25,3),cam)};
$("zfit").onclick=fit;
document.addEventListener("keydown",e=>{if(!$("sheet").classList.contains("on"))return;const tg=e.target.tagName;if(tg==="INPUT"||tg==="TEXTAREA"||tg==="SELECT")return;
 if(e.key==="Escape"){pick=null;connecting=null;pill();dirty=true;select(null)}
 else if((e.key==="Delete"||e.key==="Backspace")&&sel){e.preventDefault();del()}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"){e.preventDefault();e.shiftKey?redo():undo()}
 else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="y"){e.preventDefault();redo()}
 else if(e.key===" "&&!building()){e.preventDefault();toggleRun()}});

/* ---------- build / simulate ---------- */
function preChecks(){const out=validate(fs,cmp).filter(i=>i.l!=="info");
 if(!fs.units.length)out.push({l:"err",m:"Sheet is empty"});
 else if(!fs.units.some(u=>u.type==="feed"))out.push({l:"err",m:"No feed"});
 for(const u of fs.units){if(u.type==="pid"&&u.p.cm===false)out.push({l:"warn",id:u.id,m:`${u.tag} · not tuned`});
  if(u.type==="feed"&&u.p.mode==="P"){const g=cmp.segs.find(s=>s.a.u===u);if(g&&g.b&&!g.items.some(i=>i.el&&(i.el.type==="valve"||i.el.type==="psv"||i.el.type==="filter")))out.push({l:"warn",id:u.id,m:`${u.tag} · pressure feed with no valve`})}
  if(u.type==="drum"&&!fs.streams.some(s=>s.a[0]===u.id&&unitBy(fs,s.b[0])&&unitBy(fs,s.b[0]).type==="psv"))out.push({l:"warn",id:u.id,m:`${u.tag} · no relief valve`})}
 return out}
function trySim(){if(!fs)return;if(!building())return;cmp=compile(fs);const L=preChecks(),E=L.filter(i=>i.l==="err"),W=L.filter(i=>i.l==="warn");
 const row=i=>`<div class="iss" data-id="${esc(i.id||"")}"><i class="${i.l==="err"?"e":""}"></i>${esc(i.m)}</div>`;
 if(E.length){modal(`<h3>Fix before simulating</h3>${E.map(row).join("")}${W.map(row).join("")}<div class="btns"><button data-mclose class="on">OK</button></div>`);return}
 if(W.length){modal(`<h3>Check</h3>${W.map(row).join("")}<div class="btns"><button data-mclose>Back</button><button data-runany class="on">Run anyway</button></div>`);return}
 setMode("sim")}
function setMode(m){mode=m;document.body.className=m;$("bldB").classList.toggle("on",m==="build");$("simB").classList.toggle("on",m==="sim");pick=null;connecting=null;pill();
 if(m==="sim"){clearTimeout(psT);fs.units.forEach(u=>initState(u));if(!running)toggleRun()}else{if(running)toggleRun();score=null;$("score").classList.remove("on")}
 issues=validate(fs,cmp);chip();renderInsp();dirty=true;requestAnimationFrame(()=>{fit();drawTrend()})}
$("bldB").onclick=()=>{if(!building())setMode("build")};$("simB").onclick=trySim;

/* ---------- score card ---------- */
function mainPid(){const p=fs.units.filter(u=>u.type==="pid");return p.find(u=>u.p.mode!=="MAN"&&u.p.mode!=="CAS")||p[0]}
function startScore(label){const p=mainPid();if(!p||p.p.mode==="MAN"){score=null;$("score").classList.remove("on");return}score={id:p.id,label,t0:fs.t,T:300,iae:0,last:fs.t,max:0};$("score").classList.add("on")}
function tickScore(dt){if(!score||score.done)return;const p=unitBy(fs,score.id);if(!p||p.s.pv===undefined)return;const e=Math.abs(p.s.pv-p.s.spP);score.iae+=e*dt;score.max=Math.max(score.max,e);if(e>2)score.last=fs.t;
 if(fs.t-score.t0>=score.T){score.done=true;score.ok=fs.t-score.last>=30;const k=`${fs.scn||fs.name}|${score.label}`;let b={};try{b=JSON.parse(localStorage.getItem(BEST)||"{}")}catch(_){}score.best=b[k];if(score.ok&&(!b[k]||score.iae<b[k])){b[k]=+score.iae.toFixed(0);score.nb=true;try{localStorage.setItem(BEST,JSON.stringify(b))}catch(_){}}}}
function drawScore(){if(!score)return;const p=unitBy(fs,score.id);if(!p)return;const el=$("score"),el2=fs.t-score.t0;
 el.innerHTML=`<span class="mu">${esc(p.tag)} · ${esc(score.label)}</span><b>IAE ${fmt(score.iae,0)}</b><span>Settle ${score.done?(score.ok?fmt(score.last-score.t0,0)+" s":"—"):fmt(Math.max(0,score.last-score.t0),0)+" s"}</span>`+
  (score.done?`<span class="${score.ok?"ok":"no"}">${score.ok?"✓ settled":"✗ not settled"}${score.nb?" · best":score.best?` · best ${score.best}`:""}</span>`:`<span class="mu">${Math.floor(el2/60)}:${String(Math.floor(el2%60)).padStart(2,"0")} / 5:00</span>`)}

/* ---------- trend ---------- */
function featured(){if(sel&&sel.u){const u=unitBy(fs,sel.u);if(u&&u.type==="pid")return u;if(u&&u.type==="tx"){const g=fs.signals.find(g=>g.a[0]===u.id&&g.b[1]==="pv");const p=g&&unitBy(fs,g.b[0]);if(p&&p.type==="pid")return p;return u}}return null}
function series(){const out=[];let ci=0;const f=featured();
 const pids=f?(f.type==="pid"?[f]:[]):fs.units.filter(u=>u.type==="pid").slice(0,3);
 for(const u of pids){const c=COL[ci++%COL.length];out.push({k:u.id+":pv",u,c,w:1.8},{k:u.id+":sp",u,c,w:1,dash:[5,4],alpha:.8},{k:u.id+":op",u,c:"#9aa4ad",w:1,dash:[1,3],alpha:.7})}
 const pins=f&&f.type==="tx"?[f.id]:(fs.trend||[]).slice();if(!out.length&&!pins.length)fs.units.forEach(u=>{if(u.type==="tx"&&!u.p.ind&&pins.length<3)pins.push(u.id)});
 for(const id of pins){const u=unitBy(fs,id);if(u&&u.type==="tx")out.push({k:u.id+":tx",u,c:COL[ci++%COL.length],w:1.6})}return out}
function sample(){const v={};for(const u of fs.units){if(u.type==="pid"){v[u.id+":pv"]=u.s.pv;v[u.id+":sp"]=u.s.spP;v[u.id+":op"]=u.p.op}else if(u.type==="tx")v[u.id+":tx"]=u.s.out&&u.s.out.out}hist.push({t:fs.t,v});if(hist.length>1500)hist.shift()}
function drawTrend(){const c=$("tr"),W=c.clientWidth,Hh=c.clientHeight;if(!W||!Hh||!fs)return;const dpr=window.devicePixelRatio||1;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(Hh*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(Hh*dpr)}
 const x=c.getContext("2d");x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,Hh);const S=series(),L=34,R=4,T=4,B=13,pw=W-L-R,ph=Hh-T-B;
 const f0=S[0],inf=f0?(f0.u.type==="pid"?info(cmp,srcOf(cmp,f0.u,"pv")):{lo:f0.u.p.lo,hi:f0.u.p.hi,u:VARS[f0.u.p.v].u,d:VARS[f0.u.p.v].d}):{lo:0,hi:100,u:"%",d:0};
 x.font="9px ui-monospace,monospace";x.lineWidth=1;
 for(let i=0;i<=4;i++){const y=T+ph*i/4;x.strokeStyle="#1b2025";x.beginPath();x.moveTo(L,y);x.lineTo(W-R,y);x.stroke();x.fillStyle="#56616a";const v=inf.lo+(inf.hi-inf.lo)*(1-i/4);x.fillText(Math.abs(v)>=100?v.toFixed(0):v.toFixed(Math.min(1,inf.d)),1,y+3)}
 const span=300,t1=Math.max(fs.t,span),t0=t1-span;const X=t=>L+(t-t0)/span*pw,Y=v=>T+ph*(1-clamp(v,-4,104)/100);
 for(let m=0;m<=5;m++){const tt=t1-m*60,px=X(tt);x.strokeStyle="#15191d";x.beginPath();x.moveTo(px,T);x.lineTo(px,T+ph);x.stroke();x.fillStyle="#56616a";x.fillText(m?`-${m}m`:"0",Math.max(L,px-(m?12:6)),Hh-2)}
 for(const ev of fs.ev||[]){if(ev.t<t0)continue;const px=X(ev.t);x.strokeStyle="#9aa4ad55";x.setLineDash([3,3]);x.beginPath();x.moveTo(px,T);x.lineTo(px,T+ph);x.stroke();x.setLineDash([]);x.fillStyle="#9aa4ad";x.fillText(ev.l.slice(0,22),Math.min(px+3,W-120),T+9)}
 for(const s of S){x.strokeStyle=s.c;x.globalAlpha=s.alpha||1;x.lineWidth=s.w;x.setLineDash(s.dash||[]);x.beginPath();let on=false;
  for(const p of hist){if(p.t<t0)continue;const v=p.v[s.k];if(v===undefined||v===null||isNaN(v)){on=false;continue}const px=X(p.t),py=Y(v);on?x.lineTo(px,py):x.moveTo(px,py);on=true}x.stroke()}
 x.globalAlpha=1;x.setLineDash([]);
 $("lg").innerHTML=S.filter(s=>!s.k.endsWith(":sp")&&!s.k.endsWith(":op")).map(s=>{const u=s.u;
  if(u.type==="pid"){const i2=info(cmp,srcOf(cmp,u,"pv"));return`<span><i style="background:${s.c}"></i>${esc(u.tag)} <b>${fmt(u.s.pv===undefined?undefined:fromPct(i2,u.s.pv),i2.d)}</b> / ${fmt(u.p.sp,i2.d)} ${esc(i2.u)} · OP ${fmt(u.p.op,0)}%</span>`}
  const V=VARS[u.p.v];return`<span><i style="background:${s.c}"></i>${esc(u.tag)} <b>${fmt(u.s.v,V.d)}</b> ${V.u}</span>`}).join("")+(S.some(s=>s.u.type==="pid")?`<span>━ PV ┅ SP ··· OP</span>`:"")}

/* ---------- loop ---------- */
let last=performance.now(),acc=0,lastTr=0,lastPane=0,lastIss=0;
function stepSim(n){for(let i=0;i<n;i++){step(fs,cmp,0.1);tickScore(0.1);if(fs.t-lastSample>=0.499){sample();lastSample=fs.t}}}
function loop(now){requestAnimationFrame(loop);if(!fs||!$("sheet").classList.contains("on")){last=now;return}
 const rdt=Math.min(0.25,(now-last)/1000);last=now;
 if(running&&!building()){acc+=rdt*speed;let n=Math.floor(acc/0.1);if(n>300){n=300;acc=0}else acc-=n*0.1;const t0=performance.now();for(let i=0;i<n;i++){stepSim(1);if(performance.now()-t0>30){acc=0;break}}}
 if(dirty)renderAll();else updateDyn();
 if(now-lastTr>200){drawTrend();drawScore();lastTr=now}
 if(now-lastPane>300){liveInsp();lastPane=now}
 if(now-lastIss>500){checkIssues();lastIss=now}}
requestAnimationFrame(loop);
function checkIssues(){if(building()){const n=validate(fs,cmp);const sg=n.map(i=>i.id+i.l).join();if(sg!==marks){marks=sg;dirty=true}issues=n;chip();if($("issP").classList.contains("on"))issList();$("alm").innerHTML="";return}
 alms=alarms(fs);const sg=alms.map(a=>a.id+a.sev).join();if(sg!==marks){marks=sg;dirty=true}
 $("alm").innerHTML=alms.slice(0,6).map(a=>`<span class="s${a.sev}" data-id="${esc(a.id)}"><i></i>${esc(a.m)}</span>`).join("")+(alms.length>6?`<span class="s1">+${alms.length-6}</span>`:"")}
$("alm").onclick=e=>{const d=e.target.closest("[data-id]");if(d&&d.dataset.id)select({u:d.dataset.id})};
function toggleRun(){running=!running;const b=$("runB");b.textContent=running?"❚❚":"▶";b.setAttribute("aria-label",running?"Pause":"Run")}
$("runB").onclick=toggleRun;
document.querySelectorAll("[data-sp]").forEach(b=>b.onclick=()=>{speed=+b.dataset.sp;document.querySelectorAll("[data-sp]").forEach(x=>x.classList.toggle("on",x===b))});
$("undoB").onclick=undo;$("redoB").onclick=redo;
function chip(){const e=issues.filter(i=>i.l==="err").length,w=issues.filter(i=>i.l==="warn").length;const c=$("chip");c.className="chip bo"+(e?" e":w?" w":"");c.querySelector("span").textContent=e?e+"":w?w+"":"OK"}
function popAt(p,btn){document.querySelectorAll(".pop").forEach(x=>{if(x!==p)x.classList.remove("on")});const r=btn.getBoundingClientRect();p.classList.toggle("on");p.style.top=(r.bottom+6)+"px";p.style.right=Math.max(6,innerWidth-r.right)+"px"}
function issList(){const p=$("issP");p.innerHTML=issues.length?issues.map(i=>`<div class="iss" data-id="${esc(i.id||"")}"><i class="${i.l==="err"?"e":""}"></i>${esc(i.m)}</div>`).join(""):`<div class="iss"><i class="k"></i>OK</div>`}
$("chip").onclick=e=>{issList();popAt($("issP"),$("chip"));e.stopPropagation()};
$("issP").onclick=e=>{const d=e.target.closest("[data-id]");if(d&&d.dataset.id){$("issP").classList.remove("on");select({u:d.dataset.id})}};
$("menuB").onclick=e=>{popAt($("menu"),$("menuB"));e.stopPropagation()};
document.addEventListener("pointerdown",e=>{if(!e.target.closest(".pop")&&!e.target.closest("#chip")&&!e.target.closest("#menuB"))document.querySelectorAll(".pop").forEach(x=>x.classList.remove("on"))});
$("menu").onclick=e=>{const b=e.target.closest("[data-m]");if(!b)return;$("menu").classList.remove("on");const m=b.dataset.m;
 if(m==="save")save();else if(m==="export")exportM();else if(m==="import")importM();
 else if(m==="reset"){if(fs.scn)openScenario(fs.scn);else{initAll(fs);hist=[];fs.ev=[];lastSample=0;score=null;$("score").classList.remove("on");changed(true)}}
 else if(m==="clear"&&building()){snap();fs.units=[];fs.streams=[];fs.signals=[];fs.trend=[];sel=null;openInsp(false);changed(true)}};
$("nmI").onchange=()=>{fs.name=$("nmI").value.trim().slice(0,60)||fs.name};

/* ---------- open / save ---------- */
function show(id){document.querySelectorAll(".screen").forEach(s=>s.classList.toggle("on",s.id===id));window.scrollTo(0,0)}
function actsBar(){const s=scnOf();$("acts").innerHTML=s?s.lesson.exps.map((x,i)=>`<button data-x="${i}">⚡ ${esc(x.l)}</button>`).join("")+`<button data-x="r" aria-label="Restart">↺</button>`:""}
$("acts").onclick=e=>{const b=e.target.closest("[data-x]");if(!b)return;const s=scnOf();if(!s)return;if(b.dataset.x==="r"){openScenario(fs.scn);return}const x=s.lesson.exps[+b.dataset.x];x.f(fs);mark(x.l);changed(true);startScore(x.l);if(!running)toggleRun()};
function openSheet(f,m){fs=f;fs.trend=fs.trend||[];fs.signals=fs.signals||[];fs.n=fs.n||999;fs.units.forEach(u=>initState(u));fs.streams.forEach(s=>{s.s=s.s||{F:0,T:20,c:0,x:0,P:PATM}});
 cmp=compile(fs);hist=[];undoS=[];redoS=[];updUndo();sel=null;pick=null;connecting=null;lastSample=fs.t;speed=1;score=null;$("score").classList.remove("on");document.querySelectorAll("[data-sp]").forEach(x=>x.classList.toggle("on",x.dataset.sp==="1"));
 $("nmI").value=fs.name;show("sheet");openInsp(false);actsBar();pill();setMode(m||"build");requestAnimationFrame(()=>{fit();renderAll()})}
function openScenario(id){const s=SCN.find(x=>x.id===id);if(!s)return goHome();const f=s.build();settle(f,900);f.scn=id;f.ev=[];openSheet(f,"sim");if(location.hash!=="#"+id)history.replaceState(null,"","#"+id)}
function newBlank(){openSheet(newSheet("New sheet"),"build");if(location.hash!=="#blank")history.replaceState(null,"","#blank")}
function goHome(){show("home");renderMine();if(location.hash&&location.hash!=="#home")history.replaceState(null,"","#home")}
const loadMine=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"[]")}catch(_){return[]}};
const saveMine=a=>{try{localStorage.setItem(KEY,JSON.stringify(a));return true}catch(_){return false}};
function renderMine(){const m=loadMine();$("mineW").style.display=m.length?"":"none";$("mine").innerHTML=m.map((x,i)=>{let pv="";try{pv=preview(sanitize(JSON.parse(x.data)).f)}catch(_){}return`<div class="card"><span class="pv">${pv}</span><span class="tx"><b>${esc(x.name)}</b><span class="r">${esc(new Date(x.t).toLocaleString())}</span></span><span class="row"><button data-mopen="${i}" class="go">Open</button><button data-mdel="${i}" class="bad">Delete</button></span></div>`}).join("")}
$("mine").addEventListener("click",e=>{const o=e.target.closest("[data-mopen]"),d=e.target.closest("[data-mdel]");const m=loadMine();
 if(o){try{openSheet(sanitize(JSON.parse(m[+o.dataset.mopen].data)).f,"build")}catch(_){toast("Can't read","w")}}
 if(d){m.splice(+d.dataset.mdel,1);saveMine(m);renderMine()}});
function save(){fs.name=$("nmI").value.trim().slice(0,60)||fs.name;const m=loadMine(),i=m.findIndex(x=>x.name===fs.name),rec={name:fs.name,data:ser(fs),t:Date.now()};if(i>=0)m[i]=rec;else m.unshift(rec);const ok=saveMine(m);toast(ok?(i>=0?"Saved · replaced":"Saved"):"Storage blocked · use Export",ok?"":"w")}
function modal(h){$("mbx").innerHTML=h;$("modal").classList.add("on")}
$("modal").addEventListener("click",e=>{if(e.target.id==="modal"||e.target.closest("[data-mclose]"))$("modal").classList.remove("on");
 const is=e.target.closest(".iss[data-id]");if(is&&is.dataset.id){$("modal").classList.remove("on");select({u:is.dataset.id});const u=unitBy(fs,is.dataset.id);if(u)ensureVisible(u)}
 if(e.target.closest("[data-runany]")){$("modal").classList.remove("on");setMode("sim")}
 if(e.target.closest("[data-copy]")){const t=$("mta");try{navigator.clipboard.writeText(t.value).then(()=>toast("Copied")).catch(()=>{t.select()})}catch(_){t.select()}}
 if(e.target.closest("[data-load]")){try{const r=sanitize(JSON.parse($("mta").value));$("modal").classList.remove("on");openSheet(r.f,"build");if(r.drop)toast(`Imported · ${r.drop} dropped`,"w")}catch(_){toast("Not a LoopLab sheet","w")}}});
function exportM(){modal(`<h3>Export</h3><textarea id="mta" readonly>${esc(ser(fs))}</textarea><div class="btns"><button data-copy class="on">Copy</button><button data-mclose>Close</button></div>`)}
function importM(){modal(`<h3>Import</h3><textarea id="mta" placeholder="Paste here"></textarea><div class="btns"><button data-load class="on">Open</button><button data-mclose>Cancel</button></div>`)}
$("impB").onclick=importM;$("homeB").onclick=goHome;$("newB").onclick=newBlank;
function toast(m,w){const d=document.createElement("div");d.className="toast"+(w?" "+w:"");d.textContent=m;const T=$("toasts");T.appendChild(d);while(T.children.length>2)T.firstChild.remove();setTimeout(()=>d.remove(),2600)}

/* ---------- home ---------- */
$("cards").innerHTML=SCN.map(s=>`<button class="card" data-open="${s.id}"><span class="pv">${preview(s.build())}</span><span class="tx"><span class="k">${esc(s.kind)}</span><b>${esc(s.title)}</b></span></button>`).join("");
$("cards").addEventListener("click",e=>{const b=e.target.closest("[data-open]");if(b)openScenario(b.dataset.open)});
window.addEventListener("resize",()=>{if(fs&&$("sheet").classList.contains("on"))drawTrend()});
function route_(){const h=location.hash.slice(1);if(SCN.some(s=>s.id===h)){if(!fs||fs.scn!==h||!$("sheet").classList.contains("on"))openScenario(h)}else if(h==="blank"){if(!fs||fs.scn||!$("sheet").classList.contains("on"))newBlank()}else goHome()}
window.addEventListener("hashchange",route_);route_();
window.LL={get fs(){return fs},get cmp(){return cmp},get mode(){return mode},get pick(){return pick},add:smartAdd,next:nextAct,sel:o=>select(o),tap:id=>{const u=unitBy(fs,id);return pickTap(u?{u}:{s:fs.streams.find(s=>s.id===id)})},sim:trySim,build:()=>setMode("build"),
 adv(s){stepSim(Math.round(s*10));renderAll();drawTrend();drawScore();liveInsp();checkIssues()}};
}
