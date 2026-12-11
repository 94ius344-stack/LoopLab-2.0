# Known limitations and unfinished features

Updated at the end of every phase.

## Engineering model
Full reference: `docs/ENGINEERING_MODEL.md` (what is simulated, assumptions, valid conclusions).
- No reverse flow: every pipe behaves like a check valve.
- Fixed-flow feeds use a nominal 40 bar source pressure with a flow cap.
- Gas drums are a linear capacitance, not a gas law. Gas valves (square-root model) use √(ΔP·P̄) with a simple choked limit, not full compressible-flow equations.
- Ratio/sum/difference blocks work in % of span.
- No water hammer, cavitation or flashing. Pressure and flow settle within each 0.1 s step. With the dynamic model a pipe is a mixed volume (10 L), not a pure delay.
- Pipes have no size. A pressure source piped straight to a vessel gives an unrealistically large flow. Deleting a pump or valve in a line joins the pipe, which can cause exactly this.
- A stopped pump blocks its line; there is no flow through it.
- Heaters do not boil their contents; they stop at 400 °C (furnace 600 °C). Only tanks boil.
- Loss of electrical power does not stop the heater built into a tank.
- Valve law is a per-project option. Built-in examples, lessons and old exams keep the v1 linear law (F = G·ΔP) so their behaviour and the v1 regression are unchanged; new projects use the square-root law.
- pH is a per-project option. New projects use the strong acid / strong base model. Built-in examples keep the teaching curve they were tuned for; it is gentler than a real titration and unsuitable for dosing calculations. The "strong acid / strong base" model is exact for strong electrolytes but has no buffering, so weak acids and bases need more reagent in reality than it predicts.
- Heat capacity is carried through vessels, junctions and exchangers (2.0). Density is 1 kg/L everywhere; no heat losses. Heat of neutralisation is included for the strong acids and NaOH (2.0.0-beta.12); heat of dilution is not.

## Platform
- Alarms: equipment alarms have fixed priorities, and the alarm history is not saved with the project (save it as CSV). The alarm system follows common practice; no conformity with a standard is claimed.
- A positive displacement pump against a closed valve rises to the 45 bar(a) limit of the model, and a fixed-flow feed to its nominal 40 bar(a). Use a relief valve or a pressure source if the pressure there matters.
- Made for desktop windows. Below 1000 px wide the alarm list is hidden and the inspector replaces the tag list while something is selected.
- Process time is paced by a wall-clock timer, so it keeps the chosen speed while the window is hidden. If a very large sheet cannot keep up at 20×, at most 30 s of backlog is kept and the status bar shows "behind".
- Tested in a Chromium-based browser only. The desktop .exe will embed Chromium, so other browsers are not a target.
- ES modules and the worker need the page to be served over http; opening `index.html` straight from disk won't work. The desktop launcher (LoopLab.exe) provides the local server.
- Desktop app: needs Microsoft Edge (built into Windows 11). LoopLab opens in an Edge app window, not a fully separate app. If Edge keeps running in the background after the window closes, the launcher keeps running with it (no visible effect).
- The desktop program holds the app in an encrypted archive tied to the copyright notice, and refuses to start when either was changed. This stops casual editing only. The page is readable in the browser while LoopLab runs, and a determined programmer can take the program apart.
- The program has no code-signing certificate, so Windows SmartScreen may warn on first start.
- Only the Latin and Latin Extended font subsets are bundled; other scripts (Greek, Cyrillic) fall back to Segoe UI.
- Tested in the in-app desktop browser and at phone-size emulation, not on a real phone.

## Exams
- Exams travel as files (exam file to the student, result file back). There is no online exam server or shared code lookup.
- Exam files are scrambled so faults are not readable in a text editor, but this is not encryption: someone with the source code can read them.
- Marking re-runs the student's recorded actions on the instructor's computer, so a score edited in the result file is ignored. A student who edits the action log changes their own run, not their mark of another run.
- Assignments (format 3):
  - A run cannot be restarted: one attempt per code and computer, as in an exam.
  - Objectives read the true process value, not the transmitter. The student may see only the transmitter, if the instructor chose that.
  - A requirement on a unit that the student must build needs the exact tag. A unit that was removed gives no evidence, and the objective is then not met.
  - The test run shows whether objectives are met without a student. It does not prove that a solution exists.
  - Equipment prices are the instructor's, per item and not by size.
- Drafts from an AI assistant: LoopLab writes the request and checks the reply, but it contacts no service. It can check that a draft is valid, not that it is a good problem.
- No identity checks: the student types their name. No start dates or proctoring.
- Graded results and exams are kept on the instructor's computer only (browser storage). Deleting app data deletes them.
- The exam clock runs in real time from Start and survives pausing, reloading and closing. It and the one-attempt-per-code rule are stored on the student's computer, so clearing the app's data, using another browser or computer, or editing the stored record gets around them. Setting the computer clock back gains no time and is noted in the result. Start and end times in a result file are the student computer's own.
- Every reopening is recorded in the result and shown to the instructor.
- Exams made before this version (format 1) keep their process-time clock, full operating freedom and original marking.
- Operating cost covers simulated consumption only and field repair jobs, at prices the instructor sets. No capital or operating labour cost. The automatic comparison is the same plant without faults and without an operator, not an optimum.
- "Helpful" and "harmful" actions in the report come from comparing the time outside limits before and after the action. Two actions close together cannot be separated.

## Lessons and assignments

- A design is judged only against the stated objectives and the events of its assignment. A design that passes is not proven safe or good for a real plant, and the test cannot see whether it is elegant, economical or understood.
- The undisturbed time before the test ends when the controllers move by less than 0.5 % in 10 min, or after 90 min of process time. A loop slower than that is tested before it is fully settled.
- A controller in AUTO or CAS starts every test from the output given with the plant (50 % for added ones). The bias of a controller without integral action can therefore not be set by switching from MAN; use a sum/bias block.
- Equipment problems (14 to 20) use simple models. A stopped pump blocks its line, so check valves are not needed. Low flow does not heat or damage a pump, dirt is not carried by the water, and furnace tubes do not coke or burst: the test checks flows, pressures and temperatures instead. In the strainer assignment the test sees an open pipe around FL-640, but not a bypass that opens only later.
- The permission to redraw the pipes of given equipment has no switch in the assignment editor. A copy of a built-in equipment problem keeps it; elsewhere, allow changes to the units themselves.
- “Just missed” is a fixed 10 % band around what was asked, not an engineering tolerance.
- Nothing shows who made a design, and the student's explanation is read by the instructor only.
- The solutions and events of the built-in assignments are in the program; someone with developer tools can read them.
- Progress and designs are kept in this browser only (localStorage).
- The field crew remains only in exam files made before 2.0.0-beta.2.
- The workspace is made for a computer screen; on a phone the task panel is readable but building is not practical.

## Not implemented

- Units are SI only (bar, °C, L/s). The setting exists but has a single value; other unit systems are not implemented.
- Comparing several runs side by side. One reference run can be kept and shown behind the trends.

## Material streams
- A source carries temperature, pH, heat capacity, one generic composition tracer and, optionally, concentrations of the 17 substances LoopLab knows. Density (1 kg/L for every fluid), viscosity, phase change, heat of dilution, solubility and buffering are not modelled.
- Reactions take place only in the stirred reactor, and only the three reactions in the list or one reaction entered by the user. The exception is acid and base: HCl and H₂SO₄ neutralise NaOH wherever they meet. See docs/CHEMISTRY_MODEL.md.
- Neutralisation uses −55.8 kJ per mol water from formation enthalpies. Measured values for dilute solutions are about −57 kJ/mol; the difference is heat of dilution, which is not modelled.
- Sulfuric acid is counted as fully dissociated. Its second step is not complete in reality, so the pH of dilute sulfuric acid is slightly low.
- Solubility is known only for sodium chloride, at 25 °C. Above it LoopLab gives a note; nothing precipitates.
- In a tank, the amounts of dissolved substances are kept exactly. Temperature, the generic tracer and concentrations for display use a first-order step with the volume floored at 20 L, so a nearly empty tank follows its inflow quickly.
- An own reaction is checked for balance, ranges and calculation speed only. Its rate constants and heat are the user's responsibility.
- The thiosulfate data cover 20 to 60 °C. Runaway temperatures above 60 °C are an extrapolation; the oxygen that hydrogen peroxide forms there is not modelled.
- The reactor model is checked against its own equations and against independent calculations (closed balances, analytic steady state, a published adiabatic end temperature). It is not validated against plant measurements.
- Reactor mixing time, the unmixed share of the feed and the film share of the jacket resistance are assumptions, not measured values.
- Weak acids and bases (acetic acid, ammonia, soda ash and the other library fluids without a composition) behave like strong ones: only their pH value counts, and they do not neutralise by composition. pH values are representative for the simplified model, not measured values of the product.
- Gases use the same stream model. Their heat balances take 1 kg per litre, so heater and cooler duties are not realistic. LoopLab warns when a gas goes to a tank or pump.
- Steam is not offered as a fluid because latent heat is not modelled. Steam feeds in older projects still work as a hot liquid; use the steam heater for steam heating.
- The fluid names shown for a product come from the piping, not from a component balance.
- A pump fed from a mixer can draw more than the mixer receives: the mixer pressure stops at 0.01 bar(a) and the flows then no longer balance. Size the line so the pump is not starved.
- The example "Neutralisation with a dosing pump" keeps the tag "NaOH 10 %", because exams made from it refer to that tag. The percentage is not simulated.
- Hazard notes are reference text only. No ORP or conductivity measurement.

## Wiring
- Manual linking: the selected unit and control blocks with open ends show their ports; Ctrl shows all ports. Touch screens have no Ctrl: select a unit there, or turn on Always show ports.
- What went wrong (result of a design test): it reports states recorded once a second and their order in time. That is not proof of cause. It looks only at controllers that measure the missed value, at the loops below them and at controllers on the same selector; if no controller measures the value, at all controllers that are not locked. Trip settings, calculation blocks and sizing are not judged. The direction of a controller is found by moving its output by 10 % on a copy of the plant for at most 5 min; if nothing clear happens, nothing is said about it.
- Trade-off figures: the standard test has no measurement noise unless the transmitters have it. The movement on a noisy signal comes from a separate 1 min run with white noise of at least 0.1 % of the range on every transmitter. Damping set on a transmitter reduces it. It compares designs with each other; it does not predict valve wear.

## Start screen
- A project file on disk is not read until it is opened, so its thumbnail is the drawing from when LoopLab last opened or saved it (16 kept). Other files show a placeholder.
