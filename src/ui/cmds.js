/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Every command of the application. The ribbon, File menu, quick-access bar, context menus, keyboard shortcuts
   and the command palette all run these, so each action has one implementation and one availability rule. */
import { TYPES, MANV, FAULTS, faultsFor, unitBy, addUnit, addStream, addSignal, initAll } from "../engine.js";
import { ITEMS, SECTIONS } from "./library.js";
import { ui, $, settings, building } from "./state.js";
import { C, ctx, R, need, WHY, poke } from "./registry.js";
import { align, distribute, ALIGN, extract, paste } from "../app/arrange.js";
import { snap, undo, redo, changed, select, setSel, selectedUnits, ensureVisible, viewCenter, resizeUnits } from "./edit.js";
import { del, smartAdd, pill } from "./build.js";
import { selectedLinks } from "./edit.js";
import { boxFor, compile, run, utilOff } from "../engine.js";
import { UTILS } from "../core/rules.js";
import { noSp, modeWhy } from "../control/pid.js";
import { eventsM, toggleUtil } from "./simtools.js";
import { makeLive } from "./sim.js";
import { esc } from "./symbols.js";
import { inspAct, renderInsp } from "./inspector.js";
import { trySim, setMode, stepSim, drawTrend, drawScore } from "./sim.js";
import { renderAll } from "./canvas.js";
import { setInk, inkClear, inkShow, inkHidden, inkCount } from "./ink.js";
import { checkIssues } from "./dock.js";
import { ackAll, silence, alarmTable, showAlarmTab } from "./alarm-ui.js";
import { alarmSystem } from "../safety/alarm-system.js";
import { liveInsp, mark } from "./inspector.js";
import { toggleRun, setSpeed } from "./toolbar.js";
import { zoomBy, fit, resetView } from "./input.js";
import { newBlank, closeProject, importM, exportM, askDelete, confirmM, openScenario, toast, modal } from "./sheets.js";
import { openProjectFile, saveProject, saveProjectAs, saveToLibrary, exportProject, guardUnsaved } from "./files.js";
import { openTask, learnProgress, resetProgress, taskAction } from "./tasks.js";
import { openLab } from "./lab.js";
import { joinM, examsM, builder, examAction, gradeM, leaveExam } from "./exams.js";
import { pinRef, exportCSV, takeSnap, rewindable } from "./panels.js";
import { disturbM, faultM, inject, fix, fixAll, sandbox, faultable } from "./simtools.js";
import { PANELS, PRESETS } from "../app/layout.js";
import { modelOf, SIG } from "../core/models.js";
import * as shell from "./shell.js";
import { openSettings } from "./settings-ui.js";
import { openHelp } from "./help.js";
import { scn, editable, editWhy, setWhy, opWhy, addWhy } from "./access.js";
import { asgAction, asgWhy, restartAsg } from "./assign.js";

const add = d => C.add(d);
const anyUnits = x => !!(x.fs && x.fs.units.length) || "The flowsheet is empty";
const multi = n => x => x.msel.length + (x.unit ? 1 : 0) >= n || `Select ${n} or more units (Ctrl+click or Shift+drag)`;
const isType = (...t) => x => !!x.unit && t.includes(x.type) || `Select a ${t.map(k => TYPES[k] ? TYPES[k].n.toLowerCase() : k).join(" or ")} first`;
const freeSim = need(R.sim, R.free);
const freeOpen = need(R.open, R.free);
/* Scenario rules (access.js): "" from a permission check means allowed. */
const ask = why => why || true;
const canEdit = x => !x.open ? WHY.open : editable() || (scn() ? "Nothing can be added in this scenario" : WHY.build);
const ownSel = x => x.build || ask(x.unit || x.msel.length ? selectedUnits().map(editWhy).find(w => w) || "" : x.sel ? editWhy({ id: x.sel.s || x.sel.g }) : "");
const designR = x => !x.open ? WHY.open : x.build || (x.unit ? ask(editWhy(x.unit)) : WHY.unit);
const setR = (f, w) => x => ask(setWhy(x.unit, f, w));
const addRule = t => !ui.fs ? WHY.open : ask(addWhy(t));

/* ---------- File / project ---------- */
add({ id: "file.new", label: "New project", group: "File", icon: "new", keys: "Ctrl+N", desc: "Start a blank flowsheet in Build mode.", run: () => guardUnsaved(newBlank, "starting a new project"), when: R.noExam });
add({ id: "file.newDraw", label: "New diagram", group: "File", icon: "rename", words: "draw sketch pfd", desc: "Draw a process without configuring anything. The same drawing can become a simulation later.", run: () => guardUnsaved(() => newBlank(true), "starting a new diagram"), when: R.noExam });
add({ id: "file.open", label: "Open…", group: "File", icon: "open", keys: "Ctrl+O", words: "load file", desc: "Open a LoopLab project file (.looplab or .json, including LoopLab 1.0 exports).", run: () => guardUnsaved(openProjectFile, "opening another project"), when: R.noExam });
add({ id: "file.save", label: "Save", group: "File", icon: "save", keys: "Ctrl+S", desc: "Save the project to its file (asks where the first time).", run: () => saveProject(), when: need(R.open, x => !x.guided || (ui.exam && ui.exam.asg ? "Your design is kept automatically. Use Open as project to make a project of it" : "Lessons and exams are not saved as projects. Use Save As to keep a copy.")) });
add({ id: "file.saveAs", label: "Save As…", group: "File", icon: "saveas", keys: "Ctrl+Shift+S", desc: "Save the project to a new file; Save then writes there.", run: () => saveProjectAs(), when: need(R.open, R.noExam) });
add({ id: "file.saveLib", label: "Save to library", group: "File", icon: "save", words: "browser storage", desc: "Keep the project in LoopLab's library on this computer (no file).", run: () => saveToLibrary(), when: need(R.open, R.noExam) });
add({ id: "file.export", label: "Export a copy…", group: "File", icon: "export", keys: "Ctrl+E", desc: "Write a copy of the project to a file without changing where it is saved.", run: () => exportProject(), when: need(R.open, R.noExam) });
add({ id: "file.copyText", label: "Copy as text", group: "File", icon: "copy", words: "json export", desc: "Show the project as JSON text to copy.", run: () => exportM(), when: need(R.open, R.noExam) });
add({ id: "file.paste", label: "Paste project text", group: "File", icon: "import", words: "import json", desc: "Open a project from pasted JSON text.", run: () => guardUnsaved(importM, "opening another project"), when: R.noExam });
add({ id: "file.close", label: "Close project", group: "File", icon: "close", words: "home start", desc: "Close the project and return to the start screen.", run: () => leaveExam(closeProject), when: R.open });
add({ id: "file.home", label: "Start screen", group: "File", icon: "home", words: "home recent", desc: "Show the start screen (closes the project).", run: () => leaveExam(closeProject), when: R.open, palette: false });

add({ id: "file.library", label: "Example library", group: "File", icon: "book", words: "browse examples saved projects", desc: "Browse every example and the projects saved in LoopLab.", run: () => import("./start.js").then(m => m.openLibrary()), when: R.noExam });

/* ---------- Edit ---------- */
add({ id: "edit.undo", label: "Undo", group: "Edit", icon: "undo", keys: "Ctrl+Z", run: () => undo(), when: need(canEdit, () => ui.undoS.length > 0 || "Nothing to undo") });
add({ id: "edit.redo", label: "Redo", group: "Edit", icon: "redo", keys: "Ctrl+Y", run: () => redo(), when: need(canEdit, () => ui.redoS.length > 0 || "Nothing to redo") });
add({ id: "edit.redo2", label: "Redo", group: "Edit", keys: "Ctrl+Shift+Z", run: () => redo(), when: need(R.build, () => ui.redoS.length > 0 || "Nothing to redo"), palette: false });
add({ id: "edit.selectAll", label: "Select all", group: "Edit", icon: "selall", keys: "Ctrl+A", run: () => setSel(ui.fs.units.map(u => u.id), null, [...ui.fs.streams, ...ui.fs.signals].map(x => x.id)), when: need(R.open, anyUnits) });
add({ id: "edit.deselect", label: "Clear selection / cancel", group: "Edit", keys: "Escape", run: () => { ui.pick = null; ui.connecting = null; ui.noz = null; ui.dirty = true; select(null); pill() }, when: R.open, palette: false });
add({ id: "edit.delete", label: "Delete", group: "Edit", icon: "del", keys: "Delete", desc: "Delete the selected items (undo brings them back).", run: () => { const n = selectedUnits().length; const m = n + selectedLinks().length; if (m > 1 && settings.get("confirmDelete")) askDelete(`Delete ${m} items?`, "The pipes and signals of deleted units are removed too. Undo brings them back.", del); else del() }, when: need(canEdit, R.sel, ownSel) });
add({ id: "edit.copy", label: "Copy", group: "Edit", icon: "copy", keys: "Ctrl+C", run: () => { const L = selectedUnits(); ui.clip = extract(ui.fs, L.map(u => u.id)); toast(`Copied ${L.length} unit${L.length > 1 ? "s" : ""}`) }, when: need(R.build, x => x.unit || x.msel.length ? true : WHY.unit) });
add({ id: "edit.cut", label: "Cut", group: "Edit", icon: "cut", keys: "Ctrl+X", run: () => { const L = selectedUnits(); ui.clip = extract(ui.fs, L.map(u => u.id)); del(); toast(`Cut ${L.length} unit${L.length > 1 ? "s" : ""}`) }, when: need(R.build, x => x.unit || x.msel.length ? true : WHY.unit) });
add({ id: "edit.paste", label: "Paste", group: "Edit", icon: "paste", keys: "Ctrl+V", run: () => pasteClip(), when: need(R.build, () => ui.clip && ui.clip.units.length ? true : "Copy units first (Ctrl+C)") });
add({ id: "edit.duplicate", label: "Duplicate", group: "Edit", icon: "dup", keys: "Ctrl+D", desc: "Copy the selected units, with the connections between them, next to the originals.", run: () => { ui.clip = extract(ui.fs, selectedUnits().map(u => u.id)); pasteClip(60, 60) }, when: need(R.build, x => x.unit || x.msel.length ? true : WHY.unit) });
add({ id: "edit.rename", label: "Rename tag", group: "Edit", icon: "rename", keys: "F2", run: () => { shell.showPanel("properties"); setTimeout(() => { const i = document.querySelector("#insp input.tg"); if (i) { i.focus(); i.select() } }, 30) }, when: need(R.build, R.unit) });
add({ id: "edit.larger", label: "Larger symbol", group: "Edit", icon: "grow", words: "size bigger scale symbol", desc: "Draws the selected symbols one size larger, up to 200 %. Drawing only: the plant behaves the same.", run: () => resizeUnits(selectedUnits(), 1), when: need(canEdit, ownSel, x => x.unit || x.msel.length ? true : WHY.unit) });
add({ id: "edit.smaller", label: "Smaller symbol", group: "Edit", icon: "shrink", words: "size scale symbol", desc: "Draws the selected symbols one size smaller, down to 50 %. Drawing only: the plant behaves the same.", run: () => resizeUnits(selectedUnits(), -1), when: need(canEdit, ownSel, x => x.unit || x.msel.length ? true : WHY.unit) });
add({ id: "edit.flip", label: "Flip", group: "Edit", icon: "flip", keys: "Ctrl+Shift+F", words: "mirror", run: () => { const L = selectedUnits(); snap(); L.forEach(u => { u.flip = !u.flip }); changed(true) }, when: need(canEdit, ownSel, x => x.unit || x.msel.length ? true : WHY.unit) });
function pasteClip(dx, dy) {
 const c = ui.clip; if (!c || !c.units.length) return; snap();
 let ox = dx, oy = dy; if (ox === undefined) { const v = viewCenter(), cx = c.units.reduce((a, u) => a + u.x, 0) / c.units.length, cy = c.units.reduce((a, u) => a + u.y, 0) / c.units.length; ox = v.x - cx; oy = v.y - cy }
 const ids = paste(ui.fs, c, ox, oy, { addUnit, addStream, addSignal }); changed(true); setSel(ids); toast(`Pasted ${ids.length} unit${ids.length > 1 ? "s" : ""} · new tags assigned`)
}

/* ---------- Build ---------- */
SECTIONS.forEach(([h], i) => add({ id: `build.sec.${i}`, label: h.charAt(0) + h.slice(1).toLowerCase(), group: "Equipment", icon: ["import", "tank", "valve", "pump", "equip", "esd", "sensor", "pid", "rename", "tee", "import", "reactor"][i] || "equip", desc: `Show ${h.toLowerCase()} in the Equipment panel.`, words: "palette add", run: () => { ui.palTab = i; import("./palette.js").then(m => m.renderPal()); shell.showPanel("palette") }, checked: () => ui.palTab === i && shell.isShownPanel("palette"), when: canEdit }));
Object.entries(ITEMS).forEach(([k, it]) => add({ id: `add.${k}`, label: `Add ${it.l}`, group: "Equipment", words: "insert place", run: () => smartAdd(k), when: () => addRule(it.t), hidden: () => false, ribbon: false }));
add({ id: "build.sensor", label: "Add sensor", group: "Build", icon: "sensor", desc: "Add a transmitter. Drag it onto the equipment or pipe it measures.", run: () => { const s = ui.sel && ui.sel.s ? ui.fs.streams.find(x => x.id === ui.sel.s) : null; smartAdd(s ? "tx:FT" : ui.sel && ui.sel.u && ["tank"].includes((unitBy(ui.fs, ui.sel.u) || {}).type) ? "tx:LT" : ui.sel && ui.sel.u && (unitBy(ui.fs, ui.sel.u) || {}).type === "cstr" ? "tx:TT" : "tx:PT") }, when: () => addRule("tx") });
add({ id: "build.pid", label: "Add controller", group: "Build", icon: "pid", desc: "Add a PID controller. Drag from the transmitter to the controller, then from the controller output OP to the valve.", run: () => smartAdd("pid"), when: () => addRule("pid") });
add({ id: "build.trip", label: "Add trip", group: "Build", icon: "trip", desc: "Add a trip. Drag from a transmitter to the trip, then from the trip output to what it shuts.", run: () => smartAdd("trip"), when: () => addRule("trip") });
for (const [k, l] of Object.entries(ALIGN)) add({ id: `arr.${k}`, label: l, group: "Arrange", icon: { left: "alignL", center: "alignC", right: "alignR", top: "alignT", middle: "alignM", bottom: "alignB" }[k], run: () => arrange(align, k), when: need(R.build, multi(2)) });
add({ id: "arr.distH", label: "Space evenly across", group: "Arrange", icon: "distH", words: "distribute horizontal", run: () => arrange(distribute, "h"), when: need(R.build, multi(3)) });
add({ id: "arr.distV", label: "Space evenly down", group: "Arrange", icon: "distV", words: "distribute vertical", run: () => arrange(distribute, "v"), when: need(R.build, multi(3)) });
function arrange(f, how) {
 const L = selectedUnits(), B = L.map(u => { const b = boxFor(u), s = u.flip ? -1 : 1; return { id: u.id, x: u.x, y: u.y, box: [Math.min(b[0] * s, b[2] * s), b[1], Math.max(b[0] * s, b[2] * s), b[3]] } });
 const pos = f(B, how); snap(); for (const u of L) if (pos[u.id]) { u.x = pos[u.id].x; u.y = pos[u.id].y } changed(true); ui.dirty = true
}
add({ id: "build.check", label: "Design checks", group: "Build", icon: "checks", desc: "Show the list of problems found in the flowsheet.", run: () => { checkIssues(); shell.showPanel("issues") }, when: R.build });
add({ id: "build.live", label: "Make it a simulation", short: "Make live", group: "Build", icon: "run", words: "functional diagram drawing", desc: "Switch this drawing to a working flowsheet: equipment gets values and the design is checked. Nothing is redrawn.", run: () => { if (makeLive()) { shell.showPanel("issues"); const n = ui.issues.filter(i => i.l === "err").length; toast(n ? `Now a simulation. ${n} thing${n > 1 ? "s" : ""} to complete, listed in Checks` : "Now a simulation. Press Run mode to start") } }, when: need(R.build, R.free, x => x.draw || "This project is already a simulation") });
add({ id: "build.draw", label: "Drawing only", group: "Build", icon: "rename", words: "diagram plain", desc: "Show the sheet as a plain drawing: no checks, values or solving. Settings are kept.", run: () => { ui.fs.view = "draw"; ui.mod = true; changed(true); toast("Drawing only. Your settings are kept") }, when: need(R.build, R.free, x => !x.draw || "This is already a drawing") });
add({ id: "proj.brief", label: "Problem statement…", group: "Build", icon: "book", words: "notes description question task experiment", desc: "Describe the question or experiment this project is about. It is saved with the project and shown in the Project panel.", run: () => briefM(), when: need(R.open, R.free) });
function briefM() {
 modal(`<h3>Problem statement</h3><p class="msg">What is this plant for, what is going wrong, or what do you want to find out? It is saved and shared with the project. Nothing is marked.</p><textarea id="brT" maxlength="4000" style="min-height:180px;font:inherit">${esc(ui.fs.brief || "")}</textarea><div class="btns"><button data-mclose>Cancel</button><button class="on" id="brOk">Save</button></div>`);
 $("brOk").onclick = () => { const t = $("brT").value.trim(); if (t !== (ui.fs.brief || "")) { if (building()) snap(); if (t) ui.fs.brief = t; else delete ui.fs.brief; ui.mod = true } $("modal").classList.remove("on"); if (t) shell.showPanel("explorer"); poke() }
}
add({ id: "build.clear", label: "Clear flowsheet", group: "Build", icon: "clear", desc: "Remove every unit (undo brings them back).", run: () => askDelete("Clear the flowsheet?", "Every unit, pipe and signal is removed. Undo brings them back.", () => { snap(); ui.fs.units = []; ui.fs.streams = []; ui.fs.signals = []; ui.fs.trend = []; ui.sel = null; ui.msel = []; changed(true) }, "Clear"), when: need(R.build, R.free, anyUnits) });

/* ---------- Simulation ---------- */
add({ id: "sim.build", label: "Build mode", group: "Simulation", icon: "build", keys: "F6", desc: "Edit the flowsheet. The process stops.", run: () => setMode("build"), checked: x => x.build, when: need(R.open, R.free) });
add({ id: "sim.runMode", label: "Run mode", group: "Simulation", icon: "run", keys: "F5", desc: "Check the flowsheet and start simulating.", run: () => trySim(), checked: x => x.sim, when: need(R.open, x => !x.sim || "Already in Run mode") });
add({ id: "sim.toggle", label: "Run / Pause", group: "Simulation", icon: "play", keys: "Space", words: "start stop play", desc: "Start or pause the process clock.", run: () => toggleRun(), checked: x => x.running, when: need(R.sim, x => !x.running || ask(opWhy("pause")), x => !(ui.exam && (ui.exam.done || ui.exam.finished)) || x.running || "The exam has finished") });
add({ id: "sim.step", label: "Step 1 s", group: "Simulation", icon: "step", keys: "F10", desc: "Advance the paused process by one second.", run: () => { stepSim(10); renderAll(); drawTrend(); drawScore(); liveInsp(); checkIssues(); poke() }, when: need(R.sim, x => !x.running || "Pause first", R.noExam) });
add({ id: "sim.restart", label: "Restart", group: "Simulation", icon: "reset", keys: "Ctrl+R", desc: "Return the process to its starting state (the flowsheet is kept).", run: () => { if (ui.task) return openTask(ui.task.def.id); if (ui.exam && ui.exam.asg) return restartAsg(); if (ui.fs.scn && !ui.mod) return openScenario(ui.fs.scn); confirmM("Restart the process?", "Levels, temperatures and controller states go back to their starting values. The trend and event log are cleared. The flowsheet itself is kept, and values changed by events go back.", "Restart", () => { initAll(ui.fs); if (ui.fs.start !== "initial") { run(ui.fs, compile(ui.fs), 900); ui.fs.t = 0 } ui.bal = null; ui.hist = []; ui.fs.ev = []; ui.lastSample = 0; ui.score = null; if (ui.rw) ui.rw.clear(); $("score").classList.remove("on"); changed(true); poke() }, "on") }, when: need(R.open, R.noExam) });
for (const n of [1, 5, 20]) add({ id: `sim.speed${n}`, label: `Speed ${n}×`, group: "Simulation", icon: "speed", words: "fast", run: () => setSpeed(n), checked: () => ui.speed === n, when: need(R.open, () => ui.speed === n || ask(opWhy("speed"))) });
add({ id: "sim.faster", label: "Faster", group: "Simulation", keys: "Ctrl+Shift+Up", run: () => setSpeed(ui.speed === 1 ? 5 : 20), when: need(R.open, () => ask(opWhy("speed"))), palette: false });
add({ id: "sim.slower", label: "Slower", group: "Simulation", keys: "Ctrl+Shift+Down", run: () => setSpeed(ui.speed === 20 ? 5 : 1), when: need(R.open, () => ask(opWhy("speed"))), palette: false });
add({ id: "sim.disturb", label: "Disturbance…", group: "Simulation", icon: "disturb", words: "step change upset", desc: "Step-change an operating value (feed flow, pressure, temperature, valve opening, set point…).", run: () => disturbM(ui.sel && ui.sel.u ? (unitBy(ui.fs, ui.sel.u) || {}).tag : null), when: freeSim });
add({ id: "sim.fault", label: "Inject fault…", group: "Simulation", icon: "fault", words: "failure malfunction", desc: "Make equipment, an instrument or a controller fail.", run: () => faultM(), when: freeSim });
add({ id: "sim.events", label: "Event builder…", short: "Events…", group: "Simulation", icon: "events", words: "situation sequence chain condition trigger scenario upset", desc: "Plan what happens and when: by time, by a process condition, or after another event.", run: () => eventsM(), when: need(R.open, R.free, x => !x.draw || "Make the drawing a simulation first") });
for (const [k, l] of Object.entries(UTILS)) add({ id: `util.${k}`, label: l, group: "Utilities", icon: { power: "disturb", air: "valve", cw: "tank" }[k], words: "utility supply failure blackout", desc: { power: "Pumps, compressors, electric heaters and air coolers stop without it.", air: "Control valves go to their fail position without it.", cw: "Water coolers stop cooling without it, and so does the cooling water of a reactor." }[k] + " Click to lose or restore it.", run: () => toggleUtil(k), checked: x => x.sim && !utilOff(x.fs, k), when: freeSim });
add({ id: "sim.repairAll", label: "Repair all faults", group: "Simulation", icon: "repair", run: () => fixAll(), when: need(freeSim, x => x.fs.units.some(u => u.fault) || "No faults are active") });
add({ id: "sim.snapshot", label: "Take snapshot", group: "Simulation", icon: "snap", keys: "F9", desc: "Keep the whole process state to return to later (History panel).", run: () => takeSnap(), when: need(R.sim, () => rewindable() || WHY.guided) });
add({ id: "sim.model", label: "Model options…", group: "Simulation", icon: "settings", words: "physics hydraulics valve law square root ph titration strong acid noise dead time real measurements signal boiling steam coking coke", desc: "Equipment dynamics, boiling and coking, measurements, start of a run, valve flow law and pH model of this project.", run: () => modelM(), when: need(R.open, R.build, R.free) });
function modelM() {
 const m = { ...modelOf(ui.fs), st: ui.fs.start === "initial" ? "initial" : "steady" }; m.dyn = m.dyn ? "on" : "off"; m.sig = m.sig ? "on" : "off"; m.boil = m.boil ? "on" : "off"; const opt = (k, v, t, d) => `<label class="mopt"><input type="radio" name="${k}" value="${v}"${m[k] === v ? " checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`;
 modal(`<h3>Model options</h3><p class="msg">These change the physics of this project and are saved with it. Examples, lessons and exams keep the model they were written with.</p>
<h4>Equipment</h4>${opt("dyn", "on", "Dynamic", "Valves travel, pumps run up and coast down, heaters and pipes hold liquid, vessels give no more than they contain. Default for new projects.")}${opt("dyn", "off", "Instant (LoopLab 1.0)", "Valves, pumps, heaters and pipes follow at once. Only vessels, exchangers and sensors take time.")}
<h4>Heaters and furnaces</h4>${opt("boil", "on", "Boiling and coking", "Water boils at the boiling point of the line pressure and leaves as steam. Oil above 400 °C cokes the coil; an overheated coil fails and stays failed until a crew repairs it. Default for new projects.")}${opt("boil", "off", "Heat only (LoopLab 1.0)", "The outlet is the inlet plus duty ÷ (cp × flow), capped at 400 °C (heater) and 600 °C (furnace). Nothing boils, cokes or fails.")}
<h4>Measurements</h4>${opt("sig", "off", "Ideal", "Transmitters read the true value at once. Default.")}${opt("sig", "on", "Real", `Every transmitter has noise (${SIG.noise} % of its range) and every analyser ${SIG.dead} s dead time. Each transmitter can have its own values in Properties.`)}
<h4>Start of a run</h4>${opt("st", "initial", "From the starting values", "Vessels start at the level, temperature and pressure you set.")}${opt("st", "steady", "From steady operation", "The plant has already run for ten minutes.")}
<h4>Valve and relief flow</h4>${opt("hyd", "sqrt", "Square-root law (turbulent)", "F = size × f(opening) × √ΔP for liquids; gas valves use √(ΔP·P̄) with a choked-flow limit. Default for new projects.")}${opt("hyd", "lin", "Linear (LoopLab 1.0)", "F = size × f(opening) × ΔP. Simpler, gentler; used by the built-in examples and lessons.")}
<h4>pH</h4>${opt("pH", "smooth", "Teaching curve", "Gentle titration curve; pH loops are easy to tune. It does not conserve real amounts of acid and base: do not use it for dosing calculations.")}${opt("pH", "strong", "Strong acid / strong base", "Charge balance of fully dissociated acids and bases: the real, very steep curve near pH 7. No buffering: weak acids and bases need more reagent in reality.")}${opt("pH", "eq", "Equilibrium (weak acids and buffers)", "Charge balance with every weak acid step: acetic, phosphoric, carbonic, citric, oxalic and boric acid, ammonia and hydrogen sulfate. Buffers resist a change of pH, and the heat of neutralisation follows the data. pK and Kw change with temperature. Ideal solution. Default for new projects.")}
<p class="note mu">Valve sizes keep their number: in the square-root law it is the flow at 1 bar across the fully open valve. Re-check controller tuning after changing a model.</p>
<div class="btns"><button data-mclose>Cancel</button><button class="on" id="mApply">Apply</button></div>`);
 $("mApply").onclick = () => { const v = k => document.querySelector(`#mbx input[name=${k}]:checked`).value, nm = { hyd: v("hyd"), pH: v("pH"), ...(v("dyn") === "on" ? { dyn: true } : {}), ...(v("sig") === "on" ? { sig: true } : {}), ...(v("boil") === "on" ? { boil: true } : {}) }, st = v("st"); if (nm.hyd === m.hyd && nm.pH === m.pH && v("dyn") === m.dyn && v("sig") === m.sig && v("boil") === m.boil && st === m.st) { $("modal").classList.remove("on"); return } snap(); ui.fs.model = nm; if (st === "initial") ui.fs.start = st; else delete ui.fs.start; changed(true); $("modal").classList.remove("on"); toast(`Model: ${nm.dyn ? "dynamic" : "instant"} equipment · ${nm.boil ? "boiling and coking" : "heat only"} · ${nm.sig ? "real" : "ideal"} measurements · ${nm.hyd === "sqrt" ? "square-root valves" : "linear valves"} · ${nm.pH === "eq" ? "equilibrium pH" : nm.pH === "strong" ? "strong acid/base pH" : "teaching pH curve"}`) }
}
add({ id: "sim.history", label: "History / rewind", group: "Simulation", icon: "rewind", run: () => shell.showPanel("history"), when: R.open });

/* ---------- Control (selected controller, plant-wide safety) ---------- */
const pidSel = isType("pid");
for (const m of ["MAN", "AUTO", "CAS"]) add({ id: `ctl.${m.toLowerCase()}`, label: { MAN: "Manual", AUTO: "Automatic", CAS: "Cascade" }[m], group: "Controller", icon: { MAN: "man", AUTO: "auto", CAS: "cas" }[m], desc: `Put the selected controller in ${m}.`, run: x => inspAct("mode", x.unit, { m }), checked: x => !!x.unit && x.type === "pid" && x.unit.p.mode === m, when: need(R.open, pidSel, x => m !== "CAS" || ui.fs.signals.some(g => g.b[0] === x.unit.id && g.b[1] === "sp") || "This controller has no remote set point input", x => ask(modeWhy(x.unit, m, m === "CAS")), setR("mode")) });
add({ id: "ctl.sp", label: "Set point…", group: "Controller", icon: "sp", desc: "Edit the set point in Properties.", run: () => focusField("sp"), when: need(R.open, pidSel, x => x.unit.p.mode !== "CAS" || "In CAS the set point comes from the master controller", setR("sp")) });
add({ id: "ctl.op", label: "Output…", group: "Controller", icon: "man", desc: "Edit the output in Properties (Manual mode).", run: () => focusField("op", true), when: need(R.open, pidSel, x => x.unit.p.mode === "MAN" || "Switch to Manual to move the output", setR("op")) });
add({ id: "ctl.tune", label: "Auto-tune", group: "Controller", icon: "tune", desc: "Bump test the loop and set Kc and Ti (SIMC rules).", run: x => inspAct("tune", x.unit), when: need(R.open, pidSel, x => ask(opWhy("autotune")), setR("kc")) });
add({ id: "ctl.tuning", label: "Tuning…", group: "Controller", icon: "settings", desc: "Edit Kc, Ti, Td and action in Properties.", run: () => focusField("kc"), when: need(R.open, pidSel, setR("kc")) });
add({ id: "ctl.reverse", label: "Reverse acting", group: "Controller", icon: "action", run: x => inspAct("set", x.unit, { k: "action", v: "reverse" }), checked: x => x.type === "pid" && x.unit.p.action === "reverse", when: need(R.open, pidSel, setR("action")) });
add({ id: "ctl.direct", label: "Direct acting", group: "Controller", icon: "action", run: x => inspAct("set", x.unit, { k: "action", v: "direct" }), checked: x => x.type === "pid" && x.unit.p.action === "direct", when: need(R.open, pidSel, setR("action")) });
add({ id: "ctl.allAuto", label: "All loops to AUTO", group: "Control", icon: "auto", desc: "Every controller in Manual goes to Automatic.", run: () => { const A = ui.fs.units.filter(u => u.type === "pid" && u.p.mode === "MAN" && !setWhy(u, "mode")), L = A.filter(u => !noSp(u)), no = A.filter(noSp); L.forEach(u => { u.p.mode = "AUTO"; u.s.shed = false }); mark(`${L.length} loops to AUTO`); changed(true); toast(`${L.length} controller${L.length !== 1 ? "s" : ""} to AUTO${no.length ? `. No set point entered: ${no.map(u => u.tag).join(", ")}` : ""}`, no.length ? "w" : "") }, when: need(R.open, x => x.fs.units.some(u => u.type === "pid" && u.p.mode === "MAN" && !setWhy(u, "mode")) || "No controller in Manual can be switched") });
add({ id: "safe.esd", label: "ESD", group: "Safety", icon: "esd", desc: "Activate or reset the emergency shutdown on the flowsheet.", run: () => { const e = ui.fs.units.find(u => u.type === "esd"); inspAct("esd", e) }, checked: x => !!x.fs && x.fs.units.some(u => u.type === "esd" && u.p.on), when: need(R.sim, x => x.fs.units.some(u => u.type === "esd") || "There is no ESD on this flowsheet", x => ask(setWhy(x.fs.units.find(u => u.type === "esd"), "on"))) });
add({ id: "safe.resetTrips", label: "Reset trips", group: "Safety", icon: "reset", desc: "Reset latched trips whose cause has cleared.", run: () => { const L = ui.fs.units.filter(u => u.type === "trip" && u.s.tr && !u.s.hit && !setWhy(u, "tr", "s")); L.forEach(u => { u.s.tr = false }); mark(`Reset ${L.length} trip${L.length > 1 ? "s" : ""}`); changed(true); toast(L.length ? `${L.length} trip${L.length > 1 ? "s" : ""} reset` : "No trip can be reset yet") }, when: need(R.sim, x => x.fs.units.some(u => u.type === "trip" && u.s.tr) || "No trip is active", () => ask(opWhy("safety"))) });
add({ id: "safe.alarms", label: "Alarm list", group: "Alarms", icon: "bell", desc: "Active, shelved and past alarms, and how often they come.", run: () => { shell.showPanel("alarms"); showAlarmTab("list") }, when: R.open });
add({ id: "alm.ack", label: "Acknowledge", group: "Alarms", icon: "checks", keys: "F8", words: "alarm ack all", desc: "Acknowledge every new alarm.", run: () => { const n = ackAll(); toast(`${n} alarm${n === 1 ? "" : "s"} acknowledged`) }, when: need(R.sim, x => alarmSystem(x.fs).stats().waiting > 0 || "No new alarms") });
add({ id: "alm.silence", label: "Silence horn", group: "Alarms", icon: "bell", words: "alarm mute sound", run: () => silence(), when: need(R.sim, x => (settings.get("alarmSound") && alarmSystem(x.fs).horn() > 0) || "The horn is quiet") });
add({ id: "alm.horn", label: "Horn", group: "Alarms", icon: "bell", words: "alarm sound mute", desc: "Sound for new alarms, on or off.", run: () => { settings.set("alarmSound", !settings.get("alarmSound")); silence(); poke() }, checked: () => !!settings.get("alarmSound"), when: R.open });
add({ id: "alm.set", label: "Alarm settings", group: "Alarms", icon: "settings", words: "limits priority delay deadband suppress", desc: "Limits, priorities, delays and instructions of all transmitters in one table.", run: x => alarmTable(x.type === "tx" ? x.unit.id : null), when: R.open });
function focusField(k, sl) { shell.showPanel("properties"); setTimeout(() => { const d = document.querySelector(`#insp details`); if (d && !document.querySelector(`#insp [data-k="${k}"]`)?.offsetParent) d.open = true; const i = document.querySelector(`#insp [data-k="${k}"]`); if (i) { i.focus(); if (i.select && !sl) i.select() } }, 30) }

/* ---------- contextual: selected unit ---------- */
add({ id: "u.props", label: "Properties", group: "Selection", icon: "panel", keys: "Alt+Enter", run: () => shell.showPanel("properties"), when: R.sel });
add({ id: "u.spec", label: "Specification…", group: "Selection", icon: "table", words: "material stream fluid feed product", desc: "Fluid, source type, conditions and properties of the selected stream.", run: x => inspAct("spec", x.unit), when: need(R.open, isType("feed", "product")) });
add({ id: "u.trend", label: "Trend", group: "Selection", icon: "trend", desc: "Add or remove this transmitter in the trend.", run: x => inspAct("trend", x.unit), checked: x => !!x.unit && (ui.fs.trend || []).includes(x.unit.id), when: need(R.open, isType("tx")) });
add({ id: "u.range", label: "Auto range", group: "Selection", icon: "fit", run: x => { inspAct("arange", x.unit) }, when: need(designR, isType("tx")) });
add({ id: "u.reattach", label: "Re-attach", group: "Selection", icon: "sensor", desc: "Pick what this transmitter measures.", run: x => inspAct("reatt", x.unit), when: need(designR, isType("tx")) });
add({ id: "v.lin", label: "Linear trim", group: "Valve", icon: "valve", run: x => inspAct("set", x.unit, { k: "ch", v: "lin" }), checked: x => x.type === "valve" && x.unit.p.ch === "lin", when: need(designR, isType("valve"), x => !MANV.has(x.unit.p.st) || "Manual and check valves have no trim choice") });
add({ id: "v.eq", label: "Equal % trim", group: "Valve", icon: "valve", run: x => inspAct("set", x.unit, { k: "ch", v: "eq" }), checked: x => x.type === "valve" && x.unit.p.ch === "eq", when: need(designR, isType("valve"), x => !MANV.has(x.unit.p.st) || "Manual and check valves have no trim choice") });
add({ id: "v.fc", label: "Fail closed", group: "Valve", icon: "valve", run: x => inspAct("set", x.unit, { k: "fail", v: "FC" }), checked: x => x.type === "valve" && x.unit.p.fail === "FC", when: need(designR, isType("valve"), x => !MANV.has(x.unit.p.st) || "Only control valves have a fail action") });
add({ id: "v.fo", label: "Fail open", group: "Valve", icon: "valve", run: x => inspAct("set", x.unit, { k: "fail", v: "FO" }), checked: x => x.type === "valve" && x.unit.p.fail === "FO", when: need(designR, isType("valve"), x => !MANV.has(x.unit.p.st) || "Only control valves have a fail action") });
add({ id: "v.size", label: "Size…", group: "Valve", icon: "settings", desc: "Valve size (L/s·bar) in Properties.", run: () => focusField("Gmax"), when: need(designR, isType("valve")) });
add({ id: "p.run", label: "Run / stop", group: "Pump", icon: "pump", run: x => { const u = x.unit; if (building()) snap(); u.p.on = !u.p.on; if (!building()) mark(`${u.tag} ${u.p.on ? "on" : "off"}`); changed(true) }, checked: x => !!x.unit && !!x.unit.p.on, when: need(R.open, isType("pump", "comp", "cstr"), setR("on")) });
add({ id: "p.speed", label: "Speed…", group: "Pump", icon: "speed", run: () => focusField("spd", true), when: need(R.open, isType("pump", "comp", "cstr"), x => x.unit.p.st !== "pd" || "Positive-displacement pumps run at a fixed rate", setR("spd")) });
for (const [k, f] of Object.entries(FAULTS)) add({ id: `fault.${k}`, label: f.l, group: "Faults", icon: "fault", words: "inject failure", desc: `Inject “${f.l}” on the selected ${TYPES[f.on].n.toLowerCase()} now.`, run: x => inject(x.unit, k), checked: x => !x.guided && !!x.unit && !!x.unit.fault && x.unit.fault.k === k, when: need(freeSim, x => !!x.unit && x.type === f.on || `Select a ${TYPES[f.on].n.toLowerCase()} first`) });
add({ id: "fault.repair", label: "Repair", group: "Faults", icon: "repair", run: x => fix(x.unit), when: need(freeSim, R.unit, x => !!x.unit.fault || "This unit has no fault") });

/* ---------- Analysis ---------- */
add({ id: "an.trends", label: "Trends", group: "Analysis", icon: "trend", run: () => shell.showPanel("trends"), when: R.open });
add({ id: "an.metrics", label: "Performance", group: "Analysis", icon: "metrics", words: "iae overshoot", desc: "IAE, ISE, overshoot, valve travel for each loop.", run: () => shell.showPanel("metrics"), when: R.open });
add({ id: "an.pin", label: "Set reference", group: "Analysis", icon: "pin", words: "compare runs baseline", desc: "Keep the current performance figures and compare later runs against them.", run: () => pinRef() || toast("No loop data yet. Run the simulation first.", "w"), when: need(R.open, () => ui.hist.length > 4 || "Run the simulation to collect data first") });
add({ id: "an.unpin", label: "Clear reference", group: "Analysis", icon: "unpin", run: () => { ui.ref = null; poke() }, when: need(R.open, () => !!ui.ref || "No reference set") });
add({ id: "an.csv", label: "Export trend CSV…", group: "Analysis", icon: "csv", words: "data excel", desc: "Save the recorded trends in engineering units.", run: () => exportCSV(), when: need(R.open, () => ui.hist.length > 0 || "No trend data yet. Run the simulation first.") });
add({ id: "an.clearTrend", label: "Clear trend pins", group: "Analysis", icon: "clear", run: () => { ui.fs.trend = []; ui.mod = true; renderInsp(); poke() }, when: need(R.open, x => (x.fs.trend || []).length > 0 || "No transmitters are pinned to the trend") });
for (const w of [120, 300, 600, 1800]) add({ id: `an.win${w}`, label: `Trend window ${w < 600 ? w / 60 + " min" : w / 60 + " min"}`, group: "Analysis", icon: "trend", run: () => settings.set("trendWindow", w), checked: () => settings.get("trendWindow") === w, when: () => true });
add({ id: "an.events", label: "Event log", group: "Analysis", icon: "events", run: () => shell.showPanel("events"), when: R.open });
add({ id: "an.siminfo", label: "Simulation info", group: "Analysis", icon: "info", run: () => shell.showPanel("siminfo"), when: R.open });

/* ---------- Learning ---------- */
add({ id: "learn.resume", label: "Resume learning", group: "Learning", icon: "resume", desc: "Open the next lesson or assignment you have not finished.", run: () => { const p = learnProgress(), d = p.next || p.last; if (d) guardUnsaved(() => openTask(d.id), "opening it") }, when: x => (!x.exam || WHY.exam) && (learnProgress().next || learnProgress().last ? true : "All lessons and assignments are done") });
add({ id: "learn.lessons", label: "Lessons", group: "Learning", icon: "lesson", run: () => learnList("lessons"), when: R.noExam });
add({ id: "learn.lab", label: "Lab", group: "Learning", icon: "table", words: "experiments course practical exp", desc: "The twelve lab experiments in order, with the lessons and assignments of each and your progress.", run: () => openLab(), when: R.noExam });
add({ id: "learn.asg", label: "Assignments", group: "Learning", icon: "wrench", words: "problems design test", desc: "Engineering problems with an open solution. LoopLab tests your design.", run: () => learnList("asg"), when: R.noExam });
add({ id: "learn.task", label: "Task panel", group: "Learning", icon: "panel", run: () => shell.showPanel("task"), when: x => x.guided || "Open a lesson, assignment or exam first" });
add({ id: "learn.debrief", label: "Debrief", group: "Learning", icon: "book", words: "result", desc: "What the lesson showed.", run: () => taskAction("debrief"), when: () => !!ui.task || "Open a lesson first" });
add({ id: "learn.restart", label: "Restart lesson", group: "Learning", icon: "reset", run: () => taskAction("restart"), when: () => !!ui.task || "Open a lesson first" });
add({ id: "learn.reset", label: "Reset learning progress…", group: "Learning", icon: "clear", run: () => confirmM("Reset learning progress?", "All lesson results, best scores and your designs for the built-in assignments on this computer are deleted. This cannot be undone.", "Reset progress", () => { if (resetProgress()) { toast("Learning progress reset"); poke() } else toast("Storage is blocked; nothing was reset", "w") }), when: () => true });
function learnList(kind) { import("./tasks.js").then(m => modal(`<h3>${kind === "lessons" ? "Lessons" : "Assignments"}</h3><div class="llist" style="max-height:60vh">${m.learnRows(kind)}</div><div class="btns"><button data-mclose>Close</button></div>`)) }

/* ---------- Exams ---------- */
for (const [id, label, icon, desc] of [["test", "Test my design", "checks", "Run the standard test on a fresh plant with your design. Repeat it as often as you like."], ["watch", "Watch the test", "play", "Run the same test in the plant on the screen."], ["result", "Last result", "table", "The report of the last test."], ["hint", "Next hint", "book", "Show one more hint."], ["sol", "One solution", "help", "Open one design that passes, or return to your own."], ["project", "Open as project", "open", "Make an ordinary project of this plant, in which everything can be changed."], ["copy", "Edit assignment…", "exam", "Copy this assignment into the builder, change it and hand it out."], ["reset", "Start over…", "reset", "Return to the plant as it was given."]])
 add({ id: "asg." + id, label, group: "Assignment", icon, desc, run: () => asgAction(id), when: () => asgWhy(id) || true });
add({ id: "exam.join", label: "Join exam…", group: "Exams", icon: "join", words: "take student code", desc: "Enter the exam code, open the exam file, start.", run: () => guardUnsaved(() => joinM(), "joining an exam"), when: R.noExam });
add({ id: "exam.create", label: "Create assignment…", short: "Create assignment…", group: "Exams", icon: "exam", words: "instructor new exam problem", desc: "Make an assignment or exam: from the open project, an example, a file or an empty plant.", run: () => builder(null), when: R.noExam });
add({ id: "exam.manage", label: "Manage exams", group: "Exams", icon: "table", words: "instructor files results", run: () => examsM(), when: R.noExam });
add({ id: "exam.grade", label: "Grade results…", group: "Exams", icon: "grade", words: "instructor mark", run: () => gradeM(), when: R.noExam });
add({ id: "exam.finish", label: "Finish exam", group: "Exams", icon: "finish", run: () => examAction("finish"), when: () => !!(ui.exam && !ui.exam.done && !ui.exam.finished) || "Only during an exam" });
add({ id: "exam.result", label: "Save result…", group: "Exams", icon: "save", run: () => examAction("result"), when: () => !!(ui.exam && (ui.exam.done || ui.exam.finished)) || "Available when the exam has finished" });

/* ---------- View ---------- */
for (const id in PRESETS) add({ id: `lay.${id}`, label: `${PRESETS[id].title} layout`, group: "Layout", icon: "layout", words: "workspace", run: () => shell.setPreset(id), checked: () => shell.curPreset() === id, when: () => true });
add({ id: "lay.reset", label: "Reset layout", group: "Layout", icon: "reset", desc: "Restore the panels of the current layout.", run: () => shell.resetLayout(), when: () => true });
for (const [p, d] of Object.entries(PANELS)) add({ id: `panel.${p}`, label: `${d.title} panel`, group: "Panels", icon: "panel", words: "show hide", run: () => shell.togglePanel(p), checked: () => shell.isShownPanel(p), when: () => true });
add({ id: "view.zoomIn", label: "Zoom in", group: "View", icon: "zoomIn", keys: "Ctrl+=", run: () => zoomBy(1.25), when: R.open });
add({ id: "view.zoomOut", label: "Zoom out", group: "View", icon: "zoomOut", keys: "Ctrl+-", run: () => zoomBy(1 / 1.25), when: R.open });
add({ id: "view.fit", label: "Fit to window", group: "View", icon: "fit", keys: "Ctrl+0", run: () => fit(), when: R.open });
add({ id: "view.reset", label: "Reset view", group: "View", icon: "reset", keys: "Ctrl+1", desc: "Zoom 100 %, centred on the drawing", run: () => resetView(), when: R.open });
add({ id: "ink.pen", label: "Pen", group: "Sketch", icon: "pen", words: "draw sketch freehand markup annotate", desc: "Draw freely on the sheet. The sketch changes nothing in the plant. Esc stops.", run: () => setInk(ui.ink === "pen" ? null : "pen"), checked: () => ui.ink === "pen", when: R.open });
add({ id: "ink.erase", label: "Eraser", group: "Sketch", icon: "eraser", words: "sketch rubber remove", desc: "Drag over sketch strokes to remove them.", run: () => setInk(ui.ink === "erase" ? null : "erase"), checked: () => ui.ink === "erase", when: need(R.open, () => inkCount() > 0 || "Nothing is drawn") });
add({ id: "ink.show", label: "Show sketch", group: "Sketch", icon: "pen", desc: "Show or hide the sketch. Hidden strokes are kept.", run: () => inkShow(inkHidden()), checked: () => !inkHidden(), when: need(R.open, () => inkCount() > 0 || "Nothing is drawn") });
add({ id: "ink.clear", label: "Clear sketch", group: "Sketch", icon: "clear", desc: "Remove the whole sketch. Undo brings it back.", run: () => inkClear(), when: need(R.open, () => inkCount() > 0 || "Nothing is drawn") });
add({ id: "view.grid", label: "Grid", group: "View", icon: "grid", run: () => settings.set("grid", !settings.get("grid")), checked: () => settings.get("grid"), when: () => true });
/* display switches: each command turns one setting between two values */
for (const { id, k, off = false, on = true, label, icon, desc } of [
 { id: "view.snap", k: "snapStep", off: 1, on: 10, label: "Snap to grid", icon: "grid", desc: "Move equipment in steps, or freely." },
 { id: "view.ports", k: "ports", off: "ctrl", on: "always", label: "Always show ports", icon: "sensor", desc: "Show the ports of every unit all the time, not only for the selected unit or while Ctrl is held." },
 { id: "view.compact", k: "density", off: "standard", on: "compact", label: "Compact", icon: "ribbon", desc: "Smaller text, tighter rows and narrower panels: more room for the flowsheet." },
 { id: "view.guides", k: "guides", label: "Guides", icon: "alignC", desc: "Alignment lines while you move equipment." },
 { id: "view.tags", k: "showTags", label: "Tags", icon: "rename", desc: "Equipment tags on the flowsheet." },
 { id: "view.values", k: "showValues", label: "Values", icon: "metrics", desc: "Live values at equipment." },
 { id: "view.flows", k: "showFlows", label: "Flows", icon: "trend", desc: "Flow on pipes." },
 { id: "view.fluids", k: "showFluids", label: "Fluids", icon: "tank", desc: "Fluid and destination names at streams." }
]) add({ id, label, group: "View", icon, words: "labels show hide display", desc, run: () => settings.set(k, settings.get(k) === off ? on : off), checked: () => settings.get(k) !== off, when: () => true });
add({ id: "view.theme", label: "Theme: system / light / dark", group: "View", icon: "theme", keys: "Ctrl+Shift+L", words: "dark mode", run: () => { const o = ["system", "light", "dark"]; settings.set("theme", o[(o.indexOf(settings.get("theme")) + 1) % 3]); toast(`Theme: ${settings.get("theme")}`) }, when: () => true });
add({ id: "view.ribbon", label: "Collapse ribbon", group: "View", icon: "ribbon", keys: "Ctrl+F1", run: () => settings.set("ribbonMin", !settings.get("ribbonMin")), checked: () => settings.get("ribbonMin"), when: () => true });
add({ id: "view.full", label: "Full screen", group: "View", icon: "full", run: () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(e => toast(`Full screen not available: ${e.message}`, "w")) }, checked: () => !!document.fullscreenElement, when: () => !!document.fullscreenEnabled || "Full screen is not available in this window" });
add({ id: "view.palette", label: "Command palette", group: "View", icon: "help", keys: "Ctrl+Shift+P", words: "search commands", run: () => shell.openPalette(), when: () => true, palette: false });
add({ id: "app.menu", label: "File menu", group: "View", keys: "Alt+F", run: () => shell.openAppMenu(), when: () => true, palette: false });
add({ id: "app.settings", label: "Settings", group: "Tools", icon: "settings", keys: "Ctrl+,", words: "preferences options", run: () => openSettings(), when: () => true });
add({ id: "app.keys", label: "Keyboard shortcuts", group: "Tools", icon: "keys", words: "customize keys", run: () => openSettings("keys"), when: () => true });

/* ---------- Help ---------- */
add({ id: "help.docs", label: "Documentation", group: "Help", icon: "help", keys: "F1", words: "manual guide", run: () => openHelp(), when: () => true });
add({ id: "help.start", label: "Getting started", group: "Help", icon: "book", run: () => openHelp("start"), when: () => true });
add({ id: "help.keys", label: "Shortcut reference", group: "Help", icon: "keys", run: () => openHelp("keys"), when: () => true });
add({ id: "help.equipment", label: "Equipment reference", group: "Help", icon: "equip", run: () => openHelp("equipment"), when: () => true });
add({ id: "help.control", label: "Control reference", group: "Help", icon: "control", words: "pid theory", run: () => openHelp("control"), when: () => true });
add({ id: "help.exams", label: "Exams help", group: "Help", icon: "exam", run: () => openHelp("exams"), when: () => true });
add({ id: "help.about", label: "About LoopLab", group: "Help", icon: "info", words: "version credits license", run: () => openHelp("about"), when: () => true });

export { faultsFor, faultable, sandbox };
