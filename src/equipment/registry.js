/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Equipment modules by type (docs/EQUIPMENT_INTERFACE.md). The engine asks equip(type) for a hook and falls back to its
   own code for types that have no module yet. A new module is added here and nowhere else. */
import * as valve from "./valve.js";
import * as tank from "./tank.js";
import * as column from "./column.js";
import * as pfr from "./pfr.js";
import * as ctower from "./ctower.js";

const MODULES = Object.freeze({ valve, tank, column, pfr, ctower });

/** The module of an equipment type, or null. */
export const equip = type => Object.hasOwn(MODULES, type) ? MODULES[type] : null;
/** Types that have a module. */
export const equipTypes = () => Object.keys(MODULES);
