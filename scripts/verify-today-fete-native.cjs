// 实际游戏数据 + 扩展 MAIN 桥 + 合成账号。仅在测试副本设置时间/进度，不领取奖励、不联网。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs'),{fixture}=require('./verify-historical-nursery.cjs');
function verify(file){
  const bytes=fs.readFileSync(file),modules=['today-legends.js'];
  const lab=openHistoricalGame(file,fixture(),{modules,fullModules:true,originalBusiness:true,clockFixture:true});
  const bridge=attach(lab,bytes,{holdout:false,modules,probeExpression:'PCG_NATIVE_NAVIGATION.legendSummary()',ready:x=>!!x?.scope});
  const rows=lab.runJSON(`(()=>{const G=T.Game,s=G.S,F=T.Fete,base=Date.parse(T.CONFIG.FETE200.FROM),end=base+F.msLeft(base),rows=[];
    for(const [name,at,progress,got] of [['未开放',base-1,0,0],['刚开放',base,0,0],['首次打开',base+1,1000,0],['部分领取',base+2,1000,1],['已领取',end-1,1000,6],['已关闭',end,1000,0]]){
      runtime.clock.raidTime=at;s.adv.unlocked=progress;delete s.fete200;
      if(got)s.fete200={got:Object.fromEntries(F.regions().slice(0,got).map(r=>[r.key,{id:1,uid:'fixture'}]))};
      const before=JSON.stringify(s),row=PCG_NATIVE_NAVIGATION.legendSummary().events?.find(e=>e.kind==='fete200')||null;
      if(JSON.stringify(s)!==before)throw Error(name+'：读取庆典修改了存档');
      const states=F.open(at)?F.regions().map(r=>F.state(r.key)):null;
      if(states){const ready=states.filter(x=>x==='ready').length,claimed=states.filter(x=>x==='got').length;
        if(!row||row.until!==end||row.ready!==ready||row.claimed!==claimed||row.total!==states.length)throw Error(name+'：与原生不同');
      }else if(row)throw Error(name+'：窗口外展示了活动');
      rows.push({name,phase:row?.phase||null,ready:row?.ready??null,claimed:row?.claimed??null});
    }
    return rows;
  })()`);
  assert.deepEqual(rows.map(r=>r.phase),[null,'locked','eligible','eligible','done',null]);
  return {build:bridge.build,rows};
}
if(require.main===module)for(const file of process.argv.slice(2))console.log(JSON.stringify(verify(file)));
module.exports={verify};
