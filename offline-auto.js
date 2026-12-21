// 离线神兽全自动（含重抽）：仅点击原生「继续」按钮，不写游戏存档/队伍/数据。
(function (root) {
  'use strict';
  if (root.__PCG_OFFLINE_AUTO__) return;
  root.__PCG_OFFLINE_AUTO__ = true;

  const SAVE_KEY = 'gachamon-save-v1';
  const DAY_KEY = 'pokecatch.dayfile';
  const CFG_KEY = 'pcg.offlineAutoCfg.v1';
  const JOB_KEY = 'pcg.offlineAutoJob.v1';
  const DEFAULTS = Object.freeze({ on: false, cutMs: 8 * 60000, limit: 50 });
  const MARGIN = 6000;
  const FAIL_COOLDOWN = 30000;
  const MAX_CONSECUTIVE_FAILS = 3;

  const storage = root.chrome?.storage?.local;

  let cfg = { ...DEFAULTS };
  let job = null;
  let acting = false;
  let hold = false;
  let failedAt = 0;
  let view = null;
  let countdownTimer = null;
  let lastPredMs = 0;
  let consecutiveFails = 0;
  let lastFailReason = '';
  let stopRequested = false;

  const readSave = () => { try { return JSON.parse(root.localStorage.getItem(SAVE_KEY)); } catch { return null; } };
  const dayRaw = () => { try { return root.localStorage.getItem(DAY_KEY) || ''; } catch { return ''; } };
  const ownerOf = s => JSON.stringify([s?.trainer?.id, s?.trainer?.since]);

  function setHold(value) {
    if (hold === value) return;
    hold = value;
    try { root.dispatchEvent(new CustomEvent('pcg-offline-auto-hold', { detail: value })); } catch {}
  }

  function fmtClock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
  }

  function fmtMin(ms) {
    const m = Math.max(0, Math.round(ms / 60000));
    return m < 1 ? '<1' : String(m);
  }

  function fmtElapsed(ms) {
    const sec = Math.max(0, Math.floor(ms / 1000));
    if (sec < 60) return sec + ' 秒';
    return Math.floor(sec / 60) + ' 分 ' + (sec % 60) + ' 秒';
  }

  // 火箭队黑红主题进度卡
  function ensureView() {
    if (view && view.host.isConnected) return view;
    const host = root.document.createElement('div');
    host.id = 'pc-offline-auto-overlay';
    host.style.cssText = 'position:fixed;z-index:2147483647;top:50%;right:18px;transform:translateY(-50%);width:min(360px,calc(100vw - 36px))';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' +
      ':host{all:initial}' +
      'article{width:100%;box-sizing:border-box;border:1px solid #612029;border-radius:14px;background:#111115;box-shadow:0 12px 40px rgba(0,0,0,.55),0 2px 6px rgba(164,26,38,.16);color:#f2edef;font:500 14px/1.6 "Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC","PingFang SC",system-ui,sans-serif;padding:0;display:flex;flex-direction:column;gap:0;overflow:hidden}' +
      'header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;border-bottom:1px solid #612029;background:#1c1316}' +
      'strong{color:#f2edef;font-size:15px;font-weight:700}' +
      'header span{color:#ff8990;font-size:13px;font-weight:600}' +
      'section{padding:12px 14px;display:flex;flex-direction:column;gap:7px}' +
      '.error{color:#ff6b6b;margin:0;font-size:13px}' +
      '.info{color:#ffda91;margin:0;font-size:13px}' +
      '.status{color:#cfc6ca;margin:0;font-size:13.5px;white-space:pre-line}' +
      'time{display:block;font:bold 28px/1.25 "Microsoft YaHei UI",system-ui;font-variant-numeric:tabular-nums;color:#f2edef;letter-spacing:.5px}' +
      'progress{display:block;width:100%;height:6px;border-radius:3px;overflow:hidden;accent-color:#b82c39}' +
      'dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0}' +
      'dt{color:#cfc6ca;font-size:12.5px;white-space:nowrap}' +
      'dd{color:#f2edef;font-size:13px;font-weight:600;margin:0;text-align:right}' +
      '.stop-btn{display:block;width:100%;margin-top:4px;padding:9px 0;border:1px solid #d05563;border-radius:9px;background:#8c1728;color:#fff;font:inherit;font-weight:700;font-size:13.5px;cursor:pointer;text-align:center}' +
      '.stop-btn:hover{background:#a31d2f;border-color:#f04b55}' +
      '[hidden]{display:none!important}' +
      '</style>' +
      '<article><header><strong>离线神兽全自动</strong><span id="sub"></span></header>' +
      '<section><p class="error" id="error" hidden></p><p class="info" id="info" hidden></p><time id="time" hidden></time><progress id="bar" max="1" value="0" hidden></progress>' +
      '<p class="status" id="status">等待中…</p>' +
      '<dl id="detail" hidden></dl>' +
      '<button class="stop-btn" id="stop" hidden>停止全自动</button></section></article>';
    root.document.documentElement.appendChild(host);
    const q = sel => shadow.querySelector(sel);
    view = {
      host,
      setSub: t => { q('#sub').textContent = t; },
      setInfo: t => { const e = q('#info'); e.hidden = !t; e.textContent = t || ''; },
      setError: t => { const e = q('#error'); e.hidden = !t; e.textContent = t || ''; },
      setStatus: t => { q('#status').textContent = t; },
      setDetail: pairs => {
        const dl = q('#detail');
        if (!pairs || !pairs.length) { dl.hidden = true; return; }
        dl.hidden = false;
        dl.innerHTML = pairs.map(([dt, dd]) => '<dt>' + dt + '</dt><dd>' + dd + '</dd>').join('');
      },
      // 模拟进度：time 显示百分比，bar 显示进度
      simProgress: (pct, text) => {
        q('#time').hidden = false; q('#bar').hidden = false;
        q('#time').textContent = Math.round(pct * 100) + '%';
        q('#bar').max = 1;
        q('#bar').value = Math.max(0, Math.min(1, pct));
        if (text) q('#status').textContent = text;
      },
      countdown: (left, total, text) => {
        q('#time').hidden = false; q('#bar').hidden = false;
        q('#time').textContent = fmtClock(left);
        q('#bar').max = Math.max(1, total);
        q('#bar').value = Math.max(0, total - left);
        q('#status').textContent = text;
      },
      showStop: (visible, handler) => {
        const btn = q('#stop');
        btn.hidden = !visible;
        btn.onclick = handler || null;
      },
      close: () => { try { host.remove(); } catch {} view = null; }
    };
    return view;
  }

  async function loadCfg() {
    try {
      const v = storage?.get ? (await storage.get(CFG_KEY))[CFG_KEY] : null;
      cfg = v && typeof v === 'object' && !Array.isArray(v) ? { ...DEFAULTS, ...v } : { ...DEFAULTS };
    } catch { cfg = { ...DEFAULTS }; }
  }
  async function loadJob() {
    try { job = storage?.get ? (await storage.get(JOB_KEY))[JOB_KEY] || null : null; } catch { job = null; }
  }
  async function saveJob() { try { if (storage?.set) await storage.set({ [JOB_KEY]: job || null }); } catch {} }
  async function clearJob() { job = null; await saveJob(); }

  function capturableTarget(save) {
    const t = save && root.PCG_OFFLINE_TARGET ? root.PCG_OFFLINE_TARGET.describe(save) : null;
    if (!t) return null;
    if (root.PCG_OFFLINE_TARGET.challenge?.(t)) return null;
    return t;
  }

  function continueButton() {
    const text = /继续|繼續|Continuer|Continue/i;
    const pools = [
      [...root.document.querySelectorAll('button.ti-go')],
      [...root.document.querySelectorAll('.ti-go')],
      [...root.document.querySelectorAll('button')]
    ];
    for (const list of pools) {
      const hit = list.find(b => b && !b.disabled && b.getClientRects().length && text.test((b.textContent || '').trim()));
      if (hit) return hit;
    }
    return null;
  }

  function runSample(bundle, save, anchor, duration, raw, onProgress, shouldAbort) {
    return new Promise((resolve, reject) => {
      const host = root.document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden';
      root.document.documentElement.appendChild(host);
      const token = 'auto:' + (root.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
      const frame = root.document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = root.chrome?.runtime?.getURL?.('sandbox/offline.html') || 'sandbox/offline.html';
      let done = false;
      const finish = (fn, val) => { if (!done) { done = true; cleanup(); fn(val); } };
      const abortTimer = root.setInterval(() => {
        if (shouldAbort && shouldAbort()) finish(reject, new Error('已停止全自动'));
      }, 400);
      const timer = root.setTimeout(() => finish(reject, new Error('离线模拟超时')), 120000);
      const receive = event => {
        if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.token !== token) return;
        if (event.data.type === 'pcg-sim-error') finish(reject, new Error(String(event.data.message).slice(0, 200)));
        else if (event.data.type === 'pcg-sim-progress' && onProgress) { try { onProgress(Number(event.data.progress) || 0); } catch {} }
        else if (event.data.type === 'pcg-sim-result') finish(resolve, event.data.result);
      };
      const cleanup = () => { root.clearTimeout(timer); root.clearInterval(abortTimer); root.removeEventListener('message', receive); frame.remove(); host.remove(); };
      root.addEventListener('message', receive);
      frame.addEventListener('load', () => {
        frame.contentWindow.postMessage({ type: 'pcg-sim-start', token, bundle, save, anchor, duration, dayRaw: raw, fast: true }, '*');
      });
      host.appendChild(frame);
    });
  }

  // 模拟时优先使用 job 中缓存的 dayfile（离开游戏前的快照），避免重载后 dayfile 日期不匹配
  async function simulate(save, cachedDayRaw, onStage, onProgress, shouldAbort) {
    const anchor = Number(save?.lastTick);
    const raw = cachedDayRaw || dayRaw();
    const stage = (name) => { try { console.log('[offline-auto] 阶段：' + name); } catch {} if (onStage) onStage(name); };
    stage('检查每日规则');
    const ctx = root.PCG_OFFLINE_STATE.context(raw, anchor, Date.now());
    if (!ctx.ready) throw new Error(ctx.reason);
    stage('下载公开规则');
    const bundle = await root.PCG_OFFLINE_ENGINE.prepare(root.location.origin, root.fetch.bind(root));
    stage('自检离线引擎');
    await root.PCG_OFFLINE_ENGINE.probe(bundle, { host: root.document.body });
    stage('运行离线模拟');
    const sample = await runSample(bundle, root.PCG_OFFLINE_STATE.sanitize(save), anchor, ctx.duration, raw, onProgress, shouldAbort);
    return { sample, anchor };
  }

  function targetEvent(sample, target) {
    return (sample.events || []).find(e => e.legend && e.id === target.id && (target.shiny !== true || e.shiny === true)) || null;
  }

  function targetName(target) {
    if (!target) return '';
    return target.name || root.PC_DATA?.[target.id]?.n || ('#' + target.id);
  }

  async function leave(save, target, keepRoll) {
    if (acting) return;
    acting = true;
    setHold(true);
    try {
      const roll = keepRoll && job ? job.roll : 0;
      const cachedDay = dayRaw();
      job = { owner: ownerOf(save), target, id: target.id, at: Date.now(), tick: Number(save?.lastTick), roll, limit: cfg.limit, cutMs: cfg.cutMs, phase: 'away', dayRaw: cachedDay };
      await saveJob();
      const v = ensureView();
      v.setSub('');
      v.setStatus('已自动离开游戏，准备离线模拟…');
      v.setError(null);
      v.setDetail([
        ['追踪目标', targetName(target)],
        ['重抽进度', '0/' + job.limit],
        ['重抽阈值', fmtMin(job.cutMs) + ' 分钟'],
      ]);
      v.showStop(true, async () => { stopRequested = true; stopCountdown(); await clearJob(); setHold(false); v.close(); });
      root.location.reload();
    } finally { acting = false; }
  }

  function stopCountdown() { if (countdownTimer) { root.clearInterval(countdownTimer); countdownTimer = null; } }

  function resetFails() { consecutiveFails = 0; lastFailReason = ''; }

  async function away(save, btn) {
    if (acting) return;
    if (!save) return;
    acting = true;
    setHold(true);
    stopRequested = false;
    const v = ensureView();
    const existingRoll = job ? job.roll : 0;
    const existingLimit = job ? job.limit : cfg.limit;
    const existingCutMs = job ? job.cutMs : cfg.cutMs;
    const existingOwner = job ? job.owner : ownerOf(save);
    const existingTarget = job ? job.target : capturableTarget(save);
    const existingId = job ? job.id : existingTarget?.id;
    const existingDayRaw = job ? job.dayRaw : dayRaw();
    if (!job) {
      job = { owner: existingOwner, target: existingTarget, id: existingId, at: Date.now(), tick: Number(save?.lastTick), roll: existingRoll, limit: existingLimit, cutMs: existingCutMs, phase: 'away', dayRaw: existingDayRaw };
      await saveJob();
      try { console.log('[offline-auto] job 丢失，已从当前存档恢复'); } catch {}
    }
    v.setSub(job.roll > 0 ? ('重抽 ' + job.roll + '/' + job.limit) : '');
    v.setError(null);
    v.showStop(true, async () => { stopRequested = true; stopCountdown(); await clearJob(); setHold(false); v.close(); });
    const simStart = Date.now();
    try {
      if (ownerOf(save) !== job.owner) throw new Error('存档账号与任务不匹配');
      v.setStatus('正在用离线副本模拟，请保留此标签页…');
      v.setDetail([
        ['追踪目标', targetName(job.target)],
        ['重抽进度', job.roll + '/' + job.limit],
        ['重抽阈值', fmtMin(job.cutMs) + ' 分钟'],
      ]);
      const { sample, anchor } = await simulate(save, job.dayRaw,
        name => { if (view) { view.simProgress(0, '正在' + name + '…'); view.setStatus('正在' + name + '，请保留此标签页…'); } },
        pct => { if (view) view.simProgress(pct); },
        () => stopRequested);
      if (stopRequested) { v.setStatus('已停止全自动'); await clearJob(); setHold(false); v.close(); return; }
      lastPredMs = Date.now() - simStart;
      const ev = targetEvent(sample, job.target);
      if (!ev) throw new Error('模拟未记录到目标捕获，请手动继续游戏');
      const tooSlow = ev.to > job.cutMs && job.roll < job.limit;
      if (tooSlow) {
        job.roll += 1; job.phase = 'retry';
        await saveJob();
        v.setInfo('预测约 ' + fmtMin(ev.to) + ' 分钟，超过阈值，自动重抽');
        v.setStatus('即将重抽（' + job.roll + '/' + job.limit + '）…');
        v.setDetail([
          ['追踪目标', targetName(job.target)],
          ['重抽进度', job.roll + '/' + job.limit],
          ['重抽阈值', fmtMin(job.cutMs) + ' 分钟'],
          ['本次预测', fmtMin(ev.to) + ' 分钟（超阈值）'],
          ['模拟耗时', fmtElapsed(lastPredMs)],
        ]);
        resetFails();
        btn.click();
        return;
      }
      const due = anchor + ev.to + MARGIN;
      job.phase = 'return';
      await saveJob();
      v.setInfo('预计捕获约 ' + fmtMin(ev.to) + ' 分钟后');
      v.setDetail([
        ['追踪目标', targetName(job.target)],
        ['重抽进度', job.roll + '/' + job.limit],
        ['本次预测', fmtMin(ev.to) + ' 分钟'],
        ['结算时间', new Date(due).toLocaleTimeString()],
        ['模拟耗时', fmtElapsed(lastPredMs)],
      ]);
      v.showStop(false);
      resetFails();
      const total = Math.max(1000, due - Date.now());
      stopCountdown();
      const click = async () => {
        stopCountdown();
        try {
          const fresh = readSave();
          const go = continueButton();
          if (go && fresh && ownerOf(fresh) === job?.owner) go.click();
        } finally {
          await clearJob(); setHold(false); v.close();
        }
      };
      countdownTimer = root.setInterval(() => {
        const left = due - Date.now();
        if (left <= 0) { click(); return; }
        v.countdown(left, total, '到点自动点击「继续」结算');
      }, 500);
    } catch (e) {
      if (stopRequested) {
        v.setStatus('已停止全自动');
        v.setError(null);
        await clearJob(); setHold(false); v.close();
        return;
      }
      consecutiveFails++;
      lastFailReason = e && e.message ? e.message : String(e);
      try { console.error('[offline-auto] 模拟失败：' + lastFailReason); } catch {}
      const failInfo = '（' + consecutiveFails + '/' + MAX_CONSECUTIVE_FAILS + '）';
      v.setError('模拟失败' + failInfo + '：' + lastFailReason);
      v.setStatus(consecutiveFails >= MAX_CONSECUTIVE_FAILS ? '连续失败过多，已停止重试' : '即将重试…');
      v.showStop(false);
      if (consecutiveFails >= MAX_CONSECUTIVE_FAILS) {
        failedAt = Date.now() + FAIL_COOLDOWN;
        await clearJob();
        setHold(false);
      }
      // 未达上限则保留 job，等下一 tick 重新尝试 away()
    } finally { acting = false; }
  }

  async function tick() {
    await loadCfg();
    await loadJob();
    const save = readSave();
    try { console.log('[offline-auto] on=', cfg.on, 'job=', !!job, 'btn=', !!continueButton(), 'target=', !!capturableTarget(save), 'fails=', consecutiveFails); } catch {}
    if (!cfg.on) { if (hold) setHold(false); if (job) await clearJob(); if (view) view.close(); resetFails(); return; }
    const v = ensureView();
    v.showStop(job && job.phase !== 'return', async () => { stopRequested = true; stopCountdown(); await clearJob(); setHold(false); v.close(); });

    const btn = continueButton();
    const target = capturableTarget(save);

    if (btn) {
      if (job && job.phase !== 'return') await away(save, btn);
      else if (job) v.setStatus('到点自动继续中…');
      else if (target) await away(save, btn);
      else v.setStatus('全自动已开启，但未检测到可捕获神兽');
      return;
    }

    if (Date.now() < failedAt) {
      v.setStatus('全自动已停止，请手动处理或刷新后重试');
      v.setError(lastFailReason);
      v.showStop(false);
      return;
    }

    if (job && !btn) v.setStatus('正在等待游戏加载与「继续」按钮…');
    if (job && job.phase === 'retry' && target) { await leave(save, target, true); return; }
    if (!job && target) { await leave(save, target, false); return; }
    if (!job && !target) {
      v.setStatus('全自动已开启，进入神兽捕获战后自动开始');
      v.setError(null);
      v.setDetail([
        ['重抽阈值', fmtMin(cfg.cutMs) + ' 分钟'],
        ['重抽上限', cfg.limit + ' 次'],
      ]);
      v.showStop(true, async () => {
        cfg.on = false;
        try { if (storage?.set) await storage.set({ [CFG_KEY]: cfg }); } catch {}
        setHold(false);
        v.close();
      });
    }
    if (hold && !job) setHold(false);
  }

  root.PCG_OFFLINE_AUTO_API = { tick, get cfg() { return cfg; }, async setOn(value) { cfg.on = !!value; try { if (storage?.set) await storage.set({ [CFG_KEY]: cfg }); } catch {} } };
  root.setInterval(tick, 1500);
})(typeof window !== 'undefined' ? window : globalThis);
