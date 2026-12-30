'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {fixture,env,attach,modules}=require('./verify-historical-road-runtime.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),P=require('../native-prediction-contract.js');
const hash=async b=>crypto.createHash('sha256').update(b).digest('hex');
function trial(){
 const g=T.Game,ad=T.Adventure,bridge=PCG_NATIVE_NAVIGATION,chapter=91,step=T.STORY.CHAPTERS[chapter].steps.find(n=>n.kind==='route'&&n.name==='Route 14'),key=ad.habitatKey(step),table=T.HABITATS[key],raw=table.base;
 g.S.adv.chapter=chapter;g.S.adv.unlocked=chapter;
 const now=g.now();
 const collect=()=>{const save=bridge.read(true),e=PCG_ENCOUNTERS.create(save,now),n=e.nodes(chapter).find(n=>n.name===step.name);
  const a=e.pool(n,chapter).filter(x=>x.w>0).map(x=>({id:x.id,w:x.w,min:x.min,max:x.max})),b=ad.__habitatPool(ad.__habitatRaw(step),{...step,lv:n.lv},chapter).filter(x=>x.w>0).map(x=>({id:x.id,w:x.w,min:x.min,max:x.max}));
  const nativeMatches=JSON.stringify(a)===JSON.stringify(b);
  return {save,e,n,a,b,nativeMatches};
 };
 collect();const state=JSON.stringify(g.S);let original=collect();if(!original.save.adv.habitatStamp?.verified||!original.nativeMatches)throw Error(JSON.stringify({orig:original.a,native:original.b,stamp:original.save.adv.habitatStamp}));
 raw[704]*=7;const changed=collect();if(!changed.nativeMatches||changed.e.cacheKey()===original.e.cacheKey())throw Error(JSON.stringify({actual:changed.a,native:changed.b}));
 let witness=null;for(let k=125;k<2125;k++){let a=original.e.predict(original.n,chapter,k),b=changed.e.predict(changed.n,chapter,k);if(a?.id!==b?.id&&b?.id===704){witness={k,before:a.id,after:b.id};break}}
 if(!witness)throw Error('权重变化未改变实际预测');
 raw[90000001]=1;const unknown=collect();if(unknown.a.length!==0)throw Error('新增未支持物种不应猜');
 delete raw[90000001];raw[704]=original.a.find(r=>r.id===704).w;
 const restored=collect();if(!restored.nativeMatches||state!==JSON.stringify(g.S))throw Error(JSON.stringify({matched:restored.nativeMatches,diff:Object.keys(g.S).filter(k=>JSON.stringify(JSON.parse(state)[k])!==JSON.stringify(g.S[k]))}));
 return {key,phase:original.e.phase,weightsBefore:original.a.find(x=>x.id===704)?.w,weightsAfter:changed.a.find(x=>x.id===704)?.w,witness,nativeMatches:true,negativeNewSpecies:true,unchangedSave:true,bridgeReads:roadTrace.filter(x=>x.command==='roadHabitatTable').length};
}
(async()=>{for(const name of ['443c0fff1a','a01ad7ce1a','a1d85fb417','a8d6877e98','ce02d6d06a']){
 const file=path.join(process.argv[2],`app.${name}.js`),s=fs.readFileSync(file,'utf8'),p=await P.habitatSource(s,hash);assert.ok(p);
 // 原生本地包数据改变，不触碰函数代码；未知 SHA 的规则合同仍接受。
 const m=s.indexOf('Os.HABITATS='),i=s.indexOf('"Route 14|xy:kalos-route-14-area":',m),j=s.indexOf('704:',i),end=s.indexOf(',',j);
 assert.ok(i>=0&&j>i&&end-j<20);const mutated=s.slice(0,j)+'704:15'+s.slice(end);assert.notEqual(mutated,s);
 assert.ok(await P.habitatSource(mutated,hash));
 assert.equal(await P.habitatSource(s.replace('.HABITATS?.[','.HABITATS?.[0||'),hash),null);
 const lab=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,roadHabitatProbe:true,modules});
 lab.runJSON('('+env.toString()+')()');
 lab.runJSON(`(()=>{const P=PCG_NATIVE_PREDICTION_CONTRACT,r=P.createHabitatReader(),profile=${JSON.stringify(p)};globalThis.PCG_GAME_COMPAT={bind:(url,n)=>Object.assign(()=>null,{roadStage:()=>n.CONFIG.STAGE_ODDS,roadHabitat:()=>r.read(n,profile)})};return true})()`);
 for(const f of ['navigation-main.js','navigation-bridge.js'])lab.runJSON(`(()=>{(0,eval)(${JSON.stringify(fs.readFileSync(path.join(__dirname,'..',f),'utf8'))});return true;})()`);
 lab.runJSON('('+attach.toString()+')()');
 console.log(JSON.stringify({build:name,sha256:lab.sha,unknownSha:await hash(mutated),...lab.runJSON('('+trial.toString()+')()')}));
}})().catch(e=>{console.error(e);process.exitCode=1});
