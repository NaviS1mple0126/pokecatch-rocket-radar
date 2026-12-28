// Confirmed NPC exchange jobs, with account/day scoped durable intents. No direct game writes.
(function(root){
 'use strict';
 const nat=n=>Number.isSafeInteger(n)&&n>=0,positive=n=>nat(n)&&n>0,uid=v=>typeof v==='string'&&v.length>0&&v.length<=128;
 const clone=v=>JSON.parse(JSON.stringify(v));
 // Chrome storage serializes dictionaries independently of insertion order.
 // Compare all fields recursively (including types and array order), never the
 // JSON text's object-key order. This is also required for upgraded journals.
 function eq(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>eq(v,b[i]));
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&eq(a[k],b[k]));
 }
 const stepKind=k=>k==='instant'?'accept':k;
 const terminal=new Set(['success','failed','restored','withdrawn']);
 function normalize(plan){
  if(!uid(plan?.scope)||!uid(plan.day)||!positive(plan.resetAt)||!nat(plan.maxCost)||!nat(plan.maxLoss??plan.maxCost)||
    plan.speedMode!=null&&typeof plan.speedMode!=='boolean'||plan.speedMode===true&&(plan.allowCancel!==true||!positive(plan.maxLoss))||
    !positive(plan.maxAttempts)||plan.maxAttempts>20||!Array.isArray(plan.jobs)||!plan.jobs.length||plan.jobs.length>20)return null;
  const jobs=[],seen=new Set(),targets=new Set(),offerIds=new Set();
  for(const j of plan.jobs){
   const kind=stepKind(j?.kind);
   if(!['accept','post'].includes(kind)||!uid(j.uid)||!positive(j.give)||!positive(j.want)||j.give===j.want||!positive(j.fee)||
     !nat(j.tier)||j.tier>2||j.stockMode!=null&&!['duplicate','singleton'].includes(j.stockMode)||!uid(j.walletKey)||seen.has(j.uid)||targets.has(j.want)||
     (kind==='accept'&&(!uid(j.offerId)||offerIds.has(j.offerId))))return null;
   seen.add(j.uid);targets.add(j.want);if(j.offerId)offerIds.add(j.offerId);
   jobs.push({kind,uid:j.uid,give:j.give,want:j.want,receive:positive(j.receive)?j.receive:j.want,tier:j.tier,fee:j.fee,walletKey:j.walletKey,...(j.stockMode?{stockMode:j.stockMode}:{}),...(kind==='accept'?{offerId:j.offerId}:{})});
  }
  if(jobs.reduce((n,j)=>n+j.fee,0)>plan.maxCost)return null;
  return {scope:plan.scope,day:plan.day,resetAt:plan.resetAt,maxCost:plan.maxCost,maxLoss:plan.maxLoss??plan.maxCost,maxAttempts:plan.maxAttempts,allowCancel:plan.allowCancel===true,...(plan.speedMode!=null?{speedMode:plan.speedMode}:{}),jobs};
 }
 const owned=(s,j)=>Array.isArray(s.owned)&&s.owned.filter(m=>m.uid===j.uid&&m.id===j.give&&m.shiny===true).length===1;
 const offers=s=>Array.isArray(s?.offers)?s.offers:Array.isArray(s?.orders)?s.orders:[];
 const receipts=s=>Array.isArray(s?.receipts)?s.receipts:s?.receipt?[s.receipt]:[];
 const orderId=o=>o?.orderId??o?.id;
 const knownIds=(s,records)=>[...new Set([...offers(s).map(orderId),...receipts(s).map(orderId),...(records??[]).flatMap(j=>j.tries.map(t=>t.orderId))].filter(uid))];
 const idList=a=>Array.isArray(a)&&a.every(uid)&&new Set(a).size===a.length;
 const capture=(s,j)=>({...positive(s?.marketNow)?{startedMarket:s.marketNow}:{},beforeOwned:[...new Set((s?.owned||[]).map(m=>m?.uid).filter(uid))],beforeTaken:[...new Set((s?.taken||s?.beforeTaken||[]).map(x=>typeof x==='string'?x:x?.id).filter(uid))],beforeTrades:nat(s?.trades)?s.trades:nat(s?.beforeTrades)?s.beforeTrades:null,level:s?.owned?.find(m=>m.uid===j.uid)?.level??null,receive:j.receive,...(s?.dexCaught?{beforeDex:{[j.want]:Object.hasOwn(s.dexCaught,j.want)?s.dexCaught[j.want]:0,[j.receive]:Object.hasOwn(s.dexCaught,j.receive)?s.dexCaught[j.receive]:0}}:{})});
 const validWatch=w=>w&&idList(w.beforeOwned)&&idList(w.beforeTaken)&&nat(w.beforeTrades)&&positive(w.level)&&w.level<=100&&positive(w.receive)&&idList(w.beforeIds);

 const replacementMatches=(r,j)=>!!r&&r.uid===j.uid&&r.give===j.give&&r.want===j.want&&r.receive===j.receive&&r.fee===j.fee&&r.tier===j.tier&&r.walletKey===j.walletKey;
 const validReplacement=r=>!!r&&uid(r.uid)&&uid(r.fromUid)&&r.uid!==r.fromUid&&uid(r.sourceOrder)&&positive(r.give)&&positive(r.want)&&positive(r.receive)&&positive(r.fee)&&nat(r.tier)&&r.tier<=2&&uid(r.walletKey)&&positive(r.priorAttempts)&&positive(r.remaining)&&r.priorAttempts+r.remaining<=20;
 function replacementEvidence(old){
  const r=old.replacement,t=old.tries.at(-1),carry=(old.priorAttempts??0)+old.tries.length,remaining=(old.attemptCap??0)-old.tries.length;
  if(old.recurring!==true||old.kind!=='post'||old.state!=='failed'||old.uid===r?.uid||old.want!==r?.want||!old.tries.every(t=>!!t.result)||t?.result?.outcome!=='restored'||t.result.refunded!==old.fee||t.result.retryable!==true)return null;
  const proof={...r,fromUid:old.uid,sourceOrder:t.orderId,priorAttempts:carry,remaining};return validReplacement(proof)?proof:null;
 }

 const matches=(o,j)=>uid(orderId(o))&&(o.uid??o.giveUid)===j.uid&&o.give===j.give&&o.want===j.want&&o.fee===j.fee&&o.walletKey===j.walletKey;
 function makeJobs(plan){return plan.jobs.map((j,i)=>({...j,index:i,tries:[],state:'queued',attemptCap:plan.maxAttempts}));}
 function tally(rec){
  const fees={success:0,loss:0,locked:0,refunded:0,charged:0},counts={total:rec?.jobs.length??0,success:0,failed:0,open:0,pending:rec?.pending?1:0};
  for(const j of rec?.jobs??[]){
   if(j.state==='success')counts.success++;else if(j.state==='failed')counts.failed++;else if(j.state==='open')counts.open++;
   for(const t of j.tries){if(t.result){const r=t.result;fees.charged+=r.charged;fees.refunded+=r.refunded;if(r.outcome==='success')fees.success+=r.charged-r.refunded;else fees.loss+=r.charged-r.refunded;}
    else fees.locked+=j.fee;
   }
  }
  return {fees,counts};
 }
 // Journal and day ledger are persisted in the same write. Completed jobs can be compacted
 // without granting a new allowance or forgetting exhausted recommendations on a refresh.
 const jobKey=j=>j.kind==='post'?'p:'+j.want:'a:'+j.offerId;
 const emptyLedger=day=>({day,success:0,loss:0,refunded:0,charged:0,keys:[]});
 function archived(r,day){return r?.ledger?.day===day?clone(r.ledger):emptyLedger(day);}
 function addToLedger(a,j){const {fees}=tally({jobs:[j]});for(const k of ['success','loss','refunded','charged'])a[k]+=fees[k];if(j.state==='failed'&&!j.tries.length&&j.skipReason==='本模式已关闭')return;const key=jobKey(j);if(!a.keys.includes(key))a.keys.push(key);const r=replacementEvidence(j);if(r){a.replacements=(a.replacements||[]).filter(x=>x.want!==r.want);a.replacements.push(r);if(a.replacements.length>20)a.replacements.shift();}}
 function dayState(r,day){
  const a=archived(r,day);let locked=0;
  for(const j of r?.jobs||[]){if((j.issueDay||r.plan.day)!==day)continue;addToLedger(a,j);locked+=tally({jobs:[j]}).fees.locked;}
  return {...a,locked,net:a.success+a.loss+locked};
 }
 function validRecord(r,scope){
  if(!r||r.v!==1||typeof r.active!=='boolean'||r.actor!=null&&!uid(r.actor)||!uid(r.id)||!nat(r.seq)||!Array.isArray(r.jobs))return false;
  if(r.ledger?.replacements!=null&&(!Array.isArray(r.ledger.replacements)||r.ledger.replacements.length>20||!r.ledger.replacements.every(validReplacement)||new Set(r.ledger.replacements.map(x=>x.want)).size!==r.ledger.replacements.length))return false;
  if(r.ledger&&(!uid(r.ledger.day)||!(Array.isArray(r.ledger.keys)&&r.ledger.keys.every(k=>typeof k==='string'&&k.length<=130)&&new Set(r.ledger.keys).size===r.ledger.keys.length)||r.ledger.keys.length>512||![r.ledger.success,r.ledger.loss,r.ledger.refunded,r.ledger.charged].every(nat)))return false;
  const plan=normalize(r.plan);if(!plan||plan.scope!==scope||!eq(plan,r.plan)||r.jobs.length!==plan.jobs.length)return false;
  const ids=new Set();
  for(let i=0;i<r.jobs.length;i++){
   const j=r.jobs[i],expected=plan.jobs[i];
   if(j.priorAttempts!=null&&(!nat(j.priorAttempts)||j.priorAttempts>19||j.priorAttempts+(j.attemptCap??plan.maxAttempts)>20)||j.boundedDay!=null&&typeof j.boundedDay!=='boolean'||j.recurring!=null&&typeof j.recurring!=='boolean'||j.issueDay!=null&&!uid(j.issueDay)||j.index!==i||Object.keys(expected).some(k=>j[k]!==expected[k])||!['queued','open','success','failed'].includes(j.state)||!Array.isArray(j.tries)||j.attemptCap!=null&&(!positive(j.attemptCap)||j.attemptCap>plan.maxAttempts)||j.tries.length>(j.attemptCap??plan.maxAttempts))return false;
   for(const t of j.tries){
    if(!uid(t.id)||ids.has(t.id)||!nat(t.at)||!uid(t.orderId))return false;ids.add(t.id);
    if(t.result&&(!terminal.has(t.result.outcome)||!nat(t.result.charged)||!nat(t.result.refunded)||t.result.refunded>t.result.charged||t.result.charged>j.fee))return false;
   }
   if(j.state==='open'&&(!j.tries.length||j.tries.at(-1).result))return false;
   if(j.state!=='open'&&j.tries.some(t=>!t.result))return false;
  }
  if(r.pending){
   const p=r.pending;
   if(!['prepared','sent'].includes(p.phase)||!['accept','post','withdraw'].includes(p.kind)||!nat(p.index)||!r.jobs[p.index]||!positive(p.action)||!nat(p.at)||
      !Array.isArray(p.beforeIds)||!p.beforeIds.every(uid)||!uid(p.id)||!nat(p.walletBefore))return false;
   if(p.kind==='withdraw'&&(!uid(p.orderId)||r.jobs[p.index].state!=='open'||r.jobs[p.index].tries.at(-1)?.orderId!==p.orderId))return false;
   if(p.kind!=='withdraw'&&r.jobs[p.index].state!=='queued')return false;
  }
  return true;
 }
 function create({readNative,read,arm,act,disarm,lock=()=>true,unlock=()=>{},now=Date.now,load,save,refresh=()=>{},status=()=>{},guard=()=>true,validate,validateBenefit,validateWithdraw,policy=()=>null,coordinate=null,manualOnly=false,actor=null}={}){
  const reader=readNative||read;
  let rec=null,phase='off',text='尚未启用自动交换',running=false,armed=false,blocked=null,pausedRequested=false,held=false,storageUncertain=false,notifiedRecord=undefined;
  const foreign=()=>!!(manualOnly&&rec?.actor&&rec.actor!==actor);
  function stopRemaining(record){
   if(!manualOnly)return {...record,active:false};
   const next=clone(record);next.active=false;next.plan.allowCancel=false;next.plan.speedMode=false;
   if(next.pending?.phase==='prepared')next.pending=null;
   for(const j of next.jobs){j.noRetry=true;if(j.state==='queued'&&next.pending?.index!==j.index){j.state='failed';j.skipReason='已停止剩余方案';}}
   return next;
  }
  async function source(settlementOnly=true){
   const recover=[];
   if(rec){for(const j of rec.jobs){for(const t of j.tries){if(t.result||!validWatch(t.proof))continue;recover.push({...rec.plan.jobs[j.index],scope:rec.plan.scope,orderId:t.orderId,started:t.at,...t.proof});}}
    const p=rec.pending,j=p&&rec.jobs[p.index];if(p?.phase==='sent'&&p.kind!=='withdraw'&&validWatch(p))recover.push({...rec.plan.jobs[j.index],scope:rec.plan.scope,orderId:j.kind==='accept'?j.offerId:null,started:p.at,...positive(p.startedMarket)?{startedMarket:p.startedMarket}:{},beforeOwned:p.beforeOwned,beforeTaken:p.beforeTaken,beforeTrades:p.beforeTrades,beforeIds:p.beforeIds,level:p.level,receive:p.receive,...(p.beforeDex?{beforeDex:p.beforeDex}:{})});
   }
   return reader(recover.length||settlementOnly?{...(recover.length?{recover}:{}),...(settlementOnly?{settlementOnly:true}:{})}:undefined);
  }
  function state(){return {phase,text,scope:rec?.plan.scope??null,day:rec?.plan.day??null,resumeAvailable:!!(rec&&phase!=='done'&&!rec.active&&!rec.pending&&!blocked&&now()<rec.plan.resetAt&&rec.jobs.some(j=>j.state==='open'||j.state==='queued')),...tally(rec),active:rec?.active===true&&!foreign(),foreignActive:rec?.active===true&&foreign(),speedMode:rec?.plan.speedMode===true,speedLimit:rec?.plan.maxLoss??0,maxCost:rec?.plan.maxCost??0,canSetSpeed:!!(rec&&!running&&!blocked&&!rec.pending&&now()<rec.plan.resetAt&&rec.jobs.some(j=>j.kind==='post'&&['open','queued'].includes(j.state))),appendAvailable:!!(rec&&!running&&!blocked&&!rec.pending&&rec.jobs.some(j=>j.state==='open')&&(!rec.jobs.some(j=>j.state==='queued')||now()>=rec.plan.resetAt)),blocked,jobs:clone(rec?.jobs??[]),pending:rec?.pending?clone(rec.pending):null};}
  const watchState=()=>({active:rec?.active===true&&!foreign(),foreignActive:rec?.active===true&&foreign(),working:running||coordinate?.busy===true,pending:!!rec?.pending,counts:{open:rec?.jobs.filter(j=>j.state==='open').length??0}});
  function notice(p,t){const changed=phase!==p||text!==t||notifiedRecord!==rec;phase=p;text=t;if(!changed)return;notifiedRecord=rec;try{status(state());}catch{/* display cannot affect execution */}}
  async function persist(next){
   // Persist exactly the JSON-safe canonical object; optional undefined fields
   // are omitted by storage, not treated as a changed record.
   const desired=clone(next);
   if(!validRecord(desired,desired.plan.scope))throw Error('作业记录无效');
   // A real write/read failure is not a reason to overwrite the journal again.
   // Freeze native issuance and recover the exact stored record on refresh.
   try{
    if(storageUncertain)throw Error('交换记录待重新读取');
    if(desired.jobs.some(j=>j.recurring)){const preceding=await load(desired.plan.scope);if(preceding!=null&&!eq(preceding,rec)||preceding==null&&rec?.plan.scope===desired.plan.scope)throw Error('交换记录已在另一页面更新，请重新加载');}
    await save(desired.plan.scope,desired);
    const found=await load(desired.plan.scope);
    if(!eq(found,desired))throw Error('持久交换记录核对失败');
   }catch(e){storageUncertain=true;throw e;}
   rec=desired;
  }
  const marketTime=s=>s&&Object.hasOwn(s,'marketNow')?s.marketNow:s?.now;
  function proof(s,plan){return !!s&&s.scope===plan.scope&&nat(s.now)&&nat(s.resetAt)&&uid(s.day)&&s.day===plan.day&&s.resetAt===plan.resetAt&&positive(marketTime(s))&&marketTime(s)<plan.resetAt;}
  function current(s){return proof(s,rec.plan)&&s.ready===true;}
  function permits(j,kind=j?.kind){if(!j?.recurring)return true;const cfg=policy(rec.plan.scope);return !!(cfg&&cfg[j.kind]===true&&(kind!=='withdraw'||cfg.speed===true));}
  function budgetOK(j,kind){if(!j?.recurring&&!j?.boundedDay)return true;const cfg=policy(rec.plan.scope),d=dayState(rec,rec.plan.day);return !!cfg&&d.net+j.fee<=(cfg.budget??Number.MAX_SAFE_INTEGER)&&(kind!=='withdraw'||d.loss+j.fee<=cfg.loss);}
  function release(lease=held){if(lease&&held===lease){held=false;unlock(lease);}}
  async function revoke(){if(!armed)return null;armed=false;try{return await disarm?.({scope:rec?.plan.scope});}catch{return null;}}
  async function protect(reason){
   blocked=reason;notice('blocked',reason);await revoke();release();
   if(rec?.active&&!storageUncertain)try{await persist({...rec,active:false});}catch{}
  }
  async function rearm(s){
   if(pausedRequested||!current(s))return false;
   const p=rec.plan,{fees}=tally(rec),r=await arm({spent:fees.success+fees.loss+fees.locked,loss:fees.loss,scope:p.scope,day:p.day,resetAt:p.resetAt,steps:p.jobs,maxCost:p.maxCost,maxLoss:p.maxLoss,maxAttempts:p.maxAttempts,allowCancel:p.allowCancel,speedMode:p.speedMode===true});
   if(pausedRequested){try{await disarm?.({scope:p.scope});}catch{}return false;}
   if(r?.called===true||r?.ok===true){if(r.scope!=null&&r.scope!==p.scope)return false;armed=true;return true;}
   notice('waiting',r?.reason||'等待原生交易授权');return false;
  }
  async function start(input){
   if(running||rec?.pending||blocked||storageUncertain)return false;
   running=true;
   try{
    const p=normalize(input),s=await source();if(!p||manualOnly&&(!uid(actor)||p.maxAttempts!==1||p.allowCancel||p.maxLoss!==0||p.maxCost!==p.jobs.reduce((n,j)=>n+j.fee,0))||!proof(s,p)){notice('waiting','交换计划或日期待确认');return false;}
    if(policy(p.scope)?.accept||policy(p.scope)?.post)return false;
    const prior=await load(p.scope);
    if(prior&&(!validRecord(prior,p.scope)||prior.pending||manualOnly&&prior.active&&prior.jobs.some(j=>j.state==='queued'))){blocked='本账号还有待核实交易';notice('blocked',blocked);return false;}
    // Preserve daily spend and exact attempted target/order keys even for manual
    // bounded batches. Manual UI remains opt-in; this never grants standing consent.
    const ledger=archived(prior,p.day);
    if(prior&&!prior.jobs.some(j=>j.state==='open'))for(const j of prior.jobs)if((j.issueDay||prior.plan.day)===p.day)addToLedger(ledger,j);
    if(!manualOnly&&prior?.jobs.some(j=>j.recurring&&['open','queued'].includes(j.state))){notice('waiting','自动模式正在跟进订单');return false;}
    const bounded=p=>makeJobs(p).map(j=>policy(p.scope)?{...j,boundedDay:true}:j);
    if(prior?.jobs.some(j=>j.state==='open')){
     const expired=!proof(s,prior.plan);
     const appendInstant=prior.plan.speedMode===true&&!p.allowCancel&&p.jobs.every(j=>j.kind==='accept')&&!expired;
     if((!expired&&(!manualOnly||prior.active)&&prior.jobs.some(j=>j.state==='queued'))||((!expired&&prior.plan.speedMode===true)||p.allowCancel)&&!appendInstant)return false;
     const combined=normalize({...p,...(appendInstant?{allowCancel:true,speedMode:true}:{}),maxCost:prior.plan.maxCost+p.maxCost,maxLoss:prior.plan.maxLoss+p.maxLoss,maxAttempts:Math.max(prior.plan.maxAttempts,p.maxAttempts),jobs:[...prior.plan.jobs,...p.jobs]});
     if(!combined){notice('waiting','新计划与已有订单重复，请重新选择');return false;}
     await revoke();
     const previous=prior.jobs.map(j=>({...j,issueDay:j.issueDay||prior.plan.day,attemptCap:j.attemptCap??prior.plan.maxAttempts,...((expired||!prior.active)&&j.state==='open'?{noRetry:true}:{}),...(expired&&j.state==='queued'?{state:'failed',skipReason:'昨日授权已过期'}:{})}));
     pausedRequested=false;
     await persist({...prior,...(manualOnly?{actor}:{}),plan:combined,jobs:[...previous,...bounded(p).map(j=>({...j,index:j.index+previous.length}))],active:true,pending:null});
    }else{
     pausedRequested=false;const id=String(now())+'-'+String((prior?.seq??0)+1);
     await persist({v:1,id,...(manualOnly?{actor}:{}),ledger,plan:p,jobs:bounded(p),seq:prior?.seq??0,active:true,pending:null});
    }
    blocked=null;if(await rearm(s))notice('running','开始交换');else notice('waiting',s.reason||'等待可操作时机');return !pausedRequested;
   }catch(e){await protect(e.message||'无法保存交换授权');return false;}finally{if(pausedRequested&&rec?.active)try{await persist(stopRemaining(rec));}catch{}running=false;}
  }
  // Standing permissions select ONE exact fresh recommendation per pass. All
  // click/receipt reconciliation is still handled by the ordinary journal.
  async function dispatch(input){
   if(manualOnly)return false;
   if(running||rec?.pending||blocked||storageUncertain)return false;
   running=true;
   try{
    const p=normalize(input),s=await source();if(!p||!proof(s,p)||!s.ready||!guard(false)||p.jobs.length!==1)return false;
    const j=p.jobs[0],cfg=policy(p.scope);if(!cfg||cfg[j.kind]!==true)return false;
    const prior=await load(p.scope);if(prior&&(!validRecord(prior,p.scope)||prior.pending||!eq(rec,prior)))return false;
    // Upgrade/manual batches retain precisely their originally bounded grant. Don't
    // combine them with a broader standing budget or silently wake a paused job.
    if(prior?.jobs.some(x=>!x.recurring&&(x.state==='open'||x.state==='queued'&&prior.plan.day===p.day)))return false;
    const ledger=archived(prior,p.day),live=[];
    for(const old of prior?.jobs||[]){
     const issued=old.issueDay||prior.plan.day,keep=old.state==='open'||old.state==='queued'&&issued===p.day&&prior.active;
     if(keep)live.push({...old,issueDay:issued,attemptCap:old.attemptCap??prior.plan.maxAttempts,...(issued!==p.day||!prior.active?{noRetry:true}:{}),paid:old.paid??prior.plan.speedMode===true});
     else if(issued===p.day)addToLedger(ledger,old);
    }
    const day=dayState(prior,p.day),dailyBudget=cfg.budget??Number.MAX_SAFE_INTEGER,replacementSource=j.kind==='post'&&day.replacements?.find(r=>replacementMatches(r,j)),carry=replacementSource?replacementSource.priorAttempts:0,
      attemptCap=replacementSource?Math.min(p.maxAttempts,replacementSource.remaining,Math.max(0,(cfg.attempts??p.maxAttempts)-carry)):p.maxAttempts;
    if(!nat(dailyBudget)||!nat(cfg.loss)||day.net+j.fee>dailyBudget||day.keys.includes(jobKey(j))&&!replacementSource||!positive(attemptCap)||ledger.keys.length>=500||live.length>=19||live.some(o=>o.uid===j.uid||o.want===j.want))return false;
    if(replacementSource)ledger.replacements=(ledger.replacements||[]).filter(r=>r.want!==j.want);
    const rows=[...live,{...makeJobs(p)[0],attemptCap,...(carry?{priorAttempts:carry}:{}),issueDay:p.day,recurring:true,paid:p.speedMode===true}].map((o,index)=>({...o,index}));
    const steps=rows.map(o=>{const {kind,uid,give,want,receive,tier,fee,walletKey,offerId,stockMode}=o;return {kind,uid,give,want,receive,tier,fee,walletKey,...(offerId?{offerId}:{}),...(stockMode?{stockMode}:{})};});
    const speed=rows.some(o=>o.kind==='post'&&!o.noRetry&&o.paid&&(o.recurring?cfg.speed===true:true));
    // Native limit counts only this compact batch; subtract archived expenditure
    // rather than granting the same daily limit again when appending jobs.
    const fees=tally({jobs:rows}).fees,previous=tally({jobs:rows.filter(o=>o.issueDay!==p.day)}).fees;
    const remaining=Math.max(0,dailyBudget-ledger.success-ledger.loss),prefix=previous.success+previous.loss+previous.locked;
    const bound=fees.success+fees.loss+fees.locked+rows.reduce((n,o)=>n+(o.state==='queued'?o.fee:0),0)+(speed?Math.max(0,cfg.loss-day.loss):0);
    const maxCost=Math.min(Number.MAX_SAFE_INTEGER,remaining+prefix,bound);
    const maxLoss=Math.max(fees.loss,speed?previous.loss+cfg.loss-ledger.loss:0);
    const plan=normalize({...p,jobs:steps,maxCost,maxLoss,allowCancel:speed&&maxLoss>0,speedMode:speed&&maxLoss>0,maxAttempts:Math.max(...rows.map(o=>o.attemptCap))});
    if(!plan)return false;
    await revoke();if(policy(p.scope)?.[j.kind]!==true)return false;
    pausedRequested=false;
    await persist({v:1,id:prior?.id||String(now())+'-auto',ledger,plan,jobs:rows,settingStamp:[!!speed,cfg.loss,cfg.budget??null,cfg.attempts??null],seq:prior?.seq??0,active:true,pending:null});
    return true;
   }catch(e){await protect(e.message||'自动交换记录核实失败');return false;}finally{running=false;}
  }
  async function restore(scope){
   if(running)return null;if(!uid(scope))return false;running=true;
   try{
    await revoke();release();rec=null;blocked=null;storageUncertain=false;pausedRequested=false;notice('off','尚未启用自动交换');
    const r=await load(scope);if(!r)return false;
    if(!validRecord(r,scope)){blocked='作业记录无法核实';notice('blocked',blocked);return false;}
    rec=r;blocked=null;armed=false;pausedRequested=!r.active;
    if(manualOnly&&!r.actor){
     // 旧托管/旧单次任务不再授予新提交；已发送和已挂订单仍保留供真实结算核对。
     const next=stopRemaining(r);
     if(!eq(next,r))await persist(next);
     pausedRequested=true;
    }
    if(foreign()){
     notice('paused','另一页面或上次会话的方案，仅核实结果；可明确停止剩余任务');return true;
    }
    // A prepared marker was persisted before the sent marker, and no native call
    // can occur until sent is confirmed. Only this phase may be cleared on reload.
    if(rec.pending?.phase==='prepared')await persist({...rec,pending:null});
    if(rec.pending?.phase==='sent'){
     const reason='上次交换已发起，等待原生订单或结果证据，绝不重放';
     // 刷新后原生点击上下文已失效。持续托管保留原授权，只能查证，不得推进旧弹窗。
     if(rec.active&&rec.jobs[rec.pending.index].recurring){
      blocked=reason;notice('blocked',reason);
     }else await protect(reason);
     return true;
    }
    notice(rec.active?'waiting':'paused',rec.active?'已恢复今日已确认作业':'托管已暂停');return true;
   }catch(e){storageUncertain=true;blocked=e.message||'读取作业失败';notice('blocked',blocked);return false;}finally{running=false;}
  }
  function matchingReceipt(s,j,id,at){
   const found=receipts(s).filter(r=>matches(r,j)&&orderId(r)===id&&terminal.has(r.outcome)&&nat(r.charged)&&nat(r.refunded)&&r.charged<=j.fee&&r.refunded<=r.charged&&(!nat(r.at)||r.at>=at));
   if(found.length!==1)return null;const r=found[0];
   if(offers(s).some(o=>orderId(o)===id)||r.outcome==='success'&&owned(s,j)||r.outcome!=='success'&&!owned(s,j)&&r.nativeSettlement!==true)return null;
   return {outcome:r.outcome,charged:r.charged,refunded:r.refunded,retryable:r.retryable===true&&owned(s,j)};
  }
  function recordResult(j,t,r,s){
   t.result=r;
   j.state=r.outcome==='success'?'success':r.retryable&&!j.noRetry&&permits(j)&&j.kind==='post'&&j.tries.length<(j.attemptCap??rec.plan.maxAttempts)&&proof(s,rec.plan)?'queued':'failed';
  }
  async function reconcile(s){
   if(!rec||s?.scope!==rec.plan.scope)return false;
   const next=clone(rec);let changed=false;
   // Recover only exact action-specific evidence, including an actual new order ID.
   if(next.pending?.phase==='sent'){
    const p=next.pending,j=next.jobs[p.index];
    if(p.kind==='post'){
     const rows=offers(s).filter(o=>matches(o,j)&&!p.beforeIds.includes(orderId(o)));
     if(rows.length===1&&!owned(s,j)){
      j.tries.push({id:p.id,at:p.at,orderId:orderId(rows[0]),proof:validWatch(p)?{...positive(p.startedMarket)?{startedMarket:p.startedMarket}:{},beforeOwned:p.beforeOwned,beforeTaken:p.beforeTaken,beforeTrades:p.beforeTrades,beforeIds:p.beforeIds,level:p.level,receive:p.receive,...(p.beforeDex?{beforeDex:p.beforeDex}:{})}:null,result:null});j.state='open';next.pending=null;changed=true;
     }else{
      const found=receipts(s).filter(r=>matches(r,j)&&!p.beforeIds.includes(orderId(r))&&nat(r.at)&&r.at>=p.at);
      if(found.length===1){const result=matchingReceipt(s,j,orderId(found[0]),p.at);if(result){const t={id:p.id,at:p.at,orderId:orderId(found[0]),result:null};j.tries.push(t);recordResult(j,t,result,s);next.pending=null;changed=true;}}
     }
    }else if(p.kind==='accept'){
     const result=matchingReceipt(s,j,j.offerId,p.at);
     if(result){const t={id:p.id,at:p.at,orderId:j.offerId,result:null};j.tries.push(t);recordResult(j,t,result,s);next.pending=null;changed=true;}
    }else{
     const t=j.tries.at(-1),result=matchingReceipt(s,j,p.orderId,t.at);
     if(result){recordResult(j,t,{...result,retryable:result.retryable||result.outcome==='withdrawn'&&rec.plan.speedMode===true&&owned(s,j)},s);next.pending=null;changed=true;}
    }
   }
   // A paused/reloaded NPC task may have stopped before the native submit. Only
   // the exact original UID, unchanged trade counter and wallet, no new order/taken
   // identity, and an idle native screen prove no net transaction. No automatic replay.
   if(next.pending?.phase==='sent'&&!rec.active){
    const p=next.pending,j=next.jobs[p.index];
    if(p.kind!=='withdraw'&&validWatch(p)&&s.ready===true&&s.phase==='idle'&&Array.isArray(s.taken)&&Array.isArray(s.offers)&&Array.isArray(s.logs)&&nat(s.now)&&s.now-p.at>=5000&&owned(s,j)&&s.trades===p.beforeTrades&&s.wallets?.[j.walletKey]===p.walletBefore&&
      !offers(s).some(o=>(o.uid??o.giveUid)===j.uid)&&!(s.taken||[]).includes(j.offerId)&&(!Array.isArray(s.logs)||!s.logs.some(l=>l.uid===j.uid&&l.at>=p.at&&!p.beforeIds.includes(l.id??l.orderId)))){
     next.pending=null;changed=true;
    }
   }
   for(const j of next.jobs){
    if(j.state!=='open')continue;const t=j.tries.at(-1),result=matchingReceipt(s,j,t.orderId,t.at);
    if(result){recordResult(j,t,result,s);changed=true;}
    else if(validWatch(t.proof)&&s.dexCaught&&offers(s).some(o=>orderId(o)===t.orderId&&matches(o,j))&&Array.isArray(s.logs)&&!s.logs.some(l=>l.id===t.orderId&&l.uid===j.uid&&l.at>=t.at)){
     const beforeDex=capture(s,j).beforeDex;if(beforeDex&&!eq(t.proof.beforeDex,beforeDex)){t.proof.beforeDex=beforeDex;changed=true;}
    }
   }
   if(changed){
    await persist(next);
    if(!rec.pending){
     release();
     if(blocked){
      blocked=null;
      if(rec.active&&!pausedRequested)notice('waiting','上次交易已核实，重新检查托管条件');
      else notice('paused','上次交易已核实，可继续交换');
     }
    }
    try{refresh();}catch{}
   }
   return changed;
  }
  function sameUnsubmitted(r,p=rec?.pending){const j=p&&rec.jobs[p.index];return !!(p&&r&&r.scope===rec.plan.scope&&r.uid===j.uid&&r.kind===p.kind&&(p.kind!=='withdraw'||r.offerId===p.orderId)&&(!r.token||r.token===p.id));}
  async function finishUnsubmitted(reason,skip=false,replacement=null){const next=clone(rec),p=next.pending;if(!p)return;next.pending=null;const job=next.jobs[p.index];if(job.recurring&&!skip){job.unsubmittedCount=(job.unsubmittedReason===reason?(job.unsubmittedCount||0):0)+1;job.unsubmittedReason=String(reason||'尚未提交').slice(0,150);job.notBefore=now()+5000;if(job.unsubmittedCount>=3)skip=true;}
   if(skip&&p.kind!=='withdraw'){next.jobs[p.index].state='failed';next.jobs[p.index].skipReason=reason||'未提交';if(job.recurring&&job.kind==='post'&&replacement&&job.uid!==replacement.uid&&job.want===replacement.want&&job.tries.at(-1)?.result?.outcome==='restored'&&job.tries.at(-1).result.refunded===job.fee&&job.tries.at(-1).result.retryable===true&&job.tries.length<job.attemptCap)job.replacement={uid:replacement.uid,give:replacement.give,want:replacement.want,receive:replacement.receive,fee:replacement.fee,tier:replacement.tier,walletKey:replacement.walletKey};}else if(skip&&p.kind==='withdraw'){next.jobs[p.index].speedSkipOrder=p.orderId;next.jobs[p.index].speedSkipReason=String(reason||'省时条件未核实').slice(0,180);}await persist(next);blocked=null;notice('running',reason||'本次未提交，继续交换');}
  function candidate(s){
   if(!s)return null;
   const p=rec.plan,{fees}=tally(rec),net=fees.success+fees.loss+fees.locked;
   for(const j of rec.jobs){
    if(j.state!=='queued'||j.notBefore>now()||!permits(j)||!standingAttemptAllows(j,j.kind)||!budgetOK(j,j.kind)||!owned(s,j)||j.tries.length>=(j.attemptCap??p.maxAttempts)||!nat(s.wallets?.[j.walletKey])||s.wallets[j.walletKey]<j.fee||
       net+j.fee>p.maxCost||fees.loss>p.maxLoss||
       !s.quotas?.some(q=>q.tier===j.tier&&q.available>0)||j.kind==='post'&&!(s.slots>0))continue;
    return {j,kind:j.kind};
   }
   if(p.allowCancel&&p.speedMode===true&&s.withdrawSupported===true&&positive(marketTime(s))&&marketTime(s)+5*60000<p.resetAt){
    for(const j of rec.jobs){const t=j.state==='open'&&j.kind==='post'&&!j.noRetry&&j.tries.length<(j.attemptCap??p.maxAttempts)&&j.tries.at(-1),o=t&&offers(s).find(o=>orderId(o)===t.orderId&&matches(o,j));
     const q=s.quotas?.find(q=>q.tier===j.tier);
     if(!(j.notBefore>now())&&permits(j,'withdraw')&&standingAttemptAllows(j,'withdraw')&&budgetOK(j,'withdraw')&&j.paid!==false&&[0,1].includes(j.tier)&&o?.speedReturn===true&&o.tier===j.tier&&o.shiny===true&&o.world===true&&o.day===p.day&&o.expires-marketTime(s)>=30*60000&&j.speedSkipOrder!==t.orderId&&
       q&&nat(q.reserved)&&q.reserved>0&&q.cap-q.used-q.reserved+1>0&&nat(s.wallets?.[j.walletKey])&&s.wallets[j.walletKey]>=j.fee&&net+j.fee<=p.maxCost&&fees.loss+j.fee<=p.maxLoss)return {j,kind:'withdraw',orderId:t.orderId};
    }
   }
   return null;
  }
  function reviewContext(j){const cfg=policy(rec.plan.scope),day=dayState(rec,rec.plan.day);return {keys:day.keys,jobs:rec.jobs.filter(x=>x.uid!==j.uid&&['open','queued'].includes(x.state)),remaining:Math.max(0,(cfg?.budget??Number.MAX_SAFE_INTEGER)-day.net)};}
  async function execute(s,c){
   const {j,kind}=c,p=rec.plan;
   const action=Math.max(rec.seq+1,Math.floor(now()));if(!positive(action))return;
   const pending={phase:'prepared',id:rec.id+':'+action,index:j.index,kind,action,at:s.now,...capture(s,j),beforeIds:knownIds(s,rec.jobs),walletBefore:s.wallets[j.walletKey],...(c.orderId?{orderId:c.orderId}:{})};
   const locked=!pausedRequested&&lock(p.scope);if(!locked)return;
   held=locked;try{
    await persist({...rec,seq:action,pending});
    const fresh=await source(kind!=='accept'),again=candidate(fresh);
    if(pausedRequested||!current(fresh)||!guard(true,held)||!again||again.j.index!==j.index||again.kind!==kind||again.orderId!==c.orderId){
     await persist({...rec,pending:null});notice('waiting','交换条件更新，等待重新核对');return;
    }
    if(kind!=='withdraw'&&typeof validate==='function'){
     let checked;try{checked=await validate(j,fresh,reviewContext(j));}catch{checked=false;}
     if(checked!==true&&checked?.ok!==true){await finishUnsubmitted(checked?.reason||'目标或库存变化，跳过本笔',!checked?.wait,checked?.replacement);return;}
    }
    if(kind==='withdraw'&&j.recurring&&typeof validateWithdraw==='function'){
     let checked;try{checked=await validateWithdraw(j,fresh,c.orderId,reviewContext(j));}catch{checked=false;}
     if(checked!==true&&checked?.ok!==true){await finishUnsubmitted(checked?.reason||'重挂收益待核实，等待免费结算',true);return;}
    }
    await persist({...rec,pending:{...pending,phase:'sent',at:fresh.now,...capture(fresh,j),beforeIds:knownIds(fresh,rec.jobs),walletBefore:fresh.wallets[j.walletKey]}});
    const final=await source(),last=candidate(final);
    if(pausedRequested||!current(final)||!guard(true,held)||!last||last.j.index!==j.index||last.kind!==kind||last.orderId!==c.orderId){await persist({...rec,pending:null});return;}
    let reply;
    try{reply=await act({scope:p.scope,action,kind,token:pending.id,...(j.recurring||manualOnly?{strictBonus:true}:{}),uid:j.uid,give:j.give,want:j.want,fee:j.fee,walletKey:j.walletKey,receive:j.receive,tier:j.tier,stockMode:j.stockMode||'duplicate',offerId:kind==='withdraw'?c.orderId:j.offerId});}catch{}
    if(reply?.called===false){await finishUnsubmitted(reply.reason||'尚未提交，等待条件恢复',reply.skip===true);return;}
    if(reply?.called!==true){await protect('原生交换结果未知，本次不重放');return;}
    const after=await source();await reconcile(after);
    if(rec.pending)notice('waiting','已发起交易，等待订单与原生结果核实');
    else notice('running','已核对本次原生交易');
   }finally{release(locked);}
  }
  // Standing settings are durable, account-scoped authorization. Only active
  // jobs from that same standing mode/day can use it. Never resurrect a settled
  // or paused job, and never increase a manual order's per-UID grant.
  function revisedAttempts(j,s,p,cfg){
   const prior=j.attemptCap??p.maxAttempts,requested=cfg?.attempts,desired=positive(requested)&&requested<=20?Math.max(1,requested-(j.priorAttempts??0)):null;
   if(!j.recurring||j.kind!=='post'||!cfg?.post||j.noRetry||(j.issueDay||p.day)!==p.day||
      !['open','queued'].includes(j.state)||!positive(desired)||desired>20)return prior;
   // A lower cap means no more new attempts, not erasing actual paid attempts.
   if(desired<=prior)return Math.max(j.tries.length,desired);
   if(![0,1].includes(j.tier))return prior;
   if(j.state==='queued'){
    const last=j.tries.at(-1);
    return owned(s,j)&&(!last||last.result?.retryable===true&&['restored','withdrawn'].includes(last.result.outcome))?desired:prior;
   }
   const t=j.tries.at(-1),o=t&&!t.result&&offers(s).find(o=>orderId(o)===t.orderId&&matches(o,j));
   // Widen only the same exact still-open order when the native failure forecast
   // authorizes reconsideration; all payment/collection rechecks remain native.
   return s.withdrawSupported===true&&o&&(o.no===true||o.speedReturn===true&&o.expires-marketTime(s)>=30*60000)&&!o.ready&&o.no!==false&&o.world===true&&o.shiny===true&&o.day===p.day&&o.tier===j.tier&&j.speedSkipOrder!==t.orderId?desired:prior;
  }
  const standingAttemptAllows=(j,kind)=>{const cfg=j?.recurring&&policy(rec.plan.scope),n=cfg?.attempts;return !['post','withdraw'].includes(kind)||n==null||positive(n)&&n<=20&&j.tries.length+(j.priorAttempts??0)<n;};
  async function syncStandingSpeed(s){
   const p=rec.plan,cfg=policy(p.scope);if(!cfg||!proof(s,p)||!rec.jobs.some(j=>j.recurring&&j.kind==='post'&&!j.noRetry&&['open','queued'].includes(j.state)))return;
   let rows=rec.jobs.map(j=>j.recurring&&j.kind==='post'?{...j,attemptCap:revisedAttempts(j,s,p,cfg)}:j);
   const want=cfg.post&&cfg.speed&&s.withdrawSupported===true&&rows.some(j=>j.recurring&&j.kind==='post'&&['open','queued'].includes(j.state)&&(j.issueDay||p.day)===p.day&&(j.attemptCap??p.maxAttempts)>1&&!j.noRetry);
   rows=rows.map(j=>j.recurring&&j.kind==='post'&&['open','queued'].includes(j.state)&&(j.issueDay||p.day)===p.day&&!j.noRetry?{...j,paid:!!want}:j);
   const stamp=[!!want,cfg.loss,cfg.budget??null,cfg.attempts??null];
   if(eq(stamp,rec.settingStamp)&&eq(rows,rec.jobs))return;
   const fees=tally(rec).fees,prev=tally({jobs:rec.jobs.filter(j=>j.issueDay&&j.issueDay!==p.day)}).fees,base=archived(rec,p.day),d=dayState(rec,p.day);
   const spent=fees.success+fees.loss+fees.locked,oldDay=prev.success+prev.loss+prev.locked;
   const remaining=Math.max(0,(cfg.budget??Number.MAX_SAFE_INTEGER)-base.success-base.loss);
   const bound=spent+rows.reduce((n,j)=>n+(j.state==='queued'?j.fee:0),0)+(want?Math.max(0,cfg.loss-d.loss):0);
   // The per-action daily guard is still authoritative when already-accounted
   // steps exceed a newly lowered budget. Never reset the historical ledger.
   const maxCost=Math.max(spent,p.jobs.reduce((n,j)=>n+j.fee,0),Math.min(Number.MAX_SAFE_INTEGER,remaining+oldDay,bound));
   const maxLoss=Math.max(fees.loss,want?prev.loss+cfg.loss-base.loss:0);
   const maxAttempts=Math.max(p.maxAttempts,...rows.map(j=>j.attemptCap??p.maxAttempts));
   const plan=normalize({...p,maxCost,maxLoss,maxAttempts,speedMode:!!want&&maxLoss>0,allowCancel:!!want&&maxLoss>0});
   if(!plan)return;await revoke();await persist({...rec,settingStamp:stamp,plan,jobs:rows});
  }
  function openWaitReason(s){
   const cfg=policy(rec.plan.scope),p=rec.plan,d=dayState(rec,p.day);
   if(!cfg?.post||!cfg.speed)return '等待挂单结果，暂时没有其他可执行交换';
   const reasons=new Set();
   for(const j of rec.jobs.filter(j=>j.state==='open'&&j.kind==='post'&&j.recurring)){
    const t=j.tries.at(-1),o=t&&offers(s).find(o=>orderId(o)===t.orderId&&matches(o,j));
    if(!o||o.world!==true||o.shiny!==true||o.day!==p.day){reasons.add('订单身份或状态待核实');continue;}
    if(![0,1].includes(j.tier)){reasons.add('稀有挂单等待自然结算');continue;}
    if(j.noRetry||j.speedSkipOrder===t.orderId){reasons.add(j.speedSkipOrder===t.orderId&&j.speedSkipReason||'此单不再主动重试');continue;}
    if(o.expires-marketTime(s)<30*60000){reasons.add('临近到期，等待免费结算');continue;}
    if(o.speedReturn!==true){reasons.add('预计成交或省时条件未核实');continue;}
    if(j.tries.length>=(j.attemptCap??p.maxAttempts)){reasons.add('已达该单尝试上限');continue;}
    if(d.loss+j.fee>cfg.loss){reasons.add('额外损失额度不足');continue;}
    if(d.net+j.fee>(cfg.budget??Number.MAX_SAFE_INTEGER)){reasons.add('每日总费用额度不足');continue;}
    if(!(s.wallets?.[j.walletKey]>=j.fee)){reasons.add('地区余额不足');continue;}
    reasons.add('原生额度或安全条件待核实');
   }
   return reasons.size?'等待挂单结算 · '+[...reasons].join('；'):'等待挂单结果，暂时没有其他可执行交换';
  }
  async function pulse(){
   if(running||!rec||storageUncertain)return;running=true;
   try{
    // Reconciliation and pending UI progression only use journal evidence.
    const s=await source();
    if(!s?.scope){notice('waiting','等待实时交换账号恢复');return;}
    if(s.scope!==rec.plan.scope){await revoke();release();rec=null;blocked=null;storageUncertain=false;pausedRequested=false;notice('off','已切换账号，等待本账号授权记录');return;}
    const recovering=!!(blocked&&rec.active&&rec.pending?.phase==='sent');
    await reconcile(s);
    // 新版本不同页面实例只读核实实际订单，不推进别人的旧弹窗或队列。
    if(foreign())return;
    // 核验轮不发起新操作。下一轮重新检查账号、日期、开关、预算与原生权限。
    if(recovering){
     if(rec.pending){
      const p=rec.pending;
      if(!permits(rec.jobs[p.index],p.kind)||!proof(s,rec.plan)&&s.day&&s.day!==rec.plan.day){
       await protect('原授权已失效，等待上次交易结果');return;
      }
      if(s.unsubmitted?.token===p.id&&sameUnsubmitted(s.unsubmitted,p)){
       await finishUnsubmitted(s.unsubmitted.reason||'原生确认未提交',s.unsubmitted.skip===true);return;
      }
      if(now()-p.at>45000)await protect('本笔结果未确认，请查看游戏订单');
     }
     return;
    }
    if(rec.pending?.phase==='sent'){
     const p=rec.pending;
     if(s.unsubmitted?.token===p.id&&sameUnsubmitted(s.unsubmitted,p)){await finishUnsubmitted(permits(rec.jobs[p.index],p.kind)?s.unsubmitted.reason:'本模式已关闭',s.unsubmitted.skip===true||!permits(rec.jobs[p.index],p.kind));return;}
     if(!permits(rec.jobs[p.index],p.kind)||!standingAttemptAllows(rec.jobs[p.index],p.kind)){
      const enabled=permits(rec.jobs[p.index],p.kind),reply=await revoke();if(reply?.notSubmitted===true&&sameUnsubmitted(reply,p))await finishUnsubmitted(enabled?'尝试上限已调整，本笔未提交':'本模式已关闭',!enabled);
      else if(rec.active)await protect('托管设置已关闭或尝试上限已调整，等待原生交易结果，不重复执行');
      return;
     }
     // Advance only one native click per actively guarded pulse. Never hold the
     // shared game-operation lock while waiting on a server or confirmation UI.
     if(rec.active&&!pausedRequested&&proof(s,rec.plan)&&['listing','postListing','target','individual','confirm','withdrawListing','withdrawConfirm'].includes(s.phase)&&guard(false)&&(held=lock(rec.plan.scope))){
      const lease=held;
      try{
       const fresh=await source();
       if(!pausedRequested&&permits(rec.jobs[p.index],p.kind)&&standingAttemptAllows(rec.jobs[p.index],p.kind)&&budgetOK(rec.jobs[p.index],p.kind)&&proof(fresh,rec.plan)&&guard(true,held)&&['listing','postListing','target','individual','confirm','withdrawListing','withdrawConfirm'].includes(fresh.phase)){
        const j=rec.jobs[p.index];
        if((j.recurring||manualOnly)&&typeof validateBenefit==='function'&&['confirm','individual','withdrawConfirm'].includes(fresh.phase)){
         let checked;try{checked=await validateBenefit(j,fresh,p.kind==='withdraw'?p.orderId:null);}catch{checked=false;}
         if(checked!==true&&checked?.ok!==true){
          const reply=await revoke();if(reply?.notSubmitted===true&&sameUnsubmitted(reply,p)){await finishUnsubmitted(checked?.reason||'属性收益待核实，已停止未提交订单',true);return;}
          await protect('属性收益变化且原生提交状态未核实，不重复交易');return;
         }
        }
        const reply=await act({scope:rec.plan.scope,action:p.action,kind:'advance'});
        // Persist the native order/receipt as soon as its confirmation resolves;
        // do not leave a full scheduler interval for a refresh to erase the binding.
        if(reply?.phase==='submitted'){await reconcile(await source());if(!rec.pending){notice('running','已核对本次原生交易');return;}}
        if(reply?.called===false&&reply.notSubmitted===true){await finishUnsubmitted(reply.reason||'原生未提交，继续核对',reply.skip===true);return;}
       }
      }finally{release(lease);}
     }
     if(['listing','postListing','target','individual','confirm','withdrawListing','withdrawConfirm'].includes(s.phase)&&(!rec.active||pausedRequested||!proof(s,rec.plan)||!guard(false)||!s.ready)){notice('waiting',s.reason||'等待当前操作完成，本笔尚未提交');return;}
     if(now()-p.at>45000){const reply=await revoke();if(reply?.notSubmitted===true&&sameUnsubmitted(reply,p)){await finishUnsubmitted('本笔未提交，继续其他方案',true);return;}await protect('本笔结果未确认，请查看游戏订单');}
     else notice('waiting','等待原生交易结果，不重复执行');return;
    }
    if(!rec.active||pausedRequested)return;
    if(rec.jobs.some(j=>j.recurring&&!permits(j)&&(j.state==='queued'||j.state==='open'&&!j.noRetry))){
     const next=clone(rec);for(const j of next.jobs)if(j.recurring&&!permits(j)){if(j.state==='queued'){j.state='failed';j.skipReason='本模式已关闭';}if(j.state==='open')j.noRetry=true;}
     await revoke();await persist(next);
    }
    if(!proof(s,rec.plan)){if(positive(marketTime(s))&&(marketTime(s)>=rec.plan.resetAt||s.day&&s.day!==rec.plan.day)){await persist({...rec,active:false});await revoke();notice('done','今日交换结束');}else notice('waiting','等待游戏交换数据恢复');return;}
    if(rec.jobs.every(j=>['success','failed'].includes(j.state))){await persist({...rec,active:false});await revoke();notice('done','今日已确认交换作业结束');return;}
    if(!current(s)||!guard(false)){notice('waiting',s.reason||'等待当前游戏操作完成');return;}
    await syncStandingSpeed(s);
    if(!armed&&!await rearm(s))return;
    const c=candidate(s);if(!c){if(rec.jobs.some(j=>j.state==='open')){notice('waiting',openWaitReason(s));return;}if(rec.jobs.some(j=>j.recurring&&j.state==='queued'&&permits(j)&&owned(s,j)&&j.tries.length<(j.attemptCap??rec.plan.maxAttempts))){notice('waiting','等待额度、费用或空挂单位');return;}const next=clone(rec);for(const j of next.jobs)if(j.state==='queued'){j.state='failed';j.skipReason='额度、费用或精灵条件不足';}await persist({...next,active:false});await revoke();notice('done','本批剩余方案未满足额度、预算或可用个体条件，未执行；可重新生成计划');return;}
    if(c.kind==='accept'&&(await source(false))?.boardReady===false){const lease=lock(rec.plan.scope);if(lease){held=lease;try{await act({scope:rec.plan.scope,kind:'open'});}finally{release(lease);}}notice('waiting','正在打开闪光市场');return;}
    await execute(s,c);
   }catch(e){await protect(e.message||'交换作业核实失败');}finally{if(pausedRequested&&rec?.active)try{await persist(stopRemaining(rec));}catch{}running=false;}
  }
  // Explicit switch consent extends only the current managed posting batch.
  // Toggling off never resets accrued losses; toggling on again never adds a
  // second loss allowance. A typed total budget remains the hard cap.
  async function setSpeedMode(enabled,totalBudget=null,limit=150000){
   if(manualOnly)return false;
   if(running||!rec||rec.pending||blocked||storageUncertain||typeof enabled!=='boolean'||!rec.jobs.some(j=>j.kind==='post'&&['queued','open'].includes(j.state)))return false;
   running=true;try{
    const s=await source(true);if(!proof(s,rec.plan)||enabled&&s.withdrawSupported!==true)return false;
    const p=rec.plan,{fees}=tally(rec),base=p.jobs.reduce((n,j)=>n+j.fee,0),net=fees.success+fees.loss+fees.locked;
    if(enabled&&(!positive(limit)||fees.loss>limit||p.maxAttempts<2||totalBudget!=null&&(!nat(totalBudget)||totalBudget<Math.max(net,base))))return false;
    const maxCost=enabled?(totalBudget??Math.max(p.maxCost,base+limit)):p.maxCost;
    if(!nat(maxCost)||maxCost<net)return false;
    const plan=normalize({...p,maxCost,maxLoss:enabled?limit:Math.max(fees.loss,p.maxLoss),allowCancel:enabled,speedMode:enabled});
    if(!plan)return false;await revoke();await persist({...rec,plan,jobs:rec.jobs.map(j=>j.kind==='post'&&j.paid!=null?{...j,paid:enabled}:j)});
    notice(rec.active?'running':'paused',enabled?'省时挂单已启用，额外损失最多 '+limit.toLocaleString('zh-CN')+' ₽':'已关闭付费撤单，等待免费退回');return true;
   }catch(e){await protect(e.message||'省时挂单设置核实失败');return false;}finally{running=false;}
  }
  async function resume(){
   if(manualOnly)return false;
   if(running||!rec||rec.pending||blocked||storageUncertain||phase==='done')return false;running=true;try{const s=await source();if(!proof(s,rec.plan)||!rec.jobs.some(j=>j.state==='open'||j.state==='queued'))return false;pausedRequested=false;await persist({...rec,active:true});notice('running','继续交换');return true;}catch(e){await protect(e.message||'无法恢复交换');return false;}finally{running=false;}
  }
  async function pause(){
   pausedRequested=true;const reply=await revoke();if(!running)release();if(rec&&!running)try{const p=rec.pending,j=p&&rec.jobs[p.index],uncalled=reply?.notSubmitted===true&&reply.scope===rec.plan.scope&&reply.uid===j?.uid&&reply.kind===p?.kind&&(p.kind!=='withdraw'||reply.offerId===p.orderId);await persist({...rec,active:false,pending:uncalled?null:p});}catch{blocked='暂停记录待核实';}
   notice('paused','停止新交易，已发起订单继续由游戏原生结算');
  }
  if(!coordinate)return {start,dispatch,daily:day=>dayState(rec,day),restore,pulse,pause,resume,setSpeedMode,state,watchState};
  async function coordinated(scope,fn,fallback){
   if(!uid(scope))return fallback;
   const result=await coordinate.run(scope,fn);
   if(!result.acquired){notice('waiting',result.reason||'等待同账号操作结束');return fallback;}
   return result.value;
  }
  async function coordinatedPulse(){
   const scope=rec?.plan.scope;if(!scope)return;
   return coordinated(scope,async()=>{
    // 不使用另一标签或后台重启之前的旧记录来批准任何原生操作。
    let latest;try{latest=await load(scope);}catch{notice('blocked','持久记录待核实');return;}
    if(storageUncertain||!eq(latest,rec)){await restore(scope);return;}
    return pulse();
   });
  }
  async function coordinatedPause(){
   pausedRequested=true;
   if(running)return pause();
   if(coordinate.busy)await coordinate.cancel();
   const scope=rec?.plan.scope;
   return coordinated(scope,async()=>{
    const latest=await load(scope);
    if(!eq(latest,rec))await restore(scope);
    // 明确停止本账号剩余计划，不撤单、不重试，已发送操作继续核对。
    if(manualOnly&&rec){const next=stopRemaining(rec);
     await revoke();await persist(next);pausedRequested=true;notice('paused','已停止剩余交换，现有挂单继续结算');return true;}
    return pause();
   },false);
  }
  return {start:input=>coordinated(input?.scope,()=>start(input),false),dispatch:input=>coordinated(input?.scope,()=>dispatch(input),false),
    daily:day=>dayState(rec,day),restore:scope=>coordinated(scope,()=>restore(scope),null),pulse:coordinatedPulse,pause:coordinatedPause,
    resume:()=>coordinated(rec?.plan.scope,resume,false),setSpeedMode:(...args)=>coordinated(rec?.plan.scope,()=>setSpeedMode(...args),false),state,watchState};
 }
 const api={normalize,create,tally,validRecord};root.PCG_TRADE_SESSION=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
