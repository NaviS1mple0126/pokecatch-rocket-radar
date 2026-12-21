// 策略设置独立于候选列表；重绘只更新文本，保留折叠状态与键盘焦点。
(function (root) {
  'use strict';
  function bind({ get, changed, name, document = root.document }) {
    const $ = id => document.getElementById(id);
    let config = root.PCG_PADDING_STRATEGY.normalize(), mapKey = null;
    const modes = { income: '收益优先 · 保持当前图', speed: '速度优先 · 实测比较', custom: '指定地图循环' };
    function render(save) {
      $('pc-padding-mode').value = config.mode;
      $('pc-padding-cutoff').value = config.cutoff;
      $('pc-padding-mode-label').textContent = modes[config.mode];
      $('pc-padding-options').title = modes[config.mode];
      $('pc-padding-chapter-field').hidden = config.mode !== 'custom';
      $('pc-padding-cutoff-field').hidden = config.mode === 'income';
      const cutoffs = config.mode === 'speed'
        ? '<option value="opening">开头连续草段结算后</option><option value="compare">比较开头草段与完整草段</option>'
        : '<option value="grass">完整草段结算后</option><option value="items">草段与道具房结束后</option>';
      if ($('pc-padding-cutoff').innerHTML !== cutoffs) $('pc-padding-cutoff').innerHTML = cutoffs;
      $('pc-padding-cutoff').value = config.cutoff;
      $('pc-padding-tip').textContent = config.mode === 'income'
        ? '保持启用时的收益图自然挂机，临近目标交回精确追踪。'
        : config.mode === 'speed' ? '优先刷开头连续野怪，结算后原生重开，避开中段训练家；可实测比较完整草段。不强制停留进度地图。'
          : '仅循环所选的已解锁普通地图，战斗、捕获与奖励结算后才重开。';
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
        config = root.PCG_PADDING_STRATEGY.normalize({ ...config,
          ...(field === 'mode' ? { cutoff: undefined } : {}),
          [field]: field === 'chapter' ? Number(event.target.value) : event.target.value });
        mapKey = null; changed();
      };
    }
    return { render, settings: () => ({ ...config }) };
  }
  root.PCG_PADDING_UI = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
