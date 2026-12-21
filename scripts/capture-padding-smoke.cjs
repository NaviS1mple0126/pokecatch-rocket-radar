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
