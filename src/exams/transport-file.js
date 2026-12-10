/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Files that carry exams and results between instructor and student, and the instructor's local store.
   Exam files are scrambled so the faults are not readable in a text editor. This is NOT encryption:
   anyone with this source code can unscramble them. */
import { createRng } from "../core/rng.js";
import { hash, validateExam, VERSION, CODE_RE } from "./package.js";

const COPY = "© 2026 Nour Mustafa. All rights reserved. LoopLab — Process Control Training & Simulation.";
const enc = new TextEncoder(), dec = new TextDecoder();
function xor(bytes, key) { const r = createRng(hash(key)[0]).next; const out = new Uint8Array(bytes.length); for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ ((r() * 256) & 255); return out }
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function encodeExam(pkg) {
 return JSON.stringify({ format: "looplab-exam-file", v: pkg.v || VERSION, app: "LoopLab", copyright: COPY, id: pkg.id, code: pkg.code, title: pkg.title, data: b64(xor(enc.encode(JSON.stringify(pkg)), pkg.id)) }, null, 1)
}
/** Returns {pkg} or {error}. */
export function decodeExam(text) {
 let o; try { o = JSON.parse(text) } catch (_) { return { error: "This is not a LoopLab exam file" } }
 if (!o || o.format !== "looplab-exam-file" || typeof o.data !== "string") return { error: "This is not a LoopLab exam file" };
 let pkg; try { pkg = JSON.parse(dec.decode(xor(unb64(o.data), o.id))) } catch (_) { return { error: "The exam file is damaged" } }
 const e = validateExam(pkg); return e.length ? { error: e[0] } : { pkg }
}

/** Normalises what a student typed: case, spaces and missing dashes ("loop abcd efg" → "LOOP-ABCD-EFG").
    Returns the code, or null when it cannot be an exam code. */
export function normCode(s) {
 const t = String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/^LOOP/, "");
 if (t.length !== 7) return null; const c = `LOOP-${t.slice(0, 4)}-${t.slice(4)}`;
 return CODE_RE.test(c) ? c : null
}
/** Join step 2: checks an exam file against the code the student entered.
    The code is a checksum of the exam, so a file that was edited, or belongs to another exam, does not match.
    Returns {pkg} or {error, why} where why is "format" | "file" | "altered" | "mismatch". */
export function joinExam(text, code) {
 const c = normCode(code); if (!c) return { error: "That is not an exam code. Codes look like LOOP-7KQ2-M9X.", why: "format" };
 if (!text || !String(text).trim()) return { error: "The exam file is empty.", why: "file" };
 let outer; try { outer = JSON.parse(text) } catch (_) { return { error: "This is not a LoopLab exam file.", why: "file" } }
 const r = decodeExam(text);
 if (r.error) {
  if (/changed after/.test(r.error)) return { error: "This exam file was changed after the instructor made it. Ask for a fresh copy.", why: "altered" };
  // a real exam file whose scrambled contents no longer decode or validate: damaged in transit or edited by hand
  if (outer && outer.format === "looplab-exam-file") return { error: "This exam file is damaged or was edited. Ask your instructor for a fresh copy.", why: "altered" };
  return { error: r.error, why: "file" }
 }
 if (r.pkg.code !== c) return { error: `This file is a different exam (${r.pkg.code}), not ${c}. Check the code or the file.`, why: "mismatch" };
 if (outer.code && outer.code !== r.pkg.code) return { error: "The exam file's label does not match its contents. Ask for a fresh copy.", why: "altered" };
 return { pkg: r.pkg }
}

/** session (format 2): real-time record of the attempt, as this computer saw it. work: { design, text } when the design is judged. */
export function makeResult(pkg, ex, student, claimed, at, session, work) {
 return { format: "looplab-result", v: pkg.v || VERSION, app: "LoopLab", copyright: COPY, examId: pkg.id, code: pkg.code, title: pkg.title, student, at, endN: ex.n, finished: ex.done, claimed, log: ex.log, resumes: ex.resumes || [], ...(session ? { session } : {}), ...(work || {}) }
}
export function encodeResult(r) { return JSON.stringify(r) }
export function decodeResult(text) {
 let o; try { o = JSON.parse(text) } catch (_) { return { error: "This is not a LoopLab result file" } }
 if (!o || o.format !== "looplab-result" || !Array.isArray(o.log) || !Number.isInteger(o.endN)) return { error: "This is not a LoopLab result file" };
 if (!String(o.student || "").trim()) return { error: "Result has no student name" };
 return { res: o }
}

/** Instructor's store: exams they made and the results they graded. `storage` is localStorage or a stand-in. */
export function createExamStore(storage) {
 const get = k => { try { return JSON.parse(storage.getItem(k) || "null") } catch (_) { return null } };
 const put = (k, v) => { try { storage.setItem(k, JSON.stringify(v)); return true } catch (_) { return false } };
 const EK = "looplab.exams.v1", RK = "looplab.results.v1";
 return {
  exams: () => get(EK) || [],
  saveExam(pkg) { const L = (get(EK) || []).filter(x => x.id !== pkg.id); L.unshift(pkg); return put(EK, L) },
  removeExam(id) { put(EK, (get(EK) || []).filter(x => x.id !== id)); const R = get(RK) || {}; delete R[id]; put(RK, R) },
  results: id => (get(RK) || {})[id] || [],
  /** Keep a graded result (summary only); the same student's identical log replaces the earlier one. */
  saveResult(id, r) { const R = get(RK) || {}, L = R[id] || [], key = `${r.student}|${hash(JSON.stringify(r.design || r.log))[0]}`; R[id] = L.filter(x => x.key !== key).concat({ ...r, key }); return put(RK, R) },
  removeResult(id, key) { const R = get(RK) || {}; R[id] = (R[id] || []).filter(x => x.key !== key); put(RK, R) }
 }
}
