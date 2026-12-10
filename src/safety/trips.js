/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Trip (interlock) and ESD blocks. Output 100 = demand the final element to its safe state.
   Trip: compares its sensor with a limit, needs the condition for 1 s, latches (optional), can be bypassed.
   role "ilk" makes it an interlock: the same comparison used for process logic (start a standby pump, hold a valve).
   It is not a protective function, so it is not counted as a safety event.
   s.hit = condition present now (reset is refused while it is). */
import { srcOf } from "../core/compile.js";

export function evalTrip(cmp, u, dt) {
 const s = u.s;
 // reads the transmitter's MEASURED value (s.v), so a failed instrument can defeat the trip
 const src = srcOf(cmp, u, "in"), v = src && src.s ? src.s.v : undefined; const raw = v !== undefined && (u.p.dir === "<" ? v <= u.p.lim : v >= u.p.lim); s.dt = raw ? (s.dt || 0) + dt : 0; const hit = s.dt >= 1; s.hit = hit;
 if (hit) s.tr = true; else if (!u.p.latch) s.tr = false; s.out = { out: s.tr && !u.p.byp ? 100 : 0 }
}
export function evalEsd(u) { u.s.out = { out: u.p.on ? 100 : 0 } }
