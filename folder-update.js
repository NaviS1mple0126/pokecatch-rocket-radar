// 浏览器仅在扩展自己的更新页操作用户选定的目录。
(function (root) {
  'use strict';
  const policy = root.PCG_UPDATE_POLICY || require('./update-policy.js');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const json = bytes => JSON.parse(decoder.decode(bytes));
  const limit = 40 * 1024 * 1024;
  const indexFile = 'runtime-files.json';
  async function digest(bytes) {
    const value = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(value), n => n.toString(16).padStart(2, '0')).join('');
  }
  function allowed(name) {
    return typeof name === 'string' && name.length < 180 &&
      /^(?:[a-zA-Z0-9_-]+\.(?:js|css|html)|manifest\.json|README\.md|RELEASE_NOTES\.md|update\.cmd|install-auto-update\.cmd|runtime-files\.json|icons\/rocket-\d+\.png|sandbox\/[\w-]+\.(?:js|html)|elite-engine\/[\w./-]+\.(?:js|json|wasm)|updater\/(?:core|update)\.cjs)$/.test(name) &&
      !name.split('/').some(p => !p || p === '.' || p === '..') &&
      !/(?:^|\/)(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(name);
  }
  function identity(manifest, version) {
    if (manifest.name !== '火箭队' || manifest.manifest_version !== 3 || manifest.version !== version ||
      manifest.background?.service_worker !== 'update-background.js') throw new Error('请确认所选目录为当前版本的火箭队插件');
  }
  async function decode(bytes, state, current, progress) {
    const { bundle, version } = state;
    progress?.('verify', 0, 0);
    if (!bundle || policy.compare(version, current) <= 0 || bytes.length !== bundle.size || bytes.length > limit ||
      await digest(bytes) !== bundle.hash) throw new Error('安装包版本或摘要校验失败');
    const rows = json(bytes), data = new Map(), seen = new Set();
    if (!Array.isArray(rows) || rows.length > 500) throw new Error('文件数量异常');
    for (const [name, encoded] of rows) {
      if (!allowed(name) || seen.has(name.toLowerCase())) throw new Error('文件路径异常或重复');
      seen.add(name.toLowerCase());
      data.set(name, Uint8Array.from(atob(encoded), c => c.charCodeAt(0)));
    }
    const manifest = json(data.get('manifest.json')), index = json(data.get(indexFile));
    identity(manifest, version);
    if (index.version !== version || !Array.isArray(index.files) || index.files.length !== data.size - 1) throw new Error('安装清单不完整');
    const remaining = new Set(data.keys());
    remaining.delete(indexFile);
    for (const file of index.files) {
      if (!remaining.delete(file.path) || await digest(data.get(file.path)) !== file.sha256) throw new Error('文件校验失败');
      progress?.('verify', index.files.length - remaining.size, index.files.length);
    }
    for (const file of ['update-background.js', 'installer.html', 'installer.js', 'installer.css', 'folder-update.js',
      'RELEASE_NOTES.md', 'update-policy.js', 'offline-ui.js', 'offline-engine.js', 'offline-estimates.js', 'offline-target.js', 'offline.css',
      ...manifest.content_scripts.flatMap(s => [...s.js, ...s.css || []]), ...Object.values(manifest.icons),
      ...manifest.sandbox.pages, ...manifest.web_accessible_resources.flatMap(r => r.resources).filter(r => !String(r).includes('*'))]) {
      if (!data.has(file)) throw new Error('缺少运行文件 ' + file);
    }
    return data;
  }
  async function download(state, current, progress) {
    const bundle = state.bundle;
    if (!bundle || !Number.isSafeInteger(bundle.size) || bundle.size < 1 || bundle.size > limit) throw new Error('请从发布页下载 ZIP');
    policy.assetUrl(bundle.url, state.version, 'rocket-team-' + state.version + '.json');
    if (!state.available || policy.compare(state.version, current) <= 0) throw new Error('安装包版本异常');
    const result = await verifiedBytes(state.version, 'json', bundle.size, bundle.hash, progress);
    const data = await decode(result.bytes, state, current, progress);
    await rememberWinner(result);
    return data;
  }
  async function verifiedBytes(version, ext, size, hash, progress) {
    if (!/^[a-f0-9]{64}$/i.test(hash || '') || !Number.isSafeInteger(size) || size < 1 || size > limit) throw new Error('下载声明无效');
    const sources = policy.assetSources(version, ext);
    // 官方来源给出摘要；记忆只保存成功节点的固定索引，不保存 URL 或内容。
    const key = 'pcg.update.fast-source.' + ext;
    let last;
    try { last = (await root.chrome?.storage?.local?.get(key))?.[key]; } catch { /* 不影响更新 */ }
    const order = [0, 2, 4, 1, 3, 5];
    if (Number.isInteger(last) && order.includes(last)) {
      order.splice(order.indexOf(last), 1);
      order.unshift(last);
    }
    let failure = '无可用源', high = 0;
    for (let i = 0; i < order.length; i += 3) {
      const group = order.slice(i, i + 3);
      progress?.('source', group.map(j => new URL(sources[j]).hostname).join(' / '), i);
      const controllers = group.map(() => new AbortController());
      const deadline = AbortSignal.timeout(12000);
      let winner = -1, expired = false;
      const cancel = () => controllers.forEach((c, j) => { if (j !== winner) c.abort(); });
      let expire;
      const timedOut = new Promise((resolve, reject) => { expire = () => {
        expired = true; cancel(); reject(new Error('连接超时'));
      }; });
      deadline.addEventListener('abort', expire, { once: true });
      try {
        const result = await Promise.race([timedOut, Promise.any(group.map(async (node, j) => {
          const signal = controllers[j].signal;
          const bytes = await downloadBytes(sources[node], size, (_, offset) => {
            if (!expired && winner < 0 && !signal.aborted && offset > high) {
              high = offset; progress?.('download', high, size);
            }
          }, signal);
          if (signal.aborted) throw new Error('超时');
          if (await digest(bytes) !== hash.toLowerCase()) throw new Error('SHA-256 不匹配');
          if (signal.aborted || expired) throw new Error('超时');
          return { bytes, node, j };
        }))]);
        winner = result.j;
        cancel();
        progress?.('winner', new URL(sources[result.node]).hostname, 0);
        return { ...result, key, last };
      } catch (error) { failure = expired ? '连接超时' : error.errors?.at(-1)?.message || error.message || '连接失败'; }
      finally { deadline.removeEventListener('abort', expire); cancel(); }
    }
    throw new Error('所有下载源均不可用或校验失败：' + failure);
  }
  async function rememberWinner({ key, node, last }) {
    if (node === last) return;
    try { await root.chrome?.storage?.local?.set({ [key]: node }); } catch { /* 不影响更新 */ }
  }
  // 目录安装与手机 ZIP 保存共用下载边界；ZIP 不在页面中执行或解压。
  async function downloadBytes(source, size, progress, signal) {
    if (!Number.isSafeInteger(size) || size < 1 || size > limit) throw new Error('下载文件大小异常');
    progress?.('download', 0, size);
    const release = source.startsWith(policy.RELEASES + '/download/');
    const response = await fetch(source, { credentials: 'omit', cache: 'no-store', redirect: release ? 'follow' : 'error',
      referrerPolicy: 'no-referrer', signal });
    if (signal.aborted) throw new Error('超时');
    if (!response.ok) throw new Error('HTTP ' + response.status);
    if (!policy.assetDestination(source, response.url)) throw new Error('下载来源异常');
    const bytes = new Uint8Array(size), reader = response.body.getReader();
    let offset = 0;
    const abort = () => { reader.cancel().catch(() => {}); };
    signal.addEventListener('abort', abort, { once: true });
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (signal.aborted) throw new Error('超时');
        if (done) break;
        if (offset + value.length > bytes.length) { abort(); throw new Error('下载超出声明大小'); }
        bytes.set(value, offset);
        offset += value.length;
        progress?.('download', offset, size);
      }
    } finally { signal.removeEventListener('abort', abort); reader.releaseLock(); }
    if (offset !== size) throw new Error('下载文件不完整');
    return bytes;
  }
  async function downloadZip(state, current, progress) {
    if (!state?.available || policy.compare(state.version, current) <= 0 || !/^[a-f0-9]{64}$/i.test(state.digest || '')) {
      throw new Error('新版 ZIP 信息或摘要不完整，请重新检查更新');
    }
    policy.assetUrl(state.download, state.version, 'rocket-team-' + state.version + '.zip');
    const result = await verifiedBytes(state.version, 'zip', state.bytes, state.digest, progress);
    const { bytes } = result;
    progress?.('verify', 0, 1);
    if (bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) {
      throw new Error('ZIP 摘要或格式校验失败，请重新下载');
    }
    progress?.('verify', 1, 1);
    await rememberWinner(result);
    return bytes;
  }
  async function parent(dir, file, create) {
    const parts = file.split('/'), leaf = parts.pop();
    for (const name of parts) dir = await dir.getDirectoryHandle(name, { create });
    return [dir, leaf];
  }
  async function read(dir, file) {
    try {
      const [folder, leaf] = await parent(dir, file, false);
      const entry = await (await folder.getFileHandle(leaf)).getFile();
      if (entry.size > limit) throw new Error('本地文件过大');
      return new Uint8Array(await entry.arrayBuffer());
    } catch (error) {
      if (error.name === 'NotFoundError') return null;
      throw error;
    }
  }
  async function write(dir, file, bytes) {
    const [folder, leaf] = await parent(dir, file, true);
    if (!bytes) return folder.removeEntry(leaf);
    const handle = await folder.getFileHandle(leaf, { create: true });
    const writer = await handle.createWritable();
    try { await writer.write(bytes); await writer.close(); }
    catch (error) { await writer.abort().catch(() => {}); throw error; }
    if (await digest(await read(dir, file)) !== await digest(bytes)) throw new Error('写入校验失败 ' + file);
  }
  async function verify(dir, current) {
    const raw = await read(dir, 'manifest.json');
    if (!raw) throw new Error('请选中直接包含 manifest.json 的插件文件夹');
    identity(json(raw), current);
    if (await read(dir, 'publish.cmd')) throw new Error('这是作者源码目录。请使用单独解压的安装目录');
  }
  async function install(dir, data, current, progress) {
    await verify(dir, current);
    let scanned = 0;
    progress?.('backup', 0, data.size);
    const backupName = 'rocket-backup-' + current + '-' + crypto.randomUUID();
    const backup = await dir.getDirectoryHandle(backupName, { create: true });
    const old = new Map(), changed = [];
    for (const file of [...data.keys()].filter(f => f !== 'manifest.json').concat('manifest.json')) {
      if (!allowed(file)) throw new Error('安装路径异常');
      const original = await read(dir, file);
      if (!original || await digest(original) !== await digest(data.get(file))) {
        if (original) await write(backup, file, original);
        old.set(file, original);
      }
      progress?.('backup', ++scanned, data.size);
    }
    try {
      await verify(dir, current);
      progress?.('write', 0, old.size);
      for (const file of old.keys()) {
        changed.push(file);
        await write(dir, file, data.get(file));
        progress?.('write', changed.length, old.size);
      }
      return backupName;
    } catch (error) {
      let failed = false, restored = 0;
      progress?.('rollback', 0, changed.length);
      for (const file of changed.reverse()) {
        try { await write(dir, file, old.get(file)); }
        catch { failed = true; }
        progress?.('rollback', ++restored, changed.length);
      }
      throw new Error((failed ? '恢复不完整，请使用备份目录 ' + backupName : '更新已撤销') + '。' + error.message);
    }
  }
  root.PCG_FOLDER = { allowed, decode, download, downloadZip, install, verify };
  if (typeof module !== 'undefined') module.exports = root.PCG_FOLDER;
})(globalThis);
