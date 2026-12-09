/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Chemical library for feeds. Choosing a chemical sets the values the engine really uses for a feed:
   pH (through the excess-base model in constants.js), heat capacity cp and the supply temperature.
   Density, viscosity and reactions are NOT modelled; the hazard text is reference information only.
   pH values are representative values for LoopLab's simplified pH model (range 0–14), not measured
   values of the concentrated product. cp values are typical for the stated concentration at ~20 °C. */

export const CHEM_GROUPS = ["Water and utilities", "Acids", "Bases", "Salts and solutions", "Solvents and organics"];

/** key → {n name, f formula, g group, pH, cp kJ/kg·K, T °C, haz, ico (palette label, ≤4 chars), pre (tag prefix)} */
export const CHEMICALS = {
 water:    { n: "Water",                      f: "H₂O",       g: 0, pH: 7,    cp: 4.18, T: 20, haz: "",                          ico: "H2O",  pre: "W" },
 demin:    { n: "Demineralised water",        f: "H₂O",       g: 0, pH: 7,    cp: 4.18, T: 20, haz: "",                          ico: "DMW",  pre: "DMW" },
 hotw:     { n: "Hot water",                  f: "H₂O",       g: 0, pH: 7,    cp: 4.19, T: 80, haz: "Hot surface / scald risk",  ico: "HW",   pre: "HW" },
 acidw:    { n: "Acidic waste water",         f: "—",         g: 0, pH: 3.5,  cp: 4.15, T: 25, haz: "Irritant",                  ico: "AWW",  pre: "AWW" },
 alkw:     { n: "Alkaline waste water",       f: "—",         g: 0, pH: 10.5, cp: 4.15, T: 25, haz: "Irritant",                  ico: "KWW",  pre: "KWW" },
 hcl:      { n: "Hydrochloric acid 10 %",     f: "HCl",       g: 1, pH: 1,    cp: 3.47, T: 20, haz: "Corrosive",                 ico: "HCl",  pre: "HCL" },
 h2so4:    { n: "Sulfuric acid 10 %",         f: "H₂SO₄",     g: 1, pH: 0.8,  cp: 3.89, T: 20, haz: "Corrosive",                 ico: "H2SO", pre: "SA" },
 hno3:     { n: "Nitric acid 10 %",           f: "HNO₃",      g: 1, pH: 0.9,  cp: 3.85, T: 20, haz: "Corrosive, oxidiser",       ico: "HNO3", pre: "NA" },
 h3po4:    { n: "Phosphoric acid 10 %",       f: "H₃PO₄",     g: 1, pH: 1.6,  cp: 3.90, T: 20, haz: "Corrosive",                 ico: "H3PO", pre: "PA" },
 acetic:   { n: "Acetic acid 5 %",            f: "CH₃COOH",   g: 1, pH: 2.4,  cp: 4.05, T: 20, haz: "Irritant",                  ico: "AcOH", pre: "AA" },
 co2w:     { n: "Carbonated water (CO₂)",     f: "H₂CO₃",     g: 1, pH: 4.5,  cp: 4.17, T: 15, haz: "",                          ico: "CO2",  pre: "CO2" },
 naoh:     { n: "Caustic soda 10 %",          f: "NaOH",      g: 2, pH: 13,   cp: 3.65, T: 20, haz: "Corrosive",                 ico: "NaOH", pre: "CS" },
 koh:      { n: "Potassium hydroxide 10 %",   f: "KOH",       g: 2, pH: 13,   cp: 3.70, T: 20, haz: "Corrosive",                 ico: "KOH",  pre: "KOH" },
 lime:     { n: "Lime slurry",                f: "Ca(OH)₂",   g: 2, pH: 12.4, cp: 3.90, T: 20, haz: "Irritant, abrasive slurry", ico: "LIME", pre: "LM" },
 nh3:      { n: "Ammonia solution 10 %",      f: "NH₄OH",     g: 2, pH: 11.6, cp: 4.30, T: 20, haz: "Corrosive, toxic vapour",   ico: "NH3",  pre: "AM" },
 na2co3:   { n: "Soda ash 10 %",              f: "Na₂CO₃",    g: 2, pH: 11.6, cp: 3.80, T: 20, haz: "Irritant",                  ico: "SASH", pre: "SAS" },
 naocl:    { n: "Sodium hypochlorite 12 %",   f: "NaOCl",     g: 3, pH: 12,   cp: 3.80, T: 20, haz: "Corrosive, oxidiser",       ico: "OCl",  pre: "HYP" },
 brine:    { n: "Brine 20 %",                 f: "NaCl",      g: 3, pH: 7,    cp: 3.30, T: 20, haz: "",                          ico: "NaCl", pre: "BR" },
 cacl2:    { n: "Calcium chloride brine 25 %",f: "CaCl₂",     g: 3, pH: 8,    cp: 2.90, T: -10, haz: "Irritant",                 ico: "CaCl", pre: "CB" },
 fecl3:    { n: "Ferric chloride 40 %",       f: "FeCl₃",     g: 3, pH: 1.5,  cp: 2.90, T: 20, haz: "Corrosive (coagulant)",     ico: "FeCl", pre: "FC" },
 alum:     { n: "Aluminium sulfate 8 %",      f: "Al₂(SO₄)₃", g: 3, pH: 3,    cp: 3.80, T: 20, haz: "Irritant (coagulant)",      ico: "ALUM", pre: "ALS" },
 glycol:   { n: "Ethylene glycol 50 %",       f: "C₂H₆O₂",    g: 4, pH: 7,    cp: 3.28, T: 20, haz: "Harmful if swallowed",      ico: "MEG",  pre: "GL" },
 ethanol:  { n: "Ethanol",                    f: "C₂H₅OH",    g: 4, pH: 7,    cp: 2.44, T: 20, haz: "Flammable",                 ico: "EtOH", pre: "ET" },
 methanol: { n: "Methanol",                   f: "CH₃OH",     g: 4, pH: 7,    cp: 2.53, T: 20, haz: "Flammable, toxic",          ico: "MeOH", pre: "ME" },
 oil:      { n: "Light hydrocarbon oil",      f: "—",         g: 4, pH: 7,    cp: 2.00, T: 40, haz: "Flammable",                 ico: "OIL",  pre: "OIL" }
};

/** Applies a chemical to a feed: sets what the engine uses (pH, cp) and the symbol label; T only if asked. */
export function applyChem(u, key, withT) {
 const c = CHEMICALS[key]; if (!c || u.type !== "feed") return false;
 u.p.chem = key; u.p.pH = c.pH; u.p.cp = c.cp; u.p.ico = c.ico; if (withT) u.p.T = c.T; return true
}
