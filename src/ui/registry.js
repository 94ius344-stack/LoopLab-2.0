/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The one command registry of the app, and the context its availability rules read.
   Commands are added in cmds.js; the ribbon, menus, shortcuts and palette (shell.js) only call C.run(). */
import { createCommands } from "../app/commands.js";
import { unitBy } from "../engine.js";
import { ui, $, settings } from "./state.js";

export const C = createCommands();
C.setOverrides(settings.get("shortcuts"));
settings.subscribe(k => { if (k === "shortcuts" || k === null) C.setOverrides(settings.get("shortcuts")) });

const listeners = new Set();
/** Something changed that the shell should redraw (ribbon states, status bar, panels). */
export function poke() { listeners.forEach(f => { try { f() } catch (e) { console.error(e) } }) }
export const onPoke = f => listeners.add(f);

/** Context for availability rules. */
export function ctx() {
 const open = !!ui.fs && $("sheet").classList.contains("on");
 const u = open && ui.sel && ui.sel.u ? unitBy(ui.fs, ui.sel.u) : null;
 const lsel = open ? ui.lsel || [] : [];
 const msel = open ? (ui.msel || []).filter(id => unitBy(ui.fs, id)) : [];
 return {
  open, fs: ui.fs, unit: u, type: u ? u.type : null, sel: open ? ui.sel : null, msel, lsel, draw: open && ui.fs.view === "draw",
  build: open && ui.mode === "build", sim: open && ui.mode === "sim", running: open && ui.running,
  task: !!ui.task, exam: !!ui.exam && !ui.exam.asg, asg: !!ui.exam && !!ui.exam.live, guided: !!(ui.task || ui.exam), page: $("page").classList.contains("on")
 }
}
/** Standard reasons, so every disabled command explains itself in the same words. */
export const WHY = {
 open: "Open or create a project first",
 build: "Switch to Build mode to edit the flowsheet",
 sim: "Switch to Run mode first",
 guided: "Not available during a lesson, assignment or exam",
 exam: "Not available during an exam",
 sel: "Select an item on the flowsheet first",
 unit: "Select a unit on the flowsheet first"
};
/** Combine rules: the first that fails gives the reason. */
export const need = (...rules) => x => { for (const r of rules) { const v = r(x); if (v !== true) return v } return true };
export const R = {
 open: x => x.open || WHY.open,
 build: x => !x.open ? WHY.open : x.build || WHY.build,
 sim: x => !x.open ? WHY.open : x.sim || WHY.sim,
 free: x => !x.guided || WHY.guided,
 noExam: x => !x.exam || WHY.exam,
 sel: x => !!x.sel || WHY.sel,
 unit: x => !!x.unit || WHY.unit
};
