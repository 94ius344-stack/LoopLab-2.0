/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Docked panels added by the redesign: Project explorer, Performance, History (rewind and snapshots) and
   Simulation information. All read the live sheet; nothing here changes the engine. */
import { moveAlarms } from "../safety/alarm-system.js";
import { TYPES, VARS, unitBy, compile, srcOf, info, fromPct, FAULTS } from "../engine.js";
import { takeSnapshot, restoreSnapshot } from "../core/snapshot.js";
import { esc } from "./symbols.js";
import { ui, $, fmt, building, settings } from "./state.js";
import { fvU, unU, cvU, backU } from "./units.js";
import { ico } from "./icons.js";
import { select, ensureVisible, selectedUnits } from "./edit.js";
import { renderAll } from "./canvas.js";
import { drawTrend } from "./sim.js";
import { renderInsp } from "./inspector.js";
import { typeName } from "./inspector.js";
import { loopMetrics, METRIC_LABELS, toCSV } from "../analysis/metrics.js";
import { saveTextAs, fileSafe } from "./files.js";
import { toast } from "./sheets.js";
import { poke } from "./registry.js";
import { modelOf } from "../core/models.js";
import { autosavedAt } from "./files.js";
import { readBalance } from "../analysis/balance.js";
import { UTILS, utilOff } from "../core/rules.js";
import { ruleText } from "./rules-ui.js";

const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const ICON = { feed: "import", product: "export", tank: "tank", cstr: "tank", drum: "tank", valve: "valve", psv: "valve", pump: "pump", comp: "pump", tx: "sensor", pid: "pid", hic: "pid", trip: "trip", esd: "esd" };
const GROUPS = [["Equipment", u => !TYPES[u.type].sig && !TYPES[u.type].draw && u.type !== "tx"], ["Instruments", u => u.type === "tx"], ["Control", u => TYPES[u.type].sig && !["trip", "esd"].includes(u.type)], ["Safety", u => ["trip", "esd"].includes(u.type) || u.type === "psv"], ["Drawing", u => !!TYPES[u.type].draw]];
const set = (id, h) => { const e = $(id); if (e && e.dataset.h !== h) { e.innerHTML = h; e.dataset.h = h } };

/* Faults are listed in the sandbox only: in a scenario finding them is the task. */
const shown = () => !ui.task && !ui.exam;
/* ---------- Project explorer ---------- */
export function renderExplorer() {
 if (!ui.fs) { set("pExp", `<div class="empty">No project open.</div>`); return }
 const sel = new Set(selectedUnits().map(u => u.id)), used = new Set();
 let h = `<div class="ph"><span>${esc(ui.fs.name)}</span></div>`;
 if (shown()) h += ui.fs.brief ? `<div class="brief"><p>${esc(ui.fs.brief)}</p><button data-cmd="proj.brief">Edit</button></div>` : "";
 for (const [g, f] of GROUPS) { const L = ui.fs.units.filter(u => !used.has(u.id) && f(u)).sort((a, b) => a.tag.localeCompare(b.tag)); L.forEach(u => used.add(u.id)); if (!L.length) continue;
  h += `<div class="ph"><span>${g}</span><span class="sp"></span><span>${L.length}</span></div>` + L.map(u => `<button class="pr${sel.has(u.id) ? " sel" : ""}${u.fault && shown() ? " fault" : ""}" data-eu="${u.id}">${ico(ICON[u.type] || "equip")}<span class="t">${esc(u.tag)}</span><span class="v">${u.fault && shown() ? "FAULT" : esc(typeName(u))}</span></button>`).join("") }
 h += `<div class="ph"><span>Connections</span><span class="sp"></span><span>${ui.fs.streams.length} pipes · ${ui.fs.signals.length} signals</span></div>`;
 if (shown() && (ui.fs.events || []).length) h += `<div class="ph"><span>Planned events</span><span class="sp"></span><span>${ui.fs.events.length}</span></div>` + ui.fs.events.map(e => `<button class="evr${e.on ? "" : " off"}" data-cmd="sim.events"><b>${esc(e.n)}</b><span>${esc(ruleText(ui.fs, ui.fs.events, e))}</span></button>`).join("");
 if (!ui.fs.units.length) h += `<div class="empty">Empty. Add equipment from the Equipment panel or the Build tab.</div>`;
 set("pExp", h)
}
$("pExp").addEventListener("click", e => { const b = e.target.closest("[data-eu]"); if (!b) return; select({ u: b.dataset.eu }); const u = unitBy(ui.fs, b.dataset.eu); if (u) ensureVisible(u) });

/* ---------- Performance ---------- */
const window_ = () => settings.get("trendWindow");
export function metricsNow() {
 if (!ui.fs) return []; const t1 = ui.fs.t, t0 = t1 - window_();
 return ui.fs.units.filter(u => u.type === "pid").map(u => ({ id: u.id, tag: u.tag, m: loopMetrics(ui.hist, u.id, t0, t1) })).filter(x => x.m)
}
export function renderMetrics() {
 if (!ui.fs) { set("pMet", `<div class="empty">No project open.</div>`); return }
 const M = metricsNow(), ref = ui.ref;
 let h = `<div class="ptools"><button data-met="pin" ${M.length ? "" : "disabled"} title="Keep these figures to compare the next run against">${ico("pin")} Set as reference</button><button data-met="clear" ${ref ? "" : "disabled"}>Clear reference</button><button data-met="csv" ${ui.hist.length ? "" : "disabled"}>${ico("csv")} Export trend CSV</button></div>`;
 if (!M.length) { set("pMet", h + `<div class="empty">${ui.fs.units.some(u => u.type === "pid") ? "Run the simulation to collect data. Figures cover the trend window (" + window_() / 60 + " min)." : "Add a controller (PID) to measure loop performance."}</div>`); return }
 h += `<div class="ph"><span>Last ${window_() / 60} min · errors in % of span</span></div>`;
 for (const { id, tag, m } of M) {
  const r = ref && ref.loops[id];
  h += `<table class="kv"><tr><th>${esc(tag)}</th><th>Now</th>${r ? "<th>Reference</th><th>Δ</th>" : ""}</tr>` + Object.entries(METRIC_LABELS).map(([k, l]) => {
   const v = m[k], rv = r ? r[k] : undefined, d = v !== null && rv !== undefined && rv !== null ? v - rv : null, better = k === "inBand" ? d > 0 : d < 0;
   const f = x => x === null || x === undefined ? "—" : k === "reversals" ? String(x) : fmt(x, k === "ise" ? 0 : 1);
   return `<tr><td>${l}</td><td class="n">${f(v)}</td>${r ? `<td class="n">${f(rv)}</td><td class="n d ${d === null || Math.abs(d) < 1e-9 ? "" : better ? "better" : "worse"}">${d === null ? "—" : (d > 0 ? "+" : "") + f(d)}</td>` : ""}</tr>` }).join("") + `</table>`
 }
 if (ref) h += `<p class="note" style="padding:0 10px">Reference set at ${mmss(ref.t)} (${esc(ref.label)}).</p>`;
 set("pMet", h)
}
$("pMet").addEventListener("click", e => { const b = e.target.closest("[data-met]"); if (!b) return; const a = b.dataset.met;
 if (a === "pin") pinRef(); else if (a === "clear") { ui.ref = null; renderMetrics(); poke() } else if (a === "csv") exportCSV() });
export function pinRef() { const M = metricsNow(); if (!M.length) return false; ui.ref = { t: ui.fs.t, label: ui.fs.name, hist: ui.hist.slice(), loops: Object.fromEntries(M.map(x => [x.id, x.m])) }; renderMetrics(); poke(); toast("Reference set · the next run is compared with it, here and in the trend"); return true }
/** Trend history as CSV in engineering units (PV, SP, OP of each controller; each trended transmitter). */
export async function exportCSV() {
 if (!ui.fs || !ui.hist.length) return false; const cols = [], c = ui.cmp || compile(ui.fs);
 for (const u of ui.fs.units) {
  if (u.type === "pid") { const inf = info(c, srcOf(c, u, "pv")); const conv = p => cvU(inf.u, fromPct(inf, p)); cols.push({ key: u.id + ":pv", label: `${u.tag} PV ${unU(inf.u)}`, conv }, { key: u.id + ":sp", label: `${u.tag} SP ${unU(inf.u)}`, conv }, { key: u.id + ":op", label: `${u.tag} OP %`, conv: p => p }) }
  else if (u.type === "tx") { const V = VARS[u.p.v]; cols.push({ key: u.id + ":tx", label: `${u.tag} ${V ? unU(V.u) : ""}`.trim(), conv: p => V ? cvU(V.u, u.p.lo + p / 100 * (u.p.hi - u.p.lo)) : u.p.lo + p / 100 * (u.p.hi - u.p.lo) }) }
 }
 const r = await saveTextAs(`${fileSafe(ui.fs.name)}-trend.csv`, toCSV(ui.hist, cols), [{ description: "CSV", accept: { "text/csv": [".csv"] } }], "looplab-csv");
 if (r.ok) toast(r.download ? `Download started: ${r.name}` : `Trend data saved: ${r.name}`); else if (!r.cancelled) toast(`Could not save: ${r.error}`, "w"); return r.ok
}

/* ---------- History: rewind buffer and snapshots ---------- */
export const rewindable = () => !!ui.fs && !building() && !ui.task && !ui.exam;
export function takeSnap(label) { if (!rewindable()) return false; ui.snaps.push(takeSnapshot(ui.fs, label || `Snapshot ${ui.snaps.length + 1}`)); if (ui.snaps.length > 20) ui.snaps.shift(); renderHistory(); toast(`Snapshot taken at ${mmss(ui.fs.t)}`); poke(); return true }
function restoreTo(fs2, t) {
 const sel = ui.sel; moveAlarms(ui.fs, fs2, t); ui.fs = fs2; ui.cmp = compile(ui.fs); ui.hist = ui.hist.filter(p => p.t <= t + 1e-6); ui.lastSample = ui.fs.t; ui.alms = []; ui.bal = null;
 ui.sel = sel && sel.u && unitBy(ui.fs, sel.u) ? sel : null; ui.dirty = true; ui.mod = true; renderAll(); renderInsp(); drawTrend(); renderHistory(); poke()
}
export function rewindTo(i) { if (!rewindable() || !ui.rw) return false; const L = ui.rw.list(); const e = L[i]; if (!e) return false; const f = ui.rw.rewindTo(i); restoreTo(f, e.t); ui.fs.ev = (ui.fs.ev || []).concat({ t: ui.fs.t, l: `Rewound to ${mmss(e.t)}` }); toast(`Rewound to ${mmss(e.t)}`); return true }
export function restoreSnap(i) { if (!rewindable()) return false; const s = ui.snaps[i]; if (!s) return false; const f = restoreSnapshot(s); if (ui.rw) ui.rw.clear(); restoreTo(f, s.t); ui.fs.ev = (ui.fs.ev || []).concat({ t: ui.fs.t, l: `Restored ${s.label}` }); toast(`Restored ${s.label} (${mmss(s.t)})`); return true }
export function renderHistory() {
 if (!ui.fs) { set("pHist", `<div class="empty">No project open.</div>`); return }
 if (!rewindable()) { set("pHist", `<div class="empty">${building() ? "History is kept while the process runs. Switch to Run mode." : "Rewind is not available during lessons, scenarios and exams."}</div>`); return }
 const L = ui.rw ? ui.rw.list() : [];
 let h = `<div class="ptools"><button data-hs="snap">${ico("snap")} Take snapshot</button></div><div class="ph"><span>Snapshots</span></div>`;
 h += ui.snaps.length ? ui.snaps.map((s, i) => `<div class="hrow"><span class="tm">${mmss(s.t)}</span><span class="l">${esc(s.label)}</span><button data-hr="${i}">Restore</button></div>`).join("") : `<div class="empty">None. A snapshot keeps the whole process state so you can return to it.</div>`;
 h += `<div class="ph"><span>Automatic · every 10 s, last 5 min</span></div>`;
 h += L.length ? L.slice().reverse().map(e => `<div class="hrow"><span class="tm">${mmss(e.t)}</span><span class="l"></span><button data-hw="${e.i}">Rewind</button></div>`).join("") : `<div class="empty">Run the simulation to record history.</div>`;
 set("pHist", h)
}
$("pHist").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.hs) takeSnap(); else if (b.dataset.hr !== undefined) restoreSnap(+b.dataset.hr); else if (b.dataset.hw !== undefined) rewindTo(+b.dataset.hw) });

/* ---------- Simulation information ---------- */
export function renderSimInfo() {
 if (!ui.fs) { set("pSim", `<div class="empty">No project open.</div>`); return }
 const f = ui.fs, faults = f.units.filter(u => u.fault), loops = f.units.filter(u => u.type === "pid");
 const B = ui.bal && shown() && !building() ? readBalance(ui.bal, f) : null, L0 = v => `${fmt(v, 1)} L`;
 const bal = B ? [["Fed since the run started", L0(B.in)], ["Delivered to products", L0(B.out)], ["Overflow, leaks, boil-off", L0(B.lost)], ["Change in vessels", L0(B.inv)], ["Balance error", `${fmt(B.err, 2)} L (${fmt(B.pct, 2)} %)`]] : [];
 const rows = [...bal, ["Mode", building() ? "Build" : ui.running ? "Running" : "Paused"], ["Process time", mmss(f.t)], ["Speed", `${ui.speed}× real time`], ["Keeping up", !ui.running ? "—" : ui.behind ? `Behind by ${ui.behind.toFixed(1)} s of process time` : "Yes"], ["Integration step", "0.1 s (fixed, explicit Euler)"], ["Valve flow law", modelOf(f).hyd === "sqrt" ? "Square-root (turbulent)" : "Linear (LoopLab 1.0)"], ["Equipment", modelOf(f).dyn ? "Dynamic (strokes, run-up, pipe and heater volumes)" : "Instant (LoopLab 1.0)"], ["Measurements", modelOf(f).sig ? "Real (noise, analyser dead time)" : "Ideal, unless set on a transmitter"], ["Utilities", !shown() ? "Not shown in scenarios" : Object.keys(UTILS).filter(k => utilOff(f, k)).map(k => `${UTILS[k]} lost`).join(", ") || "All available"], ["pH model", modelOf(f).pH === "strong" ? "Strong acid / strong base" : "Teaching curve"], ["Engine", ui.engErr ? "Stopped: " + ui.engErr : "OK"],
  ["Units · pipes · signals", `${f.units.length} · ${f.streams.length} · ${f.signals.length}`], ["Control loops", `${loops.length} (${loops.filter(u => u.p.mode !== "MAN").length} in AUTO/CAS)`],
  ["Active alarms", String(ui.alms.length)], ["Trend samples", `${ui.hist.length} (every 0.5 s)`], ["Random seed", f.seed === undefined ? "default (1)" : String(f.seed)],
  ["Injected faults", !shown() ? "Not shown in scenarios" : faults.length ? faults.map(u => `${u.tag}: ${FAULTS[u.fault.k].l}${u.s.fon ? "" : " (from " + mmss(u.fault.at) + ")"}`).join("; ") : "None"],
  ["Autosave", settings.get("autosave") ? (autosavedAt ? "Last " + new Date(autosavedAt).toLocaleTimeString() : `Every ${settings.get("autosave")} s when there are changes`) : "Off"]];
 set("pSim", `<table class="kv">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${esc(v)}</td></tr>`).join("")}</table>`)
}
