/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Shared test helpers. The printouts reproduce the v1 test scripts exactly (tests/legacy/*.cjs). */
import * as E from "../src/engine.js";
import { SCN } from "../src/scenarios/examples.js";
export { E, SCN };

export const show = f => f.units.filter(u => u.type === "pid" || u.type === "tank" || u.type === "drum").map(u => {
 if (u.type === "pid") return `${u.tag} pv=${u.s.pv?.toFixed(1)} spP=${u.s.spP?.toFixed(1)} op=${u.p.op.toFixed(1)}`;
 if (u.type === "tank") return `${u.tag} L=${(u.s.V / (u.p.area * u.p.height * 1000) * 100).toFixed(1)} T=${u.s.T.toFixed(1)} pH=${E.pHOf(u.s.c).toFixed(2)} x=${u.s.x.toFixed(3)}`;
 return `${u.tag} P=${(u.s.P - E.PATM).toFixed(2)}`
}).join(" | ");

/** Same output as v1 `tests/engine.test.js`. */
export function engineReport() {
 const L = [];
 for (const s of SCN) {
  const f = s.build(); E.settle(f, 900); const c = E.compile(f); E.run(f, c, 1);
  L.push(`\n== ${s.id}: ${show(f)}`);
  const iss = E.validate(f, c); if (iss.length) L.push("  issues: " + iss.map(i => i.m).join("; "));
  for (const e of s.lesson.exps) { const g = structuredClone(f); const cg = E.compile(g); e.f(g); E.run(g, cg, 600); L.push(`  [${e.l}] -> ${show(g)}`) }
  for (const p of f.units.filter(u => u.type === "pid")) { const r = E.bumpTest(f, p.id); L.push(`  bump ${p.tag}: given ${p.p.action} kc ${p.p.kc} ti ${p.p.ti} | test ${r.err || `${r.action} kc ${r.kc.toFixed(2)} ti ${r.ti.toFixed(1)} K ${r.K.toFixed(3)} tau ${r.tau.toFixed(1)} th ${r.th} integ ${r.integ}`}`) }
 }
 return L.join("\n")
}
/** Same output as v1 `tests/tune.test.js`. */
export function tuneReport() {
 const L = [];
 for (const s of SCN) { const f = s.build(); E.settle(f, 900); for (const p of f.units.filter(u => u.type === "pid")) { const g = E.checkTune(f, p.id, { action: p.p.action, kc: p.p.kc, ti: p.p.ti, th: 2, tc: 20 }); const r = E.bumpTest(f, p.id); L.push([s.id, p.tag, "given os", g.os.toFixed(2), "settle", g.settle, "| auto kc", r.kc, "ti", r.ti, "os", r.os && r.os.toFixed(2), "settle", r.settle].join(" ")) } }
 return L.join("\n")
}
/** Build + settle one example by id. */
export function example(id, secs = 900) { const f = SCN.find(s => s.id === id).build(); E.settle(f, secs); return f }
