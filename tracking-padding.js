// 按实际草段边界正常重开；所有动作复用地图提交保护，不回写游戏字段。
(function (root) {
  'use strict';
  const ordinary = root.PCG_PADDING_STRATEGY.ordinary;
  function create(options) {
    const clock = options.clock || Date.now;
    const read = options.read || (() => root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read() : root.PCG_SAVE.read(true));
    let task = null, tracked = null, message = '', retryAt = 0, owner = false, cooldown = 0;
    let buttonFallback = null, routeSave = null, routeCh = null, engaged = false, handedOff = false;
    let settingKey = '', incomeChapter = null, previous = null, metrics = null, metricSecond = -1;
    let metricSource = null, observation = null;
    let applyPending = false, decision = null, speedPolicy = 'opening';
    let watching = null;
    const meter = root.PCG_PADDING_STRATEGY.create(clock);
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
      task = null; watching = null; owner = false; message = reason;
      if (previous?.locked) { previous.locked = false; options.lock(false); }
    }
    function fail(track, reason) { track.failure = reason; cancel(reason); }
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
    function lead(track, save) {
      const baseLead = options.lead?.() || 5;
      const routeLength = Math.max(track.j || 0, (track.entryK == null ? 0 : track.K - track.entryK));
      const interval = options.pace?.state()?.interval;
      const speedMargin = interval ? Math.ceil(5000 / interval) : 8;
      return Math.max(20, routeLength + baseLead + speedMargin + 4);
    }
    function allowed(job, save) {
      const track = options.getTrack(), base = save?.wildN;
      return task === job && track === job.track && options.enabled() && !track.failure && !track.restarted &&
        root.PCG_TRACKING_CONTROLLER.source(track, save, base) &&
        !root.PCG_MAP_ACTIONS.isBlocked() && !root.PCG_MAP_ACTIONS.settling(save?.adv) &&
        track.K - base > lead(track, save);
    }
    async function prepare(track, chId) {
      const job = { track, chId, started: clock(), locked: true };
      task = job; options.lock(true);
      message = names[settings().mode] + ' · 正在准备 ' + chapterName(chId);
      try {
        const prepared = await root.PCG_MAP_ACTIONS.prepare(chId, () => allowed(job, read()),
          options.collapse, value => { if (task === job) message = value; }, buttonFallback !== track);
        if (task !== job) return;
        if (!prepared) {
          if (/章节.*(?:未开放|未解锁)|Mega|mega|超级进化/.test(message)) skipChapter(chId);
          else { cancel('垫步地图未就绪，稍后重新核对'); retryAt = clock() + 1200; }
          return;
        }
        job.prepared = prepared;
        job.readyAt = clock();
      } catch {
        if (task === job) { cancel('垫步准备失败，稍后重试'); retryAt = clock() + 1200; }
      } finally {
        if (job.locked) { job.locked = false; options.lock(false); }
      }
      if (task === job) pulse();
    }
    function pulse() {
      const track = options.getTrack();
      if (!options.enabled() || !track?.safe || track.failure || track.restarted || track.riskPaused) {
        if (track && track === tracked && engaged && !handedOff && !track.failure && !track.restarted) {
          const save = read();
          if (root.PCG_TRACKING_CONTROLLER.source(track, save, save?.wildN)) {
            track.origin = anchor(save, save.wildN);
            track.lastBase = save.wildN;
            handoff(track);
          }
        }
        cancel(); return false;
      }
      if (track?.paddingHandedOff) { cancel(); return false; }
      if (track !== tracked) { cancel(); tracked = track; cooldown = 0; engaged = false; handedOff = false; routeSave = null; excluded.clear(); meter.reset(); previous = null; incomeChapter = null; }
      const save = read(), base = save?.wildN, adv = save?.adv;
      if (!adv || !Number.isSafeInteger(base)) { cancel('等待实时进度'); return true; }
      if (!root.PCG_TRACKING_CONTROLLER.source(track, save, base)) {
        track.failureCode = root.PCG_TRACKING_RECOVERY.sourceFailure(track, save, base);
        const why = root.PCG_BERRIES.scope(save) !== track.scope ? '账号或背包变化'
          : base < track.lastBase ? `计数回退 ${track.lastBase}→${base}`
            : adv.chapter !== track.origin?.chapter ? `章节变化 ${track.origin?.chapter}→${adv.chapter}`
              : `节点重置 ${track.origin?.node}→${adv.node}，轮次 ${track.origin?.runs}→${adv.runs}`;
        fail(track, '垫步来源核对未通过（' + why + '），已停止；请重新选择目标'); return false;
      }
      const config = settings(), nextSettingKey = JSON.stringify(config);
      if (settingKey !== nextSettingKey) { cancel(); meter.reset(); routeSave = null; previous = null; incomeChapter = null;
        applyPending = true; decision = null; speedPolicy = config.cutoff; settingKey = nextSettingKey; }
      incomeChapter ??= adv.chapter;
      const policy = config.mode === 'income' ? 'income' : config.mode === 'speed' ? speedPolicy : config.cutoff;
      const observation = measured(save);
      meter.sync(observation);
      if (config.mode === 'speed' && adv.nodes?.length) meter.observeLayout(adv.chapter, adv.nodes);
      if (previous && adv.runs === previous.adv.runs + 1) {
        const oldBase = adv.battle?.kind === 'wild' && Number.isInteger(adv.battle.wk) ? adv.battle.wk : base;
        meter.finish({ ...observation, wildN: oldBase, adv: { ...previous.adv, battle: null } }, policy);
      }
      track.lastBase = base;
      track.origin = anchor(save, base);
      previous = save;
      const remaining = track.K - base;
      if (remaining <= lead(track, save)) { handoff(track); return false; }
      handedOff = false; engaged = true;
      owner = true;
      if (root.PCG_MAP_ACTIONS.isBlocked() || root.PCG_MAP_ACTIONS.settling(adv)) {
        meter.reset(); cancel('垫步等待游戏回前台、弹窗或事件结算'); return true;
      }
      if (!Array.isArray(adv.nodes) || !adv.nodes.length) { cancel('未读到当前路线，等待原生路线载入'); return true; }
      if (task && clock() - task.started > 5000 && !task.prepared) {
        cancel('垫步地图准备超时，稍后复核'); retryAt = clock() + 1200; return true;
      }
      if (!meter.cycling && adv.node === 0) { meter.begin(observation, policy); applyPending = false; }
      // 最后一草逐帧只读观察结算间隙；原生重开仍不打断活动战斗，也不强制切页面。
      if (adv.battle) {
        message = names[config.mode] + (applyPending ? '策略已切换' : '') + ' · 等待当前战斗及捕获结算';
        if ((policy === 'opening' || policy === 'grass') && ordinary(adv.nodes[adv.node]) &&
          adv.node >= root.PCG_PADDING_STRATEGY.segment(adv.nodes, policy).end) watchBoundary(track, save);
        return true;
      }
      if (options.busy()) { message = names[config.mode] + ' · 等待当前操作或树果续吃完成'; return true; }
      if (clock() < retryAt || clock() < cooldown) return true;
      if (config.mode === 'income' && adv.chapter === incomeChapter) {
        owner = true; message = '收益优先 · 保持当前收益图，临近目标自动切换';
        return true;
      }
      for (const [ch, until] of excluded) if (clock() >= until) { excluded.delete(ch); routeSave = null; }
      if (routeSave !== save) {
        routeSave = save;
        const engine = root.PCG_ENCOUNTERS.create(save);
        decision = config.mode === 'speed' ? meter.fastest(save, engine, excluded, remaining, lead(track, save), config.cutoff) : null;
        routeCh = config.mode === 'income' ? incomeChapter : config.mode !== 'speed'
          ? root.PCG_PADDING_STRATEGY.available(save, engine, config.chapter, excluded) ? config.chapter : null
          : decision.chapter;
      }
      const chId = routeCh;
      if (chId == null) { owner = true; message = (config.mode === 'giant' ? '巨人洞窟' : '所选垫步地图') + '暂不可用，保持当前图等待；临近仍会交接'; return true; }
      const segment = root.PCG_PADDING_STRATEGY.segment(adv.nodes, policy);
      const finished = !segment.count || adv.nodes.some(node => node?.megaRaid || node?.special) || adv.node > segment.end;
      // 策略切换后的首轮从正常重开开始计时，不把原策略已经走过的半圈当完整样本。
      if (policy === 'opening' && !segment.count && adv.chapter === chId) { message = '当前地图没有可刷前段草，请更换刷法'; return true; }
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
      if (!job.prepared) return true;
      if (job.chId !== chId || !allowed(job, save)) { cancel(); return true; }
      const result = root.PCG_MAP_ACTIONS.commit(job.prepared, fresh => allowed(job, fresh) && !fresh.adv?.battle &&
        !options.busy() && fresh.wildN === base,
      (fresh, firstWild) => {
        const entry = firstWild ?? fresh.wildN;
        return entry === base && fresh.wildN >= base && fresh.wildN <= base + 1 &&
          root.PCG_BERRIES.scope(fresh) === track.scope ? { entryK: entry } : null;
      }, options.collapse);
      if (!result.clicked) {
        if (/章节.*(?:未开放|未解锁)|Mega|mega|超级进化/.test(result.reason || '')) skipChapter(chId);
        else if (result.reprepare || result.unavailable) {
          if (result.unavailable) buttonFallback = track;
          cancel('垫步入口变化，等待重新准备'); retryAt = clock() + 1000;
        } else if (clock() - job.readyAt >= 5000) skipChapter(chId);
        else message = result.reason || '等待安全重开时机';
        return true;
      }
      if (!result.ok) { fail(track, '垫步进图后落点未通过核对，已停止；不补点、不修改计数'); return false; }
      const fresh = read();
      if (!fresh || fresh.adv?.chapter !== chId || fresh.adv?.node !== 0 ||
        root.PCG_BERRIES.scope(fresh) !== track.scope) {
        fail(track, '垫步进图状态未能确认，已停止；请重新选择目标'); return false;
      }
      if (meter.cycling) meter.finish(observation, policy);
      speedPolicy = routePolicy;
      meter.begin(measured(fresh), routePolicy);
      applyPending = false; routeSave = null;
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
      const segment = nodes && policy !== 'income' ? root.PCG_PADDING_STRATEGY.segment(nodes, policy) : null;
      const start = segment?.count ? nodes.findIndex(ordinary) : null;
      let lastGrass = null;
      if (segment?.count) for (let i = segment.end; i >= start; i--) {
        if (ordinary(nodes[i])) { lastGrass = i; break; }
      }
      const isLeader = n => n?.type === 'gym' || n?.type === 'boss';
      const kind = n => !n?.type ? '未知' : ordinary(n) ? '普通野怪（wild）'
        : n.type === 'gym' ? '馆主（gym）' : n.type === 'boss' ? 'Boss（boss）'
          : n.type === 'wild' ? '特殊野怪（wild）' : n.type === 'trainer' ? '训练家（trainer）' : String(n.type);
      const cutoff = { opening: '前段草', grass: '全部草', items: '含道具', income: '不截断草段' };
      const chapter = Number.isSafeInteger(adv?.chapter) && adv.chapter >= 0
        ? chapterName(adv.chapter) + '（章节索引 ' + adv.chapter + '）' : '未知章节';
      const reason = !options.enabled() ? options.disabledReason?.() || '自动垫步未启用'
        : track?.failure ? '追踪已暂停：' + track.failure : !track?.safe ? '等待安全目标'
          : track.riskPaused ? '等待安全路线' : track.restarted ? '目标已进图，等待结算'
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
        start, lastGrass, end: segment?.count ? segment.end : null, routeKnown: !!nodes, fullRoute: policy === 'income',
        leaderHere: !node?.type ? '未知' : isLeader(node) ? '是' : '未标记',
        leaderInRoute: !nodes ? '未知' : nodes.some(isLeader) ? '已检测' : '未检测',
        preparation, reason
      };
    }
    return { pulse, cancel, diagnostic, meter, benchmark(clear) { cancel(); routeSave = null; if (clear) meter.clear(); else meter.toggleTest(); }, get message() { return message; }, get busy() { return !!task; }, get active() { return owner; },
      resetSettings() { cancel('策略已切换，正在核对实时进度'); settingKey = ''; retryAt = 0; cooldown = 0;
        const current = options.getTrack();
        const save = read(), base = save?.wildN;
        if (current && !current.failure && !current.restarted &&
          (!Number.isSafeInteger(base) || current.K - base > lead(current, save))) current.paddingHandedOff = false;
        handedOff = false; },
      describe() {
        const track = options.getTrack();
        if (!options.enabled()) return options.disabledReason?.() || '自动垫步未启用，所选策略将在启用后执行';
        if (!track?.safe) return '等待可自动追踪的安全目标';
        if (track.failure) return '追踪已暂停：' + track.failure;
        if (track.riskPaused) return '等待安全路线后自动恢复精确追踪';
        if (track.restarted) return '目标已进图，等待本轮结算';
        if (track.paddingHandedOff) return '已交回精确追踪，临近目标时不再切图测速';
        const s = read();
        return s ? (message || '策略已切换，正在核对实时进度') + '。' +
          meter.describe(s.adv.chapter, settings().mode === 'income' ? 'income' : settings().mode === 'speed' ? speedPolicy : settings().cutoff) : '等待实时数据';
      },
      comparison() { const s = read(), config = settings(); return s ? meter.comparison(s.adv.chapter,
        Math.max(0, (options.getTrack()?.K ?? s.wildN) - s.wildN), config.mode === 'income' ? 'income'
          : config.mode === 'speed' ? speedPolicy : config.cutoff, config.mode === 'speed' && config.cutoff === 'compare') : []; } };
  }
  root.PCG_TRACKING_PADDING = { create, ordinary };
})(typeof window !== 'undefined' ? window : globalThis);
