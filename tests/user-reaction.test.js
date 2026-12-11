/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* A reactor's own reaction (reactions.js userReaction): what is refused, that an accepted one runs exactly like a built-in
   reaction with the same numbers, and that it survives saving and a file that was changed by hand. */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as E from "../src/engine.js";
import { REACTIONS, userReaction, reactionOf, kOf } from "../src/core/reactions.js";
import { ser, sanitize } from "../src/storage/import-export.js";
import { chemIssues } from "../src/flowsheet/chem-check.js";

const SAP = { n: "Saponification, own", nu: { etoac: -1, naoh: -1, naoac: 1, etoh: 1 }, ord: { etoac: 1, naoh: 1 }, k0: 1.001e7, Ea: 45.38, dH: null, T: [17, 32], src: "Borovinskaya, saponification kinetics" };
const v = o => userReaction({ ...SAP, ...o });
const err = (o, re) => { const r = v(o); assert.ok(r.errs, `refused: ${JSON.stringify(o)}`); assert.ok(r.errs.some(e => re.test(e)), r.errs.join(" | ")) };
function plant(rx, rxd) {
 const f = E.newSheet("u"); f.model = { hyd: "sqrt", pH: "strong", dyn: true };
 const A = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 25, comp: "etoac:0.1" }), B = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 0.5, T: 25, comp: "naoh:0.1" });
 const R = E.addUnit(f, "cstr", 0, 0, { tmix: 1, rx, ...(rxd ? { rxd } : {}) }), q = E.addUnit(f, "pump", 0, 0, { st: "pd", Fpd: 1 }), p = E.addUnit(f, "product", 0, 0);
 E.addStream(f, A, "out", R, "in1"); E.addStream(f, B, "out", R, "in2"); E.addStream(f, R, "out1", q, "in"); E.addStream(f, q, "out", p, "in"); return { f, R }
}

test("an own reaction is refused when its form is wrong, and says why", () => {
 assert.ok(v({}).R, "the saponification data are accepted");
 err({ nu: { etoac: -1, naoh: -1, naoac: 1 } }, /atoms do not balance.*C.*left/);
 err({ nu: { etoac: -1, gold: -1, naoac: 1, etoh: 1 } }, /not known/);
 err({ src: " " }, /source/);
 err({ n: "" }, /name/);
 err({ k0: -1 }, /k₀/); err({ k0: NaN }, /k₀/); err({ Ea: 400 }, /Ea/); err({ dH: 1e6 }, /ΔH/); err({ T: [40, 30] }, /temperatures/);
 err({ ord: { etoac: 1 } }, /order/); err({ ord: { etoac: 1, naoh: 1, etoh: 1 } }, /order/); err({ ord: { etoac: -1, naoh: 1 } }, /order/);
 err({ nu: { naoh: -1, naoac: 1 } }, /atoms|reactants/);
 err({ k0: 1e20, Ea: 10 }, /Too fast/);
 assert.ok(userReaction(null).errs && userReaction("x").errs)
});
test("an accepted own reaction is a reaction like the built-in ones: same species, same numbers", () => {
 const R = v({}).R, S = REACTIONS.sapon;
 assert.equal(R.key, S.key); assert.equal(R.with, S.with); assert.equal(R.want, S.want); assert.deepEqual(R.eqv, S.eqv); assert.equal(R.need, 1);
 assert.equal(kOf(R.steps[0], 25), kOf(S.steps[0], 25)); assert.ok(R.user && R.notes.join(" ").includes("not the numbers"));
 assert.match(R.eq, /CH₃COOC₂H₅ \+ NaOH → CH₃COONa \+ C₂H₅OH/)
});
test("a reactor with the saponification typed in as its own reaction gives exactly the built-in result", () => {
 const a = plant("sapon"), b = plant("user", { ...SAP });
 for (const x of [a, b]) E.run(x.f, E.compile(x.f), 900);
 for (const k of ["etoac", "naoh", "naoac", "etoh"]) assert.equal(b.R.s.cq[k], a.R.s.cq[k], k);
 assert.equal(b.R.s.T, a.R.s.T); assert.ok(a.R.s.cq.naoac > 0.01, "something did react")
});
test("own reaction survives save and open; one changed by hand into nonsense is dropped, not run", () => {
 const { f, R } = plant("user", { ...SAP }), g = sanitize(JSON.parse(ser(f)));
 assert.equal(g.drop, 0); const u = g.f.units.find(x => x.type === "cstr"); assert.equal(u.p.rx, "user"); assert.deepEqual(u.p.rxd, SAP); assert.ok(reactionOf(u));
 const raw = JSON.parse(ser(f)), r = raw.units.find(x => x.type === "cstr"); r.p.rxd.nu.etoh = 5;
 const h = sanitize(raw), w = h.f.units.find(x => x.type === "cstr"); assert.equal(h.drop, 1); assert.equal(w.p.rx, ""); assert.equal(w.p.rxd, undefined);
 const raw2 = JSON.parse(ser(f)); raw2.units.find(x => x.type === "cstr").p.rxd = JSON.parse('{"__proto__":{"x":1},"n":"a","nu":{"__proto__":-1},"src":"abc"}');
 const k = sanitize(raw2); assert.equal(k.drop, 1); assert.equal({}.x, undefined)
});
test("the sheet check names an own reaction as unchecked, and one that cannot run", () => {
 const a = plant("user", { ...SAP }); a.f.units.find(x => x.type === "cstr").tag = "R-1"; const L = chemIssues(a.f, E.compile(a.f)).map(i => i.m).join(" | "); assert.match(L, /defined by the user/);
 const b = plant("user", { ...SAP, k0: -5 }), M = chemIssues(b.f, E.compile(b.f)).map(i => i.m).join(" | "); assert.match(M, /cannot run/);
 E.run(b.f, E.compile(b.f), 300); assert.equal(b.R.s.cq.naoac || 0, 0, "a refused reaction makes nothing")
});
test("an unbalanced equation is reported before the name and the numbers are filled in", () => {
 const r = userReaction({ nu: { s2o3: -1, h2o2: -2, s3o6: 0.5 }, ord: {}, n: "", src: "" }); assert.match(r.errs[0], /atoms do not balance/)
});
