/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Real-time clock and attempt record of an exam on the student's computer.
   One attempt per exam file: starting writes the start time and the deadline to local storage. Closing, refreshing,
   leaving or joining again finds that record and continues it; real time keeps running meanwhile.
   Time used = the larger of (computer clock − start) and the time counted while LoopLab was open, and it never goes
   down, so setting the computer clock back gains nothing. Clock steps are noted in the result.
   Limits, plainly: the record lives on the student's computer. Someone who clears the browser storage, uses another
   browser profile or another computer gets a fresh attempt, and someone who edits the code can do anything. The result file
   carries the start and end times so an instructor can compare them with the time the exam was held. Supervision is
   the only real protection. */
export const AKEY = "looplab.exam.attempts.v2";
const SLACK = 30;                              // s the two clocks may differ before it is noted

/** env: { storage, now(): ms wall clock, mono(): ms steady clock } */
export function createAttempts(env) {
 const read = () => { try { const o = JSON.parse(env.storage.getItem(AKEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {} } catch (_) { return {} } };
 const write = o => { try { env.storage.setItem(AKEY, JSON.stringify(o)); return true } catch (_) { return false } };
 const A = {
  all: () => Object.values(read()).sort((a, b) => b.start - a.start),
  get: code => read()[code] || null,
  /** Starts the attempt, or returns the existing one. clock: allowed real seconds (0 = untimed, format 1). */
  begin(pkg, student, file) {
   const o = read(); if (o[pkg.code]) return { a: o[pkg.code], fresh: false };
   const t = env.now(), a = { code: pkg.code, id: pkg.id, title: pkg.title, student, file, start: t, clock: pkg.clock || 0, used: 0, seen: t, n: 0, log: [], status: "running", end: null, saved: false, resumes: [], flags: [] };
   o[pkg.code] = a; return { a, fresh: true, stored: write(o) }
  },
  save(a) { const o = read(); o[a.code] = a; return write(o) }
 };
 return A
}
const flag = (a, m) => { if (!a.flags.includes(m)) a.flags.push(m) };
/** Running clock of one attempt. tick() every second or so; returns the state for display. */
export function createClock(a, env) {
 let m0 = env.mono(), w0 = env.now();
 // reopening: real time passed while LoopLab was closed
 if (w0 < a.seen - SLACK * 1000) flag(a, "The computer clock was set back while the exam was closed"); else a.used = Math.max(a.used, (w0 - a.start) / 1000);
 const c = {
  tick() {
   if (a.status !== "running") return c.state();
   const m = env.mono(), w = env.now(), dm = Math.max(0, (m - m0) / 1000), dw = (w - w0) / 1000; m0 = m; w0 = w;
   if (dw < dm - SLACK) flag(a, "The computer clock was set back during the exam"); else if (dw > dm + SLACK) flag(a, "The computer clock jumped ahead or the computer slept during the exam");
   a.used = Math.max(a.used + Math.max(dm, 0), dw >= dm - SLACK ? (w - a.start) / 1000 : 0); a.seen = Math.max(a.seen, w); if (a.clock) a.used = Math.min(a.used, a.clock); return c.state()
  },
  state: () => ({ used: a.used, left: a.clock ? Math.max(0, a.clock - a.used) : null, over: !!a.clock && a.used >= a.clock }),
  /** status: "completed" | "submitted" | "expired" */
  stop(status) { if (a.status !== "running") return; c.tick(); a.status = status; a.end = status === "expired" && a.clock ? Math.min(env.now(), a.start + a.clock * 1000) : env.now() }
 };
 return c
}
/** Real-time record for the result file. */
export const sessionRecord = a => ({ start: new Date(a.start).toISOString(), end: a.end ? new Date(a.end).toISOString() : null, allowed: a.clock, used: Math.round(a.used), status: a.status, flags: a.flags });
