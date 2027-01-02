// 今日行动提醒只读策略。消费当次已校验账号/游戏日的投影；不读取存档或启动任何自动操作。
(function(root){
  'use strict';
  const nat=n=>Number.isSafeInteger(n)&&n>=0;
  const positive=n=>nat(n)&&n>0;
  const idOK=n=>positive(n)&&n<=999999;
  const minute=60000,eventLead=60*minute;
  const label=(value,max=80)=>typeof value==='string'?value.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max):'';
  const keyOK=k=>typeof k==='string'&&/^[\w-]{1,64}$/.test(k);
  const compare=(a,b)=>a<b?-1:a>b?1:0;
  function build(model,overview){
    const now=model?.gameTime,day=model?.dayKey,v=overview||{};
    if(!positive(now)||typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return [];
    const byId=new Map();
    function add(id,target,text,priority,rank,deadline,speciesId){
      const row={id,target,text,priority,...(positive(deadline)?{deadline}:{}),...(idOK(speciesId)?{speciesId}:{})};
      // One target/reason, including repeated source rows. Prefer the earlier proven deadline.
      const prev=byId.get(id);
      if(!prev||(row.deadline??Infinity)<(prev.row.deadline??Infinity))byId.set(id,{row,rank});
    }
    const road=v.road||{},n=v.nursery||{};
    if(road.auto===true&&road.near===true&&road.needsReview!==true&&nat(road.remaining)&&idOK(road.id))
      add('road:near:'+road.id,'quick-road',(label(road.name,40)||'#'+road.id)+'还差 '+road.remaining+' 场，查看追踪',1,0,null,road.id);
    // needsReview must originate from a proved abnormal/recovery state, never from normal busy/pending or a manual stop.
    for(const [i,[obj,target,title]] of [[road,'quick-road','路闪追踪'],[v.offline,'quick-offline','离线神兽'],[n,'quick-nursery','培育屋']].entries()){
      if(obj?.needsReview===true)add(target+':review',target,title+'：'+(label(obj.reason)||'上次操作结果待核实'),2,i);
    }
    if(Array.isArray(v.legends?.events))for(const e of v.legends.events){
      if(!positive(e?.until)||e.until<=now||e.until-now>eventLead)continue;
      const arceus=e.kind==='arceus'&&(['capture','worldElite','worldChroma'].includes(e.phase)||['shield','secondShield'].includes(e.phase)&&positive(e.remaining));
      const mega=e.kind==='mega'&&idOK(e.boss)&&(['challenge','chroma'].includes(e.phase)||e.phase==='elite'&&positive(e.step)&&e.step<=5);
      if(!arceus&&!mega)continue;
      const mins=Math.ceil((e.until-now)/minute);
      const title=arceus?(e.phase==='shield'?'阿尔宙斯今日护盾挑战':e.phase==='secondShield'?'阿尔宙斯第二护盾挑战':e.phase==='worldElite'?'阿尔宙斯后续精英挑战':e.phase==='worldChroma'?'阿尔宙斯后续异色捕获':'阿尔宙斯捕获阶段'):'传说超级团体战';
      add('event:'+e.kind+':'+e.phase,'eventhub',title+'还剩 '+mins+' 分钟',3,arceus?0:1,e.until,arceus?e.boss||493:e.boss);
    }
    const under=Array.isArray(model.tasks)?model.tasks.find(r=>r?.id==='under'&&r.source==='live'&&r.freshness==='live'&&r.sourceDay===day):null;
    const rewards=under?.details;
    if(under&&!['locked','await-page','unknown','loading'].includes(under.state)&&nat(rewards?.waitingRewards)&&nat(rewards.previousRewards)){
      const count=rewards.waitingRewards+rewards.previousRewards;
      if(positive(count))add('under:reward','under','地下通道有 '+count+' 份奖励待领取',4,0);
    }
    if(n.collectEnabled===false&&n.pendingCollect!==true&&n.needsReview!==true&&positive(n.readyEggs)&&n.readyEggs<=4)
      add('nursery:eggs','quick-nursery','培育屋有 '+n.readyEggs+' 枚蛋待收取',4,1);
    const shortage=(r)=>keyOK(r?.key)&&nat(r.amount)&&nat(r.reserve)&&r.amount<=r.reserve;
    const stockText=r=>label(r.name,32)+(r.amount===0?'已用尽':'已达保留量');
    const supply=n.berryShortage;
    if(n.enabled===true&&n.needsReview!==true&&shortage(supply)&&label(supply.name,32))
      add('nursery:stock:'+supply.key,'quick-nursery',stockText(supply)+'，无法继续自动喂食',5,0);
    // Do not turn a bare stock count into a warning. Adapter proves current/soon due renewal is blocked by stock.
    if(Array.isArray(v.berry?.rows))for(const r of v.berry.rows){
      if(!keyOK(r?.key)||r.selected!==true||!label(r.name,32))continue;
      if(r.blocked===true){
        add('berry:proof:'+r.key,'quick-berry',label(r.name,32)+'：上次使用结果待核实',2,4);
      }else if(r.shortage===true&&shortage({...r,reserve:r.config?.reserve})){
        add('berry:stock:'+r.key,'quick-berry',stockText(r)+'，无法自动续吃',5,1,positive(r.until)&&r.until>now?r.until:null);
      }
    }
    // Fixed module order and stable entity key are independent of incoming array/inventory order.
    return [...byId.values()].sort((a,b)=>a.row.priority-b.row.priority||
      compare(a.row.deadline??Infinity,b.row.deadline??Infinity)||a.rank-b.rank||compare(a.row.id,b.row.id)).map(x=>x.row);
  }
  const api={build};root.PCG_TODAY_ALERTS=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
