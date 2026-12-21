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
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['restart', 1]);
    assert.equal(await game('__navigationTest.calls.length'), start + 1);
    assert.match(await inspect('__switchPad.pad.describe()'), /速度优先已生效/);
    await inspect('__switchPad.change({mode:"custom",chapter:2});true');
    await new Promise(resolve => setTimeout(resolve, 50));
    assert.deepEqual(await game('__navigationTest.calls.at(-1)'), ['go', 2]);
    assert.equal(await game('__navigationTest.calls.length'), start + 2);
    assert.equal(await game('__navigationTest.save.wildN'), 100);
    assert.equal(await inspect('__switchPad.target.failure||null'), null);
  } finally {
    await inspect('__switchPad.pad.cancel();delete window.__switchPad;true');
    await game('__navigationTest.save=__switchBefore;delete globalThis.__switchBefore;true');
  }
};
