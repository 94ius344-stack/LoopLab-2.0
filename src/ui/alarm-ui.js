/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Alarm panel (list, shelved, history, figures), the alarm settings table and the horn.
   The states themselves are in safety/alarm-system.js. The panel is written again only when its content changed, so a
   button does not disappear under the mouse: that is why the list shows the value at the alarm, not the live one. */
import { VARS, unitBy, alarmSystem } from "../engine.js";
import { PRI, SHELVE, FLOOD, STALE, alarmSet, logCSV } from "../safety/alarm-system.js";
import { opOf } from "../scenarios/policy.js";
import { limit } from "../storage/import-export.js";
import { esc } from "./symbols.js";
import { ui, $, fmt, settings, building } from "./state.js";
import { fvU, unU, cvU, backU } from "./units.js";
import { select, ensureVisible, snap, changed } from "./edit.js";
import { mine, setWhy } from "./access.js";
import { mark } from "./inspector.js";
import { modal, toast } from "./sheets.js";
import { saveTextAs } from "./files.js";
import { poke } from "./registry.js";

const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`, pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const sys = () => alarmSystem(ui.fs);
let tab = "list", open = null, last = "";
export const fileSafe = s => String(s || "project").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) || "project";

/** Reads the alarm system into ui.alms (active alarms on the list). Called after every step and twice a second. */
export function alarmTick() { if (ui.fs && !building()) sys().tick(ui.fs) }
/** Active alarms, and how many on the list are not acknowledged (a cleared one may still wait). */
function take() { const L = sys().list(); ui.alms = L.filter(r => r.act); ui.almNew = L.filter(r => !r.ack).length }
export function readAlarms() { alarmTick(); take(); return sys().list().map(r => `${r.key}${r.pri}${r.act}${r.ack}`).join() }
/** Most urgent alarm of each unit: { id: { pri, un } }. */
export function worst() { const m = {}; if (ui.fs && !building()) for (const r of ui.alms) { const o = m[r.id]; m[r.id] = { pri: o ? Math.min(o.pri, r.pri) : r.pri, un: !r.ack || !!(o && o.un) } } return m }
const ICON = { 1: "M0 -9L9 0L0 9L-9 0Z", 2: "M0 -9L9 7H-9Z", 3: "M-7 -7H7V7H-7Z" };
/** Alarm mark on the flowsheet: shape and number show the priority, blinking means not acknowledged. */
export const almBadge = (a, x, y) => `<g class="badge ab p${a.pri}${a.un ? " un" : ""}" transform="translate(${x} ${y})"><path d="${ICON[a.pri]}"/><text y="${a.pri === 2 ? 5 : 3.5}" text-anchor="middle" font-size="9" font-weight="800" class="f-ink">${a.pri}</text></g>`;
const icon = p => `<svg class="ab p${p}" viewBox="-10 -10 20 20" width="16" height="16" role="img" aria-label="${PRI[p]}"><path d="${ICON[p]}"/><text y="${p === 2 ? 6 : 4}" text-anchor="middle" font-size="11" font-weight="800" class="f-ink">${p}</text></svg>`;
const val = (v, r) => `${fmt(v, r.d)} ${esc(r.un || "")}`;

/* ---------- panel ---------- */
const TABS = [["list", "Alarms"], ["shelf", "Shelved"], ["log", "History"], ["stat", "Figures"]];
export function showAlarmTab(k) { tab = k; open = null; renderDock() }
function row(r) {
 const u = unitBy(ui.fs, r.id), act = u && u.p.act, state = !r.act ? "Normal again, not acknowledged" : r.ack ? "Acknowledged" : "New";
 return `<div class="al p${r.pri}${r.ack ? "" : " un"}${r.act ? "" : " rtn"}" data-id="${esc(r.id)}">${icon(r.pri)}<div class="m"><b>${esc(r.tag)}</b> ${esc(r.text)}${r.first ? ` <em title="The first alarm of this group. Later alarms are often its consequences">First</em>` : ""}<small>${mmss(r.t0)}${r.v !== undefined ? ` · ${val(r.v, r)} (limit ${val(r.lim, r)})` : ""} · ${state}</small>${act ? `<p>${esc(act)}</p>` : ""}
${open === r.key ? `<div class="sh"><span>Hide for</span>${SHELVE.map(s => `<button data-al="shelve" data-key="${esc(r.key)}" data-s="${s}">${s / 60} min</button>`).join("")}<button data-al="more" data-key="">Cancel</button></div>` : ""}</div>
<div class="b">${r.ack ? "" : `<button data-al="ack" data-key="${esc(r.key)}" title="I have seen this alarm">Ack</button>`}${r.pri === 1 || open === r.key ? "" : `<button data-al="more" data-key="${esc(r.key)}" title="Hide this alarm for some time">Shelve</button>`}</div></div>`
}
const EV = { ALARM: "Alarm", ACKNOWLEDGED: "Acknowledged", CLEARED: "Normal again", LOWER: "Less serious", SHELVED: "Shelved", UNSHELVED: "Back from shelf", FLOOD: "Flood", "FLOOD END": "Flood over" };
function figures(S) {
 const s = S.stats(), P = n => s.total ? `${n} (${Math.round(n / s.total * 100)} %)` : "0", names = L => L.map(x => `${x.tag} ${x.text.toLowerCase()}`).join("; "), r = (a, b, cls) => `<tr><td>${a}</td><td class="n${cls ? " " + cls : ""}">${esc(b)}</td></tr>`;
 return `<table class="kv al-k">${r("Alarms in the last 10 min", String(s.last10), s.last10 > FLOOD.on ? "bad" : "")}${r("Most in any 10 min", String(s.peak10), s.peak10 > FLOOD.on ? "bad" : "")}${r("Alarms in total", `${s.total} in ${mmss(s.time)}`)}${r("Time in flood", `${fmt(s.floodPct, 0)} %`)}${r("Critical", P(s.by[1]))}${r("High", P(s.by[2]))}${r("Low", P(s.by[3]))}${r("Waiting for acknowledgement", String(s.waiting))}${r("Time to acknowledge, mean · longest", s.ackN ? `${fmt(s.ackAvg, 0)} s · ${fmt(s.ackMax, 0)} s` : "—")}</table>
<div class="ph"><span>Most frequent</span></div>${s.top.length ? `<table class="kv">${s.top.map(x => `<tr><td>${esc(x.tag)} ${esc(x.text.toLowerCase())}</td><td class="n">${x.n}</td></tr>`).join("")}</table>` : `<div class="empty">No alarms yet.</div>`}
${s.chatter.length ? `<p class="al-n"><b>Chattering:</b> ${esc(names(s.chatter))}. Three or more alarms within 1 min. Give it more deadband or a longer delay.</p>` : ""}${s.stale.length ? `<p class="al-n"><b>Standing:</b> ${esc(names(s.stale))}. Active for more than ${STALE / 60} min. Repair the cause or correct the limit.</p>` : ""}
<p class="al-n mu">Common targets: about 1 alarm in 10 min, never more than 10. About 80 % low, 15 % high and 5 % critical.</p>`
}
export function renderDock() {
 const el = $("alm"); if (!ui.fs || building()) { const h = `<div class="ptools"><button data-al="set">Alarm settings…</button></div><div class="empty">Alarms show while the process runs (Run mode).</div>`, g = ui.fs ? h : ""; if (g !== last) { el.innerHTML = g; last = g } return }
 const S = sys(), L = S.list(), H = S.shelved(), hid = S.hidden(), n = L.filter(r => !r.ack).length; if (open && !L.some(r => r.key === open)) open = null;
 let h = `<div class="ptools"><button data-al="all" class="${n ? "on" : ""}"${n ? "" : " disabled"}>Acknowledge all${n ? ` (${n})` : ""}</button>${settings.get("alarmSound") && S.horn() ? `<button data-al="quiet">Silence</button>` : ""}<button data-al="sound" aria-pressed="${!!settings.get("alarmSound")}" title="Horn for new alarms">Horn ${settings.get("alarmSound") ? "on" : "off"}</button><button data-al="set">Settings…</button></div>
<div class="al-t" role="tablist">${TABS.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-al="tab" data-k="${k}" class="${tab === k ? "on" : ""}">${l}${k === "list" && L.length ? ` ${L.length}` : k === "shelf" && H.length + hid.length ? ` ${H.length + hid.length}` : ""}</button>`).join("")}</div>`;
 if (S.flood()) h += `<div class="al-f" role="alert"><b>Alarm flood.</b> Too many alarms to read one by one. Deal with the critical ones and with the first alarm.</div>`;
 if (tab === "list") h += L.length ? L.map(row).join("") : `<div class="empty">No alarms.</div>`;
 else if (tab === "shelf") {
  h += H.length ? H.map(s => `<div class="al p${s.pri}">${icon(s.pri)}<div class="m"><b>${esc(s.tag)}</b> ${esc(s.text)}<small>Until ${mmss(s.until)} · ${s.act ? "still active" : "normal now"}</small></div><div class="b"><button data-al="back" data-key="${esc(s.key)}">Show again</button></div></div>`).join("") : `<div class="empty">No shelved alarms. Shelve hides an alarm for a while. It comes back when the time is over, or at once if it becomes more serious.</div>`;
  if (hid.length) h += `<div class="ph"><span>Kept off the list by the settings</span></div>` + hid.map(r => `<div class="al p${r.pri}" data-id="${esc(r.id)}">${icon(r.pri)}<div class="m"><b>${esc(r.tag)}</b> ${esc(r.text)}<small>${r.hid === "oos" ? "Out of service" : "Suppressed while the machine stands still"}</small></div></div>`).join("")
 } else if (tab === "log") {
  const J = S.log().slice().reverse(); h += J.length ? `<div class="ptools"><button data-al="csv">Save as CSV</button></div>` + J.slice(0, 200).map(e => `<div class="al-l"><span class="tm">${mmss(e.t)}</span><span class="${e.e === "ALARM" ? "p" + e.pri : ""}">${EV[e.e]}</span><span>${esc(e.tag)} ${esc(e.text)}${e.note ? ` · ${esc(e.note)}` : ""}</span></div>`).join("") : `<div class="empty">No alarms since the start of this run.</div>`
 } else h += figures(S);
 if (h !== last) { const y = el.scrollTop; el.innerHTML = h; last = h; el.scrollTop = y }
}
const again = () => { take(); ui.dirty = true; renderDock(); poke() };
export function ackAll() { const n = sys().ackAll(); again(); return n }
export function silence() { sys().silence(); horn(); renderDock() }
$("alm").addEventListener("click", e => {
 const b = e.target.closest("[data-al]"); if (!b) { const d = e.target.closest("[data-id]"); if (d) { select({ u: d.dataset.id }); const u = unitBy(ui.fs, d.dataset.id); if (u) ensureVisible(u) } return }
 const a = b.dataset.al, k = b.dataset.key;
 if (a === "ack") { sys().ack(k); again() } else if (a === "all") ackAll(); else if (a === "quiet") silence();
 else if (a === "sound") { settings.set("alarmSound", !settings.get("alarmSound")); horn(); renderDock(); poke() }
 else if (a === "set") alarmTable(); else if (a === "tab") showAlarmTab(b.dataset.k); else if (a === "more") { open = k || null; renderDock() }
 else if (a === "shelve") { const w = sys().shelve(k, +b.dataset.s); open = null; if (w) toast(w, "w"); again() } else if (a === "back") { sys().unshelve(k); again() } else if (a === "csv") saveLog()
});
async function saveLog() { const r = await saveTextAs(`${fileSafe(ui.fs.name)}-alarms.csv`, logCSV(sys().log()), [{ description: "CSV", accept: { "text/csv": [".csv"] } }], "looplab-csv"); if (r.ok) toast(r.download ? `Download started: ${r.name}` : `Alarm history saved: ${r.name}`); else if (!r.cancelled) toast(`Could not save: ${r.error}`, "w") }

/* ---------- settings of all transmitters in one table ---------- */
const LIMS = ["ll", "l", "h", "hh"], bad = u => { const L = LIMS.map(k => u.p[k]).filter(v => typeof v === "number"); return L.some((v, i) => i && v <= L[i - 1]) };
const whyNot = (u, k) => building() ? "" : !mine(u) && !opOf(u.type, k) ? "Switch to Build mode to change the design" : setWhy(u, k);
function cells(u) {
 const V = VARS[u.p.v], lim = v => v === null || v === undefined ? v : +(+cvU(V.u, v)).toFixed(4), off = k => { const w = whyNot(u, k); return w ? ` disabled title="${esc(w)}"` : "" }, N = (k, l, v) => `<td><input class="num" inputmode="decimal" data-almk="${k}" aria-label="${esc(u.tag)} ${l}" value="${v === null || v === undefined ? "" : v}" placeholder="${LIMS.includes(k) ? "off" : ""}"${off(k)}></td>`;
 const S = (k, l) => `<td><select data-almk="${k}" aria-label="${esc(u.tag)} ${l}"${off(k)}>${[1, 2, 3].map(p => `<option value="${p}"${alarmSet(u, k) === p ? " selected" : ""}>${PRI[p]}</option>`).join("")}</select></td>`, M = ui.fs.units.filter(m => m.type === "pump" || m.type === "comp");
 return `<tbody data-au="${esc(u.id)}"><tr><th rowspan="2">${esc(u.tag)}<small>${esc(V.n)}, ${esc(unU(V.u) || "–")}</small>${bad(u) ? `<small class="e">Limits must rise from LL to HH</small>` : ""}</th>${N("ll", "LL", lim(u.p.ll))}${N("l", "L", lim(u.p.l))}${N("h", "H", lim(u.p.h))}${N("hh", "HH", lim(u.p.hh))}${S("prh", "priority of L and H")}${S("prhh", "priority of LL and HH")}${N("adl", "on delay", alarmSet(u, "adl"))}${N("aof", "off delay", alarmSet(u, "aof"))}${N("adb", "deadband", alarmSet(u, "adb"))}</tr>
<tr><td colspan="9"><div class="al-2"><label>What to do <input data-almk="act" maxlength="200" value="${esc(u.p.act || "")}" placeholder="Shown with the alarm"${off("act")}></label>${M.length ? `<label>No low alarms while stopped <select data-almk="sup"${off("sup")}><option value="">–</option>${M.map(m => `<option value="${esc(m.id)}"${u.p.sup === m.id ? " selected" : ""}>${esc(m.tag)}</option>`).join("")}</select></label>` : ""}<label class="c"><input type="checkbox" data-almk="aos"${u.p.aos ? " checked" : ""}${off("aos")}> Out of service</label></div></td></tr></tbody>`
}
/** Table of every transmitter's alarms; id: the one to start with. */
export function alarmTable(id) {
 const T = ui.fs.units.filter(u => u.type === "tx").sort((a, b) => a.tag.localeCompare(b.tag));
 modal(`<h3>Alarm settings</h3>${T.length ? `<p class="msg">An empty limit is off. Delays are in seconds, the deadband is in % of the range.</p><div class="al-w"><table class="al-s"><thead><tr><th>Transmitter</th><th>LL</th><th>L</th><th>H</th><th>HH</th><th>Priority L, H</th><th>Priority LL, HH</th><th title="The limit must be passed this long before the alarm comes">On delay</th><th title="The value must be normal this long before the alarm goes">Off delay</th><th title="How far the value must come back before the alarm goes">Deadband</th></tr></thead>${T.map(cells).join("")}</table></div>` : `<p class="msg">There are no transmitters on this sheet. Add one in Build mode: its limits raise the alarms.</p>`}<p class="note mu">Alarms of equipment (trip, overflow, stopped pump and others) need no settings. These settings do not change trips.</p><div class="btns"><button data-mclose class="on">Close</button></div>`);
 $("mbx").classList.add("wide", "al-m"); if (id) { const r = $("mbx").querySelector(`[data-au="${CSS.escape(id)}"]`); if (r) setTimeout(() => { r.scrollIntoView({ block: "nearest" }); const i = r.querySelector("input:not([disabled])"); if (i) i.focus() }, 40) }
}
$("mbx").addEventListener("change", e => {
 const el = e.target, k = el.dataset.almk, b = el.closest("[data-au]"); if (!k || !b || !ui.fs) return; const u = unitBy(ui.fs, b.dataset.au); if (!u) return;
 const redo = () => { const nx = document.createElement("table"), f = document.activeElement && document.activeElement.closest("[data-au]") === b ? document.activeElement.dataset.almk : null; nx.innerHTML = cells(u); const n = nx.firstElementChild; b.replaceWith(n); if (f) { const i = n.querySelector(`[data-almk="${f}"]`); if (i) i.focus() } };
 const w = whyNot(u, k); if (w) { toast(w, "w"); redo(); return }
 let v; if (k === "act") v = el.value.trim().slice(0, 200); else if (k === "sup") v = el.value; else if (k === "aos") v = el.checked; else if (LIMS.includes(k) && el.value.trim() === "") v = null; else { v = parseFloat(String(el.value).replace(",", ".")); if (!isFinite(v)) { toast("Enter a number", "w"); redo(); return } if (LIMS.includes(k)) v = backU(VARS[u.p.v].u, v); v = limit(u, k, v) }
 if (building()) snap(); u.p[k] = v; if (!building()) mark(`${u.tag} alarm setting: ${{ act: "what to do", sup: "suppression", aos: v ? "out of service" : "in service", adb: `deadband ${v} %`, adl: `on delay ${v} s`, aof: `off delay ${v} s`, prh: `L, H ${PRI[v]}`, prhh: `LL, HH ${PRI[v]}` }[k] || `${k.toUpperCase()} ${v === null ? "off" : `${fvU(VARS[u.p.v].u, v, VARS[u.p.v].d)} ${unU(VARS[u.p.v].u)}`}`}`);
 changed(true); redo()
});

/* ---------- horn ----------
   Off until the user switches it on. Two short tones every 1.6 s while an alarm is new, the process runs and nobody pressed
   Silence; higher for a higher priority. */
let ac = null, lastBeep = 0;
export function horn(now = performance.now()) {
 const p = ui.fs && ui.running && !building() && settings.get("alarmSound") ? sys().horn() : 0;
 if (!p) { if (ac && ac.state === "running") ac.suspend(); return false }
 if (now - lastBeep < 1600) return false; lastBeep = now;
 try {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ac = ac || new A(); if (ac.state === "suspended") ac.resume();
  for (const d of [0, 0.22]) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = { 1: 1000, 2: 760, 3: 560 }[p]; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.18) }
  return true
 } catch (_) { return false /* no sound device */ }
}
