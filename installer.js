// 只有用户在独立扩展页确认时才请求下载权限和目录写入权限。
'use strict';
const byId = id => document.getElementById(id);
const folder = globalThis.PCG_FOLDER, policy = globalThis.PCG_UPDATE_POLICY;
const current = chrome.runtime.getManifest().version;
const apply = byId('apply'), choose = byId('choose'), statusLine = byId('status');
const zipButton = byId('download-zip');
const canWriteDirectory = typeof window.showDirectoryPicker === 'function';
let downloadPercent = 0;
let dir, state, source, installed = false, writing = false, downloadNode = 'GitHub Release';
byId('fallback').href = policy.RELEASES + '/latest';
byId('directory-update').hidden = apply.hidden = !canWriteDirectory;

function busy(value) {
  writing = value;
  choose.disabled = value || !canWriteDirectory;
  apply.disabled = value || !dir;
  zipButton.disabled = value || !state?.available;
}

function remember(handle) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('pcg.installer', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('locations');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result, tx = db.transaction('locations', handle ? 'readwrite' : 'readonly');
      const store = tx.objectStore('locations');
      const op = handle ? store.put(handle, 'extension') : store.get('extension');
      tx.oncomplete = () => { db.close(); resolve(op.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
function selected(handle) {
  dir = handle;
  byId('location').textContent = handle.name;
  apply.disabled = false;
  statusLine.textContent = '请确认这是已加载的插件目录。更新前会在此目录内备份变更文件。';
}
choose.onclick = async () => {
  if (writing || !canWriteDirectory) return;
  busy(true);
  try {
    const handle = await showDirectoryPicker({ mode: 'readwrite', id: 'rocket-folder' });
    await folder.verify(handle, current);
    selected(handle);
    await remember(handle).catch(() => {});
  } catch (err) {
    if (err.name !== 'AbortError') {
      dir = null;
      byId('location').textContent = '未选择';
      statusLine.textContent = err.message;
    }
  } finally { busy(false); }
};
// 总进度按阶段分配，阶段内使用实际接收字节或已处理文件数。
const phases = {
  source: ['竞速下载源', 0, 45], winner: ['下载已核验', 45, 45], download: ['下载更新包', 0, 45], verify: ['校验安装文件', 45, 60],
  backup: ['比对并备份文件', 60, 80], write: ['写入并复核文件', 80, 99],
  rollback: ['恢复原文件', 0, 100], done: ['安装完成', 100, 100],
  saved: ['安装包已校验', 100, 100]
};
function progress(phase, completed, total) {
  const fallback = phase === 'source' && total > 0;
  if (phase === 'source' || phase === 'winner') { downloadNode = completed; completed = 0; total = 0; }
  const [label, start, end] = phases[phase];
  const title = ['source', 'download', 'winner'].includes(phase) ? (fallback ? '切换备用源' : label) + ' · ' + downloadNode : label;
  let percent = start + (total ? Math.floor((end - start) * completed / total) : 0);
  if (['source', 'download', 'winner'].includes(phase)) percent = downloadPercent = Math.max(downloadPercent, percent);
  const meter = byId('meter');
  meter.hidden = false;
  meter.dataset.phase = phase;
  if (byId('stage').textContent !== title) byId('stage').textContent = title;
  byId('progress').value = percent;
  byId('percent').textContent = percent + '%';
  const size = n => (n / 1048576).toFixed(2);
  byId('count').textContent = phase === 'done' ? '下载源：' + downloadNode + ' · 正在重新加载扩展…'
    : phase === 'saved' ? '火箭队-' + state.version + '.zip · ' + downloadNode + ' · 请确认下载记录'
    : phase === 'source' ? (fallback ? '正在连接备用下载源…' : '正在连接三个下载节点…')
    : phase === 'winner' ? '已通过 SHA-256 校验'
    : phase === 'download' ? size(completed) + ' / ' + size(total) + ' MB'
    : total ? completed + ' / ' + total + ' 个文件' : '正在核对更新包摘要…';
}
async function verifiedState() {
  downloadNode = 'GitHub Release';
  downloadPercent = 0;
  statusLine.textContent = '正在核实正式发布信息，请稍候…';
  let latest;
  // 消息无应答或后台源临时不可用时，仅重试读取；绝不重试下载或写盘。
  for (let attempt = 0; attempt < 2; attempt++) {
    try { latest = await chrome.runtime.sendMessage({ type: 'pcg-update-verify', version: state.version }); }
    catch { latest = null; }
    if (latest && latest.retryable !== true) break;
    if (!attempt) await new Promise(resolve => setTimeout(resolve, 800));
  }
  if (!latest || latest.message || latest.status === 'error') {
    throw new Error(latest?.message || '更新后台未响应，请关闭此更新页，从游戏内重新打开后重试');
  }
  if (!latest.available || latest.version !== state.version || latest.digest !== state.digest ||
    latest.bytes !== state.bytes || latest.download !== state.download ||
    latest.bundle?.hash !== state.bundle?.hash || latest.bundle?.size !== state.bundle?.size ||
    latest.bundle?.url !== state.bundle?.url) {
    throw new Error('正式发布信息已变化，请重新打开更新页确认新版后重试');
  }
  return latest;
}
async function update(lock) {
  if (!lock) throw new Error('另一个更新页正在工作');
  await folder.verify(dir, current);
  const verified = await verifiedState();
  statusLine.textContent = '更新中，请保持此页打开。';
  const data = await folder.download(verified, current, progress);
  const backup = await folder.install(dir, data, current, progress);
  installed = true;
  try { if (source) await chrome.storage.session.remove('pcg.install.page.' + source.installerId); } catch { /* 已写入，不影响重载。 */ }
  progress('done');
  apply.hidden = true;
  statusLine.textContent = '已安装 v' + state.version + '，备份位于 ' + backup +
    '。若未自动返回，请在扩展管理页重新加载火箭队，再刷新游戏。';
  writing = false;
  await restart();
}
async function install(requestAccess) {
  if (installed || writing || !dir) return;
  busy(true);
  try {
    if (requestAccess) {
      const origins = chrome.runtime.getManifest().optional_host_permissions;
      if (!await chrome.permissions.request({ origins })) throw new Error('需要允许从 GitHub 下载，或选择手动下载');
      if (await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('请重新选择插件文件夹并允许写入');
    }
    await navigator.locks.request('rocket-install', { ifAvailable: true }, update);
  }
  catch (err) {
    if (!byId('meter').hidden) byId('stage').textContent = '更新未完成';
    statusLine.textContent = '更新未完成。' + err.message;
  } finally { busy(false); }
}
apply.onclick = () => install(true);
zipButton.onclick = async () => {
  if (writing || zipButton.disabled) return;
  busy(true);
  try {
    const origins = chrome.runtime.getManifest().optional_host_permissions;
    if (!await chrome.permissions.request({ origins })) throw new Error('需要允许从 GitHub 下载，请重试或前往发布页');
    const verified = await verifiedState();
    statusLine.textContent = '正在下载并校验 ZIP，请保持此页打开…';
    const bytes = await folder.downloadZip(verified, current, progress);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '火箭队-' + state.version + '.zip';
    document.body.append(link);
    try { link.click(); }
    finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    progress('saved');
    statusLine.textContent = '校验通过，已请求浏览器保存。请在下载记录确认文件，再到扩展管理中手动导入；导入完成后确认版本并刷新游戏。';
  } catch (err) {
    if (!byId('meter').hidden) byId('stage').textContent = '下载未完成';
    statusLine.textContent = '下载未完成。' + err.message;
  } finally { busy(false); }
};
byId('extensions').onclick = async () => {
  try {
    const url = /Edg(?:A|iOS)?\//.test(navigator.userAgent) ? 'edge://extensions/' : 'chrome://extensions/';
    await chrome.tabs.create({ url });
  } catch {
    statusLine.textContent = '浏览器不允许直接打开管理页，请从浏览器菜单进入“扩展程序”，找到火箭队后导入新版。';
  }
};
window.addEventListener('beforeunload', event => {
  if (writing) { event.preventDefault(); event.returnValue = true; }
});
async function restart() {
  if (!installed) return;
  const button = byId('reload');
  button.hidden = true;
  try {
    if (source) {
      const installerId = (await chrome.tabs.getCurrent()).id;
      // 只有当前安装页、成功安装之后才能交接原游戏标签。
      if (installerId === source.installerId && Date.now() - source.at >= 0 && Date.now() - source.at < 600000) {
        await chrome.storage.local.set({ 'pcg.reload.v1': { ...source, installerId, at: Date.now() } });
      }
    }
  } catch {
    await chrome.storage.local.remove('pcg.reload.v1').catch(() => {});
    statusLine.textContent = '更新已安装，无法交接自动刷新，请重新加载扩展并手动刷新游戏。';
  }
  try {
    await new Promise(resolve => setTimeout(resolve, 900));
    chrome.runtime.reload();
  } catch {
    await chrome.storage.local.remove('pcg.reload.v1').catch(() => {});
    statusLine.textContent = '更新已安装，请重新加载扩展并手动刷新游戏。';
  }
  setTimeout(() => {
    byId('count').textContent = '如扩展未自动加载，请点击下方按钮，然后刷新游戏。';
    button.hidden = false;
  }, 3000);
}
byId('reload').onclick = restart;
async function restoreSource(ticket) {
  const page = await chrome.tabs.getCurrent();
  if (!Number.isInteger(page?.id)) return;
  const key = 'pcg.install.page.' + page.id;
  const valid = job => job?.version === state.version && Number.isInteger(job.tabId) &&
    (page.openerTabId === undefined || job.tabId === page.openerTabId) && Date.now() - job.at >= 0 && Date.now() - job.at < 600000;
  if (/^pcg\.install\.[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ticket)) {
    await navigator.locks.request(ticket, async () => {
      // tabs.create 可能先加载安装页，再由后台完成票据绑定。
      let job;
      for (let attempt = 0; attempt < 5; attempt++) {
        job = (await chrome.storage.session.get(ticket))[ticket];
        if (job) break;
        if (attempt < 4) await new Promise(resolve => setTimeout(resolve, 200));
      }
      if (!valid(job) || job.installerId !== page.id || Date.now() - job.at >= 120000) return;
      source = { ...job, ticket, installerId: page.id };
      await chrome.storage.session.set({ [key]: source });
      await chrome.storage.session.remove(ticket);
    });
  }
  if (!source) {
    try {
      const job = (await chrome.storage.session.get(key))[key];
      if (valid(job) && job.installerId === page.id) source = job;
      else if (job) await chrome.storage.session.remove(key);
    } catch { /* 本页没有可恢复的交接记录。 */ }
  }
}
async function init() {
  const ticket = location.hash.slice(1);
  state = await chrome.runtime.sendMessage({ type: 'pcg-update-state' });
  byId('heading').textContent = state?.available ? current + ' → ' + state.version : '当前版本 ' + current;
  byId('notes').textContent = state?.notes || '暂无说明';
  if (state?.message) throw new Error(state.message);
  if (!state?.available || policy.compare(state.version, current) <= 0) throw new Error('当前没有可安装的新版');
  policy.assetUrl(state.download, state.version, 'rocket-team-' + state.version + '.zip');
  if (!/^[a-f0-9]{64}$/i.test(state.digest || '') || !Number.isSafeInteger(state.bytes) ||
    state.bytes < 1 || state.bytes > 40 * 1024 * 1024) throw new Error('新版 ZIP 信息不完整，请重新检查更新');
  await restoreSource(ticket).catch(() => {});
  history.replaceState(null, '', location.pathname);
  zipButton.disabled = false;
  zipButton.textContent = '下载 v' + state.version + ' ZIP';
  if (!canWriteDirectory || !state.bundle) {
    byId('directory-update').hidden = apply.hidden = true;
    statusLine.textContent = '请下载并校验新版 ZIP，然后在浏览器扩展管理中手动导入。';
    return;
  }
  const previous = await remember().catch(() => null);
  choose.disabled = false;
  if (previous) {
    selected(previous);
    const origins = chrome.runtime.getManifest().optional_host_permissions;
    if (source && await chrome.permissions.contains({ origins }) &&
      await previous.queryPermission({ mode: 'readwrite' }) === 'granted') await install(false);
  }
  else statusLine.textContent = '选择插件文件夹后即可更新';
}
init().catch(error => { statusLine.textContent = error.message; });
