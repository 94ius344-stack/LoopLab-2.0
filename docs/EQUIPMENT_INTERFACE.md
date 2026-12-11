# Equipment interface

© 2026 Nour Mustafa. All rights reserved.

Part of the foundation phase in `docs/STRATEGIC_ARCHITECTURE_ROADMAP.txt` (section 5.4). Goal: everything about one
equipment type lives in one module, so a new type is one new file, and the engine and the interface loop over modules
instead of testing `u.type` in many places.

## Rules

1. **No change in behaviour.** A module holds the same code that was in the engine, in the same order. The
   LoopLab 1.0 baseline printouts, all tests and the accuracy study must give identical numbers after every move.
2. **One type at a time, one commit each.** A type is moved when its engine paths are moved; interface paths follow
   in later stages.
3. **No DOM in a module.** Modules are engine code. Symbols stay in `src/ui/symbols.js`.
4. **Every hook is optional.** The engine falls back to the old code for types without a module or without a hook.
5. **No import cycles.** A module imports helpers (`physics/*`, `core/constants.js`, `core/faults.js`), never the
   registry or the engine.

## Registry

`src/equipment/registry.js` maps a type to its module: `equip(type)` returns the module or `null`.

## Hooks

| Hook | Called from | What it does |
|---|---|---|
| `reset(u, s)` | `core/model.js` initState with `force` | Clears state at the start of a run, after a repair or reset. |
| `init(u, s, force)` | `core/model.js` initState | Creates missing state (holdups). |
| `actuate(u, c)` | `core/simulation.js` actuate | Reads signals, faults and utilities; sets position, speed or duty. `c` = `{ cmp, fs, dt, dyn, noAir, noPower, noCw, sig(u, port), auto(u) }`. |
| `restrict(e, g)` | `physics/flow-solver.js` conductances | Inline element: its flow coefficient G (L/s at 1 bar); 0 or less closes the line. |
| `drop(e, F, g)` | `physics/streams.js` | Inline element: pressure drop at flow F, bar. |
| `through(e, g, pr, pass, dt, pm, sp)` | `physics/streams.js` propagate, after `drop` | Inline element with a holdup of its own (tubular reactor): changes `pr`, the liquid passing through, to what leaves it; on pass 2 it moves its own state on by `dt`. |
| `pOut(u, g)` | `physics/flow-solver.js` PA | Node: pressure at the start of a segment leaving it, bar(a). |
| `pIn(u, g)` | `physics/flow-solver.js` PB | Node: pressure at the end of a segment entering it, bar(a). |
| `avail(u, port)` | `physics/flow-solver.js` balanceFlows | Node with a separate holdup behind each outlet (column): litres that outlet can give in this step. |
| `outlet(u, port, pm)` | `physics/streams.js` propagate | Node with more than one holdup: `{T, c, x, cp, cq}` of what leaves through that outlet. |
| `read(u, k, at, pm)` | `core/points.js`, `instruments/transmitters.js` | A value measured at a point `at` of the unit (column: drum, top, ctl, bot). |
| `integrate(u, io, dt, pm, sp)` | `physics/vessels.js` | Node with holdup: advances its own state for one step (`io` its segments, `pm` the pH model, `sp` the substances on the sheet). Uses the shared mixing in `physics/holdup.js`. |
| `guard(u, s, bad, conc)` | `physics/vessels.js` guards | Repairs non-finite values and reports them with `bad(u, what)`; `conc(u, q)` repairs concentrations. |

## Stages

| Stage | Paths moved | Status |
|---|---|---|
| A | Engine step: reset, init, actuate, flow, pressure, holdup, guards | Valve and tank: done (2026-12-11). Others: one by one. |
| B | Observation: measurable points (`core/points.js`), live label (`ui/canvas.js`), faults list | Next |
| C | Definition: ports, parameters, limits (`LIM` in `storage/import-export.js`), operating fields (`OPERATING`) | After B |
| D | Interface: inspector rows, build checks, maintenance | Last |

After stage C, `TYPES` in `core/types.js` is generated from the modules, and `sanitize()` reads each module's
parameter list and limits. Until then `TYPES` stays the source of the definition.

## How a move is checked

- The full test suite, including the LoopLab 1.0 baseline printouts, passes without changing any expected value.
- The 45 accuracy-study values and the complete state of every example after 600 s are compared with the version
  before the move. They must be identical to the last digit, not just close.
- `tests/equipment.test.js` checks the registry, that modules export only the hooks above, and that they do not import
  the registry or the engine.

## Shared holdup mixing

Tanks and gas drums share one mixing step (`physics/holdup.js`): inflow and outflow, temperature by heat capacity,
the pH variable, the tracer, concentrations and neutralisation. The tank module then adds what only a tank has
(heater, boiling, level, overflow, leak). This is the first of the four copies of the mixing code named in the
roadmap (section 3.2); the pipe, the junction and the reactor follow when the stream state is introduced.
