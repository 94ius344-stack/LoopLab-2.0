/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Event builder: one dialog for the sandbox and for assignments. It edits a copy of the events (core/rules.js) of a sheet
   and hands the result to the caller when the user applies it. Lists offer only what the units on the sheet really have. */
import { FAULTS, faultsFor, byTag, pointsOf, unitOf, compile } from "../engine.js";
import { UTILS, settable, ruleId, checkRules, cleanRules, MAX_RULES } from "../core/rules.js";
import { limit } from "../storage/import-export.js";
import { esc } from "./symbols.js";
import { $ } from "./state.js";
import { modal, closeModal, toast } from "./sheets.js";

export const FIELD = { F: "Flow (L/s)", P: "Pressure (barg)", T: "Temperature (°C)", q: "Duty (%)", heater: "Heater", open: "Opening (%)", on: "Running", spd: "Speed (%)", sp: "Set point", op: "Output (%)", mode: "Mode", byp: "Bypass", R: "Ratio", pH: "pH", x: "Composition (0–1)", str: "Strength (%)", cp: "Heat capacity (kJ/kg·K)", Tcw: "Coolant temperature (°C)", kc: "Gain Kc", ti: "Integral time (s)", td: "Derivative time (s)", action: "Action" };
const KIND = { set: "Change a value", fault: "Equipment or instrument fails", fix: "Repair", util: "Utility", note: "Write in the event log" };
const mmss = t => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, "0")}`;
const low = s => s.charAt(0).toLowerCase() + s.slice(1);
let D = null;                                                  // {fs, cmp, rules, cur, done, title, trigger}

/* ---------- plain-language summary ---------- */
function actText(a) {
 const d = a.d ? ` after ${a.d} s` : "";
 return (a.k === "note" ? `log “${a.v}”` : a.k === "util" ? `${UTILS[a.f].toLowerCase()} ${a.v ? "restored" : "lost"}` : a.k === "fix" ? `${a.tag} repaired` : a.k === "fault" ? `${a.tag}: ${low(FAULTS[a.f].l)}` : `${a.tag} ${low((FIELD[a.f] || a.f).replace(/ \(.*\)/, ""))} to ${a.v === true ? "on" : a.v === false ? "off" : a.v}${a.r ? ` over ${a.r} s` : ""}`) + d
}
export function ruleText(fs, rules, e) {
 const w = [], A = e.after && rules.find(x => x.id === e.after);
 if (e.at != null) w.push(e.when.length || A ? `not before ${mmss(e.at)}` : `at ${mmss(e.at)}`);
 if (A) w.push(`${e.dly ? `${e.dly} s ` : ""}after “${A.n}”`);
 if (e.when.length) w.push("when " + e.when.map(c => { const u = byTag(fs, c.tag), p = u && pointsOf(u, fs).find(x => x.k === c.k); return `${c.tag} ${p ? low(p.l) : c.k} ${c.op === ">" ? "above" : "below"} ${c.x}` }).join(e.any ? " or " : " and ") + (e.hold ? ` for ${e.hold} s` : ""));
 const t = w.join(", ") || "at once"; return `${t.charAt(0).toUpperCase() + t.slice(1)}: ${e.do.map(actText).join("; ") || "nothing yet"}.`
}

/* ---------- view ---------- */
const opt = (v, l, on) => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(l)}</option>`;
const units = ok => D.fs.units.filter(ok).sort((a, b) => a.tag.localeCompare(b.tag));
const num = (k, v, ph = "", w = 70) => `<input class="num" inputmode="decimal" style="width:${w}px" data-r="${k}" value="${v ?? ""}" placeholder="${ph}">`;
const tagSel = (k, tag, L) => `<select data-r="${k}">${L.some(u => u.tag === tag) ? "" : opt(tag || "", tag ? `${tag} (missing)` : "Choose", true)}${L.map(u => opt(u.tag, u.tag, u.tag === tag)).join("")}</select>`;
function condRow(c, i) {
 const L = units(u => pointsOf(u).length), u = byTag(D.fs, c.tag), P = u ? pointsOf(u, D.fs) : [];
 return `<div class="rl"><span>${i ? (D.rules[D.cur].any ? "or" : "and") : "When"}</span>${tagSel(`c|${i}|tag`, c.tag, L)}<select data-r="c|${i}|k">${P.map(p => opt(p.k, p.l, p.k === c.k)).join("")}</select><select data-r="c|${i}|op">${opt(">", "above", c.op === ">")}${opt("<", "below", c.op === "<")}</select>${num(`c|${i}|x`, c.x)}<em>${esc(u ? unitOf(D.cmp, u, c.k) : "")}</em><button data-rd="c|${i}" aria-label="Remove condition">×</button></div>`
}
function actRow(a, i) {
 const u = a.tag && byTag(D.fs, a.tag); let h = "";
 if (a.k === "set") { const F = u ? settable(u) : [], v = u ? u.p[a.f] : undefined;
  h = tagSel(`a|${i}|tag`, a.tag, units(x => settable(x).length)) + `<select data-r="a|${i}|f">${F.map(f => opt(f, FIELD[f] || f, f === a.f)).join("")}</select>` +
   (typeof a.v === "boolean" ? `<select data-r="a|${i}|v">${opt("true", "On", a.v)}${opt("false", "Off", !a.v)}</select>` : typeof v === "string" ? `<select data-r="a|${i}|v">${["MAN", "AUTO", "CAS"].map(m => opt(m, m, m === a.v)).join("")}</select>` : num(`a|${i}|v`, a.v) + `<em>over</em>${num(`a|${i}|r`, a.r || 0, "", 52)}<em>s</em>`) }
 else if (a.k === "fault") h = tagSel(`a|${i}|tag`, a.tag, units(x => faultsFor(x.type).length)) + `<select data-r="a|${i}|f">${(u ? faultsFor(u.type) : []).map(f => opt(f.k, f.l, f.k === a.f)).join("")}</select>`;
 else if (a.k === "fix") h = tagSel(`a|${i}|tag`, a.tag, units(x => faultsFor(x.type).length));
 else if (a.k === "util") h = `<select data-r="a|${i}|f">${Object.entries(UTILS).map(([k, l]) => opt(k, l, k === a.f)).join("")}</select><select data-r="a|${i}|v">${opt("false", "is lost", !a.v)}${opt("true", "comes back", a.v)}</select>`;
 else h = `<input data-r="a|${i}|v" maxlength="160" value="${esc(a.v)}">`;
 return `<div class="rl"><select data-r="a|${i}|kind">${Object.entries(KIND).map(([k, l]) => opt(k, l, k === a.k)).join("")}</select>${h}<em>after</em>${num(`a|${i}|d`, a.d || 0, "", 52)}<em>s</em><button data-rd="a|${i}" aria-label="Remove action">×</button></div>`
}
function form(e) {
 const O = D.rules.filter(x => x !== e);
 return `<label class="mf"><span>Name</span><input data-r="n" maxlength="60" value="${esc(e.n)}"></label>
<h4>It happens</h4><div class="rl"><span>Not before</span>${num("at", e.at, "any time", 80)}<em>s of process time</em></div>
${O.length ? `<div class="rl"><span>After event</span><select data-r="after">${opt("", "None", !e.after)}${O.map(x => opt(x.id, x.n, x.id === e.after)).join("")}</select>${e.after ? `<em>by</em>${num("dly", e.dly, "", 60)}<em>s</em>` : ""}</div>` : ""}
${e.when.map(condRow).join("")}
<div class="rl"><button data-radd="c">Add condition</button>${e.when.length > 1 ? `<select data-r="any">${opt("", "All must be true", !e.any)}${opt("1", "Any one is enough", e.any)}</select>` : ""}${e.when.length ? `<em>lasting at least</em>${num("hold", e.hold, "", 60)}<em>s</em>` : ""}</div>
<label class="chk"><input type="checkbox" data-r="rep"${e.rep ? " checked" : ""}>Can happen again after its conditions have cleared</label>
<h4>Then</h4>${e.do.map(actRow).join("")}<div class="rl"><button data-radd="a">Add action</button></div>
<div class="btns l">${D.trigger ? `<button data-rgo>Trigger now</button>` : ""}<button data-rcopy>Duplicate</button><button data-rdel class="bad">Delete event</button></div>`
}
function draw() {
 const e = D.rules[D.cur], bad = checkRules(D.fs, D.rules);
 const keep = $("mbx").querySelector(".rlr"), y = keep ? keep.scrollTop : 0;
 $("mbx").innerHTML = `<h3>${esc(D.title)}</h3><div class="ru"><div class="rll">${D.rules.map((r, i) => `<div class="rli${i === D.cur ? " on" : ""}${r.on ? "" : " off"}"><button class="sw${r.on ? " on" : ""}" data-ron="${i}" role="switch" aria-checked="${r.on}" aria-label="Use ${esc(r.n)}"></button><button class="t" data-rsel="${i}"><b>${esc(r.n)}</b><span>${esc(ruleText(D.fs, D.rules, r))}</span></button></div>`).join("") || `<p class="msg">No events yet. An event can wait for a time, a process condition or another event, and can do several things. What follows comes from the process itself.</p>`}<button data-rnew${D.rules.length >= MAX_RULES ? " disabled" : ""}>New event</button></div>
<div class="rlr">${e ? form(e) : ""}</div></div>${bad.length ? `<div class="errs">${bad.slice(0, 5).map(b => esc(b.m)).join("<br>")}</div>` : ""}
<div class="btns"><button data-mclose>Cancel</button><button class="on" data-rok>${esc(D.ok)}</button></div>`;
 const n = $("mbx").querySelector(".rlr"); if (n) n.scrollTop = y
}
/** opts: {fs, rules, title, ok label, done(rules), trigger?(rule)} */
export function openRules(o) { D = { title: "Events", ok: "Apply", ...o, cmp: compile(o.fs), rules: cleanRules(JSON.parse(JSON.stringify(o.rules || []))), cur: 0 }; modal(" "); $("mbx").className = "bx wide"; draw() }
const live = () => D && !!$("mbx").querySelector(".ru");

/* ---------- editing ---------- */
const firstSet = () => { const u = units(x => x.type === "feed")[0] || units(x => settable(x).length)[0]; return u ? { k: "set", tag: u.tag, f: settable(u)[0], v: u.p[settable(u)[0]], r: 0, d: 0 } : { k: "note", v: "Something happened", d: 0 } };
function blank(k) {
 if (k === "set") return firstSet(); if (k === "util") return { k, f: "power", v: false, d: 0 }; if (k === "note") return { k, v: "", d: 0 };
 const u = units(x => faultsFor(x.type).length)[0]; return k === "fix" ? { k, tag: u ? u.tag : "", d: 0 } : u ? { k, tag: u.tag, f: faultsFor(u.type)[0].k, p: {}, d: 0 } : { k: "note", v: "", d: 0 }
}
const pf = v => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? n : null };
function edit(path, el) {
 const e = D.rules[D.cur], [t, i, k] = path.split("|"), v = el.type === "checkbox" ? el.checked : el.value; if (!e) return;
 if (t === "n") e.n = v.trim() || "Event"; else if (t === "at") e.at = v.trim() === "" ? null : Math.max(0, pf(v) ?? 0); else if (t === "after") e.after = v; else if (t === "any" || t === "rep") e[t] = !!v; else if (t === "dly" || t === "hold") e[t] = Math.max(0, pf(v) ?? 0);
 else if (t === "c") { const c = e.when[i]; if (k === "x") c.x = pf(v) ?? c.x; else c[k] = v; if (k === "tag") { const P = pointsOf(byTag(D.fs, v), D.fs); if (!P.some(p => p.k === c.k)) c.k = P[0].k } }
 else if (t === "a") {
  const a = e.do[i], u0 = a.tag && byTag(D.fs, a.tag);
  if (k === "kind") e.do[i] = { ...blank(v), d: a.d };
  else if (k === "d" || k === "r") a[k] = Math.max(0, pf(v) ?? 0);
  else if (k === "tag") { a.tag = v; const u = byTag(D.fs, v); if (a.k === "set" && u && !(settable(u).includes(a.f) && u.type === u0?.type)) { a.f = settable(u)[0]; a.v = u.p[a.f]; a.r = 0 } if (a.k === "fault" && u && FAULTS[a.f].on !== u.type) a.f = faultsFor(u.type)[0].k }
  else if (k === "f") { a.f = v; if (a.k === "set") { a.v = u0.p[v] ?? (v === "cp" ? 4.18 : 0); a.r = 0 } }
  else if (k === "v") a.v = a.k === "util" ? v === "true" : a.k === "note" ? v : typeof a.v === "boolean" ? v === "true" : typeof u0?.p[a.f] === "string" ? v : limit(u0, a.f, pf(v) ?? a.v)
 }
 draw()
}
$("mbx").addEventListener("change", ev => { if (live() && ev.target.dataset.r) edit(ev.target.dataset.r, ev.target) });
$("mbx").addEventListener("click", ev => {
 if (!live()) return; const b = ev.target.closest("button"); if (!b) return; const d = b.dataset, e = D.rules[D.cur];
 if (d.rsel !== undefined) D.cur = +d.rsel; else if (d.ron !== undefined) D.rules[+d.ron].on = !D.rules[+d.ron].on;
 else if (d.rnew !== undefined) { D.rules.push({ id: ruleId(D.rules), n: `Event ${D.rules.length + 1}`, on: true, at: 60, after: "", dly: 0, when: [], any: false, hold: 0, rep: false, do: [firstSet()] }); D.cur = D.rules.length - 1 }
 else if (d.rcopy !== undefined) { D.rules.push({ ...JSON.parse(JSON.stringify(e)), id: ruleId(D.rules), n: `${e.n} copy`.slice(0, 60) }); D.cur = D.rules.length - 1 }
 else if (d.rdel !== undefined) { D.rules.forEach(x => { if (x.after === e.id) x.after = "" }); D.rules.splice(D.cur, 1); D.cur = Math.max(0, D.cur - 1) }
 else if (d.radd === "c") { const u = units(x => x.type === "tx")[0] || units(x => pointsOf(x).length)[0]; if (!u) { toast("Nothing on the sheet can be measured yet", "w"); return } e.when.push({ tag: u.tag, k: pointsOf(u)[0].k, op: ">", x: 0 }); if (e.at === 60 && e.when.length === 1) e.at = null }
 else if (d.radd === "a") e.do.push(blank("set")); else if (d.rd) { const [t, i] = d.rd.split("|"); (t === "c" ? e.when : e.do).splice(+i, 1) }
 else if (d.rgo !== undefined) { const f = D.trigger; D.done(D.rules); closeModal(); f(e); D = null; return }
 else if (d.rok !== undefined) { D.done(D.rules); closeModal(); D = null; return } else return;
 draw()
});
