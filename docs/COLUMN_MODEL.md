# Distillation column model

© 2026 Nour Mustafa. All rights reserved.

Added in 2.0.0-beta.15. Code: `src/equipment/column.js` (the column) and `src/physics/vle.js` (vapour–liquid
equilibrium). Tests: `tests/column.test.js`. Example: "Ethanol–water distillation column" in the example library.

## What it is

A tray column with a reboiler at the bottom and a total condenser with a reflux drum at the top. One unit on the sheet:

| Port | Kind | Meaning |
|---|---|---|
| feed | liquid in | enters the feed tray `nf` |
| dist | liquid out | distillate, from the reflux drum |
| bot | liquid out | bottoms, from the sump |
| qr | signal in | reboiler duty, % of `Qmax` |
| rr | signal in | reflux flow, % of `Rmax` |
| qc | signal in | condenser cooling, % of `Qcmax` (0 when the cooling-water utility is lost) |

Without a wired signal the slider in the properties panel sets the value.

## Stages

Stages, top down: 0 the reflux drum, 1 … N the trays, N + 1 the sump. Each stage holds liquid (moles of water and of
every substance on the sheet) and a temperature. Vapour holds nothing: in each step it is worked out from the bottom up,
so vapour leaving a stage reaches the stage above in the same step. The step is split in substeps of 0.05 s.

Tray hydraulics: liquid leaves a tray over its weir by the Francis formula, Q = 1.84 · lw · how^1.5 (m³/s), where how is
the clear liquid height above the weir. The weir is 0.73 · D long; 80 % of the column area is active. A full sump, or a
tray whose clear liquid reaches the tray spacing `ts`, takes no more liquid from above: the liquid backs up, and the
column reports it.

## Energy balance of a stage

Liquid, vapour and feed come in; in the sump also the reboiler duty. All vapour coming in first condenses into the
liquid. If the stage then lies above its bubble point at its pressure, the surplus heat boils off vapour at the bubble
point. Below the bubble point the vapour stays condensed. A cold column therefore warms up tray by tray from the bottom,
as a real one does at start-up. The feed brings its heat at its own temperature and heat capacity (steam in the feed
included). The sensible heat of vapour is neglected.

## Separation

Vapour leaving a tray follows the Murphree efficiency E: y = y_in + E · (y* − y_in), with y* in equilibrium with the
tray liquid. The sump is an equilibrium stage. Water, ethanol and methanol evaporate; every other substance stays in the
liquid, lowers the vapour pressure (ideal dilution: the boiling point rises) and leaves with the bottoms.

Equilibrium: y_i · P = x_i · γ_i · Psat_i(T), ideal vapour, no Poynting factor.

- γ: original UNIFAC (Fredenslund, Jones and Prausnitz 1975) with R, Q and the main-group parameters a_nm of the published
  revisions (Skjold-Jørgensen et al. 1979; Gmehling et al. 1982; Macedo et al. 1983; Tiegs et al. 1987; Hansen et al.
  1991; Wittig et al. 2003). Groups: water H2O; ethanol CH3 + CH2 + OH; methanol CH3OH. UNIFAC predicts from groups; it
  is not fitted to these mixtures.
- Psat: water, Antoine 8.07131 / 1730.63 / 233.426 (mmHg, °C), the set LoopLab uses for boiling up to 100 °C, used as one
  smooth curve also above 100 °C. Ethanol and methanol: NIST WebBook Antoine constants of Ambrose and Sprake (1970).
- Heat of vaporisation: water from `physics/water.js` (2257 kJ/kg at 100 °C, Watson exponent 0.38); ethanol and methanol
  from the NIST WebBook correlation of Majer and Svoboda (1985).
- Liquid heat capacity: NIST WebBook (water Shomate equation, Chase 1998; ethanol Pedersen et al. 1975; methanol Carlson
  and Westrum 1971 and Hough et al. 1950).

Checked against measured values (tests/column.test.js):

| Quantity | Model | Measured |
|---|---|---|
| Boiling point of water, 1.01325 bar | 100.00 °C | 100.0 °C |
| Boiling point of ethanol | 78.30 °C | 351.5 ± 0.2 K (78.35 °C), NIST |
| Boiling point of methanol | 64.55 °C | 337.8 ± 0.3 K (64.65 °C), NIST |
| Ethanol–water azeotrope | 0.894 mol/mol at 78.06 °C | 0.894 at 78.15 °C |
| ΔvapH ethanol at 351.5 K | 38.55 kJ/mol | 38.56 kJ/mol, NIST |

## Pressure, condenser, drum

The top pressure `Pt` (barg, 0.3 to 2.5 bar a) is set; each tray adds `dp`. The condenser condenses what its cooling can
take and cools the condensate `sub` K below its bubble point; vapour it cannot condense goes to the vent and is counted.
The pressure does not build up when the condenser cannot cope: the vent stands for that. Reflux is a flow drawn from the
drum; the distillate outlet has priority over the reflux, so the drum gives at most what it holds. Distillate and bottoms
leave by the head of liquid in the drum and the sump, as from a tank: a valve or a pump behind them sets the flow.

## Measurements

Points (events, assignment objectives): top, control-tray and bottom temperature, drum and sump level, alcohol in the
distillate and the bottoms (ethanol + methanol, mol %), reboiler and condenser duty, boil-up, reflux, F-factor, vented
amount. A transmitter on the column has a "Where on the column" setting: reflux drum, top tray, control tray or sump.

## Not modelled

- Entrainment, weeping and the loss of efficiency near flooding. The vapour load is reported as an F-factor
  (u · √ρv at the top); above 2.5 Pa^0.5 the column says it is near flooding, but the efficiency stays E.
- Pressure that builds up when the condenser is overloaded (the vapour is vented instead).
- Reactions on the trays; foaming; heat loss through the shell.
- Volumes use 1 kg/L like every stream in LoopLab, so liquid rich in alcohol takes about a fifth less room than in reality.
- Only water, ethanol and methanol evaporate.
- Feeds in LoopLab hold at most 10 mol/L of a substance (about 46 % ethanol by mass); the column itself has no such limit.
