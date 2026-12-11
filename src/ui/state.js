/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Shared UI state (ui), DOM helpers and small formatters. */
import { ALL_SCN as SCN } from "../scenarios/catalog.js";
import { sanitize as sanitizeSheet } from "../storage/import-export.js";
import { createRecorder } from "../assessment/recorder.js";
import { createSettings } from "../storage/settings.js";
import { useSettings } from "./units.js";

export const $=id=>document.getElementById(id);
export const cssv=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
/** Number for display; Settings › Engineering › Precision adds or removes one decimal. */
export const fmt=(v,d)=>v===undefined||v===null||isNaN(v)?"—":(+v).toFixed(Math.max(0,(d??1)+(settings.get("precision")||0)));
export const pd=pts=>pts.map((p,i)=>(i?"L":"M")+(+p.x).toFixed(1)+" "+(+p.y).toFixed(1)).join("");
export const cv=$("cv");
export const KEY="looplab.sheets.v1",BEST="looplab.best.v1";
/** Mutable UI state shared by the ui/ modules.
    msel: extra selected unit ids (multi-selection; ui.sel stays the primary item shown in Properties)
    lsel: extra selected pipe and signal ids · noz: vessel whose nozzles are being moved (id, or true for all)
    bal: running material balance
    mod: unsaved changes · file: where the project lives {kind, ref, name, recentId} · engErr: last engine error
    rw: rewind buffer · snaps: manual snapshots · ref: pinned performance figures · clip: copied units */
export const ui={fs:null,cmp:null,mode:"build",running:false,speed:1,sel:null,pick:null,connecting:null,cam:{x:0,y:0,k:1},undoS:[],redoS:[],hist:[],dirty:true,issues:[],alms:[],almNew:0,marks:"",lastSample:0,palTab:0,score:null,task:null,exam:null,COL:[],psT:0,
 msel:[],lsel:[],noz:null,bal:null,mod:false,file:null,engErr:null,rw:null,snaps:[],ref:null,clip:null};
export const scnOf=()=>ui.fs&&SCN.find(s=>s.id===ui.fs.scn);
export const rec=createRecorder();
/** User settings (see storage/settings.js). */
export const settings=createSettings();
useSettings(settings);
export const mobile=()=>matchMedia("(pointer:coarse) and (max-width:820px)").matches;
export const building=()=>ui.mode==="build";

/* ---------- import safety (storage/import-export.js) ---------- */
export const sanitize=raw=>sanitizeSheet(raw,{scnIds:SCN.map(s=>s.id)});
