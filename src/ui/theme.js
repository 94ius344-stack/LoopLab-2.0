/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Applies the theme setting ("system" | "light" | "dark") to <html data-theme>, following the OS while on "system". */

/** Theme actually shown for a setting, given whether the OS prefers dark. */
export const resolveTheme = (setting, osDark) => setting === "light" || setting === "dark" ? setting : (osDark ? "dark" : "light");

/** Wires a settings store to the document. Returns a function that removes the listeners. */
export function bindTheme(settings, doc = document, win = window) {
 const mq = win.matchMedia ? win.matchMedia("(prefers-color-scheme: dark)") : null;
 const apply = () => { const t = resolveTheme(settings.get("theme"), !!(mq && mq.matches)); doc.documentElement.dataset.theme = t; return t };
 apply();
 const offS = settings.subscribe(k => { if (k === "theme" || k === null) apply() });
 const onOs = () => { if (settings.get("theme") === "system") apply() };
 mq && mq.addEventListener && mq.addEventListener("change", onOs);
 return () => { offS(); mq && mq.removeEventListener && mq.removeEventListener("change", onOs) }
}
