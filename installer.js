// 只有用户在独立扩展页确认时才请求下载权限和目录写入权限。
'use strict';
const byId = id => document.getElementById(id);
const folder = globalThis.PCG_FOLDER, policy = globalThis.PCG_UPDATE_POLICY;
const current = chrome.runtime.getManifest().version;
const apply = byId('apply'), choose = byId('choose'), statusLine = byId('status');
let dir, state, writing = false;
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
async function update(lock) {
  if (!lock) throw new Error('另一个更新页正在工作');
  await folder.verify(dir, current);
  statusLine.textContent = '正在下载并核对文件…';
  const data = await folder.download(state, current);
  statusLine.textContent = '正在备份并更新，请勿关闭此页…';
  const backup = await folder.install(dir, data, current);
  statusLine.textContent = '已写入 ' + state.version + '。请重新加载扩展，再打开游戏。备份位于 ' + backup;
  apply.hidden = true;
  byId('reload').hidden = false;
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
    statusLine.textContent = '更新未完成。' + err.message;
    choose.disabled = apply.disabled = false;
  } finally { writing = false; }
}
apply.onclick = () => install(true);
window.addEventListener('beforeunload', event => {
  if (writing) { event.preventDefault(); event.returnValue = true; }
});
byId('reload').onclick = () => chrome.runtime.reload();
async function init() {
  const requested = location.hash;
  history.replaceState(null, '', location.pathname);
  state = await chrome.runtime.sendMessage({ type: 'pcg-update-state' });
  byId('heading').textContent = state?.available ? current + ' → ' + state.version : '当前版本 ' + current;
  byId('notes').textContent = state?.notes || '暂无说明';
  if (state?.message) throw new Error(state.message);
  if (!state?.available) throw new Error(state?.message || '当前没有可安装的新版');
  if (!state.bundle || !window.showDirectoryPicker) throw new Error('请使用手动下载或 Windows 更新器');
  const previous = await remember().catch(() => null);
  choose.disabled = false;
  if (previous) {
    selected(previous);
    const origins = chrome.runtime.getManifest().optional_host_permissions;
    if (requested === '#install=' + state.version && await chrome.permissions.contains({ origins }) &&
      await previous.queryPermission({ mode: 'readwrite' }) === 'granted') await install(false);
  }
  else statusLine.textContent = '选择插件文件夹后即可更新';
}
init().catch(error => { statusLine.textContent = error.message; });
