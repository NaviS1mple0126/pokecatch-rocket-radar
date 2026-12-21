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

  const storage = root.chrome?.storage?.local;
  const session = root.chrome?.storage?.session;

  let cfg = { ...DEFAULTS };
  let job = null;
  let acting = false;
  let hold = false;

  const readSave = () => { try { return JSON.parse(root.localStorage.getItem(SAVE_KEY)); } catch { return null; } };
  const dayRaw = () => { try { return root.localStorage.getItem(DAY_KEY) || ''; } catch { return ''; } };
  const ownerOf = s => JSON.stringify([s?.trainer?.id, s?.trainer?.since]);

  function setHold(value) {
    if (hold === value) return;
    hold = value;
    try { root.dispatchEvent(new CustomEvent('pcg-offline-auto-hold', { detail: value })); } catch {}
  }
  function show(text) {
    try { const el = root.document.getElementById('pc-offline-message'); if (el) el.textContent = text; } catch {}
  }

  async function loadCfg() {
    try {
      const v = storage?.get ? (await storage.get(CFG_KEY))[CFG_KEY] : null;
      cfg = v && typeof v === 'object' && !Array.isArray(v) ? { ...DEFAULTS, ...v } : { ...DEFAULTS };
    } catch { cfg = { ...DEFAULTS }; }
  }
  async function loadJob() {
    try { job = session?.get ? (await session.get(JOB_KEY))[JOB_KEY] || null : null; } catch { job = null; }
  }
  async function saveJob() {
    try { if (session?.set) await session.set({ [JOB_KEY]: job || null }); } catch {}
  }
  async function clearJob() { job = null; await saveJob(); }

  function capturableTarget(save) {
    const t = save && root.PCG_OFFLINE_TARGET ? root.PCG_OFFLINE_TARGET.describe(save) : null;
    if (!t) return null;
    if (root.PCG_OFFLINE_TARGET.challenge?.(t)) return null;
    return t;
  }

  function continueButton() {
    const list = [...root.document.querySelectorAll('.title-fx .ti-menu .ti-go')];
    return list.find(b => b && !b.disabled && b.getClientRects().length &&
      /^(继续|繼續|Continuer|Continue)$/i.test((b.textContent || '').trim())) || null;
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
        frame.contentWindow.postMessage({ type: 'pcg-sim-start', token, bundle, save,
          anchor, duration, dayRaw: raw, fast: true }, '*');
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
    return (sample.events || []).find(e => e.legend && e.id === target.id &&
      (target.shiny !== true || e.shiny === true)) || null;
  }

  async function leave(save, target, keepRoll) {
    if (acting) return;
    acting = true;
    setHold(true);
    try {
      const roll = keepRoll && job ? job.roll : 0;
      job = { owner: ownerOf(save), target, id: target.id, at: Date.now(), tick: Number(save?.lastTick),
        roll, limit: cfg.limit, cutMs: cfg.cutMs, phase: 'away' };
      await saveJob();
      show('已自动离开游戏，准备离线模拟…');
      root.location.reload();
    } finally {
      acting = false;
    }
  }

  async function away(save, btn) {
    if (acting) return;
    if (!job || !save || ownerOf(save) !== job.owner) return;
    acting = true;
    setHold(true);
    try {
      const { sample, anchor } = await simulate(save);
      const ev = targetEvent(sample, job.target);
      if (!ev) throw new Error('模拟未记录到目标捕获，请手动继续游戏');
      const tooSlow = ev.to > job.cutMs && job.roll < job.limit;
      if (tooSlow) {
        job.roll += 1; job.phase = 'retry';
        await saveJob();
        show('预测超过 ' + Math.round(job.cutMs / 60000) + ' 分钟，自动重抽（' + job.roll + '/' + job.limit + '）…');
        btn.click();
        return;
      }
      const due = anchor + ev.to + MARGIN;
      job.phase = 'return';
      await saveJob();
      show('预计捕获约 ' + Math.round(ev.to / 60000) + ' 分钟后，到点自动继续…');
      const wait = Math.max(1000, due - Date.now());
      root.setTimeout(async () => {
        try {
          const fresh = readSave();
          const go = continueButton();
          if (go && fresh && ownerOf(fresh) === job?.owner) { go.click(); }
        } finally {
          await clearJob();
          setHold(false);
        }
      }, wait);
    } catch (e) {
      show('全自动停止：' + (e && e.message ? e.message : e));
      await clearJob();
      setHold(false);
    } finally {
      acting = false;
    }
  }

  async function tick() {
    await loadCfg();
    await loadJob();
    const save = readSave();
    if (!cfg.on) { if (hold) setHold(false); if (job) await clearJob(); return; }
    const btn = continueButton();
    const target = capturableTarget(save);
    if (job && btn && job.phase !== 'return') { await away(save, btn); return; }
    if (job && job.phase === 'retry' && target && save) { await leave(save, target, true); return; }
    if (!job && target && save) { await leave(save, target, false); return; }
    if (hold && !job) setHold(false);
  }

  root.PCG_OFFLINE_AUTO_API = { tick, get cfg() { return cfg; }, async setOn(value) { cfg.on = !!value; try { if (storage?.set) await storage.set({ [CFG_KEY]: cfg }); } catch {} } };
  root.setInterval(tick, 1500);
})(typeof window !== 'undefined' ? window : globalThis);
