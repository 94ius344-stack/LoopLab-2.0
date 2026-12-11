/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Projects on disk and in the in-app library: open, save, save as, export, recent and pinned projects,
   autosave to a recovery slot, and the unsaved-changes guard.
   On disk: the File System Access API where the browser has it (Edge, Chrome); the user's file handles are kept
   in IndexedDB so Recent can reopen them. Without it, opening uses a file chooser and saving downloads a file.
   Every success message is shown only after the operation has finished. */
import { ui, $, settings, sanitize, KEY } from "./state.js";
import { ser, exportText } from "../storage/import-export.js";
import { createRecents, createRecovery } from "../storage/projects.js";
import { esc } from "./symbols.js";
import { poke } from "./registry.js";
import { openSheet, openScenario, actsBar, modal, toast, loadMine, saveMine } from "./sheets.js";
import { openTask, taskById } from "./tasks.js";
import { ALL_SCN as SCN } from "../scenarios/catalog.js";
import { keepThumb } from "./thumbs.js";

export const recents = createRecents(localStorage, () => settings.get("recentMax"));
export const recovery = createRecovery(localStorage);
export const hasFS = () => typeof window.showOpenFilePicker === "function" && typeof window.showSaveFilePicker === "function";
export const PROJECT_TYPES = [{ description: "LoopLab project", accept: { "application/json": [".looplab", ".json"] } }];
const ext = (n, e) => /\.[\w-]+$/.test(n) ? n : n + e;
export const fileSafe = s => String(s || "project").trim().replace(/[\\/:*?"<>|]+/g, "").replace(/\s+/g, " ").slice(0, 60) || "project";

/* ---------- file handles (IndexedDB) ---------- */
let dbp = null;
function db() {
 if (!dbp) dbp = new Promise((ok, no) => { const r = indexedDB.open("looplab", 1); r.onupgradeneeded = () => r.result.createObjectStore("handles"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) });
 return dbp
}
const tx = (mode, f) => db().then(d => new Promise((ok, no) => { const t = d.transaction("handles", mode), s = t.objectStore("handles"), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error) }));
const putH = (id, h) => tx("readwrite", s => s.put(h, id)).catch(() => null);
const getH = id => tx("readonly", s => s.get(id)).catch(() => null);
const delH = id => tx("readwrite", s => s.delete(id)).catch(() => null);
let hidN = 0; const hid = () => "h" + Date.now().toString(36) + (hidN++).toString(36);

/* ---------- generic text files ---------- */
/** Asks where to save, then writes. {ok:true, name, handle?, download?} | {ok:false, cancelled?} | {ok:false, error} */
export async function saveTextAs(name, text, types = PROJECT_TYPES, id = "looplab") {
 if (hasFS()) {
  let h; try { h = await window.showSaveFilePicker({ suggestedName: name, types, id }) } catch (e) { return e && e.name === "AbortError" ? { ok: false, cancelled: true } : { ok: false, error: e.message || String(e) } }
  const w = await writeHandle(h, text); return w.ok ? { ok: true, name: h.name, handle: h } : w
 }
 try { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1500); return { ok: true, name, download: true } }
 catch (e) { return { ok: false, error: e.message || String(e) } }
}
async function writeHandle(h, text) {
 try { if (h.queryPermission && (await h.queryPermission({ mode: "readwrite" })) !== "granted" && (await h.requestPermission({ mode: "readwrite" })) !== "granted") return { ok: false, error: "Permission to write the file was not given." }
  const w = await h.createWritable(); await w.write(text); await w.close(); return { ok: true } }
 catch (e) { return { ok: false, error: e && e.name === "NotFoundError" ? "The file no longer exists." : (e.message || String(e)) } }
}
/** Lets the user pick files. Returns [{name, text, handle?}] or null when cancelled. */
export async function openText(types = PROJECT_TYPES, multiple = false, id = "looplab") {
 if (hasFS()) {
  let hs; try { hs = await window.showOpenFilePicker({ types, multiple, id }) } catch (e) { if (e && e.name === "AbortError") return null; throw e }
  return Promise.all(hs.map(async h => { const f = await h.getFile(); return { name: f.name, text: await f.text(), handle: h } }))
 }
 return new Promise(ok => {
  const i = document.createElement("input"); i.type = "file"; i.multiple = multiple; i.accept = types.flatMap(t => Object.values(t.accept).flat()).join(",");
  i.onchange = async () => ok(await Promise.all([...i.files].map(async f => ({ name: f.name, text: await f.text() }))));
  i.addEventListener("cancel", () => ok(null)); i.click()
 })
}

/* ---------- projects ---------- */
/** Opens a project from text (a LoopLab sheet, v1 or v2). Throws a friendly Error when it is not one. */
export function sheetFrom(text) {
 let raw; try { raw = JSON.parse(text) } catch (_) { throw new Error("This file is not a LoopLab project (it is not JSON).") }
 if (raw && raw.format === "looplab-exam-file") throw new Error("This is an exam file. Use Exams › Join exam to take it.");
 if (raw && raw.format === "looplab-result") throw new Error("This is an exam result. Use Exams › Manage exams › Results to grade it.");
 if (raw && raw.kind === "settings") throw new Error("This is a settings file. Use Settings › Import settings.");
 try { return sanitize(raw) } catch (_) { throw new Error("This file is not a LoopLab project.") }
}
function opened(f, file, drop) {
 openSheet(f, "build"); ui.file = file; ui.mod = false; poke(); if (file.recentId && (file.kind === "file" || file.kind === "upload")) keepThumb(file.recentId, f);
 if (drop) toast(`Opened · ${drop} damaged item${drop > 1 ? "s" : ""} left out`, "w")
}
export async function openProjectFile() {
 let r; try { r = await openText() } catch (e) { return fail("Could not open the file", e.message) } if (!r || !r[0]) return;
 const { name, text, handle } = r[0]; let s; try { s = sheetFrom(text) } catch (e) { return fail(`Could not open ${name}`, e.message) }
 let file = { kind: "file", name }; if (handle) { const id = hid(); await putH(id, handle); file.ref = id }
 const e = recents.touch({ kind: "file", ref: file.ref || "f:" + name, name: s.f.name, file: name }); file.recentId = e.id; if (!handle) file.kind = "upload";
 opened(s.f, file, s.drop)
}
export async function openRecent(id) {
 const e = recents.get(id); if (!e) return;
 if (e.kind === "example") { if (SCN.some(s => s.id === e.ref)) { openScenario(e.ref); return } return missing(e, "This example is no longer part of LoopLab.") }
 if (e.kind === "task") { if (taskById(e.ref)) { openTask(e.ref); return } return missing(e, "This is no longer part of LoopLab.") }
 if (e.kind === "library") { const m = loadMine().find(x => x.name === e.ref); if (!m) return missing(e, "It is no longer in the LoopLab library on this computer.");
  let s; try { s = sheetFrom(m.data) } catch (er) { return missing(e, er.message) } recents.touch(e); opened(s.f, { kind: "library", ref: m.name, name: m.name, recentId: e.id }, s.drop); return }
 if (e.kind === "file") {
  const h = e.ref && e.ref.startsWith("h") ? await getH(e.ref) : null;
  if (!h) return missing(e, "LoopLab can only reopen files it opened or saved with this browser. Use Open… to choose it again.");
  try { if (h.queryPermission && (await h.queryPermission({ mode: "readwrite" })) !== "granted" && (await h.requestPermission({ mode: "readwrite" })) !== "granted") return fail("Could not open " + e.file, "Permission to read the file was not given.") } catch (er) { return fail("Could not open " + e.file, er.message) }
  let text; try { text = await (await h.getFile()).text() } catch (er) { return missing(e, er && er.name === "NotFoundError" ? "The file was moved or deleted." : er.message) }
  let s; try { s = sheetFrom(text) } catch (er) { return fail(`Could not open ${e.file}`, er.message) }
  recents.touch(e); opened(s.f, { kind: "file", ref: e.ref, name: h.name, recentId: e.id }, s.drop)
 }
}
function missing(e, why) {
 modal(`<h3>Can't open “${esc(e.name)}”</h3><p class="msg">${esc(why)}</p><div class="btns"><button data-mclose>Close</button><button class="on" data-rmrec="${esc(e.id)}">Remove from Recent</button></div>`)
}
function fail(title, why) { modal(`<h3>${esc(title)}</h3><p class="msg">${esc(why || "Unknown error")}</p><div class="btns"><button data-mclose class="on">OK</button></div>`); return false }
document.addEventListener("click", e => { const b = e.target.closest("[data-rmrec]"); if (!b) return; const r = recents.get(b.dataset.rmrec); if (r && r.ref && r.ref.startsWith("h")) delH(r.ref); recents.remove(b.dataset.rmrec); $("modal").classList.remove("on"); poke() });

/** Ctrl+S. Resolves true when the project was saved. */
export async function saveProject() {
 if (!ui.fs) return false; syncName();
 if (ui.file && ui.file.kind === "file" && ui.file.ref) {
  const h = await getH(ui.file.ref); if (!h) return saveProjectAs();
  const w = await writeHandle(h, exportText(ui.fs)); if (!w.ok) { fail(`Could not save ${ui.file.name}`, w.error + " Use Save As to choose another place."); return false }
  return didSave(`Saved to ${ui.file.name}`)
 }
 if (ui.file && ui.file.kind === "library") return saveToLibrary();
 if (ui.file && ui.file.kind === "example") return saveExampleCopy();
 return saveProjectAs()
}
/** Save on an example never changes the example: the edited plant becomes a new project in the library, under a name not used yet.
    The copy keeps its link to the example, so its failure buttons still work. Versions kept by older releases still open and can be restored. */
function saveExampleCopy() {
 const m = loadMine(), used = n => m.some(x => x.name === n), base = ui.fs.name.replace(/ \(my version( \d+)?\)$/, "").slice(0, 44) + " (my version)";
 let n = base; for (let i = 2; used(n); i++) n = `${base.slice(0, -1)} ${i})`;
 ui.fs.name = n; $("nmI").value = n;
 const ok = saveToLibrary(`Saved as “${n}” in your library. The example itself is unchanged.`); if (ok) actsBar(); return ok
}
/** Ctrl+Shift+S: choose a file; from then on Save writes to it. */
export async function saveProjectAs() {
 if (!ui.fs) return false; syncName();
 const r = await saveTextAs(ext(fileSafe(ui.fs.name), ".looplab"), exportText(ui.fs));
 if (r.cancelled) return false; if (!r.ok) { fail("Could not save the project", r.error); return false }
 if (r.download) { ui.file = { kind: "download", name: r.name }; return didSave(`Download started: ${r.name} (see your Downloads folder)`) }
 const id = hid(); await putH(id, r.handle); const e = recents.touch({ kind: "file", ref: id, name: ui.fs.name, file: r.name });
 ui.file = { kind: "file", ref: id, name: r.name, recentId: e.id }; return didSave(`Saved to ${r.name}`)
}
/** Saves into the LoopLab library in this browser (the 1.0/2.0 "Saved" list; kept for older projects). */
export function saveToLibrary(msg) {
 if (!ui.fs) return false; syncName();
 const m = loadMine(), i = m.findIndex(x => x.name === ui.fs.name), rec = { name: ui.fs.name, data: ser(ui.fs), t: Date.now() }; if (i >= 0) m[i] = rec; else m.unshift(rec);
 if (!saveMine(m)) { fail("Could not save to the library", "This browser's storage is full or blocked. Use Save As to save a file instead."); return false }
 const e = recents.touch({ kind: "library", ref: ui.fs.name, name: ui.fs.name }); ui.file = { kind: "library", ref: ui.fs.name, name: ui.fs.name, recentId: e.id };
 return didSave(msg || (i >= 0 ? `Saved to library · replaced “${ui.fs.name}”` : `Saved to library as “${ui.fs.name}”`))
}
/** Ctrl+E: writes a copy; the open project stays where it is. */
export async function exportProject() {
 if (!ui.fs) return false; syncName();
 const r = await saveTextAs(ext(fileSafe(ui.fs.name), ".looplab"), exportText(ui.fs), PROJECT_TYPES, "looplab-export");
 if (r.cancelled) return false; if (!r.ok) { fail("Could not export", r.error); return false }
 toast(r.download ? `Download started: ${r.name}` : `Exported a copy to ${r.name}`); return true
}
function didSave(msg) { if (ui.file && ui.file.kind === "file" && ui.file.recentId) keepThumb(ui.file.recentId, ui.fs); ui.mod = false; recovery.clear(); toast(msg); poke(); return true }
function syncName() { const v = $("nmI").value.trim().slice(0, 60); if (v) ui.fs.name = v }

/* ---------- unsaved changes ---------- */
export const needsGuard = () => !!(ui.fs && ui.mod && !ui.task && !ui.exam && settings.get("confirmClose"));
/** Runs next() at once, or after the user saved or discarded unsaved work. */
export function guardUnsaved(next, verb = "continuing") {
 if (!needsGuard()) { next(); return }
 pend = next;
 modal(`<h3>Save changes to “${esc(ui.fs.name)}”?</h3><p class="msg">Your changes will be lost if you don't save them before ${esc(verb)}.</p><div class="btns"><button data-mclose>Cancel</button><button data-gdis>Don't save</button><button class="on" data-gsave>Save</button></div>`)
}
let pend = null;
$("mbx").addEventListener("click", async e => {
 if (e.target.closest("[data-gdis]")) { $("modal").classList.remove("on"); ui.mod = false; recovery.clear(); const f = pend; pend = null; if (f) f() }
 if (e.target.closest("[data-gsave]")) { $("modal").classList.remove("on"); const f = pend; pend = null; if (await saveProject() && f) f() }
});
window.addEventListener("beforeunload", e => { if (needsGuard() || (ui.exam && !ui.exam.asg && !ui.exam.done && !ui.exam.finished)) { e.preventDefault(); e.returnValue = "" } });

/* ---------- autosave / recovery ---------- */
let lastAuto = 0; export let autosavedAt = 0;
export function autosaveTick(now = Date.now()) {
 const s = settings.get("autosave"); if (!s || !ui.fs || !ui.mod || ui.task || ui.exam) return;
 if (now - lastAuto < s * 1000) return; lastAuto = now;
 if (recovery.save({ name: ui.fs.name, data: ser(ui.fs), mode: ui.mode, file: ui.file })) { autosavedAt = now; poke() }
}
setInterval(() => autosaveTick(), 5000);
/** Opens the recovered copy as unsaved work (Save then writes to the original file, if there was one). */
export function recoverNow() {
 const r = recovery.load(); if (!r) return false; let s; try { s = sheetFrom(r.data) } catch (e) { fail("Could not recover", e.message); recovery.clear(); poke(); return false }
 const f = s.f; openSheet(f, "build"); ui.file = r.file && (r.file.kind === "file" || r.file.kind === "library") ? r.file : null; ui.mod = true; poke();
 toast(`Recovered “${f.name}” from ${new Date(r.t).toLocaleTimeString()} · save it to keep it`); return true
}
