const fs=require("fs"),vm=require("vm"),path=require("path");
const dir=process.argv[2];
const ctx={structuredClone,console,Math};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir,"engine.js"),"utf8")+"\n"+fs.readFileSync(path.join(dir,"scenarios.js"),"utf8")+"\nthis.SCN=SCN;this.api={compile,run,settle,byTag,bumpTest,validate,info,srcOf,PATM,pHOf};",ctx);
const {SCN,api}=ctx;
const show=(f,c)=>f.units.filter(u=>u.type==="pid"||u.type==="tank"||u.type==="drum").map(u=>{
 if(u.type==="pid")return`${u.tag} pv=${u.s.pv?.toFixed(1)} spP=${u.s.spP?.toFixed(1)} op=${u.p.op.toFixed(1)}`;
 if(u.type==="tank")return`${u.tag} L=${(u.s.V/(u.p.area*u.p.height*1000)*100).toFixed(1)} T=${u.s.T.toFixed(1)} pH=${api.pHOf(u.s.c).toFixed(2)} x=${u.s.x.toFixed(3)}`;
 return`${u.tag} P=${(u.s.P-api.PATM).toFixed(2)}`}).join(" | ");
for(const s of SCN){const f=s.build();api.settle(f,900);const c=api.compile(f);api.run(f,c,1);
 console.log(`\n== ${s.id}: ${show(f,c)}`);
 const iss=api.validate(f,c);if(iss.length)console.log("  issues:",iss.map(i=>i.m).join("; "));
 for(const e of s.lesson.exps){const g=structuredClone(f);const cg=api.compile(g);e.f(g);api.run(g,cg,600);console.log(`  [${e.l}] -> ${show(g,cg)}`)}
 for(const p of f.units.filter(u=>u.type==="pid")){const r=api.bumpTest(f,p.id);console.log(`  bump ${p.tag}: given ${p.p.action} kc ${p.p.kc} ti ${p.p.ti} | test ${r.err||`${r.action} kc ${r.kc.toFixed(2)} ti ${r.ti.toFixed(1)} K ${r.K.toFixed(3)} tau ${r.tau.toFixed(1)} th ${r.th} integ ${r.integ}`}`)}
}
