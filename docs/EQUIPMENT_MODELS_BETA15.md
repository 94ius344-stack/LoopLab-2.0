# Equipment added in 2.0.0-beta.15

© 2026 Nour Mustafa. All rights reserved.

The distillation column has its own document (`docs/COLUMN_MODEL.md`), tank shapes theirs (`docs/VESSEL_SHAPES.md`).
This page covers the tubular reactor, the cooling tower and four control blocks.

## How the list was chosen

LoopLab's library was compared with the kinds of equipment and blocks that process simulators (for example DWSIM and
Aspen HYSYS Dynamics) and control block sets (Simulink, DCS function blocks) commonly offer. These are items a
process-control trainee meets in most courses and that LoopLab lacked:

| Item | Why it matters for control | In LoopLab before |
|---|---|---|
| Plug-flow (tubular) reactor | Hot spots, distributed parameters, transport lag, the classic contrast with the stirred reactor | Only the stirred reactor |
| Cooling tower | The utility behind most cooling water; fan control, approach to wet bulb, blowdown and cycles of concentration | Cooling water was a fixed source |
| Dead time | First-order-plus-dead-time process models, Smith predictor exercises, tuning rules that need θ | Only the transmitter's own delay |
| Signal generator | Step, sine and PRBS tests for process identification and frequency response | Only hand stations and events |
| On/off controller | Thermostats and level switches: limit cycles, dead band versus switching rate | Only the PID |
| Rate limiter | Ramped set points and valve slew limits, common in DCS function blocks | None |

## Tubular reactor (type `pfr`, `src/equipment/pfr.js`)

Inline equipment: it sits in a line like a heat exchanger. The tube (nt tubes, diameter d, length L, liquid full) is
split into N cells in series (2 to 40, default 20), the tanks-in-series picture of plug flow (Levenspiel, Chemical
Reaction Engineering, 3rd ed., ch. 14). Each cell has the concentrations of every substance on the sheet, its heat
content, heat capacity, pH variable and tracer. The reactions are the stirred reactor's (`core/reactions.js`), with
the same rate data and heats.

Cooling: a shell with cooling water in counter-current, flow Fcmax × cw % (signal or slider), inlet Tcw, shell volume
Vs split into N cells. Heat transfer U × area per cell. The cooling water stops with the cooling-water utility.

Numerics: Bogacki–Shampine 3(2) with step control, as in the stirred reactor. One engine step of 0.1 s takes
0.04 to 0.09 ms on the development PC.

Measured: outlet temperature, hot-spot temperature and position, conversion of the key reactant (inlet to outlet at
this moment), heat made by the reaction, heat to the cooling water, cooling-water outlet temperature, residence time.
A temperature transmitter attached to the tube reads the hottest point (a multipoint thermocouple).

Checked (`tests/pfr.test.js`):
- With no reaction, liquid-side heat, transferred heat and water-side heat agree to 0.1 %.
- Saponification (second order, isothermal): conversion equals the tanks-in-series solution
  c_i = (−1 + √(1 + 4kτc_{i−1}))/(2kτ) to 0.001 % for N = 5 and N = 40, and stays just below ideal plug flow.
- Sodium and acetate balances close to 1e-6 mol/L.
- Thiosulfate oxidation with no cooling: the temperature rise equals c·X·(−ΔH)/cp within 0.05 K; the reaction heat
  equals F·c·X·(−ΔH).
- A tracer step reaches the outlet around one residence time later.

Not modelled: boiling in the tube (it is assumed to be under enough pressure; the panel warns above 95 °C), axial heat
conduction, radial gradients, wall heat capacity, fouling, pressure drop that depends on viscosity (the tube is a fixed
flow coefficient G). In the pH model "eq" the heat of the instant acid/base reactions is taken from their ΔH.

Example: "Tubular reactor with a hot spot" (library, Reaction). The hot-spot controller sets the cooling water.

## Cooling tower (type `ctower`, `src/equipment/ctower.js`, `src/physics/psychrometrics.js`)

A mechanical-draft tower with its basin. Warm water enters at the top, the basin works like an open tank (level,
mixing, outlet by its head, make-up inlet), the fan speed is a signal or a slider and stops without electrical power;
with the fan off a natural draft of nat % (default 10 %) remains.

Fill: effectiveness–NTU method for wet cooling towers (Jaber and Webb, J. Heat Transfer 111, 1989) with Merkel's
air-enthalpy driving force. Tower characteristic KaV/L = c·(L/G)^−n, defaults c = 1.3, n = 0.6 (Merkel; typical
values from the cooling tower literature, adjustable). Moist air: saturation pressure from the Antoine constants
LoopLab uses for water, humidity ratio 0.622·p/(P − p), enthalpy 1.006·T + W·(2501 + 1.86·T) kJ/kg dry air,
humidity from dry and wet bulb by the ASHRAE psychrometric equation. The air leaves saturated; the change in humidity
is the evaporation. Salts stay behind, so they concentrate in the basin. Drift is drift % (default 0.02 %) of the
water and carries its salts.

Checked (`tests/ctower.test.js`): saturation humidity at 25 and 40 °C and saturated enthalpy at 25 °C against ASHRAE
table values; humidity at 30 °C dry bulb, 21 °C wet bulb against the psychrometric chart; the fill's energy balance
to 1e-6 kW; evaporation 0.12 to 0.2 % of the water per kelvin of range (the usual rule of thumb is 0.15 to 0.18);
basin temperature equals the fill outlet at steady state; water balance (out = in − evaporation − drift); salt
concentration c_in·L/(L − E); a slower fan gives warmer water; no power leaves only natural draft.

Not modelled: fill fouling, icing, plume, recirculation of exhaust air, wind, evaporation from the basin surface,
heat from the fan motor.

## Control blocks (`src/control/signal-blocks.js`)

All signals are % of span, as for the other blocks.

| Block | Ports | Behaviour |
|---|---|---|
| Dead time (`dead`) | in → out | Output is the input of td seconds ago (0 to 500 s), linear between samples; until td has passed, the first input. |
| Rate limiter (`rlim`) | in → out | Output follows the input at no more than up %/s rising and dn %/s falling. |
| Signal generator (`wave`) | out | Bias b ± amplitude A: sine, square or triangle of period P; a step of A at t0; or a pseudo-random binary sequence (7-bit maximum-length shift register, 127 pulses, shortest pulse P). Clamped to 0–100 %. |
| On/off controller (`onoff`) | pv → out | Two-position control with a dead band, set point and band in the units of the measurement. "Heating" (reverse) switches on below SP − band/2 and off above SP + band/2; "cooling" the other way. Counts its switchings. Needs a set point before it acts. |

Dead time and rate limiter pass on the engineering range of what feeds them, so a PID can use them as its PV.

Checked (`tests/signal-blocks.test.js`): exact delay, bounded memory on long runs, slope of the rate limiter in both
directions, sine, square, triangle and step values at chosen times, the PRBS has 64 high pulses of 127 and repeats
after 127, an on/off controller keeps a heated tank within its band and switches less often with a wider band.
