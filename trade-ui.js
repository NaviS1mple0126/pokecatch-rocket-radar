// 只展示本地挂单状态与手动建议，不调用任何发布、撤回或交易接口。
(function (root) {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const names = ['普通', '较稀有', '稀有'];
  const pct = n => (n * 100).toFixed(1).replace(/\.0$/, '') + '%';
  const money = n => Math.ceil(Number(n) || 0).toLocaleString('en-US');
  const minutes = n => n >= 60 ? Math.floor(n / 60) + '小时' + (Math.round(n % 60) ? Math.round(n % 60) + '分' : '') : Math.max(1, Math.round(n)) + '分钟';
  const clock = (at, seconds = false) => new Date(at).toLocaleString('zh-CN', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), hour12: false
  });
  const monName = id => escape(root.PCG_TRADES.name(id));
  function countdown(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function pending(row, now) {
    const deadline = row.withdrawUntil || 0, due = deadline > 0 && now >= deadline;
    const open = !!row.withdrawWindowOpen && deadline > now;
    const returning = ['returning', 'expired'].includes(row.state);
    const action = due ? 'settle' : row.action || 'review';
    const titles = { return: '等待到期退回，或手动释放挂单槽', wait: '建议保留，等待匹配',
      settle: returning ? '到期已到，请确认退回' : '时间已到，先确认结算', review: '请在游戏中核对' };
    const guidance = due && row.phase !== 'due' ? returning ? '已到期，请在游戏中确认宝可梦归还；未成交退回不计次。'
      : '已到预计匹配时间，请在游戏中确认结算。' : row.guidance || '等待读取完整报价。';
    const posted = row.shiny && row.postedDay ? `发布日：${escape(row.postedDay)}（巴黎日期）${row.legacyDay ? ' · 旧挂单缺少日期，按游戏当前日兼容' : ''}` : '';
    const when = row.withdrawUntil || row.ready || row.expires;
    return `<article class="pc-trade-offer" data-result="${escape(row.state)}" data-phase="${escape(row.phase || 'unknown')}">
      <div class="pc-trade-pair"><strong>${monName(row.give)} → ${row.mystery && !row.want ? '未知闪光' : monName(row.want)}</strong><span class="pc-trade-result">${escape(row.result)}</span></div>
      <div class="pc-trade-decision"><strong>${titles[action] || titles.review}</strong><p>${escape(guidance)}</p></div>
      ${row.market ? `<p>匹配时刻 ${beijing(row.ready)}（北京） · ${row.market.label} · 接取阈值 ${pct(row.threshold)}</p>` : ''}
      <p>${escape(row.detail)}</p>${posted ? `<p>${posted}</p>` : ''}
      ${open ? `<div class="pc-trade-window" data-urgent="${deadline - now <= 60000}"><span>${returning ? '距到期退回' : '距预计匹配'}</span><b>${countdown(deadline - now)}</b></div><p class="pc-trade-deadline">${clock(deadline, true)}（本地时间），以游戏实际状态为准。</p>`
        : when ? `<div class="pc-trade-time">${when <= now ? returning ? '等待游戏退回' : '等待游戏结算' : '匹配 / 到期时间：' + clock(when, true)}</div>` : ''}
    </article>`;
  }
  const beijing = at => new Date(at + 8 * 3600000).toISOString().slice(11, 16);
  function marketCard(state) {
    const slot = state.current;
    const future = state.forecast.map(hour => `<span data-level="${hour.level}">${beijing(hour.start)} <b>${hour.label}</b></span>`).join('');
    return `<section class="pc-trade-intro" data-level="${slot.level}">
      <strong>市场${slot.label}${slot.golden ? ' · 黄金时段' : ''}　等待速度 ×${slot.speed}</strong>
      <p>北京时间 ${beijing(slot.start)}–${beijing(slot.end)} · 距切换 ${countdown(slot.end - state.now)}</p>
      <div class="pc-market-grid">${[1, 2, 3].map(n => `<span>${n} 格 <b>${pct(slot.rates[n])}</b></span>`).join('')}</div>
      <p>以上为本小时匹配的闪光接取率。发布时决定等待速度，匹配时决定接取率，最高 95%。</p>
      <p><strong>未来六小时 · 北京时间</strong></p><div class="pc-market-grid">${future}</div>
    </section>`;
  }
  function planCard(row, state) {
    const best = root.PCG_TRADES.recommendation(row.wait, state.now, state.resetAt);
    const advice = best.at > state.now
      ? '建议北京时间 ' + beijing(best.at) + ' 发布，预计接取率 ' + pct(best.probability)
      : '按当前估算，稍后发布没有更高接取率';
    const min = state.now + row.wait.minMinutes * 60000, max = state.now + row.wait.maxMinutes * 60000;
    return `<article class="pc-trade-plan"><div class="pc-trade-pair"><strong>${monName(row.give)} → ${monName(row.want)}</strong><span class="pc-trade-rate">${pct(best.current)}<small>现在发布接取率</small></span></div>
      <div class="pc-trade-tags"><span>${names[row.tier]}</span><span>最多可补 ${row.gain}</span><span>${row.wait.bars} 格需求</span>${row.onlyCopy ? '<span class="pc-trade-caution">仅一只，谨慎换出</span>' : '<span>优先多余精灵</span>'}</div>
      <p class="pc-market-tip">${advice}</p>
      <p>现在挂单预计于 ${beijing(min)}～${beijing(max)}（北京）匹配，等待 ${minutes(row.wait.minMinutes)}～${minutes(row.wait.maxMinutes)}。</p>
      <div class="pc-trade-fees"><span>每次发布手续费</span><strong>${money(row.fee)} ₽</strong></div>
      <p>当前余额最多支付 ${money(row.maxPaidPosts)} 次发布（未计退款）。无人接取，等到期可退费。</p>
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
      <section class="pc-trade-section"><h3>已发布状态 <span>${offers.length} / ${root.PC_TRADE_DATA.world.OFFERS}</span></h3>${offers.map(row => pending(row, state.now)).join('') || '<div class="pc-trade-empty">暂无已挂报价，请在游戏中手动发布后查看。</div>'}</section>
      <section class="pc-trade-section"><h3>今日闪光交换次数 <span>巴黎日期 ${escape(state.day)}</span></h3>
      ${resetPending ? '<p class="pc-trade-warning">等待游戏完成补偿重置：请打开游戏交换页并等待保存。下方仅显示已保存计数，方案暂不推荐；插件不会代替游戏重置。</p>' : ''}
      <div class="pc-trade-quotas">${state.quotas.map((q, i) => `<div><strong>${names[i]}</strong><b>${q.resetPending ? '待核对' : q.available}<small>可新挂</small></b><span>已结算 ${q.used} / ${q.cap}</span><span>今日挂单占位 ${q.reserved}</span><span>剩余额度 ${q.remaining}</span></div>`).join('')}</div>
      <p class="pc-trade-muted">只预留当前发布日的在挂额度；跨日成交仍归发布日，不占次日次数。旧挂单无发布日时按游戏当前日兼容。无人接取到期退回不计次，已记录的发布费随精灵退还。${clock(state.resetAt)} 巴黎日界（本地时间）。</p></section>
      <section class="pc-trade-section"><h3>发布前方案与费用 <span>按补图鉴收益优先</span></h3>
      <p class="pc-trade-muted">${state.giveCount} 只闪光备选 · ${state.targetCount} 个未收录目标 · 空余挂单槽 ${state.slots}。比较现在与未来六小时内每十分钟的发布机会，最多算到巴黎日界。估算已计入等待波动和跨整点热度。</p>
      ${!state.slots ? '<div class="pc-trade-empty">挂单槽已满，请先在游戏中处理已有报价。</div>' : ''}
      ${rows.slice(0, 8).map(row => planCard(row, state)).join('') || '<div class="pc-trade-empty">暂无合适方案，请核对发布日额度、可换闪光、目标普通图鉴及游戏补偿保存状态。</div>'}</section>
      <div class="pc-trade-advice"><strong>挂单建议</strong><ol><li>预计可匹配的挂单建议保留，到时在游戏内确认成交。</li><li>无人接取建议等到期，已发布的 NPC 挂单手动撤回不退费。</li><li>仅估算本地 NPC 挂单，真实玩家是否接单由对方决定。</li></ol>
      <p>次数归发布日，未成交不计次；全部发布与撤回均由你在游戏内完成。规则快照：${escape(root.PC_TRADE_DATA.checkedAt)}。</p></div>`;
  }
  root.PCG_TRADE_UI = { render, pending, pct, minutes, countdown };
})(typeof window !== 'undefined' ? window : globalThis);
