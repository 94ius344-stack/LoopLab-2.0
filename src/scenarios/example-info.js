/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Library information for the examples (kept apart so the v1 examples stay untouched).
   level 1 basic · 2 intermediate · 3 advanced */
export const LEVEL = { 1: "Basic", 2: "Intermediate", 3: "Advanced" };
export const EXAMPLE_INFO = {
 level: { level: 1, subject: "Feedback control", d: "One controller holds a tank level by moving the outlet valve." },
 fb: { level: 1, subject: "Feedback control", d: "A heated, stirred vessel keeps its temperature as the feed changes." },
 hx: { level: 1, subject: "Heat transfer", d: "Hot oil flow sets the temperature a process stream leaves an exchanger at." },
 furnace: { level: 2, subject: "Heat transfer", d: "Firing holds the coil outlet temperature of a pumped furnace feed." },
 ff: { level: 2, subject: "Feedforward", d: "The gas outlet follows the inlet flow. See what drifts without feedback." },
 fffb: { level: 3, subject: "Feedforward", d: "Feedforward takes the large upset, feedback removes what is left." },
 ratio: { level: 2, subject: "Ratio control", d: "Stream B follows stream A at a fixed ratio into a mixer." },
 ratioauto: { level: 3, subject: "Ratio control", d: "An analyser corrects the blending ratio to keep the product on specification." },
 cascade: { level: 3, subject: "Cascade and split range", d: "A pH controller sets a caustic flow controller, which absorbs supply changes." },
 split: { level: 3, subject: "Cascade and split range", d: "One pH controller moves an acid valve or a base valve, whichever is needed." },
 diff: { level: 2, subject: "Pressure control", d: "A vessel is held at a fixed pressure above a header that moves." },
 trip: { level: 2, subject: "Safety", d: "An independent high-level trip shuts the inlet when the level loop cannot cope." },
 psv: { level: 2, subject: "Safety", d: "A relief valve protects a gas drum when its outlet is blocked." },
 neutral: { level: 3, subject: "Chemical dosing", d: "A dosing pump adds caustic to acid waste while a second loop holds the level." },
 cdu: { level: 3, subject: "Safety", d: "HAZOP node of a crude unit: what happens to the furnace when the charge flow is lost, and which safeguard acts." },
 reactor: { level: 3, subject: "Reaction", d: "Two reactants make heat in a stirred reactor. Ratio, level, temperature and a trip keep it in hand." },
 column: { level: 3, subject: "Separation", d: "A tray column splits ethanol from water. A tray temperature sets the reboiler duty; two loops hold the drum and the sump." },
 pfr: { level: 3, subject: "Reaction", d: "Thiosulfate is oxidised in a cooled tube. Most heat comes out near the inlet. A multipoint thermocouple finds the hot spot; its controller sets the cooling water." }
};
export const SUBJECTS = [...new Set(Object.values(EXAMPLE_INFO).map(x => x.subject))];
