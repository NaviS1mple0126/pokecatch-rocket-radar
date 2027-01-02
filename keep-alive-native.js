// 保活只使用可观察的原生接口，不改真实可见性、不模拟用户输入。
(function(root){
 'use strict';
 function create({namespace,scope,context,busy,ready,build=()=>null}){
  let pushing=false,away=null;
  const blocked=ns=>{const s=ns?.Game?.S,a=s?.adv;return !a||!!(s.candy?.run||s.tower?.run||a.tower||a.league||a.event||a.zone||a.pending||a.reward||ns.CatchUp?.held||ns.CatchUp?.busy||ns.CatchUp?.pending);};
  function snapshot(){
   const ns=namespace(),g=ns?.Game,s=g?.S,c=context();
   if(!s||!c||c.save!==s)return {ready:false};
   const owner=ns.TabLock?.mine?.()===true&&ns.TabLock?.lost===false;
   return {ready:true,scope:scope(s),build:build(),owner,risky:blocked(ns),battle:!!s.adv.battle,paused:!!s.adv.paused,cloud:ns.Cloud?.saveState||'off',page:ns.App?.current||'',sleep:ns.Perf?.get?.('sleep')??null,clock:Gtime(g),tick:s.lastTick,away:!!away};
  }
  const Gtime=g=>typeof g?.time==='function'?g.time():null;
  function action(r){
   const ns=namespace(),v=snapshot(),g=ns?.Game,s=g?.S,fail=reason=>({ok:false,reason});
   if(r.command==='keepStatus')return v;
   if(!v.ready||!v.owner||v.scope!==r.scope||!ready())return fail('等待当前账号和原生存档核实');
   const box=name=>root.document.getElementById('pc-keep-'+name)?.checked===true;
   if(r.command==='keepResultCheck'){const m=root.document.querySelector('#modal-root.open .dexcard-modal'),buttons=m?.querySelectorAll('.modal-actions > button'),b=buttons?.length===1?buttons[0]:null;return {ok:box('results')&&!!b&&!b.disabled&&b.matches('.gold')&&!m.querySelector('input,select,textarea,form,[data-price],[data-cost]')&&(m.matches('.gf-modal,.cr-back:not(.tw-back),.ug-recap')||!!(m.querySelector('.dc-head .shiny-mk,.dc-head .dc-new')&&m.querySelector('.dc-hero.caught')))};}
   if(r.command==='keepRetry'){
    if(!box('reconnect')||pushing||v.risky||busy()||v.cloud!=='error'||root.navigator?.onLine!==true||typeof ns.Cloud?.pushNow!=='function')return fail('等待原生云存档重连条件');
    pushing=true;Promise.resolve().then(()=>{const n=snapshot();return n.owner&&n.scope===r.scope&&!n.risky&&n.cloud==='error'&&box('reconnect')&&ready()&&!busy()?ns.Cloud.pushNow():false;}).catch(()=>false).finally(()=>{pushing=false;});
    return {ok:true};
   }
   if(r.command==='keepSave'){
    if(v.risky||v.battle||v.paused||busy(r.kind)||v.cloud==='busy'||v.cloud==='lost'||typeof g.save!=='function')return fail('当前游戏或插件操作未结算，不能刷新');
    if(!['reload','update'].includes(r.kind)||!box(r.kind))return fail('刷新未授权');
    try{g.save();const project=q=>[q.lastTick,q.wildN,q.bossN,q.stats?.throws,q.adv?.chapter,q.adv?.node,q.adv?.runs,q.mons?.length,q.items];return {ok:root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(ns,s,scope,project)===true};}catch{return fail('原生存档未核实');}
   }
   if(r.command==='keepVisible'){
    if(v.risky||v.paused||busy()||typeof ns.App?.show!=='function')return fail('当前任务不宜切换原生页面');
    if(r.on===true&&box('visible')&&root.document.hidden===true&&v.page==='adventure'){
      // 不结束动画，不篡改 document.hidden；仅进入游戏自己的进度页面。
      ns.App.show('map');if(ns.App.current!=='map')return fail('游戏没有切到进度页');
      away={scope:v.scope};return {ok:true};
    }
    if(r.on===false&&away){const old=away;away=null;if(root.document.hidden===false&&old.scope===v.scope&&v.page==='map'){ns.App.show('adventure');return {ok:ns.App.current==='adventure'};}}
    return {ok:false};
   }
   if(r.command==='keepSleep'){
    if(v.risky||busy()||!Array.isArray(ns.Perf?.SLEEPS)||![0,120000,300000].every(n=>ns.Perf.SLEEPS.includes(n))||typeof ns.Perf?.set!=='function'||typeof ns.Perf?.get!=='function')return fail('当前构建的原生休眠设置待核实');
    const proof=r.record;
    if(!proof||proof.v!==1||proof.scope!==v.scope||proof.build!==v.build||!(/^[a-f0-9]{64}$/.test(v.build||''))||!ns.Perf.SLEEPS.includes(proof.before)||proof.before===0||proof.applied!==0)return fail('休眠设置回执的账号或游戏构建待核实');
    if(r.on===true&&box('active')&&root.document.hidden===false&&proof.phase==='prepared'&&ns.Perf.get('sleep')===proof.before){ns.Perf.set('sleep',0);return {ok:ns.Perf.get('sleep')===0};}
    if(r.on===false&&!box('active')&&proof.phase==='applied'&&ns.Perf.get('sleep')===0){ns.Perf.set('sleep',proof.before);return {ok:ns.Perf.get('sleep')===proof.before};}
    return fail('原生设置已变化，保留玩家当前选择');
   }
   return fail('未知保活请求');
  }
  return {action};
 }
 const api={create};root.PCG_KEEP_NATIVE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
