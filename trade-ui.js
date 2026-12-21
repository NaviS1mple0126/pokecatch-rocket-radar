// 只展示本地挂单状态与手动建议，不调用任何发布、撤回或交易接口。
(function (root) {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const names = ['普通', '较稀有', '稀有'];
  const pct = n => (n * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const money = n => Math.ceil(Number(n) || 0).toLocaleString('en-US');
  const minutes = n => n >= 60 ? Math.floor(n / 60) + '小时' + (Math.round(n % 60) ? Math.round(n % 60) + '分' : '') : Math.max(1, Math.round(n)) + '分钟';
  const monName = id => escape(root.PCG_TRADES.name(id));
  function countdown(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function pending(row, now) {
    const deadline = row.withdrawUntil || 0, due = deadline > 0 && now >= deadline;
    const open = !!row.withdrawWindowOpen && deadline > now;
    const returning = ['returning', 'expired'].includes(row.state);
    const guidance = due ? returning ? '已到期，请确认退回' : '时间已到，先确认结算' : row.guidance;
    const detail = row.dynamicRetry || row.quotaRisk || row.action === 'review' || !row.action ||
      (row.shiny && !row.currentDay) || row.phase === 'sending' ? row.detail : '';
    const posted = row.shiny && row.postedDay ? '巴黎发布日 ' + escape(row.postedDay) +
      (row.legacyDay ? '（按当日估算）' : '') : '';
    return `<article class="pc-trade-offer" data-result="${escape(row.state)}" data-phase="${escape(row.phase || 'unknown')}">
      <div class="pc-trade-pair"><strong>${monName(row.give)} → ${row.mystery && !row.want ? '未知闪光' : monName(row.want)}</strong><span class="pc-trade-result">${escape(row.result)}</span></div>
      ${row.market ? `<p>${displayTime(row.ready, now)} 匹配 · ${escape(row.market.label)} · 接取阈值 ${pct(row.threshold)}</p>` : ''}
      ${open ? `<div class="pc-trade-window" data-urgent="${deadline - now <= 60000}"><span>${returning ? '距到期退回' : '距预计匹配'} · ${displayTime(deadline, now)}</span><b>${countdown(deadline - now)}</b></div>` : ''}
      <p><strong>${escape(guidance)}</strong>${posted ? ' · ' + posted : ''}</p>
      ${detail ? `<p>${escape(detail)}</p>` : ''}
    </article>`;
  }
  const beijing = at => new Date(at + 8 * 3600000).toISOString().slice(11, 16);
  // 预报和建议按北京时间跨日，发布额度仍按巴黎日期核对。
  function displayTime(at, now) {
    const day = stamp => Math.floor((stamp + 8 * 3600000) / 86400000);
    return (day(at) > day(now) ? '次日 ' : '') + beijing(at);
  }
  function marketCard(state) {
    const slot = state.current;
    const future = state.forecast.map(hour => `<span data-level="${hour.level}">${displayTime(hour.start, state.now)} <b>${hour.label}</b></span>`).join('');
    return `<section class="pc-trade-intro" data-level="${slot.level}">
      <strong>市场${slot.label}${slot.golden ? ' · 黄金时段' : ''} · 匹配速度 ×${slot.speed}</strong>
      <p>北京时间 ${beijing(slot.start)}–${beijing(slot.end)} · 距切换 ${countdown(slot.end - state.now)}</p>
      <div class="pc-market-grid">${[1, 2, 3].map(n => `<span>${n} 格 <b>${pct(slot.rates[n])}</b></span>`).join('')}</div>
      <p>发布时看速度，匹配时看接取率，上限 95%。</p>
      <p><strong>未来六小时 · 北京时间</strong></p><div class="pc-market-grid">${future}</div>
    </section>`;
  }
  function planCard(row, state) {
    const best = root.PCG_TRADES.recommendation(row.wait, state.now, state.resetAt);
    const advice = best.at > state.now
      ? '建议 ' + displayTime(best.at, state.now) + ' 发布 · 预计 ' + pct(best.probability)
      : !row.affordable || !state.slots ? '当前仅供比较' : '建议现在发布';
    const min = state.now + row.wait.minMinutes * 60000, max = state.now + row.wait.maxMinutes * 60000;
    return `<article class="pc-trade-plan"><div class="pc-trade-pair"><strong>${monName(row.give)} → ${monName(row.want)}</strong><span class="pc-trade-rate">${pct(best.current)}<small>现在挂单</small></span></div>
      <div class="pc-trade-tags"><span>${names[row.tier]}</span><span>最多可补 ${row.gain}</span><span>${row.wait.bars} 格需求</span>${row.onlyCopy ? '<span class="pc-trade-caution">仅一只，谨慎换出</span>' : '<span>有多余精灵</span>'}</div>
      <p class="pc-market-tip">${advice}</p>
      <p>预计匹配 ${displayTime(min, state.now)}～${displayTime(max, state.now)} · ${minutes(row.wait.minMinutes)}～${minutes(row.wait.maxMinutes)}</p>
      <div class="pc-trade-fees"><span>每次发布手续费 <strong>${money(row.fee)} ₽</strong></span><span>当前余额最多支付 ${money(row.maxPaidPosts)} 次</span></div>
      ${!row.affordable ? '<p class="pc-trade-warning">当前钱包不足以支付一次发布费用。</p>' : ''}
      ${row.crossesReset ? '<p class="pc-trade-warning">可能跨巴黎午夜，仍归发布日，不占次日额度。</p>' : ''}
      ${row.rank || row.teamMember ? '<p class="pc-trade-warning">涉及已培养或队伍精灵，请先在游戏中确认。</p>' : ''}</article>`;
  }
  function render(state, view = 'all') {
    if (!state?.ready) return '<div class="pc-empty">尚未读取到存档，请刷新游戏页。</div>';
    const rows = view === 'all' ? state.rows : state.rows.filter(r => r.tier === Number(view));
    const priority = row => row.phase === 'due' ? 0 : row.state === 'returning' ? 1 : row.action === 'wait' ? 2 : 3;
    const offers = [...state.pending].sort((a, b) => priority(a) - priority(b) || (a.withdrawUntil || Infinity) - (b.withdrawUntil || Infinity));
    const resetPending = state.quotas.some(q => q.resetPending);
    return `${marketCard(state)}
      <section class="pc-trade-section"><h3>NPC 挂单 <span>北京时间 · ${offers.length} / ${root.PC_TRADE_DATA.world.OFFERS}</span></h3>${offers.map(row => pending(row, state.now)).join('') || '<div class="pc-trade-empty">暂无已挂报价</div>'}</section>
      <section class="pc-trade-section"><h3>今日闪光交换次数 <span>巴黎日期 ${escape(state.day)}</span></h3>
      ${resetPending ? '<p class="pc-trade-warning">等待游戏完成补偿重置，请打开交换页并等待保存。</p>' : ''}
      <div class="pc-trade-quotas">${state.quotas.map((q, i) => `<div><strong>${names[i]}</strong><b>${q.resetPending ? '待核对' : q.available}<small>可新挂</small></b><span>已结算 ${q.used} / ${q.cap}</span><span>今日挂单占位 ${q.reserved}</span></div>`).join('')}</div>
      <p class="pc-trade-muted">北京时间 ${displayTime(state.resetAt, state.now)} 重置 · 跨日成交计入发布日。</p></section>
      <section class="pc-trade-section"><h3>补图鉴方案 <span>按预期收益排序 · 北京时间</span></h3>
      <p class="pc-trade-muted">${state.giveCount} 只可换 · ${state.targetCount} 个目标 · 空位 ${state.slots}。每 10 分钟比较一次发布时间，最多预估 6 小时，限本发布日。</p>
      ${!state.slots ? '<div class="pc-trade-empty">挂单槽已满，请先在游戏中处理已有报价。</div>' : ''}
      ${rows.slice(0, 8).map(row => planCard(row, state)).join('') || '<div class="pc-trade-empty">暂无合适方案，请检查额度、可换闪光和普通图鉴。</div>'}</section>
      <p class="pc-trade-muted">NPC 挂单到期未成交，退费且不计次。手动撤回不退费。请在游戏内操作。</p>`;
  }
  // 原生报价条与结算浮层共用措辞，预测不能冒充已经成交。
  function notice(row) {
    const time = at => Number.isFinite(at) && at > 0 ? new Date(at).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    }) + '（北京时间）' : '待核对';
    if (row.phase === 'sending') return { kind: 'waiting', title: '火箭队提醒您，交换正在发布', detail: '' };
    if (row.state === 'accepted') return { kind: 'predicted', title: '火箭队提醒您，本次交换预计成功',
      detail: '预计成交时间：' + time(row.ready) };
    if (['returning', 'expired'].includes(row.state)) return { kind: 'returning', title: '火箭队提醒您，本次交换预计到期退回',
      detail: '预计退回时间：' + time(row.expires) };
    return { kind: 'waiting', title: row.state === 'quota' ? '火箭队提醒您，发布日交换次数不足' : '火箭队提醒您，本次交换结果待确认',
      detail: '' };
  }
  function outcomeNotice(event) {
    const give = (event.shiny ? '闪光' : '') + root.PCG_TRADES.name(event.give);
    const want = event.want ? (event.shiny ? '闪光' : '') + root.PCG_TRADES.name(event.want) : '未知精灵';
    return { kind: event.outcome,
      title: event.outcome === 'success' ? '火箭队提醒您，本次交换成功'
        : event.outcome === 'restored' ? '火箭队提醒您，精灵已退回或撤回' : '火箭队提醒您，交换结果待确认',
      detail: event.outcome === 'success' ? give + ' → ' + want
        : event.outcome === 'restored' ? give + ' 已回到背包，请在游戏中核对原因'
          : give + ' → ' + want + '：尚未读到完整结算数据，请查看游戏中的交换结果' };
  }
  root.PCG_TRADE_UI = { render, pending, pct, minutes, countdown, notice, outcomeNotice };
})(typeof window !== 'undefined' ? window : globalThis);
