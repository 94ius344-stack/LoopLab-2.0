const fs=require("fs"),vm=require("vm"),path=require("path");const dir=process.argv[2];
const ctx={structuredClone,console,Math};vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir,"engine.js"),"utf8")+"\n"+fs.readFileSync(path.join(dir,"scenarios.js"),"utf8")+"\nthis.SCN=SCN;this.api={compile,run,settle,bumpTest,checkTune};",ctx);
for(const s of ctx.SCN){const f=s.build();ctx.api.settle(f,900);for(const p of f.units.filter(u=>u.type==="pid")){const g=ctx.api.checkTune(f,p.id,{action:p.p.action,kc:p.p.kc,ti:p.p.ti,th:2,tc:20});const r=ctx.api.bumpTest(f,p.id);console.log(s.id,p.tag,"given os",g.os.toFixed(2),"settle",g.settle,"| auto kc",r.kc,"ti",r.ti,"os",r.os&&r.os.toFixed(2),"settle",r.settle)}}
