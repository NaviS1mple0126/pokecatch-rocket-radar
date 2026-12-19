// 果子卡片只负责展示，开关继续使用原生 checkbox 触发已有授权流程。
(function (root) {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const quantity = value => Number(value || 0).toLocaleString('zh-CN');
  function remaining(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(sec / 3600) + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }
  function render(state) {
    return state.rows.map(row => `<label class="pc-berry-row${row.selected ? ' selected' : ''}">
      <input class="pc-berry-switch" type="checkbox" data-berry="${escape(row.key)}"${row.selected ? ' checked' : ''}${!row.automatic || !state.loaded || !state.scope ? ' disabled' : ''} aria-label="自动续吃${escape(row.name)}" role="switch">
      <span class="pc-berry-info"><span class="pc-berry-heading"><strong>${escape(row.name)}</strong><span class="pc-berry-stock" title="当前背包库存">×${quantity(row.amount)}</span></span>
      <span class="pc-berry-effect">${escape(row.effect)}</span>
      ${row.other ? `<span class="pc-berry-other">另一背包 ×${quantity(row.other)}（仅展示）</span>` : ''}
      <span class="pc-berry-meta"><span class="pc-berry-state" data-active="${!!row.remaining}">${escape(row.status)}</span>
      ${row.remaining ? `<span class="pc-berry-timer">剩余 ${remaining(row.remaining)}</span>` : row.minutes ? `<span class="pc-berry-duration">每颗 ${row.minutes} 分钟</span>` : ''}</span></span></label>`).join('') || '<div class="pc-berry-empty">暂无可用于路闪的果子，获得后会自动显示。</div>';
  }
  root.PCG_BERRY_UI = { render, remaining };
})(typeof window !== 'undefined' ? window : globalThis);
