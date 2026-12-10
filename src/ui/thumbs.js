/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Flowsheet thumbnails for the start screen and the library: drawn from the project itself with the same symbols as the
   canvas. A project file on disk cannot be read before the user opens it, so a small copy of its drawing is kept in this
   browser when it is opened or saved. Without one, a plain placeholder is shown. */
import { preview } from "./canvas.js";
import { sanitize } from "./state.js";
import { ico } from "./icons.js";
import { ALL_SCN } from "../scenarios/catalog.js";
import { baseSheet } from "../scenarios/bases.js";
import { assignmentSheet, assignmentById } from "../scenarios/assignments.js";
import { exampleCopy } from "./sheets.js";
import { serT } from "../storage/import-export.js";

const KEY = "looplab.thumbs.v1", MAX = 16, cache = new Map();
const none = `<span class="th0">${ico("equip")}</span>`;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {} } catch (_) { return {} } };
function draw(key, get) { if (cache.has(key)) return cache.get(key); let h = none; try { const f = get(); if (f && f.units.length) h = preview(f) } catch (_) { /* unreadable project: placeholder */ } cache.set(key, h); return h }
/** Your own version of an example is drawn as you saved it. */
export const exampleThumb = id => { const x = exampleCopy(id); return x ? draw(`e:${id}:${x.t}`, () => sanitize(JSON.parse(x.data)).f) : draw("e:" + id, () => ALL_SCN.find(s => s.id === id).build()) };
export const baseThumb = id => draw("b:" + id, () => baseSheet(id));
export const asgThumb = id => draw("a:" + id, () => assignmentSheet(assignmentById(id)));
export const savedThumb = m => draw(`l:${m.name}:${m.t}`, () => sanitize(JSON.parse(m.data)).f);
export const fileThumb = id => { const t = read()[id]; return t ? draw(`f:${id}:${t.t}`, () => sanitize(JSON.parse(t.d)).f) : none };
/** Keeps the drawing of a project file for the Recent list. Storage full: the list simply shows the placeholder. */
export function keepThumb(id, f) { const o = read(); o[id] = { t: Date.now(), d: serT(f) }; for (const k of Object.keys(o).sort((a, b) => o[b].t - o[a].t).slice(MAX)) delete o[k]; try { localStorage.setItem(KEY, JSON.stringify(o)) } catch (_) { /* no thumbnail */ } }
export function dropThumb(id) { const o = read(); if (!o[id]) return; delete o[id]; try { localStorage.setItem(KEY, JSON.stringify(o)) } catch (_) { /* nothing to free */ } }
