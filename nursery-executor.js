// 同步锁内复核、调用一次原生入口、再只读确认；不直接写游戏字段。
(function(root){
  'use strict';
  const F=root.PCG_NURSERY_FEED||(typeof require==='function'?require('./nursery-feed.js'):null);
  const C=root.PCG_NURSERY_CYCLE || (typeof require==='function'?require('./nursery-cycle.js'):null);
  const R=root.PCG_NURSERY_RESUME || (typeof require==='function'?require('./nursery-resume.js'):null);
  const validUid=u=>typeof u==='string'&&u.length>0&&u.length<=128;
  const validQueue=q=>Array.isArray(q)&&q.length<=128&&q.every(x=>validUid(x?.uid)&&Number.isSafeInteger(x.target)&&x.target>=1&&x.target<=100)&&new Set(q.map(x=>x.uid)).size===q.length;
  function create({doc=root.document,read,guard,lock,unlock,arm,disarm,returnResident,addResident,eggAction,feedAction,dismissResult,journal,coordinate=null,clock=Date.now,status=()=>{}}){
    const retired=new Set(),rejects=new Map(),RETRY_MS=1500,MAX_REJECTS=3,LONG_RETRY_MS=15000;let retryAt=0,renewing=false;
    let cfg={enabled:false,collectEggs:false,scope:null,queue:[],parents:[],mode:'train',feed:F.normalize()},phase='off',pending=null,lastUser=clock(),held=false,grant=null,session=null,closed=false;
    function notice(text){status({phase,text});}
    function release(){if(held){const lease=held;held=false;unlock(lease);}}
    function revoke(){if(grant){const id=grant.id;grant=null;try{disarm(id);}catch{/* 无授权不继续 */}}}
    function persistPause(s=cfg.scope,id=session){return id&&s?journal.pause(s,id).catch(()=>{notice('暂停状态未能持久保存，请检查扩展存储');return false;}):Promise.resolve(false);}
    function releaseOperation(p){return p?.lease?.release?.()||Promise.resolve();}
    function stop(text){
      const p=pending,s=cfg.scope,id=session;phase='stopped';cfg={...cfg,enabled:false,collectEggs:false};pending=null;revoke();release();notice(text);
      // 仍持有后台凭证时先原子暂停原授权，再交出账户；断开只保留已有未决记录，不重复执行。
      if(p?.lease&&!p.lease.alive())void releaseOperation(p).then(()=>persistPause(s,id));
      else void persistPause(s,id).finally(()=>releaseOperation(p));
    }
    function trusted(e){if(e.isTrusted)lastUser=clock();}
    doc.addEventListener?.('pointerdown',trusted,true);doc.addEventListener?.('keydown',trusted,true);
    const pagehide=()=>{
      const p=pending;closed=true;cfg={...cfg,enabled:false,collectEggs:false};pending=null;session=null;phase='off';revoke();release();void releaseOperation(p);
      // 只丢弃前台凭证；刷新/往返缓存必须从持久授权重新核实，不能重放旧操作。
      void coordinate?.cancel?.();
    };
    const pageshow=e=>{if(e.persisted===true){closed=false;lastUser=clock();retryAt=0;}};
    doc.defaultView?.addEventListener?.('pagehide',pagehide);doc.defaultView?.addEventListener?.('pageshow',pageshow);
    function state(){return {phase,expires:grant?.expires??null,session,pending:!!pending,retired:[...retired],config:{...cfg,queue:cfg.queue.map(q=>({...q})),parents:cfg.parents.map(q=>({...q})),feed:F.normalize(cfg.feed)}};}
    function edit(scope,queue,parents=[],mode='train',feed){
      if(pending||!validUid(scope)||!R.validConfig(queue,parents,mode,feed))return false;
      if(session&&['armed','paused','stopped'].includes(phase))persistPause();
      revoke();session=null;retired.clear();cfg={enabled:false,collectEggs:false,scope,queue:queue.map(q=>({uid:q.uid,target:q.target,...(q.retireOnly===true?{retireOnly:true}:{})})),parents:parents.map(q=>({uid:q.uid,...(q.autoDitto===true?{autoDitto:true}:{}),...(q.manualDitto===true?{manualDitto:true}:{}),...(q.retireOnly===true?{retireOnly:true}:{})})),mode,feed:F.normalize(feed)};phase='off';notice('名单已保存，托管未启用');return true;
    }
    function enable(scope,collectEggs=false,record){
      if(closed||!journal||!record?.active||record.pending||record.scope!==scope||record.signature!==R.signature(cfg.queue,cfg.parents,cfg.mode,cfg.feed)||
        record.collectEggs!==(collectEggs===true)||scope!==cfg.scope||pending)return false;
      // Empty-plan consent persists, but it grants no native actions and needs no periodic reads.
      if(!cfg.queue.length&&!cfg.parents.length&&!collectEggs){
        revoke();session=record.session;cfg={...cfg,enabled:true,collectEggs:false};phase='armed';notice('暂无任务，添加名单或开启收蛋后自动继续');return true;
      }
      revoke();let reply;try{reply=arm(scope,cfg.queue,collectEggs===true,cfg.parents,cfg.mode,cfg.feed);}catch{return false;}
      if(!reply?.ok||!Number.isSafeInteger(reply.grant)||!Number.isFinite(reply.expires)||reply.expires<=clock())return false;
      rejects.clear();retryAt=0;session=record.session;grant={id:reply.grant,expires:reply.expires,readOnly:reply.readOnly===true};cfg={...cfg,enabled:true,collectEggs:collectEggs===true};phase='armed';lastUser=clock();notice('已启用，后台监测训练与收蛋');return true;
    }
    function disable(){
      cfg={...cfg,enabled:false,collectEggs:false};revoke();const saved=persistPause();
      if(pending){pending.cancel=true;notice('停止新动作，等待本次操作结果');return saved;}
      phase='off';release();notice('托管已暂停');return saved;
    }
    function snapshot(ownLock=false){
      const s=read([...new Set([...cfg.queue,...cfg.parents].map(q=>q.uid))],cfg.collectEggs===true||['resolve','collect'].includes(pending?.intent.kind),F.active(cfg.feed)||!!cfg.feed.breeding||pending?.intent.kind==='feed');if(!s)return null;const g=guard(ownLock,held);
      return {...s,operationIdle:g?.operationIdle===true,trackingIdle:g?.trackingIdle===true,offlineIdle:g?.offlineIdle===true,userIdle:clock()-lastUser>=1000};
    }
    const freshView=(s,at=clock())=>Number.isSafeInteger(s?.observedAt)&&s.observedAt>=0&&s.observedAt<=at&&at-s.observedAt<=1500;
    const safeView=(s,kind,at=clock())=>freshView(s,at)&&C.actionIdle(s,kind)&&s.sourceReady===true&&s.activeTab===true&&s.online===true&&s.snapshotComplete===true&&s.clockSure===true&&s.modalIdle===true;
    function proofEqual(a,b){if(a?.kind==='feed'||b?.kind==='feed')return F.sameAction(a,b);return a&&b&&a.kind===b.kind&&a.uid===b.uid&&a.scope===b.scope&&JSON.stringify(a.residentUids)===JSON.stringify(b.residentUids)&&JSON.stringify(a.eggUids)===JSON.stringify(b.eggUids)&&JSON.stringify(a.supportUids??null)===JSON.stringify(b.supportUids??null)&&(a.twinUid??null)===(b.twinUid??null)&&(a.role??null)===(b.role??null)&&(a.hatched??null)===(b.hatched??null)&&(a.mode??null)===(b.mode??null)&&(a.reason??null)===(b.reason??null)&&(a.replacement??null)===(b.replacement??null)&&(a.eggState??null)===(b.eggState??null)&&(a.eggIndex??null)===(b.eggIndex??null)&&JSON.stringify(a.breedingProgress??null)===JSON.stringify(b.breedingProgress??null);}
    function settle(p,pause,done){
      p.stage='clearing';journal.settle(p.intent.scope,p.session,p.id,pause,p.lease).then(async()=>{
        if(pending!==p||closed){await releaseOperation(p);return;}release();await releaseOperation(p);if(pending!==p||closed)return;pending=null;done();
      }).catch(()=>{if(pending===p&&!closed)stop('操作记录未能清理，停止托管');});
    }
    // Only the native bridge may attest a transient preflight rejection with
    // no call and still-valid grant. Never infer retryability from text.
    function rejectBeforeCall(p,reply){
      const reason=typeof reply?.reason==='string'?reply.reason.slice(0,120):'原生条件变化';
      const retryable=reply?.available===true&&reply.called===false&&reply.retryable===true&&reply.ok!==true&&
        ['resolve','collect','remove','add','feed'].includes(p.intent.kind);
      if(!retryable)return settle(p,true,()=>stop(reason+'，本次明确未执行；可重新开始托管'));
      const key=JSON.stringify([p.intent.scope,p.intent.kind,p.intent.uid]),count=Math.min(MAX_REJECTS,(rejects.get(key)||0)+1);
      rejects.set(key,count);
      // Native explicitly proved no action and retained the grant. Back off instead
      // of permanently stopping an otherwise valid unattended session.
      retryAt=clock()+(count>=MAX_REJECTS?LONG_RETRY_MS:RETRY_MS);
      return settle(p,false,()=>{
        if(p.cancel||!cfg.enabled){phase='off';notice('托管已暂停');return;}
        notice('等待：'+reason+(count>=MAX_REJECTS?'，15秒后再检查':''));
      });
    }
    // Native 8h token is not the user's durable consent. Renew only a still-active
    // exact same-account, same-list journal with no unverified native operation.
    function renew(){
      if(renewing||pending||!cfg.enabled||closed)return;
      const initial=snapshot(false);
      if(initial?.scope&&initial.scope!==cfg.scope)return stop('账号已变化，暂停托管');
      if(!freshView(initial)||initial.sourceReady!==true||initial.activeTab!==true||initial.online!==true||initial.snapshotComplete!==true){notice('等待当前账号恢复以续接托管');return;}
      const same=cfg,oldSession=session;renewing=true;retryAt=clock()+RETRY_MS;
      journal.inspect(same.scope,same.queue,same.parents,same.mode,same.feed).then(rec=>{
        if(closed||cfg!==same||session!==oldSession||pending||!cfg.enabled)return;
        if(!rec?.active||rec.session!==oldSession||rec.scope!==same.scope||rec.collectEggs!==same.collectEggs)return stop('持久托管授权已变化');
        if(rec.pending){notice('等待同账号上次任务核实再续接托管');return;}
        const fresh=snapshot(false);
        if(fresh?.scope&&fresh.scope!==same.scope)return stop('账号已变化，暂停托管');
        if(!freshView(fresh)||fresh.sourceReady!==true||fresh.activeTab!==true||fresh.online!==true||fresh.snapshotComplete!==true)return;
        const reply=arm(same.scope,same.queue,same.collectEggs,same.parents,same.mode,same.feed);
        if(reply?.ok===true&&Number.isSafeInteger(reply.grant)&&Number.isFinite(reply.expires)&&reply.expires>clock()){grant={id:reply.grant,expires:reply.expires,readOnly:reply.readOnly===true};rejects.clear();retryAt=0;notice('托管已续接，继续后台监测');}
      }).catch(()=>{if(cfg===same&&!closed)notice('等待托管授权存储恢复');}).finally(()=>{renewing=false;});
    }
    function stage(proposal,initial){
      const p={stage:'writing',intent:proposal,before:initial,session,cancel:false,preparedAt:clock(),lease:null};pending=p;notice('正在核对本次操作');
      const prepare=async()=>{
        if(coordinate){
          const lease=await coordinate.hold(proposal.scope);
          if(pending!==p||closed){if(lease.acquired)await lease.release();return;}
          if(!lease.acquired){pending=null;retryAt=clock()+RETRY_MS;
            if(p.cancel||!cfg.enabled){phase='off';await persistPause(proposal.scope,p.session);}
            notice(p.cancel?'托管已暂停':lease.reason||'等待其他账号操作');return;}
          p.lease=lease;
          if(p.cancel||!cfg.enabled){await persistPause(proposal.scope,p.session);await releaseOperation(p);if(pending===p){pending=null;phase='off';notice('托管已暂停');}return;}
          const live=snapshot(false),at=clock(),replanned=safeView(live,proposal.kind,at)&&live.operationIdle&&live.trackingIdle&&live.offlineIdle&&live.userIdle?C.plan(cfg,live,at):null;
          if(!proofEqual(replanned,proposal)){
            await releaseOperation(p);if(pending===p){pending=null;retryAt=clock()+RETRY_MS;notice('现场条件变化，重新核对培育任务');}return;
          }
          // 原生投影必须在跨标签锁拿到后刷新；权限和目标仍按原选择。
          p.before=live;p.intent=replanned;p.preparedAt=at;
        }
        const record=await journal.prepare(p.intent.scope,p.session,p.intent,p.before,p.lease);
        if(pending!==p||closed){await releaseOperation(p);return;}p.id=record.id;p.stage='ready';
      };
      prepare().catch(async()=>{
        if(pending!==p||closed){await releaseOperation(p);return;}
        // 尚未进入原生调用。只有回读证实原授权仍在、确无未决记录，才继续等待重算。
        await releaseOperation(p);if(pending!==p||closed)return;
        try{
          const rec=await journal.read(p.intent.scope);
          if(pending!==p||closed)return;
          if(rec?.active&&rec.session===p.session&&!rec.pending&&rec.signature===R.signature(cfg.queue,cfg.parents,cfg.mode,cfg.feed)&&rec.collectEggs===cfg.collectEggs&&cfg.enabled&&!p.cancel){
            pending=null;release();retryAt=clock()+RETRY_MS;notice('后台记录暂未保存，本次未执行，继续等待核实');return;
          }
        }catch{/* 不能证实无待核实记录，保持严格保护 */}
        if(pending===p&&!closed)stop('操作记录未能保存，未执行');
      });
    }
    function execute(p){
      if(p.lease&&!p.lease.alive())return stop('后台操作凭证中断，保留待核实记录');
      if(p.cancel||!cfg.enabled)return settle(p,true,()=>{phase='off';notice('托管已暂停');});
      if(p.lease&&clock()-p.preparedAt>10000)return settle(p,false,()=>notice('本次未执行，等待重新核对'));
      if(!grant||clock()>=grant.expires)return settle(p,false,()=>notice('本次尚未执行，等待续接托管授权'));
      const initial=snapshot(false);
      if(initial?.scope&&initial.scope!==cfg.scope)return settle(p,true,()=>stop('账号已变化，未执行'));
      if(!initial?.scope){notice('等待实时来源恢复，本次尚未执行');return;}
      if(['collect','resolve'].includes(p.intent.kind)&&safeView(initial,null)&&!C.actionIdle(initial,p.intent.kind))
        return settle(p,false,()=>notice('收蛋条件变化，本次尚未执行，继续检查其他培育任务'));
      if(!safeView(initial,p.intent.kind)||!initial.operationIdle||!initial.trackingIdle||!initial.offlineIdle||!initial.userIdle)return;
      p.stage='checking';
      journal.check(p.intent.scope,p.session,p.id).then(active=>{
        if(closed||pending!==p)return;
        if(!active||p.cancel||!cfg.enabled)return settle(p,true,()=>{phase='off';cfg={...cfg,enabled:false};revoke();notice('托管授权已暂停，未执行');});
        const latest=snapshot(false);
        if(!safeView(latest,p.intent.kind)||!latest.operationIdle||!latest.trackingIdle||!latest.offlineIdle||!latest.userIdle){p.stage='ready';return;}
        commit(p);
      }).catch(()=>{if(pending===p&&!closed){if(p.lease&&!p.lease.alive())stop('后台操作凭证中断，保留待核实记录');else {p.stage='ready';notice('操作授权暂不可读，本次尚未执行，继续核实');}}});
    }
    function commit(p){
      if(!grant||clock()>=grant.expires)return settle(p,false,()=>notice('本次尚未执行，等待续接托管授权'));
      if(!(held=lock(p.intent.scope))){p.stage='ready';return;}
      const fresh=snapshot(true),checkedAt=clock();
      if(fresh?.scope&&fresh.scope!==cfg.scope)return settle(p,true,()=>stop('账号已变化，未执行'));
      if(!safeView(fresh,p.intent.kind,checkedAt)||!fresh.operationIdle||!fresh.trackingIdle||!fresh.offlineIdle||!fresh.userIdle)
        return settle(p,false,()=>notice('现场条件变化，本次尚未执行，等待安全时机'));
      const intent=C.plan(cfg,fresh,checkedAt);
      if(p.intent.kind==='feed'&&(!proofEqual(intent,p.intent)||clock()-p.intent.observedAt>10000||
        intent.feedProof.gameTime-p.intent.feedProof.gameTime>15000)){
        // No native call has happened; clear only this prepared proof and replan with fresh inventory/production timing.
        return settle(p,false,()=>notice('催蛋条件更新，重新核对库存和进度'));
      }
      if(!proofEqual(intent,p.intent)){
        // Same account + valid authorization, with no native call yet. Egg readiness or
        // ordinary production can change between the journal write and lock admission.
        if(intent.kind==='stop')return settle(p,true,()=>stop(intent.reason));
        return settle(p,false,()=>notice('培育条件更新，本次尚未执行，重新核对名单或蛋位'));
      }
      if(coordinate&&!p.lease?.alive())return stop('后台操作凭证中断，未执行');
      p.deadline=clock()+(intent.kind==='resolve'?30000:12000);
      try{
        if(intent.kind==='remove'){
          const target=cfg.queue.find(q=>q.uid===intent.uid)?.target??null;
          p.stage='sent';const reply=returnResident(intent,target,grant.id);
          if(reply?.called===false)return rejectBeforeCall(p,reply);
          if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid)return stop('原生取回未确认，禁止重试');
          notice(intent.reason==='retire'?'正在取回已移出训练名单的成员':intent.reason==='idle-clear'?'蛋位已满，无待训练成员，正在取回':intent.reason==='completed-blocker'?'名单外满级成员占位，正在取回至电脑':'正在核实原生取回');return;
        }
        if(['resolve','collect'].includes(intent.kind)){
          if(typeof eggAction!=='function')return settle(p,true,()=>stop('原生收蛋入口不可用，未执行'));
          p.stage='sent';const reply=eggAction(intent,grant.id);
          if(reply?.called===false)return rejectBeforeCall(p,reply);
          if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid)return stop('原生收蛋结果待核实，不自动重试');
          notice(intent.kind==='resolve'?'正在核实已就绪蛋的原生实际结果':'正在核实孵化结果');return;
        }
        if(intent.kind==='feed'){
          if(typeof feedAction!=='function')return settle(p,true,()=>stop('原生催蛋入口不可用，未执行'));
          p.stage='sent';const reply=feedAction(intent,grant.id);
          if(reply?.called===false)return rejectBeforeCall(p,reply);
          if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid||reply.berry!==intent.berry)return stop('催蛋消耗或产蛋结果待核实，不重复喂果');
          notice('正在核实催蛋消耗与原生产蛋');return;
        }
        if(typeof addResident!=='function')return settle(p,true,()=>stop('原生入驻入口不可用，未执行'));
        p.stage='sent';const reply=addResident(intent,grant.id);
          if(reply?.called===false)return rejectBeforeCall(p,reply);
        if(reply?.called!==true||reply.ok!==true||reply.uid!==intent.uid)return stop('原生入驻未确认，禁止重试');
        notice('正在核实入驻');
      }catch{return stop('原生操作结果待核实，停止托管');}
    }
    function pulse(){
      if(closed)return;const now=clock();
      if(pending){
        if(pending.lease&&!pending.lease.alive())return stop('后台操作凭证中断，保留待核实记录');
        if(pending.stage==='writing'||pending.stage==='checking'||pending.stage==='clearing')return;
        if(pending.stage==='ready')return execute(pending);
        const after=snapshot(true),checkedAt=clock();
        if(after?.scope&&after.scope!==pending.intent.scope)return stop('账号已变化，操作结果不明确，停止托管');
        // Bridge timestamps are sampled inside the native read, after pulse() starts.
        // Stale/late observations cannot prove success OR a conflicting result.
        if(!freshView(after,checkedAt)||after.sourceReady!==true||after.activeTab!==true||after.online!==true||after.snapshotComplete!==true){
          if(checkedAt>=pending.deadline)return stop('操作结果不明确，停止托管');
          notice('等待实时数据核实本次操作，不重复执行');return;
        }
        const result=C.verify(pending.intent,pending.before,after,checkedAt);
        if(result.kind==='not-performed'&&pending.intent.kind==='resolve'){
          const p=pending;retryAt=clock()+15000;
          return settle(p,p.cancel||!cfg.enabled,()=>{if(p.cancel||!cfg.enabled){phase='off';notice('托管已暂停');}else notice('确认蛋结果暂未连接，15秒后重新检查');});
        }
        if(result.kind==='verified'){
          const p=pending,kind=p.intent.kind;
          rejects.clear();retryAt=0;
          if(kind==='collect'&&root.PCG_PAGE_POLICY?.strict()!==true&&!p.cancel&&cfg.enabled&&grant&&now-lastUser>=1000&&typeof dismissResult==='function'){
            // 只有原生桥确认与本次动作对应的单一信息卡才可关闭；拒绝时保持等待，不猜弹窗。
            try{dismissResult(p.intent,grant.id);}catch{/* 不关闭未知弹窗 */}
          }
          return settle(p,p.cancel||result.pause,()=>{
            if(kind==='remove'&&p.intent.reason==='retire')retired.add(p.intent.uid);
            if(p.cancel||result.pause){phase='paused';cfg={...cfg,enabled:false,collectEggs:false};revoke();persistPause();notice('已完成本次操作，待重新启用');}
            else notice(kind==='remove'?'已核实原生取回':kind==='add'?'已核实原生入驻':kind==='resolve'?'已核实就绪蛋的实际结果':kind==='feed'?(p.intent.berry===F.BELUE?'已核实靛莓果消耗和预存':'已核实催蛋消耗与进度'):'已核实孵化，继续检查其它就绪蛋');
          });
        }
        if(after.snapshotComplete===true&&Array.isArray(after.residents)&&after.observedAt>pending.before.observedAt){
          const old=pending.intent.residentUids,next=after.residents.map(x=>x.uid);
          if(old.length!==next.length||!old.every(u=>next.includes(u))||['resolve','collect'].includes(pending.intent.kind)&&after.hatched!==pending.intent.hatched)return stop('原生数据已变化但结果不符，停止托管');
        }
        if(checkedAt>=pending.deadline)return stop('本次未得到确认 · 不自动重试');return;
      }
      if(phase!=='armed'||!cfg.enabled||now-lastUser<1000||now<retryAt)return;
      if(!cfg.queue.length&&!cfg.parents.length&&!cfg.collectEggs)return;
      if(!grant||now>=grant.expires)return renew();
      const initial=snapshot(false),checkedAt=clock();
      if(initial?.scope&&initial.scope!==cfg.scope)return stop('账号已变化，暂停托管');
      if(!freshView(initial,checkedAt)){notice('后台监测中，等待实时数据恢复');return;}
      if(initial.executionReady===false){grant.readOnly=true;retryAt=checkedAt+LONG_RETRY_MS;notice('保留托管意图，等待本轮培育执行规则核实');return;}
      if(grant.readOnly){if(initial.executionReady===true)return renew();notice('等待本轮培育操作凭证');return;}
      const idleReason=C.passiveReason(cfg,initial);if(idleReason){notice(idleReason);return;}
      if((!safeView(initial,C.eggKind(cfg,initial),checkedAt)&&!safeView(initial,null,checkedAt))||!initial.operationIdle||!initial.trackingIdle||!initial.offlineIdle||!initial.userIdle){notice('后台监测中，等待安全操作时机');return;}
      const proposal=C.plan(cfg,initial,checkedAt);
      if(proposal.kind==='stop')return stop(proposal.reason);if(proposal.kind==='wait')return notice(proposal.reason);
      stage(proposal,initial);
    }
    return {get enabled(){return cfg.enabled;},get phase(){return phase;},get pending(){return !!pending;},get pendingKind(){return pending?.intent.kind||'';},get pendingMode(){return pending?.intent.mode||'';},wasRetired:uid=>retired.has(uid),state,edit,enable,disable,pulse,dispose(){doc.removeEventListener?.('pointerdown',trusted,true);doc.removeEventListener?.('keydown',trusted,true);doc.defaultView?.removeEventListener?.('pagehide',pagehide);doc.defaultView?.removeEventListener?.('pageshow',pageshow);pagehide();}};
  }
  const api={create};root.PCG_NURSERY_EXECUTOR=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
