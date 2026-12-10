# LoopLab 2.0: engineering environment plan (2026-12-10)

© 2026 Nour Mustafa. All rights reserved.

## What the audit found

| Area | Finding | Decision |
|---|---|---|
| Representation | One sheet (`units`, `streams`, `signals`) already serves the sandbox, lessons and exams. | Keep it. Extend it with optional fields, so every old file still opens. |
| Equipment dynamics | Valves, pumps, heaters, coolers and pipes reach their new state in one 0.1 s step. Only vessels, furnaces, exchangers and transmitters have dynamics. This is why the plant feels static. | Add a dynamic equipment model as a project option. New projects and opened examples use it. Old projects, exams and the 1.0 regression keep the old model. |
| Simulation speed | Already correct: a fixed 0.1 s step on a wall-clock accumulator, independent of drawing. 5× and 20× run more steps, not faster drawing. | Keep. Add a test. |
| Material balance | A pump fed from a mixer could draw more than the mixer received. A tank running empty could create a few litres. | Correct the mixer for every model (a deliberate correction). Correct tanks and drums in the dynamic model. Add a balance check. |
| pH | Streams carry one acid/base variable. The default "teaching curve" is not chemistry. A strong acid/strong base model exists but is not the default. | Use the strong model for new projects and show acid/base equivalents. Keep the teaching curve only where existing content was tuned for it, and label it. |
| Events | Time or condition events exist only inside exam files. The sandbox has one-off disturbances and faults. | One rule system, stored with the project, used by the sandbox and by exams. |
| Automatic responses | Trips stop equipment. Nothing can start a standby pump. | Run command and running status on pumps, logic blocks, and an interlock that is separate from a safety trip. |
| Diagrams | A drawing needs a material specification, is solved on every change and is marked with errors. | A drawing view of the same sheet, plus text, areas, arrows and generic equipment without a model. |
| Exams | Good replay and permissions. Objectives need a transmitter, marks are compulsory, the original plant can never be changed, and an empty plant is refused. | Assignment format 3: any starting plant, optional editing of the original plant, general objectives on any measurable value, marks optional. |

## Architecture

| Concern | Module |
|---|---|
| Sheet, types, tags | `core/model.js`, `core/types.js` |
| Measurable values of any unit | `core/points.js` |
| Events and their consequences | `core/rules.js` |
| Process model | `core/simulation.js`, `physics/*` |
| Material balance check | `analysis/balance.js` |
| Control, interlocks, trips | `control/*`, `safety/*` |
| Permissions, action log, replay | `scenarios/policy.js`, `scenarios/run.js` |
| Objectives and evidence | `assessment/requirements.js`, `assessment/score.js`, `assessment/report.js` |
| Assignment files | `exams/package.js` |
| Drawing and interaction | `ui/*` |

## Rules for compatibility

1. A field that is absent means the old behaviour.
2. The LoopLab 1.0 printouts in `tests/baseline` must stay identical.
3. Exam formats 1 and 2 keep their codes, rules and marking.

## Not realistic here, and why

- **Rigorous thermodynamics, two-phase flow, buffering, reaction kinetics.** They need component data and solvers that LoopLab does not have. It says so where it matters.
- **Built-in AI.** LoopLab works offline and must not send data out. Instead it writes a complete request that the instructor can give to any assistant, then checks, builds and test-runs the reply as a draft. The instructor reviews it before use.
- **Tamper-proof offline exams.** A local clock and a local file can always be altered. LoopLab detects edited files and replays actions; it does not claim more.
