/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Small helpers shared by equipment modules (docs/EQUIPMENT_INTERFACE.md). No DOM, no engine imports. */
import { clamp } from "../core/constants.js";

/** Moves from v toward target by at most rate per second. */
export const toward = (v, target, rate, dt) => v === undefined || !isFinite(v) ? target : v + clamp(target - v, -rate * dt, rate * dt);
