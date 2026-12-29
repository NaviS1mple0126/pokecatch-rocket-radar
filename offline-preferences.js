// 偏好属于账号/背包，不等于执行许可。全扩展仍只有一份活动任务与一份启停许可。
(function(root){
  'use strict';
  const CFG='pcg.offlineAutoCfg.v1',JOB='pcg.offlineAutoJob.v2',QUEUE='pcg.legendSweepQueue.v1',BLOCK='pcg.offlineAutoUncertain.v1',PREFIX='pcg.offlinePrefs.v2:';
  const valid=s=>typeof s==='string'&&s.length<=128&&/^[^:|\s]+:[^:|\s]+\|[^|\s]+$/.test(s);
  const key=s=>valid(s)?PREFIX+encodeURIComponent(s):null;
  const activeJob=j=>!!j?.target&&['away','settle','return','confirmed','recheck'].includes(j.phase);
  const activeQueue=q=>q?.v===1&&typeof q.token==='string'&&q.token.length>0&&Array.isArray(q.list)&&Number.isInteger(q.index)&&q.index>=0&&q.index<q.list.length&&['ready','preparing','entering','waiting'].includes(q.phase);
  const legacy=v=>v&&v.v==null&&v.authScope===undefined;
  function settings(...items){
    const result={cutMs:480000,limit:100,winRate:75,borrow:true,autoBan:true};
    for(const x of items){if(!x)continue;
      if(Number.isInteger(x.cutMs)&&x.cutMs>=60000&&x.cutMs<=7200000)result.cutMs=x.cutMs;
      if(Number.isInteger(x.limit)&&x.limit>=0&&x.limit<=500)result.limit=x.limit;
      if([50,75,90].includes(x.winRate))result.winRate=x.winRate;
      for(const k of ['borrow','autoBan'])if(typeof x[k]==='boolean')result[k]=x[k];
    }return result;
  }
  function project(v,scope,proof,prefs){
    const bound=valid(scope)&&v?.v===2&&v.authScope===scope,old=legacy(v),matched=valid(scope)&&!!proof;
    return {...settings(bound||old?v:null,prefs),scope,on:v?.on===true&&(bound||!!old&&matched),
      explicitlyOff:v?.on===false&&(bound||!!old&&matched),needsAuthorization:!!old&&v.on===true&&!matched};
  }
  function create({current,get,set,exclusive,ownsJob,ownsQueue}){
    const check=s=>{if(!valid(s)||current()!==s)throw Error('账号或地区背包已变化，请重新读取当前设置');};
    const load=async s=>{check(s);const d=await get([CFG,JOB,QUEUE,BLOCK,key(s)]);check(s);return d;};
    function state(d,s){return project(d[CFG],s,(activeJob(d[JOB])&&ownsJob(d[JOB]))||(activeQueue(d[QUEUE])&&ownsQueue(d[QUEUE])),d[key(s)]);}
    async function readPreferences(s=current()){return state(await load(s),s);}
    async function configure(prefs,s=current()){
      check(s);return exclusive(async()=>{const d=await load(s),next=settings(state(d,s),prefs);
        await set({[key(s)]:next});const after=await load(s);
        if(!equal(next,after[key(s)]))throw Error('账号偏好保存未确认');
        return state(after,s);
      });
    }
    async function change(on,prefs,s=current()){
      if(typeof on!=='boolean')throw Error('启停指令无效');
      check(s);return exclusive(async()=>{
        const d=await load(s),v=d[CFG],j=d[JOB],q=d[QUEUE];
        if(on&&d[BLOCK]&&d[BLOCK].scope!==s)throw Error('其他账号或无归属的待核实记录仍未解决，未启用');
        if((j&&j.phase!=='failed'&&!ownsJob(j))||(activeQueue(q)&&!ownsQueue(q)))throw Error('其他账号或页面有未决任务，不能更改其授权');
        if(v?.on===true&&v.v===2&&v.authScope!==s)throw Error('其他账号或背包仍有自动抓取授权，请先在原账号停止');
        if(v?.on===true&&!legacy(v)&&v.v!==2)throw Error('旧版授权结构未核实，未覆盖');
        const next=settings(state(d,s),prefs),auth={...next,v:2,authScope:s,on};
        await set({[CFG]:auth,[key(s)]:next});const after=await load(s);
        if(after[CFG]?.authScope!==s||after[CFG]?.v!==2||after[CFG]?.on!==on||!equal(next,after[key(s)]))
          throw Error('当前账号启停状态未确认');
        return state(after,s);
      });
    }
    return {readPreferences,configure,change};
  }
  function equal(a,b){return !!b&&Object.keys(a).every(k=>b[k]===a[k]);}
  // 停过的结算只允许在实时游戏与落盘均证实同一普通 Mega 捕获阶段时，由用户重新授权一轮。
  function restartableMega(j,s,n,scope){
    const z=s?.adv?.zone,t=j?.target,r=n?.megaCapture,m=s?.elite?.[t?.id]?.mc;
    return !!(j?.mega&&t?.kind==='zone'&&t.mega&&!t.normal&&!t.chroma&&z?.mcap===true&&z.elite===1&&
      !z.won&&!z.chroma&&!z.mch&&!z.riddle&&!s.adv.pending&&!s.adv.reward&&!s.adv.event&&s.elite&&s.elite[t.id]?.got?.[1]!=="capture"&&m?.uid==null&&m?.caught==null&&
      scope&&n?.scope===scope&&n.lockKnown===true&&n.lost===false&&n.cloud===false&&n.catchup===false&&n.simulating===false&&
      Number.isSafeInteger(j.tick)&&Number.isSafeInteger(s.lastTick)&&s.lastTick>j.tick&&Number.isSafeInteger(r?.tick)&&r.tick>=s.lastTick&&
      t.id===j.id&&z.id===t.id&&r.id===t.id&&r.foe===(z.foe||z.id)&&r.foe===t.foe&&Number.isSafeInteger(j.limit)&&
      Number.isSafeInteger(j.roll??0)&&(j.roll??0)>=0&&(j.roll??0)<j.limit);
  }
  // SOLO 模式不写竞技榜 zoneWins；预先记录确切捕获节点与原库存，再用原生入包、tries 和计数核对。
  function normalCaptureBaseline(j,s){
    const t=j?.target,z=s?.adv?.zone,foe=t?.foe||t?.id,nodes=s?.adv?.nodes;
    if(t?.kind!=='zone'||!t.normal||t.mega||t.chroma||z?.id!==t.id||(z.foe||z.id)!==foe||
      z.elite||z.chroma||z.mcap||z.mega||z.mch||z.riddle||z.won||!Array.isArray(nodes)||!Array.isArray(s.mons)||
      !Number.isSafeInteger(s.stats?.caught)||s.stats.caught<0||!Number.isSafeInteger(s.lastTick))return null;
    const matches=nodes.filter(n=>n?.type==='static'&&n.zone===t.id&&n.id===foe&&!n.elite&&!n.chroma&&!n.shiny);
    if(matches.length!==1)return null;
    const where=matches[0].where||matches[0].name;
    if(typeof where!=='string'||!where.trim()||where.length>160)return null;
    const pension=s.pension==null?[]:s.pension.mons,slots=s.under?.slots??[],outs=s.worldOuts??[],market=s.mktOut??[];
    if(!Array.isArray(pension)||!Array.isArray(slots)||!Array.isArray(outs)||!Array.isArray(market)||slots.some(row=>!row||row.mons!=null&&!Array.isArray(row.mons)))return null;
    const owned=[...s.mons,...pension.map(row=>row?.mon),...slots.flatMap(row=>row.mons||[]).filter(m=>!m?.lent)];
    if(owned.some(m=>!Number.isSafeInteger(m?.id)||typeof m.uid!=='string'||!m.uid))return null;
    const pending=[s.tradeOut?.mon,s.tradeIn?.mon,...outs.map(row=>row?.mon),...market.map(row=>row?.mon)].filter(Boolean);
    if(pending.some(m=>!Number.isSafeInteger(m?.id)||typeof m.uid!=='string'||!m.uid))return null;
    const prior=[...new Set([...owned,...pending].filter(m=>m.id===foe).map(m=>m.uid))];
    return {id:t.id,foe,where,tick:s.lastTick,caught:s.stats.caught,prior};
  }
  function normalCaptureReceipt(j,s){
    const t=j?.target,b=j?.normalEvidence,foe=t?.foe||t?.id;
    if(t?.kind!=='zone'||!t.normal||t.mega||t.chroma||!b||b.id!==t.id||b.foe!==foe||
      typeof b.where!=='string'||!b.where.trim()||!Array.isArray(b.prior)||!b.prior.every(uid=>typeof uid==='string')||
      !Number.isSafeInteger(b.caught)||!Number.isSafeInteger(b.tick)||!Number.isSafeInteger(j.tick)||b.tick>j.tick||
      !Number.isSafeInteger(s?.stats?.caught)||s.stats.caught<=b.caught||!Number.isSafeInteger(s.lastTick)||s.lastTick<j.tick||
      s.legTries?.[foe]!=null||!s.dex?.[foe]||!Array.isArray(s.mons))return null;
    const found=s.mons.filter(m=>m?.id===foe&&typeof m.uid==='string'&&m.uid&&!b.prior.includes(m.uid)&&m.where===b.where&&
      Number.isSafeInteger(m.caughtAt)&&m.caughtAt>j.tick&&m.caughtAt<=s.lastTick+60000&&Number.isSafeInteger(m.tries)&&m.tries>0&&
      typeof m.shiny==='boolean'&&!m.ot&&!m.orig&&!m.lent&&!m.egg&&(!m.how||m.how==='wild'));
    const pension=s.pension==null?[]:s.pension.mons,slots=s.under?.slots??[];
    if(!Array.isArray(pension)||!Array.isArray(slots)||slots.some(row=>!row||row.mons!=null&&!Array.isArray(row.mons)))return null;
    const owned=[...s.mons,...pension.map(row=>row?.mon),...slots.flatMap(row=>row.mons||[]).filter(m=>!m?.lent)];
    if(found.length!==1||owned.filter(m=>m?.uid===found[0].uid).length!==1)return null;
    return {uid:found[0].uid,caughtAt:found[0].caughtAt};
  }
  const api={CFG,JOB,QUEUE,PREFIX,key,activeJob,activeQueue,project,create,restartableMega,normalCaptureBaseline,normalCaptureReceipt};
  root.PCG_OFFLINE_PREFS=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
