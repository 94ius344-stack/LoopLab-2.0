/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The application shell: ribbon (with contextual tabs), File menu, quick-access bar, docked panels with
   resizable splitters and four layouts, status bar, tooltips, context menus, command palette and the
   central keyboard handler. Everything a button does is a command in the registry (cmds.js). */
import { TYPES, FAULTS, unitBy, faultsFor } from "../engine.js";
import { comboOf, TYPING_SAFE } from "../app/commands.js";
import { PANELS, DOCKS, LIMITS, createLayouts, toggle as lToggle, show as lShow, move as lMove, front as lFront, resize as lResize, isShown, dockOf } from "../app/layout.js";
import { ui, $, settings } from "./state.js";
import { C, ctx, onPoke, poke, WHY } from "./registry.js";
import { ico } from "./icons.js";
import { SHOWN } from "./library.js";
import { esc } from "./symbols.js";
import { popAt } from "./toolbar.js";
import { drawTrend } from "./sim.js";
import { renderExplorer, renderMetrics, renderHistory, renderSimInfo } from "./panels.js";
import { renderTags, renderDock, renderEvents, renderChecks } from "./dock.js";
import { recents, openRecent, autosavedAt } from "./files.js";
import { exampleCopy, toast } from "./sheets.js";
import { scn, editable } from "./access.js";

/* ---------- ribbon definition ---------- */
const g = (t, ...items) => ({ t, items });
const L = id => [id, "L"];
/* Each tab shows only where its commands mean something: the start screen, a drawing, Build, Run, a lesson, an exam. */
const RIBBON = [
 { id: "start", t: "Home", show: x => !x.open, groups: [g("Project", L("file.new"), L("file.newDraw"), L("file.open"), L("file.library"), "file.paste"), g("Learning", L("learn.resume"), L("learn.lab"), L("learn.lessons"), L("learn.asg")), g("Student", L("exam.join")), g("Instructor", L("exam.create"), L("exam.manage"), L("exam.grade")), g("Window", "view.theme", "view.compact", "app.settings")] },
 { id: "home", t: "Home", show: x => x.open && !x.exam, groups: [g("Project", L("file.new"), L("file.open"), L("file.save"), "file.saveAs", "file.export", "file.close"), g("Edit", "edit.undo", "edit.redo", "edit.delete", "edit.copy", "edit.paste", "edit.duplicate"), g("Mode", L("sim.build"), L("sim.runMode")), g("Problem", L("proj.brief"), L("sim.events")), g("Assignment", L("exam.create")), g("View", "view.fit", "view.reset", "view.zoomIn", "view.zoomOut")] },
 { id: "build", t: "Build", show: x => x.open && (x.build || editable()), groups: [g("Sheet", L("build.live"), "build.draw"), g("Equipment", ...SHOWN.map(i => `build.sec.${i}`)), g("Instruments & control", L("build.sensor"), L("build.pid"), L("build.trip")), g("Sketch", L("ink.pen"), "ink.erase", "ink.clear"), g("Edit", "edit.copy", "edit.cut", "edit.paste", "edit.duplicate", "edit.flip", "edit.rename", "edit.selectAll", "edit.delete"), g("Arrange", "arr.left", "arr.center", "arr.right", "arr.top", "arr.middle", "arr.bottom", "arr.distH", "arr.distV"), g("Check", L("build.check"), L("build.clear"))] },
 { id: "sim", t: "Simulation", show: x => x.open && !x.draw, groups: [g("Mode", L("sim.build"), L("sim.runMode")), g("Run", L("sim.toggle"), "sim.step", "sim.restart"), g("Speed", "sim.speed1", "sim.speed5", "sim.speed20"), g("Events", L("sim.events"), L("sim.disturb"), L("sim.fault"), "sim.repairAll"), g("Utilities", "util.power", "util.air", "util.cw"), g("History", L("sim.snapshot"), "sim.history"), g("Model", L("sim.model"))] },
 { id: "control", t: "Control", show: x => x.sim || (x.build && x.type === "pid"), groups: [g("Controller", L("ctl.man"), L("ctl.auto"), L("ctl.cas"), "ctl.sp", "ctl.op"), g("Tuning", L("ctl.tune"), "ctl.tuning", "ctl.reverse", "ctl.direct"), g("Plant", L("ctl.allAuto")), g("Safety", L("safe.esd"), "safe.resetTrips"), g("Alarms", L("alm.ack"), "safe.alarms", "alm.set", "alm.horn")] },
 { id: "analysis", t: "Analysis", show: x => x.sim, groups: [g("Trends", L("an.trends"), "an.events", "an.clearTrend"), g("Trend window", "an.win120", "an.win300", "an.win600", "an.win1800"), g("Performance", L("an.metrics"), "an.pin", "an.unpin"), g("Data", L("an.csv"), "an.siminfo", "sim.history")] },
 { id: "learn", t: "Learning", show: x => x.task, groups: [g("Learn", L("learn.resume"), L("learn.lab"), L("learn.lessons"), L("learn.asg")), g("Current lesson", "learn.task", "learn.debrief", "learn.restart"), g("Progress", "learn.reset")] },
 { id: "assign", t: "Assignment", show: x => x.asg && !x.exam, groups: [g("Test", L("asg.test"), L("asg.watch"), L("asg.result")), g("Help", L("asg.hint"), L("asg.sol")), g("Design", L("asg.project"), L("asg.copy"), "asg.reset"), g("Learn", L("learn.asg"), L("learn.lessons"))] },
 { id: "examd", t: "Exam", show: x => x.exam && x.asg, groups: [g("Test", L("asg.test"), L("asg.watch"), L("asg.result")), g("Exam", L("exam.finish"), L("exam.result")), g("Help", "help.exams")] },
 { id: "exams", t: "Exam", show: x => x.exam && !x.asg, groups: [g("Exam", L("exam.finish"), L("exam.result")), g("Help", "help.exams")] },
 { id: "view", t: "View", show: x => x.open, groups: [g("Layout", L("lay.build"), L("lay.simulation"), L("lay.analysis"), L("lay.learning"), "lay.reset"), g("Panels", ...Object.keys(PANELS).map(p => `panel.${p}`)), g("Canvas", "view.zoomIn", "view.zoomOut", "view.fit", "view.grid", "view.snap", "view.guides", "view.ports"), g("Sketch", L("ink.pen"), "ink.erase", "ink.show", "ink.clear"), g("Labels", "view.tags", "view.values", "view.flows", "view.fluids"), g("Window", "view.compact", "view.theme", "view.ribbon", "view.full", "app.settings")] },
 { id: "help", t: "Help", groups: [g("Help", L("help.docs"), L("help.start"), "help.keys", "help.equipment", "help.control", "help.exams"), g("Settings", L("app.settings"), L("app.keys")), g("About", L("help.about"))] }
];
/** Tab to open when the current one no longer applies. */
const usual = x => !x.open ? "start" : x.asg ? x.exam ? "examd" : "assign" : x.exam ? "exams" : x.task ? "learn" : x.build ? "build" : "sim";
const place = x => !x.open ? "start" : x.asg ? x.exam ? "examd" : "asg" : x.exam ? "exam" : x.task ? "task" : x.draw ? "draw" : x.build ? "build" : "run";
const tabsFor = x => RIBBON.filter(T => !T.show || T.show(x));
const ITEM = g("Item", "u.props", "edit.rename", "edit.flip", "edit.larger", "edit.smaller", "edit.duplicate", "edit.delete");
const faultG = type => scn() ? null : g("Faults", ...Object.entries(FAULTS).filter(([, f]) => f.on === type).map(([k]) => `fault.${k}`), "fault.repair");
/** Contextual tab for the current selection, or null. */
function ctxTab(x) { const T = ctxOf(x); if (T) T.groups = T.groups.filter(Boolean); return T }
function ctxOf(x) {
 if (x.msel.length) return { id: "ctx", t: `Arrange (${x.msel.length + 1})`, groups: [g("Align", "arr.left", "arr.center", "arr.right", "arr.top", "arr.middle", "arr.bottom"), g("Space", "arr.distH", "arr.distV"), g("Edit", "edit.copy", "edit.duplicate", "edit.flip", "edit.larger", "edit.smaller", "edit.delete")] };
 const u = x.unit; if (!u) return null;
 if (u.type === "pid") return { id: "ctx", t: "Controller", groups: [g("Mode", L("ctl.man"), L("ctl.auto"), L("ctl.cas")), g("Set point", L("ctl.sp"), "ctl.op"), g("Tuning", L("ctl.tune"), "ctl.tuning", "ctl.reverse", "ctl.direct"), faultG("pid"), ITEM] };
 if (u.type === "valve") return { id: "ctx", t: "Valve", groups: [g("Characteristic", "v.lin", "v.eq"), g("Fail action", "v.fc", "v.fo"), g("Sizing", "v.size"), faultG("valve"), ITEM] };
 if (u.type === "pump" || u.type === "comp") return { id: "ctx", t: u.type === "pump" ? "Pump" : "Compressor", groups: [g("Operate", L("p.run"), "p.speed"), faultG(u.type), ITEM] };
 if (u.type === "cstr") return { id: "ctx", t: "Reactor", groups: [g("Stirrer", L("p.run"), "p.speed"), faultG("cstr"), ITEM] };
 if (u.type === "tx") return { id: "ctx", t: "Transmitter", groups: [g("Trend", L("u.trend")), g("Configure", "u.range", "u.reattach"), faultG("tx"), ITEM] };
 if (u.type === "feed" || u.type === "product") return { id: "ctx", t: TYPES[u.type].n, groups: [g("Stream", L("u.spec")), ...(u.type === "feed" ? [faultG("feed")] : []), ITEM] };
 if (faultsFor(u.type).length) return { id: "ctx", t: TYPES[u.type].n, groups: [faultG(u.type), ITEM] };
 return { id: "ctx", t: TYPES[u.type] ? TYPES[u.type].n : "Selection", groups: [ITEM] }
}

/* ---------- ribbon ---------- */
let tab = "start", lastCtx = "", lastPlace = "";
function btn(id, size) {
 const c = C.get(id); if (!c) { console.warn("ribbon: unknown command", id); return "" }
 return `<button class="rb ${size || "S"}" data-cmd="${id}">${ico(c.icon || "more")}<span>${esc(shortLabel(c))}</span></button>`
}
const shortLabel = c => c.short || c.label.replace(/ panel$/, "").replace(/…$/, "…").replace(/^Trend window /, "");
function groupHTML(G) {
 let h = "", col = [];
 const flush = () => { if (col.length) { h += `<div class="rcol">${col.join("")}</div>`; col = [] } };
 for (const it of G.items) { if (Array.isArray(it)) { flush(); h += btn(it[0], "L") } else { col.push(btn(it)); if (col.length === 3) flush() } }
 flush(); return `<div class="rg"><div class="rgb">${h}</div><div class="rgl">${esc(G.t)}</div></div>`
}
/* The ribbon scrolls sideways with the wheel; its edge fades while there is more to the right. */
function moreRibbon() { const b = $("rbody"); b.classList.toggle("more", b.scrollLeft + b.clientWidth < b.scrollWidth - 4) }
$("rbody").addEventListener("wheel", e => { if (!e.deltaX && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) { e.preventDefault(); e.currentTarget.scrollLeft += e.deltaY } }, { passive: false });
$("rbody").addEventListener("scroll", moreRibbon); window.addEventListener("resize", moreRibbon);
const key = (x, sig) => `${place(x)}|${tabsFor(x).map(T => T.id)}|${sig}`;
function renderRibbon() {
 const x = ctx(), ct = ctxTab(x), sig = ct ? ct.t + "|" + ct.groups.map(G => G.items.join()).join("/") : "";
 const vis = tabsFor(x), p = place(x); if (p !== lastPlace) { if (lastPlace && tab !== "view" && tab !== "help" && !(tab === "home" && x.open && lastPlace !== "start")) tab = usual(x); lastPlace = p }
 if ((!ct && tab === "ctx") || (tab !== "ctx" && !vis.some(T => T.id === tab))) tab = usual(x);
 $("rtabs").innerHTML = vis.map(T => `<button role="tab" data-tab="${T.id}" class="${tab === T.id ? "on" : ""}" aria-selected="${tab === T.id}">${T.t}</button>`).join("") + (ct ? `<button role="tab" data-tab="ctx" class="ctx${tab === "ctx" ? " on" : ""}" aria-selected="${tab === "ctx"}">${esc(ct.t)}</button>` : "") + `<button class="rmin" data-cmd="view.ribbon" title="Collapse the ribbon (Ctrl+F1)">${ico(settings.get("ribbonMin") ? "ribbon" : "ribbon")}</button>`;
 const T = tab === "ctx" ? ct : RIBBON.find(t => t.id === tab);
 $("rbody").innerHTML = T.groups.map(groupHTML).join(""); lastCtx = key(x, sig); refresh(); moreRibbon()
}
$("rtabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (!b) return; if (settings.get("ribbonMin") && tab === b.dataset.tab) { settings.set("ribbonMin", false) } tab = b.dataset.tab; renderRibbon() });
$("rtabs").addEventListener("dblclick", e => { if (e.target.closest("[data-tab]")) settings.set("ribbonMin", !settings.get("ribbonMin")) });

/** Updates enabled / checked state of every command button on screen. Cheap; runs often. */
export function refresh() {
 const x = ctx(), ct = ctxTab(x), sig = ct ? ct.t + "|" + ct.groups.map(G => G.items.join()).join("/") : "";
 if (key(x, sig) !== lastCtx) { renderRibbon(); return }
 document.querySelectorAll("[data-cmd]").forEach(b => {
  const id = b.dataset.cmd, s = C.state(id, x); const dis = !s.enabled;
  if (b.getAttribute("aria-disabled") !== String(dis)) { b.setAttribute("aria-disabled", String(dis)); b.classList.toggle("dis", dis) }
  if (b.classList.contains("rb") || b.closest(".qa")) b.classList.toggle("on", s.checked);
  if (id === "sim.toggle") { const i = b.querySelector("svg"); const want = x.running ? "pause" : "play"; if (i && b.dataset.ic !== want) { b.dataset.ic = want; i.outerHTML = ico(want); const sp = b.querySelector("span"); if (sp) sp.textContent = x.running ? "Pause" : "Run" } }
 });
 $("ribbon").classList.toggle("min", !!settings.get("ribbonMin"));
}

/* ---------- running commands from buttons ---------- */
export function runCmd(id, from) {
 const x = ctx(), r = C.run(id, x);
 if (!r.ok && from !== "silent") toast(r.reason, "w");
 Promise.resolve(r.value).catch(e => { console.error(e); toast(`Something went wrong: ${e.message || e}`, "w") }).finally(() => poke());
 return r
}
document.addEventListener("click", e => {
 const b = e.target.closest("[data-cmd]"); if (!b || b.closest("#cmdp")) return;
 e.preventDefault(); hideTip(); document.querySelectorAll(".pop").forEach(p => p.classList.remove("on"));
 if (b.getAttribute("aria-disabled") === "true" || b.disabled) { const s = C.state(b.dataset.cmd, ctx()); if (s.reason) toast(s.reason, "w"); return }
 runCmd(b.dataset.cmd)
});

/* ---------- tooltips ---------- */
let tipT = 0;
function hideTip() { clearTimeout(tipT); $("tip").classList.remove("on") }
document.addEventListener("mouseover", e => {
 const b = e.target.closest("[data-cmd],[data-tipcmd]"); if (!b) { if (!e.target.closest("#tip")) hideTip(); return }
 clearTimeout(tipT); tipT = setTimeout(() => {
  const id = b.dataset.cmd || b.dataset.tipcmd, c = C.get(id); if (!c || !document.body.contains(b)) return; const s = C.state(id, ctx()), k = C.keyOf(id);
  const t = $("tip"); t.innerHTML = `<b>${esc(c.label)}${k ? `<kbd>${k}</kbd>` : ""}</b>${c.desc ? `<div class="d">${esc(c.desc)}</div>` : ""}${s.enabled ? "" : `<div class="why">${esc(s.reason)}</div>`}`;
  t.classList.add("on"); const r = b.getBoundingClientRect(); let x = r.left, y = r.bottom + 6; if (x + t.offsetWidth > innerWidth - 6) x = innerWidth - t.offsetWidth - 6; if (y + t.offsetHeight > innerHeight - 6) y = r.top - t.offsetHeight - 6; t.style.left = x + "px"; t.style.top = y + "px"
 }, 450)
});
document.addEventListener("mouseout", e => { if (e.target.closest && e.target.closest("[data-cmd]") && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("[data-cmd]") === e.target.closest("[data-cmd]"))) hideTip() });
document.addEventListener("pointerdown", hideTip, true);

/* ---------- quick access, File menu, context menus ---------- */
const renderQA = () => { $("qa").innerHTML = ["file.save", "edit.undo", "edit.redo", "sim.toggle"].map(id => `<button data-cmd="${id}" aria-label="${esc(C.get(id).label)}">${ico(C.get(id).icon)}</button>`).join("") };
const mi = id => { const c = C.get(id); if (!c) return ""; const k = C.keyOf(id); return `<button class="mi" data-cmd="${id}" role="menuitem">${ico(c.icon || "more")}<span>${esc(c.label)}</span>${k ? `<kbd>${k}</kbd>` : "<span></span>"}</button>` };
export function openAppMenu() {
 const R = recents.list().slice(0, 6);
 $("menu").innerHTML = ["file.new", "file.newDraw", "file.open", "file.library"].map(mi).join("") + (R.length ? `<div class="mh">Recent</div>` + R.map(e => `<button class="mi" data-recm="${esc(e.id)}" role="menuitem">${ico(e.pinned ? "pin" : "open")}<span>${esc(e.name)}</span><span class="mrec">${esc(e.kind)}</span></button>`).join("") : "") +
  "<hr>" + ["file.save", "file.saveAs", "file.saveLib", "file.export"].map(mi).join("") + "<hr>" + ["file.copyText", "file.paste"].map(mi).join("") + "<hr>" + ["file.close"].map(mi).join("") + "<hr>" + ["app.settings", "help.docs", "help.about"].map(mi).join("");
 $("appB").classList.add("on"); popAt($("menu"), $("appB")); refresh(); const f = $("menu").querySelector(".mi"); if (f) f.focus()
}
$("appB").addEventListener("click", e => { e.stopPropagation(); if ($("menu").classList.contains("on")) closeMenus(); else openAppMenu() });
$("menu").addEventListener("click", e => { const b = e.target.closest("[data-recm]"); if (b) { closeMenus(); if (ui.exam && !ui.exam.asg) { toast(WHY.exam, "w"); return } runGuarded(() => openRecent(b.dataset.recm)) } });
function runGuarded(f) { import("./files.js").then(m => m.guardUnsaved(f, "opening another project")) }
export function closeMenus() { document.querySelectorAll(".pop").forEach(p => p.classList.remove("on")); $("appB").classList.remove("on") }
document.addEventListener("pointerdown", e => { if (!e.target.closest(".pop") && !e.target.closest("#appB")) closeMenus() });
function menuKeys(e, m) {
 const items = [...m.querySelectorAll(".mi")], i = items.indexOf(document.activeElement);
 if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]; if (n) n.focus() }
 else if (e.key === "Escape") { e.preventDefault(); closeMenus(); $("appB").focus() }
}
$("menu").addEventListener("keydown", e => menuKeys(e, $("menu"))); $("ctx").addEventListener("keydown", e => menuKeys(e, $("ctx")));
/** Canvas right-click: commands for what is under the pointer. */
$("cv").addEventListener("contextmenu", e => {
 e.preventDefault(); if (!ui.fs) return;
 const un = e.target.closest("[data-u]"), st = e.target.closest("[data-s]"), sg = e.target.closest("[data-g]");
 if (un && !(ui.sel && ui.sel.u === un.dataset.u) && !ui.msel.includes(un.dataset.u)) import("./edit.js").then(m => m.select({ u: un.dataset.u }));
 else if (st && !un) import("./edit.js").then(m => m.select({ s: st.dataset.s })); else if (sg && !un) import("./edit.js").then(m => m.select({ g: sg.dataset.g }));
 setTimeout(() => {
  const x = ctx(), u = x.unit; let ids;
  if (un) { ids = ["u.props", "edit.rename", "edit.copy", "edit.cut", "edit.duplicate", "edit.flip", "edit.larger", "edit.smaller", "edit.delete"];
   if (u && u.type === "pid") ids = ["ctl.man", "ctl.auto", "ctl.cas", "ctl.sp", "ctl.tune", "|", ...ids];
   if (u && u.type === "tx") ids = ["u.trend", "|", ...ids];
   if (u && (u.type === "feed" || u.type === "product")) ids = ["u.spec", "|", ...ids];
     else if (u && FAULTS && Object.values(FAULTS).some(f => f.on === u.type) && x.sim) ids = [...ids, "|", ...Object.entries(FAULTS).filter(([, f]) => f.on === u.type).map(([k]) => `fault.${k}`), "fault.repair"];
   if (x.msel.length) ids = ["arr.left", "arr.center", "arr.right", "arr.top", "arr.middle", "arr.bottom", "arr.distH", "arr.distV", "|", "edit.copy", "edit.duplicate", "edit.delete"] }
  else if (st || sg) ids = ["u.props", "edit.delete"];
  else ids = ["edit.paste", "edit.selectAll", "|", "view.fit", "view.reset", "view.zoomIn", "view.zoomOut", "|", "sim.events", "sim.disturb", "sim.fault", "|", "view.grid"];
  $("ctx").innerHTML = ids.map(id => id === "|" ? "<hr>" : mi(id)).join("").replace(/^(<hr>)+|(<hr>)+$/g, "");
  popAt($("ctx"), { x: e.clientX, y: e.clientY }); refresh()
 }, 0)
});

/* ---------- docked panels ---------- */
const layouts = createLayouts(localStorage); let preset = (() => { try { return localStorage.getItem("looplab.layout.cur") || "build" } catch (_) { return "build" } })();
if (!["build", "simulation", "analysis", "learning"].includes(preset)) preset = "build";
export const curPreset = () => preset;
const panelEl = p => document.querySelector(`.pn[data-panel="${p}"]`);
/** Panels are narrower in compact density; the stored size is the standard one. */
const pk = () => settings.get("density") === "compact" ? 0.8 : 1;
export function applyLayout() {
 const lay = layouts.get(preset), root = document.documentElement.style;
 for (const p of Object.keys(PANELS)) if (!dockOf(lay, p)) $("pstore").appendChild(panelEl(p));
 for (const d of DOCKS) {
  const el = $("dk-" + d), list = lay.docks[d], body = el.querySelector(".dbody");
  el.querySelector(".dtabs").innerHTML = list.map(p => `<button data-ptab="${p}" data-dock="${d}" class="${lay.front[d] === p ? "on" : ""}" title="${esc(PANELS[p].title)} · right-click to move or hide">${esc(PANELS[p].title)}${p === "alarms" ? `<span class="cnt" id="almCnt" hidden></span>` : ""}</button>`).join("") + (list.length ? `<button class="dm" data-dmenu="${d}" title="Panel options" aria-label="Panel options">${ico("more")}</button>` : "");
  for (const p of list) { const pe = panelEl(p); if (pe.parentElement !== body) body.appendChild(pe); pe.classList.toggle("on", lay.front[d] === p) }
  const empty = !list.length; el.classList.toggle("off", empty); document.querySelector(`.split[data-split="${d}"]`).classList.toggle("off", empty);
  const v = { left: "--wl", right: "--wr", bottom: "--wb", side: "--wsd" }[d]; root.setProperty(v, empty ? "0px" : Math.round(lay.size[d] * pk()) + "px")
 }
 const bothBottomEmpty = !lay.docks.bottom.length && !lay.docks.side.length;
 $("bot").style.display = bothBottomEmpty ? "none" : ""; document.querySelector('.split[data-split="bottom"]').classList.toggle("off", bothBottomEmpty);
 if (bothBottomEmpty) root.setProperty("--wb", "0px");
 if (!lay.docks.bottom.length && lay.docks.side.length) { $("dk-bottom").classList.add("off"); document.querySelector('.split[data-split="side"]').classList.add("off"); $("bot").style.gridTemplateColumns = "0 0 minmax(0,1fr)" } else $("bot").style.gridTemplateColumns = "";
 renderPanels(true); requestAnimationFrame(() => { drawTrend(); poke() })
}
function setLay(lay) { layouts.set(preset, lay); applyLayout() }
export function setPreset(id) { preset = id; try { localStorage.setItem("looplab.layout.cur", id) } catch (_) { /* not kept */ } applyLayout(); toast(`${id[0].toUpperCase() + id.slice(1)} layout`) }
export function resetLayout() { layouts.reset(preset); applyLayout(); toast("Layout reset") }
export function togglePanel(p) { setLay(lToggle(layouts.get(preset), p, preset)) }
export function showPanel(p) { const lay = layouts.get(preset); setLay(lShow(lay, p, preset)) }
export const isShownPanel = p => isShown(layouts.get(preset), p);
document.addEventListener("click", e => {
 const t = e.target.closest("[data-ptab]"); if (t) { setLay(lFront(layouts.get(preset), t.dataset.dock, t.dataset.ptab, preset)); return }
 const m = e.target.closest("[data-dmenu]"); if (m) { const d = m.dataset.dmenu, lay = layouts.get(preset); panelMenu(lay.front[d], m) ; return }
 const pm = e.target.closest("[data-pmove]"); if (pm) { closeMenus(); const [p, to] = pm.dataset.pmove.split("|"); if (to === "hide") togglePanel(p); else setLay(lMove(layouts.get(preset), p, to, preset)) }
});
document.addEventListener("contextmenu", e => { const t = e.target.closest("[data-ptab]"); if (!t) return; e.preventDefault(); panelMenu(t.dataset.ptab, { x: e.clientX, y: e.clientY }) });
function panelMenu(p, at) {
 if (!p) return; const cur = dockOf(layouts.get(preset), p), N = { left: "Left", right: "Right", bottom: "Bottom", side: "Bottom right" };
 $("ctx").innerHTML = `<div class="mh">${esc(PANELS[p].title)}</div>` + DOCKS.filter(d => d !== cur).map(d => `<button class="mi" data-pmove="${p}|${d}">${ico("layout")}<span>Move to ${N[d]}</span><span></span></button>`).join("") + `<hr><button class="mi" data-pmove="${p}|hide">${ico("x")}<span>Hide panel</span><span></span></button>` + mi("lay.reset");
 popAt($("ctx"), at.getBoundingClientRect ? at : at, at.getBoundingClientRect ? "right" : undefined)
}
/* splitters */
let sp = null;
document.querySelectorAll(".split").forEach(s => s.addEventListener("pointerdown", e => {
 const d = s.dataset.split, lay = layouts.get(preset); sp = { d, s, x: e.clientX, y: e.clientY, size: lay.size[d] }; s.classList.add("drag"); s.setPointerCapture(e.pointerId); e.preventDefault()
}));
document.addEventListener("pointermove", e => {
 if (!sp) return; const z = parseFloat(document.documentElement.style.zoom) || 1, dx = (e.clientX - sp.x) / z / pk(), dy = (e.clientY - sp.y) / z / pk();
 const v = sp.d === "left" ? sp.size + dx : sp.d === "right" ? sp.size - dx : sp.d === "bottom" ? sp.size - dy : sp.size - dx;
 sp.now = Math.round(Math.min(LIMITS[sp.d][1], Math.max(LIMITS[sp.d][0], v)));
 document.documentElement.style.setProperty({ left: "--wl", right: "--wr", bottom: "--wb", side: "--wsd" }[sp.d], Math.round(sp.now * pk()) + "px"); drawTrend()
});
document.addEventListener("pointerup", () => { if (!sp) return; const s = sp; sp = null; s.s.classList.remove("drag"); if (s.now) layouts.set(preset, lResize(layouts.get(preset), s.d, s.now, preset)) });
document.querySelectorAll(".split").forEach(s => s.addEventListener("dblclick", () => { const d = s.dataset.split; setLay(lResize(layouts.get(preset), d, (layouts.reset(preset), layouts.get(preset)).size[d], preset)) }));

/** Redraws the visible panels that are not updated elsewhere. */
let lastPanels = 0;
export function renderPanels(force) {
 const now = performance.now(); if (!force && now - lastPanels < 400) return; lastPanels = now;
 const on = p => { const el = panelEl(p); return el && el.classList.contains("on") && el.parentElement.id !== "pstore" };
 if (on("explorer")) renderExplorer(); if (on("metrics")) renderMetrics(); if (on("history")) renderHistory(); if (on("siminfo")) renderSimInfo();
 if (force) { renderTags(); renderDock(); renderEvents(); renderChecks() }
 const pal = panelEl("palette"); if (pal) pal.classList.toggle("ro", !editable())
}

/* ---------- status bar ---------- */
$("sbAlm").addEventListener("click", () => { if (ui.fs) runCmd("safe.alarms") });
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
function setS(id, text, cls, title) { const e = $(id); if (e.textContent !== text) e.textContent = text; const c = "si" + (e.classList.contains("num") ? " num" : "") + (cls ? " " + cls : ""); if (e.className !== c) e.className = c; if (title !== undefined && e.title !== title) e.title = title }
function status() {
 const x = ctx(), f = ui.fs;
 if (!x.open) { ["sbProj", "sbSave", "sbMode", "sbSpeed", "sbAlm", "sbChk", "sbSel", "sbZoom", "sbEng"].forEach(i => setS(i, "")); $("clk").textContent = ""; $("clk").className = "si num"; setS("sbProj", "No project open"); }
 else {
  const kind = ui.file ? { file: "File", library: "Library", example: "Example", task: "Lesson", assignment: "Assignment · kept automatically", exam: "Exam", download: "Downloaded", upload: "Opened copy" }[ui.file.kind] || "" : "Not saved yet";
  setS("sbProj", `${f.name}`, "", `Project: ${f.name}${ui.file && ui.file.name ? " · " + ui.file.name : ""}`);
  setS("sbSave", ui.task || ui.exam ? kind : ui.mod ? "● Unsaved changes" : ui.file && ui.file.kind === "example" ? exampleCopy(ui.file.ref) ? "Example · your version" : "Example · original" : ui.file ? `Saved · ${kind}` : "Not saved yet", ui.mod && !ui.task && !ui.exam ? "mod" : "", autosavedAt && ui.mod ? `Autosaved ${new Date(autosavedAt).toLocaleTimeString()}` : "");
  setS("sbMode", x.draw ? "DIAGRAM" : x.build ? "BUILD" : x.running ? "▶ RUNNING" : "❚❚ PAUSED", x.build ? "" : x.running ? "run" : "pause");
  $("clk").className = "si num"; $("clk").title = "Process time";
  setS("sbSpeed", x.build ? "" : `${ui.speed}×${ui.behind ? " · behind" : ""}`);
  const n = ui.alms.length, nu = x.build ? 0 : ui.almNew, top = ui.alms.reduce((m, a) => Math.min(m, a.pri), 3);
  setS("sbAlm", x.build ? "" : n ? `▲ ${n} alarm${n > 1 ? "s" : ""}${nu ? ` · ${nu} new` : ""}` : nu ? `${nu} to acknowledge` : "No alarms", n ? "ap" + top : "");
  const e = (ui.issues || []).filter(i => i.l === "err").length, w = (ui.issues || []).filter(i => i.l === "warn").length;
  setS("sbChk", x.build && !x.draw ? (e ? `${e} error${e > 1 ? "s" : ""}` : w ? `${w} warning${w > 1 ? "s" : ""}` : "Checks OK") : "", e ? "e" : w ? "w" : "");
  const nS = x.msel.length + x.lsel.length + 1, S = nS > 1 ? `${nS} selected` : x.unit ? `${x.unit.tag}` : x.sel && x.sel.s ? "Pipe" : x.sel && x.sel.g ? "Signal" : "";
  setS("sbSel", S || (editable() && !ui.connecting && !ui.pick ? "Click a unit to see its ports · Ctrl shows all" : ""), S ? "" : "hint"); setS("sbZoom", `${Math.round(ui.cam.k * 100)}%`);
  setS("sbEng", ui.engErr ? "Engine stopped" : f.units.some(u => u.fault) && !ui.task && !ui.exam ? `Engine OK · ${f.units.filter(u => u.fault).length} fault(s) injected` : "Engine OK", ui.engErr ? "e" : "", ui.engErr || "Pressure–flow network solver, fixed 0.1 s step");
  const c = $("almCnt"); if (c) { c.hidden = !n; c.textContent = n }
 }
 setS("sbLay", `${preset[0].toUpperCase() + preset.slice(1)} layout`);
 $("modDot").classList.toggle("on", !!(x.open && ui.mod && !ui.task && !ui.exam));
 $("nmI").disabled = !x.open || !!ui.exam; if (!x.open) $("nmI").value = "";
 $("ttlDash").style.visibility = x.open ? "" : "hidden"
}

/* ---------- command palette ---------- */
let pi = 0, pres = [];
export function openPalette() { closeMenus(); $("cmdp").classList.add("on"); $("cmdI").value = ""; pi = 0; palList(); $("cmdI").focus() }
function closePalette() { $("cmdp").classList.remove("on") }
function palList() {
 pres = C.search($("cmdI").value, ctx(), 60); if (pi >= pres.length) pi = Math.max(0, pres.length - 1);
 $("cmdL").innerHTML = pres.length ? pres.map((r, i) => `<div class="ci${i === pi ? " on" : ""}${r.enabled ? "" : " off"}" data-pi="${i}" role="option" aria-selected="${i === pi}">${ico(C.get(r.id).icon || "more")}<span>${esc(r.label)}</span><span class="g">${esc(r.group)}</span>${r.keys ? `<kbd>${r.keys}</kbd>` : "<span></span>"}${r.enabled ? "" : `<span class="why">${esc(r.reason)}</span>`}</div>`).join("") : `<div class="empty">No command matches “${esc($("cmdI").value)}”.</div>`;
 $("cmdF").textContent = "↑↓ choose · Enter run · Esc close · greyed commands say why they are unavailable";
 const on = $("cmdL").querySelector(".ci.on"); if (on) on.scrollIntoView({ block: "nearest" })
}
function palRun(i) { const r = pres[i]; if (!r) return; if (!r.enabled) { toast(r.reason, "w"); return } closePalette(); runCmd(r.id) }
$("cmdI").addEventListener("input", () => { pi = 0; palList() });
$("cmdI").addEventListener("keydown", e => {
 if (e.key === "ArrowDown") { e.preventDefault(); pi = Math.min(pres.length - 1, pi + 1); palList() } else if (e.key === "ArrowUp") { e.preventDefault(); pi = Math.max(0, pi - 1); palList() }
 else if (e.key === "Enter") { e.preventDefault(); palRun(pi) } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePalette() }
});
$("cmdL").addEventListener("click", e => { const r = e.target.closest("[data-pi]"); if (r) palRun(+r.dataset.pi) });
$("cmdp").addEventListener("pointerdown", e => { if (e.target.id === "cmdp") closePalette() });
$("cmdB").addEventListener("click", openPalette);

/* ---------- keyboard ---------- */
document.addEventListener("keydown", e => {
 if (e.defaultPrevented) return;
 const combo = comboOf(e); if (!combo) return;
 if ($("cmdp").classList.contains("on")) return;                                  // the palette handles its own keys
 if ($("modal").classList.contains("on") && combo !== "Escape") return;            // dialogs first
 if ($("page").classList.contains("on")) { if (combo === "Escape" && !e.target.closest("[data-rec]")) { import("./settings-ui.js").then(m => m.closePage()); e.preventDefault() } else if (combo === "Ctrl+Shift+P" || combo === "F1") { /* allowed */ } else return }
 const t = e.target, typing = t && (t.tagName === "INPUT" && !["checkbox", "radio", "range", "button"].includes(t.type) || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
 if (typing && !TYPING_SAFE.has(combo)) return;
 if ($("menu").classList.contains("on") || $("ctx").classList.contains("on")) { if (combo === "Escape") { closeMenus(); e.preventDefault() } return }
 const id = C.byKey(combo); if (!id) return;
 if (typing) t.blur();
 e.preventDefault(); e.stopPropagation();
 runCmd(id, combo === "Space" || combo === "Escape" || combo === "Delete" ? "silent" : undefined)
});
/* Ctrl+wheel anywhere but the canvas must not zoom the whole window. */
window.addEventListener("wheel", e => { if (e.ctrlKey && !e.target.closest("#cv")) e.preventDefault() }, { passive: false });

/* ---------- refresh loop ---------- */
/* Automatic layout (Settings › Workspace): lessons and exams open in the Learning layout; otherwise Build
   mode uses the Build layout and Run mode the Simulation layout. A layout the user picked (Analysis, or
   Learning outside a task) is left alone when the mode changes. */
let lastMode = null, lastOpen = -1, pend = false;
onPoke(() => { if (pend) return; pend = true; requestAnimationFrame(() => { pend = false; tick() }) });
function tick() {
 refresh(); status(); renderPanels();
 if (!ui.fs || !$("sheet").classList.contains("on")) return;
 const opened = ui.openN !== lastOpen, moded = ui.mode !== lastMode; lastOpen = ui.openN; lastMode = ui.mode;
 if (!settings.get("autoLayout") || !(opened || moded)) return;
 let want = null;
 if (opened) want = ui.task || ui.exam ? "learning" : ui.mode === "build" ? "build" : "simulation";
 else if (!ui.task && !ui.exam && ["build", "simulation"].includes(preset)) want = ui.mode === "build" ? "build" : "simulation";
 if (want && want !== preset) { preset = want; try { localStorage.setItem("looplab.layout.cur", want) } catch (_) { /* not kept */ } applyLayout() }
}
setInterval(() => poke(), 500);
settings.subscribe(k => { renderRibbon(); if (k === "density" || k === null) { applyLayout(); if (ctx().open) requestAnimationFrame(() => runCmd("view.fit")) } poke() });
export function initShell() { renderQA(); renderRibbon(); applyLayout(); status() }
