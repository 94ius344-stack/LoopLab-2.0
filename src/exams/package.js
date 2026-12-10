/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Exam package: schema, validation, exam code.
   An exam is an instructor's event schedule on a base process plus weighted objectives:
   {
     format: "looplab-exam", v: 1, id, code, title, brief, base, seed, limit (s), showScore,
     events: [{ t, kind: "fault", tag, k, p? } | { t, kind: "set", tag, field, value }]  (optional when: { tag, op: ">"|"<", v })
     objectives: [{ type: "hold", tag, lo, hi, from?, w } | { type: "auto", tag, from?, w }
                  | { type: "iae", tag, ref, w } | { type: "diag", w } | { type: "safety", w }]
   }
   Format 2 (the shared workspace) adds:
     clock (s)   real time allowed; limit stays the length of the process run
     allow       scenario permissions (scenarios/policy.js)
     econ        prices and reference for the economic evaluation (economics/meter.js), only with a "cost" objective
     base "own"  with sheet: the instructor's own flowsheet
     objectives  also { type: "quality", tag, lo, hi, from?, w }, { type: "normal", w }, { type: "cost", w }; "diag" means repaired
   Format 1 files keep their codes, rules and marking.
   The exam code LOOP-XXXX-XXX is a hash of the whole package, so an edited file no longer matches its code. */
import { faultsFor, FAULTS } from "../core/faults.js";
import { isOperating } from "../core/types.js";
import { BASE_IDS, baseSheet, buildBase } from "../scenarios/bases.js";
import { sanitize } from "../storage/import-export.js";
import { settle } from "../core/simulation.js";
import { checkPolicy } from "../scenarios/policy.js";
import { checkEcon } from "../economics/meter.js";

export const FORMAT = "looplab-exam", VERSION = 1, V2 = 2;
export const OBJECTIVES = {
 hold: "Keep a measurement in a band",
 auto: "Keep a controller out of MAN",
 iae: "Control error (IAE) at most",
 diag: "Diagnose every fault",
 safety: "No safety events"
};
/** Objectives of format 2, by report category. */
export const OBJ2 = {
 quality: { l: "Product quality in a band", cat: "Quality" },
 hold: { l: "Operating condition in a band", cat: "Operation" },
 auto: { l: "Controller in AUTO or CAS", cat: "Operation" },
 iae: { l: "Control error (IAE) at most", cat: "Stability" },
 normal: { l: "Normal operation at the end", cat: "Stability" },
 diag: { l: "Find and repair every fault", cat: "Faults" },
 safety: { l: "No safety events", cat: "Safety" },
 cost: { l: "Operating cost", cat: "Economics" }
};
/** The process of an exam, unsettled (baseOf) or settled and ready to run (startOf). */
export function baseOf(p) { return p.base === "own" ? sanitize(p.sheet).f : baseSheet(p.base) }
export function startOf(p) { if (p.base !== "own") return buildBase(p.base); const f = baseOf(p); settle(f, 900); f.ev = []; return f }
const B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";      // Crockford base-32: no I, L, O, U

/** FNV-1a, two 32-bit lanes; enough to tell exams apart and spot edited files (not cryptographic). */
export function hash(str) {
 let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
 for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c ^ (a >>> 7), 0x5bd1e995) >>> 0 }
 return [a, b]
}
/** Canonical JSON: keys sorted, so the same exam always hashes the same. */
export function canon(v) { return Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ":" + canon(v[k])).join(",")}}` : JSON.stringify(v) }
export function codeOf(pkg) {
 const { code, ...rest } = pkg; const [a, b] = hash(canon(rest)); let s = "";
 for (let i = 0; i < 7; i++) s += B32[((i < 4 ? a : b) >>> ((i % 4) * 5)) & 31];
 return `LOOP-${s.slice(0, 4)}-${s.slice(4)}`
}
export const CODE_RE = /^LOOP-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{3}$/;

/** New exam id. Uses the platform's random source when there is one (ids need not be reproducible). */
export function newId(rand) {
 const r = rand || (globalThis.crypto && globalThis.crypto.getRandomValues ? () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0] : null);
 if (!r) throw new Error("no random source for exam id");
 let s = ""; for (let i = 0; i < 10; i++) s += B32[r() & 31]; return "EX-" + s
}

/** Fill defaults and stamp the code. */
export function finalize(pkg) {
 const p = { format: FORMAT, v: VERSION, showScore: false, brief: "", seed: 1, events: [], objectives: [], ...pkg };
 p.events = p.events.map(e => ({ ...e })).sort((x, y) => x.t - y.t);
 delete p.code; p.code = codeOf(p); return p
}

/** Validation: returns a list of problems (empty when the package is usable). */
export function validateExam(p) {
 const err = [], E = m => err.push(m);
 if (!p || typeof p !== "object") return ["Not an exam file"];
 if (p.format !== FORMAT) E("Not a LoopLab exam file");
 const two = p.v === V2, O = two ? OBJ2 : OBJECTIVES;
 if (p.v !== VERSION && !two) E(`Exam format version ${p.v} is not supported`);
 if (!p.id) E("Missing exam id");
 if (!p.title || !String(p.title).trim()) E("Title is empty");
 let fs;
 if (two && p.base === "own") { try { fs = baseOf(p) } catch (_) { E("The flowsheet in the exam cannot be read"); return err } if (new Set(fs.units.map(u => u.tag)).size < fs.units.length) E("The flowsheet has two units with the same tag"); if (!fs.units.some(u => u.type === "feed")) E("The flowsheet has no feed") }
 else if (!BASE_IDS.includes(p.base)) { E(`Unknown process "${p.base}"`); return err }
 if (!(p.limit >= 60 && p.limit <= 7200)) E("Duration must be 1–120 min");
 if (two && !(p.clock >= 60 && p.clock <= 14400)) E("Real time allowed must be 1–240 min");
 if (!Number.isInteger(p.seed)) E("Seed must be a whole number");
 if (!fs) fs = baseSheet(p.base); const tagged = t => fs.units.find(u => u.tag === t);
 (p.events || []).forEach((e, i) => {
  const n = `Event ${i + 1}`, u = tagged(e.tag);
  if (!(e.t >= 0 && e.t < p.limit)) E(`${n}: time must be inside the exam`);
  if (!u) { E(`${n}: no unit ${e.tag || "(none)"}`); return }
  if (e.kind === "fault") { if (!faultsFor(u.type).some(f => f.k === e.k)) E(`${n}: ${u.tag} cannot have fault "${e.k}"`); else for (const [k, v] of Object.entries(e.p || {})) if (!(k in FAULTS[e.k].p) || !Number.isFinite(v)) E(`${n}: bad fault setting ${k}`) }
  else if (e.kind === "set") { if (!isOperating(u.type, e.field)) E(`${n}: ${e.field} is not an operating setting of ${u.tag}`); else if (!(Number.isFinite(e.value) || (e.field === "mode" && ["MAN", "AUTO", "CAS"].includes(e.value)) || typeof e.value === "boolean")) E(`${n}: bad value`) }
  else E(`${n}: unknown kind "${e.kind}"`);
  if (e.when) { const w = tagged(e.when.tag); if (!w || w.type !== "tx" || !["<", ">"].includes(e.when.op) || !Number.isFinite(e.when.v)) E(`${n}: bad condition`) }
 });
 const ob = p.objectives || [];
 if (!ob.length) E("Add at least one objective");
 ob.forEach((o, i) => {
  const n = `Objective ${i + 1}`, u = o.tag !== undefined ? tagged(o.tag) : null;
  if (!O[o.type]) { E(`${n}: unknown type`); return }
  if (!(o.w > 0)) E(`${n}: weight must be above 0`);
  if (o.type === "hold" || o.type === "quality") { if (!u || u.type !== "tx") E(`${n}: ${o.tag || "tag"} is not a transmitter`); if (!(o.hi > o.lo)) E(`${n}: high limit must be above low`) }
  if (o.type === "auto" || o.type === "iae") { if (!u || u.type !== "pid") E(`${n}: ${o.tag || "tag"} is not a controller`) }
  if (o.type === "iae" && !(o.ref > 0)) E(`${n}: IAE limit must be above 0`);
  if (o.type === "diag" && !(p.events || []).some(e => e.kind === "fault")) E(`${n}: there are no faults to diagnose`);
  if (o.from !== undefined && !(o.from >= 0 && o.from < p.limit)) E(`${n}: start time must be inside the exam`)
 });
 if (two) {
  checkPolicy(p.allow, fs.units.map(u => u.tag)).forEach(E);
  if (ob.some(o => o.type === "cost")) { checkEcon(p.econ, fs).forEach(E); if (!ob.some(o => o.type === "quality")) E("Operating cost needs a product quality objective, so that saving money cannot replace making product"); if (p.econ && !p.econ.ref && !(p.econ.base && p.econ.base.on > 0 && p.econ.base.cost > 0)) E("Operating cost: the undisturbed baseline makes no product on specification or costs nothing, so enter a reference solution") }
  for (const t of ["diag", "safety", "normal", "cost"]) if (ob.filter(o => o.type === t).length > 1) E(`Use "${O[t].l}" only once`)
 }
 if (p.code && p.code !== codeOf(p)) E("The exam file was changed after it was made (code does not match)");
 return err
}

/** Human-readable line for an event (instructor views only: it names the fault). */
export function eventLabel(e) {
 const w = e.when ? ` when ${e.when.tag} ${e.when.op} ${e.when.v}` : "";
 return e.kind === "fault" ? `${e.tag}: ${FAULTS[e.k] ? FAULTS[e.k].l : e.k}${w}` : `${e.tag} ${e.field} → ${e.value}${w}`
}
export function objectiveLabel(o) {
 const fr = o.from ? ` from ${Math.round(o.from / 60)} min` : "";
 switch (o.type) {
  case "quality": return `Product quality: ${o.tag} between ${o.lo} and ${o.hi}${fr}`;
  case "normal": return "Normal operation at the end (limits met, loops in AUTO)";
  case "cost": return "Operating cost per m³ of good product";
  case "hold": return `${o.tag} between ${o.lo} and ${o.hi}${fr}`;
  case "auto": return `${o.tag} in AUTO or CAS${fr}`;
  case "iae": return `${o.tag} IAE at most ${o.ref}`;
  case "diag": return "Diagnose every fault";
  case "safety": return "No trips, relief, overflow or rupture";
 }
 return o.type
}
