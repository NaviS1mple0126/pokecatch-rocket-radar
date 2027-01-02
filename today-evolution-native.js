// Today read-only evolution opportunities. Native eligibility is authoritative; no item use or evolution action.
(function(root){
  'use strict';
  const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),nat=x=>Number.isSafeInteger(x)&&x>=0,pos=x=>nat(x)&&x>0;
  const uidOK=x=>typeof x==='string'&&/^[\w:-]{1,128}$/.test(x)&&!/^(?:f|c|t):/.test(x);
  const builds=new Set(['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417']); // reviewed Game.levelEvolution/itemEvolutions/evoScan implementations
  function ready(ns,s,build){
    const g=ns?.Game,config=ns?.CONFIG;
    // The actual evoBlocked implementation calls ownedMons -> pension(), which initializes missing pension.
    // Refuse that call if the native container is not already initialized.
    return (builds.has(build)||build==='evolution-native-live')&&g?.S===s&&ns.TabLock?.lost===false&&ns.Clock?.sure===true&&g.saveFailed!==true&&
      typeof g.inSandbox==='function'&&g.inSandbox()===false&&Array.isArray(s?.mons)&&s.mons.length<=20000&&
      obj(s.dex)&&Array.isArray(s.pension?.mons)&&obj(s.items)&&obj(config?.TIME_EVOLUTIONS)&&obj(ns.EVOLUTIONS)&&
      Array.isArray(ns?.FORMS?.LIST)&&typeof ns.FORMS.baseOf==='function'&&typeof ns.DAYTIME?.matches==='function'&&
      Array.isArray(ns.STORY?.REGIONS)&&['getMon','rankOf','evoScan','levelEvolution','itemEvolutions','itemCount','bagOk','shinyDexIds','shinyGot'].every(k=>typeof g[k]==='function');
  }
  const dexMissing=(s,id)=>{
    const d=s.dex[id];return d==null||obj(d)&&(d.shiny==null||d.shiny===false||d.shiny===0);
  };
  // 仅复算原生 capFor 在不链接地区时的上限；原生方法只更新派生 Map 缓存。
  // 不进入 gainXp/capped（后者会建立离线锚点）、不读取/消费任何培养资源。
  function ordinaryCap(ns,s,data){
    try{
      const story=ns.STORY,c=ns.CONFIG,adv=s.adv,chapters=story?.CHAPTERS,regions=story?.REGIONS;
      if(!obj(adv)||!nat(data(adv,'unlocked'))||!Array.isArray(data(adv,'badges'))||!adv.badges.every(x=>typeof x==='string')||
       !Array.isArray(chapters)||!chapters.length||chapters.length>2000||!Array.isArray(regions)||regions.length>128)return null;
      const limits=['MAX_LEVEL','LEAGUE_DONE_CAP','LEVEL_CAP_MARGIN','LEAGUE_CAP_MARGIN'].map(k=>data(c,k));
      if(!limits.every(nat)||!pos(limits[0])||limits[0]>100)return null;
      const [max,done,normal,league]=limits,byReg=new Map(),regionMap=new Map();
      for(const r of regions){
        if(!obj(r)||typeof data(r,'key')!=='string')continue;
        if(regionMap.has(r.key))return null;regionMap.set(r.key,r);
      }
      chapters.forEach((ch,i)=>{
        if(!obj(ch))throw Error('章节数据待核实');
        const reg=data(ch,'reg')||'kanto',r=regionMap.get(reg);
        if(typeof reg!=='string')throw Error('章节地区待核实');
        if(!r?.open||!data(r,'ace'))return;
        const ace=data(ch,'ace'),up=data(ch,'aceUp')??0,margin=data(ch,'capMargin'),isLeague=data(ch,'league'),steps=data(ch,'steps');
        if(ace!=null&&!pos(ace)||!Number.isSafeInteger(up)||margin!=null&&!nat(margin)||!Array.isArray(steps)||steps.length>1000)throw Error('章节上限待核实');
        const row={i,reg,ace,up,margin,isLeague:!!isLeague,steps};
        if(!byReg.has(reg))byReg.set(reg,[]);byReg.get(reg).push(row);
      });
      // 只在原生实际需要馆主/冠军条件时遍历路线节点；派生信息不跨查询缓存。
      const gyms=ch=>{
        if(ch.gyms)return ch.gyms;
        let any=false;const champions=[];
        for(const step of ch.steps){
          if(!obj(step))throw Error('馆主数据待核实');
          if(!any&&data(step,'kind')==='gym')any=true;
          if(data(step,'champion'))champions.push(data(step,'badge'));
        }
        return ch.gyms={any,champions};
      };
      for(const [reg,rows] of byReg){
        const r=regionMap.get(reg),ace=data(r||{},'ace');
        if(!ace)continue;if(!Array.isArray(ace)||ace.length!==2||!ace.every(nat))return null;
        let count=0;for(const ch of rows){ch.actualAce=ch.ace??ace[0]+ace[1]*count+ch.up;if(ch.ace==null)count++;}
      }
      const cap=ch=>{
        const n=ch.actualAce+(ch.margin??(ch.isLeague?league:normal));
        return ch.isLeague&&ch.margin==null&&!gyms(ch).champions.length?Math.min(n,Math.max(...byReg.get(ch.reg).filter(x=>x.isLeague).map(x=>x.actualAce))):n;
      };
      let top=0;
      for(const r of regions){
        if(!r.key||!r.open||!data(r,'ace'))continue;
        const rows=byReg.get(r.key);if(!rows?.length)return null;
        const all=!!data(r,'everyCap'),next=rows.at(-1).i<adv.unlocked?null:rows.find(ch=>ch.i>=adv.unlocked&&(all||gyms(ch).any)&&!gyms(ch).champions.some(x=>adv.badges.includes(x)));
        if(next){const n=Math.min(max,cap(next));return pos(n)?n:null;}
        top=Math.max(top,...rows.map(cap));
      }
      const n=Math.min(max,top?Math.max(top,done):max);return pos(n)?n:null;
    }catch{return null;}
  }
  // 未登记版本仅在整个 Game/FORMS 原生闭包同源、实际导出一致后开放普通等级提示。
  // 不调用 levelEvolution/itemEvolutions/evoScan/evoBlocked（复杂缓存、家族、天气路径），不购买/喂糖/进化。
  function simpleRead(ns,s,scope,observedAt=Date.now(),only=null){
    try{
      const g=ns?.Game,forms=ns?.FORMS,c=ns?.CONFIG;
      const data=(o,k)=>{const d=Object.getOwnPropertyDescriptor(o,k);if(d&&'value' in d)return d.value;if(d||k in o)throw Error('数据来源待核实');};
      if(!root.PCG_NATIVE_EXECUTION_COMPAT?.evolutionReady(ns)||g.S!==s||g.inSandbox()!==false||g.saveFailed===true||
       ns.TabLock?.lost!==false||ns.Clock?.sure!==true||s.link||!pos(observedAt)||scope!==s.trainer?.since+':'+s.trainer?.id+'|all'||
       !Array.isArray(s.mons)||s.mons.length>20000||!Array.isArray(s.pension?.mons)||!obj(s.dex)||!obj(s.items)||!obj(ns.EVOLUTIONS)||
       !obj(c.TIME_EVOLUTIONS)||!obj(c.FLIP_EVOLUTIONS)||!Array.isArray(forms.LIST)||forms.LIST.length>1000||
       !Array.isArray(ns.POKEDEX)||ns.POKEDEX.length>3000||!obj(g.DEX)||Object.keys(g.DEX).length!==ns.POKEDEX.length)return null;
      const probe=root.PCG_NATIVE_PREDICTION_CONTRACT?.evolutionProbe(g,s);if(!probe)return null;
      const special=new Set([201,666]),formById=new Map(),catalog=new Map();
      // 公开数据与实际私有索引逐项核对；即使 LIST 原位修改、函数引用不变也不能漏出特殊形态。
      for(const f of forms.LIST){
        if(!obj(f)||!pos(data(f,'id'))||!pos(data(f,'base'))||formById.has(f.id)||forms.baseOf(f.id)!==f.base)return null;
        formById.set(f.id,f.base);special.add(f.id);special.add(f.base);
      }
      for(const d of ns.POKEDEX){
        if(!obj(d)||!pos(data(d,'id'))||catalog.has(d.id)||data(g.DEX,d.id)!==d||forms.baseOf(d.id)!==(formById.get(d.id)??d.id))return null;
        if(data(d,'num')!=null){if(!pos(d.num))return null;special.add(d.id);special.add(d.num);}
        catalog.set(d.id,d);
      }
      for(const [id,base] of formById)if(catalog.get(id)?.num!==base)return null;
      const regions=ns.STORY?.REGIONS;
      if(!Array.isArray(regions)||regions.length>128)return null;
      const reached=new Set(),keys=new Set();
      for(const r of regions){
        if(!obj(r))return null;
        if(data(r,'dex')==null){if(data(r,'open')===true)return null;continue;}
        data(r,'key');data(r,'open');
        if(typeof r.key!=='string'||keys.has(r.key)||typeof r.open!=='boolean'||!Array.isArray(r.dex)||r.dex.length!==2||
         !r.dex.every(pos)||r.dex[0]>r.dex[1])return null;
        keys.add(r.key);if(r.open)for(const id of catalog.keys())if(id>=r.dex[0]&&id<=r.dex[1])reached.add(id);
      }
      const uids=new Map(),ids=new Set();
      const add=m=>{if(!obj(m)||!uidOK(data(m,'uid'))||!pos(data(m,'id')))throw Error('个体来源待核实');
        uids.set(m.uid,(uids.get(m.uid)||0)+1);ids.add(m.id);};
      // 原生 Pn/rn：主库存、培育屋、地下通道和全部挂单。对借用/同目标采取更窄的只读子集。
      for(const m of s.mons)add(m);
      if(s.pension.mons.length>32)return null;for(const entry of s.pension.mons)add(entry?.mon);
      if(s.under?.slots!=null){if(!Array.isArray(s.under.slots)||s.under.slots.length>32)return null;
        for(const slot of s.under.slots){if(slot==null)continue;if(!obj(slot))return null;if(slot.mons==null)continue;
          if(!Array.isArray(slot.mons)||slot.mons.length>32)return null;for(const m of slot.mons)add(m);}}
      for(const key of ['tradeOut','tradeIn'])if(s[key]!=null)add(s[key].mon);
      for(const key of ['worldOuts','mktOut'])if(s[key]!=null){
        if(!Array.isArray(s[key])||s[key].length>100)return null;for(const entry of s[key])add(entry?.mon);}
      let capChecked=false,cap=null,timeChecked=false,period=null;const compat=root.PCG_NATIVE_EXECUTION_COMPAT;
      const contributions=new Map(),candidates=new Map(),stones=new Set(['fire-stone','water-stone','thunder-stone','leaf-stone','moon-stone','sun-stone','shiny-stone','dusk-stone','dawn-stone','ice-stone']);
      for(const m of s.mons){
        for(const k of ['shiny','lent','level','rank'])data(m,k);
        if(m.shiny!==true&&m.shiny!==1||m.lent||uids.get(m.uid)!==1||special.has(m.id)||
         !pos(m.level)||m.level>100||m.rank!=null&&m.rank!==0||only&&(m.uid!==only.uid||m.id!==only.id))continue;
        const rules=data(ns.EVOLUTIONS,m.id),e=Array.isArray(rules)?data(rules,0):null;
        if(obj(e))for(const k of ['to','level','item'])data(e,k);
        if(!Array.isArray(rules)||!Object.isFrozen(rules)||rules.length!==1||!obj(e)||!root.PCG_NATIVE_EXECUTION_COMPAT.evolutionRule(ns,m.id,e)||!pos(e.to)||special.has(e.to)||ids.has(e.to)||
         data(c.FLIP_EVOLUTIONS,e.to)!=null||!catalog.has(e.to)||!reached.has(e.to)||
         !dexMissing(s,e.to)||only&&only.to!==e.to)continue;
        const when=data(c.TIME_EVOLUTIONS,e.to)??null;
        if(when!==null){if(!timeChecked){timeChecked=true;period=compat.evolutionPeriod(ns,s);}if(period!==when)continue;}
        const fields=Object.keys(e).sort().join(','),isLevel=fields==='level,to'&&pos(e.level)&&e.level<=100,level=isLevel&&m.level>=e.level,
          item=fields==='item,to'&&stones.has(e.item)&&pos(data(s.items,e.item))&&g.itemCount(e.item)===s.items[e.item]&&g.bagOk(m)===null;
        if(!level&&!item&&!isLevel)continue;
        // 实际导出方法描述已核实；这些分支仅访问唯一本体、固定随机域、形态索引和地区。
        // 合成 probe 保证若隐藏的雌性映射存在就会显示分支，不能凭当前 UID 随机为雄性误判。
        if(g.getMon(m.uid)!==m||g.rankOf(m)!==0||forms.baseOf(m.id)!==m.id||forms.baseOf(e.to)!==e.to||
         forms.femaleHere(e.to,probe,null)!==e.to||g.reached(e.to)!==true)continue;
        let row;
        if(!level&&!item){
          if(!capChecked){
            capChecked=true;
            // 非链接状态下 capFor 对所有个体读取同一个实际全局上限，单次查询交叉核对一次。
            if(compat.evolutionGrowth(ns)){const expected=ordinaryCap(ns,s,data);if(pos(expected)&&g.capFor(m)===expected)cap=expected;}
          }
          // 真实上限与实时章节独立计算一致，并核实目标确属原生异色加成图鉴。
          // 只提供查看个体的培养提示，不授权糖果、购买或进化；不依赖虚构更高等级的个体。
          const region=regions.find(r=>r.open&&r.dex&&e.to>=r.dex[0]&&e.to<=r.dex[1]),target=catalog.get(e.to);
          const quest=c.ONLINE_TRADE?.QUEST??[];
          if(!pos(cap)||e.level>cap||!region||!obj(target)||target.legendary||target.mythical||!Array.isArray(quest)||quest.includes(e.to))continue;
          if(!contributions.has(region)){
            const native=g.shinyDexIds(region);if(!Array.isArray(native)||native.length>3000||!native.every(pos))continue;
            contributions.set(region,new Set(native));
          }
          if(!contributions.get(region).has(e.to)||g.shinyGot(e.to)!==false)continue;
          row={uid:m.uid,id:m.id,to:e.to,kind:'training',ready:false,bonus:true,level:m.level,required:e.level,when};
        }else row={uid:m.uid,id:m.id,to:e.to,kind:item?'item':'level',...(item?{item:e.item}:{}),ready:true,bonus:false};
        const old=candidates.get(e.to);if(!old||row.ready&&!old.ready||row.ready===old.ready&&(row.ready?m.uid<old.uid:row.level>old.level||row.level===old.level&&m.uid<old.uid))candidates.set(e.to,row);
        if(candidates.size>512)return null;
      }
      if(g.S!==s||g.inSandbox()!==false||g.saveFailed===true||!root.PCG_NATIVE_EXECUTION_COMPAT.evolutionReady(ns))return null;
      const all=[...candidates.values()].sort((a,b)=>Number(b.ready)-Number(a.ready)||a.to-b.to||a.uid.localeCompare(b.uid));
      const entries=all.slice(0,3),training=all.find(x=>x.kind==='training');if(training&&!entries.some(x=>x.kind==='training'))entries[2]=training;
      const readyCount=all.filter(x=>x.ready).length;
      return {scope,observedAt,partial:true,count:all.length,readyCount,trainingCount:all.length-readyCount,entries};
    }catch{return null;}
  }
  function read(ns,s,scope,build,observedAt=Date.now(),only=null){
    if(build==='evolution-simple-v1')return simpleRead(ns,s,scope,observedAt,only);
    if(typeof scope!=='string'||!scope||!pos(observedAt)||!ready(ns,s,build))return null;
    const g=ns.Game,config=ns.CONFIG,forms=ns.FORMS,away=new Set(),badUid=new Set(),seen=new Set();
    for(const key of ['worldOuts','mktOut'])if(s[key]!=null&&(!Array.isArray(s[key])||s[key].length>100))return null;
    if(s.under?.slots!=null&&(!Array.isArray(s.under.slots)||s.under.slots.length>32))return null;
    for(const x of [s.tradeOut,s.tradeIn,...s.worldOuts||[],...s.mktOut||[]])if(x?.mon?.uid)away.add(x.mon.uid);
    for(const slot of s.under?.slots||[]){if(slot==null)continue;if(!obj(slot))return null;if(slot.mons==null)continue;if(!Array.isArray(slot.mons)||slot.mons.length>32)return null;for(const m of slot.mons){const u=typeof m==='string'?m:m?.uid;if(u)away.add(u);}}
    for(const m of s.mons){if(seen.has(m?.uid))badUid.add(m.uid);seen.add(m?.uid);}
    for(const entry of s.pension.mons)if(entry?.mon?.uid)away.add(entry.mon.uid);
    const contributions=new Set(),variable=new Set([666,...forms.LIST.filter(x=>!!x?.female).map(x=>x.base)]);
    try{
      for(const r of ns.STORY.REGIONS)if(Array.isArray(r?.dex)){
        const ids=g.shinyDexIds(r);if(!Array.isArray(ids)||ids.length>1000||!ids.every(pos))return null;
        for(const id of ids)contributions.add(id);
      }
      const seenTargets=new Map(),candidates=[],shopCache=new Map();
      // The native shop hides region-locked stock; once-items cannot be bought until their initial
      // find/gift is actually recorded. Do not call UI.itemWhere, which can enter other gameplay helpers.
      function purchase(key){
        if(shopCache.has(key))return shopCache.get(key);
        let value=null;try{
          const rows=Array.isArray(config.SHOP)?config.SHOP.filter(x=>x?.id===key):[],offer=rows[0];
          if(rows.length===1&&offer.kind==='item'&&(!offer.once||s.adv?.gifts?.[offer.once]===true||s.adv?.gifts?.[offer.once]===1)&&
              (!offer.region||ns.STORY.regionUnlocked?.(offer.region,s.adv)===true)&&g.shopUnlocked?.(offer)===true){
            const price=g.shopPrice?.(offer);if(pos(price))value=price;
          }
        }catch{}
        shopCache.set(key,value);return value;
      }
      for(const m of s.mons){
        if(!m||(m.shiny!==true&&m.shiny!==1)||m.lent||!uidOK(m.uid)||away.has(m.uid)||badUid.has(m.uid)||!pos(m.id)||!pos(m.level)||m.level>100||
          only&&(m.uid!==only.uid||m.id!==only.id))continue;
        const rules=ns.EVOLUTIONS[m.id];if(!Array.isArray(rules)||!rules.length||rules.length>12)continue;
        // Avoid invoking native eligibility for any candidate with unknown/special branch or no potential gain.
        const possible=rules.filter(e=>obj(e)&&pos(e.to)&&!variable.has(e.to)&&forms.baseOf(e.to)===e.to&&g.DEX?.[e.to]&&dexMissing(s,e.to)&&
          (pos(e.level)||typeof e.item==='string'&&/^[\w-]{1,64}$/.test(e.item)&&nat(s.items[e.item]??0)));
        if(!possible.length)continue;candidates.push([m,rules,possible]);
      }
      // Bound the scan before entering game helpers. Very large uncertain inventories don't imply no missed candidates.
      if(candidates.length>512)return null;
      g.evoScan(()=>{
        for(const [m,rules,possible] of candidates){
          if(g.getMon(m.uid)!==m||g.rankOf(m)!==0)continue;
          const push=(e,kind,amount=null)=>{
            if(!e||!possible.some(p=>p.to===e.to&&(kind==='level'?p.level===e.level:p.item===e.item))||e.party||e.weather||
                config.FLIP_EVOLUTIONS?.[e.to]||variable.has(e.to)||!dexMissing(s,e.to))return;
            const when=config.TIME_EVOLUTIONS[e.to];if(when!=null&&!['day','night'].includes(when)||ns.DAYTIME.matches(when)!==true)return;
            if(only&&(only.id!==m.id||only.to!==e.to))return;
            const base=forms.baseOf(e.to),got=g.shinyGot(base);if(!pos(base)||typeof got!=='boolean')return;
            const row={uid:m.uid,id:m.id,to:e.to,bonus:contributions.has(base)&&!got,kind,ready:kind==='level'||pos(amount)};
            if(kind==='item'){
              row.item=e.item;
              if(!row.ready){const price=purchase(e.item);row.buyable=price!==null;if(row.buyable)row.price=price;}
            }
            const old=seenTargets.get(e.to);if(!old||row.ready&&!old.ready||old.kind==='training'||row.ready===old.ready&&m.uid<old.uid)seenTargets.set(e.to,row);
          };
          // Native levelEvolution can invoke Xo()/team normalization for party predicates. Do not call it
          // unless all possible level branches are simple (no party/weather/flip/variable-form effects).
          const simpleLevels=rules.every(e=>!e.level||(!e.party&&!e.weather&&!config.FLIP_EVOLUTIONS?.[e.to]&&!variable.has(e.to)));
          if(simpleLevels&&possible.some(e=>pos(e.level)&&m.level>=e.level))push(g.levelEvolution(m),'level');
          // 普通等级进化及当前已满足的时段限定进化：核实原始未升阶个体、地区/等级上限及
          // native family duplicate guard. Do not call levelEvolution on a fabricated higher level.
          if(simpleLevels&&typeof g.evoBlocked==='function'&&typeof g.reached==='function'&&typeof g.capFor==='function')for(const e of possible){
            const when=config.TIME_EVOLUTIONS[e.to],base=forms.baseOf(e.to);
            if(!pos(e.level)||m.level>=e.level||e.item||e.party||e.weather||(when!=null&&!['day','night'].includes(when))||ns.DAYTIME.matches(when)!==true||
              !contributions.has(base)||g.shinyGot(base)!==false||g.reached(e.to)!==true||g.evoBlocked(m,e.to)!==false||!pos(g.capFor(m))||g.capFor(m)<e.level||only&&only.to!==e.to)continue;
            const row={uid:m.uid,id:m.id,to:e.to,bonus:true,kind:'training',ready:false,level:m.level,required:e.level,when:when??null};
            const old=seenTargets.get(e.to);if(!old||old.kind==='training'&&(row.level>old.level||row.level===old.level&&m.uid<old.uid))seenTargets.set(e.to,row);
          }
          if(possible.some(e=>e.item)&&g.bagOk(m)===null){
            const available=g.itemEvolutions(m);if(Array.isArray(available))for(const e of available)
              if(typeof e?.item==='string'){const amount=g.itemCount(e.item);if(nat(amount)&&amount===(s.items[e.item]??0))push(e,'item',amount);}
          }
        }
      });
      const all=[...seenTargets.values()].sort((a,b)=>Number(b.ready)-Number(a.ready)||Number(b.kind==='training')-Number(a.kind==='training')||Number(b.bonus)-Number(a.bonus)||a.to-b.to||a.uid.localeCompare(b.uid));
      const entries=all.slice(0,3),training=all.find(x=>x.kind==='training');
      if(training&&!entries.some(x=>x.kind==='training'))entries[2]=training;
      return {scope,observedAt,count:all.length,readyCount:all.filter(x=>x.ready).length,trainingCount:all.filter(x=>x.kind==='training').length,entries};
    }catch{return null;}
  }
  root.PCG_TODAY_EVOLUTION_NATIVE={read,simpleRead};
  if(typeof module==='object'&&module.exports)module.exports={read,simpleRead};
})(globalThis);
