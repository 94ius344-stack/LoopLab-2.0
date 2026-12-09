# Known limitations and unfinished features

Updated at the end of every phase.

## Engineering model
Full reference: `docs/ENGINEERING_MODEL.md` (what is simulated, assumptions, valid conclusions).
- No reverse flow: every pipe behaves like a check valve.
- Fixed-flow feeds use a nominal 40 bar source pressure with a flow cap.
- Gas drums are a linear capacitance, not a gas law. Gas valves (square-root model) use √(ΔP·P̄) with a simple choked limit, not full compressible-flow equations.
- Ratio/sum/difference blocks work in % of span.
- No transport dead time in pipes, no water hammer, no cavitation or flashing.
- Valve law is a per-project option. Built-in examples, lessons, troubleshooting and exams keep the v1 linear law (F = G·ΔP) so their behaviour and the v1 regression are unchanged; new projects use the square-root law.
- pH is a per-project option. The default teaching curve is gentler than a real titration; the "strong acid / strong base" model is exact for strong electrolytes but has no buffering, so weak acids and bases need more reagent in reality than it predicts.
- Heat capacity is carried through vessels, junctions and exchangers (2.0). Density is 1 kg/L everywhere; no heat losses; no heat of neutralisation.

## Platform
- Desktop only. Below 1000 px wide the alarm list is hidden and the inspector replaces the tag list while something is selected.
- Process time is paced by a wall-clock timer, so it keeps the chosen speed while the window is hidden. If a very large sheet cannot keep up at 20×, at most 30 s of backlog is kept and the status bar shows "behind".
- Tested in a Chromium-based browser only. The desktop .exe will embed Chromium, so other browsers are not a target.
- ES modules and the worker need the page to be served over http; opening `index.html` straight from disk won't work. The desktop launcher (LoopLab.exe) provides the local server.
- Desktop app: needs Microsoft Edge (built into Windows 11). LoopLab opens in an Edge app window, not a fully separate app. If Edge keeps running in the background after the window closes, the launcher keeps running with it (no visible effect).
- Only the Latin and Latin Extended font subsets are bundled; other scripts (Greek, Cyrillic) fall back to Segoe UI.
- Tested in the in-app desktop browser and at phone-size emulation, not on a real phone.

## Exams
- Exams travel as files (exam file to the student, result file back). There is no online exam server or shared code lookup.
- Exam files are scrambled so faults are not readable in a text editor, but this is not encryption: someone with the source code can read them.
- Marking re-runs the student's recorded actions on the instructor's computer, so a score edited in the result file is ignored. A student who edits the action log changes their own run, not their mark of another run.
- No identity checks: the student types their name. No time-of-day limits or proctoring.
- Event times are fixed or simple conditions (one measurement above/below a value).
- Graded results and exams are kept on the instructor's computer only (browser storage). Deleting app data deletes them.
- If LoopLab closes during an exam, the next start offers to resume it exactly (rebuilt by replaying the action log). This is a convenience, not a security measure: a student can still abandon an attempt and start again from the exam file. Each resume is recorded in the result and shown to the instructor.

## Learn and Troubleshoot
- Scenario faults are defined in client code; a student can read them with developer tools.
- Repairs are instant once the 60 s crew delay ends; there is no work-permit or isolation step.
- Diagnosis accepts one fault per scenario; no multiple-fault scenarios yet.
- Progress is kept in this browser only (localStorage).

## Not implemented

- Units are SI only (bar, °C, L/s). The setting exists but has a single value; other unit systems are not implemented.
- Grid dots setting changes the display only; parts still snap to the 10 px grid.

## Chemicals (2026-12-09)
- Chemical feeds set pH, cp and temperature only. Density, viscosity, dilution, buffering and reactions are not modelled.
- Chemical pH values are representative for the simplified pH model (0–14), not measured values of the concentrated product.
- Hazard notes are reference text only. No ORP or conductivity measurement.
- Manual linking: ports appear while Ctrl is held; touch screens have no Ctrl, so on small touch screens ports show on the selected unit.
