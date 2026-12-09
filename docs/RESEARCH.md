# Research — what comparable tools and standards teach LoopLab 2.0

Date: 2026-12-09. Scope: industrial simulators and operator-training systems, education tools, HMI/alarm standards, fault and diagnosis practice, controller-performance metrics, browser simulation engineering.
Each section ends with **→ Decision** for LoopLab. Sources are listed at the end. Vendor and patent material is marked as such and not treated as proof.

---

## 1. Industrial dynamic simulators and operator training systems (OTS)

**What they have** (Aspen HYSYS Dynamics / Aspen Operator Training, nuclear and plant OTS literature):
- Controller **faceplates** bound to tags, and user-built **strip charts** where you pick the variables to trend.
- An **Event Scheduler**: timed or conditional events with actions (change a value, start a malfunction).
- An **instructor station** that is separate from the operator view. Typical controls: Run/Freeze, **snapshot**, **backtrack** (rewind), **malfunction initiation**, trend setup, and **monitoring of trainee performance**.
- **Logging of operator and instructor actions** with a configurable event logger, used for debriefing and evaluation.
- Malfunctions are triggered specifically "to measure the reaction" of trainees, i.e. the fault is the assessment instrument.

**→ Decision**
- LoopLab's teacher role in the exam system is an **instructor station**, not a quiz builder. The exam definition holds an *event schedule*: at time t or on condition c, apply fault f or disturbance d.
- Sandbox gets three OTS tools that cost little because the engine is a plain data object:
  - **Snapshot**: save the full state, config and runtime.
  - **Backtrack**: a ring buffer of snapshots every 10 s, so you can rewind.
  - **Freeze**.
- Every operator action is recorded as `{t, unit, field, from, to}`. This one recorder feeds the trend event markers, the score, the exam replay and the debrief.

## 2. Education tools

**Control Station LOOP-PRO Trainer** (vendor material, plus a 2005 AIChE paper):
- Three modules: **Case Studies** (15+ industrial processes: heat exchanger, gravity-drained tanks, pumped tank, jacketed reactor…), **Custom Process**, and **Design Tools** (data editing → model fitting → controller design).
- The curriculum is tied to a textbook, with exercises and tests aligned to learning objectives.

**TCLab / APMonitor** (BYU, 55+ universities in 2020): one tiny physical process (two heaters, two sensors) carries a whole course — P-only, PI, PID, IMC vs ITAE tuning compared by IAE, feedforward, cascade, on/off. The same exercise runs on a simulator first, then on hardware.

**Lessons drawn**
- Successful trainers teach **many concepts on few, small processes**. Learn mode should reuse 4–5 base processes (tank, heated tank, gas drum, exchanger, blending) rather than 16 bespoke ones.
- **Model identification is a learning objective, not just a hidden auto-tune step.** LOOP-PRO exposes it.
- **Comparing tunings by IAE on the same disturbance** is the standard exercise.

**→ Decision**
- **Learn lessons are data files:** base process, objective, allowed controls, completion predicate, debrief template.
- **Auto-tune shows its working:** the bump-test trace with K, τ and θ marked, and the SIMC formula applied. This turns the existing `bumpTest` into a lesson at no physics cost.
- **"Compare tunings" overlay:** keep the last 3 runs of the same disturbance on the trend with their IAE.

## 3. HMI design (ISA-101 and high-performance HMI practice)

Consistent across Emerson, Inductive Automation (Ignition), ISA blog and Control.com:
- **Grey, low-saturation backgrounds.** Several sources recommend *light* grey for control rooms (less glare). Colour is used **only for abnormal** conditions.
- **Alarm indication must be redundantly coded** — shape + colour + text — never colour alone (also for colour-blind users).
- **Analog indicators with the normal range shown** beat bare numbers: the operator sees the span and the deviation at a glance.
- ISA-101 is a lifecycle standard. Colour is "one small facet", so the hierarchy of displays and consistency matter as much.

**→ Decision**
- **Light theme:** ISA-101 practice actually favours a light grey workspace, so the light theme is a first-class "control room" theme, not an afterthought. Dark stays the default for the laptop/classroom look.
- **Alarm palette is fixed and outside the accent setting.** Each priority has its own shape (already the case in v1: triangle and diamond) and text.
- **Analog range bars on every transmitter and PID faceplate,** with the normal band (between L and H) drawn as a quiet darker band and limits as ticks. v1 has bars but no limit bands.
- **Display hierarchy:**
  - L1 overview: alarm summary + key KPIs.
  - L2 flowsheet.
  - L3 faceplate/inspector.
  - L4 diagnostics (trend, bump test, history).

## 4. Alarm management (ISA-18.2 / IEC 62682)

- **States:**
  - Normal
  - Unacknowledged
  - Acknowledged
  - Return-to-normal unacknowledged
  - Latched
  - Suppression states: **Shelved** (operator, temporary, removed from list, won't re-annunciate until unshelved), Suppressed-by-design, Out-of-service.
- Sources differ on the details of return-to-normal acknowledgement, so the state model should follow the standard's diagram.

**→ Decision**
- **v1 alarms are only active/inactive.** v2 implements the ISA-18.2 state machine: unack / ack / RTN-unack / shelved, with timestamps.
- **Operator score inputs:**
  - **time-to-acknowledge** of critical alarms
  - **alarms ignored** (still unacknowledged after N s)
  - **shelving of a safety-critical alarm**, which counts as a penalty
- **Alarm list panel** with acknowledge / ack-all / shelve, sorted by priority then time.

## 5. Faults and troubleshooting practice

- **Valve stiction** is the most-cited real loop problem. One Hägglund audit found ~30 % of loops affected by stiction/backlash.
  - **Signature:** sawtooth controller output with a square-ish PV, and limit cycles even at constant setpoint.
  - **Model:** the Choudhury two-parameter model (S = deadband + stickband, J = slip jump). Pure deadband doesn't cause limit cycles with PI; the slip jump does. Typical simulation values: S = 3 %, J = 1 %.
- **Quick diagnostic:** the steady-state ratio Δ%PV/Δ%CO outside 0.3–3 indicates a valve-sizing or transmitter-scaling problem.
- **Loop troubleshooting order** (AIChE): rank bad loops first, then check instrument reliability, range and calibration, then installation (e.g. an inverted orifice).
- Frozen transmitter and drift had little good literature in this search. Model them from first principles:
  - **frozen:** output holds its last value, so the PV trend is flat while related variables move
  - **drift:** an offset that ramps with time
  - **calibration error:** gain and offset
  - **wrong range:** wrong lo/hi
  - **noise:** seeded Gaussian
  - **signal loss:** BAD

**→ Decision**
- **Equipment faults** get the Choudhury stiction model (S, J), plus stuck-at-position, leak-past (minimum Cv when closed), pump trip, cavitation (head loss at low suction level/pressure), strainer blockage (existing fouling, accelerated), CW failure (Tcw rises / q→0) and exchanger fouling (UA decays).
- **Troubleshooting scenarios are built so that evidence exists in the measurements.** Every fault must produce at least two observable, cross-checkable symptoms; this is a design rule tested per scenario. Example: a level transmitter that reads low leaves the tank overflowing, and the overflow is visible on the outlet flow and the overflow alarm.
- **Diagnosis form:** suspected equipment (pick on the flowsheet) + fault class + evidence (pick trended variables) + corrective action.
- **Δ%PV/Δ%CO "gain check"** becomes an inspector tool in Simulate. It is a real technician's trick.

## 6. Controller and operator performance metrics

- **IAE** is standard but only valid for like-for-like comparisons (same disturbance, same span).
- **Operator actions concentrate on a few "bad actor" loops** (~10 % of loops → 80 % of interventions).
- **Loop health checks combine:** not saturated, no oscillation, valve travel/reversals within limits, low mode and SP churn.
- **Cumulative valve travel** is a proxy for wear.
- **Academic benchmark:** variance vs a minimum-variance controller. Too abstract for students.

**→ Decision**
- **Engineering metrics** (deterministic, from the recorded trace): IAE, settling time (±2 % band), overshoot, steady-state error, **valve travel**, **valve reversals**, **% time saturated**, **oscillation flag** (zero-crossing count of the error with period regularity).
- **Operator metrics** (from the action log + alarm log):
  - interventions count
  - mode churn (MAN↔AUTO flips)
  - SP changes not required by the objective
  - critical alarm time-to-ack
  - safety-limit violations (time above HH / below LL, trips, PSV lifts, ruptures)
  - diagnosis correctness
  - recovery time
- **Score = Σ weight_i × normalised criterion_i,** each criterion with a documented formula and a shown breakdown. No hidden fudge.
- **"Lucky end state" guard:** a criterion counts only from the recorded trajectory (integrals and violations over time), never from the final state alone.

## 7. Browser simulation engineering

- **Off-main-thread work** improves responsiveness (web.dev / MDN).
  - **Caveat:** `postMessage` structured-clones the payload *on the main thread*, so sending the whole sheet every tick can cost more than it saves.
  - **Standard pattern:** a fixed-timestep accumulator in the worker that sends compact snapshots at a fixed rate; the main thread renders from the latest one.
- **Seeded PRNG** (mulberry32 / sfc32): JavaScript defines the arithmetic exactly, so a seed plus the ordered input log reproduces a run on any engine. That is what replay grading needs.

**→ Decision**
- **Phase 2 moves only auto-tune / bump-test / checkTune into a Web Worker.** They clone the sheet once per call, so the clone cost is paid once; they are the real freezes.
- **The live simulation stays on the main thread for now** (it costs ~1–3 ms/frame on the examples). Moving it would add message-protocol complexity for little gain. Revisit only if profiling on a phone says otherwise.
- **All randomness goes through `core/rng.js`** (sfc32, seed stored in the project/exam). `Math.random` is banned in `src/` (enforced by a test that greps the source).
- **Exam runs record `{seed, initial snapshot hash, ordered action log with sim-time stamps}`.** The grader replays this with the same engine version and checks it reproduces the student's recorded trend checkpoints.

## 8. Open-source reference: DWSIM

- A GPL v3 steady-state + dynamic simulator.
  - **Dynamic mode** since 6.0 (2020): PID with wind-up guard, monitored-variable charts, dynamic HX/CSTR/PFR.
  - **Pre-release 10:** relief valve vs separator overpressure.
- It needed a separate cross-platform UI rewrite, and flowsheet search was a late addition.

**→ Decision**
- **No code reuse:** GPL is incompatible with an all-rights-reserved app.
- **UI lessons to adopt:**
  - **flowsheet search** (find a tag → pan to it)
  - an **integrator panel** showing dt, sim time and real-time factor honestly

---

## Changes to the migration plan

| Area | Before | After research |
|---|---|---|
| Phase 2 | Module split | + action recorder, snapshot/backtrack/freeze, seeded RNG, tuning in a Worker |
| Phase 3 | Themes | Light theme as a first-class ISA-101 control-room theme; range bands with normal band; display hierarchy L1–L4; tag search |
| Phase 4 | Instrument failures | + Choudhury stiction, leak-past, cavitation, HX fouling; rule "≥2 observable symptoms per fault"; gain-check tool; auto-tune "show working" lesson; compare-tunings overlay |
| Phase 4/6 | Alarms on/off | ISA-18.2 state machine with ack/shelve and timestamps |
| Phase 5 | Exam = problem list | Exam = instructor event schedule + objectives; grading by deterministic replay |
| Scoring | IAE + settle | + valve travel, reversals, saturation, oscillation; operator metrics from action and alarm logs; trajectory-only criteria |

## Sources
- AspenTech — Aspen Operator Training product page: https://solutions.aspentech.com/en/products/engineering/aspen-operator-training
- DCS check-out and operator training with HYSYS Dynamics (white paper): https://de.slideshare.net/OkekeLivinus/dcscheckoutandoperatortrainingwithhysysdynamicswhitev13pdf
- AIChE 2010, Dynamic simulation troubleshooting and control exercises on the DCS: https://aiche.org/conferences/aiche-annual-meeting/2010/proceeding/paper/534f-dynamic-simulation-troubleshooting-and-control-exercises-on-dcs
- IAEA simulator document (instructor station functions): https://www.iaea.org/sites/default/files/27305291824.pdf
- CNS proceedings (action tracking, event logger): https://proceedings.cns-snc.ca/index.php/pcns/article/download/4870/4869
- CM Labs, dynamic fault injection (vendor): https://cm-labs.com/en/intellia-workforce-training-system/training-management/intellia-instructor/dynamic-fault-injection/
- Control Station LOOP-PRO curriculum (vendor): https://controlstation.com/loop-pro-trainer-lpt/curriculum
- AIChE 2005 paper on Loop-Pro: https://folk.ntnu.no/skoge/prost/proceedings/aiche-2005/non-topical/Non%20topical/papers/145a.pdf
- APMonitor TCLab: https://apmonitor.com/pdc/index.php/Main/ArduinoTemperatureControl and https://apmonitor.com/pdc/index.php/Main/TCLabPIControlTuning
- CACHE Newsletter 2020: https://apm.byu.edu/prism/uploads/Members/CACHE_Newsletter_2020.pdf
- Inductive Automation, high-performance HMI techniques: https://docs.inductiveautomation.com/docs/8.1/ignition-modules/vision/common-tasks-in-vision/high-performance-hmitechniques
- Emerson, high-performance HMI white paper: https://www.emersonautomationexperts.com/2023/discrete-automation/up-your-productivity-and-safety-with-high-performance-hmi-design-white-paper/
- ISA blog, The high performance HMI: https://blog.isa.org/the-high-performance-hmi
- Control.com, Going Gray: https://control.com/technical-articles/going-gray/
- Control Global, Best practices in high-performance HMI design: https://www.controlglobal.com/visualize/hmi/article/11380465/human-machine-interface-best-practices-in-high-performance-hmi-design
- ICONICS, ISA-18.2 alarm state transition diagram: https://documentation.iconics.com/v10.97.3/Content/Alarming/Alarm%20Server/Alarm References/alarm-state-transition-diagram.htm
- OPC UA Part 9, alarms and conditions: https://reference.opcfoundation.org/Core/Part9/4.8
- Emerson, alarm management: https://www.emerson.com/documents/automation/alarm-management-en-57058.pdf
- Control Engineering, troubleshooting control valve problems: https://www.controleng.com/articles/how-to-identify-and-troubleshoot-control-valve-problems-on-the-fly/
- AIChE CEP 2020, Troubleshooting process control problems: https://aiche.org/resources/publications/cep/2020/may/troubleshooting-process-control-problems
- Hägglund lecture (stiction prevalence): https://www.uned.es/universidad/facultades/en/dam/jcr:cd2e83f5-08e3-47ab-a088-3048331ade81/9.Conferencia_Tore_Hagglund.pdf
- Choudhury, Thornhill, Shah — stiction model: https://discovery-pp.ucl.ac.uk/486/1/ADCHEM.pdf ; ADCHEM 2006 comparison: https://skoge.folk.ntnu.no/prost/proceedings/adchem06/PDF_Files/836_ADCHEM06_164.pdf ; U. Alberta toolbox: https://sites.ualberta.ca/~control/manuals/StictionComp.pdf
- ISA blog, improving PID loop monitoring: https://blog.isa.org/how-can-we-improve-pid-control-loop-monitoring
- Chemical Processing, How does your control system measure up: https://www.chemicalprocessing.com/automation/control-systems/article/11373856/how-does-your-control-system-measure-up-chemical-processing
- web.dev, off the main thread: https://web.dev/articles/off-main-thread
- MDN, Using Web Workers: https://developer.mozilla.org/en-US/docs/DOM/Using_web_workers
- bryc PRNG notes (mulberry32, sfc32): https://github.com/bryc/code/blob/master/jshash/PRNGs.md
- Mulberry32 equidistribution note: https://gist.github.com/tommyettinger/46a874533244883189143505d203312c
- DWSIM: https://github.com/DanWBR/dwsim and changelog https://www.softpedia.com/progChangelog/DWSIM-Changelog-146015.html
