/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Active process alarms and safety events. sev: 1 low (H/L, bypass, boiling, bad PV, dry run),
   2 high (HH/LL, trip, overflow, relief lifting/burst, flame out, fuel without flame, firebox not purged), 3 critical
   (vessel rupture, furnace tube ruptured, firebox explosion, heater element burnt out). Coking (boiling model): 1, and 2 once the coil is 30 % coked.
   This is the bare list of conditions that scenarios are scored on. What the operator sees of it (acknowledge, shelve,
   history) is in alarm-system.js. */
import { FIREBOX } from "../physics/coil.js";
export function alarms(fs) {
 const a = [];
 for (const u of fs.units) {
  const s = u.s || {};
  if (u.type === "tx" && s.alm) a.push({ id: u.id, sev: s.alm.length > 1 ? 2 : 1, m: `${u.tag} ${s.alm}` });
  if (u.type === "trip" && u.p.role === "ilk") { if (u.p.byp) a.push({ id: u.id, sev: 1, m: `${u.tag} BYPASSED` }); else if (s.tr) a.push({ id: u.id, sev: 1, m: `${u.tag} INTERLOCK` }); continue }
  if (u.type === "trip" && s.tr) a.push({ id: u.id, sev: 2, m: `${u.tag} ${u.p.byp ? "BYPASSED" : "TRIP"}` });
  else if (u.type === "trip" && u.p.byp) a.push({ id: u.id, sev: 1, m: `${u.tag} BYPASSED` });
  if ((u.type === "tank" || u.type === "cstr") && s.over) a.push({ id: u.id, sev: 2, m: `${u.tag} ${u.type === "tank" ? "OVERFLOW" : "FULL"}` });
  if ((u.type === "tank" || u.type === "cstr") && s.boil) a.push({ id: u.id, sev: 1, m: `${u.tag} BOILING` });
  if (u.type === "cstr" && u.p.on && s.trip && s.spd < 1) a.push({ id: u.id, sev: 2, m: `${u.tag} STIRRER STOPPED` });
  if (u.type === "drum" && s.rup) a.push({ id: u.id, sev: 3, m: `${u.tag} RUPTURED` });
  if (u.type === "tx" && s.bad && u.p.tg) a.push({ id: u.id, sev: 1, m: `${u.tag} ${s.oor ? "OUT OF RANGE" : "BAD PV"}` });
  if (u.type === "psv" && s.burst) a.push({ id: u.id, sev: 2, m: `${u.tag} BURST` });
  if (u.type === "psv" && s.open > 1 && !s.burst) a.push({ id: u.id, sev: 2, m: `${u.tag} ${u.p.st === "prv" || u.p.st === "bpr" ? "OPEN" : "LIFTING"}` });
  if ((u.type === "pump" || u.type === "comp") && u.fault && s.fon && (u.fault.k === "ptrip" || u.fault.k === "ctrip")) a.push({ id: u.id, sev: 2, m: `${u.tag} TRIPPED` });
  if (u.type === "furnace" && s.raw) a.push({ id: u.id, sev: 2, m: `${u.tag} FUEL WITHOUT FLAME` });
  else if (u.type === "furnace" && u.fault && u.fault.k === "flame" && s.fon) a.push({ id: u.id, sev: 2, m: `${u.tag} FLAME OUT` });
  if ((u.type === "heater" || u.type === "furnace") && s.hot) a.push({ id: u.id, sev: 2, m: `${u.tag} OVERHEATED` });
  if ((u.type === "heater" || u.type === "furnace") && s.fail) a.push({ id: u.id, sev: 3, m: `${u.tag} ${s.boom ? "FIREBOX EXPLOSION" : u.type === "furnace" ? "TUBE RUPTURED" : "ELEMENT BURNT OUT"}` });
  if (u.type === "furnace" && !s.boom && !s.raw && s.ub > FIREBOX.lim) a.push({ id: u.id, sev: 2, m: `${u.tag} FIREBOX NOT PURGED` });
  if ((u.type === "heater" || u.type === "furnace") && s.coke > 0.02 && !s.fail) a.push({ id: u.id, sev: s.coke > 0.3 ? 2 : 1, m: `${u.tag} COKING` });
  if ((u.type === "heater" || u.type === "furnace") && s.vf > 0.001 && !s.fail) a.push({ id: u.id, sev: 1, m: `${u.tag} BOILING` });
  if ((u.type === "pump" || u.type === "comp") && s.dry) a.push({ id: u.id, sev: 1, m: `${u.tag} DRY RUN` })
 }
 return a.sort((x, y) => y.sev - x.sev)
}
