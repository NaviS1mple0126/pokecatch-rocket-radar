'use strict';
// 实际生产缓存绑定、跨世界读取与修订号路径；不模拟为真实浏览器或游戏账号。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm'),{createHash,webcrypto}=require('node:crypto'),{harness}=require('../tests/native-navigation-harness.cjs'),P=require('../native-prediction-contract.js');
const hash=async b=>createHash('sha256').update(b).digest('hex');
const source=fs.readFileSync(path.join(process.argv[2],'app.ce02d6d06a.js'),'utf8');
async function run(body,rejected){
 const sha=await hash(body),build=sha.slice(0,10),hp=await P.habitatSource(source,hash),sp=P.stageSource(source,true);let loads=0;
 const h=harness({build,beforeCapture:n=>{const url=n.document.currentScript.src;Object.assign(n,{crypto:webcrypto,TextEncoder,TextDecoder,fetch:async(req,o)=>{assert.equal(req,url);assert.equal(o.cache,'only-if-cached');loads++;return {status:200,ok:true,url,body:new Blob([body]).stream()};}});
 for(const f of ['native-prediction-contract.js','nursery-target-prediction.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),n);
 }});
 h.namespace.CONFIG={STAGE_ODDS:[70,25,5]};
 h.namespace.Adventure=vm.runInNewContext('(()=>{const '+sp.step+'='+sp.stepBody+','+sp.tick+'='+sp.tickBody+','+hp.key+'='+hp.keyBody+';'+hp.zoneBody+';return {step:'+sp.step+',tick:'+sp.tick+',habitatKey:'+hp.key+',zonePool:'+hp.zone+'}})()');
 h.namespace.HABITATS={'Route 14|xy:kalos-route-14-area':{base:{704:15,705:3}}};
 let snap=h.bridge.read(true);
 for(let i=0;i<1500&&(rejected?!snap.adv.habitatStamp?.rejected:!snap.adv.habitatStamp?.verified);i++){await new Promise(r=>setTimeout(r,8));snap=h.bridge.read(true);}
 assert.equal(snap.adv.habitatStamp.verified,!rejected);assert.equal(snap.adv.habitatStamp.rejected,rejected);assert.equal(snap.nativeHabitats['Route 14|xy:kalos-route-14-area'].base[704],15);
 let count=h.requests.filter(r=>r.command==='roadHabitatTable').length;for(let i=0;i<5;i++)h.bridge.read(true);assert.equal(h.requests.filter(r=>r.command==='roadHabitatTable').length,count);
 h.namespace.HABITATS['Route 14|xy:kalos-route-14-area'].base[704]=19;assert.equal(h.bridge.read(true).nativeHabitats['Route 14|xy:kalos-route-14-area'].base[704],19);
 assert.equal(h.requests.filter(r=>r.command==='roadHabitatTable').length,count+1);
 assert.equal(loads,1);assert.equal(h.calls.length,0);
 console.log(JSON.stringify({sha,rejected,loads,tableReadsBefore:count,unchangedReadsReused:5,changedReads:1,nativeWrites:0}));
}
(async()=>{const i=source.indexOf('"Route 14|xy:kalos-route-14-area":'),j=source.indexOf('704:',i),k=source.indexOf(',',j),mutated=source.slice(0,j)+'704:15'+source.slice(k);assert.notEqual(mutated,source);await run(mutated,false);await run(source.replace('.HABITATS?.[','.HABITATS?.[0||'),true);})().catch(e=>{console.error(e);process.exitCode=1});
