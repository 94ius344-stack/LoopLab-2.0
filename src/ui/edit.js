/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Undo/redo, recompiling after edits, selection (single and multiple), view geometry. */
import { moveAlarms } from "../safety/alarm-system.js";
import { PATM, unitBy, initState, initAll, route, nearestOnPoly, compile, run, validate } from "../engine.js";
import { serT } from "../storage/import-export.js";
import { ui, $, mobile, building, cv } from "./state.js";
import { fq } from "./units.js";
import { applyCam } from "./canvas.js";
import { sizeValve, pill } from "./build.js";
import { renderInsp, liveInsp } from "./inspector.js";
import { drawTrend } from "./sim.js";
import { renderTags } from "./dock.js";
import { chip } from "./toolbar.js";
import { toast } from "./sheets.js";
import { poke } from "./registry.js";
import { scn, sync, editable, mine } from "./access.js";
import { isSpecified } from "../core/materials.js";
import { SIZES, scaleOf } from "../core/types.js";

/** Records the sheet before an edit (one undo step). */
/** Next symbol size up (dir 1) or down (-1) for each unit that has one. Drawing only. Returns false when none can change. */
export const sizable=u=>u.type!=="note"&&u.type!=="area"&&u.type!=="arrow";
export function resizeUnits(L,dir){const nx=u=>{const c=scaleOf(u);return dir>0?SIZES.find(v=>v>c+1e-9):[...SIZES].reverse().find(v=>v<c-1e-9)};const M=L.filter(u=>sizable(u)&&nx(u)!==undefined);if(!M.length)return false;snap();for(const u of M){const v=nx(u);if(v===1)delete u.sc;else u.sc=v}changed(true);return true}
export function snap(){ui.undoS.push(serT(ui.fs));if(ui.undoS.length>60)ui.undoS.shift();ui.redoS=[];ui.mod=true;updUndo()}
export function updUndo(){poke()}
export function restore(json){const old=ui.fs,nf=JSON.parse(json),run=!building()&&scn();nf.t=old.t;nf.ev=old.ev;nf.scn=nf.scn||old.scn;
 /* in an assignment the plant runs on: only the student's own work goes back. The given plant stays as it is, the same objects,
    so that settings changed by events stay and the run still knows its plant */
 if(run){const keep=(L,O)=>L.map(x=>{const o=O.find(y=>y.id===x.id);return o&&!mine(o)?o:x});nf.units=keep(nf.units,old.units);nf.streams=keep(nf.streams,old.streams);nf.signals=keep(nf.signals,old.signals)}
 for(const u of nf.units){const o=unitBy(old,u.id);if(o===u)continue;u.s=o&&o.type===u.type?o.s:{};initState(u)}
 for(const s of nf.streams){const o=old.streams.find(x=>x.id===s.id);if(o!==s)s.s=o?o.s:{F:0,T:20,c:0,x:0,P:PATM}}
 if(old.s)nf.s=old.s;moveAlarms(old,nf);ui.fs=nf;ui.sel=null;ui.msel=[];ui.lsel=[];ui.connecting=null;ui.pick=null;pill();openInsp(false);changed(true)}
export function undo(){if(!(building()||editable())||!ui.undoS.length)return;ui.redoS.push(serT(ui.fs));restore(ui.undoS.pop());updUndo()}
export function redo(){if(!(building()||editable())||!ui.redoS.length)return;ui.undoS.push(serT(ui.fs));restore(ui.redoS.pop());updUndo()}
export function feedRule(){let msg=null;for(const g of ui.cmp.segs){const a=g.a.u;if(a.type!=="feed"||a.p.mode!=="F"||isSpecified(a))continue;
  const els=g.items.filter(i=>i.el).map(i=>i.el),v=els.find(e=>e.type==="valve"&&e.p.st!=="check"&&e.p.st!=="orifice"),pm=els.find(e=>e.type==="pump"||e.type==="comp");
  if(!v&&!pm&&!els.some(e=>e.type==="psv"))continue;const F=a.p.F;a.p.mode="P";a.p.P=pm&&!v?0.5:3;ui.cmp=compile(ui.fs);if(v)sizeValve(v,F);msg=`${a.tag} → ${fq("P",a.p.P,1)}`}
 if(msg){ui.cmp=compile(ui.fs);toast(msg)}}
export const drawing=()=>!!ui.fs&&ui.fs.view==="draw";
/** Design checks; a plain drawing has none. */
export const check=()=>drawing()?[]:validate(ui.fs,ui.cmp);
function preSolve(){if(!ui.fs||!building()||!ui.fs.units.length||drawing())return;initAll(ui.fs);ui.cmp=compile(ui.fs);run(ui.fs,ui.cmp,ui.fs.start==="initial"?3:600);ui.fs.t=0;ui.fs.ev=[];ui.hist=[];ui.lastSample=0;if(ui.rw)ui.rw.clear();ui.issues=check();chip();ui.dirty=true;liveInsp()}
/** After any change to the sheet. In a scenario the change is checked at once and put back if it is not allowed. */
export function changed(quiet){if(scn()){quiet=true;const no=sync();if(no.length)toast(no[0],"w")}ui.cmp=compile(ui.fs);ui.fs.units.forEach(u=>initState(u));if(!quiet&&!drawing())feedRule();ui.mod=true;ui.dirty=true;ui.issues=check();chip();renderInsp();if(building()){clearTimeout(ui.psT);ui.psT=setTimeout(preSolve,250)}}
/** Selects one item (or nothing). The multi-selection is cleared unless keep is true. */
export function select(o,keep){ui.sel=o;if(!keep){ui.msel=[];ui.lsel=[]}ui.noz=null;ui.connecting=null;if(!ui.pick)$("pill").classList.remove("on");ui.dirty=true;renderInsp();if(!building())renderTags();poke();if(o&&mobile())setTimeout(()=>{const u=o.u?unitBy(ui.fs,o.u):null;if(u)ensureVisible(u)},60)}
/** Units in the selection (primary + multi), in sheet order. */
export function selectedUnits(){if(!ui.fs)return[];const ids=new Set(ui.msel);if(ui.sel&&ui.sel.u)ids.add(ui.sel.u);return ui.fs.units.filter(u=>ids.has(u.id))}
/** Adds or removes a unit from the multi-selection (Ctrl/Shift+click). */
export function toggleSel(id){const all=new Set(selectedUnits().map(u=>u.id));if(all.has(id))all.delete(id);else all.add(id);setSel([...all],all.has(id)?id:null,selectedLinks())}
/** Adds or removes a pipe or signal. */
export function toggleLink(id){const L=new Set(selectedLinks());if(L.has(id))L.delete(id);else L.add(id);setSel(selectedUnits().map(u=>u.id),ui.sel&&ui.sel.u,[...L])}
/** Ids of the selected pipes and signals. */
export function selectedLinks(){if(!ui.fs)return[];const ids=new Set(ui.lsel);if(ui.sel&&(ui.sel.s||ui.sel.g))ids.add(ui.sel.s||ui.sel.g);return[...ui.fs.streams,...ui.fs.signals].filter(x=>ids.has(x.id)).map(x=>x.id)}
/** Sets the whole selection; the primary is `primary` or the last unit, or the last link when no unit is selected. */
export function setSel(ids,primary,links=[]){ui.noz=null;ids=ids.filter(id=>unitBy(ui.fs,id));const p=primary&&ids.includes(primary)?primary:ids[ids.length-1];ui.msel=ids.filter(id=>id!==p);const q=p?null:links[links.length-1];ui.lsel=links.filter(id=>id!==q);ui.sel=p?{u:p}:q?{[q[0]]:q}:null;ui.connecting=null;ui.dirty=true;renderInsp();if(!building())renderTags();poke()}
export function openInsp(on){if(!on)ui.sel=null;poke();setTimeout(()=>{if(ui.fs)drawTrend()},60)}
export const toWorld=(cx,cy)=>{const r=cv.getBoundingClientRect();return{x:(cx-r.left-ui.cam.x)/ui.cam.k,y:(cy-r.top-ui.cam.y)/ui.cam.k}};
export function viewCenter(){const r=cv.getBoundingClientRect();return toWorld(r.left+r.width/2,r.top+r.height/2)}
export function ensureVisible(u){const r=cv.getBoundingClientRect();const sx=u.x*ui.cam.k+ui.cam.x,sy=u.y*ui.cam.k+ui.cam.y,m=60;if(sx<m||sy<m||sx>r.width-m||sy>r.height-m){ui.cam.x=r.width/2-u.x*ui.cam.k;ui.cam.y=r.height/2-u.y*ui.cam.k;applyCam()}}
export function streamAt(x,y,tol){let best=null;for(const s of ui.fs.streams){s._p=route(ui.fs,s.a,s.b);if(s._p.length<2)continue;const n=nearestOnPoly(s._p,x,y);if(n.d<tol&&(!best||n.d<best.n.d))best={s,n}}return best}
