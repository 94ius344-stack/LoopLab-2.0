# LoopLab 2.0

LoopLab is an interactive process control simulator where students build systems, design and tune control loops, experiment with disturbances, and troubleshoot faults. Featuring a free-build sandbox, guided learning, and teacher-created exams, it makes process control simple to explore and deep to master.

**Process control training and simulation.** Build a flowsheet, wire instruments and controllers, run it, break it, and see how control loops behave.

© 2026 Nour Mustafa. All rights reserved.

LoopLab is a teaching simulator. It is not a design tool; see [docs/ENGINEERING_MODEL.md](docs/ENGINEERING_MODEL.md) for what it models and which conclusions it supports.

## What it does

- **Diagrams.** Draw a process with equipment, pipes, text and areas, without entering any data. **Make live** turns the same drawing into a simulation.
- **Sandbox.** Build a flowsheet freely from these parts:
  - feeds, tanks, gas drums, a jacketed stirred reactor, valves, pumps, heaters, exchangers, coolers, relief devices
  - PID, ratio, split-range, selector, lead–lag and summing blocks
  - transmitters, logic, interlocks, trips and ESD

  Click a unit to see its ports (solid arrow: output, hollow arrow: input; **Ctrl** shows all), drag from an output onto the next unit to connect, and release on empty canvas to end a pipe in a product.
- **Run and analyse:**
  - run at 1×, 5× or 20×
  - inject disturbances, faults and loss of power, instrument air or cooling water
  - build events that wait for a time, a process condition or another event
  - check the material balance and the contents of each vessel
  - watch trends, and acknowledge, shelve and review alarms
  - rewind, and take snapshots
  - compare control performance (IAE, ISE, overshoot, settling time, valve travel) against a reference run
- **Chemistry:** streams can carry dissolved substances (17, each with its data and source). Concentrations follow pipes, tanks and mixers. Three reactions with published kinetics run in the stirred reactor, with jacket, stirrer and heat of reaction; a teacher can add one checked reaction of their own. Strong acid and caustic neutralise wherever they meet, with heat. Own mixtures are kept on the computer. See [docs/CHEMISTRY_MODEL.md](docs/CHEMISTRY_MODEL.md) for what is modelled and how it was checked.
- **Lab:** the course as twelve experiments in teaching order (Lab on the start screen). Each groups its lessons and assignments, and shows done, in progress or not started.
- **Learn:** 19 guided lessons and 24 engineering assignments, from one level loop to override, independent overfill protection, equipment problems (relief valve, spare pump, recycle line, second strainer, furnace without flow) and reactors (concentration, reactor temperature, reactant ratio, loss of cooling). Each gives a plant and what it must achieve; the solution is open, and LoopLab tests the design as often as the student likes.
- **Examples:** 15 plants that can be changed, among them a cooled reactor. Save keeps your version, Restore original brings the first one back.
- **Assignments and exams:** an instructor starts from a project, an example or an empty plant and states the problem: events, what the plant must achieve, what may be changed, limits and budget. The solution is open. Students get a file plus a code and return a result file. The instructor's copy replays their actions step by step and reports which objectives were achieved, with the evidence. Marks and a time limit are optional.

The sandbox, assignments and exams share one workspace. A scenario only adds rules about what may be changed; the sandbox has none.

Everything runs offline. Projects, settings and exam records stay on your computer.

## Running it

LoopLab is plain JavaScript (ES modules), with no build step and no dependencies.

```powershell
python -m http.server 8765
```

Then open http://127.0.0.1:8765/. The page must be served over http; opening `index.html` from disk does not work.

## Tests

```powershell
npm test
```

This runs `node --test tests/`; tested with Node 26. It includes an exact regression against LoopLab 1.0 (`tests/baseline/`): the built-in examples must reproduce v1's numbers.

## Repository layout

| Path | Contents |
|---|---|
| `src/core`, `src/physics`, `src/control`, `src/instruments`, `src/safety` | simulation engine, re-exported by `src/engine.js`; no DOM |
| `src/scenarios` | examples, lessons, assignments, permissions and the scenario run |
| `src/exams`, `src/assessment`, `src/economics` | exam packages, exam clock, deterministic replay, grading, reports, operating cost |
| `src/storage`, `src/app` | file format, settings, commands, layouts |
| `src/ui` | the application (ribbon, canvas, panels) |
| `tests/` | automated tests |
| `docs/` | engineering model, status reports, design logs |
| `v1-reference/` | untouched LoopLab 1.0 source, used by the regression tests |
| `packaging/` | Windows desktop launcher |

## Documentation

- [docs/ENGINEERING_MODEL.md](docs/ENGINEERING_MODEL.md): what is simulated, assumptions, valid conclusions
- [docs/WORKSPACE_PLAN.md](docs/WORKSPACE_PLAN.md): how scenarios, permissions and marking work
- [docs/VALIDATION.md](docs/VALIDATION.md): P&ID tags and symbols, DCS behaviour and control maths checked against ISA conventions and exact answers (generated: `node scripts/validation-report.mjs`)
- [docs/STUDENT_TEST.md](docs/STUDENT_TEST.md): a before-and-after P&ID and DCS reading test to run with students
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
- [CHANGELOG.md](CHANGELOG.md)
- In the app: Help (F1)

## Fonts

IBM Plex Sans and IBM Plex Mono are bundled under the SIL Open Font License 1.1.
