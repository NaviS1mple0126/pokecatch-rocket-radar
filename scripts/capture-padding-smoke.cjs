// 通过真实扩展桥接操作合成 namespace，不访问真实账号或存档。
module.exports = async function verify(inspect, game) {
  await game(`globalThis.__padBefore=__navigationTest.save;__navigationTest.allowPaddingCompat(true);
    __navigationTest.save={...__padBefore,wildN:100,adv:{...__padBefore.adv,chapter:0,node:1,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'gym'}]}};true`);
  try {
    const created = await inspect(`(() => {
      const state=PCG_NATIVE_NAVIGATION.read(true);
      const capture=PCG_CAPTURE_OUTCOME.evaluate({...state,buffs:{capture:{key:'golden-razz-berry',until:Date.now()+60000}}},
        {id:572,rate:255},4);
      const target={id:572,K:300,chId:2,j:6,entryK:294,entries:[294,295],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      let locked=false, handoffs=0;
      const pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,
        settings:()=>({mode:'custom',chapter:1,cutoff:'grass'}),
        busy:()=>locked,lock:on=>locked=on,lead:()=>5,handoff:()=>handoffs++});
      window.__padSmoke={pad,target,handoffs:()=>handoffs};pad.pulse();
      return {capture:capture.state,nodes:state.adv.nodes.map(n=>n.type)};
    })()`);
    await new Promise(resolve => setTimeout(resolve, 50));
    const first = await game('[__navigationTest.calls.at(-1),__navigationTest.save.wildN,__navigationTest.save.adv.chapter]');
    await game(`__navigationTest.save={...__navigationTest.save,wildN:102,
      adv:{...__navigationTest.save.adv,node:2,battle:{kind:'wild',wk:101}}};true`);
    await new Promise(resolve => setTimeout(resolve, 650));
    await inspect('__padSmoke.pad.pulse();true');
    const during = await game('__navigationTest.calls.length');
    await game('__navigationTest.save.adv.battle=null;true');
    await inspect('__padSmoke.pad.pulse();true');
    await new Promise(resolve => setTimeout(resolve, 50));
    const second = await game('[__navigationTest.calls.at(-1),__navigationTest.save.wildN,__navigationTest.calls.length]');
    await game('__navigationTest.save.wildN=280;true');
    const handed = await inspect('__padSmoke.pad.pulse()');
    require('node:assert/strict').equal(await inspect('__padSmoke.handoffs()'), 1);
    return { created, first, during, second, handed };
  } finally {
    await inspect('__padSmoke.pad.cancel();delete window.__padSmoke;true');
    await game('__navigationTest.allowPaddingCompat(false);__navigationTest.save=__padBefore;delete globalThis.__padBefore;true');
  }
};

module.exports.verifyOpening = async function verifyOpening(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__openingBefore=__navigationTest.save;__navigationTest.allowPaddingCompat(true);
    __navigationTest.save={...__openingBefore,wildN:100,adv:{...__openingBefore.adv,unlocked:1,chapter:1,node:0,runs:0,battle:null,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'wild'},{type:'gym'}]}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false;
      const target={K:600,j:6,entryK:594,entries:[594,595],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      window.__openingPad={target,pageSwitches:0};
      __openingPad.pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,
        settings:()=>({mode:'speed'}),busy:()=>locked,lock:on=>locked=on,
        progressPage:()=>{__openingPad.pageSwitches++}});
      __openingPad.pad.pulse();return true})()`);
    assert.equal(await game('__navigationTest.calls.length'), start);
    await game(`__navigationTest.save={...__navigationTest.save,wildN:102,
      adv:{...__navigationTest.save.adv,node:1,battle:{kind:'wild',wk:101}}};true`);
    await inspect('__openingPad.pad.pulse();true');
    assert.equal(await game('__navigationTest.calls.length'), start);
    // 等不到训练家后的第三草：模拟前两场完成，逐帧观察应在下一次75ms心跳前提交。
    await game('__navigationTest.save.adv.battle=null;__navigationTest.save.adv.node=2;true');
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['restart', 1]);
    assert.equal(await game('__navigationTest.calls.length'), start + 1);
    assert.equal(await game('__navigationTest.save.wildN'), 102);
    assert.equal(await inspect('__openingPad.pageSwitches'), 0);
    assert.equal(await inspect('__openingPad.target.failure||null'), null);
    // 远处固定预约只有赶路边界、没有真实物种路线，开启测速也必须按前段草重开。
    await inspect('__openingPad.pad.cancel();true');
    await game('__navigationTest.save.adv.node=2;true');
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true),base=state.wildN;let locked=false;
      const target={id:619,K:base+463,j:40,entryK:base+423,entries:[base+423],safe:false,routeUnknown:true,queueTarget:true,deferred:true,paddingHandedOff:true,
        scope:PCG_BERRIES.scope(state),lastBase:base,origin:PCG_TRACKING_CONTROLLER.anchor(state,base)};
      const pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,settings:()=>({mode:'speed',cutoff:'opening'}),busy:()=>locked,lock:on=>locked=on});
      window.__openingPad={pad,target};pad.benchmark(false);pad.pulse();return true;})()`);
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(await game('__navigationTest.calls.length'),start+2);
    assert.equal(await inspect('__openingPad.pad.meter.testing'),true);
    assert.equal(await inspect('__openingPad.target.safe'),false);
    assert.equal(await inspect('__openingPad.target.K'),565);
    await new Promise(resolve=>setTimeout(resolve,1100));
    await game('__navigationTest.save.wildN=104;__navigationTest.save.adv.node=2;true');
    await inspect('__openingPad.pad.pulse();true');await new Promise(resolve=>setTimeout(resolve,100));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'),['restart',1]);
    assert.equal(await game('__navigationTest.calls.length'),start+3);
    assert.equal(await inspect('__openingPad.pad.meter.stats(1,"opening").rounds'),1);
    assert.equal(await inspect('__openingPad.pad.meter.testing'),true);
    assert.equal(await inspect('__openingPad.target.K'),565);
    // 当前原生构建允许放弃截点外普通训练家，不能为前段草强等整场。
    await inspect('__openingPad.pad.cancel();true');
    await game('__navigationTest.allowPaddingCompat(false);__navigationTest.save.adv.node=2;__navigationTest.save.adv.battle={kind:"trainer",enemies:[{id:25,shiny:false}]};true');
    assert.equal(await inspect('PCG_NATIVE_NAVIGATION.read(true).adv.paddingBattleCut'),false,'合成脚本未核实不得放弃普通战斗');
    await game('__navigationTest.allowPaddingCompat(true);true');assert.equal(await inspect('PCG_NATIVE_NAVIGATION.read(true).adv.paddingBattleCut'),true);
    await inspect(`(()=>{const state=PCG_NATIVE_NAVIGATION.read(true),base=state.wildN;let locked=false;
      const target={id:619,K:base+463,j:6,entryK:base+457,entries:[base+457],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:base};
      const pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,settings:()=>({mode:'speed',cutoff:'opening'}),busy:()=>locked,lock:on=>locked=on});
      window.__openingPad={target,pad};pad.pulse();return true;})()`);
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(await game('__navigationTest.calls.length'),start+4);
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'),['restart',1]);
    assert.equal(await game('__navigationTest.save.wildN'),104);
    assert.equal(await game('__navigationTest.save.adv.battle'),null);
  } finally {
    await inspect('__openingPad.pad.cancel();delete window.__openingPad;true');
    await game('__navigationTest.allowPaddingCompat(false);__navigationTest.save=__openingBefore;delete globalThis.__openingBefore;true');
  }
};

// 使用真实双世界通道复现旧保存落后：交接后缺少快照时等待，恢复后只在合法点进章。
module.exports.verifyFreshness = async function verifyFreshness(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__freshBefore=__navigationTest.save;__navigationTest.allowPaddingCompat(true);
    __navigationTest.save={...__freshBefore,wildN:100,adv:{...__freshBefore.adv,chapter:1,node:2,runs:0,battle:null,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'gym'}]}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false;
      const target={K:140,chId:2,j:6,entryK:134,entries:[134,135],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      const pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,
        settings:()=>({mode:'custom',chapter:1,cutoff:'grass'}),busy:()=>locked,lock:on=>locked=on,
        handoff:()=>{target.handoffPending=false}});
      const runner=PCG_TRACKING_RUNNER.create({getTrack:()=>target,enabled:()=>true,busy:()=>locked,lock:on=>locked=on});
      window.__freshPad={pad,runner,target,dispatch:document.dispatchEvent,
        evaluate:PCG_TRACKING.evaluate,landing:PCG_TRACKING.landing,landed:PCG_TRACKING.landed};
      pad.pulse();return true})()`);
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.equal(await game('__navigationTest.calls.length'), start + 1);
    await game('__navigationTest.save.wildN=120;__navigationTest.save.adv.node=1;true');
    assert.equal(await inspect('__freshPad.pad.pulse()'), false);
    assert.equal(await inspect('__freshPad.target.paddingHandedOff'), true);
    await inspect(`document.dispatchEvent=function(event){
      if(event.type==='pcg-native-navigation-request-v1'&&JSON.parse(event.detail).command==='snapshot')return true;
      return __freshPad.dispatch.call(this,event)};true`);
    await game('__navigationTest.save.wildN=121;__navigationTest.save.adv.node=2;true');
    await inspect('__freshPad.runner.pulse();true');
    assert.equal(await inspect('PCG_NATIVE_NAVIGATION.read()'), null);
    assert.equal(await inspect('__freshPad.target.failure||null'), null);
    assert.equal(await inspect('__freshPad.target.lastBase'), 120);
    assert.equal(await game('__navigationTest.calls.length'), start + 1);
    await inspect('document.dispatchEvent=__freshPad.dispatch;__freshPad.runner.pulse();true');
    assert.equal(await inspect('__freshPad.target.lastBase'), 121);
    await inspect(`__freshPad.target.deferred=false;PCG_TRACKING.evaluate=()=>({state:'ready'});
      PCG_TRACKING.landed=PCG_TRACKING.landing=(track,save,base)=>track.entries.includes(base)?{entryK:base}:null;true`);
    await game('__navigationTest.save.wildN=134;__navigationTest.save.adv.node=3;true');
    await inspect('__freshPad.runner.pulse();true');
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['go', 2]);
    assert.equal(await game('__navigationTest.calls.length'), start + 2);
    assert.equal(await inspect('__freshPad.target.restarted'), true);
    assert.equal(await inspect('__freshPad.target.failure||null'), null);
  } finally {
    await inspect(`__freshPad.pad.cancel();__freshPad.runner.cancel();document.dispatchEvent=__freshPad.dispatch;
      PCG_TRACKING.evaluate=__freshPad.evaluate;PCG_TRACKING.landing=__freshPad.landing;PCG_TRACKING.landed=__freshPad.landed;delete window.__freshPad;true`);
    await game('__navigationTest.allowPaddingCompat(false);__navigationTest.save=__freshBefore;delete globalThis.__freshBefore;true');
  }
};

// 同一原生桥接会话中切换策略，验证等待结算后的真实调用与状态反馈。
module.exports.verifySwitch = async function verifySwitch(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__switchBefore=__navigationTest.save;__navigationTest.allowPaddingCompat(true);
    __navigationTest.save={...__switchBefore,wildN:100,adv:{...__switchBefore.adv,chapter:1,node:1,runs:0,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'gym'}],battle:{kind:'wild',wk:99}}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false,config={mode:'income'};
      const target={K:600,j:6,entryK:594,entries:[594,595],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      const pad=PCG_TRACKING_PADDING.create({compatible:s=>s?.adv?.paddingRuleVerified===true,getTrack:()=>target,enabled:()=>true,settings:()=>config,
        busy:()=>locked,lock:on=>locked=on,chapterName:ch=>'地图'+ch});
      window.__switchPad={pad,target,change:next=>{config=next;pad.resetSettings();pad.pulse()}};
      pad.pulse();__switchPad.change({mode:'speed'});return true})()`);
    assert.equal(await game('__navigationTest.calls.length'), start);
    assert.match(await inspect('__switchPad.pad.describe()'), /速度优先策略已切换.*等待当前战斗/);
    await game('__navigationTest.save.adv.battle=null;true');
    await inspect('__switchPad.pad.pulse();true');
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['go', 2]);
    assert.equal(await game('__navigationTest.calls.length'), start + 1);
    assert.match(await inspect('__switchPad.pad.describe()'), /速度优先已生效/);
    await inspect('__switchPad.change({mode:"custom",chapter:1});true');
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['go', 1]);
    assert.equal(await game('__navigationTest.calls.length'), start + 2);
    assert.equal(await game('__navigationTest.save.wildN'), 100);
    assert.equal(await inspect('__switchPad.target.failure||null'), null);
  } finally {
    await inspect('__switchPad.pad.cancel();delete window.__switchPad;true');
    await game('__navigationTest.allowPaddingCompat(false);__navigationTest.save=__switchBefore;delete globalThis.__switchBefore;true');
  }
};

// 仅注入 navigation-only 的本地合成游戏脚本。原生批量保存指纹与当前构建一致，
// 但保存只记内存计数，不触碰真实游戏或测试页的 localStorage。
module.exports.growthFixture = function growthFixture(source,fixture){
  let original=null;
  fixture.setupGrowth=kind=>{
    if(original)throw Error('合成训练未恢复');
    original={save:fixture.save,source:{...source}};
    const prefix=kind==='candy'?'c:':'t:',uid='growth-original';
    const mon={uid,id:716,level:5,xp:0,rank:5,shiny:true,reg:'kanto',taste:null,td:0};
    const clone={...mon,uid:prefix+uid,src:uid},p=fixture.save={...original.save,mons:[mon],team:[uid],road:[uid],pension:{mons:[]},
      items:{'exp-candy-big':0,'exp-candy-xl':0,'exp-candy-m':0,'exp-candy-s':114,'rare-candy':3,'mystery-candy':1,
        'taste-spicy':30,'taste-sour':30,'taste-dry':30,'taste-bitter':30,'taste-sweet':30},
      [kind]:{run:{floor:7,mons:[clone]}},adv:{...original.save.adv,node:0,nodes:[{type:'trainer',tower:7,candy:kind==='candy'}],tower:{kind},
        battle:{kind:'trainer',tower:7,allies:[null,clone.uid],enemies:[{uid:'enemy',id:25,shiny:false}]}}};
    const t=source,g={get S(){return fixture.save;}},values={'exp-candy-big':2000,'exp-candy-xl':500,'exp-candy-m':100,'exp-candy-s':81};
    let ct=false,Me=false,T=false,et=false,It=Date.now()-1000,saves=0,headers=0,refreshes=0,actions=[];
    const He=m=>{ct=m};function me(){}function Le(){saves++;return true;}
    function Oe(m){ct||Me||T||t.TabLock?.mine()===!1||(me(),t.FriendLend?.keep(),t.Cloud?.touch(m?.idle===!0),et=!Le(p),et||(It=Date.now()))}
    const ITEM={atk:'taste-spicy',def:'taste-sour',spa:'taste-dry',spd:'taste-bitter',spe:'taste-sweet'};
    const draw=(old,roll)=>{roll();roll();return {h:'atk',up:{spe:9.0377},sw:{},n:0};};
    t.Game=g;t.__pcgGrowthSmoke=false;fixture.allowGrowthCompat=()=>{t.__pcgGrowthSmoke=true;};t.TabLock={lost:false,mine:()=>true};t.Clock={sure:true};t.Cloud={checking:false,touch(){}};t.App={current:'adventure',refreshHeader(){headers++;},refresh(){refreshes++;}};
    t.CONFIG={MAX_LEVEL:100,EXP_CANDIES:Object.fromEntries(Object.keys(values).map(k=>[k,{}])),TASTES:{MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2}};
    t.FORMS={baseOf:id=>id};t.TASTES={ORDER:Object.keys(ITEM),ITEM,draw,feed:(old,stat)=>({t:old,no:stat===old?.h})};
    Object.assign(g,{DEX:{716:{legendary:true},25:{}},getMon:id=>id===clone.uid?clone:p.mons.find(m=>m.uid===id),bagOk:()=>null,
      capFor:()=>100,capped:m=>m.level>=100,rankOf:m=>m.rank,xpForNext:()=>100,expCandyXp:k=>values[k],itemCount:k=>p.items[k]??0,
      currentRegion:()=>({key:'kanto'}),holdSave:He,save:Oe,tastesOpen:()=>true,fixedRoll:(type,key,i)=>i===0?.1:.8,
      useItem(id,key){const m=g.getMon(id);if(!m||m.level>=100||!g.itemCount(key))return null;const before=m.level;
        if(key==='rare-candy'){m.level++;m.xp=0;}else if(values[key]){m.xp+=values[key];while(m.level<100&&m.xp>=100){m.level++;m.xp-=100;}}else return null;
        if(m.level===100)m.xp=0;p.items[key]--;actions.push([id,key]);g.save();return {levels:m.level-before};},
      useMystery(id){const m=g.getMon(id);if(!m||!g.itemCount('mystery-candy'))return null;const before=m.taste;let i=0;m.taste=draw(before,()=>g.fixedRoll('taste',id+':'+m.td,i++));m.td++;p.items['mystery-candy']--;actions.push([id,'mystery-candy']);g.save();return {taste:m.taste,before,trim:null};},
      feedTaste(){throw Error('未授权普通颜色');}});
    Object.defineProperties(g,{savedAt:{get:()=>It},saveFailed:{get:()=>et}});
    fixture.growthResult=()=>({level:mon.level,td:mon.td,stock:{...p.items},actions:actions.slice(),saves,headers,refreshes,held:ct,
      proof:JSON.stringify([p.adv,p[kind],p.team,p.road])});
    return fixture.growthResult();
  };
  fixture.restoreGrowth=()=>{if(!original)return;fixture.save=original.save;for(const k of Object.keys(source))if(!(k in original.source))delete source[k];Object.assign(source,original.source);original=null;delete fixture.growthResult;};
};
module.exports.verifyGrowth=async function verifyGrowth(inspect,game){
  const assert=require('node:assert/strict');
  for(const kind of ['candy','tower']){
    const before=await game(`__navigationTest.setupGrowth(${JSON.stringify(kind)})`);
    try{
      const unverified=await inspect(`(()=>{const n=PCG_NATIVE_NAVIGATION;return n.candyStatus({scope:n.liveScope(),uid:'growth-original',gateOnly:true});})()`);
      assert.equal(unverified,null,'未核实构建不能获得糖果执行状态');assert.deepEqual(await game('__navigationTest.growthResult()'),before,'核验时不改变背包与战斗');
      await game('__navigationTest.allowGrowthCompat();true');
      const result=await inspect(`(async()=>{
        const N=PCG_NATIVE_NAVIGATION,P=PCG_CANDY_PLANNER,Q=PCG_NATURE_PLANNER,uid='growth-original',scope=N.liveScope(),options={target:100,policy:'saveRare',reserve:Object.fromEntries(P.ITEMS.map(k=>[k,0]))};
        let s=N.candyStatus({scope,uid});if(!s?.safe)return {error:'糖果状态 '+JSON.stringify(s)};
        const plan=P.plan(s,options),use=plan?.use;if(!use||use['exp-candy-s']!==114||use['rare-candy']!==3)return {error:'配方 '+JSON.stringify(plan)};
        const arm=N.candyArm({scope,uid,snapshot:s,options,use,wholeRecipe:true});if(!arm.ok||!arm.maxRecipe)return {error:'批量授权 '+JSON.stringify(arm)};
        const remainder={...use};for(let i=0;i<20&&P.totalUse(remainder);i++){
          const recipe=P.recipePrefix(remainder,Math.min(arm.maxRecipe,P.totalUse(remainder))),r=N.candyAct({scope,uid,before:s,recipe},arm.grant);
          if(!r.ok){if(r.retryable){await new Promise(resolve=>setTimeout(resolve,10));continue;}return {error:'批量结果 '+JSON.stringify(r)};}
          for(const k of P.ITEMS)remainder[k]-=r.verifiedUse[k];s=r.after;if(r.finished)break;await new Promise(resolve=>setTimeout(resolve,10));
        }
        if(P.totalUse(remainder)||s.mon.level!==100)return {error:'等级 '+JSON.stringify(s)};
        const n=N.natureStatus({scope,uid,horizon:1});if(!n?.safe||!n.forecast?.length)return {error:'性格状态 '+JSON.stringify(n)};
        const target=Q.natureOf(n.forecast[0].taste),cfg={enabled:true,scope,uid,target:{up:target.up,dn:target.dn,td:n.mon.td+1,boost:null},allowRainbow:true,allowFlavor:true,maxRainbow:1,maxFlavor:128,reserveRainbow:0,reserveFlavor:0,spentRainbow:0,spentFlavor:0};
        const np=Q.plan(cfg,n,{now:Date.now()}),ng=N.natureArm(cfg);if(np.kind!=='rainbow'||!ng.ok)return {error:'性格授权 '+JSON.stringify([np,ng])};
        const nr=N.natureAct(np.intent,ng.grant),prefix=${JSON.stringify(kind==='candy'?'c:':'t:')};
        return {level:s.mon.level,natureOk:nr.ok,td:nr.after?.mon?.td,natureReason:nr.reason,candyClone:N.candyStatus({scope,uid:prefix+uid}),natureClone:N.natureStatus({scope,uid:prefix+uid})?.mon};
      })()`);
      assert.equal(result.error,undefined,kind+' '+result.error);assert.equal(result.level,100);assert.equal(result.natureOk,true,kind+' '+result.natureReason);assert.equal(result.td,1);assert.equal(result.candyClone,null);assert.equal(result.natureClone,null);
      const after=await game('__navigationTest.growthResult()');
      assert.equal(after.proof,before.proof,kind+' 战斗副本、队伍、路线不变');assert.equal(after.level,100);assert.equal(after.td,1);assert.equal(after.actions.length,118);assert.ok(after.actions.every(([uid])=>uid==='growth-original'));assert.equal(after.stock['exp-candy-s'],0);assert.equal(after.stock['rare-candy'],0);assert.equal(after.stock['mystery-candy'],0);assert.equal(after.held,false);assert.ok(after.saves>=3);assert.ok(after.headers>0);assert.equal(after.refreshes,0);
    }finally{await game('__navigationTest.restoreGrowth();true');}
  }
};
