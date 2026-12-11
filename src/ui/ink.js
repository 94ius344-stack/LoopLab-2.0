/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Sketch: free pen strokes on the sheet, for notes and mark-ups. A stroke is drawing only: the engine, the checks and the
   equipment never read it, and it never takes a click meant for equipment.
   ui.fs.ink = [{c, w, p:[x0,y0,x1,y1,…]}] in sheet units; absent when nothing is drawn, so files without a sketch stay as they were.
   In Build mode every change is one step of the normal undo. In Run mode, lessons and exams the sheet's undo is not open,
   so the sketch keeps an undo of its own. */
import { ui, $, cv, building } from "./state.js";
import { snap, undo, toWorld } from "./edit.js";
import { poke, onPoke } from "./registry.js";
import { renderAll } from "./canvas.js";
import { ico } from "./icons.js";
import { r1, inkPath, inkHits } from "../app/sketch.js";

export const INK_COLORS = { ink: "var(--tx)", blue: "var(--acc)", red: "var(--crit)", amber: "var(--warn)" };
const NAMES = { ink: "Ink: black on a light sheet, white on a dark one", blue: "Blue", red: "Red", amber: "Amber" };
export const INK_WIDTHS = [2, 5];
const MAX_STROKES = 500, MAX_POINTS = 4000;
let col = "blue", wid = 2, hidden = false, own = [];
export const inkMode = () => ui.ink || null;
export const inkHidden = () => hidden;
export const inkCount = () => ui.fs && ui.fs.ink ? ui.fs.ink.length : 0;

/* ---------- drawing ---------- */
const one = s => `<path class="ink" d="${inkPath(s.p)}" style="stroke:${INK_COLORS[s.c] || INK_COLORS.ink};stroke-width:${s.w}"/>`;
/** SVG of the sketch, for the top of the sheet. */
export function inkSvg() { return !ui.fs || !ui.fs.ink || hidden ? "" : `<g class="inkL" aria-hidden="true">${ui.fs.ink.map(one).join("")}</g>` }

/* ---------- changes ---------- */
const keep = () => JSON.stringify(ui.fs.ink || []);
/** Records the sketch before a change: the sheet's undo in Build mode, the sketch's own undo elsewhere. */
function before() { if (building()) snap(); else { own.push(keep()); if (own.length > 60) own.shift(); ui.mod = true } }
function after() { if (ui.fs.ink && !ui.fs.ink.length) delete ui.fs.ink; ui.mod = true; renderAll(); poke() }
export function inkUndo() { if (building()) { undo(); return } if (!own.length || !ui.fs) return; const L = JSON.parse(own.pop()); if (L.length) ui.fs.ink = L; else delete ui.fs.ink; after() }
export const inkCanUndo = () => building() ? ui.undoS.length > 0 : own.length > 0;
export function inkClear() { if (!inkCount()) return; before(); delete ui.fs.ink; after() }
export function inkShow(on) { hidden = !on; renderAll(); poke() }

/* ---------- mode and bar ---------- */
/** Pen, eraser or off (null). */
export function setInk(m) {
 ui.ink = ui.fs && m ? m : null; if (ui.ink && hidden) hidden = false;
 cv.classList.toggle("inking", ui.ink === "pen"); cv.classList.toggle("erasing", ui.ink === "erase");
 if (ui.ink) { ui.connecting = null; if (ui.pick) ui.pick = null } bar(); renderAll(); poke();
}
function bar() {
 let b = $("inkbar"); if (!ui.ink) { if (b) b.remove(); return }
 if (!b) { b = document.createElement("div"); b.id = "inkbar"; b.className = "inkbar"; b.setAttribute("role", "toolbar"); b.setAttribute("aria-label", "Sketch"); cv.parentElement.appendChild(b); b.addEventListener("click", act); b.addEventListener("pointerdown", e => e.stopPropagation()) }
 const on = (x, y) => x === y ? " on" : "", u = inkCanUndo() ? "" : " disabled";
 b.innerHTML = `<span class="ibl">Sketch</span>`
  + `<button data-ink="pen" class="${on(ui.ink, "pen")}" aria-pressed="${ui.ink === "pen"}" title="Pen: draw on the sheet">${ico("pen")}<span>Pen</span></button>`
  + `<button data-ink="erase" class="${on(ui.ink, "erase")}" aria-pressed="${ui.ink === "erase"}" title="Eraser: drag over a stroke to remove it">${ico("eraser")}<span>Eraser</span></button><i class="sep"></i>`
  + Object.keys(INK_COLORS).map(c => `<button data-col="${c}" class="ikc${on(col, c)}" aria-pressed="${col === c}" title="${NAMES[c]}" aria-label="${NAMES[c]}"><b style="background:${INK_COLORS[c]}"></b></button>`).join("") + `<i class="sep"></i>`
  + INK_WIDTHS.map((w, i) => `<button data-w="${w}" class="ikw${on(wid, w)}" aria-pressed="${wid === w}" title="${i ? "Thick" : "Thin"}" aria-label="${i ? "Thick" : "Thin"} line"><b style="height:${w}px"></b></button>`).join("") + `<i class="sep"></i>`
  + `<button data-do="undo"${u} title="Undo the last sketch change (Ctrl+Z)">${ico("undo")}</button>`
  + `<button data-do="clear"${inkCount() ? "" : " disabled"} title="Remove the whole sketch. Undo brings it back">${ico("clear")}<span>Clear</span></button>`
  + `<button data-do="done" class="done" title="Stop drawing (Esc)">Done</button>`;
}
function act(e) {
 const t = e.target.closest("button"); if (!t || t.disabled) return;
 if (t.dataset.ink) setInk(t.dataset.ink);
 else if (t.dataset.col) { col = t.dataset.col; if (ui.ink !== "pen") setInk("pen"); else bar() }
 else if (t.dataset.w) { wid = +t.dataset.w; if (ui.ink !== "pen") setInk("pen"); else bar() }
 else if (t.dataset.do === "undo") inkUndo();
 else if (t.dataset.do === "clear") inkClear();
 else if (t.dataset.do === "done") setInk(null);
}
onPoke(() => { if (ui.ink && !ui.fs) setInk(null); else if (ui.ink) bar() });

/* ---------- pointer ----------
   Listens in the capture phase, so while the pen or eraser is on the left button never reaches equipment, pipes or the
   selection box. The right and middle buttons and the wheel still pan and zoom. */
let cur = null;
function erase(e) { const w = toWorld(e.clientX, e.clientY), L = ui.fs.ink || [], H = inkHits(L, w.x, w.y, 6 / ui.cam.k); if (!H.length) return; if (!cur.changed) { before(); cur.changed = true } ui.fs.ink = L.filter((_, i) => !H.includes(i)); after() }
function live() { const s = cur.s; $("ghost").innerHTML = `<g class="inkL">${one(s.p.length === 2 ? { ...s, p: [...s.p, ...s.p] } : s)}</g>` }
cv.addEventListener("pointerdown", e => {
 if (!ui.ink || !ui.fs || e.button !== 0 || cur) return; e.stopImmediatePropagation(); e.preventDefault(); try { cv.setPointerCapture(e.pointerId) } catch (_) { }
 const w = toWorld(e.clientX, e.clientY); cur = { id: e.pointerId, changed: false };
 if (ui.ink === "erase") { erase(e); return }
 cur.s = { c: col, w: wid, p: [r1(w.x), r1(w.y)] }; live();
}, true);
cv.addEventListener("pointermove", e => {
 if (!cur || e.pointerId !== cur.id) return; e.stopImmediatePropagation();
 if (ui.ink === "erase") { erase(e); return }
 const w = toWorld(e.clientX, e.clientY), p = cur.s.p, x = r1(w.x), y = r1(w.y), dx = x - p[p.length - 2], dy = y - p[p.length - 1];
 if (dx * dx + dy * dy < (1.5 / ui.cam.k) ** 2 || p.length >= MAX_POINTS) return; p.push(x, y); live();
}, true);
function up(e) {
 if (!cur || e.pointerId !== cur.id) return; e.stopImmediatePropagation(); const c = cur; cur = null; $("ghost").innerHTML = "";
 if (ui.ink !== "pen" || !c.s || e.type === "pointercancel") return; const s = c.s; if (s.p.length === 2) s.p.push(s.p[0] + 0.5, s.p[1]);   // a dot
 before(); ui.fs.ink = [...(ui.fs.ink || []), s].slice(-MAX_STROKES); after();
}
cv.addEventListener("pointerup", up, true); cv.addEventListener("pointercancel", up, true);
for (const k of ["click", "dblclick"]) cv.addEventListener(k, e => { if (ui.ink && e.button === 0) e.stopImmediatePropagation() }, true);
window.addEventListener("keydown", e => {
 if (!ui.ink) return; const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
 if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); setInk(null) }
 else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && !building()) { e.preventDefault(); e.stopImmediatePropagation(); inkUndo() }
}, true);
