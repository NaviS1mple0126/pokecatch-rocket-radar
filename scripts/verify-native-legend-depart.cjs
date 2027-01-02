'use strict';
// 独立历史原包中的真实游戏、原生 Screen、MAIN 与隔离桥；惰性 DOM，不是 Chrome。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
function run(file){
 const visual=process.argv.includes('--visual');
 const model=fixture();model.adv.unlocked=100;model.eventTeams={'zone:150':['starter']};model.mons[0].ban=[];
 if(process.argv.includes('--six')){for(const [i,id] of [4,7,25,39,54].entries())model.mons.push({...model.mons[0],uid:'own-'+i,id,level:60+i,rank:i%3});model.eventTeams['zone:150']=model.mons.map(m=>m.uid);}
 const lab=openHistoricalGame(file,model,{fullModules:true,originalBusiness:true,clockFixture:true,bossVisualFixture:visual});
 const raw=visual?Buffer.from(lab.runJSON('raw')):fs.readFileSync(file);
 const init=lab.runJSON(`(()=>{const g=T.Game;T.Adventure.setChapter(0);g.save();try{T.App.show('pokedex')}catch{}return{page:T.App.current,state:T.LegendZones.state(T.LegendZones.get(150)),team:g.S.eventTeams['zone:150'],k:g.S.wildN};})()`);
 assert.equal(init.page,'pokedex');assert.equal(init.state,'open');
 const proof=attach(lab,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js','save-store.js','legend-team.js'],probeExpression:`PCG_NATIVE_NAVIGATION.legendDepart(150,150,T.Game.S.mons.map(m=>({...m})),()=>false)`,ready:r=>r?.available===true&&r.wait===true&&r.reason==='扫荡已停止或当前页面策略变化'});
 // 同一合成账号从真正原生图鉴直接出发，零编队/地图中转。另验证停止、错误个体及二次授权。
 if(visual)assert.equal(lab.runJSON("PCG_NATIVE_NAVIGATION.bossPad('bossPadCheck').target"),false,'外观投影仅恢复旧兼容权限，不授予一次性自动抓');
 const result=lab.runJSON(`(()=>{const g=T.Game,n=PCG_NATIVE_NAVIGATION,team=g.S.mons.map(m=>({...m})),go=()=>n.legendDepart(150,150,team,()=>true);
 let strict=true;const old=document.getElementById;document.getElementById=k=>k==='pc-page-mode'?{value:strict?'strict':'compatible'}:old?.call(document,k)||null;
 const denied=go();strict=false;const wrong=n.legendDepart(150,150,team.map((m,i)=>i===0?{...m,level:99}:m),()=>true),before=g.S.adv.zone||null;
 PCG_SAVE.read=()=>runtime.savedCopy();globalThis.departResult=null;PCG_LEGEND_TEAM_API.applyAndEnter(150,team,team.map(m=>m.uid),{foe:150,valid:()=>true}).then(r=>{globalThis.departResult=r},e=>{globalThis.departResult={error:String(e)}});
 return{denied,wrong,before};})()`);
 Object.assign(result,lab.runJSON(`(()=>{const g=T.Game,disk=runtime.savedCopy(),after={page:T.App.current,zone:g.S.adv.zone,k:g.S.wildN,team:g.S.eventTeams['zone:150'],diskZone:disk.adv.zone,diskK:disk.wildN},replay=PCG_NATIVE_NAVIGATION.legendDepart(150,150,g.S.mons.map(m=>({...m})),()=>true);return{r:departResult,after,replay,saveFailed:g.saveFailed};})()`));
 assert.equal(result.denied.called,false);assert.equal(result.wrong.called,false);assert.equal(result.before,null);
 assert.equal(result.r.native,true,JSON.stringify(result));assert.equal(result.r.ok,true,JSON.stringify(result));assert.equal(result.after.page,'adventure');
 assert.equal(result.after.zone.id,150);assert.deepEqual(result.after.team,init.team);assert.deepEqual(result.after.diskZone,result.after.zone);assert.equal(result.after.k,init.k);assert.equal(result.after.diskK,init.k);assert.equal(result.replay.called,false);
 const failed=lab.runJSON(`(()=>{runtime.restore(save);const g=T.Game,n=PCG_NATIVE_NAVIGATION;T.Adventure.setChapter(0);g.save();try{T.App.show('pokedex')}catch{}const team=g.S.mons.map(m=>({...m})),before=runtime.savedCopy().adv.zone||null;
 runtime.clock.saveDenied=true;const r=n.legendDepart(150,150,team,()=>true),replay=n.legendDepart(150,150,team,()=>true),disk=runtime.savedCopy().adv.zone||null;runtime.clock.saveDenied=false;
 return{before,r,replay,disk,live:g.S.adv.zone||null,failed:g.saveFailed};})()`);
 assert.equal(failed.before,null);assert.equal(failed.r.called,true,JSON.stringify(failed));assert.equal(failed.r.ok,false,JSON.stringify(failed));assert.equal(failed.replay.called,false);assert.equal(failed.disk,null);
 console.log(JSON.stringify({sha:lab.sha,bridge:proof,syntheticDom:true,init,...result,failed}));
}
function unknown(file){
 const original=fs.readFileSync(file),variant='berry-native-numbers',raw=require('./berry-source-fixtures.cjs').fixtureBytes(original,variant);
 const model=fixture();model.adv.unlocked=100;model.eventTeams={'zone:150':['starter']};model.mons[0].ban=[];
 const lab=openHistoricalGame(file,model,{fullModules:true,originalBusiness:true,clockFixture:true,berrySourceFixture:variant});
 const before=lab.runJSON(`(()=>{T.Adventure.setChapter(0);T.Game.save();try{T.App.show('pokedex')}catch{}return{page:T.App.current,zone:T.Game.S.adv.zone||null,k:T.Game.S.wildN};})()`);
 const bridge=attach(lab,raw,{holdout:false,modules:['native-legend-depart.js','cloud-account-epoch.js'],probeExpression:`(()=>{const n=PCG_NATIVE_NAVIGATION;return{read:n.roadRuleStatus(),depart:n.legendDepart(150,150,[{...T.Game.S.mons[0]}],()=>true)}})()`,ready:r=>r?.read?.verified===true&&r?.depart?.available===false});
 const result=lab.runJSON(`(()=>{const n=PCG_NATIVE_NAVIGATION;return{read:n.roadRuleStatus(),depart:n.legendDepart(150,150,[{...T.Game.S.mons[0]}],()=>true),targetCheck:n.bossPad('bossPadCheck'),after:{page:T.App.current,zone:T.Game.S.adv.zone||null,k:T.Game.S.wildN}}})()`);
 assert.equal(result.read.verified,true);assert.equal(result.depart.available,false);assert.equal(result.depart.called,false);assert.equal(result.targetCheck?.target,false,'未知构建不得授予指定神兽自动抓权限');assert.deepEqual(result.after,before);
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,bridge,syntheticDom:true,before,...result}));
}
for(const file of process.argv.slice(2).filter(f=>!f.startsWith('--')))(process.argv.includes('--unknown')?unknown:run)(file);
