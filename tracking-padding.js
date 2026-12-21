// 远期刷完整草段后正常重开；所有动作复用地图提交保护，不回写游戏字段。
(function (root) {
  'use strict';
  const ordinary = node => node?.type === 'wild' && !node.phenom && !node.event && !node.way &&
    !node.special && !node.megaRaid && !node.static && !node.roam;
  function chapter(save, engine, excluded = new Set()) {
    const data = root.PC_ENCOUNTER_DATA;
    const unlocked = Math.min(data.chapters.length - 1, save.adv?.unlocked ?? -1);
    for (let ch = 0; ch <= unlocked; ch++) {
      const def = data.chapters[ch], region = def.region;
      // 垫步无需特定物种，避开可能切成 Mega 临时入口的章节，优先选稳定普通草图。
      if (def.league || excluded.has(ch) || data.megaRules.some(rule => rule.ch === ch)) continue;
      if (save.link?.to && region !== (save.link.side === 'to' ? save.link.to : save.link.from)) continue;
      const nodes = engine.nodes(ch);
      if (!nodes.length || nodes.some(node => node.megaRaid || node.special || node.event || node.static || node.roam)) continue;
      // 章节耗时随进度增长，优先最早可进入的普通草图，不把后地区的低显示等级当作更快。
      return ch;
    }
    return null;
  }
  function create(options) {
    const clock = options.clock || Date.now;
    const read = options.read || (() => root.PCG_NATIVE_NAVIGATION?.read() || root.PCG_SAVE.read(true));
    let task = null, tracked = null, message = '', retryAt = 0, owner = false, cooldown = 0;
    let buttonFallback = null, routeSave = null, routeCh = null, engaged = false, handedOff = false;
    const excluded = new Map();
    function skipChapter(chId) {
      excluded.set(chId, clock() + 60000); routeSave = null;
      cancel('垫步入口暂不可用，正在改选其他普通草图');
      retryAt = clock() + 400;
    }
    function cancel(reason = '') {
      const previous = task;
      task = null; owner = false; message = reason;
      if (previous?.locked) { previous.locked = false; options.lock(false); }
    }
    function fail(track, reason) { track.failure = reason; cancel(reason); }
    function handoff(track) {
      cancel('已退出快速垫步，正在重新规划目标路线');
      if (!engaged || handedOff || track.failure || track.restarted) return;
      handedOff = true;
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
        if (track === tracked && engaged && !handedOff && !track.failure && !track.restarted) {
          const save = read();
          if (root.PCG_TRACKING_CONTROLLER.source(track, save, save?.wildN)) handoff(track);
        }
        cancel(); return false;
      }
      if (track !== tracked) { cancel(); tracked = track; cooldown = 0; engaged = false; handedOff = false; routeSave = null; excluded.clear(); }
      const save = read(), base = save?.wildN, adv = save?.adv;
      if (!adv || !Number.isSafeInteger(base)) { cancel('等待实时进度'); return true; }
      if (!root.PCG_TRACKING_CONTROLLER.source(track, save, base)) {
        fail(track, '垫步来源已变化或进度回退，已停止；请重新选择目标'); return false;
      }
      track.lastBase = base;
      track.origin = { chapter: adv.chapter, node: adv.node ?? 0, runs: adv.runs, base };
      const remaining = track.K - base;
      if (remaining <= lead(track, save)) { handoff(track); return false; }
      handedOff = false; engaged = true;
      owner = true;
      if (root.PCG_MAP_ACTIONS.isBlocked() || root.PCG_MAP_ACTIONS.settling(adv)) {
        cancel('垫步等待游戏回前台、弹窗或事件结算'); return true;
      }
      if (!Array.isArray(adv.nodes) || !adv.nodes.length) { cancel('未读到当前路线，等待原生路线载入'); return true; }
      if (task && clock() - task.started > 5000 && !task.prepared) {
        cancel('垫步地图准备超时，稍后复核'); retryAt = clock() + 1200; return true;
      }
      // 当前含异色的战斗必须结算；投球和奖励不能因重开被取消。
      if (adv.battle) { message = '快速垫步中 · 等待当前战斗及捕获结算'; return true; }
      if (options.busy() || clock() < retryAt || clock() < cooldown) return true;
      for (const [ch, until] of excluded) if (clock() >= until) { excluded.delete(ch); routeSave = null; }
      if (routeSave !== save) { routeSave = save; routeCh = chapter(save, root.PCG_ENCOUNTERS.create(save), excluded); }
      const chId = routeCh;
      if (chId == null) { cancel('没有可用垫步章节，按当前路线推进'); return false; }
      const grass = adv.nodes.map((node, i) => ordinary(node) ? i : -1).filter(i => i >= 0);
      const finished = !grass.length || adv.nodes.some(node => node?.megaRaid || node?.special) || adv.node > grass.at(-1);
      if (adv.chapter === chId && !finished) {
        if (task) cancel();
        owner = true;
        message = '快速垫步中 · 刷完本段草丛后重开，跳过路线尾段';
        if (options.progressPage && !options.progressPage()) message += ' · 保持当前页面';
        return true;
      }
      // 只接受当前任务已观察的来源；确认动作前才保存来源锚点。
      track.origin ||= { chapter: adv.chapter, node: adv.node ?? 0, runs: adv.runs, base };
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
      track.origin = { chapter: fresh.adv.chapter, node: fresh.adv.node, runs: fresh.adv.runs, base: fresh.wildN };
      track.lastBase = fresh.wildN;
      cancel(); owner = true; cooldown = clock() + 600;
      message = '垫步路线已重开，按真实遭遇计数继续推进';
      options.changed?.();
      return true;
    }
    return { pulse, cancel, get message() { return message; }, get busy() { return !!task; }, get active() { return owner; } };
  }
  root.PCG_TRACKING_PADDING = { create, chapter, ordinary };
})(typeof window !== 'undefined' ? window : globalThis);
