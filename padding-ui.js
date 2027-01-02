// 策略设置独立于候选列表；重绘只更新文本，保留折叠状态与键盘焦点。
(function (root) {
  'use strict';
  function bind({ get, changed, changedLearning, learningOptions, name, document = root.document }) {
    const $ = id => document.getElementById(id);
    let config = root.PCG_PADDING_STRATEGY.normalize(), mapKey = null;
    // 巨人优先运行时固定使用巨人洞窟，单独保留用户上次指定的地图。
    let enabled = false, customChapter = -1, speedLearning = false;
    const learning=root.PCG_PADDING_SPEED_LEARNING?.create({bridge:root.PCG_NATIVE_NAVIGATION,interrupt:reason=>get()?.meter?.interrupt?.(reason),...learningOptions,enabled:()=>enabled&&speedLearning&&!root.PCG_PAGE_POLICY?.strict()});
    for (const id of ['pc-speed-test', 'pc-speed-clear']) $(id).onclick = () => {
      const controller = get();
      controller?.benchmark(id === 'pc-speed-clear');
      $('pc-speed-test').textContent = controller?.meter.testing ? '停止测速' : '智能测速';
    };
    function render(save) {
      const custom = enabled && config.mode === 'custom';
      $('pc-padding-mode').value = enabled ? config.mode : 'off';
      $('pc-padding-fields').hidden = !enabled&&!learning?.pendingRestore;
      $('pc-padding-chapter-field').hidden = !custom;
      $('pc-padding-cutoff-field').hidden = !enabled;
      $('pc-padding-options').hidden = !enabled;
      if($('pc-padding-speed-learning')){ $('pc-padding-speed-learning').checked=speedLearning;$('pc-padding-speed-learning').disabled=!enabled; }
      if($('pc-padding-speed-status'))$('pc-padding-speed-status').textContent=root.PCG_PAGE_POLICY?.strict()&&speedLearning?'保持当前页面：暂停主动切页学习，保留原测速偏好。':speedLearning||learning?.pendingRestore?(learning?.message||'等待正常垫步后学习'):'默认关闭；开启后临时关闭原生战斗动画，在战斗页和进度页间学习较快节奏，玩家操作即暂停切页。退出垫步时恢复原设置。';
      if (!enabled) { $('pc-padding-options').open = false; return; }
      $('pc-padding-cutoff').value = config.cutoff;
      $('pc-padding-tip').textContent = config.mode === 'giant'
        ? '固定刷巨人洞窟。全部草刷至最后一草，安全时重开；截点外普通馆主也可原生重开，野战和奖励仍等待结算。临近目标交回精准追踪。'
        : config.mode === 'speed' ? '按历史速度或地图结构选图。智能测速会按当前刷法实测比较最多三张图。'
          : '循环指定地图，等待战斗、捕获与奖励结算后再重开。';
      $('pc-padding-compare').hidden = config.mode !== 'speed';
      const controller = get(), info = controller?.diagnostic(save);
      if (info) {
        const idx = value => value == null ? '未知' : String(value);
        const section = info.fullRoute ? '不按草段重开' : !info.routeKnown ? '未知' : info.start == null
          ? '无有效草段' : idx(info.start) + '–' + idx(info.lastGrass) + '；刷法截点索引 ' + idx(info.end);
        const brief = $('pc-padding-brief');
        if (brief) brief.textContent = info.mode + ' · ' + info.chapter + ' · 节点 ' + idx(info.node) +
          ' · ' + info.cutoff;
        $('pc-padding-diagnostic').textContent = info.mode + ' · ' + info.chapter + ' · ' + info.cutoff +
          '；当前节点索引 ' + idx(info.node) + '（' + info.type + '）' +
          '；草段起止索引 ' + section +
          '；当前馆主/Boss：' + info.leaderHere + '，路线：' + info.leaderInRoute +
          '；边界：' + (info.boundary || '待核实') + '；重开：' + info.preparation + '；原因：' + info.reason;
      } else {
        if ($('pc-padding-brief')) $('pc-padding-brief').textContent = '垫步诊断尚未就绪';
        $('pc-padding-diagnostic').textContent = '垫步诊断尚未就绪';
      }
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
      $('pc-padding-measure').textContent = controller?.describe() || '开启自动垫步后，按完整循环采样';
      $('pc-speed-tools').hidden = config.mode !== 'speed';
      $('pc-speed-test').textContent = controller?.meter.testing ? '停止测速' : '智能测速';
      const records = controller?.meter.records(config.cutoff) || [];
      $('pc-padding-compare').textContent = records.length ? '已测 ' + records.length + ' 张 · ' +
        records.slice(0, 3).map(r => name(r.chapter) + ' ' + r.speed + ' 遇/分').join('，') : '暂无历史记录，正常刷图时自动积累样本。';
    }
    for (const [id, field] of [['pc-padding-mode', 'mode'], ['pc-padding-chapter', 'chapter'], ['pc-padding-cutoff', 'cutoff']]) {
      $(id).onchange = event => {
        if (field === 'mode') {
          enabled = event.target.value !== 'off';
          if (!enabled) { learning?.stop();changed(false); return; }
        }
        if (field === 'chapter') customChapter = Number(event.target.value);
        config = root.PCG_PADDING_STRATEGY.normalize({
          ...config, [field]: event.target.value, chapter: customChapter
        });
        mapKey = null; changed(enabled);
      };
    }
    if($('pc-padding-speed-learning'))$('pc-padding-speed-learning').onchange=event=>{speedLearning=event.target.checked===true;if(!speedLearning)learning?.stop();learning?.settingChanged(root.PCG_NATIVE_NAVIGATION?.liveScope?.());changedLearning?.();};
    return { render,learningPulse:(value,reason)=>learning?.pulse(value,reason),stopLearning:()=>learning?.stop(),learningReady:learning?.ready,get learningActive(){return learning?.active===true;}, settings: () => ({ ...config, enabled, customChapter, speedLearning }),
      restore(value) {
        config = root.PCG_PADDING_STRATEGY.normalize(value);
        customChapter = Number.isInteger(value?.customChapter) ? value.customChapter : config.mode === 'giant' ? -1 : config.chapter;
        enabled = value?.enabled === true;speedLearning=value?.speedLearning===true;
        if($('pc-padding-speed-learning'))$('pc-padding-speed-learning').checked=speedLearning;
        $('pc-padding-mode').value=enabled?config.mode:'off';
        mapKey = null;
      } };
  }
  root.PCG_PADDING_UI = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
