/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The app's only way to ask what the open scenario allows, and to send changes and crew work to it.
   Sandbox and lessons have no scenario run: every function then allows everything. The run checks the sheet again by
   itself (scenarios/run.js), so a control that forgot to ask changes nothing. */
import { TYPES, VARS, unitBy, sig, compile } from "../engine.js";
import { canOp, canSet, canAdd } from "../scenarios/policy.js";
import { commit, isOwn, isAdded, spent, checkLink, crewWhy, sendCheck, sendJob, DT } from "../scenarios/run.js";
import { ACTIONS, jobsFor, checkable, CHECK_TIME, WORK_TIME } from "../scenarios/maintenance.js";
import { runOf, recordUI, sendCrew as examCrew, isV2 } from "../exams/runner.js";
import { ITEMS } from "./library.js";
import { ui, building, fmt } from "./state.js";
import { fq, fv, un, fvU, unU } from "./units.js";
import { esc } from "./symbols.js";

/** The open scenario's run, or null (sandbox, lesson, or nothing open). */
export const scn = () => ui.exam ? runOf(ui.exam) : ui.task && ui.task.run ? ui.task.run : null;
const over = () => ui.exam ? ui.exam.done || ui.exam.finished : ui.task ? ui.task.gaveUp : false;
/** True when equipment can be added or edited on the canvas: Build mode, or a scenario that allows additions. */
export const editable = () => { if (building()) return true; const r = scn(); return !!r && !over() && (r.policy.add.length > 0 || !!r.policy.edit) };
/** The scenario whose screen shows only what the control room knows, or null: process values are shown as in the sandbox. */
export const board = () => { const r = scn(); return r && !r.policy.see ? r : null };
/** May this unit get a new tag now? Only what the student added, in an assignment that lets them rebuild the plant. */
export const renameWhy = u => { if (building()) return ""; const r = scn(); return r && r.policy.edit && isAdded(r, u.id) && !over() ? "" : "Tags are changed in Build mode" };
/** Money left for new equipment: {left, cap, cur} or null. */
export const budget = () => { const r = scn(), b = r && r.policy.budget; return b ? { left: b.cap - spent(ui.fs, r), cap: b.cap, cur: b.cur || "" } : null };
export const mine = u => { const r = scn(); return !!r && !!u && isOwn(r, u.id) };
/** Why unit u cannot be edited (moved, deleted, re-configured), or "". */
export const editWhy = u => building() ? "" : !scn() ? "Switch to Build mode to edit the flowsheet" : over() ? "The run has ended" : mine(u) ? "" : `${u.tag || "This connection"} is part of the original plant`;
/** Why field f of u cannot be changed now, or "". */
export const setWhy = (u, f, w) => { const r = scn(); return !r || !u ? "" : over() ? "The run has ended" : mine(u) ? "" : canSet(r.policy, u, f, w) };
export const opWhy = k => { const r = scn(); return r ? canOp(r.policy, k) : "" };
export const addWhy = it => { const r = scn(); if (building()) return ""; if (!r) return "Switch to Build mode to edit the flowsheet"; return over() ? "The run has ended" : canAdd(r.policy, (ITEMS[it] || { t: it }).t) };
export const linkWhy = (k, a, b) => { const r = scn(); return r && !building() ? checkLink(ui.fs, r, k, a, b) : "" };

/** Checks and logs whatever was changed on the sheet; recompiles after structural changes. Returns the refusals. */
export function sync() {
 const r = scn(); if (!r || over()) return []; const c = ui.exam ? recordUI(ui.fs, ui.exam) : commit(ui.fs, r);
 if (c.changed) { ui.cmp = compile(ui.fs); ui.dirty = true; if (ui.sel && ui.sel.u && !unitBy(ui.fs, ui.sel.u)) ui.sel = null } return c.rejected
}

/* ---------- field crew ---------- */
/** Sends the crew to u: a check, or job a. Returns "" or the reason. */
export function crewTo(u, a, log) { const r = scn(); if (!r) return "The field crew works in scenarios"; if (over()) return "The run has ended"; sync(); return ui.exam ? examCrew(ui.fs, ui.exam, u.tag, a, log) : a ? sendJob(ui.fs, r, u.tag, a, log) : sendCheck(ui.fs, r, u.tag, log) }
const now = r => (ui.exam ? ui.exam.n : r.n) * DT;
export function crewLine() { const r = scn(), c = r && r.crew; return c ? `${c.kind === "check" ? "Checking" : "Working on"} ${c.tag}, ${Math.max(0, Math.ceil(c.until - now(r)))} s` : "" }
/** Field crew section of Properties. */
export function crewHTML(u) {
 const r = scn(); if (!r || !r.policy.maint || isAdded(r, u.id)) return ""; const J = jobsFor(u).filter(j => !ui.exam || isV2(ui.exam) || ACTIONS[j.k].fixes.length), chk = checkable(u); if (!J.length && !chk) return "";
 const w = over() ? "The run has ended" : crewWhy(r, u), d = w ? ` disabled title="${esc(w)}"` : "", L = r.reports.filter(x => x.tag === u.tag).slice(-3).reverse(), T = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
 return `<div class="sub">FIELD CREW</div><div class="crew">${chk ? `<button data-crew=""${d}>Check at the equipment<small>${CHECK_TIME} s</small></button>` : ""}${J.map(j => `<button data-crew="${j.k}"${d}>${esc(j.l)}<small>${WORK_TIME} s</small></button>`).join("")}</div><div class="crewS" id="crewS">${esc(crewLine())}</div>${L.map(x => `<div class="rep"><span>${T(x.t)}</span>${esc(x.text)}</div>`).join("")}`
}

/* ---------- control-room view ----------
   In a scenario the screen shows what the control room knows: signals, commands and instrument readings. Flows, levels
   and temperatures without an instrument are found by adding one or by a field check. */
const lt = u => ui.fs.units.find(t => t.type === "tx" && t.p.tg === u.id && t.p.v === "L");
/** Level to draw in a tank, %, or null when nothing measures it. */
export const boardLevel = u => { const t = lt(u); return t && !t.s.bad && Number.isFinite(t.s.v) ? t.s.v : null };
export const command = u => { const c = sig(ui.cmp, u, ["valve", "pump", "comp", "cstr"].includes(u.type) ? "op" : "q"); return c === undefined ? u.type === "valve" ? u.p.open : ["pump", "comp", "cstr"].includes(u.type) ? u.p.spd ?? 100 : u.p.q : c };
/** Canvas text for process equipment in a scenario; undefined = use the normal text. */
export function boardText(u) {
 const z = u.s;
 switch (u.type) {
  case "feed": return u.p.mode === "F" ? `${fq("F",u.p.F,2)} · ${fq("T",u.p.T,0)}` : `${fq("P",u.p.P,1)} · ${fq("T",u.p.T,0)}`;
  case "tank": { const L = boardLevel(u); return L === null ? "" : `${fmt(L, 0)}%` }
  case "cstr": { const L = boardLevel(u), w = z.trip ? "TRIP" : !u.p.on ? "STIRRER STOP" : ""; return [L === null ? "" : `${fmt(L, 0)}%`, w].filter(Boolean).join(" · ") }
  case "drum": return z.rup ? "RUPTURED" : "";
  case "valve": return z.trip ? "TRIP" : u.p.st === "check" || u.p.st === "orifice" ? "" : `${fmt(command(u), 0)}%`;
  case "pump": case "comp": return z.trip ? "TRIP" : !u.p.on ? "STOP" : z.run === false ? "STANDBY" : `${fmt(command(u), 0)}%`;
  case "heater": case "furnace": return z.trip ? "TRIP" : `${fmt(command(u), 0)}%`;
  case "cooler": return `${fmt(command(u), 0)}%`;
  case "product": case "hx": case "filter": return ""
 }
 return undefined
}
/** Properties read-out in a scenario: [[label, value, unit]] or undefined for the normal one. */
export function boardHero(u) {
 const z = u.s, on = ui.fs.units.filter(t => t.type === "tx" && t.p.tg === u.id), R = on.map(t => [t.tag, t.s.bad || t.s.v === undefined ? "BAD" : fvU(VARS[t.p.v].u, t.s.v, VARS[t.p.v].d), unU(VARS[t.p.v].u)]);
 if (!TYPES[u.type]) return R;                                                         // a pipe
 switch (u.type) {
  case "feed": return [u.p.mode === "F" ? ["FLOW SET", fv("F",u.p.F,2),un("F")] : ["SUPPLY", fv("P",u.p.P,1),un("P")], ["TEMP", fv("T",u.p.T,0),un("T")]];
  case "valve": return u.p.st === "check" || u.p.st === "orifice" ? [] : [["SIGNAL", z.trip ? "TRIP" : fmt(command(u), 0), "%"]];
  case "pump": case "comp": return [["STATE", z.trip ? "TRIP" : !u.p.on ? "STOP" : z.run === false ? "STANDBY" : "START", ""], ["SPEED SET", fmt(command(u), 0), "%"]];
  case "heater": case "furnace": case "cooler": return [["DEMAND", z.trip ? "TRIP" : fmt(command(u), 0), "%"]];
  case "cstr": return [["STIRRER", z.trip ? "TRIP" : !u.p.on ? "STOP" : fmt(command(u), 0), z.trip || !u.p.on ? "" : "%"], ...R];
  case "tank": case "drum": case "mixer": case "splitter": return R;
  case "product": case "hx": case "filter": return []
 }
 return undefined
}
