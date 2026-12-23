// 策略设置独立于候选列表；重绘只更新文本，保留折叠状态与键盘焦点。
(function (root) {
  'use strict';
  function bind({ get, changed, name, document = root.document }) {
    const $ = id => document.getElementById(id);
    let config = root.PCG_PADDING_STRATEGY.normalize(), mapKey = null;
    let enabled = false;
    function render(save) {
      const custom = enabled && config.mode === 'custom';
      $('pc-padding-mode').value = enabled ? config.mode : 'off';
      $('pc-padding-fields').hidden = !custom;
      $('pc-padding-chapter-field').hidden = !custom;
      $('pc-padding-cutoff-field').hidden = !custom;
      $('pc-padding-options').hidden = !enabled;
      if (!enabled) { $('pc-padding-options').open = false; return; }
      $('pc-padding-cutoff').value = config.cutoff;
      $('pc-padding-tip').textContent = config.mode === 'income'
        ? '保持当前地图自然挂机，临近目标交回精准追踪。'
        : config.mode === 'speed' ? '实测比较开头与完整草段，优先效率更高的循环。'
          : '循环指定地图，等待战斗、捕获与奖励结算后再重开。';
      $('pc-padding-compare').hidden = config.mode !== 'speed';
      if (!save) return;
      const engine = root.PCG_ENCOUNTERS.create(save), strategy = root.PCG_PADDING_STRATEGY;
      const chapters = root.PC_ENCOUNTER_DATA.chapters.map((_, ch) => ch).filter(ch => strategy.available(save, engine, ch));
      const next = chapters.join(',');
      if (next !== mapKey) {
        mapKey = next;
        const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
        $('pc-padding-chapter').innerHTML = '<option value="-1">请选择已解锁地图</option>' +
          chapters.map(ch => `<option value="${ch}">${escape(name(ch))}</option>`).join('') +
          (config.chapter >= 0 && !chapters.includes(config.chapter)
            ? `<option value="${config.chapter}" disabled>${escape(name(config.chapter))}（暂不可用）</option>` : '');
      }
      $('pc-padding-chapter').value = String(config.chapter);
      const controller = get();
      $('pc-padding-measure').textContent = controller?.describe() || '开启自动垫步后，按完整循环采样';
      const comparisons = controller?.comparison() || [];
      $('pc-padding-compare').textContent = comparisons.length ? comparisons.map(s =>
        `${name(s.chapter)}${s.policy === 'opening' ? '·开头草段' : s.policy === 'grass' ? '·完整草段' : ''} ${s.perMinute.toFixed(1)} 遭遇/分` + (s.savedSeconds == null ? '' :
          s.savedSeconds > 0 ? `，剩余预计省 ${Math.round(s.savedSeconds)} 秒` : '，当前图更快或相当')).join('；')
        : '至少两轮且累计观测15秒后比较；短循环会累计，不用预设速度。';
    }
    for (const [id, field] of [['pc-padding-mode', 'mode'], ['pc-padding-chapter', 'chapter'], ['pc-padding-cutoff', 'cutoff']]) {
      $(id).onchange = event => {
        if (field === 'mode') {
          enabled = event.target.value !== 'off';
          if (!enabled) { changed(false); return; }
        }
        config = root.PCG_PADDING_STRATEGY.normalize({ ...config,
          ...(field === 'mode' ? { cutoff: event.target.value === 'speed' ? 'compare' : 'grass' } : {}),
          [field]: field === 'chapter' ? Number(event.target.value) : event.target.value });
        mapKey = null; changed(enabled);
      };
    }
    return { render, settings: () => ({ ...config }) };
  }
  root.PCG_PADDING_UI = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
