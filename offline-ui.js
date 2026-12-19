// 扩展页只负责公开规则、观察消息和结果；模拟始终在不透明源沙盒中。
(function () {
  'use strict';
  const $ = id => document.getElementById(id), state = window.PCG_OFFLINE_STATE.create();
  let bundle = null, preparing = null, snapshot = null, frame = null, job = null, attempted = -1;
  let origin = '', staleTimer = null, bootTimer = null, prepareError = '', resultMeta = '', preparingId = 0, preparation = null;
  const text = message => { $('status').textContent = message; };
  function destroy() { frame?.remove(); frame = null; job = null; $('fast').disabled = false; clearTimeout(staleTimer); clearTimeout(bootTimer); }
  function invalidate() {
    destroy(); resultMeta = ''; $('results').replaceChildren();
    text('快照已变化，旧结果失效，等待重新稳定后计算');
  }
  function showResult(result) {
    $('results').replaceChildren();
    for (const event of result.events || []) {
      const card = document.createElement('article'), title = document.createElement('strong'), detail = document.createElement('p');
      card.className = 'result';
      const label = event.legend ? event.shiny === null ? '神兽（异色未确认）' : event.shiny ? '异色神兽' : '普通神兽' : event.shiny ? '普通异色' : '团战 / Mega';
      title.textContent = label + ' · ' + (window.PC_DATA[event.id]?.n || '#' + event.id);
      const low = Math.floor(event.from / 60000), high = Math.ceil(event.to / 60000);
      const clock = new Date(snapshot.anchor + event.to + 180000).toLocaleString('zh-CN');
      detail.textContent = `${event.hits}/${result.samples} 次副本记录到，观测区间为离线 ${low}～${high} 分钟。` +
        (event.hits === result.samples ? `可参考 ${clock} 之后手动重进（经验缓冲，不保证捕获）。` : '样本结果不一致，暂不给出重进时刻。');
      card.append(title, detail); $('results').appendChild(card);
    }
    if (!result.events?.length) {
      const p = document.createElement('p');
      p.textContent = `本次${result.done ? '完整' : '部分'}模拟未记录到神兽或异色成功捕获；不代表没有遭遇。`;
      $('results').appendChild(p);
    }
    text(!result.battles.max ? '模拟未记录到战斗，请检查礼物选择、暂停状态、队伍和当前路线'
      : result.done ? `完整估算完成 · ${result.uncertain ? '样本存在原生随机差异' : '两次副本记录一致'}` : '部分估算完成 · 尚未覆盖游戏允许的完整范围');
    resultMeta = ` · 各样本至少模拟 ${Math.floor(result.elapsed / 60000)} 分钟 · ${result.battles.min}～${result.battles.max} 场战斗 · 样本捕获 ${result.captures.min}～${result.captures.max} 只`;
    $('meta').textContent += resultMeta;
  }
  function start() {
    if (!snapshot?.ready || !state.valid(snapshot.generation) || !bundle || job || attempted === snapshot.generation) return;
    attempted = snapshot.generation;
    job = { token: '', generation: snapshot.generation, results: [], fast: $('fast').checked };
    $('fast').disabled = true;
    launch();
  }
  function launch() {
    if (!job || !state.valid(job.generation)) return;
    const token = String(job.generation) + ':' + crypto.randomUUID(); job.token = token;
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.src = 'sandbox/offline.html';
    frame.title = '禁止联网的离线模拟副本';
    frame.addEventListener('load', () => {
      if (!job || job.token !== token) return;
      frame.contentWindow.postMessage({ type: 'pcg-sim-start', token, bundle, save: snapshot.save,
        anchor: snapshot.anchor, duration: snapshot.context.duration, dayRaw: snapshot.context.dayRaw, fast: job.fast }, '*');
    });
    $('sandbox-host').appendChild(frame);
    bootTimer = setTimeout(() => { destroy(); text('预测已停止：隔离沙盒未能启动，请重新加载扩展后再试'); }, 8000);
    text('已隔离真实存档与网络，正在装载计算副本…');
    staleTimer = setTimeout(() => { destroy(); text('模拟超时，已销毁副本；请重新计算'); }, 600000);
  }
  window.addEventListener('message', event => {
    if (event.source === window.parent && event.data?.type === 'pcg-offline-snapshot') {
      const data = event.data;
      if (!window.PCG_OFFLINE_STATE.ORIGINS.includes(data.origin) || (origin && origin !== data.origin) || typeof data.raw !== 'string') return;
      // about:blank 的消息来源序列化为继承的游戏源；只接受已允许的父窗。
      if (event.origin !== data.origin) return;
      origin = data.origin;
      const next = state.observe(data.raw, data.open, Date.now(), typeof data.dayRaw === 'string' ? data.dayRaw : '');
      next.context = window.PCG_OFFLINE_STATE.context(data.dayRaw, next.anchor, Date.now());
      next.ready = next.ready && next.context.ready;
      if (next.changed) invalidate();
      snapshot = next;
      $('meta').textContent = `锚点：${new Date(next.anchor).toLocaleString('zh-CN')} · ${bundle ? '兼容自检通过 · ' + bundle.version : '正在自动核对公开规则'}` + resultMeta;
      if (prepareError) { text(prepareError); return; }
      if (next.phase === 'stopped') { text('已停止预测，点击重新计算可恢复'); return; }
      if (!preparing && !bundle) {
        const token = ++preparingId;
        preparation = new AbortController();
        const signal = preparation.signal;
        text('发现游戏构建，正在自动核对离线接口与隔离能力…');
        preparing = window.PCG_OFFLINE_ENGINE.prepare(origin, window.fetch.bind(window), signal).then(async value => {
          if (token !== preparingId) return;
          text('正在用独立合成副本进行兼容自检…');
          await window.PCG_OFFLINE_ENGINE.probe(value, { host: $('sandbox-host'), signal });
          if (token !== preparingId) return;
          bundle = value; start();
        }).catch(err => { if (token === preparingId) { prepareError = err.message; text(prepareError); } })
          .finally(() => { if (token === preparingId) preparing = null; });
      }
      if (!next.context.ready) { text(next.context.reason); return; }
      if (preparing || job || attempted === next.generation && next.ready) return;
      text(next.phase === 'open' ? bundle ? '规则已准备，请关闭游戏标签并保留本窗' : '联网准备公开规则，请暂时保留游戏标签…'
        : next.phase === 'nosave' ? '未读到有效存档，请先回游戏准备'
          : next.phase === 'stopped' ? '已停止预测，点击重新计算可恢复' : '游戏标签已关闭，等待本机快照连续稳定 15 秒…');
      start(); return;
    }
    if (!frame || event.source !== frame.contentWindow || event.origin !== 'null' || !job || event.data?.token !== job.token || !state.valid(job.generation)) return;
    const data = event.data;
    if (data.type === 'pcg-sim-ready') clearTimeout(bootTimer);
    if (data.type === 'pcg-sim-progress') text(`第 ${job.results.length + 1}/2 份副本计算中 · ${Math.floor(Number(data.progress) * 100)}%`);
    if (data.type === 'pcg-sim-error') { destroy(); text('预测已停止：' + String(data.message).slice(0, 200)); }
    if (data.type === 'pcg-sim-result') {
      job.results.push(data.result);
      frame.remove(); frame = null; clearTimeout(staleTimer); clearTimeout(bootTimer);
      if (job.results.length < 2) { launch(); return; }
      try { showResult(window.PCG_OFFLINE_ESTIMATES.merge(job.results)); destroy(); }
      catch { destroy(); text('模拟数据无法核对，已停止本次预测'); }
    }
  });
  $('retry').onclick = () => { destroy(); preparingId++; preparation?.abort(); preparing = null; state.resume(); attempted = -1; bundle = null; prepareError = ''; resultMeta = ''; $('results').replaceChildren(); text('等待下一次只读快照，重新自动核对公开规则…'); };
  $('stop').onclick = () => { state.stop(); preparingId++; preparation?.abort(); preparing = null; destroy(); text('已停止预测，计算副本已销毁'); };
  window.addEventListener('pagehide', () => { preparation?.abort(); destroy(); });
})();
