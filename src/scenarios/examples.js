/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The 13 original example flowsheets (v1), each with its disturbance buttons. Unchanged from v1. */
import { newSheet, addUnit, addStream, addSignal, byTag } from "../engine.js";
const set=(fs,tag,k,v)=>{byTag(fs,tag).p[k]=v}; // throws when the tag is gone: the app says so
const mode=(fs,tag,m)=>{byTag(fs,tag).p.mode=m};
const att=(tx,target,v)=>{tx.p.tg=target.id;if(v)tx.p.v=v};
export const SCN=[
{id:"level",kind:"BASICS",title:"Tank level control",
 build(){const f=newSheet("Tank level control");
  const fd=addUnit(f,"feed",80,120,{mode:"F",F:5},"Inlet");const tk=addUnit(f,"tank",300,210,{area:1,height:2,L0:50},"TK-101");
  const v=addUnit(f,"valve",440,330,{Gmax:100,open:51},"LV-101");const pr=addUnit(f,"product",600,330,{},"Outlet");
  const s1=addStream(f,fd,"out",tk,"in1");addStream(f,tk,"out1",v,"in");addStream(f,v,"out",pr,"in");
  const lt=addUnit(f,"tx",420,170,{k:"LT",v:"L",lo:0,hi:100,hh:90,h:80,l:20,ll:10},"LT-101");att(lt,tk);
  const c=addUnit(f,"pid",440,250,{sp:50,kc:6,ti:140,action:"direct",op:51},"LIC-101");
  addSignal(f,lt,"out",c,"pv");addSignal(f,c,"op",v,"op");return f},
 lesson:{exps:[{l:"Inlet 7.5 L/s",f:fs=>set(fs,"Inlet","F",7.5)},{l:"Inlet 2.5 L/s",f:fs=>set(fs,"Inlet","F",2.5)},{l:"SP 70%",f:fs=>set(fs,"LIC-101","sp",70)},{l:"MAN",f:fs=>mode(fs,"LIC-101","MAN")},{l:"Ti ÷10",f:fs=>set(fs,"LIC-101","ti",14)}]}},
{id:"fb",kind:"FEEDBACK",title:"Heated vessel temperature",
 build(){const f=newSheet("Feedback: heated vessel");
  const fd=addUnit(f,"feed",90,110,{mode:"F",F:5,T:20},"Cold water");const tk=addUnit(f,"tank",330,220,{area:0.5,height:3,L0:60,T0:70,heater:true,Qmax:3000},"TK-100");
  const v=addUnit(f,"valve",460,340,{Gmax:50,open:60},"HV-101");const pr=addUnit(f,"product",620,340,{},"Hot water");
  addStream(f,fd,"out",tk,"in1");addStream(f,tk,"out1",v,"in");addStream(f,v,"out",pr,"in");
  const tt=addUnit(f,"tx",190,200,{k:"TT",v:"T",lo:0,hi:200},"TT-100");att(tt,tk);
  const c=addUnit(f,"pid",190,300,{sp:70,kc:5,ti:150,action:"reverse",op:35},"TIC-100");
  addSignal(f,tt,"out",c,"pv");addSignal(f,c,"op",tk,"q");return f},
 lesson:{exps:[{l:"Feed 5 °C",f:fs=>set(fs,"Cold water","T",5)},{l:"Feed 7 L/s",f:fs=>set(fs,"Cold water","F",7)},{l:"SP 80 °C",f:fs=>set(fs,"TIC-100","sp",80)},{l:"SP 60 °C",f:fs=>set(fs,"TIC-100","sp",60)},{l:"MAN",f:fs=>mode(fs,"TIC-100","MAN")}]}},
{id:"ff",kind:"FEEDFORWARD",title:"Gas vessel · feedforward only",
 build(){const f=newSheet("Feedforward: gas vessel");
  const fd=addUnit(f,"feed",80,175,{mode:"F",F:10},"Compressor");const d=addUnit(f,"drum",330,200,{C:50,P0:4.14},"V-200");
  const v=addUnit(f,"valve",480,175,{Gmax:4.83,open:50},"PV-200");const pr=addUnit(f,"product",640,175,{P:0},"Users header");
  const s=addStream(f,fd,"out",d,"in1");addStream(f,d,"out1",v,"in");addStream(f,v,"out",pr,"in");
  const ft=addUnit(f,"tx",190,100,{k:"FT",v:"F",lo:0,hi:20},"FT-200");att(ft,s);
  const k=addUnit(f,"gain",480,95,{k:1,b:0},"FY-200");addSignal(f,ft,"out",k,"in");addSignal(f,k,"out",v,"op");
  const pt=addUnit(f,"tx",330,310,{k:"PT",v:"P",lo:0,hi:10},"PI-200");att(pt,d);return f},
 lesson:{exps:[{l:"Gas 14 L/s",f:fs=>set(fs,"Compressor","F",14)},{l:"Gas 7 L/s",f:fs=>set(fs,"Compressor","F",7)},{l:"Header +1 bar",f:fs=>set(fs,"Users header","P",1)},{l:"FF gain 0.8",f:fs=>set(fs,"FY-200","k",0.8)}]}},
{id:"fffb",kind:"FEEDFORWARD + FEEDBACK",title:"Gas vessel pressure",
 build(){const f=newSheet("Feedforward + feedback: gas vessel");
  const fd=addUnit(f,"feed",80,175,{mode:"F",F:10},"Compressor");const d=addUnit(f,"drum",330,200,{C:50,P0:4.14},"V-300");
  const v=addUnit(f,"valve",500,175,{Gmax:4.83,open:50},"PV-300");const pr=addUnit(f,"product",660,175,{P:0},"Users header");
  const s=addStream(f,fd,"out",d,"in1");addStream(f,d,"out1",v,"in");addStream(f,v,"out",pr,"in");
  const ft=addUnit(f,"tx",190,100,{k:"FT",v:"F",lo:0,hi:20},"FT-300");att(ft,s);
  const pt=addUnit(f,"tx",330,310,{k:"PT",v:"P",lo:0,hi:10},"PT-300");att(pt,d);
  const c=addUnit(f,"pid",440,310,{sp:4.14,kc:1.5,ti:15,action:"direct",op:50},"PIC-300");
  const sm=addUnit(f,"sum",500,95,{ka:1,kb:1,b0:50},"FY-300");
  addSignal(f,pt,"out",c,"pv");addSignal(f,c,"op",sm,"a");addSignal(f,ft,"out",sm,"b");addSignal(f,sm,"out",v,"op");return f},
 lesson:{exps:[{l:"Gas 14 L/s",f:fs=>set(fs,"Compressor","F",14)},{l:"Header +1 bar",f:fs=>set(fs,"Users header","P",1)},{l:"FF off",f:fs=>set(fs,"FY-300","kb",0)},{l:"FF on",f:fs=>set(fs,"FY-300","kb",1)},{l:"FB off",f:fs=>mode(fs,"PIC-300","MAN")}]}},
{id:"ratio",kind:"RATIO",title:"Blending two streams",
 build(){const f=newSheet("Ratio control: blending");
  const a=addUnit(f,"feed",80,110,{mode:"F",F:6,x:0},"Base A");const b=addUnit(f,"feed",80,310,{mode:"P",P:4,x:1},"Additive B");
  const mx=addUnit(f,"mixer",440,210,{},"MX-401");const v=addUnit(f,"valve",270,310,{Gmax:1,open:37.5},"FV-402");const pr=addUnit(f,"product",640,210,{},"Blend");
  const sa=addStream(f,a,"out",mx,"in1");const sb=addStream(f,b,"out",v,"in");addStream(f,v,"out",mx,"in2");const sp=addStream(f,mx,"out",pr,"in");
  const fa=addUnit(f,"tx",230,50,{k:"FT",v:"F",lo:0,hi:10},"FT-401");att(fa,sa);
  const fb=addUnit(f,"tx",170,240,{k:"FT",v:"F",lo:0,hi:10},"FT-402");att(fb,sb);
  const r=addUnit(f,"ratio",350,110,{R:0.25},"FFY-401");
  const c=addUnit(f,"pid",270,240,{sp:1.5,kc:0.3,ti:2,action:"reverse",mode:"CAS",op:37.5},"FIC-402");
  const at=addUnit(f,"tx",560,140,{k:"AT",v:"x",lo:0,hi:100},"AI-403");att(at,sp);
  addSignal(f,fa,"out",r,"in");addSignal(f,r,"out",c,"sp");addSignal(f,fb,"out",c,"pv");addSignal(f,c,"op",v,"op");return f},
 lesson:{exps:[{l:"A 9 L/s",f:fs=>set(fs,"Base A","F",9)},{l:"A 3 L/s",f:fs=>set(fs,"Base A","F",3)},{l:"Ratio 0.4",f:fs=>set(fs,"FFY-401","R",0.4)},{l:"B supply 2 barg",f:fs=>set(fs,"Additive B","P",2)}]}},
{id:"ratioauto",kind:"RATIO · AUTO-ADJUSTED",title:"Blending to a spec",
 build(){const f=SCN.find(s=>s.id==="ratio").build();f.name="Ratio auto-adjusted: blending to spec";
  const at=byTag(f,"AI-403");at.tag="AT-403";const r=byTag(f,"FFY-401");
  const c=addUnit(f,"pid",440,50,{sp:20,kc:6,ti:12,action:"reverse",op:25},"AIC-403");c.flip=true;
  addSignal(f,at,"out",c,"pv");addSignal(f,c,"op",r,"r");r.p.rlo=0;r.p.rhi=1;return f},
 lesson:{exps:[{l:"B weaker",f:fs=>set(fs,"Additive B","x",0.7)},{l:"Spec 25%",f:fs=>set(fs,"AIC-403","sp",25)},{l:"A 9 L/s",f:fs=>set(fs,"Base A","F",9)}]}},
{id:"cascade",kind:"CASCADE",title:"pH adjustment with NaOH",
 build(){const f=newSheet("Cascade: pH adjustment");
  const w=addUnit(f,"feed",80,150,{mode:"F",F:8,pH:4.5},"Acid waste");const n=addUnit(f,"feed",80,340,{mode:"P",P:3,pH:13},"NaOH");
  const tk=addUnit(f,"tank",380,230,{area:1,height:2,L0:60,pH0:6.5},"TK-500");const v=addUnit(f,"valve",250,340,{Gmax:1,open:35},"FV-502");
  const ho=addUnit(f,"valve",500,350,{Gmax:150,open:60},"HV-503");const pr=addUnit(f,"product",660,350,{},"Treated water");
  addStream(f,w,"out",tk,"in3");const sn=addStream(f,n,"out",v,"in");addStream(f,v,"out",tk,"in1");addStream(f,tk,"out1",ho,"in");addStream(f,ho,"out",pr,"in");
  const at=addUnit(f,"tx",500,200,{k:"AT",v:"pH",lo:0,hi:14},"AT-501");att(at,tk);
  const p=addUnit(f,"pid",500,100,{sp:6.5,kc:6,ti:125,action:"reverse",op:35},"AIC-501");p.flip=true;
  const ft=addUnit(f,"tx",150,270,{k:"FT",v:"F",lo:0,hi:3},"FT-502");att(ft,sn);
  const s=addUnit(f,"pid",250,260,{sp:1.05,kc:0.3,ti:2,action:"reverse",mode:"CAS",op:35},"FIC-502");
  addSignal(f,at,"out",p,"pv");addSignal(f,p,"op",s,"sp");addSignal(f,ft,"out",s,"pv");addSignal(f,s,"op",v,"op");return f},
 lesson:{exps:[{l:"NaOH 1.5 barg",f:fs=>set(fs,"NaOH","P",1.5)},{l:"Waste 12 L/s",f:fs=>set(fs,"Acid waste","F",12)},{l:"Waste pH 3.5",f:fs=>set(fs,"Acid waste","pH",3.5)},{l:"Break cascade",f:fs=>mode(fs,"FIC-502","AUTO")}]}},
{id:"split",kind:"SPLIT RANGE",title:"pH 6 with acid and base",
 build(){const f=newSheet("Split range: pH with acid and base");
  const pf=addUnit(f,"feed",80,220,{mode:"F",F:6,pH:7},"Process liquid");const h=addUnit(f,"feed",80,80,{mode:"P",P:3,pH:1},"HCl");const n=addUnit(f,"feed",80,140,{mode:"P",P:3,pH:13},"NaOH");
  const tk=addUnit(f,"tank",420,260,{area:1,height:2,L0:50,pH0:6},"TK-100");
  const ca=addUnit(f,"valve",250,80,{Gmax:1,open:0},"CV-101");const cb=addUnit(f,"valve",250,140,{Gmax:1,open:0},"CV-102");
  const ho=addUnit(f,"valve",540,370,{Gmax:150,open:60},"HV-103");const pr=addUnit(f,"product",700,370,{},"To drain");
  addStream(f,pf,"out",tk,"in3");addStream(f,h,"out",ca,"in");addStream(f,ca,"out",tk,"in2");addStream(f,n,"out",cb,"in");addStream(f,cb,"out",tk,"in1");addStream(f,tk,"out1",ho,"in");addStream(f,ho,"out",pr,"in");
  const at=addUnit(f,"tx",560,210,{k:"AT",v:"pH",lo:0,hi:14},"AT-100");att(at,tk);
  const c=addUnit(f,"pid",560,80,{sp:6,kc:3,ti:105,action:"reverse",op:44.5},"AIC-100");c.flip=true;
  const sp=addUnit(f,"split",370,20,{},"PY-100");sp.flip=true;
  addSignal(f,at,"out",c,"pv");addSignal(f,c,"op",sp,"in");addSignal(f,sp,"a",ca,"op");addSignal(f,sp,"b",cb,"op");return f},
 lesson:{exps:[{l:"Feed pH 9",f:fs=>set(fs,"Process liquid","pH",9)},{l:"Feed pH 4",f:fs=>set(fs,"Process liquid","pH",4)},{l:"SP 8",f:fs=>set(fs,"AIC-100","sp",8)}]}},
{id:"diff",kind:"DIFFERENTIAL",title:"Pressure held above a header",
 build(){const f=newSheet("Differential pressure control");
  const fd=addUnit(f,"feed",80,175,{mode:"P",P:7},"Gas supply");const v=addUnit(f,"valve",200,175,{Gmax:2,open:25},"PV-800");
  const d=addUnit(f,"drum",360,200,{C:50,P0:2},"D-800");const h=addUnit(f,"valve",510,175,{Gmax:5,open:50},"HV-801");const pr=addUnit(f,"product",680,175,{P:1},"Header");
  addStream(f,fd,"out",v,"in");addStream(f,v,"out",d,"in1");addStream(f,d,"out1",h,"in");const sh=addStream(f,h,"out",pr,"in");
  const p1=addUnit(f,"tx",520,300,{k:"PT",v:"P",lo:0,hi:10},"PT-801");p1.flip=true;att(p1,d);
  const p2=addUnit(f,"tx",610,100,{k:"PT",v:"P",lo:0,hi:10},"PT-802");p2.flip=true;att(p2,sh);
  const df=addUnit(f,"diff",420,330,{},"PDY-800");df.flip=true;
  const c=addUnit(f,"pid",200,330,{sp:1,kc:8,ti:15,action:"reverse",op:25},"PDIC-800");c.flip=true;
  addSignal(f,p1,"out",df,"a");addSignal(f,p2,"out",df,"b");addSignal(f,df,"out",c,"pv");addSignal(f,c,"op",v,"op");return f},
 lesson:{exps:[{l:"Header 2 barg",f:fs=>set(fs,"Header","P",2)},{l:"Header 0 barg",f:fs=>set(fs,"Header","P",0)},{l:"ΔP SP 2 bar",f:fs=>set(fs,"PDIC-800","sp",2)}]}},
{id:"hx",kind:"HEAT EXCHANGER",title:"Exchanger outlet temperature",
 build(){const f=newSheet("Heat exchanger");
  const fd=addUnit(f,"feed",90,220,{mode:"F",F:4,T:20},"Process");const e=addUnit(f,"hx",330,220,{UA:12},"E-101");const pr=addUnit(f,"product",590,220,{},"To user");
  const ho=addUnit(f,"feed",90,90,{mode:"P",P:2,T:180},"Hot oil");const v=addUnit(f,"valve",240,90,{Gmax:4,open:45},"TV-101");const rt=addUnit(f,"product",480,340,{},"Oil return");
  addStream(f,fd,"out",e,"in");const so=addStream(f,e,"out",pr,"in");addStream(f,ho,"out",v,"in");addStream(f,v,"out",e,"sin");addStream(f,e,"sout",rt,"in");
  const tt=addUnit(f,"tx",470,140,{k:"TT",v:"T",lo:0,hi:150},"TT-101");att(tt,so);
  const c=addUnit(f,"pid",360,90,{sp:70,kc:5,ti:15,action:"reverse",op:45},"TIC-101");c.flip=true;
  addSignal(f,tt,"out",c,"pv");addSignal(f,c,"op",v,"op");return f},
 lesson:{exps:[{l:"Process 6 L/s",f:fs=>set(fs,"Process","F",6)},{l:"Process 10 °C",f:fs=>set(fs,"Process","T",10)},{l:"Hot oil 150 °C",f:fs=>set(fs,"Hot oil","T",150)},{l:"SP 80 °C",f:fs=>set(fs,"TIC-101","sp",80)},{l:"MAN",f:fs=>mode(fs,"TIC-101","MAN")}]}},
{id:"furnace",kind:"FURNACE",title:"Coil outlet temperature",
 build(){const f=newSheet("Furnace");
  const fd=addUnit(f,"feed",80,240,{mode:"F",F:5,T:150,cp:2.2},"Crude");const p=addUnit(f,"pump",200,240,{head:3},"P-101");
  const h=addUnit(f,"furnace",360,222,{Qmax:5000,q:50},"H-101");const pr=addUnit(f,"product",580,210,{},"To column");
  addStream(f,fd,"out",p,"in");addStream(f,p,"out",h,"in");const so=addStream(f,h,"out",pr,"in");
  const tt=addUnit(f,"tx",470,130,{k:"TT",v:"T",lo:0,hi:500},"TT-102");att(tt,so);
  const c=addUnit(f,"pid",480,320,{sp:350,kc:4,ti:37,action:"reverse",op:50},"TIC-102");c.flip=true;
  addSignal(f,tt,"out",c,"pv");addSignal(f,c,"op",h,"q");return f},
 lesson:{exps:[{l:"Feed 6.5 L/s",f:fs=>set(fs,"Crude","F",6.5)},{l:"Feed 120 °C",f:fs=>set(fs,"Crude","T",120)},{l:"SP 330 °C",f:fs=>set(fs,"TIC-102","sp",330)},{l:"MAN",f:fs=>mode(fs,"TIC-102","MAN")}]}},
{id:"trip",kind:"SAFETY · TRIP",title:"Overfill protection",
 build(){const f=newSheet("Overfill protection");
  const fd=addUnit(f,"feed",70,120,{mode:"P",P:3},"Supply");const xv=addUnit(f,"valve",190,120,{Gmax:2.2,open:100,fail:"FC"},"XV-101");
  const tk=addUnit(f,"tank",340,220,{area:1,height:2,L0:50},"TK-101");const v=addUnit(f,"valve",480,330,{Gmax:160,open:40},"LV-101");const pr=addUnit(f,"product",640,330,{},"Outlet");
  addStream(f,fd,"out",xv,"in");addStream(f,xv,"out",tk,"in1");addStream(f,tk,"out1",v,"in");addStream(f,v,"out",pr,"in");
  const lt=addUnit(f,"tx",470,170,{k:"LT",v:"L",lo:0,hi:100,h:80,l:20},"LT-101");att(lt,tk);
  const c=addUnit(f,"pid",480,250,{sp:50,kc:6,ti:140,action:"direct",op:40},"LIC-101");addSignal(f,lt,"out",c,"pv");addSignal(f,c,"op",v,"op");
  const ls=addUnit(f,"tx",240,260,{k:"LT",v:"L",lo:0,hi:100},"LT-102");att(ls,tk);
  const tp=addUnit(f,"trip",110,250,{dir:">",lim:90,latch:true},"LSHH-102");addSignal(f,ls,"out",tp,"in");addSignal(f,tp,"out",xv,"ts");return f},
 lesson:{exps:[{l:"Outlet blocked",f:fs=>{mode(fs,"LIC-101","MAN");set(fs,"LIC-101","op",0)}},{l:"Bypass trip",f:fs=>set(fs,"LSHH-102","byp",true)},{l:"Supply 6 barg",f:fs=>set(fs,"Supply","P",6)}]}},
{id:"psv",kind:"SAFETY · RELIEF",title:"Relief valve on a gas drum",
 build(){const f=newSheet("Relief valve");
  const fd=addUnit(f,"feed",80,175,{mode:"F",F:10},"Gas in");const d=addUnit(f,"drum",330,200,{C:50,P0:4.14,mawp:6.6},"V-201");
  const v=addUnit(f,"valve",500,175,{Gmax:4.83,open:50},"PV-201");const pr=addUnit(f,"product",660,175,{P:0},"Header");
  const ps=addUnit(f,"psv",470,300,{set:6,Gmax:20},"PSV-202");const fl=addUnit(f,"product",640,300,{P:0},"Flare");
  addStream(f,fd,"out",d,"in1");addStream(f,d,"out1",v,"in");addStream(f,v,"out",pr,"in");addStream(f,d,"out2",ps,"in");addStream(f,ps,"out",fl,"in");
  const pt=addUnit(f,"tx",330,330,{k:"PT",v:"P",lo:0,hi:10,hh:5.8,h:5,l:null,ll:null},"PT-201");att(pt,d);
  const c=addUnit(f,"pid",500,90,{sp:4.14,kc:5,ti:15,action:"direct",op:50},"PIC-201");addSignal(f,pt,"out",c,"pv");addSignal(f,c,"op",v,"op");return f},
 lesson:{exps:[{l:"Outlet blocked",f:fs=>{mode(fs,"PIC-201","MAN");set(fs,"PIC-201","op",0)}},{l:"Gas 14 L/s",f:fs=>set(fs,"Gas in","F",14)},{l:"PSV stuck",f:fs=>set(fs,"PSV-202","set",50)}]}}
];