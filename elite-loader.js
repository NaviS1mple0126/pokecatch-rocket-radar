// 火箭队·配队引擎客户端：在游戏页注入隐藏 iframe，把配队请求转发给扩展页面
// elite-engine.html 中运行的 WASM 引擎（在自己的源内创建 Worker）。
// 对外暴露 window.PCG_WASM_ENGINE，接口与旧版保持一致。
(function (root) {
  'use strict';
  if (root.__PCG_WASM_ENGINE__) return;
  root.__PCG_WASM_ENGINE__ = true;

  let frame = null;
  let ready = false;
  let readyWaiters = [];
  const pending = new Map();
  let nextId = 1;

  function ensureFrame() {
    if (frame && frame.isConnected) return frame;
    const url = root.chrome.runtime.getURL('elite-engine.html');
    frame = document.createElement('iframe');
    frame.src = url;
    frame.title = '火箭队配队引擎';
    frame.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;visibility:hidden;';
    (document.documentElement || document.body).appendChild(frame);
    return frame;
  }

  root.addEventListener('message', (ev) => {
    if (!frame || ev.source !== frame.contentWindow) return;
    const msg = ev.data;
    if (!msg || msg.__pcg_engine !== true) return;
    if (msg.type === 'ready') {
      ready = true;
      const ws = readyWaiters; readyWaiters = [];
      ws.forEach(fn => fn());
      return;
    }
    const entry = pending.get(msg.id);
    if (!entry) return;
    if (msg.type === 'progress') {
      if (typeof entry.onProgress === 'function') {
        try { entry.onProgress(msg.progress); } catch { /* 忽略回调异常 */ }
      }
    } else if (msg.type === 'result') {
      pending.delete(msg.id);
      entry.resolve(msg.result);
    } else if (msg.type === 'error') {
      pending.delete(msg.id);
      entry.reject(new Error(msg.error));
    }
  });

  function waitReady() {
    if (ready) return Promise.resolve();
    return new Promise(res => readyWaiters.push(res));
  }

  async function call(op, options, onProgress) {
    const f = ensureFrame();
    await waitReady();
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject, onProgress });
      try {
        f.contentWindow.postMessage({ __pcg_engine: true, id, type: 'call', op, options }, '*');
      } catch (err) {
        pending.delete(id);
        reject(err);
      }
    });
  }

  root.PCG_WASM_ENGINE = { call, get ready() { return ready; } };
})(typeof window !== 'undefined' ? window : globalThis);
