/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Fluid library for material streams. Choosing a fluid sets the values the engine really uses for a source:
   pH (through the excess-base model in constants.js), heat capacity cp and the supply temperature.
   Density and viscosity are NOT modelled; phase change only as water boiling in heaters and furnaces (model flag boil). Concentration and reactions are modelled only for fluids with `comp`
   (substances.js, reactions.js): ready solutions whose concentrations travel through the plant. Their cp is that of water,
   except cpds: 0.9342 kg/L × 3.01 kJ/(kg K) = 2.812, because the model counts every litre as 1 kg.
   pH values are representative values for LoopLab's simplified pH model (range 0–14), not measured values of the
   product. cp values are typical values near the supply temperature; `sol` names the solution they refer to. `sol` and
   `haz` are reference text only. */

export const CHEM_GROUPS = ["Water and utilities", "Hydrocarbons", "Gases", "Acids", "Bases", "Salts and chemical solutions", "Solvents and organics", "Solutions with concentration"];

/** key → {n name, s short label, f formula, g group, pH, cp kJ/kg·K, T °C, haz, sol reference solution, ico (≤4 chars), pre}
    noPH: pH has no meaning for this fluid; it is carried as neutral (7) and not shown. gas: see GAS_NOTE in materials.js. */
export const CHEMICALS = {
 water:    { n: "Water",                 s: "Water",         f: "H₂O",       g: 0, pH: 7,    cp: 4.18, T: 20, haz: "",                          ico: "H2O",  pre: "W" },
 demin:    { n: "Demineralised water",   s: "Demin. water",  f: "H₂O",       g: 0, pH: 7,    cp: 4.18, T: 20, haz: "",                          ico: "DMW",  pre: "DMW" },
 hotw:     { n: "Hot water",             s: "Hot water",     f: "H₂O",       g: 0, pH: 7,    cp: 4.19, T: 80, haz: "Hot surface / scald risk",  ico: "HW",   pre: "HW" },
 coolw:    { n: "Cooling water",         s: "Cooling water", f: "H₂O",       g: 0, pH: 7,    cp: 4.18, T: 25, haz: "",                          ico: "CW",   pre: "CWS" },
 brine:    { n: "Brine",                 s: "Brine",         f: "NaCl",      g: 0, pH: 7,    cp: 3.30, T: 20, haz: "", sol: "20 % solution",     ico: "NaCl", pre: "BR" },
 crude:    { n: "Crude oil",             s: "Crude oil",     f: "",          g: 1, pH: 7,    cp: 1.95, T: 40, haz: "Flammable", noPH: true,      ico: "CRD",  pre: "CR" },
 oil:      { n: "Light hydrocarbon oil", s: "Light oil",     f: "",          g: 1, pH: 7,    cp: 2.00, T: 40, haz: "Flammable", noPH: true,      ico: "OIL",  pre: "OIL" },
 air:      { n: "Air",                   s: "Air",           f: "",          g: 2, pH: 7,    cp: 1.01, T: 20, haz: "", noPH: true, gas: true,    ico: "AIR",  pre: "AIR" },
 n2:       { n: "Nitrogen",              s: "Nitrogen",      f: "N₂",        g: 2, pH: 7,    cp: 1.04, T: 20, haz: "Asphyxiant", noPH: true, gas: true, ico: "N2", pre: "N2" },
 co2:      { n: "Carbon dioxide",        s: "CO₂ gas",       f: "CO₂",       g: 2, pH: 7,    cp: 0.84, T: 20, haz: "Asphyxiant", noPH: true, gas: true, ico: "CO2G", pre: "CDG" },
 natgas:   { n: "Natural gas",           s: "Natural gas",   f: "mainly CH₄", g: 2, pH: 7,   cp: 2.20, T: 20, haz: "Flammable", noPH: true, gas: true, ico: "NG", pre: "NG" },
 hcl:      { n: "Hydrochloric acid",     s: "HCl",           f: "HCl",       g: 3, pH: 1,    cp: 3.47, T: 20, haz: "Corrosive", sol: "10 % solution", ico: "HCl",  pre: "HCL" },
 h2so4:    { n: "Sulfuric acid",         s: "H₂SO₄",         f: "H₂SO₄",     g: 3, pH: 0.8,  cp: 3.89, T: 20, haz: "Corrosive", sol: "10 % solution", ico: "H2SO", pre: "SA" },
 hno3:     { n: "Nitric acid",           s: "HNO₃",          f: "HNO₃",      g: 3, pH: 0.9,  cp: 3.85, T: 20, haz: "Corrosive, oxidiser", sol: "10 % solution", ico: "HNO3", pre: "NA" },
 h3po4:    { n: "Phosphoric acid",       s: "H₃PO₄",         f: "H₃PO₄",     g: 3, pH: 1.6,  cp: 3.90, T: 20, haz: "Corrosive", sol: "10 % solution", ico: "H3PO", pre: "PA" },
 acetic:   { n: "Acetic acid",           s: "Acetic acid",   f: "CH₃COOH",   g: 3, pH: 2.4,  cp: 4.05, T: 20, haz: "Irritant", sol: "5 % solution", ico: "AcOH", pre: "AA" },
 acidw:    { n: "Acidic wastewater",     s: "Acidic waste",  f: "",          g: 3, pH: 3.5,  cp: 4.15, T: 25, haz: "Irritant",                  ico: "AWW",  pre: "AWW" },
 naoh:     { n: "Sodium hydroxide",      s: "NaOH",          f: "NaOH",      g: 4, pH: 13,   cp: 3.65, T: 20, haz: "Corrosive", sol: "10 % solution", ico: "NaOH", pre: "CS", alt: "caustic soda" },
 koh:      { n: "Potassium hydroxide",   s: "KOH",           f: "KOH",       g: 4, pH: 13,   cp: 3.70, T: 20, haz: "Corrosive", sol: "10 % solution", ico: "KOH",  pre: "KOH" },
 nh3:      { n: "Ammonia solution",      s: "Ammonia",       f: "NH₄OH",     g: 4, pH: 11.6, cp: 4.30, T: 20, haz: "Corrosive, toxic vapour", sol: "10 % solution", ico: "NH3", pre: "AM" },
 lime:     { n: "Lime slurry",           s: "Lime slurry",   f: "Ca(OH)₂",   g: 4, pH: 12.4, cp: 3.90, T: 20, haz: "Irritant, abrasive slurry", ico: "LIME", pre: "LM" },
 na2co3:   { n: "Soda ash",              s: "Soda ash",      f: "Na₂CO₃",    g: 4, pH: 11.6, cp: 3.80, T: 20, haz: "Irritant", sol: "10 % solution", ico: "SASH", pre: "SAS", alt: "sodium carbonate" },
 alkw:     { n: "Alkaline wastewater",   s: "Alkaline waste", f: "",         g: 4, pH: 10.5, cp: 4.15, T: 25, haz: "Irritant",                  ico: "KWW",  pre: "KWW" },
 naocl:    { n: "Sodium hypochlorite",   s: "Hypochlorite",  f: "NaOCl",     g: 5, pH: 12,   cp: 3.80, T: 20, haz: "Corrosive, oxidiser", sol: "12 % solution", ico: "OCl", pre: "HYP", alt: "bleach" },
 cacl2:    { n: "Calcium chloride",      s: "CaCl₂",         f: "CaCl₂",     g: 5, pH: 8,    cp: 2.90, T: -10, haz: "Irritant", sol: "25 % brine",  ico: "CaCl", pre: "CB" },
 fecl3:    { n: "Ferric chloride",       s: "FeCl₃",         f: "FeCl₃",     g: 5, pH: 1.5,  cp: 2.90, T: 20, haz: "Corrosive (coagulant)", sol: "40 % solution", ico: "FeCl", pre: "FC" },
 alum:     { n: "Aluminium sulfate",     s: "Alum",          f: "Al₂(SO₄)₃", g: 5, pH: 3,    cp: 3.80, T: 20, haz: "Irritant (coagulant)", sol: "8 % solution", ico: "ALUM", pre: "ALS", alt: "alum" },
 glycol:   { n: "Ethylene glycol",       s: "Glycol",        f: "C₂H₆O₂",    g: 6, pH: 7,    cp: 3.28, T: 20, haz: "Harmful if swallowed", sol: "50 % solution", ico: "MEG", pre: "GL", alt: "antifreeze" },
 ethanol:  { n: "Ethanol",               s: "Ethanol",       f: "C₂H₅OH",    g: 6, pH: 7,    cp: 2.44, T: 20, haz: "Flammable", noPH: true,      ico: "EtOH", pre: "ET" },
 methanol: { n: "Methanol",              s: "Methanol",      f: "CH₃OH",     g: 6, pH: 7,    cp: 2.53, T: 20, haz: "Flammable, toxic", noPH: true, ico: "MeOH", pre: "ME" },
 co2w:     { n: "Carbonated water",      s: "Carb. water",   f: "H₂CO₃",     g: 6, pH: 4.5,  cp: 4.17, T: 15, haz: "",                          ico: "CO2",  pre: "CO2" },
 salts:    { n: "Salt solution",         s: "Salt sol.",     f: "NaCl",      g: 7, pH: 7,    cp: 4.18, T: 20, haz: "", comp: "nacl:1",              ico: "SALT", pre: "SS", alt: "sodium chloride dilution" },
 esters:   { n: "Ethyl acetate solution", s: "Ester sol.",   f: "CH₃COOC₂H₅", g: 7, pH: 7,   cp: 4.18, T: 25, haz: "Flammable vapour", comp: "etoac:0.1", ico: "ESTR", pre: "ES", alt: "reactant saponification" },
 hcls:     { n: "Dilute hydrochloric acid", s: "Dilute HCl",  f: "HCl",       g: 7, pH: 1,    cp: 4.18, T: 25, haz: "Irritant",  comp: "hcl:0.1",    ico: "DHCl", pre: "DHA", alt: "acid neutralisation titration" },
 h2so4s:   { n: "Dilute sulfuric acid",  s: "Dilute H₂SO₄",  f: "H₂SO₄",     g: 7, pH: 1,    cp: 4.18, T: 25, haz: "Irritant",  comp: "h2so4:0.05", ico: "DH2S", pre: "DSA", alt: "acid neutralisation sulphuric" },
 naohs:    { n: "Dilute caustic solution", s: "Dilute NaOH", f: "NaOH",      g: 7, pH: 13,   cp: 4.18, T: 25, haz: "Irritant",  comp: "naoh:0.1",   ico: "CAUS", pre: "DC", alt: "reactant saponification sodium hydroxide" },
 thios:    { n: "Thiosulfate solution",  s: "Thiosulfate",   f: "Na₂S₂O₃",   g: 7, pH: 7,    cp: 4.18, T: 20, haz: "", comp: "s2o3:1",            ico: "THIO", pre: "TS", alt: "reactant oxidation" },
 h2o2s:    { n: "Hydrogen peroxide solution", s: "Peroxide", f: "H₂O₂",      g: 7, pH: 7,    cp: 4.18, T: 20, haz: "Oxidiser, irritant", comp: "h2o2:2", ico: "H2O2", pre: "HP", alt: "reactant oxidation" },
 cpds:     { n: "Cyclopentadiene feed",  s: "CPD feed",      f: "C₅H₆",      g: 7, pH: 7,    cp: 2.812, T: 105, haz: "Flammable", noPH: true, comp: "cpd:5.1", ico: "CPD", pre: "CPD", alt: "reactant cyclopentenol" }
};

/** Applies a fluid to a source: sets what the engine uses (pH, cp) and the symbol label; T only if asked. */
export function applyChem(u, key, withT) {
 const c = CHEMICALS[key]; if (!c || u.type !== "feed") return false;
 u.p.chem = key; u.p.pH = c.pH; u.p.cp = c.cp; u.p.ico = c.ico; if (c.comp) u.p.comp = c.comp; else delete u.p.comp; if (withT) u.p.T = c.T; return true
}
