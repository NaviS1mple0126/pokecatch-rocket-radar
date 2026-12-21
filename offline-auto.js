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

  const storage = root.chrome?.storage?.local;

  let cfg = { ...DEFAULTS };
  let job = null;
  let acting = false;
  let hold = false;
  let failedAt = 0;
  let view = null;
  let countdownTimer = null;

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

  function ensureView() {
    if (view && view.host.isConnected) return view;
    const host = root.document.createElement('div');
    host.id = 'pc-offline-auto-overlay';
    host.style.cssText = 'position:fixed;z-index:2147483647;top:12px;right:12px;max-width:min(360px,calc(100vw - 24px))';
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' +
      ':host{all:initial}' +
      'article{width:100%;box-sizing:border-box;background:#101727;border:1px solid #394660;border-radius:14px;box-shadow:0 12px 44px #05091666;color:#eff3ff;font:13px/1.6 system-ui,"Microsoft YaHei",sans-serif;padding:12px 14px;display:flex;flex-direction:column;gap:7px}' +
      'header{display:flex;justify-content:space-between;align-items:baseline;gap:8px}' +
      'strong{color:#86e8db;font-size:14px}' +
      'header span{color:#b9c8df;font-size:12px}' +
      '.info{color:#ffda91;margin:0;font-size:12.5px}' +
      '.status{color:#b9c8df;margin:0;font-size:12px;white-space:pre-line}' +
      'time{display:block;font:bold 30px/1.2 system-ui;font-variant-numeric:tabular-nums;color:#fff}' +
      'progress{display:block;width:100%;height:5px;accent-color:#86e8db}' +
      '[hidden]{display:none!important}' +
      '</style>' +
      '<article><header><strong>离线神兽全自动</strong><span id="sub"></span></header>' +
      '<p class="info" id="info" hidden></p><time id="time" hidden></time><progress id="bar" max="1" value="0" hidden></progress>' +
      '<p class="status" id="status">等待中…</p></article>';
    root.document.documentElement.appendChild(host);
    const q = sel => shadow.querySelector(sel);
    view = {
      host,
      setSub: t => { q('#sub').textContent = t; },
      setInfo: t => { const e = q('#info'); e.hidden = !t; e.textContent = t || ''; },
      setStatus: t => { q('#status').textContent = t; },
      countdown: (left, total, text) => {
        q('#time').hidden = false; q('#bar').hidden = false;
        q('#time').textContent = fmtClock(left);
        q('#bar').max = Math.max(1, total);
        q('#bar').value = Math.max(0, total - left);
        q('#status').textContent = text;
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

  function runSample(bundle, save, anchor, duration, raw) {
    return new Promise((resolve, reject) => {
      const host = root.document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:0;width:0;height:0;overflow:hidden';
      root.document.documentElement.appendChild(host);
      const token = 'auto:' + (root.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
      const frame = root.document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = root.chrome?.runtime?.getURL?.('sandbox/offline.html') || 'sandbox/offline.html';
      let done = false;
      const timer = root.setTimeout(() => { if (!done) { done = true; cleanup(); reject(new Error('离线模拟超时')); } }, 120000);
      const receive = event => {
        if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.token !== token) return;
        if (event.data.type === 'pcg-sim-error') { done = true; cleanup(); reject(new Error(String(event.data.message).slice(0, 200))); }
        else if (event.data.type === 'pcg-sim-result') { done = true; cleanup(); resolve(event.data.result); }
      };
      const cleanup = () => { root.clearTimeout(timer); root.removeEventListener('message', receive); frame.remove(); host.remove(); };
      root.addEventListener('message', receive);
      frame.addEventListener('load', () => {
        frame.contentWindow.postMessage({ type: 'pcg-sim-start', token, bundle, save, anchor, duration, dayRaw: raw, fast: true }, '*');
      });
      host.appendChild(frame);
    });
  }

  async function simulate(save) {
    const anchor = Number(save?.lastTick);
    const ctx = root.PCG_OFFLINE_STATE.context(dayRaw(), anchor, Date.now());
    if (!ctx.ready) throw new Error(ctx.reason);
    const bundle = await root.PCG_OFFLINE_ENGINE.prepare(root.location.origin, root.fetch.bind(root));
    await root.PCG_OFFLINE_ENGINE.probe(bundle, { host: root.document.body });
    const sample = await runSample(bundle, root.PCG_OFFLINE_STATE.sanitize(save), anchor, ctx.duration, dayRaw());
    return { sample, anchor };
  }

  function targetEvent(sample, target) {
    return (sample.events || []).find(e => e.legend && e.id === target.id && (target.shiny !== true || e.shiny === true)) || null;
  }

  async function leave(save, target, keepRoll) {
    if (acting) return;
    acting = true;
    setHold(true);
    try {
      const roll = keepRoll && job ? job.roll : 0;
      job = { owner: ownerOf(save), target, id: target.id, at: Date.now(), tick: Number(save?.lastTick), roll, limit: cfg.limit, cutMs: cfg.cutMs, phase: 'away' };
      await saveJob();
      ensureView().setStatus('已自动离开游戏，准备离线模拟…');
      root.location.reload();
    } finally { acting = false; }
  }

  function stopCountdown() { if (countdownTimer) { root.clearInterval(countdownTimer); countdownTimer = null; } }

  async function away(save, btn) {
    if (acting) return;
    if (!job || !save || ownerOf(save) !== job.owner) return;
    acting = true;
    setHold(true);
    const v = ensureView();
    v.setSub(job.roll > 0 ? ('重抽 ' + job.roll + '/' + job.limit) : '');
    try {
      v.setStatus('正在用离线副本模拟，请保留此标签页…');
      const { sample, anchor } = await simulate(save);
      const ev = targetEvent(sample, job.target);
      if (!ev) throw new Error('模拟未记录到目标捕获，请手动继续游戏');
      const tooSlow = ev.to > job.cutMs && job.roll < job.limit;
      if (tooSlow) {
        job.roll += 1; job.phase = 'retry';
        await saveJob();
        v.setInfo('预测约 ' + Math.round(ev.to / 60000) + ' 分钟，超过阈值，自动重抽');
        v.setStatus('即将重抽（' + job.roll + '/' + job.limit + '）…');
        btn.click();
        return;
      }
      const due = anchor + ev.to + MARGIN;
      job.phase = 'return';
      await saveJob();
      v.setInfo('预计捕获约 ' + Math.round(ev.to / 60000) + ' 分钟后');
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
      v.setStatus('全自动停止：' + (e && e.message ? e.message : e));
      failedAt = Date.now() + FAIL_COOLDOWN;
      await clearJob();
      setHold(false);
    } finally { acting = false; }
  }

  async function tick() {
    await loadCfg();
    await loadJob();
    const save = readSave();
    try { console.log('[offline-auto] on=', cfg.on, 'job=', !!job, 'btn=', !!continueButton(), 'target=', !!capturableTarget(save)); } catch {}
    if (!cfg.on) { if (hold) setHold(false); if (job) await clearJob(); return; }
    ensureView();

    const btn = continueButton();
    const target = capturableTarget(save);

    if (btn) {
      if (job && job.phase !== 'return') await away(save, btn);
      else if (job) ensureView().setStatus('到点自动继续中…');
      else ensureView().setStatus('全自动已开启，正在等待检测到神兽捕获战…');
      return;
    }

    if (Date.now() < failedAt) { ensureView().setStatus('全自动已停止，请手动处理或刷新后重试'); return; }

    if (job && !btn) ensureView().setStatus('正在等待游戏加载与「继续」按钮…');
    if (job && job.phase === 'retry' && target) { await leave(save, target, true); return; }
    if (!job && target) { await leave(save, target, false); return; }
    if (hold && !job) setHold(false);
  }

  root.PCG_OFFLINE_AUTO_API = { tick, get cfg() { return cfg; }, async setOn(value) { cfg.on = !!value; try { if (storage?.set) await storage.set({ [CFG_KEY]: cfg }); } catch {} } };
  root.setInterval(tick, 1500);
})(typeof window !== 'undefined' ? window : globalThis);
