// 辅助策略仅在明确名单与亲代保护边界内建议训练组合；不执行调度。
function nurseryWishStrategy(T,args,guests,prize) {
  const g=T.Game,s=g.S,slots=g.penOpen('slots');
  const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
  const ids=Array.isArray(args.training)?args.training.slice(0,128):[];
  const input=Array.isArray(args.trainingTargets)?args.trainingTargets.slice(0,128):[];
  const allowed=new Set(ids),targets=new Map(input.filter(x=>typeof x?.uid==='string'&&allowed.has(x.uid)&&integer(x.target,1,100)).map(x=>[x.uid,x.target]));
  const parentKnown=Array.isArray(args.parentUids)&&args.parentUids.length<=128&&args.parentUids.every(x=>typeof x==='string');
  const parents=new Set(parentKnown?args.parentUids:[]),amount=prize.key==='levels'&&integer(prize.n,1,100)?prize.n:0;
  if(!integer(slots,1,4)||guests.length>slots||typeof T.FORMS?.single!=='function')return {available:false,reason:'原生训练容量待核实'};
  const order=new Map(ids.map((uid,i)=>[uid,i]));
  const single=m=>T.FORMS.single(m.id),dittoActive=typeof g.pensionHasDitto==='function'?g.pensionHasDitto():null;
  const membership=m=>m.lent?'外借中':s.team.includes(m.uid)?'队伍中':g.godOut(m)?'远征中':g.roadLast(m.uid)?'冒险中':null;
  const describe=(m,current,reason=null,protectedMember=false)=>{
    const cap=g.capFor(m);if(!integer(cap,1,100))throw Error('训练等级上限待核实');
    const target=targets.get(m.uid)??null,after=m.lent?m.level:Math.max(m.level,Math.min(cap,m.level+amount));
    return {uid:m.uid,id:m.id,level:m.level,after,cap,target,current,protected:protectedMember,locked:protectedMember,
      reason,graduates:target!==null&&m.level<target&&after>=target,gain:after-m.level,shiny:!!m.shiny,reg:m.reg,rank:m.rank??0,lent:!!m.lent,
      order:order.get(m.uid)??128,singleGroup:single(m),hold:g.supportLeft(m.uid),eligible:current||!reason,canLay:typeof g.canLay==='function'?g.canLay(m):null,declaredParent:parents.has(m.uid)};
  };
  const present=new Map(guests.map(r=>[r.mon.uid,r.mon])),stock=new Map(s.mons.map(m=>[m.uid,m]));
  const support=new Map(s.pension.mons.filter(r=>r.sup).map(r=>[r.mon.uid,r.mon]));
  // 在位但非明确名单、亲代以及原生不可用成员不可建议撤出；未知亲代名单时连候补调度建议也禁用。
  const current=guests.map(({mon:m})=>{
    const reason=!parentKnown?'亲代名单待核对':parents.has(m.uid)?'繁育亲代，保留':!targets.has(m.uid)?'非训练名单或目标待核对，保留':membership(m);
    return describe(m,true,reason,!!reason);
  });
  const excluded=[],basisStock=[];
  for(const uid of allowed){
    if(present.has(uid))continue;
    const m=stock.get(uid)||support.get(uid);
    if(!m){excluded.push({uid,reason:'不在可核实的电脑或训练位',blocked:true});continue;}
    let reason=!targets.has(uid)?'训练目标待核对':!parentKnown?'亲代名单待核对':parents.has(uid)?'繁育亲代，保留':support.has(uid)?'当前辅助位，保留':membership(m);
    if(!reason&&m.id===g.DITTO)reason='百变怪不加入普通训练名单';
    if(!reason&&g.getMon(uid)!==m)reason='原生库存身份待核对';
    const group=single(m);
    if(!reason&&group&&s.pension.mons.some(r=>r.mon.uid!==uid&&single(r.mon)===group))reason='与在位成员的唯一形态冲突';
    const row=describe(m,false,reason,!!reason);
    if(!reason)basisStock.push(row);
    if(!reason&&row.target!==null&&row.level>=row.target)reason='已达训练目标';
    if(!reason&&row.gain<=0)reason=amount?'本次没有等级收益':'下次祈愿不是升级';
    if(reason){excluded.push({...row,reason,blocked:true});continue;}
  }
  const basis=[...current,...basisStock];
  const shared=globalThis.PCG_NURSERY_STRATEGY_PLAN;
  const graduate=shared?.recommend(basis,slots,parentKnown,dittoActive,'graduate',amount),gain=shared?.recommend(basis,slots,parentKnown,dittoActive,'gain',amount);
  if(!graduate||!gain)return {available:false,reason:'策略基准待核实'};
  return {available:true,slots,amount,parentKnown,dittoActive,current,basis,excluded,graduate,gain};
}
// 游戏副本中的只读分析；预测不得入驻、许愿、领奖或写主存档。
function nurserySupportPreview(T, args = {}) {
  const g = T.Game, s = g.S, cfg = T.CONFIG?.PENSION;
  const reject = () => { throw Error('当前培育屋辅助规则或存档待核实'); };
  const integer = (x, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(x) && x >= min && x <= max;
  const horizon=args.horizon===undefined?20:args.horizon;
  if(!integer(horizon,1,100))reject();
  const daily = typeof g.wishMon === 'function' && typeof g.wishRank === 'function' && typeof g.wishLeft === 'function';
  if ((!daily && !cfg?.SUPPORTS?.wish) || !Array.isArray(s?.pension?.mons) || !Array.isArray(s.mons) ||
      !Array.isArray(s.team) || !T.Tower?.eggList || !T.Underground?.giveGeode ||
      ['supportKey','supportRank','supportFor','supportBlock','supportLeft','penOpen',daily?'wishLeft':'penWish','wishGifts','fixedRoll','capFor','roadLast','godOut','sandbox'].some(k => typeof g[k] !== 'function')) reject();
  const p = s.pension, entries = p.mons, residents = entries.filter(r => !r.sup), helpers = entries.filter(r => r.sup && !r.lay);
  const slots = g.penOpen('support'), now = g.time();
  if (!integer(slots,0,2) || helpers.length > slots || residents.length > 4 || !integer(now,1)) reject();
  const all = [...s.mons,...entries.map(r => r.mon)];
  if (all.some(m => !m || typeof m.uid !== 'string' || !integer(m.id,1) || !integer(m.level,1,100)) ||
      new Set(all.map(m => m.uid)).size !== all.length) reject();
  const wishMon = daily ? g.wishMon() : null;
  const keyOf = m => daily ? g.supportOf(m) : g.supportKey(m.id);
  function effect(m, group) {
    const key=keyOf(m),rank=g.supportRank(m),spec=cfg.SUPPORTS[key];
    if(!spec)return {key:null,rank,value:null,inactive:'当前效果未开放或规则待核实'};
    const value=g.supportFor(m.id,rank);let inactive='';
    const other=group.filter(r=>r.mon.uid!==m.uid);
    if(key==='eggs'&&!m.shiny)inactive='可以繁育，只有异色百变怪才有蛋闪倍率';
    if(key==='lift'&&!other.some(r=>g.supportLift(r.mon)>0))inactive='没有可强化的辅助';
    if(key==='copy'&&!g.supportCopy(group.find(r=>r.mon.uid===m.uid)))inactive='没有可复制的辅助';
    if(key==='spare'&&!other.some(r=>keyOf(r.mon)==='eggs'))inactive='需百变怪同时在位';
    if(key==='polish'&&!other.some(r=>keyOf(r.mon)==='geode'))inactive='需晶洞辅助同时在位';
    const base=g.supportId(m.id);
    return {key,rank,value,inactive,base,boost:g.supportLift(m),hold:g.supportLeft(m.uid),cooldown:key==='wish'?g.penWish():null,
      twin:key==='hatch'?g.twinRate(rank):null,types:key==='typexp'?(spec.types||spec.of)?.[base]:null,
      berry:key==='seek'?g.supportAim(m.id):null,boosts:other.filter(r=>g.supportLift(r.mon)>0).map(r=>({id:r.mon.id,rank:g.supportRank(r.mon)}))};
  }
  const candidates = [...helpers.map(r=>r.mon),...s.mons.filter(m=>keyOf(m))];
  if (wishMon) candidates.push(wishMon);
  const result = {slots, current: helpers.map(r=>{
    const m=r.mon;
    return {id:m.id,uid:m.uid,...effect(m,helpers)};
  }), candidates:candidates.map(m=>({uid:m.uid,id:m.id,rank:m.rank||0,shiny:!!m.shiny})), variants:[]};
  const rankedWish=candidates.filter(m=>keyOf(m)==='wish').sort((a,b)=>Number(!!b.shiny)-Number(!!a.shiny)||g.supportRank(b,null)-g.supportRank(a,null)||String(a.uid).localeCompare(String(b.uid)));
  const selected=daily && (!args.uid || all.some(m=>m.uid===args.uid && m.id===385)) ? wishMon : args.uid ? candidates.find(m=>m.uid===args.uid) : rankedWish[0] || candidates[0];
  if (!selected) return result;
  const independent=daily && selected===wishMon;
  const key=independent?'wish':keyOf(selected), current=helpers.find(r=>r.mon.uid===selected.uid);
  result.uid=selected.uid;
  // 空位和两种换位分别核对；不暗中挑走正在工作的辅助。
  const choices=independent?[null]:current?[current]:[...(helpers.length<slots?[null]:[]),...helpers];
  for (const dest of choices) {
    const label=independent?'daily':current?'current':dest?dest.mon.uid:'free';
    const prerequisite=independent||current?'':selected.lent?'需先结束外借':s.team.includes(selected.uid)?'需先从队伍移出':g.roadLast(selected.uid)?'需先结束冒险':g.godOut(selected)?'需先结束远征':'';
    const block=independent||current?null:g.supportBlock(selected,dest);
    let replaceWait=0;
    if(block){
      // 仅隔离读取：留置决定什么时候能换，并不妨碍预知未来相容组合。
      const left=dest?g.supportLeft(dest.mon.uid):0;
      if(!Number.isFinite(left)||left<=0){result.variants.push({label,blocked:'原生辅助效果不相容，或当前入驻条件不满足'});continue;}
      const check=JSON.parse(JSON.stringify(s));
      const i=check.pension.mons.findIndex(r=>r.mon.uid===dest.mon.uid);
      if(i<0)reject();
      check.mons.push(check.pension.mons[i].mon);check.pension.mons.splice(i,1);
      const compatible=g.sandbox(check,()=>!g.supportBlock(g.S.mons.find(m=>m.uid===selected.uid),null));
      if(!compatible){result.variants.push({label,blocked:'即使留置结束，与另一在位辅助仍不相容'});continue;}
      replaceWait=left;
    }
    // 假设组合只组装在隔离副本内；不调用游戏的入驻/交换执行器。
    const copy=JSON.parse(JSON.stringify(s));
    if (!current && !independent) {
      const mon=copy.mons.find(m=>m.uid===selected.uid);
      copy.mons=copy.mons.filter(m=>m.uid!==selected.uid);
      copy.team=copy.team.filter(uid=>uid!==selected.uid);
      if(dest){const i=copy.pension.mons.findIndex(r=>r.mon.uid===dest.mon.uid);copy.mons.push(copy.pension.mons[i].mon);copy.pension.mons.splice(i,1);}
      copy.pension.mons.push({sup:1,mon,candy:0,at:now});
    }
    const projection=g.sandbox(copy,()=>{
      const h=g.S.pension.mons.filter(r=>r.sup&&!r.lay),m=independent?g.wishMon():h.find(r=>r.mon.uid===selected.uid).mon;
      const rank=independent?g.wishRank(m):g.supportRank(m);
      const v=independent ? {label,key,rank,boost:0,hold:0,daily:true} : {label,prerequisite,replaceWait,...effect(m,h)};
      if (key!=='wish') return v;
      // 原生倒计时会迁移旧记录，只在沙箱副本中调用，再读取迁移后的序号。
      const cooldown=independent?g.wishLeft():g.penWish();
      const count=(independent?g.S.wish?.n:g.S.pension.prep?.wishes)??0;
      if(!integer(count,0,Number.MAX_SAFE_INTEGER-horizon)||!integer(rank,0,6)) reject();
      const pool=g.wishGifts(rank), k=count+1;
      const rewardKeys=new Set(['levels','hatch','egg','geode','money','rare-candy','exp-candy-big','berry-sitrus','golden-razz-berry','belue-berry','starf-berry']);
      const validGift=x=>!!x&&rewardKeys.has(x.key)&&Number.isFinite(x.w)&&x.w>0&&
        integer(x.n,1)&&((x.key==='geode')?integer(x.t,0,3):x.t==null);
      if (!Array.isArray(pool)||!pool.length||pool.some(x=>!validGift(x))||
        !Number.isFinite(cooldown)||cooldown<0) reject();
      const total=pool.reduce((sum,x)=>sum+x.w,0);
      if(!Number.isFinite(total)||total<=0)reject();
      const project=(m,levels)=>{
        const cap=g.capFor(m);if(!integer(cap,1,100))reject();
        return {uid:m.uid,id:m.id,reg:m.reg,lent:!!m.lent,level:m.level,after:m.lent?m.level:Math.max(m.level,Math.min(cap,m.level+levels)),cap};
      };
      // 每行独立使用当前奖池、有效阶和当前成员，不累计前面奖励、不推进原生序号。
      const guests=g.S.pension.mons.filter(r=>!r.sup);
      v.basis=guests.map(r=>project(r.mon,0));
      // 蛋奖的物种由另一条固定子序列决定。使用当前原生奖池的原始顺序，每个方案只读一次。
      let eggPool=null;
      const eggMetadata=new Map();
      function eggForecast(seq){
        if(!eggPool){
          const list=T.Tower.eggList();
          if(!Array.isArray(list)||!list.length||list.length>3000||!list.every(id=>integer(id,1)&&g.DEX?.[id]))reject();
          eggPool=list.slice();
        }
        const draw=g.fixedRoll('wish',seq,1);
        if(!Number.isFinite(draw)||draw<0||draw>=1)reject();
        const eggId=eggPool[Math.floor(draw*eggPool.length)];
        if(eggMetadata.has(eggId))return eggMetadata.get(eggId);
        if(typeof g.nativeHome!=='function'||typeof g.homeHere!=='function'||typeof g.homeKey!=='function'||typeof g.isDup!=='function'||typeof T.FORMS?.regionOf!=='function'||typeof T.SPECIALS?.noShiny!=='function')reject();
        // 原生 va() -> Ut() 的实际归属与重复检查；不构造/领取真实个体，也不推进许愿序号。
        const eggHome=g.homeKey(T.FORMS.regionOf(eggId)||g.nativeHome(eggId,undefined)||g.homeHere());
        if(typeof eggHome!=='string'||!eggHome)reject();
        const eggShiny=!T.SPECIALS.noShiny(eggId),eggRegistered=!!g.S.dex?.[eggId]?.shiny;
        const eggDuplicate=g.isDup({id:eggId,shiny:eggShiny,reg:eggHome},eggHome);
        if(typeof eggDuplicate!=='boolean')reject();
        // 原生回执 isNew 指首次物种登记，不等同异色登记；重复转经验也不会点亮异色图鉴。
        const meta={eggId,eggHome,eggShiny,eggRegistered,eggDuplicate,eggNew:eggShiny&&!eggRegistered&&!eggDuplicate};
        eggMetadata.set(eggId,meta);return meta;
      }
      v.calendar=Array.from({length:horizon},(_,i)=>{
        const seq=k+i,draw=g.fixedRoll('wish',seq);
        if(!Number.isFinite(draw)||draw<0||draw>=1)reject();
        let threshold=draw*total;
        const prize=pool.find(x=>(threshold-=x.w)<0)||pool[0];
        const row={k:seq,prize:{key:prize.key,n:prize.n,t:prize.t}};
        if(prize.key==='egg')Object.assign(row.prize,eggForecast(seq));
        if(prize.key==='levels'){
          if(!integer(prize.n,1,100))reject();
          const members=guests.map(r=>project(r.mon,prize.n));
          row.delta=members.reduce((sum,m)=>sum+m.after-m.level,0);
          row.all100=row.delta>0&&members.every(m=>m.after===100);
        }
        return row;
      });
      const prize=v.calendar[0].prize;
      function hatchMetadata(gift){
        if(gift.key!=='hatch')return;
        if(typeof g.eggReady!=='function'||!Array.isArray(g.S.pension.eggs))reject();
        const waiting=g.S.pension.eggs.filter(e=>!g.eggReady(e));
        gift.hatchSlots=waiting.length;gift.hatchCount=waiting.reduce((n,e)=>n+1+Number(!!e.two),0);
      }
      hatchMetadata(prize);
      Object.assign(v,{k,cooldown,prize});
      if(args.strategy===true){
        try{
          v.strategy=nurseryWishStrategy(T,args,guests,prize);
          // 候补比克提尼仅为另一空辅助位的独立提示，不合并到当前策略或自动授权第二次入驻。
          if(!independent&&v.strategy.available&&!h.some(r=>keyOf(r.mon)==='lift')&&h.length<g.penOpen('support')){
            const lifts=g.S.mons.filter(a=>keyOf(a)==='lift'&&!a.lent&&!g.S.team.includes(a.uid)&&!g.roadLast(a.uid)&&!g.godOut(a)&&g.getMon(a.uid)===a&&!g.supportBlock(a,null))
              .sort((a,b)=>Number(!!b.shiny)-Number(!!a.shiny)||(b.rank||0)-(a.rank||0)||a.uid.localeCompare(b.uid));
            const lift=lifts[0];
            if(lift){
              const boost=g.supportFor(lift.id,g.supportRank(lift)),effectiveRank=rank+boost;
              if(integer(boost,1,6)&&integer(effectiveRank,0,6)){
                const alternative=g.wishGifts(effectiveRank);
                if(Array.isArray(alternative)&&alternative.length&&alternative.every(validGift)){
                  let threshold=g.fixedRoll('wish',k)*alternative.reduce((n,a)=>n+a.w,0);
                  const gift=alternative.find(a=>(threshold-=a.w)<0)||alternative[0],nextPrize={key:gift.key,n:gift.n,t:gift.t};
                  if(gift.key==='egg')Object.assign(nextPrize,eggForecast(k));
                  hatchMetadata(nextPrize);
                  v.strategy.victini={uid:lift.uid,id:lift.id,shiny:!!lift.shiny,rank:lift.rank??0,boost,effectiveRank,k,prize:nextPrize,requiresSeparateArrangement:true};
                }
              }
            }
          }
        }catch{if(!v.strategy)v.strategy={available:false,reason:'训练名单或原生策略资格待核对'};}
      }
      if(prize.key!=='levels')return v;
      v.members=guests.map(r=>project(r.mon,prize.n));
      const allowed=new Set(Array.isArray(args.training)?args.training.slice(0,128):[]);
      v.recommendBasis=g.S.mons.filter(a=>allowed.has(a.uid)&&!a.lent&&!g.S.team.includes(a.uid)&&!g.roadLast(a.uid)&&!g.godOut(a)&&g.supportKey(a.id)!=='eggs')
        .map(m=>project(m,prize.n));
      v.recommend=v.recommendBasis.filter(a=>a.after>a.level).sort((a,b)=>(b.after-b.level)-(a.after-a.level)).slice(0,4);
      return v;
    });
    result.variants.push(projection);
  }
  return result;
}
if(typeof module!=='undefined'&&module.exports)module.exports=nurserySupportPreview;
