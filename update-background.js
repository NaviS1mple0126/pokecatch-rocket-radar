// 后台只读取GitHub稳定版元数据，不下载或执行远程代码，不接触游戏数据。
importScripts('update-policy.js');
(function (root) {
  'use strict';
  const policy = root.PCG_UPDATE_POLICY, KEY = 'pcg.updates.v1', ALARM = 'pcg-release-check';
  const interval = 5 * 60000;
  let running = null;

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
          const release = policy.metadata(await response.text(), current);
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
  async function setup() {
    await chrome.alarms.create(ALARM, { periodInMinutes: 5, delayInMinutes: 5 });
    await check();
  }
  chrome.runtime.onInstalled.addListener(() => { setup().catch(() => {}); });
  chrome.runtime.onStartup.addListener(() => { setup().catch(() => {}); });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) check(false, true).catch(() => {}); });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.type === 'pcg-update-install') {
      check().then(state => {
        if (!state.available || !state.bundle || state.version !== message.version || state.message) return reply(false);
        const url = chrome.runtime.getURL('installer.html') + '#install=' + state.version;
        return chrome.tabs.create({ url }).then(() => reply(true));
      }).catch(() => reply(false));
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
