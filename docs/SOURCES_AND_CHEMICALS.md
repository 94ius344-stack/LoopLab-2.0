# LoopLab 2.0: Sources and Chemicals, UI and Specifications

© 2026 Nour Mustafa. All rights reserved.
Taken from the code as of 2026-12-10: `src/core/chemicals.js`, `src/ui/library.js`, `src/core/types.js`, `src/ui/inspector.js`, `src/physics/*`, `src/core/constants.js`, `src/core/models.js`, `src/ui/help.js`.

---

## 1. Where they appear in the UI

**Equipment panel (palette)** has two relevant sections:

| Section | Items |
|---|---|
| **SOURCES** | Feed, Product, Steam, Cool. water, Flare, Drain |
| **CHEMICALS** | Mix tank, plus 25 chemical feeds (Water … Oil) |

Related items in other sections:
- **MOVERS:** Dosing pump.
- **SENSORS:** pH transmitter, Comp. transmitter.
- **CONTROL:** pH ctrl.

**Adding a source.** Click or drag the palette item onto the canvas. Feeds have one outlet port and products one inlet port. Hold **Ctrl** to show the ports, then drag port to port. Releasing a wire on empty canvas creates a product (or a feed, when the wire is dragged backwards from an inlet).

**Symbol.** A feed or product is drawn as an arrow-shaped pentagon. The palette icon shows a short label (e.g. `HCl`, `NaOH`, `STM`). On the canvas the symbol shows the tag (e.g. `HCL-1`, `CS-1`). The tag prefix comes from the chemical's `pre` field.

**Properties panel, Build mode (design settings):**
- **Fluid:** a drop-down of "Custom" plus the 25 chemicals, shown as "Name (formula)". Choosing one sets pH, cp, supply temperature and the icon label.
- Under the Fluid drop-down, a note shows group · pH · cp · **hazard** and the sentence "The simulation uses pH, cp and temperature; density and reactions are not modelled."
- **Type:** Fixed flow or Pressure.
- **More…:** pH (step 0.5), Comp. x (step 0.1), cp kJ/kg·K (step 0.1).
- Editing pH or cp by hand so it no longer matches the chemical switches the Fluid back to "Custom". The data stays honest: a feed never claims to be HCl with a different pH.

**Properties panel, operating values (Build and Run):**
- Feed: **Flow L/s** in Fixed-flow mode or **Supply barg** in Pressure mode, plus **Temp °C**.
- Product: **Back press. barg**.

**Run-mode faceplate:**
- Feed: FLOW (L/s), TEMP (°C), pH, and SUPPLY (barg) in pressure mode.
- Product: FLOW (L/s).

**Disturbances (Run › Disturbance, sandbox only):**
- Feeds accept step changes to F, P and T.
- Products accept step changes to P.

**Help › Chemicals and pH control** has a guide and a full table of the chemicals (name, formula, pH, cp, hazard), generated from the same data, so it cannot drift from the code.

**Example:** "Neutralisation with a dosing pump" (Chemical dosing, `src/scenarios/chem-examples.js`).

---

## 2. Source units: specifications

### 2.1 Feed (`type: feed`, tag prefix `FD`, default tag `S-n`)
Defaults: `mode P, P 3 barg, F 5 L/s, T 20 °C, pH 7, x 0, cp 4.18`.

| Mode | What the engine does |
|---|---|
| **Pressure (P)** | The feed is a constant-pressure boundary at P + 1.013 bar(a). Flow is set by the network (valves, pipes, pumps, downstream pressure). |
| **Fixed flow (F)** | The upstream pressure is set to 40 bar(a) and the segment flow is **capped at F L/s**. The feed delivers F unless the path is closed or too restrictive. It is an idealised flow source, not a pump. |

Each feed's stream carries these properties: **T**, **pH** (as an internal concentration `c`), **composition x** (0–1, shown as %) and **cp**.

### 2.2 Product (`type: product`, prefix `PR`)
- A constant back-pressure sink at P + 1.013 bar(a). Default P = 0 barg (atmospheric).
- It shows the flow it receives.

### 2.3 Preset sources

| Palette | Type | Preset | Notes |
|---|---|---|---|
| Feed | feed | Fixed flow, 2 L/s | general inlet |
| Product | product | 0 barg | general outlet |
| Steam | feed | Pressure 10 barg, 180 °C, tag STM | **treated as a hot liquid stream**; no condensation or latent heat (see §6) |
| Cool. water | feed | Pressure 4 barg, 25 °C, tag CWS | utility supply |
| Flare | product | 0 barg, tag FLR | label only; no combustion |
| Drain | product | 0 barg, tag DRN | label only |

### 2.4 Chemical feeds
Every chemical palette item is a **Pressure-mode feed at 3 barg** with the chemical's pH, cp and temperature, its tag prefix and its icon.

### 2.5 Chemical-dosing companions

| Item | What it is |
|---|---|
| **Dosing pump** | Positive-displacement pump, rate 2 L/s at 100 %. Flow is proportional to speed/OP. Tag P. |
| **Mix tank** | Tank drawn as a reactor, heater off, tag TK. Gives the residence time a pH loop needs. |
| **pH ctrl** | PID with SP = 7, tag AIC. Choose reverse or direct action according to the reagent (see help). |
| **pH transmitter** | Analyser AT measuring pH. Range fixed at 0–14. |
| **Comp. transmitter** | Analyser AT measuring x, 0–100 %. |

---

## 3. Chemical library: the 25 chemicals

What the engine uses: **pH, cp, T**. Formula, group and hazard are information only.

| # | Chemical | Formula | Group | pH | cp kJ/kg·K | Supply T °C | Hazard note | Icon / tag |
|---|---|---|---|---|---|---|---|---|
| 1 | Water | H₂O | Water & utilities | 7 | 4.18 | 20 | — | H2O / W |
| 2 | Demineralised water | H₂O | Water & utilities | 7 | 4.18 | 20 | — | DMW / DMW |
| 3 | Hot water | H₂O | Water & utilities | 7 | 4.19 | 80 | Hot surface / scald risk | HW / HW |
| 4 | Acidic waste water | — | Water & utilities | 3.5 | 4.15 | 25 | Irritant | AWW / AWW |
| 5 | Alkaline waste water | — | Water & utilities | 10.5 | 4.15 | 25 | Irritant | KWW / KWW |
| 6 | Hydrochloric acid 10 % | HCl | Acids | 1 | 3.47 | 20 | Corrosive | HCl / HCL |
| 7 | Sulfuric acid 10 % | H₂SO₄ | Acids | 0.8 | 3.89 | 20 | Corrosive | H2SO / SA |
| 8 | Nitric acid 10 % | HNO₃ | Acids | 0.9 | 3.85 | 20 | Corrosive, oxidiser | HNO3 / NA |
| 9 | Phosphoric acid 10 % | H₃PO₄ | Acids | 1.6 | 3.90 | 20 | Corrosive | H3PO / PA |
| 10 | Acetic acid 5 % | CH₃COOH | Acids | 2.4 | 4.05 | 20 | Irritant | AcOH / AA |
| 11 | Carbonated water (CO₂) | H₂CO₃ | Acids | 4.5 | 4.17 | 15 | — | CO2 / CO2 |
| 12 | Caustic soda 10 % | NaOH | Bases | 13 | 3.65 | 20 | Corrosive | NaOH / CS |
| 13 | Potassium hydroxide 10 % | KOH | Bases | 13 | 3.70 | 20 | Corrosive | KOH / KOH |
| 14 | Lime slurry | Ca(OH)₂ | Bases | 12.4 | 3.90 | 20 | Irritant, abrasive slurry | LIME / LM |
| 15 | Ammonia solution 10 % | NH₄OH | Bases | 11.6 | 4.30 | 20 | Corrosive, toxic vapour | NH3 / AM |
| 16 | Soda ash 10 % | Na₂CO₃ | Bases | 11.6 | 3.80 | 20 | Irritant | SASH / SAS |
| 17 | Sodium hypochlorite 12 % | NaOCl | Salts & solutions | 12 | 3.80 | 20 | Corrosive, oxidiser | OCl / HYP |
| 18 | Brine 20 % | NaCl | Salts & solutions | 7 | 3.30 | 20 | — | NaCl / BR |
| 19 | Calcium chloride brine 25 % | CaCl₂ | Salts & solutions | 8 | 2.90 | −10 | Irritant | CaCl / CB |
| 20 | Ferric chloride 40 % | FeCl₃ | Salts & solutions | 1.5 | 2.90 | 20 | Corrosive (coagulant) | FeCl / FC |
| 21 | Aluminium sulfate 8 % | Al₂(SO₄)₃ | Salts & solutions | 3 | 3.80 | 20 | Irritant (coagulant) | ALUM / ALS |
| 22 | Ethylene glycol 50 % | C₂H₆O₂ | Solvents & organics | 7 | 3.28 | 20 | Harmful if swallowed | MEG / GL |
| 23 | Ethanol | C₂H₅OH | Solvents & organics | 7 | 2.44 | 20 | Flammable | EtOH / ET |
| 24 | Methanol | CH₃OH | Solvents & organics | 7 | 2.53 | 20 | Flammable, toxic | MeOH / ME |
| 25 | Light hydrocarbon oil | — | Solvents & organics | 7 | 2.00 | 40 | Flammable | OIL / OIL |

Added in 2.0.0-beta.12, group Acids: Dilute hydrochloric acid (HCl 0.1 mol/L, pH 1, cp 4.18, 25 °C, Irritant, DHCl / DHA) and Dilute sulfuric acid (H₂SO₄ 0.05 mol/L, pH 1, cp 4.18, 25 °C, DH2S / DSA). These two carry a composition, so their pH follows from it and they neutralise NaOH. The other acids and bases in the table carry only a pH value.

Data sources added in 2.0.0-beta.12:
- CODATA Key Values for Thermodynamics (Cox, Wagman, Medvedev, 1989): formation enthalpies of H₂O(l) and OH⁻(aq) for the heat of neutralisation. Published reference values; numbers only are used.
- Sodium chloride solubility 35.96 g/100 g water at 25 °C: PMC11079913, table 1 (open-access article in PubMed Central). Numbers only are used.
- A textbook neutralisation value was used for comparison only; no value was taken from it.

Choosing a chemical from the palette sets T to the chemical's supply temperature. Switching an existing feed's Fluid in Properties also sets T.

---

## 4. How the engine uses these values

### 4.1 Temperature and heat capacity
- Every stream carries T and cp. Mixers, junctions and tanks mix T by an **energy balance** (flow × cp weighting) when the inflow cps differ. The mixed cp is flow-weighted.
- Heaters and furnaces raise T by Q / (cp·F); a low-cp fluid heats faster.
- Exchangers use each side's own cp (ε-NTU).
- **Density is taken as 1 kg/L for every fluid**, so cp acts per litre as well as per kilogram.

### 4.2 pH: two models, chosen per project (Simulation › Model options)

| Model | Internal variable | Behaviour | Default for |
|---|---|---|---|
| **Smooth** (v1) | c = 0.5·sinh((pH − 7)/2), mixed linearly by flow | Titration-like S-curve, **gentler than a real strong acid/strong base titration** | Every project saved before the option existed, all built-in examples, lessons and exams |
| **Strong acid/base** | E = [OH⁻] − [H⁺] in mol/L, mixed linearly; pH from E with water's Kw = 10⁻¹⁴ | The real, very steep curve near pH 7. No buffering. | Optional |

A pH transmitter reads pHOf(c) of the stream, tank or junction it is attached to, with a range of 0–14.

### 4.3 Composition x
A generic tracer (0–1), mixed by flow and read by a Comp. analyser. It has no chemical meaning.

### 4.4 Hydraulics
- Every fluid flows like water: same valve and pipe law, no viscosity, no density.
- In the square-root valve model, a segment touching a drum or containing a compressor is treated as gas; the fluid choice plays no part in that.

---

## 5. Honest limits: what a student should NOT conclude

1. **Not modelled:** density, viscosity, reactions outside the stirred reactor (see CHEMISTRY_MODEL.md), heat of neutralisation, heat of dilution, gas release, buffering, solubility and freezing or boiling points of solutions. The CaCl₂ brine at −10 °C and the oil at 40 °C differ only in T and cp.
2. **The pH numbers are representative, not measured.** The "10 %" in a name does not set a concentration in the model.
   - In the **smooth** model, equal flows of HCl (pH 1) and NaOH (pH 13) mix to exactly pH 7. Real 10 % HCl (≈ 2.7 M) and 10 % NaOH (≈ 2.5 M) would not be exactly stoichiometric.
   - In the **strong** model, pH 1 means 0.1 M acid, much more dilute than real 10 % HCl. Reagent ratios found in LoopLab do not transfer to a real plant.
3. **Weak acids and bases behave like strong ones.** Acetic acid, carbonated water, ammonia, soda ash, phosphoric acid and the coagulants are given only a pH; there is no pKa or buffering, so their titration curves are wrong in shape.
4. **Steam is a hot liquid.** The Steam source has no latent heat, so a steam heater fed from it under-represents real duty. Exchanger performance with a steam feed is only indicative.
5. **Hazard notes are reference text.** They drive no simulation behaviour, alarm or interlock.
6. **Fixed-flow feeds are ideal.** They deliver the set flow against any downstream pressure below 40 bar(a), unlike a real pump.

---

## 6. Problems found while writing this report

1. **The Help text is out of date** (`src/ui/help.js`, `chemHelp`). It still says "Vessels and exchangers still use water's cp" and describes only the smooth pH model. Since the finalization pass, vessels, junctions and exchangers carry cp, and a strong acid/base model exists. The text needs correcting.
2. **The Steam source is misleading** for the reason in §5.4. Rename it "Hot water / steam (liquid model)" or add a note in its Properties, like the chemical note.
3. **pH transmitter range is fixed at 0–14.** Fine for training; worth stating in Properties.
4. **No concentration field.** The name says "10 %" but nothing in the engine uses it. Either drop the percentages from the names, or add a note that they are labels only (the help already says pH values are representative).

---

## 7. Summary in numbers

| | |
|---|---|
| Source presets | 6: Feed, Product, Steam, Cool. water, Flare, Drain |
| Chemical feeds | 25 in 5 groups: 5 water and utilities, 6 acids, 5 bases, 5 salts and solutions, 4 solvents and organics |
| Dosing companions | 5: dosing pump, mix tank, pH controller, pH and composition analysers |
| Properties the engine uses from a chemical | 3: pH, cp, supply T |
| pH models | 2: smooth (v1 default) and strong acid/base (optional) |
| Built-in chemical example | 1: Neutralisation with a dosing pump |
