# Chemistry in LoopLab: the model as built

© 2026 Nour Mustafa. All rights reserved.

This describes what was built in 2.0.0-beta.11. The research and the proposal before it are in CHEMISTRY_RESEARCH.txt. Where the build differs from the proposal, this file says so.

## 1. What is modelled

### Substances
- 17 substances, in `src/core/substances.js`: ethyl acetate, sodium hydroxide, sodium acetate, ethanol, sodium thiosulfate, hydrogen peroxide, sodium trithionate, sodium sulfate, cyclopentadiene, cyclopentenol, cyclopentanediol, dicyclopentadiene, sodium chloride, glycerol, ethylene glycol, sucrose, urea.
- Each has a formula, a PubChem CID, and a molar mass calculated from IUPAC atomic weights. A test compares these molar masses with the values PubChem lists.
- Density, viscosity and boiling point are not used by the simulation. The editor says so and does not show values for them.
- Water is the solvent. It is not tracked as a substance.

### Streams, pipes and vessels
- A material stream may carry a composition, in mol/L of solution, for example `naoh:0.1`.
- Pipes, tees, mixers and tanks mix concentrations by volume, with 1 kg/L as everywhere in LoopLab.
- A tank starts as water. In Build mode it can also start with a stored composition (`comp0`).
- Sheets without any composition calculate no concentrations, so old projects run exactly as before.

### Reactions
The reactions are stored as data in `src/core/reactions.js`. Each step has stoichiometry, reaction orders, k0, Ea, ΔH and a source.

| Reaction | Data for | Heat | Source of the constants |
|---|---|---|---|
| Ethyl acetate + NaOH (saponification) | 17 to 32 °C, up to 0.1 mol/L | not included: no reliable value was found | measured rate constants, fitted |
| 2 Na₂S₂O₃ + 4 H₂O₂ (thiosulfate oxidation) | 20 to 60 °C, up to 2.2 mol/L | −586.2 kJ per mol thiosulfate | published kinetics in dilute solution |
| Cyclopentadiene → cyclopentenol, with two side reactions | 100 to 140 °C, up to 5.7 mol/L | +4.2, −11.0, −41.85 kJ/mol | published control benchmark, not measurements |

A test checks that every step balances atom by atom and that every value names its source. The full references are in CHEMISTRY_RESEARCH.txt.

### Stirred reactor (unit type `cstr`)
- Three feed nozzles, one outlet, a jacket (jin and jout) and a stirrer. The gas space holds a set pressure.
- Contents are kept as amounts of each substance and as heat. Material and heat are therefore conserved by construction.
- **Zones.** The research proposed two fixed zones, feed and bulk. The build uses a stirred bulk plus one pool for each feed nozzle. A pool is liquid that came in through that nozzle and is not mixed in yet.
  - Reactants in different pools do not meet. So with the stirrer stopped, the reaction slows down by itself.
  - When the stirrer restarts, the pools mix in and the stored reactants react.
  - The reaction has no artificial factor for the stirrer.
- **Mixing.** A pool empties into the bulk at the rate N/tmix + 1/STILL. N is the stirrer speed (0 to 1), and STILL is 1800 s.
- **Jacket.** The jacket is a mixed volume with its own heat balance. Its water never reaches the contents.
- **Heat transfer.** UA is proportional to the bulk level. Half of the heat resistance is the liquid film at full speed. The film coefficient follows N^(2/3), but not below 10 %. A dirty jacket lowers UA to the share set by the fault.
- **Boiling.** Above the boiling point of water at the set pressure, water evaporates and holds the temperature.
- **Rate law.** r = k0·exp(−Ea/RT)·Π c^ord.

### Quality and "Why?"
- Conversion, yield and selectivity are calculated from the reactor contents. They are not set by the scenario.
- **Why?** in Properties explains the present state from the calculated values. It covers:
  - which reactant runs out;
  - a short residence time;
  - no cooling water;
  - a stirrer that is stopped;
  - the temperature, or whether the reaction makes no heat;
  - side reactions;
  - whether the reactor is outside the range of the data.
  
  It describes the state and never gives the solution. A test checks that it uses no advice words.

## 2. Operating points used in the content

| Plant | Feeds | Result |
|---|---|---|
| Cooled Reactor (example) | thiosulfate 1 mol/L at 0.3 L/s; peroxide 2 mol/L at ratio 1; 500 L at 67 %; TIC-104 at 50 °C; cooling water 15 °C | 50 °C, 92 % conversion. Reaction 160 kW, jacket 86 kW, feed 74 kW. |
| Same plant, cooling water lost | — | TSHH-106 trips at 65 °C and the peak is about 68 °C. With the trip bypassed the reactor passes 75 °C and reaches about 85 °C in 40 min. |

The research used 0.8 and 1.6 mol/L. The build uses 1 and 2 mol/L, which are still inside the data (up to 2.2 mol/L).

Everything above 60 °C is outside the thiosulfate data. In that range hydrogen peroxide also decomposes and forms oxygen, and that is not modelled. The runaway figures above 60 °C therefore show the trend of the equations. They are not a prediction for a real reactor.

## 3. Numerics
- The engine step is 0.1 s (explicit Euler), as everywhere in LoopLab. Feed, outlet and jacket flow are constant during one step.
- Inside one step, reaction, mixing and heat transfer use the Bogacki–Shampine 3(2) method. The method shortens its own steps until the estimated error is below these tolerances:
  - 1e-4 K for temperature;
  - 1e-7 mol/L for concentration;
  - plus 1e-5 relative.
- Runge–Kutta methods keep linear balances exactly, so the step control loses no material.
- A test halves the engine step and gets the same transient.

## 4. How it was checked, and what that means

| Check | Kind of reference |
|---|---|
| Atom balance of every step; molar masses against PubChem | independent data |
| Saponification speeds at 17, 22 and 32 °C within 5 % | the same measurements the constants were fitted to: a consistency check, not validation |
| Insulated thiosulfate reactor ends near 52 °C (measured); the model, not fitted to it, gives 51 to 53 °C | independent measurement; start-up conditions were not fully confirmed |
| Saponification conversion against the analytic quadratic of an ideal stirred tank | same equations, solved by hand |
| Cyclopentenol steady state against the three rate equations solved by hand | same equations |
| Start-up, loss of cooling and feed stop against a separate Runge–Kutta program, within 0.6 °C | same equations, independent code |
| Material and heat close over feeds, pipes, reactor, product and jacket | conservation |
| Batch temperature rise = heat per litre / heat capacity | analytic |

The reactor is **not validated against plant measurements**. Most checks show that the code solves the equations it states. Only the 52 °C check compares the model with an independent experiment.

The assumptions that were not measured are:
- the mixing time and STILL;
- the film share of the heat resistance;
- the split into bulk and pools;
- no heat loss to the surroundings;
- volumes that add up;
- a heat capacity that does not change by reaction.

## 5. Additions in 2.0.0-beta.12

### Acid and base
- New substances: hydrogen chloride (HCl, CID 313) and sulfuric acid (H₂SO₄, CID 1118). Each substance has an acid-base value `ab`: NaOH +1, HCl −1, H₂SO₄ −2.
- Two instant reactions, as data in `INSTANT` in `src/core/reactions.js`: HCl + NaOH → NaCl + H₂O and H₂SO₄ + 2 NaOH → Na₂SO₄ + 2 H₂O. They run to completion wherever acid and base meet: junctions, tanks and the reactor zones.
- Heat: −55.815 kJ per mol water = ΔfH(H₂O, l) − ΔfH(OH⁻, aq) with H⁺(aq) = 0, from the CODATA Key Values (−285.830 and −230.015 kJ/mol). Measured values are about −57 kJ/mol; the difference is heat of dilution, not modelled.
- pH of a stream follows from the excess base E = Σ ab·c, with the strong acid / strong base formula. A stream without acid or base keeps the pH typed for it.
- Temperatures at a junction now mix as heat (Σ F·cp·T / Σ F·cp). With equal cp this equals the old volume mixing, so v1 results are unchanged.

### Solubility
- Sodium chloride: 35.96 g per 100 g water at 25 °C. The value is compared with the molality of the stream or tank; above it Checks and Properties give a note. No other substance has a value, and nothing precipitates.

### Own reaction
- One reaction per reactor, entered in the Advanced editor: 1 or 2 reactants, 1 to 3 products, orders 0 to 3, k0, Ea, ΔH, a temperature range and a source.
- Checks in this order: known substances, amounts, atom balance, name, orders, k0 up to 1e25, Ea up to 250 kJ/mol, |ΔH| up to 1500 kJ/mol, temperature range −20 to 250 °C, a source of at least 3 characters, and a rate that the 0.1 s step can follow.
- A reaction that passes runs exactly like a built-in one. It is shown as given by the user, and the checks say LoopLab has not checked its numbers. Files keep only known fields; a reaction that fails the checks on opening is dropped and counted.

### Guards
- After every step the engine reports values it had to repair (not a number, or an amount below −1e-9). The run stops and names the equipment and the time. No built-in plant or assignment needs a repair.

## 6. Compatibility
- Old projects contain no compositions and no reactor, so they take none of the new code paths.
- The 70 runs of the built-in examples and their experiments give results identical to the version before the chemistry work. This was compared step by step against a saved copy of the old engine.
- Project files gain optional fields (`comp`, `comp0`, the reactor parameters). Files without them open as before. Unknown substances in a file are dropped on import and counted.
