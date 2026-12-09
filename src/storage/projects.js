/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Recent and pinned projects, and the crash-recovery slot (no DOM; any Storage-like object).
   A recent entry: {id, name, kind, ref, t, pinned}
     kind "file"     ref = id of the file handle kept in IndexedDB (the user's own file on disk)
     kind "library"  ref = name in the in-app library (looplab.sheets.v1)
     kind "example"  ref = example id;  kind "task" ref = lesson / troubleshooting id
   The recovery slot holds the last autosave of unsaved work; it is cleared when that work is saved or
   deliberately discarded, so finding it at start-up means work was left unsaved. */

export const RECENT_KEY = "looplab.recent.v1", RECOVERY_KEY = "looplab.recovery.v1";
const KINDS = ["file", "library", "example", "task"];
const ok = e => e && typeof e.id === "string" && KINDS.includes(e.kind) && typeof e.name === "string" && typeof e.t === "number";

export function createRecents(storage, max = () => 10) {
 const read = () => { try { const a = JSON.parse(storage.getItem(RECENT_KEY) || "[]"); return Array.isArray(a) ? a.filter(ok) : [] } catch (_) { return [] } };
 const write = a => { try { storage.setItem(RECENT_KEY, JSON.stringify(a)); return true } catch (_) { return false } };
 const trim = a => { const m = max(), pin = a.filter(e => e.pinned), rest = a.filter(e => !e.pinned).slice(0, m); return [...pin, ...rest].sort((x, y) => y.t - x.t) };
 return {
  list: () => read().sort((x, y) => y.t - x.t),
  /** Adds or refreshes an entry (same kind + ref, or same id). Returns the stored entry. */
  touch(e, now = Date.now()) {
   const a = read(), i = a.findIndex(x => x.id === e.id || (x.kind === e.kind && x.ref === e.ref && e.ref !== undefined));
   const old = i >= 0 ? a.splice(i, 1)[0] : {};
   const n = { id: old.id || e.id || `r${now.toString(36)}${Math.floor(now % 997)}`, name: String(e.name || "Untitled").slice(0, 60), kind: e.kind, ref: e.ref, t: now, pinned: !!old.pinned, file: e.file || old.file };
   a.unshift(n); write(trim(a)); return n
  },
  pin(id, on) { const a = read(), e = a.find(x => x.id === id); if (!e) return false; e.pinned = on === undefined ? !e.pinned : !!on; return write(trim(a)) },
  remove(id) { return write(read().filter(x => x.id !== id)) },
  clear(keepPinned = true) { return write(keepPinned ? read().filter(e => e.pinned) : []) },
  get: id => read().find(x => x.id === id) || null
 }
}

export function createRecovery(storage) {
 return {
  /** Saves {name, data, mode, recentId} with a timestamp. Returns false when storage refused. */
  save(o, now = Date.now()) { try { storage.setItem(RECOVERY_KEY, JSON.stringify({ ...o, t: now })); return true } catch (_) { return false } },
  load() { try { const o = JSON.parse(storage.getItem(RECOVERY_KEY) || "null"); return o && typeof o.data === "string" && typeof o.t === "number" ? o : null } catch (_) { return null } },
  clear() { try { storage.removeItem ? storage.removeItem(RECOVERY_KEY) : storage.setItem(RECOVERY_KEY, "null") } catch (_) { /* nothing to clear */ } }
 }
}
