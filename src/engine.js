/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Public engine API. UI code imports from here, not from the individual modules. */
export * from "./core/constants.js";
export * from "./core/types.js";
export * from "./core/model.js";
export * from "./core/compile.js";
export * from "./core/simulation.js";
export * from "./flowsheet/geometry.js";
export * from "./flowsheet/validate.js";
export { measure, evalTx, autoRange, targetsFor, defaultVar, attachNearest, letterOf } from "./instruments/transmitters.js";
export { evalSig } from "./control/signal-blocks.js";
export { bumpTest, checkTune } from "./control/autotune.js";
export { alarms } from "./safety/alarms.js";
export { alarmSystem, moveAlarms } from "./safety/alarm-system.js";
export { vchar } from "./physics/valves.js";
export { UTILS, fireRules, resetRules, setUtil, utilOff, checkRules, cleanRules } from "./core/rules.js";
export { pointsOf, pointOf, valueOf, valueAt, unitOf } from "./core/points.js";
export { PA, PB, flowOf } from "./physics/flow-solver.js";
export { lagT } from "./physics/heat-transfer.js";
export { FAULTS, faultsFor, setFault, repair } from "./core/faults.js";
export { MODEL_V1, MODEL_NEW, modelOf, signalOf, SIG, eOfPH, pHOfE } from "./core/models.js";
