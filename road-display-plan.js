// 异色果效变更后独立刷新展示候选，不改变已选任务或自动追踪/恢复的规划。
(function (root) {
  'use strict';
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
  function browser({ get, changed, remember, visible }) {
    const UI = root.PCG_HUD_UI;
    let lookup = null, browse = null, lastBrowse = null, browseRequest = '', browseMessage = '', suppressedK = null, previousDisplayK = null, findKey = '', findAt = null;
    function rememberBrowse(k, base, id = null) {
      if(k!==inspectK||id!==null)inspectK=null;
      lastBrowse = { k, base, id, source: 'explicit' };
      browse = id === null ? lastBrowse : null;
      browseMessage = '';
      remember();
    }
    function restore(v) {
      inspectK=nearestK=null;
      lookup = null; browse = lastBrowse = v && Number.isSafeInteger(v.k) && Number.isSafeInteger(v.base) && v.k >= v.base ? v : null;
      browseRequest = ''; browseMessage = ''; suppressedK = previousDisplayK = findAt = null; findKey = '';
    }
    function pause(reason = '') {
      browseRequest = ''; nearestK=null; inspectK=null;
      if(direct)direct.hidden=true;
      const box=get('pc-road-comparison');if(box)box.hidden=true;
      UI.renderNearPlans?.(get);
      if (reason) get('pc-road-browse-status').textContent = reason;
    }
    for (const [id, command] of [['pc-road-prev','prev'], ['pc-road-next','next'], ['pc-road-find','find'], ['pc-road-default','default']]) {
      get(id).onclick = () => { browseRequest = command; changed(); };
    }
    let nearestK=null,inspectK=null;
    const direct=get('pc-road-near');
    if(direct)direct.onclick=e=>{
      e?.preventDefault?.();e?.stopPropagation?.();
      if(nearestK===null)return;
      inspectK=nearestK;browseRequest='nearest';get('pc-road-comparison').dataset.opened='';changed();
    };
    function update({ base, scan, odds, K, routeFor, enrich, includeNonBonusForms, candidateName, candidateTier, showAll, choose, scope, lookupPreview, lookupContext }) {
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
      if (lookup && scope && lookup.scope !== scope) { lookup = null; browseRequest = ''; }
      const matches = row => !!lookup && lookup.ids.has(row.id);
      if(lookup){
        const changedContext=lookup.context!==undefined && lookupContext!==lookup.context;
        if(!request&&changedContext&&lookup.followNearest&&lookup.result!=='direct'){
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
              const match = visibleAt(hit).some(row => root.PCG_ROUTING.selectRoute(row, base, true));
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
          try { browsing = { next: hit, routing: routeFor(hit) }; }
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
        lookup&&('图鉴查找：'+lookup.name+'（含可进化前置，仅查看）'+(lookup.regionLocked?' · 图鉴地区未解锁':'')+({held:' · 库存已持有',evolve:' · 库存可进化',unknown:' · 库存待核实'}[lookup.stockState]||'')),
        invalidBrowse || priorSpeciesReason,
        browseMessage
      ].filter(Boolean).join(' · ');

      get('pc-road-browse-status').title='当前加成可用 '+eligibleHits.length+' 点 · 扫描至 K '+(scan.merged?.length?keyOf(scan.merged.at(-1)):base);
      return { view: display, invalidBrowse, status, lookup: !!lookup, matches };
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
        if(diag?.parentElement){diag.parentElement.open=true;diag.open=true;diag.scrollIntoView?.({block:'nearest'});}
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
        try{plans=preview(save,view.next,raw,{...options,base,targetIds:ids,includeNonBonusForms:'all',name:'',tier:'all',compareCapture:true,lookupExperiment:true}).proposals.filter(p=>lookup.ids.has(p.track.id));}
        catch{previewFailed=true;}
        const reasons=[counts.direct?'当前可选 '+counts.direct+' 种':'',counts.flee?'当前预计脱球 '+counts.flee+' 种':'',
          counts.unknown?'投球待核实 '+counts.unknown+' 种':'',counts.unsafe?'入图窗口不可用 '+counts.unsafe+' 种':'',
          !actual.length?'当前果效无目标遭遇':'',plans.length?'用果试算 '+plans.length+' 种（未生效）':previewFailed?'用果方案待核实':''].filter(Boolean);
        get('pc-road-browse-status').textContent+=' · '+reasons.join(' · ');
        UI.renderNearPlans?.(get,{plans,outside:[],save,scope:'all',filter:{},authorized:false,allowCapture:false,selected:options.selected,readOnlyLookup:true});
        const panel=get('pc-road-near-plans'),opened=String(lookup.id)+':'+view.K;
        if(panel&&plans.length&&panel.dataset.lookupOpened!==opened){panel.open=true;panel.dataset.lookupOpened=opened;}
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
        UI.renderNearPlans?.(get,{plans,outside,save,scope,filter,authorized:options.authorized,allowCapture:options.allowCapture,selected:options.selected,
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
    return { update, compare, restore, pause, recommend() { inspectK=null;lookup = browse = lastBrowse = null; browseRequest = 'default'; browseMessage = ''; remember(); },
      finish(k) { if (browse?.k !== k && lastBrowse?.k !== k) return false; if (browse?.k === k) browse = null; if (lastBrowse?.k === k) lastBrowse = null; if (!lookup && !browse) { browseRequest = 'default'; browseMessage = ''; } remember(); return true; },
      view(k, base, id = null) { lookup = null; lastBrowse = browse = { k, base, id, source:'explicit' }; browseMessage = ''; remember(); },
      selected(k,base,id=null) { lookup=null;rememberBrowse(k,base,id); },
      lookup(query) {
        if(!query?.scope||!Array.isArray(query.ids)||!query.ids.length||query.ids.some(id=>!Number.isSafeInteger(id)))return false;
        lookup={...query,ids:new Set(query.ids),at:null,k:null,base:null,followNearest:true}; browseRequest='lookup';browseMessage='';changed();return true;
      }, get active() { return !!browse||!!lookup; }, get inspecting() { return inspectK!==null||!!lookup; }, get displayK() { return previousDisplayK; }, get snapshot() { return lastBrowse; } };
  }
  function planNext({ save, base, scan, odds, ignoreCurrent = false, track, nearFilter, includeNonBonusForms, routingFor, inventoryFor = () => root.PCG_SHINY_INVENTORY.create(save) }) {
    const first = odds.next(scan);
    if (!first) return { next: null, routing: { species: [] } };
    const keepCurrent = !ignoreCurrent && track && (track.restarted || track.manual || !track.captureOutcome ||
      root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds).state !== 'flee');
    const preferred = keepCurrent && base <= track.K && scan.merged.find(hit => base + hit.gap === track.K &&
      odds.next({ ...scan, merged: [hit] }));
    if (preferred) return { next: preferred, routing: routingFor(preferred) };
    // 上限物种仍会脱球的 K 无需扫描全图；这里只换推荐，不改或跳写真实序号。
    const inventory = inventoryFor();
    for (const hit of (scan.merged || []).slice(0, 12)) {
      if (!odds.next({ ...scan, merged: [hit] }) || root.PCG_CAPTURE_OUTCOME.evaluate(save,
        { id: 10, rate: 255 }, base + hit.gap, odds).state !== 'catch') continue;
      const routing = routingFor(hit);
      if ((nearFilter?root.PCG_HUD_UI.filterCandidates(routing.species,nearFilter):routing.species).some(row => root.PCG_ROUTING.selectRoute(row, base, true) &&
        root.PCG_HUD_UI.displayDexPass({ ...row, collection: inventory.inspect(row.id), shinyBonusGain: inventory.bonusGain(row.id) }, includeNonBonusForms) &&
        root.PCG_CAPTURE_OUTCOME.evaluate(save, row, base + hit.gap, odds).state === 'catch')) {
        return { next: hit, routing };
      }
    }
    return { next: first, routing: routingFor(first) };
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
  root.PCG_ROAD_DISPLAY_PLAN = { create, browser, planNext, buildRouting };
})(typeof window !== 'undefined' ? window : globalThis);
