// 扩展本地账号授权与动作日志；训练/繁育名单及模式整体绑定，原生日志先于操作。
(function(root){
  'use strict';
  const F=root.PCG_NURSERY_FEED||(typeof require==='function'?require('./nursery-feed.js'):null);
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  const modes=['auto','train','breed'];
  // Storage providers may return equivalent objects with reordered keys; compare data, not serialization order.
  const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const equal=(a,b)=>stable(a)===stable(b);
  const err=(code,message)=>Object.assign(Error(message),{code});
  const legacySignature=(q,p=[],mode='train')=>JSON.stringify({queue:q.map(x=>({uid:x.uid,target:x.target,...(x.retireOnly===true?{retireOnly:true}:{})})),parents:p.map(x=>({uid:x.uid,...(x.autoDitto===true?{autoDitto:true}:{}),...(x.manualDitto===true?{manualDitto:true}:{}),...(x.retireOnly===true?{retireOnly:true}:{})})),mode});
  const signature=(q,p=[],mode='train',feed)=>JSON.stringify({...JSON.parse(legacySignature(q,p,mode)),feed:F.normalize(feed)});
  const validFeed=feed=>feed===undefined||equal(feed,F.normalize(feed));
  const validQueue=q=>Array.isArray(q)&&q.length<=128&&q.every(x=>uid(x?.uid)&&integer(x.target)&&x.target>=1&&x.target<=100&&(!x.retireOnly||x.retireOnly===true))&&new Set(q.map(x=>x.uid)).size===q.length;
  const validParents=p=>Array.isArray(p)&&p.length<=128&&p.every(x=>uid(x?.uid)&&(!x.autoDitto||x.autoDitto===true)&&(!x.manualDitto||x.manualDitto===true)&&(!x.retireOnly||x.retireOnly===true)&&Number(!!x.autoDitto)+Number(!!x.manualDitto)+Number(!!x.retireOnly)<=1)&&new Set(p.map(x=>x.uid)).size===p.length&&p.filter(x=>x.autoDitto||x.manualDitto).length<=1&&p.filter(x=>x.retireOnly).length<=Number(p.some(x=>x.autoDitto||x.manualDitto));
  const validBreeding=(feed,parents)=>!feed?.breeding||root.PCG_NURSERY_TARGETS?.validConfig?.(feed.breeding,parents)===true;
  const validConfig=(q,p,mode,feed)=>validQueue(q)&&validParents(p)&&modes.includes(mode)&&new Set([...q,...p].map(x=>x.uid)).size<=128&&!q.some(x=>x.retireOnly&&p.some(y=>y.uid===x.uid))&&validFeed(feed)&&validBreeding(feed,p);
  const kinds=['add','remove','resolve','collect','feed','supportAuto','parentSwap','supportLoanReturn'];
  const proofRows=a=>Array.isArray(a)&&a.length<=4&&a.every(x=>uid(x?.uid)&&integer(x.level)&&x.level>0&&typeof x.ditto==='boolean'&&(x.singleGroup===null||uid(x.singleGroup)));
  const uidList=a=>Array.isArray(a)&&a.length<=4&&a.every(uid)&&new Set(a).size===a.length;
  const feedProof=p=>p&&F.validProof(p)&&F.copyProof(p,!!p.belue);
  const validFeedIntent=i=>i.kind!=='feed'||i.mode==='breed'&&(F.keys.includes(i.berry)||i.berry===F.BELUE)&&integer(i.reserve)&&i.reserve<=999999999&&
    F.validProof(i.feedProof)&&i.feedProof.dittoUid===i.uid&&(i.berry===F.BELUE?F.validBelue(i.feedProof.belue)&&i.feedProof.belue.waiting===0&&i.feedProof.belue.stock>i.reserve:i.feedProof.stock[i.berry]>i.reserve)&&(i.feedProof.modern===true?!!i.feedProof.event&&uidList(i.supportUids)&&equal(i.supportUids,i.feedProof.supportUids)&&i.supportUids.includes(i.uid):i.residentUids.includes(i.uid))&&
    i.feedProof.parentUids.every(u=>i.residentUids.includes(u))&&uidList(i.eggUids)&&integer(i.hatched)&&
    equal(feedProof(i.feedProof),i.feedProof);
  const validPending=(p,s)=>p&&uid(p.id)&&p.intent?.scope===s&&kinds.includes(p.intent.kind)&&uid(p.intent.uid)&&integer(p.intent.observedAt)&&uidList(p.intent.residentUids)&&
    (p.intent.eggUids===null||uidList(p.intent.eggUids))&&(p.intent.hatched===null||integer(p.intent.hatched))&&p.before?.scope===s&&p.before.observedAt===p.intent.observedAt&&
    proofRows(p.before.residents)&&JSON.stringify(p.before.residents.map(x=>x.uid))===JSON.stringify(p.intent.residentUids)&&
    (!('supportUids' in p.intent)||['collect','add','remove','feed','supportAuto','parentSwap','supportLoanReturn'].includes(p.intent.kind)&&uidList(p.intent.supportUids)&&p.intent.supportUids.length<=2&&equal(p.before.supportUids,p.intent.supportUids)&&(p.intent.twinUid===null||uid(p.intent.twinUid)&&!p.intent.eggUids.includes(p.intent.twinUid)))&&
    (p.intent.role==null||(['add','parentSwap'].includes(p.intent.kind)&&['support','parent'].includes(p.intent.role)||['remove','supportAuto','supportLoanReturn'].includes(p.intent.kind)&&p.intent.role==='support')&&'supportUids' in p.intent)&&
    (p.intent.mode==null||modes.includes(p.intent.mode))&&(p.intent.reason==null||['done','switch','fill','isolate','retire','idle-clear','completed-blocker','auto-support','spiky-hold','support-hold','parent-pair','auto-support-return','nurse-in','nurse-return'].includes(p.intent.reason))&&
    (!['nurse-in','nurse-return'].includes(p.intent.reason)||integer(p.intent.eggIndex)&&p.before.guestReady===true&&uidList(p.intent.eggUids)&&integer(p.intent.hatched))&&(p.intent.replacement==null||uid(p.intent.replacement))&&(p.intent.eggState==null||['collect','resolve'].includes(p.intent.eggState))&&
    (p.intent.speciesId==null||['add','remove'].includes(p.intent.kind)&&integer(p.intent.speciesId)&&p.intent.speciesId>0)&&validFeedIntent(p.intent)&&(p.intent.kind!=='supportLoanReturn'||p.before.guestReady===true&&p.intent.role==='support'&&p.intent.reason==='auto-support-return'&&p.intent.supportUids.includes(p.intent.uid))&&(p.intent.kind!=='parentSwap'||p.before.guestReady===true&&p.intent.role==='parent'&&['parent-pair','nurse-in','nurse-return'].includes(p.intent.reason)&&uid(p.intent.replacement)&&p.intent.residentUids.includes(p.intent.replacement)&&!p.intent.residentUids.includes(p.intent.uid))&&(p.intent.kind!=='supportAuto'||p.before.guestReady===true&&p.intent.role==='support'&&p.intent.reason==='auto-support'&&['train','breed'].includes(p.intent.mode)&&uidList(p.intent.supportUids)&&p.intent.supportUids.length<=2&&!p.intent.supportUids.includes(p.intent.uid)&&(p.intent.replacement==null?p.intent.supportUids.length<2:p.intent.supportUids.includes(p.intent.replacement))&&integer(p.intent.hatched)&&uidList(p.intent.eggUids));
  function parseRecord(v,scope){
    if(v===undefined)return null;
    if(v?.scope!==scope)throw err('FOREIGN','记录账号无法确认');
    try{
      if(![2,3,4].includes(v.v)||!uid(v.session)||typeof v.signature!=='string'||typeof v.active!=='boolean'||typeof v.collectEggs!=='boolean'||
        v.pending!==null&&!validPending(v.pending,scope))throw Error('无效');
      const cfg=JSON.parse(v.signature);
      if(v.v===2){
        if(!validQueue(cfg)||!equal(cfg,JSON.parse(JSON.stringify(cfg.map(x=>({uid:x.uid,target:x.target}))))))throw Error('旧名单无效');
        return {...v,v:4,active:false,collectEggs:false,signature:signature(cfg,[],'train')};
      }
      if(!cfg||!validConfig(cfg.queue,cfg.parents,cfg.mode,cfg.feed))throw Error('持久名单无效');
      if(v.v===3||!Object.hasOwn(cfg,'feed')){
        if(!equal(cfg,JSON.parse(legacySignature(cfg.queue,cfg.parents,cfg.mode))))throw Error('旧名单无效');
        return {...v,v:4,active:false,signature:signature(cfg.queue,cfg.parents,cfg.mode)};
      }
      const canonical=signature(cfg.queue,cfg.parents,cfg.mode,cfg.feed);
      if(!equal(cfg,JSON.parse(canonical)))throw Error('持久名单无效');
      return {...v,signature:canonical};
    }catch{throw err('CORRUPT','持久授权或操作记录损坏');}
  }
  const validRecord=(v,scope)=>{try{return v?.v===4&&equal(parseRecord(v,scope),v);}catch{return false;}};
  function create(storage,keyFor,id=()=>root.crypto.randomUUID(),coordinate=null){
    let chain=Promise.resolve(),ticketSeq=0;const loc=s=>keyFor(s),tickets=new Map();
    async function raw(scope){
      if(!uid(scope)||!storage?.get)throw err('STORAGE','配置存储不可用');
      try{return coordinate?.alive(scope)?(await coordinate.load(scope))??undefined:(await storage.get(loc(scope)))?.[loc(scope)];}catch{throw err('STORAGE','无法读取授权存储');}
    }
    const pauseKey=s=>loc(s)+'.manual-pause';
    async function read(scope){
      const v=parseRecord(await raw(scope),scope);if(!v?.active)return v;
      let marker;try{marker=(await storage.get(pauseKey(scope)))?.[pauseKey(scope)];}catch{throw err('STORAGE','无法核实手动暂停记录');}
      return marker?.scope===scope&&marker.session===v.session?{...v,active:false}:v;
    }
    const serial=fn=>{const run=chain.then(fn);chain=run.catch(()=>{});return run;};
    function mutate(scope,fn,lease=null){return serial(async()=>{
      if(lease&&!lease.alive())throw err('STORAGE','原操作凭证已失效');
      if(!coordinate||coordinate.alive(scope))return fn();
      const r=await coordinate.run(scope,async()=>{try{return {value:await fn()};}catch(error){return {error};}});
      if(!r.acquired)throw err(r.busy?'BUSY':'STORAGE',r.reason||'后台操作协调不可用');
      if(r.value?.error)throw r.value.error;return r.value?.value;
    });}
    async function put(scope,v){
      if(!storage?.set)throw err('STORAGE','配置存储不可用');
      try{if(coordinate)await coordinate.save(scope,v);else await storage.set({[loc(scope)]:v});}catch{throw err('STORAGE','无法写入授权存储');}
      const checked=await read(scope);if(!equal(checked,v))throw err('STORAGE','持久记录核验失败');return checked;
    }
    function issue(scope,v,kind){
      const fingerprint=stable(v),old=tickets.get(scope);
      if(old?.fingerprint===fingerprint&&old.kind===kind)return old.token;
      // Opaque and instance-local: never expose raw document or identifiers in UI.
      const token='recovery-'+(++ticketSeq);
      if(tickets.size>=8&&!tickets.has(scope))tickets.delete(tickets.keys().next().value);
      tickets.set(scope,{token,fingerprint,kind});return token;
    }
    function diagnose(scope){return serial(async()=>{
      let v;try{v=await raw(scope);}catch{return {kind:'unavailable'};}
      try{
        const record=parseRecord(v,scope);
        if(!record?.pending)return {kind:'ok',record};
        return {kind:'pending',record,token:issue(scope,v,'pending')};
      }catch(e){
        // Do not reset another account's record or unverifiable hash collision.
        if(e.code!=='CORRUPT'||v?.scope!==scope)return {kind:'foreign'};
        return {kind:'corrupt',token:issue(scope,v,'corrupt')};
      }
    });}
    function acknowledge(scope,token,confirmed,queue,parents=[],mode='train',feed,collectEggs=false,stillSafe){return mutate(scope,async()=>{
      const ticket=tickets.get(scope);
      if(confirmed!==true||!ticket||ticket.token!==token||!uid(scope)||!validConfig(queue,parents,mode,feed))throw err('RECOVERY','解除保护未确认');
      const v=await raw(scope);
      if(v?.scope!==scope||stable(v)!==ticket.fingerprint)throw err('CHANGED','操作记录已变化，请重新核对');
      let record;
      try{record=parseRecord(v,scope);}catch(e){if(ticket.kind!=='corrupt'||e.code!=='CORRUPT')throw e;}
      if(ticket.kind==='pending'&&(!record?.pending||record.active!==false||v.active!==false)||ticket.kind==='corrupt'&&record)throw err('CHANGED','操作记录已变化，不能解除保护');
      if(typeof stillSafe!=='function'||stillSafe()!==true)throw err('RECOVERY','当前账号或原生状态已变化');
      // Never execute, resume or retry from an acknowledgment. Create a fresh paused session only.
      const result=await put(scope,{v:4,scope,session:id(),signature:signature(queue,parents,mode,feed),active:false,collectEggs:collectEggs===true,pending:null});
      tickets.delete(scope);return result;
    });}
    function enable(scope,queue,collectEggs,parents=[],mode='train',feed){return mutate(scope,async()=>{
      if(feed?.enabled&&!Object.keys(feed.fruits).length&&feed.shinyReserve===undefined)throw err('FRUIT','请选择至少一种催产果子');
      if(!uid(scope)||!validConfig(queue,parents,mode,feed))throw err('CONFIG','名单或托管授权无效');
      const old=await read(scope);if(old?.pending)throw err('PENDING','上次操作结果待核实');
      let session=id();if(session===old?.session)session=id();if(!uid(session)||session===old?.session)throw err('CONFIG','新托管会话无法确认');
      return put(scope,{v:4,scope,session,signature:signature(queue,parents,mode,feed),active:true,collectEggs:collectEggs===true,pending:null});});}
    function pause(scope,session){return mutate(scope,async()=>{const v=await read(scope);if(!v||v.session!==session)return false;await put(scope,{...v,active:false});return true;});}
    function pauseCurrent(scope){return mutate(scope,async()=>{const v=await read(scope);if(!v)return false;if(v.active)await put(scope,{...v,active:false});return true;});}
    // 玩家明确关闭时先持久记下当前会话的停机指令，即使其它自动化占锁、刷新也不能复活旧授权。
    async function manualPause(scope,session){
      if(!uid(session))session=(await read(scope))?.session;if(!uid(session))return false;
      const key=pauseKey(scope),marker={scope,session};
      try{await storage.set({[key]:marker});if(!equal((await storage.get(key))?.[key],marker))throw Error('暂停记录未一致');}catch{throw err('STORAGE','手动暂停记录无法保存');}
      try{await pause(scope,session);}catch(e){if(!['BUSY','STORAGE'].includes(e?.code))throw e;}
      return true;
    }
    // 在同一持续授权中仅更新辅助自动策略；名单、原托管模式及其他果子授权完全不变。
    function updateSupportAuto(scope,session,queue,parents,mode,oldFeed,nextFeed,persist,stillCurrent){return mutate(scope,async()=>{
      if(!validConfig(queue,parents,mode,oldFeed)||!validConfig(queue,parents,mode,nextFeed)||!F.normalizeSupportAuto(nextFeed?.supportAuto)||typeof persist!=='function'||typeof stillCurrent!=='function')throw err('CONFIG','辅助自动策略无效');
      const a={...oldFeed},b={...nextFeed};delete a.supportAuto;delete b.supportAuto;if(!equal(a,b))throw err('CONFIG','不能借辅助策略改变原托管名单或果子授权');
      const v=await read(scope);if(!v?.active||v.session!==session||v.pending||v.signature!==signature(queue,parents,mode,oldFeed)||!stillCurrent())throw err('CHANGED','当前托管授权、账号或待核实记录已变化');
      await persist(nextFeed);
      const current=await read(scope);if(!equal(current,v)||!stillCurrent())throw err('CHANGED','持久化期间授权已变化，停止新动作');
      return put(scope,{...v,signature:signature(queue,parents,mode,nextFeed)});
    });}
    function check(scope,session,pendingId){return serial(async()=>{const v=await read(scope);return !!v&&v.active&&v.session===session&&v.pending?.id===pendingId;});}
    function prepare(scope,session,intent,before,lease=null){return mutate(scope,async()=>{
      const v=await read(scope),cfg=v&&JSON.parse(v.signature);
      if(!v||v.session!==session||!v.active||v.pending||intent.scope!==scope||before.scope!==scope||!kinds.includes(intent.kind))throw Error('托管授权或操作记录已变化');
      if(['resolve','collect'].includes(intent.kind)){
        if(!v.collectEggs&&cfg.feed?.breeding?.spiky?.enabled!==true||!Array.isArray(intent.eggUids)||!intent.eggUids.includes(intent.uid)||!integer(intent.hatched)||intent.eggState!==intent.kind)throw Error('收蛋授权或证明无效');
        if(before.collectOnly===true){const C=root.PCG_NURSERY_CYCLE||(typeof require==='function'?require('./nursery-cycle.js'):null),planned=C?.plan({...cfg,scope,enabled:true,collectEggs:v.collectEggs},before,intent.observedAt);if(planned?.kind!=='collect'||planned.uid!==intent.uid||!equal(planned.supportUids,intent.supportUids)||planned.twinUid!==intent.twinUid)throw Error('新版辅助位或双胞胎证明无效');}
      }else if(before.guestReady===true&&before.collectOnly===true){const C=root.PCG_NURSERY_CYCLE||(typeof require==='function'?require('./nursery-cycle.js'):null),planned=C?.plan({...cfg,scope,enabled:true,collectEggs:v.collectEggs},before,intent.observedAt);if(intent.kind==='feed'){if(!validFeedIntent(intent)||!F.sameAction(planned,intent))throw Error('新版靛莓果授权或证明无效');}else if(!['add','remove','supportAuto','parentSwap','supportLoanReturn'].includes(intent.kind)||intent.kind==='supportAuto'&&cfg.feed?.supportAuto?.enabled!==true||!planned||planned.kind!==intent.kind||planned.uid!==intent.uid||planned.reason!==intent.reason||(planned.replacement??null)!==(intent.replacement??null)||(planned.role??null)!==(intent.role??null)||!equal(planned.supportUids,intent.supportUids)||(planned.eggIndex??null)!==(intent.eggIndex??null)||!equal(planned.breedingProgress,intent.breedingProgress)||!equal(planned.residentUids,intent.residentUids)||!equal(planned.eggUids,intent.eggUids))throw Error('新版训练方案或辅助位证明无效');
      }else if(intent.kind==='supportAuto'){throw Error('当前原生辅助位规则未核实');
      }else if(intent.kind==='feed'){
        // Exact independent consent and native projection must match the persisted fruit/reserve and actual parent list.
        const C=root.PCG_NURSERY_CYCLE||(typeof require==='function'?require('./nursery-cycle.js'):null),selection=C?.roster(cfg,before);
        const expected=F.plan({...cfg,enabled:true,scope,collectEggs:v.collectEggs},before,intent.observedAt,selection?.mode==='breed'?selection.target:[],selection?.decision);
        if(!F.active(cfg.feed)||cfg.mode==='train'||F.reserveFor(cfg.feed,intent.berry)!==intent.reserve||
          !validFeedIntent(intent)||!F.sameAction(expected,intent))throw Error('催蛋授权或证明无效');
      }else if(cfg.feed?.breeding){
        // Re-plan from the exact persisted lists and consent, never elevate an entire
        // training queue to parent permission merely because its switch is enabled.
        const C=root.PCG_NURSERY_CYCLE||(typeof require==='function'?require('./nursery-cycle.js'):null);
        const expected=C?.plan({...cfg,scope,enabled:true,collectEggs:v.collectEggs},before,intent.observedAt);
        if(!expected||!['add','remove'].includes(expected.kind)||
           ['kind','uid','scope','mode','reason','replacement','observedAt','hatched','eggIndex'].some(k=>(expected[k]??null)!==(intent[k]??null))||
           !equal(expected.breedingProgress,intent.breedingProgress)||!equal(expected.residentUids,intent.residentUids)||!equal(expected.eggUids,intent.eggUids))throw Error('当前培育方案或名单授权已变化');
      }else {
        const list=intent.kind==='remove'?[...cfg.queue,...cfg.parents]:intent.mode==='breed'?cfg.parents.filter(x=>!x.retireOnly):cfg.queue.filter(x=>!x.retireOnly);
        const C=root.PCG_NURSERY_CYCLE||(typeof require==='function'?require('./nursery-cycle.js'):null);
        const clearing=intent.reason==='idle-clear'&&intent.kind==='remove'&&intent.mode==='train'&&
          C?.idleClear(cfg,before)?.uid===intent.uid&&before.switchSafe===true&&before.pcSpaceKnown===true&&integer(before.pcFree)&&before.pcFree>0&&
          before.hatched===intent.hatched&&equal(before.eggs.map(e=>e.uid),intent.eggUids);
        if(intent.reason==='idle-clear'&&!clearing)throw Error('空训练名单取回条件未确认');
        const completed=intent.reason==='completed-blocker'&&intent.kind==='remove'&&intent.mode==='train'&&C?.completedBlocker(cfg,before)?.uid===intent.uid&&before.switchSafe===true&&before.pcSpaceKnown===true&&integer(before.pcFree)&&before.pcFree>0&&before.hatched===intent.hatched&&equal(before.eggs.map(e=>e.uid),intent.eggUids);
        if(intent.reason==='completed-blocker'&&!completed)throw Error('名单外满级占位取回条件未确认');
        const replace=clearing||completed||list.some(x=>x.uid===intent.uid);
        if(intent.reason==='retire'&&!(intent.kind==='remove'&&cfg.queue.some(x=>x.uid===intent.uid&&x.retireOnly)&&!cfg.parents.some(x=>x.uid===intent.uid)&&before.residents.some(m=>m.uid===intent.uid&&!m.ditto)))throw Error('取回已移除成员授权无效');
        if(intent.reason!=='retire'&&cfg.queue.some(x=>x.uid===intent.uid&&x.retireOnly))throw Error('已移除成员仅允许取回');
        if(intent.reason==='isolate'&&!(intent.kind==='remove'&&cfg.parents.some(x=>x.uid===intent.uid&&!x.retireOnly)&&before.residents.some(m=>m.uid===intent.uid&&m.ditto===true)))throw Error('暂退百变怪授权无效');
        if(!replace||intent.mode==='breed'&&cfg.mode==='train'||intent.mode==='train'&&cfg.mode==='breed'||
           intent.reason==='switch'&&!((intent.mode==='breed'?cfg.parents.filter(x=>!x.retireOnly):cfg.queue.filter(x=>!x.retireOnly)).some(x=>x.uid===intent.replacement)))throw Error('名单授权已变化');
      }
      const mon=['add','remove'].includes(intent.kind)?[...before.residents,...(before.supportGroups||[]),...(Array.isArray(before.candidates)?before.candidates:[])].find(m=>m.uid===intent.uid):null;
      const p={id:id(),intent:{kind:intent.kind,uid:intent.uid,scope,observedAt:intent.observedAt,residentUids:[...intent.residentUids],hatched:intent.hatched??null,eggUids:intent.eggUids??null,
          mode:intent.mode??null,reason:intent.reason??null,...(intent.layerOnly?{layerOnly:true}:{}),replacement:intent.replacement??null,eggState:intent.eggState??null,...('supportUids' in intent?{supportUids:[...intent.supportUids],twinUid:intent.twinUid,...(intent.role?{role:intent.role}:{})}:{}),
          ...(intent.kind==='feed'?{berry:intent.berry,reserve:intent.reserve,feedProof:feedProof(intent.feedProof)}:{}),
          ...(integer(mon?.id)&&mon.id>0?{speciesId:mon.id}:{}),...(['nurse-in','nurse-return'].includes(intent.reason)?{eggIndex:intent.eggIndex}:{})},
        before:{scope,observedAt:before.observedAt,...(['supportAuto','parentSwap','supportLoanReturn'].includes(intent.kind)||['nurse-in','nurse-return'].includes(intent.reason)?{guestReady:true}:{}),...('supportUids' in intent?{supportUids:[...before.supportUids]}:{}),residents:before.residents.map(x=>({uid:x.uid,level:x.level,ditto:x.ditto,singleGroup:x.singleGroup}))}};
      if(!validPending(p,scope))throw Error('操作证明不完整');await put(scope,{...v,pending:p});return p;
    },lease);}
    function settle(scope,session,pendingId,pause=false,lease=null){return mutate(scope,async()=>{const v=await read(scope);if(!v||v.session!==session||v.pending?.id!==pendingId)throw err('CHANGED','操作记录状态已变化');return put(scope,{...v,active:v.active&&!pause,pending:null});},lease);}
    // 同名单的恢复只是读取，不需要抢其它模块的动作互斥凭证；真正失配才在锁内重读并暂停。
    async function inspect(scope,queue,parents=[],mode='train',feed){
      const sig=signature(queue,parents,mode,feed),v=await serial(()=>read(scope));
      if(!v?.active||v.signature===sig)return v;
      return mutate(scope,async()=>{const current=await read(scope);return current?.active&&current.signature!==sig?put(scope,{...current,active:false}):current;});
    }
    return {read,enable,pause,pauseCurrent,manualPause,updateSupportAuto,check,prepare,settle,inspect,diagnose,acknowledge};
  }
  const api={create,signature,validConfig,validRecord};root.PCG_NURSERY_RESUME=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
