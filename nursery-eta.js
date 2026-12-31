// Pure read-only ETA simulation of native pensionTick and family candy distribution.
// No native mutation functions are called, and no account data is retained.
(function(root){
'use strict';
const PERIOD=300000, OFFLINE=28800000, MAX_WORK=1200000, MAX_CYCLES=1051200; // bounded at ten years
const int=n=>Number.isSafeInteger(n)&&n>=0;
const pos=n=>int(n)&&n>0;
const uid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
const finite=n=>Number.isFinite(n)&&n>=0;
const rowValid=m=>uid(m?.uid)&&pos(m.family)&&pos(m.level)&&m.level<=100&&finite(m.xp)&&m.xp<=Number.MAX_SAFE_INTEGER&&pos(m.cap)&&m.cap<=100&&int(m.rank)&&m.rank<=5&&typeof m.lent==='boolean';
const rateValid=t=>Array.isArray(t)&&t.length>100&&t.slice(1,100).every(pos);
const fallback=(state='unknown',cap=null,eta=null)=>({trainingState:state,trainingCap:cap,trainingEtaMs:eta});
function calculate({time,tick,clockSure,period,offlineMs,candyXp,xpByRank,groups,modern=false}){
  const result=new Map();
  if(!Array.isArray(groups)||groups.length>4)return result;
  for(const group of groups){
    if(!Array.isArray(group?.sources))continue;
    for(const s of group.sources)if(uid(s?.uid))result.set(s.uid,fallback(s.ditto===true?'ditto':'unknown'));
    if(!Array.isArray(group.members)||group.members.length>5000||group.members.some(m=>!rowValid(m))||new Set(group.members.map(m=>m.uid)).size!==group.members.length||
      group.sources.length>4||group.sources.some(s=>!uid(s?.uid)||!pos(s.family)||typeof s.ditto!=='boolean'||typeof s.shiny!=='boolean'||!finite(s.candyMs))||
      new Set(group.sources.map(s=>s.uid)).size!==group.sources.length)continue;
    const members=new Map(group.members.map(m=>[m.uid,m]));
    for(const s of group.sources){
      const m=members.get(s.uid);
      if(!m||m.family!==s.family)continue;
      result.set(s.uid,s.ditto?fallback('ditto',m.cap):m.level===100?fallback('max',m.cap,0):m.cap<100?fallback('cap',m.cap):fallback('unknown',m.cap));
    }
    if(clockSure!==true||!int(time)||!int(tick)||period!==PERIOD||offlineMs!==OFFLINE||!rateValid(candyXp)||!Array.isArray(xpByRank))continue;
    for(const family of new Set(group.sources.filter(s=>!s.ditto).map(s=>s.family))){
      const sources=group.sources.filter(s=>s.family===family&&!s.ditto),rows=group.members.filter(m=>m.family===family);
      const targets=new Set(sources.filter(s=>result.get(s.uid)?.trainingState==='unknown').map(s=>s.uid));
      if(!targets.size||!rows.length||rows.some(m=>!rateValid(xpByRank[m.rank]))||sources.some(s=>members.get(s.uid)?.family!==family))continue;
      // A source remains a donor even at its level cap. Lent rows remain in the native
      // denominator but receive no experience, matching gainXp's early return.
      const cohort=new Map(),sim=[];
      for(const m of rows){
        const key=JSON.stringify([m.level,m.xp,m.cap,m.rank,m.lent]),target=targets.has(m.uid)&&!m.lent;
        if(!target&&cohort.has(key))cohort.get(key).count++;
        else {const r={...m,count:1,target:target?m.uid:null};sim.push(r);if(!target)cohort.set(key,r);}
      }
      let work=0,valid=true,remaining=sim.filter(r=>r.target).length;
      const award=(amount,at)=>{
        if((work+=sim.length)>MAX_WORK||!(modern?finite(amount)&&amount>0:pos(amount))){valid=false;return;}
        const divisor=sim.reduce((n,r)=>n+(r.level<r.cap?r.count:0),0);
        if(!divisor)return;
        for(const r of sim){
          if(r.level>=r.cap||r.lent)continue;
          const amountXp=Math.round(candyXp[r.level]*amount/divisor);
          if(!int(amountXp)||!Number.isSafeInteger(r.xp+amountXp)){valid=false;return;}
          r.xp+=amountXp;
          while(r.level<r.cap&&r.xp>=xpByRank[r.rank][r.level]){
            if(++work>MAX_WORK){valid=false;return;}
            r.xp-=xpByRank[r.rank][r.level];r.level++;
          }
          if(r.level>=r.cap)r.xp=0;
          if(r.target&&r.level===100){
            result.set(r.target,fallback('estimate',r.cap,Math.ceil(at)));r.target=null;remaining--;
          }
        }
      };
      // Native pensionTick performs the existing offline interval as a single batch
      // per resident, in resident order, with elapsed capped at 8 hours.
      const effectiveTick=tick===0||tick>time+PERIOD?time:tick;
      const backlog=Math.min(offlineMs,Math.max(0,time-effectiveTick)),delay=Math.max(0,effectiveTick-time);
      const events=[],pending=[];
      for(let i=0;i<sources.length;i++){
        const s=sources[i],acc=s.candyMs+backlog,n=Math.floor(acc/period),mult=modern?s.mult:s.shiny?10:1;
        if(!int(n)||!finite(acc)||!finite(mult)||mult<=0||(!backlog&&n)){valid=false;break;}
        if(n){if(modern)pending.push({n,mult});else award(n*mult,0);}
        if(!valid)break;
        const phase=period-(acc-n*period);
        if(!(phase>0&&phase<=period)){valid=false;break;}
        events.push({phase,mult,order:i});
      }
      // 新版按每颗糖交错结算，不能用旧版每只一次性积压批次模拟。
      if(modern)for(let i=0;valid&&pending.some(x=>x.n>i);i++)for(const x of pending)if(x.n>i)award(x.mult,0);
      if(!valid)continue;
      events.sort((a,b)=>a.phase-b.phase||a.order-b.order);
      let start=delay,cycles=0;
      while(valid&&remaining&&cycles<MAX_CYCLES){
        if((work+=sim.length)>MAX_WORK)break;
        const divisor=sim.reduce((n,r)=>n+(r.level<r.cap?r.count:0),0);
        if(!divisor)break;
        let first=Infinity;
        const perCycle=[];
        // Skip entire periods only if no row reaches its next level during them.
        // This keeps denominator and per-row rounded awards exactly constant.
        for(const r of sim){
          if(r.level>=r.cap||r.lent){perCycle.push(0);continue;}
          const gain=events.reduce((n,e)=>n+Math.round(candyXp[r.level]*e.mult/divisor),0);
          if(!int(gain)){valid=false;break;}
          perCycle.push(gain);
          const left=xpByRank[r.rank][r.level]-r.xp;
          if(left<=0)first=Math.min(first,1);
          else if(gain>0)first=Math.min(first,Math.max(1,Math.ceil(left/gain)));
        }
        if(!valid||!Number.isFinite(first))break;
        const skip=Math.min(first-1,MAX_CYCLES-cycles-1);
        if(skip){
          for(let i=0;i<sim.length;i++){
            const xp=sim[i].xp+perCycle[i]*skip;
            if(!Number.isSafeInteger(xp)){valid=false;break;}sim[i].xp=xp;
          }
          if(!valid)break;
          start+=skip*period;cycles+=skip;
        }
        for(const e of events){award(e.mult,start+e.phase);if(!valid||!remaining)break;}
        start+=period;cycles++;
      }
    }
  }
  return result;
}
function project(save,game,config,time,clockSure,modernVerified=false){
  const p=save?.pension,cfg=config?.PENSION,unknown=new Map(),modern=modernVerified&&cfg?.SHINY_CANDY_MULT===5,layout=modern?supportLayout(p,cfg):null,guests=layout?.guests??p?.mons;
  if(!Array.isArray(guests)||guests.length>4||modern&&!layout)return unknown;
  for(const x of guests)if(uid(x?.mon?.uid)){
    const m=x.mon;
    let cap=null;try{const value=game.capFor?.(m);if(pos(value)&&value<=100)cap=value;}catch{/* unknown */}
    unknown.set(m.uid,m.id===game?.DITTO?fallback('ditto',cap):m.level===100?fallback('max',cap,0):cap!==null&&cap<100?fallback('cap',cap):fallback('unknown',cap));
  }
  // No simulator or PC collection needed when every resident already has a definitive non-estimate.
  if(![...unknown.values()].some(r=>r.trainingState==='unknown'))return unknown;
  if(clockSure!==true||!int(time)||!int(p.tick??0)||cfg?.CANDY_MIN!==5||cfg.OFFLINE_MS!==OFFLINE||cfg.SHINY_CANDY_MULT!==(modern?5:10)||modern&&(typeof game.supportXp!=='function'||(p.prep?.away??0)>0)||
    config?.CANDY_LEVEL_SHARE!==3||config?.OFFLINE_MAX_LEVELS!==Infinity||
    ['capFor','groupOf','collection','candyFamily','levelXp','xpForNext','rankOf'].some(k=>typeof game?.[k]!=='function'))return unknown;
  try{
    const quantities=new Map();
    if(guests.filter(x=>x?.mon?.id===game.DITTO).length>1)return unknown;
    for(const x of guests){
      const m=x?.mon;if(!uid(m?.uid)||!finite(x.candy)||!pos(m.id)||typeof m.shiny!=='boolean')return unknown;
      const key=game.groupOf(m.reg),family=game.candyFamily(m.id);
      if(!['all','from','to'].includes(key)||!pos(family))return unknown;
      if(!quantities.has(key))quantities.set(key,{reg:m.reg,sources:[],members:[]});
      const boost=modern?game.supportXp(m):0;if(!finite(boost)||boost>4)return unknown;
      quantities.get(key).sources.push({uid:m.uid,family,ditto:m.id===game.DITTO,shiny:m.shiny,candyMs:x.candy,...(modern?{mult:(m.shiny?5:1)*(1+boost)}:{})});
    }
    const ranks=new Set(),allUids=new Set();
    for(const [key,g] of quantities){
      const collection=game.collection(g.reg);
      if(!Array.isArray(collection)||collection.length>5000)return unknown;
      const needed=new Set(g.sources.map(s=>s.family));
      for(const m of collection){
        const family=game.candyFamily(m?.id);
        if(!needed.has(family))continue;
        if(!uid(m.uid)||allUids.has(m.uid)||game.groupOf(m.reg)!==key)return unknown;
        allUids.add(m.uid);
        const rank=game.rankOf(m),cap=game.capFor(m);
        const row={uid:m.uid,family,level:m.level,xp:m.xp,cap,rank,lent:!!m.lent};
        if(!rowValid(row))return unknown;
        ranks.add(rank);g.members.push(row);
      }
      if(g.sources.some(s=>!g.members.some(r=>r.uid===s.uid&&r.family===s.family)))return unknown;
    }
    // Native xpForNext depends on the current region and the supplied rank only;
    // these pure calls are projected before simulating any changed level or XP.
    const candyXp=Array.from({length:101},(_,lv)=>lv?Math.round(game.levelXp(lv)*config.CANDY_LEVEL_SHARE):0);
    const xpByRank=Array.from({length:6},(_,rank)=>ranks.has(rank)?Array.from({length:101},(_,lv)=>lv?game.xpForNext(lv,{rank}):0):null);
    const estimated=calculate({time,tick:p.tick??0,clockSure,period:PERIOD,offlineMs:OFFLINE,candyXp,xpByRank,groups:[...quantities.values()],modern});
    for(const [id,v] of estimated)unknown.set(id,v);
    return unknown;
  }catch{return unknown;}
}
// 0.6.40 训练位/辅助位独立，历史购位、等级解锁、已占位取最大值；只读，不调用会迁移积分的 penLevel。
function supportLayout(p,cfg){
  if(cfg?.SLOTS!==4||cfg?.INCUBATOR!==4||cfg?.SUPPORT!==2||cfg?.HATCH_MIN!==270||!Array.isArray(cfg.LEVELS)||
    cfg.LEVELS.length!==7||!cfg.LEVELS.every((row,i)=>Array.isArray(row)&&row.length===2&&pos(row[0])&&(!i||row[0]>cfg.LEVELS[i-1][0])&&['slots','eggs','support'].includes(row[1]))||
    !Array.isArray(p?.mons)||!Array.isArray(p.eggs)||!int(p.pts??0)||p.mons.some(x=>!uid(x?.mon?.uid))||
    new Set(p.mons.map(x=>x.mon.uid)).size!==p.mons.length)return null;
  const guests=p.mons.filter(x=>!x.sup),supports=p.mons.filter(x=>x.sup&&!x.lay);
  const layers=p.mons.filter(x=>x.lay);
  if(layers.length>1||layers.some(x=>!x.sup||x.mon.id!==132))return null;
  const layer=layers[0]||null;
  const open=(key,max,len)=>{const n=p.open?.[key]??1;return pos(n)&&len<=max?Math.min(max,Math.max(n,1+cfg.LEVELS.filter(([points,kind])=>kind===key&&(p.pts??0)>=points).length,len)):null;};
  const slots=open('slots',4,guests.length),incubator=open('eggs',4,p.eggs.length),supportSlots=open('support',2,supports.length);
  return slots&&incubator&&supportSlots?{slots,incubator,supportSlots,guests,supports,...(layer?{layer}:{})}:null;
}
const api={calculate,project,supportLayout};root.PCG_NURSERY_ETA=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
