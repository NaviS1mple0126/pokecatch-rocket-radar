// 同步锁内复核、调用一次原生入口、再只读确认；不直接写游戏字段。
(function(root){
  'use strict';
  const C=root.PCG_NURSERY_CYCLE || (typeof require==='function'?require('./nursery-cycle.js'):null);
  const R=root.PCG_NURSERY_RESUME || (typeof require==='function'?require('./nursery-resume.js'):null);
  const validUid=u=>typeof u==='string'&&u.length>0&&u.length<=128;
  const validQueue=q=>Array.isArray(q)&&q.length<=128&&q.every(x=>validUid(x?.uid)&&Number.isSafeInteger(x.target)&&x.target>=1&&x.target<=100)&&new Set(q.map(x=>x.uid)).size===q.length;
  function create({doc=root.document,read,guard,lock,unlock,arm,disarm,returnResident,eggAction,dismissResult,journal,clock=Date.now,status=()=>{}}){
    let cfg={enabled:false,collectEggs:false,scope:null,queue:[],parents:[],mode:'train'},phase='off',pending=null,lastUser=clock(),held=false,grant=null,session=null,closed=false,pageAttempt=null;
    function notice(text){status({phase,text});}
    function release(){if(held){held=false;unlock();}}
    function revoke(){if(grant){const id=grant.id;grant=null;try{disarm(id);}catch{/* 无授权不继续 */}}}
    function persistPause(){return session&&cfg.scope?journal.pause(cfg.scope,session).catch(()=>{notice('暂停状态未能持久保存，请检查扩展存储');return false;}):Promise.resolve(false);}
    function stop(text){phase='stopped';cfg={...cfg,enabled:false,collectEggs:false};pending=null;revoke();release();notice(text);persistPause();}
    function trusted(e){if(e.isTrusted)lastUser=clock();}
    doc.addEventListener?.('pointerdown',trusted,true);doc.addEventListener?.('keydown',trusted,true);
    const pagehide=()=>{closed=true;cfg={...cfg,enabled:false};revoke();release();};
    doc.defaultView?.addEventListener?.('pagehide',pagehide);
    function state(){return {phase,expires:grant?.expires??null,session,pending:!!pending,config:{...cfg,queue:cfg.queue.map(q=>({...q})),parents:cfg.parents.map(q=>({...q}))}};}
    function edit(scope,queue,parents=[],mode='train'){
      if(pending||!validUid(scope)||!R.validConfig(queue,parents,mode))return false;
      if(session&&['armed','paused','stopped'].includes(phase))persistPause();
      revoke();session=null;cfg={enabled:false,collectEggs:false,scope,queue:queue.map(q=>({uid:q.uid,target:q.target})),parents:parents.map(q=>({uid:q.uid})),mode};pageAttempt=null;phase='off';notice('名单已保存，托管未启用');return true;
    }
    function enable(scope,collectEggs=false,record){
      if(closed||!journal||!record?.active||record.pending||record.scope!==scope||record.signature!==R.signature(cfg.queue,cfg.parents,cfg.mode)||
        record.collectEggs!==(collectEggs===true)||scope!==cfg.scope||pending||!cfg.queue.length&&!cfg.parents.length&&!collectEggs)return false;
      revoke();let reply;try{reply=arm(scope,cfg.queue,collectEggs===true,cfg.parents,cfg.mode);}catch{return false;}
      if(!reply?.ok||!Number.isSafeInteger(reply.grant)||!Number.isFinite(reply.expires)||reply.expires<=clock())return false;
      session=record.session;grant={id:reply.grant,expires:reply.expires};cfg={...cfg,enabled:true,collectEggs:collectEggs===true};phase='armed';lastUser=clock();notice('已启用，保持原生培育屋前台');return true;
    }
    function disable(){
      cfg={...cfg,enabled:false,collectEggs:false};revoke();const saved=persistPause();
      if(pending){pending.cancel=true;notice('停止新动作，等待本次操作结果');return saved;}
      phase='off';release();notice('托管已暂停');return saved;
    }
    function snapshot(ownLock=false){
      const s=read([...new Set([...cfg.queue,...cfg.parents].map(q=>q.uid))],cfg.collectEggs===true||['resolve','collect'].includes(pending?.intent.kind));if(!s)return null;const g=guard(ownLock);
      return {...s,operationIdle:g?.operationIdle===true,trackingIdle:g?.trackingIdle===true,offlineIdle:g?.offlineIdle===true,userIdle:clock()-lastUser>=1000};
    }
    function exact(intent,s){
      const screen=doc.querySelector('#screen-pension.active');if(!screen||!s.nurseryScreen)return null;let selector,key;
      if(intent.kind==='add'){if(!s.residentPageVisible||s.residents.length>=s.cap)return null;selector='#pen-grid .pc-cell[data-uid]';key='uid';}
      else return null;
      const matches=[...screen.querySelectorAll(selector)].filter(x=>x.dataset[key]===intent.uid);if(matches.length!==1)return null;
      const el=matches[0];if(!el.isConnected||el.hidden||el.closest('[hidden]')||el.disabled||el.hasAttribute('data-out')||el.matches('.ug-out,.picked,.hatching,[aria-disabled="true"]')||!el.getClientRects().length)return null;
      const r=el.getBoundingClientRect(),win=doc.defaultView;if(!win||r.width<=0||r.height<=0||r.left<0||r.top<0||r.right>win.innerWidth||r.bottom>win.innerHeight)return null;
      const hit=doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return hit&&el.contains(hit)?el:null;
    }
    const safeView=s=>s?.foreground===true&&s.activeTab===true&&s.online===true&&s.nurseryScreen===true&&s.snapshotComplete===true&&s.clockSure===true&&s.modalIdle===true&&s.settlementIdle===true;
    function proofEqual(a,b){return a&&b&&a.kind===b.kind&&a.uid===b.uid&&a.scope===b.scope&&JSON.stringify(a.residentUids)===JSON.stringify(b.residentUids)&&JSON.stringify(a.eggUids)===JSON.stringify(b.eggUids)&&(a.hatched??null)===(b.hatched??null)&&(a.mode??null)===(b.mode??null)&&(a.reason??null)===(b.reason??null)&&(a.replacement??null)===(b.replacement??null)&&(a.eggState??null)===(b.eggState??null);}
    function settle(p,pause,done){
      p.stage='clearing';journal.settle(p.intent.scope,p.session,p.id,pause).then(()=>{
        if(pending!==p||closed)return;pending=null;release();done();
      }).catch(()=>stop('操作记录未能清理，停止托管'));
    }
    function stage(proposal,initial){
      const p={stage:'writing',intent:proposal,before:initial,session,cancel:false};pending=p;notice('正在核对本次操作');
      journal.prepare(cfg.scope,session,proposal,initial).then(record=>{if(pending!==p||closed)return;p.id=record.id;p.stage='ready';}).catch(()=>stop('操作记录未能保存，未执行'));
    }
    function execute(p){
      if(p.cancel||!cfg.enabled)return settle(p,true,()=>{phase='off';notice('托管已暂停');});
      if(!grant||clock()>=grant.expires)return settle(p,true,()=>stop('会话授权已过期，请重新启用'));
      const initial=snapshot(false);
      if(initial?.scope!==cfg.scope)return settle(p,true,()=>stop('账号或实时来源不明，未执行'));
      if(!safeView(initial)||!initial.operationIdle||!initial.trackingIdle||!initial.offlineIdle||!initial.userIdle)return;
      p.stage='checking';
      journal.check(p.intent.scope,p.session,p.id).then(active=>{
        if(closed||pending!==p)return;
        if(!active||p.cancel||!cfg.enabled)return settle(p,true,()=>{phase='off';cfg={...cfg,enabled:false};revoke();notice('托管授权已暂停，未执行');});
        const latest=snapshot(false);
        if(!safeView(latest)||!latest.operationIdle||!latest.trackingIdle||!latest.offlineIdle||!latest.userIdle){p.stage='ready';return;}
        commit(p);
      }).catch(()=>stop('操作授权无法重新核对，未执行'));
    }
    function commit(p){
      if(!grant||clock()>=grant.expires)return settle(p,true,()=>stop('会话授权已过期，请重新启用'));
      if(!lock()){p.stage='ready';return;}held=true;
      const fresh=snapshot(true),intent=C.plan(cfg,fresh,clock());
      if(!proofEqual(intent,p.intent))return settle(p,true,()=>stop('原生条件变化，未执行任何动作'));
      p.deadline=clock()+(intent.kind==='resolve'?30000:12000);
      try{
        if(intent.kind==='remove'){
          const target=cfg.queue.find(q=>q.uid===intent.uid)?.target??null;
          p.stage='sent';const reply=returnResident(intent,target,grant.id);
          if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid)return stop('原生取回未确认，禁止重试');
          notice('正在核实达标取回');return;
        }
        if(['resolve','collect'].includes(intent.kind)){
          if(typeof eggAction!=='function')return settle(p,true,()=>stop('原生收蛋入口不可用，未执行'));
          p.stage='sent';const reply=eggAction(intent,grant.id);
          if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid)return stop('原生收蛋结果待核实，不自动重试');
          notice(intent.kind==='resolve'?'正在核实已就绪蛋的原生实际结果':'正在核实孵化结果');return;
        }
        const el=exact(intent,fresh);if(!el)return settle(p,true,()=>stop('原生目标不唯一、不可见或被遮挡，未执行'));
        p.stage='sent';el.click();notice('正在核实入驻');
      }catch{return stop('原生操作结果待核实，停止托管');}
    }
    // 仅原生培育屋两个固定页签：这是非交易、可逆的界面导航，不与存档操作重叠。
    function switchPage(page,s){
      if(!['res','egg'].includes(page)||!s?.nurseryScreen||!doc?.querySelector)return;
      if(page==='res'?s.residentPageVisible:s.eggPageVisible){pageAttempt=null;return;}
      if(pageAttempt?.page===page){if(clock()-pageAttempt.at>3000)stop('原生页签没有确认切换，停止托管');return;}
      const screen=doc.querySelector('#screen-pension.active');
      const matches=screen&&[...screen.querySelectorAll('#pen-tabs [data-pen-tab="'+page+'"]')];
      const el=matches?.[0],w=doc.defaultView;
      if(!matches||matches.length!==1||el.dataset.penTab!==page||el.disabled||el.hidden||!el.isConnected||!el.getClientRects?.().length||el.closest?.('[hidden]'))return;
      const r=el.getBoundingClientRect(),hit=doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!w||r.width<=0||r.height<=0||r.left<0||r.top<0||r.right>w.innerWidth||r.bottom>w.innerHeight||!hit||!el.contains(hit))return;
      pageAttempt={page,at:clock()};el.click();
    }
    function pulse(){
      if(closed)return;const now=clock();
      if(pending){
        if(pending.stage==='writing'||pending.stage==='checking'||pending.stage==='clearing')return;
        if(pending.stage==='ready')return execute(pending);
        const after=snapshot(true);
        if(after?.scope&&after.scope!==pending.intent.scope)return stop('账号已变化，操作结果不明确，停止托管');
        if(!after||after.foreground!==true||after.activeTab!==true||after.online!==true||after.nurseryScreen!==true){
          if(now>=pending.deadline)return stop('操作结果不明确，停止托管');return;
        }
        const result=C.verify(pending.intent,pending.before,after,now);
        if(result.kind==='verified'){
          const p=pending,kind=p.intent.kind;
          if(kind==='collect'&&!p.cancel&&cfg.enabled&&grant&&now-lastUser>=1000&&typeof dismissResult==='function'){
            // 只有原生桥确认与本次动作对应的单一信息卡才可关闭；拒绝时保持等待，不猜弹窗。
            try{dismissResult(p.intent,grant.id);}catch{/* 不关闭未知弹窗 */}
          }
          return settle(p,p.cancel||result.pause,()=>{
            if(p.cancel||result.pause){phase='paused';cfg={...cfg,enabled:false,collectEggs:false};revoke();persistPause();notice('已完成本次操作，待重新启用');}
            else notice(kind==='remove'?'已核实原生取回':kind==='add'?'已核实原生入驻':kind==='resolve'?'已核实就绪蛋的实际结果':'已核实孵化，继续检查其它就绪蛋');
          });
        }
        if(after.snapshotComplete===true&&Array.isArray(after.residents)&&after.observedAt>pending.before.observedAt){
          const old=pending.intent.residentUids,next=after.residents.map(x=>x.uid);
          if(old.length!==next.length||!old.every(u=>next.includes(u))||['resolve','collect'].includes(pending.intent.kind)&&after.hatched!==pending.intent.hatched)return stop('原生数据已变化但结果不符，停止托管');
        }
        if(now>=pending.deadline)return stop('本次未得到确认 · 不自动重试');return;
      }
      if(phase!=='armed'||!cfg.enabled||now-lastUser<1000)return;
      if(!grant||now>=grant.expires)return stop('会话授权已过期，请重新启用');
      const initial=snapshot(false);
      if(initial?.scope&&initial.scope!==cfg.scope)return stop('账号已变化，暂停托管');
      if(!safeView(initial)||!initial.operationIdle||!initial.trackingIdle||!initial.offlineIdle||!initial.userIdle){notice('等待原生培育屋前台、实时状态及其它操作结束');return;}
      const proposal=C.plan(cfg,initial,now);
      if(proposal.kind==='stop')return stop(proposal.reason);if(proposal.kind==='wait'){if(proposal.page)switchPage(proposal.page,initial);else pageAttempt=null;return notice(proposal.reason);}
      pageAttempt=null;stage(proposal,initial);
    }
    return {state,edit,enable,disable,pulse,dispose(){doc.removeEventListener?.('pointerdown',trusted,true);doc.removeEventListener?.('keydown',trusted,true);doc.defaultView?.removeEventListener?.('pagehide',pagehide);pagehide();}};
  }
  const api={create};root.PCG_NURSERY_EXECUTOR=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
