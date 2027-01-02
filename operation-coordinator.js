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
  const retired=type=>type==='offline'||type==='sweep';
  function create({storage,validRecord,records={}}){
    const domains={trade:{key,legacy,project,validRecord},...records};
    async function barrier(scope,type){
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
      let closed=false,scope=null,identity=null,expected=null,domain=null;
      const owns=()=>!closed&&identity!==null&&owners.get(identity)?.port===port;
      const reply=(id,value)=>{if(!closed)try{port.postMessage({id,...value});}catch{/* 已断开，不能授予前台执行 */}};
      async function handle(m){
        if(closed)return;
        if(!Number.isSafeInteger(m?.id)||m.id<1)return;
        // 旧监听端口不再复活退役客户端。
        if(m.kind==='watch-release')return reply(m.id,{ok:false});
        if(m.kind==='acquire'){
          const type=m.module??'trade';
          if(retired(type))return reply(m.id,{ok:false,reason:'旧离线抓取与扫荡已退役'});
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
          scope=m.scope;domain=domains[type];owners.set(identity,{port,type});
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
          const h=owners.get(identity);
          if(h?.port!==port)return;
          owners.delete(identity);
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
