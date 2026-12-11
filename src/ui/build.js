/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Placing, connecting and wiring units in Build mode. */
import { TYPES, MANV, KINDS, PATM, clamp, niceCeil, addUnit, addStream, addSignal, unitBy, initState, loopNo, ports, portOf, boxOf, segHits, route, nearestOnPoly, compile, srcOf, info, step, run, autoRange, targetsFor, defaultVar, attachNearest, concKey, concVar } from "../engine.js";
import { solutesAt } from "../flowsheet/chem-check.js";
import { portLabel } from "../flowsheet/wiring.js";
import { numOf } from "./symbols.js";
import { ITEMS } from "./library.js";
import { snapG } from "../storage/import-export.js";
import { tuneAsync } from "../control/tune-client.js";
import { ui, $, pd, building } from "./state.js";
import { isFree, compatible, whyNot, midOf } from "./canvas.js";
import { snap, feedRule, changed, select, openInsp, viewCenter, ensureVisible, streamAt, selectedUnits, selectedLinks, drawing } from "./edit.js";
import { toast } from "./sheets.js";
import { openSpec } from "./stream-spec.js";
import { scn, editable, editWhy, addWhy, linkWhy } from "./access.js";

export function mk(it,x,y){const I=ITEMS[it];const p={...(I.p||{})};if(I.t==="tx"){p.v=p.v||KINDS[p.k].v[0]}if(I.t==="pid")Object.assign(p,{cm:false,nosp:true,trk:false,mode:"MAN"});return addUnit(ui.fs,I.t,snapG(x),snapG(y),p)}
export function findFree(type,x,y){const b=TYPES[type].box;const segs=[];for(const s of ui.fs.streams){const p=s._p||route(ui.fs,s.a,s.b);for(let i=0;i<p.length-1;i++)segs.push([p[i],p[i+1]])}
 const hits=(cx,cy)=>{const B=[cx+b[0]-8,cy+b[1]-8,cx+b[2]+8,cy+b[3]+8];return ui.fs.units.some(o=>{if(type==="area"||o.type==="area")return false;const O=boxOf(o,18);return B[0]<O[2]&&B[2]>O[0]&&B[1]<O[3]&&B[3]>O[1]})||segs.some(([A,C])=>segHits(A.x,A.y,C.x,C.y,B))};
 const offs=[[0,0],[0,90],[0,-90],[100,0],[0,180],[0,-180],[100,90],[100,-90],[200,0],[-100,90],[0,270],[200,180],[-100,-90]];for(const[dx,dy]of offs)if(!hits(x+dx,y+dy))return{x:snapG(x+dx),y:snapG(y+dy)};return{x:snapG(x),y:snapG(y+300)}}
export function flowsNow(){const f2=structuredClone(ui.fs),c2=compile(f2);f2.units.forEach(x=>initState(x));run(f2,c2,1);return f2}
export function insertInline(it,hit){const p=hit.s._p,A=p[hit.n.i],B=p[hit.n.i+1],hz=A.y===B.y;
 let target=0;{const f2=flowsNow(),s2=f2.streams.find(x=>x.id===hit.s.id),up=unitBy(f2,hit.s.a[0]);target=s2&&s2.s?s2.s.F:0;if(up&&(up.type==="tank"||up.type==="drum"||up.type==="cstr")&&up.s.Fin>0.01)target=up.s.Fin}
 const u=mk(it,hit.n.x,hit.n.y);if(hz)u.y=Math.round(hit.n.y);else u.x=Math.round(hit.n.x);
 const oldB=hit.s.b.slice();hit.s.b=[u.id,"in"];const ns=addStream(ui.fs,u,"out",unitBy(ui.fs,oldB[0]),oldB[1]);
 ui.fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg===hit.s.id){const P=route(ui.fs,ns.a,ns.b);if(P.length>1&&nearestOnPoly(P,t.x,t.y).d<nearestOnPoly(route(ui.fs,hit.s.a,hit.s.b),t.x,t.y).d)t.p.tg=ns.id}});
 ui.cmp=compile(ui.fs);if(u.type==="valve"&&!["check","orifice"].includes(u.p.st))feedRule();if(u.type==="valve"&&target>0.01&&unitBy(ui.fs,hit.s.a[0]).type!=="feed")sizeValve(u,target);return u}
export function sizeValve(u,target){if(!(target>0.01))return false;for(let k=0;k<10;k++){const f2=structuredClone(ui.fs),c2=compile(f2);f2.units.forEach(x=>initState(x));const v=unitBy(f2,u.id);step(f2,c2,0.1);const F=v.s.F||0;if(F<1e-4)return false;const r=target/F;if(Math.abs(r-1)<0.02)break;u.p.Gmax=+clamp(u.p.Gmax*Math.pow(r,1.3),0.001,5000).toPrecision(3)}return true}
/** An analyser for concentration measures a substance that can be there. Its choice is changed only when it cannot. */
function fitConc(tx){const k=concKey(tx.p.v);if(!k||!tx.p.tg)return;const L=solutesAt(ui.fs,tx.p.tg);if(L.length&&!L.includes(k))tx.p.v=concVar(L[0])}
export function freshRange(tx){fitConc(tx);const f2=flowsNow(),c2=compile(f2),t2=unitBy(f2,tx.id);autoRange(c2,t2);for(const k of["lo","hi","h","l","hh","ll"])if(t2.p[k]!==undefined)tx.p[k]=t2.p[k];tx.s.f=undefined}
export function finals(u,kind){const out=[];const T=TYPES[u.type];if(kind==="ts"){if(T.ports.some(p=>p[0]==="ts")&&!(u.type==="valve"&&MANV.has(u.p.st)))out.push("ts");return out}
 if(u.type==="valve"&&!MANV.has(u.p.st))out.push("op");if(["heater","cooler","furnace"].includes(u.type))out.push("q");if(u.type==="tank"&&u.p.heater)out.push("q");
 if((u.type==="pump"&&u.p.st!=="pd")||u.type==="comp"||u.type==="cstr")out.push("op");if(u.type==="pid")out.push("sp");if(u.type==="sum")out.push("a");if(u.type==="split")out.push("in");if(u.type==="ratio")out.push("r");return out}
export const freeIn=(u,n)=>!ui.fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===n);
export function finalPorts(u,kind,self){if(self&&u.id===self.id)return[];return finals(u,kind).filter(n=>freeIn(u,n))}
export function targetName(u){const s=ui.fs.streams.find(x=>x.id===u.p.tg);if(s){const a=unitBy(ui.fs,s.a[0]),b=unitBy(ui.fs,s.b[0]);return`${a?a.tag:"?"} → ${b?b.tag:"?"}`}const t=unitBy(ui.fs,u.p.tg);return t?t.tag:"—"}
/** A new controller takes its letter, loop number and unit from what it measures, as soon as PV is connected: XIC-102 on LT-101 becomes LIC-101.
    A tag the user has chosen stays. The set point is never filled in: the user enters it (p.nosp until then). */
export function adopt(p){const c=compile(ui.fs),src=srcOf(c,p,"pv");if(!src)return;const inf=info(c,src);
 if((/^XIC-/.test(p.tag)||p.tag===p.s.tag0)&&inf.l!=="X"){const t=`${inf.l}IC-${numOf(src.tag)[1]||loopNo(ui.fs)}`,used=new Set(ui.fs.units.filter(u=>u!==p).map(u=>u.tag));p.tag=[t,..."ABCDEFGH"].map((x,i)=>i?t+x:x).find(x=>!used.has(x))||`${inf.l}IC-${loopNo(ui.fs)}`;p.s.tag0=p.tag}}
export function commission(p,cb){ui.cmp=compile(ui.fs);const pvSrc=srcOf(ui.cmp,p,"pv"),og=ui.fs.signals.find(g=>g.a[0]===p.id&&g.a[1]==="op");if(!pvSrc||!og)return;
 if(scn()){const t=unitBy(ui.fs,og.b[0]);p.p.op=t&&t.type==="valve"?t.p.open:p.p.op;p.p.mode="MAN";p.s.I=p.p.op;p.p.cm=true;toast(`${p.tag} is in MAN. ${p.p.nosp&&!srcOf(ui.cmp,p,"sp")?"Enter its set point and tuning":"Set its tuning"}, then switch to ${srcOf(ui.cmp,p,"sp")?"CAS":"AUTO"}`);return}
 const inf=info(ui.cmp,pvSrc),num=numOf(pvSrc.tag)[1]||String(loopNo(ui.fs));
 adopt(p);
 const tgt=unitBy(ui.fs,og.b[0]);if(tgt&&tgt.type==="valve"&&/^HV-/.test(tgt.tag))tgt.tag=`${inf.l}V-${num}`;
 if(tgt&&tgt.type==="valve")p.p.op=tgt.p.open;else if(tgt&&finals(tgt).includes("q")&&og.b[1]==="q"){if(!(tgt.p.q>5))tgt.p.q=50;p.p.op=tgt.p.q}else if(tgt&&og.b[1]==="op"&&(tgt.type==="pump"||tgt.type==="comp"||tgt.type==="cstr"))p.p.op=tgt.p.spd??100;
 p.p.cm=true;toast(`${p.tag} · tuning…`);
 setTimeout(async()=>{const f0=ui.fs,r=await tuneAsync(ui.fs,p.id);if(ui.fs!==f0)return;if(r.err){toast(`${p.tag}: ${r.err}`,"w");changed(true);return}
  Object.assign(p.p,{action:r.action,kc:+r.kc.toFixed(2),ti:+r.ti.toFixed(1),td:0,mode:srcOf(ui.cmp,p,"sp")?"CAS":p.p.nosp?"MAN":"AUTO"});p.s.tune=r;
  toast(`${p.tag} ✓ ${r.action} · Kc ${p.p.kc} · Ti ${p.p.ti}s${p.p.nosp&&p.p.mode==="MAN"?". Now enter SP and switch to AUTO":""}`);changed(true);if(cb)cb()},40)}

/* ---------- pick mode (tap a target) ---------- */
export function startPick(prompt,ok,done){ui.pick={prompt,ok,done};ui.sel=null;ui.connecting=null;openInsp(false);pill();ui.dirty=true}
export function endPick(){ui.pick=null;pill();ui.dirty=true}
export function pill(){const c=ui.connecting,cu=c&&unitBy(ui.fs,c.u),cp=cu&&portOf(cu,c.n),t=ui.pick?ui.pick.prompt:!cp?"":c.k==="p"?"Drop the pipe on a unit, on another pipe to join it, or on empty canvas to end it":c.d==="out"?`${cu.tag} ${portLabel(cu,cp)} is an output · drop it on the unit that receives it`:`${cu.tag} ${portLabel(cu,cp)} is an input · drop it on the unit that sends the signal`;$("pillT").textContent=t;$("pill").classList.toggle("on",!!t)}
$("pillX").onclick=()=>{ui.pick=null;ui.connecting=null;pill();ui.dirty=true};
export function pickTap(o){if(!ui.pick)return false;if(!ui.pick.ok(o)){toast("Not that one","w");return true}const p=ui.pick;ui.pick=null;pill();p.done(o);ui.dirty=true;return true}

/* ---------- add parts ---------- */
export const anchorU=()=>ui.sel&&ui.sel.u?unitBy(ui.fs,ui.sel.u):null;
export const freeP=(u,d)=>ports(u).filter(p=>p.k==="p"&&p.d===d&&isFree(u,p));
export const offP=(p,dir)=>({x:p.x+(p.nx?p.nx*170:170*dir),y:p.y+(p.ny?p.ny*90:0)});
export const nearestPort=(list,pt)=>list.slice().sort((a,b)=>Math.hypot(a.x-pt.x,a.y-pt.y)-Math.hypot(b.x-pt.x,b.y-pt.y))[0];
export function placeFree(it){const v=viewCenter(),z=findFree(ITEMS[it].t,v.x,v.y);return mk(it,z.x,z.y)}
export function done(u){if(!u)return;ui.dirty=true;changed();select({u:u.id});ensureVisible(u)}
/* Connections are manual: adding equipment only places it. Hold Ctrl to show every port, then drag from one
   port to another to link them; release a pipe on empty canvas to end it in a product (or start it from a feed).
   Transmitters attach to what they are dropped on or dragged next to. */
export function smartAdd(it){if(!ui.fs)return;const I=ITEMS[it];if(!I)return;{const w=addWhy(it);if(w){toast(w,"w");return}}const A=anchorU();
 snap();const u=A?(z=>mk(it,z.x,z.y))(findFree(I.t,A.x+(TYPES[I.t].sig||I.t==="tx"?100:170),A.y+(TYPES[I.t].sig||I.t==="tx"?-90:0))):placeFree(it);
 if(I.t==="tx"){u.p.tg=null;toast(`${u.tag} placed · drag it onto the equipment or pipe it measures`)}
 done(u);specNew(u)}
/** A new source is specified at once. */
const specNew=u=>{if(drawing())return;if(u&&u.type==="feed"&&unitBy(ui.fs,u.id))openSpec(unitBy(ui.fs,u.id),true)};
/* Ports of the main run through a unit that is put into a pipe, and the free port for a branch. */
const RUN={splitter:["in","out1","out2"],mixer:["in1","out","in2"]};
/** Puts a new unit into pipe s at (x, y). from: {u, n}, the end of a line that joins the pipe there. Transmitters on the pipe stay on its first part.
    In a scenario the change is checked; if it is refused, the pipe is put back. Returns the unit or null. */
export function intoPipe(it,s,x,y,from){const w=addWhy(it)||editWhy(s);if(w){toast(w,"w");return null}
 snap();const oldB=s.b.slice(),q=route(ui.fs,s.a,s.b),n=nearestOnPoly(q,x,y),hz=q[n.i].y===q[n.i+1].y,u=mk(it,n.x,n.y),[i,o,b]=RUN[ITEMS[it].t]||["in","out"];if(hz)u.y=Math.round(n.y);else u.x=Math.round(n.x);
 s.b=[u.id,i];addStream(ui.fs,u,o,unitBy(ui.fs,oldB[0]),oldB[1]);if(from){const f=unitBy(ui.fs,from.u);if(b==="in2")addStream(ui.fs,f,from.n,u,b);else addStream(ui.fs,u,b,f,from.n)}
 changed(true);if(!unitBy(ui.fs,u.id)){ui.fs.streams=ui.fs.streams.filter(z=>z.id!==s.id);s.b=oldB;ui.fs.streams.push(s);changed(true);return null}
 select({u:u.id});return u}
/** A line dropped on a pipe joins it: an outlet through a mixer, an inlet through a tee. */
function dropOnPipe(x,y){const c=ui.connecting,h=streamAt(x,y,Math.max(7,9/ui.cam.k));if(!h||!h.s)return false;const it=c.d==="out"?"mixer":"splitter",me=h.s.a[0]===c.u&&h.s.b[0]===c.u;if(me)return false;
 ui.connecting=null;pill();const u=intoPipe(it,h.s,x,y,{u:c.u,n:c.n});if(u)toast(`${u.tag}: a ${it==="mixer"?"mixer":"tee"} joins the two pipes`);ui.dirty=true;return true}
/** Ends a dragged pipe on empty canvas: an outlet gets a product there, an inlet gets a feed. */
export function dropOpen(x,y){const c=ui.connecting;if(!c||c.k!=="p")return false;const from=unitBy(ui.fs,c.u);if(!from)return false;if(dropOnPipe(x,y))return true;const out=c.d==="out";{const w=addWhy(out?"product":"feed");if(w){toast(w,"w");return false}}
 snap();const z=findFree(out?"product":"feed",x+(out?30:-30),y),u=mk(out?"product":"feed",z.x,z.y);
 if(out)addStream(ui.fs,from,c.n,u,"in");else addStream(ui.fs,u,"out",from,c.n);
 ui.connecting=null;changed(!out);pill();select({u:u.id});specNew(u);return true}
export function sensorTargets(k){return targetsFor(ui.fs,k)}
export function addSensor(it,A,S){const I=ITEMS[it],k=I.p.k,c=sensorTargets(k);if(!c.length){toast("Nothing to measure","w");return}
 let tgt=null;const st=c.filter(x=>x.kind==="stream");
 if(S)tgt=st.find(x=>x.s.id===S.id)||null;
 if(!tgt&&A)tgt=c.find(x=>x.kind==="unit"&&x.u===A)||st.find(x=>x.s.a[0]===A.id)||st.find(x=>x.s.b[0]===A.id)||null;
 const make=tg=>{snap();let pos;if(tg.kind==="unit"){const b=boxOf(tg.u);pos={x:b[2]+44,y:b[1]+24}}else{const p=route(ui.fs,tg.s.a,tg.s.b),m=midOf(p);pos=m.h?{x:m.x,y:m.y-64}:{x:m.x+64,y:m.y}}
  const z=findFree("tx",pos.x,pos.y),u=mk(it,z.x,z.y);u.p.tg=tg.kind==="unit"?tg.u.id:tg.s.id;if(!KINDS[k].v.includes(u.p.v))u.p.v=defaultVar(k);freshRange(u);
  if(u.p.sw&&u.p.v==="L"){u.p.h=80;u.p.l=null}done(u)};
 if(tgt)return make(tgt);
 startPick(`Tap what ${I.l.toLowerCase()} measures`,o=>o.u?c.some(x=>x.kind==="unit"&&x.u.id===o.u.id):o.s?st.some(x=>x.s.id===o.s.id):false,o=>make(o.u?{kind:"unit",u:o.u}:{kind:"stream",s:o.s}))}
export const pvOK=u=>u&&(u.type==="tx"&&!u.p.ind||u.type==="diff"||u.type==="sel"||u.type==="ll"||u.type==="dead"||u.type==="rlim")&&!ui.fs.signals.some(g=>g.a[0]===u.id&&unitBy(ui.fs,g.b[0])&&unitBy(ui.fs,g.b[0]).type==="pid"&&g.b[1]==="pv");
export function pickFinal(kind,self,prompt,ok,cancel){const all=[];for(const u of ui.fs.units)for(const n of finalPorts(u,kind,self))all.push({u,n});
 if(!all.length){toast(kind==="ts"?"Add a valve, pump or heater first":"Add a valve or heater first","w");if(cancel)cancel();return}
 if(all.length===1)return ok(all[0]);
 startPick(prompt,o=>!!o.u&&all.some(a=>a.u.id===o.u.id),o=>{const a=all.find(x=>x.u.id===o.u.id);ok(a)})}
export function addCtl(it,pv){const isP=ITEMS[it].t==="pid";
 const withPV=pvU=>{const finish=t=>{snap();const ref=t.u,z=findFree(ITEMS[it].t,pvU?(pvU.x+ref.x)/2+30:ref.x+60,(pvU?Math.min(pvU.y,ref.y):ref.y)-50),p=mk(it,z.x,z.y);
   if(pvU)addSignal(ui.fs,pvU,"out",p,"pv");addSignal(ui.fs,p,isP?"op":"out",t.u,t.n);if(!isP){p.p.op=t.n==="op"&&t.u.type==="valve"?t.u.p.open:50}done(p);if(isP&&pvU)commission(p,()=>{ui.dirty=true})};
  pickFinal("op",null,"Tap the valve, heater or pump it moves",finish)};
 if(!isP)return withPV(null);
 if(pvOK(pv))return withPV(pv);
 const c=ui.fs.units.filter(pvOK);if(!c.length){toast("Add a sensor first","w");return}if(c.length===1)return withPV(c[0]);
 startPick("Tap the sensor",o=>!!o.u&&pvOK(o.u),o=>withPV(o.u))}
export function addTrip(A){const go=sen=>pickFinal("ts",null,"Tap what the trip shuts",t=>{snap();const z=findFree("trip",(sen.x+t.u.x)/2,Math.min(sen.y,t.u.y)-60),tp=mk("trip",z.x,z.y);
   const v=sen.s.v,l=KINDS[sen.p.k].l;tp.p.dir=">";tp.p.lim=sen.p.v==="L"?90:+niceCeil(Math.max(1,(v||0)*1.25)).toPrecision(3);tp.tag=`${l}SHH-${numOf(sen.tag)[1]||loopNo(ui.fs)}`;
   addSignal(ui.fs,sen,"out",tp,"in");addSignal(ui.fs,tp,"out",t.u,t.n);done(tp)});
 if(A&&A.type==="tx")return go(A);
 if(A&&(A.type==="tank"||A.type==="drum"||A.type==="cstr")){snap();const k=A.type==="tank"?"tx:LT":A.type==="cstr"?"tx:TT":"tx:PT",b=boxOf(A),z=findFree("tx",b[0]-44,b[1]+24),u=mk(k,z.x,z.y);u.p.tg=A.id;freshRange(u);u.p.h=null;u.p.l=null;changed();return go(u)}
 const c=ui.fs.units.filter(u=>u.type==="tx"&&!u.p.ind);if(!c.length){toast("Add a sensor first","w");return}if(c.length===1)return go(c[0]);
 startPick("Tap the sensor",o=>!!o.u&&o.u.type==="tx"&&!o.u.p.ind,o=>go(o.u))}
export function placeAt(it,x,y){{const w=addWhy(it);if(w){toast(w,"w");return}}const I=ITEMS[it],T=TYPES[I.t];snap();let u=null;
 if(I.t==="tx"){u=mk(it,x,y);if(attachNearest(ui.fs,u,x,y,280))freshRange(u);else toast(`${u.tag} is not attached · drag it onto what it measures`,"w")}
 else u=mk(it,x,y);
 done(u);specNew(u)}
export function handlePort(uid,pn){const u=unitBy(ui.fs,uid),p=portOf(u,pn);if(!p)return;
 if(!ui.connecting){ui.connecting={u:uid,n:pn,k:p.k,d:p.d};pill();ui.dirty=true;return}
 if(ui.connecting.u===uid&&ui.connecting.n===pn){ui.connecting=null;ui.dirty=true;pill();return}
 {const why=whyNot(ui.connecting,u,p);if(why){toast(why,"w");return}}
 const c=ui.connecting,A=c.d==="out"?{u:c.u,n:c.n}:{u:uid,n:pn},B=c.d==="out"?{u:uid,n:pn}:{u:c.u,n:c.n};{const w=linkWhy(p.k,[A.u,A.n],[B.u,B.n]);if(w){toast(w,"w");return}}snap();const ua=unitBy(ui.fs,A.u),ub=unitBy(ui.fs,B.u);
 if(p.k==="p")addStream(ui.fs,ua,A.n,ub,B.n);else if(drawing()){addSignal(ui.fs,ua,A.n,ub,B.n);if(ub.type==="pid"&&B.n==="pv")adopt(ub)}
 else{addSignal(ui.fs,ua,A.n,ub,B.n);if(ub.type==="pid"&&B.n==="pv"&&(ub.p.cm===false||ub.tag===ub.s.tag0)){adopt(ub);if(!ui.fs.signals.some(g=>g.a[0]===ub.id))toast(`${ub.tag} reads ${ua.tag}. Next: connect its OP to what it moves`)}for(const q of[ua,ub])if(q.type==="pid"&&q.p.cm===false){ui.cmp=compile(ui.fs);if(srcOf(ui.cmp,q,"pv")&&ui.fs.signals.some(g=>g.a[0]===q.id&&g.a[1]==="op"))commission(q)}}
 ui.connecting=null;changed();pill()}
export function del(){if(!editable())return;const us=selectedUnits();const ls=new Set(selectedLinks());if(!ui.sel&&!us.length)return;{const no=[...us,...[...ls].map(id=>({id}))].map(editWhy).find(w=>w);if(no){toast(no,"w");return}}snap();
 for(const u of us){
  if(TYPES[u.type].inline){const si=ui.fs.streams.find(s=>s.b[0]===u.id&&s.b[1]==="in"),so=ui.fs.streams.find(s=>s.a[0]===u.id&&s.a[1]==="out");if(si&&so){si.b=so.b.slice();ui.fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg===so.id)t.p.tg=si.id});ui.fs.streams=ui.fs.streams.filter(s=>s!==so)}}
  ui.fs.streams=ui.fs.streams.filter(s=>s.a[0]!==u.id&&s.b[0]!==u.id);ui.fs.signals=ui.fs.signals.filter(g=>g.a[0]!==u.id&&g.b[0]!==u.id);ui.fs.units=ui.fs.units.filter(x=>x!==u)}
 ui.fs.streams=ui.fs.streams.filter(s=>!ls.has(s.id));ui.fs.signals=ui.fs.signals.filter(g=>!ls.has(g.id));
 const sid=new Set(ui.fs.streams.map(s=>s.id)),uid=new Set(ui.fs.units.map(u=>u.id));ui.fs.units.forEach(t=>{if(t.type==="tx"&&t.p.tg&&!sid.has(t.p.tg)&&!uid.has(t.p.tg))t.p.tg=null});
 ui.fs.trend=(ui.fs.trend||[]).filter(id=>uid.has(id));ui.sel=null;ui.msel=[];ui.lsel=[];openInsp(false);changed(true)}

/* ---------- inspector ---------- */
