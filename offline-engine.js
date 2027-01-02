// 自动发现公开构建并核对接口；只匿名下载静态资源，不访问账号或交易接口。
(function (root) {
  'use strict';
  async function prepare(origin, fetcher = root.fetch.bind(root), signal, build) {
    if (!root.PCG_OFFLINE_STATE.ORIGINS.includes(origin)) throw new Error('不支持的游戏来源');
    const pathOf = (url, pattern) => {
      const u = new URL(url);
      if (u.href !== origin + u.pathname || !pattern.test(u.pathname)) throw new Error('实际游戏构建地址无法核实');
      return u.pathname;
    };
    if (!build?.app || !build?.vendor) throw new Error('实际游戏构建待核实，请保留游戏页重新准备');
    const appPath = pathOf(build.app, /^\/bundle\/app\.[a-f0-9]{10}\.js$/);
    const vendorPath = pathOf(build.vendor, /^\/bundle\/vendor-supabase\.[a-f0-9]{10}\.js$/);
    const get = async (path, digestPrefix, validate) => {
      const url = new URL(path, origin);
      if (url.origin !== origin || !/^\/(?:boot\.js|bundle\/(?:app|vendor-supabase)\.[a-f0-9]+\.js)$/.test(url.pathname)) throw new Error('拒绝非公开规则资源');
      const controller = root.AbortController ? new root.AbortController() : null;
      const abort = () => controller?.abort();
      if (signal?.aborted) throw new Error('已取消规则准备');
      signal?.addEventListener('abort', abort, { once: true });
      const timer = controller && root.setTimeout ? root.setTimeout(abort, 30000) : null;
      const readResponse = async response => {
        if (!digestPrefix) {
          const text=await response.text();
          if(text.length>12000000)throw Error('规则资源大小异常');
          validate?.(text);
          return text;
        }
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength > 12000000) throw new Error('规则资源大小异常');
        const sha = Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
        if (!sha.startsWith(digestPrefix)) throw new Error('实际游戏脚本 SHA-256 与地址不一致');
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      };
      try {
        // 游戏页面已加载这些脚本，优先从浏览器缓存读，失败再回退网络下载
        let text = null;
        try {
          const cached = await fetcher(url.href, { credentials: 'omit', mode: 'same-origin', cache: 'only-if-cached', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller?.signal || signal });
          if (cached.ok) text = await readResponse(cached);
        } catch { /* 缓存未命中，走网络下载 */ }
        if (text == null) {
          if(signal?.aborted||controller?.signal.aborted)throw Error('已取消规则准备');
          const response = await fetcher(url.href, { credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: controller?.signal || signal });
          if (!response.ok) throw new Error('公开规则下载失败：' + response.status);
          text = await readResponse(response);
        }
        if (text.length > 12000000) throw new Error('规则资源大小异常');
        return text;
      } finally {
        if (timer !== null) root.clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
      }
    };
    let paths,apps;
    // boot 是可变 URL。旧缓存与当前页面不一致时重取 boot，不混用脚本、不刷新页面。
    const boot=await get('/boot.js',null,text=>{
      paths=[...new Set(text.match(/https:\/\/[^"'\s]+\/bundle\/(?:app|vendor-supabase)\.[a-f0-9]+\.js/g)||[])];
      apps=paths.filter(p=>/\/app\./.test(p));
      if(paths.length!==2||apps.length!==1)throw Error('公开资源清单不兼容，已停止装载');
      if(!paths.includes(origin+appPath)||!paths.includes(origin+vendorPath))throw Error('公开规则模板与实际运行构建不一致，未加载其他版本');
    });
    const templates = [...boot.matchAll(/=\s*`((?:[^`\\]|\\.)*)`/g)].filter(m => /<div\s+id="app"/.test(m[1]));
    if (templates.length !== 1 || templates[0][1].includes('${')) throw new Error('游戏页面模板已变化，已停止装载');
    const html = templates[0][1].replace(/\\([`\\$])/g, '$1');
    const urls = paths.sort((a, b) => Number(a.includes('/app.')) - Number(b.includes('/app.')));
    const scripts = await Promise.all(urls.map(url => get(url, /\.([a-f0-9]{10})\.js$/.exec(url)[1])));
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
