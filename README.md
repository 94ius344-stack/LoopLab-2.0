# LoopLab 2.0

**Process control training and simulation.** Build a flowsheet, wire instruments and controllers, run it, break it, and see how control loops behave.

© 2026 Nour Mustafa. All rights reserved.

LoopLab is a teaching simulator. It is not a design tool; see [docs/ENGINEERING_MODEL.md](docs/ENGINEERING_MODEL.md) for what it models and which conclusions it supports.

## What it does

- **Diagrams.** Draw a process with equipment, pipes, text and areas, without entering any data. **Make live** turns the same drawing into a simulation.
- **Sandbox.** Build a flowsheet freely from these parts:
  - feeds, tanks, gas drums, valves, pumps, heaters, exchangers, coolers, relief devices
  - PID, ratio, split-range, selector, lead–lag and summing blocks
  - transmitters, logic, interlocks, trips and ESD

  Hold **Ctrl** to show ports, drag port to port to connect, and release on empty canvas to end a pipe in a product.
- **Run and analyse:**
  - run at 1×, 5× or 20×
  - inject disturbances, faults and loss of power, instrument air or cooling water
  - build events that wait for a time, a process condition or another event
  - check the material balance and the contents of each vessel
  - watch trends and alarms
  - rewind, and take snapshots
  - compare control performance (IAE, ISE, overshoot, settling time, valve travel) against a reference run
- **Learn:** six guided lessons and ten troubleshooting scenarios. Troubleshooting happens in the plant: inspect, trend, add an instrument, send the field crew, repair, recover.
- **Assignments and exams:** an instructor starts from a project, an example or an empty plant and states the problem: events, what the plant must achieve, what may be changed, limits and budget. The solution is open. Students get a file plus a code and return a result file. The instructor's copy replays their actions step by step and reports which objectives were achieved, with the evidence. Marks and a time limit are optional.

The sandbox, troubleshooting and exams share one workspace. A scenario only adds rules about what may be changed; the sandbox has none.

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
| `src/scenarios` | examples, lessons, troubleshooting scenarios, permissions and the scenario run |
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
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
- [CHANGELOG.md](CHANGELOG.md)
- In the app: Help (F1)

## Fonts

IBM Plex Sans and IBM Plex Mono are bundled under the SIL Open Font License 1.1.
