// 五个历史原包的确切异色入包回执；只使用合成存档，原生战斗/投球/写入不改动，不联网。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {openHistoricalGame}=require('./historical-game-harness.cjs');
const anchor=Date.parse('2026-12-23T09:00:00Z');
function fixture(id,foe,forms,ids){
  const mons=ids.map((id,i)=>({uid:'hist'+i,id,level:100,xp:0,rank:5,shiny:true,caughtAt:anchor-86400000}));
  return {trainer:{id:42,since:1700000000,name:'synthetic'},lastTick:anchor,wildN:100,money:100000,items:{},dex:{},seen:{},buffs:{},
    stats:{battles:100,throws:0,caught:0},mons,team:mons.map(m=>m.uid),road:mons.map(m=>m.uid),
    adv:{chapter:0,unlocked:1,node:0,gifts:{starter:true},badges:[],speed:1,paused:false,capture:{on:true,target:'new',shiny:true},loops:[],runs:0,kept:{},layout:6,
      zone:{id,foe,elite:5,chroma:2,level:100,back:0},nodes:[{type:'static',id:foe,level:100,zone:id,elite:5,chroma:2,shiny:true,bg:'cave',ch:0,name:'Fixture zone'}]},
    elite:{[id]:{t:5,r:{t:5,ats:{5:anchor-1000}},...forms?{cxf:{[foe]:{won:anchor-1000}}}:{cx:{won:anchor-1000}}}}};
}
function replay(id,foe,forms){
  const check=(ok,msg)=>{if(!ok)throw Error(msg)},g=T.Game,span=60000,anchor=g.S.lastTick;
  const target={kind:'zone',id,foe,chroma:true},prefs=PCG_OFFLINE_PREFS;
  runtime.clock.raidTime=anchor+span;const initial=T.Adventure.offline(span);initial.run(0);
  const seed=JSON.parse(JSON.stringify(g.S)),enemy=seed.adv.battle?.enemies?.find(m=>m.id===foe);
  check(enemy?.shiny===true&&T.LegendZones.chromaStage(id,foe)===2,'原生捕获场与对手未就绪');
  // 仅合成低 HP 途中战斗起点来覆盖投球成功/失败；不代表真实玩家胜率。敌人、速度队列均来自原生。
  enemy.hp=1;seed.lastTick=anchor;
  const result=[];
  for(const index of [1,102]){
    const current=JSON.parse(JSON.stringify(seed));current.lastTick=anchor+index*101;
    // 0.6.40 神兽投球改用账号固定 bossN 随机域；隔离夹具选原生首个失败/成功序号，而不是换时间重抽。
    if(raw.includes('"bosscatch"')){
      const success=k=>[0,1,2,3].every(i=>g.fixedRoll('bosscatch',k,i)<Math.pow(T.CONFIG.ELITE.CHROMA.CATCH,.25));
      let k=1;while(k<4096&&success(k)!==(index===102))k++;
      check(k<4096,'未找到实际固定投球样本');current.bossN=k-1;
    }
    // 离线 RNG 锚点存在于 Adventure 闭包，每个样本调用新的原生游戏实例而非重新使用上次离线模拟。
    const trial=boot(raw,JSON.stringify(current));trial.restore(JSON.stringify(current));
    const s=T.Game.S,tick=s.lastTick;trial.clock.raidTime=tick+span;
    check(T.LegendZones.chromaStage(id,foe)===2,'未进入原生异色捕获阶段');
    const received=zoneCaptureReceipt(target,s,tick,span),sim=T.Adventure.offline(span);
    let eventAt=null,oracle=false;
    for(let j=0;j<60&&!sim.done&&!sim.failed;j++){
      sim.run(0);
      if(s.stats.throws>0){eventAt=elapsedFromProgress(span,sim.progress);oracle=!!received?.(sim.sum);break;}
    }
    const rec=forms?s.elite[id]?.cxf?.[foe]:s.elite[id]?.cx,m=s.mons.find(x=>x.id===foe&&x.uid===rec?.uid);
    const proofJob={id,target,tick,...(raw.includes('"bosscatch"')?{preciseK:(current.bossN??0)+1,preciseThrows:current.stats.throws}:{})},proof=prefs.captureProof(proofJob,s,()=>true);
    const live={scope:'17:42|all',lost:false,cloud:false,catchup:false,simulating:false,lockKnown:true,
      chromaCapture:{id,foe,forms,tick:s.lastTick,won:rec?.won??null,tries:rec?.tries??0}};
    const old={id,target,tick:tick-1,roll:3,limit:100};
    const canResume=prefs.restartableChroma(old,s,live,live.scope);
    check(s.stats.throws===1&&rec?.tries===1&&eventAt!=null,'本次未产生原生唯一投球');
    if(index===1){
      check(!m&&!rec.uid&&!rec.caught&&!oracle&&!proof&&canResume,'原生失败/未捕获状态错误');
      check(!prefs.restartableChroma(old,{...s,adv:{...s.adv,zone:{...s.adv.zone,chroma:1}}},live,live.scope),'挑战阶段错误恢复');
    }else{
      check(m?.shiny===true&&m.level===100&&m.tries===rec.tries&&m.caughtAt===rec.caught&&m.uid===rec.uid&&rec.caught>tick&&oracle&&proof&&!canResume,'缺确切原生异色入包回执');
      if(proofJob.preciseK)check(s.bossN===proofJob.preciseK&&!prefs.captureProof({...proofJob,preciseK:proofJob.preciseK+1},s,()=>true),'指定异色K或错误预约回执不符');
      check(!prefs.captureProof({...proofJob,target:{...target,foe:forms?38601:150}},s,()=>true),'错误形态或目标被接受');
      const wrong={...s,mons:s.mons.map(x=>x.uid===m.uid?{...x,shiny:false}:x)};
      check(!prefs.captureProof(proofJob,wrong,()=>true),'错误异色 UID 记录被接受');
    }
    result.push({sample:index,phaseBefore:2,eventAt,source:forms?'cxf':'cx',record:rec,received:m?{uid:m.uid,id:m.id,shiny:m.shiny,level:m.level,caughtAt:m.caughtAt,tries:m.tries}:null,
      nativeSummaryCaught:sim.sum.legend?.caught===true,pluginPrediction:oracle,pluginReceipt:proof,preciseK:proofJob.preciseK??null,bossN:s.bossN??null,canResume,throws:s.stats.throws});
  }
  return {id,foe,forms,samples:result};
}
if(require.main===module){
  const paths=process.argv.slice(2);assert(paths.length,'用法: node scripts/verify-offline-chroma-native.cjs <app.*.js> [...]');
  const engine=fs.readFileSync(path.join(__dirname,'../sandbox/raidlab-engine.js'),'utf8');
  for(const file of paths){
    const cases=[];
    for(const [id,foe,forms,ids] of [[721,721,false,[691,706,182,230,248,89]],[386,38602,true,[248,625,635,589,461,435]]]){
      const lab=openHistoricalGame(file,fixture(id,foe,forms,ids),{originalBusiness:true,modules:['offline-preferences.js']});
      lab.runJSON('(()=>{'+engine+';globalThis.zoneCaptureReceipt=zoneCaptureReceipt;globalThis.elapsedFromProgress=elapsedFromProgress;return true})()');
      const row=lab.runJSON('('+replay.toString()+')('+id+','+foe+','+forms+')');
      cases.push(row);assert.equal(row.samples.length,2);
      console.log(JSON.stringify({sha:lab.sha,fixture:'原生创建的等价低HP合成途中战斗，非实际胜率',...row}));
    }
    assert.equal(cases.length,2);
  }
}
