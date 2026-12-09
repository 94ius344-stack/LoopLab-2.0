# LoopLab 2.0 — migration plan

Principle: **the sandbox is the product.** Learn, Troubleshoot and Exams are layers on top of it, and the sandbox never depends on them.

## Target layout (plain JavaScript, ES modules, no build step)

```
index.html               shell only (semantic regions)
css/tokens.css           design tokens: dark / light / accent, alarm colours fixed
css/app.css              layout and components, tokens only
src/core/        model.js (types, sheet, config vs state), compile.js, simulation.js (step/run), clock.js, events.js, store.js (state manager), rng.js (seeded)
src/physics/     flow-solver.js, valves.js, pumps.js, vessels.js, heat-transfer.js
src/control/     pid.js, signal-blocks.js, autotune.js
src/safety/      alarms.js, trips.js, relief.js, esd.js
src/instruments/ transmitters.js (true vs measured), failures.js
src/flowsheet/   geometry.js (ports, routing), validate.js, tags.js
src/scenarios/   examples.js (the 13 originals), lessons/*.js, faults/*.js, loader.js
src/assessment/  metrics.js (IAE, settle, overshoot, SSE), operator-score.js, diagnosis.js, recorder.js
src/exams/       package.js (schema + validate), builder.js, runner.js, grader.js (replay), transport-file.js, transport-db.js
src/storage/     projects.js (projects, versions, v1 migration), import-export.js, settings-store.js
src/settings/    settings.js, themes.js
src/ui/          app.js, nav.js, flowsheet-view.js, palette.js, inspector.js, trends.js, alarms-view.js, dialogs.js, about.js
src/ui/symbols.js, src/ui/library.js
tests/           node:test suites + baseline/
```

Physics files will be split along existing function boundaries only. The maths is moved, not rewritten.

## Phases and gates

| Phase | Work | Exit gate |
|---|---|---|
| 1 Audit | Done: AUDIT.md, baseline outputs | — |
| 2 Refactor | Probe ES-module support on the host. Move the engine into modules with identical maths. Separate config from runtime state. Fix E4. Asserting tests. Split app.js into ui modules. | `engine_v1` baseline reproduced (numbers equal to the printed precision); all 13 examples settle; v1 saved sheets import; UI smoke test on desktop and phone |
| 3 Design + settings | Token system, dark/light/system themes, accent (alarm colours locked), density, reduced motion, units, precision, persistence, reset, settings import/export. Workspace redesign: nav, toolbar, palette, canvas, inspector, trend/alarm dock with resizable/collapsible panels. About page. | Every screen checked in both themes at desktop and phone size; settings persistence tests |
| 4 Learn + Troubleshoot | True vs measured PV; failure models (frozen, drift, noise with seeded RNG, signal loss, out of range, calibration error, wrong range); equipment faults (stuck/leaking valve, pump trip, cavitation, blocked strainer, CW failure, HX fouling); lesson framework; at least 10 fault scenarios across 4 difficulties; diagnosis form and debrief | Unit tests per failure mode; each scenario has a scripted "correct recovery" test that completes it, and a "do nothing" test that does not |
| 5 Exams | Exam package schema; builder; code generation (`LOOP-XXXX-XXX`, separate exam id); file transport; db transport if verified; runner with action recorder; deterministic replay grader; results and review | Package validation tests, code tests, replay-grading tests, result persistence tests; a real two-account check of db sharing, or an honest statement that it could not be verified |
| 6 QA | Full regression, browser walkthroughs, phone layout, compatibility | Acceptance list in the brief |

## Additions from research (docs/RESEARCH.md)

- **Phase 2:**
  - Action recorder `{t, unit, field, from, to}` (one log feeding trend markers, scoring, replay and debrief).
  - Snapshot / backtrack ring buffer / freeze.
  - `core/rng.js` (sfc32, seeded); `Math.random` banned in `src/`.
  - Auto-tune, bump test and tune check moved into a Web Worker. The live simulation stays on the main thread until profiling says otherwise.
- **Phase 3:**
  - Light theme treated as a first-class ISA-101 "control room" theme.
  - Analog range bars with a quiet normal band and limit ticks.
  - Display hierarchy: L1 overview, L2 flowsheet, L3 faceplate, L4 diagnostics.
  - Tag search on the flowsheet.
  - Honest integrator readout: sim time, real-time factor.
- **Phase 4:**
  - Choudhury two-parameter valve stiction (S, J).
  - Leak-past, cavitation and exchanger fouling.
  - Design rule: every fault must give at least 2 cross-checkable symptoms (tested).
  - Δ%PV/Δ%CO gain-check tool.
  - Auto-tune "show working" view.
  - Compare-tunings overlay.
  - Lessons reuse 4–5 base processes.
- **Alarms:** ISA-18.2 state machine (unack / ack / RTN-unack / shelved) with timestamps; alarm list with ack, ack-all and shelve.
- **Phase 5:**
  - An exam is an instructor **event schedule** (time or condition → fault or disturbance) plus objectives.
  - Grading by deterministic replay of `{seed, initial snapshot, action log}`.
- **Scoring:**
  - Engineering: IAE, settle, overshoot, SSE, valve travel, reversals, % saturated, oscillation flag.
  - Operator: interventions, mode churn, unnecessary SP moves, critical-alarm time-to-ack, limit violations, diagnosis, recovery time.
  - Criteria are taken from the whole trajectory, never from the final state alone.

## Compatibility

- v1 sheet JSON (localStorage `looplab.sheets.v1` and exports) is read by a migrator into the v2 project format. The old key is never deleted.
- Exported projects carry `format`, `app: "LoopLab"`, `version`, and the copyright line.

## Dependencies

None planned. Fonts: system stacks, unless a self-hosted font file is justified in Phase 3.
