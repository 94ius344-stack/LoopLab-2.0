/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Assistant-made drafts, without any network access. requestText() writes a complete request that the instructor gives to
   an AI assistant of their choice; readDraft() turns the reply into an assignment draft. The reply is untrusted text:
   only known equipment, ports, values, events and tests are taken, everything else is listed as a problem, and nothing is
   used before the instructor has reviewed it in the builder. */
import { TYPES } from "../core/types.js";
import { KINDS } from "../core/constants.js";
import { MODEL_NEW } from "../core/models.js";
import { FAULTS } from "../core/faults.js";
import { UTILS, settable, cleanRules } from "../core/rules.js";
import { pointsOf } from "../core/points.js";
import { newSheet, addUnit, addStream, addSignal, byTag } from "../core/model.js";
import { sanitize, limit } from "../storage/import-export.js";
import { TESTS, GROUPS } from "../assessment/requirements.js";
import { OPS, ADDS, EXAM_DEFAULT } from "../scenarios/policy.js";

const USE = Object.keys(TYPES).filter(k => !TYPES[k].draw);
const plantText = fs => [...fs.units.map(u => `  ${u.tag}: ${u.type}${u.type === "tx" ? ` ${u.p.k} of ${(byId(fs, u.p.tg) || {}).tag || "a pipe"}` : ""}`), ...fs.streams.map(s => `  pipe ${end(fs, s.a)} > ${end(fs, s.b)}`), ...fs.signals.map(s => `  signal ${end(fs, s.a)} > ${end(fs, s.b)}`)].join("\n");
const byId = (fs, id) => fs.units.find(u => u.id === id), end = (fs, e) => `${(byId(fs, e[0]) || {}).tag}.${e[1]}`;

/** Transmitter ranges when the reply gives none. */
const RANGE = { F: [0, 20], L: [0, 100], P: [0, 10], T: [0, 150], pH: [0, 14], x: [0, 100] };
/** The request. idea: the instructor's own words. fs: the plant to keep, or null to let the assistant design one. */
export function requestText(idea, fs) {
 const ty = USE.map(k => { const T = TYPES[k]; return `  ${k} (${T.n}): ports ${T.ports.map(p => `${p[0]}[${p[3] === "p" ? "pipe" : "signal"} ${p[4]}]`).join(" ")}; p ${JSON.stringify(T.p)}; measurable ${pointsOf({ type: k, p: T.p }).map(p => `${p.k}=${p.l}${p.u ? ` ${p.u}` : ""}`).join(", ") || "none"}; events may set ${settable({ type: k }).join(", ") || "nothing"}` }).join("\n");
 return `You are helping an instructor draft a process-control assignment for LoopLab, an offline dynamic simulator. Reply with one JSON object and nothing else.

THE INSTRUCTOR'S IDEA
${String(idea).trim()}

PRINCIPLES
- Define the engineering problem and what a good result is. Do not prescribe the solution, and do not write objectives that only one control strategy can meet.
- The student builds and experiments freely. Then the design is put on a fresh plant, left alone until steady, and the events run as a test of "run_minutes". Objectives judge that test only, so nobody operates the plant during it.
- A fault is something the design must survive. Nobody repairs it.
- Use only the equipment, ports, values, faults and tests listed below. If part of the idea cannot be represented, leave it out and say so in "not_representable".
- The simulator handles liquid flow, tank level, temperature, strong acid/strong base pH without buffering, a generic composition tracer, isothermal gas pressure in drums, PID and logic. It has no reactions, boiling, two-phase flow, density differences or reverse flow.

${fs && fs.units.length ? `THE PLANT (keep it; leave "plant" out)\n${plantText(fs)}` : `PLANT
Give "plant": every pipe port takes one pipe; a pipe goes from an outlet port to an inlet port. A feed has p.mode "F" (fixed flow F) or "P" (fixed pressure P in barg). To let the student build everything, give an empty "units" list.`}

EQUIPMENT TYPES (key, ports, default parameters, measurable values)
${ty}
Units: flow L/s, pressure barg, temperature °C, area m², height m, level %, duty kW, time s. Transmitters (tx): p.k is one of ${Object.keys(KINDS).join(", ")}, p.v the variable (${Object.entries(KINDS).map(([k, x]) => `${k}: ${x.v.join("/")}`).join("; ")}), p.lo and p.hi the range.

FAULTS (key: equipment type, meaning)
${Object.entries(FAULTS).map(([k, f]) => `  ${k}: ${f.on}, ${f.l}`).join("\n")}
UTILITIES: ${Object.entries(UTILS).map(([k, l]) => `${k} (${l})`).join(", ")}

JSON FORMAT
{
 "title": "…", "problem": "text for the student, without naming hidden faults",
 "run_minutes": 20, "real_minutes": 0 (0 = no time limit),
 "plant": { "units": [{"tag":"TK-101","type":"tank","p":{"L0":50}}], "pipes": [["FEED-1.out","TK-101.in1"]], "signals": [["LT-101.out","LIC-101.pv"]], "measures": {"LT-101":"TK-101","FT-101":"pipe FEED-1.out"} },
 "events": [{"name":"Feed rises","at":300 (s, or null),"after":"name of another event or empty","delay":0,"when":[{"tag":"TK-101","k":"L","op":">","x":80}],"hold":0,"do":[{"k":"set","tag":"FEED-1","f":"F","v":8,"r":30 (ramp s)},{"k":"fault","tag":"P-101","f":"ptrip"},{"k":"util","f":"power","v":false},{"k":"note","v":"message to the operator"}]}],
 "objectives": [{"tag":"TK-101","k":"L","test":"range","lo":20,"hi":80,"need":95}, …, {"safety":true}],
 "allow": {"operate":[${Object.keys(OPS).map(k => `"${k}"`).join(",")}],"add":[${Object.keys(ADDS).map(k => `"${k}"`).join(",")}],"change_plant":false,"protect":["tags the student may not change"],"max":{"pump":1}},
 "not_representable": ["…"], "assumptions": ["…"]
}
TESTS: ${Object.entries({ range: "lo and/or hi, need (% of the time)", end: "lo and/or hi", settle: "x, tol, by (s)", dev: "x, tol", stable: "tol", recover: "lo and/or hi, within (s)", total: "lo and/or hi in m³ or kWh, for flows and duties" }).map(([k, d]) => `${k} (${TESTS[k]}): ${d}`).join("; ")}. Every test may have "from" and "to" (s). Instead of a tag you may use ${Object.entries(GROUPS).map(([k, l]) => `${k} (${l.toLowerCase()})`).join(", ")}.
MEANING of operate: ${Object.entries(OPS).map(([k, l]) => `${k} = ${l}`).join("; ")}. MEANING of add: ${Object.entries(ADDS).map(([k, l]) => `${k} = ${l}`).join("; ")}.`
}

/** First JSON object in a reply; assistants like to add words and code fences around it. */
function findJson(text) { const s = String(text || ""), a = s.indexOf("{"), b = s.lastIndexOf("}"); if (a < 0 || b <= a) throw new Error("There is no JSON object in this text"); try { return JSON.parse(s.slice(a, b + 1)) } catch (e) { throw new Error(`The JSON cannot be read: ${e.message}`) } }
const num = (v, d, lo, hi) => typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d, txt = (v, n) => String(v ?? "").trim().slice(0, n), list = v => Array.isArray(v) ? v : [];

/** Columns by distance from the sources, instruments above what they measure. The instructor can rearrange it later. */
function arrange(fs) {
 const eq = fs.units.filter(u => !TYPES[u.type].sig), col = new Map(eq.map(u => [u.id, 0])); for (let i = 0; i < eq.length; i++) for (const s of fs.streams) if (col.has(s.a[0]) && col.has(s.b[0]) && col.get(s.b[0]) < col.get(s.a[0]) + 1 && col.get(s.a[0]) + 1 < eq.length) col.set(s.b[0], col.get(s.a[0]) + 1);
 const row = {}; for (const u of eq) { const c = col.get(u.id), r = row[c] = (row[c] ?? -1) + 1; u.x = 100 + c * 150; u.y = 260 + r * 170 }
 const near = new Map(), put = (u, x, y) => { while (fs.units.some(o => o !== u && Math.abs(o.x - x) < 60 && Math.abs(o.y - y) < 60)) y -= 70; u.x = x; u.y = y; near.set(u.id, true) };
 for (const u of fs.units) if (u.type === "tx") { const s = fs.streams.find(x => x.id === u.p.tg), t = byId(fs, s ? s.a[0] : u.p.tg); put(u, (t ? t.x : 100) + (s ? 70 : 0), (t ? t.y : 260) - 110) }
 for (const u of fs.units) if (TYPES[u.type].sig && u.type !== "tx") { const g = fs.signals.find(x => x.b[0] === u.id), t = g && byId(fs, g.a[0]); put(u, (t && near.has(t.id) ? t.x : 100) + 80, (t && near.has(t.id) ? t.y : 100) - 60) }
}
function buildPlant(P, bad) {
 const fs = newSheet("Draft plant"); fs.model = { ...MODEL_NEW }; fs.start = "initial"; const port = (t, dir, kind) => { const m = /^(.*)\.([a-z0-9]+)$/i.exec(txt(t, 60)), u = m && byTag(fs, m[1]), q = u && TYPES[u.type].ports.find(p => p[0] === m[2]); if (!q || q[3] !== kind || q[4] !== dir) { bad.push(`${txt(t, 60)}: there is no such ${kind === "p" ? "pipe" : "signal"} ${dir === "out" ? "outlet" : "inlet"}`); return null } return [u, q[0]] };
 for (const r of list(P.units).slice(0, 80)) {
  const tag = txt(r && r.tag, 24), type = r && r.type; if (!USE.includes(type)) { bad.push(`${tag || "A unit"}: equipment type “${txt(type, 20)}” does not exist in LoopLab`); continue } if (!tag || tag.includes("|") || byTag(fs, tag)) { bad.push(`${tag || "A unit"}: every unit needs its own tag`); continue }
  const D = TYPES[type].p, p = {}; for (const [k, v] of Object.entries(r.p || {})) if (["string", "number", "boolean"].includes(typeof v) && (k in D || ["st", "style", "stroke", "ramp", "vol", "role", "cm"].includes(k))) p[k] = typeof v === "number" ? limit({ type, p: { ...D } }, k, v) : v; else bad.push(`${tag}: “${k}” is not a setting of a ${TYPES[type].n.toLowerCase()}`);
  if (type === "tx") { if (!KINDS[p.k]) { if (p.k) bad.push(`${tag}: unknown instrument ${txt(p.k, 8)}`); p.k = "FT" } if (!KINDS[p.k].v.includes(p.v)) p.v = KINDS[p.k].v[0]; delete p.tg; if (p.lo === undefined && p.hi === undefined) [p.lo, p.hi] = RANGE[p.v] } addUnit(fs, type, 0, 0, p, tag)
 }
 for (const l of list(P.pipes).slice(0, 160)) { const a = port(list(l)[0], "out", "p"), b = port(list(l)[1], "in", "p"); if (!a || !b) continue; if (fs.streams.some(s => (s.a[0] === a[0].id && s.a[1] === a[1]) || (s.b[0] === b[0].id && s.b[1] === b[1]))) bad.push(`${l.join(" to ")}: that port already has a pipe`); else addStream(fs, a[0], a[1], b[0], b[1]) }
 for (const l of list(P.signals).slice(0, 160)) { const a = port(list(l)[0], "out", "s"), b = port(list(l)[1], "in", "s"); if (a && b) addSignal(fs, a[0], a[1], b[0], b[1]) }
 for (const [t, at] of Object.entries(P.measures || {})) { const u = byTag(fs, t), m = /^pipe\s+(.*)$/.exec(txt(at, 60)), a = m && port(m[1], "out", "p"), s = a && fs.streams.find(x => x.a[0] === a[0].id && x.a[1] === a[1]), g = m ? s : byTag(fs, txt(at, 24)); if (!u || u.type !== "tx" || !g) bad.push(`${t}: what it measures was not found`); else u.p.tg = g.id }
 for (const u of fs.units) if (u.type === "tx" && !u.p.tg) bad.push(`${u.tag} does not measure anything yet`);
 arrange(fs); return sanitize(JSON.parse(JSON.stringify(fs))).f
}
/** Reply → { draft, problems, limits, assumptions }. fs: the plant that was kept, or null. Throws when there is no usable JSON. */
export function readDraft(text, fs) {
 const J = findJson(text), bad = []; if (!J || typeof J !== "object" || Array.isArray(J)) throw new Error("The reply is not an assignment");
 const plant = J.plant && typeof J.plant === "object" ? buildPlant(J.plant, bad) : fs; if (!plant) throw new Error("The reply describes no plant");
 const names = list(J.events).map(e => txt(e && e.name, 60)), rules = list(J.events).slice(0, 60).map((e, i) => { e = e || {}; const k = names.indexOf(txt(e.after, 60)); return { id: `e${i + 1}`, n: names[i] || `Event ${i + 1}`, on: true, at: typeof e.at === "number" ? e.at : null, after: e.after && k >= 0 ? `e${k + 1}` : "", dly: e.delay, when: list(e.when), any: !!e.any, hold: e.hold, rep: !!e.repeat, do: list(e.do) } }), clean = cleanRules(rules);
 rules.forEach((r, i) => { const c = clean.find(x => x.id === r.id); if (!c || c.do.length < r.do.length || c.when.length < r.when.length) bad.push(`${r.n}: some actions or conditions are not possible in LoopLab and were left out`); if (list(J.events)[i].after && !r.after) bad.push(`${r.n}: the event it follows was not found`) });
 const limitS = Math.round(num(J.run_minutes, 20, 1, 120) * 60), clock = J.real_minutes > 0 ? Math.round(num(J.real_minutes, 60, 1, 240) * 60) : 0, obj = [];
 for (const o of list(J.objectives).slice(0, 30)) {
  if (!o || typeof o !== "object") continue; if (o.safety) { if (!obj.some(x => x.type === "safety")) obj.push({ type: "safety" }); continue } if (!Object.hasOwn(TESTS, o.test)) { bad.push(`An objective uses the unknown test “${txt(o.test, 20)}”`); continue }
  const r = { type: "req", tag: txt(o.tag, 24), k: txt(o.k, 8), test: o.test }; for (const k of ["lo", "hi", "x", "tol", "by", "within", "need", "from", "to"]) if (typeof o[k] === "number" && isFinite(o[k])) r[k] = o[k]; if (o.when && typeof o.when === "object") r.when = { tag: txt(o.when.tag, 24), k: txt(o.when.k, 8), op: o.when.op, x: o.when.x }; obj.push(r)
 }
 const A = J.allow || {}, tags = plant.units.map(u => u.tag), pick = (L, D, all, w) => Array.isArray(L) ? L.filter(k => Object.hasOwn(all, k) || (bad.push(`Unknown permission “${txt(k, 20)}” (${w})`), false)) : D;
 const allow = { ops: pick(A.operate, EXAM_DEFAULT.ops.slice(), OPS, "operate"), add: pick(A.add, EXAM_DEFAULT.add.slice(), ADDS, "add"), maint: false, see: true, lock: [] }; if (A.change_plant) { allow.edit = true; allow.keep = list(A.protect).map(t => txt(t, 24)).filter(t => tags.includes(t)) } if (!plant.units.length && !allow.add.includes("plant")) allow.add = Object.keys(ADDS);
 if (A.max && typeof A.max === "object") { const m = {}; for (const [k, n] of Object.entries(A.max)) if (USE.includes(k) && Number.isInteger(n) && n >= 0) m[k] = n; if (Object.keys(m).length) allow.max = m }
 return { draft: { title: txt(J.title, 80), brief: txt(J.problem, 4000), sheet: JSON.parse(JSON.stringify(plant)), limit: limitS, clock, rules: clean, objectives: obj, allow, draft: true, judge: "design" }, problems: [...new Set(bad)], limits: list(J.not_representable).map(x => txt(x, 300)).filter(Boolean).slice(0, 20), assumptions: list(J.assumptions).map(x => txt(x, 300)).filter(Boolean).slice(0, 20) }
}
