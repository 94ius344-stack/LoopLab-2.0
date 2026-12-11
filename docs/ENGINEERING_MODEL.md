# LoopLab 2.0 — Engineering model reference

© 2026 Nour Mustafa. All rights reserved.

This document says what the simulator computes, how, and which conclusions it can support. LoopLab is a
**training simulator for process control**. It reproduces the qualitative and semi-quantitative behaviour that
matters for learning control: gains, time constants, dead zones, saturation, interaction and failure modes.
It is **not** a design or rating tool. Do not size equipment, set relief valves or verify safety systems with it.

Source files are named in brackets.

---

## 1. Time integration  (`core/simulation.js`, `ui/sim.js`)

- Explicit Euler with a fixed step of **0.1 s**. Each step runs these stages in order:
  1. faults
  2. signal blocks, in topological order, using the previous step's process values
  3. final elements
  4. hydraulics
  5. stream properties
  6. vessel holdups
- **Real-time pacing.** A wall-clock accumulator, driven by a timer rather than screen frames, decides how many 0.1 s steps to run.
  - Process time keeps the chosen speed (1×, 5×, 20×) when the window is hidden or minimised.
  - Each call spends at most 40 ms stepping.
  - If a very large sheet cannot keep up, the backlog is capped at 30 s and the status bar shows "behind".
- **Determinism.** Each step is a fixed 0.1 s and random numbers come from a seeded generator, so the same sheet, seed and operator actions reproduce the same run step for step. Exam grading depends on this.

## 1a. Dynamic equipment  (`core/models.js`, `core/simulation.js`, `physics/*`)

A per-project choice (Simulation › Model options). New projects and examples opened in the sandbox use it. Projects without the option, lessons and exams of formats 1 and 2 keep the LoopLab 1.0 behaviour, in which this equipment reaches its new state within one step.

| Equipment | Dynamic behaviour | Default |
|---|---|---|
| Valve | travels at constant speed | 5 s full stroke |
| Pump, compressor | speed runs up and coasts down at constant rate | 5 s full range |
| Pipe | holds a mixed volume, so temperature, pH and composition take time to pass | 10 L |
| Heater, furnace | holds liquid: V·cp·dT/dt = F·cp·(T_in − T) + Q | 40 L, 200 L |
| Cooler | first-order lag on its outlet | 15 s |
| Tank, drum | cannot give more in a step than it contains | – |

- The steady state is the same with and without the option; a test checks this.
- Pressure and flow are quasi-steady: they settle within each step. There is no pipe inertia.
- A run starts either from the vessels' starting values or from steady operation (ten minutes already run).

**Material balance** (`analysis/balance.js`). The Simulation panel compares what was fed with what left, was lost and was stored. The error stays at rounding level in the tests, including every example with its disturbances.

**Events and utilities** (`core/rules.js`). An event changes operating values, sets or repairs faults, or removes electrical power, instrument air or cooling water. It never writes a result: what follows comes from the process model.
- Without instrument air, actuated valves go to their fail position. Hand valves stay.
- Without power, pumps, compressors, electric heaters and air coolers stop. The heater built into a tank is not affected.
- Without cooling water, water coolers stop cooling.

**Interlocks and trips are separate.** Logic blocks (and, or, not, latch, delay) and interlocks belong to normal control and can start or stop equipment, for example a standby pump. Trips and ESD are protective and drive equipment to its safe state.

## 2. Hydraulics  (`physics/flow-solver.js`, `physics/valves.js`, `physics/pumps.js`)

### Network structure

- A sheet is compiled into **segments**. A segment runs from one node (feed, tank, drum, mixer, tee) through inline equipment (pipes, valves, pumps, strainers, heaters, exchangers) to the next node.
- Every segment has a driving pressure D = P_start + H_pumps − P_end.

### Pressures at the ends of a segment

- **Feeds:**
  - pressure feeds are at their set pressure
  - fixed-flow feeds are a nominal 40 bar(a) source with a flow cap
- **Tanks:**
  - outlets see the hydrostatic head, 0.0981 bar per metre of water; the second outlet sits at 80 % depth
  - inlets are atmospheric
- **Drums and junctions:** the node pressure.
- **Products:** their back-pressure.

### Flow law: a per-project choice (Simulation › Model options)

The choice is stored in the project file.

**Linear (`hyd: "lin"`)**
- F = G·ΔP for every restriction in series.
- This is LoopLab 1.0's law.
- Every built-in example, lesson and exam of formats 1 and 2 uses it, as does any project saved without the option. Their behaviour is therefore exactly as before; the v1 regression test checks this.

**Square-root (`hyd: "sqrt"`)**
- The default for new projects.
- Valves and relief devices follow the turbulent orifice law.
  - **Liquid:** ΔP = (F / (G·f(x)))², so F = G·f(x)·√ΔP. G is the flow at 1 bar across the fully open valve.
  - **Gas** (a segment touching a gas drum or containing a compressor): ΔP = (F / (G·f(x)))² / P̄, where P̄ is the mean absolute pressure. Flow therefore grows with √(ΔP·P̄).
  - **Choked flow:** the usable ΔP is limited to 0.5·P_upstream, a simple critical-pressure-ratio limit.
- Pipes and strainers stay linear (laminar-like losses).
- Pumps keep their curves.
- The segment flow solves a·F² + b·F = D exactly, using a cancellation-free root.

### Valve trims (f(x))

- Linear: x.
- Equal percentage: 50^(x−1), and 0 when shut.

### Pumps

- **Centrifugal:**
  - H(F) = H0·s²·(1 − F/(Fr·s)), the affinity laws in speed fraction s
  - degraded by impeller faults
- **Positive displacement:** a stiff 60 bar source with a flow cap Fpd·s.
- Both stop when tripped, switched off, or at speed ≤ 1 %. "Dry run" is flagged when the suction tank is empty.

### Junction pressures

- Found by bisection on each junction's mass balance, with Gauss–Seidel sweeps over all junctions.
- Flow is conserved at every junction to the solver tolerance; a test checks this.
- The search is bounded to 0.01–45 bar(a).

### Relief devices

| Device | Behaviour |
|---|---|
| PSV | pops at set; reseats below 93 % of set (blowdown) |
| Rupture disk | latches open |
| Back-pressure regulator | modulates over 3 % of set |
| Pressure-reducing regulator | closes over a 10 % band below its outlet set point |

### Not modelled

- Reverse flow: flow is ≥ 0 in every segment, so each one behaves as if it had a check valve.
- Pipe inertia and water hammer. Transport through a pipe is a mixed volume, not a pure delay, and only with the dynamic model.
- Line sizes: every pipe has the same small resistance. A pressure source piped straight to a vessel therefore gives an unrealistically large flow; put a valve or a pump in the line.
- Cavitation, NPSH, and flashing in valves.
- Real gas-flow equations (expansion factor, k-ratio).

## 3. Vessels  (`physics/vessels.js`)

### Tanks

- Open, liquid, perfectly mixed.
- **Holdup:** dV/dt = F_in − F_out.
- **Mixing:** temperature, composition, pH and heat capacity are mixed.
- **Overflow:** spills at the vessel volume and raises an alarm.
- **Boiling:** at 100 °C. Excess sensible heat evaporates water with a latent heat of 2257 kJ/kg; the pressure stays atmospheric.

### Gas drums

- A linear capacitance: dP/dt = (F_in − F_out)/C. This is not an ideal-gas law.
- A drum ruptures above 1.5 × MAWP.

### Mixing volume

- The volume used for mixing is floored at 20 L (tanks) or 5 L (drums), for numerical stability when nearly empty.

## 4. Heat  (`physics/heat-transfer.js`, `physics/vessels.js`)

### Heat capacity

- Feeds set cp, either from their chemical or entered directly.
- Since 2.0, cp is carried through vessels, junctions and exchangers.
  - When streams of different cp mix, temperature is mixed by heat capacity, i.e. a real energy balance, and the vessel's cp is mixed by volume.
  - Density is taken as 1 kg/L throughout.
- Sheets whose streams all have the same cp (all v1 examples) give exactly the v1 result.

### Heat-exchange equipment

| Equipment | Model |
|---|---|
| Heater | ΔT = Q/(cp·F); capped at 400 °C; no lag without the dynamic model |
| Furnace | same law; capped at 600 °C; 40 s coil lag. With a fuel line: duty = Qmax · min(1, F_fuel / F_full); the fuel line ends at the burner at a set back pressure (0.3 barg by default); no combustion, flue gas or air is modelled, so F_full is a setting, not a heating value. Built-in outlet control (Control = Outlet temperature): demand % = 100·F·cp·(T_sp − T_in)/Qmax + integral trim (gain Qmax/(100·cp·F), reset 4τ, active within 10 °C of T_sp); with fuel, the fuel flow is capped at demand·F_full. It is an idealised controller, not a model of a real burner management system |
| Exchanger | counter-current ε-NTU using each side's own cp; 15 s lag on each outlet |
| Cooler | T → T − (T − T_cw)·eff·duty |
| Tank heater | dT/dt = Q/(cp·V) |

### Boiling and coking (`fs.model.boil`, `physics/water.js`, `physics/coil.js`)

Default for new projects since 2.0.0-beta.13 (Simulation › Model options › Heaters and furnaces). Examples, lessons, exams and older projects keep the model they were saved with ("Heat only", the table above). Teaching approximations, not a design model.

What a heater or furnace heats is worked out from the sources that reach it: water and aqueous solutions boil, hydrocarbons coke, anything else (gases, solvents, fluids named by the user) is heated with the old law.

| Topic | Model |
|---|---|
| Boiling point | Antoine equation for water at the line pressure (within 0.2 % of IAPWS-IF97 from 1 to 5 bar(a)) |
| Latent heat | Watson: L = 2257·((647.1 − T)/(647.1 − 373.15))^0.38 kJ/kg (5 bar(a): 2084 against 2107 in the steam tables) |
| Heater / furnace | works on the heat content of the stream, te = T + vf·L/cp. Outlet te = te_in + Q·(1 − 0.6·coke)/(cp·F); then flashed at the line pressure: below the boiling point liquid; between, T = boiling point and steam fraction vf = cp·(te − Ts)/L; above, superheated steam with cp 2.0. No 400 / 600 °C cap |
| Dynamic coil | V·w·cp·dte/dt = F·cp·(te_in − te) + Q·share; w is the share of the coil still filled with liquid. With no flow held water boils away and a dry coil heats fast |
| Steam downstream | pipes, tees, coolers and exchangers work on te and flash again at their own pressure; vessels take te in, so steam condenses into a colder tank and the tank boils off what is too much (at 100 °C). The mass flow is unchanged: water that boils leaves as steam, it does not vanish |
| Coke | oil coil above 400 °C: d(coke)/dt = (1/3600 s)·2^((T − 400)/20). Heat reaching the oil × (1 − 0.6·coke); coil conductance × (1 − coke)²; tube wall = T + 150 °C·coke·firing |
| Failure | tube wall above 700 °C (furnace) ruptures the tube: no process flow passes, the duty is lost, the leak and the fire are not modelled. Above 650 °C (heater) the element burns out. It stays failed until the crew decokes or replaces it (Field crew) or the run is restarted |
| Alarms | BOILING (1), COKING (1; 2 above 30 %), OVERHEATED (2, wall within 50 °C of the limit), TUBE RUPTURED / ELEMENT BURNT OUT (3) |

The coke and failure numbers are chosen so the consequence shows within minutes and in the right order; they are not measured values for any furnace.

### Not modelled

- Heat losses to ambient.
- Phase change other than tank boiling and, with the boiling model, water in heaters, furnaces and the lines after them. Steam volume, two-phase pressure drop and vapour in pumps are not modelled (density stays 1 kg/L).
- Temperature-dependent properties.
- Fouling, except the exchanger "UA" fault and coke in the boiling model.

## 5. Composition and pH  (`core/constants.js`, `core/models.js`, `core/chemicals.js`)

- Composition x is a single tracer (0–100 %) that mixes linearly by volume.
- pH model, chosen per project (Simulation › Model options):

**Teaching curve (`pH: "smooth"`)**
- Used by every built-in example, which is tuned for it, and by projects saved without the option.
- Streams mix c = 0.5·sinh((pH−7)/2) linearly.
- This gives a gentle S-shaped titration curve, so pH loops are easy to tune.
- It is not quantitatively real.

**Strong acid / strong base (`pH: "strong"`)**
- The default for new projects. pH values are never averaged; a vessel also shows its acid or base content in equivalents.
- Streams mix the excess base E = [OH⁻] − [H⁺] (mol/L, Kw = 1e-14, 25 °C) linearly by volume.
- pH = −log10[H⁺] with [H⁺] = (−E + √(E² + 4Kw))/2.
- This is exact for fully dissociated acids and bases with no buffering, so it reproduces the real, very steep curve near pH 7. Mixing 1 % excess of 0.1 M acid into 0.1 M base gives pH ≈ 3.3; the teaching curve stays near 7.
- **Limitation:** weak acids and bases (acetic acid, ammonia, carbonate, phosphate) are treated as strong ones with the same pH. Real buffered solutions need much more reagent to move pH than the model predicts.

**Material streams** (`core/materials.js`)
- A fluid sets pH, cp and temperature only. `PROPS` lists every property a source carries; a new one needs a row there, a library value and engine support.
- Design values (`dF`, `dP`, `dT`), the custom fluid name and the product destination are never read by the engine.
- Gases use the same balances with 1 kg per litre, so their heat duties are not realistic.
- Not modelled:
  - density
  - viscosity
  - concentrations of substances that LoopLab does not know
  - heat of neutralisation or dilution
  - reactions outside the stirred reactor (the reactor is described in CHEMISTRY_MODEL.md)
  - gas release
- Hazard notes are reference text only.

## 6. Instruments  (`instruments/transmitters.js`, `core/faults.js`)

### Transmitter output

- A transmitter measures the true value at its target (a vessel, junction or pipe).
- A transmitter can have three values of its own. They are 0 unless set, or unless Model options › Measurements is Real (0.2 % noise on all, 10 s dead time on analysers). They act in this order:
  - dead time: the reading is the true value of that many seconds ago
  - noise: white, normally distributed, a new value every 0.1 s step, given as 1 σ in % of the range
  - damping: first-order filter with that time constant
- Instrument faults then turn this value into the **measured** value:
  - frozen
  - drift
  - noise
  - signal loss
  - out of range
  - calibration error
  - wrong range
- The output is % of span, like a 4–20 mA signal.

### Alarms

- HH/H/L/LL limits.
- 2 s on-delay; 1 % of span deadband on clear.

### What uses the measured value

- Every controller, trip and alarm uses the **measured** value, never the true one. A failed transmitter can therefore defeat a control loop or a trip, as it can in a plant.
- Instructors and exam objectives can see the true value.

### Not modelled

- Sensor dynamics other than dead time and first-order damping.
- Drifting or coloured noise; real noise is often slower than white noise and harder to filter.
- Dead time in the process itself (pipes are mixed volumes). Put it on the transmitter.
- Signal quantisation.

## 7. Control blocks  (`control/pid.js`, `control/signal-blocks.js`)

### PID

- Positional form, working in % of span.
- **Action:** reverse or direct.
- **Anti-windup:** back-calculation; when OP saturates, I is reset so OP sits exactly at the limit.
- **Derivative:** on PV, through a first-order filter with T_f = T_d/10 (added in 2.0; no v1 example uses derivative).
- **Modes:**
  - MAN, with bumpless transfer: I tracks and SP tracks PV
  - AUTO
  - CAS, with SP from the primary
  - IMAN: the primary follows the secondary while the secondary is not in CAS, or while the final element is tripped
- **Bad PV:** the controller sheds to MAN.

### Other blocks

| Block | Behaviour |
|---|---|
| Ratio | output = input × ratio, in % of span |
| Sum / difference | in % of span |
| Selectors | high or low select |
| Gain / bias | output = k × input + b |
| Lead–lag | first-order lead–lag, for dynamic feedforward |
| Split range | input below 50 % opens output A, above 50 % opens output B |
| HIC | manual loader: a fixed output set by the operator |
| Trips | 1 s on-delay; optional latch and bypass; act on the measured value |
| ESD | manual |

- Ratio and sum work in % of span, not engineering units, so a ratio set on spans differs from a mass ratio unless the spans are chosen to match.

### Final elements

| Element | Behaviour |
|---|---|
| Control valve | follows its signal, at its stroke time with the dynamic model |
| XV | on/off |
| Check valves and orifices | always open |
| Trip demand | drives the valve to its fail position (FC/FO) and stops pumps and heaters |

## 8. Safety and abnormal states

Detected and alarmed:
- overflow
- boiling
- drum rupture
- relief lifting or burst
- pump trip
- dry run
- bad PV
- out-of-range transmitter
- trips

NaN/∞ guards keep one bad value from spreading. The engine stops with a visible message instead of failing silently.

## 9. What conclusions are valid

**Supported:**
- Comparing control strategies on the same sheet (feedback vs. feedforward, cascade, ratio, override).
- The effect of tuning (Kc, Ti, Td) and of valve characteristics and sizing on loop behaviour.
- Recognising instrument and equipment failures from trends and alarms.
- How safety layers interact with control, including a failed transmitter defeating a trip.
- With the square-root and strong-acid models: realistic valve gain curves and the extreme sensitivity of pH control near neutrality.

**Not supported:**
- Absolute numbers for a real plant: line sizes, pump selection, relief loads, heat duties, reagent consumption.
- Anything that depends on reverse flow, transient pressure surges, two-phase flow or buffering. Reaction kinetics only for the three reactions in the list, within their data ranges, and with the reactor assumptions named in CHEMISTRY_MODEL.md.
- Safety-integrity (SIL) verification of any kind.
