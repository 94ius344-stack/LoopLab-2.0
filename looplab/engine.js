"use strict";
/* engine: flowsheet model, pressure-flow solver, signals, PID, smart helpers */
const PATM=1.013,GPIPE=1000,GPUMP=500;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cOf=pH=>0.5*Math.sinh((pH-7)/2),pHOf=c=>7+2*Math.asinh(c/0.5);
const VARS={F:{n:"Flow",u:"L/s",d:2},L:{n:"Level",u:"%",d:1},P:{n:"Pressure",u:"barg",d:2},T:{n:"Temperature",u:"°C",d:1},pH:{n:"pH",u:"pH",d:2},x:{n:"Composition",u:"%",d:1}};
const KINDS={FT:{l:"F",v:["F"],n:"Flow transmitter"},LT:{l:"L",v:["L"],n:"Level transmitter"},PT:{l:"P",v:["P"],n:"Pressure transmitter"},TT:{l:"T",v:["T"],n:"Temperature transmitter"},AT:{l:"A",v:["pH","x"],n:"Analyser (pH / composition)"}};
const TYPES={
 feed:{n:"Feed",cat:"proc",pre:"FD",box:[-30,-13,30,13],ports:[["out",30,0,"p","out"]],p:{mode:"P",P:3,F:5,T:20,pH:7,x:0,cp:4.18}},
 product:{n:"Product",cat:"proc",pre:"PR",box:[-30,-13,30,13],ports:[["in",-30,0,"p","in"]],p:{P:0}},
 tank:{n:"Tank",cat:"proc",pre:"TK",node:"tank",box:[-40,-60,40,60],ports:[["in1",-20,-60,"p","in"],["in2",20,-60,"p","in"],["in3",-40,-30,"p","in"],["out1",0,60,"p","out"],["out2",40,40,"p","out"],["q",-40,40,"s","in"]],p:{area:1,height:2,L0:50,T0:20,pH0:7,x0:0,heater:false,Qmax:3000,q:0}},
 drum:{n:"Gas drum",cat:"proc",pre:"V",node:"drum",box:[-30,-50,30,50],ports:[["in1",-30,-25,"p","in"],["in2",-30,25,"p","in"],["out1",30,-25,"p","out"],["out2",30,25,"p","out"]],p:{C:50,P0:3,mawp:10}},
 mixer:{n:"Mixer",cat:"proc",pre:"MX",node:"junc",box:[-12,-12,12,12],ports:[["in1",-12,-7,"p","in"],["in2",-12,7,"p","in"],["in3",0,-12,"p","in"],["out",12,0,"p","out"]],p:{}},
 splitter:{n:"Splitter (tee)",cat:"proc",pre:"TE",node:"junc",box:[-12,-12,12,12],ports:[["in",-12,0,"p","in"],["out1",12,-7,"p","out"],["out2",12,7,"p","out"],["out3",0,12,"p","out"]],p:{}},
 valve:{n:"Valve",cat:"eq",pre:"HV",inline:true,box:[-14,-22,14,10],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"],["op",0,-22,"s","in"],["ts",0,10,"s","in"]],p:{Gmax:10,open:50,ch:"lin",fail:"FC"}},
 psv:{n:"Relief valve",cat:"eq",pre:"PSV",inline:true,box:[-14,-24,14,12],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"]],p:{set:6,Gmax:20}},
 pump:{n:"Pump",cat:"eq",pre:"P",inline:true,box:[-16,-16,16,18],ports:[["in",-16,0,"p","in"],["out",16,0,"p","out"],["ts",0,-16,"s","in"],["op",-16,-12,"s","in"]],p:{on:true,head:3,Fr:20,spd:100,st:"cent",Fpd:2}},
 comp:{n:"Compressor",cat:"eq",pre:"K",inline:true,box:[-18,-16,18,16],ports:[["in",-18,0,"p","in"],["out",18,0,"p","out"],["ts",0,-16,"s","in"],["op",-18,-12,"s","in"]],p:{on:true,head:6,Fr:40,spd:100}},
 hx:{n:"Heat exchanger",cat:"eq",pre:"E",inline:true,box:[-30,-16,30,16],ports:[["in",-30,0,"p","in"],["out",30,0,"p","out"],["sin",15,-16,"p","in"],["sout",-15,16,"p","out"]],pair:{in:"out",sin:"sout"},p:{UA:12}},
 heater:{n:"Heater",cat:"eq",pre:"E",inline:true,box:[-20,-14,20,12],ports:[["in",-20,0,"p","in"],["out",20,0,"p","out"],["q",0,-14,"s","in"],["ts",0,12,"s","in"]],p:{Qmax:500,q:50}},
 furnace:{n:"Furnace",cat:"eq",pre:"H",inline:true,box:[-24,-34,24,30],ports:[["in",-24,18,"p","in"],["out",24,-12,"p","out"],["q",0,30,"s","in"],["ts",-24,0,"s","in"]],p:{Qmax:3000,q:50}},
 cooler:{n:"Cooler",cat:"eq",pre:"E",inline:true,box:[-16,-16,16,16],ports:[["in",-16,0,"p","in"],["out",16,0,"p","out"],["q",0,-16,"s","in"]],p:{Tcw:25,eff:0.8,q:100}},
 tx:{n:"Transmitter",cat:"inst",sig:true,box:[-14,-14,14,14],ports:[["out",14,0,"s","out"]],p:{k:"FT",v:"F",tg:null,lo:0,hi:20,hh:null,h:null,l:null,ll:null}},
 filter:{n:"Strainer",cat:"eq",pre:"FL",inline:true,box:[-14,-12,14,12],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"]],p:{G:40,foul:1}},
 sel:{n:"Selector",cat:"ctl",pre:"UY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{fn:"HS"}},
 ll:{n:"Lead-lag",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{k:1,lead:0,lag:10}},
 hic:{n:"Hand station",cat:"ctl",pre:"HIC",sig:true,box:[-16,-16,16,16],ports:[["out",16,0,"s","out"]],p:{op:50}},
 esd:{n:"ESD button",cat:"ctl",pre:"HS",sig:true,box:[-16,-16,16,16],ports:[["out",16,0,"s","out"]],p:{on:false}},
 trip:{n:"Trip",cat:"ctl",pre:"I",sig:true,box:[-16,-16,16,16],ports:[["in",-16,0,"s","in"],["out",16,0,"s","out"]],p:{dir:">",lim:90,latch:true,byp:false}},
 pid:{n:"PID controller",cat:"ctl",sig:true,box:[-18,-18,18,18],ports:[["pv",-18,0,"s","in"],["sp",0,-18,"s","in"],["op",18,0,"s","out"]],p:{sp:50,kc:1,ti:30,td:0,action:"reverse",mode:"AUTO",op:50}},
 sum:{n:"Summer Σ",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{ka:1,kb:1,b0:50}},
 gain:{n:"Gain / bias K",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{k:1,b:0}},
 ratio:{n:"Ratio ×",cat:"ctl",pre:"FFY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,-7,"s","in"],["r",-14,7,"s","in"],["out",14,0,"s","out"]],p:{R:0.5,rlo:0,rhi:1}},
 split:{n:"Split range",cat:"ctl",pre:"PY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["a",14,-7,"s","out"],["b",14,7,"s","out"]],p:{}},
 diff:{n:"Difference Δ",cat:"ctl",pre:"PDY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{}}
};

/* ---------- construction ---------- */
function newSheet(name){return{name:name||"Untitled flowsheet",units:[],streams:[],signals:[],t:0,n:1,trend:[]}}
function nid(fs,p){return p+(fs.n++)}
function addUnit(fs,type,x,y,p,tag){const u={id:nid(fs,"u"),type,x,y,tag:tag||"",p:{...TYPES[type].p,...(p||{})},s:{}};fs.units.push(u);if(!u.tag)u.tag=autoTag(fs,u);initState(u);return u}
function addStream(fs,a,ap,b,bp){const s={id:nid(fs,"s"),a:[a.id,ap],b:[b.id,bp],s:{F:0,T:20,c:0,x:0,P:PATM}};fs.streams.push(s);return s}
function addSignal(fs,a,ap,b,bp){fs.signals=fs.signals.filter(g=>!(g.b[0]===b.id&&g.b[1]===bp));const g={id:nid(fs,"g"),a:[a.id,ap],b:[b.id,bp]};fs.signals.push(g);return g}
function unitBy(fs,id){return fs.units.find(u=>u.id===id)}
function byTag(fs,tag){return fs.units.find(u=>u.tag===tag)}
function vmax(u){return u.p.area*u.p.height*1000}
function initState(u,force){const s=u.s||(u.s={}),T=u.type;
 if(T==="tank"&&(force||s.V===undefined)){s.V=u.p.L0/100*vmax(u);s.T=u.p.T0;s.c=cOf(u.p.pH0);s.x=u.p.x0}
 if(T==="drum"&&(force||s.P===undefined)){s.P=u.p.P0+PATM;s.T=20;s.c=0;s.x=0}
 if(TYPES[T].node==="junc"&&(force||s.P===undefined)){s.P=PATM+0.5;s.T=20;s.c=0;s.x=0}
 if(T==="pid"&&(force||s.I===undefined)){s.I=u.p.op;s.out={op:u.p.op}}
 if(force&&T==="trip"){s.tr=false;s.dt=0}
 if(force&&T==="psv"){s.burst=false;s.lift=false}
 if(force&&T==="filter")s.k=1;
 if(force&&T==="drum")s.rup=false;
 if(force&&T==="tank")s.spill=0;
 if(!s.out)s.out={};}
function initAll(fs){fs.units.forEach(u=>initState(u,true));fs.streams.forEach(s=>s.s={F:0,T:20,c:0,x:0,P:PATM});fs.t=0}
const INSTR=new Set(["tx","pid","valve","psv","trip","sel","ll","hic","esd","sum","gain","ratio","split","diff"]);
function loopNo(fs){let m=100;for(const u of fs.units){if(!INSTR.has(u.type)||/^HV-/.test(u.tag||""))continue;const r=/-(\d+)/.exec(u.tag||"");if(r)m=Math.max(m,+r[1])}return m+1}
function eqPre(u){if(u.type==="tank")return u.p.style==="reactor"?"R":"TK";return TYPES[u.type].pre}
function nextNo(fs,pre){let m=100;const re=new RegExp("^"+pre+"-(\\d+)$");for(const u of fs.units){const r=re.exec(u.tag||"");if(r)m=Math.max(m,+r[1])}return m+1}
function autoTag(fs,u){
 if(u.p.pre)return`${u.p.pre}-${INSTR.has(u.type)?loopNo(fs):nextNo(fs,u.p.pre)}`;
 if(u.type==="tx")return`${u.p.k}-${loopNo(fs)}`;
 if(u.type==="pid")return`XIC-${loopNo(fs)}`;
 if(INSTR.has(u.type))return`${TYPES[u.type].pre}-${loopNo(fs)}`;
 if(u.type==="feed")return"S-"+fs.units.filter(x=>x.type==="feed").length;
 if(u.type==="product")return"OUT-"+fs.units.filter(x=>x.type==="product").length;
 const pre=eqPre(u);return`${pre}-${nextNo(fs,pre)}`}

const MANV=new Set(["gate","ball","plug","diaphragm","needle","check","orifice","hand"]);
/* ---------- geometry ---------- */
function ports(u){const T=TYPES[u.type],f=u.flip?-1:1,[x0,y0,x1,y1]=T.box;
 return T.ports.filter(p=>!(u.type==="tank"&&p[0]==="q"&&!u.p.heater)&&!(u.type==="valve"&&(p[0]==="op"||p[0]==="ts")&&MANV.has(u.p.st))&&!(u.type==="tx"&&p[0]==="out"&&u.p.ind)&&!(u.type==="pump"&&p[0]==="op"&&u.p.st==="pd")).map(([n,dx,dy,k,d])=>{
  const ds=[[Math.abs(dx-x0),-1,0],[Math.abs(dx-x1),1,0],[Math.abs(dy-y0),0,-1],[Math.abs(dy-y1),0,1]].sort((a,b)=>a[0]-b[0])[0];
  return{n,x:u.x+dx*f,y:u.y+dy,k,d,nx:ds[1]*f,ny:ds[2]}})}
function portOf(u,n){return ports(u).find(p=>p.n===n)}
function boxOf(u,pad){const[x0,y0,x1,y1]=TYPES[u.type].box,f=u.flip?-1:1,a=u.x+x0*f,b=u.x+x1*f;pad=pad||0;return[Math.min(a,b)-pad,u.y+y0-pad,Math.max(a,b)+pad,u.y+y1+pad]}
function segHits(ax,ay,bx,by,B){const[x0,y0,x1,y1]=B;
 if(ay===by){if(ay<=y0||ay>=y1)return false;return Math.max(ax,bx)>x0&&Math.min(ax,bx)<x1}
 if(ax===bx){if(ax<=x0||ax>=x1)return false;return Math.max(ay,by)>y0&&Math.min(ay,by)<y1}
 return false}
function route(fs,a,b){
 const ua=unitBy(fs,a[0]),ub=unitBy(fs,b[0]);if(!ua||!ub)return[];
 const pa=portOf(ua,a[1]),pb=portOf(ub,b[1]);if(!pa||!pb)return[];
 const S=12,p0={x:pa.x+pa.nx*S,y:pa.y+pa.ny*S},p1={x:pb.x+pb.nx*S,y:pb.y+pb.ny*S};
 const boxes=fs.units.map(u=>boxOf(u,3));
 const ba=boxOf(ua,16),bb=boxOf(ub,16);
 const ys=[(p0.y+p1.y)/2,Math.min(ba[1],bb[1]),Math.max(ba[3],bb[3]),p0.y,p1.y],xs=[(p0.x+p1.x)/2,Math.min(ba[0],bb[0]),Math.max(ba[2],bb[2]),p0.x,p1.x];
 const cands=[];
 for(const y of ys)cands.push([p0,{x:p0.x,y},{x:p1.x,y},p1]);
 for(const x of xs)cands.push([p0,{x,y:p0.y},{x,y:p1.y},p1]);
 let best=null,bs=1e18;
 for(const c of cands){let sc=0,len=0,bends=0;
  for(let i=0;i<c.length-1;i++){const A=c[i],B=c[i+1];if(A.x===B.x&&A.y===B.y)continue;bends++;len+=Math.abs(A.x-B.x)+Math.abs(A.y-B.y);for(const bx of boxes)if(segHits(A.x,A.y,B.x,B.y,bx))sc+=1}
  const v=sc*2000+len+bends*25;if(v<bs){bs=v;best=c}}
 const pts=[{x:pa.x,y:pa.y},...best,{x:pb.x,y:pb.y}];
 const out=[];for(const p of pts){const l=out[out.length-1];if(l&&l.x===p.x&&l.y===p.y)continue;out.push(p)}
 for(let i=out.length-2;i>0;i--){const A=out[i-1],B=out[i],C=out[i+1];if((A.x===B.x&&B.x===C.x)||(A.y===B.y&&B.y===C.y))out.splice(i,1)}
 return out}
function nearestOnPoly(pts,x,y){let best={d:1e18,x:0,y:0,i:0};for(let i=0;i<pts.length-1;i++){const A=pts[i],B=pts[i+1],dx=B.x-A.x,dy=B.y-A.y,L=dx*dx+dy*dy||1;const t=clamp(((x-A.x)*dx+(y-A.y)*dy)/L,0,1),px=A.x+t*dx,py=A.y+t*dy,d=Math.hypot(px-x,py-y);if(d<best.d)best={d,x:px,y:py,i}}return best}

/* ---------- compile ---------- */
function compile(fs){
 const U={},S={};fs.units.forEach(u=>U[u.id]=u);fs.streams.forEach(s=>S[s.id]=s);
 const outS={},inS={};fs.streams.forEach(s=>{outS[s.a[0]+":"+s.a[1]]=s;inS[s.b[0]+":"+s.b[1]]=s});
 const sigIn={},sigOut={};fs.signals.forEach(g=>{sigIn[g.b[0]+":"+g.b[1]]=g;(sigOut[g.a[0]+":"+g.a[1]]||(sigOut[g.a[0]+":"+g.a[1]]=[])).push(g)});
 const segs=[],io={};fs.units.forEach(u=>io[u.id]={ins:[],outs:[]});
 for(const u of fs.units){const T=TYPES[u.type];if(T.inline||T.sig)continue;
  for(const p of T.ports){if(p[3]!=="p"||p[4]!=="out")continue;let s=outS[u.id+":"+p[0]];if(!s)continue;
   const g={a:{u,port:p[0]},items:[],b:null,F:0,G:0,H:0,out:{T:20,c:0,x:0}};let guard=0;
   while(s&&guard++<60){g.items.push({st:s});const t=U[s.b[0]];if(!t)break;
    if(TYPES[t.type].inline){const ip=s.b[1],pr=TYPES[t.type].pair,op=pr?pr[ip]:"out";g.items.push({el:t,side:ip==="sin"?"s":"t"});s=op&&outS[t.id+":"+op];if(!s)break}
    else{g.b={u:t,port:s.b[1]};break}}
   segs.push(g);io[u.id].outs.push(g);if(g.b)io[g.b.u.id].ins.push(g)}}
 const juncs=fs.units.filter(u=>TYPES[u.type].node==="junc");
 // topological order of signal blocks
 const sigU=fs.units.filter(u=>TYPES[u.type].sig),deg={},adj={};sigU.forEach(u=>{deg[u.id]=0;adj[u.id]=[]});
 for(const g of fs.signals){if(deg[g.b[0]]!==undefined&&adj[g.a[0]]){adj[g.a[0]].push(g.b[0]);deg[g.b[0]]++}}
 const q=sigU.filter(u=>!deg[u.id]),order=[];while(q.length){const u=q.shift();order.push(u);for(const v of adj[u.id]){if(--deg[v]===0)q.push(U[v])}}
 const cyclic=order.length<sigU.length;if(cyclic)sigU.forEach(u=>{if(!order.includes(u))order.push(u)});
 return{U,S,outS,inS,sigIn,sigOut,segs,io,juncs,order,cyclic}}

/* ---------- signals ---------- */
function sig(cmp,u,port){const g=cmp.sigIn[u.id+":"+port];if(!g)return undefined;const src=cmp.U[g.a[0]];if(!src||!src.s.out)return undefined;return src.s.out[g.a[1]]}
function srcOf(cmp,u,port){const g=cmp.sigIn[u.id+":"+port];return g?cmp.U[g.a[0]]:null}
function info(cmp,u,depth){depth=(depth||0)+1;if(!u||depth>6)return{lo:0,hi:100,u:"%",l:"X",d:1};
 if(u.type==="tx"){const V=VARS[u.p.v]||VARS.F;return{lo:u.p.lo,hi:u.p.hi,u:V.u,l:KINDS[u.p.k].l,d:V.d}}
 if(u.type==="diff"){const a=info(cmp,srcOf(cmp,u,"a"),depth);return{lo:0,hi:a.hi-a.lo,u:a.u,l:a.l+"D",d:a.d}}
 if(u.type==="ratio")return info(cmp,srcOf(cmp,u,"in"),depth);
 if(u.type==="sum")return info(cmp,srcOf(cmp,u,"a"),depth);
 if(u.type==="gain")return info(cmp,srcOf(cmp,u,"in"),depth);
 return{lo:0,hi:100,u:"%",l:"X",d:1}}
const toPct=(i,v)=>(v-i.lo)/(i.hi-i.lo)*100,fromPct=(i,p)=>i.lo+p/100*(i.hi-i.lo);
function measure(cmp,u){const id=u.p.tg;if(!id)return undefined;const v=u.p.v;
 const s=cmp.S[id];if(s){const z=s.s;return v==="F"?z.F:v==="T"?z.T:v==="P"?z.P-PATM:v==="pH"?pHOf(z.c):v==="x"?z.x*100:undefined}
 const t=cmp.U[id];if(!t)return undefined;const z=t.s;
 if(t.type==="tank"){const L=z.V/vmax(t)*100;return v==="L"?L:v==="T"?z.T:v==="pH"?pHOf(z.c):v==="x"?z.x*100:v==="P"?0.0981*z.V/(t.p.area*1000):undefined}
 if(t.type==="drum"||TYPES[t.type].node==="junc")return v==="P"?z.P-PATM:v==="T"?z.T:v==="pH"?pHOf(z.c):v==="x"?z.x*100:undefined;
 return undefined}
function evalSig(cmp,u,dt){const s=u.s;
 switch(u.type){
 case"tx":{const v=measure(cmp,u);s.v=v;const P=u.p,span=Math.max(1e-6,P.hi-P.lo);
  if(v===undefined||!isFinite(v)){s.bad=true;s.alm=null;s.out={out:undefined};break}s.bad=false;
  {const on=x=>x!==null&&x!==undefined&&x!==""&&!isNaN(x),db=0.01*span,cur=s.alm,sev=a=>a?a.length:0;
   const hi=(lim,c)=>on(lim)&&v>=lim-(c?db:0),lo=(lim,c)=>on(lim)&&v<=lim+(c?db:0);let a=null;
   if(hi(P.hh,cur==="HH"))a="HH";else if(lo(P.ll,cur==="LL"))a="LL";else if(hi(P.h,cur==="H"||cur==="HH"))a="H";else if(lo(P.l,cur==="L"||cur==="LL"))a="L";
   if(a!==cur){if(a&&sev(a)>=sev(cur)){s.pt=s.pend===a?(s.pt||0)+dt:dt;s.pend=a;if(s.pt>=2){s.alm=a;s.pend=null}}else{s.alm=a;s.pend=null}}else s.pend=null}
  const pct=clamp((v-P.lo)/span*100,-2.5,102.5);s.f=s.f===undefined||!isFinite(s.f)?pct:s.f+(pct-s.f)*Math.min(1,dt/0.6);s.out={out:P.sw?(s.alm?100:0):s.f};break} case"pid":{const pv=sig(cmp,u,"pv"),rsp=sig(cmp,u,"sp"),inf=info(cmp,srcOf(cmp,u,"pv"));s.pv=pv;
  let spP;if(u.p.mode==="CAS"&&rsp!==undefined){spP=rsp;u.p.sp=+fromPct(inf,rsp).toFixed(4)}else spP=toPct(inf,u.p.sp);s.spP=spP;
  if(pv===undefined){if(u.p.mode!=="MAN"){u.p.mode="MAN";s.shed=true}s.out={op:u.p.op};break}
  if(u.p.mode==="MAN"&&u.p.trk!==false&&rsp===undefined){u.p.sp=+fromPct(inf,pv).toFixed(inf.d+1);spP=pv;s.spP=pv}
  const rev=u.p.action==="reverse";let e=rev?spP-pv:pv-spP;s.e=e;
  let iman=null;for(const g of(cmp.sigOut[u.id+":op"]||[])){const t=cmp.U[g.b[0]];if(!t)continue;if(t.type==="pid"&&g.b[1]==="sp"&&t.p.mode!=="CAS")iman=t.s.spP;else if(t.s&&t.s.trip)iman=u.p.op}
  s.iman=iman!==null&&u.p.mode!=="MAN";
  if(u.p.mode==="MAN"){s.I=u.p.op-u.p.kc*e}
  else if(s.iman){u.p.op=clamp(iman,0,100);s.I=u.p.op-u.p.kc*e}
  else{if(u.p.ti>0)s.I+=u.p.kc*e*dt/u.p.ti;
   const dpv=s.lpv===undefined?0:(pv-s.lpv)/dt,d=u.p.td>0?u.p.kc*u.p.td*dpv*(rev?-1:1):0;
   let op=s.I+u.p.kc*e+d;if(op>100||op<0){op=clamp(op,0,100);s.I=op-u.p.kc*e-d}u.p.op=op;
   s.sat=(op>=99.9||op<=0.1)?(s.sat||0)+dt:0}
  s.lpv=pv;s.out={op:u.p.op};break}
 case"sum":{const a=sig(cmp,u,"a"),b=sig(cmp,u,"b");s.out={out:(a===undefined?0:u.p.ka*a)+(b===undefined?0:u.p.kb*(b-u.p.b0))};break}
 case"gain":{const a=sig(cmp,u,"in");s.out={out:a===undefined?0:u.p.k*a+u.p.b};break}
 case"ratio":{const a=sig(cmp,u,"in"),r=sig(cmp,u,"r");s.R=r===undefined?u.p.R:u.p.rlo+(u.p.rhi-u.p.rlo)*clamp(r,0,100)/100;s.out={out:a===undefined?0:s.R*a};break}
 case"split":{const a=sig(cmp,u,"in");const v=a===undefined?50:a;s.out={a:clamp((50-v)*2,0,100),b:clamp((v-50)*2,0,100)};break}
 case"diff":{const a=sig(cmp,u,"a"),b=sig(cmp,u,"b");s.out={out:(a||0)-(b||0)};break}
 case"sel":{const a=sig(cmp,u,"a"),b=sig(cmp,u,"b"),v=[a,b].filter(x=>x!==undefined);s.out={out:v.length?(u.p.fn==="LS"?Math.min(...v):Math.max(...v)):0};break}
 case"ll":{const x=sig(cmp,u,"in")||0;if(s.y===undefined){s.y=u.p.k*x;s.lx=x}const dx=(x-s.lx)/dt;s.y+=(u.p.k*(x+u.p.lead*dx)-s.y)*Math.min(1,dt/Math.max(u.p.lag,dt));s.lx=x;s.out={out:s.y};break}
 case"hic":s.out={out:clamp(u.p.op,0,100)};break;
 case"esd":s.out={out:u.p.on?100:0};break;
 case"trip":{const src=srcOf(cmp,u,"in"),v=src&&src.s?src.s.v:undefined;const raw=v!==undefined&&(u.p.dir==="<"?v<=u.p.lim:v>=u.p.lim);s.dt=raw?(s.dt||0)+dt:0;const hit=s.dt>=1;s.hit=hit;
  if(hit)s.tr=true;else if(!u.p.latch)s.tr=false;s.out={out:s.tr&&!u.p.byp?100:0};break}
 }}

/* ---------- process step ---------- */
function PA(g){const u=g.a.u;
 if(u.type==="feed")return u.p.mode==="F"?40:u.p.P+PATM;
 if(u.type==="tank")return PATM+0.0981*u.s.V/(u.p.area*1000)*(g.a.port==="out2"?0.8:1);
 return u.s.P}
function PB(g){const u=g.b.u;if(u.type==="product")return u.p.P+PATM;if(u.type==="tank")return PATM;return u.s.P}
function flowOf(g,Pa,Pb){return Math.min(g.cap,Math.max(0,g.G*(Pa+g.H-Pb)))}
function vchar(e){const x=clamp(e.s.open/100,0,1);return e.p.ch==="eq"?(x<=0.001?0:Math.pow(50,x-1)):x}
function lagT(z,k,tg,tau,pass,dt){if(z[k]===undefined||isNaN(z[k]))z[k]=tg;else if(pass===2)z[k]+=(tg-z[k])*Math.min(1,dt/tau);return pass===2?z[k]:z[k]+(tg-z[k])*Math.min(1,dt/tau)}
function step(fs,cmp,dt){
 for(const u of cmp.order)evalSig(cmp,u,dt);
 for(const u of fs.units){
  const ts=sig(cmp,u,"ts");u.s.trip=ts!==undefined&&ts>50;
  if(u.type==="valve"){const v=sig(cmp,u,"op");let o=clamp(v===undefined?u.p.open:v,0,100);if(u.p.st==="xv")o=o>50?100:0;if(u.p.st==="check"||u.p.st==="orifice")o=100;u.s.open=u.s.trip?(u.p.fail==="FO"?100:0):o}
  else if(u.type==="pump"||u.type==="comp"){const v=sig(cmp,u,"op");u.s.spd=clamp(v===undefined?(u.p.spd??100):v,0,100)}
  else if(u.type==="heater"||u.type==="cooler"||u.type==="furnace"){const v=sig(cmp,u,"q");u.s.q=u.s.trip?0:clamp(v===undefined?u.p.q:v,0,100)}
  else if(u.type==="tank"){const v=u.p.heater?sig(cmp,u,"q"):undefined;u.s.q=u.p.heater?clamp(v===undefined?u.p.q:v,0,100):0}}
 const{segs,juncs,io}=cmp;
 for(const g of segs){let inv=0,H=0,zero=!g.b;g.cap=Infinity;
  for(const it of g.items){if(it.st){inv+=1/GPIPE;continue}const e=it.el;
   if(e.type==="valve"){const G=e.p.Gmax*vchar(e);if(G<=1e-6)zero=true;else inv+=1/G}
   else if(e.type==="psv"){const st=e.p.st||"psv",sp=Math.max(0.2,e.p.set);let o;if(st==="prv"){const Pd=(g.b?PB(g):PATM)-PATM;o=clamp((sp-Pd)/(0.1*sp),0,1)}else{const Pu=PA(g)-PATM;if(st==="bpr")o=clamp((Pu-sp)/(0.03*sp),0,1);else if(st==="rd"){if(Pu>=sp)e.s.burst=true;o=e.s.burst?1:0}else{if(Pu>=sp)e.s.lift=true;else if(Pu<0.93*sp)e.s.lift=false;o=e.s.lift?1:0}}e.s.open=o*100;const G=e.p.Gmax*o;if(G<=1e-6)zero=true;else inv+=1/G}
   else if(e.type==="pump"||e.type==="comp"){const up=g.a.u;e.s.dry=e.p.on&&!e.s.trip&&up.type==="tank"&&up.s.V<=0.5;const sf=(e.s.spd??100)/100;if(!e.p.on||e.s.trip||sf<=0.01)zero=true;else if(e.p.st==="pd"){H+=60;inv+=1/GPUMP;g.cap=Math.min(g.cap??Infinity,e.p.Fpd*sf)}else{H+=e.p.head*sf*sf;inv+=e.p.head*sf/Math.max(0.1,e.p.Fr||20)}}
   else if(e.type==="filter"){const z=e.s;if(z.k===undefined)z.k=1;z.k=Math.max(0.05,z.k-e.p.foul*2e-5*(z.F||0)*dt);inv+=1/(e.p.G*z.k)}
   else inv+=1/GPIPE}
  const a=g.a.u;if(a.type==="tank"&&a.s.V<=0.5)zero=true;
  g.G=zero?0:1/inv;g.H=H;g.cap=Math.min(g.cap??Infinity,a.type==="feed"&&a.p.mode==="F"?Math.max(0,a.p.F):Infinity)}
 for(let sw=0;sw<10;sw++){let mv=0;for(const j of juncs){const I=io[j.id].ins,O=io[j.id].outs;if(!I.length&&!O.length)continue;
  const net=P=>{let n=0;for(const g of I)n+=flowOf(g,PA(g),P);for(const g of O)n-=g.b?flowOf(g,P,PB(g)):0;return n};const P0=j.s.P;
  let lo=Math.max(0.01,P0-0.5),hi=P0+0.5;if(!(net(lo)>0&&net(hi)<0)){lo=0.01;hi=45;if(net(lo)<=0){j.s.P=lo;mv=Math.max(mv,Math.abs(lo-P0));continue}if(net(hi)>=0){j.s.P=hi;mv=Math.max(mv,Math.abs(hi-P0));continue}}
  for(let k=0;k<40&&hi-lo>1e-6;k++){const m=(lo+hi)/2;if(net(m)>0)lo=m;else hi=m}j.s.P=(lo+hi)/2;mv=Math.max(mv,Math.abs(j.s.P-P0))}if(mv<1e-5)break}
 for(const g of segs)g.F=g.b?flowOf(g,PA(g),PB(g)):0;
 const propsOf=u=>u.type==="feed"?{T:u.p.T,c:cOf(u.p.pH),x:u.p.x,cp:u.p.cp||4.18}:{T:u.s.T,c:u.s.c,x:u.s.x,cp:4.18};
 for(let pass=0;pass<3;pass++){
  for(const g of segs){const pr={...propsOf(g.a.u)};let P=PA(g);
   for(const it of g.items){
    if(it.st){const z=it.st.s;z.F=g.F;z.T=pr.T;z.c=pr.c;z.x=pr.x;z.P=P;P-=g.F/GPIPE}
    else{const e=it.el;e.s.F=g.F;
     if(e.type==="valve"||e.type==="psv"){const G=e.p.Gmax*(e.type==="valve"?vchar(e):e.s.open/100);const d=G>0?g.F/G:0;e.s.dP=d;P-=d}
     else if(e.type==="pump"||e.type==="comp"){const sf=(e.s.spd??100)/100;if(e.p.on&&!e.s.trip){if(e.p.st==="pd")P=Math.max(P,P+0);else P+=e.p.head*sf*sf*(1-g.F/Math.max(0.1,(e.p.Fr||20)*sf))}}
     else if(e.type==="filter"){const d=g.F/(e.p.G*(e.s.k||1));e.s.dP=d;P-=d}
     else if(e.type==="heater"){const Q=e.p.Qmax*e.s.q/100;e.s.Q=Q;if(g.F>0.02)pr.T=Math.min(400,pr.T+Q/(pr.cp*g.F))}
     else if(e.type==="furnace"){const Q=e.p.Qmax*e.s.q/100;e.s.Q=Q;const tg=g.F>0.02?Math.min(600,pr.T+Q/(pr.cp*g.F)):pr.T;pr.T=lagT(e.s,"L",tg,40,pass,dt)}
     else if(e.type==="hx"){const z=e.s,sd=it.side;z[sd+"F"]=g.F;z[sd+"T"]=pr.T;const Ct=4.18*(z.tF||0),Cs=4.18*(z.sF||0),Tt=z.tT===undefined?pr.T:z.tT,Ts=z.sT===undefined?pr.T:z.sT,Cm=Math.min(Ct,Cs);
      const CM=Math.max(Ct,Cs),Cr=CM>0?Cm/CM:0,NTU=Cm>0.01?(e.p.UA||12)/Cm:0,ex=Math.exp(-NTU*(1-Cr)),eps=Cm>0.01?(Math.abs(1-Cr)<1e-3?NTU/(1+NTU):(1-ex)/(1-Cr*ex)):0;const Q=Cm>0.01?eps*Cm*(Tt-Ts):0;z.Q=Q;let tg=pr.T;if(sd==="t"){if(Ct>0.01)tg=Tt-Q/Ct}else{if(Cs>0.01)tg=Ts+Q/Cs}pr.T=lagT(z,sd+"L",tg,15,pass,dt);z[sd+"O"]=pr.T}
     else if(e.type==="cooler"){pr.T-=(pr.T-e.p.Tcw)*e.p.eff*e.s.q/100}}}
   g.out=pr}
  for(const j of juncs){let F=0,T=0,c=0,x=0;for(const g of io[j.id].ins){F+=g.F;T+=g.F*g.out.T;c+=g.F*g.out.c;x+=g.F*g.out.x}if(F>1e-6){j.s.T=T/F;j.s.c=c/F;j.s.x=x/F}}}
 for(const u of fs.units){
  if(u.type!=="tank"&&u.type!=="drum")continue;const s=u.s;let Fin=0,Fout=0,aT=0,ac=0,ax=0;
  for(const g of io[u.id].ins){Fin+=g.F;aT+=g.F*g.out.T;ac+=g.F*g.out.c;ax+=g.F*g.out.x}
  for(const g of io[u.id].outs)Fout+=g.F;
  s.Fin=Fin;s.Fout=Fout;
  const V=u.type==="tank"?Math.max(s.V,20):Math.max(u.p.C*s.P,5);
  s.T+=(aT-Fin*s.T)/V*dt;s.c+=(ac-Fin*s.c)/V*dt;s.x+=(ax-Fin*s.x)/V*dt;
  if(u.type==="tank"){
   if(u.p.heater)s.T+=u.p.Qmax*s.q/100/(4.18*V)*dt;s.boil=s.T>100;if(s.boil){s.V=Math.max(0,s.V-(s.T-100)*4.18*V/2257);s.T=100}
   s.V+=(Fin-Fout)*dt;const Vm=vmax(u);s.over=s.V>=Vm;if(s.V>Vm){s.spill=(s.spill||0)+(s.V-Vm);s.V=Vm}if(s.V<0)s.V=0;s.empty=s.V<=0.5}
  else{if(s.rup){s.P=PATM}else{s.P=clamp(s.P+(Fin-Fout)/u.p.C*dt,0.05,200);if(u.p.mawp>0&&s.P-PATM>1.5*u.p.mawp)s.rup=true}}}
 for(const u of fs.units){const s=u.s;if(u.type==="pid"&&!isFinite(s.I))s.I=u.p.op;if(u.type==="tank"&&!isFinite(s.V))s.V=0;if((u.type==="tank"||u.type==="drum")&&!isFinite(s.T))s.T=20;if(u.type==="drum"&&!isFinite(s.P))s.P=PATM}
 fs.t+=dt}
function run(fs,cmp,secs,dt){dt=dt||0.1;const n=Math.round(secs/dt);for(let i=0;i<n;i++)step(fs,cmp,dt)}

/* ---------- smart helpers ---------- */
function niceCeil(v){if(v<=0)return 1;const e=Math.pow(10,Math.floor(Math.log10(v))),m=v/e;return(m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*e}
function autoRange(cmp,u){if(u.s)u.s.f=undefined;const v=measure(cmp,u);const k=u.p.v;
 if(k==="L"&&u.p.hh==null&&u.p.h==null&&u.p.l==null&&u.p.ll==null)Object.assign(u.p,{h:80,l:20});
 if(k==="L"||k==="x"){u.p.lo=0;u.p.hi=100;return}if(k==="pH"){u.p.lo=0;u.p.hi=14;return}
 u.p.lo=0;const base=k==="T"?100:k==="P"?5:10;u.p.hi=niceCeil(Math.max(base,(v||0)*2))}
function targetsFor(fs,kind,v){const out=[];const tanks=t=>t.type==="tank",drums=t=>t.type==="drum",juncs=t=>TYPES[t.type].node==="junc";
 const addU=f=>fs.units.filter(f).forEach(u=>out.push({kind:"unit",u}));
 const addS=()=>fs.streams.forEach(s=>out.push({kind:"stream",s}));
 if(kind==="FT")addS();
 else if(kind==="LT")addU(tanks);
 else if(kind==="PT"){addU(drums);addU(tanks);addU(juncs);addS()}
 else if(kind==="TT"){addU(tanks);addU(drums);addS()}
 else if(kind==="AT"){addU(tanks);addS()}
 return out}
function defaultVar(kind,target){if(kind==="AT")return"pH";return KINDS[kind].v[0]}
function attachNearest(fs,tx,x,y,maxD){const c=targetsFor(fs,tx.p.k);let best=null,bd=maxD||1e9;
 for(const t of c){let d;if(t.kind==="unit"){const b=boxOf(t.u);const cx=clamp(x,b[0],b[2]),cy=clamp(y,b[1],b[3]);d=Math.hypot(cx-x,cy-y)}
  else{const pts=route(fs,t.s.a,t.s.b);if(pts.length<2)continue;d=nearestOnPoly(pts,x,y).d}
  if(t.kind==="unit"&&tx.p.k==="PT")d-=8;if(d<bd){bd=d;best=t}}
 if(!best)return false;tx.p.tg=best.kind==="unit"?best.u.id:best.s.id;
 if(!KINDS[tx.p.k].v.includes(tx.p.v))tx.p.v=defaultVar(tx.p.k);return true}
function letterOf(cmp,pidU){return info(cmp,srcOf(cmp,pidU,"pv")).l}
/* auto-tune: open-loop bump on a copy, SIMC rules, then a closed-loop check on a copy */
function bumpTest(fs,pidId){
 const f2=structuredClone(fs);const c2=compile(f2);const p=unitBy(f2,pidId);if(!p)return{err:"no controller"};
 if(!srcOf(c2,p,"pv"))return{err:"No PV"};
 const g=f2.signals.find(x=>x.a[0]===p.id&&x.a[1]==="op");if(!g)return{err:"No OP"};
 p.p.mode="MAN";run(f2,c2,20);const op0=p.p.op;const d=op0<70?15:-15;
 const f3=structuredClone(f2),c3=compile(f3),p3=unitBy(f3,pidId);p.p.op=op0+d;
 const tr=[];for(let i=0;i<1600;i++){run(f2,c2,0.5);run(f3,c3,0.5);tr.push(p.s.pv-p3.s.pv);if(i>40&&(p.s.pv<1||p.s.pv>99||p3.s.pv<1||p3.s.pv>99))break}
 const N=tr.length,w=Math.max(10,Math.floor(N/6)),dpv=tr[N-1];
 if(Math.abs(dpv)<0.05&&Math.abs(tr[Math.min(200,N-1)])<0.05)return{err:"OP has no effect on PV"};
 const late=(tr[N-1]-tr[Math.max(0,N-1-w)])*200/w;const integ=Math.abs(late)>0.25*Math.abs(dpv)&&Math.abs(dpv)>1;
 const first=th=>{const i=tr.findIndex(v=>Math.abs(v)>=th);return i<0?N-1:i};
 let res;
 if(integ){const th=Math.max(0.5,(first(0.2)+1)*0.5),r=Math.abs(late/100/d),tc=Math.max(3*th,15);
  res={integ:true,K:late/100/d,kc:clamp(1/(r*(tc+th)),0.05,20),ti:clamp(4*(tc+th),5,1500),tau:0,th,tc}}
 else{const th=Math.max(0.5,(first(Math.max(0.1,0.05*Math.abs(dpv)))+1)*0.5),K=dpv/d,tau=Math.max(0.5,(first(0.632*Math.abs(dpv))+1)*0.5-th),tc=Math.max(2*th,tau/6,2);
  res={integ:false,K,kc:clamp(tau/(Math.abs(K)*(tc+th)),0.05,20),ti:clamp(Math.min(tau,4*(tc+th)),0.5,1500),tau,th,tc}}
 const sign=integ?Math.sign(late*d):Math.sign(dpv*d);res.action=sign>0?"reverse":"direct";
 for(let k=0;k<4;k++){const v=checkTune(fs,pidId,res);res.os=v.os;res.settle=v.settle;if(v.os<=0.15)break;res.kc=+(res.kc*0.6).toFixed(3);res.ti=+(res.ti*1.2).toFixed(1)}
 return res}
/* closed-loop SP step on a copy: returns overshoot fraction and settle time */
function checkTune(fs,pidId,r){const f=structuredClone(fs),c=compile(f),p=unitBy(f,pidId);
 p.p.mode="MAN";run(f,c,1);Object.assign(p.p,{action:r.action,kc:r.kc,ti:r.ti,td:0,mode:"AUTO"});run(f,c,30);
 const inf=info(c,srcOf(c,p,"pv")),span=inf.hi-inf.lo,sp0=p.s.spP===undefined?50:p.s.spP,stp=sp0>70?-5:5;
 p.p.sp=+(fromPct(inf,sp0+stp)).toFixed(6);const T=clamp(8*((r.tc||10)+r.th),120,1500);let mx=0,last=0;
 for(let t=0;t<T;t+=0.5){run(f,c,0.5);const e=(p.s.pv-sp0)/stp;if(e-1>mx)mx=e-1;if(Math.abs(e-1)>0.05)last=t}
 return{os:Math.max(0,mx),settle:last,span}}
/* active process alarms and safety events */
function alarms(fs){const a=[];
 for(const u of fs.units){const s=u.s||{};
  if(u.type==="tx"&&s.alm)a.push({id:u.id,sev:s.alm.length>1?2:1,m:`${u.tag} ${s.alm}`});
  if(u.type==="trip"&&s.tr)a.push({id:u.id,sev:2,m:`${u.tag} ${u.p.byp?"BYPASSED":"TRIP"}`});
  else if(u.type==="trip"&&u.p.byp)a.push({id:u.id,sev:1,m:`${u.tag} BYPASSED`});
  if(u.type==="tank"&&s.over)a.push({id:u.id,sev:2,m:`${u.tag} OVERFLOW`});
  if(u.type==="tank"&&s.boil)a.push({id:u.id,sev:1,m:`${u.tag} BOILING`});
  if(u.type==="drum"&&s.rup)a.push({id:u.id,sev:3,m:`${u.tag} RUPTURED`});
  if(u.type==="tx"&&s.bad&&u.p.tg)a.push({id:u.id,sev:1,m:`${u.tag} BAD PV`});
  if(u.type==="psv"&&s.burst)a.push({id:u.id,sev:2,m:`${u.tag} BURST`});
  if(u.type==="psv"&&s.open>1&&!s.burst)a.push({id:u.id,sev:2,m:`${u.tag} ${u.p.st==="prv"||u.p.st==="bpr"?"OPEN":"LIFTING"}`});
  if((u.type==="pump"||u.type==="comp")&&s.dry)a.push({id:u.id,sev:1,m:`${u.tag} DRY RUN`})}
 return a.sort((x,y)=>y.sev-x.sev)}function settle(fs,secs){const c=compile(fs);run(fs,c,secs||600,0.1);fs.t=0}

/* ---------- validation ---------- */
function validate(fs,cmp){const is=[];const conn=new Set();fs.streams.forEach(s=>{conn.add(s.a[0]+":"+s.a[1]);conn.add(s.b[0]+":"+s.b[1])});
 const sconn=new Set();fs.signals.forEach(g=>{sconn.add(g.a[0]+":"+g.a[1]);sconn.add(g.b[0]+":"+g.b[1])});
 for(const u of fs.units){const T=TYPES[u.type],has=p=>conn.has(u.id+":"+p),hs=p=>sconn.has(u.id+":"+p);
  const E=(l,m)=>is.push({l,id:u.id,m:`${u.tag} · ${m}`});
  if(u.type==="feed"&&!has("out"))E("err","not connected");
  if(u.type==="product"&&!has("in"))E("err","not connected");
  if(u.type==="hx"){const t=has("in")+has("out"),s=has("sin")+has("sout");if(t===1||s===1||(!t&&!s))E("err","side open")}
  else if(T.inline){if(!has("in")||!has("out"))E("err","in/out open")}
  if(u.type==="tank"||u.type==="drum"){const i=T.ports.some(p=>p[4]==="in"&&p[3]==="p"&&has(p[0])),o=T.ports.some(p=>p[4]==="out"&&p[3]==="p"&&has(p[0]));
   if(!i)E("warn","no inlet");if(!o)E("warn","no outlet");}
  if(TYPES[u.type].node==="junc"){const ni=T.ports.filter(p=>p[4]==="in"&&has(p[0])).length,no=T.ports.filter(p=>p[4]==="out"&&has(p[0])).length;if(!ni||!no)E("err","in/out open")}
  if(u.type==="tx"){if(!u.p.tg||(!cmp.U[u.p.tg]&&!cmp.S[u.p.tg]))E("err","not attached");else if(u.s.v===undefined)E("warn","no reading")}
  if(u.type==="pid"){if(!hs("pv"))E("err","no PV");if(!hs("op"))E("err","no OP");
   if(u.p.mode==="CAS"&&!hs("sp"))E("warn","CAS without remote SP");
   if((u.s.sat||0)>30)E("warn",`OP stuck ${u.p.op>50?"100":"0"} %`)}
  if(["sum","gain","ratio","split","diff"].includes(u.type)){const ins=T.ports.filter(p=>p[4]==="in"&&p[0]!=="r"&&p[0]!=="b");if(ins.some(p=>!hs(p[0])))E("err","input open");if(!T.ports.some(p=>p[4]==="out"&&hs(p[0])))E("warn","output unused")}
  if(u.type==="trip"){if(!hs("in"))E("err","no sensor");if(!hs("out"))E("err","no target")}
  if(u.type==="valve"&&!hs("op")&&u.p.open<=0)E("info","closed")}
 if(cmp.cyclic)is.push({l:"err",m:"Signal loop"});
 return is}
