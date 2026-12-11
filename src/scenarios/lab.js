/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* The lab course: twelve experiments in teaching order. Each one groups lessons (learn the idea, guided) and assignments
   (apply it, checked), and may point to an example to explore. Every lesson and every assignment is in exactly one
   experiment (tests/lab.test.js). Status comes from the progress the lessons and assignments already keep. */

export const LAB = Object.freeze([
 { n: 1, title: "Manual and automatic control", aim: "Run a level loop by hand, then in AUTO. Change the set point.", lessons: ["l-man-auto", "l-setpoint"], asg: ["a-level"] },
 { n: 2, title: "Integral action and dead time", aim: "See why a P-only loop keeps an offset. See what noise, dead time and a small valve do.", lessons: ["l-integral", "l-signal"], asg: ["a-series", "a-small"] },
 { n: 3, title: "Pressure control and feedforward", aim: "Hold a gas pressure. Add feedforward and compare.", lessons: ["l-feedforward"], asg: ["a-gas", "a-ff"] },
 { n: 4, title: "Cascade control", aim: "Put a fast inner loop under a slow outer loop.", lessons: ["l-cascade"], asg: ["a-cascade"] },
 { n: 5, title: "Ratio and concentration", aim: "Mix two streams at a ratio. Correct it with an analyser.", lessons: ["l-ratio", "l-dilution"], asg: ["a-ratio", "a-trim", "a-conc"] },
 { n: 6, title: "pH control and split range", aim: "Neutralise a changing load. Use acid and caustic with one controller.", lessons: ["l-ph", "l-split"], asg: ["a-ph", "a-split"] },
 { n: 7, title: "Averaging level control", aim: "Let a tank level move to keep the outlet flow smooth.", lessons: ["l-averaging"], asg: ["a-surge"] },
 { n: 8, title: "Override and selectors", aim: "Let a second controller take over near a limit.", lessons: ["l-override"], asg: ["a-override", "a-minflow"] },
 { n: 9, title: "Alarms and overfill protection", aim: "Set alarm limits. Add a trip that is independent of control.", lessons: ["l-alarms", "l-trip"], asg: ["a-gauge", "a-relief"] },
 { n: 10, title: "Interlocks and standby pumps", aim: "Start a standby pump automatically. Find what a single pump risks.", lessons: ["l-interlock"], asg: ["a-standby", "a-spare"] },
 { n: 11, title: "HAZOP: no flow to a furnace", aim: "Try each cause of no flow. Check which safeguard acts.", lessons: ["l-pid-read"], asg: ["a-strainer", "a-passing", "a-furnace"], ex: "cdu" },
 { n: 12, title: "Reactor control and safety", aim: "Control a reactor temperature. Protect it when the cooling fails.", lessons: ["l-residence", "l-rheat", "l-runaway", "l-select"], asg: ["a-rtemp", "a-rratio", "a-rcool"] },
]);

/** Status of one experiment from the done-tests of its parts: { done, total, state: "new" | "going" | "done" }. */
export function labStatus(x, lessonDone, asgSolved, asgStarted = () => false) {
 const parts = [...x.lessons.map(id => lessonDone(id)), ...x.asg.map(id => asgSolved(id))], done = parts.filter(Boolean).length;
 const touched = done > 0 || x.asg.some(id => asgStarted(id));
 return { done, total: parts.length, state: done === parts.length ? "done" : touched ? "going" : "new" };
}
