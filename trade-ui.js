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
      <p>${escape(row.detail)}</p>${posted ? `<p>${posted}</p>` : ''}
      ${open ? `<div class="pc-trade-window" data-urgent="${deadline - now <= 60000}"><span>${returning ? '距到期退回' : '距预计匹配'}</span><b>${countdown(deadline - now)}</b></div><p class="pc-trade-deadline">${clock(deadline, true)}（本地时间），以游戏实际状态为准。</p>`
        : when ? `<div class="pc-trade-time">${when <= now ? returning ? '等待游戏退回' : '等待游戏结算' : '匹配 / 到期时间：' + clock(when, true)}</div>` : ''}
    </article>`;
  }
  function planCard(row) {
    return `<article class="pc-trade-plan"><div class="pc-trade-pair"><strong>${monName(row.give)} → ${monName(row.want)}</strong><span class="pc-trade-rate">${pct(row.probability)}<small>单次成交估算</small></span></div>
      <div class="pc-trade-tags"><span>${names[row.tier]}</span><span>最多可补 ${row.gain}</span><span>${row.wait.bars} 格需求</span>${row.onlyCopy ? '<span class="pc-trade-caution">仅一只，谨慎换出</span>' : '<span>优先多余精灵</span>'}</div>
      <p>接取概率 ${pct(row.acceptance)} · 预计匹配 ${minutes(row.wait.minMinutes)}～${minutes(row.wait.maxMinutes)}</p>
      <div class="pc-trade-fees"><span>每次发布手续费</span><strong>${money(row.fee)} ₽</strong></div>
      <p>当前余额最多支付 ${money(row.maxPaidPosts)} 次发布；无人接取到期退回不计次，但发布手续费不退。</p>
      ${row.averagePosts != null ? `<p>相同条件下，理论平均约 ${row.averagePosts.toFixed(1)} 次发布，手续费约 ${money(row.averageFee)} ₽。</p>` : ''}
      <p class="pc-trade-muted">以上为统计估算，不保证预算内成功；信号格表示需求与等待，不直接代表成功率。</p>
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
    return `<div class="pc-trade-intro"><strong>查看接取与到期状态，按发布日核对额度</strong><p>闪光挂单未被接取时保留到期，宝可梦退回且不计次。发布前显示概率；发布后仅分析本地 NPC 判定，无法预测真实玩家是否接单。</p></div>
      <section class="pc-trade-section"><h3>已发布状态 <span>${offers.length} / ${root.PC_TRADE_DATA.world.OFFERS}</span></h3>${offers.map(row => pending(row, state.now)).join('') || '<div class="pc-trade-empty">暂无已挂报价，请在游戏中手动发布后查看。</div>'}</section>
      <section class="pc-trade-section"><h3>今日闪光交换次数 <span>巴黎日期 ${escape(state.day)}</span></h3>
      ${resetPending ? '<p class="pc-trade-warning">等待游戏完成补偿重置：请打开游戏交换页并等待保存。下方仅显示已保存计数，方案暂不推荐；插件不会代替游戏重置。</p>' : ''}
      <div class="pc-trade-quotas">${state.quotas.map((q, i) => `<div><strong>${names[i]}</strong><b>${q.resetPending ? '待核对' : q.available}<small>可新挂</small></b><span>已结算 ${q.used} / ${q.cap}</span><span>今日挂单占位 ${q.reserved}</span><span>剩余额度 ${q.remaining}</span><small>单次接取 ${pct(state.odds[i].probability)}</small></div>`).join('')}</div>
      <p class="pc-trade-muted">只预留当前发布日的在挂额度；跨日成交仍归发布日，不占次日次数。旧挂单无发布日时按游戏当前日兼容。无人接取到期退回不计次，发布手续费不退。${clock(state.resetAt)} 巴黎日界（本地时间）。</p></section>
      <section class="pc-trade-section"><h3>发布前方案与费用 <span>按补图鉴收益优先</span></h3>
      <p class="pc-trade-muted">${state.giveCount} 只闪光备选 · ${state.targetCount} 个未收录目标 · 空余挂单槽 ${state.slots}。各方案供择一比较，不要同时换出同一只精灵。</p>
      ${!state.slots ? '<div class="pc-trade-empty">挂单槽已满，请先在游戏中处理已有报价。</div>' : ''}
      ${rows.slice(0, 8).map(planCard).join('') || '<div class="pc-trade-empty">暂无合适方案，请核对发布日额度、可换闪光、目标普通图鉴及游戏补偿保存状态。</div>'}</section>
      <div class="pc-trade-advice"><strong>手动处理建议</strong><ol><li>预计可匹配的挂单保留等待，到了时间在游戏中确认成交。</li><li>预计到期退回的挂单可以等自动归还，不需要为避免拒绝扣次而撤回。</li><li>如需释放挂单槽，可在游戏内手动撤回；重新发布会重新判定并再次收费，同一笔报价刷新不会重抽。</li></ol>
      <p>次数归发布日，未成交不计次；全部发布与撤回均由你在游戏内完成。规则快照：${escape(root.PC_TRADE_DATA.checkedAt)}。</p></div>`;
  }
  root.PCG_TRADE_UI = { render, pending, pct, minutes, countdown };
})(typeof window !== 'undefined' ? window : globalThis);
