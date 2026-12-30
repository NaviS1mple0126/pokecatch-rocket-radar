// 用独立预测投影比较目标固定K，不把假设效果写入真实快照。
(function (root) {
  'use strict';
  const RARE = ['cheri-berry', 'bluk-berry', 'nanab-berry'];
  const EPS = 1e-9;
  function project(save, keys, now) {
    const buffs = { ...save.buffs };
    for (const key of keys) buffs[root.PCG_BERRIES.catalog[key].family] = { key, until: now + 3600000 };
    return { ...save, buffs };
  }
  function evaluate(track, save, now) {
    const engine = root.PCG_ENCOUNTERS.create(save, now), odds = root.PCG_ACTUAL_ODDS.create(save, now);
    if (!odds.eligible(track.chId, track.tier, track.K)) return { score: 0, probability: 0, catchable: false };
    const nodes = engine.nodes(track.chId), base = root.PCG_ROAD_SHINY.wildBase(save).base;
    const entries = track.restarted ? [track.entryK] : (track.entryPool || track.entries || [track.entryK]).filter(k => k >= base);
    const dex = root.PCG_SAVE.shinyDexIds(save), gain = Math.max(1, root.PCG_SHINY_INVENTORY ? root.PCG_SHINY_INVENTORY.create(save).gain(track.id) : root.PCG_ROAD_SHINY.shinyDexGain(track.id, dex));
    let best = { score: 0, probability: 0, catchable: false };
    if(track.natural){
      const n=root.PCG_ROUTING.natural(save,base,track.K,engine,ch=>odds.eligible(ch, track.tier, track.K)),c=n?.chId===track.chId&&n.candidates.find(c=>c.id===track.id);
      if(!c)return best;
      const catchable=root.PCG_CAPTURE_OUTCOME.evaluate(save,{...track,probability:c.probability},track.K,odds).state==='catch';
      return {score:catchable?gain*c.probability:0,probability:c.probability,catchable};
    }
    for (const entry of entries.slice(0, 24)) {
      const node = nodes[track.K - entry];
      if (!node) continue;
      const prediction = engine.predict(node, track.chId, track.K);
      const candidate = (prediction?.candidates || (prediction ? [{ id: prediction.id, probability: 1 }] : []))
        .find(c => c.id === track.id && !c.veiled && c.probability > 0);
      if (!candidate) continue;
      const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, { ...track, probability: candidate.probability }, track.K, odds);
      const catchable = capture.state === 'catch', score = catchable ? gain * candidate.probability : 0;
      if (score > best.score || !best.probability && candidate.probability > 0)
        best = { score, probability: candidate.probability, catchable };
    }
    return best;
  }
  function choose(track, save, options = {}) {
    const now = options.now ?? Date.now(), rules = root.PCG_BERRIES;
    const group = (family, keys, allowed = true) => {
      // 目标吃果不覆盖已有同类效果，避免与独立续吃选项反复互换。
      if (!allowed || rules.active(save, family, now)) return [[]];
      const managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      return [[], ...keys.filter(k => (!managed || k === managed) && rules.count(save, k) > 0).map(k => [k])];
    };
    const groups = [group('rare', RARE), group('dex', ['enigma-berry']),
      group('capture', ['razz-berry', 'golden-razz-berry'], !!options.allowCapture),
      group('shiny', ['starf-berry'], !!options.allowShiny)];
    let combinations = [[]];
    for (const g of groups) combinations = combinations.flatMap(a => g.map(b => [...a, ...b]));
    const at = now + Math.max(0, options.eta?.[1] || 0);
    const current = evaluate(track, save, at);
    const preferred = rules.targetKey(track, save, options.mode);
    let best = { keys: [], ...current };
    for (const keys of combinations) {
      if (!keys.length) continue;
      const candidate = evaluate(track, project(save, keys, now), at);
      if (candidate.score <= current.score + EPS) continue;
      const tie = Math.abs(candidate.score - best.score) < EPS;
      if (candidate.score > best.score + EPS || tie && (keys.length < best.keys.length ||
        keys.length === best.keys.length && keys.includes(preferred) && !best.keys.includes(preferred)))
        best = { keys, ...candidate };
    }
    const keys = [...best.keys].sort((a, b) => {
      const priority = { shiny: 0, capture: 1, rare: 2, dex: 3 };
      return priority[rules.catalog[a].family] - priority[rules.catalog[b].family];
    });
    const activeRare = rules.active(save, 'rare', now), activeDex = rules.active(save, 'dex', now);
    let reason = keys.length ? '固定K复核后，使用' + keys.map(k => rules.catalog[k].name).join('＋') +
      '可改善目标方案；逐颗确认后重算' : current.catchable ? '当前方案已可执行，新增树果没有更高收益，不消耗'
        : '当前固定K暂无可改善的授权树果方案，等待路线或条件变化';
    // 仅给出反事实比较说明，不自动清除或覆盖已有效果。
    if (!keys.length && (activeRare || activeDex)) {
      const plain = { ...save, buffs: { ...save.buffs, rare: null, dex: null } };
      const without = evaluate(track, plain, at);
      if (without.score > current.score + EPS) reason = '当前遭遇果效影响目标方案，等待效果结束或改选路线；不覆盖同类效果';
      else reason = '目标相关果效已生效，' + reason;
    }
    return { keys, key: keys[0] || null, current, score: best.score, probability: best.probability, reason };
  }
  // 按快照身份及目标要素缓存；只在临近时调用，不能每75ms扫描组合。
  function create() {
    let key = '', result = null, at = 0;
    return { choose(track, save, options) {
      const now = options.now ?? Date.now();
      const signature = [track.id, track.K, track.chId, track.entryK, track.restarted, track.tier,
        track.entries?.join(','), save.wildN, JSON.stringify(save.adv?.roadRate), JSON.stringify(save.buffs),
        JSON.stringify(save.items), JSON.stringify(save.link), options.selected?.join(','), options.mode, options.allowCapture, options.allowShiny,
        Math.floor((options.eta?.[1] || 0) / 1000)].join('|');
      if (signature !== key || now - at >= 1000 || now < at) {
        key = signature; at = now; result = choose(track, save, options);
      }
      return result;
    } };
  }
  function combinationsFor(save, options, now) {
    const rules = root.PCG_BERRIES;
    const available = (family, choices) => {
      const active = rules.active(save, family, now);
      if (active && !options.lookupExperiment) return [[]];
      const managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      // 独立图鉴查阅允许只读比较现有效果的替换，原自动选果仍禁止覆盖同族果效/管理偏好。
      return [[], ...choices.filter(k => active?.key!==k && (options.lookupExperiment||!managed||k===managed) && rules.count(save, k) > 0).map(k => [k])];
    };
    return available('rare', RARE).flatMap(a => available('dex', ['enigma-berry']).map(b => [...a, ...b])).filter(a => a.length);
  }
  // 同一闪点的投影只建一次地图。进度前进时重新筛选剩余窗口，不把投影混入真实路线缓存。
  function createPreview() {
    let signature, start, projectedRows;
    return function preview(save, hit, rows, options = {}) {
      const now = options.now ?? Date.now(), rules = root.PCG_BERRIES, scope = rules.scope(save);
      const base = options.base, K = base + hit?.gap, ui = root.PCG_HUD_UI;
      const empty = { proposals: [], best: null };
      const adv = save?.adv;
      if (!scope || !adv || adv.event || adv.zone || adv.tower || adv.league || !Number.isSafeInteger(K) || K <= base) return empty;
      const combos = combinationsFor(save, options, now);
      const currentCapture=rules.active(save,'capture',now);
      const captureKeys = options.compareCapture && !currentCapture ? ['razz-berry','golden-razz-berry']
        : options.lookupExperiment&&currentCapture?.key==='razz-berry'?['golden-razz-berry']:[];
      if (!combos.length && !captureKeys.length) return empty;
      const odds = root.PCG_ACTUAL_ODDS.create(save, now);
      const capture = row => root.PCG_CAPTURE_OUTCOME.evaluate(save, row, K, odds);
      if (!captureKeys.length && capture({ id: 10, rate: 255 }).state !== 'catch') return empty;
      const contextKey = root.PCG_ENCOUNTERS.create(save, now).cacheKey();
      const targetIds=options.targetIds||[], data=root.PC_ENCOUNTER_DATA;
      const targetReachable = ch => !targetIds.length || targetIds.some(id=>{
        const max=data.regions.find(r=>r.key===data.chapters[ch]?.region)?.dex?.[1];
        return !Number.isFinite(max)||root.PCG_ENCOUNTERS.baseOf(id)<=max;
      });
      const key = JSON.stringify([scope, K, hit.tier, contextKey, combos, adv.unlocked ?? adv.chapter,targetIds]);
      if (signature !== key || base < start) {
        projectedRows = combos.map(keys => {
          const snapshot = project(save, keys, now);
          const engine = root.PCG_ENCOUNTERS.create(snapshot, now);
          return { keys, rows: root.PCG_ROUTING.build(snapshot, base, K, engine, ch => odds.eligible(ch, hit.tier)&&targetReachable(ch)) };
        });
        signature = key; start = base;
      }
      const inventory = options.inventory || root.PCG_SHINY_INVENTORY.create(save), actual = new Map(), added = new Map();
      const make = (row, check = capture, currentOdds = odds) => {
        if(options.targetIds?.length&&!options.targetIds.includes(row.id)) return null;
        const route = (options.compareCapture && root.PCG_ROUTING.displayRoute || root.PCG_ROUTING.selectRoute)(row, base, true);
        if (!route) return null;
        const track = { ...row, ...route, K, tier: hit.tier, scope, lastBase: base };
        track.captureOutcome = check(track);
        if (track.captureOutcome.state !== 'catch') return null;
        track.shinyGain = inventory.gain(track.id);
        track.shinyBonusGain = inventory.bonusGain(track.id);
        track.collection = inventory.inspect(track.id);
        track.captureChance = currentOdds.captureChance(track.id, track.rate);
        track.shinyPriority = root.PCG_CAPTURE_OUTCOME.priority(track);
        return track;
      };
      for (const row of rows) {
        const current = make(row);
        if (current) actual.set(row.id, current);
      }
      const groups = projectedRows.map(group => ({...group, check: capture, odds}));
      // 捕获果不改变遭遇物种；比较当前 K 的已有路由和遭遇果投影，不再重复扫图。
      for (const key of captureKeys) {
        const snapshot = project(save, [key], now), projectedOdds = root.PCG_ACTUAL_ODDS.create(snapshot, now);
        const check = row => root.PCG_CAPTURE_OUTCOME.evaluate(snapshot, row, K, projectedOdds);
        groups.push(...[{keys:[],rows}, ...projectedRows].map(group =>
          ({ keys:[...group.keys,key], rows:group.rows, check, odds:projectedOdds })));
      }
      const affordability = keys => keys.filter(key => rules.count(save,key) <= 0 ||
        (options.selected || []).some(k=>rules.catalog[k]?.family===rules.catalog[key].family && k!==key)).length;
      for (const group of groups) for (const row of group.rows) {
        if (actual.has(row.id)) continue;
        const track = make(row, group.check, group.odds);
        if (!track || !ui.displayDexPass(track, options.includeNonBonusForms) || !options.lookupExperiment&&track.precise&&Math.max(...track.entries)-base<=Math.max(1,options.lead||5)) continue;
        const prev = added.get(row.id);
        // 只读比较优先可用、消耗最少的果方案，再比较阶段概率；原自动预约仍保持原排序。
        if (prev && (options.compareCapture ?
          affordability(prev.keys) < affordability(group.keys) ||
            affordability(prev.keys) === affordability(group.keys) && (prev.keys.length < group.keys.length ||
              prev.keys.length === group.keys.length && prev.track.probability >= track.probability) :
          prev.track.probability > track.probability ||
            prev.track.probability === track.probability && prev.keys.length <= group.keys.length)) continue;
        track.origin = root.PCG_TRACKING_CONTROLLER.anchor(save, base);
        added.set(row.id, { track, keys: group.keys, scope, base, contextKey });
      }
      const visible = ui.filterCandidates([...added.values()].map(p => p.track), options);
      const proposals = ui.sortCandidates(visible, options.mode).map(row => added.get(row.id));
      // 自动消费只接受实质增益，不为同分时的先后顺序或物种编号吃果。
      const rank = t => options.mode === 'rarity' ? ui.rarityRank[ui.rarity(t.id)] || 0 : 0;
      const improves = (a, b) => !b || (rank(a) !== rank(b) ? rank(a) > rank(b) : a.shinyPriority > b.shinyPriority + EPS);
      const family=t=>inventory.roadFamily(t.id,t.chId);
      const current = [...actual.values()].filter(t => ui.displayDexPass(t, options.includeNonBonusForms)&&family(t)?.remaining>0);
      const ordered=proposals.filter(p=>family(p.track)?.remaining>0).sort((a,b)=>Number(family(a.track).owned>0)-Number(family(b.track).owned>0));
      const best = ordered.find(p => ui.displayDexPass(p.track, options.includeNonBonusForms) && current.every(t => {
        const empty=family(p.track).owned===0,priorEmpty=family(t).owned===0;
        // 现有无需耗果的空家族仍优先，不为已有家族花果反超。
        return empty===priorEmpty?improves(p.track,t):empty&&improves(p.track,t);
      })) || null;
      return { proposals, best: options.compareCapture ? null : best };
    };
  }
  function discover(save, scan, options = {}) {
    const now = options.now ?? Date.now(), rules = root.PCG_BERRIES, scope = rules.scope(save);
    if (!scope || !scan?.ready || save.adv?.event || save.adv?.zone || save.adv?.league || save.adv?.tower) return null;
    const combos = combinationsFor(save, options, now);
    if (!combos.length) return null;
    const base = scan.base, inventory = root.PCG_SHINY_INVENTORY.create(save), actualOdds = root.PCG_ACTUAL_ODDS.create(save, now);
    const hits = (scan.merged || []).filter(h => h.gap > 0 && actualOdds.next({ merged: [h] })).slice(0, 3);
    let partial=null;
    for (const hit of hits) {
      const K = base + hit.gap, eta = options.etaFor?.(hit.gap);
      if (eta?.[1] > 50 * 60000) continue;
      // 捕获投球与遭遇果无关，全部会脱球的K无需再展开地图。
      if (root.PCG_CAPTURE_OUTCOME.evaluate(save, { id: 10, rate: 255 }, K, actualOdds).state !== 'catch') continue;
      let best = null;
      for (const keys of combos) {
        const projected = project(save, keys, now), engine = root.PCG_ENCOUNTERS.create(projected, now);
        const rows = root.PCG_ROUTING.build(projected, base, K, engine, ch => actualOdds.eligible(ch, hit.tier));
        for (const row of rows) {
          if (!root.PCG_HUD_UI.displayDexPass({...row, collection: inventory.inspect(row.id), shinyBonusGain: inventory.bonusGain(row.id)}, options.includeNonBonusForms)) continue;
          const route = root.PCG_ROAD_DISPLAY_PLAN.autoRows([row],base,inventory)[0];
          if (!route || route.precise&&Math.max(...route.entries)-base<=Math.max(1,options.lead||5)) continue;
          const track = { ...row, ...route, K, tier: hit.tier, scope, lastBase: base, probability: route.probability,
            origin: root.PCG_TRACKING_CONTROLLER.anchor(save, base) };
          const after = evaluate(track, projected, now);
          if (!after.catchable || after.score <= 0) continue;
          // 只有当前同K确实不具有该目标可执行方案，才为拓展列表消耗树果。
          const before = evaluate(track, save, now);
          if (before.catchable && before.probability > 0) continue;
          if (!best || ((track.familyOwned===0)!==(best.track.familyOwned===0)?track.familyOwned===0:after.score>best.score+EPS||Math.abs(after.score-best.score)<EPS&&keys.length<best.keys.length))
            best = { track, keys, score: after.score, scope, base, contextKey: root.PCG_ENCOUNTERS.create(save, now).cacheKey() };
        }
      }
      if(best?.track.familyOwned===0)return best;if(best&&!partial)partial=best;
    }
    return partial;
  }
  // 显式预约只保存身份、固定 K 与用户授权的果子，不复用旧环境或旧入图窗口。
  function rebuildReservation(record, save, options = {}) {
    const rules = root.PCG_BERRIES, now = options.now ?? Date.now();
    const id = record?.id ?? record?.track?.id, K = record?.K ?? record?.track?.K, storedTier = record?.tier ?? record?.track?.tier;let tier=storedTier;
    const scope = record?.scope, initial = record?.base, authorized = record?.keys;
    let base = null, eta = null, requiredUntil = null, contextKey = '', track = null, row = null;
    const result = (state, reason, keys = []) => ({ state, ready: state === 'ready', confirmed: state === 'confirmed', reason,
      key: state === 'ready' ? keys[0] : null, keys, track, row, contextKey, base, eta, requiredUntil });
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(K) || !Number.isSafeInteger(tier) ||
        tier < 0 || tier > 2 || !Number.isSafeInteger(initial) || !scope || !Array.isArray(authorized) ||
        authorized.some(key => !['rare','dex'].includes(rules.catalog[key]?.family)) ||
        new Set(authorized.map(key => rules.catalog[key].family)).size !== authorized.length)
      return result('invalid','预约数据无效，请重新选择');
    if (!save || !rules.scope(save)) return result('waiting','等待实时进度恢复，保留预约');
    if (scope !== rules.scope(save)) return result('invalid','预约账号或背包已变更');
    const progress = root.PCG_ROAD_SHINY.wildBase(save);
    base = progress.base;
    if (!progress.ready || !progress.live || !Number.isSafeInteger(base)) return result('waiting','等待有效遇敌计数，保留预约');
    if (base < initial || Number.isSafeInteger(record.lastBase) && base < record.lastBase)
      return result('invalid','遇敌计数回退，暂停预约复核');
    if (base >= K) return result('expired','预约闪点已到或已过期，不再消耗树果');
    if(save?.adv?.roadRate!==undefined) {
      tier=root.PCG_ROAD_SHINY.tierAt(save,K,tier);
      if(tier<0)return result('waiting','原闪点待核实，保留预约，不消耗树果');
    }else if(root.PCG_ROAD_SHINY.tierOf(root.PCG_ROAD_SHINY.wildRoll(save,K))!==tier)return result('invalid','固定闪点与当前账号实际异色档位不符，暂停预约');
    if (!save.adv || root.PCG_MAP_ACTIONS.settling(save.adv))
      return result('waiting','特殊地图或结算期间暂停预约');
    if ((authorized.length && !save.items) || !save.buffs) return result('waiting','实时果子库存或果效尚未就绪');
    const estimate = options.etaFor?.(K - base);
    if (Array.isArray(estimate) && Number.isFinite(estimate[0]) && Number.isFinite(estimate[1]) &&
        estimate[0] >= 0 && estimate[1] >= estimate[0]) eta = estimate;
    const arrival = now + (eta?.[1] || 0), buffer = 10 * 60000;
    requiredUntil = arrival + buffer;
    const currentEngine = root.PCG_ENCOUNTERS.create(save, now);
    contextKey = currentEngine.cacheKey();
    // 仅查询指定绝对 K / ID，两个场景都用自己的实际闪率与捕获条件。
    function route(snapshot, at, engine = root.PCG_ENCOUNTERS.create(snapshot, at)) {
      const odds = root.PCG_ACTUAL_ODDS.create(snapshot, at);
      const found = root.PCG_ROUTING.build(snapshot, base, K, engine, ch => odds.eligible(ch, tier)).find(r => r.id === id);
      const safe = found && root.PCG_ROUTING.selectRoute(found, base, true);
      if (!safe || root.PCG_CAPTURE_OUTCOME.evaluate(snapshot, { ...found, ...safe }, K, odds).state !== 'catch') return null;
      return { ...found, ...safe, K, tier, scope, lastBase:base, origin:root.PCG_TRACKING_CONTROLLER.anchor(save, base) };
    }
    function common(first, second) {
      if (!first || !second) return null;
      const keys = new Set((second.routes || [second]).map(r => r.chId + ':' + r.entryK));
      const routes = (first.routes || [first]).filter(r => keys.has(r.chId + ':' + r.entryK));
      const safe = routes.length && root.PCG_ROUTING.selectRoute({ ...first, routes }, base, true);
      return safe ? { ...first, ...safe, routes } : null;
    }
    // 预计覆盖不足的果效不算有效；不主动覆盖或给用户续吃未授权时长。
    function covered(snapshot) {
      const buffs = Object.fromEntries(Object.entries(snapshot.buffs).filter(([,b]) => b && b.until >= requiredUntil));
      return { ...snapshot, buffs };
    }
    const actual = route(save, now, currentEngine), future = route(covered(save), arrival);
    row = common(actual, future);
    const near = candidate => eta ? eta[1] <= 50 * 60000 :
      !!candidate && (candidate.entries || [candidate.entryK]).some(k => k >= base && k - base <= Math.max(10, options.lead || 5));
    if (row) {
      track = row;
      if (!near(row) && authorized.length) return result('waiting','实际路线可用，预约已保留；等待临近目标后复核果效与进图');
      return result('confirmed','实际果效、路线和投球均通过，转入追踪');
    }
    let pending = [];
    for (const key of authorized) {
      const family = rules.catalog[key].family, active = rules.active(save, family, now);
      if (active?.key === key && active.until >= requiredUntil) continue;
      pending.push(key);
    }
    // 在预计抵达时刻重建同一物种的未来路线，不用旧 contextKey 直接判死。
    // 现在仅用于检验当前条件；真正消费时还要当前和预计路线的安全窗口重叠。
    const coveredSave = covered(save);
    function projectPair(keys) {
      const present = route(project(save, keys, now), now);
      const future = route(project(coveredSave, keys, arrival), arrival);
      return { keys, present, future, shared: common(present,future) };
    }
    let pair = projectPair(pending);
    // 环境变化后可能只需原来授权组合的一部分。不添新果，也不为已可行的同一目标多吃。
    if (pair.shared && pending.length > 1) {
      for (const key of pending) {
        const one = projectPair([key]);
        if (one.shared) { pair = one; pending = one.keys; break; }
      }
    }
    const plannedNow = pair.present, plannedFuture = pair.future;
    track = pair.shared || plannedFuture || plannedNow || actual;
    if (!track) return result('waiting','当前时段、天气或路线暂无法复现预约精灵，等待重新复核',pending);
    for (const key of pending) {
      const family = rules.catalog[key].family, active = rules.active(save, family, now);
      if (active && active.key !== key) return result('blocked','同族其他果效仍在生效，不覆盖，保留预约',pending);
      if (active) return result('waiting','手动果效剩余时间不足，等待到期或下一次覆盖复核，不重复吃果',pending);
      const managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      if (managed && managed !== key) return result('blocked','果子管理授权冲突，保留预约',pending);
      if (!rules.count(save,key) || options.canSpend?.(save,key) === false)
        return result('blocked','授权树果库存不足或达保留库存，保留预约',pending);
    }
    if (!pending.length) return result('waiting','实际路线预计无法保持，等待重新复核',pending);
    if (!near(track)) return result('waiting', eta ? '预约目标较远，暂缓消耗树果' : '等待测速或临近安全入图窗口后吃果',pending);
    if (!pair.shared) return result('waiting','当前与预计抵达的安全路线不一致，暂不吃果',pending);
    if(track.precise&&Math.max(...track.entries)-base<=Math.max(1,options.lead||5))return result('waiting','精准入图余量不足，暂不消耗树果',pending);
    if ((options.retryAt?.[pending[0]] || 0) > now) return result('waiting','预约等待树果操作冷却',pending);
    return result('ready','预约目标已通过临近复核，逐颗使用授权树果',pending);
  }
  // HUD 每75ms调用；实时背包/果效或目标变化立即失效，其余条件每秒重验。
  function createReservationPlanner() {
    let previous = null, signature = '', cached = null;
    return function plan(record, save, options = {}) {
      const now = options.now ?? Date.now(), id = record?.id ?? record?.track?.id, K = record?.K ?? record?.track?.K;
      const keys = Array.isArray(record?.keys) ? record.keys : [];
      const base = root.PCG_ROAD_SHINY.wildBase(save).base, eta = options.etaFor?.(K - base);
      const key = JSON.stringify([record?.scope, id, K, record?.tier ?? record?.track?.tier, record?.base, record?.lastBase,
        record?.keys, root.PCG_BERRIES.scope(save), base, save?.adv?.roadRate,save?.buffs, keys.map(k => [save?.items?.[k],options.canSpend?.(save,k),options.retryAt?.[k] > now]),
        options.selected, options.lead, Math.floor(now/1000), eta?.map?.(v=>Math.ceil(v/1000))]);
      if (save !== previous || key !== signature) {
        cached = rebuildReservation(record,save,{...options,now,etaFor:()=>eta});
        previous = save; signature = key;
      }
      return cached;
    };
  }
  function opportunityPlan(proposal, save, options = {}) {
    if (proposal?.manual) return rebuildReservation(proposal, save, options);
    const rules = root.PCG_BERRIES, now = options.now ?? Date.now();
    const wait = reason => ({ ready: false, reason });
    if (!proposal || !save || proposal.scope !== rules.scope(save)) return wait('等待遭遇果拓展方案');
    const base = root.PCG_ROAD_SHINY.wildBase(save).base; let track = proposal.track;
    if(root.PCG_ROAD_SHINY.tierAt(save,track.K,track.tier)<0)return wait('原闪点待核实，不消耗树果');
    if (base < proposal.base || base >= track.K || !root.PCG_TRACKING_CONTROLLER.source(track, save, base))
      return wait('拓展方案来源或进度已变化，等待重新规划');
    if (track.routes) {const route=root.PCG_ROUTING.selectRoute(track,base,true);if(!route)return wait('预演路线已错过安全进图窗口');track={...track,...route,entryPool:route.entries};}
    const inventory = root.PCG_SHINY_INVENTORY.create(save);
    if(!(inventory.roadFamily(track.id,track.chId)?.remaining>0))return wait('家族已满或库存待核实，不消耗树果');
    if (!root.PCG_HUD_UI.displayDexPass({...track, collection: inventory.inspect(track.id), shinyBonusGain: inventory.bonusGain(track.id)}, options.includeNonBonusForms)) return wait('图鉴收益或筛选已变化，取消旧拓展方案');
    const adv = save.adv;
    if (!adv || adv.event || adv.zone || adv.league || adv.tower) return wait('特殊地图暂停树果预演');
    const pending = proposal.keys.filter(key => rules.active(save, rules.catalog[key].family, now)?.key !== key);
    for (const key of pending) {
      const family = rules.catalog[key].family, managed = (options.selected || []).find(k => rules.catalog[k]?.family === family);
      if (rules.active(save, family, now) || managed && managed !== key || rules.count(save, key) <= 0)
        return wait('果子管理选择、库存或当前效果已变化，取消旧拓展方案');
    }
    if (pending.length === proposal.keys.length && proposal.contextKey !== root.PCG_ENCOUNTERS.create(save, now).cacheKey())
      return wait('预演环境已变化，等待重新扫描');
    const projected = project(save, pending, now), result = evaluate(track, projected, now);
    if (!result.catchable || result.score <= 0) return wait('拓展方案已失效，等待重新扫描');
    if (!pending.length) return { ready: false, confirmed: true, reason: '遭遇果已确认生效，重新读取真实候选' };
    const entry = (track.entries || [track.entryK]).find(k => k >= base);
    const eta = options.etaFor?.(track.K - base);
    if(track.precise&&Math.max(...(track.entries||[track.entryK]))-base<=Math.max(1,options.lead||5))return wait('精准入图余量不足，暂不消耗树果');
    if (eta?.[1] > 50 * 60000) return wait('拓展目标较远，暂缓消耗遭遇果');
    if (!eta && (!Number.isFinite(entry) || entry - base > Math.max(10, options.lead || 5)))
      return wait('已找到预演目标' + track.name + '，等待测速或临近入图再吃果');
    const key = pending[0];
    if ((options.retryAt?.[key] || 0) > now) return wait('拓展方案等待树果操作冷却');
    return { ready: true, key, keys: pending, reason: '树果预演：使用' + rules.catalog[key].name +
      '后可尝试追踪' + track.name + '；生效前不作为真实候选' };
  }
  function confirmedRow(proposal, save) {
    const p = proposal.track, base = root.PCG_ROAD_SHINY.wildBase(save).base;
    const engine = root.PCG_ENCOUNTERS.create(save), odds = root.PCG_ACTUAL_ODDS.create(save);
    const row = root.PCG_ROUTING.build(save, base, p.K, engine, ch => odds.eligible(ch, p.tier, p.K)).find(r => r.id === p.id);
    if (!row || !root.PCG_ROUTING.selectRoute(row, base, true) ||
      root.PCG_CAPTURE_OUTCOME.evaluate(save, row, p.K, odds).state !== 'catch') return null;
    return { row, base, contextKey: engine.cacheKey() };
  }
  root.PCG_TARGET_BERRIES = { confirmedRow, project, evaluate, choose, create, createPreview, discover, opportunityPlan, rebuildReservation, createReservationPlanner };
})(typeof window !== 'undefined' ? window : globalThis);
