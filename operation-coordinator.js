// 扩展后台串行仲裁。各执行器通过固定业务账本注册；不调用游戏接口、不修改游戏存档。
// 同账号不同背包/镜像共用排他权。既有账本 prepared/sent 状态仍是跨重启恢复依据。
(function(root){
  'use strict';
  const PORT='pcg-operation-v1';
  const origins=new Set(['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev']);
  const scopeOK=s=>typeof s==='string'&&s.length<=128&&/^[^:|\s]+:[^:|\s]+\|[^|\s]+$/.test(s);
  const account=s=>scopeOK(s)?s.slice(0,s.indexOf('|')):null;
  const key=s=>'pcg.trade.instant.v1:'+encodeURIComponent(s);
  const legacy=s=>'pcg.trade.session.v1:'+encodeURIComponent(s);
  function senderOK(sender,id){
    try{return sender?.id===id&&sender.frameId===0&&Number.isSafeInteger(sender.tab?.id)&&sender.tab.id>=0&&origins.has(new URL(sender.url).origin);}
    catch{return false;}
  }
  function eq(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>eq(v,b[i]));
    const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&eq(a[k],b[k]));
  }
  // 与原交易加载方式一致：不恢复旧版未提交批次，只保留待核实已发送记录。
  function project(current,old){
    if(current!=null)return current;
    if(old==null)return null;
    if(old.v!==1||!Array.isArray(old.jobs)||!old.plan||!Array.isArray(old.plan.jobs)||old.pending&&!['prepared','sent'].includes(old.pending.phase))return old;
    return old.pending?.phase==='sent'?{...old,active:false}:null;
  }
  const offlineJobKey='pcg.offlineAutoJob.v2',offlineCfgKey='pcg.offlineAutoCfg.v1',queueKey='pcg.legendSweepQueue.v1';
  const activeQueue=q=>q?.v===1&&['ready','preparing','entering','waiting'].includes(q.phase);
  function jobOwned(j,scope){
    try{const a=JSON.parse(j.owner);return Array.isArray(a)&&a.length===2&&account(scope)===String(a[1])+':'+String(a[0]);}catch{return false;}
  }
  function queueOwned(q,scope,hash){return typeof hash==='function'&&typeof q?.owner==='string'&&q.owner.split('|')[0]===String(hash(account(scope)));}
  function create({storage,validRecord,records={},hash=root.PCG_ROAD_SHINY?.hash}){
    const domains={trade:{key,legacy,project,validRecord},...records,offline:{lockOnly:true},sweep:{lockOnly:true}};
    let crossPageOwner=null;
    async function barrier(scope,type){
      const data=await storage.get([offlineJobKey,offlineCfgKey,queueKey]),j=data?.[offlineJobKey],q=data?.[queueKey];
      if(type==='offline'||type==='sweep'){
        if(crossPageOwner)return '另一页面正在处理离线或扫荡任务';
        if(j&&j.phase!=='failed'&&!jobOwned(j,scope))return '存在其他账号的离线待核实任务';
        if(activeQueue(q)&&!queueOwned(q,scope,hash))return '存在其他账号的扫荡队列';
        return '';
      }
      if(data?.[offlineCfgKey]?.on===true&&j&&j.phase!=='failed'&&jobOwned(j,scope))return '离线神兽或团战任务尚未核实，等待任务结束';
      if(data?.[offlineCfgKey]?.on!==false&&activeQueue(q)&&queueOwned(q,scope,hash))return '扫荡任务尚未结束，等待实际捕获及恢复';
      if(type==='nursery'&&domains.nurseryStrategy?.key){const k=domains.nurseryStrategy.key(scope);if((await storage.get(k))?.[k]!=null)return '上次辅助安排待核实，请先进入辅助策略核对';}
      if(type==='nurseryStrategy'&&domains.nursery?.key){
        const k=domains.nursery.key(scope),pause=k+'.manual-pause',all=await storage.get([k,pause]),r=all?.[k],marker=all?.[pause];
        if(r!=null&&(r.scope!==scope||r.pending||r.active===true&&!(marker?.scope===scope&&marker.session===r.session)))return '培育屋托管仍在运行或有待核实操作，请先暂停核对';
      }
      return '';
    }
    const owners=new Map();
    const labels={offline:'离线抓取',sweep:'神兽扫荡',road:'路闪追踪',berry:'用果',trade:'交换',
      candy:'糖果培养',nature:'性格培养',nursery:'繁育',nurseryStrategy:'辅助安排',title:'上线结算'};
    function busyReason(holder,requester){
      const from=holder.port.sender?.tab?.id,to=requester.sender?.tab?.id;
      const page=Number.isInteger(from)&&Number.isInteger(to)?(from===to?'本页':'另一标签页'):'同账号';
      return page+'正在核实'+labels[holder.type]+'，请稍候';
    }
    let tail=Promise.resolve();
    const serial=fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
    async function read(scope,domain){
      const k=domain.key(scope),data=await storage.get(k),current=data?.[k]??null,exists=data?.[k]!==undefined;
      const oldKey=domain.legacy?.(scope),old=current==null&&oldKey?(await storage.get(oldKey))?.[oldKey]??null:null;
      return {current,old,...(domain.canReplace?{exists}:{})};
    }
    function connect(port){
      let closed=false,scope=null,identity=null,expected=null,domain=null,watching=false,unwatch=null;
      const owns=()=>!closed&&identity!==null&&owners.get(identity)?.port===port;
      const reply=(id,value)=>{if(!closed)try{port.postMessage({id,...value});}catch{/* 已断开，不能授予前台执行 */}};
      async function handle(m){
        if(closed)return;
        if(!Number.isSafeInteger(m?.id)||m.id<1)return;
        // 等待专用端口不授予操作权，也不读取账本。按账号监听当下持有者，避免刚释放时丢通知。
        if(watching)return;
        if(m.kind==='watch-release'){
          if(scope!==null||!scopeOK(m.scope)||!['offline','sweep'].includes(m.module))return reply(m.id,{ok:false});
          watching=true;
          const h=owners.get(account(m.scope)),notify=()=>reply(m.id,{released:true});
          if(!h)return notify();
          (h.waiters??=new Set()).add(notify);unwatch=()=>h.waiters.delete(notify);return;
        }
        if(m.kind==='acquire'){
          const type=m.module??'trade';
          if(scope!==null||!scopeOK(m.scope)||typeof type!=='string'||!Object.hasOwn(domains,type)||!domains[type]?.lockOnly&&typeof domains[type]?.validRecord!=='function')return reply(m.id,{ok:false,reason:'操作账号或凭证无效'});
          identity=account(m.scope);
          const holder=owners.get(identity);
          if(holder){
            identity=null;
            return reply(m.id,{ok:false,busy:true,holderBusy:true,reason:busyReason(holder,port)});
          }
          const blocked=await barrier(m.scope,type);
          if(closed)return;
          if(blocked){identity=null;return reply(m.id,{ok:false,busy:true,reason:blocked});}
          scope=m.scope;domain=domains[type];owners.set(identity,{port,type});if(domain.lockOnly)crossPageOwner=port;
          return reply(m.id,{ok:true});
        }
        if(!owns()||m.scope!==scope)return reply(m.id,{ok:false,reason:'操作凭证已失效'});
        if(m.kind==='ping')return reply(m.id,{ok:true});
        if(domain.lockOnly)return reply(m.id,{ok:false,reason:'该凭证只用于跨页面互斥'});
        if(m.kind==='read'){
          expected=await read(scope,domain);
          return reply(m.id,{ok:true,record:domain.project?domain.project(expected.current,expected.old):expected.current});
        }
        if(m.kind==='write'){
          if(!expected||!domain.validRecord(m.record,scope)||domain.canReplace&&!domain.canReplace(expected.current,scope,expected.exists))return reply(m.id,{ok:false,reason:'作业记录或读取凭证无效'});
          // 旧内容脚本或外部存储变化不能被静默覆盖。比较原始记录，而非迁移后的展示。
          const preceding=await read(scope,domain);
          if(!eq(preceding,expected))return reply(m.id,{ok:false,reason:'操作记录已变化，等待重新核实'});
          if(!owns())return reply(m.id,{ok:false,reason:'操作凭证已失效'});
          await storage.set({[domain.key(scope)]:m.record});
          const found=await read(scope,domain);
          if(!eq(found.current,m.record))return reply(m.id,{ok:false,reason:'持久操作记录核对失败'});
          expected=found;
          return reply(m.id,{ok:true});
        }
        return reply(m.id,{ok:false,reason:'未知操作'});
      }
      port.onMessage.addListener(m=>{
        void serial(()=>handle(m)).catch(()=>reply(m?.id,{ok:false,reason:'持久操作记录暂不可核实'}));
      });
      port.onDisconnect.addListener(()=>{
        closed=true;
        // 写入已经开始时必须等它完成/失败，再让下个页面读取，避免迟到写入覆盖新账本。
        void serial(()=>{
          unwatch?.();const h=owners.get(identity);
          if(h?.port!==port)return;
          owners.delete(identity);if(crossPageOwner===port)crossPageOwner=null;
          for(const wake of h.waiters||[])wake();
        });
      });
    }
    return {connect};
  }
  const recordDomain=(module,validator)=>typeof validator==='function'?{key:s=>'pcg.'+module+'.pending.v1:'+encodeURIComponent(s),validRecord:(r,s)=>r===null||validator(r,s)===true}:null;
  const nurseryDomain=(resume,hash)=>typeof resume?.validRecord==='function'&&typeof hash==='function'?{key:s=>'pcg.nursery.session.v2.'+String(hash(s)),validRecord:(r,s)=>resume.validRecord(r,s),canReplace:(r,s,exists)=>!exists||r?.scope===s}:null;
  const api={create,senderOK,account,recordDomain,nurseryDomain,PORT};
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(!root.chrome?.runtime?.onConnect||!root.chrome?.storage?.local||!root.PCG_TRADE_SESSION?.validRecord)return;
  const service=create({storage:root.chrome.storage.local,validRecord:root.PCG_TRADE_SESSION.validRecord,records:{candy:recordDomain('candy',root.PCG_CANDY_SESSION?.validRecord),nature:recordDomain('nature',root.PCG_NATURE_SESSION?.validRecord),nursery:nurseryDomain(root.PCG_NURSERY_RESUME,root.PCG_ROAD_SHINY?.hash),nurseryStrategy:recordDomain('nurseryStrategy',root.PCG_NURSERY_STRATEGY_SESSION?.validRecord),berry:recordDomain('berry',root.PCG_BERRY_ACTIONS?.validRecord),road:recordDomain('road',root.PCG_MAP_ACTIONS?.validRecord),title:recordDomain('title',root.PCG_TITLE_CONTINUE?.validRecord)}});
  root.chrome.runtime.onConnect.addListener(port=>{
    if(port.name!==PORT)return;
    if(!senderOK(port.sender,root.chrome.runtime.id)){port.disconnect();return;}
    service.connect(port);
  });
})(globalThis);
