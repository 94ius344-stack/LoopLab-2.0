/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Background thread for auto-tune (bump test + closed-loop check simulate up to ~2000 s several times). */
import { bumpTest } from "../control/autotune.js";

self.onmessage = e => {
 const { id, fs, pidId } = e.data || {};
 let r;
 try { r = bumpTest(fs, pidId) } catch (err) { r = { err: "Tuning failed: " + (err && err.message || err) } }
 self.postMessage({ id, r })
};
