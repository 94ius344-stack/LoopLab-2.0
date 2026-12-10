/* Copyright (c) 2026 Nour Mustafa. All rights reserved.
   LoopLab — Process Control Training & Simulation. */
/* Run state, speed and the project name field. (Buttons for these live in the ribbon; see cmds.js.) */
import { ui, $ } from "./state.js";
import { poke } from "./registry.js";
import { opWhy } from "./access.js";
import { toast } from "./sheets.js";

/** auto: the app itself starts or stops the clock (end of a run, trip pause); a scenario may forbid the user to pause. */
export function toggleRun(auto){if(auto!==true&&ui.running){const w=opWhy("pause");if(w){toast(w,"w");return}}ui.running=!ui.running;poke()}
export function setSpeed(n){const w=n===ui.speed?"":opWhy("speed");if(w){toast(w,"w");return}ui.speed=n;poke()}
/** Design checks changed (shown in the status bar and the Checks panel). */
export function chip(){poke()}
/** Places a popup under (or beside) a button, inside the window. */
export function popAt(p,btn,side){document.querySelectorAll(".pop").forEach(x=>{if(x!==p)x.classList.remove("on")});const r=btn.getBoundingClientRect?btn.getBoundingClientRect():{left:btn.x,right:btn.x,top:btn.y,bottom:btn.y};p.classList.add("on");
 const w=p.offsetWidth,h=p.offsetHeight;let x=side==="right"?r.right-w:r.left,y=r.bottom+2;if(x+w>innerWidth-4)x=innerWidth-w-4;if(x<4)x=4;if(y+h>innerHeight-4)y=Math.max(4,r.top-h-2);p.style.left=x+"px";p.style.top=y+"px";p.style.right="auto"}
$("nmI").onchange=()=>{if(!ui.fs)return;const v=$("nmI").value.trim().slice(0,60);if(v&&v!==ui.fs.name){ui.fs.name=v;ui.mod=true}else $("nmI").value=ui.fs.name;poke()};
$("nmI").onkeydown=e=>{if(e.key==="Enter"||e.key==="Escape"){if(e.key==="Escape"&&ui.fs)$("nmI").value=ui.fs.name;$("nmI").blur()}};
