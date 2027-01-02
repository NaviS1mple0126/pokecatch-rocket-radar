'use strict';
// 原生真实遭遇与四次投球口径：完整异色图鉴的合成账号，无网络或真实玩家资料。
const fs=require('node:fs'),assert=require('node:assert/strict'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const {fixture}=require('./verify-historical-road-runtime.cjs');
const modules=['data.js','catch-data.js','prevoLevel.js','habitats.js','encounter-data.js','save-store.js','road-shiny.js','encounters.js','routing.js','berries.js','actual-odds.js','shiny-bonus.js','shiny-inventory.js','capture-outcome.js','tracking-controller.js','tracking-recovery.js','tracking.js','map-actions.js','hud-ui.js','wishlist.js','road-display-plan.js'];
function trial(completed=false){
 const G=T.Game,A=T.Adventure;
 runtime.restore(save);
 const chapter=T.STORY.CHAPTERS.findIndex((row,i)=>row.league&&T.STORY.regionOf(i)?.key==='kanto');
 G.S.adv.unlocked=chapter+5;
 if(completed){A.setChapter(chapter);G.S.mons[0].id=150;G.S.mons[0].level=100;G.S.mons[0].rank=5;G.healTeam();A.setChapter(0);}
 const before=JSON.parse(JSON.stringify(G.S));
 const regionDoneBefore=G.regionDone('kanto');const entered=A.setChapter(chapter);if(!entered)throw Error('原生联盟进图失败');
 const after=JSON.parse(JSON.stringify(G.S)),types=after.adv.nodes.map(n=>n.type);
 let moves=0;
 for(let i=0;i<300&&G.S.adv.chapter===chapter;i++){const result=A.step();if(result.length)moves++;if(G.S.adv.pending||G.S.adv.reward||G.S.adv.zone||G.S.adv.event)break;}
 const final=G.S;
 return {chapter,completed,regionDoneBefore,types,moves,beforeK:before.wildN,afterEnterK:after.wildN,afterStepsK:final.wildN,enterChanges:Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])),stepChanges:Object.keys(after).filter(k=>JSON.stringify(after[k])!==JSON.stringify(final[k])),leagueBefore:before.adv.league??null,leagueAfter:after.adv.league??null,statsBefore:before.stats,statsAfterEnter:after.stats,statsAfterSteps:final.stats,itemsBefore:before.items,itemsAfterSteps:final.items,missionsBefore:before.adv.badges,missionsAfter:final.adv.badges,teamSame:JSON.stringify(before.team)===JSON.stringify(final.team),finalChapter:final.adv.chapter,finalNode:final.adv.node,pending:!!final.adv.pending,reward:!!final.adv.reward};
}

for(const file of process.argv.slice(2).filter(f=>f!=='--numbers')){
 const variant=process.argv.includes('--numbers')?'berry-native-numbers':null,f=fixture(),raw=fs.readFileSync(file),bytes=variant?require('./berry-source-fixtures.cjs').fixtureBytes(raw,variant):raw,lab=openHistoricalGame(file,f,{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture:variant});
 const bridge=attach(lab,bytes,{holdout:false,modules,probeExpression:'(()=>{const n=PCG_NATIVE_NAVIGATION;return {...n.roadRuleStatus(true),rate:n.read(true)?.adv?.roadRate,habitat:n.read(true)?.adv?.habitatStamp}})()',ready:r=>r?.verified&&r?.quiet&&r?.rate?.base&&r?.habitat?.verified});
 console.log(JSON.stringify({sha:lab.sha,reference:lab.referenceSha,variant,bridge,cases:{incomplete:lab.runJSON('('+trial.toString()+')()'),completed:lab.runJSON('('+trial.toString()+')(true)')}}));
}
