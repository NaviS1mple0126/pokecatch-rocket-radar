// 培育屋催蛋纯策略：加速果与靛莓果分别授权；只读当前状态，不预测蛋的结果。
(function(root){
  'use strict';
  const T=root.PCG_NURSERY_TARGETS||(typeof require==='function'?require('./nursery-targets.js'):null);
  const UNIT=300000,GOAL=14400000,MAX_ELAPSED=30000;
  const durations=Object.freeze({'berry-oran':UNIT,'berry-pecha':3*UNIT,'berry-sitrus':6*UNIT});
  const BELUE='belue-berry', keys=Object.keys(durations),largest=[...keys].reverse();
  const int=x=>Number.isSafeInteger(x)&&x>=0;
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const ids=(a,max=4)=>Array.isArray(a)&&a.length<=max&&a.every(uid)&&new Set(a).size===a.length;
  const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(x=>b.includes(x));
  const close=(a,b)=>Math.abs(a-b)<=1e-6;
  const wait=reason=>({kind:'wait',reason}),stop=reason=>({kind:'stop',reason});
  const reserveOk=x=>int(x)&&x<=999999999;
  const active=f=>f?.enabled===true||reserveOk(f?.shinyReserve);
  const validEvent=e=>!!e&&int(e.index)&&int(e.id)&&e.id>0&&uid(e.parent)&&typeof e.twin==='boolean'&&int(e.shiny)&&e.shiny<=(e.twin?2:1);
  const validBelue=b=>!!b&&int(b.stock)&&int(b.waiting)&&b.waiting<=4;
  const reserveFor=(cfg,key)=>key===BELUE?cfg?.shinyReserve:cfg?.enabled===true?cfg.fruits?.[key]:undefined;
  function normalizeSupportAuto(value){
    if(!value||typeof value.enabled!=='boolean'||!Array.isArray(value.locked)||value.locked.length>8||!value.locked.every(uid)||new Set(value.locked).size!==value.locked.length)return null;
    const t=value.temporary;
    if(t!==undefined&&(!t||typeof t.enabled!=='boolean'||!(uid(t.home)||t.auto===true&&t.home===null&&ids(t.baselineSupports,2)&&t.homeIndex===t.baselineSupports.length&&!t.baselineSupports.includes(t.borrow))||!uid(t.borrow)||t.home===t.borrow||t.auto===true&&(!int(t.k)||!int(t.homeIndex)||t.homeIndex>1||!['planned','borrowed'].includes(t.phase))))return null;
    return {enabled:value.enabled,locked:value.locked.slice(),...(value.eggAware===true?{eggAware:true}:{}),...(value.autoPair===true?{autoPair:true}:{}),...(int(value.autoLastK)?{autoLastK:value.autoLastK}:{}),...(t?{temporary:{enabled:t.enabled,home:t.home,borrow:t.borrow,...(t.auto===true?{auto:true,k:t.k,homeIndex:t.homeIndex,phase:t.phase,...(t.home===null?{baselineSupports:t.baselineSupports.slice()}: {})}:{})}}:{})};
  }
  // 护士仅对玩家指定的自有 UID 授权。撤销只关闭新借入，保留已借归还证明。
  function normalizeNurse(n){
    if(!n||typeof n.enabled!=='boolean'||!uid(n.uid)||typeof n.shiny!=='boolean')return null;
    const l=n.loan;
    if(l!==undefined&&(!l||!(l.home===null||uid(l.home))||l.home===n.uid||!ids(l.guests,4)||!ids(l.layers,4)||!l.layers.length||!l.layers.every(u=>l.guests.includes(u))||!int(l.index)||l.index>3||l.home===null&&l.index!==l.guests.length||l.home!==null&&l.guests[l.index]!==l.home||l.guests.includes(n.uid)||!int(l.k)||!['planned','borrowed'].includes(l.phase)))return null;
    return {enabled:n.enabled,uid:n.uid,shiny:n.shiny,...(l?{loan:{home:l.home,index:l.index,guests:[...l.guests],layers:[...l.layers],k:l.k,phase:l.phase}}:{})};
  }
  function normalize(value){
    const fruits={};
    for(const key of keys){
      const reserve=value?.fruits?.[key];
      if(int(reserve)&&reserve<=999999999)fruits[key]=reserve;
    }
    const breeding=T?.normalize(value?.breeding),supportAuto=normalizeSupportAuto(value?.supportAuto),nurse=normalizeNurse(value?.nurse);
    return {enabled:value?.enabled===true,fruits,fullOnly:value?.fullOnly===true,...(reserveOk(value?.shinyReserve)?{shinyReserve:value.shinyReserve,...(value.shinyPolicy==='smart'?{shinyPolicy:'smart'}:{})}:{}),...(breeding?{breeding}:{}),...(supportAuto?{supportAuto}:{}),...(nurse?{nurse}:{})};
  }
  function validProof(p){
    return !!p&&uid(p.dittoUid)&&ids(p.parentUids,p.modern===true?4:3)&&p.parentUids.length>0&&(p.modern!==true||ids(p.supportUids,2)&&p.supportUids.includes(p.dittoUid)&&p.parentUids.every(u=>!p.supportUids.includes(u))&&(p.event===undefined||validEvent(p.event)))&&!p.parentUids.includes(p.dittoUid)&&
      Number.isFinite(p.progressMs)&&p.progressMs>=0&&p.progressMs<=GOAL&&p.goalMs===GOAL&&int(p.tickMs)&&
      int(p.gameTime)&&p.tickMs<=p.gameTime&&p.pendingGifts===0&&!!p.stock&&keys.every(key=>int(p.stock[key]));
  }
  function copyProof(s,belue=false){
    return {dittoUid:s.dittoUid,parentUids:s.parentUids.slice(),...(s.modern===true?{modern:true,supportUids:s.supportUids.slice(),...(validEvent(s.event)?{event:{...s.event}}:{})}:{}),progressMs:s.progressMs,goalMs:s.goalMs,
      tickMs:s.tickMs,gameTime:s.gameTime,stock:Object.fromEntries(keys.map(key=>[key,s.stock[key]])),pendingGifts:s.pendingGifts,...(belue&&validBelue(s.belue)?{belue:{stock:s.belue.stock,waiting:s.belue.waiting}}:{})};
  }
  // 有限背包组合：先最小化浪费，再减少用果次数。目标至多48个五分钟单位。
  // 果子攒不满且未选“攒够再喂”时，立即用最大可用果推进。
  function choose(remaining,stock,feed){
    const cfg=normalize(feed);
    if(!cfg.enabled||!Number.isFinite(remaining)||remaining<=0||remaining>GOAL||!keys.every(k=>int(stock?.[k])))return null;
    const available=largest.map(key=>Math.max(0,stock[key]-(cfg.fruits[key]??stock[key])));
    const units=Math.ceil(remaining/UNIT),limit=units+5;
    let dp=Array(limit+1).fill(null);dp[0]={n:0,count:[0,0,0]};
    for(let i=0;i<largest.length;i++){
      const w=durations[largest[i]]/UNIT,cap=Math.min(available[i],Math.floor(limit/w)),next=Array(limit+1).fill(null);
      for(let t=0;t<=limit;t++){
        const old=dp[t];if(!old)continue;
        for(let n=0;n<=cap&&t+n*w<=limit;n++){
          const at=t+n*w,c=old.count.slice();c[i]=n;
          if(!next[at]||old.n+n<next[at].n)next[at]={n:old.n+n,count:c};
        }
      }
      dp=next;
    }
    for(let t=units;t<=limit;t++)if(dp[t]?.n){
      const i=dp[t].count.findIndex(n=>n>0);if(i>=0)return largest[i];
    }
    return cfg.fullOnly?null:largest.find((key,i)=>available[i]>0)||null;
  }
  function plan(cfg,s,now=Date.now(),selected=null,decision=null){
    const feed=normalize(cfg?.feed),p=s?.feed;
    if(cfg?.enabled!==true||!active(feed)||(!Object.keys(feed.fruits).length&&!reserveOk(feed.shinyReserve)))return wait('自动催蛋未开启');
    if(!['auto','breed'].includes(cfg.mode)||!Array.isArray(cfg.parents))return wait('等待已授权繁育名单');
    if(!uid(cfg.scope)||cfg.scope!==s?.scope||!int(now)||!int(s.observedAt)||now<s.observedAt||now-s.observedAt>1500||
       !['online','activeTab','clockSure','settlementIdle','modalIdle','snapshotComplete'].every(k=>s[k]===true)||
       ['operationIdle','trackingIdle','offlineIdle','userIdle','nativeActionIdle','sourceReady'].some(k=>s[k]===false))return wait('等待可信原生状态');
    if(!p||p.known!==true||!validProof(p)||p.gameTime-p.tickMs>MAX_ELAPSED||s.switchSafe===false)return wait('等待原生产蛋进度与结算同步');
    if(!Array.isArray(s.residents)||!ids(s.residents.map(m=>m?.uid))||!Array.isArray(s.eggs)||!ids(s.eggs.map(e=>e?.uid))||
      s.eggs.some(e=>typeof e.ready!=='boolean')||!int(s.eggCap)||s.eggCap<1||s.eggCap>4||s.eggs.length>=s.eggCap||!int(s.hatched))return wait('等待完整蛋位或孵化空位');
    const ready=s.eggs.filter(e=>e.ready);
    if(ready.length&&!(cfg.collectEggs===true&&ready.every(e=>e.disposition==='skip')))return wait('先处理已经就绪的蛋');
    // The original parent authorization is a pool, not the exact active roster.
    // Known planned members must match native current egg-producing IDs exactly.
    if(selected!==null){
      if(!Array.isArray(selected)||selected.filter(m=>m.ditto).length!==1||selected.find(m=>m.ditto)?.uid!==p.dittoUid||
        !same(selected.filter(m=>!m.ditto&&m.breedingEligible===true).map(m=>m.uid),p.parentUids)||
        !selected.every(m=>s.residents.some(r=>r.uid===m.uid)))return wait('当前产蛋成员与本轮目标不一致，暂停喂果');
    }
    const authorized=new Set(cfg.parents.filter(m=>!m.retireOnly).map(m=>m?.uid)),residents=new Map(s.residents.map(m=>[m.uid,m]));
    if(feed.breeding?.trainingParents===true)for(const q of cfg.queue||[])if(!q.retireOnly&&residents.get(q.uid)?.level<q.target)authorized.add(q.uid);
    if(!authorized.has(p.dittoUid)||residents.get(p.dittoUid)?.ditto!==true||!p.parentUids.every(u=>authorized.has(u)&&residents.get(u)?.breedingEligible===true)||
       s.residents.some(m=>m.ditto&&m.uid!==p.dittoUid||!m.ditto&&m.breedingEligible!==false&&!p.parentUids.includes(m.uid)))return wait('繁育亲代尚未完全就位');
    const remaining=GOAL-p.progressMs-(p.gameTime-p.tickMs);
    if(remaining<=0)return wait('等待原生自然产蛋');
    const smart=feed.shinyPolicy==='smart';
    const desired=smart&&decision?.kind==='parent'&&decision.useBerry===true&&Number.isSafeInteger(decision.targetId)&&decision.eggIndex===s.breeding?.eggIndex&&p.parentUids.includes(decision.uid)&&s.breeding?.actualParentKnown===true&&s.breeding.actualParentUid===decision.uid;
    if(smart&&decision?.useBerry===true&&!desired)return wait('等待核实当前定向亲代与蛋序');
    const shiny=reserveOk(feed.shinyReserve)&&decision?.opportunity!=='bridge'&&(!smart||desired);
    if(shiny&&!validBelue(p.belue))return wait('等待核实靛莓果库存和已预存数量');
    if(desired&&(p.belue.waiting===0&&p.belue.stock<=feed.shinyReserve))return wait('目标闪蛋需要靛莓果，等待保留库存以上果子');
    const berry=shiny&&p.belue.waiting===0&&p.belue.stock>feed.shinyReserve?BELUE:choose(remaining,p.stock,feed);
    if(!berry&&shiny&&!feed.enabled)return wait(p.belue.waiting?'下一枚蛋已获异色加成':'靛莓果已到保留库存，等待补充');
    if(!berry&&smart&&!feed.enabled)return wait('下一枚不需要靛莓果，等待原生产蛋');
    if(!berry)return wait(feed.fullOnly?'保底库存以上果子尚不足一颗蛋':'保底库存以上暂无可用催蛋果');
    return {kind:'feed',uid:p.dittoUid,berry,reserve:reserveFor(feed,berry),scope:s.scope,observedAt:s.observedAt,
      residentUids:s.residents.map(m=>m.uid),hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),mode:'breed',feedProof:copyProof(p,berry===BELUE),...(feed.breeding&&T?.validProgress(s.breeding?.progress,feed.breeding)?{breedingProgress:s.breeding.progress,eggIndex:s.breeding.eggIndex??null}:{})};
  }
  // 0.6.40 两类果子分别授权；催产回执核实实际蛋序及双胞胎。
  function planModern(cfg,s,now=Date.now()){
    const feed=normalize(cfg?.feed),p=s?.feed,b=s?.breeding,opts=feed.breeding;
    if(cfg?.enabled!==true||!['auto','breed'].includes(cfg.mode)||!active(feed)||p?.modern!==true||p.known!==true||!validProof(p)||!validBelue(p.belue))return wait('等待新版原生果子库存');
    if(!s||!['online','activeTab','clockSure','settlementIdle','modalIdle','snapshotComplete'].every(k=>s[k]===true)||['operationIdle','trackingIdle','offlineIdle','userIdle','nativeActionIdle','sourceReady'].some(k=>s[k]===false)||cfg.scope!==s.scope||!int(now)||!int(s.observedAt)||now<s.observedAt||now-s.observedAt>1500||s.switchSafe!==true||s.guestReady!==true||s.collectOnly!==true||!same(p.supportUids,s.supportUids)||!same(p.parentUids,s.layerUids)||p.gameTime-p.tickMs>MAX_ELAPSED||!Array.isArray(s.eggs)||!ids(s.eggs.map(e=>e.uid))||s.eggs.length>=s.eggCap||s.eggs.some(e=>e.ready&&(cfg.collectEggs!==true||e.disposition!=='skip')))return wait('等待新版原生蛋位与亲代同步');
    const authorized=new Set((cfg.parents||[]).filter(m=>!m.retireOnly).map(m=>m.uid));
    if(opts?.trainingParents===true)for(const q of cfg.queue||[])if(!q.retireOnly&&s.residents.some(m=>m.uid===q.uid&&!m.ditto&&m.level<q.target))authorized.add(q.uid);
    if(!authorized.has(p.dittoUid)||!p.parentUids.every(u=>authorized.has(u))||b?.modernForecast!==true||!b.actualParentKnown||!int(b.eggIndex)||!p.parentUids.includes(b.actualParentUid))return wait('当前原生亲代不是已授权目标');
    const o=b.opportunities?.find(o=>o.uid===b.actualParentUid&&o.selectedNow===true&&o.deterministic===true),targets=opts?.targets||[],goal=targets.find(t=>t.parents.includes(o?.uid)),progress=b.progress?.find(x=>x.id===goal?.id);
    if(!o||!o.capacity?.known||!int(o.eventShinyCount)||typeof o.shiny!=='boolean'||typeof o.withBerry!=='boolean')return wait('下一枚原生蛋结果待核实');
    const room=T?.capacityForGoal(goal||{id:o.eggId,parents:[o.uid]},b)?.actualAvailable,added=Number(!o.shiny&&o.withBerry);
    if(!int(room)||room<=0||o.eventShinyCount>room)return wait('家族空位不足，保留果子');
    if(goal&&(!T.validProgress(b.progress,opts)||!progress||progress.unknown||progress.mismatch||goal.id!==o.eggId||progress.remaining<=0||o.eventShinyCount>progress.remaining))return wait('当前定向目标已达标或待核实');
    const limit=Math.min(room,goal?progress.remaining:room),bridge=cfg.mode==='auto'&&p.parentUids.length===1&&goal&&p.belue.waiting===0&&Array.isArray(b.bridges)&&b.bridges.some(x=>x.uid===o.uid&&x.eggId===goal.id&&x.eggIndex===b.eggIndex&&[x.natural,reserveOk(feed.shinyReserve)&&p.belue.stock>feed.shinyReserve?x.berry:null].some(n=>int(n)&&n>=1&&n<=11)),wantShiny=reserveOk(feed.shinyReserve)&&(!goal||o.eventShinyCount>0||added>0)&&(feed.shinyPolicy!=='smart'||!!goal&&added>0)&&o.eventShinyCount+added<=limit;
    const berry=wantShiny&&p.belue.waiting===0&&p.belue.stock>feed.shinyReserve?BELUE:choose(GOAL-p.progressMs-(p.gameTime-p.tickMs),p.stock,feed);
    if(!berry)return wait('等待原生产蛋或保留库存以上果子');
    if(berry!==BELUE&&goal&&!o.eventShinyCount&&!goal.allowNormal&&!bridge)return wait('尚未确认本轮有目标闪蛋，保留催产果');
    if(berry!==BELUE&&goal&&feed.shinyPolicy==='smart'&&wantShiny&&p.belue.waiting===0)return wait('定向闪蛋需要靛莓果');
    const event={index:b.eggIndex,id:o.eggId,parent:o.uid,twin:o.eventTwin===true,shiny:o.eventShinyCount};
    if(!validEvent(event))return wait('原生产蛋回执待核实');
    return {kind:'feed',uid:p.dittoUid,berry,reserve:reserveFor(feed,berry),scope:s.scope,observedAt:s.observedAt,residentUids:s.residents.map(m=>m.uid),supportUids:p.supportUids.slice(),twinUid:null,hatched:s.hatched,eggUids:s.eggs.map(e=>e.uid),mode:'breed',feedProof:copyProof({...p,event},true),eggIndex:b.eggIndex,...(opts&&T?.validProgress(b.progress,opts)?{breedingProgress:b.progress}:{})};
  }
  function sameAction(a,b){
    return a?.kind==='feed'&&b?.kind==='feed'&&a.scope===b.scope&&a.uid===b.uid&&a.berry===b.berry&&
      a.reserve===b.reserve&&(a.eggIndex??null)===(b.eggIndex??null)&&JSON.stringify(a.breedingProgress??null)===JSON.stringify(b.breedingProgress??null)&&a.hatched===b.hatched&&same(a.residentUids,b.residentUids)&&same(a.eggUids,b.eggUids)&&
      validProof(a.feedProof)&&validProof(b.feedProof)&&a.feedProof.dittoUid===b.feedProof.dittoUid&&
      same(a.feedProof.parentUids,b.feedProof.parentUids)&&(a.feedProof.modern===true)===(b.feedProof.modern===true)&&(a.feedProof.modern!==true||same(a.supportUids,b.supportUids)&&same(a.feedProof.supportUids,b.feedProof.supportUids)&&JSON.stringify(a.feedProof.event)===JSON.stringify(b.feedProof.event)&&validBelue(a.feedProof.belue)&&validBelue(b.feedProof.belue)&&a.feedProof.belue.stock===b.feedProof.belue.stock&&a.feedProof.belue.waiting===b.feedProof.belue.waiting)&&(a.berry!==BELUE||validBelue(a.feedProof.belue)&&validBelue(b.feedProof.belue)&&a.feedProof.belue.waiting===0&&b.feedProof.belue.waiting===0&&a.feedProof.belue.stock===b.feedProof.belue.stock)&&keys.every(k=>a.feedProof.stock[k]===b.feedProof.stock[k]);
  }
  function evidence(intent,before,after,now,allowSame=false){
    const p=intent?.feedProof,q=after?.feed,key=intent?.berry;
    const shiny=key===BELUE;
    if(intent?.kind!=='feed'||!uid(intent?.scope)||(!shiny&&!keys.includes(key))||!int(intent.reserve)||!validProof(p)||
      !q||q.known!==true||!validProof(q)||p.dittoUid!==intent.uid||q.dittoUid!==intent.uid||
      (shiny?(!validBelue(p.belue)||!validBelue(q.belue)||p.belue.waiting!==0||p.belue.stock<=intent.reserve||q.belue.stock!==p.belue.stock-1||q.belue.waiting!==1):p.stock[key]<=intent.reserve)||before?.scope!==intent.scope||after?.scope!==intent.scope||before.observedAt!==intent.observedAt||
      !int(intent.observedAt)||!int(now)||!int(after.observedAt)||(allowSame?after.observedAt<intent.observedAt:after.observedAt<=intent.observedAt)||
      after.observedAt>now||now-after.observedAt>1500||after.snapshotComplete!==true||after.activeTab!==true||after.online!==true||after.clockSure!==true||
      !ids(intent.residentUids)||!Array.isArray(before?.residents)||!same(before.residents.map(m=>m.uid),intent.residentUids)||
      !Array.isArray(after.residents)||!same(after.residents.map(m=>m.uid),intent.residentUids)||!same(p.parentUids,q.parentUids)||
      !int(intent.hatched)||after.hatched!==intent.hatched||!ids(intent.eggUids)||!Array.isArray(after.eggs)||!ids(after.eggs.map(e=>e.uid))||
      !intent.eggUids.every(u=>after.eggs.some(e=>e.uid===u))||
      !keys.every(k=>q.stock[k]===p.stock[k]-(k===key?1:0)))return null;
    if((p.modern===true)!==(q.modern===true)||p.modern===true&&(!same(intent.supportUids,p.supportUids)||!same(before.supportUids,p.supportUids)||!same(after.supportUids,p.supportUids)||!same(q.supportUids,p.supportUids)))return null;
    const elapsed=q.tickMs-p.tickMs,newEggs=after.eggs.filter(e=>!intent.eggUids.includes(e.uid));
    if(elapsed<0||elapsed>MAX_ELAPSED||q.gameTime<p.gameTime||q.gameTime-p.gameTime>MAX_ELAPSED||
      q.gameTime-q.tickMs>MAX_ELAPSED||newEggs.length>1||p.progressMs+elapsed>=GOAL)return null;
    if(shiny)return !newEggs.length&&close(q.progressMs-p.progressMs,elapsed)?{gained:0,newEggs:[]}:null;
    if(p.modern===true){
      if(!validEvent(p.event)||intent.eggIndex!==p.event.index||!validBelue(p.belue)||!validBelue(q.belue)||p.belue.stock!==q.belue.stock)return null;
      const e=newEggs.length?after.breeding?.eggs?.find(x=>x.uid===newEggs[0].uid):null,logical=newEggs.length?(p.event.twin?2:1):0;
      if(q.belue.waiting!==Math.max(0,p.belue.waiting-logical))return null;
      if(newEggs.length){const rows=e?.twin?[e,e.twin]:e?[e]:[];
        if(rows.length!==logical||rows.some((x,i)=>x.eggIndex!==p.event.index+i||x.id!==p.event.id||x.parentUid!==p.event.parent||!['shiny','ordinary','predicted-shiny','predicted-ordinary'].includes(x.shinyState))||rows.filter(x=>['shiny','predicted-shiny'].includes(x.shinyState)).length!==p.event.shiny)return null;}
    }
    const gained=q.progressMs+newEggs.length*GOAL-p.progressMs-elapsed,duration=durations[key];
    if(newEggs.length===0){
      if(!close(gained,duration)||q.progressMs>=GOAL)return null;
    }else{
      if(newEggs.some(e=>e.ready!==false)||!Number.isFinite(gained)||gained<=0||gained>duration+1e-6||
        gained+1e-6<GOAL-p.progressMs-elapsed||q.progressMs>elapsed+1e-6)return null;
    }
    return {gained,newEggs:newEggs.map(e=>e.uid)};
  }
  function verify(intent,before,after,now=Date.now()){
    const proof=evidence(intent,before,after,now);
    return proof?{kind:'verified',...proof}:stop('催蛋果库存或原生产蛋结果待核实，不重复喂果');
  }
  function verifyNative(intent,before,after,result,now=Date.now()){
    const proof=evidence(intent,before,after,now,true);
    if(intent?.berry===BELUE)return proof&&result===true?{kind:'verified',...proof}:stop('靛莓果库存或百变怪预存数量未确认');
    if(!proof||result?.key!==intent.berry||!Number.isFinite(result.gained)||!close(proof.gained,result.gained)||
       !Array.isArray(result.eggs)||!same(proof.newEggs,result.eggs.map(e=>e?.uid))||result.ditto!==true||
       !int(after.eggCap)||result.full!==(after.eggs.length>=after.eggCap))return stop('原生催蛋返回结果未确认');
    return {kind:'verified',...proof};
  }
  const api={normalizeSupportAuto,BELUE,active,reserveFor,copyProof,validBelue,keys,durations,normalize,validProof,choose,plan,planModern,sameAction,verify,verifyNative};
  root.PCG_NURSERY_FEED=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
