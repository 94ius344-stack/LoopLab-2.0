/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Instructor's assignment builder (format 3). New assignments judge the design by a standard test (exams/design.js); the
   older way, judging the student's own run, remains for operating exercises. Contents: starting plant, problem, events, objectives, constraints, evidence and marks.
   The assignment states the engineering problem; how it is solved is the student's business. Marks are optional, prices
   are always the instructor's. Copies of older exams keep their objectives; their events become project events. */
import { compile, checkRules } from "../engine.js";
import { TYPES } from "../core/types.js";
import { VARS } from "../core/constants.js";
import { MODEL_NEW, modelOf } from "../core/models.js";
import { newSheet } from "../core/model.js";
import { cleanRules } from "../core/rules.js";
import { esc } from "./symbols.js";
import { ico } from "./icons.js";
import { ui, $ } from "./state.js";
import { poke } from "./registry.js";
import { modal, toast } from "./sheets.js";
import { openText, sheetFrom } from "./files.js";
import { store, baseName } from "./exams.js";
import { openRules, ruleText } from "./rules-ui.js";
import { preview } from "./canvas.js";
import { BASE_IDS, baseSheet } from "../scenarios/bases.js";
import { OPS, ADDS, EXAM_DEFAULT, addGroup } from "../scenarios/policy.js";
import { resources, checkEcon } from "../economics/meter.js";
import { finalize, validateExam, reviewNotes, toRules, newId, OBJ2, EVIDENCE, baseOf, V2, V3 } from "../exams/package.js";
import { TESTS, GROUPS, STATUS, pointsFor, totalOf, reqLabel, isReq } from "../assessment/requirements.js";
import { testDesign, isDesign } from "../exams/design.js";
import { baseline, startExam, advance } from "../exams/runner.js";
import { scoreRun } from "../exams/grader.js";
import { startBalance, tickBalance, readBalance } from "../analysis/balance.js";
import { requestText, readDraft } from "../exams/ai-draft.js";
import { ser } from "../storage/import-export.js";

const num = v => v === "" || v === null || v === undefined ? NaN : +v, clone = o => JSON.parse(JSON.stringify(o)), show = v => Number.isFinite(v) ? v : "";
let dr = null, errs = [], seen = null, trial = null, ai = null;

/** from: an exam to copy (older formats are copied into format 3), or null. With a project open, that project is the plant. */
export function openBuilder(from) {
 const cur = ui.fs && !ui.task && !ui.exam && $("sheet").classList.contains("on") && ui.fs.units.length;
 dr = from ? clone(from) : { judge: "design", title: "", brief: "", base: "own", sheet: blank(), seed: 1, limit: 1200, clock: 0, showScore: true, marks: false, events: [], rules: [], objectives: [], allow: { ...clone(EXAM_DEFAULT), see: true }, evidence: Object.keys(EVIDENCE) };
 if (from) { dr.title = `${from.title} (copy)`.slice(0, 80); delete dr.id; delete dr.code; if (from.v < V2) dr.clock = Math.min(14400, from.limit * 2); if (from.v < V3) { dr.marks = true; dr.rules = toRules(from.events); dr.events = []; dr.evidence = Object.keys(EVIDENCE) } }
 dr.v = V3; dr.allow = dr.allow || clone(EXAM_DEFAULT); dr.watch = dr.watch || []; if (dr.econ) delete dr.econ.base; errs = []; seen = trial = ai = null; if (!from && cur) usePlant(ui.fs);
 const p = $("page"); p.dataset.kind = "builder"; p.classList.add("on"); render(); p.querySelector(".pc").scrollTop = 0; poke()
}
function blank() { const f = newSheet("Empty plant"); f.model = { ...MODEL_NEW }; f.start = "initial"; return own(f) }
/** A project becomes the starting plant; its events and problem statement come along. */
function usePlant(f) { setPlant(own(f)); dr.rules = cleanRules(clone(f.events || [])); if (f.brief && !dr.brief) dr.brief = f.brief; if (!dr.title) dr.title = f.name.slice(0, 80) }
const close = () => { dr = null; $("page").classList.remove("on"); poke() };
const sheet = () => baseOf(dr);
const own = f => { const s = JSON.parse(ser(f)); s.units.forEach(u => { delete u.fault }); delete s.ev; delete s.scn; delete s.s; delete s.events; delete s.brief; delete s.view; return s };

const opt = (L, v, none = "Choose…") => `<option value="">${none}</option>` + L.map(([k, l]) => `<option value="${esc(k)}"${k === v ? " selected" : ""}>${esc(l)}</option>`).join("");
const chk = (attr, on, l) => `<label class="chk"><input type="checkbox" ${attr}${on ? " checked" : ""}> ${esc(l)}</label>`;
/* ---------- objectives ---------- */
const nI = (i, k, v, ph, l) => `<input data-o="${i}|${k}" type="number" step="any" value="${show(v)}" placeholder="${ph}" aria-label="${l || ph}">`;
/** Value list for a tag that is not on the plant yet: the instructor says what kind of equipment it will be. */
const kinds = () => Object.entries(TYPES).filter(([k, T]) => !T.draw && pointsFor({ units: [{ type: k, tag: "?", p: T.p }] }, "?").length).map(([k, T]) => [k, T.n]);
function reqCard(o, i, fs) {
 if (o.type === "spend") return `<div class="ob-r"><span>Operating cost at most</span>${nI(i, "hi", o.hi, "amount")}<span class="mu">${esc((dr.econ && dr.econ.cur) || "")} (prices below)</span></div>`;
 const U = fs.units.filter(u => pointsFor(fs, u.tag).length).sort((a, b) => a.tag.localeCompare(b.tag)), away = o.ft !== undefined || (o.tag && o.tag[0] !== "@" && !U.some(u => u.tag === o.tag));
 const P = away ? pointsFor({ units: [{ type: o.ft || "tank", tag: "?", p: TYPES[o.ft || "tank"].p }] }, "?") : pointsFor(fs, o.tag), p = P.find(x => x.k === o.k), u = p ? p.u : "", lim = `${nI(i, "lo", o.lo, "low", "Low limit")}<span>to</span>${nI(i, "hi", o.hi, "high", "High limit")}<span class="mu">${esc(o.test === "total" ? (totalOf(u) || { u }).u : u)}</span>`, unit = `<span class="mu">${esc(u)}</span>`;
 const T = { range: `${lim}<span>for</span>${nI(i, "need", o.need ?? 95, "95", "Share of time")}<span class="mu">% of the time</span>`, end: lim, settle: `${nI(i, "x", o.x, "target")}<span>±</span>${nI(i, "tol", o.tol, "tolerance")}${unit}<span>within</span>${nI(i, "by", o.by, "seconds")}<span class="mu">s</span>`, dev: `${nI(i, "tol", o.tol, "tolerance")}${unit}<span>from</span>${nI(i, "x", o.x, "value")}`, stable: `${nI(i, "tol", o.tol, "amount")}${unit}`, recover: `${lim}<span>within</span>${nI(i, "within", o.within, "seconds")}<span class="mu">s</span>`, total: lim }[o.test] || "";
 const c = o.when, cP = c ? pointsFor(fs, c.tag) : [];
 return `<div class="ob-r"><select data-o="${i}|tag" aria-label="What is measured"><option value="">Choose…</option><optgroup label="Groups">${Object.entries(GROUPS).map(([k, l]) => `<option value="${k}"${k === o.tag ? " selected" : ""}>${l}</option>`).join("")}</optgroup><optgroup label="On the plant">${U.map(x => `<option${x.tag === o.tag && !away ? " selected" : ""}>${esc(x.tag)}</option>`).join("")}</optgroup><option value="?"${away ? " selected" : ""}>Something the student builds…</option></select>${away ? `<input data-o="${i}|name" maxlength="24" value="${esc(o.tag === "?" ? "" : o.tag || "")}" placeholder="tag, e.g. TK-101" aria-label="Tag the student must use"><select data-o="${i}|ft" aria-label="Kind of equipment">${kinds().map(([k, l]) => `<option value="${k}"${k === (o.ft || "tank") ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>` : ""}<select data-o="${i}|k" aria-label="Value">${opt(P.map(x => [x.k, x.l]), o.k)}</select><select data-o="${i}|test" aria-label="Test">${opt(Object.entries(TESTS).filter(([k]) => k !== "total" || totalOf(u)), o.test)}</select></div>
<div class="ob-r">${T}</div><div class="ob-r"><span>From</span>${nI(i, "from", (o.from || 0) / 60, "0", "From minute")}<span>to</span>${nI(i, "to", Number.isFinite(o.to) ? o.to / 60 : undefined, "end", "To minute")}<span class="mu">min of process time</span>${c ? `<span>only while</span><select data-ow="${i}|tag" aria-label="Condition tag">${opt(U.map(x => [x.tag, x.tag]), c.tag)}</select><select data-ow="${i}|k" aria-label="Condition value">${opt(cP.map(x => [x.k, x.l]), c.k)}</select><select data-ow="${i}|op" aria-label="Comparison"><option value=">"${c.op === ">" ? " selected" : ""}>above</option><option value="<"${c.op === "<" ? " selected" : ""}>below</option></select><input data-ow="${i}|x" type="number" step="any" value="${show(c.x)}" aria-label="Condition limit"><button data-b="delW" data-i="${i}">No condition</button>` : `<button data-b="addW" data-i="${i}">Add condition</button>`}</div>`
}
/** Objective kinds inherited from format 2 and the plain safety and repair ones. */
function oldCard(o, i, fs) {
 const band = o.type === "hold" || o.type === "quality", L = fs.units.filter(u => band ? u.type === "tx" : u.type === "pid"), t = band && fs.units.find(x => x.tag === o.tag), tags = band || o.type === "auto" || o.type === "iae";
 if (o.type === "cost") return `<div class="ob-r mu">Cost per m³ of good product compared with a reference, set under Operating cost.</div>`;
 return tags ? `<div class="ob-r"><select data-o="${i}|tag" aria-label="Tag">${opt(L.map(x => [x.tag, x.tag]), o.tag)}</select>${band ? `${nI(i, "lo", o.lo, "low")}<span>to</span>${nI(i, "hi", o.hi, "high")}<span class="mu">${t ? esc(VARS[t.p.v].u) : ""}</span>` : o.type === "iae" ? nI(i, "ref", o.ref, "limit") : ""}${o.type === "iae" ? "" : `<span>from</span>${nI(i, "from", (o.from || 0) / 60, "0", "From minute")}<span class="mu">min. Two minutes after each upset are not counted.</span>`}</div>` : ""
}
const KIND = { req: "Requirement on a value", safety: "Nothing overflows, bursts or is released", spend: "Operating cost limit" }, desg = () => dr.judge === "design";
function objectives(fs) {
 const WT = dr.objectives.reduce((a, o) => a + (o.w > 0 ? o.w : 0), 0) || 1;
 return dr.objectives.map((o, i) => { const K = KIND[o.type] ? KIND : { ...KIND, [o.type]: OBJ2[o.type].l }; let l = ""; try { l = o.type === "req" && o.test && o.k ? reqLabel({ ...clean(o), n: "" }, fs) : "" } catch (_) { l = "" }
  return `<div class="ob"><div class="ob-h"><b>${i + 1}</b><select data-o="${i}|type" aria-label="Objective">${Object.entries(K).map(([k, x]) => `<option value="${k}"${k === o.type ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>${dr.marks ? `<label>Weight ${nI(i, "w", o.w ?? 0, "0", "Weight")}<span class="mu">${Math.round((o.w || 0) / WT * 100)} %</span></label>` : ""}<button data-b="delO" data-i="${i}" aria-label="Remove objective">✕</button></div>${isReq(o) ? reqCard(o, i, fs) : oldCard(o, i, fs)}${l && !/NaN|undefined/.test(l) ? `<p class="ob-t">${esc(l)}</p>` : ""}</div>` }).join("")
}
/** Objective without the fields only the builder uses. A tag the student builds keeps its label and unit for the text. */
function clean(o) { const { ft, ...r } = o; if (o.type !== "req") return r; if (ft !== undefined) { const p = pointsFor({ units: [{ type: ft, tag: "?", p: TYPES[ft].p }] }, "?").find(x => x.k === o.k); if (p) { r.l = p.l.toLowerCase(); r.u = p.u } } for (const k of Object.keys(r)) if (typeof r[k] === "number" && !Number.isFinite(r[k])) delete r[k]; return r }

/* ---------- page ---------- */
function render() {
 const fs = sheet(), U = f => fs.units.filter(f).sort((a, b) => a.tag.localeCompare(b.tag));
 const cost = dr.objectives.some(o => o.type === "cost"), spend = dr.objectives.some(o => o.type === "spend"), E = dr.econ, RS = resources(fs), prods = U(u => u.type === "product");
 const eco = (cost || spend) && E ? `<div class="xb-g"><label>Currency<input data-c="cur" maxlength="8" value="${esc(E.cur)}" placeholder="e.g. USD"></label>${cost ? `<label>Product<select data-c="product">${opt(prods.map(u => [u.tag, u.tag]), E.product)}</select></label>` : ""}<label>Pump efficiency (%)<input data-c="eff" type="number" min="1" max="100" value="${show(E.eff * 100)}"></label>${cost ? `<label>Quality needed before cost counts (%)<input data-c="gate" type="number" min="0" max="100" value="${show(Math.round(E.gate * 100))}"></label>` : ""}</div>
<h3>Cost categories and prices</h3><table class="bt"><tr><th>Include</th><th>Resource</th><th>Price per unit</th></tr>${RS.map(r => { const it = E.items.find(x => x.k === r.k); return `<tr><td><input type="checkbox" data-ci="${esc(r.k)}"${it ? " checked" : ""} aria-label="Include ${esc(r.l)}"></td><td>${it ? `<input data-cl="${esc(r.k)}" maxlength="40" value="${esc(it.l)}" aria-label="Name">` : esc(r.l)}</td><td class="wh">${it ? `<input data-cp="${esc(r.k)}" type="number" min="0" step="any" value="${show(it.price)}" aria-label="Price of ${esc(r.l)}">` : ""}<span class="mu">per ${r.unit === "jobs" ? "job" : r.unit}</span></td></tr>` }).join("")}</table>
<p class="note">Quantities are metered by the simulation. Cooling is the heat removed: the cooler model has no water flow. Feeds and products are charged by volume.</p>` + (cost ? `
<h3>What the cost is compared with</h3><p>LoopLab runs the plant once with your disturbances, without faults or operator, and uses that cost per m³ of good product as the yardstick. If you have a better solution, enter it and it is used instead.</p>
<div class="xb-g"><label>Reference total cost<input data-c="refCost" type="number" min="0" step="any" value="${show(E.ref && E.ref.cost)}" placeholder="optional"></label><label>Its product on specification (m³)<input data-c="refOn" type="number" min="0" step="any" value="${show(E.ref && E.ref.on)}" placeholder="optional"></label><label>Full marks at cost ratio<input data-c="full" type="number" min="0.1" step="0.05" value="${show(E.full)}" placeholder="${E.ref ? 1 : 0.8}"></label><label>No marks at cost ratio<input data-c="zero" type="number" min="0.1" step="0.05" value="${show(E.zero)}" placeholder="2"></label></div>
<div class="btns l"><button data-b="base">Calculate the yardstick now</button></div>${seen ? `<p>${esc(seen)}</p>` : ""}
<p class="note">Score = price part × quality × production. It is zero when quality is below the level above or something was released, so stopping production or making poor product never pays.</p>` : "") : "";
 const cur = ui.fs && !ui.task && !ui.exam && $("sheet").classList.contains("on"), A = dr.allow, ty = Object.entries(TYPES).filter(([, T]) => !T.draw), grp = fs.units.length;
 const p = $("page"), st = p.querySelector(".pc"), top = st ? st.scrollTop : 0, bad = checkRules(fs, dr.rules);
 const S = [["xb-a", "Plant"], ["xb-b", "Problem"], ["xb-e", "Events"], ["xb-o", "Objectives"], ["xb-p", "Constraints"], ...(cost || spend ? [["xb-c", "Operating cost"]] : []), ["xb-r", "Evidence and marks"], ["xb-t", "Check"]];
 p.innerHTML = `<nav aria-label="Assignment sections"><button class="back" data-b="close">${ico("x")} Close without saving</button><h2>${dr.title ? esc(dr.title) : "New assignment"}</h2>${S.map(([id, l]) => `<button data-go="${id}">${l}</button>`).join("")}<div class="rp-b"><button data-b="ai">Draft with an AI assistant…</button><button class="on" data-b="save">Save assignment</button></div></nav>
<div class="pc rp xb"><div>${errs.length ? `<div class="errs" id="xb-err">${errs.map(m => `<div>${esc(m)}</div>`).join("")}</div>` : ""}
${ai ? `<div class="xb-ai"><h3>Draft from an assistant</h3><p>Nothing here has been checked by an engineer yet. Go through every section, run the test at the end, and change what is wrong.</p>${ai.problems.length ? `<b>Left out or not understood</b><ul>${ai.problems.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${ai.limits.length ? `<b>Cannot be represented in LoopLab, according to the assistant</b><ul>${ai.limits.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${ai.assumptions.length ? `<b>Assumptions</b><ul>${ai.assumptions.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${chk("data-rev", ai.ok, "I have reviewed this draft and take responsibility for it")}</div>` : ""}
<section id="xb-a"><h2>Plant</h2><p>What the student starts with: <b>${esc(dr.base === "own" ? dr.sheet.name : baseName(dr))}</b>, ${grp ? `${grp} units` : "an empty plant"}.</p>${grp ? `<div class="xb-pv">${preview(fs)}</div>` : ""}
<div class="btns l">${cur ? `<button data-b="cur">Use the open project “${esc(ui.fs.name)}”</button>` : ""}<button data-b="file">Use a project file…</button><button data-b="empty">Empty plant</button><select data-x="base" aria-label="Use an example">${opt(BASE_IDS.map(b => [b, baseName({ base: b })]), "", "Use an example…")}</select></div>
${dr.base === "own" ? `<h3>Start of the run</h3>${chk(`data-st="initial"`, dr.sheet.start === "initial", "From the starting values of the vessels. Otherwise the plant has already run until steady.")}` : ""}
<p class="note">To design or change the plant, build it in the workspace and choose Home › Create assignment. Its events and problem statement come along.</p></section>
<section id="xb-b"><h2>Problem</h2><label class="blk">Title<input data-x="title" value="${esc(dr.title)}" maxlength="80"></label>
<label class="blk">What the student reads<textarea data-x="brief" rows="5" maxlength="4000" placeholder="The situation and what is expected. Describe the problem, not the solution, and do not name hidden faults.">${esc(dr.brief)}</textarea></label>
<h3>What is judged</h3><div class="xb-j">${[["design", "The design", "LoopLab puts the student's design on a fresh plant, waits until it is steady and runs your events as a test. Trying things out costs the student nothing, and the same design always gets the same result."], ["run", "The student's own run", "Everything the student does on the running plant counts, minute by minute, mistakes while building included. Use it only to practise operating."]].map(([k, l, t]) => `<label><input type="radio" name="xbj" data-jd="${k}"${desg() === (k === "design") ? " checked" : ""}><span><b>${l}</b>${t}</span></label>`).join("")}</div>
<div class="xb-g"><label>${desg() ? "Length of the test" : "Process time to run"} (min)<input data-x="limit" type="number" min="1" max="120" value="${show(dr.limit / 60)}"></label><label>Real time allowed (min)<input data-x="clock" type="number" min="0" max="240" value="${show(dr.clock / 60)}"></label><label>Noise seed<input data-x="seed" type="number" step="1" value="${show(dr.seed)}"></label></div>
<p class="note">Events and objectives follow ${desg() ? "the time of the test, which starts when the plant is steady" : "process time"}. Real time runs on whatever the simulation speed, also while LoopLab is closed; 0 means no limit, for homework.</p></section>
<section id="xb-e"><h2>Events</h2><p>Hidden from the student, except messages.</p>${dr.rules.length ? `<ul class="xb-ev">${dr.rules.map(e => `<li class="${e.on ? "" : "mu"}"><b>${esc(e.n)}</b> ${esc(ruleText(fs, dr.rules, e))}${e.on ? "" : " (off)"}</li>`).join("")}</ul>` : `<p class="mu">No events: the plant runs undisturbed.</p>`}${bad.length ? `<div class="errs">${bad.map(b => esc(b.m)).join("<br>")}</div>` : ""}<div class="btns l"><button data-b="rules"${grp ? "" : ` disabled title="Events need equipment on the starting plant"`}>Edit events…</button></div></section>
<section id="xb-o"><h2>Objectives</h2><p>What the plant must achieve, whatever the solution. Only what you list here is judged.</p>${objectives(fs) || `<p class="mu">No objectives yet.</p>`}<div class="btns l"><button data-b="addO">Add objective</button></div></section>
<section id="xb-p"><h2>Constraints</h2><h3>Operate</h3><div class="xb-c">${Object.entries(OPS).map(([k, l]) => chk(`data-op="${k}"`, A.ops.includes(k), l)).join("")}</div><h3>Add</h3><div class="xb-c">${Object.entries(ADDS).map(([k, l]) => chk(`data-ad="${k}"`, A.add.includes(k), l)).join("")}</div>
${A.add.length ? `<details class="rp-d"${A.max ? " open" : ""}><summary>Highest number of each item</summary><p class="note">Empty = no limit, 0 = not available.</p><div class="xb-c n">${ty.filter(([k]) => A.add.includes(addGroup(k))).map(([k, T]) => `<label>${esc(T.n)}<input data-mx="${k}" type="number" min="0" step="1" value="${show(A.max && A.max[k])}"></label>`).join("")}</div></details>
<details class="rp-d"${A.budget ? " open" : ""}><summary>Budget for new equipment</summary>${chk("data-bud", !!A.budget, "Limit what the added equipment may cost")}${A.budget ? `<div class="xb-g"><label>Budget<input data-bc="cap" type="number" min="0" step="any" value="${show(A.budget.cap)}"></label><label>Currency<input data-bc="cur" maxlength="8" value="${esc(A.budget.cur || "")}"></label></div><p class="note">Your prices per item. Items without a price cost nothing.</p><div class="xb-c n">${ty.filter(([k]) => A.add.includes(addGroup(k))).map(([k, T]) => `<label>${esc(T.n)}<input data-bp="${k}" type="number" min="0" step="any" value="${show(A.budget.price[k])}"></label>`).join("")}</div>` : ""}</details>` : ""}
${grp ? `<h3>The plant you give out</h3>${chk("data-ed", !!A.edit, "The student may remove, move and redesign equipment")}
<table class="bt pr"><tr><th>Unit</th><th>Type</th><th>The student may</th></tr>${U(u => !TYPES[u.type].draw).map(u => `<tr><td>${esc(u.tag)}</td><td class="mu">${esc(TYPES[u.type].n)}</td><td><select data-pr="${esc(u.tag)}" aria-label="${esc(u.tag)}">${A.edit ? `<option value="free">change everything</option>` : ""}<option value="keep"${!A.edit || (A.keep || []).includes(u.tag) ? " selected" : ""}>only operate it</option><option value="lock"${A.lock.includes(u.tag) ? " selected" : ""}>not touch it</option></select></td></tr>`).join("")}</table>` : ""}
<h3>Information</h3>${chk("data-see", !!A.see, "Show process values everywhere. Otherwise the student sees only what instruments measure, as in a control room.")}${A.maint ? `<p class="note">This copy comes from an older exam with a field crew. New assignments have none: let the design survive the fault instead. <button data-b="nocrew">Remove the crew</button></p>` : ""}</section>
${cost || spend ? `<section id="xb-c"><h2>Operating cost</h2>${eco}</section>` : ""}
<section id="xb-r"><h2>Evidence and marks</h2><p>The report always shows how each objective was met and any safety violation. Add:</p><div class="xb-c">${Object.entries(EVIDENCE).filter(([k]) => !desg() || k !== "act").map(([k, l]) => chk(`data-evd="${k}"`, (dr.evidence || []).includes(k), l)).join("")}</div>
<h3>Further values to record</h3>${dr.watch.map((w, i) => `<div class="ob-r"><select data-wt="${i}|tag" aria-label="Unit">${opt(U(u => pointsFor(fs, u.tag).length).map(u => [u.tag, u.tag]), w.tag)}</select><select data-wt="${i}|k" aria-label="Value">${opt(pointsFor(fs, w.tag).map(x => [x.k, x.l]), w.k)}</select><button data-b="delE" data-i="${i}" aria-label="Remove">✕</button></div>`).join("")}<div class="btns l"><button data-b="addE"${grp && dr.watch.length < 12 ? "" : " disabled"}>Add value</button></div>
<h3>Marks</h3>${chk("data-mk", dr.marks, desg() ? "Propose a score from weights. An objective counts fully or not at all, and the score follows your own verdicts when you change them." : "Calculate a score from weights. Otherwise each objective is only achieved, partly achieved or not achieved.")}${chk(`data-x="showScore"`, dr.showScore, "Show the student the full report (it names the events)")}${desg() ? chk("data-tst", dr.test !== false, "The student may run the test before handing in, as often as they like (needs the full report)") : ""}<p class="note">The final judgement is yours either way: you can change every verdict of a tested design and add your own mark and comments to every result.</p></section>
<section id="xb-t"><h2>Check</h2><p>${desg() ? "Tests the plant as you give it out." : "Runs the assignment once with your events and nobody at the controls."} An objective that is achieved without a student asks nothing of them.</p><div class="btns l"><button data-b="trial">Run the test</button></div>${trial || ""}</section></div></div>`;
 p.querySelector(".pc").scrollTop = top
}
const econNew = fs => { const p = fs.units.filter(u => u.type === "product"); return { cur: "", eff: 0.7, items: [], product: p.length === 1 ? p[0].tag : "", gate: 0.8 } };
/** Another plant: whatever named its units goes. */
function setPlant(s) { dr.base = "own"; dr.sheet = s; dr.rules = []; dr.events = []; dr.watch = []; dr.objectives = dr.objectives.filter(o => (!o.tag || o.tag[0] === "@") && o.type !== "cost"); if (dr.econ) dr.econ.items = []; dr.allow.lock = []; if (dr.allow.keep) dr.allow.keep = safe(s); if (!s.units.length) { dr.allow.add = Object.keys(ADDS); dr.allow.see = true } seen = trial = null }
/* feeds and products are protected at first: otherwise a disturbance can be designed away */
const safe = s => s.units.filter(u => u.type === "feed" || u.type === "product").map(u => u.tag);
const example = id => { const f = baseSheet(id); f.model = { ...modelOf(f), dyn: true }; return own(f) };
const put = (L, k, on) => { const i = L.indexOf(k); if (on && i < 0) L.push(k); if (!on && i >= 0) L.splice(i, 1) };
$("page").addEventListener("change", e => {
 if (!dr || $("page").dataset.kind !== "builder") return; const el = e.target, D = el.dataset, v = el.type === "checkbox" ? el.checked : el.value, E = dr.econ;
 if (D.x) { if (D.x === "base") { if (v) { setPlant(example(v)); render() } return } trial = null; dr[D.x] = D.x === "limit" || D.x === "clock" ? Math.round(num(v) * 60) : D.x === "seed" ? Math.round(num(v)) : v; return }
 trial = null;
 if (D.o) {
  const [i, k] = D.o.split("|"), o = dr.objectives[+i];
  if (k === "type") { const was = o.type; dr.objectives[+i] = v === "req" ? { type: v, test: "range", w: o.w } : { type: v, w: o.w }; if (v === "spend" && !dr.econ) dr.econ = econNew(sheet()); if ((was === "cost" || was === "spend") && !dr.objectives.some(x => x.type === "cost" || x.type === "spend")) delete dr.econ }
  else if (k === "tag") { if (v === "?") { o.ft = "tank"; o.tag = "" } else { delete o.ft; o.tag = v } if (o.type === "req") delete o.k } else if (k === "name") o.tag = v.trim(); else if (k === "ft") { o.ft = v; delete o.k } else if (k === "k" || k === "test") o[k] = v;
  else if (k === "from") o.from = Math.round(num(v) * 60) || 0; else if (k === "to") { if (v.trim() === "") delete o.to; else o.to = Math.round(num(v) * 60) } else if (v.trim() === "") delete o[k]; else o[k] = num(v);
  render(); return
 }
 if (D.ow) { const [i, k] = D.ow.split("|"), c = dr.objectives[+i].when; c[k] = k === "x" ? num(v) : v; if (k === "tag") c.k = (pointsFor(sheet(), v)[0] || {}).k; render(); return }
 if (D.wt) { const [i, k] = D.wt.split("|"); dr.watch[+i][k] = v; if (k === "tag") dr.watch[+i].k = (pointsFor(sheet(), v)[0] || {}).k; render(); return }
 const A = dr.allow;
 if (D.jd) { if (v) { if (D.jd === "design") { dr.judge = "design"; A.maint = false; dr.objectives = dr.objectives.filter(o => isReq(o) || o.type === "safety" || !o.type) } else delete dr.judge; render() } return }
 if (D.st) { if (v) dr.sheet.start = "initial"; else delete dr.sheet.start; return }
 if (D.tst !== undefined) { if (v) delete dr.test; else dr.test = false; return } if (D.rev !== undefined) { ai.ok = v; return } if (D.see !== undefined) { if (v) A.see = true; else delete A.see; return } if (D.mk !== undefined) { dr.marks = v; if (v) dr.objectives.forEach(o => { if (!(o.w > 0)) o.w = 1 }); render(); return } if (D.evd) { put(dr.evidence, D.evd, v); return }
 if (D.ed !== undefined) { if (v) { A.edit = true; A.keep = safe(sheet()) } else { delete A.edit; delete A.keep } render(); return }
 if (D.pr) { put(A.lock, D.pr, v === "lock"); if (A.edit) put(A.keep, D.pr, v === "keep"); return }
 if (D.mx) { const m = { ...(A.max || {}) }; if (v.trim() === "") delete m[D.mx]; else m[D.mx] = Math.round(num(v)); if (Object.keys(m).length) A.max = m; else delete A.max; return }
 if (D.bud !== undefined) { if (v) A.budget = { cap: NaN, cur: "", price: {} }; else delete A.budget; render(); return } if (D.bc) { A.budget[D.bc] = D.bc === "cap" ? num(v) : v.trim(); return } if (D.bp) { if (v.trim() === "") delete A.budget.price[D.bp]; else A.budget.price[D.bp] = num(v); return }
 if (D.op) put(dr.allow.ops, D.op, v); else if (D.ad) { put(dr.allow.add, D.ad, v); render() }
 else if (D.ci) { if (v) { const r = resources(sheet()).find(x => x.k === D.ci); E.items.push({ k: r.k, l: r.l, price: NaN }) } else E.items = E.items.filter(x => x.k !== D.ci); seen = null; render() }
 else if (D.cl) E.items.find(x => x.k === D.cl).l = v; else if (D.cp) { E.items.find(x => x.k === D.cp).price = num(v); seen = null }
 else if (D.c) {
  if (D.c === "cur" || D.c === "product") E[D.c] = v.trim(); else if (D.c === "eff" || D.c === "gate") E[D.c] = num(v) / 100;
  else if (D.c === "full" || D.c === "zero") { if (v.trim() === "") delete E[D.c]; else E[D.c] = num(v) }
  else { E.ref = E.ref || {}; E.ref[D.c === "refCost" ? "cost" : "on"] = num(v); if (!Number.isFinite(E.ref.cost) && !Number.isFinite(E.ref.on)) delete E.ref; else if (E.ref.cost === undefined) E.ref.cost = NaN; else if (E.ref.on === undefined) E.ref.on = NaN } seen = null
 }
});
/** The draft as an exam package. The yardstick is simulated here, because it depends on everything else. */
function pack() {
 const p = { ...clone(dr), id: dr.id || newId(), title: String(dr.title).trim(), events: [], rules: cleanRules(dr.rules), objectives: dr.objectives.map(o => { const r = clean({ ...o }); if (!dr.marks) delete r.w; return r }) };
 if (p.objectives.some(o => o.type === "cost" || o.type === "spend") && dr.econ) { p.econ = { ...clone(dr.econ), items: dr.econ.items.map(i => ({ ...i })), ...(dr.econ.ref ? { ref: { ...dr.econ.ref } } : {}) }; delete p.econ.base } else delete p.econ; return p
}
function fill(p) {
 const q = { ...p, objectives: p.objectives.filter(o => o.type !== "cost" && o.type !== "spend") }; delete q.econ; if (!q.objectives.length) q.objectives = [{ type: "safety", w: 1 }];
 if (!p.econ || !p.objectives.some(o => o.type === "cost") || validateExam(finalize(q)).length || checkEcon(p.econ, baseOf(p)).length) return; p.econ.base = baseline(p, compile)
}
async function busy(b, l) { b.disabled = true; b.textContent = l; await new Promise(ok => setTimeout(ok, 30)) }
$("page").addEventListener("click", async e => {
 if (!dr || $("page").dataset.kind !== "builder") return;
 const g = e.target.closest("[data-go]"); if (g) { $(g.dataset.go).scrollIntoView({ behavior: "smooth" }); return }
 const b = e.target.closest("[data-b]"); if (!b) return; const a = b.dataset.b, i = +b.dataset.i;
 if (a === "close") close();
 else if (a === "addE") { const u = sheet().units.find(x => pointsFor(sheet(), x.tag).length); if (u) { dr.watch.push({ tag: u.tag, k: pointsFor(sheet(), u.tag)[0].k }); render() } }
 else if (a === "delE") { dr.watch.splice(i, 1); render() }
 else if (a === "rules") openRules({ fs: sheet(), rules: dr.rules, title: "Events of the assignment", done: r => { dr.rules = r; seen = trial = null; render() } });
 else if (a === "addW") { const u = sheet().units.find(x => pointsFor(sheet(), x.tag).length); if (!u) { toast("A condition needs equipment on the starting plant", "w"); return } dr.objectives[i].when = { tag: u.tag, k: pointsFor(sheet(), u.tag)[0].k, op: ">", x: 0 }; render() }
 else if (a === "delW") { delete dr.objectives[i].when; render() }
 else if (a === "empty") { setPlant(blank()); render() }
 else if (a === "ai") aiM();
 else if (a === "nocrew") { dr.allow.maint = false; dr.objectives = dr.objectives.filter(o => o.type !== "diag"); render() }
 else if (a === "trial") { await busy(b, "Running the plant…"); trial = runTrial(); render(); $("xb-t").scrollIntoView() }
 else if (a === "addO") { dr.objectives.push({ type: "req", test: "range", w: 1 }); render() }
 else if (a === "delO") { dr.objectives.splice(i, 1); if (!dr.objectives.some(x => x.type === "cost" || x.type === "spend")) delete dr.econ; trial = null; render() }
 else if (a === "cur") { usePlant(ui.fs); render() }
 else if (a === "file") { let r; try { r = await openText(); if (!r || !r[0] || !dr) return; usePlant(sheetFrom(r[0].text).f); render() } catch (er) { toast(er.message, "w") } }
 else if (a === "base") {
  await busy(b, "Running the plant…"); const p = pack(); fill(p); const B = p.econ.base;
  if (!B) { p.econ.base = { cost: 1, on: 1 }; errs = validateExam(finalize(p)); seen = null; render(); $("page").querySelector(".pc").scrollTop = 0; return }
  errs = []; seen = B.on > 0 ? `Undisturbed plant: ${+B.cost.toPrecision(4)} ${p.econ.cur} for ${+B.on.toPrecision(3)} m³ on specification (${+B.prod.toPrecision(3)} m³ made), ${+(B.cost / B.on).toPrecision(3)} per m³.` : "The undisturbed plant makes no product on specification. Check the quality limits, or enter a reference solution."; render()
 }
 else if (a === "save") {
  if (ai && !ai.ok) { errs = ["Review the assistant's draft first, and confirm it in the box below"]; render(); $("page").querySelector(".pc").scrollTop = 0; return }
  await busy(b, "Checking…"); const p0 = pack(); fill(p0); const p = finalize(p0); errs = validateExam(p);
  if (errs.length) { render(); $("page").querySelector(".pc").scrollTop = 0; return }
  if (!store.saveExam(p)) { errs = ["Could not save on this computer (storage blocked or full)"]; render(); $("page").querySelector(".pc").scrollTop = 0; return }
  const notes = reviewNotes(p); close();
  modal(`<h3>Assignment saved</h3><p>${esc(p.title)}</p><div class="codeB">${esc(p.code)}</div>${notes.length ? `<div class="sub">Worth a look</div><ul class="obl">${notes.slice(0, 6).map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}<p class="msg">Give each student the exam file and this code. LoopLab checks that the file matches the code, so an edited or wrong file is refused. This is a consistency check, not encryption: the file is only scrambled, and someone with the LoopLab source could read it. ${p.clock ? "The exam clock runs on the student's computer, so supervise exams that count." : ""}</p><div class="btns"><button data-mclose>Close</button><button data-ex="try" data-id="${p.id}">Try it</button><button class="on" data-exf="${p.id}">Save exam file…</button></div>`)
 }
});

/** One run without a student: what each objective says, and whether the simulation itself is sound. */
function runTrial() {
 const p = finalize(pack()), E = validateExam(p).filter(m => !/score needs|prices?\b/.test(m)); if (E.length) return `<div class="errs">${E.slice(0, 8).map(esc).join("<br>")}</div>`;
 let fs, ex, s, b; if (isDesign(p)) { const t = testDesign(p, null); ({ fs, ex } = t); s = t; b = t.balance } else { ({ fs, ex } = startExam(p)); const cmp = compile(fs), B = startBalance(fs); while (!ex.done) { advance(fs, cmp, ex); tickBalance(B, cmp, 0.1) } s = scoreRun(ex); b = readBalance(B, fs) }
 const N = reviewNotes(p), bad = fs.units.some(u => Object.values(u.s || {}).some(v => typeof v === "number" && !Number.isFinite(v)));
 return `<table class="bt tr"><tr><th>Objective</th><th>Without a student</th><th></th></tr>${s.lines.map(l => `<tr><td>${esc(l.l)}</td><td><span class="rs ${l.status}">${STATUS[l.status]}</span></td><td class="mu">${esc(l.why)}</td></tr>`).join("")}</table><p class="note">${bad ? "<b>The simulation produced an invalid value. Check the plant.</b> " : ""}${fs.units.length ? `Material balance error ${Math.abs(b.err).toFixed(2)} L of ${b.in.toFixed(0)} L fed. ` : ""}Safety events: ${Object.keys(ex.safety).length}.</p>${N.length ? `<ul class="obl">${N.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}`
}

/* ---------- draft with an assistant ---------- */
let keepPlant = false, idea = "";
function aiM(err) {
 const has = sheet().units.length;
 modal(`<h3>Draft with an AI assistant</h3><p class="msg">LoopLab works offline and sends nothing anywhere. It writes a request that you paste into an assistant of your choice, then checks and builds the reply here. You review the draft before it can be saved.</p>
<label class="blk">1. Describe the assignment<textarea id="aiI" style="min-height:84px;font:inherit" placeholder="A buffer tank with a standby pump. The running pump trips after 5 minutes. Students should keep the product flowing…">${esc(idea)}</textarea></label>${has ? chk(`id="aiK"`, keepPlant, `Keep the present plant (${dr.base === "own" ? dr.sheet.name : baseName(dr)})`) : ""}
<div class="btns l"><button id="aiC">Copy the request</button></div><label class="blk">2. Paste the reply<textarea id="aiR" style="min-height:110px" spellcheck="false"></textarea></label>${err ? `<div class="errs">${esc(err)}</div>` : ""}
<div class="btns"><button data-mclose>Cancel</button><button class="on" id="aiG">Build the draft</button></div>`); $("mbx").classList.add("wide");
 const read = () => { idea = $("aiI").value; keepPlant = !!has && $("aiK").checked };
 $("aiC").onclick = async () => { read(); if (!idea.trim()) { toast("Describe the assignment first", "w"); return } const t = requestText(idea, keepPlant ? sheet() : null); try { await navigator.clipboard.writeText(t); toast("Request copied. Paste it into your assistant") } catch (_) { $("aiR").value = t; $("aiR").select(); toast("Copying is blocked here: copy the selected text yourself", "w") } };
 $("aiG").onclick = () => {
  read(); const text = $("aiR").value; let r; try { r = readDraft(text, has ? sheet() : null) } catch (e) { const keep = text; aiM(e.message); $("aiR").value = keep; return }
  dr = { ...dr, ...r.draft, base: "own", objectives: r.draft.objectives.map(o => ({ ...o, ...(dr.marks ? { w: 1 } : {}) })), watch: [], events: [] }; delete dr.econ; ai = { ...r, ok: false }; errs = []; trial = seen = null; $("modal").classList.remove("on"); render(); $("page").querySelector(".pc").scrollTop = 0
 }
}
