'use strict';
// 仅合成档真实原包、正式 MAIN/隔离桥，验证库存来源、分背包、满家族和自动候选。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','hud-ui.js','road-display-plan.js'];
function exercise(){
 const g=T.Game,N=PCG_NATIVE_NAVIGATION,P=PCG_ROAD_DISPLAY_PLAN;
 const must=(v,msg)=>{if(!v)throw Error(msg)},mon=(id,uid,reg='kanto')=>({id,uid,reg,shiny:true,level:50,xp:0,rank:0});
 const s=g.S;s.mons.push(mon(1,'family-bag'),mon(2,'family-second'),mon(10,'other-family'));
 s.pension.mons.push({mon:mon(3,'family-nursery'),at:0});s.under={slots:[{mons:[mon(1,'family-under')]}]};s.worldOuts=[{mon:mon(1,'family-escrow')}];
 const results=[];
 const check=(region='kanto')=>{
  const before=JSON.stringify(g.S),frame=N.read(true),data=frame.adv.roadFamily;
  const ch=PC_ENCOUNTER_DATA.chapters.findIndex(c=>c.region===region),inv=PCG_SHINY_INVENTORY.create(frame),pool=g.famPool(region,true),head=g.famRoot(1),own=pool.filter(m=>g.famRoot(m.id)===head).length,free=g.famFree(1,pool);
  const family=inv.roadFamily(1,ch);must(family.owned===own&&family.remaining===free,'原生库存或余量不符');
  const row=id=>({id,name:PC_DATA[id].n,rate:255,probability:1,chId:ch,entryK:198,j:2,captureOutcome:{state:'catch'}});
  const picked=P.autoRows([row(1),row(10),row(25)],100,inv).map(r=>r.id);
  must(picked.length>0&&inv.roadFamily(picked[0],ch).owned===0&&(region!=='kanto'||picked[0]===25),'空家族没有优先 '+JSON.stringify({picked,region}));if(free===0)must(!picked.includes(1),'满家族仍被选择');
  must(JSON.stringify(g.S)===before,'原生家族查询写入存档');
  return {region,group:data.byRegion[region],owned:own,remaining:free,picked,saveUnchanged:true,sourceUids:pool.filter(m=>g.famRoot(m.id)===head).map(m=>m.uid)};
 };
 results.push(check());
 // 原生家族库存也会随交换撤出/在培育或地下状态变动实时调整。
 s.worldOuts=[];s.under.slots=[];results.push(check());
 // 模拟原生分背包：同一家族另一背包的库存不得算到当前地区。
 s.link={from:'kanto',to:'johto',side:'from',stash:{mons:[]}};s.mons.push(mon(1,'family-other-bag','johto'));
 results.push(check('kanto'),check('johto'));
 return results;
}
const file=process.argv[2],raw=fs.readFileSync(file),lab=openHistoricalGame(file,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true});
attach(lab,raw,{holdout:false,cacheMode:'miss',modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {phase:n.compatStatus()?.phase,rate:n.read(true)?.adv?.roadRate}})()',ready:r=>r?.phase==='cache'});
const result=lab.runJSON('('+exercise.toString()+')()');assert.equal(result[0].owned,5);assert.equal(result[0].remaining,0);assert.equal(result[1].owned,3);assert.ok(result[1].remaining>0);assert.equal(result[2].owned,3);assert.equal(result[3].owned,1);console.log(JSON.stringify({sha:lab.sha,result}));
