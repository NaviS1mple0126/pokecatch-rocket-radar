// 只读方案：真实库存的进化覆盖、原生交易预览与市场比较值分开处理，不执行/预测交易。
(function(root){
  'use strict';
  const integer=n=>Number.isSafeInteger(n)&&n>0, finite=n=>typeof n==='number'&&Number.isFinite(n);
  function account(save){
    if(!save?.trainer||save.trainer.since==null||save.trainer.id==null)return null;
    const link=save.link;
    return save.trainer.since+':'+save.trainer.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
  }
  function project(snapshot,stock){
    if(!snapshot||!snapshot.complete||snapshot.mode!=='world'||!Array.isArray(snapshot.targets)||
      !snapshot.stock||!Array.isArray(snapshot.stock.mons)||!snapshot.stock.dex)return {ready:false,rows:[]};
    const source=stock?.live||stock;
    if(source?.trainer&&account(source)!==snapshot.scope)return {ready:false,rows:[]};
    const inv=root.PCG_SHINY_INVENTORY;
    if(!inv)return {ready:false,rows:[]};
    const nativeStock=snapshot.stock,current=inv.create(nativeStock),held=new Map(nativeStock.mons.map(m=>[m.uid,m])),loss=new Map(),rows=[];
    if(held.size!==nativeStock.mons.length||nativeStock.mons.some(m=>!m||typeof m.uid!=='string'||m.shiny!==true||!integer(m.id)))return {ready:false,rows:[]};
    const counts=new Map(),gains=new Map();for(const m of held.values())counts.set(m.id,(counts.get(m.id)||0)+1);
    function lossOf(option){
      if(held.get(option.uid)?.id!==option.give)return true;
      if(!loss.has(option.give)){
        // Exact same-form counts are equivalent after removing any one verified UID.
        loss.set(option.give,current.safeRemoveOne(option.give)!==true);
      }
      return loss.get(option.give);
    }
    for(const target of snapshot.targets){
      if(!integer(target?.want)||!Number.isInteger(target.tier)||target.tier<0||target.tier>2||!Array.isArray(target.options))continue;
      const quota=snapshot.quotas?.find(q=>q.tier===target.tier);
      if(!Number.isInteger(quota?.available)||quota.available<=0||!Number.isInteger(snapshot.slots)||snapshot.slots<=0)continue;
      for(const option of target.options){
        if(!integer(option?.give)||!integer(option.receive)||option.give===target.want||typeof option.uid!=='string'||
          option.tier!==target.tier||!integer(option.copyCount)||option.copyCount!==counts.get(option.give)||!integer(option.fee)||!integer(option.level)||option.level>100||
          !finite(option.demandMinutes)||option.demandMinutes<=0||lossOf(option))continue;
        if(!gains.has(option.receive))gains.set(option.receive,{gain:current.gain(option.receive),bonusGain:current.bonusGain(option.receive)});
        const {gain,bonusGain}=gains.get(option.receive);
        if(!Number.isInteger(gain)||gain<=0)continue;
        const balance=snapshot.wallets?Object.hasOwn(snapshot.wallets,option.walletKey)?snapshot.wallets[option.walletKey]:null:snapshot.wallet;
        const canPost=finite(balance)&&balance>=option.fee;
        rows.push({...option,want:target.want,gain,bonusGain,evolutionOnly:!!nativeStock.dex[option.receive]?.shiny,unique:option.copyCount===1,canPost,
          demand:Number.isInteger(option.demand)&&option.demand>=1&&option.demand<=3?option.demand:null});
      }
    }
    return {ready:true,rows};
  }
  function filter(projected,{tier='all',unique=false,allDex=false,query=''}={}){
    const q=String(query).trim().toLowerCase(),name=id=>String(root.PC_DATA?.[id]?.n||'').toLowerCase();
    const rows=(projected?.rows||[]).filter(r=>(tier==='all'||String(r.tier)===String(tier))&&(unique||!r.unique)&&
      (allDex||Number.isInteger(r.bonusGain)&&r.bonusGain>0)&&(!q||[r.give,r.want,r.receive].some(id=>String(id).includes(q)||name(id).includes(q))));
    // 同一实际换出 UID 只能用于一条建议；同一目标/接收种也不重复占位。
    // 不同目标可使用原生已核实的备选个体，搜索具体目标时仍能查看其他替代方案。
    const ordered=rows.sort((a,b)=>Number(b.canPost)-Number(a.canPost)||Number(a.unique)-Number(b.unique)||
      Number(b.matchSure===true)-Number(a.matchSure===true)||(b.bonusGain??-1)-(a.bonusGain??-1)||b.gain-a.gain||(b.demand??0)-(a.demand??0)||a.demandMinutes-b.demandMinutes||a.level-b.level||a.want-b.want||String(a.uid||'').localeCompare(String(b.uid||'')));
    const seenWant=new Set(),seenReceive=new Set(),seenGive=new Set(),alternatives=new Map();
    const key=r=>r.uid||'species:'+r.give;
    for(const row of ordered){const k=key(row);if(!alternatives.has(k))alternatives.set(k,new Set());alternatives.get(k).add(row.want);}
    const result=[];
    for(const row of ordered){
      const k=key(row);
      if(seenWant.has(row.want)||seenReceive.has(row.receive)||seenGive.has(k))continue;
      seenWant.add(row.want);seenReceive.add(row.receive);seenGive.add(k);
      result.push({...row,alternativeCount:Math.max(0,(alternatives.get(k)?.size||1)-1)});
    }
    return result;
  }
  // Relative preservation value from the already bundled same-source strength leaderboard.
  // It ranks possible evolutions, not just the weak current form, and never declares an
  // unverified species worthless. This is a preference, not a separate sale permission.
  let valueCache=null;
  function speciesValue(id,graph){
    const D=root.PCG_RANKING_DATA,R=root.PCG_RANKING;
    if(!D?.mons||typeof R?.speciesRanks!=='function')return null;
    if(!valueCache||valueCache.data!==D||valueCache.ranking!==R||valueCache.prevo!==root.PC_CATCH?.prevo||valueCache.forms!==root.PC_FORM_DATA){
      const stats=new Map(D.mons.map(row=>[row[0],row])),bulk=row=>row[3]*(row[5]+row[7]);
      const bulkValues=D.mons.map(bulk).filter(x=>finite(x)&&x>0).sort((a,b)=>a-b),megas=new Map();
      // Native Mega/Primal IDs are 70000+base*10+index; require both the actual
      // leaderboard row and exact localized name agreement before linking a form.
      for(const row of D.mons){
        if(row[0]<=70000||!String(row[1]).match(/^(超级|原始)/))continue;
        const base=Math.floor((row[0]-70000)/10),baseName=stats.get(base)?.[1];
        if(typeof baseName==='string'&&(row[1].startsWith('超级'+baseName)||row[1].startsWith('原始'+baseName))){
          if(!megas.has(base))megas.set(base,[]);megas.get(base).push(row[0]);
        }
      }
      valueCache={data:D,ranking:R,prevo:root.PC_CATCH?.prevo,forms:root.PC_FORM_DATA,stats,bulkValues,megas,memo:new Map()};
    }
    const cache=valueCache;if(cache.memo.has(id))return cache.memo.get(id);
    const found=new Set();
    const walk=n=>{if(found.has(n))return;found.add(n);for(const child of graph.children.get(n)||[])walk(child);for(const mega of cache.megas.get(n)||[])found.add(mega);};
    walk(id);
    let known=true,power=0,combined=0,bestRank=Infinity,bulk=0;
    for(const n of found){
      const row=cache.stats.get(n),rank=R.speciesRanks(n)?.types?.filter(t=>finite(t.powerScore)&&finite(t.combinedScore)&&integer(t.powerRank)&&integer(t.combinedRank))||[];
      if(!row||!rank.length){known=false;continue;}
      bulk=Math.max(bulk,row[3]*(row[5]+row[7]));
      for(const t of rank){power=Math.max(power,t.powerScore);combined=Math.max(combined,t.combinedScore);bestRank=Math.min(bestRank,t.powerRank,t.combinedRank);}
    }
    const order=cache.bulkValues,cut=order.length?order[Math.floor(order.length*.8)]:Infinity;
    // Strong durability is a conservative support-potential proxy, not a claim that
    // the species learns any particular utility move. Native verified metadata wins.
    const bulkScore=order.length?100*order.filter(v=>v<=bulk).length/order.length:0;
    const special=id>721||root.PC_FORM_DATA?.[id]!=null,high=bestRank<=10||power>=70||combined>=60||bulk>=cut;
    const value={known,special,high,power,combined,bulk,bestRank,metric:Math.max(power,combined,bulkScore*.65)};
    cache.memo.set(id,value);return value;
  }
  function preservation(row,mon,graph){
    const v=speciesValue(row.give,graph),support=mon?.importantSupport===true||row.importantSupport===true,
      cultivated=mon?.cultivated===true||row.cultivated===true;
    const special=v?.special||row.give>721,high=!!(v?.high||support||cultivated||special);
    const low=!!(row.tier===0&&v?.known&&!high&&v.power<65&&v.combined<50);
    return {valueScore:row.tier*100+(special?200:0)+(high?100:0)+(v?.known?v.metric:75),
      valueLabel:low?'低价值重复':high?'高潜力重复':'重复闪'};
  }
  // Pure batch preview. Promised incoming mons cover future collection targets, but never
  // justify selling an actual individual or spending money that has not arrived.
  function batch(snapshot,{budget,allDex=true,maxSteps=8,automatic=false,recommendation=false}={}){
    const empty=(reason,ready=false)=>({ready,reason,scope:snapshot?.scope??null,day:snapshot?.day??null,steps:[],cost:0,byWallet:{},remainingQuotas:[],remainingSlots:null});
    const ni=n=>Number.isSafeInteger(n)&&n>=0, text=v=>typeof v==='string'&&v.length>0&&v.length<=128;
    const source=snapshot?.stock,inv=root.PCG_SHINY_INVENTORY;
    if(!snapshot?.complete||snapshot.mode!=='world'||!text(snapshot.scope)||!text(snapshot.day)||
      !source||!Array.isArray(source.mons)||source.mons.length>10000||!source.dex||typeof source.dex!=='object'||Array.isArray(source.dex)||!inv||
      !Array.isArray(snapshot.targets)||!Array.isArray(snapshot.immediate)||!Array.isArray(snapshot.offers)||!Array.isArray(snapshot.quotas)||
      !ni(snapshot.slots)||!ni(budget)||!integer(maxSteps)||maxSteps>8||typeof allDex!=='boolean'||
      !snapshot.wallets||typeof snapshot.wallets!=='object'||Array.isArray(snapshot.wallets))return empty('交换库存、预算或原生市场数据待核实');
    const original=new Map();
    for(const m of source.mons){
      if(!m||!text(m.uid)||!integer(m.id)||m.shiny!==true||original.has(m.uid))return empty('真实异色库存待核实');
      original.set(m.uid,m);
    }
    const wallets=new Map(Object.entries(snapshot.wallets));
    if(!wallets.size||[...wallets].some(([k,v])=>!text(k)||!ni(v)))return empty('地区钱包余额待核实');
    const quota=new Map();
    for(const q of snapshot.quotas){
      if(!Number.isInteger(q?.tier)||q.tier<0||q.tier>2||quota.has(q.tier)||q.available!=null&&!ni(q.available))return empty('交换额度待核实');
      quota.set(q.tier,q.available??null);
    }
    const graph=inv.graph(),family=id=>{
      const seen=new Set();
      while(graph.parent.has(id)&&!seen.has(id)){seen.add(id);id=graph.parent.get(id);}
      return id;
    };
    // 推荐只使用真实接收物种的初始阶段；形态无显式进化边时回到其基础物种判定。
    const initial=id=>!graph.parent.has(id)&&!graph.parent.has(root.PC_FORM_DATA?.[id]?.base??root.PC_DATA?.[id]?.b??id)&&id<70000;
    const activeFamilies=new Set(),occupiedReceive=new Set(),promises=[],usedIds=new Set(original.keys()),usedOffers=new Set();
    let serial=0;
    const promised=id=>{
      let uid;do{uid='pcg-preview-incoming:'+serial++;}while(usedIds.has(uid));
      usedIds.add(uid);promises.push({uid,id,shiny:true});activeFamilies.add(family(id));occupiedReceive.add(id);
    };
    for(const o of snapshot.offers){
      // A confirmed failed/returning offer cannot receive a new member.
      if(o?.shiny===false||o?.no===true||o?.phase==='returning')continue;
      if(o?.shiny!==true||!integer(o?.receive))return empty('在途异色交换的目标待核实，避免重复补图鉴');
      promised(o.receive);
    }
    const countsOf=mons=>{const count=new Map();for(const m of mons)count.set(m.id,(count.get(m.id)||0)+1);return count;};
    const initialCounts=countsOf(original.values()),baseOptions=[];
    const accept=option=>typeof option?.offerId==='string'&&text(option.offerId);
    const append=(kind,row,target)=>{
      if(!row||row.autoEligible===false||row.cultivated===true||original.get(row.uid)?.cultivated===true||row.protectedUse===true||original.get(row.uid)?.protectedUse===true||!text(row.uid)||!integer(row.give)||!integer(row.receive)||!integer(target)||row.give===target||row.give===row.receive||
        !integer(row.level)||row.level>100||!Number.isInteger(row.tier)||row.tier<0||row.tier>2||!ni(row.fee)||
        !text(row.walletKey)||!wallets.has(row.walletKey)||!text(row.region)||
        original.get(row.uid)?.id!==row.give||(row.copyCount!==undefined&&row.copyCount!==initialCounts.get(row.give))||
        (kind==='instant'&&!accept(row))||(kind==='post'&&(!finite(row.demandMinutes)||row.demandMinutes<=0)))return;
      baseOptions.push({kind,uid:row.uid,give:row.give,want:target,receive:row.receive,tier:row.tier,fee:row.fee,walletKey:row.walletKey,region:row.region,
        ...preservation(row,original.get(row.uid),graph),...(kind==='instant'?{offerId:row.offerId}:{demandMinutes:row.demandMinutes,demand:row.demand??null,matchSure:row.matchSure===true})});
    };
    for(const o of snapshot.immediate)append('instant',o,o?.want);
    for(const t of snapshot.targets)if(integer(t?.want)&&Array.isArray(t.options)){
      for(const o of t.options)if(o?.tier===t.tier)append('post',o,t.want);
    }
    const opportunityCache=new Map(),opportunity=row=>{const key=[row.demand,row.demandMinutes,row.matchSure].join(':');if(!opportunityCache.has(key))opportunityCache.set(key,listingOpportunity(row,snapshot.market,snapshot.marketNow??snapshot.now));return opportunityCache.get(key);};
    let actual=[...original.values()],cost=0,remainingSlots=snapshot.slots,steps=[],byWallet=new Map(),eligibleGive=false,usefulTarget=false,affordable=false,protectedGive=false;
    try{
      // Greedily choose highest incremental useful gain; the executor independently
      // re-reads this proof after each actual transaction, never blindly chains it.
      for(const kind of ['instant','post'])while(steps.length<maxSteps&&(kind!=='post'||remainingSlots>0)){
        const held=new Set(actual.map(m=>m.uid)),counts=countsOf(actual);
        const current=inv.create({...source,mons:[...actual,...promises]}),safeLoss=new Map(),gains=new Map();
        let realStock;
        const candidates=[];
        for(const row of baseOptions){
          const count=counts.get(row.give)||0,mon=original.get(row.uid),single=count===1;
          if(row.kind!==kind||!held.has(row.uid)||!count||!(quota.get(row.tier)>0)||(kind==='instant'&&usedOffers.has(row.offerId)))continue;
          if(single&&!(row.tier===0&&mon?.lowSingleton===true&&source.dex[row.give]?.shiny&&root.PCG_TRADE_SINGLETON?.lowFamily(row.give)&&mon.importantSupport!==true&&row.valueLabel==='低价值重复')){protectedGive=true;continue;}
          eligibleGive=true;
          if(activeFamilies.has(family(row.receive))||occupiedReceive.has(row.receive)||recommendation&&!initial(row.receive))continue;
          if(!gains.has(row.receive))gains.set(row.receive,{gain:current.gain(row.receive),bonusGain:current.bonusGain(row.receive)});
          const {gain,bonusGain}=gains.get(row.receive);
          if(!integer(gain)||!ni(bonusGain)||(!allDex||automatic||recommendation)&&!bonusGain)continue; usefulTarget=true;
          if(row.fee>budget-cost||row.fee>wallets.get(row.walletKey))continue;affordable=true;
          if(!safeLoss.has(row.give)){
            realStock ||= promises.length ? inv.create({...source,mons:actual}) : current;
            safeLoss.set(row.give,realStock.safeRemoveOne(row.give)===true);
          }
          if(!safeLoss.get(row.give)){protectedGive=true;continue;}
          const stockMode=single?'singleton':'duplicate',giveRank=single?2:row.valueLabel==='低价值重复'?0:row.valueLabel==='高潜力重复'?3:1;
          candidates.push({...row,gain,bonusGain,stockMode,giveRank,...((automatic||recommendation)&&kind==='post'?{opportunity:opportunity(row)}:{}),valueLabel:single?'低价值单闪':row.valueLabel});
        }
        const comparable=(automatic||recommendation)&&kind==='post'&&candidates.every(row=>row.opportunity!=null);
        candidates.sort((a,b)=>((automatic||recommendation)&&kind==='post'?compareOpportunity(a,b,comparable):0)||b.bonusGain-a.bonusGain||b.gain-a.gain||((automatic||recommendation)?a.fee-b.fee:0)||a.giveRank-b.giveRank||(kind==='post'?Number(b.matchSure===true)-Number(a.matchSure===true):0)||a.fee-b.fee||(kind==='post'?(b.demand??0)-(a.demand??0)||(a.demandMinutes??0)-(b.demandMinutes??0):0)||a.valueScore-b.valueScore||
          a.want-b.want||a.uid.localeCompare(b.uid)||String(a.offerId??'').localeCompare(String(b.offerId??'')));
        const next=candidates[0];if(!next)break;
        steps.push(next);actual=actual.filter(m=>m.uid!==next.uid);promised(next.receive);
        quota.set(next.tier,quota.get(next.tier)-1);wallets.set(next.walletKey,wallets.get(next.walletKey)-next.fee);
        byWallet.set(next.walletKey,(byWallet.get(next.walletKey)||0)+next.fee);cost+=next.fee;
        if(kind==='instant')usedOffers.add(next.offerId);else remainingSlots--;
      }
    }catch{return empty('库存边际收益或进化价值待核实');}
    const reason=steps.length?'已核实可补图鉴的安全交换':![...quota.values()].some(n=>n>0)?'今日交换额度已用尽或待核实':
      !snapshot.immediate.length&&!snapshot.slots?'挂单空位已满':!eligibleGive?(snapshot.safeGiveCount===0||protectedGive||baseOptions.length?'没有可安全换出的重复闪或低价值单闪':snapshot.usefulTargetCount===0?'暂无未补图鉴目标':'暂无可核实的安全匹配'):!usefulTarget?(recommendation?'暂无可增加属性的初始阶段异色目标':automatic?'暂无可增加属性的异色交换':'暂无未补图鉴目标'):!affordable?'检查费用上限和地区余额':'没有可安全换出的重复闪或低价值单闪';
    return {ready:true,reason,scope:snapshot.scope,day:snapshot.day,steps,cost,byWallet:Object.fromEntries(byWallet),
      remainingQuotas:[0,1,2].map(tier=>({tier,available:quota.get(tier)??null})),remainingSlots};
  }
  function listingOpportunity(job,market,now){
    const c=market?.listing,d=job?.demand,H=3600000,M=60000,num=(n,l,h)=>Number.isFinite(n)&&n>=l&&n<=h,read=v=>Array.isArray(v)?v[d]:v;
    if(c?.verified!==true||![1,2,3].includes(d)||!num(now,1,Number.MAX_SAFE_INTEGER)||!num(c.life,6,360)||!num(c.jitter,0,.95)||!num(job.demandMinutes,.001,1440))return null;
    const tick=read(c.tick),min=read(c.min),slow=read(c.slow),first=read(c.first),floor=read(c.floor),target=read(c.target);
    if(!num(tick,.1,1440)||!num(min,0,1440)||!num(slow,.01,100)||!num(first,0,1)||!num(floor,0,1)||!num(c.decay,0,1)||!num(target,0,1440)||!num(c.after,0,1))return null;
    const start=Math.floor(now/H)*H,rows=new Map(),cutoff=now+(c.life-5)*M;
    for(const [i,r] of [market,...(Array.isArray(market.future)?market.future.slice(0,6):[])].entries()){
      if(r?.start!==start+i*H||!num(r.speed,.01,10))break;rows.set(r.start,r.speed);
    }
    if(!rows.has(Math.floor(cutoff/H)*H))return null;
    const samples=[];
    // Three deterministic jitter scenarios, using the native per-attempt matching
    // weights. Independent-draw model for relative ranking, NOT an actual forecast.
    for(const jitter of [-1,0,1]){
      let t=now,survival=1,occupied=0,done=false;
      const guarantee=job.matchSure===true?Math.min(cutoff,target?now+target*M:cutoff):Infinity;
      for(let i=0;i<1000;i++){
        const speed=rows.get(Math.floor(t/H)*H);if(!speed)return null;
        t+=(i===0?Math.max(min,job.demandMinutes*slow)*(1+jitter*c.jitter)||tick:tick)*M/speed;
        if(t>guarantee){occupied+=survival*(guarantee-now)/M;survival=0;done=true;break;}
        if(t>cutoff){occupied+=survival*c.life;done=true;break;}
        const chance=Math.max(floor,first*c.decay**i)*(target&&t>now+target*M?c.after:1);
        occupied+=survival*chance*(t-now)/M;survival*=1-chance;
      }
      if(!done)return null;samples.push({chance:1-survival,occupied});
    }
    return {chanceLow:Math.min(...samples.map(x=>x.chance)),chanceHigh:Math.max(...samples.map(x=>x.chance)),occupied:Math.max(...samples.map(x=>x.occupied))};
  }
  function compareOpportunity(a,b,model=true){
    const sure=Number(b.matchSure===true)-Number(a.matchSure===true);if(sure)return sure;
    const x=a.opportunity,y=b.opportunity;
    if(model&&x&&y){
      // Meaningful scenario differences dominate expendable-stock preference.
      // Bucket near ties to avoid false precision and preserve transitive ordering.
      const score=(r,o)=>Math.floor(r.bonusGain*o.chanceLow*10+1e-8);
      const r=score(b,y)-score(a,x)||Math.floor(y.chanceLow*10+1e-8)-Math.floor(x.chanceLow*10+1e-8)||Math.floor(x.occupied/20)-Math.floor(y.occupied/20);
      if(r)return r;
      return 0;
    }
    return (b.demand??0)-(a.demand??0)||Math.floor((a.demandMinutes??Infinity)/5)-Math.floor((b.demandMinutes??Infinity)/5);
  }
  // Compare complete fixed-duration listing windows, not the current hour alone.
  // No offer ID, random draw, spend, save or game action takes part in this calculation.
  const H=3600000,M=60000,policies=['smart','now','active'];
  function listingTime({policy,job,market,now,resetAt,firstWait,verified}={}){
    const go=reason=>({wait:false,reason}),later=(at,reason)=>({wait:true,at,reason});
    if(!policies.includes(policy)||policy==='now')return go('立即挂单');
    if(job?.kind!=='post')return go('仅对新推荐挂单择时');
    if(job.matchSure===true||job.demand===3)return go(job.matchSure?'保底匹配，立即挂单':'高需求，优先挂单');
    if(!Number.isFinite(now)||!Number.isFinite(resetAt)||resetAt<=now)return policy==='active'?later(null,'等待游戏时钟确认'):go('时钟未核实，按原方式挂单');
    const deadline=resetAt-10*M,end=Math.min(deadline,(firstWait||now)+90*M);
    if(now>=deadline)return go('即将每日重置，不再等待');
    const valid=r=>Number.isSafeInteger(r?.start)&&Number.isInteger(r.level)&&r.level>=0&&r.level<=3&&Number.isFinite(r.speed)&&r.speed>0&&r.speed<=10;
    const start=Math.floor(now/H)*H,rows=new Map();
    if(valid(market)&&market.start===start&&market.end===start+H){
      rows.set(start,market);
      for(const [i,r] of (Array.isArray(market.future)?market.future.slice(0,6):[]).entries()){
        if(!valid(r)||r.start!==start+(i+1)*H)break;rows.set(r.start,r);
      }
    }
    const current=rows.get(start),future=[...rows.values()].slice(1);
    if(policy==='active'){
      if(current?.level>=2)return go('当前市场活跃，立即挂单');
      const next=future.find(r=>r.level>=2);
      return later(Math.min(next?.start??(start+H),deadline),current?'等待活跃市场':'氛围未核实，等待重查');
    }
    if(now>=end)return go('已达到本轮等待上限，立即挂单');
    if(!current||verified!==true)return go('择时数据未核实，按原方式挂单');
    if(current.level===3)return go('当前市场火爆，立即挂单');
    const c=market.listing,d=job.demand,read=v=>Array.isArray(v)?v[d]:v,between=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
    if(!c||![1,2].includes(d)||!between(c.life,6,360)||!between(c.jitter,0,.95)||!between(job.demandMinutes,.001,1440))return go('有效期或需求未核实，按原方式挂单');
    const tick=read(c.tick),min=read(c.min),slow=read(c.slow),first=read(c.first),floor=read(c.floor),target=read(c.target);
    if(!between(tick,.1,1440)||!between(min,0,1440)||!between(slow,.01,100)||!between(first,0,1)||!between(floor,0,1)||!between(c.decay,0,1)||!between(target,0,1440)||!between(c.after,0,1))return go('匹配规则未核实，按原方式挂单');
    // Sum each tick's native opportunity weight; this is NOT a probability of sale.
    // Cutoff is 5 minutes before native expiry. Re-read speed at each tick's start;
    // native first-tick jitter is unknown before posting, so require agreement
    // across five scenarios (including both endpoints), without predicting an RNG roll.
    function window(at,j){
      const cutoff=at+(c.life-5)*M;
      if(!rows.has(Math.floor(cutoff/H)*H))return null;
      let t=at,count=0,weight=0;
      for(let i=0;i<1000;i++){
        const r=rows.get(Math.floor(t/H)*H);if(!r)return null;
        t+=(i===0?Math.max(min,job.demandMinutes*slow)*(1+j*c.jitter)||tick:tick)*M/r.speed;
        if(t>cutoff)return {count,weight};
        count++;weight+=Math.max(floor,first*c.decay**i)*(target&&t>at+target*M?c.after:1);
      }
      return null;
    }
    const jit=[-1,-.5,0,.5,1],base=jit.map(j=>window(now,j));
    if(base.some(x=>!x))return go('整段市场预报不足，按原方式挂单');
    let best=null,bestGain=0;
    for(const r of future){
      if(r.start>=end||r.level<=current.level)continue;
      const later=jit.map(j=>window(r.start,j));if(later.some(x=>!x))continue;
      // Waiting costs player time: require >=2 extra attempts and a material gain
      // in each scenario, increasing the hurdle as the wait approaches 90 min.
      const minCount=Math.min(...later.map((x,i)=>x.count-base[i].count));
      const gain=Math.min(...later.map((x,i)=>(x.weight-base[i].weight)/Math.max(.01,base[i].weight)));
      if(minCount>=2&&gain>.10+(r.start-now)/H*.12&&gain>bestGain){best=r;bestGain=gain;}
    }
    return best?later(best.start,'稍后挂单的整段有效期有更多匹配机会'):go('现在挂单也享受后续氛围，无需等待');
  }
  root.PCG_TRADE_PLAN={account,project,filter,batch,speciesValue,listingTime,listingOpportunity,compareOpportunity};
})(typeof window==='undefined'?globalThis:window);
