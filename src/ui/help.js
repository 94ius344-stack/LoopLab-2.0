/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* In-app documentation: a full-window page with topics, the equipment and shortcut references generated
   from the live data (palette, unit types, command registry), and About. Works offline. */
import { TYPES, FAULTS } from "../engine.js";
import { CHEMICALS, CHEM_GROUPS } from "../core/chemicals.js";
import { PROPS, NOT_MODELLED, GAS_NOTE } from "../core/materials.js";
import { ITEMS, SECTIONS } from "./library.js";
import { $ } from "./state.js";
import { esc } from "./symbols.js";
import { ico } from "./icons.js";
import { C, poke } from "./registry.js";

export const APP_VERSION = "2.0.0-beta.6";
const GH = "https://github.com/94ius344-stack", LI = "https://www.linkedin.com/in/nour-m-41aa40363/";
const k = id => { const s = C.keyOf(id); return s ? `<kbd>${esc(s)}</kbd>` : "" };
const cmd = (id, t) => `<button class="lnk" data-cmd="${id}">${esc(t || C.get(id).label)}</button>`;

const TOPICS = [
 ["start", "Getting started", "book", () => `<p class="lead">LoopLab is a process-control trainer: you draw a small plant, add instruments and controllers, then run it and watch how the loops behave.</p>
<h3>The window</h3><ul><li><b>Ribbon</b> (top): commands grouped by task. Selecting a valve, controller, pump or transmitter adds a tab with its own commands.</li>
<li><b>Panels</b> (left, right, bottom): Equipment, Project, Tags, Properties, Trends, Alarms, Events and more. Right-click a panel tab to move or hide it; drag the edges to resize. ${cmd("lay.reset")} restores the current layout.</li>
<li><b>Status bar</b> (bottom): project, save state, mode, process time, speed, alarms, checks, selection, zoom and the engine state.</li>
<li><b>Command palette</b> ${k("view.palette")}: type part of any command name. Commands that cannot run now are greyed and say why.</li></ul>
<h3>First steps</h3><ol><li>${cmd("file.new")} ${k("file.new")}, or open an example from the start screen.</li><li>Click equipment in the Equipment panel (or drag it onto the canvas). It is placed, not connected.</li><li>Click a unit to see its ports. Drag from its outlet (solid blue arrow) onto the next unit to lay a pipe. Release a pipe on empty canvas and it ends in a product.</li>
<li>Add a transmitter and drag it onto what it measures. Add a controller. Drag from the transmitter to the controller, then from the controller output OP to the valve. The controller is tuned when both links exist.</li><li>${cmd("sim.runMode")} ${k("sim.runMode")} checks the flowsheet and starts the process.</li></ol>
<p>New to control? ${cmd("learn.resume")} starts the first lesson.</p>`],
 ["build", "Building a flowsheet", "build", () => `<h3>Adding equipment</h3><p>Click an item in the Equipment panel to place it next to the selection, or drag it to where you want it. Nothing is connected automatically.</p>
<h3>Connecting</h3><ul><li>A solid blue arrow is an output, a hollow arrow is an input. Signal ports carry their name.</li><li>The selected unit shows its ports. Hold <kbd>Ctrl</kbd> to show the ports of every unit.</li><li>Release the line anywhere on a unit: the port that fits is used. Release it on an arrow to choose that port yourself.</li><li>Drag from one port to a matching one: outlet to inlet makes a pipe, signal output to signal input makes a signal line. You can also click one port, then the other.</li>
<li>Release a pipe from an outlet on empty canvas and it ends in a <b>product</b> there; from an inlet, it starts from a <b>feed</b>.</li><li>On a tank or drum you can release a pipe anywhere on the shell. Move nozzles, in Properties, shifts existing ones.</li><li>Transmitters have no pipe ports: drag a transmitter onto the vessel or pipe it measures (or select a pipe and use Measure in Properties).</li><li>To remove a link, click the pipe or signal line and press Delete.</li></ul>
<h3>Selecting</h3><ul><li>Click a unit; Ctrl+click or Shift+click adds to the selection.</li><li>Drag on empty canvas to draw a selection rectangle; it takes equipment and connections. The right or middle button moves the view. ${k("edit.selectAll")} selects everything.</li><li>Drag a selected unit to move the whole selection.</li></ul>
<h3>Editing</h3><p>${cmd("edit.copy")} ${k("edit.copy")}, ${cmd("edit.paste")} ${k("edit.paste")}, ${cmd("edit.duplicate")} ${k("edit.duplicate")} (pipes and signals between copied units come along; new tags are assigned), ${cmd("edit.rename")} ${k("edit.rename")}, ${cmd("edit.delete")} ${k("edit.delete")}. ${cmd("edit.undo")} ${k("edit.undo")} and ${cmd("edit.redo")} ${k("edit.redo")} cover every change in Build mode.</p>
<h3>Arranging</h3><p>With two or more units selected, the Arrange commands align edges or centres; with three or more, they space units evenly.</p>
<h3>Diagrams</h3><p>${cmd("file.newDraw")} opens a plain drawing: no data, no checks, no simulation. ${cmd("build.live")} turns it into a simulation when you want one.</p>
<h3>Design checks</h3><p>The Issues panel lists errors (which stop the simulation) and warnings, such as unconnected ports or a controller acting the wrong way. Click a line to select the unit.</p>`],
 ["control", "Loops and controllers", "control", () => `<h3>PID controller</h3><p>Positional PID on % of span: OP = I + Kc·e + D, integral I += Kc·e·dt/Ti, derivative on PV (no kick on set-point changes). Reverse acting: e = SP − PV; direct: e = PV − SP.</p>
<ul><li><b>New controller</b>: it has no set point and is in MAN. Enter SP yourself, then switch to AUTO; LoopLab never fills in a set point. Auto-tune sets only action, Kc and Ti.</li><li><b>MAN</b>: you set the output. With “SP tracks PV in MAN” on, the set point follows the measurement. It is on in the examples and off in a new controller, so that the set point you enter stays.</li><li><b>AUTO</b>: the controller moves the output to hold the set point.</li><li><b>CAS</b>: the set point comes from a master controller wired to the SP input.</li>
<li><b>Anti-windup</b>: when the output saturates, the integral is back-calculated so the output sits exactly at the limit.</li><li><b>Bad measurement</b>: the controller sheds to MAN.</li></ul>
<h3>Auto-tune</h3><p>${cmd("ctl.tune")} runs an open-loop bump test (±15 % output) on a copy of the plant, fits a first-order-plus-dead-time or integrating model, and applies SIMC rules (Skogestad 2003). A closed-loop check on a copy then reduces Kc if the overshoot is above 15 %. The running plant is not disturbed.</p>
<h3>Choosing the action</h3><p>If opening the valve raises the measurement, the controller must be reverse acting. A wrong action makes the loop run away; the design checks warn about it.</p>
<h3>Other blocks</h3><p>Hand station, ratio, sum/bias, gain, split range, high/low select, lead-lag and difference blocks build cascade, ratio, override and feed-forward schemes.</p>`],
 ["run", "Running the simulation", "run", () => `<p>${cmd("sim.runMode")} ${k("sim.runMode")} compiles and checks the flowsheet. ${cmd("sim.toggle")} ${k("sim.toggle")} starts and pauses the clock; ${cmd("sim.step")} ${k("sim.step")} advances a paused process by 1 s. Speeds 1×, 5× and 20× are available.</p>
<p>The engine solves a pressure–flow network every 0.1 s: pumps and compressors add head, valves and pipes take it, vessels hold inventory, energy and composition. Random noise uses a seeded generator, so a run can be replayed exactly (exams rely on this).</p>
<p>${cmd("sim.restart")} ${k("sim.restart")} returns the process to its start; ${cmd("sim.build")} ${k("sim.build")} goes back to editing.</p>
<p>If the engine meets an impossible state it stops and shows a red bar with the reason; return to Build mode to fix the flowsheet.</p>`],
 ["trends", "Trends, alarms and analysis", "trend", () => `<h3>Trends</h3><p>Pin a transmitter with ${cmd("u.trend")}. The trend window (2 to 30 minutes) is in Analysis and in Settings. ${cmd("an.csv")} writes the recorded values in engineering units.</p>
<h3>Alarms and events</h3><p>Transmitter limits raise alarms (shown in the Alarms panel and the status bar). The Events panel logs operator actions, mode changes, trips, faults and disturbances with process time.</p>
<h3>Performance</h3><p>The Performance panel computes, for each controller over the trend window: IAE, ISE, largest error, overshoot after the last set-point step, valve travel, output reversals and the share of time within ±2 % of the set point. ${cmd("an.pin")} keeps the current figures so later runs (for example after retuning) are compared against them.</p>`],
 ["events", "Disturbances, faults and history", "fault", () => `<p>In your own projects (not in lessons or exams) you can test the control system:</p>
<ul><li>${cmd("sim.events")}: build situations that are saved with the project. An event can wait for a time, a process condition or another event, and change values, cause or repair faults, switch utilities or write a message. What follows comes from the process.</li><li>Utilities (Simulation tab): switch off electrical power, instrument air or cooling water.</li>
<li>${cmd("sim.disturb")}: step an operating value such as a feed rate, supply pressure, temperature, valve opening or set point.</li>
<li>${cmd("sim.fault")}: make equipment fail now. Available faults: ${Object.values(FAULTS).map(f => esc(f.l)).join(", ")}. ${cmd("fault.repair")} or ${cmd("sim.repairAll")} clears them.</li>
<li>${cmd("sim.snapshot")} ${k("sim.snapshot")} keeps the whole process state. The History panel also keeps an automatic point every 10 s of process time (the last 5 minutes), so you can rewind after a mistake.</li></ul>`],
 ["learn", "Lessons and assignments", "lesson", () => `<p>${cmd("learn.lessons")} teach one idea at a time with a goal that LoopLab checks while you work. Every assignment names the lesson to take before it, and the end of a lesson leads to its assignment.</p>
<h3>Assignments</h3><p>${cmd("learn.asg")} are engineering problems. Each one says the goal, what is given, your task, what happens in the test and when you pass. You add instruments, controllers and signals. Any design that passes is right.</p>
<ol><li>Build and try things out. The plant on the screen is for experiments: overflowing it costs nothing, and you can pause it or ${cmd("sim.restart", "restart")} it.</li><li>${cmd("asg.test")} puts your design on a fresh plant, lets it settle and runs the same disturbances every time. Each requirement is achieved, just missed or not achieved, with the measured value and a trend.</li><li>${cmd("asg.watch")} runs that test in front of you. This is the best way to see why something went wrong.</li><li>Change the design and test again, as often as you like.</li></ol>
<h3>Trade-offs</h3><p>The result also shows how good the design is: how far the controlled values moved, how much the valves moved, how much they move when the signal is noisy, and how many parts you added. Your last 6 different designs stand side by side, with what became better and what became worse, and each can be opened again. These figures do not change pass or fail.</p>
<p>Stuck? ${cmd("asg.hint")} goes step by step, and ${cmd("asg.sol")} opens one design that passes. Your own design is kept on this computer. ${cmd("asg.project")} makes an ordinary project of it; ${cmd("asg.copy")} lets an instructor change the assignment and hand it out.</p>
<h3>What the test does not do</h3><p>It checks what the assignment asks, under the disturbances of the assignment, in LoopLab's simplified models. A design that passes is not proven safe for a real plant.</p>`],
 ["exams", "Assignments and exams", "exam", () => `<h3>For instructors</h3><p>An assignment states the problem and what the plant must achieve. How the student gets there is open.</p><ol><li>${cmd("exam.create")}. The open project becomes the starting plant; an example, a file or an empty plant also works. Or open a built-in assignment and choose ${cmd("asg.copy")}.</li><li><b>What is judged</b>: normally the design, see below.</li><li><b>Events</b> are the same as in your own projects. They make up the test.</li><li><b>Objectives</b> test any value: it stays between limits, ends there, reaches a target in time, varies little, recovers, or a total. Nothing else is judged.</li><li><b>Constraints</b> say what may be operated, added, rebuilt or not touched, with highest numbers and a budget if you want them. To let students rewire controllers you give out, allow changes to the plant and protect the process equipment.</li><li><b>Check</b> tests the plant as you give it out. An objective that is already achieved then asks nothing.</li><li>Give students the file and its code, such as LOOP-7K2M-Q4R, and add their result files in ${cmd("exam.grade")}.</li></ol>
<h3>How a design is judged</h3><ul><li>The design in the student's file is put on a fresh copy of your plant. Whatever your constraints do not allow is left out and listed.</li><li>The plant runs undisturbed until the loops are steady, 30 to 90 min of process time (unless it starts from its starting values), then your events run. Controllers in AUTO always begin with the output given with the plant, 50 % for added ones, so it does not matter at which moment the design was handed in. The same design gives the same result on every computer with the same LoopLab version.</li><li>An objective is <b>achieved</b> or <b>not achieved</b>. Within 10 % of what was asked it reads <b>just missed</b> and waits for your decision; it earns no points by itself.</li><li>A safety trip that does its job is not counted against the student. Overflow, rupture and an opened relief valve are.</li><li>If the simulation itself is in doubt (an invalid number, or a material balance more than 1 % off), LoopLab gives no verdict and says so.</li><li>In Review you see the student's explanation, change any verdict, and the score follows. LoopLab never marks the explanation.</li></ul>
<p>The test cannot see whether a design is elegant, economical or understood. Ask the student.</p>
<p><b>Draft with an AI assistant</b> writes a request for an assistant of your choice and checks the reply. LoopLab itself sends nothing. You must review the draft before it can be saved.</p>
<h3>For students</h3><ol><li>${cmd("exam.join")}, type the code and open the exam file.</li><li>Read what the plant must achieve and what you may do, enter your name, start.</li><li>Build, try, and test if your instructor allows it. Explain your design in the task panel.</li><li>${cmd("exam.finish")}, save the result file and hand it in.</li></ol>
<h3>The exam clock</h3><p>An assignment may have no time limit. Otherwise the clock measures real time from Start. It keeps running while the process is paused and while LoopLab is closed or reloaded; opening the exam again continues the same attempt with the same deadline.</p>
<h3>Judging the student's own run</h3><p>For operating exercises, and for exams made with earlier versions, the run itself is judged: every action is recorded and replayed. Time that is not run counts as not achieved, and “partly achieved” means at least half of what was asked. Older files keep their rules exactly.</p>
<h3>Operating cost</h3><p>Cost is calculated from simulated consumption at the instructor's prices. An assignment can set a limit for the whole run.</p>
<h3>What is protected, and what is not</h3><p>LoopLab works offline. The code is a checksum: it detects a file that was edited, damaged or belongs to another exam. Exam files are scrambled, <b>not encrypted</b>. Marking ignores any score written in a result file.</p><p>The clock and the one-attempt rule are kept on the student's computer. Setting the computer clock back gains nothing and is noted, but someone who clears the app's data, uses another computer or edits the stored record can get around them. Nothing shows who made a design. For an exam that counts, supervise the room.</p>`],
 ["files", "Saving and files", "save", () => `<ul><li>${cmd("file.save")} ${k("file.save")} writes the project to its file; the first time it asks where. ${cmd("file.saveAs")} ${k("file.saveAs")} picks a new file. Where the browser cannot write files directly, LoopLab downloads a copy and says so.</li>
<li>${cmd("file.open")} ${k("file.open")} opens .looplab and .json projects, including LoopLab 1.0 exports.</li><li><b>Examples</b> can be changed like any project: press Edit example or F6. Save keeps your version on this computer, and the example then opens with your changes. Restore original brings the first one back.</li><li>${cmd("file.saveLib")} keeps a project inside LoopLab on this computer.</li>
<li>Unsaved work is autosaved for recovery (Settings › Files). After a crash the start screen offers to recover it. Autosave is not a replacement for Save.</li>
<li>LoopLab asks before closing or replacing a project with unsaved changes.</li></ul>`],
 ["chem", "Material streams and pH", "disturb", chemHelp],
 ["equipment", "Equipment reference", "equip", equipment],
 ["keys", "Keyboard shortcuts", "keys", keysRef],
 ["about", "About", "info", aboutHTML]
];
function chemHelp() {
 return `<p class="lead">Every source is a <b>Material stream</b> (Equipment › Streams). Place it, choose a fluid, say whether you set the flow or the pressure, and add it. Double-click it, or use ${cmd("u.spec")}, to open the specification again.</p>
<h3>Source type</h3><ul><li><b>Fixed flow</b>: you set the flow; the pressure is calculated. This is an idealised source, not a pump. A control valve behind it can only hold the flow back.</li><li><b>Supply pressure</b>: you set the pressure; the flow follows from the equipment downstream. Use this when a valve or controller should set the flow.</li></ul>
<h3>Design and operating values</h3><p>The specification holds the design. While the plant runs, Properties changes only the operating flow, pressure or temperature; the fluid and the design stay. When they differ, Properties shows the design value and <b>Use design</b> returns to it.</p>
<h3>Products</h3><p>A product is a destination that holds a constant back pressure. The destination name is a label. Properties lists the sources whose pipes lead there; it does not calculate amounts.</p>
<h3>What is modelled</h3><ul>${PROPS.map(a => `<li><b>${a.l}</b>: ${a.d[0].toLowerCase() + a.d.slice(1)}.</li>`).join("")}<li><b>Temperature</b>, carried with the heat capacity through pipes, vessels, mixers and exchangers.</li></ul><p>With the default pH model, mixing gives a curve gentler than a real titration. Weak and strong acids behave alike: only the pH value counts.</p>
<h3>What is not modelled</h3><p>${NOT_MODELLED} Gas release and buffering are not modelled either. The pH values are representative values for the model (0–14), not measured values of the product. Where a solution is named, it only says what the property values are typical of. Hazard notes are reference information.</p><p>${GAS_NOTE}</p>
<h3>pH control</h3><ul><li>Use a <b>pH transmitter</b> (Sensors › pH) on the tank or pipe.</li><li><b>pH ctrl</b> (Control) is a PID controller with tag AIC. Enter its set point, for example pH 7. Reverse acting when the reagent raises the pH (caustic), direct when it lowers it (acid).</li><li>Drive a <b>dosing pump</b> (Movers): a positive-displacement pump whose flow is proportional to the controller output, or a control valve on a pressurised reagent feed.</li>
<li>For acid <i>and</i> caustic, use a <b>split range</b> block. For large flow changes add a flow loop in cascade.</li><li>Mix tanks give the residence time a pH loop needs; small volumes make pH loops hard to tune.</li></ul>
<h3>Fluids available</h3>${CHEM_GROUPS.map((g, i) => `<h4>${esc(g)}</h4><table class="ktab"><tr><th>Fluid</th><th>Formula</th><th>pH</th><th>cp kJ/kg·K</th><th>Values typical of</th><th>Hazard</th></tr>${Object.values(CHEMICALS).filter(c => c.g === i).map(c => `<tr><td>${esc(c.n)}</td><td>${esc(c.f || "—")}</td><td>${c.noPH ? "—" : c.pH}</td><td>${c.cp}</td><td class="g">${esc(c.sol || "—")}</td><td class="g">${esc(c.haz || "—")}</td></tr>`).join("")}</table>`).join("")}
<p>Example: <b>Neutralisation with a dosing pump</b> on the start screen (acid waste, caustic dosing pump on pH, level control on the outlet).</p>`
}
function equipment() {
 return `<p class="lead">Every item in the Equipment panel. Defaults can be changed in Properties.</p>` + SECTIONS.map(([h, list]) => `<h3>${esc(h[0] + h.slice(1).toLowerCase())}</h3><table class="ktab"><tr><th>Item</th><th>Type</th><th>Tag prefix</th><th>Faults</th></tr>${list.map(id => { const it = ITEMS[id], T = TYPES[it.t] || {}; const f = Object.values(FAULTS).filter(x => x.on === it.t).map(x => x.l).join(", ");
  return `<tr><td>${esc(it.l)}</td><td>${esc(T.n || it.t)}</td><td>${esc((it.p && it.p.pre) || T.pre || "—")}</td><td class="g">${esc(f || "—")}</td></tr>` }).join("")}</table>`).join("")
}
function keysRef() {
 const L = C.all().filter(c => C.keyOf(c.id)).sort((a, b) => (a.group || "").localeCompare(b.group || "") || a.label.localeCompare(b.label));
 return `<p class="lead">Current shortcuts, including any you changed. ${cmd("app.keys", "Change shortcuts")}. Shortcuts do not fire while you type in a text field, except Save, Open, New, Export, the command palette and Help.</p><table class="ktab"><tr><th>Command</th><th>Group</th><th>Keys</th></tr>${L.map(c => `<tr><td>${esc(c.label)}</td><td class="g">${esc(c.group || "")}</td><td>${k(c.id)}</td></tr>`).join("")}
<tr><td>Zoom the canvas</td><td class="g">View</td><td><kbd>Ctrl+wheel</kbd></td></tr><tr><td>Add to selection</td><td class="g">Edit</td><td><kbd>Ctrl+click</kbd> <kbd>Shift+click</kbd></td></tr><tr><td>Box select</td><td class="g">Edit</td><td><kbd>Shift+drag</kbd></td></tr></table>`
}
export function aboutHTML() {
 return `<div class="about"><h2>LoopLab</h2><p class="lead">Process Control Training &amp; Simulation · version ${APP_VERSION}</p>
<table class="kv2"><tr><th>Developer</th><td>Nour Mustafa</td></tr><tr><th>GitHub</th><td><a href="${GH}" target="_blank" rel="noopener">${GH.replace("https://", "")}</a></td></tr>
<tr><th>LinkedIn</th><td><a href="${LI}" target="_blank" rel="noopener">${LI.replace("https://www.", "")}</a></td></tr><tr><th>Email</th><td class="mu">Not provided</td></tr></table>
<h3>Copyright and licence</h3><p>© 2026 Nour Mustafa. All rights reserved. LoopLab is proprietary software; no open-source licence is granted.</p>
<h3>Credits</h3><p>IBM Plex Sans and IBM Plex Mono typefaces © IBM Corp., used under the SIL Open Font License 1.1. The fonts are bundled with LoopLab and load from this computer; LoopLab makes no network requests.</p>
<p>Controller tuning follows the SIMC rules of S. Skogestad (2003). Instrument tags follow the ISA-5.1 convention.</p></div>`
}

let topic = "start";
export function openHelp(t) { if (t) topic = t; $("page").dataset.kind = "help"; $("page").classList.add("on"); render(); poke() }
function render() {
 const T = TOPICS.find(x => x[0] === topic) || TOPICS[0];
 $("page").innerHTML = `<nav aria-label="Help topics"><button class="back" data-pclose>${ico("x")} Close help</button><h2>Help</h2>${TOPICS.map(([id, l, ic]) => `<button data-htopic="${id}" class="${id === T[0] ? "on" : ""}">${ico(ic)}${esc(l)}</button>`).join("")}</nav><div class="pc"><div class="doc">${T[0] === "about" ? "" : `<h1>${esc(T[1])}</h1>`}${T[3]()}</div></div>`;
 setTimeout(() => poke(), 0)
}
$("page").addEventListener("click", e => {
 if ($("page").dataset.kind !== "help") return;
 if (e.target.closest("[data-pclose]")) { $("page").classList.remove("on"); poke(); return }
 const b = e.target.closest("[data-htopic]"); if (b) { topic = b.dataset.htopic; render(); $("page").querySelector(".pc").scrollTop = 0; return }
 if (e.target.closest("[data-cmd]")) { const id = e.target.closest("[data-cmd]").dataset.cmd; if (!id.startsWith("help.") && id !== "app.keys") $("page").classList.remove("on") }
}, true);
