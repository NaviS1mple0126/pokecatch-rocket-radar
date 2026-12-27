// 通过真实扩展桥接操作合成 namespace，不访问真实账号或存档。
module.exports = async function verify(inspect, game) {
  await game(`globalThis.__padBefore=__navigationTest.save;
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
      const pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,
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
    await game('__navigationTest.save=__padBefore;delete globalThis.__padBefore;true');
  }
};

module.exports.verifyOpening = async function verifyOpening(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__openingBefore=__navigationTest.save;
    __navigationTest.save={...__openingBefore,wildN:100,adv:{...__openingBefore.adv,unlocked:1,chapter:1,node:0,runs:0,battle:null,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'wild'},{type:'gym'}]}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false;
      const target={K:600,j:6,entryK:594,entries:[594,595],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      window.__openingPad={target,pageSwitches:0};
      __openingPad.pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,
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
      const pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,settings:()=>({mode:'speed',cutoff:'opening'}),busy:()=>locked,lock:on=>locked=on});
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
    await game('__navigationTest.save.adv.node=2;__navigationTest.save.adv.battle={kind:"trainer",enemies:[{id:25,shiny:false}]};true');
    await inspect(`(()=>{const state=PCG_NATIVE_NAVIGATION.read(true),base=state.wildN;let locked=false;
      const target={id:619,K:base+463,j:6,entryK:base+457,entries:[base+457],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:base};
      const pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,settings:()=>({mode:'speed',cutoff:'opening'}),busy:()=>locked,lock:on=>locked=on});
      window.__openingPad={target,pad};pad.pulse();return true;})()`);
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(await game('__navigationTest.calls.length'),start+4);
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'),['restart',1]);
    assert.equal(await game('__navigationTest.save.wildN'),104);
    assert.equal(await game('__navigationTest.save.adv.battle'),null);
  } finally {
    await inspect('__openingPad.pad.cancel();delete window.__openingPad;true');
    await game('__navigationTest.save=__openingBefore;delete globalThis.__openingBefore;true');
  }
};

// 使用真实双世界通道复现旧保存落后：交接后缺少快照时等待，恢复后只在合法点进章。
module.exports.verifyFreshness = async function verifyFreshness(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__freshBefore=__navigationTest.save;
    __navigationTest.save={...__freshBefore,wildN:100,adv:{...__freshBefore.adv,chapter:1,node:2,runs:0,battle:null,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'gym'}]}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false;
      const target={K:140,chId:2,j:6,entryK:134,entries:[134,135],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      const pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,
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
    await game('__navigationTest.save=__freshBefore;delete globalThis.__freshBefore;true');
  }
};

// 同一原生桥接会话中切换策略，验证等待结算后的真实调用与状态反馈。
module.exports.verifySwitch = async function verifySwitch(inspect, game) {
  const assert = require('node:assert/strict');
  await game(`globalThis.__switchBefore=__navigationTest.save;
    __navigationTest.save={...__switchBefore,wildN:100,adv:{...__switchBefore.adv,chapter:1,node:1,runs:0,
      nodes:[{type:'wild'},{type:'wild'},{type:'trainer'},{type:'gym'}],battle:{kind:'wild',wk:99}}};true`);
  const start = await game('__navigationTest.calls.length');
  try {
    await inspect(`(() => {const state=PCG_NATIVE_NAVIGATION.read(true);let locked=false,config={mode:'income'};
      const target={K:600,j:6,entryK:594,entries:[594,595],safe:true,deferred:true,
        scope:PCG_BERRIES.scope(state),lastBase:100};
      const pad=PCG_TRACKING_PADDING.create({getTrack:()=>target,enabled:()=>true,settings:()=>config,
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
    await game('__navigationTest.save=__switchBefore;delete globalThis.__switchBefore;true');
  }
};
