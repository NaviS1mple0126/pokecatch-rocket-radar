// 培育屋托管纯策略：默认关闭，只产生待验证意图，不调用任何游戏动作。
(function (root) {
  'use strict';
  const int = n => Number.isSafeInteger(n) && n >= 0;
  const uid = x => typeof x === 'string' && x.length > 0 && x.length <= 128;
  const level = n => int(n) && n > 0;
  const array = (x, max = 128) => Array.isArray(x) && x.length <= max;
  const unique = xs => new Set(xs).size === xs.length;
  const stop = reason => ({kind:'stop',reason}), wait = reason => ({kind:'wait',reason});
  const rowsOk = (a,max) => array(a,max) && a.every(m=>m && uid(m.uid) && level(m.level) && typeof m.ditto === 'boolean' && (m.singleGroup===null || uid(m.singleGroup))) && unique(a.map(m=>m.uid));
  const eggRows = a => array(a,4) && a.every(e=>e && uid(e.uid) && typeof e.ready==='boolean') && unique(a.map(e=>e.uid));
  const same = (a,b) => a.length===b.length && a.every(x=>b.includes(x));
  const flags = ['online','foreground','activeTab','nurseryScreen','clockSure','operationIdle','trackingIdle','offlineIdle','settlementIdle','modalIdle','userIdle','snapshotComplete'];
  function guard(cfg,s,now) {
    if(cfg?.enabled!==true)return '托管未开启';
    if(!uid(cfg.scope)||s?.scope!==cfg.scope)return '账号变化或未知';
    if(!int(now)||!int(s.observedAt)||now<s.observedAt||now-s.observedAt>1500)return '数据过期';
    if(flags.some(k=>s[k]!==true))return '现场不安全或状态待核实';
    if(!int(s.cap)||s.cap<1||s.cap>4||!rowsOk(s.residents,4)||s.residents.length>s.cap||!rowsOk(s.candidates,128))return '成员数据不完整';
    if(!unique([...s.residents,...s.candidates].map(x=>x.uid)))return '成员身份冲突';
    if(!array(cfg.queue,128)||!cfg.queue.every(x=>x&&uid(x.uid)&&level(x.target)&&x.target<=100)||!unique(cfg.queue.map(x=>x.uid)))return '训练名单无效';
    return null;
  }
  function plan(cfg,s,now=Date.now()) {
    const bad=guard(cfg,s,now);if(bad)return stop(bad);
    const active=new Map(cfg.queue.map(x=>[x.uid,x.target]));
    const action=(kind,u)=>({kind,uid:u,scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(x=>x.uid),hatched:s.hatched,eggUids:eggRows(s.eggs)?s.eggs.map(x=>x.uid):null});
    if(cfg.collectEggs===true){
      if(!int(s.hatched)||!eggRows(s.eggs))return stop('蛋位记录不完整');
      const egg=s.eggs.find(e=>e.ready===true);
      if(egg){if(s.eggPageVisible!==true||s.readyEggVisible!==true)return wait('请打开原生孵化器');return action('collect',egg.uid);}
    }
    if(s.residents.some(m=>m.ditto))return wait('当前百变怪在场，训练轮换暂停');
    const done=s.residents.find(m=>active.has(m.uid)&&m.level>=active.get(m.uid));
    if(done){if(s.residentPageVisible!==true||s.pcSpaceKnown!==true||!int(s.pcFree)||s.pcFree===0)return stop('原生取回条件待核实');return {...action('remove',done.uid),reason:'已达目标等级，原生取回后继续培养下一只'};}
    if(s.residents.length===s.cap)return wait('训练位已满');
    for(const item of cfg.queue){
      const mon=s.candidates.find(m=>m.uid===item.uid);
      if(!mon||mon.level>=item.target||mon.ditto||mon.eligible!==true)continue;
      if(mon.groupKnown!==true||s.residents.some(m=>m.groupKnown!==true||mon.singleGroup!==null&&m.singleGroup===mon.singleGroup))continue;
      if(s.residentPageVisible!==true||mon.buttonVisible!==true)return wait('请打开原生培育屋并定位候选');
      return action('add',item.uid);
    }
    return wait('没有可安全入驻的训练对象');
  }
  function verify(intent,before,after,now=Date.now()) {
    if(!intent||!uid(intent.uid)||before?.scope!==intent.scope||after?.scope!==intent.scope||before.observedAt!==intent.observedAt||
      !int(now)||!int(after.observedAt)||after.observedAt<=intent.observedAt||now-after.observedAt>1500||after.observedAt>now||
      !rowsOk(before.residents,4)||!rowsOk(after.residents,4)||!rowsOk(after.candidates,128)||!array(intent.residentUids,4)||
      !same(before.residents.map(x=>x.uid),intent.residentUids)||after.snapshotComplete!==true||after.foreground!==true||after.activeTab!==true||after.online!==true)return stop('无法复核操作结果');
    const next=after.residents.map(x=>x.uid),old=intent.residentUids;
    if(intent.kind==='add'&&!old.includes(intent.uid)&&same(next,[...old,intent.uid])&&!after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='remove'&&old.includes(intent.uid)&&same(next,old.filter(u=>u!==intent.uid))&&after.candidates.some(x=>x.uid===intent.uid))return {kind:'verified'};
    if(intent.kind==='collect'&&same(next,old)&&int(intent.hatched)&&Array.isArray(intent.eggUids)&&intent.eggUids.includes(intent.uid)&&after.hatched===intent.hatched+1&&eggRows(after.eggs)&&!after.eggs.some(e=>e.uid===intent.uid))return {kind:'verified',pause:true};
    return stop('结果未确认；停止，不自动重试');
  }
  function reduce(state={phase:'off'},event){
    if(!event||event.type==='disable')return {phase:'off'};
    if(event.type==='enable')return event.explicit===true&&uid(event.scope)?{phase:'armed',scope:event.scope}:{phase:'off'};
    if(state.phase==='off'||state.phase==='stopped'||state.phase==='paused')return state;
    if(event.scope!==state.scope)return {phase:'stopped',reason:'账号变化'};
    if(event.type==='plan'&&state.phase==='armed'){
      const result=plan(event.config,event.snapshot,event.now);
      return result.kind==='stop'?{phase:'stopped',reason:result.reason}:{phase:'armed',scope:state.scope,intent:result};
    }
    if(event.type==='begin'&&state.phase==='armed'&&state.intent&&event.confirmed===true&&['add','remove','collect'].includes(state.intent.kind)&&
      event.uid===state.intent.uid&&event.kind===state.intent.kind&&event.observedAt===state.intent.observedAt){
      const fresh=plan(event.config,event.snapshot,event.now);
      if(fresh.kind!==event.kind||fresh.uid!==event.uid||fresh.observedAt!==event.observedAt)return {phase:'stopped',reason:'动作前条件变化'};
      return {phase:'verifying',scope:state.scope,intent:fresh,before:event.snapshot};
    }
    if(event.type==='verify'&&state.phase==='verifying'){
      const result=verify(state.intent,state.before,event.snapshot,event.now);
      return result.kind==='verified'?{phase:result.pause?'paused':'armed',scope:state.scope}:{phase:'stopped',reason:result.reason};
    }
    return {phase:'stopped',reason:'无法确认操作顺序'};
  }
  const api={guard,plan,verify,reduce};root.PCG_NURSERY_CYCLE=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
