/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Entry point: settings effects, commands, shell, start-up behaviour, debug API (window.LL). */
import { unitBy } from "../engine.js";
import { tuneAsync } from "../control/tune-client.js";
import { bindTheme } from "./theme.js";
import { ui, $, rec, settings } from "./state.js";
import { bindPageSettings } from "./settings-ui.js";
import { renderAll } from "./canvas.js";
import { select } from "./edit.js";
import { pickTap, smartAdd } from "./build.js";
import { liveInsp } from "./inspector.js";
import { renderPal } from "./palette.js";
import { trySim, setMode, drawScore, drawTrend, stepSim, loop } from "./sim.js";
import { checkIssues } from "./dock.js";
import { route_, newBlank } from "./sheets.js";
import "./cmds.js";
import { initShell, runCmd } from "./shell.js";
import { renderStart } from "./start.js";
import { recents, openRecent } from "./files.js";
import { C, poke } from "./registry.js";
import { ico } from "./icons.js";
import { offerResume } from "./exams.js";

bindTheme(settings); bindPageSettings();
const thIcon = () => { const t = settings.get("theme"); document.querySelectorAll(".thB").forEach(b => { b.innerHTML = ico(t === "dark" ? "moon" : t === "light" ? "sun" : "theme"); b.setAttribute("aria-label", `Theme: ${t}`); b.dataset.cmd = "view.theme" }) };
document.querySelectorAll(".setB").forEach(b => { b.innerHTML = ico("settings"); b.dataset.cmd = "app.settings"; b.setAttribute("aria-label", "Settings") });
thIcon();
settings.subscribe(k => { if (k === "theme" || k === null) thIcon(); if (ui.fs) { ui.dirty = true; drawTrend() } });

initShell(); renderPal();
window.addEventListener("hashchange", route_);
/* Start-up: a link to a lesson / example / exam wins; otherwise Settings › General › When LoopLab starts. */
const hashed = location.hash && location.hash.length > 1;
route_(); offerResume();
if (!hashed) {
 const how = settings.get("startup");
 if (how === "blank") newBlank();
 else if (how === "last") { const e = recents.list().find(x => x.kind !== "task"); if (e) Promise.resolve(openRecent(e.id)).catch(() => renderStart()); else renderStart() }
 else renderStart()
}
window.LL = { rec, cmds: C, run: id => runCmd(id), tune: id => tuneAsync(ui.fs, id), get fs() { return ui.fs }, get cmp() { return ui.cmp }, get mode() { return ui.mode }, get pick() { return ui.pick }, add: smartAdd, sel: o => select(o), tap: id => { const u = unitBy(ui.fs, id); return pickTap(u ? { u } : { s: ui.fs.streams.find(s => s.id === id) }) }, sim: trySim, build: () => setMode("build"),
 adv(s) { stepSim(Math.round(s * 10)); renderAll(); drawTrend(); drawScore(); liveInsp(); checkIssues(); poke() } };
requestAnimationFrame(loop);
/* Desktop launcher (packaging/LoopLab.cs): its splash screen closes once the first frame is drawn. Only on the launcher's own local ports. */
if (location.hostname === "127.0.0.1" && /^4781[5-9]$/.test(location.port)) requestAnimationFrame(() => requestAnimationFrame(() => fetch("/__looplab/ready", { cache: "no-store" }).catch(() => {})));
