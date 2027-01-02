// 图鉴与实持库存分开；已有闪光只作为可进化资源，不写图鉴或执行进化。
(function (root) {
  'use strict';
  function individuals(save, includeStash = false) {
    const out = new Map();
    const visit = entry => {
      const mon = entry?.mon || entry;
      if (!mon || typeof mon !== 'object' || Array.isArray(mon) || !mon.uid || !Number.isSafeInteger(mon.id)) return;
      const old = out.get(String(mon.uid));
      if (!old || !old.shiny && mon.shiny) out.set(String(mon.uid), mon);
    };
    for (const list of [save?.mons, save?.team, save?.pension?.mons]) if (Array.isArray(list)) list.forEach(visit);
    for (const slot of save?.under?.slots || []) if (Array.isArray(slot?.mons)) slot.mons.forEach(visit);
    if (includeStash && Array.isArray(save?.link?.stash?.mons)) save.link.stash.mons.forEach(visit);
    return [...out.values()];
  }
  function graph() {
    const children = new Map(), parent = new Map();
    const add = (from, to) => {
      from = Number(from); to = Number(to);
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from === to) return;
      if (!children.has(from)) children.set(from, []);
      if (!children.get(from).includes(to)) children.get(from).push(to);
      if (!parent.has(to)) parent.set(to, from);
    };
    for (const [id, from] of Object.entries(root.PC_CATCH.prevo || {})) add(from, id);
    for (const [id, form] of Object.entries(root.PC_FORM_DATA || {})) {
      // 形态专属进化边覆盖基础物种的默认边，不能把不同形态折成一只。
      for (const to of form.evolvesTo || []) {
        const old = parent.get(Number(to));
        if (old !== undefined && old !== Number(id)) children.set(old, (children.get(old) || []).filter(n => n !== Number(to)));
        parent.delete(Number(to)); add(id, to);
      }
    }
    return { children, parent };
  }
  // 属性收益缓存只看已登记闪光与当前背包库存/进化图，真实 K 推进无需重算。
  let bonusCache = null;
  function create(save) {
    const { children, parent } = graph(), lit = root.PCG_SAVE.shinyDexIds(save);
    const held = new Map(), other = new Map();
    const members = individuals(save);
    for (const m of members) if (m.shiny) held.set(m.id, (held.get(m.id) || 0) + 1);
    const currentIds = new Set(members.map(m => String(m.uid)));
    for (const m of save?.link?.stash?.mons || []) {
      const mon = m?.mon || m;
      if (mon?.uid && mon.shiny && !currentIds.has(String(mon.uid))) other.set(mon.id, (other.get(mon.id) || 0) + 1);
    }
    const families = new Map(), memo = new Map();
    function familyRoot(id) {
      const seen = new Set();
      while (parent.has(id) && !seen.has(id)) { seen.add(id); id = parent.get(id); }
      return id;
    }
    function family(id, removeOne = false) {
      const key = familyRoot(id);
      if (!removeOne && families.has(key)) return families.get(key);
      const nodes = [], depth = new Map();
      function walk(n, d) {
        if (depth.has(n)) return;
        depth.set(n, d); nodes.push(n);
        for (const child of children.get(n) || []) walk(child, d + 1);
      }
      walk(key, 0);
      const covered = new Set(lit);
      function bestPath(n, seen = new Set()) {
        if (seen.has(n)) return [];
        const next = new Set(seen); next.add(n);
        let best = [];
        const score = path => path.reduce((sum, v) => sum + Number(!covered.has(v)), 0);
        for (const child of children.get(n) || []) {
          const path = bestPath(child, next);
          if (score(path) > score(best)) best = path;
        }
        return [n, ...best];
      }
      // 下游个体先分配，避免祖先库存抢占其唯一可补的分支。
      for (const n of [...nodes].sort((a, b) => depth.get(b) - depth.get(a) || a - b)) {
        for (let count = 0; count < Math.min(Math.max(0,(held.get(n) || 0) - Number(removeOne && n === id)), nodes.length); count++) {
          for (const v of bestPath(n)) covered.add(v);
        }
      }
      function demand(n, seen = new Set()) {
        if (seen.has(n)) return 0;
        const next = new Set(seen); next.add(n);
        return Math.max(Number(!covered.has(n)), (children.get(n) || []).reduce((sum, child) => sum + demand(child, next), 0));
      }
      const result = { key, nodes, covered, need: demand(key), bestPath };
      if (!removeOne) families.set(key, result); return result;
    }
    // 每个闪光个体只能保留为自身或进化为一个后代。按最大匹配核对家族盒藏缺口，与已登记图鉴分开。
    const boxMemo=new Map();
    function boxGain(id){
      if(boxMemo.has(id))return boxMemo.get(id);
      const f=family(id),members=[];
      for(const n of f.nodes)for(let i=0;i<Math.min(held.get(n)||0,f.nodes.length);i++)members.push(n);
      const slots=new Map(),reachable=new Map();
      function descendants(n,seen=new Set()){
        if(seen.has(n))return [];
        seen.add(n);return [n,...(children.get(n)||[]).flatMap(c=>descendants(c,seen))];
      }
      function assign(index,seen=new Set()){
        const mon=members[index];if(!reachable.has(mon))reachable.set(mon,descendants(mon));
        for(const target of reachable.get(mon)){
          if(seen.has(target))continue;
          seen.add(target);
          if(!slots.has(target)||assign(slots.get(target),seen)){slots.set(target,index);return true;}
        }
        return false;
      }
      members.forEach((_,i)=>assign(i));
      const old=slots.size;while(slots.size<f.nodes.length){members.push(id);if(!assign(members.length-1))break;}
      const gain=slots.size-old;boxMemo.set(id,gain);return gain;
    }
    function inspect(id) {
      if (memo.has(id)) return memo.get(id);
      const f = family(id), registered = lit.has(id), count = held.get(id) || 0;
      const gain = f.bestPath(id).reduce((sum, n) => sum + Number(!f.covered.has(n)), 0);
      const childrenHere = children.get(id) || [];
      const hasFamily = f.nodes.some(n => lit.has(n) || held.has(n));
      const missingLower = !registered && (childrenHere.length > 0 || !parent.has(id)) && hasFamily;
      const label = !registered ? missingLower ? '缺初阶／前置闪' : hasFamily ? '缺分支闪' : '缺家族闪'
        : !count ? '已点亮·未持有' : '已持有 ' + count + ' 只';
      const result = { id, registered, held: count, otherHeld: other.get(id) || 0, familyNeed: f.need,
        gain, familyNew:!hasFamily, label, coveredByStock: !registered && f.covered.has(id),
        note: label + ' · 本背包家族需抓 ' + f.need + ' 只（数量已扣除可进化的已有闪光，图鉴项数不等于抓取只数）' +
          (!registered && f.covered.has(id) ? '（该项可用已有个体进化补齐）' : '') +
          (other.has(id) ? ' · 另一背包持有 ' + other.get(id) + ' 只，未抵扣本背包' : '') };
      memo.set(id, result); return result;
    }
    // 原生在线快照明确缺数据时不猜满仓；旧离线快照仍可用现有家族图作本地参考。
    function roadFamily(id,ch){
      if(save.adv?.roadFamily!==undefined)return nativeRoadFamily(save,id,ch);
      const f=family(id),owned=f.nodes.reduce((sum,n)=>sum+(held.get(n)||0),0);
      return {owned,remaining:Math.max(0,f.nodes.length+1-owned)};
    }
    const pathMemo = new Map();
    function evolutionPaths(id) {
      if (pathMemo.has(id)) return pathMemo.get(id);
      function paths(n, visited = new Set()) {
        if (visited.has(n)) return [];
        const seen = new Set(visited); seen.add(n);
        const next = (children.get(n) || []).flatMap(child => paths(child, seen));
        return next.length ? next.map(path => [n, ...path]) : [[n]];
      }
      const result = paths(id);
      pathMemo.set(id, result); return result;
    }
    let plan;
    function bonusGain(id, removeOne = false) {
      const module = root.PCG_SHINY_BONUS;
      if (!module) return null;
      if (!plan) {
        const key = JSON.stringify([[...lit].sort((a, b) => a - b), [...held].sort((a, b) => a[0] - b[0])]);
        if (!bonusCache || bonusCache.key !== key || bonusCache.module !== module ||
            bonusCache.prevo !== root.PC_CATCH.prevo || bonusCache.forms !== root.PC_FORM_DATA) {
          const groups = [];
          for (const [mon, count] of held) {
            const paths = evolutionPaths(mon);
            // 超过可达图鉴总数的重复个体不可能新增基础编号，避免无意义组合。
            const cap = new Set(paths.flat()).size;
            for (let i = 0; i < Math.min(count, cap); i++) groups.push(paths);
          }
          bonusCache = { key, module, prevo: root.PC_CATCH.prevo, forms: root.PC_FORM_DATA,
            plan: module.create(save).stockPlan(groups) };
        }
        plan = bonusCache.plan;
      }
      const paths=evolutionPaths(id);
      return plan.marginal(paths, removeOne && (held.get(id)||0)>0 && held.get(id)<=new Set(paths.flat()).size).gain;
    }
    // 新的显示收益异常时退为待核实，不能中断旧的补图鉴追踪链。
    const safeBonusGain = id => { try { return bonusGain(id); } catch { return null; } };
    // The marginal loss of one exact-form individual depends on counts, not UID.
    // Reuse this read-only snapshot's graph, registered IDs and stock plan; never include promised incoming stock in sale proof.
    const lossMemo=new Map();
    function safeRemoveOne(id){if(lossMemo.has(id))return lossMemo.get(id);let result=null;try{if((held.get(id)||0)>0){const f=family(id,true);result=f.bestPath(id).every(n=>f.covered.has(n))&&bonusGain(id,true)===0;}}catch{}lossMemo.set(id,result);return result;}
    return { inspect, roadFamily, boxGain, gain: id => inspect(id).gain, individuals: () => individuals(save), held, evolutionPaths, bonusGain: safeBonusGain, safeRemoveOne };
  }
  function nativeRoadFamily(save,id,ch){
    const native=save?.adv?.roadFamily,region=root.PC_ENCOUNTER_DATA?.chapters?.[ch]?.region,
      group=native?.byRegion?.[region],head=native?.roots?.[id],pool=native?.groups?.[group];
    if(!head||!pool)return null;
    return Object.hasOwn(pool,head)?pool[head]:{owned:0,remaining:1};
  }
  // 执行前即时检查在线原生投影，不将旧快照的筛选结果当作执行授权。
  const autoAllowed=(track,save)=>track?.manual||track?.fixedTarget||track?.queueTarget||save?.adv?.roadFamily===undefined||
    (track?.familyMembers?.length?track.familyMembers.every(m=>nativeRoadFamily(save,m.id,track.chId)?.remaining>0):nativeRoadFamily(save,track?.id,track?.chId)?.remaining>0);
  root.PCG_SHINY_INVENTORY = { create, individuals, graph, autoAllowed };
})(typeof window !== 'undefined' ? window : globalThis);
