// 已审查原包 + 独立合成队伍，图鉴/地图/培育屋输入期间比较原生最大按钮的消费循环与插件批次。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const [file,page='pokedex',mode='rocket']=process.argv.slice(2);
assert.ok(['map','pokedex','pension'].includes(page)&&['rocket','native'].includes(mode));
const fixture={trainer:{id:42,since:1700000000,name:'synthetic-candy-batch'},lastTick:1798000000000,wildN:100,money:100000,items:{'exp-candy-s':300},dex:{},seen:{},buffs:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:131,uid:'fixtureA',level:20,xp:3,rank:5,shiny:true,reg:'kanto'}],team:['fixtureA'],road:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
(async()=>{
 const h=openHistoricalGame(file,fixture,{originalBusiness:true,fullModules:true,clockFixture:true,officialEvolutionFreeze:true}),run=s=>h.runJSON(s);
 assert.equal(run('(()=>{T.Game.save();try{T.App.show('+JSON.stringify(page)+')}catch{}return T.App.current})()'),page);
 attach(h,fs.readFileSync(file),{holdout:false,cacheMode:process.env.CANDY_CACHE_MODE||'public-worker-stale',modules:['save-store.js','cloud-account-epoch.js','nature-forecast.js','nature-native.js','candy-planner.js','candy-native.js'],beforeProbeExpression:`(()=>{T.App.__historyFreeze();globalThis.trace=[];globalThis.field={tagName:'INPUT',type:'search',value:'精灵',selectionStart:0,selectionEnd:1};document.activeElement=field;
 for(const key of ['show','refresh','refreshHeader']){const original=T.App[key];T.App[key]=function(...args){trace.push(key);return original.apply(this,args);};}return true;})()`,probeExpression:'PCG_NATIVE_NAVIGATION.candyStatus({scope:PCG_NATIVE_NAVIGATION.liveScope(),uid:"fixtureA"})',ready:s=>!!s?.mon});
 assert.equal(run(`(()=>{delete runtime.clock.raidTime;globalThis.n=PCG_NATIVE_NAVIGATION;globalThis.g=T.Game;globalThis.p=PCG_CANDY_PLANNER;globalThis.uid='fixtureA';globalThis.scope=n.liveScope();globalThis.before=n.candyStatus({scope,uid});
 const opt={target:24,reserve:Object.fromEntries(p.ITEMS.map(k=>[k,0])),policy:'saveRare'};globalThis.use=p.plan(before,opt)?.use;globalThis.arm=n.candyArm({scope,uid,snapshot:before,options:opt,use,wholeRecipe:true});trace.length=0;
 return before.mon.location==='team'&&use['exp-candy-s']===294&&arm.ok;})()`),true);
 const start=performance.now(),turns=[];let left=294;
 while(left){
  await new Promise(r=>setTimeout(r,4)); const begin=performance.now();
  const result=mode==='native'?run(`(()=>{let count=0;g.holdSave(true);try{for(let j=0;j<294;j++){if(!g.useItem(uid,'exp-candy-s'))break;count++;}}finally{g.holdSave(false);}g.save();return {count};})()`):run(`(()=>{const r=n.candyAct({scope,uid,recipe:{...use,'exp-candy-s':${left}},before},arm.grant);if(!r.ok||!r.called||!r.finished&&!r.yielded)throw Error('原生回执异常 '+JSON.stringify(r));before=r.after;return {count:r.verifiedUse['exp-candy-s']};})()`);
  turns.push({count:result.count,ms:+(performance.now()-begin).toFixed(1)});assert.ok(result.count>0&&result.count<=left);left-=result.count;
 }
 const ms=+(performance.now()-start).toFixed(1);
 const end=run(`(()=>{const disk=runtime.savedCopy();return {page:T.App.current,level:g.getMon(uid).level,stock:g.itemCount('exp-candy-s'),savedLevel:disk.mons.find(x=>x.uid===uid).level,savedStock:disk.items['exp-candy-s'],focus:document.activeElement===field&&field.value==='精灵'&&field.selectionStart===0&&field.selectionEnd===1,trace,replay:'${mode}'==='rocket'?n.candyAct({scope,uid,recipe:use,before},arm.grant).called:null};})()`);
 assert.deepEqual(end,{page,level:24,stock:6,savedLevel:24,savedStock:6,focus:true,trace:[],replay:mode==='rocket'?false:null});
 console.log(JSON.stringify({sha:h.sha,mode,turns,ms,longestMs:Math.max(...turns.map(t=>t.ms)),end}));
})().catch(e=>{console.error(e);process.exitCode=1;});
