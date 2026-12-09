# LoopLab v1.0 — Phase 1 audit

Date: 2026-12-09. Audited code: `v1-reference/` (identical to the archive `Documents/looplab v 1.0` and to published artifact version `1796822704-0919`).

## 1. Size and shape

| File | Lines | Top-level names | Role |
|---|---|---|---|
| engine.js | 325 | 52 | Equipment types, geometry and routing, compile, signals and PID, process step, tuning, alarms, validation |
| scenarios.js | 135 | 4 | 13 example builders with disturbance functions |
| symbols.js | 64 | 6 | SVG symbol drawing, plus the shared helpers `esc` and `numOf` |
| library.js | 39 | 4 | Palette items, sections and "Add next" rules |
| app.js | 541 | 139 | All UI: rendering, editing, inspector, palette, pointer handling, modes, trend, score, storage, import/export |
| index.html | 61 | — | Static shell |
| style.css | ~250 | — | All styles, colours hard-coded |

- Loading model: classic `<script>` tags in a fixed order (engine → scenarios → symbols → library → app). All modules share one global scope: there are no imports, and dependencies are implicit.
- `app.js` is wrapped in a block, so its 139 names are not global, but everything inside the block can reach everything else.

## 2. Dependency map

```
engine.js      (no deps)
   ↑
scenarios.js   uses addUnit, addStream, addSignal, unitBy, byTag, settle ... from engine
symbols.js     uses TYPES, MANV, VARS, KINDS from engine
library.js     uses nothing (data only)
   ↑
app.js         uses ~45 engine functions + SCN + unitSvg/esc/numOf + ITEMS/SECTIONS/NEXT
```

The engine is UI-free, which is the most valuable property of v1. It runs unchanged in Node, which is how the tests work.

## 3. Baseline test results (v1)

- `node tests/engine.test.js v1-reference`: exit 0, about 11 s. All 13 examples settle with PV = SP and report no validation issues. Output saved to `tests/baseline/engine_v1.txt`.
- `node tests/tune.test.js v1-reference`: exit 0, about 16 s. Output saved to `tests/baseline/tune_v1.txt`.
- **Important:** the existing "tests" are print-only scripts. They contain no assertions, so exit 0 only means "did not crash". "Tests passed" in v1 meant a human read the printout. Phase 2 replaces them with asserting tests (`node:test`) and uses the baseline files as a regression oracle: the refactored engine must reproduce the same numbers.

## 4. Coupling and technical debt

1. **Config and runtime state are mixed.**
   - `evalSig` writes to `u.p.sp`, `u.p.op` and `u.p.mode` (saved configuration) during simulation.
   - Consequences: undo snapshots, saves and exam packages capture live operating values, and it is unclear what is "design" and what is "state".
2. **Geometry lives in the engine.** `route`, `ports`, `boxOf`, `segHits` and `nearestOnPoly` are layout concerns, not physics. They should move to a flowsheet/geometry module.
3. **Type-specific behaviour is spread out.** One equipment type's behaviour is spread across `TYPES`, `ports()`, `step()`, `evalSig()`, `validate()`, `alarms()`, `symbols.js`, `library.js` and app.js (`opHTML`, `designHTML`, `heroHTML`, `updateDyn`). Adding one type touches about 10 places.
4. **app.js is a monolith.**
   - 87 direct DOM/storage touch points.
   - UI built from HTML strings, with inline event delegation keyed on `data-*`.
   - Module-level mutable globals (`fs`, `cmp`, `mode`, `sel`, `pick` …) with no state manager.
5. **No event system.** Changes propagate by calling `changed()` / `renderInsp()` / `dirty=true` by hand.
6. **Colours are hard-coded** in CSS and in JS/SVG strings (e.g. `#38c8e4`, `#f0524f` in app.js and symbols.js). A theme system needs design tokens instead.
7. **Tuning runs on the main thread.** `bumpTest` + `checkTune` structured-clone the whole sheet and simulate up to ~2 000 s several times, which briefly freezes the UI on big sheets.
8. **Shared helpers live in an odd place.** `esc` and `numOf` sit in symbols.js but are used by app.js.

## 5. Engineering findings (behaviour, not style)

| # | Finding | Severity | Plan |
|---|---|---|---|
| E1 | Instrument reading = true process value. `measure()` returns the true value, and the transmitter only adds a 0.6 s filter to the % output. Trips read `src.s.v` (the true value), not the transmitter signal. | High (blocks troubleshooting) | Phase 4: separate `true` and `measured`, with a failure model inside the transmitter. Trips and alarms use the measured value. |
| E2 | No reverse flow anywhere. `flowOf` clamps to ≥ 0, so every pipe acts like a check valve and the check-valve item adds nothing. | Medium | Document now. Reverse flow would change the solver, so it is deferred. |
| E3 | Fixed-flow feeds use a fake 40 bar source pressure plus a flow cap. Junction bisection is bounded at 45 bar. | Low | Keep (it works), document in the code. |
| E4 | A PD pump doesn't raise stream pressure in the display pass (`P=Math.max(P,P+0)` is a no-op), so downstream stream pressures show low. | Low (display only) | Fix in Phase 2 behind a regression check. |
| E5 | Heat capacity isn't carried through vessels. Tanks, drums and exchangers use 4.18 regardless of feed `cp`. | Low | Document; fix later with care, because it would shift the furnace and exchanger examples. |
| E6 | The gas drum is a linear capacitance (L/bar), not a gas law. | Low (teaching model) | Document. |
| E7 | Ratio/sum/diff blocks work in % of span, not engineering units (carried over from v1). | Medium | Known limitation; revisit in Phase 4 lessons. |
| E8 | Bad PV permanently sheds the PID to MAN (`s.shed`). That is defensible industrial behaviour; keep it and show it clearly. | — | Keep. |
| E9 | The engine is deterministic (no randomness). | Positive | Noise faults must use a **seeded** RNG so exams can be replayed and graded. |

## 6. Hosting findings (decides the exam architecture)

The app is a multi-file claude.ai artifact. The platform offers declarable capabilities. The relevant ones:

- **`db`**: shared documents stored outside the page.
  - Readable by signed-in viewers who can open the artifact (the owner's organization and invited guests).
  - Per-path read/write rules (`view` / `interact` / `admin` / `owner` / `self`).
  - A private per-user area (`data/users/<id>/`).
- **`user`**: an opaque viewer id, `isOwner()`, `canEdit()`.

**Consequence:** a real shared exam mechanism exists without inventing a backend. A teacher publishes an exam to `exams/<code>`, and a student who can open the LoopLab artifact enters the code, the page reads the document, and results are written under rules the student cannot read back for others.

**Limits that must be stated honestly:**
- **Account access:** students must be signed in to claude.ai and must have access to the artifact (shared with them). Not yet verified with a second account on this setup; to be verified in Phase 5.
- **Hidden faults aren't truly secret:**
  - The simulation runs in the student's browser, so fault definitions must reach it. A student with developer tools can read them.
  - Grading can be made tamper-resistant by having the teacher's view **re-simulate the student's recorded action log** (the engine is deterministic) instead of trusting a score the student's browser reports.
  - Answer keys (expected diagnosis) can stay in a teacher-only path.
- **No identity verification** beyond the platform's account; no anti-cheating guarantees.
- **Offline fallback:** exam package files (export/import JSON) work everywhere, including outside claude.ai.

## 7. Risks for the refactor

- **ES modules on the artifact host:** must be verified with a probe page before the refactor depends on them. Classic scripts are the fallback.
- **Saved sheets in localStorage (`looplab.sheets.v1`) and exported JSON** must still import. `sanitize()` is the compatibility layer; keep it and version the format (`format: 2`).
- **Behaviour drift:** any change to step order, dt or clamps changes the example results. The baseline files catch this.
