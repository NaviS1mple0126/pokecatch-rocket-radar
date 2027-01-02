'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],day='2026-12-31',calendar={v:1,day,raids:{from:day,days:{[day]:{kanto:132}}}},engine=fs.readFileSync('sandbox/raidlab-engine.js','utf8');
for(const key of ['raid:kanto:2026-12-31:132','rotom']){
 const raid=key.startsWith('raid:'),s=fixture();s.lastTick=Date.parse(day+(raid?'T09:00:00Z':'T12:00:00Z'));s.bossN=0;s.adv.unlocked=100;s.travel={to:['kanto','johto','hoenn','sinnoh','unova','kalos'],at:s.lastTick-1000};s.adv.badges=['Maître'];s.mons=[150,248,635,445,461,625].map((id,i)=>({id,uid:'u'+i,level:100,rank:5,shiny:true,xp:0,reg:'kanto'}));s.team=s.mons.map(m=>m.uid);s.road=s.team.slice();s.eventTeams={'raid:kanto':['u0','u1']};s.raids={pity:{kanto:{n:0,whole:true,date:day}},done:{}};s.stats={battles:0,throws:0,caught:0};s.dex={};
 const lab=openHistoricalGame(file,s,{originalBusiness:true,modules:['sandbox/raidlab-roster.js','sandbox/raidlab-snapshot.js','sandbox/raidlab-battle.js']});lab.runJSON('(()=>{'+engine+';globalThis.command=dispatch;return true})()');
 lab.startAsync(`(async()=>{await command({name:'init',source:raw,save,dayfile:${JSON.stringify(JSON.stringify(calendar))}});const f=await command({name:'bossForecast',args:{horizon:10},save});const pace=await command({name:'bossPadPace',args:{key:${JSON.stringify(key)}},save});return {option:f.options.find(x=>x.key===${JSON.stringify(key)}),pace};})()`);
 const r=lab.finishAsync();console.log(JSON.stringify({build:lab.sha.slice(0,10),...r}));assert(r.pace.samples>0&&r.pace.msPerK>0);assert.equal(r.pace.K,0);assert.equal(r.pace.simulated,true);
}
