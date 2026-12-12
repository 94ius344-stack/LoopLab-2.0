/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Equipment and block type definitions.
   ports: [name, dx, dy, kind ("p" process | "s" signal), direction ("in" | "out")]
   box:   symbol bounding box relative to the unit origin
   p:     default parameters */

import { fullOf, levelAt, depthAt } from "./vessel-shape.js";

export const TYPES = {
 feed:{n:"Material stream",cat:"proc",pre:"FD",box:[-30,-13,30,13],ports:[["out",30,0,"p","out"]],p:{mode:"P",P:3,F:5,T:20,pH:7,x:0,cp:4.18}},
 product:{n:"Product stream",cat:"proc",pre:"PR",box:[-30,-13,30,13],ports:[["in",-30,0,"p","in"]],p:{P:0}},
 tank:{n:"Tank",cat:"proc",pre:"TK",node:"tank",box:[-40,-60,40,60],ports:[["in1",-20,-60,"p","in"],["in2",20,-60,"p","in"],["in3",-40,-30,"p","in"],["in4",40,-30,"p","in"],["in5",-40,0,"p","in"],["in6",40,0,"p","in"],["out1",0,60,"p","out"],["out2",40,40,"p","out"],["out3",-20,60,"p","out"],["out4",20,60,"p","out"],["q",-40,40,"s","in"]],p:{area:1,height:2,L0:50,T0:20,pH0:7,x0:0,heater:false,Qmax:3000,q:0,ctl:"q",Tsp:null,shape:"v",len:3,hc:0.5,closed:false,Pb:0}},
 cstr:{n:"Stirred reactor",cat:"proc",pre:"R",node:"cstr",box:[-50,-60,50,60],ports:[["in1",-30,-60,"p","in"],["in2",30,-60,"p","in"],["in3",-50,-40,"p","in"],["out1",0,60,"p","out"],["out2",-20,60,"p","out"],["jin",-50,40,"p","in"],["jout",50,-30,"p","out"],["op",50,-50,"s","in"],["ts",50,0,"s","in"],["rs",50,20,"s","out"]],pair:{jin:"jout"},p:{area:0.5,height:1.5,L0:67,T0:20,Pg:0,rx:"",UA:5,Vj:60,tmix:10,on:true,spd:100}},
 drum:{n:"Gas drum",cat:"proc",pre:"V",node:"drum",box:[-30,-50,30,50],ports:[["in1",-30,-25,"p","in"],["in2",-30,25,"p","in"],["out1",30,-25,"p","out"],["out2",30,25,"p","out"]],p:{C:50,P0:3,mawp:10}},
 column:{n:"Distillation column",cat:"proc",pre:"T",node:"column",box:[-40,-130,80,130],ports:[["feed",-40,0,"p","in"],["dist",80,-50,"p","out"],["bot",0,130,"p","out"],["qr",-40,100,"s","in"],["rr",80,-20,"s","in"],["qc",80,-110,"s","in"]],p:{N:10,nf:5,D:0.5,hw:0.05,ts:0.6,E:0.7,Pt:0,dp:0.007,Qmax:150,qr:50,Rmax:0.2,rr:20,Qcmax:300,qc:100,sub:5,Vd:200,hs:1.5,L0:50,D0:30,T0:20,comp0:"",ct:5}},
 ctower:{n:"Cooling tower",cat:"proc",pre:"CT",node:"ctower",box:[-40,-60,40,60],ports:[["in",-20,-60,"p","in"],["mk",-40,30,"p","in"],["out",0,60,"p","out"],["out2",40,45,"p","out"],["fan",40,-50,"s","in"]],p:{area:6,height:1.2,L0:60,T0:25,Twb:21,Tdb:30,Gmax:15,fan:100,nat:10,c:1.3,n:0.6,drift:0.02}},
 mixer:{n:"Mixer",cat:"proc",pre:"MX",node:"junc",box:[-12,-12,12,12],ports:[["in1",-12,-7,"p","in"],["in2",-12,7,"p","in"],["in3",0,-12,"p","in"],["out",12,0,"p","out"]],p:{}},
 splitter:{n:"Splitter (tee)",cat:"proc",pre:"TE",node:"junc",box:[-12,-12,12,12],ports:[["in",-12,0,"p","in"],["out1",12,-7,"p","out"],["out2",12,7,"p","out"],["out3",0,12,"p","out"]],p:{}},
 valve:{n:"Valve",cat:"eq",pre:"HV",inline:true,box:[-14,-22,14,10],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"],["op",0,-22,"s","in"],["ts",0,10,"s","in"]],p:{Gmax:10,open:50,ch:"lin",fail:"FC"}},
 psv:{n:"Relief valve",cat:"eq",pre:"PSV",inline:true,box:[-14,-24,14,12],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"]],p:{set:6,Gmax:20}},
 pump:{n:"Pump",cat:"eq",pre:"P",inline:true,box:[-16,-16,16,18],ports:[["in",-16,0,"p","in"],["out",16,0,"p","out"],["ts",0,-16,"s","in"],["op",-16,-12,"s","in"],["run",-16,14,"s","in"],["rs",16,14,"s","out"]],p:{on:true,head:3,Fr:20,spd:100,st:"cent",Fpd:2}},
 comp:{n:"Compressor",cat:"eq",pre:"K",inline:true,box:[-18,-16,18,16],ports:[["in",-18,0,"p","in"],["out",18,0,"p","out"],["ts",0,-16,"s","in"],["op",-18,-12,"s","in"],["run",-18,12,"s","in"],["rs",18,12,"s","out"]],p:{on:true,head:6,Fr:40,spd:100}},
 hx:{n:"Heat exchanger",cat:"eq",pre:"E",inline:true,box:[-30,-16,30,16],ports:[["in",-30,0,"p","in"],["out",30,0,"p","out"],["sin",15,-16,"p","in"],["sout",-15,16,"p","out"]],pair:{in:"out",sin:"sout"},p:{UA:12}},
 pfr:{n:"Tubular reactor (PFR)",cat:"eq",pre:"R",inline:true,box:[-50,-16,50,16],ports:[["in",-50,0,"p","in"],["out",50,0,"p","out"],["cw",30,-16,"s","in"]],p:{rx:"",N:20,L:12,d:0.08,nt:1,U:0.8,G:20,Vs:60,Fcmax:2,Tcw:25,cw:50,T0:20}},
 heater:{n:"Heater",cat:"eq",pre:"E",inline:true,box:[-20,-14,20,12],ports:[["in",-20,0,"p","in"],["out",20,0,"p","out"],["q",0,-14,"s","in"],["ts",0,12,"s","in"]],p:{Qmax:500,q:50,ctl:"q",Tsp:null}},
 furnace:{n:"Furnace",cat:"eq",pre:"H",inline:true,box:[-24,-34,24,30],ports:[["in",-24,18,"p","in"],["out",24,-12,"p","out"],["q",0,30,"s","in"],["ts",-24,0,"s","in"],["fuel",0,30,"p","in"],["fl",24,12,"s","out"]],sinks:["fuel"],p:{Qmax:3000,q:50,ctl:"q",Tsp:null,fuel:false,Ffull:1,Pburn:0.3}},
 cooler:{n:"Cooler",cat:"eq",pre:"E",inline:true,box:[-16,-16,16,16],ports:[["in",-16,0,"p","in"],["out",16,0,"p","out"],["q",0,-16,"s","in"]],p:{Tcw:25,eff:0.8,q:100,ctl:"q",Tsp:null}},
 tx:{n:"Transmitter",cat:"inst",sig:true,box:[-14,-14,14,14],ports:[["out",14,0,"s","out"]],p:{k:"FT",v:"F",tg:null,lo:0,hi:20,hh:null,h:null,l:null,ll:null}},
 filter:{n:"Strainer",cat:"eq",pre:"FL",inline:true,box:[-14,-12,14,12],ports:[["in",-14,0,"p","in"],["out",14,0,"p","out"]],p:{G:40,foul:1}},
 sel:{n:"Selector",cat:"ctl",pre:"UY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{fn:"HS"}},
 ll:{n:"Lead-lag",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{k:1,lead:0,lag:10}},
 hic:{n:"Hand station",cat:"ctl",pre:"HIC",sig:true,box:[-16,-16,16,16],ports:[["out",16,0,"s","out"]],p:{op:50}},
 esd:{n:"ESD button",cat:"ctl",pre:"HS",sig:true,box:[-16,-16,16,16],ports:[["out",16,0,"s","out"]],p:{on:false}},
 trip:{n:"Trip",cat:"ctl",pre:"I",sig:true,box:[-16,-16,16,16],ports:[["in",-16,0,"s","in"],["out",16,0,"s","out"],["rst",0,16,"s","in"]],p:{dir:">",lim:90,latch:true,byp:false}},
 pid:{n:"PID controller",cat:"ctl",sig:true,box:[-18,-18,18,18],ports:[["pv",-18,0,"s","in"],["sp",0,-18,"s","in"],["op",18,0,"s","out"]],p:{sp:50,kc:1,ti:30,td:0,action:"reverse",mode:"AUTO",op:50}},
 sum:{n:"Summer Σ",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{ka:1,kb:1,b0:50}},
 gain:{n:"Gain / bias K",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{k:1,b:0}},
 ratio:{n:"Ratio ×",cat:"ctl",pre:"FFY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,-7,"s","in"],["r",-14,7,"s","in"],["out",14,0,"s","out"]],p:{R:0.5,rlo:0,rhi:1}},
 split:{n:"Split range",cat:"ctl",pre:"PY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["a",14,-7,"s","out"],["b",14,7,"s","out"]],p:{}},
 diff:{n:"Difference Δ",cat:"ctl",pre:"PDY",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{}},
 dead:{n:"Dead time",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{td:10}},
 rlim:{n:"Rate limiter",cat:"ctl",pre:"FY",sig:true,box:[-14,-14,14,14],ports:[["in",-14,0,"s","in"],["out",14,0,"s","out"]],p:{up:1,dn:1}},
 wave:{n:"Signal generator",cat:"ctl",pre:"UY",sig:true,box:[-14,-14,14,14],ports:[["out",14,0,"s","out"]],p:{fn:"sine",A:10,per:60,b:50,t0:10,on:true}},
 onoff:{n:"On/off controller",cat:"ctl",pre:"UC",sig:true,box:[-14,-14,14,14],ports:[["pv",-14,0,"s","in"],["out",14,0,"s","out"]],p:{sp:null,db:2,act:"rev"}},
 logic:{n:"Logic",cat:"ctl",pre:"UZ",sig:true,box:[-14,-14,14,14],ports:[["a",-14,-7,"s","in"],["b",-14,7,"s","in"],["out",14,0,"s","out"]],p:{fn:"AND",ton:0,toff:0}},
 /* drawing only: no process model. gen has ports, so pipes can be drawn to it; nothing flows through them */
 gen:{n:"Equipment without a model",cat:"draw",draw:true,pre:"EQ",box:[-40,-30,40,30],ports:[["in1",-40,-10,"p","in"],["in2",-40,10,"p","in"],["in3",0,-30,"p","in"],["out1",40,-10,"p","out"],["out2",40,10,"p","out"],["out3",0,30,"p","out"]],p:{txt:"Equipment"}},
 note:{n:"Text",cat:"draw",draw:true,pre:"TXT",box:[-60,-12,60,12],ports:[],p:{txt:"Text",size:14}},
 area:{n:"Area",cat:"draw",draw:true,pre:"AREA",box:[-120,-80,120,80],ports:[],p:{txt:"",w:240,h:160}},
 arrow:{n:"Arrow",cat:"draw",draw:true,pre:"ARW",box:[-50,-8,50,8],ports:[],p:{txt:"",w:100,rot:0}}
};
/** Tank or reactor volume when full, litres (area m² × height m × 1000; a tank of another shape: core/vessel-shape.js). */
export function vmax(u) { return u.type === "tank" ? fullOf(u.p) : u.p.area * u.p.height * 1000 }
/** Level of a tank or reactor, % of its height (for an upright cylinder: of its volume, as in v1). */
export const levelOf = (u, V = u.s.V) => u.type === "tank" ? levelAt(u.p, V) : V / vmax(u) * 100;
/** Liquid height in a tank, m. */
export const depthOf = (u, V = u.s.V) => depthAt(u.p, V);
/** Symbol sizes a user can pick (Properties › Symbol size). Drawing only: the model never reads it. */
export const SIZES = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** Drawing scale of a unit's symbol. Text, areas and arrows have a size of their own and stay at 1. */
export const scaleOf = u => u.type === "note" || u.type === "area" || u.type === "arrow" || !(+u.sc > 0) ? 1 : Math.min(2, Math.max(0.5, +u.sc));
/** Symbol bounding box of a unit, unflipped, at its symbol size. Drawing objects have a size of their own. */
export function boxFor(u) {
 const p = u.p || {};
 if (u.type === "area") { const w = (+p.w || 240) / 2, h = (+p.h || 160) / 2; return [-w, -h, w, h] }
 if (u.type === "arrow") { const a = (+p.rot || 0) * Math.PI / 180, w = (+p.w || 100) / 2, x = Math.abs(w * Math.cos(a)) + 8, y = Math.abs(w * Math.sin(a)) + 8; return [-x, -y, x, y] }
 if (u.type === "note") { const L = String(p.txt || "").split("\n"), s = +p.size || 14, w = Math.max(20, ...L.map(t => t.length * s * 0.3)) + 4, h = L.length * s * 0.65 + 3; return [-w, -h, w, h] }
 const s = scaleOf(u), b = TYPES[u.type].box; return s === 1 ? b : b.map(v => v * s)
}

/** Valve styles with no actuator (hand-operated or self-acting). */
export const MANV = new Set(["gate", "ball", "plug", "diaphragm", "needle", "check", "orifice", "hand"]);
/** Types that take the loop number in their tag (instruments and control blocks). */
export const INSTR = new Set(["tx", "pid", "valve", "psv", "trip", "sel", "ll", "hic", "esd", "sum", "gain", "ratio", "split", "diff", "logic", "dead", "rlim", "wave", "onoff"]);

/* Operating values vs design values.
   v1 stores both in `unit.p`. Moving them would break every saved sheet, so instead this
   table names, per type, the fields an operator may change while simulating. Everything
   else in `p` is design configuration. The recorder, undo and exams use this table.
   Note: the PID also writes sp (tracking / cascade), op and mode (shedding) itself. */
export const OPERATING = {
  feed: ["F", "P", "T"], product: ["P"], tank: ["heater", "q", "ctl", "Tsp"], column: ["qr", "rr", "qc"], cstr: ["on", "spd"], valve: ["open"],
  pump: ["on", "spd"], comp: ["on", "spd"], heater: ["q", "ctl", "Tsp"], furnace: ["q", "ctl", "Tsp"], cooler: ["q", "ctl", "Tsp"],
  pid: ["sp", "op", "mode"], hic: ["op"], pfr: ["cw"], ctower: ["fan"], wave: ["on", "b"], onoff: ["sp"], trip: ["byp"], esd: ["on"], ratio: ["R"]
};
export const isOperating = (type, field) => !!(OPERATING[type] && OPERATING[type].includes(field));
