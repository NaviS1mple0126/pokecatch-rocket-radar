// 扩展本地的账号授权与操作日志。每次原生动作之前必须完成持久核验。
(function(root){
  'use strict';
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const integer=x=>Number.isSafeInteger(x)&&x>=0;
  const signature=q=>JSON.stringify(q.map(x=>({uid:x.uid,target:x.target})));
  const validQueue=q=>Array.isArray(q)&&q.length<=128&&q.every(x=>uid(x?.uid)&&integer(x.target)&&x.target>=1&&x.target<=100)&&new Set(q.map(x=>x.uid)).size===q.length;
  const kinds=['add','remove','collect'];
  const proofRows=a=>Array.isArray(a)&&a.length<=4&&a.every(x=>uid(x?.uid)&&integer(x.level)&&x.level>0&&typeof x.ditto==='boolean'&&(x.singleGroup===null||uid(x.singleGroup)));
  const uidList=a=>Array.isArray(a)&&a.length<=4&&a.every(uid)&&new Set(a).size===a.length;
  const validPending=(p,s)=>p&&uid(p.id)&&p.intent?.scope===s&&kinds.includes(p.intent.kind)&&uid(p.intent.uid)&&integer(p.intent.observedAt)&&uidList(p.intent.residentUids)&&
    (p.intent.eggUids===null||uidList(p.intent.eggUids))&&(p.intent.hatched===null||integer(p.intent.hatched))&&p.before?.scope===s&&p.before.observedAt===p.intent.observedAt&&
    proofRows(p.before.residents)&&JSON.stringify(p.before.residents.map(x=>x.uid))===JSON.stringify(p.intent.residentUids);
  function create(storage,keyFor,id=()=>root.crypto.randomUUID()){
    let chain=Promise.resolve();const loc=s=>keyFor(s);
    async function read(scope){
      if(!uid(scope)||!storage?.get)throw Error('配置存储不可用');
      const v=(await storage.get(loc(scope)))?.[loc(scope)];if(v===undefined)return null;
      if(!v||v.v!==2||v.scope!==scope||!uid(v.session)||typeof v.signature!=='string'||typeof v.active!=='boolean'||typeof v.collectEggs!=='boolean'||
        !validQueue(JSON.parse(v.signature))||signature(JSON.parse(v.signature))!==v.signature||v.pending!==null&&!validPending(v.pending,scope))throw Error('持久记录无效');
      return v;
    }
    const serial=fn=>{const run=chain.then(fn);chain=run.catch(()=>{});return run;};
    async function put(scope,v){if(!storage?.set)throw Error('配置存储不可用');await storage.set({[loc(scope)]:v});const checked=await read(scope);if(JSON.stringify(checked)!==JSON.stringify(v))throw Error('持久记录核验失败');return checked;}
    function enable(scope,queue,collectEggs){return serial(async()=>{if(!uid(scope)||!validQueue(queue)||(!queue.length&&collectEggs!==true))throw Error('名单无效');const old=await read(scope);if(old?.pending)throw Error('上次操作结果待核实');return put(scope,{v:2,scope,session:id(),signature:signature(queue),active:true,collectEggs:collectEggs===true,pending:null});});}
    function pause(scope,session){return serial(async()=>{const v=await read(scope);if(!v||v.session!==session)return false;await put(scope,{...v,active:false});return true;});}
    function pauseCurrent(scope){return serial(async()=>{const v=await read(scope);if(!v)return false;if(v.active)await put(scope,{...v,active:false});return true;});}
    function check(scope,session,pendingId){return serial(async()=>{const v=await read(scope);return !!v&&v.active&&v.session===session&&v.pending?.id===pendingId;});}
    function prepare(scope,session,intent,before){return serial(async()=>{
      const v=await read(scope);
      if(!v||v.session!==session||!v.active||v.pending||intent.scope!==scope||before.scope!==scope||
        !kinds.includes(intent.kind)||(intent.kind==='collect'?!v.collectEggs:!JSON.parse(v.signature).some(x=>x.uid===intent.uid)))throw Error('托管授权或操作记录已变化');
      const p={id:id(),intent:{kind:intent.kind,uid:intent.uid,scope,observedAt:intent.observedAt,residentUids:[...intent.residentUids],hatched:intent.hatched??null,eggUids:intent.eggUids??null},
        before:{scope,observedAt:before.observedAt,residents:before.residents.map(x=>({uid:x.uid,level:x.level,ditto:x.ditto,singleGroup:x.singleGroup}))}};
      if(!validPending(p,scope))throw Error('操作证明不完整');await put(scope,{...v,pending:p});return p;
    });}
    function settle(scope,session,pendingId,pause=false){return serial(async()=>{const v=await read(scope);if(!v||v.session!==session||v.pending?.id!==pendingId)throw Error('操作记录状态已变化');return put(scope,{...v,active:v.active&&!pause,pending:null});});}
    function inspect(scope,queue){return serial(async()=>{const v=await read(scope);if(!v)return null;if(v.signature!==signature(queue)){if(v.active)return put(scope,{...v,active:false});return v;}return v;});}
    return {read,enable,pause,pauseCurrent,check,prepare,settle,inspect};
  }
  const api={create,signature};root.PCG_NURSERY_RESUME=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
