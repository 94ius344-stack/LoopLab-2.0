/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Every example the app offers: the 13 v1 examples (unchanged, used by the regression tests) + chemical examples + HAZOP examples. */
import { SCN } from "./examples.js";
import { CHEM_SCN } from "./chem-examples.js";
import { HAZOP_SCN } from "./hazop-examples.js";
export const ALL_SCN = [...SCN, ...CHEM_SCN, ...HAZOP_SCN];
