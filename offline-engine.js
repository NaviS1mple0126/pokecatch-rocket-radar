// 自动发现公开构建并核对接口；只匿名下载静态资源，不访问账号或交易接口。
(function (root) {
  'use strict';
  async function prepare(origin, fetcher = root.fetch.bind(root), signal) {
    if (!root.PCG_OFFLINE_STATE.ORIGINS.includes(origin)) throw new Error('不支持的游戏来源');
    const get = async path => {
      const url = new URL(path, origin);
      if (url.origin !== origin || !/^\/(?:boot\.js|bundle\/(?:app|vendor-supabase)\.[a-f0-9]+\.js)$/.test(url.pathname)) throw new Error('拒绝非公开规则资源');
      const controller = root.AbortController ? new root.AbortController() : null;
      const abort = () => controller?.abort();
      if (signal?.aborted) throw new Error('已取消规则准备');
      signal?.addEventListener('abort', abort, { once: true });
      const timer = controller && root.setTimeout ? root.setTimeout(abort, 30000) : null;
      try {
        // 好女孩式稳定性：游戏页面已加载这些脚本，优先从浏览器缓存读，失败再回退网络下载
        let text = null;
        try {
          const cached = await fetcher(url.href, { credentials: 'omit', cache: 'only-if-cached', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller?.signal || signal });
          if (cached.ok) text = await cached.text();
        } catch { /* 缓存未命中，走网络下载 */ }
        if (text == null) {
          const response = await fetcher(url.href, { credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller?.signal || signal });
          if (!response.ok) throw new Error('公开规则下载失败：' + response.status);
          text = await response.text();
        }
        if (text.length > 12000000) throw new Error('规则资源大小异常');
        return text;
      } finally {
        if (timer !== null) root.clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      }
    };
    const boot = await get('/boot.js');
    const paths = [...new Set(boot.match(/https:\/\/[^"'\s]+\/bundle\/(?:app|vendor-supabase)\.[a-f0-9]+\.js/g) || [])];
    const apps = paths.filter(p => /\/app\.[a-f0-9]+\.js$/.test(p));
    if (paths.length !== 2 || apps.length !== 1) throw new Error('公开资源清单不兼容，已停止装载');
    const templates = [...boot.matchAll(/=\s*`((?:[^`\\]|\\.)*)`/g)].filter(m => /<div\s+id="app"/.test(m[1]));
    if (templates.length !== 1 || templates[0][1].includes('${')) throw new Error('游戏页面模板已变化，已停止装载');
    const html = templates[0][1].replace(/\\([`\\$])/g, '$1');
    const urls = paths.sort((a, b) => Number(a.includes('/app.')) - Number(b.includes('/app.')));
    const scripts = await Promise.all(urls.map(get));
    const compatibility = root.PCG_OFFLINE_COMPAT.inspect(scripts[scripts.length - 1]);
    return { version: apps[0].split('/').pop(), html, scripts, compatibility };
  }
  function probe(bundle, options = {}) {
    const doc = options.document || root.document, host = options.host || doc.body;
    const token = 'probe:' + root.crypto.randomUUID();
    return new Promise((resolve, reject) => {
      if (options.signal?.aborted) { reject(new Error('已取消自动核对')); return; }
      const frame = doc.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts');
      // 必须用扩展绝对地址；游戏页面里相对路径会解析到游戏域名导致 404
      frame.src = root.chrome?.runtime?.getURL?.('sandbox/offline.html') || 'sandbox/offline.html'; frame.title = '离线兼容自检';
      const clean = () => { root.clearTimeout(timeout); root.removeEventListener('message', receive); options.signal?.removeEventListener('abort', abort); frame.remove(); };
      const abort = () => { clean(); reject(new Error('已取消自动核对')); };
      const receive = event => {
        if (event.source !== frame.contentWindow || event.origin !== 'null' || event.data?.token !== token) return;
        if (event.data.type === 'pcg-sim-probe-ok') {
          if (event.data.version !== bundle.version) { clean(); reject(new Error('自检版本不匹配')); return; }
          clean(); resolve({ version: bundle.version, checked: true });
        } else if (event.data.type === 'pcg-sim-error') { clean(); reject(new Error('自动兼容核对未通过：' + String(event.data.message).slice(0, 180))); }
      };
      const timeout = root.setTimeout(() => { clean(); reject(new Error('自动兼容核对超时，已销毁副本')); }, 30000);
      root.addEventListener('message', receive);
      options.signal?.addEventListener('abort', abort, { once: true });
      frame.addEventListener('load', () => frame.contentWindow.postMessage({ type: 'pcg-sim-probe', token, bundle }, '*'));
      host.appendChild(frame);
    });
  }
  root.PCG_OFFLINE_ENGINE = { prepare, probe };
})(typeof window !== 'undefined' ? window : globalThis);
