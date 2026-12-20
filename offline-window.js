// 扩展 iframe 自行登记，Edge 的同源 Blob 备用观察窗也使用同一路径。
(function () {
  'use strict';
  const note = document.getElementById('window-note');
  try {
    chrome.runtime.sendMessage({ type: 'pcg-offline-window-register' }).then(ready => {
      if (ready === true) note.textContent = '关闭游戏标签后，本窗会自动恢复并前置一次；可拖动调整位置。';
      else note.textContent = '浏览器未启用窗口自动恢复；关闭游戏标签后，可从任务栏找回本窗。';
    }).catch(() => {});
  } catch { /* 不支持窗口管理时保留手动使用流程。 */ }
})();
