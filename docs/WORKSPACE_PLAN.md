# Sandbox-centred workspace: plan and decisions

© 2026 Nour Mustafa. All rights reserved.

## What the audit found

| Area | State before this work |
|---|---|
| Workspace | Troubleshooting and exams already opened in the same shell, but with two separate runtimes (`assessment/task.js`, `exams/runner.js`) and two diagnosis forms. |
| Permissions | None. Protection came only from "Build mode is not available", so nothing could be added either. |
| Fault secrecy | The Project panel, the Simulation panel and the contextual ribbon tab showed the hidden fault during a scenario. |
| Replay | "Clean", "Replace disk", "Repair vessel" and switching off a wired vessel heater changed the plant without being logged, so the instructor's replay could differ from the student's run. |
| Timer | Process time only. Pausing stopped it; leaving and joining again gave a fresh attempt. |
| Grading | Finishing before the first fault gave full diagnosis marks. Time in MAN during a fault counted against the student. |
| Economics, report | Did not exist. |

## Design

One object, the **run** (`src/scenarios/run.js`), is used by troubleshooting and exams, live and in replay. It owns the
policy, the action log, the field crew, the statistics and the meter. A sandbox sheet has no run and so no restrictions.

| Module | Role |
|---|---|
| `scenarios/policy.js` | What may be operated, added, connected, removed. Pure data + functions returning "" or the reason. |
| `scenarios/maintenance.js` | Field checks and repairs, by equipment type. |
| `scenarios/run.js` | Commit (diff, check, revert, log), apply (replay), per-step bookkeeping. |
| `economics/meter.js` | Consumption from simulated flows and duties; cost; economic score. |
| `assessment/score.js`, `assessment/report.js` | Category scores and the report data. |
| `exams/session.js` | Real-time clock and attempt record. |
| `ui/access.js` | The UI's only way to ask the policy. |

Permissions are enforced three times: the control is disabled with a reason; the function that changes the sheet refuses;
and before every simulation step the sheet is compared with the last accepted state and anything not allowed is put back.
The third check does not depend on which button, shortcut or script made the change. Replay applies the same rules to the
log, so a result file edited by hand gains nothing.

## Decisions that were challenged

- **Undo in a scenario.** Undo restores all parameters, which would also take back set points and valve moves. A plant has no
  undo, so it is off in scenarios; equipment the student added can be removed instead.
- **Repair as a menu of faults** would be the old form in another place. Instead the student sends the one field crew to a
  unit, either to check it (an observation, never the name of a fault) or to do a job. Jobs take time.
- **Unnecessary repairs** cost a little (capped), otherwise repairing everything is the best strategy. Checks, trends,
  mode changes and moves cost nothing in themselves.
- **Cost per exam** rewards shutting the plant down. Cost per m³ of on-spec product does not. It is also multiplied by
  quality and by production, and is zero below a quality gate or after a loss of containment.
- **Reference cost.** If the instructor gives none, LoopLab simulates the same exam with its disturbances but without
  faults or operator, and uses that. It is a baseline, not an optimum, and is labelled so.
- **Real time against process time.** Both exist. Events follow process time, the deadline follows real time.
  Process time that was never run counts as not achieved, so neither pausing to the deadline nor finishing early pays.
- **Compatibility.** New exams are format 2. Format 1 exams keep their codes, their clock and their original marking.

## Order of work

1 policy, run, crew · 2 troubleshooting · 3 exams and timer · 4 economics · 5 report · 6 home screen · 7 browser checks, docs.
Not included: packaging.

## Status

All seven steps are implemented (2026-12-10).
