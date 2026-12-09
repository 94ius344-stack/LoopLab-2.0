/* Copyright (c) 2026 Nour Mustafa. All rights reserved. */
/* Fix E4 (audit): stream pressures in capped segments (fixed-flow feed, PD pump) are back-calculated from the outlet. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { E } from "./helpers.js";

const barg = s => s.s.P - E.PATM;

test("fixed-flow feed: stream pressure is what the downstream path needs, not the nominal 40 bar", () => {
 const f = E.newSheet("t"); const fd = E.addUnit(f, "feed", 0, 0, { mode: "F", F: 4 }); const v = E.addUnit(f, "valve", 100, 0, { Gmax: 10, open: 50 }); const pr = E.addUnit(f, "product", 200, 0, { P: 1 });
 const s1 = E.addStream(f, fd, "out", v, "in"), s2 = E.addStream(f, v, "out", pr, "in"); const c = E.compile(f); E.run(f, c, 2);
 assert.ok(Math.abs(s1.s.F - 4) < 1e-9);
 // valve: G = 10 × 0.5 = 5 → ΔP = 0.8 bar; pipes add 4/1000 each
 assert.ok(Math.abs(barg(s2) - (1 + 0.004)) < 1e-9, `after valve ${barg(s2)}`);
 assert.ok(Math.abs(barg(s1) - (1 + 0.004 + 0.8 + 0.004)) < 1e-9, `before valve ${barg(s1)}`);
});
test("PD pump: suction side keeps the source pressure, discharge is back-calculated from the outlet", () => {
 const f = E.newSheet("t"); const fd = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 1 }); const p = E.addUnit(f, "pump", 100, 0, { st: "pd", Fpd: 2 }); const v = E.addUnit(f, "valve", 200, 0, { Gmax: 1, open: 100 }); const pr = E.addUnit(f, "product", 300, 0, { P: 0 });
 const s1 = E.addStream(f, fd, "out", p, "in"), s2 = E.addStream(f, p, "out", v, "in"), s3 = E.addStream(f, v, "out", pr, "in"); const c = E.compile(f); E.run(f, c, 2);
 assert.ok(Math.abs(s2.s.F - 2) < 1e-9, `flow ${s2.s.F}`);
 assert.ok(Math.abs(barg(s1) - 1) < 1e-9, "suction = supply");
 assert.ok(Math.abs(barg(s2) - (0.002 + 2 + 0.002)) < 1e-9, `discharge ${barg(s2)}`);   // valve ΔP = 2/1
 assert.ok(barg(s3) >= 0 && barg(s3) < 0.01);
});
test("uncapped segments are unchanged (pressure falls from the source)", () => {
 const f = E.newSheet("t"); const fd = E.addUnit(f, "feed", 0, 0, { mode: "P", P: 3 }); const v = E.addUnit(f, "valve", 100, 0, { Gmax: 1, open: 100 }); const pr = E.addUnit(f, "product", 200, 0, { P: 0 });
 const s1 = E.addStream(f, fd, "out", v, "in"); E.addStream(f, v, "out", pr, "in"); const c = E.compile(f); E.run(f, c, 1);
 assert.equal(barg(s1), 3);
});
