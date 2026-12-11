/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Settings Center: a full-window page with categories. Every control here changes a stored setting that the
   app really uses (storage/settings.js); nothing is decorative. Also: keyboard shortcut editor, settings
   import/export, the in-app project library, and the page-level effects of appearance settings. */
import { SCHEMA } from "../storage/settings.js";
import { normCombo, comboOf } from "../app/commands.js";
import { ui, $, settings, sanitize } from "./state.js";
import { esc } from "./symbols.js";
import { ico } from "./icons.js";
import { C, poke } from "./registry.js";
import { toast, confirmM, modal, loadMine, saveMine, openSheet } from "./sheets.js";
import { saveTextAs, openText, recents, recovery, guardUnsaved } from "./files.js";
import { aboutHTML } from "./help.js";
import { UNITS, PRESETS, usePreset, matchPreset, un } from "./units.js";

const CATS = [["general", "General", "settings"], ["appearance", "Appearance", "theme"], ["workspace", "Workspace", "layout"], ["simulation", "Simulation", "run"], ["engineering", "Engineering", "control"], ["files", "Files and storage", "save"], ["learning", "Learning", "lesson"], ["exams", "Exams", "exam"], ["keys", "Keyboard shortcuts", "keys"], ["about", "About", "info"]];
let cat = "general", filter = "", recording = null, kmsg = "";
const SEG = (k, opts) => `<div class="segw" data-set="${k}">${opts.map(([v, l]) => `<button data-v="${v}"${settings.get(k) === v ? ' class="on"' : ""}>${l}</button>`).join("")}</div>`;
const SWT = k => `<button class="sw${settings.get(k) ? " on" : ""}" data-sw-set="${k}" role="switch" aria-checked="${!!settings.get(k)}" aria-label="${k}"></button>`;
const row = (t, d, c, cls) => `<div class="srow${cls ? " " + cls : ""}"><div><b>${t}</b>${d ? `<span>${d}</span>` : ""}</div>${c}</div>`;

function body() {
 switch (cat) {
  case "general": return row("When LoopLab starts", "Open the start screen, reopen the last project, or start a new one.", SEG("startup", [["home", "Start screen"], ["last", "Last project"], ["blank", "New project"]])) +
   row("Ask before closing unsaved work", "When you close, open another project or leave LoopLab with changes not saved.", SWT("confirmClose")) +
   row("Confirm before deleting", "Ask before deleting several units, clearing the flowsheet, or removing saved items.", SWT("confirmDelete"));
  case "appearance": return row("Theme", "System follows Windows.", SEG("theme", [["system", "System"], ["light", "Light"], ["dark", "Dark"]])) +
   row("Interface size", "Scales the whole window.", SEG("uiScale", [[90, "90%"], [100, "100%"], [110, "110%"], [125, "125%"]])) +
   row("Density", "Compact uses smaller text, tighter rows and narrower panels, so more of the window is flowsheet.", SEG("density", [["standard", "Standard"], ["compact", "Compact"]])) +
   row("Typeface", "IBM Plex (bundled) or the Windows system fonts.", SEG("font", [["plex", "IBM Plex"], ["system", "System"]])) +
   row("Reduce motion", "Stops blinking and animated highlights.", SEG("reduceMotion", [["system", "System"], ["on", "On"], ["off", "Off"]]));
  case "workspace": return row("Drawing grid", "Dots on the flowsheet in Build mode.", SWT("grid")) +
   row("Grid spacing", "", SEG("gridStep", [[10, "Fine"], [20, "Normal"], [40, "Wide"]])) +
   row("Snap when moving", "Equipment moves in steps of this many units.", SEG("snapStep", [[1, "Off"], [5, "5"], [10, "10"], [20, "20"]])) +
   row("Alignment guides", "Lines appear when equipment you move is level with other equipment.", SWT("guides")) +
   row("Connection points", "The selected unit always shows its ports. Every unit shows them while Ctrl is held, or always.", SEG("ports", [["ctrl", "While Ctrl is held"], ["always", "Always"]])) +
   row("Dragging on empty canvas", "Draws a selection rectangle, or moves the view. The middle and right buttons always move the view; Shift+drag always selects.", SEG("canvasDrag", [["select", "Selects"], ["pan", "Moves the view"]])) +
   row("Equipment tags", "", SWT("showTags")) +
   row("Live values at equipment", "", SWT("showValues")) +
   row("Flow on pipes", "", SWT("showFlows")) +
   row("Fluid and destination names", "", SWT("showFluids")) +
      row("Switch layout with the mode", "Build mode uses the Build layout, Run mode the Simulation layout, lessons and exams the Learning layout.", SWT("autoLayout")) +
   row("Collapse the ribbon", "Show only the ribbon tabs; click a tab to open it.", SWT("ribbonMin")) +
   row("Mouse wheel", "Zoom with Ctrl+wheel (wheel scrolls the view), or zoom with the wheel alone.", SEG("wheelZoom", [["ctrl", "Ctrl+wheel zooms"], ["always", "Wheel zooms"]])) +
   row("Layouts", "Choose a layout, or restore every layout to its default panels and sizes.", `<div class="btns" style="margin:0"><button data-cmd="lay.build">Build</button><button data-cmd="lay.simulation">Simulation</button><button data-cmd="lay.analysis">Analysis</button><button data-cmd="lay.learning">Learning</button><button data-sact="layreset">Reset all</button></div>`);
  case "simulation": return row("Speed when a project opens", "", SEG("speed", [[1, "1×"], [5, "5×"], [20, "20×"]])) +
   row("Trend window", "How much history the trend and the Performance panel cover.", SEG("trendWindow", [[120, "2 min"], [300, "5 min"], [600, "10 min"], [1800, "30 min"]])) +
   row("Pause when a trip or ESD activates", "In Run mode, the clock stops so you can look at what happened.", SWT("pauseOnTrip")) +
   row("Alarm horn", "Sound while there are new alarms. Acknowledge or Silence stops it.", SWT("alarmSound"));
  case "engineering": { const U = (k, t, d) => row(t, d, SEG(k, Object.entries(UNITS[k]).map(([v, [l]]) => [v, l])));
   return `<h3 class="ssub">Units</h3>` + row("Set of units", `What LoopLab shows and what you type in. The model always calculates in L/s, bar, °C and kW, so projects, lessons and exams are the same in any unit. Default: bar, L/s, °C.${settings.get("units") === "custom" ? " Now: your own choice below." : ""}`, SEG("units", Object.entries(PRESETS).map(([k, p]) => [k, p.l])), "stk") +
   U("uPres", "Pressure", "Gauge pressure shows g (barg, psig, kg/cm²g); differences and pump head show the plain unit.") +
   U("uFlow", "Flow", "Volume flow. Every fluid is taken as 1 kg per litre.") +
   U("uTemp", "Temperature", "") +
   U("uPower", "Heat duty", "") +
   U("uVol", "Volume", "Contents of vessels and pipes.") +
   row("Not converted", "Level, valve opening, controller output and composition stay in %, pH in pH, concentrations in mol/L, time in s, sizes of tanks in m and m². The event builder, the field crew's reports, lessons, assignment texts and the accuracy study stay in bar, L/s and °C.", `<span class="sval">—</span>`) +
   `<h3 class="ssub">Display</h3>` +
   row("Displayed precision", `Decimals shown on the flowsheet, Properties, tags and trends. Example: ${["12.3", "12.35", "12.346"][settings.get("precision") + 1]} ${un("T")}. Values typed in are kept exactly.`, SEG("precision", [[-1, "Fewer"], [0, "Standard"], [1, "More"]])) +
   row("Tag convention", "ISA-5.1 style, assigned automatically: measured variable + function + loop number (LT-101, LIC-101, LV-101). Rename any tag with F2.", `<span class="sval">ISA-5.1</span>`) }
  case "files": { const lib = loadMine().length, rc = recovery.load();
   return row("Autosave for recovery", "Unsaved work is copied to this computer at this interval, so it can be recovered after a crash. It is not a substitute for Save.", SEG("autosave", [[0, "Off"], [30, "30 s"], [60, "1 min"], [300, "5 min"]])) +
    row("Recent projects listed", "", SEG("recentMax", [[5, "5"], [10, "10"], [20, "20"]])) +
    row("Recent list", `${recents.list().length} entries. Clearing does not delete any project.`, `<button data-sact="recclear">Clear list</button>`) +
    row("Recovery data", rc ? `Unsaved “${esc(rc.name)}” from ${esc(new Date(rc.t).toLocaleString())}.` : "None.", rc ? `<button data-sact="rcvdel" class="bad">Discard</button>` : `<span class="sval">—</span>`) +
    row("Project library", `${lib} project${lib === 1 ? "" : "s"} kept inside LoopLab on this computer (Save to library, and projects saved by earlier versions).`, `<button data-sact="library"${lib ? "" : " disabled"}>Manage…</button>`) +
    row("Where files are saved", "You choose the folder in the Save dialog; LoopLab remembers the last folder for projects, exams and CSV files separately.", `<span class="sval">Your choice</span>`) }
  case "learning": return row("Learning progress", "Completed lessons, best scores and your designs for the assignments, kept on this computer.", `<button data-cmd="learn.reset" class="bad">Reset progress…</button>`) +
   row("Lessons and assignments", "Open the lists.", `<div class="btns" style="margin:0"><button data-cmd="learn.lessons">Lessons</button><button data-cmd="learn.asg">Assignments</button></div>`);
  case "exams": return row("Your name for exams", "Filled in when you join an exam. You can still change it there.", `<input id="setName" maxlength="40" value="${esc(settings.get("studentName"))}" autocomplete="name">`) +
   row("Exams on this computer", "Exams you created and their graded results.", `<button data-cmd="exam.manage">Manage exams…</button>`) +
   row("About exam security", "Exam files are scrambled, not encrypted. The code is a checksum that detects edited or mismatched files. Grading replays the student's actions; it does not trust the score in the file.", "");
  case "keys": return keysHTML();
  case "about": return aboutHTML()
 }
 return ""
}
const hasDefaults = c => Object.values(SCHEMA).some(s => s.cat === c);
function render() {
 const T = CATS.find(c => c[0] === cat);
 $("page").innerHTML = `<nav aria-label="Settings categories"><button class="back" data-pclose>${ico("x")} Close settings</button><h2>Settings</h2>${CATS.map(([id, l, ic]) => `<button data-cat="${id}" class="${id === cat ? "on" : ""}">${ico(ic)}${l}</button>`).join("")}</nav>
<div class="pc"><div><h1>${T[1]}</h1><div class="sets">${body()}</div>
${cat !== "about" ? `<div class="pbtns">${hasDefaults(cat) ? `<button data-sact="catreset">Restore defaults for ${T[1].toLowerCase()}</button>` : ""}<span class="sp"></span><button data-sact="export">Export settings…</button><button data-sact="import">Import settings…</button><button data-sact="allreset" class="bad">Restore all defaults…</button></div>` : ""}</div></div>`;
 if (cat === "keys") { const f = $("kfil"); if (f && document.activeElement !== f && !recording) { /* keep focus where the user is */ } }
}
export function openSettings(c) { if (c) cat = c; recording = null; kmsg = ""; $("page").dataset.kind = "settings"; $("page").classList.add("on"); render(); poke() }
export function closePage() { recording = null; $("page").classList.remove("on"); poke() }
$("page").addEventListener("click", e => {
 if ($("page").dataset.kind !== "settings") return;
 if (e.target.closest("[data-pclose]")) return closePage();
 const c = e.target.closest("[data-cat]"); if (c) { cat = c.dataset.cat; recording = null; kmsg = ""; render(); $("page").querySelector(".pc").scrollTop = 0; return }
 const seg = e.target.closest("[data-set] button"); if (seg) { const k = seg.parentElement.dataset.set, raw = seg.dataset.v; if (k === "units") usePreset(raw); else { settings.set(k, typeof SCHEMA[k].def === "number" ? +raw : raw); if (UNITS[k]) settings.set("units", matchPreset()) } render(); return }
 const sw = e.target.closest("[data-sw-set]"); if (sw) { const k = sw.dataset.swSet; settings.set(k, !settings.get(k)); render(); return }
 const a = e.target.closest("[data-sact]"); if (a) sact(a.dataset.sact);
 const k = e.target.closest("[data-kact]"); if (k) kact(k.dataset.kact, k.dataset.id);
 if (e.target.closest("[data-cmd]")) setTimeout(render, 50)
});
$("page").addEventListener("change", e => { if (e.target.id === "setName") { if (!settings.set("studentName", e.target.value.trim())) { toast("Names cannot contain < or >", "w"); e.target.value = settings.get("studentName") } else toast("Saved") } });
$("page").addEventListener("input", e => { if (e.target.id === "kfil") { filter = e.target.value; const pos = e.target.selectionStart; render(); const f = $("kfil"); f.focus(); f.setSelectionRange(pos, pos) } });
async function sact(a) {
 if (a === "catreset") { settings.reset(cat); toast(`${CATS.find(c => c[0] === cat)[1]}: defaults restored`); render() }
 else if (a === "allreset") confirmM("Restore all defaults?", "Every setting, including your keyboard shortcuts, goes back to its default. Projects, progress and exams are not affected.", "Restore defaults", () => { settings.reset(); toast("All settings restored to defaults"); render() });
 else if (a === "export") { const r = await saveTextAs("looplab-settings.json", settings.exportText(), [{ description: "LoopLab settings", accept: { "application/json": [".json"] } }], "looplab-settings"); if (r.ok) toast(r.download ? `Download started: ${r.name}` : `Settings saved to ${r.name}`); else if (!r.cancelled) toast(`Could not save: ${r.error}`, "w") }
 else if (a === "import") { let f; try { f = await openText([{ description: "LoopLab settings", accept: { "application/json": [".json"] } }], false, "looplab-settings") } catch (e) { toast(e.message, "w"); return } if (!f || !f[0]) return;
  const r = settings.importText(f[0].text); if (!r.ok) { modal(`<h3>Could not import settings</h3><p class="msg">${esc(r.error)}</p><div class="btns"><button data-mclose class="on">OK</button></div>`); return }
  toast(`Imported ${r.applied} setting${r.applied === 1 ? "" : "s"}${r.ignored ? ` · ${r.ignored} not recognised` : ""}`); render() }
 else if (a === "layreset") { import("../app/layout.js").then(m => { m.createLayouts(localStorage).resetAll(); import("./shell.js").then(s => { s.applyLayout(); toast("All layouts reset") }) }) }
 else if (a === "recclear") { recents.clear(false); toast("Recent list cleared"); render(); poke() }
 else if (a === "rcvdel") confirmM("Discard recovery data?", "The autosaved copy of unsaved work is deleted. This cannot be undone.", "Discard", () => { recovery.clear(); toast("Recovery data discarded"); render(); poke() });
 else if (a === "library") libraryM()
}

/* ---------- project library (in-app storage) ---------- */
export function libraryM() {
 const m = loadMine();
 modal(`<h3>Project library</h3><p class="msg">Projects kept inside LoopLab on this computer.</p>${m.length ? `<table class="exT">${m.map((x, i) => `<tr><td><b>${esc(x.name)}</b></td><td class="n">${esc(new Date(x.t).toLocaleString())}</td><td class="b"><button data-libo="${i}">Open</button><button data-libd="${i}" class="bad">Delete</button></td></tr>`).join("")}</table>` : `<p class="mu">The library is empty.</p>`}<div class="btns"><button data-mclose>Close</button></div>`); $("mbx").classList.add("wide")
}
$("mbx").addEventListener("click", e => {
 const o = e.target.closest("[data-libo]"), d = e.target.closest("[data-libd]"); if (!o && !d) return; const m = loadMine();
 if (o) { const x = m[+o.dataset.libo]; if (!x) return; $("modal").classList.remove("on"); closePage(); guardUnsaved(() => { let r; try { r = sanitize(JSON.parse(x.data)) } catch (_) { toast("This library entry is damaged and cannot be opened", "w"); return } openSheet(r.f, "build"); const en = recents.touch({ kind: "library", ref: x.name, name: x.name }); ui.file = { kind: "library", ref: x.name, name: x.name, recentId: en.id }; poke() }, "opening another project") }
 if (d) { const i = +d.dataset.libd, x = m[i]; if (!x) return; confirmM(`Delete “${x.name}” from the library?`, "The project is removed from this computer. This cannot be undone.", "Delete", () => { const n = loadMine(); const j = n.findIndex(y => y.name === x.name && y.t === x.t); if (j >= 0) n.splice(j, 1); if (saveMine(n)) { toast(`Deleted “${x.name}”`); libraryM() } else toast("Storage is blocked; nothing was deleted", "w") }) }
});

/* ---------- keyboard shortcuts ---------- */
function keysHTML() {
 const all = C.all().filter(c => c.palette !== false || c.keys).filter(c => !c.id.startsWith("add.") && !c.id.startsWith("fault.") || C.keyOf(c.id));
 const q = filter.toLowerCase(), L = all.filter(c => !q || `${c.label} ${c.group} ${C.keyOf(c.id)}`.toLowerCase().includes(q)).sort((a, b) => (a.group || "").localeCompare(b.group || "") || a.label.localeCompare(b.label));
 const cf = C.conflicts(), inCf = new Set(cf.flatMap(x => x.ids)), ov = settings.get("shortcuts");
 return `<p class="lead">Click Change, then press the new keys. Shortcuts never fire while you type in a text field, except Save, Open, New, Export, the command palette and Help.</p>
${cf.length ? `<div class="errs">${cf.map(x => `${esc(x.combo)} is used by ${x.ids.map(i => "“" + esc(C.get(i).label) + "”").join(" and ")}`).join("<br>")}. Only the first one runs. Change one of them.</div>` : ""}
${kmsg ? `<div class="errs">${kmsg}</div>` : ""}
<input class="kfil" id="kfil" placeholder="Filter commands or keys" value="${esc(filter)}" aria-label="Filter shortcuts">
<table class="ktab"><tr><th>Command</th><th>Group</th><th>Shortcut</th><th></th></tr>${L.map(c => { const k = C.keyOf(c.id), rec = recording === c.id, changed = c.id in ov;
  return `<tr class="${inCf.has(c.id) ? "cf" : ""}"><td>${esc(c.label)}</td><td class="g">${esc(c.group || "")}</td><td class="k">${rec ? `<span class="rec" data-rec="1">Press keys… (Esc cancels)</span>` : k ? `<kbd>${esc(k)}</kbd>` : `<span class="mu">—</span>`}${changed && !rec ? ` <span class="mu">(changed)</span>` : ""}</td><td class="a">${rec ? `<button data-kact="cancel">Cancel</button>` : `<button data-kact="rec" data-id="${c.id}">Change</button>${k ? `<button data-kact="none" data-id="${c.id}">Remove</button>` : ""}${changed ? `<button data-kact="def" data-id="${c.id}">Default</button>` : ""}`}</td></tr>` }).join("")}</table>
<div class="pbtns"><button data-kact="alldef">Restore default shortcuts</button></div>`
}
function setKey(id, combo) { const o = { ...settings.get("shortcuts") }; const c = C.get(id); if (normCombo(c.keys || "") === normCombo(combo)) delete o[id]; else o[id] = combo; settings.set("shortcuts", o) }
function kact(a, id) {
 kmsg = "";
 if (a === "rec") recording = id; else if (a === "cancel") recording = null;
 else if (a === "none") setKey(id, ""); else if (a === "def") { const o = { ...settings.get("shortcuts") }; delete o[id]; settings.set("shortcuts", o); const k = C.keyOf(id), other = k && C.all().find(c => c.id !== id && C.keyOf(c.id) === k); if (other) kmsg = `${esc(k)} is also used by “${esc(other.label)}”.` }
 else if (a === "alldef") { settings.set("shortcuts", {}); toast("Default shortcuts restored") }
 render()
}
document.addEventListener("keydown", e => {
 if (!recording || !$("page").classList.contains("on")) return;
 const combo = comboOf(e); if (!combo) return; e.preventDefault(); e.stopImmediatePropagation();
 if (combo === "Escape") { recording = null; render(); return }
 const r = C.checkKey(recording, combo); const id = recording; recording = null;
 if (!r.ok && r.clash) { kmsg = `${esc(combo)} was used by “${esc(C.get(r.clash).label)}”; that command now has no shortcut.`; setKey(r.clash, ""); setKey(id, combo) }
 else if (!r.ok) kmsg = `${esc(combo)}: ${esc(r.reason)}.`;
 else setKey(id, combo);
 render()
}, true);

/* ---------- page-level effects of settings ---------- */
export function bindPageSettings(doc = document, win = window) {
 const apply = () => {
  const root = doc.documentElement, rm = settings.get("reduceMotion");
  root.classList.toggle("nogrid", !settings.get("grid"));
  root.classList.toggle("rm", rm === "on" || (rm === "system" && !!(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches)));
  root.classList.toggle("compact", settings.get("density") === "compact");
  for (const [c, k] of [["no-tag", "showTags"], ["no-val", "showValues"], ["no-flow", "showFlows"], ["no-mat", "showFluids"]]) root.classList.toggle(c, !settings.get(k));
  const gp = doc.getElementById("gp"), gs = settings.get("gridStep"); if (gp) { gp.setAttribute("width", gs); gp.setAttribute("height", gs) }
  root.classList.toggle("sysfont", settings.get("font") === "system");
  const z = settings.get("uiScale") / 100; root.style.zoom = z === 1 ? "" : String(z);
 };
 apply(); settings.subscribe(apply); return apply
}
/** Old entry point (Phase 4): opens the Settings Center. */
export const settingsM = () => openSettings();
