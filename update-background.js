// 后台管理更新元数据、独立预测窗显示及本地日账本；不执行远程代码或改写游戏存档。
importScripts('update-policy.js', 'offline-window-background.js', 'today-road-ledger.js', 'today-road-background.js', 'today-harvest-ledger.js', 'today-harvest-background.js', 'raidlab-background.js', 'trade-session.js', 'candy-planner.js', 'candy-session.js', 'nature-session.js', 'road-shiny.js', 'nursery-targets.js', 'nursery-feed.js', 'nursery-resume.js', 'nursery-strategy-session.js', 'berry-actions.js', 'map-actions.js', 'title-continue.js', 'operation-coordinator.js', 'wishlist.js');
globalThis.PCG_WISHLIST?.bindBackground?.(chrome);
(function (root) {
  'use strict';
  const policy = root.PCG_UPDATE_POLICY, KEY = 'pcg.updates.v1', ALARM = 'pcg-release-check';
  const interval = 5 * 60000;
  let running = null;
  const checks = new Map();
  async function readMetadata(response, current) {
    const limit = 128 * 1024;
    const reader = response.body.getReader(), bytes = new Uint8Array(limit);
    let length = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (length + value.length > limit) throw new Error('发布信息大小异常');
        bytes.set(value, length);
        length += value.length;
      }
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    }
    return policy.metadata(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)), current);
  }
  // 安装时必须直接取得官方完整元数据，不依赖浏览器旧缓存、304 或镜像。
  async function verifyInstall(expected) {
    let older;
    const current = chrome.runtime.getManifest().version;
    for (const url of policy.SOURCES) {
      try {
        const response = await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error',
          headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(9000) });
        if (!response.ok || response.status !== 200) continue;
        const latest = { ...await readMetadata(response, current), status: 'ready', source: url, message: '' };
        if (expected && policy.compare(latest.version, expected) < 0) { older = latest; continue; }
        return latest;
      } catch { /* 仅尝试下一个官方源。 */ }
    }
    if (older) return { status: 'error', retryable: true, message: '正式更新源尚未同步到所选版本，请稍后重试。' };
    return { status: 'error', retryable: true, message: '无法实时核实正式发布信息，已停止更新。请稍后重试或前往正式发布页。' };
  }


  async function refresh(force, alarm) {
    const stored = (await chrome.storage.local.get(KEY))[KEY], now = Date.now();
    const current = chrome.runtime.getManifest().version;
    const prior = stored?.current === current ? stored : null;
    const cached = prior?.status === 'ready' ? prior : null;
    // 定时器可能提前几毫秒唤醒。仅在刚检查过时合并定时请求。
    if (prior && now - prior.checkedAt < (force || alarm ? 60000 : interval)) return prior;
    const backoff = { ...prior?.backoff };
    let result, missing = 0;
    for (const url of policy.SOURCES) {
      if (backoff[url] > now) continue;
      const headers = { Accept: 'application/json' };
      const sameSource = cached?.source === url;
      if (sameSource && cached.etag) headers['If-None-Match'] = cached.etag;
      try {
        const response = await fetch(url, { credentials: 'omit', cache: 'no-store', redirect: 'error',
          headers, signal: AbortSignal.timeout(9000) });
        if (response.status === 304 && sameSource && cached.etag) {
          result = { ...cached, message: '' };
        } else {
          if (response.status === 404) {
            missing++;
            backoff[url] = now + 30 * 60000;
            continue;
          }
          if (response.status === 403 || response.status === 429) {
            const wait = Number(response.headers?.get('retry-after')) * 1000;
            backoff[url] = now + Math.max(interval, wait || 0);
            continue;
          }
          if (!response.ok) throw new Error('版本文件读取失败');
          const release = await readMetadata(response, current);
          if (cached && policy.compare(release.version, cached.version) < 0) throw new Error('静态版本尚未同步');
          result = { ...release, status: 'ready', source: url, etag: response.headers?.get('etag') || '', message: '' };
        }
        delete backoff[url];
        result.verifiedAt = now;
        break;
      } catch {
        backoff[url] = now + 60000;
      }
    }
    if (!result) {
      const message = missing === policy.SOURCES.length ? '版本文件尚未发布'
        : '更新源暂时不可用或限流，将自动重试';
      result = { ...(cached || { status: missing === policy.SOURCES.length ? 'unpublished' : 'error', current }),
        message: message + (cached ? '。显示上次结果' : '') };
    }
    result.backoff = backoff;
    result.checkedAt = now;
    await chrome.storage.local.set({ [KEY]: result });
    return result;
  }
  function check(force = false, alarm = false) {
    if (!running) running = refresh(force, alarm).finally(() => { running = null; });
    return running;
  }
  function gameUrl(url) {
    return typeof url === 'string' && chrome.runtime.getManifest().content_scripts[0].matches
      .some(pattern => pattern.endsWith('/*') && url.startsWith(pattern.slice(0, -1)));
  }
  async function openInstaller(sender, version) {
    const state = await check();
    if (!state.available || !state.bundle || state.version !== version || state.message ||
      sender.frameId !== 0 || !Number.isInteger(sender.tab?.id) || !gameUrl(sender.url)) return false;
    const ticket = 'pcg.install.' + crypto.randomUUID();
    const job = { tabId: sender.tab.id, url: sender.url, version, at: Date.now() };
    try {
      const page = await chrome.tabs.create({ url: chrome.runtime.getURL('installer.html') + '#' + ticket,
        windowId: sender.tab.windowId, openerTabId: sender.tab.id });
      if (!Number.isInteger(page?.id)) return false;
      await chrome.storage.session.set({ [ticket]: { ...job, installerId: page.id } });
    } catch (error) {
      await chrome.storage.session.remove(ticket);
      throw error;
    }
    return true;
  }
  // 扩展重载会清空会话存储。新版只消费安装成功后写下的一次性记录。
  let finishingUpdate = null;
  function finishUpdate(details) {
    if (!finishingUpdate) finishingUpdate = consumeUpdate(details).finally(() => { finishingUpdate = null; });
    return finishingUpdate;
  }
  async function consumeUpdate(details) {
    const key = 'pcg.reload.v1', job = (await chrome.storage.local.get(key))[key];
    if (!job) return;
    await chrome.storage.local.remove(key);
    const age = Date.now() - job.at;
    if (details?.reason !== 'update' || job.version !== chrome.runtime.getManifest().version ||
      !(age >= 0 && age < 120000) || !Number.isInteger(job.tabId) || !gameUrl(job.url)) return;
    let tab;
    for (let attempt = 0; attempt < 6; attempt++) {
      tab = await chrome.tabs.get(job.tabId);
      if (tab.url !== job.url || (tab.pendingUrl && tab.pendingUrl !== job.url) || tab.discarded ||
        Date.now() - job.at >= 120000) return;
      if (tab.status !== 'loading' && !tab.pendingUrl) break;
      if (attempt === 5) return;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    // 不跨标签猜测或重试 reload；任务已消费，任何异常均留给人工刷新。
    await chrome.tabs.reload(job.tabId);
    const page = await chrome.tabs.get(job.installerId);
    if (page.url === chrome.runtime.getURL('installer.html') && !page.pendingUrl) {
      if (page.active && page.windowId === tab.windowId) await chrome.tabs.update(tab.id, { active: true });
      await chrome.tabs.remove(page.id);
    }
  }
  async function setup() {
    await chrome.alarms.create(ALARM, { periodInMinutes: 5, delayInMinutes: 5 });
    await check();
  }
  chrome.runtime.onInstalled.addListener(details => {
    finishUpdate(details).catch(() => {});
    setup().catch(() => {});
  });
  chrome.runtime.onStartup.addListener(() => { setup().catch(() => {}); });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) check(false, true).catch(() => {}); });
  chrome.tabs?.onRemoved?.addListener(tabId => {
    chrome.storage.session.remove('pcg.install.page.' + tabId).catch(() => {});
  });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.type === 'pcg-update-install') {
      openInstaller(sender, message.version).then(reply, () => reply(false));
      return true;
    }
    if (message?.type === 'pcg-update-verify') {
      const base = chrome.runtime.getURL('installer.html');
      const installer = url => url === base || (typeof url === 'string' && url.startsWith(base + '#') &&
        /^pcg\.install\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(url.slice(base.length + 1)));
      if (!installer(sender.url)) return;
      // 某些浏览器不提供扩展页的 frameId/tab；此请求只读取硬编码的官方元数据。
      if ((sender.frameId !== undefined && sender.frameId !== 0) ||
        (sender.frameId === undefined && sender.tab?.url && !installer(sender.tab.url))) {
        reply({ status: 'error', message: '请从独立更新页重新核实版本。' }); return;
      }
      const expected = message.version || '';
      if (expected) { try { policy.parts(expected); } catch { return; } }
      if (!checks.has(expected)) checks.set(expected, verifyInstall(expected).finally(() => checks.delete(expected)));
      checks.get(expected).then(reply, () => reply({ status: 'error', message: '正式发布信息核实失败' }));
      return true;
    }
    if (message?.type === 'pcg-update-notes') {
      fetch(chrome.runtime.getURL('RELEASE_NOTES.md')).then(r => r.ok ? r.text() : '').then(reply, () => reply(''));
      return true;
    }
    if (!['pcg-update-check', 'pcg-update-state'].includes(message?.type)) return;
    check(message.type === 'pcg-update-check')
      .then(reply, error => reply({ status: 'error', message: String(error.message) }));
    return true;
  });
})(globalThis);
