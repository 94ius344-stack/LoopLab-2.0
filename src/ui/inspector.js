/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Right-hand panel: faceplate, operating controls, design settings. */
import { extCtl } from "../core/autoctl.js";
import { alarmTable } from "./alarm-ui.js";
import { TYPES, MANV, VARS, KINDS, PATM, clamp, pHOf, niceCeil, unitBy, vmax, initState, route, nearestOnPoly, sig, srcOf, info, fromPct, step, targetsFor } from "../engine.js";
import { esc } from "./symbols.js";
import { ITEMS } from "./library.js";
import { limit } from "../storage/import-export.js";
import { modeWhy } from "../control/pid.js";
import { tuneAsync } from "../control/tune-client.js";
import { ui, $, fmt, pd, rec, building } from "./state.js";
import { fq, fv, un, cv, back, backD, diffQ, relabel, stepU, qOfUnit, fvU, unU, fvD, unD } from "./units.js";
import { midOf, sumF, outS } from "./canvas.js";
import { snap, changed, select, selectedUnits, selectedLinks, drawing, resizeUnits, sizable } from "./edit.js";
import { freshRange, targetName, startPick, done, addSensor, del, intoPipe } from "./build.js";
import { toast } from "./sheets.js";
import { materialOf, destOf, DESTS, setDesign, designOf, offDesign, toDesign, holdDesign, isStream, mixText, isEdited, PROPS } from "../core/materials.js";
import { openSpec } from "./stream-spec.js";
import { modelOf, signalOf, DYN, eOfPH } from "../core/models.js";
import { speciesAt } from "../core/acidbase.js";
import { sourcesOf } from "../core/materials.js";
import { hasNozzles, concKey, valueOf } from "../engine.js";
import { SUBSTANCES, compText, compOf, compStr, feedPH, oversat } from "../core/substances.js";
import { reactionOf } from "../core/reactions.js";
import { unmixed } from "../physics/reactor.js";
import { whyReactor } from "../flowsheet/reactor-why.js";
import { reactionM, reactionOptions, needsText } from "./chem-ui.js";
import { reactionEditor } from "./reaction-editor.js";
import { columnHTML } from "./column-ui.js";
import { pfrHTML, ctowerHTML } from "./pfr-ui.js";
import { renameInRules } from "../core/rules.js";
import { scn, board, renameWhy, mine, setWhy, opWhy, editWhy, addWhy, crewHTML, crewTo, crewLine, boardHero, boardLevel } from "./access.js";
import { opOf } from "../scenarios/policy.js";
import { SIZES, scaleOf, levelOf } from "../core/types.js";
const szL=()=>ui.fs&&modelOf(ui.fs).hyd==="sqrt"?"Size L/s at 1 bar":"Size L/s per bar";
/* Build mode changes the design; while the plant runs only the operating value moves and the design is remembered. */
function put(u,k,v){if(k==="sp"&&u.p.nosp)u.p.nosp=false;if(!isStream(u)||scn()){u.p[k]=v;return}if(building()){if(["F","P","T"].includes(k))setDesign(u,k,v);else u.p[k]=v;return}const keep=holdDesign(ui.fs);u.p[k]=v;keep()}
/* dynamic equipment: value shown and stepped from when the unit has none of its own */
const dynV=(u,k)=>u.type==="tx"?signalOf(ui.fs.model,u)[k]:k==="vol"?DYN[u.type]:DYN[k],isDyn=()=>!!modelOf(ui.fs).dyn;
const DNUM=(l,k,u,st)=>isDyn()?NUM(l,k,{...u,p:{...u.p,[k]:u.p[k]??dynV(u,k)}},st):"";
/* real measurements: noise, dead time and damping of a transmitter (models.js) */
const SNUM=(l,k,u,st)=>NUM(l,k,{...u,p:{...u.p,[k]:dynV(u,k)}},st);
/** pH means something only where a source with a pH reaches this place. */
const hasPH=id=>{const S=sourcesOf(ui.fs,id);return!S.length||S.some(x=>!materialOf(x).noPH)};
/** Excess acid or base of a pH, mmol/L. Only the strong acid/base model has real amounts. */
const acid=pH=>{const e=eOfPH(pH)*1000;return Math.abs(e)<5e-4?["neutral",""]:[`${+Math.abs(e).toPrecision(3)} mmol/L`,e<0?"acid":"base"]};
/** Concentrations as table rows. */
const concRows=q=>Object.keys(q||{}).filter(k=>q[k]>1e-5).map(k=>`<tr><td>${esc(SUBSTANCES[k].s)}</td><td class="n">${fmt(q[k],3)} mol/L</td></tr>`).join("");
const satNote=q=>{const L=oversat(q);return L.length?`<p class="note hz">${esc(L.map(k=>SUBSTANCES[k].n).join(", "))} above its solubility at 25 °C. Real liquid would form crystals; LoopLab keeps it dissolved.</p>`:""};
const concTable=(q,t)=>{const r=concRows(q);return r?`<div class="sub">${t}</div><table class="kv ct">${r}</table>${satNote(q)}`:""};
/** Measures: every substance would be a long list, so only those on the sheet and the one in use. */
const varsOf=u=>KINDS[u.p.k].v.filter(v=>!concKey(v)||v===u.p.v||(ui.cmp.sp||[]).includes(concKey(v)));
function cstrHTML(u){const z=u.s,R=reactionOf(u),L=z.V/vmax(u)*100,q=k=>valueOf(ui.cmp,u,k),ad=(l,v)=>`<tr><td>${l}</td><td class="n">${v}</td></tr>`,pc=(l,k)=>q(k)===undefined?"":ad(l,`${fmt(q(k),1)} %`),um=unmixed(u);
 return`<div class="hero">${H("LEVEL",fmt(L,1),"%")+H("TEMP",fv("T",z.T,1),un("T"))+H("JACKET",fv("T",z.Tj,1),un("T"))+(R?H("CONVERSION",fmt(q("conv"),1),"%"):"")}</div>${bar(L,"pv")}`+
 (R?`<div class="sub">PRODUCT</div><table class="kv ct">${pc("Yield","yld")}${pc("Selectivity","sel")}${pc("Purity, without water","pur")}${concRows(z.cq)}</table>${satNote(z.cq)}`:concTable(z.cq,"CONTENTS"))+
 `<div class="sub">HEAT AND FLOW</div><table class="kv ct">${R?ad("Made by the reaction",`${fq("Q",z.Qr,0)}`):""}${ad("Taken by the jacket",`${fq("Q",z.Qj,0)}`)}${ad("Taken by the feed",`${fq("Q",z.Qf,0)}`)}${ad("Heat transfer now",`${fmt(z.ua,2)} kW/K`)}${ad("Flow in, out",`${fv("F",z.Fin,2)}, ${fq("F",z.Fout,2)}`)}${z.Fout>0.001?ad("Mean time in the reactor",`${fmt(z.V/z.Fout/60,1)} min`):""}${ad("Stirrer",`${fmt(z.spd||0,0)} %`)}${um>0.05?ad("Not mixed in yet",`${fmt(um,1)} %`):""}${hasPH(u.id)?ad("pH",fmt(pHOf(z.c),2)):""}${[["spill","Overflowed"],["evap","Boiled off"]].map(([k,l])=>z[k]>0.05?ad(l,`${fmt(z[k],0)} L`):"").join("")}</table>`}
let whyOn=false;
const whyHTML=u=>{const L=whyReactor(ui.cmp,u);return L.length?L.slice(0,4).map(x=>`<div class="why"><b>${esc(x.t)}</b><p>${esc(x.m)}</p></div>`).join(""):`<p class="note mu">Nothing unusual.</p>`};
/** What is in a vessel: only values the engine calculates. */
export function contents(u){const z=u.s,R=[],ad=(l,v)=>R.push(`<tr><td>${l}</td><td class="n">${v}</td></tr>`),mix=mixText(ui.fs,u.id),pn=pHOf(z.c),net=(z.Fin||0)-(z.Fout||0),dur=s=>s<90?`${fmt(s,0)} s`:s<5400?`${fmt(s/60,0)} min`:`${fmt(s/3600,1)} h`;
 if(mix)ad("Fed by",esc(mix));
 if(u.type==="tank"){const Vm=vmax(u);ad("Volume",`${fv("V",z.V,0)} of ${fq("V",Vm,0)}`);
  if(hasPH(u.id)&&z.V>0.5){ad("pH",fmt(pn,2));if(modelOf(ui.fs).pH==="strong"){const[a,b]=acid(pn);ad(b?`Excess ${b}`:"Acid and base",b?`${a}, ${+(Math.abs(eOfPH(pn))*z.V).toPrecision(3)} mol`:"neutral")}else if(modelOf(ui.fs).pH==="eq"&&z.cq)for(const w of speciesAt(z.cq,pn,z.T))ad(w.n,`${w.f.map(v=>`${Math.round(v*100)} %`).join(" / ")} (most acidic form first)`)}
  for(const k in z.cq||{})if(z.cq[k]>1e-5)ad(esc(SUBSTANCES[k].s),`${fmt(z.cq[k],3)} mol/L`);
  if(z.x>1e-4)ad("Composition tracer",`${fmt(z.x*100,1)} %, ${fq("V",z.x*z.V,0)}`);
  if(!building()&&Math.abs(net)>0.005){const s=net>0?(Vm-z.V)/net:z.V/-net;if(s<14400)ad(net>0?"Full in":"Empty in",dur(s))}
  for(const[k,l]of[["spill","Overflowed"],["leak","Leaked"],["evap","Boiled off"]])if(z[k]>0.05)ad(l,fq("V",z[k],0))}
 else{ad("Temperature",`${fq("T",z.T,1)}`);ad("Gas held, at 1 bar",fq("V",u.p.C*z.P,0));if(z.vent>0.05)ad("Lost from the burst shell",fq("V",z.vent,0))}
 return`<div class="sub">CONTENTS</div><table class="kv ct">${R.join("")}</table>`}
const dsgHTML=u=>{const L=offDesign(u);return L.length?`<div class="dsg"><span>Design ${L.map(k=>fq(k,designOf(u,k),k==="T"?0:2)).join(" · ")}</span>${BT("dsgn","Use design","",L.some(k=>setWhy(u,k)))}</div>`:""};
function matHTML(u){const b=`<div class="btns">${BT("spec","Specification…")}</div>`;
 if(u.type==="product"){const d=destOf(u),f=mixText(ui.fs,u.id);return`<div class="sub">STREAM</div><p class="matl">${d?`<b>${esc(DESTS[d])}</b>`:`<b class="mu">No destination</b>`}${f?`<span>Receives ${esc(f)}</span>`:""}</p>`+b}
 const m=materialOf(u),ed=scn()&&!mine(u)?[]:PROPS.filter(a=>isEdited(u,a.k)).map(a=>a.l);return`<div class="sub">MATERIAL</div><p class="matl"><b${m.s?"":` class="mu"`}>${esc(m.n)}</b><span>${[m.f,m.g,u.p.mode==="F"?"Fixed-flow source":"Pressure source"].filter(Boolean).map(esc).join(" · ")}</span>${u.p.comp?`<span>Contains ${esc(compText(compOf(u)))}${(u.p.str??100)!==100?`, strength ${fmt(u.p.str,0)} %`:""}</span>`:""}${m.haz?`<span class="hz">${esc(m.haz)}</span>`:""}${ed.length?`<span>Changed from library: ${ed.join(", ")}</span>`:""}${m.note?`<span>${esc(m.note)}</span>`:""}</p>`+b}

export const H=(l,v,u,c)=>`<div${c?` class="${c}"`:""}><span>${l}</span><b>${v}</b>${u?`<em>${u}</em>`:""}</div>`;
export const bar=(pct,cls,mark)=>`<div class="bar${cls?" "+cls:""}"><i style="width:${clamp(pct||0,0,100)}%"></i>${mark!==undefined?`<em style="left:${clamp(mark,0,100)}%"></em>`:""}</div>`;
const boardH=L=>L.length?`<div class="hero">${L.map(([l,v,u])=>H(esc(l),v,u)).join("")}</div>`:`<p class="note mu">No instrument here.</p>`;
export function heroHTML(){if(!ui.sel||!ui.fs)return"";
 if(ui.sel.s){const s=ui.fs.streams.find(x=>x.id===ui.sel.s);if(!s)return"";if(board())return boardH(boardHero(s));const z=s.s;return`<div class="hero">${H("FLOW",fv("F",z.F,2),un("F"))+H("TEMP",fv("T",z.T,1),un("T"))+H("PRESS",fv("P",z.P-PATM,2),un("P"))+(hasPH(s.id)?H("pH",fmt(pHOf(z.c),2)):"")}</div>`+(modelOf(ui.fs).pH==="strong"&&hasPH(s.id)&&Math.abs(pHOf(z.c)-7)>0.05?`<p class="note mu">Carries ${acid(pHOf(z.c)).join(" excess ")}</p>`:"")+concTable(z.cq,"CONCENTRATIONS")}
 if(ui.sel.g)return"";const u=unitBy(ui.fs,ui.sel.u);if(!u)return"";if(board()){const b=boardHero(u);if(b)return boardH(b)+(u.type==="tank"&&boardLevel(u)!==null?bar(boardLevel(u),"pv"):"")}const z=u.s,io=ui.cmp.io[u.id]||{},o=outS(u);let h="";
 if(TYPES[u.type].node==="junc"&&!building()){const F=sumF(io.ins);return`<div class="hero">${H("FLOW",fv("F",F,2),un("F"))+H("TEMP",fv("T",z.T,1),un("T"))+(hasPH(u.id)?H("pH",fmt(pHOf(z.c),2)):"")}</div>`+(z.Qn>0.005&&F>1e-6?`<p class="note mu">Acid and base neutralise here. ${fq("Q",z.Qn,1)} warm the liquid by ${fmt(z.Qn/(F*(z.cp||4.18)),2)} K.</p>`:"")+concTable(z.cq,"CONCENTRATIONS")}
 switch(u.type){
 case"feed":h=H("FLOW",fv("F",sumF(io.outs),2),un("F"))+H("TEMP",fv("T",u.p.T,0),un("T"))+(o?H("PRESS",fv("P",o.s.P-PATM,2),un("P")):"")+(materialOf(u).noPH?"":H("pH",fmt(feedPH(u,modelOf(ui.fs).pH),1),""));break;
 case"product":{const s=ui.fs.streams.find(x=>x.b[0]===u.id);return`<div class="hero">${H("FLOW",fv("F",sumF(io.ins),2),un("F"))+(s?H("TEMP",fv("T",s.s.T,1),un("T")):"")}</div>`+concTable(s&&s.s.cq,"CONCENTRATIONS")}
 case"tank":{const L=levelOf(u);return`<div class="hero">${H("LEVEL",fmt(L,1),"%")+H("TEMP",fv("T",z.T,1),un("T"))+(u.p.heater?SPH(u):"")+H("IN",fv("F",z.Fin,2),un("F"))+H("OUT",fv("F",z.Fout,2),un("F"))}</div>${bar(L,"pv")}${contents(u)}`}
 case"cstr":return cstrHTML(u);
 case"column":return columnHTML(u);
 case"ctower":return ctowerHTML(u);
 case"drum":return`<div class="hero">${H("PRESS",z.rup?"RUPT":fv("P",z.P-PATM,2),un("P"))+H("IN",fv("F",z.Fin,2),un("F"))+H("OUT",fv("F",z.Fout,2),un("F"))}</div>${contents(u)}`;
 case"valve":return`<div class="hero">${H("OPEN",z.trip?"TRIP":fmt(z.open,0),"%")+H("FLOW",fv("F",z.F,2),un("F"))+H("ΔP",fv("dP",z.dP,2),un("dP"))}</div>${bar(z.open)}`;
 case"psv":h=H("STATE",z.burst?"BURST":z.open>0.5?"OPEN":"SHUT")+H("FLOW",fv("F",z.F,2),un("F"))+H("SET",fv("P",u.p.set,1),un("P"));break;
 case"pump":case"comp":h=H("STATE",z.trip?"TRIP":!u.p.on?"STOP":z.run===false?"STANDBY":"RUN")+H("FLOW",fv("F",z.F,2),un("F"))+H("SPEED",fmt(z.spd??100,0),"%");break;
  case"pfr":return pfrHTML(u);
 case"hx":h=H("DUTY",fv("Q",Math.abs(z.Q||0),0),un("Q"))+H("TUBE OUT",fv("T",z.tO,1),un("T"))+H("SHELL OUT",fv("T",z.sO,1),un("T"));break;
 case"heater":case"furnace":h=H("DUTY",fv("Q",z.Q,0),un("Q"))+(o?H("OUT",fv("T",o.s.T,1),un("T")):"")+H("POWER",fmt(z.q||0,0),"%")+SPH(u)+(u.type==="furnace"&&u.p.fuel?H("FUEL",fv("F",z.fuel||0,2),un("F")):"");break;
 case"cooler":h=(o?H("OUT",fv("T",o.s.T,1),un("T")):"")+H("POWER",fmt(z.q||0,0),"%")+SPH(u);break;
 case"filter":h=H("ΔP",fv("dP",z.dP,2),un("dP"))+H("CLEAN",fmt((z.k??1)*100,0),"%");break;
 case"tx":{const V=VARS[u.p.v],pc=z.out&&z.out.out;return`<div class="hero">${H(V.n.toUpperCase(),z.bad?"BAD":fvU(V.u,z.v,V.d),unU(V.u),"pv")+H("ALARM",z.alm||"—")}</div>${bar(pc,"pv")}`}
 case"pid":{const inf=info(ui.cmp,srcOf(ui.cmp,u,"pv"));const pv=z.pv===undefined?undefined:fromPct(inf,z.pv);
  return`<div class="hero">${H("PV",fvU(inf.u,pv,inf.d),esc(unU(inf.u)),"pv")+H("SP",fvU(inf.u,u.p.nosp?undefined:u.p.sp,inf.d),esc(unU(inf.u)))+H("OP",fmt(u.p.op,0),"%","op")}</div>${bar(z.pv,"pv",u.p.nosp?undefined:z.spP)}${bar(u.p.op)}`}
 case"hic":h=H("OP",fmt(u.p.op,0),"%","op");break;
 case"logic":return`<div class="st0">${z.q?"ON":"OFF"}</div>`;
 case"trip":if(u.p.role==="ilk")return`<div class="st0">${z.tr?"ON":"OFF"}${u.p.byp?" · BYPASSED":""}</div>`;return`<div class="st0${z.tr?" t":""}">${z.tr?"TRIPPED":"NORMAL"}${u.p.byp?" · BYPASSED":""}</div>`;
 case"esd":return`<div class="st0${u.p.on?" t":""}">${u.p.on?"ESD ACTIVE":"ARMED"}</div>`;
 case"sum":case"gain":case"sel":case"ll":case"dead":case"rlim":case"wave":h=H("OUT",fmt(z.out&&z.out.out,1),"%");break;
 case"onoff":h=H("OUT",z.q?"ON":"OFF","")+H("SWITCHED",String(z.n||0),"×");break;
 case"ratio":h=H("RATIO",fmt(z.R,3))+H("OUT",fmt(z.out&&z.out.out,1),"%");break;
 case"split":h=H("A",fmt(z.out&&z.out.a,0),"%")+H("B",fmt(z.out&&z.out.b,0),"%");break;
 case"diff":{const inf=info(ui.cmp,u);h=H("Δ",fvD(inf.u,(z.out&&z.out.out||0)/100*(inf.hi-inf.lo),2),esc(unD(inf.u)));break}}
 return h?`<div class="hero">${h}</div>`:""}
export const has=(u,n)=>ui.fs.signals.some(g=>g.b[0]===u.id&&g.b[1]===n);
/* a control the scenario does not allow is disabled and says why */
const lk=(u,k)=>{const w=setWhy(u,k);return w?` disabled title="${esc(w)}"`:""};
/** Number field. A unit at the end of the label (L/s, barg, bar, °C, kW, L) or q makes it show and take the display unit (ui/units.js). */
export const NUM=(l,k,u,st,dis0,q0)=>{const t=lk(u,k),dis=dis0||!!t,[L,q1]=relabel(l),q=q0||q1,s=q?stepU(diffQ(q),st):st,dq=q?` data-q="${q}"`:"",v=u.p[k]===null||u.p[k]===undefined?"":+(+(q?cv(q,+u.p[k]):u.p[k])).toFixed(4);return`<div class="row"${t?t.replace(" disabled",""):""}><label>${L}</label><div class="stp"><button data-st="${k}" data-d="${-s}"${dq}${dis?" disabled":""}>−</button><input class="num" inputmode="decimal" data-k="${k}"${dq} value="${v}"${dis?" disabled":""}><button data-st="${k}" data-d="${s}"${dq}${dis?" disabled":""}>+</button></div></div>`};
export const OPT=(l,k,u,q)=>`<div class="row"><label>${l}</label><input class="num" inputmode="decimal" data-k="${k}" data-opt="1"${q?` data-q="${q}"`:""} placeholder="off" value="${u.p[k]===null||u.p[k]===undefined?"":q?+(+cv(q,+u.p[k])).toFixed(4):u.p[k]}"${lk(u,k)}></div>`;
export const SL=(l,k,u)=>`<div class="row"><label>${l}</label><div class="sl"><input type="range" min="0" max="100" step="1" data-k="${k}" value="${clamp(+u.p[k]||0,0,100)}"${lk(u,k)}><b>${fmt(u.p[k],0)}</b></div></div>`;
export const SW=(l,k,u)=>`<div class="row"><label>${l}</label><button class="sw${u.p[k]?" on":""}" data-sw="${k}" aria-label="${l}"${lk(u,k)}></button></div>`;
/** Built-in temperature control (core/autoctl.js): locked to Duty while a controller drives the unit. */
const ctlOn=u=>u.p.ctl==="T"&&!extCtl(ui.fs,u);
const SPH=u=>ctlOn(u)&&u.p.Tsp!=null?H("SP",fv("T",u.p.Tsp,1),un("T")):"";
const CTL=(u,l,spl)=>{const x=extCtl(ui.fs,u);if(ui.task&&u.p.ctl!=="T"&&!x)return"";   /* a lesson teaches the loop: the built-in control is not offered */
 if(x)return`<div class="row"><label>Control</label><select disabled aria-label="Control"><option>Duty · by ${esc(x)}</option></select></div>`;return SEL("Control","ctl",u,[["q","Duty"],["T",l]])+(u.p.ctl==="T"?NUM(spl,"Tsp",u,5):"")};
export const SEL=(l,k,u,opts)=>`<div class="row"><label>${l}</label><select data-k="${k}"${lk(u,k)}>${opts.map(([a,b])=>`<option value="${a}"${String(u.p[k])===String(a)?" selected":""}>${b}</option>`).join("")}</select></div>`;
/* dissolved substances a tank starts with: water, or what it holds now */
function startHTML(u){const q=u.s&&u.s.cq,has=q&&Object.values(q).some(v=>v>1e-9),w=setWhy(u,"comp0");if(!u.p.comp0&&!has)return"";return`<p class="note mu">At start: ${esc(compText(compOf({p:{comp:u.p.comp0}}))||"water")}.</p><div class="btns">${has?BT("c0","Start with the present contents","",!!w):""}${u.p.comp0?BT("c0x","Start with water","",!!w):""}</div>`}
/* "More" stays open across redraws once opened, so that several settings can be entered one after the other */
export const MORE=h=>h?`<details data-more${ui.more?" open":""}><summary>More</summary>${h}</details>`:"";
/** Symbol size: drawing only, so the plant behaves the same at any size. */
const sizeHTML=u=>{if(!sizable(u))return"";const s=scaleOf(u);return`<div class="row"><label>Symbol size</label><b class="tune">${Math.round(s*100)} %</b></div><div class="btns">${BT("scdn","− Smaller","",s<=SIZES[0])}${BT("scup","+ Larger","",s>=SIZES[SIZES.length-1])}</div>`};
export const BT=(a,l,cls,dis)=>`<button data-act="${a}"${cls?` class="${cls}"`:""}${dis?" disabled":""}>${l}</button>`;
export function stepOf(v){const a=Math.abs(v||0);return a>=200?10:a>=50?5:a>=10?1:a>=2?0.5:0.1}
const tuneWhy=u=>scn()&&!mine(u)?opWhy("autotune")||setWhy(u,"kc"):scn()?opWhy("autotune"):"";
export const isManV=u=>u.type==="valve"&&MANV.has(u.p.st);
export function opHTML(u){/* operating controls: both modes */
 switch(u.type){
 case"feed":return`<div class="sub">OPERATING VALUES</div>`+(u.p.mode==="F"?NUM("Flow L/s","F",u,stepOf(u.p.F)):NUM("Supply barg","P",u,0.5))+NUM("Temp °C","T",u,5)+dsgHTML(u)+matHTML(u);
 case"product":return`<div class="sub">OPERATING VALUES</div>`+NUM("Back press. barg","P",u,0.5)+dsgHTML(u)+matHTML(u);
 case"pfr":return has(u,"cw")?"":SL("Cooling water %","cw",u);
 case"ctower":return has(u,"fan")?"":SL("Fan speed %","fan",u);
 case"column":return(has(u,"qr")?"":SL("Reboiler duty %","qr",u))+(has(u,"rr")?"":SL("Reflux %","rr",u))+(has(u,"qc")?"":SL("Condenser cooling %","qc",u));
 case"tank":return SW("Heater","heater",u)+(u.p.heater?CTL(u,"Tank temperature","Temperature set point °C"):"")+(u.p.heater&&!has(u,"q")&&!ctlOn(u)?SL("Heat %","q",u):"");
 case"cstr":return SW("Stirrer","on",u)+(has(u,"op")?"":SL("Stirrer speed %","spd",u))+(board()?"":`<div class="btns"><button data-act="whyr" aria-expanded="${whyOn}"${whyOn?` class="on"`:""}>Why?</button></div><div id="whyR">${whyOn?whyHTML(u):""}</div>`);
 case"drum":return u.s.rup&&!scn()?`<div class="btns">${BT("repair","Repair vessel","bad")}</div>`:"";
 case"valve":if(u.p.st==="check"||u.p.st==="orifice")return"";if(u.p.st==="xv"&&!has(u,"op"))return`<div class="segw">${BT("xvc","CLOSE",u.p.open<50?"on":"")}${BT("xvo","OPEN",u.p.open>=50?"on":"")}</div>`;return has(u,"op")?"":SL("Open %","open",u);
 case"psv":return u.s.burst&&!scn()?`<div class="btns">${BT("rdnew","Replace disk")}</div>`:"";
 case"pump":case"comp":return SW("Run","on",u)+(u.p.st!=="pd"&&!has(u,"op")?SL("Speed %","spd",u):"");
 case"heater":case"furnace":return(u.type==="furnace"?SW("Fuel","fuel",u):"")+CTL(u,"Outlet temperature","Outlet set point °C")+(has(u,"q")||ctlOn(u)||(u.type==="furnace"&&u.p.fuel)?"":SL("Duty %","q",u));
 case"cooler":return CTL(u,"Outlet temperature","Outlet set point °C")+(has(u,"q")||ctlOn(u)?"":SL("Cooling %","q",u));
 case"filter":return scn()?"":`<div class="btns">${BT("clean","Clean")}</div>`;
 case"tx":return`<div class="btns">${BT("trend",(ui.fs.trend||[]).includes(u.id)?"Un-trend":"Trend")}</div>`;
 case"pid":{const inf=info(ui.cmp,srcOf(ui.cmp,u,"pv"));const st=+niceCeil((inf.hi-inf.lo)/50).toPrecision(2),r=u.s.tune;
  return`<div class="segw">${["MAN","AUTO","CAS"].map(m=>`<button data-act="mode" data-m="${m}" class="${u.p.mode===m?"on":""}"${lk(u,"mode")}>${m}</button>`).join("")}</div>`+
  (u.p.nosp&&u.p.mode!=="CAS"?NUM(`SP ${esc(inf.u)}`,"sp",{...u,p:{...u.p,sp:null}},st).replaceAll('data-st="sp"','disabled').replace('data-k="sp"','data-k="sp" placeholder="enter"'):NUM(`SP ${esc(inf.u)}`,"sp",u,st,u.p.mode==="CAS"))+(u.p.mode==="MAN"?SL("OP %","op",u):"")+
  `<div class="btns">${BT("tune","⚡ Auto-tune","go",!!tuneWhy(u))}</div><div class="tune" id="tuneR">${u.p.action} · Kc ${u.p.kc} · Ti ${u.p.ti}s${r&&r.K!==undefined?`<br>K ${fmt(r.K,2)} · τ ${fmt(r.tau,0)}s · θ ${fmt(r.th,1)}s · OS ${fmt((r.os||0)*100,0)}%`:""}</div>`}
 case"hic":return SL("OP %","op",u);
 case"trip":return`<div class="btns">${BT("reset","RESET","",!u.s.tr||u.s.hit)}</div>`+SW("Bypass","byp",u);
 case"esd":return`<div class="btns">${u.p.on?BT("esd","RESET ESD"):BT("esd","ACTIVATE ESD","bad")}</div>`;
 case"ratio":return NUM("Ratio","R",u,0.05)}
 return""}
export function designHTML(u){/* build-only settings */
 switch(u.type){
 case"tank":{const s=u.p.style==="reactor"?"v":u.p.shape||"v";return(u.p.style==="reactor"?"":SEL("Shape","shape",{...u,p:{...u.p,shape:s}},[["v","Upright cylinder"],["h","Horizontal cylinder"],["s","Sphere"],["c","Cone bottom"]]))+SW("Closed, gas blanket","closed",u)+(u.p.closed?NUM("Blanket pressure barg","Pb",u,0.1):"")+MORE((s==="h"||s==="s"?NUM("Diameter m","height",u,0.1)+(s==="h"?NUM("Length m","len",u,0.5):""):NUM("Area m²","area",u,0.5)+NUM("Height m","height",u,0.5)+(s==="c"?NUM("Cone height m","hc",u,0.1):""))+NUM("Start level %","L0",u,5)+(u.p.heater?NUM("Heat max kW","Qmax",u,100):"")+startHTML(u))}
 case"cstr":return`<div class="sub">REACTION</div><label class="mf"><span>What reacts here</span><select data-k="rx"${lk(u,"rx")}>${reactionOptions(u).map(([a,b])=>`<option value="${a}"${u.p.rx===a?" selected":""}>${esc(b)}</option>`).join("")}</select></label>`+(reactionOf(u)?`<p class="note mu">${esc(needsText(reactionOf(u)))}${reactionOf(u).user?" Defined by the user, not checked by LoopLab.":""}</p><div class="btns">${BT("rxd","Reaction data…")}</div>`:"")+MORE(`<div class="btns">${BT("rxe",u.p.rxd?"Edit own reaction…":"Own reaction…","",!!setWhy(u,"rx"))}</div>`+NUM("Area m²","area",u,0.1)+NUM("Height m","height",u,0.1)+NUM("Start level %","L0",u,5)+NUM("Start temp. °C","T0",u,5)+NUM("Gas pressure barg","Pg",u,0.5)+NUM("Jacket UA kW/K","UA",u,0.5)+NUM("Jacket volume L","Vj",u,10)+NUM("Mixing time s","tmix",u,1));
 case"column":return`<div class="sub">TRAYS</div>`+NUM("Trays","N",u,1)+NUM("Feed tray, from the top","nf",u,1)+NUM("Control tray, from the top","ct",u,1)+MORE(NUM("Diameter m","D",u,0.1)+NUM("Weir height m","hw",u,0.01)+NUM("Tray spacing m","ts",u,0.05)+NUM("Tray efficiency (Murphree)","E",u,0.05)+NUM("Top pressure barg","Pt",u,0.1)+NUM("Pressure drop per tray bar","dp",u,0.001)+NUM("Reboiler max kW","Qmax",u,10)+NUM("Condenser max kW","Qcmax",u,10)+NUM("Subcooling of the reflux K","sub",u,1)+NUM("Largest reflux L/s","Rmax",u,0.05)+NUM("Reflux drum L","Vd",u,10)+NUM("Sump height m","hs",u,0.1)+NUM("Start level of the sump %","L0",u,5)+NUM("Start level of the drum %","D0",u,5)+NUM("Start temp. °C","T0",u,5)+startHTML(u));
 case"drum":return MORE(NUM("Capacity L/bar","C",u,10)+NUM("MAWP barg","mawp",u,0.5));
 case"valve":return(u.p.st==="check"?"":MORE(NUM(szL(),"Gmax",u,stepOf(u.p.Gmax))+(MANV.has(u.p.st)?"":SEL("Trim","ch",u,[["lin","Linear"],["eq","Equal %"]])+SEL("Fail","fail",u,[["FC","Fail closed"],["FO","Fail open"]]))+(u.p.st==="orifice"?"":DNUM("Stroke time s","stroke",u,1))));
 case"psv":return NUM(u.p.st==="prv"?"Outlet barg":"Set barg","set",u,0.5)+MORE(NUM(szL(),"Gmax",u,1));
 case"pump":return SEL("Standby for","duty",{...u,p:{...u.p,duty:u.p.duty||""}},[["","None (duty pump)"],...ui.fs.units.filter(x=>(x.type==="pump"||x.type==="comp")&&x.id!==u.id).map(x=>[x.id,x.tag])])+MORE(u.p.st==="pd"?NUM("Rate L/s","Fpd",u,0.5):NUM("Head bar","head",u,0.5)+NUM("Max flow L/s","Fr",u,1)).replace("</details>",DNUM("Run-up time s","ramp",u,1)+"</details>");
 case"comp":return MORE(NUM("Head bar","head",u,0.5)+NUM("Max flow L/s","Fr",u,5)+DNUM("Run-up time s","ramp",u,1));
 case"hx":return MORE(NUM("UA kW/K","UA",u,1));
 case"ctower":return`<div class="sub">AIR</div>`+NUM("Wet bulb °C","Twb",u,1)+NUM("Dry bulb °C","Tdb",u,1)+MORE(NUM("Air at full fan kg/s","Gmax",u,1)+NUM("Natural draft, fan off %","nat",u,5)+NUM("Tower constant c (KaV/L = c·(L/G)^−n)","c",u,0.1)+NUM("Exponent n","n",u,0.05)+NUM("Drift % of the water","drift",u,0.01)+NUM("Basin area m²","area",u,0.5)+NUM("Basin height m","height",u,0.1)+NUM("Start level %","L0",u,5)+NUM("Start temperature °C","T0",u,1));
 case"pfr":return`<div class="sub">REACTION</div><label class="mf"><span>What reacts here</span><select data-k="rx"${lk(u,"rx")}>${reactionOptions(u).map(([a,b])=>`<option value="${a}"${u.p.rx===a?" selected":""}>${esc(b)}</option>`).join("")}</select></label>`+(reactionOf(u)?`<p class="note mu">${esc(needsText(reactionOf(u)))}${reactionOf(u).user?" Defined by the user, not checked by LoopLab.":""}</p><div class="btns">${BT("rxd","Reaction data…")}</div>`:"")+`<div class="sub">TUBE</div>`+NUM("Length m","L",u,1)+NUM("Inner diameter m","d",u,0.01)+NUM("Tubes","nt",u,1)+MORE(NUM("Cells","N",u,1)+NUM("U kW/m²K","U",u,0.1)+NUM("Flow coefficient G","G",u,1)+NUM("Cooling water max L/s","Fcmax",u,0.5)+NUM("Cooling water in °C","Tcw",u,1)+NUM("Shell volume L","Vs",u,5)+NUM("Start temperature °C","T0",u,5)+`<div class="btns">${BT("rxe",u.p.rxd?"Edit own reaction…":"Own reaction…","",!!setWhy(u,"rx"))}</div>`);
 case"heater":case"furnace":return MORE(NUM("Max kW","Qmax",u,100)+(u.type==="furnace"&&u.p.fuel?NUM("Fuel at full firing L/s","Ffull",u,0.1)+NUM("Burner pressure barg","Pburn",u,0.1):"")+DNUM("Liquid held L","vol",u,10));
 case"cooler":return MORE(NUM("Coolant °C","Tcw",u,5)+NUM("Effectiveness","eff",u,0.05));
 case"filter":return MORE(NUM("Size L/s·bar","G",u,5)+NUM("Fouling","foul",u,0.5));
 case"tx":{const V=VARS[u.p.v],tg=unitBy(ui.fs,u.p.tg);return`<div class="row"><label>On</label><b class="tune">${esc(targetName(u))}</b></div><div class="btns">${BT("reatt","Re-attach")}</div>`+(tg&&tg.type==="column"?SEL("Where on the column","at",{...u,p:{...u.p,at:u.p.at||(u.p.v==="L"?"bot":"top")}},u.p.v==="L"?[["drum","Reflux drum"],["bot","Sump"]]:[["drum","Reflux drum"],["top","Top tray"],["ctl","Control tray"],["bot","Sump"]]):"")+
  `<div class="sub">ALARMS ${esc(unU(V.u))}</div>`+OPT("HH","hh",u,qOfUnit(V.u))+OPT("H","h",u,qOfUnit(V.u))+OPT("L","l",u,qOfUnit(V.u))+OPT("LL","ll",u,qOfUnit(V.u))+`<div class="btns">${BT("alm","Alarm settings…")}</div>`+
  MORE(NUM("Range low","lo",u,stepOf(u.p.hi),false,qOfUnit(V.u))+NUM("Range high","hi",u,stepOf(u.p.hi),false,qOfUnit(V.u))+(varsOf(u).length>1?SEL("Measures","v",u,varsOf(u).map(v=>[v,VARS[v].n])):"")+`<div class="btns">${BT("arange","Auto range")}</div><div class="sub">SIGNAL</div>`+(scn()?"":SNUM("Noise % of range","noise",u,0.1)+SNUM("Dead time s","dead",u,5))+SNUM("Damping s","damp",u,1))}
 case"pid":return MORE(NUM("Kc","kc",u,0.1)+NUM("Ti s","ti",u,stepOf(u.p.ti))+NUM("Td s","td",u,1)+SEL("Action","action",u,[["reverse","Reverse"],["direct","Direct"]])+SW("SP tracks PV in MAN","trk",{...u,p:{...u.p,trk:u.p.trk!==false}}));
 case"logic":return SEL("Function","fn",u,[["AND","AND, both on"],["OR","OR, either on"],["NOT","NOT, opposite of A"],["LATCH","Latch, A sets, B resets"],["DLY","Delay of A"]])+NUM("On delay s","ton",u,1)+NUM("Off delay s","toff",u,1);
 case"note":return`<div class="sub">TEXT</div><textarea data-k="txt" class="tx" rows="4" maxlength="600">${esc(u.p.txt)}</textarea>`+NUM("Size","size",u,1);
 case"gen":return`<label class="mf"><span>Name in the symbol</span><input data-k="txt" maxlength="40" value="${esc(u.p.txt)}"></label><p class="note mu">Drawing only. Nothing flows through it.</p>`;
 case"area":return`<label class="mf"><span>Title</span><input data-k="txt" maxlength="60" value="${esc(u.p.txt)}"></label>`+NUM("Width","w",u,20)+NUM("Height","h",u,20);
 case"arrow":return`<label class="mf"><span>Label</span><input data-k="txt" maxlength="60" value="${esc(u.p.txt)}"></label>`+NUM("Length","w",u,10)+NUM("Turn °","rot",u,15);
 case"trip":return SEL("Used as","role",{...u,p:{...u.p,role:u.p.role||""}},[["","Safety trip"],["ilk","Process interlock"]])+SEL(u.p.role==="ilk"?"On when":"Trips when","dir",u,[[">","above"],["<","below"]])+(tu=>NUM(`Limit${tu!=="%"?" "+unU(tu):""}`,"lim",u,stepOf(u.p.lim),false,qOfUnit(tu)))(info(ui.cmp,srcOf(ui.cmp,u,"in")).u)+SW("Latch","latch",u);
 case"sum":return MORE(NUM("ka","ka",u,0.1)+NUM("kb","kb",u,0.1)+NUM("b0 %","b0",u,1)+`<div class="btns">${BT("zero","Zero b0")}</div>`);
 case"gain":return NUM("k","k",u,0.1)+NUM("Bias %","b",u,1);
 case"ratio":return MORE(NUM("R @ 0%","rlo",u,0.1)+NUM("R @ 100%","rhi",u,0.1));
 case"sel":return SEL("Pick","fn",u,[["HS","Higher"],["LS","Lower"]]);
 case"ll":return NUM("Gain","k",u,0.1)+NUM("Lead s","lead",u,1)+NUM("Lag s","lag",u,1);
 case"dead":return NUM("Dead time s","td",u,1);
 case"rlim":return NUM("Up, % per s","up",u,0.1)+NUM("Down, % per s","dn",u,0.1);
 case"wave":return SEL("Shape","fn",u,[["sine","Sine"],["square","Square"],["tri","Triangle"],["step","Step"],["prbs","Random binary (PRBS)"]])+SW("On","on",u)+NUM("Bias %","b",u,1)+NUM("Amplitude %","A",u,1)+(u.p.fn==="step"?NUM("Step at s","t0",u,1):NUM(u.p.fn==="prbs"?"Shortest pulse s":"Period s","per",u,1));
 case"onoff":return(tu=>NUM(`Set point${tu!=="%"?" "+unU(tu):""}`,"sp",u,stepOf(u.p.sp),false,qOfUnit(tu))+NUM(`Dead band${tu!=="%"?" "+unU(tu):""}`,"db",u,stepOf(u.p.db),false,qOfUnit(tu)))(info(ui.cmp,srcOf(ui.cmp,u,"pv")).u)+SEL("Output on when","act",u,[["rev","PV below the band (heating)"],["dir","PV above the band (cooling)"]])}
 return""}
/** Settings an operator or engineer also changes while the plant runs: tuning and alarm limits. */
export function runHTML(u){if(u.type==="pid")return MORE(NUM("Kc","kc",u,0.1)+NUM("Ti s","ti",u,stepOf(u.p.ti))+NUM("Td s","td",u,1)+SEL("Action","action",u,[["reverse","Reverse"],["direct","Direct"]])+SW("SP tracks PV in MAN","trk",{...u,p:{...u.p,trk:u.p.trk!==false}})).replace("More","Tuning");
 if(u.type==="tx")return SNUM("Damping s","damp",u,1)+(q=>MORE(OPT("HH","hh",u,q)+OPT("H","h",u,q)+OPT("L","l",u,q)+OPT("LL","ll",u,q)+`<div class="btns">${BT("alm","Alarm settings…")}</div>`))(qOfUnit(VARS[u.p.v].u)).replace("More",`Alarm limits ${esc(unU(VARS[u.p.v].u))}`);return""}
export function typeName(u){if(u.type==="logic")return"Logic";if(u.type==="tank"&&u.p.style!=="reactor"){const n={h:"Horizontal tank",s:"Spherical tank",c:"Cone-bottom tank"}[u.p.shape];if(n)return u.p.closed?n+", closed":n;if(u.p.closed)return"Closed tank, gas blanket"}if(u.type==="tank"&&u.p.style==="reactor")return u.p.heater?"Heated tank":"Mix tank";if(u.type==="trip")return u.p.role==="ilk"?"Interlock":"Trip";const it=Object.values(ITEMS).find(I=>I.t===u.type&&(I.p&&I.p.st?I.p.st===u.p.st:!u.p.st)&&(I.p&&I.p.style?I.p.style===u.p.style:!u.p.style));if(u.type==="tx")return u.p.sw?"Switch":u.p.ind?"Gauge":KINDS[u.p.k].n.replace(" transmitter","");return it?it.l:TYPES[u.type].n}
export function renderInsp(){const el=$("insp");if(!ui.fs||!ui.sel){el.innerHTML="";return}const B=building();
 const nl=selectedLinks().length;if(ui.msel.length||ui.lsel.length){const L=selectedUnits(),N=L.length+nl;el.innerHTML=`<div class="ih"><span class="tg">${N} selected</span><span class="sp"></span><button class="ib" data-act="close" aria-label="Clear selection">×</button></div><div class="ib2"><div class="plist">${L.map(u=>`<div class="pr"><span></span><span class="t">${esc(u.tag)}</span><span class="v">${esc(typeName(u))}</span></div>`).join("")}${nl?`<div class="pr"><span></span><span class="t">${nl} connection${nl>1?"s":""}</span><span class="v"></span></div>`:""}</div>${B?`<p class="note mu">Build › Arrange aligns or spaces these units. Drag any of them to move all.</p><div class="btns">${BT("del",`Delete ${N}`,"bad")}</div>`:""}</div>`;return}
 const head=(t,ty,ed)=>`<div class="ih">${ed?`<input class="tg" data-k="tag" value="${esc(t)}" aria-label="Tag"${B?"":" readonly"}>`:`<span class="tg">${esc(t)}</span>`}<span class="sp"></span><span class="ty">${esc(ty)}</span><button class="ib" data-act="close" aria-label="Close">×</button></div>`;
 if(ui.sel.s){const s=ui.fs.streams.find(x=>x.id===ui.sel.s);if(!s){el.innerHTML="";return}const a=unitBy(ui.fs,s.a[0]),b=unitBy(ui.fs,s.b[0]);
  el.innerHTML=head(`${a&&a.tag} → ${b&&b.tag}`,"Stream")+`<div class="ib2"><div id="live">${drawing()?"":heroHTML()}</div>`+(B&&isDyn()&&!drawing()?`<div class="row"><label>Pipe volume ${un("V")}</label><input class="num" inputmode="decimal" data-vol value="${+cv("V",s.vol??DYN.pipe).toFixed(4)}"></div>`:"")+(B||!addWhy("tx:FT")?`${mixText(ui.fs,s.id)?`<p class="note mu">From ${esc(mixText(ui.fs,s.id))}</p>`:""}<div class="sub">MEASURE</div><div class="nx">${[["Flow","tx:FT"],["Temp.","tx:TT"],["Press.","tx:PT"],...(ui.cmp.sp&&ui.cmp.sp.length?[["Conc.","tx:c"]]:[])].map(([l,i])=>`<button data-sen="${i}">+ ${l}</button>`).join("")}</div>${(B||!editWhy(s))&&!addWhy("splitter")?`<div class="sub">PUT INTO THIS PIPE</div><div class="nx">${[["Tee","splitter"],["Mixer","mixer"],["Valve","valve"],["Pump","pump"],["Strainer","filter"]].map(([l,i])=>`<button data-into="${i}">+ ${l}</button>`).join("")}</div>`:""}${B||!editWhy(s)?`<div class="btns">${BT("del","Delete","bad")}</div>`:""}`:"")+`</div>`;return}
 if(ui.sel.g){const g=ui.fs.signals.find(x=>x.id===ui.sel.g);if(!g){el.innerHTML="";return}const a=unitBy(ui.fs,g.a[0]),b=unitBy(ui.fs,g.b[0]);
  el.innerHTML=head(`${a&&a.tag} → ${b&&b.tag}`,"Signal")+`<div class="ib2">${B||!editWhy(g)?`<div class="btns">${BT("del","Delete","bad")}</div>`:""}</div>`;return}
 const u=unitBy(ui.fs,ui.sel.u);if(!u){el.innerHTML="";return}
 el.innerHTML=head(u.tag,typeName(u),true)+`<div class="ib2"><div id="live">${drawing()||TYPES[u.type].draw?"":heroHTML()}</div>`+
  (drawing()||TYPES[u.type].draw?"":opHTML(u))+(B||(mine(u)&&!editWhy(u))?(drawing()&&!TYPES[u.type].draw?`<p class="note mu">Part of a drawing. Make it a simulation in the Build tab to give it values.</p>`:designHTML(u))+(hasNozzles(u)?`<div class="sub">NOZZLES</div><p class="note mu">Release a pipe anywhere on the shell, or move a nozzle by dragging it.</p><div class="btns">${BT("noz",ui.noz===u.id?"Done":"Move nozzles",ui.noz===u.id?"on":"")}${u.np?BT("noz0","Reset positions"):""}</div>`:"")+sizeHTML(u)+`<div class="btns">${u.type==="note"||u.type==="area"?"":BT("flip","⇋ Flip")}${BT("del","Delete","bad")}</div>`:runHTML(u))+(scn()?crewHTML(u):"")+`</div>`}
let crewSig="";
export function liveInsp(){const r=scn();if(r){const s=(r.crew?r.crew.tag+r.crew.until:"")+r.reports.length;if(s!==crewSig){crewSig=s;const a=document.activeElement;if(!(a&&a.closest&&a.closest("#insp")&&a.tagName==="INPUT"))renderInsp();else crewSig=""}const c=$("crewS");if(c)c.textContent=crewLine()}
 if(!ui.sel)return;const e=$("live");if(e)e.innerHTML=heroHTML();if(whyOn&&$("whyR")&&ui.sel.u){const w=unitBy(ui.fs,ui.sel.u);if(w&&w.type==="cstr")$("whyR").innerHTML=whyHTML(w)}const u=ui.sel.u&&unitBy(ui.fs,ui.sel.u);/* a controller that went to MAN by itself (bad measurement) */if(u&&u.type==="pid"){const m=document.querySelector('#insp [data-m].on'),a=document.activeElement;if(m&&m.dataset.m!==u.p.mode&&!(a&&a.closest&&a.closest("#insp")&&a.tagName==="INPUT"))renderInsp()}if(u&&u.type==="trip"){const r=document.querySelector('#insp [data-act="reset"]');if(r)r.disabled=!u.s.tr||u.s.hit}}
export const ins=$("insp");
ins.addEventListener("pointerdown",e=>{if(e.target.type==="range"&&building())snap()});
ins.addEventListener("toggle",e=>{if(e.target.matches&&e.target.matches("details[data-more]"))ui.more=e.target.open},true);
ins.addEventListener("input",e=>{const el=e.target;if(el.type!=="range"||!ui.sel||!ui.sel.u)return;const u=unitBy(ui.fs,ui.sel.u),v=+el.value;if(setWhy(u,el.dataset.k))return;u.p[el.dataset.k]=v;if(u.type==="pid"&&el.dataset.k==="op")u.s.I=v-(u.p.kc*(u.s.e||0));const b=el.nextElementSibling;if(b)b.textContent=v});
ins.addEventListener("change",e=>{const el=e.target,k=el.dataset.k;if(el.dataset.vol!==undefined&&building()&&ui.sel&&ui.sel.s){const s=ui.fs.streams.find(x=>x.id===ui.sel.s),v=back("V",parseFloat(el.value));if(s&&isFinite(v)){snap();s.vol=clamp(v,0.5,1e5);changed(true)}else renderInsp();return}if(!k||!ui.fs||!ui.sel||!ui.sel.u)return;const u=unitBy(ui.fs,ui.sel.u);if(!u)return;{const w=k==="tag"?renameWhy(u):!building()&&!mine(u)&&!opOf(u.type,k)?"Switch to Build mode to change the design":setWhy(u,k);if(w){toast(w,"w");renderInsp();return}}
 if(el.type==="range"){if(!building())mark(`${u.tag} ${k} ${el.value}`);changed(true);return}
 if(k==="tag"){const t=el.value.trim().slice(0,24);if(!t){el.value=u.tag;return}if(ui.fs.units.some(x=>x!==u&&x.tag===t)){el.classList.add("err");toast("Tag in use","w");return}snap();renameInRules(ui.fs.events,u.tag,t);u.tag=t;el.classList.remove("err");changed(true);return}
 if(building())snap();let v;
 if(el.tagName==="SELECT"||k==="txt")v=el.value;else if(el.dataset.opt&&el.value.trim()==="")v=null;else{v=parseFloat(el.value);if(isNaN(v)){renderInsp();return}if(el.dataset.q)v=back(el.dataset.q,v);v=limit(u,k,v)}
 put(u,k,v);if(u.type==="tx"&&k==="v")freshRange(u);if(!building())mark(`${u.tag} ${k} ${fmt(v,2)}`);changed(true)});
ins.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||!ui.fs)return;const u=ui.sel&&ui.sel.u?unitBy(ui.fs,ui.sel.u):null;
 if(b.dataset.into&&ui.sel&&ui.sel.s){const s=ui.fs.streams.find(x=>x.id===ui.sel.s),m=s&&midOf(route(ui.fs,s.a,s.b));if(m)intoPipe(b.dataset.into,s,m.x,m.y);return}
 if(b.dataset.sen&&ui.sel&&ui.sel.s)return addSensor(b.dataset.sen,null,ui.fs.streams.find(x=>x.id===ui.sel.s));
 if(b.dataset.crew!==undefined&&u){const w=crewTo(u,b.dataset.crew||null,l=>mark(l));if(w)toast(w,"w");renderInsp();return}
 {const f=b.dataset.st||b.dataset.sw;if(f&&u){const w=setWhy(u,f);if(w){toast(w,"w");return}}}
 if(b.dataset.st&&u){if(building())snap();const k=b.dataset.st;const q=b.dataset.q,c=+(u.p[k]??dynV(u,k))||0;let v=limit(u,k,q?back(q,+(cv(q,c)+(+b.dataset.d)).toFixed(4)):+(c+(+b.dataset.d)).toFixed(4));put(u,k,v);if(!building())mark(`${u.tag} ${k} ${fmt(v,2)}`);changed(true);return}
 if(b.dataset.sw&&u){if(building())snap();const k=b.dataset.sw;u.p[k]=k==="trk"?u.p.trk===false:!u.p[k];if(u.type==="tank"&&k==="heater"&&!u.p.heater&&!scn())ui.fs.signals=ui.fs.signals.filter(g=>!(g.b[0]===u.id&&g.b[1]==="q"));if(!building())mark(`${u.tag} ${k} ${u.p[k]?"on":"off"}`);changed(true);return}
 const a=b.dataset.act;if(!a)return;inspAct(a,u,b.dataset)});
/** Actions on the selected item. Used by the Properties panel buttons and by ribbon commands (one implementation). */
/* What each action changes, so that ribbon, menu, shortcut and panel all meet the same rule in a scenario. */
const ACT_F={mode:["mode"],reset:["tr","s"],esd:["on"],dsgn:["F","P","T"],xvo:["open"],xvc:["open"]};
function actWhy(a,u,d){if(!scn()||!u)return"";if(a==="tune")return tuneWhy(u);if(a==="set")return setWhy(u,d.k);if(ACT_F[a])return setWhy(u,...ACT_F[a]);if(["flip","scdn","scup","arange","reatt","zero"].includes(a))return editWhy(u);return["rdnew","repair","clean"].includes(a)?"The field crew does this: see Properties":""}
export function inspAct(a,u,d={}){
 {const w=actWhy(a,u,d);if(w){toast(w,"w");return}}
 if(a==="close")select(null);
 else if(a==="del")del();
 else if(a==="noz"&&u){ui.noz=ui.noz===u.id?null:u.id;ui.dirty=true;renderInsp()}
 else if(a==="noz0"&&u){snap();delete u.np;changed(true)}
 else if(a==="flip"&&u){snap();u.flip=!u.flip;changed(true)}
 else if((a==="scdn"||a==="scup")&&u){resizeUnits([u],a==="scup"?1:-1)}
 else if(a==="trend"&&u){ui.fs.trend=ui.fs.trend||[];const i=ui.fs.trend.indexOf(u.id);i>=0?ui.fs.trend.splice(i,1):ui.fs.trend.push(u.id);ui.mod=true;renderInsp()}
 else if(a==="mode"&&u){const w=modeWhy(u,d.m,ui.fs.signals.some(g=>g.b[0]===u.id&&g.b[1]==="sp"));if(w){toast(w,"w");const i=$("insp").querySelector('input[data-k="sp"]');if(i)i.focus();return}u.p.mode=d.m;u.s.shed=false;mark(`${u.tag} ${u.p.mode}`);changed(true)}
 else if(a==="tune"&&u){const t0=$("tuneR");if(t0)t0.textContent="tuning…";toast(`${u.tag} · tuning…`);setTimeout(async()=>{const f0=ui.fs;const r=await tuneAsync(ui.fs,u.id);if(ui.fs!==f0)return;if(r.err){const te=$("tuneR");if(te)te.textContent=r.err;toast(`${u.tag}: ${r.err}`,"w");return}Object.assign(u.p,{action:r.action,kc:+r.kc.toFixed(2),ti:+r.ti.toFixed(1),td:0});if(u.p.mode==="MAN"&&!u.p.nosp)u.p.mode="AUTO";u.p.cm=true;u.s.tune=r;changed(true);toast(`${u.tag} ✓ Kc ${u.p.kc} · Ti ${u.p.ti}s${u.p.nosp?". Now enter SP and switch to AUTO":""}`)},30)}
 else if(a==="set"&&u){if(building())snap();u.p[d.k]=d.v;if(!building())mark(`${u.tag} ${d.k} ${d.v}`);changed(true)}
 else if(a==="arange"&&u){snap();freshRange(u);changed(true)}
 else if(a==="reatt"&&u){const c=targetsFor(ui.fs,u.p.k);startPick("Tap what it measures",o=>o.u?c.some(x=>x.kind==="unit"&&x.u.id===o.u.id):o.s?c.some(x=>x.kind==="stream"&&x.s.id===o.s.id):false,o=>{snap();u.p.tg=o.u?o.u.id:o.s.id;freshRange(u);changed(true);select({u:u.id})})}
 else if(a==="zero"&&u){snap();const v=sig(ui.cmp,u,"b");if(v!==undefined)u.p.b0=+v.toFixed(2);changed(true)}
 else if(a==="reset"&&u){u.s.tr=false;mark(`${u.tag} reset`);changed(true)}
 else if(a==="esd"&&u){u.p.on=!u.p.on;if(!u.p.on)ui.fs.units.forEach(t=>{if(t.type==="trip")t.s.tr=t.s.hit||false});mark(u.p.on?"ESD":"ESD reset");changed(true)}
 else if(a==="xvo"&&u){u.p.open=100;mark(`${u.tag} open`);changed(true)}else if(a==="xvc"&&u){u.p.open=0;mark(`${u.tag} close`);changed(true)}
 else if(a==="rdnew"&&u){u.s.burst=false;changed(true)}
 else if(a==="repair"&&u){initState(u,true);changed(true)}
 else if(a==="whyr"&&u){whyOn=!whyOn;renderInsp()}
 else if(a==="rxd"&&u)reactionM(reactionOf(u));
 else if(a==="rxe"&&u&&!setWhy(u,"rx"))reactionEditor(u);
 else if((a==="c0"||a==="c0x")&&u&&!setWhy(u,"comp0")){snap();if(a==="c0")u.p.comp0=compStr(Object.fromEntries(Object.entries(u.s.cq||{}).filter(([,v])=>v>1e-6)));else delete u.p.comp0;changed(true);toast(`${u.tag} starts with ${compText(compOf({p:{comp:u.p.comp0}}))||"water"}`)}
 else if(a==="spec"&&u)openSpec(u);
 else if(a==="alm"&&u)alarmTable(u.id);
 else if(a==="dsgn"&&u){if(building())snap();toDesign(u);if(!building())mark(`${u.tag} back to design values`);changed(true)}
 else if(a==="clean"&&u){u.s.k=1;mark(`${u.tag} cleaned`);changed(true)}}
export function mark(l){ui.fs.ev=ui.fs.ev||[];ui.fs.ev.push({t:ui.fs.t,l});if(ui.fs.ev.length>100)ui.fs.ev.shift();rec.record({t:ui.fs.t,label:l})}

/* ---------- palette ---------- */
