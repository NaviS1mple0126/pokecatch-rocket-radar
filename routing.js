// 普通路线候选路由；随机进化阶段以概率表示，不改动存档。
(function (root) {
  'use strict';
  const stageEvidence = new WeakMap(); // Display-only; retains no route beyond its ordinary cache lifetime.
  const proof = new WeakMap(); // Only this pure, fixed-K producer certifies cross-encounter reuse.
  // 仅供展示；同一个不可变候选集合在第一个有效落点过去前，合法落点不变。
  const displayPlans = new WeakMap();
  function displayRoute(row, base, safeOnly) {
    // 不用旧展示缓存覆盖当前路线筛选器（包括后续独立规则变更）。
    const selector=root.PCG_ROUTING?.selectRoute||selectRoute;if(selector!==selectRoute||safeOnly!==true)return selector(row,base,safeOnly);
    const cached = displayPlans.get(row.routes);
    if (!cached || !Number.isSafeInteger(base) || base < cached.from || base > cached.through ||
        (Number.isSafeInteger(row.K) && row.K !== cached.K)) return selectRoute(row, base, safeOnly);
    const plan = cached.plan;
    return plan && {...plan, entries:[...plan.entries], window:{...plan.window}};
  }
  function build(save, base, targetK, engine = root.PCG_ENCOUNTERS.create(save), eligible = () => true) {
    const species = new Map(), chapters = root.PC_ENCOUNTER_DATA.chapters;
    const unlocked = Math.min(chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
    for (let ch = 0; ch <= unlocked; ch++) {
      if (!eligible(ch) || chapters[ch]?.league || save.link?.to && chapters[ch]?.region !== (save.link.side==='to'?save.link.to:save.link.from)) continue;
      const nodes = engine.nodes(ch), predictions = new Map();
      for (let j = 0; j < nodes.length; j++) {
        // A chapter repeats the same route object for its wild slots. Species odds depend on (node, chapter, K), not slot j.
        const node = nodes[j];
        if (!predictions.has(node)) predictions.set(node, engine.predict(node, ch, targetK));
        const prediction = predictions.get(node);
        if (!prediction) continue;
        for (const candidate of prediction.candidates || [{ id: prediction.id, probability: 1 }]) {
          if (candidate.veiled) continue;
          const prev = species.get(candidate.id);
          const info = root.PC_DATA[candidate.id] || root.PC_DATA[root.PCG_ENCOUNTERS.baseOf(candidate.id)];
          const route = {
            id: candidate.id, name: info?.n || '#' + candidate.id, rate: info?.r || 0,
            probability: candidate.probability, level: prediction.level,
            chId: ch, j, entryK: targetK - j
          };
          Object.freeze(route);
          stageEvidence.set(route,prediction.candidates || []);
          if (prev) prev.routes.push(route);
          else species.set(candidate.id, { ...route, routes: [route] });
        }
      }
    }
    let through = targetK;
    const result = [...species.values()].map(row => {
      const routes = Object.freeze(row.routes), plan = selectRoute(row, base, true);
      let until = targetK;
      for (const r of routes) if (r.entryK >= base) until = Math.min(until, r.entryK);
      through = Math.min(through, until);
      // 缓存私有副本；展示端即使修改 entries 或 window，也不影响下一次读取。
      displayPlans.set(routes, {K:targetK, from:base, through:until,
        plan:plan && {...plan,entries:[...plan.entries],window:{...plan.window}}});
      return {...row,...(plan || {safe:false,normal:false,precise:false}),routes};
    });
    if (result.length) proof.set(result,through);
    return result;
  }
  // 窗口只包含逐点预测通过的落点；绝不把中间空洞当成合法序号。
  function selectRoute(row, base, safeOnly = false) {
    const byChapter = new Map(), windows = new Map(), routes = [];
    const validK = Number.isSafeInteger(row.K);
    let natural = null;
    for (const r of row.routes || [row]) {
      if (!Number.isSafeInteger(r.entryK) || !(r.entryK >= base) || !Number.isSafeInteger(r.j) || r.j < 0 ||
          !Number.isSafeInteger(r.chId) || r.chId < 0 || !(r.probability > 0) || (validK && r.entryK + r.j !== row.K)) continue;
      if (r.natural) {
        if (!natural || r.probability > natural.probability ||
            (r.probability === natural.probability && r.entryK < natural.entryK)) natural = r;
        continue;
      }
      routes.push(r);
      if (!byChapter.has(r.chId)) byChapter.set(r.chId, []);
      byChapter.get(r.chId).push(r);
    }
    if (natural) return {...natural,entries:[natural.entryK],window:{start:natural.entryK,end:natural.entryK},safe:true,normal:true,precise:false};
    // 只为最终胜出的路线复制完整对象。相同条件下保留原始顺序。
    let best = null, bestEntries, bestWidth = -1, bestWindow;
    for (const r of routes) {
      if (!windows.has(r.chId)) windows.set(r.chId, new Map());
      const thresholds = windows.get(r.chId);
      if (!thresholds.has(r.probability)) {
        const entries = [...new Set((byChapter.get(r.chId) || []).filter(x => x.probability >= r.probability).map(x => x.entryK))].sort((a,b) => a-b);
        const at = new Map(); let w;
        for (const k of entries) { if (w && k === w.end+1) w.end=k; else w={start:k,end:k}; at.set(k,w); }
        thresholds.set(r.probability,{entries,at});
      }
      const {entries,at}=thresholds.get(r.probability), window=at.get(r.entryK);
      const width = window.end - window.start;
      const priority = !best || Number(width > 0) - Number(bestWidth > 0) ||
        r.probability - best.probability || best.entryK - r.entryK || width - bestWidth;
      if (priority > 0) {
        best = r; bestEntries = entries; bestWindow = window; bestWidth = width;
      }
    }
    return best && {...best,natural:false,entries:bestEntries,window:bestWindow,safe:true,normal:bestWidth>0,precise:bestWidth===0};
  }
  // 只接受真实场景的普通草节点，并与静态遭遇身份逐字段对应。任何未知/特殊节点中断自然路线。
  function natural(save, base, K, engine, eligible=()=>true) {
    const a=save?.adv,ch=a?.chapter, gap=K-base;
    if(!Number.isSafeInteger(gap)||gap<0||gap>= (a?.nodes?.length??0)||!Number.isSafeInteger(ch)||!eligible(ch)||!Array.isArray(a.nodes)||!Number.isSafeInteger(a.node)||a.node<0||
      a.event||a.zone||a.league||a.tower||a.pending||a.reward)return null;
    const current=a.nodes[a.node],activeWild=a.battle?.kind==='wild';
    if(a.battle&&!(activeWild?current?.type==='wild'&&a.battle.wk===base-1:['trainer','gym'].includes(current?.type)&&a.battle.kind===current.type))return null;
    const special=n=>n.phenom||n.event||n.way||n.special||n.megaRaid||n.static||n.roam;
    if(a.battle&&special(a.nodes[a.node]))return null;
    const start=a.node+(activeWild?1:0);let remaining=gap;
    for(let i=start;i<a.nodes.length;i++){
      let n=a.nodes[i];if(!n)return null;if(n.type==='item'&&n.phenom&&!n.event&&!n.way&&!n.special&&!n.megaRaid&&!n.static&&!n.roam)continue;if(special(n)&&!(n.type==='wild'&&n.phenom&&n.phenomenon&&!n.event&&!n.way&&!n.special&&!n.megaRaid&&!n.static&&!n.roam))return null;
      if(n.type!=='wild'){if(!['heal','item','loot','chest','berry','candy','trainer','gym'].includes(n.type))return null;continue;}
      if(remaining-->0)continue;
      if(Number.isSafeInteger(n.routeId)){const identity=a.routeIdentities?.[n.routeId];if(!identity)return null;n={...n,...identity};}
      if(!n.name||!n.bg||!Array.isArray(n.lv)||n.weatherOverride||n.weather!==undefined||n.hasPool||n.pool||n.hasVeil||n.veil||n.veilIds?.length)return null;
      const canonical=x=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort()):x||null;
      const same=(x,y)=>JSON.stringify(canonical(x))===JSON.stringify(canonical(y));
      const matches=[...new Set(engine.nodes(ch))].filter(r=>r.name===n.name&&r.bg===n.bg&&same(r.areas,n.areas)&&same(r.species,n.species)&&same(r.lv,n.lv)&&same(r.habitat,n.habitat)&&same(r.climate,n.climate)&&!!r.explicitIndoor===!!n.indoor);
      if(matches.length!==1)return null;
      const p=n.phenom?engine.predictPhenomenon?.(matches[0],ch,K,n.phenomenon):engine.predict(matches[0],ch,K);
      if(!p)return null;
      return {chId:ch,index:i,routeName:matches[0].name,weather:engine.weather?.(matches[0],ch)??null,phase:engine.phase,phenomenon:n.phenom===true,candidates:(p.candidates||[{id:p.id,probability:1}]).filter(c=>!c.veiled&&c.probability>0),level:p.level};
    }
    return null;
  }
  function withNatural(result,save,base,K,engine,eligible){
    const n=natural(save,base,K,engine,eligible);if(!n?.candidates.length)return result;
    const species=[...result.species];
    for(const c of n.candidates){
      const info=root.PC_DATA[c.id]||root.PC_DATA[root.PCG_ENCOUNTERS.baseOf(c.id)];
      const route={id:c.id,name:info?.n||'#'+c.id,rate:info?.r||0,chId:n.chId,j:K-base,entryK:base,probability:c.probability,level:n.level,phenomenon:n.phenomenon===true,natural:true,normal:true,precise:false,stageCandidates:n.candidates};
      const at=species.findIndex(r=>r.id===c.id), old=species[at], routes=[...(old?.routes||[]),route], row={...old,...route,routes,entries:[base],safe:true,window:{start:base,end:base}};
      if(at<0)species.push(row);else species[at]=row;
    }
    return {...result,species};
  }
  // Reuse the exact prediction that produced the displayed route, never re-run a whole
  // encounter stage purely to explain its possible family forms.
  function stageCandidates(row) {
    if(row?.natural)return row.stageCandidates;
    const route=(row?.routes||[]).find(r=>r.chId===row.chId&&r.j===row.j&&r.entryK===row.entryK);
    return route&&stageEvidence.get(route);
  }
  function trackState(track, base, contextKey) {
    if (!track || base > track.K || track.contextKey !== contextKey) return 'invalid';
    if (track.restarted) return 'waiting';
    const entries = track.entries || [track.entryK];
    if (base > Math.max(...entries)) return 'missed';
    return entries.includes(base) ? 'ready' : 'pending';
  }
  root.PCG_ROUTING = { build, natural, withNatural, trackState, selectRoute, displayRoute, stageCandidates, stableThrough: (rows,base) => proof.get(rows) ?? base };
})(typeof window !== 'undefined' ? window : globalThis);
