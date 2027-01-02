// 按实际草段边界正常重开；所有动作复用地图提交保护，不回写游戏字段。
(function (root) {
  'use strict';
  const ordinary = root.PCG_PADDING_STRATEGY.ordinary;
  // 捕获后回到当前垫步策略（关闭时回到追踪前的章节）。单独持有原始捕获证据，
  // 不依赖下一轮候选是否存在，也不会把未确认的投球结果当成成功。
  function createReturn(options, meter) {
    const clock = options.clock || Date.now, read = options.read;
    let pending = null, task = null, message = '', messageUntil = 0;
    const handled = new WeakSet();
    const config = () => { const raw = options.settings?.() || {}; return { ...root.PCG_PADDING_STRATEGY.normalize(raw), enabled: raw.enabled === true }; };
    const name = ch => options.chapterName?.(ch) || root.PC_ENCOUNTER_DATA.chapters[ch]?.name || ('第' + (ch + 1) + '章');
    const scope = save => root.PCG_BERRIES.scope(save);
    const ordinarySource = save => !root.PCG_MAP_ACTIONS.isBlocked() && !root.PCG_MAP_ACTIONS.settling(save?.adv);
    const enabled = () => options.returnEnabled?.() === true;
    const busy = () => (options.returnBusy || options.busy)?.();
    function release(job) { if (job?.locked) { job.locked = false; options.lock(false,job.lease); } }
    function cancel(reason = '') {
      release(task);void task?.prepared?.operation?.close(); task = null; pending = null; message = reason; messageUntil = clock() + 5000;
    }
    function target(save, current, job) {
      const def = root.PC_ENCOUNTER_DATA.chapters;
      const engine = root.PCG_ENCOUNTERS.create(save);
      if (current.enabled && current.mode !== 'income') {
        if (current.mode === 'speed') {
          meter.sync(options.metricsSave?.() || save);
          return meter.fastest(save, engine, new Map(), Infinity, 0, current.cutoff).chapter;
        }
        return root.PCG_PADDING_STRATEGY.available(save, engine, current.chapter,new Set(),current.cutoff) ? current.chapter : null;
      }
      // 原图来自本轮开始时的真实章节；也必须在当前同地区、已解锁、普通章节内。
      const ch = job.original;
      return Number.isInteger(ch) && ch >= 0 && def[ch] && !def[ch].league &&
        ch <= (save.adv.unlocked ?? save.adv.chapter) &&
        (!save.link?.to || def[ch].region === (save.link.side === 'to' ? save.link.to : save.link.from)) ? ch : null;
    }
    function observe(track, save) {
      if (!enabled() || !track?.restarted || track.failure || handled.has(track) ||
          !save || pending || scope(save) !== track.scope || save.adv?.chapter !== track.chId ||
          root.PCG_TRACKING_CONTROLLER.round(track, save, save.wildN) !== 'ended') return false;
      const uid = root.PCG_CAPTURE_OUTCOME.confirmed(track.captureBefore, save, root.PCG_NATIVE_NAVIGATION?.evidence?.(track))?.uid;
      if (!uid || track.captureBefore?.scope !== track.scope || track.captureBefore?.id !== track.id || track.captureBefore?.K !== track.K) return false;
      handled.add(track);
      pending = { scope: track.scope, source: track.chId, original: track.returnChapter,
        uid, K: track.K, base: save.wildN, runs: save.adv.runs, started: clock(), retries: 0, retryAt: 0, fallback: false };
      message = '已核实异色捕获 · 等待安全返回'; return true;
    }
    function current(job, save) {
      if (!save || !enabled() || pending !== job || scope(save) !== job.scope || save.adv?.chapter !== job.source ||
          !Number.isInteger(save.wildN) || save.wildN < job.base || save.adv?.runs !== job.runs) return false;
      return true;
    }
    function valid(job, save) {
      return current(job, save) && ordinarySource(save) && !save.adv?.battle;
    }
    async function prepare(job, ch, key) {
      const lease = options.lock(true,job.scope);
      if (lease === false) return;
      const action = task = { job, ch, key, lease, locked: true, at: clock() };
      try {
        const result = await root.PCG_MAP_ACTIONS.prepare(ch, () => task === action && valid(job, read()) &&
          JSON.stringify(config()) === key, options.collapse, value => { if (task === action) message = '已捕获 · ' + value; }, !job.fallback,options.coordinator?{coordinator:options.coordinator,kind:'return',track:job}:null);
        if (task !== action) {void result?.operation?.close();return;}
        if (!result) { task = null; job.retries++; job.retryAt = clock() + 400; return; }
        action.prepared = result;
      } catch {
        if (task === action) { task = null; job.retries++; job.retryAt = clock() + 400; }
      } finally { release(action); }
      if (task === action && action.prepared) pulse();
    }
    function pulse() {
      const job = pending;
      if (!job) return false;
      const save = read();
      if (!enabled()) { cancel('自动追踪已关闭，未继续切图'); return false; }
      if (!save) { message = '已捕获 · 等待实时进度恢复'; return true; }
      if (job.unknown) {
        if (scope(save) !== job.scope) { cancel('账号已变化，保留当前地图'); return false; }
        if (save.adv?.chapter === job.unknown.chapter && save.wildN >= job.unknown.base) {
          void options.coordinator?.reconcileReturn?.(job.unknown.record,job.unknown.base);cancel('已捕获 · 已确认返回 ' + name(job.unknown.chapter)); options.changed?.(); return false;
        }
        // 不重复提交未知动作；最多等15秒。只有实时账号/进度和当前地图均稳定、
        // 无活动战斗/弹窗时才能释放下一目标（不会重试这次返回）。
        if (clock() - job.unknown.at >= 15000 && save.wildN >= job.unknown.base &&
            Number.isInteger(save.adv?.chapter) && ordinarySource(save) && !save.adv?.battle) {
          cancel('返回未核实，已保留当前地图；不重复切图'); options.changed?.(); return false;
        }
        message = '已捕获 · 返回动作结果待核对，不重复点击；可手动选择新目标';
        return true;
      }
      if (!current(job, save)) { cancel('捕获后章节或账号已变化，保留当前地图'); return false; }
      if (clock() - job.started > 60000 || job.retries >= 3) { cancel('捕获后返回未确认，保留当前图，不重复点击'); return false; }
      if (task && clock() - task.at > 5000) { release(task);void task?.prepared?.operation?.close(); task = null; job.retries++; job.retryAt = clock() + 400; }
      if (!valid(job, save)) { message = '已捕获 · 等待战斗、弹窗及事件结算后返回'; return true; }
      if (task?.locked || busy() || clock() < job.retryAt) return true;
      const c = config(), key = JSON.stringify(c);
      if (job.config !== key) { job.config = key; job.destination = target(save, c, job); job.retries = 0; job.fallback = false; }
      const ch = job.destination;
      if (ch == null) { cancel('已捕获 · 所选返回地图不可用，保留当前图'); return false; }
      if (save.adv.chapter === ch) { cancel('已捕获 · 当前即为返回地图：' + name(ch)); return false; }
      if (task && (task.ch !== ch || task.key !== key)) { release(task);void task?.prepared?.operation?.close(); task = null; }
      message = '已捕获 · 正在返回 ' + name(ch);
      if (!task) { void prepare(job, ch, key); return true; }
      if (!task.prepared) return true;
      const base = save.wildN;
      const result = root.PCG_MAP_ACTIONS.commit(task.prepared, fresh => valid(job, fresh) && !busy() &&
        fresh.wildN === base && JSON.stringify(config()) === key &&
        (c.enabled && c.mode === 'speed' ? root.PCG_PADDING_STRATEGY.available(fresh, root.PCG_ENCOUNTERS.create(fresh), ch) : target(fresh, c, job) === ch),
      (fresh, firstWild) => scope(fresh) === job.scope && fresh.adv?.chapter === ch && fresh.adv?.node === 0 &&
        (firstWild ?? fresh.wildN) === base && fresh.wildN >= base && fresh.wildN <= base + 1 ? { entryK: base } : null, options.collapse);
      if (result.clicked) {
        if (!result.ok) {
          job.unknown = { chapter: ch, base, at: clock(), record:task?.prepared?.operation?.record };task = null;
          message = '已捕获 · 返回动作结果待核对，不重复点击；可手动选择新目标'; return true;
        }
        cancel('已捕获 · 已返回 ' + name(ch));
        options.changed?.(); return false;
      }
      if (result.unavailable || result.reprepare) {
        if (result.unavailable) job.fallback = true;
        void task?.prepared?.operation?.close();task = null; job.retries++; job.retryAt = clock() + 400;
      }
      return true;
    }
    return { observe, pulse, cancel, get active() { return !!pending; }, get message() { return pending || clock() < messageUntil ? message : ''; } };
  }
  function create(options) {
    const clock = options.clock || Date.now;
    const read = options.read || (() => root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read() : root.PCG_SAVE.read(true));
    const readFresh=options.readFresh||(()=>root.PCG_NATIVE_NAVIGATION?.read?.(true));
    let task = null, tracked = null, message = '', retryAt = 0, owner = false, cooldown = 0, naturalSeen, naturalTarget;
    let buttonFallback = null, routeSave = null, routeCh = null, engaged = false, handedOff = false;
    let settingKey = '', incomeChapter = null, previous = null, metrics = null, metricSecond = -1;
    let metricSource = null, observation = null,speedMargin=Infinity,learningWait='';
    let applyPending = false, decision = null, speedPolicy = 'opening';
    let watching = null, benchmarkTarget=null,cutDenied='',cutAttempts=0,compatibilityTrack=null;
    const compatible = save => !options.compatible || options.compatible(save) === true;
    const compatibilityReason = '加速赶路待核验，保留目标并按普通追踪复核';
    const meter = root.PCG_PADDING_STRATEGY.create(clock, () => options.settings?.()?.speedLearning === true);
    const returner = createReturn({ ...options, read }, meter);
    const settings = () => root.PCG_PADDING_STRATEGY.normalize(options.settings?.());
    const anchor = (save, base) => root.PCG_TRACKING_CONTROLLER.anchor(save, base);
    const excluded = new Map();
    const names = { giant: '巨人优先', income: '收益优先', speed: '速度优先', custom: '指定地图' };
    const chapterName = ch => options.chapterName?.(ch) || root.PC_ENCOUNTER_DATA.chapters[ch]?.name || `第${ch + 1}章`;
    function measured(save) {
      const second = Math.floor(clock() / 1000);
      if (second !== metricSecond) { metrics = options.metricsSave?.() || save; metricSecond = second; observation = null; }
      if (metricSource !== save || !observation) {
        metricSource = save;
        observation = { ...metrics, wildN: save.wildN, adv: save.adv, trainer: save.trainer,
          link: save.link, buffs: save.buffs };
      }
      return observation;
    }
    function skipChapter(chId) {
      excluded.set(chId, clock() + 60000); routeSave = null;
      cancel('垫步入口暂不可用，正在改选其他普通草图');
      retryAt = clock() + 400;
    }
    function cancel(reason = '') {
      const previous = task;
      void previous?.prepared?.operation?.close();task = null; watching = null; owner = false; message = reason;
      if (previous?.locked) { previous.locked = false; options.lock(false,previous.lease); }
    }
    function fail(track, reason) { track.failure = reason; cancel(reason); }
    function recoverSource(track,observed,notify=true){
      if(!track?.origin||!Number.isSafeInteger(track.origin.accountRevision)||track.failure||track.restarted||track.landingRecoveryUsed||track.natural||options.getTrack()!==track||!options.enabled())return null;
      if(!observed||root.PCG_TRACKING_CONTROLLER.source(track,observed,observed.wildN))return null;
      // 可能已有未确认写操作或玩家正在接管时，仅解除尚未提交的导航准备，等待真实回执。
      if(options.trackingCritical?.()||options.busy()||root.PCG_MAP_ACTIONS.isBlocked()){cancel('赶路来源变化，等待当前操作核实');return {kind:'wait'};}
      const result=root.PCG_TRACKING_CONTROLLER.recheck(track,readFresh);
      if(result.kind==='wait'){cancel('赶路来源变化，等待实时进度重新核对');return result;}
      if(result.kind!=='replan')return result;
      const s=result.save;cancel('已核实实际进度，保留原目标重新规划');routeSave=null;previous=null;meter.reset();
      root.PCG_TRACKING_CONTROLLER.replan(track,s);
      options.changed?.();if(notify&&!track.queueTarget)options.handoff?.(track);
      return result;
    }
    function watchBoundary(track, snapshot) {
      if (watching || !root.requestAnimationFrame) return;
      const token = { track }; watching = token;
      root.requestAnimationFrame(() => {
        if (watching !== token) return;
        watching = null;
        if (options.getTrack() !== track || !options.enabled() || track.failure || track.restarted ||
          track.paddingHandedOff || track.handoffPending || root.document?.hidden) return;
        if (read() === snapshot) watchBoundary(track, snapshot);
        else pulse();
      });
    }
    function handoff(track) {
      cancel('已退出快速垫步，正在重新规划目标路线');
      if (handedOff || track.failure || track.restarted) return;
      handedOff = true;
      track.paddingHandedOff = true;
      meter.reset();
      options.handoff?.(track);
    }
    // The runner's lead is already based on native navigation latency. Only
    // shorten the old K-based buffer when a live, consecutive ordinary entry
    // window is independently verified. Missing evidence keeps the old guard.
    let leadProof = null;
    function lead(track, save, freshProof = false) {
      const baseLead = options.lead?.() || 5, base = save?.wildN, remaining = track.K - base;
      const raw = track.entries || [track.entryK], valid = k => Number.isSafeInteger(k) && k >= 0 && k <= track.K;
      const entries = Array.isArray(raw) ? [...new Set(raw.filter(valid))].sort((a, b) => a - b) : [];
      const future = entries.filter(k => k >= base), next = future[0];
      const unknownLength=track.riskPaused?root.PCG_PADDING_STRATEGY.maxRouteWild():0;
      const routeLength = Math.max(unknownLength,track.j || 0, track.entryK == null ? 0 : track.K - track.entryK,
        next == null ? 0 : track.K - next);
      const pace = options.pace?.state(remaining), interval = pace?.interval;
      const speedMargin = interval ? Math.ceil(5000 / interval) : 8;
      const legacy = Math.max(20, routeLength + baseLead + speedMargin + 4);
      const nav = options.navigationMs?.(), a = save?.adv, node = a?.nodes?.[a.node];
      if (!Number.isSafeInteger(base) || !Number.isSafeInteger(track.K) || !Number.isSafeInteger(next) ||
          raw.length !== entries.length || future[1] !== next + 1 || track.normal !== true || track.precise ||
          track.queueTarget || options.reservationPending?.() || !pace?.ready || pace.stalled ||
          !Number.isFinite(interval) || interval < 75 || !Number.isFinite(nav) || nav < 0 || nav > 5000 ||
          !track.contextKey || !node?.type || !Array.isArray(a.nodes) || root.PCG_MAP_ACTIONS.isBlocked() ||
          root.PCG_MAP_ACTIONS.settling(a) || a.battle && (!ordinary(node) || a.battle.kind !== 'wild' ||
            a.battle.enemies?.some(m => m.shiny))) return legacy;
      // Use a conservatively fast measurement (20% faster) and allow one
      // additional observed encounter to cover the handoff/refresh boundary.
      const fast = Math.max(75, interval * 0.8);
      const navigation = Math.max(baseLead, 4, Math.ceil((nav + 1500) / fast));
      const margin = navigation + Math.max(2, Math.ceil(3000 / fast) + 1);
      const adaptive = track.K - next + margin;
      // More costly proofs are only needed where they actually allow more
      // padding, never on the far-distance high frequency path.
      if (adaptive >= legacy) return adaptive;
      if (remaining > legacy || remaining <= adaptive) return legacy;
      const now = clock(), eta = Math.max(0, remaining * interval * 1.4);
      // A past or separately invalidated pool entry is not reinstated; if a
      // surviving earlier pool entry is uncertain, yield conservatively.
      if (Array.isArray(track.entryPool) && track.entryPool.some(k => valid(k) && k >= base && k < next)) return legacy;
      const key = [track.id, track.chId, track.K, track.contextKey, track.probability, next, future[1],
        Math.ceil(eta / 1000), Math.floor(now / 1000)].join('|');
      if (freshProof || leadProof?.track !== track || leadProof.save !== save || leadProof.key !== key) {
        let ok = false;
        try {
          const engine = root.PCG_ENCOUNTERS.create(save, now), odds = root.PCG_ACTUAL_ODDS.create(save, now);
          const boundaries = root.PCG_ARRIVAL_RISK?.boundaries;
          if (engine.cacheKey() === track.contextKey && typeof boundaries === 'function' &&
              eta <= 8 * 3600000 && !boundaries(save, now, now + eta).length &&
              root.PCG_PADDING_STRATEGY.available(save, engine, track.chId, excluded) &&
              odds.eligible(track.chId, track.tier, track.K)) {
            const route = engine.nodes(track.chId);
            const unusual = n => !n || n.type && n.type !== 'wild' || n.phenom || n.event || n.way ||
              n.special || n.megaRaid || n.static || n.roam || n.day || n.night || n.tide || n.veil;
            const ordinaryRoute = k => {
              const n = route[track.K - k];
              if (unusual(n) || engine.weather(n, track.chId) !== null) return false;
              const p = engine.predict(n, track.chId, track.K);
              return !!(p?.candidates || (p ? [{ id: p.id, probability: 1 }] : []))
                .some(c => c.id === track.id && !c.veiled && c.probability > 0 && c.probability >= track.probability);
            };
            const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds);
            ok = route.every(n => !unusual(n)) && ordinaryRoute(next) && ordinaryRoute(next + 1) &&
              capture.state === 'catch' && !capture.dependency;
          }
        } catch { /* Current conditions cannot be verified; keep conservative margin. */ }
        leadProof = { track, save, key, ok };
      }
      return leadProof.ok ? adaptive : legacy;
    }
    // 9cd 原生 setChapter 只会回退活动 wild 的 wk；已授权刷法截点后的普通训练家/馆主不消耗野遇序号。
    function routeSegment(adv,policy) {
      const nodes=adv.nodes, first=nodes[1];
      // 巨人洞窟首草有时变成现象草或道具。保留原截点，不能把变体算成普通遭遇。
      if (adv.chapter===83 && policy==='opening' && nodes[0]?.type==='heal' && nodes[2]?.type==='trainer' &&
          first?.phenom && ['wild','item'].includes(first.type) && !first.event && !first.special && !first.way && !first.megaRaid && !first.static && !first.roam)
        return {end:1,count:0,replaced:true};
      return root.PCG_PADDING_STRATEGY.segment(nodes,policy);
    }
    function canCutBattle(adv,policy) {
      const b=adv?.battle,n=adv?.nodes?.[adv.node];
      if(adv?.paddingBattleCut!==true||!['opening','grass','items'].includes(policy)||!['trainer','gym'].includes(b?.kind)||
        n?.type!==b.kind||b.wk!=null||root.PCG_MAP_ACTIONS.settling(adv)||n.phenom||n.event||n.way||n.special||n.megaRaid||n.static||n.roam)return false;
      const section=routeSegment(adv,policy);
      return (section.count>0||section.replaced===true)&&adv.node>section.end;
    }
    function allowed(job, save) {
      const track = options.getTrack(), base = save?.wildN;
      return task === job && track === job.track && options.enabled() && compatible(save) && !track.failure && !track.restarted && root.PCG_SHINY_INVENTORY?.autoAllowed?.(track,save)!==false &&
        root.PCG_TRACKING_CONTROLLER.source(track, save, base) &&
        !root.PCG_MAP_ACTIONS.isBlocked() && !root.PCG_MAP_ACTIONS.settling(save?.adv) && !root.PCG_PADDING_STRATEGY.choiceBlocked(save,job.chId,settings().mode==='speed'?speedPolicy:settings().cutoff) &&
        track.K - base > lead(track, save, true);
    }
    async function prepare(track, chId) {
      const job = { track, chId, started: clock(), locked: true };
      job.lease = options.lock(true,track.scope);
      if (job.lease === false) return;
      task = job;
      message = names[settings().mode] + ' · 正在准备 ' + chapterName(chId);
      try {
        const prepared = await root.PCG_MAP_ACTIONS.prepare(chId, () => allowed(job, read()),
          options.collapse, value => { if (task === job) message = value; }, buttonFallback !== track,{coordinator:options.coordinator,kind:'padding',track});
        if (task !== job) {void prepared?.operation?.close();return;}
        if (!prepared) {
          if (/章节.*(?:未开放|未解锁)|Mega|mega|超级进化/.test(message)) skipChapter(chId);
          else { cancel(message.includes('保留当前页面')?message:'垫步地图未就绪，稍后重新核对'); retryAt = clock() + 1200; }
          return;
        }
        job.prepared = prepared;
        job.readyAt = clock();
      } catch {
        if (task === job) { cancel('垫步准备失败，稍后重试'); retryAt = clock() + 1200; }
      } finally {
        if (job.locked) { job.locked = false; options.lock(false,job.lease); }
      }
      if (task === job) pulse();
    }
    function syncSettings(config) {
      const nextSettingKey=JSON.stringify(config);
      if(settingKey===nextSettingKey)return;
      cancel();meter.reset();routeSave=null;routeCh=null;previous=null;incomeChapter=null;
      applyPending=true;decision=null;speedPolicy=config.cutoff;settingKey=nextSettingKey;
    }
    const travelOnly=t=>t?.safe!==true&&(t?.routeUnknown===true&&t.queueTarget===true||t?.riskPaused===true&&!!t.origin);
    function pulse() {
      if (returner.pulse()) return true;
      const track = options.getTrack();
      if (!options.enabled() || !(track?.safe||travelOnly(track)) || track.natural || track.failure || track.restarted || track.riskPaused&&!travelOnly(track)) {
        if (track && track === tracked && engaged && !handedOff && !track.natural && !track.failure && !track.restarted) {
          const save = read();
          if (root.PCG_TRACKING_CONTROLLER.source(track, save, save?.wildN)) {
            track.origin = anchor(save, save.wildN);
            track.lastBase = save.wildN;
            handoff(track);
          }
        }
        cancel(); return false;
      }
      // 不借用普通追踪的许可重开地图；只暂停加速，独立普通控制器仍重核来源、目标和落点。
      const liveForCompatibility = options.compatible ? read() : null;
      if (!compatible(liveForCompatibility)) {
        const live=liveForCompatibility,base=live?.wildN;
        if (compatibilityTrack !== track && root.PCG_TRACKING_CONTROLLER.source(track,live,base)) {
          compatibilityTrack=track;
          if(!track.paddingHandedOff){
            track.origin=anchor(live,base);track.lastBase=base;track.paddingHandedOff=true;options.handoff?.(track);
          }
        }
        cancel(compatibilityReason);return false;
      }
      compatibilityTrack=null;
      if (track?.paddingHandedOff) {
        const live=liveForCompatibility||read(),base=live?.wildN;
        // Old handoff reflects an earlier route, not perpetual lock. Resume only far
        // outside the conservative window with the same authorized target and source.
        if(track.sourceReplanPending||track.landingRecoveryUsed||options.trackingCritical?.()||
          !Number.isSafeInteger(base)||!root.PCG_TRACKING_CONTROLLER.source(track,live,base)||
          track.K-base<=lead(track,live)+30){cancel();return false;}
        track.paddingHandedOff=false;track.handoffPending=false;handedOff=false;applyPending=true;routeSave=null;
      }
      if (track !== tracked) { cancel(); tracked = track; cooldown = 0; cutDenied='';cutAttempts=0;engaged = false; handedOff = false; routeSave = null; routeCh=null;excluded.clear(); meter.reset(benchmarkTarget===track&&meter.testing); previous = null; incomeChapter = null; }
      let save = liveForCompatibility||read(), base = save?.wildN, adv = save?.adv;
      if (!adv || !Number.isSafeInteger(base)) { cancel('等待实时进度'); return true; }
      if(root.PCG_SHINY_INVENTORY?.autoAllowed?.(track,save)===false){cancel('家族已满或库存待核实，暂不垫步');return false;}
      if(base>track.K){cancel('已过原闪点，等待结果核对');return false;}if(root.PCG_ROAD_SHINY.tierAt(save,track.K,track.tier)<0){cancel('原闪点待核实，暂不垫步');return false;}
      if (!root.PCG_TRACKING_CONTROLLER.source(track, save, base)) {
        const recovered=recoverSource(track,save);
        if(recovered?.kind==='wait'||recovered?.kind==='replan')return true;
        if(recovered?.save){save=recovered.save;base=save.wildN;adv=save.adv;}
        if(!root.PCG_TRACKING_CONTROLLER.source(track,save,base)){
        track.failureCode = root.PCG_TRACKING_RECOVERY.sourceFailure(track, save, base);track.sourceFailureBeforeSubmit=true;
        const why = root.PCG_BERRIES.scope(save) !== track.scope ? '账号或背包变化'
          : base < track.lastBase ? `计数回退 ${track.lastBase}→${base}`
            : adv.chapter !== track.origin?.chapter ? `章节变化 ${track.origin?.chapter}→${adv.chapter}`
              : `节点重置 ${track.origin?.node}→${adv.node}，轮次 ${track.origin?.runs}→${adv.runs}`;
        fail(track, '垫步来源核对未通过（' + why + '），已停止；请重新选择目标'); return false;
        }
      }
      if(track.K-base<(adv.nodes?.length||0)&&!track.queueTarget&&!travelOnly(track)&&(naturalSeen!==save||naturalTarget!==track)){
        naturalSeen=save;naturalTarget=track;
        const e=root.PCG_ENCOUNTERS.create(save),o=root.PCG_ACTUAL_ODDS.create(save),n=root.PCG_ROUTING.natural(save,base,track.K,e,ch=>o.eligible(ch, track.tier, track.K));
        if(n?.candidates.some(c=>c.id===track.id&&c.probability>=track.probability)&&root.PCG_CAPTURE_OUTCOME.evaluate(save,{...track,chId:n.chId},track.K,o).state==='catch'){
          cancel();track.handoffPending=true;track.paddingHandedOff=true;options.handoff?.(track);return false;
        }
      }
      const config = settings(); syncSettings(config);
      incomeChapter ??= adv.chapter;
      const policy = config.mode === 'income' ? 'income' : config.mode === 'speed' ? speedPolicy : config.cutoff;
      if (adv.paused === true) {meter.interrupt('pause');cancel('游戏已暂停，恢复战斗后自动继续垫步');return true;}
      const observation = measured(save);
      meter.sync(observation);
      if (config.mode === 'speed' && adv.nodes?.length) meter.observeLayout(adv.chapter, adv.nodes);
      if (previous && adv.runs === previous.adv.runs + 1) {
        const oldBase = adv.battle?.kind === 'wild' && Number.isInteger(adv.battle.wk) ? adv.battle.wk : base;
        if(policy==='income')meter.finish({ ...observation, wildN: oldBase, adv: { ...previous.adv, battle: null } }, policy);else meter.discardCycle();
      }
      track.lastBase = base;
      track.origin = anchor(save, base);
      previous = save;
      const remaining = track.K - base,guard=lead(track,save);speedMargin=Math.max(35,Math.ceil(guard+30));
      if (remaining <= guard) { handoff(track); return false; }
      handedOff = false; engaged = true;
      owner = true;
      if(adv.nodes?.[adv.node]?.type==='gift'){meter.discardCycle();cancel('当前原生礼物或兑换选择待手动处理，领取或关闭后重新核对垫步');return true;}
      if (root.PCG_MAP_ACTIONS.isBlocked() || root.PCG_MAP_ACTIONS.settling(adv)) {
        const temporaryReward=!root.PCG_MAP_ACTIONS.isBlocked()&&!adv.event&&!adv.zone&&!adv.league&&!adv.tower&&(adv.pending||adv.reward);
        if(!temporaryReward)meter.discardCycle();if(!temporaryReward||!task?.prepared)cancel('垫步等待游戏回前台、弹窗或事件结算');else message='等待正常战斗奖励结算，保留尚未提交的垫步准备';
        // 最后一草后的待领奖励也可能占据安全重开窗口；仅观察普通路线结算结束，不抢走已开启的馆主战。
        if (!root.PCG_MAP_ACTIONS.isBlocked() && !adv.event && !adv.zone && !adv.league && !adv.tower &&
          (adv.pending || adv.reward) && ['opening','grass','items'].includes(policy) && Array.isArray(adv.nodes)) {
          const end = routeSegment(adv,policy);
          if ((end.count || end.replaced) && adv.node >= end.end) watchBoundary(track,save);
        }
        return true;
      }
      if (!Array.isArray(adv.nodes) || !adv.nodes.length) { cancel('未读到当前路线，等待原生路线载入'); return true; }
      if (task && (clock()-task.started>5000&&!task.prepared||task.prepared&&(!task.prepared.operation&&clock()-task.readyAt>5000||task.prepared.operation&&!task.prepared.operation.alive()))) {
        cancel('尚未提交的垫步凭证已超时，自动重新核对'); retryAt = clock() + 300; return true;
      }
      if (!meter.cycling && adv.node === 0) { meter.begin(observation, policy); applyPending = false; }
      // 优先观察野战结算；只有已授权截点外的普通训练家/馆主允许原生重开。
      const cutKey=[track.scope,adv.chapter,adv.node,base,adv.battle?.kind].join('|');if(cutDenied!==cutKey){cutDenied=cutKey;cutAttempts=0;}
      const cutBattle=canCutBattle(adv,policy)&&buttonFallback!==track&&(!task?.prepared||task.prepared.native)&&cutAttempts<3;
      if (adv.battle && !cutBattle) {
        message = names[config.mode] + (applyPending ? '策略已切换' : '') + ' · 等待当前战斗及捕获结算';
        const section=routeSegment(adv,policy),sameChapter=config.mode==='speed'?routeCh===adv.chapter:config.chapter===adv.chapter;
        if (['opening','grass','items'].includes(policy) && ordinary(adv.nodes[adv.node]) && (section.count||section.replaced) && adv.node>=section.end) {
          // 末草正在结算时只预先获取原生进图的协调凭证，绝不在野战中提交。
          // 75ms心跳之后可能已开下一战，提前准备可避免整个尾段空跑。
          if(sameChapter&&!task&&!options.busy()&&clock()>=retryAt&&clock()>=cooldown&&buttonFallback!==track&&root.PCG_NATIVE_NAVIGATION?.available?.())void prepare(track,adv.chapter);
          watchBoundary(track, save);
        }
        return true;
      }
      if (options.busy()) { message = names[config.mode] + ' · 等待当前操作或树果续吃完成'; return true; }
      if (clock() < retryAt || clock() < cooldown) return true;
      if (config.mode === 'income' && adv.chapter === incomeChapter) {
        owner = true; message = '收益优先 · 保持当前收益图，临近目标自动切换';
        return true;
      }
      for (const [ch, until] of excluded) if (clock() >= until) { excluded.delete(ch); routeSave = null; }
      const segment = routeSegment(adv, policy);if(config.mode==='speed'&&policy==='opening'&&!segment.count&&!segment.replaced&&!excluded.has(adv.chapter)){excluded.set(adv.chapter,clock()+60000);routeSave=null;}
      if (routeSave !== save) {
        routeSave = save;
        const engine = root.PCG_ENCOUNTERS.create(save);
        decision = config.mode === 'speed' ? meter.fastest(save, engine, excluded, remaining, lead(track, save), config.cutoff, routeCh) : null;
        routeCh = config.mode === 'income' ? incomeChapter : config.mode !== 'speed'
          ? root.PCG_PADDING_STRATEGY.available(save, engine, config.chapter, excluded,policy) ? config.chapter : null
          : decision.chapter;
      }
      const chId = cutBattle?adv.chapter:routeCh;
      if (chId == null) { owner = true; message = (config.mode === 'giant' ? '巨人洞窟' : '所选垫步地图') + '暂不可用，保持当前图等待；临近仍会交接'; return true; }
      const finished = (!segment.count && !segment.replaced) || adv.nodes.some(node => node?.megaRaid || node?.special) || adv.node > segment.end;
      // 策略切换后的首轮从正常重开开始计时，不把原策略已经走过的半圈当完整样本。
      if (policy === 'opening' && !segment.count && !segment.replaced && adv.chapter === chId) { if(config.mode==='speed'){skipChapter(chId);return true;}message = '当前地图没有已核实前段草，等待普通路线重新生成'; return true; }
      const startSample = applyPending && decision && decision.reason !== 'distance' && !meter.cycling && adv.node > 0;
      const routePolicy = config.mode === 'speed' ? decision.policy : policy;
      if (adv.chapter === chId && !finished && !startSample) {
        if (task) cancel();
        owner = true;
        message = config.mode === 'speed' ? decision.measuring
          ? '速度优先已生效 · 正在测量 ' + chapterName(chId) + (policy === 'opening' ? '开头连续草段' : '完整草段') + `，已完成${meter.stats(chId, policy).rounds}轮`
          : decision.reason === 'distance' ? '速度优先已生效 · 剩余距离不足以测图，保持当前图垫步'
            : '速度优先已生效 · ' + (decision.reason === 'history' ? '历史实测优先' : '按路线估算') + ' · ' + chapterName(chId)
          : names[config.mode] + '已生效 · ' + (policy === 'opening' ? '前段草结束后重开' : policy === 'items' ? '草段与道具房结算后重开' : '草段结算后重开，跳过路线尾段');
        return true;
      }
      // 已有完整循环未结束时不为比较切图，避免把半圈样本计作整圈。
      if (adv.chapter !== chId && meter.cycling && !finished && config.mode === 'speed') {
        owner = true; message = '速度优先 · 完成本圈后比较候选图'; return true;
      }
      // 只接受当前任务已观察的来源；确认动作前才保存来源锚点。
      track.origin ||= anchor(save, base);
      if (!task) { void prepare(track, chId); return true; }
      const job = task;
      if(job.prepared?.operation&&!job.prepared.operation.alive()){cancel('垫步凭证到期，重新核对');return true;}
      if (!job.prepared) return true;
      if (job.chId !== chId || !allowed(job, save)) { cancel(); return true; }
      let committed = null;
      const result = root.PCG_MAP_ACTIONS.commit(job.prepared, fresh => allowed(job, fresh) && (!fresh.adv?.battle || job.prepared.native&&canCutBattle(fresh.adv,policy)) &&
        !options.busy() && fresh.wildN === base,
      (fresh, firstWild) => {
        const entry = firstWild ?? fresh.wildN;
        if(entry !== base || fresh.wildN < base || fresh.wildN > base + 1 ||
          fresh.adv?.chapter !== chId || fresh.adv?.node !== 0 ||
          root.PCG_BERRIES.scope(fresh) !== track.scope)return null;
        committed={...fresh,adv:{...fresh.adv}};return {entryK:entry};
      }, options.collapse,policy);
      if (!result.clicked) {
        if(result.wait){cancel(result.reason||'等待原生后台垫步恢复');retryAt=clock()+1000;return true;}
        if(cutBattle&&!result.unavailable&&!result.reprepare){cutAttempts++;cancel(result.reason||'截点外战斗尚未获原生确认');retryAt=clock()+150;return true;}
        if (/章节.*(?:未开放|未解锁)|Mega|mega|超级进化/.test(result.reason || '')) skipChapter(chId);
        else if (result.reprepare || result.unavailable) {
          if (result.unavailable) buttonFallback = track;
          cancel('垫步入口变化，等待重新准备'); retryAt = clock() + 1000;
        } else if (clock() - job.readyAt >= 5000) skipChapter(chId);
        else message = result.reason || '等待安全重开时机';
        return true;
      }
      if (!result.ok) { fail(track, '垫步进图后落点未通过核对，已停止；不补点、不修改计数'); return false; }
      const fresh = committed;
      if (!fresh || fresh.adv?.chapter !== chId || fresh.adv?.node !== 0 ||
        root.PCG_BERRIES.scope(fresh) !== track.scope) {
        fail(track, '垫步进图状态未能确认，已停止；请重新选择目标'); return false;
      }
      if (meter.cycling) meter.finish(cutBattle?{...observation,adv:{...observation.adv,battle:null}}:observation, policy,adv.chapter,segment.count,
        {zeroItem:segment.replaced===true && adv.nodes?.[1]?.type==='item', restartMs:adv.chapter===chId ? clock()-job.started : null});
      speedPolicy = routePolicy;
      meter.begin(measured(fresh), routePolicy);
      applyPending = false; routeSave = null; routeCh=chId;
      track.origin = anchor(fresh, fresh.wildN);
      track.lastBase = fresh.wildN;
      cancel(); owner = true; cooldown = clock() + (job.prepared.native ? 75 : 600);
      message = names[config.mode] + '已生效 · 已进入 ' + chapterName(chId) + '，按真实遭遇计数继续推进';
      options.changed?.();
      return true;
    }
    // 诊断仅消费界面本轮已有快照和控制器状态，不读取/修改额外的游戏字段。
    function diagnostic(save) {
      const config = settings(), track = options.getTrack(), adv = save?.adv;
      const policy = config.mode === 'income' ? 'income' : config.mode === 'speed' ? speedPolicy : config.cutoff;
      const nodes = Array.isArray(adv?.nodes) && adv.nodes.length ? adv.nodes : null;
      const node = Number.isSafeInteger(adv?.node) && adv.node >= 0 ? nodes?.[adv.node] : null;
      const segment = nodes && policy !== 'income' ? routeSegment(adv, policy) : null;
      const start = segment?.count ? nodes.findIndex(ordinary) : null;
      let lastGrass = null;
      if (segment?.count) for (let i = segment.end; i >= start; i--) {
        if (ordinary(nodes[i])) { lastGrass = i; break; }
      }
      const isLeader = n => n?.type === 'gym' || n?.type === 'boss';
      const leaders = nodes?.reduce((indices,n,i)=>(isLeader(n)?[...indices,i]:indices),[]) || [];
      const boundary = !nodes ? '当前路线待核实' : policy === 'income' ? '不跳过馆主' : segment?.replaced ? '首草变为特殊草或道具，结算后重开' : !segment?.count ? '无可刷草段'
        : isLeader(node) && adv.battle ? (canCutBattle(adv,policy)?'尾部普通馆主在刷法截点之外，可原生重开':'馆主战处于需保留范围，等待结算')
          : isLeader(node) && adv.node <= segment.end ? '中段馆主后仍有目标草段，按刷法保留'
            : leaders.some(i=>i>segment.end) ? '尾部馆主在截点之后；结算后尝试安全重开，非强制跳过'
              : leaders.length ? '馆主位于刷法截点内，正常结算' : '路线未标记馆主';
      const kind = n => !n?.type ? '未知' : ordinary(n) ? '普通野怪（wild）'
        : n.type === 'gym' ? '馆主（gym）' : n.type === 'boss' ? 'Boss（boss）'
          : n.type === 'wild' ? '特殊野怪（wild）' : n.type === 'trainer' ? '训练家（trainer）' : String(n.type);
      const cutoff = { opening: '前段草', grass: '全部草', items: '含道具', income: '不截断草段' };
      const chapter = Number.isSafeInteger(adv?.chapter) && adv.chapter >= 0
        ? chapterName(adv.chapter) + '（章节索引 ' + adv.chapter + '）' : '未知章节';
      const reason = !options.enabled() ? options.disabledReason?.() || '自动垫步未启用'
        : track?.failure ? '追踪已暂停：' + track.failure : !(track?.safe||travelOnly(track)) ? '等待安全目标'
          : track.riskPaused&&!travelOnly(track) ? '等待安全路线' : track.natural ? '当前地图可追踪，无需垫步' : track.restarted ? '目标已进图，等待结算'
            : !compatible(save) ? compatibilityReason
            : track.paddingHandedOff || track.handoffPending ? '临近目标，已交回精确追踪'
              : !adv ? '等待实时数据' : !nodes ? '未读到当前路线'
                : root.PCG_MAP_ACTIONS.isBlocked() || root.PCG_MAP_ACTIONS.settling(adv) ? '等待前台、弹窗或事件结算'
                  : adv.battle ? '等待当前战斗及捕获结算'
                    : clock() < retryAt ? '等待重试复核' : clock() < cooldown ? '等待重开冷却'
                      : message || '正在核对实时进度';
      const preparation = task ? (task.prepared ? '已准备，等待安全提交' : '正在准备') + '（' +
        chapterName(task.chId) + '）' : watching ? '未准备，正在观察末草结算' : '未准备';
      return {
        mode: names[config.mode], chapter, cutoff: cutoff[policy] || '未知刷法',
        node: Number.isSafeInteger(adv?.node) && adv.node >= 0 ? adv.node : null, type: kind(node),
        start, lastGrass, end: segment?.count || segment?.replaced ? segment.end : null, routeKnown: !!nodes, fullRoute: policy === 'income',
        leaderHere: !node?.type ? '未知' : isLeader(node) ? '是' : '未标记',
        leaderInRoute: !nodes ? '未知' : nodes.some(isLeader) ? '已检测' : '未检测',
        preparation, reason, boundary
      };
    }
    function speedWindow(save){
      const t=options.getTrack(),a=save?.adv,base=save?.wildN;
      learningWait=Number.isSafeInteger(t?.K)&&Number.isSafeInteger(base)&&Number.isSafeInteger(speedMargin)&&t.K-base<=speedMargin?'临近目标，保留精准追踪，不再学习':t?.paddingHandedOff||t?.handoffPending?'已交回精准追踪，等待下次普通垫步':'等待已授权的普通垫步目标';
      if(!options.enabled()||t!==tracked||!engaged||!(t?.safe||travelOnly(t))||t.restarted||t.failure||t.natural||t.paddingHandedOff||t.handoffPending||returner.active||!a||save.link||
       !Number.isSafeInteger(base)||!Number.isSafeInteger(speedMargin)||t.K-base<=speedMargin||!compatible(save))return null;
      const sourceOK=root.PCG_TRACKING_CONTROLLER.source(t,save,base);
      learningWait=!sourceOK||t.sourceReplanPending?'等待原目标及实际进度重新核对':options.busy()||task?'垫步提交或其他原生操作占用，等待回执':root.PCG_MAP_ACTIONS.isBlocked()?'当前页面被占用或不可见':'等待当前垫步操作完成';
      return {scope:save.trainer.since+':'+save.trainer.id+'|all',K:t.K,base,chapter:a.chapter,runs:a.runs,margin:speedMargin,
        allow:sourceOK&&!t.sourceReplanPending&&owner&&!task&&!options.busy()&&!options.trackingCritical?.()&&!root.PCG_MAP_ACTIONS.isBlocked()&&!root.PCG_MAP_ACTIONS.settling(a)};
    }
    return { pulse, cancel, recoverSource, diagnostic, meter, returner,speedWindow,get learningWait(){return learningWait;}, benchmark(clear) { cancel(); routeSave = null;syncSettings(settings());const save=read(),track=options.getTrack();if(save)meter.sync(measured(save));
        if(clear){benchmarkTarget=null;meter.clear();return;}if(meter.testing){benchmarkTarget=null;meter.toggleTest();return;}
        if(!options.enabled()||!(track?.safe||travelOnly(track))||track.failure||track.restarted||track.natural||track.landingRecoveryUsed||
          !compatible(save)||!root.PCG_TRACKING_CONTROLLER.source(track,save,save?.wildN)||track.K-save.wildN<=lead(track,save)+30){message='等待远距离已授权目标后测速，临近目标优先精确追踪';return;}
        benchmarkTarget=track;meter.toggleTest();meter.discardCycle();applyPending=true;
      }, get message() { return message; }, get busy() { return !!task; }, get active() { return owner; },
      resetSettings() { cancel('策略已切换，正在核对实时进度'); settingKey = ''; retryAt = 0; cooldown = 0;
        const current = options.getTrack();
        const save = read(), base = save?.wildN;
        if (current && !current.failure && !current.restarted && !current.landingRecoveryUsed &&
          (!Number.isSafeInteger(base) || current.K - base > lead(current, save))) current.paddingHandedOff = false;
        handedOff = false; },
      describe() {
        const track = options.getTrack();
        if (!options.enabled()) return options.disabledReason?.() || '自动垫步未启用，所选策略将在启用后执行';
        if (!(track?.safe||travelOnly(track))) return '等待可自动追踪的安全目标';
        if (track.failure) return '追踪已暂停：' + track.failure;
        if (track.riskPaused&&!travelOnly(track)) return '等待安全路线后自动恢复精确追踪';
        if (track.natural) return '当前地图可追踪，无需垫步';
        if (track.restarted) return '目标已进图，等待本轮结算';
        const s = read();
        if (!compatible(s)) return compatibilityReason;
        if (track.paddingHandedOff) return '已交回精确追踪，临近目标时不再切图测速';
        return s ? (travelOnly(track)?'已锁目标，暂仅垫步赶路、不进目标图 · ':'')+(message || '策略已切换，正在核对实时进度') + '。' +
          meter.describe(s.adv.chapter, settings().mode === 'income' ? 'income' : settings().mode === 'speed' ? speedPolicy : settings().cutoff) : '等待实时数据';
      },
      comparison() { const s = read(), config = settings(); return s ? meter.comparison(s.adv.chapter,
        Math.max(0, (options.getTrack()?.K ?? s.wildN) - s.wildN), config.mode === 'income' ? 'income'
          : config.mode === 'speed' ? speedPolicy : config.cutoff, config.mode === 'speed' && config.cutoff === 'compare') : []; } };
  }
  root.PCG_TRACKING_PADDING = { create, createReturn, ordinary };
})(typeof window !== 'undefined' ? window : globalThis);
