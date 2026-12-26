// 仅管理独立观察窗的显示；不读取快照，不关闭或刷新游戏标签。
(function () {
  'use strict';
  if (!chrome.tabs?.onRemoved || !chrome.windows) return;
  const prefix = 'pcg.offlineWindow.v1.';
  let tail = Promise.resolve();
  function queue(action) {
    const task = tail.then(action);
    tail = task.catch(() => {});
    return task;
  }
  function gameUrl(url) {
    return typeof url === 'string' && chrome.runtime.getManifest().content_scripts[0].matches
      .some(pattern => pattern.endsWith('/*') && url.startsWith(pattern.slice(0, -1)));
  }
  function singlePopup(win, tabId) {
    return win.type === 'popup' && win.tabs?.length === 1 && win.tabs[0].id === tabId;
  }
  async function register(sender) {
    if (sender.url !== chrome.runtime.getURL('offline.html') || !(sender.frameId > 0) ||
      !Number.isInteger(sender.tab?.id)) return false;
    const tab = await chrome.tabs.get(sender.tab.id);
    if (!Number.isInteger(tab.openerTabId) || tab.pendingUrl) return false;
    const source = await chrome.tabs.get(tab.openerTabId);
    if (!gameUrl(source.url) || source.pendingUrl || source.windowId === tab.windowId) return false;
    const win = await chrome.windows.get(tab.windowId, { populate: true });
    if (!singlePopup(win, tab.id)) return false;
    // ID 全部来自浏览器，不接受页面传入的任意窗口或标签 ID。
    await chrome.storage.session.set({ [prefix + tab.id]: {
      tabId: tab.id, sourceId: source.id, windowId: tab.windowId
    } });
    await chrome.storage.session.remove('pcg.predictionOpening.v1.' + source.id);
    return true;
  }
  async function removed(tabId) {
    const stored = await chrome.storage.session.get(null);
    for (const [key, entry] of Object.entries(stored)) {
      if (!key.startsWith(prefix) || !entry || ![entry.tabId, entry.sourceId].includes(tabId)) continue;
      // 先消费记录，即使恢复失败或重复收到事件，也不会持续抢焦点。
      await chrome.storage.session.remove(key);
      if (entry.tabId === tabId) continue;
      try {
        const tab = await chrome.tabs.get(entry.tabId);
        if (tab.windowId !== entry.windowId || tab.pendingUrl) continue;
        const win = await chrome.windows.get(entry.windowId, { populate: true });
        if (!singlePopup(win, entry.tabId)) continue;
        // 来源关闭后仍在预测；保留“窗口存活”标记直到预测窗关闭，但不再抢焦点。
        await chrome.storage.session.set({ [key]: { ...entry, sourceId: null } });
        await chrome.windows.update(win.id, win.state === 'minimized'
          ? { state: 'normal', focused: true } : { focused: true });
      } catch { /* 用户可能同时关闭或移动了预测窗。 */ }
    }
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (['pcg-offline-window-starting', 'pcg-title-continue-idle'].includes(message?.type)) {
      if (sender.frameId !== 0 || !gameUrl(sender.url) || !Number.isInteger(sender.tab?.id)) return;
      queue(async () => {
        const session = chrome.storage.session, key = 'pcg.predictionOpening.v1.' + sender.tab.id;
        if (message.type === 'pcg-offline-window-starting') {
          await session.set({ [key]: Date.now() + 30000 }); return true;
        }
        const data = await session.get(null);
        for (const [k,v] of Object.entries(data)) {
          if (k.startsWith('pcg.predictionOpening.v1.')) {
            if (Number(v)>Date.now()) return false;
            await session.remove(k);
          }
          if (!k.startsWith(prefix)) continue;
          try {
            const tab=await chrome.tabs.get(v.tabId);
            if(tab.windowId===v.windowId) return false; // 活跃预测窗
          } catch { /* 标签已关闭，清理遗留记录 */ }
          await session.remove(k);
        }
        // 已关闭来源标签的预测窗也算：直接询问扩展自身的文档，而不是扫描浏览历史。
        if (!chrome.runtime.getContexts) return true;
        const contexts = await chrome.runtime.getContexts({documentUrls:[chrome.runtime.getURL('offline.html')]});
        return Array.isArray(contexts) && contexts.length === 0;
      }).then(reply, () => reply(false));
      return true;
    }
    if (message?.type !== 'pcg-offline-window-register') return;
    queue(() => register(sender)).then(reply, () => reply(false));
    return true;
  });
  chrome.tabs.onRemoved.addListener(tabId => { queue(() => removed(tabId)); });
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.status === 'loading' || change.url) {
      queue(() => chrome.storage.session.remove(prefix + tabId));
    }
  });
})();
