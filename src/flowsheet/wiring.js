/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* What a connection drawn by hand means. The user always draws it; this only finds the fitting port when the line ends
   on a unit instead of on a port, or when it was started at the wrong end (input to input, output to output).
     c  the end where the line was started: { u: unit id, n: port, k: "p" | "s", d: "in" | "out" } */
import { unitBy } from "../core/model.js";
import { ports } from "./geometry.js";

const LABEL = { pv: "PV", sp: "SP", op: "OP", ts: "Trip", run: "Run", rs: "Running", rst: "Reset", in: "In", out: "Out", a: "A", b: "B", r: "Ratio", q: "Heat %" };
/** Short name of a signal port, as written next to it. The actuator input of a valve is not called OP: that is the controller's output. */
export const portLabel = (u, p) => p.k !== "s" ? (u.type === "cstr" && p.n === "jin" ? "Jacket in" : u.type === "cstr" && p.n === "jout" ? "Jacket out" : "") : p.n === "op" && p.d === "in" ? (u.type === "valve" ? "Open %" : "Speed %") : p.n === "q" && u.type === "cooler" ? "Cool %" : LABEL[p.n] || p.n;

const inputOf = (fs, u, n) => { const g = fs.signals.find(x => x.b[0] === u.id && x.b[1] === n); return g ? unitBy(fs, g.a[0]) : null };
/* Does the signal of this block carry a measurement (and not a controller output)? */
function measures(fs, u, depth = 0) { if (!u || depth > 6) return false; if (u.type === "tx" || u.type === "diff") return true; return ["sel", "ll", "gain", "sum", "dead", "rlim"].includes(u.type) && ["in", "a"].some(n => measures(fs, inputOf(fs, u, n), depth + 1)) }
const MOVE = ["op", "q", "sp", "r", "in", "a", "b"];
/** Inputs that make sense for the signal of a unit, best first. */
export function wants(fs, src) {
 switch (src.type) {
  case "tx": case "diff": return ["pv", "in", "a", "b"];
  case "trip": return src.p.role === "ilk" ? ["run", "ts", "a", "b"] : ["ts", "run", "a", "b"];
  case "esd": return ["ts", "run", "a", "b"];
  case "logic": return ["run", "ts", "a", "b"];
  case "pump": case "comp": case "cstr": return ["a", "b", "in", "run"];
  case "ratio": return ["sp", "op", "q", "in", "a", "b"];
 }
 return measures(fs, src) ? ["pv", "in", "a", "b", "sp", "op", "q"] : MOVE
}
const used = (fs, u, p) => fs.signals.some(g => p.d === "in" ? g.b[0] === u.id && g.b[1] === p.n : g.a[0] === u.id && g.a[1] === p.n);
const end = (u, p) => ({ u: u.id, n: p.n, k: p.k, d: p.d });
const outs = u => ports(u).filter(p => p.k === "s" && p.d === "out");
/* Best port of u for the signal started at c, or null. */
function best(fs, c, u, why) {
 const from = unitBy(fs, c.u);
 if (c.d === "out") { const W = wants(fs, from), L = ports(u).filter(p => p.k === "s" && p.d === "in" && W.includes(p.n) && !used(fs, u, p) && !why(c, u, p)); return L.sort((a, b) => W.indexOf(a.n) - W.indexOf(b.n))[0] || null }
 const L = outs(u).filter(p => wants(fs, u).includes(c.n) && !why(c, u, p)); return L.find(p => !used(fs, u, p)) || L[0] || null
}
/** Where the line started at c ends when it is released on unit u at w, on port `hit` or beside every port.
    why(c, u, p): reason against a connection, or "". Result: { c, u, n, note? } ready to connect, or { why }. */
export function resolveDrop(fs, c, u, hit, w, why) {
 const from = unitBy(fs, c.u), no = hit ? why(c, u, hit) : ""; if (!from || u.id === c.u) return { why: "A unit cannot be connected to itself" };
 if (c.k === "p") {
  if (hit && !no) return { c, u, n: hit.n }; if (hit && hit.k === "p") return { why: no };
  const far = p => { const d = Math.hypot(p.x - w.x, p.y - w.y); return portLabel(u, p) && d > 30 ? d + 1e4 : d };          // a jacket only when the line ends at it
  const L = ports(u).filter(p => p.k === "p" && !why(c, u, p)).sort((a, b) => far(a) - far(b));
  return L.length ? { c, u, n: L[0].n } : { why: ports(u).some(p => p.k === "p") ? `Every ${c.d === "out" ? "inlet" : "outlet"} of ${u.tag} is in use` : `${u.tag} has no pipe connection` }
 }
 if (hit && !no) { const b = hit.n === "ts" && c.d === "out" && !wants(fs, from).includes("ts") ? best(fs, c, u, why) : null; return { c, u, n: (b || hit).n } }   // a controller output beside the trip input means the actuator
 const other = c.d === "in" ? outs(from).find(p => p.n !== "rs") : null, f = other ? end(from, other) : null, was = ports(from).find(p => p.n === c.n);
 const turned = n => ({ c: f, u, n, note: `${portLabel(from, was)} is an input of ${from.tag}. Its output ${portLabel(from, other)} was connected instead` });
 if (f && hit && hit.k === "s" && hit.d === "in" && wants(fs, from).includes(hit.n) && !why(f, u, hit)) return turned(hit.n);
 const b = best(fs, c, u, why); if (b) return { c, u, n: b.n };
 if (f) { const t = best(fs, f, u, why); if (t) return turned(t.n) }
 if (c.d === "out") for (const p of outs(u)) { const g = end(u, p), t = p.n !== "rs" && best(fs, g, from, why); if (t) return { c: g, u: from, n: t.n, note: `${portLabel(u, p)} of ${u.tag} is an output. It was connected to input ${portLabel(from, t)} of ${from.tag}` } }
 if (from.type === "tx" && c.d === "out" && ports(u).some(p => p.d === "in" && (p.n === "op" || p.n === "q"))) return { why: `${from.tag} only measures · connect it to a controller, and the controller to ${u.tag}` };
 return { why: no || (ports(u).some(p => p.k === "s") ? `${u.tag} has no free input that fits this signal` : `${u.tag} has no signal connection`) }
}
/** Ports of a control block that still wait for a connection. They are shown without being asked for. */
export function openPorts(fs, u) { if (!["pid", "sum", "gain", "ratio", "split", "diff", "sel", "ll", "logic", "trip", "dead", "rlim", "onoff"].includes(u.type)) return []; return ports(u).filter(p => !(u.type === "pid" && p.n === "sp") && !(u.type === "ratio" && p.n === "r") && !(u.type === "logic" && p.n === "b" && u.p.fn === "NOT") && !used(fs, u, p)) }