/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Trip (interlock) and ESD blocks. Output 100 = demand the final element to its safe state.
   Trip: compares its sensor with a limit, needs the condition for 1 s, latches (optional), can be bypassed.
   role "ilk" makes it an interlock: the same comparison used for process logic (start a standby pump, hold a valve).
   It is not a protective function, so it is not counted as a safety event.
   s.hit = condition present now (reset is refused while it is).
   Reset input (rst, optional): when it rises above 50 % it releases a latched trip whose condition has cleared, like a
   reset button that logic presses once. A signal that stays high does not keep releasing it. CDU-101 uses it to return the standby pump to standby when the duty pump runs again. */
import { srcOf, sig } from "../core/compile.js";

export function evalTrip(cmp, u, dt) {
 const s = u.s;
 // reads the transmitter's MEASURED value (s.v), so a failed instrument can defeat the trip
 const src = srcOf(cmp, u, "in"), v = src && src.s ? src.s.v : undefined; const raw = v !== undefined && (u.p.dir === "<" ? v <= u.p.lim : v >= u.p.lim); s.dt = raw ? (s.dt || 0) + dt : 0; const hit = s.dt >= 1; s.hit = hit;
 const rv = sig(cmp, u, "rst"), press = rv !== undefined && rv > 50 && !s.rp; if (rv !== undefined) s.rp = rv > 50;   // a press: the rising edge only
 if (hit) s.tr = true; else if (!u.p.latch || press) s.tr = false; s.out = { out: s.tr && !u.p.byp ? 100 : 0 }
}
/** An operator Stop on a pump or compressor re-arms its automatic start: latched process interlocks (role "ilk") and
    LATCH blocks that drive its run input, directly or through logic blocks, are released when their cause has cleared.
    A real standby pump behaves this way: stopping it from the control room resets its auto-start. Safety trips are
    never touched; they need a deliberate reset. */
export function rearm(cmp, u) {
 const seen = new Set(), walk = (x, port) => { const src = srcOf(cmp, x, port); if (!src || seen.has(src.id)) return; seen.add(src.id);
  if (src.type === "trip" && src.p.role === "ilk" && src.p.latch && src.s.tr && !src.s.hit) { src.s.tr = false; src.s.out = { out: 0 } }
  else if (src.type === "logic") { if (src.p.fn === "LATCH" && !(sig(cmp, src, "a") > 50)) { src.s.q = false; src.s.out = { out: 0 } } walk(src, "a"); walk(src, "b") } };
 walk(u, "run");
}
export function evalEsd(u) { u.s.out = { out: u.p.on ? 100 : 0 } }
