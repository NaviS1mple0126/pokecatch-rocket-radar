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
  // 停止后的异色任务只能用新落盘和实时原生场次双重核对；旧继续永不重发。
  function restartableChroma(j,s,n,scope){
    const t=j?.target,a=s?.adv,z=a?.zone,r=n?.chromaCapture,e=s?.elite?.[t?.worldChroma?t.foe:t?.id];
    if(t?.kind!=='zone'||t.chroma!==true||t.normal||t.mega||z?.chroma!==2||z.elite!==5||
       z.won||z.mcap||z.mch||z.riddle||a.pending||a.reward||a.event||!e||!Array.isArray(a.nodes)||
       !scope||n?.scope!==scope||n.lockKnown!==true||n.lost!==false||n.cloud!==false||n.catchup!==false||n.simulating!==false||
       !Number.isSafeInteger(j.tick)||!Number.isSafeInteger(s.lastTick)||s.lastTick<=j.tick||
       !Number.isSafeInteger(r?.tick)||r.tick<s.lastTick||typeof r.forms!=='boolean'||
       t.id!==j.id||z.id!==t.id||r.id!==t.id||r.foe!==(z.foe||z.id)||r.foe!==t.foe||
       (t.worldChroma?(!sameWorldChroma(t,s)||r.worldChroma!==true||r.edition!==t.edition||r.secondFall!==t.secondFall||JSON.stringify(r.types??null)!==JSON.stringify(t.types??null)):r.forms?!!e.cx:!!e.cxf||t.foe!==t.id)||
       !Number.isSafeInteger(j.limit)||!Number.isSafeInteger(j.roll??0)||(j.roll??0)<0||(j.roll??0)>=j.limit||
       a.nodes.filter(x=>x?.type==='static'&&x.zone===t.id&&x.id===t.foe&&x.chroma===2&&x.elite===5&&x.shiny===true).length!==1)return false;
    const m=r.forms?e.cxf?.[t.foe]:e.cx;
    return (t.worldChroma?(m?.ed??null)===r.recordEdition&&(m?.ed!==t.edition||m?.uid==null&&m?.caught==null):m?.uid==null&&m?.caught==null)&&
      (m?.tries??0)===r.tries&&(m?.won??null)===r.won&&
      Number.isSafeInteger(r.tries)&&r.tries>=0&&(r.won===null||Number.isSafeInteger(r.won));
  }
  // 玩家已亲自切换目标，新捕获场的实时原生记录与较新的保存都需吻合。
  // 无法证明旧操作失败时保留旧记录，仅撤下其执行资格，不得重发原操作。
  function switchedCapture(j,t,s,n,scope){
    if(!j?.target||t?.kind!=='zone'||j.target.kind!=='zone'||!scope||n?.scope!==scope||
       n.lockKnown!==true||n.lost!==false||n.cloud!==false||n.catchup!==false||n.simulating!==false||
       !Number.isSafeInteger(j.tick)||!Number.isSafeInteger(s?.lastTick)||s.lastTick<=j.tick||
       j.target.id===t.id&&j.target.foe===t.foe&&!!j.target.chroma===!!t.chroma&&!!j.target.mega===!!t.mega&&!!j.target.normal===!!t.normal&&j.target.edition===t.edition&&j.target.secondFall===t.secondFall)return false;
    const candidate={id:t.id,target:t,mega:!!t.mega,tick:j.tick,roll:0,limit:1};
    if(t.chroma)return restartableChroma(candidate,s,n,scope);
    if(t.mega)return restartableMega(candidate,s,n,scope);
    const r=n.normalCapture;
    return t.normal===true&&r?.id===t.id&&r.foe===t.foe&&Number.isSafeInteger(r.tick)&&r.tick>=s.lastTick&&
      !!normalCaptureBaseline(candidate,s);
  }
  async function archiveAbandoned({old,target,scope,ready,stillCurrent,get,set,clear,now}){
    const key='pcg.offlineAutoAbandoned.v1:'+encodeURIComponent(scope),data=(await get(key))[key];
    if(data!=null&&!Array.isArray(data))throw Error('旧任务核对记录不可读，未切换目标');
    const rows=data||[],identity=JSON.stringify(old),entry={job:old,at:now(),next:target,reason:'手动切换目标，旧继续不重发、不推定捕获'};
    const archive=rows.some(x=>JSON.stringify(x?.job)===identity)?rows:[...rows,entry];
    if(!await stillCurrent(old)||!ready())return false;
    await set({[key]:archive});
    if(JSON.stringify((await get(key))[key])!==JSON.stringify(archive))throw Error('旧任务归档未确认，未切换目标');
    if(!await stillCurrent(old)||!ready())return false;
    await clear();return true;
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
  // 普通神兽没有 cx/mc。仅在先前保存了精确原生捕获节点及库存基准，且新存档总捕获计数未增加时确认本轮无入包。
  function terminalNormal(j,s,n,scope){
    const t=j?.target,b=j?.normalEvidence,r=n?.normalCapture,fresh=normalCaptureBaseline(j,s);
    return !!(t?.normal===true&&!t.chroma&&!t.mega&&b&&fresh&&scope&&n?.scope===scope&&
      n.lockKnown===true&&n.lost===false&&n.cloud===false&&n.catchup===false&&n.simulating===false&&
      Number.isSafeInteger(j.tick)&&Number.isSafeInteger(b.tick)&&b.tick<=j.tick&&fresh.tick>j.tick&&
      Number.isSafeInteger(r?.tick)&&r.tick>=fresh.tick&&r.id===b.id&&r.foe===b.foe&&
      fresh.id===b.id&&fresh.foe===b.foe&&fresh.where===b.where&&fresh.caught===b.caught&&
      Array.isArray(b.prior)&&b.prior.every(v=>typeof v==='string')&&
      JSON.stringify([...b.prior].sort())===JSON.stringify([...fresh.prior].sort())&&
      !normalCaptureReceipt(j,s)&&(!Number.isFinite(s.zoneWins?.[t.id]?.at)||s.zoneWins[t.id].at<=j.tick));
  }
  // 后续阿尔宙斯的捕获记录按实际对手存 elite[foe].cx，并以 ed 区分每期。
  // 新版投球按 bossN 固定推进，不从新的离线时间重抽。所有续轮先核对真实投球序号和总数。
  function sequencePlan(r,s,retry,margin){
    if(!r?.sequence)return null;
    const q=r.sequence,bossN=s.bossN??0,throws=s.stats?.throws??0;
    if(!Number.isSafeInteger(bossN)||bossN<0||!Number.isSafeInteger(throws)||throws<0||q.start!==bossN||
      !Number.isSafeInteger(q.end)||q.end<q.start||!Number.isSafeInteger(r.attempts)||q.end-q.start!==r.attempts||
      !Number.isFinite(q.lastThrowMs)||q.lastThrowMs<0)return {error:'新版神兽投球序号待核实，不重复刷新'};
    if(retry&&(q.end===q.start||!Number.isFinite(r.span)||q.lastThrowMs+margin>r.span))
      return {error:'本时段没有可确认的神兽投球进度或临近活动结束；继续刷新不能重抽，请核对队伍及活动'};
    return {attempt:retry?{start:q.start,through:q.end,throws}:null};
  }
  function sequenceAdvanced(q,s){
    const n=s.bossN,throws=s.stats?.throws;
    return Number.isSafeInteger(n)&&Number.isSafeInteger(throws)&&n>q.start&&throws>q.throws&&n-q.start===throws-q.throws;
  }
  // 固定 K 预约只授权一次明确的首领投球；不能将后续命中或保底当成原预约成功。
  function preciseStart(j,s){return j?.preciseK===undefined||Number.isSafeInteger(j.preciseK)&&j.preciseK>0&&(s?.bossN??0)===j.preciseK-1&&Number.isSafeInteger(s?.stats?.throws)&&s.stats.throws>=0&&Number.isSafeInteger(j.preciseThrows)&&s.stats.throws===j.preciseThrows;}
  function precisePlan(j,s,r,retry){return j?.preciseK===undefined||preciseStart(j,s)&&!retry&&r?.sequence?.start===j.preciseK-1&&r.sequence.end===j.preciseK&&r.attempts===1&&Number.isFinite(r.ms)&&r.ms>=0;}
  // 结算余量内原生可能继续普通野战投球。只有 bossN 代表首领序号；总投球只作递增旁证。
  function preciseReceipt(j,s){return j?.preciseK===undefined||Number.isSafeInteger(j.preciseK)&&j.preciseK>0&&s?.bossN===j.preciseK&&Number.isSafeInteger(j.preciseThrows)&&j.preciseThrows>=0&&Number.isSafeInteger(s?.stats?.throws)&&s.stats.throws>j.preciseThrows;}
  function worldChromaTarget(s){
    const z=s?.adv?.zone,f=s?.wb?.fight,foe=z?.foe||z?.id;
    if(z?.id!==493||z.chroma!==2||z.elite!==5||z.won||!Number.isSafeInteger(foe)||foe<=0||
       !Number.isSafeInteger(f?.n)||f.n<=0||!Number.isSafeInteger(f.s2)||f.s2<=0)return null;
    const types=f.types;
    if(types!=null&&(!Array.isArray(types)||types.length<2||types.length>6||types.some(v=>typeof v!=='string'||!v)||new Set(types).size!==types.length||foe!==493))return null;
    if(types==null&&typeof f.type!=='string')return null;
    return {kind:'zone',id:493,foe,chroma:true,worldChroma:true,edition:f.n,secondFall:f.s2,...types?{types:[...types]}:{}};
  }
  const sameWorldChroma=(t,s)=>{const actual=worldChromaTarget(s);return !!actual&&t?.worldChroma===true&&
    ['kind','id','foe','chroma','edition','secondFall'].every(k=>t[k]===actual[k])&&JSON.stringify(t.types??null)===JSON.stringify(actual.types??null);};
  function captureProof(j, s, sameAccount) {
    if (!preciseReceipt(j,s) || !sameAccount(j, s) || !Number.isFinite(j.tick) || !Number.isFinite(s.lastTick) || s.lastTick < j.tick) return false;
    const t = j.target;
    if (!t || t.kind==='zone' && [t.normal,t.mega,t.chroma].filter(Boolean).length>1) return false;
    const fresh = value => typeof value === 'number' && Number.isFinite(value) && value > j.tick;
    if (t.kind === 'raid') {
      const key = t.reg + '|' + t.date;
      return !!t.reg && !!t.date && fresh(s.raids?.done?.[key]) && +s.raids?.doneBoss?.[key] === +t.id;
    }
    if (t.kind === 'world') return s.lastTick > j.tick && Number.isFinite(t.edition) && t.edition > 0 && s.wb?.caught === t.edition;
    if (t.kind !== 'zone' || +t.id !== +j.id) return false;
    const foe = +(t.foe || j.foe || t.id), elite = s.elite?.[t.id];
    if(t.id===493&&t.chroma){
      const r=s.elite?.[foe]?.cx,rows=Array.isArray(s.mons)?s.mons.filter(m=>m.uid===r?.uid):[];
      return t.worldChroma===true&&Number.isSafeInteger(t.edition)&&t.edition>0&&Number.isSafeInteger(t.secondFall)&&t.secondFall>0&&
        r?.ed===t.edition&&typeof r.uid==='string'&&!!r.uid&&fresh(r.caught)&&r.caught<=s.lastTick+60000&&rows.length===1&&
        rows[0].id===foe&&rows[0].shiny===true&&(Array.isArray(t.types)?JSON.stringify(rows[0].wbt)===JSON.stringify(t.types):rows[0].wbt==null);
    }
    if (t.chroma || t.mega) {
      const m = t.mega ? elite?.mc : elite?.cxf ? elite.cxf[foe] : elite?.cx;
      // 单形态记录由关卡标识；异形态记录必须匹配目标 key，不能回退基础形态。
      const rows=Array.isArray(s.mons)?s.mons.filter(mon=>mon?.uid===m?.uid):[];
      if(rows.length>1||rows.length===1&&(+rows[0].id!==foe||t.chroma&&rows[0].shiny!==true))return false;
      return typeof m?.uid==='string'&&!!m.uid&&fresh(m.caught)&&m.caught<=s.lastTick+60000 && ((t.chroma && !!elite?.cxf)
        || foe === +t.id || (Array.isArray(s.mons) && s.mons.some(mon => mon.uid === m.uid && +mon.id === foe && (!t.chroma || mon.shiny === true))));
    }
    // SOLO 不写竞技榜 zoneWins；另以预先锁定的来源、原生新 UID/tries/计数证据核对。
    return !!t.normal&&(fresh(s.zoneWins?.[t.id]?.at)&&(!Number.isFinite(j.normalBaseline)||s.zoneWins[t.id].at>j.normalBaseline)&&!!s.dex?.[foe]||!!normalCaptureReceipt(j,s));
  }
  function ownsNormal(s,id){
    if(!Array.isArray(s?.mons))return null;
    const pension=s.pension==null?[]:s.pension.mons,slots=s.under?.slots??[];
    if(!Array.isArray(pension)||!Array.isArray(slots)||slots.some(x=>!x||x.mons!=null&&!Array.isArray(x.mons)))return null;
    const owned=[...s.mons,...pension.map(x=>x?.mon),...slots.flatMap(x=>x.mons||[]).filter(x=>!x?.lent)];
    if(owned.some(m=>!Number.isSafeInteger(m?.id)||m.id<1))return null;
    return owned.some(m=>m.id===id);
  }
  function target(s) {
    const a = s?.adv, z = a?.zone, r = a?.event;
    if (r?.raid && !r.fete && r.reg && r.date && r.id) return { kind: 'raid', id: +r.id, reg: r.reg, date: r.date };
    if (+z?.id === 493 && !z.elite && !z.riddle) {
      const f = s.wb?.fight;
      if (f?.fallAt > 0 && f.n > 0 && s.wb.caught !== f.n) return { kind: 'world', id: 493, edition: f.n, fall: f.fallAt };
      return null;
    }
    if(+z?.id===493&&z.chroma===2)return worldChromaTarget(s);
    if (z && +z.chroma === 2 && !z.won) return { kind: 'zone', id: +z.id, foe: +(z.foe || z.id), chroma: true };
    if (z && (z.mcap || z.mega) && !z.won) return { kind: 'zone', id: +z.id, mega: true, foe: +(z.foe || z.id) };
    if (z && !z.elite && !z.chroma && !z.riddle && !z.mch && !z.mcap && !z.won && !z.mega) {
      const foe = +z.foe || +z.id, dex = s.dex || {};
      if (!dex[foe] || ownsNormal(s,foe)===false) return { kind: 'zone', id: +z.id, normal: true, foe };
    }
    return null;
  }
  // 版本迁移只读。旧授权、队列与配置均不得转换成垫刀授权。
  function legacyReceipt(data,s) {
    const j=data?.[JOB],t=s?.trainer,l=s?.link;if(!t?.id||t.since==null)return '';
    const owner=JSON.stringify([t.id,t.since]),side=l?JSON.stringify([l.from??null,l.to??null,l.side??null]):null;
    const same=(job)=>job?.owner===owner&&(Object.hasOwn(job,'side')?job.side===side:!l);
    const block=data?.['pcg.offlineAutoUncertain.v1'],account=t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all');
    if(same(j)){
      if(captureProof(j,s,same))return '旧离线任务：已核实本次原生捕获回执，不再执行。';
      if(j.continueIssued||j.stoppedPending||j.conflict||['settle','return','recheck','confirmed'].includes(j.phase))return '旧离线任务：上次结果待核对，请查看游戏捕获记录。不会重发或重抽。';
      return '旧离线计划已停用，未继承为垫刀任务。';
    }
    if(block?.scope===account)return '旧离线任务保留待核对记录，不会重发。';
    if(data?.[QUEUE]?.owner===account&&data[QUEUE]?.bans?.length)return '旧扫荡保留临时禁招记录，请在原生队伍里核对；不自动改招。';
    return '';
  }
  const api={CFG,JOB,QUEUE,legacyReceipt,PREFIX,key,activeJob,activeQueue,project,create,restartableMega,restartableChroma,switchedCapture,archiveAbandoned,normalCaptureBaseline,normalCaptureReceipt,terminalNormal,captureProof,ownsNormal,target,sameWorldChroma,sequencePlan,sequenceAdvanced,preciseStart,precisePlan,preciseReceipt};
  root.PCG_OFFLINE_PREFS=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
