/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Structural checks. l: "err" blocks Simulate, "warn" asks, "info" is shown only. */
import { extCtl, AUTO_TYPES } from "../core/autoctl.js";
import { TYPES } from "../core/types.js";
import { chemIssues } from "./chem-check.js";

export function validate(fs, cmp) {
 const is = []; const conn = new Set(); fs.streams.forEach(s => { conn.add(s.a[0] + ":" + s.a[1]); conn.add(s.b[0] + ":" + s.b[1]) });
 const sconn = new Set(); fs.signals.forEach(g => { sconn.add(g.a[0] + ":" + g.a[1]); sconn.add(g.b[0] + ":" + g.b[1]) });
 for (const u of fs.units) {
  if (TYPES[u.type].draw) { if (conn.has(u.id + ":out1") || conn.has(u.id + ":in1") || TYPES[u.type].ports.some(p => conn.has(u.id + ":" + p[0]))) is.push({ l: "info", id: u.id, m: `${u.tag} · drawing only, its pipes carry nothing` }); continue }
  const T = TYPES[u.type], has = p => conn.has(u.id + ":" + p), hs = p => sconn.has(u.id + ":" + p);
  const E = (l, m) => is.push({ l, id: u.id, m: `${u.tag} · ${m}` });
  if (u.type === "feed" && !has("out")) E("err", "not connected");
  if (u.type === "product" && !has("in")) E("err", "not connected");
  if (u.type === "hx") { const t = has("in") + has("out"), s = has("sin") + has("sout"); if (t === 1 || s === 1 || (!t && !s)) E("err", "side open") }
  else if (T.inline) { if (!has("in") || !has("out")) E("err", "in/out open") }
  if (u.type === "furnace" && u.p.fuel && !has("fuel")) E("warn", "Fuel is on but no fuel line is connected: it cannot fire");
  if (u.type === "furnace" && !u.p.fuel && has("fuel")) E("warn", "a fuel line is connected but Fuel is off: the line is closed");
  if (u.type === "furnace" && u.p.fuel && hs("q")) E("warn", "Fuel is on: the fuel flow sets the firing, the duty signal is not used");
  if (AUTO_TYPES.includes(u.type) && u.p.ctl === "T") { const x = extCtl(fs, u); if (x) E("warn", `${x} controls it, so its own temperature control is off`); else if (u.p.Tsp === null || u.p.Tsp === undefined) E("warn", "temperature control: enter the set point; until then it runs at its duty setting") }
  if (u.type === "cstr" && has("jin") !== has("jout")) E("err", `jacket ${has("jin") ? "outlet" : "inlet"} open`);
  if (u.type === "tank" || u.type === "drum" || u.type === "cstr") {
   const jk = T.pair ? ["jin", "jout"] : [], i = T.ports.some(p => p[4] === "in" && p[3] === "p" && !jk.includes(p[0]) && has(p[0])), o = T.ports.some(p => p[4] === "out" && p[3] === "p" && !jk.includes(p[0]) && has(p[0]));
   if (!i) E("warn", "no inlet"); if (!o) E("warn", "no outlet");
  }
  if (TYPES[u.type].node === "junc") { const ni = T.ports.filter(p => p[4] === "in" && has(p[0])).length, no = T.ports.filter(p => p[4] === "out" && has(p[0])).length; if (!ni || !no) E("err", "in/out open") }
  if (u.type === "tx") { if (!u.p.tg || (!cmp.U[u.p.tg] && !cmp.S[u.p.tg])) E("err", "not attached"); else if (u.s.v === undefined) E("warn", "no reading") }
  if (u.type === "pid") {
   if (!hs("pv")) E("err", "no PV"); if (!hs("op")) E("err", "no OP"); if (u.p.nosp && hs("pv") && !(u.p.mode === "CAS" && hs("sp"))) E("warn", "no set point entered");
   if (u.p.mode === "CAS" && !hs("sp")) E("warn", "CAS without remote SP");
   if ((u.s.sat || 0) > 30) E("warn", `OP stuck ${u.p.op > 50 ? "100" : "0"} %`)
  }
  if (["sum", "gain", "ratio", "split", "diff"].includes(u.type)) { const ins = T.ports.filter(p => p[4] === "in" && p[0] !== "r" && p[0] !== "b"); if (ins.some(p => !hs(p[0]))) E("err", "input open"); if (!T.ports.some(p => p[4] === "out" && hs(p[0]))) E("warn", "output unused") }
  if (u.type === "logic") { if (!hs("a")) E("err", "input open"); else if (!hs("b") && (u.p.fn === "AND" || u.p.fn === "LATCH")) E("warn", u.p.fn === "AND" ? "second input open, never true" : "no reset input"); if (!hs("out")) E("warn", "output unused") }
  if (u.type === "dead" || u.type === "rlim") { if (!hs("in")) E("err", "input open"); if (!hs("out")) E("warn", "output unused") }
  if (u.type === "wave" && !hs("out")) E("warn", "output unused");
  if (u.type === "onoff") { if (!hs("pv")) E("err", "no PV"); if (!hs("out")) E("err", "no output"); if (hs("pv") && (u.p.sp === null || u.p.sp === undefined)) E("warn", "no set point entered") }
  if (u.type === "trip") { if (!hs("in")) E("err", "no sensor"); if (!hs("out")) E("err", "no target") }
  if (u.type === "valve" && !hs("op") && u.p.open <= 0) E("info", "closed")
 }
 if (cmp.sp && cmp.sp.length) is.push(...chemIssues(fs, cmp));
 if (cmp.cyclic) is.push({ l: "err", m: "Signal loop" });
 return is
}
