/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* parts library: palette sections and the "add next" suggestions */
import { CHEMICALS } from "../core/chemicals.js";
export const ITEMS={
 feed:{t:"feed",p:{mode:"F",F:2,pre:"FEED"},l:"Material stream"},product:{t:"product",p:{pre:"PROD"},l:"Product"},
 /* steam, cw and chem:* are no longer in the palette (every source is a material stream); kept for old shortcuts and scripts */
 steam:{t:"feed",p:{mode:"P",P:10,T:180,pre:"STM",ico:"STM"},l:"Steam"},cw:{t:"feed",p:{mode:"P",P:4,T:25,pre:"CWS",ico:"CW"},l:"Cool. water"},
 flare:{t:"product",p:{P:0,dest:"flare",pre:"FLR",ico:"FLR"},l:"Flare"},drain:{t:"product",p:{P:0,dest:"drain",pre:"DRN",ico:"DRN"},l:"Drain"},
 tank:{t:"tank",l:"Tank"},reactor:{t:"tank",p:{style:"reactor",heater:true,Qmax:1500},l:"Heated tank"},cstr:{t:"cstr",l:"Reactor"},pfr:{t:"pfr",l:"Tubular reactor (PFR)"},ctower:{t:"ctower",l:"Cooling tower"},htank:{t:"tank",p:{shape:"h",height:2,len:5},l:"Horizontal tank"},stank:{t:"tank",p:{shape:"s",height:3},l:"Spherical tank"},ctank:{t:"tank",p:{shape:"c",area:1,height:2.5,hc:0.8},l:"Cone-bottom tank"},btank:{t:"tank",p:{closed:true,Pb:0.2},l:"Closed tank, gas blanket"},column:{t:"column",l:"Distillation column"},
 drum:{t:"drum",l:"Drum"},bullet:{t:"drum",p:{style:"h"},l:"Bullet"},sphere:{t:"drum",p:{style:"s",pre:"SP"},l:"Sphere"},
 mixer:{t:"mixer",l:"Mixer"},splitter:{t:"splitter",l:"Tee"},filter:{t:"filter",l:"Strainer"},
 valve:{t:"valve",l:"Control valve"},bfly:{t:"valve",p:{st:"butterfly",ch:"eq"},l:"Butterfly"},xv:{t:"valve",p:{st:"xv",open:100,pre:"XV"},l:"On/off"},
 gate:{t:"valve",p:{st:"gate",open:100},l:"Gate"},globe:{t:"valve",p:{st:"hand"},l:"Globe"},ball:{t:"valve",p:{st:"ball",open:100},l:"Ball"},
 plug:{t:"valve",p:{st:"plug",open:100},l:"Plug"},diaph:{t:"valve",p:{st:"diaphragm",open:100},l:"Diaphragm"},needle:{t:"valve",p:{st:"needle",Gmax:1},l:"Needle"},
 check:{t:"valve",p:{st:"check",open:100,pre:"NRV"},l:"Check"},orifice:{t:"valve",p:{st:"orifice",open:100,Gmax:30,pre:"FE"},l:"Orifice"},
 psv:{t:"psv",l:"Relief"},rd:{t:"psv",p:{st:"rd",pre:"PSE"},l:"Rupture disk"},bpr:{t:"psv",p:{st:"bpr",set:3,pre:"PCV"},l:"Back-pressure regulator"},prv:{t:"psv",p:{st:"prv",set:2,pre:"PCV"},l:"Pressure reducer"},
 trip:{t:"trip",l:"Trip"},esd:{t:"esd",l:"ESD"},
 pump:{t:"pump",l:"Pump"},pdpump:{t:"pump",p:{st:"pd"},l:"PD pump"},comp:{t:"comp",l:"Compressor"},blower:{t:"comp",p:{st:"fan",head:0.5,Fr:60,pre:"B"},l:"Blower"},
 hx:{t:"hx",l:"Shell and tube"},plate:{t:"hx",p:{st:"plate",UA:25},l:"Plate exchanger"},heater:{t:"heater",l:"Heater"},steamh:{t:"heater",p:{st:"steam"},l:"Steam heater"},
 cooler:{t:"cooler",l:"Cooler"},aircool:{t:"cooler",p:{st:"air",Tcw:35,eff:0.6,pre:"EA"},l:"Air cooler"},furnace:{t:"furnace",l:"Furnace"},
 "tx:FT":{t:"tx",p:{k:"FT"},l:"Flow"},"tx:LT":{t:"tx",p:{k:"LT"},l:"Level"},"tx:PT":{t:"tx",p:{k:"PT"},l:"Pressure"},"tx:TT":{t:"tx",p:{k:"TT"},l:"Temperature"},
 "tx:pH":{t:"tx",p:{k:"AT",v:"pH"},l:"pH"},"tx:x":{t:"tx",p:{k:"AT",v:"x"},l:"Composition"},"tx:c":{t:"tx",p:{k:"AT",v:"c_nacl"},l:"Concentration"},
 lsw:{t:"tx",p:{k:"LT",sw:true,pre:"LSH",h:80},l:"Level switch"},psw:{t:"tx",p:{k:"PT",sw:true,pre:"PSH"},l:"Pressure switch"},tsw:{t:"tx",p:{k:"TT",sw:true,pre:"TSH"},l:"Temperature switch"},fsw:{t:"tx",p:{k:"FT",sw:true,pre:"FSL"},l:"Flow switch"},
 pg:{t:"tx",p:{k:"PT",ind:true,pre:"PI"},l:"Pressure gauge"},tg:{t:"tx",p:{k:"TT",ind:true,pre:"TI"},l:"Temperature gauge"},lg:{t:"tx",p:{k:"LT",ind:true,pre:"LG"},l:"Level glass"},
 pid:{t:"pid",l:"PID"},hic:{t:"hic",l:"Hand station"},ratio:{t:"ratio",l:"Ratio"},sum:{t:"sum",l:"Sum/bias"},gain:{t:"gain",l:"Gain"},split:{t:"split",l:"Split range"},
 hs:{t:"sel",p:{fn:"HS"},l:"High select"},ls:{t:"sel",p:{fn:"LS"},l:"Low select"},ll:{t:"ll",l:"Lead-lag"},dead:{t:"dead",l:"Dead time"},rlim:{t:"rlim",l:"Rate limiter"},wave:{t:"wave",l:"Signal generator"},onoff:{t:"onoff",l:"On/off controller"},diff:{t:"diff",l:"Difference"},
 /* process logic: an interlock compares a measurement with a limit, logic blocks combine on/off signals */
 ilk:{t:"trip",p:{role:"ilk",latch:false,dir:"<",lim:20,pre:"I"},l:"Interlock"},and:{t:"logic",p:{fn:"AND"},l:"AND"},or:{t:"logic",p:{fn:"OR"},l:"OR"},not:{t:"logic",p:{fn:"NOT"},l:"NOT"},latch:{t:"logic",p:{fn:"LATCH"},l:"Latch"},delay:{t:"logic",p:{fn:"DLY",ton:5},l:"Delay"},
 /* drawing only */
 note:{t:"note",l:"Text"},area:{t:"area",l:"Area"},arrow:{t:"arrow",l:"Arrow"},gen:{t:"gen",l:"Other equipment"}};
/* sources by fluid (src/core/chemicals.js), dosing pump, mix tank, pH controller */
for(const[k,c]of Object.entries(CHEMICALS))ITEMS["chem:"+k]={t:"feed",p:{mode:"P",P:3,pH:c.pH,cp:c.cp,T:c.T,chem:k,pre:c.pre,ico:c.ico,...(c.comp?{comp:c.comp}:{})},l:c.s};
Object.assign(ITEMS,{fuelgas:{t:"feed",p:{mode:"P",P:3,T:20,chem:"natgas",cp:CHEMICALS.natgas.cp,pH:7,pre:"FG",ico:"FG"},l:"Fuel gas"},fueloil:{t:"feed",p:{mode:"P",P:5,T:40,chem:"oil",cp:CHEMICALS.oil.cp,pH:7,pre:"FO",ico:"FO"},l:"Fuel oil"}});
Object.assign(ITEMS,{dose:{t:"pump",p:{st:"pd",Fpd:2,pre:"P"},l:"Dosing pump"},mixtank:{t:"tank",p:{style:"reactor",heater:false,pre:"TK"},l:"Mix tank"},phc:{t:"pid",p:{pre:"AIC"},l:"pH ctrl"}});
/* One-line description of each item: shown when the pointer rests on a tile, found by the panel search, listed in Help. */
export const DESC={
 feed:"Brings material in at a set flow or pressure.",product:"Takes material out of the sheet.",flare:"Burns gas sent to it, at atmospheric pressure.",drain:"Takes liquid away to the drain.",
 tank:"Open vertical tank. Holds liquid; the level follows in minus out.",htank:"Tank lying on its side. Level and volume are not proportional.",stank:"Spherical tank. Level and volume are not proportional.",
 ctank:"Tank with a cone bottom, so it drains fully.",btank:"Closed tank with a gas blanket above the liquid.",reactor:"Tank with a heater.",mixtank:"Tank that blends what flows in.",
 ctower:"Cools water by evaporation into air.",drum:"Closed vessel under pressure: gas and liquid.",bullet:"Horizontal pressure vessel, for liquefied gas.",sphere:"Spherical pressure vessel, for gas or liquefied gas.",
 cstr:"Stirred reactor: the reaction turns feed into product, with a jacket for heating or cooling.",pfr:"Tubular reactor: the reaction runs along the length of the tube.",column:"Distillation column: splits the feed into a light top and a heavy bottom product.",
 mixer:"Joins two streams into one.",splitter:"Divides one stream into two.",filter:"Strainer: catches solids. It can block.",
 valve:"Control valve: a signal sets the opening.",bfly:"Butterfly valve: large flow, low pressure drop.",xv:"Shut-off valve: fully open or fully closed.",gate:"Gate valve, for isolation. Open or shut, not for throttling.",
 globe:"Globe valve, set by hand. Good for throttling.",ball:"Ball valve: quarter turn, open or shut.",plug:"Plug valve: quarter turn, open or shut.",diaph:"Diaphragm valve, for slurries and corrosive liquid.",
 needle:"Needle valve: fine adjustment of a small flow.",check:"Check valve: lets flow pass one way only.",orifice:"Orifice plate: a fixed restriction, used to measure flow.",
 psv:"Relief valve: opens at its set pressure and closes again.",rd:"Rupture disk: bursts at its set pressure and stays open.",bpr:"Back-pressure regulator: holds the pressure upstream.",prv:"Pressure reducer: holds the pressure downstream.",
 trip:"Trip: stops equipment when a measurement crosses its limit.",esd:"Emergency shutdown: puts the equipment wired to it in its safe state.",
 pump:"Centrifugal pump: flow falls as the pressure rises.",pdpump:"Positive displacement pump: fixed flow whatever the pressure.",dose:"Small positive displacement pump for chemicals.",comp:"Compressor: raises gas pressure.",blower:"Blower: moves air at low pressure.",
 hx:"Shell and tube exchanger: heat passes from the hot stream to the cold one.",plate:"Plate exchanger: compact, high heat transfer.",heater:"Electric heater: adds heat to the stream.",steamh:"Heater that uses steam.",
 cooler:"Water cooler: takes heat out of the stream.",aircool:"Air cooler: fans blow air over the tubes.",furnace:"Fired heater: burns fuel to heat the stream in its tubes. No flow while firing cokes the tubes.",
 "tx:FT":"Measures flow.","tx:LT":"Measures level.","tx:PT":"Measures pressure.","tx:TT":"Measures temperature.","tx:pH":"Measures pH.","tx:x":"Measures composition.","tx:c":"Measures concentration.",
 lsw:"Switch: on when the level passes its set point.",psw:"Switch: on when the pressure passes its set point.",tsw:"Switch: on when the temperature passes its set point.",fsw:"Switch: on when the flow passes its set point.",
 pg:"Local pressure gauge: read in the field, no signal.",tg:"Local thermometer: read in the field, no signal.",lg:"Level glass: read in the field, no signal.",
 pid:"PID controller: moves its output to hold the measurement at the set point.",phc:"pH controller.",hic:"Hand station: the operator sets the output.",ratio:"Ratio: output is a set ratio of the input.",
 sum:"Adds signals and a bias.",gain:"Multiplies a signal.",split:"Split range: one signal drives two valves in turn.",hs:"High select: passes the higher signal.",ls:"Low select: passes the lower signal.",
 ll:"Lead-lag: shapes a signal in time.",dead:"Dead time: delays a signal.",rlim:"Rate limiter: limits how fast a signal changes.",wave:"Makes a test signal.",onoff:"On/off controller: output fully on or fully off.",diff:"Difference of two signals.",
 ilk:"Interlock: on when a measurement crosses its limit. Starts or stops equipment.",and:"On when all inputs are on.",or:"On when any input is on.",not:"On when its input is off.",latch:"Set turns it on, reset turns it off.",delay:"Passes on/off after a delay.",
 note:"Text on the sheet.",area:"Box to group part of the sheet.",arrow:"Arrow to point at something.",gen:"Drawing of other equipment. It does not simulate.",
 fuelgas:"Fuel gas supply for a furnace burner.",fueloil:"Fuel oil supply for a furnace burner."};
export const SECTIONS=[["STREAMS",["feed","product","flare","drain"]],["VESSELS",["tank","htank","stank","ctank","btank","reactor","mixtank","ctower","drum","bullet","sphere"]],
 ["VALVES",["valve","bfly","xv","globe","gate","ball","plug","diaph","needle","check","orifice","filter"]],["MOVERS",["pump","pdpump","dose","comp","blower"]],
 ["HEAT",["hx","plate","heater","steamh","cooler","aircool","furnace"]],["SAFETY",["psv","rd","bpr","prv","trip","esd"]],
 ["SENSORS",["tx:FT","tx:LT","tx:PT","tx:TT","tx:pH","tx:c","tx:x","lsw","psw","tsw","fsw","pg","tg","lg"]],["CONTROL",["pid","phc","hic","ratio","sum","gain","split","hs","ls","ll","dead","rlim","wave","onoff","diff","ilk","and","or","not","latch","delay"]],["DRAWING",["note","area","arrow","gen"]],["PIPING",["splitter","mixer"]],["FUEL",["fuelgas","fueloil"]],
 /* units whose outlet is a different material from the feed: reactions or separation */
 ["REACTORS & COLUMNS",["cstr","pfr","column"]]];
/* Order in which the groups are shown. Commands and shortcuts use the index, so a new group goes at the end of SECTIONS. */
export const SHOWN=[0,10,1,11,9,2,3,4,5,6,7,8];
/* add-next buttons, by unit type: [label, action] */
const DOWN=[["Product","it:product"],["Tank","it:tank"],["Valve","it:valve"],["Pump","it:pump"],["Flow","it:tx:FT"],["Temp.","it:tx:TT"]];
export const NEXT={
 feed:[["Valve","it:valve"],["Pump","it:pump"],["Tank","it:tank"],["Exchanger","it:hx"],["Heater","it:heater"],["Product","it:product"]],
 tank:[["Outlet","outlet"],["Pump out","pumpout"],["Level","it:tx:LT"],["Temp.","it:tx:TT"],["Inlet","inlet"],["Trip","trip"]],
 cstr:[["Temp.","it:tx:TT"],["Level","it:tx:LT"],["Conc.","it:tx:c"],["Valve","it:valve"],["Pump","it:pump"]],
 column:[["Temp.","it:tx:TT"],["Level","it:tx:LT"],["Valve","it:valve"],["Product","it:product"]],
 drum:[["Outlet","outlet"],["Relief","relief"],["Press.","it:tx:PT"],["Inlet","inlet"]],
 mixer:[["Product","it:product"],["Valve","it:valve"],["Flow","it:tx:FT"]],splitter:[["Product","it:product"],["Valve","it:valve"],["Flow","it:tx:FT"]],
 valve:DOWN,pump:DOWN,comp:[["Drum","it:drum"],["Product","it:product"],["Press.","it:tx:PT"]],filter:DOWN,psv:[["Flare","it:flare"],["Product","it:product"]],
 hx:[["Product","it:product"],["Temp.","it:tx:TT"],["Tank","it:tank"],["Valve","it:valve"]],heater:[["Temp.","it:tx:TT"],["Product","it:product"],["Tank","it:tank"]],
 furnace:[["Temp.","it:tx:TT"],["Product","it:product"],["Drum","it:drum"]],cooler:[["Temp.","it:tx:TT"],["Product","it:product"],["Tank","it:tank"]],
 tx:[["Controller","pid"],["Trip","trip"]]};
