// 后台只读取GitHub稳定版元数据，不下载或执行远程代码，不接触游戏数据。
importScripts('update-policy.js');
(function (root) {
  'use strict';
  const policy = root.PCG_UPDATE_POLICY, KEY = 'pcg.updates.v1', ALARM = 'pcg-release-check';
  let running = null;
  async function check(force = false) {
    if (running) return running;
    running = (async () => {
      const stored = (await chrome.storage.local.get(KEY))[KEY], now = Date.now();
      const current = chrome.runtime.getManifest().version;
      if (stored?.current === current && now - stored.checkedAt < (force ? 60000 : 6 * 3600000)) return stored;
      let result;
      try {
        const response = await fetch(policy.API, { credentials: 'omit', cache: 'no-store', redirect: 'error',
          headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
        if (response.status === 404) result = { status: 'unpublished', current, message: '尚未发布正式安装包' };
        else {
          if (!response.ok) throw new Error(response.status === 403 || response.status === 429 ? 'GitHub检查频率受限，请稍后再试' : '检查失败：HTTP ' + response.status);
          const text = await response.text();
          if (text.length > 1024 * 1024) throw new Error('发布信息大小异常');
          result = { ...policy.release(JSON.parse(text), current), status: 'ready' };
        }
      } catch (error) { result = { status: 'error', current, message: String(error.message).slice(0, 200) }; }
      result.checkedAt = now;
      await chrome.storage.local.set({ [KEY]: result }); return result;
    })().finally(() => { running = null; });
    return running;
  }
  async function setup() { await chrome.alarms.create(ALARM, { periodInMinutes: 360, delayInMinutes: 1 }); await check(); }
  chrome.runtime.onInstalled.addListener(() => { setup().catch(() => {}); });
  chrome.runtime.onStartup.addListener(() => { setup().catch(() => {}); });
  chrome.alarms.onAlarm.addListener(alarm => { if (alarm.name === ALARM) check().catch(() => {}); });
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.type === 'pcg-update-install') {
      chrome.tabs.create({ url: chrome.runtime.getURL('installer.html') }).then(() => reply(true), () => reply(false));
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
