// 扩展本地账号授权与动作日志；训练/繁育名单及模式整体绑定，原生日志先于操作。
(function(root){
  'use strict';
  const F=root.PCG_NURSERY_FEED||(typeof require==='function'?require('./nursery-feed.js'):null);
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  const modes=['auto','train','breed'];
  const legacySignature=(q,p=[],mode='train')=>JSON.stringify({queue:q.map(x=>({uid:x.uid,target:x.target})),parents:p.map(x=>({uid:x.uid})),mode});
  const signature=(q,p=[],mode='train',feed)=>JSON.stringify({...JSON.parse(legacySignature(q,p,mode)),feed:F.normalize(feed)});
  const validFeed=feed=>feed===undefined||JSON.stringify(feed)===JSON.stringify(F.normalize(feed));
  const validQueue=q=>Array.isArray(q)&&q.length<=128&&q.every(x=>uid(x?.uid)&&integer(x.target)&&x.target>=1&&x.target<=100)&&new Set(q.map(x=>x.uid)).size===q.length;
  const validParents=p=>Array.isArray(p)&&p.length<=128&&p.every(x=>uid(x?.uid))&&new Set(p.map(x=>x.uid)).size===p.length;
  const validConfig=(q,p,mode,feed)=>validQueue(q)&&validParents(p)&&modes.includes(mode)&&new Set([...q,...p].map(x=>x.uid)).size<=128&&validFeed(feed);
  const kinds=['add','remove','resolve','collect','feed'];
  const proofRows=a=>Array.isArray(a)&&a.length<=4&&a.every(x=>uid(x?.uid)&&integer(x.level)&&x.level>0&&typeof x.ditto==='boolean'&&(x.singleGroup===null||uid(x.singleGroup)));
  const uidList=a=>Array.isArray(a)&&a.length<=4&&a.every(uid)&&new Set(a).size===a.length;
  const feedProof=p=>p&&F.validProof(p)&&({dittoUid:p.dittoUid,parentUids:[...p.parentUids],progressMs:p.progressMs,goalMs:p.goalMs,tickMs:p.tickMs,
    gameTime:p.gameTime,stock:Object.fromEntries(F.keys.map(k=>[k,p.stock[k]])),pendingGifts:p.pendingGifts});
  const validFeedIntent=i=>i.kind!=='feed'||i.mode==='breed'&&F.keys.includes(i.berry)&&integer(i.reserve)&&i.reserve<=999999999&&
    F.validProof(i.feedProof)&&i.feedProof.dittoUid===i.uid&&i.feedProof.stock[i.berry]>i.reserve&&i.residentUids.includes(i.uid)&&
    i.feedProof.parentUids.every(u=>i.residentUids.includes(u))&&uidList(i.eggUids)&&integer(i.hatched)&&
    JSON.stringify(feedProof(i.feedProof))===JSON.stringify(i.feedProof);
  const validPending=(p,s)=>p&&uid(p.id)&&p.intent?.scope===s&&kinds.includes(p.intent.kind)&&uid(p.intent.uid)&&integer(p.intent.observedAt)&&uidList(p.intent.residentUids)&&
    (p.intent.eggUids===null||uidList(p.intent.eggUids))&&(p.intent.hatched===null||integer(p.intent.hatched))&&p.before?.scope===s&&p.before.observedAt===p.intent.observedAt&&
    proofRows(p.before.residents)&&JSON.stringify(p.before.residents.map(x=>x.uid))===JSON.stringify(p.intent.residentUids)&&
    (p.intent.mode==null||modes.includes(p.intent.mode))&&(p.intent.reason==null||['done','switch','fill'].includes(p.intent.reason))&&
    (p.intent.replacement==null||uid(p.intent.replacement))&&(p.intent.eggState==null||['collect','resolve'].includes(p.intent.eggState))&&validFeedIntent(p.intent);
  function create(storage,keyFor,id=()=>root.crypto.randomUUID()){
    let chain=Promise.resolve();const loc=s=>keyFor(s);
    async function read(scope){
      if(!uid(scope)||!storage?.get)throw Error('配置存储不可用');
      const v=(await storage.get(loc(scope)))?.[loc(scope)];if(v===undefined)return null;
      if(!v||![2,3,4].includes(v.v)||v.scope!==scope||!uid(v.session)||typeof v.signature!=='string'||typeof v.active!=='boolean'||typeof v.collectEggs!=='boolean'||v.pending!==null&&!validPending(v.pending,scope))throw Error('持久记录无效');
      const cfg=JSON.parse(v.signature);
      // 旧版只授权训练和单次收蛋；升级后保留名单及未确认日志，但必须重新明确开启双队轮换/连续收蛋。
      if(v.v===2){
        if(!validQueue(cfg)||JSON.stringify(cfg.map(x=>({uid:x.uid,target:x.target})))!==v.signature)throw Error('旧名单无效');
        return {...v,v:4,active:false,collectEggs:false,signature:signature(cfg,[],'train')};
      }
      if(!cfg||!validConfig(cfg.queue,cfg.parents,cfg.mode,cfg.feed))throw Error('持久名单无效');
      // Previous authorization was foreground-only, without acceleration fruit. Preserve pending proof; require explicit opt-in.
      if(v.v===3||!Object.hasOwn(cfg,'feed')){
        if(legacySignature(cfg.queue,cfg.parents,cfg.mode)!==v.signature)throw Error('旧名单无效');
        return {...v,v:4,active:false,signature:signature(cfg.queue,cfg.parents,cfg.mode)};
      }
      if(signature(cfg.queue,cfg.parents,cfg.mode,cfg.feed)!==v.signature)throw Error('持久名单无效');
      return v;
    }
    const serial=fn=>{const run=chain.then(fn);chain=run.catch(()=>{});return run;};
    async function put(scope,v){if(!storage?.set)throw Error('配置存储不可用');await storage.set({[loc(scope)]:v});const checked=await read(scope);if(JSON.stringify(checked)!==JSON.stringify(v))throw Error('持久记录核验失败');return checked;}
    function enable(scope,queue,collectEggs,parents=[],mode='train',feed){return serial(async()=>{
      if(!uid(scope)||!validConfig(queue,parents,mode,feed)||feed?.enabled&&!Object.keys(feed.fruits).length||(!queue.length&&!parents.length&&collectEggs!==true))throw Error('名单无效');
      const old=await read(scope);if(old?.pending)throw Error('上次操作结果待核实');
      return put(scope,{v:4,scope,session:id(),signature:signature(queue,parents,mode,feed),active:true,collectEggs:collectEggs===true,pending:null});});}
    function pause(scope,session){return serial(async()=>{const v=await read(scope);if(!v||v.session!==session)return false;await put(scope,{...v,active:false});return true;});}
    function pauseCurrent(scope){return serial(async()=>{const v=await read(scope);if(!v)return false;if(v.active)await put(scope,{...v,active:false});return true;});}
    function check(scope,session,pendingId){return serial(async()=>{const v=await read(scope);return !!v&&v.active&&v.session===session&&v.pending?.id===pendingId;});}
    function prepare(scope,session,intent,before){return serial(async()=>{
      const v=await read(scope),cfg=v&&JSON.parse(v.signature);
      if(!v||v.session!==session||!v.active||v.pending||intent.scope!==scope||before.scope!==scope||!kinds.includes(intent.kind))throw Error('托管授权或操作记录已变化');
      if(['resolve','collect'].includes(intent.kind)){
        if(!v.collectEggs||!Array.isArray(intent.eggUids)||!intent.eggUids.includes(intent.uid)||!integer(intent.hatched)||intent.eggState!==intent.kind)throw Error('收蛋授权或证明无效');
      }else if(intent.kind==='feed'){
        // Exact independent consent and native projection must match the persisted fruit/reserve and actual parent list.
        const expected=F.plan({...cfg,enabled:true,scope,collectEggs:v.collectEggs},before,intent.observedAt);
        if(!cfg.feed?.enabled||cfg.mode==='train'||cfg.feed.fruits?.[intent.berry]!==intent.reserve||
          !validFeedIntent(intent)||!F.sameAction(expected,intent))throw Error('催蛋授权或证明无效');
      }else {
        const list=intent.kind==='remove'?[...cfg.queue,...cfg.parents]:intent.mode==='breed'?cfg.parents:cfg.queue;
        const replace=list.some(x=>x.uid===intent.uid);
        if(!replace||intent.mode==='breed'&&cfg.mode==='train'||intent.mode==='train'&&cfg.mode==='breed'||
           intent.reason==='switch'&&!((intent.mode==='breed'?cfg.parents:cfg.queue).some(x=>x.uid===intent.replacement)))throw Error('名单授权已变化');
      }
      const p={id:id(),intent:{kind:intent.kind,uid:intent.uid,scope,observedAt:intent.observedAt,residentUids:[...intent.residentUids],hatched:intent.hatched??null,eggUids:intent.eggUids??null,
          mode:intent.mode??null,reason:intent.reason??null,replacement:intent.replacement??null,eggState:intent.eggState??null,
          ...(intent.kind==='feed'?{berry:intent.berry,reserve:intent.reserve,feedProof:feedProof(intent.feedProof)}:{})},
        before:{scope,observedAt:before.observedAt,residents:before.residents.map(x=>({uid:x.uid,level:x.level,ditto:x.ditto,singleGroup:x.singleGroup}))}};
      if(!validPending(p,scope))throw Error('操作证明不完整');await put(scope,{...v,pending:p});return p;
    });}
    function settle(scope,session,pendingId,pause=false){return serial(async()=>{const v=await read(scope);if(!v||v.session!==session||v.pending?.id!==pendingId)throw Error('操作记录状态已变化');return put(scope,{...v,active:v.active&&!pause,pending:null});});}
    function inspect(scope,queue,parents=[],mode='train',feed){return serial(async()=>{const v=await read(scope);if(!v)return null;if(v.signature!==signature(queue,parents,mode,feed)){if(v.active)return put(scope,{...v,active:false});return v;}return v;});}
    return {read,enable,pause,pauseCurrent,check,prepare,settle,inspect};
  }
  const api={create,signature,validConfig};root.PCG_NURSERY_RESUME=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
