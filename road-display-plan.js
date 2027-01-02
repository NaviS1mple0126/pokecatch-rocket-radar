// 异色果效变更后独立刷新展示候选，不改变已选任务或自动追踪/恢复的规划。
(function (root) {
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  function create() {
    let basis = null, independent = false;
    function choose(save, base, odds, track, planned, replan, browsing) {
      const scope = root.PCG_BERRIES.scope(save), mult = odds.at(save.adv?.chapter ?? 0).shinyMult;
      if (basis?.scope !== scope) independent = false;
      else if (basis.mult !== mult) independent = !!track;
      basis = { scope, mult };
      // 多次定时刷新及 K 推进继续重算展示；选择新目标时才恢复跟随。
      // 同类果续吃仅延长生效时间，不因期限本身变更再切换展示。
      const plan = browsing || (independent || (track && track.scope !== scope) ? replan() : planned);
      const next = plan.next, gap = next?.gap ?? 0, K = next ? base + gap : plan.K ?? base;
      function rows(legacyRows, enrich, sort) {
        if (plan === planned || (next && planned.next && next.gap === planned.next.gap && next.tier === planned.next.tier)) return legacyRows;
        if (!next) return [];
        const list = plan.routing.species.filter(s => odds.eligible(s.chId, next.tier)).map(s => {
          const row = enrich({ ...s, K });
          row.shinyPriority = root.PCG_CAPTURE_OUTCOME.priority(row);
          return row;
        });
        return root.PCG_HUD_UI.sortCandidates(list, sort);
      }
      return { next, gap, K, rows, raw: plan.routing.species };
    }
    return { choose, reset() { independent = false; } };
  }
  function cleanQueue(value,scope){
    if(!Array.isArray(value)||!scope)return [];
    const seen=new Set(),catalog=root.PCG_BERRIES?.catalog||{};
    return value.flatMap(x=>{
      if(x?.scope!==scope||!Number.isSafeInteger(x.id)||x.id<=0||!Number.isSafeInteger(x.K)||x.K<0||!Number.isFinite(x.probability)||x.probability<=0||x.probability>1||seen.has(x.K))return [];
      const row={id:x.id,K:x.K,scope,probability:x.probability};
      if(x.keys!==undefined){
        if(!Array.isArray(x.keys)||!x.keys.length||x.keys.some(k=>!['rare','dex'].includes(catalog[k]?.family))||new Set(x.keys.map(k=>catalog[k].family)).size!==x.keys.length)return [];
        if(!Array.isArray(x.spent)||new Set(x.spent).size!==x.spent.length||x.spent.some(k=>!x.keys.includes(k)))return [];
        row.keys=[...x.keys];row.spent=[...x.spent];
      }
      seen.add(x.K);return [row];
    }).sort((a,b)=>a.K-b.K).slice(0,30);
  }
  // 只在明确预约且当前路线不存在时试算未来时段。采用原有天气/时段边界，
  // 不产生进图授权，不假定未来效果；原预约在真正执行前重新核对。
  function futureQueueRow(save,head,base,tier,now=Date.now(),options={}){
    if(!head||head.K<base||!root.PCG_ARRIVAL_RISK?.boundaries)return null;
    const boundaries=root.PCG_ARRIVAL_RISK.boundaries(save,now,now+8*3600000).slice(0,12);
    const create=options.create||root.PCG_ENCOUNTERS.create,makeOdds=options.odds||root.PCG_ACTUAL_ODDS.create;
    const build=options.build||root.PCG_ROUTING.build;
    for(const at of boundaries){
      const engine=create(save,at),odds=makeOdds(save,at);
      const source=build(save,base,head.K,engine,ch=>odds.eligible(ch,tier,head.K)).find(r=>r.id===head.id);
      const row=exactRow(source,base,head.probability<1);
      if(!row||!acceptsManualChance(head.probability,row.probability))continue;
      const result=root.PCG_CAPTURE_OUTCOME.evaluate(save,row,head.K,odds);
      if(result.state==='catch'&&result.withoutBerry===true&&!result.dependency)return {at,row};
    }
    return null;
  }
  const knownId=(id,scope)=>Number.isSafeInteger(id)&&id>0&&!!root.PC_DATA?.[id]&&(root.PCG_ENCOUNTERS.hasRoadSource(id)||!!root.PCG_WISHLIST?.roadSource?.(id,scope));
  const nameOf=id=>root.PC_DATA?.[id]?.n||'#'+id;
  const normalize=s=>String(s||'').normalize('NFKC').trim().toLowerCase();
  const escape=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function suggestions(text,limit=12,scope) {
    const q=normalize(text).replace(/^#/,'');if(!q)return [];
    return Object.keys(root.PC_DATA||{}).map(Number).filter(id=>knownId(id,scope)).map(id=>({id,name:nameOf(id),nativeOnly:!root.PCG_ENCOUNTERS.hasRoadSource(id)}))
      .filter(r=>normalize(r.name).includes(q)||String(r.id).startsWith(q))
      .sort((a,b)=>Number(normalize(b.name)===q||String(b.id)===q)-Number(normalize(a.name)===q||String(a.id)===q)||
        Number(normalize(b.name).startsWith(q))-Number(normalize(a.name).startsWith(q))||a.id-b.id).slice(0,limit);
  }
  // Exact forms and exact encounter stages do not use dex/evolution families.
  function exactRow(row,base,allowRandom=false){
    if(!row||row.veiled)return null;
    const routes=(row.routes||[row]).filter(r=>!r.veiled&&r.id===row.id&&Number.isFinite(r.probability)&&r.probability>0&&
      r.probability<=1&&(allowRandom||r.probability===1));
    const selected=routes.length&&root.PCG_ROUTING.selectRoute({...row,routes},base,true);
    return selected?{...row,...selected,routes}:null;
  }
  // 概率只属于玩家点选的精确物种，不授权自动推荐或同族替换。
  function familyChance(row){const p=row?.probability;return !row?.veiled&&Number.isFinite(p)&&p>0&&p<1?p:null;}
  function acceptsManualChance(shown,current,spendsFruit=false){
    if(![shown,current].every(p=>Number.isFinite(p)&&p>0&&p<=1))return false;
    // 无果时，已经按概率追这只就不因时段重算而反复确认；从必出变为随机仍要告知。
    if(shown===1)return current===1;
    // 涉及树果时，不能以明显下降的预期回报执行旧授权；忽略显示精度以内的浮点差。
    return !spendsFruit||Math.round(1000*current)>=Math.round(1000*shown);
  }
  const randomPreview=q=>q?.allowRandom===true||q?.result==='random'||q?.firstFruit?.random===true&&q.k===q.firstFruit.k;
  // 自动选择才按实际路线归属的背包过滤家族。在手动搜索/全部候选显示中保留满家族。
  const rarityRank=row=>root.PCG_HUD_UI.rarityRank[root.PCG_HUD_UI.rarity(row.id)]||0;
  const isYoung=id=>!!root.PC_ENCOUNTER_DATA?.evolutions?.[id]?.length&&!root.PC_CATCH?.prevo?.[id];
  let rotationMemo;
  function rotation(save){
    if(rotationMemo?.save===save)return rotationMemo.rows;
    const rows=new Map();
    for(const mon of root.PCG_SHINY_INVENTORY.individuals(save)){
      if(!mon.shiny||!Number.isSafeInteger(mon.wk)||mon.wk<0||mon.wk>=save.wildN)continue;
      const fam=root.PCG_WISHLIST?.familyRoot(save,mon.id);if(fam)rows.set(fam,Math.max(rows.get(fam)??-1,mon.wk));
    }
    rotationMemo={save,rows};return rows;
  }
  function autoRows(rows,base,inventory,filter={}){
    const UI=root.PCG_HUD_UI;
    return UI.prioritizeReachable(rows.flatMap(row=>{
      const available=(row.routes||[row]).map(route=>({route,stock:inventory.roadFamily(row.id,route.chId)}))
        .filter(x=>x.stock?.remaining>0);
      if(!available.length)return [];
      const owned=Math.min(...available.map(x=>x.stock.owned)),routes=available.filter(x=>x.stock.owned===owned).map(x=>x.route);
      const route=root.PCG_ROUTING.selectRoute({...row,routes},base,true);
      return route?[{...row,...route,routes,familyOwned:owned,routePlanBase:base,routePlan:route}]:[];
    }),base).sort((a,b)=>Number(a.familyOwned>0)-Number(b.familyOwned>0)||(filter.young?Number(isYoung(b.id))-Number(isYoung(a.id)):0));
  }
  // 首页推荐仅取本轮规划结果，按明确追踪偏好筛选，不继承高级浏览名称、稀有度和闪点。
  function recommendedRow(rows,base,scope,filter,inventory){
    const UI=root.PCG_HUD_UI;
    const eligible=UI.filterCandidates(UI.displayDexCandidates(rows,scope),{...filter,capturableOnly:true});
    return autoRows(eligible.map(r=>exactRow(r,base,false)).filter(Boolean),base,inventory,filter).find(r=>!r.captureOutcome?.dependency&&r.probability===1&&UI.actionable(r,base));
  }
  // 自动补图鉴无合格路线时的兜底：只挑实际必出形态、当前 K 四次投球均通过、
  // 不依赖捕获果的普通候选。名称/稀有度仍由自动偏好约束，不能用于指定任务。
  function fallbackRow(rows,base,K,save,odds,filter={},inventory=root.PCG_SHINY_INVENTORY.create(save)){
    if(save.adv?.capture?.on!==true||save.adv?.capture?.shiny!==true)return null;
    const UI=root.PCG_HUD_UI;
    const certain=UI.filterCandidates(rows,filter).flatMap(row=>{
      if(row.special||row.roam||row.override||row.veiled)return [];
      const route=exactRow({...row,K},base,false);return route?[route]:[];
    });
    const exact=autoRows(certain,base,inventory,filter).flatMap(route=>{
      const outcome=root.PCG_CAPTURE_OUTCOME.evaluate(save,route,K,odds);
      return outcome.state==='catch'&&outcome.withoutBerry===true&&outcome.dependency===false
        ?[{...route,captureOutcome:outcome,automaticFallback:true,routePlanBase:base,routePlan:route}]:[];
    });
    // 优先未持有（即使图鉴已点亮），然后当前可靠路线；只改变自动兜底任务，不扩大列表范围。
    if(filter.rotate){
      const native=save.adv?.roadFamily,last=native?.recentWild?null:rotation(save),age=row=>{
        const fam=root.PCG_WISHLIST?.familyRoot(save,row.id),reg=root.PC_ENCOUNTER_DATA?.chapters?.[row.chId]?.region;
        return native?.recentWild?.[native.byRegion?.[reg]]?.[fam]??last?.get(fam)??-1;
      };
      exact.sort((a,b)=>Number(a.familyOwned>0)-Number(b.familyOwned>0)||age(a)-age(b)||rarityRank(b)-rarityRank(a)||(filter.young?Number(isYoung(b.id))-Number(isYoung(a.id)):0));
    }
    return exact[0]||null;
  }
  // 愿望优先级仅参与已授权的后续自动推荐；复用普通安全兜底的实际投球与家族核验。
  const unmetWishes=(items,inventory,save)=>items.filter(x=>{
    if(x.origin==='dex'&&root.PCG_WISHLIST?.completion?.(save,x)==='complete')return false;
    if(x.mode!=='mon')return true;const held=inventory.inspect(x.id);return !held?.held&&!held?.otherHeld;
  });
  function wishedRow(rows,base,K,save,odds,filter,inventory,items=[],prefiltered=false){
    const wishes=root.PCG_WISHLIST;
    if(!wishes||!items.length||save.adv?.capture?.on!==true||save.adv?.capture?.shiny!==true)return null;
    const unmet=prefiltered?items:unmetWishes(items,inventory,save);
    if(!unmet.length)return null;
    // 每条实际路线只归入最早匹配愿望，避免为 60 条愿望重复扫描所有候选。
    const meta=wishes.roadCatalog?.(save,unmet),hotRanks=new Map(meta?.hot?.map((id,i)=>[id,i])||[]);
    const rules=unmet.some(w=>w.mode==='rule'),boxes=unmet.some(w=>w.need==='familyBox'),buckets=new Map();
    for(const r of rows){
      const stock=rules?{...inventory.inspect(r.id),boxGain:boxes?inventory.boxGain?.(r.id):undefined}:null;
      const family=wishes.familyRoot(save,r.id),routesByRank=new Map(),m=meta?.meta?.[r.id],baseId=root.PCG_ENCOUNTERS?.baseOf?.(r.id)||r.id,dexReg=m?.reg||root.PC_ENCOUNTER_DATA?.regions?.find(region=>baseId>=region.dex[0]&&baseId<=region.dex[1])?.key;
      for(const route of r.routes||[r]){
        const rank=wishes.priority(unmet,r.id,family,stock,{reg:root.PC_ENCOUNTER_DATA?.chapters?.[route.chId]?.region,dexReg,tier:rules?(m?.tier||root.PCG_HUD_UI.rarity(r.id)):null,types:m?.types,hotRank:hotRanks.get(family)});
        if(Number.isFinite(rank)){if(!routesByRank.has(rank))routesByRank.set(rank,[]);routesByRank.get(rank).push(route);}
      }
      for(const [rank,routes] of routesByRank){
        if(!buckets.has(rank))buckets.set(rank,[]);
        buckets.get(rank).push({...r,routes});
      }
    }
    for(const rank of [...buckets.keys()].sort((a,b)=>a-b)){
      const candidates=buckets.get(rank);
      if(unmet[rank].need==='hot'){
        let partial=null;
        for(const [fam] of hotRanks){
          const best=fallbackRow(candidates.filter(r=>wishes.familyRoot(save,r.id)===fam),base,K,save,odds,{...filter,rotate:false},inventory);
          if(best){partial??=best;if(best.familyOwned===0){partial=best;break;}}
        }
        if(partial)return {...partial,wishlistTarget:true,wishPriority:rank};
        continue;
      }
      const family=familyRows(candidates,base,K,save,odds,inventory,unmet[rank]);
      const row=fallbackRow([...family,...candidates],base,K,save,odds,{...filter,rotate:false},inventory);
      if(row)return {...row,wishlistTarget:true,wishPriority:rank};
    }
    return null;
  }
  function familyRows(rows,base,K,save,odds,inventory,wish){
    if(wish?.mode!=='fam')return [];
    const stages=new Map(),groups=new Map();
    for(const row of rows){
      if(row.special||row.roam||row.override||row.veiled)continue;
      for(const route of row.routes||[row]){
        if(route.entryK<base||route.veiled||!(route.probability>0)||!(inventory.roadFamily(row.id,route.chId)?.remaining>0))continue;
        const key=[route.chId,route.entryK,route.j,!!route.natural].join('|');
        if(!stages.has(key))stages.set(key,new Map());
        const stage=stages.get(key);if(stage.has(row.id))continue;
        const proof=root.PCG_CAPTURE_OUTCOME.evaluate(save,{...row,...route},K,odds);
        if(proof.state!=='catch'||proof.withoutBerry!==true||proof.dependency!==false)continue;
        stage.set(row.id,{...row,...route});
      }
    }
    for(const stage of stages.values()){
      const members=[...stage.values()].sort((a,b)=>a.id-b.id);
      if(members.length<2||Math.abs(members.reduce((n,m)=>n+m.probability,0)-1)>1e-9)continue;
      const first=members[0],familyMembers=members.map(({id,rate})=>({id,rate})),signature=familyMembers.map(m=>m.id).join(',');
      const route={...first,id:first.id,name:wish.name+'家族',familyWishName:wish.name,probability:1,familyMembers};
      delete route.routes;
      if(!groups.has(signature))groups.set(signature,{...route,K,routes:[]});
      groups.get(signature).routes.push(route);
    }
    return [...groups.values()];
  }
  // 清单仅编辑扩展偏好，不调用任何追踪、消费或原生执行入口。
  function bindWishUI({get,read}){
    const box=get('pc-road-wishlist'),query=get('pc-road-wish-search'),choices=get('pc-road-wish-match'),mon=get('pc-road-wish-add'),fam=get('pc-road-wish-family'),list=get('pc-road-wish-list'),note=get('pc-road-wish-note'),doc=box?.ownerDocument,W=root.PCG_WISHLIST;
    if(!doc||!W||![query,choices,mon,fam,list,note].every(Boolean))return null;
    let currentScope='',signature='',busy=false;
    const fill=(el,text)=>{if(el.textContent!==text)el.textContent=text;},readScope=()=>W.scope(read());
    function option(value,name){const el=doc.createElement('option');el.value=String(value);el.textContent=name;return el;}
    function suggestionsNow(){if(query.value.trim())W.roadCatalog?.(read(),[],true);const rows=suggestions(query.value,12,currentScope),previous=choices.value;choices.replaceChildren(...(rows.length?rows.map(x=>option(x.id,x.name+' #'+x.id+(x.nativeOnly?' · 特殊来源待核实':''))):[option('','输入精灵名或编号')]));
      if(rows.some(x=>String(x.id)===previous))choices.value=previous;
      mon.disabled=fam.disabled=busy||!rows.length||!currentScope;}
    query.oninput=suggestionsNow;
    async function edit(fn){const scope=readScope();if(!scope||scope!==currentScope||busy||!W.get('road',scope).ready)return;busy=true;suggestionsNow();let reason='';
      try{const result=await fn(scope);if(result?.ok===false)reason=result.reason||'愿望清单未保存，请稍后重试。';}
      catch{reason='愿望清单未保存，请稍后重试。';}
      finally{busy=false;signature='';render(read());if(reason&&scope===currentScope)fill(note,reason);}}
    function add(mode){const id=Number(choices.value),s=read(),rootId=mode==='fam'?W.familyRoot(s,id):id;
      if(!knownId(id,W.scope(s))||!Number.isSafeInteger(rootId)||rootId<=0)return;
      void edit(scope=>W.add('road',scope,{mode,id:rootId,name:nameOf(rootId)}));}
    mon.onclick=()=>add('mon');fam.onclick=()=>add('fam');
    const rule=get('pc-road-wish-rule'),addRule=get('pc-road-wish-rule-add');
    const ruleControls=[['reg',W.REGIONS],['tier',W.TIERS],['type',W.TYPES]].map(([key,opts])=>{
      const el=get('pc-road-wish-'+key);if(el&&opts)el.replaceChildren(option('',({reg:'不限地区',tier:'不限稀有度',type:'不限属性'})[key]),...Object.entries(opts).map(([value,label])=>option(value,label)));
      return [key,el];
    });
    if(addRule&&rule)addRule.onclick=()=>void edit(s=>W.add('road',s,{mode:'rule',need:rule.value,home:get('pc-road-wish-home')?.checked===true,...Object.fromEntries(ruleControls.map(([key,el])=>[key,el?.value||'']))}));
    function render(save){
      const scope=W.scope(save),state=scope?W.get('road',scope):{ready:false,items:[]};
      if(scope!==currentScope){currentScope=scope;query.value='';signature='';suggestionsNow();}
      const inv=save?root.PCG_SHINY_INVENTORY.create(save):null,items=state.items||[];
      const rows=items.map(e=>{if(e.mode==='rule')return {entry:e,status:'随当前库存筛选'};const stock=inv?.inspect(e.id),family=inv?.roadFamily(e.id,save?.adv?.chapter);
        const dex=e.origin==='dex'?W.completion?.(save,e):null;
        const status=dex==='complete'?'图鉴已补齐':e.mode==='fam'?(family?.remaining===0?'当前家族已满':Number.isSafeInteger(family?.remaining)?'当前家族剩 '+family.remaining+' 只':'家族余量待核实'):
          stock?.held||stock?.otherHeld?'已满足 · 已持有':stock?.registered?'已登记 · 尚未持有':'未登记';
        return {entry:e,status:dex==='pending'?'待补图鉴 · '+status:dex==='unknown'?'图鉴待核实 · '+status:status};});
      const key=JSON.stringify([scope,state.ready,busy,rows]);
      if(signature===key)return;signature=key;
      if(addRule)addRule.disabled=busy||!state.ready;query.disabled=!state.ready;choices.disabled=!state.ready;mon.disabled=fam.disabled=busy||!state.ready||!Number(choices.value);
      fill(note,!state.ready?'等待读取当前账号愿望清单。':items.length?'按列表从上往下优先，仅影响后续自动推荐。':'暂无愿望，可在此搜索或从闪光图鉴添加。');
      list.replaceChildren(...rows.map(({entry:e,status},i)=>{const row=doc.createElement('li'),label=doc.createElement('span'),buttons=doc.createElement('div');
        label.textContent=(i+1)+'. '+e.name+(e.mode==='fam'?'（家族）':'')+(e.origin==='dex'?' · 图鉴愿望':'')+' · '+status;row.append(label,buttons);
        for(const [title,aria,disabled,fn] of [['↑','上移',i===0,scope=>W.move('road',scope,e,-1)],['↓','下移',i===rows.length-1,scope=>W.move('road',scope,e,1)],['删除','删除愿望',false,scope=>W.remove('road',scope,e)]]){
          const btn=doc.createElement('button');btn.type='button';btn.textContent=title;btn.setAttribute('aria-label',aria+' '+e.name);btn.disabled=busy||disabled;btn.onclick=()=>void edit(fn);buttons.append(btn);
        }return row;}));
    }
    suggestionsNow();return {render};
  }
  function browser({ get, changed, remember, visible, running = ()=>false }) {
    const UI = root.PCG_HUD_UI;
    let recentOpen=false,recent=[],savedQuery=null,queryText='',queryScope='',allMode=false,scheduled=false;
    let lookup = null, suspendedLookup=null, queryMessage='', allMessage='', browse = null, lastBrowse = null, browseRequest = '', browseMessage = '', suppressedK = null, previousDisplayK = null, findKey = '', findAt = null;
    // 两个预览各自记忆；切换不改当前任务、不重置搜索，也不把旧用果试算当授权。
    function setMode(mode) {
      const next=mode==='browser';if(next===allMode)return false;
      if(next){suspendedLookup=lookup;queryMessage=browseMessage;lookup=null;browseMessage=allMessage;}
      else{allMessage=browseMessage;lookup=suspendedLookup;suspendedLookup=null;browseMessage=queryMessage;}
      allMode=next;browseRequest='';inspectK=null;return true;
    }
    function rememberBrowse(k, base, id = null) {
      if(k!==inspectK||id!==null)inspectK=null;
      lastBrowse = { k, base, id, source: 'explicit' };
      browse = id === null ? lastBrowse : null;
      browseMessage = '';
      remember();
    }
    function restore(v,history=[],saved=null) {
      recentOpen=false;suspendedLookup=null;queryMessage=allMessage='';
      recent=Array.isArray(history)?history.filter(knownId).slice(0,8):[];savedQuery=knownId(saved)?saved:null;queryText='';queryScope='';allMode=root.PCG_ROAD_VIEW?.mode==='browser';renderSuggestions();
      inspectK=nearestK=null;
      lookup = null; browse = lastBrowse = v && Number.isSafeInteger(v.k) && Number.isSafeInteger(v.base) && v.k >= v.base ? v : null;
      browseRequest = ''; browseMessage = ''; suppressedK = previousDisplayK = findAt = null; findKey = '';
    }
    function pause(reason = '') {
      browseRequest = ''; nearestK=null; inspectK=null;
      if(get('pc-road-pick'))get('pc-road-pick').hidden=true;
      if(direct)direct.hidden=true;
      const box=get('pc-road-comparison');if(box)box.hidden=true;
      UI.renderNearPlans?.(get);
      if (reason) get('pc-road-browse-status').textContent = reason;
    }
    for (const [id, command] of [['pc-road-prev','prev'], ['pc-road-next','next'], ['pc-road-find','find'], ['pc-road-default','default']]) {
      get(id).onclick = () => { browseRequest = command; changed(); };
    }
    function bindSearch(scope){
      root.PCG_ROAD_VIEW?.onMode?.(mode=>{if(setMode(mode))changed();});
      root.PCG_ROAD_VIEW?.onFindReturn?.(clearQuery);
      const input=get('pc-road-search');
      function submit(){
        const value=input.value.trim(),choices=suggestions(value,12,scope());
        const normalized=normalize(value).replace(/^#/,'');
        const matches=choices.filter(r=>normalize(r.name)===normalized||String(r.id)===normalized);
        const chosen=matches.length===1?matches[0]:choices.length===1&&!/^#?\d+$/.test(normalize(value))?choices[0]:null;
        if(chosen&&value)return selectExact(chosen.id,scope());
        localInput(value,scope());
        const hint=get('pc-road-suggestions');
        if(hint&&!choices.length){
          hint.textContent=value?'没有匹配的路闪精灵，试试其他名称或编号':'请输入名称或编号';
          hint.hidden=false;
        }
      }
      const box=get('pc-road-recent');
      const openRecent=()=>{
        if(input.value.trim()||lookup?.exact)return;
        recentOpen=true;queryScope=scope();renderRecent();
      };
      const leave=e=>{
        if(e.relatedTarget===input||box?.contains?.(e.relatedTarget))return;
        recentOpen=false;if(box)box.hidden=true;
      };
      input.onclick=openRecent;
      input.onblur=leave;
      if(box)box.onfocusout=leave;
      input.oninput=e=>{recentOpen=false;localInput(e.target.value,scope());};
      input.onfocus=()=>{if(!lookup?.exact)localInput(input.value,scope());};
      get('pc-road-find').onclick=submit;
      input.onkeydown=e=>{
        if(e.key==='ArrowDown'&&!input.value&&!e.isComposing){
          openRecent();box?.querySelector?.('button')?.focus?.();return;
        }
        if(e.key==='Enter'&&!e.isComposing){e.preventDefault?.();submit();}
      };
    }
    function showLocal(text,scope){
      const box=get('pc-road-suggestions');if(!box)return;
      if(normalize(text)){const save=root.PCG_NATIVE_NAVIGATION?.read?.()||root.PCG_SAVE?.read?.();if(root.PCG_WISHLIST?.scope?.(save)===scope)root.PCG_WISHLIST.roadCatalog?.(save,[],true);}const rows=normalize(text)?suggestions(text,12,scope):[];
      box.hidden=!rows.length;patch(box,rows.map(r=>'<button type="button" data-road-query="'+r.id+'">'+
        (root.PCG_MON_VISUALS?.thumb?.(r.id,true,true)||'')+'<span>'+escape(r.name)+'</span><small>'+(r.nativeOnly?'特殊来源待核实':'查闪点 ›')+'</small></button>').join(''));
      box.onclick=e=>{const id=Number(e.target?.closest?.('[data-road-query]')?.dataset?.roadQuery);if(knownId(id,scope)&&scope)selectExact(id,scope);};
    }
    function renderSuggestions(){showLocal(queryText,queryScope);renderRecent();}
    function renderRecent(){
      const box=get('pc-road-recent');
      if(!box)return;
      const ids=[...new Set([...(savedQuery?[savedQuery]:[]),...recent])];
      box.hidden=!recentOpen||!!lookup?.exact||!!queryText.trim()||!ids.length;
      if(box.hidden)return;
      const html=ids.map(id=>'<button type="button" data-road-recent="'+id+'">'+escape(nameOf(id))+(id===savedQuery?' · 收藏':'')+'</button>').join('');
      if(box.innerHTML!==html)box.innerHTML=html;
      box.onclick=e=>{
        const id=Number(e.target?.closest?.('[data-road-recent]')?.dataset?.roadRecent);
        if(knownId(id,queryScope)&&queryScope)selectExact(id,queryScope);
      };
    }
    function selectExact(id,scope,extra={}){
      if(!knownId(id,scope)||!scope)return false;recentOpen=false;recent=[id,...recent.filter(x=>x!==id)].slice(0,8);queryText=nameOf(id);queryScope=scope;
      const input=get('pc-road-search');if(input)input.value=queryText;const box=get('pc-road-suggestions');if(box)box.hidden=true;
      setMode('home');root.PCG_ROAD_VIEW?.show('home');root.PCG_ROAD_VIEW?.beginFind?.(false);const body=get('pc-body');if(body)body.scrollTop=0;remember();return startLookup({...extra,scope,id,name:queryText,ids:[id],exact:true,existingAutomation:running()});
    }
    function nearPreview(diagnostic,base,scope){
      const box=get('pc-road-near-preview');if(!box)return;
      const rows=(diagnostic?.items||[]).filter(r=>r.safe&&r.captureOutcome?.state==='catch'&&!r.captureOutcome.dependency&&
        exactRow(r,base,false)).slice(0,2);
      box.hidden=!!lookup||!rows.length;patch(box,rows.map(r=>'<button type="button" data-road-query="'+r.id+'">'+
        (root.PCG_MON_VISUALS?.thumb?.(r.id,true,true)||'')+'<span>'+escape(nameOf(r.id))+'</span><small>查看方案</small></button>').join(''));
      box.onclick=e=>{const id=Number(e.target?.closest?.('[data-road-query]')?.dataset?.roadQuery);if(knownId(id,scope)&&scope)selectExact(id,scope);};
    }
    // 推荐只引用本轮已核对的可达行；展示和展开详情不进入任务执行器。
    function showPick({row,base,k,scope,chapter,enabled,start}){
      const box=get('pc-road-pick'),card=get('pc-road-pick-card');if(!box||!card)return;
      box.hidden=!!lookup||allMode||!!queryText.trim();
      if(box.hidden){card.onclick=null;return;}
      if(!row||!Number.isSafeInteger(k)||k<base){const empty='<p>当前没有已核实的无额外用果推荐。可以指定精灵，或查看全部机会。</p>';if(card.pickMarkup!==empty){patch(card,empty);card.pickMarkup=empty;}return;}
      const html='<p>按当前追踪偏好 · 形态确定，路线与投球预测通过</p>'+UI.candidate(row,{hasShiny:!!row.collection?.registered,chapter,need:row.entryK-base,active:false,actionLabel:'追踪这只',distance:k-base});
      if(card.pickMarkup!==html){patch(card,html);card.pickMarkup=html;}const btn=card.querySelector?.('.pc-quick-start');
      if(btn){btn.disabled=!enabled;btn.onclick=()=>{if(!btn.disabled&&!box.hidden)start({id:row.id,scope,base,K:k,start:true,fixedTarget:true,goal:1,allowRandom:false,recommendation:true});};}
    }
    function clearQuery(){recentOpen=false;lookup=null;const out=get('pc-road-target-results');if(out)out.formGroupsMarkup=null;queryText='';browseRequest='';browseMessage='';const input=get('pc-road-search');if(input)input.value='';renderSuggestions();changed();}
    function localInput(text,scope){queryText=String(text||'');queryScope=scope||'';if(queryText.trim()&&get('pc-road-pick'))get('pc-road-pick').hidden=true;if(lookup?.exact&&normalize(queryText)!==normalize(lookup.name)){lookup=null;browseRequest='';browseMessage='';const out=get('pc-road-target-results');if(out){out.hidden=true;out.innerHTML='';out.formGroupsMarkup=null;exactControls(0);}const status=get('pc-road-query-status');if(status)status.textContent='';}renderSuggestions();}
    function startLookup(query){
      if(!query?.scope||!Array.isArray(query.ids)||!query.ids.length||query.ids.some(id=>!Number.isSafeInteger(id)))return false;
      const ids=query.ids.filter(id=>knownId(id,query.scope));if(!ids.length||query.exact&&!knownId(query.id,query.scope))return false;
      lookup={...query,ids:new Set(query.exact?[query.id]:ids),at:null,k:null,base:null,followNearest:true,running:query.exact===true}; browseRequest='lookup';browseMessage='';changed();return true;
    }
    function continueExact(token){
      if(scheduled===token||typeof root.setTimeout!=='function'||!visible())return;
      scheduled=token;root.setTimeout(()=>{if(scheduled===token)scheduled=false;if(lookup===token&&token.running&&visible()){browseRequest='lookup';changed();}},0);
    }
    function exactControls(base){
      const count=get('pc-road-query-count-label');if(count)count.hidden=!lookup?.exact||lookup.running||!['direct','projected','random'].includes(lookup.result);
      const random=get('pc-road-query-random'),fruit=get('pc-road-query-fruit'),save=get('pc-road-query-save');
      if(random){random.hidden=!lookup?.exact||randomPreview(lookup)||!lookup.randomK;random.onclick=()=>{if(!lookup?.exact)return;lookup.allowRandom=true;lookup.at=lookup.k=null;lookup.running=true;lookup.firstFruit=null;browseRequest='lookup';changed();};}
      if(fruit){
        const directK=lookup?.directK,fruitK=lookup?.firstFruit?.k,savings=Number.isSafeInteger(directK)&&Number.isSafeInteger(fruitK)?directK-fruitK:0;
        fruit.hidden=!lookup?.exact||!Number.isSafeInteger(directK)||!Number.isSafeInteger(fruitK)||fruitK<base||savings<=0;
        const directChoice=get('pc-road-query-direct');
        if(directChoice)directChoice.hidden=fruit.hidden;
        if(!fruit.hidden){const keys=lookup.firstFruit.keys.map(k=>{const berry=root.PCG_BERRIES.catalog[k];return(berry?.name||k)+' ×1（'+(berry?.minutes||60)+'分钟，'+(berry?.effect||'遭遇效果待核实')+'）';}).join('＋');
          const showingFruit=lookup.k===fruitK;
          const remaining=k=>Math.max(0,k-base).toLocaleString('zh-CN')+' 场后';
          fruit.textContent='用果 · '+remaining(fruitK)+'（提前 '+savings.toLocaleString('zh-CN')+' 场） · '+keys;
          const preview=k=>{
            if(!lookup?.firstFruit||lookup.directK!==directK||lookup.firstFruit.k!==fruitK||lookup.k===k)return;
            lookup.k=k;lookup.base=base;lookup.running=false;
            browseMessage=k===fruitK?'预览用果方案，尚未授权':'预览无需额外用果方案';
            changed();
          };
          if(directChoice){
            directChoice.textContent='无需额外用果 · '+remaining(directK);
            directChoice.setAttribute?.('aria-pressed',String(!showingFruit));
            directChoice.onclick=()=>preview(directK);
          }
          fruit.setAttribute?.('aria-pressed',String(showingFruit));
          fruit.title='只切换预览，确认追踪后才授权用果';
          fruit.onclick=()=>preview(fruitK);
        }
      }
      if(save){save.hidden=!lookup?.exact||lookup.running||lookup.result==='direct';save.textContent=savedQuery===lookup?.id?'已收藏（未授权）':'收藏这只（不授权）';save.onclick=()=>{if(lookup?.exact){savedQuery=lookup.id;remember();exactControls(base);}};}
      renderRecent();

    }
    const allButton=get('pc-road-browse-all');if(allButton)allButton.onclick=()=>{const switched=setMode('browser');root.PCG_ROAD_VIEW?.show('browser');if(switched)changed();};
    const browseFind=get('pc-road-browse-find');if(browseFind)browseFind.onclick=()=>{browseRequest='find';changed();};
    let nearestK=null,inspectK=null;
    const direct=get('pc-road-near');
    if(direct)direct.onclick=e=>{
      e?.preventDefault?.();e?.stopPropagation?.();
      if(nearestK===null)return;
      setMode('browser');root.PCG_ROAD_VIEW?.show('browser');inspectK=nearestK;browseRequest='nearest';get('pc-road-comparison').dataset.opened='';changed();
    };
    function update({ base, scan, odds, K, routeFor, enrich, includeNonBonusForms, candidateName, candidateTier, showAll, choose, scope, lookupPreview, lookupContext, findPreview }) {
      const eligibleHits = (scan.merged || []).filter(hit => odds.next({ ...scan, merged: [hit] }));
      const keyOf = hit => base + hit.gap;
      const rowsAt = hit => routeFor(hit).species.filter(row => odds.eligible(row.chId, hit.tier))
        .map(row => enrich({ ...row, K: keyOf(hit) }));
      const visibleAt = hit => UI.filterCandidates(UI.displayDexCandidates(rowsAt(hit), includeNonBonusForms),
        { name: candidateName, tier: candidateTier, capturableOnly: !showAll });
      const near=eligibleHits.find(h=>keyOf(h)===nearestK);
      let request = browseRequest; browseRequest = '';
      const searchKey = JSON.stringify([scope,candidateName?.trim(),candidateTier,includeNonBonusForms,showAll]);
      if(searchKey!==findKey){findKey=searchKey;findAt=null;if(!lookup)browseMessage='';}
      if(suspendedLookup&&scope&&suspendedLookup.scope!==scope)suspendedLookup=null;
      if (lookup && scope && lookup.scope !== scope) { lookup = null; browseRequest = ''; }
      queryScope=scope||'';
      if(lookup?.exact&&lookup.running&&!request)request='lookup';
      const matches = row => !!lookup && lookup.ids.has(row.id);
      if(lookup){
        const changedContext=lookup.context!==undefined && lookupContext!==lookup.context;
        let expired=lookup.k!=null&&base>lookup.k;
        if(lookup.exact&&!expired&&lookup.firstFruit?.k<base){lookup.firstFruit=null;if(lookup.directK!=null)lookup.k=lookup.directK;}
        if(lookup.exact&&!expired&&lookup.result==='direct'&&lookup.base!==base&&lookup.directK!=null){
          const hit=eligibleHits.find(h=>keyOf(h)===lookup.directK);
          try{const row=hit&&rowsAt(hit).find(matches);const exact=row&&exactRow(row,base,lookup.allowRandom);expired=!exact||!UI.actionable(exact,base);}catch{expired=true;}
        }
        if(lookup.exact&&(changedContext||expired)){lookup.at=lookup.k=lookup.base=null;lookup.firstFruit=null;lookup.directK=null;lookup.randomK=null;lookup.blockedK=null;lookup.blocked=false;lookup.running=true;request='lookup';}
        else if(!request&&changedContext&&lookup.followNearest&&lookup.result!=='direct'){
          lookup.at=lookup.k=lookup.base=null;request='lookup';
        }
        if(['next','prev','find'].includes(request))lookup.followNearest=false;
        lookup.context=lookupContext;
      }
      if(request&&request!=='nearest')inspectK=null;
      if(request==='nearest'){
        if(near){lookup=null;rememberBrowse(keyOf(near),base);}
        else {inspectK=null;browseMessage='最近闪点已变化，请重新查看';}
      }
      else if (request === 'default') { lookup = browse = lastBrowse = findAt = null; browseMessage = ''; remember(); }
      else if(lookup?.exact&&['lookup','find','next','prev'].includes(request)){
        const token=lookup;token.running=true;
        const hits=eligibleHits.filter(hit=>keyOf(hit)>=base&&(token.at==null||keyOf(hit)>token.at)).slice(0,4);
        let found=null,failed=null;
        for(const hit of hits){
          const k=keyOf(hit);
          try{
            const raw=routeFor(hit).species.filter(row=>odds.eligible(row.chId,hit.tier));
            const row=raw.find(matches),exact=row&&exactRow(row,base,token.allowRandom===true);
            if(row&&!exact&&!token.randomK){const chance=exactRow(row,base,true);if(familyChance(chance)&&UI.actionable(enrich({...chance,K:k}),base))token.randomK=k;}
            if(exact&&UI.actionable(enrich({...exact,K:k}),base)){found=hit;token.at=k;break;}
            if(row){token.blocked=true;token.blockedK??=k;}
            if(!token.firstFruit&&lookupPreview){
              const proposals=lookupPreview(hit,raw,[token.id]);
              const p=proposals?.filter(p=>p?.track?.id===token.id&&exactRow(p.track,base,true)&&Array.isArray(p.keys)&&p.keys.length)
                .sort((a,b)=>a.keys.length-b.keys.length)[0];
              if(p)token.firstFruit={k,keys:[...p.keys],random:!!familyChance(p.track)};
            }
            token.at=k;
          }catch{failed=hit;break;}
        }
        if(found){token.k=token.directK=keyOf(found);token.base=base;token.result='direct';token.running=false;browseMessage='已找到最近无需额外用果的目标方案';}
        else if(failed){token.running=false;token.result='unknown';browseMessage='K '+keyOf(failed)+' 计算失败，结果待核实，重新搜索重试';}
        else if(eligibleHits.some(hit=>keyOf(hit)>=base&&keyOf(hit)>token.at)){token.running=true;browseMessage='正在分批查找，已核对至 K '+token.at+'，自动继续';continueExact(token);}
        else{token.running=false;token.k=token.randomK??token.firstFruit?.k??token.blockedK??null;token.base=base;token.result=token.randomK?'random':token.firstFruit?'projected':token.blocked?'blocked':'none';
          if(token.result==='random')token.directK=token.randomK;
          browseMessage=token.randomK?'可直接追踪所选形态，也可能遇到同家族其他成员':token.firstFruit?'扫描范围内没有无需额外用果的可执行目标；已找到用果试算':token.blocked?'有目标遭遇但入图/投球条件未通过，待核实':token.regionLocked?'目标地区未解锁':'扫描范围内未找到该精确形态';}
      }
      else if (lookup && ['lookup','find','next','prev'].includes(request)) {
        const previous = lookup.at;
        const hits = request === 'prev' ? [...eligibleHits].reverse().filter(hit => keyOf(hit) < (previous ?? Infinity)).slice(0,4) :
          eligibleHits.filter(hit => previous == null || keyOf(hit) > previous).slice(0,4);
        let last=null, found=null, failed=null;
        for(const hit of hits){
          try {
            const raw=routeFor(hit).species.filter(row=>odds.eligible(row.chId,hit.tier));
            // 图鉴主动查阅与自动挑选不同：先停在实际有目标物种的最近K，即使投球未通过或有效落点已过。
            const actual=raw.filter(matches), virtual=!actual.length&&lookupPreview?.(hit,raw,[...lookup.ids]).some(p=>matches(p.track));
            last=hit;
            if(actual.length||virtual){found=hit;lookup.result=actual.some(row=>{
              const checked=enrich({...row,K:keyOf(hit)});
              return UI.actionable(checked,base);
            })?'direct':actual.length?'blocked':'projected';break;}
          }catch{failed=hit;break;}
        }
        if(!found)lookup.result='none';
        if(last){lookup.at=keyOf(last);lookup.k=lookup.at;lookup.base=base;}
        browseMessage=failed?'K '+keyOf(failed)+' 计算失败，再次搜索重试':found?'已找到缺项或可进化前置的近点方案，按实际果效和入图条件核对':
          hits.length?'本批未找到，再次搜索继续':'当前扫描范围内无更多闪点';
      }
      else if (request === 'next' || request === 'prev') {
        const at = browse?.k ?? previousDisplayK ?? K;
        const hit = request === 'next' ? eligibleHits.find(hit => keyOf(hit) > at) :
          [...eligibleHits].reverse().find(hit => keyOf(hit) < at);
        if (hit) { rememberBrowse(keyOf(hit), base); browseMessage = ''; }
        else browseMessage = '已到本次扫描边界';
      } else if (request === 'find') {
        if (!candidateName.trim()) browseMessage = '请输入精灵名再跨点搜索';
        else {
          // 新名称从最近可核对闪点开始；同一查询每次最多四个 K，失败不跳过未计算闪点。
          const hits = eligibleHits.filter(hit => findAt == null || keyOf(hit) > findAt).slice(0, 4);
          let found = null, last = null, failed = null;
          for (const hit of hits) {
            try {
              const match = visibleAt(hit).some(row => UI.actionable(row,base)) || findPreview?.(hit,routeFor(hit).species)?.some(p=>p.track?.safe);
              last = hit;
              if (match) { found = hit; break; }
            } catch { failed = hit; break; }
          }
          if (last) { findAt = keyOf(last); rememberBrowse(findAt, base); }
          browseMessage = failed ? 'K ' + keyOf(failed) + ' 计算失败，下次搜索将重试' : found ? '已找到符合当前筛选的精灵' :
            hits.length ? '本批未找到；再次搜索继续' : '当前扫描范围内无更多闪点';
        }
      }
      let browsing = null, invalidBrowse = '';
      let shownBrowse=lookup?lookup.k==null?null:lookup:browse;
      if (lookup && !shownBrowse) browsing={next:null,K:K,routing:{species:[]}};
      if (shownBrowse) {
        const hit = eligibleHits.find(hit => keyOf(hit) === shownBrowse.k);
        const raw = (scan.merged || []).find(hit => keyOf(hit) === shownBrowse.k);
        if (base < shownBrowse.base) invalidBrowse = '进度回退，无法确认旧闪点';
        else if (base > shownBrowse.k) invalidBrowse = '旧闪点已过期';
        else if (!hit) invalidBrowse = raw ? '当前实际异色加成不足' : '旧闪点不在当前扫描范围内，无法验证';
        if (!invalidBrowse) {
          try { const route=routeFor(hit);browsing={next:hit,routing:lookup?.exact?{...route,species:route.species.filter(matches).map(row=>exactRow(row,base,randomPreview(lookup))||{...row,safe:false,routes:[]})}:route}; }
          catch { invalidBrowse = '当前路线预测未就绪，无法验证旧闪点'; }
        }
        if (invalidBrowse) browsing = { next: null, K: shownBrowse.k, routing: { species: [] } };
      }
      // 自动保存的历史推荐不等同手动浏览；旧版只有隐藏图鉴候选的推荐恢复时回到新推荐。
      if (!lookup && browse?.source === 'auto' && browsing?.next) {
        const oldRows = rowsAt(browsing.next);
        if (oldRows.length && !oldRows.some(row => UI.displayDexPass(row, includeNonBonusForms))) {
          shownBrowse = browse = lastBrowse = browsing = null; browseMessage = ''; remember();
        }
      }
      let priorSpeciesReason = '';
      if (!lookup && !invalidBrowse && browse?.id != null && browsing?.next) {
        const row = browsing.routing.species.find(row => row.id === browse.id && odds.eligible(row.chId, browsing.next.tier));
        if (!row) priorSpeciesReason = '原精灵在当前遭遇条件下无候选路线';
        else {
          const fresh = enrich({ ...row, K: browse.k });
          if (!UI.displayDexPass(fresh, includeNonBonusForms)) priorSpeciesReason = '原精灵当前不符合图鉴筛选';
          else if (!root.PCG_ROUTING.selectRoute(fresh, base, true)) priorSpeciesReason = '原精灵已无安全入图路线';
          else if (fresh.captureOutcome.state !== 'catch') priorSpeciesReason = '原精灵当前投球结果：' + (fresh.captureOutcome.label || '未知');
          else if (!UI.filterCandidates([fresh], { name: candidateName, tier: candidateTier }).length) priorSpeciesReason = '原精灵被名称或稀有度筛选隐藏';
        }
      }
      const display = choose(browsing);
      previousDisplayK = display.next ? display.K : null;
      if (request === 'default') suppressedK = display.K;
      // 未手选的真实可见默认列表仅在绝对K改变时写一次。明确保存或返回推荐优先。
      if (!lookup && !browse && visible() && display.next && display.K !== suppressedK &&
        (!lastBrowse || (lastBrowse.source === 'auto' && lastBrowse.k !== display.K))) {
        lastBrowse = { k: display.K, base, id: null, source: 'auto' };
        remember();
      }
      const status = [
        shownBrowse ? '查看 K ' + shownBrowse.k + ' · 剩余 ' + Math.max(0, shownBrowse.k - base) + ' 场（仅查看）' : lookup?'等待图鉴查找':'推荐 K ' + display.K,
        lookup&&('图鉴查找：'+lookup.name+(lookup.exact?'（精确形态，仅查看）':'（含可进化前置，仅查看）')+(lookup.regionLocked?' · 图鉴地区未解锁':'')+({held:' · 库存已持有',evolve:' · 库存可进化',unknown:' · 库存待核实'}[lookup.stockState]||'')),
        invalidBrowse || priorSpeciesReason,
        browseMessage
      ].filter(Boolean).join(' · ');

      get('pc-road-browse-status').title='当前加成可用 '+eligibleHits.length+' 点 · 扫描至 K '+(scan.merged?.length?keyOf(scan.merged.at(-1)):base);
      const queryStatus=get('pc-road-query-status');if(queryStatus) {
        const ready=lookup?.result==='direct'||lookup?.result==='projected';
        queryStatus.textContent=!lookup?.exact?'':invalidBrowse||priorSpeciesReason||
          (lookup.running?'正在查找 '+lookup.name+' 的可用闪点…':ready?'':browseMessage.replace(/^K \d+ /,'该闪点'));
        queryStatus.title=lookup?.exact?status:'';
      }
      exactControls(base);return { view: display, invalidBrowse, status, lookup: !!lookup, exact:lookup?.exact===true,allowRandom:randomPreview(lookup), lookupIds: lookup?[...lookup.ids]:[], matches };
    }
    function compare({nearest,base,view,track,preview,options,save,scope,filter,lookup:lookingUp,diagnostic}){
      nearestK=nearest?base+nearest.gap:null;
      const box=get('pc-road-comparison');
      if(!box||!direct)return;
      direct.hidden=nearestK===null;
      get('pc-road-default').textContent=browse&&track?'返回追踪':'推荐';
      const inspecting=nearestK===inspectK&&inspectK!==null&&inspectK===view.K&&!!view.next&&!lookingUp;
      const ahead=nearestK!==null&&nearestK<(track?.K??view.K)&&!lookingUp;
      direct.textContent='看近点';
      get('pc-status').onclick=e=>{if(e.target.closest?.('.pc-next'))direct.onclick(e);};
      const openDiagnostic=()=>{
        const diag=get('pc-nearest-diagnostic');
        if(diag){const metrics=get('pc-status')?.closest?.('.pc-metrics-details');if(metrics)metrics.open=true;diag.open=true;diag.scrollIntoView?.({block:'nearest'});}
      };
      if (lookingUp) {
        box.hidden=true;
        if (!lookup||!view.next) {UI.renderNearPlans?.(get);return;}
        const ids=[...lookup.ids], raw=view.raw||[], actual=raw.filter(r=>lookup.ids.has(r.id));
        const counts={direct:0,flee:0,unknown:0,unsafe:0};
        for(const row of actual){
          const result=root.PCG_CAPTURE_OUTCOME.evaluate(save,row,view.K,options.odds);
          if(!root.PCG_ROUTING.selectRoute(row,base,true))counts.unsafe++;
          else if(result.state==='catch')counts.direct++;
          else if(result.state==='flee')counts.flee++;
          else counts.unknown++;
        }
        let plans=[],previewFailed=false;
        try{plans=options.lookupPlans||preview(save,view.next,raw,{...options,base,targetIds:ids,includeNonBonusForms:'all',name:'',tier:'all',compareCapture:true,lookupExperiment:true}).proposals.filter(p=>lookup.ids.has(p.track.id));}
        catch{previewFailed=true;}
        const reasons=[counts.direct?'当前可选 '+counts.direct+' 种':'',counts.flee?'当前预计脱球 '+counts.flee+' 种':'',
          counts.unknown?'投球待核实 '+counts.unknown+' 种':'',counts.unsafe?'入图窗口不可用 '+counts.unsafe+' 种':'',
          !actual.length?'当前果效无目标遭遇':'',plans.length?'用果试算 '+plans.length+' 种（未生效）':previewFailed?'用果方案待核实':''].filter(Boolean);
        get('pc-road-browse-status').textContent+=' · '+reasons.join(' · ');if(lookup.exact&&get('pc-road-query-status'))get('pc-road-query-status').title=get('pc-road-browse-status').textContent;
        UI.renderNearPlans?.(get); // 同一闪点的用果候选已并入主列表，不再另列。
        return;
      }
      // 默认同一点不重复占用候选空间；更近、或用户明确查看的比较复用顶部摘要控制。
      if (!diagnostic || nearestK===null || (!inspecting&&!ahead)) {box.hidden=true;UI.renderNearPlans?.(get);return;}
      const raw=diagnostic.raw;
      let plans=[];
      if (inspecting||ahead) {
        try { plans=preview(save,nearest,raw,{...options,base,includeNonBonusForms:'all',name:'',tier:'all',compareCapture:true}).proposals; }
        catch { /* 原目标与只读诊断保持，果子方案未核实 */ }
      }
      const allowed=row=>UI.displayDexPass(row,scope)&&UI.filterCandidates([row],filter).length;
      const inside=plans.filter(p=>allowed(p.track));
      const outside=diagnostic.items.filter(r=>r.safe&&r.captureOutcome.state==='catch'&&!allowed(r));
      const extra=plans.filter(p=>!allowed(p.track));
      const best=inside[0]||plans[0];
      const caption=best?best.track.name+' · 需'+best.keys.map(k=>root.PCG_BERRIES.catalog[k].name+' ×1（有 '+root.PCG_BERRIES.count(save,k)+'）').join('、')+(inside.length?'':' · 范围外'):'';
      const lead=track?'仍追踪'+(track.name||root.PC_DATA[track.id]?.n||'#'+track.id)+' · '+Math.max(0,track.K-base)+' 场':'仅查看，不改追';
      const counts='范围内可直追 '+diagnostic.shown+' 种 · 用果可新增 '+inside.length+' 种（试算） · 范围外 '+(outside.length+extra.length)+' 种';
      if(inspecting){
        box.textContent=counts+' · '+(caption||diagnostic.short)+' ›';
        UI.renderNearPlans?.(get,{plans:plans.filter(p=>!options.unifiedIds?.has(p.track.id)),outside,save,scope,filter,authorized:options.authorized,allowCapture:options.allowCapture,selected:options.selected,
          active:Object.keys(root.PCG_BERRIES.catalog).filter(k=>root.PCG_BERRIES.active(save,root.PCG_BERRIES.catalog[k].family,options.now)?.key===k).map(k=>root.PCG_BERRIES.catalog[k].name).join('、')});
        if(inside.some(p=>!p.keys.some(k=>root.PCG_BERRIES.catalog[k].family==='capture'))&&options.enabled){
          const details=get('pc-preview')?.querySelector?.('details');
          if(details&&box.dataset.opened!==String(inspectK)){details.open=true;box.dataset.opened=String(inspectK);}
        }
        get('pc-road-browse-status').textContent='查看 +'+nearest.gap+' 场 · '+lead;
        box.onclick=e=>{e?.preventDefault?.();e?.stopPropagation?.();const panel=get('pc-road-near-plans');if(panel&&!panel.hidden){panel.open=true;panel.scrollIntoView?.({block:'nearest'});}else openDiagnostic();};
      }else{
        UI.renderNearPlans?.(get);box.dataset.opened='';
        const current=diagnostic.items.find(r=>r.exclusion==='current');
        box.textContent=(ahead?'途中 +'+nearest.gap+' 场':'最近点')+' · '+(current?current.name+' · '+counts:caption||diagnostic.short)+' ›';
        box.onclick=direct.onclick;
      }
      direct.hidden=true;
      box.dataset.inspecting=String(inspecting);
      box.title=box.textContent;
      box.setAttribute('aria-label',box.textContent);
      box.hidden=false;

    }
    return { update, compare, restore, pause, recommend() { inspectK=null;suspendedLookup=null;queryMessage=allMessage='';lookup = browse = lastBrowse = null; browseRequest = 'default'; browseMessage = ''; remember(); },
      finish(k) { if (browse?.k !== k && lastBrowse?.k !== k) return false; if (browse?.k === k) browse = null; if (lastBrowse?.k === k) lastBrowse = null; if (!lookup && !browse) { browseRequest = 'default'; browseMessage = ''; } remember(); return true; },
      view(k, base, id = null, explicit=false) { if(explicit){setMode('browser');root.PCG_ROAD_VIEW?.show('browser');lookup=null;} lastBrowse = browse = { k, base, id, source:'explicit' }; if(!lookup)browseMessage='';remember(); },
      selected(k,base,id=null) { lookup=suspendedLookup=null;queryMessage='';rememberBrowse(k,base,id); },
      lookup(query){return query?.exact?selectExact(query.id,query.scope,query):startLookup(query);},
      bindSearch, showPick, setMode, localInput, clearQuery, selectExact, suggestions, nearPreview, get allMode(){return allMode;},get recent(){return [...recent];},get savedQuery(){return savedQuery;},get exact(){return lookup?.exact===true;},get exactRunning(){return lookup?.existingAutomation===true;}, get looking(){return !!lookup;}, get active() { return !!browse||!!lookup; }, get inspecting() { return inspectK!==null||!!lookup||browse?.source==='explicit' && browse.id==null; }, get displayK() { return previousDisplayK; }, get snapshot() { return lastBrowse; } };
  }
  // 游标只越过已排除的闪点；“找到”还不代表预约已接稳该点。
  function createFixedSearch(clock=Date.now){
    let key='',owner=null,cursor=null,failure=null;
    const waitFor=(K,reason)=>({waiting:true,reason:'闪点 K '+K+' '+reason+'，保留目标，稍后自动复核'});
    function defer(K,reason) {
      const delay=failure?.K===K?Math.min(30000,failure.delay*2):1000;
      failure={K,reason,delay,retryAt:clock()+delay};return waitFor(K,reason);
    }
    return ({record,scope,base,scan,odds,contextKey,routeFor,enrich})=>{
      if(!record?.fixedTarget||record.scope!==scope||!knownId(record.id,scope)||!record.needsNext||
        record.paused||record.armed||record.entered||!Number.isSafeInteger(base)||base<record.lastBase)return null;
      const nextKey=JSON.stringify([scope,record.id,record.K,record.allowRandom,contextKey]);
      if(nextKey!==key||owner!==record){key=nextKey;owner=record;cursor=record.K;failure=null;}
      const hits=(scan.merged||[]).filter(h=>base+h.gap>cursor&&base+h.gap>=base&&odds.next({...scan,merged:[h]})).slice(0,4);
      for(const hit of hits){
        const K=base+hit.gap;
        if(failure?.K===K&&clock()<failure.retryAt)return waitFor(K,failure.reason);
        try{
          const row=routeFor(hit).species.find(r=>r.id===record.id&&odds.eligible(r.chId,hit.tier)),safe=row&&exactRow(row,base,record.allowRandom===true);
          if(safe){
            const checked=enrich({...safe,K});
            if(checked.captureOutcome?.state==='unknown')return defer(K,'的投球条件待核实');
            if(root.PCG_HUD_UI.actionable(checked,base)){failure=null;return{row:checked,K,tier:hit.tier};}
          }
          cursor=K;failure=null;
        }catch{
          return defer(K,'的路线暂未读全');
        }
      }
      return null;
    };
  }
  function planNext({ save, base, scan, odds, ignoreCurrent = false, track, nearFilter, includeNonBonusForms, allowFallback = false, fallbackMode = 'any', wishItems = [], routingFor, inventoryFor = () => root.PCG_SHINY_INVENTORY.create(save) }) {
    const first = odds.next(scan);
    if (!first) return { next: null, routing: { species: [] } };
    const keepCurrent = !ignoreCurrent && track && (track.restarted || track.manual || !track.captureOutcome ||
      root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds).state !== 'flee');
    const preferred = keepCurrent && base <= track.K && scan.merged.find(hit => base + hit.gap === track.K &&
      odds.next({ ...scan, merged: [hit] }));
    if (preferred) return { next: preferred, routing: routingFor(preferred) };
    // 上限物种仍会脱球的 K 无需扫描全图；这里只换推荐，不改或跳写真实序号。
    const inventory = inventoryFor();wishItems=unmetWishes(wishItems,inventory,save);let fallback=null,partial=null,normal=null,wish=null;
    for (const hit of (scan.merged || []).slice(0, 12)) {
      if (!odds.next({ ...scan, merged: [hit] }) || root.PCG_CAPTURE_OUTCOME.evaluate(save,
        { id: 10, rate: 255 }, base + hit.gap, odds).state !== 'catch') continue;
      const routing = routingFor(hit);
      if(wishItems.length){
        const row=wishedRow(routing.species.filter(r=>odds.eligible(r.chId,hit.tier)),base,base+hit.gap,save,odds,nearFilter||{},inventory,wishItems,true);
        if(row&&(!wish||row.wishPriority<wish.wish.wishPriority))wish={next:hit,routing,wish:row};
        if(wish?.wish.wishPriority===0)return wish;
      }
      if(fallbackMode==='skip')continue;
      const rows=autoRows(nearFilter?root.PCG_HUD_UI.filterCandidates(routing.species,nearFilter):routing.species,base,inventory,nearFilter||{})
        .filter(row=>root.PCG_HUD_UI.displayDexPass({...row,collection:inventory.inspect(row.id),shinyBonusGain:inventory.bonusGain(row.id)},includeNonBonusForms)&&
        root.PCG_CAPTURE_OUTCOME.evaluate(save,row,base+hit.gap,odds).state==='catch');
      if(rows.some(row=>row.familyOwned===0)){if(!wishItems.length)return {next:hit,routing};normal??={next:hit,routing};}
      if(rows.length&&!partial)partial={next:hit,routing};
      if(allowFallback&&fallbackMode==='any'&&(!fallback||fallback.owned>0)){
        const row=fallbackRow(routing.species.filter(r=>odds.eligible(r.chId,hit.tier)).map(r=>({...r,collection:inventory.inspect(r.id)})),base,base+hit.gap,save,odds,nearFilter||{},inventory);
        if(row&&(!fallback||row.familyOwned===0))fallback={next:hit,routing,owned:row.familyOwned};
      }
    }
    return wish||normal||partial||fallback||{ next: first, routing: routingFor(first) };
  }
  function buildRouting(cache, save, base, K, engine, odds, tier) {
    const eligibility = root.PC_ENCOUNTER_DATA.chapters.map((_, ch) => Number(odds.eligible(ch, tier))).join('');
    // As base advances, a fixed K has exactly the same landing windows until the first entry expires.
    // Going backwards or crossing that boundary rebuilds using the real base; selection and commit revalidate separately.
    const key = engine.cacheKey() + '|' + (save.adv?.chapter ?? '') + '|' + K + '|' + tier + '|' + eligibility;
    const old = cache.get(key);
    if (old && base >= old.base && base <= old.through) return root.PCG_ROUTING.withNatural(old,save,base,K,engine,ch=>odds.eligible(ch,tier));
    const species = root.PCG_ROUTING.build(save, base, K, engine, ch => odds.eligible(ch, tier));
    const through = root.PCG_ROUTING.stableThrough?.(species, base) ?? base;
    const result = { cacheKey: key, K, base, through, species };
    cache.set(key, result);
    if (cache.size > 16) cache.delete(cache.keys().next().value);
    return root.PCG_ROUTING.withNatural(result,save,base,K,engine,ch=>odds.eligible(ch,tier));
  }
  // 只判定未进入的指定计划是否应复核；在途凭证与互斥由业务入口继续独立核对。
  function shouldHoldFixed(track, checked, base, lead) {
    return !!track?.fixedTarget&&!track.failure&&!track.restarted&&base<=track.K&&
      (checked.state==='missed'||checked.recoverable&&checked.state==='paused'||checked.state==='deferred'&&base+lead>=track.entryK);
  }
  function readOnlyHints(save){
    const g=save?.adv?.gifts,forms=[[479,'普通','rotom-tv','森之洋馆夜间'],[47901,'加热','rotom-heat','227号道路：晴天/火山灰'],[47902,'清洗','rotom-wash','213号道路：雨天/雷暴'],[47903,'结冰','rotom-frost','217号道路：夜间暴雪'],[47904,'旋转','rotom-fan','山谷发电厂：雷暴'],[47905,'切割','rotom-mow','自豪后院：白天']];
    return [...forms.map(([id,name,key,where])=>'洛托姆·'+name+'（'+id+'） '+where+' · '+(!g?'解锁待核实':g[key]?'已解锁':id===479?'需完成对应定点捕获':'需先捕获普通洛托姆并完成对应定点捕获')),
      ...(save?.adv?.nodes||[]).flatMap((n,i)=>i>=(save.adv.node??0)&&n.special&&!n.event&&!n.way&&n.specialPoolHint?.length?['当前特殊野怪格 '+(i+1)+'：'+n.specialPoolHint.map(id=>nameOf(id)).join('、')+'（仅来源提示，时段天气未核验，不是可追踪预测）']:[])];
  }
  function reminderDue(base,K,ahead,last){
    return Number.isSafeInteger(base)&&Number.isSafeInteger(K)&&Number.isSafeInteger(ahead)&&ahead>0&&ahead<=500&&K>=base&&K-base<=ahead&&last!==K;
  }
  function chime(){
    try{const C=root.AudioContext||root.webkitAudioContext;if(!C)return false;const c=new C();if(c.state!=='running'){void c.close();return false;}
      const o=c.createOscillator(),g=c.createGain();o.frequency.value=650;g.gain.value=.04;o.connect(g);g.connect(c.destination);o.onended=()=>{void c.close();};o.start();o.stop(c.currentTime+.13);return true;
    }catch{return false;}
  }
  root.PCG_ROAD_DISPLAY_PLAN = {readOnlyHints,reminderDue,chime,cleanQueue, futureQueueRow, familyRows, create, browser, suggestions, exactRow, familyChance, acceptsManualChance, recommendedRow, autoRows, fallbackRow, wishedRow, bindWishUI, createFixedSearch, planNext, buildRouting, shouldHoldFixed };
})(typeof window !== 'undefined' ? window : globalThis);
