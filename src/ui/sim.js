/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Run mode: pre-run checks, mode switch, score, trend, main loop. */
import { isSpecified, materialOf } from "../core/materials.js";
import { VARS, clamp, unitBy, initState, compile, srcOf, info, fromPct, step, initAll, TYPES, fireRules, resetRules, repairs } from "../engine.js";
import { startBalance, tickBalance } from "../analysis/balance.js";
import { check, drawing, changed } from "./edit.js";
import { esc } from "./symbols.js";
import { settings, ui, $, cssv, fmt, BEST, building } from "./state.js";
import { fvU, unU, cvU, backU } from "./units.js";
import { renderAll, updateDyn } from "./canvas.js";
import { pill } from "./build.js";
import { renderInsp, liveInsp, mark } from "./inspector.js";
import { fit } from "./input.js";
import { checkIssues } from "./dock.js";
import { alarmTick } from "./alarm-ui.js";
import { toggleRun, chip } from "./toolbar.js";
import { modal, toast } from "./sheets.js";
import { createRewind } from "../core/snapshot.js";
import { poke } from "./registry.js";
import { taskStep, taskFrame } from "./tasks.js";
import { examSteps, examFrame } from "./exams.js";
import { scn, opWhy, sync } from "./access.js";

export function preChecks(){const out=check().filter(i=>i.l!=="info");
 if(!ui.fs.units.length)out.push({l:"err",m:"Sheet is empty"});
 else if(!ui.fs.units.some(u=>u.type==="feed"))out.push({l:"warn",m:"No material stream feeds the plant"});
 for(const u of ui.fs.units){if(u.type==="pid"&&u.p.cm===false)out.push({l:"warn",id:u.id,m:`${u.tag} · not tuned`});
  if(u.type==="feed"&&u.p.mode==="P"){const g=ui.cmp.segs.find(s=>s.a.u===u);if(g&&g.b&&!g.items.some(i=>i.el&&(i.el.type==="valve"||i.el.type==="psv"||i.el.type==="filter")))out.push({l:"warn",id:u.id,m:`${u.tag} · pressure feed with no valve`})}
  if(u.type==="feed"){const g=ui.cmp.segs.find(s=>s.a.u===u);if(g&&isSpecified(u)&&u.p.mode==="F"){const v=g.items.map(i=>i.el).find(e=>e&&((e.type==="valve"&&!["check","orifice"].includes(e.p.st))||e.type==="pump"||e.type==="comp"));if(v)out.push({l:"warn",id:u.id,m:`${u.tag} fixes the flow, so ${v.tag} can only hold it back, not set it. Use a supply pressure source to control flow with ${v.tag}`})}
   if(g&&materialOf(u).gas&&((g.b&&["tank","cstr"].includes(g.b.u.type))||g.items.some(i=>i.el&&i.el.type==="pump")))out.push({l:"warn",id:u.id,m:`${u.tag} is a gas, but tanks and pumps treat it as a liquid`})}
  if(u.type==="drum"&&!ui.fs.streams.some(s=>s.a[0]===u.id&&unitBy(ui.fs,s.b[0])&&unitBy(ui.fs,s.b[0]).type==="psv"))out.push({l:"warn",id:u.id,m:`${u.tag} · no relief valve`})}
 return out}
/** A drawing becomes a simulation: same equipment, now with checks and values. */
export function makeLive(){if(!drawing())return false;delete ui.fs.view;ui.mod=true;changed(true);poke();return true}
export function trySim(){if(!ui.fs)return;if(!building())return;
 if(!ui.fs.units.some(u=>!TYPES[u.type].draw)){toast(ui.fs.units.length?"Add process equipment first: text, areas and arrows do not run":"The sheet is empty","w");return}
 makeLive();ui.cmp=compile(ui.fs);const L=preChecks(),E=L.filter(i=>i.l==="err"),W=L.filter(i=>i.l==="warn");
 const row=i=>`<div class="iss" data-id="${esc(i.id||"")}"><i class="${i.l==="err"?"e":""}"></i>${esc(i.m)}</div>`;
 if(E.length){modal(`<h3>Not complete yet</h3><p class="msg">These parts will not work until they are connected. The rest of the plant can run without them.</p>${E.map(row).join("")}${W.map(row).join("")}<div class="btns"><button data-runany>Run without them</button><button data-mclose class="on">Back to Build</button></div>`);return}
 if(W.length){modal(`<h3>Check</h3>${W.map(row).join("")}<div class="btns"><button data-mclose>Back</button><button data-runany class="on">Run anyway</button></div>`);return}
 setMode("sim")}
export function setMode(m){if(m==="build"&&(ui.task||ui.exam)){toast("Lessons, assignments and exams run in the live plant","w");return}const was=ui.mode;ui.mode=m;document.body.className=m;ui.msel=[];ui.lsel=[];ui.noz=null;ui.bal=null;ui.pick=null;ui.connecting=null;pill();
 if(m==="sim"){clearTimeout(ui.psT);if(ui.rw)ui.rw.clear();ui.snaps=[];if(was==="build"&&ui.fs.start==="initial"&&!ui.task&&!ui.exam){initAll(ui.fs);ui.fs.ev=[];ui.hist=[];ui.lastSample=0}ui.fs.units.forEach(u=>initState(u));if(!ui.running)toggleRun(true)}else{if(ui.running)toggleRun(true);resetRules(ui.fs);ui.score=null;$("score").classList.remove("on")}
 if(m==="sim"&&!ui.sel){const p=mainPid();if(p)ui.sel={u:p.id}}
 ui.issues=check();chip();renderInsp();ui.dirty=true;requestAnimationFrame(()=>{fit();drawTrend()})}

/* ---------- score card ---------- */
export function mainPid(){const p=ui.fs.units.filter(u=>u.type==="pid");return p.find(u=>u.p.mode!=="MAN"&&u.p.mode!=="CAS")||p[0]}
export function startScore(label){const p=mainPid();if(!p||p.p.mode==="MAN"){ui.score=null;$("score").classList.remove("on");return}ui.score={id:p.id,label,t0:ui.fs.t,T:300,iae:0,last:ui.fs.t,max:0};$("score").classList.add("on")}
export function tickScore(dt){if(!ui.score||ui.score.done)return;const p=unitBy(ui.fs,ui.score.id);if(!p||p.s.pv===undefined)return;const e=Math.abs(p.s.pv-p.s.spP);ui.score.iae+=e*dt;ui.score.max=Math.max(ui.score.max,e);if(e>2)ui.score.last=ui.fs.t;
 if(ui.fs.t-ui.score.t0>=ui.score.T){ui.score.done=true;ui.score.ok=ui.fs.t-ui.score.last>=30;const k=`${ui.fs.scn||ui.fs.name}|${ui.score.label}`;let b={};try{b=JSON.parse(localStorage.getItem(BEST)||"{}")}catch(_){}ui.score.best=b[k];if(ui.score.ok&&(!b[k]||ui.score.iae<b[k])){b[k]=+ui.score.iae.toFixed(0);ui.score.nb=true;try{localStorage.setItem(BEST,JSON.stringify(b))}catch(_){}}}}
export function drawScore(){if(!ui.score)return;const p=unitBy(ui.fs,ui.score.id);if(!p)return;const el=$("score"),el2=ui.fs.t-ui.score.t0;
 el.innerHTML=`<span class="mu">${esc(p.tag)} · ${esc(ui.score.label)}</span><b>IAE ${fmt(ui.score.iae,0)}</b><span>Settle ${ui.score.done?(ui.score.ok?fmt(ui.score.last-ui.score.t0,0)+" s":"—"):fmt(Math.max(0,ui.score.last-ui.score.t0),0)+" s"}</span>`+
  (ui.score.done?`<span class="${ui.score.ok?"ok":"no"}">${ui.score.ok?"✓ settled":"✗ not settled"}${ui.score.nb?" · best":ui.score.best?` · best ${ui.score.best}`:""}</span>`:`<span class="mu">${Math.floor(el2/60)}:${String(Math.floor(el2%60)).padStart(2,"0")} / 5:00</span>`)}

/* ---------- trend ---------- */
export function featured(){if(ui.sel&&ui.sel.u){const u=unitBy(ui.fs,ui.sel.u);if(u&&u.type==="pid")return u;if(u&&u.type==="tx"){const g=ui.fs.signals.find(g=>g.a[0]===u.id&&g.b[1]==="pv");const p=g&&unitBy(ui.fs,g.b[0]);if(p&&p.type==="pid")return p;return u}}return null}
export function series(){const out=[];let ci=0;const f=featured();
 const pids=f?(f.type==="pid"?[f]:[]):ui.fs.units.filter(u=>u.type==="pid").slice(0,3);
 for(const u of pids){const c=ui.COL[ci++%ui.COL.length];out.push({k:u.id+":pv",u,c,w:1.8},{k:u.id+":sp",u,c,w:1,dash:[5,4],alpha:.8},{k:u.id+":op",u,c:cssv("--pen-3"),w:1.2,alpha:.9})}
 const pins=f&&f.type==="tx"?[f.id]:(ui.fs.trend||[]).slice();if(!out.length&&!pins.length)ui.fs.units.forEach(u=>{if(u.type==="tx"&&!u.p.ind&&pins.length<3)pins.push(u.id)});
 for(const id of pins){const u=unitBy(ui.fs,id);if(u&&u.type==="tx")out.push({k:u.id+":tx",u,c:ui.COL[ci++%ui.COL.length],w:1.6})}return out}
export function sample(){const v={};for(const u of ui.fs.units){if(u.type==="pid"){v[u.id+":pv"]=u.s.pv;v[u.id+":sp"]=u.p.nosp?undefined:u.s.spP;v[u.id+":op"]=u.p.op}else if(u.type==="tx")v[u.id+":tx"]=u.s.out&&u.s.out.out}ui.hist.push({t:ui.fs.t,v});if(ui.hist.length>3700)ui.hist.shift()}
export function drawTrend(){const c=$("tr"),W=c.clientWidth,Hh=c.clientHeight;if(!W||!Hh||!ui.fs)return;const dpr=window.devicePixelRatio||1;
 if(c.width!==Math.round(W*dpr)||c.height!==Math.round(Hh*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(Hh*dpr)}
 ui.COL=["--pen-1","--pen-4","--ovr","--warn","--acc","--tx-2"].map(cssv);const cG=cssv("--line"),cT=cssv("--tx-3"),cE=cssv("--tx-2");const x=c.getContext("2d");x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,Hh);const S=series(),L=34,R=4,T=4,B=13,pw=W-L-R,ph=Hh-T-B;
 const f0=S[0],inf=f0?(f0.u.type==="pid"?info(ui.cmp,srcOf(ui.cmp,f0.u,"pv")):{lo:f0.u.p.lo,hi:f0.u.p.hi,u:VARS[f0.u.p.v].u,d:VARS[f0.u.p.v].d}):{lo:0,hi:100,u:"%",d:0};
 x.font="10px "+cssv("--font-num");x.lineWidth=1;
 for(let i=0;i<=4;i++){const y=T+ph*i/4;x.strokeStyle=cG;x.beginPath();x.moveTo(L,y);x.lineTo(W-R,y);x.stroke();x.fillStyle=cT;const v=inf.lo+(inf.hi-inf.lo)*(1-i/4);const w=cvU(inf.u,v);x.fillText(Math.abs(w)>=100?w.toFixed(0):w.toFixed(Math.min(1,inf.d)),1,y+3)}
 const span=settings.get("trendWindow"),tick={120:30,300:60,600:120,1800:300}[span]||60,t1=Math.max(ui.fs.t,span),t0=t1-span;const X=t=>L+(t-t0)/span*pw,Y=v=>T+ph*(1-clamp(v,-4,104)/100);
 {let lastL=Infinity;for(let m=0;m*tick<=span;m++){const s=m*tick,tt=t1-s,px=X(tt);x.strokeStyle=cG;x.beginPath();x.moveTo(px,T);x.lineTo(px,T+ph);x.stroke();
  // labels right to left; one that would touch the previous label is skipped (narrow panels)
  const lb=m?(s>=60?`-${s/60}m`:`-${s}s`):"0",lx=Math.max(L,px-(m?14:6)),w=x.measureText(lb).width;if(lx+w+4>lastL)continue;x.fillStyle=cT;x.fillText(lb,lx,Hh-2);lastL=lx}}
 {const rows=[-1e9,-1e9,-1e9];for(const ev of ui.fs.ev||[]){if(ev.t<t0)continue;const px=X(ev.t);x.strokeStyle=cT;x.setLineDash([3,3]);x.beginPath();x.moveTo(px,T);x.lineTo(px,T+ph);x.stroke();x.setLineDash([]);const s=ev.l.slice(0,22),w=x.measureText(s).width,lx=Math.min(px+3,W-w-4),r=rows.findIndex(e=>lx>e+6);if(r<0)continue;rows[r]=lx+w;x.fillStyle=cE;x.fillText(s,lx,T+9+r*12)}}
 /* reference run (Performance › Set as reference), at the same process time */
 if(ui.ref&&ui.ref.hist){x.globalAlpha=.4;x.lineWidth=1.2;x.setLineDash([2,3]);for(const s of S){if(s.k.endsWith(":sp"))continue;x.strokeStyle=s.c;x.beginPath();let on=false;for(const p of ui.ref.hist){if(p.t<t0||p.t>t1)continue;const v=p.v[s.k];if(v===undefined||v===null||isNaN(v)){on=false;continue}on?x.lineTo(X(p.t),Y(v)):x.moveTo(X(p.t),Y(v));on=true}x.stroke()}x.globalAlpha=1;x.setLineDash([])}
 for(const s of S){x.strokeStyle=s.c;x.globalAlpha=s.alpha||1;x.lineWidth=s.w;x.setLineDash(s.dash||[]);x.beginPath();let on=false;
  for(const p of ui.hist){if(p.t<t0)continue;const v=p.v[s.k];if(v===undefined||v===null||isNaN(v)){on=false;continue}const px=X(p.t),py=Y(v);on?x.lineTo(px,py):x.moveTo(px,py);on=true}x.stroke()}
 x.globalAlpha=1;x.setLineDash([]);
 $("lg").innerHTML=S.filter(s=>!s.k.endsWith(":sp")&&!s.k.endsWith(":op")).map(s=>{const u=s.u;
  if(u.type==="pid"){const i2=info(ui.cmp,srcOf(ui.cmp,u,"pv"));return`<span><i style="background:${s.c}"></i>${esc(u.tag)} <b>${fvU(i2.u,u.s.pv===undefined?undefined:fromPct(i2,u.s.pv),i2.d)}</b> / ${fvU(i2.u,u.p.nosp?undefined:u.p.sp,i2.d)} ${esc(unU(i2.u))} · OP ${fmt(u.p.op,0)}%</span>`}
  const V=VARS[u.p.v];return`<span><i style="background:${s.c}"></i>${esc(u.tag)} <b>${fvU(V.u,u.s.v,V.d)}</b> ${unU(V.u)}</span>`}).join("")+(S.some(s=>s.u.type==="pid")?`<span>━ PV  ┅ SP  ━ OP</span>`:"")+(ui.ref&&ui.ref.hist?`<span>┈ reference run</span>`:"")}

/* ---------- loop ---------- */
export let last=performance.now(),acc=0,lastTr=0,lastPane=0,lastIss=0,lastAdv=performance.now();
const tripsOn=()=>ui.fs.units.filter(u=>(u.type==="trip"&&u.p.role!=="ilk"&&u.s.tr)||(u.type==="esd"&&u.p.on)).map(u=>u.tag);
export function stepSim(n){if(ui.exam)return examSteps(n);const before=settings.get("pauseOnTrip")?tripsOn():null;
 const free=!ui.task&&!ui.exam;
 for(let i=0;i<n;i++){if(scn())sync();if(free){const L=fireRules(ui.fs,ui.cmp,0.1);if(L.length){for(const r of L)mark(`${r.e}: ${r.l}`);ui.dirty=true;const a=document.activeElement;if(!(a&&a.closest&&a.closest("#insp")))renderInsp()}if(!ui.bal)ui.bal=startBalance(ui.fs)}step(ui.fs,ui.cmp,0.1);{const R=repairs(ui.fs);if(R.length)throw new Error(`Values became invalid and were reset: ${[...new Set(R.map(r=>`${r.tag} ${r.what}`))].join(", ")}, at ${Math.floor(R[0].t/60)}:${String(Math.floor(R[0].t%60)).padStart(2,"0")} min. Results from then on are not reliable. Check the settings of this equipment, then reset the run.`)}alarmTick();if(free)tickBalance(ui.bal,ui.cmp,0.1);taskStep();tickScore(0.1);if(ui.fs.t-ui.lastSample>=0.499){sample();ui.lastSample=ui.fs.t}
  if(!ui.task){if(!ui.rw)ui.rw=createRewind(30,10);ui.rw.tick(ui.fs)}}
 if(before&&ui.running){const now=tripsOn().filter(t=>!before.includes(t));if(now.length&&!opWhy("pause")){toggleRun(true);toast(`Paused: ${now.join(", ")} activated`,"w")}}}
/** Stops the run and shows the error instead of failing silently. */
export function engineError(e){console.error(e);ui.engErr=String(e&&e.message||e);if(ui.running)toggleRun(true);const b=$("ebar");b.innerHTML=`<b>Simulation stopped.</b><span>${esc(ui.engErr)}</span><button data-ebx>Dismiss</button>`;b.classList.add("on")}
$("ebar").addEventListener("click",e=>{if(e.target.closest("[data-ebx]")){$("ebar").classList.remove("on");ui.engErr=null;poke()}});
/* Timing. Process time advances in fixed 0.1 s steps (so a run replays identically) on a wall-clock
   accumulator driven by a timer, not by animation frames: a hidden or minimised window keeps simulating at
   the chosen speed (browsers run the timer at least once a second and the accumulator catches up).
   Each call spends at most ~40 ms stepping; a backlog over 30 s of process time is dropped and reported
   as "behind real time" (very large sheets at 20×). */
const BUDGET=40,MAXLAG=30;
export function advance(){const now=performance.now(),rdt=Math.min(10,Math.max(0,(now-lastAdv)/1000));lastAdv=now;
 if(!ui.fs||!ui.running||building()||!$("sheet").classList.contains("on")){acc=0;ui.behind=0;return}
 acc+=rdt*ui.speed;let done=0;const n=Math.floor(acc/0.1+1e-9);
 try{while(done<n&&ui.running){stepSim(1);done++;if(performance.now()-now>BUDGET)break}}catch(e){engineError(e);acc=0;return}
 acc-=done*0.1;if(acc>MAXLAG){ui.dropped=(ui.dropped||0)+(acc-MAXLAG);acc=MAXLAG}ui.behind=acc>1?acc:0}
setInterval(advance,50);
export function loop(now){requestAnimationFrame(loop);if(!ui.fs||!$("sheet").classList.contains("on")){last=now;return}
 last=now;advance();
 if(ui.dirty)renderAll();else updateDyn();
 if(now-lastTr>200){drawTrend();drawScore();lastTr=now}
 if(now-lastPane>300){liveInsp();lastPane=now}taskFrame();examFrame();
 if(now-lastIss>500){checkIssues();lastIss=now}}
