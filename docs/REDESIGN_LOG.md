# LoopLab 2.0 — Product redesign log

Running record for the "Product redesign & application experience overhaul" brief.
Last updated 2026-12-09.

## Completed

### Core (pure modules, unit-tested)
- `src/app/commands.js`: command registry, availability with reasons, shortcut normalisation, user overrides, conflict and browser-reserved-key checks, palette search.
- `src/app/layout.js`: 12 panels, 4 docks, Build / Simulation / Analysis / Learning layouts, per-layout persistence, repair of bad stored layouts.
- `src/storage/settings.js` (v3): 20 settings in 8 categories, v2 migration, per-category reset, export/import, validators.
- `src/app/arrange.js` (align, distribute, box select, copy/paste with remapped signals), `src/analysis/metrics.js` (IAE, ISE, overshoot, travel, reversals, in-band, CSV), `src/storage/projects.js` (recent/pinned, recovery slot), `joinExam`/`normCode` in `src/exams/transport-file.js`.

### Application shell
- `index.html`, `css/shell.css`: title bar (File menu, quick access, project name, unsaved dot, command search, theme, settings), ribbon, docked workspace with splitters, status bar.
- `src/ui/cmds.js`: about 225 commands (file, edit, build, arrange, simulation, control, safety, valve, pump, transmitter, faults, analysis, learning, exams, layout, panels, view, help). Menus, ribbon, shortcuts, context menus and the palette all run these.
- `src/ui/shell.js`: ribbon with 9 tabs plus a contextual tab (Controller, Valve, Pump/Compressor, Transmitter, Strainer/Cooler/Exchanger, Arrange for multi-selection); File menu with recent items; tooltips show the shortcut and, when unavailable, the reason; panel tabs (right-click to move or hide), splitters saved per layout, automatic layout by mode; status bar with project, save state, mode, time, speed, alarms, checks, selection, zoom, engine state, layout; command palette (Ctrl+Shift+P); one keyboard handler that leaves text fields alone except for safe shortcuts; canvas context menu.
- `src/ui/registry.js`: shared registry, `ctx()`, availability rules and reasons.

### Projects and reliability
- `src/ui/files.js`: Open / Save / Save As / Export with the File System Access API (remembered handles) and an honest download fallback; project library; recent and pinned list; unsaved-change guard (Save / Don't save / Cancel) on new, open, close, lessons, exams; warning when the window closes; autosave to a recovery slot with recovery on the start screen; toasts only after an operation succeeds.

### Screens
- Start screen (`src/ui/start.js`): New / Open / Paste, recovery banner, pinned and recent projects, examples, Resume learning, lesson and troubleshooting progress, Join / Create / Manage exams, Help.
- Settings Center (`src/ui/settings-ui.js`): General, Appearance (theme, size, density, typeface, motion), Workspace, Simulation, Engineering (units, precision, tag convention), Files and storage, Learning, Exams, Keyboard shortcuts (change, remove, default, restore all, conflict detection), About. Per-category and global defaults; export/import of settings files.
- Help (`src/ui/help.js`): 12 topics including generated equipment and shortcut references, and About with the developer's exact GitHub and LinkedIn links, email "Not provided", "All rights reserved", IBM Plex (OFL 1.1, bundled). The old "loaded from Google Fonts" claim is gone.

### Exams
- Join flow: code → exam file → checked against the code → instructions → start → result file. Errors for a wrong code format, a file for another exam, an altered file, a damaged file, a non-exam file. The help and dialogs say plainly that the code is a checksum, files are scrambled not encrypted, and grading replays the actions.
- Exam manager, grading of result files, guarded leaving of a running exam.

### Sandbox
- Multi-select (Ctrl/Shift+click, Shift+drag box, Select all), group move, align and distribute, copy / cut / paste / duplicate with new tags, multi-delete with confirmation.
- Disturbance dialog, fault injection per equipment type, repair, repair all (own projects only).
- Snapshots and automatic rewind points (every 10 s, last 5 min) in the History panel.
- Performance panel with reference comparison; trend CSV export; Simulation info panel; engine error bar.

### Manual connections (2026-12-09, user request)
- Auto-attach removed: adding equipment (palette click, drag, Add commands) only places it. The "Add next" and "Insert" buttons in Properties and the drop-onto-pipe insertion are gone. Controllers, trips and ESD are no longer wired automatically.
- Hold Ctrl in Build mode to show every port; drag (or click, then click) from port to port to link. A dashed wire follows the pointer.
- A pipe released on empty canvas ends in a product there (from an inlet: starts from a feed).
- Transmitters (no pipe ports) attach to what they are dragged onto; a pipe's Properties still offers Measure.
- Controller auto-tuning still runs once PV and OP are both linked (tuning, not wiring).

## Tests
- Baseline 149 → 171: app-core 10, app-tools 9, ui-wiring 3 (every command id referenced by the ribbon, menus, start screen, help and settings exists; default shortcuts unique and not browser-reserved; About links exact).
- `node --test tests/` — 171 pass, 0 fail (includes the exact v1 regression).

## Browser QA (2026-12-09, http://127.0.0.1:8766)
- 1440×900 dark and light, 1024×768 light: start screen, example in Run mode (Simulation layout), Controller contextual tab, command palette with reasons, Settings › Keyboard shortcuts and About, Help topics, new project → add units → select all → align → undo → copy/paste, unsaved-change dialog on close, Join exam dialog.
- Fixed during QA: circular import order (quick-access bar), disabled-state styling for ribbon/menu/start buttons, start-screen shortcut labels overlapping at 1024 px, inspector header truncation, example status text, Math.random in a file-handle id (determinism test).
- No console errors after the fixes.
- Note: the browser pane was hidden during QA, so animation ran throttled; timing was not judged.

## Outstanding / known limitations
- In a normal browser tab, Ctrl+N, Ctrl+W and similar keys are taken by the browser before LoopLab sees them. They work in the desktop window (packaging is out of scope for this brief and was not touched).
- Units: SI only.
- Exam files are scrambled, not encrypted; a determined student could read them.
- Desktop build: rebuilt on 2026-12-09 after approval with `packaging\build.ps1` (no changes to the launcher). `dist\LoopLab\` holds 91 files (834 KB). The bundled app was served and checked: it starts, opens a new project, adds units and shows the ribbon, with fonts loaded locally and no console errors. The .exe window itself was not opened.

## Files changed in this brief
New: `src/app/commands.js`, `src/app/layout.js`, `src/app/arrange.js`, `src/analysis/metrics.js`, `src/storage/projects.js`, `src/ui/registry.js`, `src/ui/cmds.js`, `src/ui/shell.js`, `src/ui/icons.js`, `src/ui/files.js`, `src/ui/start.js`, `src/ui/panels.js`, `src/ui/simtools.js`, `src/ui/help.js`, `css/shell.css`, `tests/app-core.test.js`, `tests/app-tools.test.js`, `tests/ui-wiring.test.js`.
Rewritten: `index.html`, `src/ui/app.js`, `src/ui/settings-ui.js`, `src/storage/settings.js`.
Edited: `css/style.css`, `src/ui/state.js`, `sheets.js`, `toolbar.js`, `edit.js`, `dock.js`, `canvas.js`, `input.js`, `build.js`, `sim.js`, `inspector.js`, `tasks.js`, `exams.js`, `src/exams/transport-file.js`.
Not changed: the engine (`src/core`, `src/control`), scenarios, lessons, exam package format.
