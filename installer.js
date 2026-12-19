// 只有用户在独立扩展页确认时才请求下载权限和目录写入权限。
'use strict';
const byId = id => document.getElementById(id);
const folder = globalThis.PCG_FOLDER, policy = globalThis.PCG_UPDATE_POLICY;
const current = chrome.runtime.getManifest().version;
const apply = byId('apply'), choose = byId('choose'), statusLine = byId('status');
let dir, state, source, writing = false;
byId('fallback').href = policy.RELEASES + '/latest';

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
  try {
    const handle = await showDirectoryPicker({ mode: 'readwrite', id: 'rocket-folder' });
    await folder.verify(handle, current);
    selected(handle);
    await remember(handle).catch(() => {});
  } catch (err) {
    if (err.name !== 'AbortError') { apply.disabled = true; statusLine.textContent = err.message; }
  }
};
// 总进度按阶段分配，阶段内使用实际接收字节或已处理文件数。
const phases = {
  download: ['下载更新包', 0, 45], verify: ['校验安装文件', 45, 60],
  backup: ['比对并备份文件', 60, 80], write: ['写入并复核文件', 80, 99],
  rollback: ['恢复原文件', 0, 100], done: ['安装完成', 100, 100]
};
function progress(phase, completed, total) {
  const [title, start, end] = phases[phase];
  const percent = start + (total ? Math.floor((end - start) * completed / total) : 0);
  const meter = byId('meter');
  meter.hidden = false;
  meter.dataset.phase = phase;
  if (byId('stage').textContent !== title) byId('stage').textContent = title;
  byId('progress').value = percent;
  byId('percent').textContent = percent + '%';
  const size = n => (n / 1048576).toFixed(2);
  byId('count').textContent = phase === 'done' ? '正在重新加载扩展，请稍候…'
    : phase === 'download' ? size(completed) + ' / ' + size(total) + ' MB'
    : total ? completed + ' / ' + total + ' 个文件' : '正在核对更新包摘要…';
}
async function update(lock) {
  if (!lock) throw new Error('另一个更新页正在工作');
  await folder.verify(dir, current);
  statusLine.textContent = '更新中，请保持此页打开。';
  const data = await folder.download(state, current, progress);
  const backup = await folder.install(dir, data, current, progress);
  progress('done');
  apply.hidden = true;
  statusLine.textContent = '已安装 v' + state.version + '，备份位于 ' + backup +
    '。若未自动返回，请在扩展管理页重新加载火箭队，再刷新游戏。';
  writing = false;
  await restart();
}
async function install(requestAccess) {
  if (writing || !dir) return;
  writing = choose.disabled = apply.disabled = true;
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
    choose.disabled = apply.disabled = false;
  } finally { writing = false; }
}
apply.onclick = () => install(true);
window.addEventListener('beforeunload', event => {
  if (writing) { event.preventDefault(); event.returnValue = true; }
});
async function restart() {
  const button = byId('reload');
  button.hidden = true;
  try {
    if (source) {
      const installerId = (await chrome.tabs.getCurrent()).id;
      await chrome.storage.local.set({ 'pcg.reload.v1': { ...source, installerId, at: Date.now() } });
    }
    await new Promise(resolve => setTimeout(resolve, 900));
    chrome.runtime.reload();
  } catch {
    await chrome.storage.local.remove('pcg.reload.v1').catch(() => {});
  }
  setTimeout(() => {
    byId('count').textContent = '如扩展未自动加载，请点击下方按钮，然后刷新游戏。';
    button.hidden = false;
  }, 3000);
}
byId('reload').onclick = restart;
async function init() {
  const ticket = location.hash.slice(1);
  history.replaceState(null, '', location.pathname);
  state = await chrome.runtime.sendMessage({ type: 'pcg-update-state' });
  byId('heading').textContent = state?.available ? current + ' → ' + state.version : '当前版本 ' + current;
  byId('notes').textContent = state?.notes || '暂无说明';
  if (state?.message) throw new Error(state.message);
  if (!state?.available) throw new Error(state?.message || '当前没有可安装的新版');
  if (!state.bundle || !window.showDirectoryPicker) throw new Error('请使用手动下载或 Windows 更新器');
  if (/^pcg\.install\.[a-f0-9-]{36}$/.test(ticket)) {
    const job = (await chrome.storage.session.get(ticket))[ticket];
    await chrome.storage.session.remove(ticket);
    if (job?.version === state.version && Date.now() - job.at < 120000) source = job;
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
