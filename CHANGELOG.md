# Changelog

## [Unreleased] — 2.0 in progress

### Test release 2.0.0-beta.16 (2026-12-12)

The user manuals still describe 2.0.0-beta.14.


- The installer is stopped: a normal build makes the folder and the zip only. packaging/Setup.cs stays; build.ps1 -Setup still builds it.
- Equipment panel: new group "Reactors & columns" with the reactor, the tubular reactor and the distillation column, the units whose outlet is a different material from the feed. It sits after Vessels; Vessels keeps the tanks and drums.
- Standby pumps: when the duty pump starts again, the standby pump goes back to standby. Before, a latched start (CDU-101 PSL-101, or a user's latched interlock or Latch block) kept both pumps running until "Reset trips". A trip block has a new Reset input (rising edge only). Pumps have a new "Standby for" field; a standby pump wired to a start signal and in parallel with a pump that has none is found on its own. Stopping a pump re-arms the interlocks that start it; safety trips are never reset this way. CDU-101: UZ-103 resets PSL-101 after P-101A has run for 10 s. Checked on 356 scripted cases and in tests/standby.test.js.
- Valves: a closed valve has a solid body and the label CLOSED (a check valve when nothing flows through it).
- Furnace safety is real in the boiling-and-coking model:
  - Firing with no feed heats the oil held in the coil, which cokes and ruptures a tube in about a minute, in the instant model too (before, the instant model kept the coil at the inlet temperature).
  - Coke forms in the hot film at the tube wall. The film is hotter at low flow, so low flow cokes a coil whose average is still below 400 °C.
  - New fault "Flame touching the tubes": a hot spot that cokes the coil. Crew job "Adjust the burner".
  - Fuel without a flame collects in the firebox; air purges it in about 30 s. A relight with more than 3 s of full-firing fuel in the firebox explodes it (alarm FIREBOX EXPLOSION, the furnace is wrecked until "Decoke and repair the coil"). Alarm FIREBOX NOT PURGED in between.
  - CDU-101 now uses this model, so its safeguards protect something; new experiment "Flame touches the tubes". The numbers are teaching approximations, not a furnace design.
- Equipment panel: every item has a one-line description, shown under the list when the pointer rests on an item, used by the search, and listed in Help.
- Canvas: a Reset view button under Fit (Ctrl+1): 100 %, centred on the drawing. Also on the Home tab and the canvas menu.

### Test release 2.0.0-beta.15 (2026-12-11)

Reports for each part: docs/REPORT_01_RESEARCH.txt to docs/REPORT_08_FINAL.txt.

Chemistry (docs/CHEMISTRY_MODEL.md)

- New pH model "Equilibrium (weak acids and buffers)", the default for new projects: a charge balance over eight acid systems (hydrogen sulfate, phosphoric, oxalic, citric, acetic, carbonic, boric acid, ammonium) with pK and heats from Goldberg et al. (2002), Kw(T) from IAPWS, van 't Hoff temperature dependence. Neutralisation heats follow from the same data.
- 28 new substances (19 to 47), identities checked on PubChem. Methanol for the column.
- Instant reactions 2 to 21; rate reactions 3 to 6: ethylene oxide hydration (to EG, DEG, TEG), acetic anhydride hydrolysis, propylene oxide hydration. Water can take part in a rate law.
- Properties show the share of each acid form in a vessel. Older projects, lessons and exams keep their pH model and results.
- tests/equilibrium.test.js.

Distillation column (docs/COLUMN_MODEL.md)

- New unit with trays, reboiler, condenser and reflux drum in one symbol: every tray a stage with its own holdup, energy balance and modified Raoult equilibrium (UNIFAC, Antoine). Hydraulics with Francis weir, flooding and back-up warnings.
- Transmitters on the drum, top tray, control tray or sump. New example "Ethanol-water distillation column".

Vessels (docs/VESSEL_SHAPES.md)

- Horizontal, spherical and cone-bottom tanks with exact level-volume geometry; closed tanks with a gas blanket (pressure seen by transmitters and outlet, boiling point at blanket pressure). Upright open tanks are unchanged.
- tests/vessels.test.js.

Equipment (docs/EQUIPMENT_MODELS_BETA15.md)

- Tubular reactor (plug flow, cells in series, counter-current cooling jacket, hot spot): any LoopLab reaction. New example "Tubular reactor with a hot spot".
- Cooling tower: basin, fan, evaporation, drift and blowdown concentration; Merkel fill with psychrometrics.
- Signal blocks: dead time, rate limiter, signal generator (sine, square, triangle, step, PRBS), on/off controller with dead band.
- tests/pfr.test.js, tests/ctower.test.js, tests/signal-blocks.test.js.

Desktop program and installer

- LoopLab.exe shows a loading screen at once: the wordmark with a dot running round the "oo", and the copyright notice. It fades out when the app has drawn its first frame.
- New installer LoopLab-Setup-<version>.exe: installs for the current Windows user without administrator rights, Start menu and optional desktop shortcut, entry in Settings > Apps, uninstaller that keeps saved work. The zip is still built.

Not updated in this release: the user manuals still describe 2.0.0-beta.14.

### Test release 2.0.0-beta.14 (2026-12-11)

- User manuals in English and Arabic (docs/manual, PDF with screenshots, marked DEMO). The Arabic one is written in Arabic, not translated. Both are in the zip next to LoopLab.exe.
- Settings › Engineering › Units: the row "Set of units" squeezed its description to one word per line; the choices now sit under the description.
- The fluid notes said phase change is not modelled; they now say water boils in heaters and furnaces (Model options, on in new projects) and other fluids do not boil or freeze.

### Test release 2.0.0-beta.13 (2026-12-11)

### Display units

- Settings › Engineering › Units: choose the units the app shows and takes. Sets: Iraq / metric (bar, L/s, °C, the default), Metric plant (bar, m³/h, °C), Refinery (kg/cm², m³/h, °C, MW), SI with kPa, Oil field (psi, bbl/d, °F, BTU/h, bbl). Each quantity can also be set on its own: pressure (bar, kPa, MPa, kg/cm², psi, atm), flow (L/s, L/min, m³/h, m³/d, bbl/d, US gpm), temperature (°C, °F, K), heat duty (kW, MW, kcal/h, BTU/h), volume (L, m³, bbl, US gal).
- Converted: sheet labels, Properties (values and number fields, set points, ranges, alarm and trip limits, steppers), the tag list, the stream dialog, Alarm settings, trends and their axis, the CSV export, Disturbance.
- Display only (ui/units.js): the model still works in bar, L/s, °C, kW and L, and saved projects store those units, so a project opens the same with any setting. Every result is identical.
- Not converted, as Settings says: the event builder, the field crew's reports, lessons, assignment texts and the accuracy study stay in bar, L/s and °C.
- tests/units.test.js.

### Liquid colour and surface in vessels

- The liquid in a tank or reactor has the real colour of the fluid: crude near black, light oil amber, 40 % ferric chloride red-brown, lime slurry milky white, 12 % hypochlorite pale yellow-green, wastewater turbid. Colourless liquids (water, the 10 % acids and bases, salt solutions, solvents) look like water. Before, every liquid was the same blue.
- What flows in mixes into the colour by volume, weighted by how strongly each fluid colours (ui/fluid-look.js): a third of crude makes a tank of water dark.
- The surface moves with the inflow, the stirrer and boiling (bubbles) while the plant runs, and lies flat when it stops. Display only: the model does not read it, so every result is unchanged.

### Boiling and coking (new projects)

- Water in a heater or furnace boils at the boiling point of the line pressure and leaves as steam (BOILING). Before, water left as liquid at up to 400 °C. Steam condenses again where it is cooled or meets a colder tank.
- A furnace or heater coil with oil above 400 °C cokes (COKING): less heat reaches the oil, the coil chokes, the tube wall runs hotter. A tube wall above 700 °C ruptures (TUBE RUPTURED); a heater element above 650 °C burns out. It stays failed until the crew decokes or replaces it. Before, the coil stopped at 600 °C and only OVERHEATED was shown, so a missing safeguard had no consequence.
- New projects use it; Simulation › Model options › Heaters and furnaces switches it for any project. Examples, lessons, exams and saved projects keep their model, so every earlier result is identical (all tests, the 45 accuracy-study values and every example after 600 s).
- docs/ENGINEERING_MODEL.md §4 "Boiling and coking"; tests/boiling.test.js.

### Foundation phase (in progress, no change in behaviour)

- Equipment modules (docs/EQUIPMENT_INTERFACE.md): everything the engine does for one equipment type moves into one module in src/equipment/. The valve and the tank are moved. Every result is identical: the LoopLab 1.0 baseline, all tests, the 45 accuracy-study values and the state of every example after 600 s.
- Tanks and gas drums share one mixing step (physics/holdup.js) instead of one copy each.
- Accuracy study (docs/ACCURACY_STUDY.pdf, scripts/accuracy-report.mjs) and the strategic review (docs/STRATEGIC_ARCHITECTURE_ROADMAP.txt).
- package.json: the copyright line had a broken dash.

### Test release 2.0.0-beta.12 (2026-12-11)

- Symbol size (Properties › Symbol size, or Larger / Smaller symbol in the right-click menu): 50 to 200 % per symbol. The symbol, its ports and its pipes scale; the model does not read it, so the plant behaves the same. Text, areas and arrows keep their own size settings. Saved with the project (`sc`).

- New logo (brand/): the word drawn from circles and lines, the two o's as instrument bubbles joined by a signal line. It replaces the old ring in the title bar, the start screen and About (ui/logo.js, colour --brand). Letters in the text colour, the second o and the signal line in the app blue. The app icon and favicon are now the two o's on a dark tile (packaging/make-icon.ps1).

- Acid and base neutralise wherever they meet: in a mixer, a tee, a tank or the reactor. HCl + NaOH and H₂SO₄ + 2 NaOH, as data with their source. The heat (−55.8 kJ per mol water, from CODATA formation enthalpies) warms the liquid.
- New library fluids: Dilute hydrochloric acid (0.1 mol/L) and Dilute sulfuric acid (0.05 mol/L). The pH of a stream that carries acid or base follows from its composition and is no longer typed in.
- Solubility: a stream or tank above the solubility of salt (35.96 g per 100 g water at 25 °C) gets a note. Only salt has a solubility value.
- Own reaction for a reactor (Properties › More › Own reaction…, Advanced). LoopLab checks the atoms, the amounts, the orders, the ranges, a source and that the reaction is not too fast to calculate. A reaction that passes is still marked as not checked by LoopLab.
- Values that become invalid (not a number, or a negative amount) now stop the run with a message that names the equipment and the time, instead of being reset silently.
- A mixer or tee in Run mode shows flow, temperature, pH, concentrations and the neutralisation heat. Before, its Properties were empty.
- Verification: docs/VALIDATION.md, generated from 17 cases that also run in npm test (P&ID tags, DCS behaviour, control maths). Interlock tag prefix is now I (IS read as current switch). Lesson 20, Reading a P&ID: loops and safeguards, on CDU-101 (Lab experiment 11). docs/STUDENT_TEST.md. Built-in temperature control is a separate exam permission (off by default) and is not offered in lessons.
- Built-in temperature control for the heater, cooler and heated tank as well (core/autoctl.js). A controller wired to the duty, or to a furnace's fuel valve, locks it to Duty and shows its tag. POWER % for heaters and coolers.
- Furnace outlet temperature control: Control = Outlet temperature and a set point in Properties; the furnace sets its own power (feedforward on the heat the flow needs, plus an integral correction within 10 °C of the set point). With Fuel on it limits the fuel the burner takes. POWER % shown in Properties. Default stays Duty, so existing plants are unchanged.
- Furnace Fuel switch (Properties): off by default, the furnace fires from its duty as before; on, the fuel inlet (under the burner) and the flame signal appear and the furnace cannot fire without fuel. New Fuel group in the Equipment panel: Fuel gas and Fuel oil sources.
- Furnace fuel inlet: a fuel line can end at the burner, and the fuel that arrives sets the firing (duty = max × fuel ÷ fuel at full firing). New flame signal output (fl) for burner logic, alarms FUEL WITHOUT FLAME and FLAME OUT, and a furnace trip closes its burner valve. Furnaces without a fuel line behave as before. CDU-101 now has a fuel gas line with XV-102 and FV-102: TIC-102 drives FV-102, and FSLL-101 or a lost flame (UZ-101 NOT, UZ-102 OR) closes XV-102. Only the furnace burns fuel; heaters are electric or steam.
- Lab: the course as twelve experiments, on the start screen (Lab tab, opened first) and as a page (Home › Lab). Each experiment has an aim and its parts in order: lessons, assignments, and for experiment 11 the CDU-101 example. Status is done, k of n, or not started, from the progress the lessons and assignments already keep. Every lesson and assignment is in exactly one experiment (tests/lab.test.js).
- Examples stay as built: Save on an edited example keeps it as a new library project named “(my version)”, with its failure buttons, and the example itself is not changed. Versions kept by older releases still open and can be restored.
- Equipment colours on the sheet: running pumps and open valves are green, a standby pump is amber and dashed, a tripped unit is red, an acting interlock is amber, a firing furnace shows orange flames, and lines without flow are dimmed. Liquids have a lighter surface. Reworked figures: pumps with a base, Y-strainer, furnace with coil and flames, tank roof seam and nozzles, exchanger channel heads, drum seams.
- New example CDU-101 Crude charge to furnace (Safety · HAZOP), rebuilt from the HAZOP no-flow simulator: feed tank, strainer, duty and standby pump with check valves, FIC-101, fired heater with TIC-102. Safeguards: PSL-101 starts P-101B, low-flow alarm, latched FSLL-101 fuel trip. It runs the dynamic model: after a P-101A trip the flow and pressure fall for a few seconds, then P-101B runs up in 10 s (FSLL-101 at 1 L/s, so the changeover dip does not cut the fuel). Buttons: P-101A trips, FV-101 fails closed, strainer blocks, crude supply lost, burner flame lost.
- Sketch: draw freely on the sheet with a pen (Build › Sketch or View › Sketch), in Build and Run mode. Eraser, four colours, two widths, undo, clear, show or hide. The sketch is saved with the project and changes nothing in the plant: it takes no clicks, and the engine and checks never read it.
- Equipment panel: a list with the sheet symbol, the name and the tag prefix. Group headers stay visible while the list scrolls. An opened group scrolls into view.
- Fixed: a tank lost a small part of its dissolved amounts each step (500 mol sodium became 499.994). Amounts are now kept exactly.
- Fixed: a substance that was only in a tank's start contents disappeared after the first step.
- Fixed: a mixer mixed temperatures by volume even when the heat capacities of the inflows differed. It now mixes heat. With equal heat capacities the result is unchanged.
- Projects without acid and base, and all 70 runs of the built-in examples and their experiments, give identical results.

### Test release 2.0.0-beta.11 (2026-12-11)

- Dissolved substances. A material stream can carry a composition of 17 substances, entered in mol/L, g/L or mass %. Advanced: composition… in the stream specification searches by name, formula or PubChem number and shows each value with its conditions and source. Unknown substances cannot be added.
- Own mixtures: save a composition with its pH, heat capacity and temperature, and use it in any project. A stream keeps its own copy.
- Concentrations follow pipes, tees, mixers and tanks. A tank can start with a stored composition (Properties › More › Start with the present contents).
- Stirred reactor (Vessels › Reactor): three feed nozzles, jacket, stirrer, gas space. Material and heat balances, reactions as data (ethyl acetate saponification, thiosulfate oxidation, cyclopentenol with two side reactions), feed that is not mixed in yet, jacket heat transfer that follows the level and the stirrer, boiling at the set pressure.
- Why? in the reactor properties explains the present state from the calculated values, without giving the solution.
- Reactor faults (stirrer stopped, dirty jacket) and the cooling water utility act on reactors. After a feed stop the contents react on.
- Example Cooled Reactor. Lessons 15 to 19: concentration and dilution, residence time, reactor temperature, cooling failure and thermal runaway, selectivity. Assignments 21 to 24: concentration feedback, reactor temperature, reactant ratio, reactor trip.
- Help: new topic Mixtures and reactions. docs/CHEMISTRY_MODEL.md describes the model as built, its numerics, checks and limits.
- Undo and redo work while an assignment runs. The given plant stays as it is.
- The More section of Properties stays open while several values are entered.
- Long lesson titles no longer cause a horizontal scroll bar.
- A composition that loses an unknown substance when a file is opened is now counted with the other dropped items.
- Projects without chemistry run exactly as before: all 70 runs of the built-in examples and their experiments are identical.

### After 2.0.0-beta.10

- Fixed: behind a closed valve a mixer or tee showed about 44 barg, and without inflow about -1 barg. It now shows the pressure the pumps or the supply can deliver, or the outlet pressure when the line drains. High-pressure alarms and trips no longer act on the wrong value. All 70 runs of the built-in examples and their experiments give identical results before and after.

### Test release 2.0.0-beta.10 (2026-12-10)

- Alarm system. New alarms blink until they are acknowledged (Ack, or F8 for all). Alarms have three priorities, and the first one of a group is marked.
- Shelve hides an alarm for 5, 15 or 60 min. Critical alarms cannot be shelved, and an alarm that becomes more serious comes back at once.
- Alarm settings: limits, priorities, delays, deadband and what to do for all transmitters in one table. Low alarms can be suppressed while a pump stands still, and a transmitter's alarms can be taken out of service.
- Alarm history with CSV export, and figures: alarms in 10 min, flood, chattering and standing alarms, time to acknowledge.
- Horn for new alarms. It is off unless you switch it on.
- Lesson 14, Alarms.
- A pressure regulator that opens is no longer shown as an alarm. Trips, scoring and exam results are unchanged.

### Test release 2.0.0-beta.9 (2026-12-10)

- Seven new assignments, 14 to 20: equipment problems. The plant itself is not good enough, so the student adds equipment: a relief valve, a second control valve, a spare pump, a recycle line for minimum flow, a second strainer, a separate shut-off valve, and a spare pump with a fuel trip for a furnace.
- In these assignments valves, pumps, strainers and piping can be added, and pipes can be removed and redrawn. The given equipment stays. Assignments 1 to 13 are unchanged.
- Release a pipe on another pipe and it joins it there, through a tee or a mixer. Before, the pipe ended in a product or was refused.
- Select a pipe and put a tee, mixer, valve, pump or strainer into it (Properties, Put into this pipe).
- Tee and Mixer have their own equipment group, Piping. They were at the end of Vessels.
- Furnaces have a new value for objectives and events: the temperature in the tubes.

### Test release 2.0.0-beta.8 (2026-12-10)

- The result of a design test has a new section, What went wrong. For each missed objective it shows when it happened, after which disturbance, what the loops were doing (for example in MAN, valve fully open, swinging, wrong direction, transmitter not true), a trend around that moment with the limits, and where to look. If the record shows no clear cause, it says so.
- Students see it in the built-in assignments. In exams only the instructor sees it, in Review and in trial runs. Pass and fail are judged as before.

### Test release 2.0.0-beta.7 (2026-12-10)

- Transmitters can have noise, dead time and damping (Properties › More, section Signal). Damping can also be changed while the plant runs. Everything is off unless you set it, so projects, lessons, assignments and exams behave as before.
- Model options has a new choice, Measurements: Ideal or Real. Real gives every transmitter 0.2 % noise and every analyser 10 s dead time.
- Lesson 13, Noise and dead time: what noise does to a pump, what damping does about it, and why dead time needs a lower Kc.
- Auto-tune allows for dead time and damping, and is not disturbed by noise.
- Fixed: auto-tune took a level that ramps slowly for one that settles by itself, and gave a far too low Kc (0.25 instead of about 9 for LIC-1 of the product cooler).
- The figure “movement with a noisy signal” now takes damping into account.
- New tests compare the simulation with results worked out by hand: level ramp, mixing time constant, offset of a P controller, integral error of a PI controller, and the stability limit of a loop with dead time.

### Test release 2.0.0-beta.6 (2026-12-10)

- A new controller has an empty set point and is in MAN. You enter the set point and then switch to AUTO. Nothing fills it in any more: no 50 %, no present value. AUTO is refused until a set point is entered; in CAS the master controller supplies it. Controllers that are part of an assignment, an example or an older project are unchanged.
- The set point you enter in a new controller stays while it is in MAN (tracking is off; the switch is under Tuning).
- Six short lessons, 7 to 12: ratio, split range, pH, averaging level control, override, pump interlocks. Every assignment names its lesson, and the end of a lesson leads to the assignment.
- The result of an assignment shows how good the design is: distance from the target, valve movement, movement on a noisy signal and parts added. The last 6 different designs are compared side by side and can be opened again. Pass and fail are judged as before.
- Auto-tune checks its result from the present value, also when the set point entered is far away.
- Fixed: the switch “SP tracks PV in MAN” showed off although tracking was on.

### Test release 2.0.0-beta.5 (2026-12-10)

- Inputs and outputs are easy to tell apart: an output is a solid blue arrow leaving the unit, an input a hollow arrow entering it. Signal ports carry their name (PV, SP, OP, Open %, Trip).
- The selected unit shows its ports, and control blocks show the ends that are still open. Ctrl still shows every port.
- A pipe or signal can be released anywhere on a unit and takes the port that fits. A line from input to input (or output to output) is turned round where the meaning is clear, with a message. A transmitter released on a valve is explained instead of connected.
- While a line is drawn only sensible targets light up, and the prompt names both ends.
- A controller whose tag was set automatically follows when another transmitter is connected.
- Fixed: a quick click after a connection could hit ports that were no longer shown.

### Test release 2.0.0-beta.4 (2026-12-10)

- A new controller takes its type and loop number as soon as a transmitter is connected to its PV: XIC-102 on LT-101 becomes LIC-101. Before, this waited for the OP connection and never happened in assignments. A tag that exists already gets a letter (LIC-401A); a tag you chose stays.
- For values not in %, the untouched default set point of 50 is replaced by the present value. A set point you typed is no longer overwritten when OP is connected.

### Test release 2.0.0-beta.3 (2026-12-10)

- All 13 assignments rewritten in plain engineering language: Goal, Given, Your task, In the test, You pass when. Titles say what is to be done. Plants, tests and limits are unchanged.

### Test release 2.0.0-beta.2 (2026-12-10)

**Grading**
- New assignments judge the design, not the student's run: LoopLab puts the design on a fresh plant, waits until it is steady and runs a standard test. The same design gives the same result whenever it is handed in.
- Verdicts are achieved, just missed (within 10 %), not achieved or cannot be judged. No partial points. A trip that does its job is not a violation. No verdict when the simulation is in doubt.
- The instructor can change each verdict, and the score follows. Students can explain their design; LoopLab does not mark the text.
- Exams made earlier keep their rules.

**Assignments**
- The ten troubleshooting scenarios are removed, and so is the field crew (it remains only in older exam files).
- 13 new assignments in order of difficulty, with Test, Watch the test, hints, one possible solution and a question to think about. Each can be copied into the builder or opened as a project.

**Examples**
- Edit example, Save (your version), Restore original. Disturbance buttons say when their equipment was removed.

**Fixed**
- A transmitter placed first and then dragged onto its vessel kept the range 0–20; it now gets the range of what it measures.
- A quick drag from the Equipment panel was lost.
- Properties showed AUTO after a controller had gone to MAN because it had no measurement.

### Test release 2.0.0-beta.1 (2026-12-10)

- One LoopLab.exe with the whole app inside; the separate app folder is gone. The program refuses to start when its copyright notice or contents were changed.
- packaging\build.ps1 also makes the zip file for testers.

### Engineering environment (2026-12-10)

**Simulation**
- Dynamic equipment as a project option: valve travel, pump run-up and coast-down, pipe and heater contents. Default for new projects.
- Balances: a pump behind a mixer can no longer draw more than the mixer receives (all projects), and vessels give no more than they contain (dynamic model). The Simulation panel shows the balance.
- New projects use the strong acid / strong base pH model. Vessels show their contents, including acid or base equivalents.
- Events stored with the project: time, conditions, chains, delays, ramps, faults, utilities and messages.
- Logic blocks and interlocks, separate from safety trips.

**Workspace**
- Plain diagrams with text, areas, arrows and generic equipment, which can be made live later.
- Rectangle selection of equipment and connections, nozzles that can be moved, and pipes that can end anywhere on a vessel.
- The ribbon shows the tabs and commands that fit the situation. Its design is unchanged, also in compact density.
- The start screen works at phone width.

**Assignments (exam format 3)**
- Start from a project, example, file, earlier assignment or an empty plant.
- Objectives on any measurable value: limits, final value, target and time, deviation, stability, recovery, totals, operating cost, safety. Each can have a time window and a condition.
- The student may be allowed to rebuild the plant, with protected units, highest numbers and a budget.
- The report shows achieved, partly achieved, not achieved or no evidence for each objective. Marks, time limit and report sections are optional.
- A test run without a student, drafts through any AI assistant without network access, and opening a student's plant at a chosen minute.
- Formats 1 and 2 keep their codes, rules and marking.

### Material streams (2026-12-10)

- One **Material stream** replaces the separate feed, steam, cooling water and chemical entries in the palette. Placing it opens a specification: fluid (31 in 7 categories, with search, or custom), source type, conditions and properties.
- New fluids: cooling water, crude oil, air, nitrogen, carbon dioxide, natural gas. The 25 earlier fluids keep their values; concentrations moved out of the names.
- The source type is explicit. A specified source is no longer switched from fixed flow to pressure when a valve or pump is added; LoopLab warns instead.
- Changing pH or heat capacity no longer erases the fluid. Design values are kept apart from operating values.
- Products have a destination and a back-pressure specification.
- The physics and the file format are unchanged. New fields are optional, so older projects, exams and results load as before.

### Sandbox-centred workspace (2026-12-10)

- **One workspace.** Sandbox, troubleshooting and exams use the same canvas, palette, faceplates, trends and alarms. Scenarios add permissions, checked on the control, in the action and before every simulation step. The sandbox has no restrictions.
- **Troubleshooting** is done in the plant: field checks, added instruments and repair jobs replace the diagnosis form.
- **Exams, format 2:** own flowsheets, permissions, several objectives, operating cost, real-time clock that survives pause, reload and closing, one attempt per code on a computer. Format 1 exams and results still open and keep their marking.
- **Performance report** from the replayed run: category scores, trends with limits, faults, actions, cost, timeline. Instructors can add feedback and a mark beside the measured score.
- **Start screen:** project cards drawn from the actual flowsheets, and a library with subject and difficulty filters.

### Finalization pass (2026-12-09)

**Engineering**
- Per-project model options (Simulation › Model options), stored in the project file. Projects without the option, and every built-in example, lesson and exam, keep the LoopLab 1.0 physics, so the v1 regression is unchanged.
- Square-root valve law (default for new projects):
  - liquid valves follow √ΔP
  - gas valves follow √(ΔP·P̄), with a choked-flow limit
  - exact series solution a·F² + b·F = D
- Heat capacity is carried through tanks, junctions and exchangers, with an energy-balanced temperature mix; the tank heater uses the vessel's cp.
- Strong acid / strong base pH model, using the charge balance with Kw. The pH helper uses a cancellation-free formula.
- PID derivative is filtered (Tf = Td/10).

**Timing**
- Fixed 0.1 s steps on a wall-clock timer, so process time keeps its speed when the window is hidden.
- The status bar shows "behind" if a sheet cannot keep up.

**Sandbox wiring**
- Ports:
  - outlets drawn solid, inlets hollow
  - unusable ports faint while wiring
  - a tooltip on every port
- The wire turns accent over a valid port and red over an invalid one, with the reason shown.
- An invalid drop shows why (outlet→outlet, signal↔process, port in use, same unit).
- The status bar hints "Hold Ctrl to show ports".
- Fixed: the prompt banner covered ports at the top of the canvas and swallowed drops.

**Analysis**
- Settling time (±2 % of the step) added to the performance table and the reference comparison.

**Exams**
- An exam interrupted by closing LoopLab can be resumed exactly; it is rebuilt by replaying the action log.
- A finished exam whose result was never saved is offered again.
- Resumes are recorded in the result and shown to the instructor.
- Clearer message for an altered or damaged exam file.
- Run/Pause is disabled once an exam has ended.

**Layout**
- The bottom-right dock is capped at half the bottom area, so trends stay readable at 1024 px.
- Trend time labels no longer overlap.
- The Model options dialog layout is fixed.

**Docs**
- New `docs/ENGINEERING_MODEL.md`.
- `KNOWN_LIMITATIONS.md` and `docs/LOOPLAB_STATUS_REPORT.txt` updated. The 171/177 test-count mismatch is resolved: `npm test` is the one command, 191 pass.

### Phase 1 — audit (2026-12-09)
- Archived v1.0 to `Documents/looplab v 1.0` (source, tests, screenshots, report).
- Created this project folder. `v1-reference/` holds the untouched v1 source for comparison.
- Ran the v1 tests. Both exit 0, but they are print-only with no assertions. Saved their output as a regression baseline in `tests/baseline/`.
- Added `docs/AUDIT.md`, `docs/MIGRATION_PLAN.md`, `KNOWN_LIMITATIONS.md`.
- No application code changed.

### Phase 3 — design system (in progress, 2026-12-09)
- `css/tokens.css`: light and dark themes, semantic colours (warn, alarm, critical/trip, override, bad value, interaction), type, spacing.
- `src/storage/settings.js` (validated, persisted settings) and `src/ui/theme.js` (system/light/dark). 6 new tests.
- Static mockup in `docs/mockup/` approved.
- App restyled on the tokens: new toolbar, tag list (Run), palette (Build), controller panel always shown, dock with trend + alarms/event log, theme button (system/light/dark). All colours from tokens; symbols use CSS classes. Simulation code unchanged; 85/85 tests pass.
- Symbols: cone-roof tank with nozzles, plain-bubble field transmitters, diamond-in-square trips, pump impeller visible running or stopped. Flowsheet labels get a halo so overlaps stay readable.
- About dialog (home footer and sheet menu): author, GitHub and LinkedIn links, IBM Plex font credit (SIL OFL 1.1), copyright line. Email left out for now.
- `src/ui/app.js` (559 lines) split into 12 modules: state (shared `ui` object), canvas, edit, build, inspector, palette, input, sim, dock, toolbar, sheets, app (entry). Code moved, not changed; checked by a line-for-line comparison and by running all 13 examples against the old file.
- Settings dialog (`src/ui/settings-ui.js`; gear on the home bar, Settings in the sheet menu). Theme, start speed, trend window (2/5/10/30 min, trend history raised to cover 30 min), grid dots, confirm before deleting (saved sheets and Clear sheet), reduce motion (system/on/off). Changes apply and save at once; Reset to defaults. Units shown as SI (the only option).

### Phase 2 — modular refactor (2026-12-09)
- Engine split into ES modules under `src/`. The maths is moved, not changed: `core/` (constants, types, model, compile, simulation), `physics/` (valves, pumps, heat-transfer, flow-solver, streams, vessels), `control/` (pid, signal-blocks, autotune), `instruments/transmitters`, `safety/` (trips, alarms), `flowsheet/` (geometry, validate). `src/engine.js` is the single import point.
- Fixed E4: stream pressures after a fixed-flow feed or PD pump are now back-calculated from the outlet instead of showing the nominal source pressure. Uncapped segments are unchanged.
- New: seeded RNG (`core/rng.js`, sfc32), event emitter, snapshots with a rewind buffer, action recorder (`assessment/recorder.js`), operating-vs-design field table (`OPERATING`).
- Auto-tune now runs in a Web Worker and falls back to the main thread if workers are unavailable. Same result as before.
- Import/export moved to `storage/import-export.js`. Exports carry `format: 2`, app name and copyright. v1 sheets still import.
- UI: `index.html` loads one module (`src/ui/app.js`); CSS moved to `css/style.css`. The UI is unchanged apart from a 1 px horizontal scrollbar fix on desktop. The full UI split comes with the Phase 3 redesign.
- Tests: `npm test` (node:test), 79 asserting tests. The modular engine reproduces the v1 printouts character for character. Old print scripts moved to `tests/legacy/`.

### Research (2026-12-09)
- Added `docs/RESEARCH.md`: industrial OTS (HYSYS Dynamics / Aspen Operator Training), education tools (LOOP-PRO, TCLab), ISA-101 HMI, ISA-18.2 alarm states, stiction and fault diagnosis, loop and operator performance metrics, Web Worker and seeded-RNG practice, DWSIM. Each section ends with a decision.
- Updated `docs/MIGRATION_PLAN.md` with the resulting additions.

## 1.0 — 2026-12-09
Published as claude.ai artifact version `1796822704-0919`. Build/Simulate modes with pre-run checks, 60+ part library, alarms/trips/ESD/relief devices, SIMC auto-tune with closed-loop check, score card, 13 examples.

### Phase 4 — Learn and Troubleshoot (2026-12-09)
- Fault engine (`src/core/faults.js`): transmitter frozen, drift, noise, signal loss, out of range, calibration and range errors; valve stuck, leaking, stiction (Choudhury S/J model); pump trip and cavitation; strainer blockage; cooling-water failure; exchanger fouling. Transmitters now report a measured value (`s.v`) separate from the true value (`s.tv`); alarms and trips read the measured value. Noise uses the seeded RNG, so runs replay exactly. v1 regression baseline unchanged.
- New cooler base process (supply, tank, pump, strainer, flow valve, cooler) for scenarios.
- Task runtime (`src/assessment/task.js`): steps checked against the live process, scheduled events, symptom detection with times, diagnosis (equipment, fault, action, evidence), repair crew 60 s after a correct diagnosis, safety events, scored debrief (diagnosis 40, action 15, evidence 15, safety 20, recovery 10).
- 10 troubleshooting scenarios over 4 difficulty levels and 6 lessons (manual/auto, set-point response, integral action, feedforward, cascade, overfill trip).
- Home page: Learn and Troubleshoot sections with saved progress. In Run: task panel (brief, steps, clock, Diagnose / Give up / Restart), lesson buttons in the action bar, diagnosis form, debrief.
- Tests: 141 pass. Each scenario: doing nothing fails and shows ≥2 symptoms; the model answer recovers with full marks. Each lesson: scripted walkthrough completes; doing nothing does not.
- Fixed: selected tag/unit highlight lost in the Phase 3 UI split.

### Phase 5 — Exams (2026-12-09)
- Exam package (`src/exams/package.js`): base process, duration, seed, brief, scheduled events (faults and disturbances, at a time or when a measurement crosses a value), weighted objectives (hold a measurement in a band, keep a controller out of MAN, IAE limit, diagnose every fault, no safety events). Validation with plain messages. Exam id plus exam code `LOOP-XXXX-XXX` that changes if the file is edited.
- Runner (`src/exams/runner.js`): the student's run records every change they make with its step number; the same code replays a run from the exam and the action log.
- Grader (`src/exams/grader.js`): marks come from the instructor's replay, never from the file. Score lines with reasons; operator figures (changes, mode/SP/OP moves, wrong reports, alarm time).
- Files (`src/exams/transport-file.js`): exam file (scrambled), result file, instructor's local store of exams and graded results.
- UI: Exams on the home page (Take an exam, Create an exam, your exams with exam file / results / copy & edit / delete); exam builder; student run with countdown, objectives, fault reporting, finish; result file; instructor results table, review with score lines, faults, operator figures, trends and timeline.
- During tasks and exams, maintenance buttons (repair, clean strainer, replace disk) and Reset are hidden so faults can only be cleared by diagnosis.
- Tests: 149 pass (8 new for exams: codes, validation, file round-trip, exact replay, grading against tampering, wrong reports, store).

### Phase 6 — QA (2026-12-09)
- Full regression: 149 of 149 tests pass; v1 output still matches exactly. No Math.random, console.log or debugger in src/; every source file carries the copyright header.
- Browser walkthrough (1024 and 1440 px, dark and light): all 13 examples run 2 min with no NaN; all 6 lessons and 10 scenarios open with their task panel; settings apply, persist and reset; theme toggle; About links; new sheet, add units, undo/redo, run; save, export, import; pause and speed; auto-tune in the worker; overfill trip and reset; exams (builder, student run, result file, grading, tampered and junk files).
- Fixed: trend squeezed to 156 px at 1024 px wide (alarm list now takes at most 34 %).
- Fixed: trend legend items overlapping at narrow widths.
- Fixed: event labels on the trend overlapping; they now stack in up to three rows.

### Desktop app (2026-12-09)
- `packaging/`: launcher source (`LoopLab.cs`), icon (`make-icon.ps1`), build script (`build.ps1`). Built with tools that ship with Windows only (PowerShell, .NET Framework 4 C# compiler); nothing downloaded.
- `dist/LoopLab/`: `LoopLab.exe` (22 KB), `app/` (the web app), `README.txt`. 62 files, about 330 KB.
- The launcher serves `app/` on 127.0.0.1 only (ports 47815–47819, fixed so saved data stays put), blocks paths outside `app/`, and opens LoopLab in an Edge app window with its own profile in `%LOCALAPPDATA%\LoopLab\EdgeProfile`. A second launch opens another window; closing the last window stops the server.
- App icon and page favicon (`assets/icon-64.png`).
- Fonts bundled: IBM Plex Sans and Mono (400/500/600, Latin and Latin Extended, 309 KB) in assets/fonts/ with their SIL Open Font License (OFL.txt); css/fonts.css replaces the Google Fonts link. The app makes no internet requests. Desktop folder now 76 files, about 650 KB.
