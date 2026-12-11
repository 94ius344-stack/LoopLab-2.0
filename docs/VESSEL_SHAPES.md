# Tank shapes and closed tanks

© 2026 Nour Mustafa. All rights reserved.

Added in 2.0.0-beta.15. Code: `src/core/vessel-shape.js` (geometry), `src/equipment/tank.js` (model).
Tests: `tests/vessels.test.js`.

## Shapes

A tank (type `tank`) has a shape, `p.shape`. Every shape uses the same tank model: perfect mixing, heater, boiling,
overflow, chemistry. Only the link between volume, liquid height and level changes.

| Shape | Settings | Volume at liquid height h |
|---|---|---|
| Upright cylinder (`v`, the v1 tank) | area A, height H | A · h |
| Horizontal cylinder (`h`) | diameter D = H, length L | L · (R² acos((R − h)/R) − (R − h) √(2Rh − h²)), R = D/2 |
| Sphere (`s`) | diameter D = H | π h² (3R − h) / 3 |
| Cone bottom (`c`) | area A, height H, cone height hc | A hc/3 · (h/hc)³ in the cone; A hc/3 + A (h − hc) above |

The horizontal cylinder is the circular segment times the length, the sphere the spherical cap: both are standard
geometry. The cone is a right circular cone under the cylinder, so the area at height h is A (h/hc)².

Level is the liquid height as a percentage of the vessel height, as a level transmitter (differential pressure or
radar) reads it. For the upright cylinder this is the same as volume over full volume, computed with exactly the v1
expression, so every existing project, lesson and exam gives the same numbers (the v1 fingerprint is unchanged).

Consequences a trainee sees:
- In a horizontal or spherical tank a steady inflow moves the level fast near the bottom and the top and slowly near
  the middle, where the surface is widest. A level controller tuned at 50 % is more aggressive at 10 % or 90 %.
- In a cone-bottom tank the level rises fast while the cone fills.
- The bottom pressure (and so the flow out by gravity) follows the liquid height, 0.0981 bar per metre of water.

Volume found from a level uses the inverse: in closed form for the cone, by bisection (50 steps, well below
1 µm) for the horizontal cylinder and the sphere.

## Closed tank with a gas blanket

`p.closed` with `p.Pb` (barg, −0.5 to 10): the gas space is held at Pb by a blanketing regulator (nitrogen padding in
and venting out), so the gas pressure does not change with the level. Pb is added to the pressure of every nozzle,
outlets and inlets. A pressure transmitter on the tank reads Pb plus the liquid head at the bottom.

The liquid boils at the boiling point of water at PATM + Pb (`boilAt` in `physics/water.js`), with the latent heat at
that temperature; an open tank still boils at 100 °C as before. Under 1 barg it boils at about 120 °C.

## Not modelled

- The regulator itself: the blanket pressure is held exactly; gas used for padding and vented gas are not counted.
- Volume of the dished heads of a horizontal tank (flat ends assumed).
- Nozzles moved by the user sit on the symbol frame of the tank; for round shapes the drawing does not extend the
  pipe to the shell. This is drawing only.
- Vapour pressure of substances other than water in a closed tank.
