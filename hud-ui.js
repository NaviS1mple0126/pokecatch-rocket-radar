// 展示函数只接收实际计算结果，不访问或修改游戏状态。
(function (root) {
  'use strict';
  const defaults = Object.freeze({ autoTrack: true, filterDex: true });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => Number(value).toLocaleString('en-US');
  const emblem = suffix => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="pc-badge-bg-${suffix}" cx=".75" cy=".15" r="1"><stop stop-color="#8e1520"/><stop offset=".52" stop-color="#230a10"/><stop offset="1" stop-color="#0d0b0d"/></radialGradient>
      <linearGradient id="pc-badge-gold-${suffix}" x1="20" y1="12" x2="105" y2="118" gradientUnits="userSpaceOnUse"><stop stop-color="#fff0c5"/><stop offset=".24" stop-color="#d39b59"/><stop offset=".48" stop-color="#fff1c9"/><stop offset=".72" stop-color="#8f4925"/><stop offset="1" stop-color="#e0b476"/></linearGradient>
      <linearGradient id="pc-badge-red-${suffix}" x1="28" y1="20" x2="95" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#ff6643"/><stop offset=".3" stop-color="#f72a1f"/><stop offset=".52" stop-color="#d60018"/><stop offset=".55" stop-color="#fa3827"/><stop offset="1" stop-color="#a90019"/></linearGradient>
    </defs>
    <rect x="3" y="3" width="122" height="122" rx="29" fill="url(#pc-badge-bg-${suffix})" stroke="url(#pc-badge-gold-${suffix})" stroke-width="2"/>
    <path d="M9 91 91 9h21L9 112Z" fill="#fc3440" opacity=".07"/>
    <path d="M35 24h35c22 0 34 11 34 29 0 13-7 22-19 26l22 31H81L61 82h-4v28H35V24Zm22 20v20h12c9 0 13-3 13-10s-4-10-13-10H57Z" fill="#080608" transform="translate(0 4)" stroke="#080608" stroke-width="7" stroke-linejoin="round"/>
    <path d="M32 20h35c22 0 34 11 34 29 0 13-7 22-19 26l22 31H78L58 78h-4v28H32V20Zm22 20v20h12c9 0 13-3 13-10s-4-10-13-10H54Z" fill="url(#pc-badge-red-${suffix})" fill-rule="evenodd" stroke="url(#pc-badge-gold-${suffix})" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M35 23h30c13 0 21 3 26 10M35 25v77" stroke="#ffddd0" stroke-opacity=".7" stroke-width="1.5" stroke-linecap="round"/>
    <path d="m30 12 2 8 8 2-8 2-2 8-2-8-8-2 8-2Z" fill="#fff3d6"/>
  </svg>`;
  const navIcons = {
    road: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 1v4m0 10v4M1 10h4m10 0h4"/><circle cx="10" cy="10" r="1.5"/></svg>',
    berry: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 7c-6-4-9 6-4 9 3 2 4 1 4 1s1 1 4-1c5-3 2-13-4-9Z"/><path d="M10 8c-1-4 1-6 5-6-1 4-3 5-5 5Z"/></svg>',
    trade: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 6h13l-3-3m4 11H4l3 3"/></svg>'
  };
  const markup = `
    <button type="button" id="pc-launcher" class="pc-launcher" aria-label="打开火箭队" aria-expanded="false" aria-controls="pc-panel" title="火箭队｜点击展开，拖动贴边">${emblem('launcher')}<span class="pc-launcher-dot" id="pc-launcher-dot"></span></button>
    <div id="pc-trade-toast-stack" class="pc-trade-toast-stack" role="status" aria-live="polite" aria-atomic="false"></div>
    <section class="pc-widget" id="pc-panel" aria-label="火箭队" hidden>
      <header class="pc-header" id="pc-header">
        <span class="pc-brand-icon">${emblem('header')}</span>
        <div class="pc-brand"><strong>火箭队</strong><span class="pc-brand-caption">作者 清明 · 锁定闪光</span></div>
        <span class="pc-version">${escape(root.chrome?.runtime?.getManifest?.().version || '')}</span>
        <button type="button" class="pc-panel-lock" id="pc-panel-lock" aria-pressed="true" aria-label="锁定面板" title="已锁定：点击外部保持展开，点击解锁">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="pc-lock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3"/><path class="pc-unlock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 8.7-1.6"/><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M12 14.5v2.5"/></svg>
        </button>
        <button type="button" id="pc-update-open" aria-controls="pc-release" aria-expanded="false" aria-label="插件更新" title="插件更新">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5"/>
          </svg>
        </button>
        <button type="button" class="pc-close" id="pc-close" aria-label="收起到侧边" title="收起到侧边">×</button>
      </header>
      <nav class="pc-nav" role="tablist" aria-label="助手功能">
        <button type="button" id="pc-tab-road" role="tab" aria-selected="true" aria-controls="pc-road-panel">${navIcons.road}<span>路闪追踪</span></button>
        <button type="button" id="pc-tab-berry" role="tab" aria-selected="false" aria-controls="pc-berry-panel">${navIcons.berry}<span>果子管理</span></button>
        <button type="button" id="pc-tab-trade" role="tab" aria-selected="false" aria-controls="pc-trade-panel">${navIcons.trade}<span>交换方案</span></button>
        <button type="button" id="pc-tab-offline" role="tab" aria-selected="false" aria-controls="pc-offline-panel">${navIcons.road}<span>离线神兽</span></button>
      </nav>
      <div id="pc-release" hidden>
        <section class="pc-update-card" role="dialog" aria-labelledby="pc-release-title">
          <div class="pc-update-head">
            <strong id="pc-release-title">插件更新</strong>
            <button type="button" id="pc-release-close" aria-label="关闭更新窗口">×</button>
          </div>
          <div class="pc-free-notice"><strong>本插件完全免费 · 请勿花钱购买</strong><span>作者声明：本插件由 清明 制作并免费发布。</span></div>
          <div class="pc-update-scroll">
            <div id="pc-update-info">
              <div class="pc-update-versions">
                <div>当前版本<strong id="pc-update-current"></strong></div><span aria-hidden="true">→</span>
                <div>最新版本<strong id="pc-update-latest">待检查</strong></div>
              </div>
              <div id="pc-update-status" role="status"></div>
              <div id="pc-update-time"></div>
              <div class="pc-update-actions">
                <button id="pc-update-check" type="button">检查更新</button>
                <button id="pc-release-go" type="button" class="pc-primary" disabled>一键安装</button>
              </div>
              <p id="pc-update-tip" hidden>请先结束离线预测。首次需选择插件目录，授权有效时直接安装。成功后会自动重载扩展并刷新本页。</p>
            </div>
            <div id="pc-update-reminder" hidden></div>
            <div id="pc-update-notes">
              <strong id="pc-notes-heading">本版更新内容</strong>
              <div id="pc-release-text"></div>
            </div>
          </div>
          <div class="pc-update-actions pc-update-foot">
            <a id="pc-update-download" target="_blank" rel="noopener noreferrer">发布页下载</a>
            <button type="button" id="pc-update-log">本版日志</button>
            <button type="button" id="pc-update-later" hidden>稍后提醒</button>
            <button type="button" id="pc-update-next" class="pc-primary">知道了</button>
          </div>
        </section>
      </div>
      <div class="pc-body" id="pc-body">
        <div id="pc-road-panel" role="tabpanel" aria-labelledby="pc-tab-road">
          <div class="pc-status-box" id="pc-status">正在读取预测…</div>
          <div id="pc-track" aria-live="polite"></div>
          <div class="pc-controls" aria-label="追踪选项">
            <label class="pc-label"><input type="checkbox" id="pc-auto-track"${defaults.autoTrack ? ' checked' : ''}><span class="pc-control-name">自动追踪</span><span class="pc-control-note">结算后续追</span></label>
            <label class="pc-label"><input type="checkbox" id="pc-filter-dex"${defaults.filterDex ? ' checked' : ''}><span class="pc-control-name">只看可补闪光图鉴</span><span class="pc-control-note">收益优先</span></label>
          </div>
          <section class="pc-candidates" aria-label="下次闪光候选">
            <div class="pc-list-title"><div><strong>候选精灵</strong><span>按补图鉴收益排序</span></div><span class="pc-count" id="pc-count">—</span></div>
            <div class="pc-list" id="pc-list">正在计算…</div>
          </section>
          <footer class="pc-footer"><details class="pc-help"><summary>概率与追踪说明 <span aria-hidden="true">⌄</span></summary><p>概率仅根据实际生效树果和目标地区图鉴计算。地区图鉴集齐 ×2 影响闪率，不增加捕获率。条件刷新时重新核对已选路线，暂停原因会保留显示；特殊事件和随机进化阶段仍可能改变结果。收起面板不停止已授权操作。</p></details><span class="pc-readonly"><i></i>正常按钮操作</span></footer>
        </div>
        <section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-tab-berry" hidden>
          <div class="pc-page-heading"><div><strong>果子与自动续吃</strong><p>当前背包库存与生效状态</p></div><span class="pc-count" id="pc-berry-count">未选择</span></div>
          <p class="pc-berry-note">无同类效果时使用 1 颗，到期后再续；同类只选一种，缺货等待补货。</p>
          <div class="pc-berry-list" id="pc-berry-list"></div>
          <div class="pc-berry-footer"><span id="pc-berry-message">读取背包中…</span><button type="button" id="pc-berry-stop">全部暂停</button></div>
        </section>
        <section id="pc-trade-panel" role="tabpanel" aria-labelledby="pc-tab-trade" hidden><div class="pc-trade-toolbar"><div class="pc-operation-banner"><span class="pc-operation-badge" aria-hidden="true">R</span><span>交换情报</span></div><label class="pc-trade-filter" for="pc-trade-tier" title="仅筛选发布前方案，已发布判定始终显示全部">方案<select id="pc-trade-tier" aria-label="补图鉴方案稀有度"><option value="all">全部</option><option value="0">普通</option><option value="1">较稀有</option><option value="2">稀有</option></select></label></div><div id="pc-trade-content">读取中…</div></section>
        <section id="pc-offline-panel" role="tabpanel" aria-labelledby="pc-tab-offline" hidden>
          <div class="pc-page-heading"><div><strong>离线神兽预测</strong><p>独立窗口 · 本地隔离副本</p></div></div>
          <p class="pc-offline-note">先正常联网准备队伍和路线，打开预测窗并等待规则准备完成，再手动关闭游戏标签，保留预测窗。</p>
          <p class="pc-offline-note">等待期间不要在其他标签或设备推进同一存档。查看结果后，手动重进游戏，由游戏正常结算。</p>
          <button type="button" id="pc-offline-open">打开独立预测窗</button>
          <button type="button" id="pc-offline-resume">恢复本页在线操作</button>
          <p id="pc-offline-message" class="pc-offline-note" role="status">打开后暂停进图和续吃。关闭预测窗或刷新游戏页后，按原设置自动恢复。</p>
        </section>
      </div>
    </section>`;
  function status({ base, gap, targetK, phase, tier, actual }) {
    const phaseLabel = { morning: '早晨', day: '白天', night: '夜晚' }[phase] || '';
    const bonus = actual ? `${escape(actual.regionLabel)} · 当前闪率 1/${number(actual.denominator)}<span class="pc-actual-detail">${escape(actual.shinyLabel)} · 地区图鉴 ×${actual.dexMult}</span><span class="pc-actual-detail">捕获：${escape(actual.captureLabel)}</span>` : '';
    return `<div class="pc-summary-top"><span>下次可用闪光</span><span class="pc-phase"><i></i>${phaseLabel}</span></div>
      <div class="pc-next"><strong>+${number(gap)}</strong><span>场遭遇</span><span class="pc-live-pill">实际加成</span></div>
      <div class="pc-tier">${bonus}</div>
      <div class="pc-k-values"><span>当前 k <b>${number(base)}</b></span><span>目标 k <b>${number(targetK)}</b></span></div>`;
  }
  function candidate(s, { hasShiny, chapter, need, active, pinned = false, state }) {
    const rateClass = s.captureChance >= 0.5 ? 'hi' : s.captureChance >= 0.2 ? 'mid' : 'lo';
    const dexLabel = hasShiny ? '闪光图鉴已收录' : '闪光图鉴未收录';
    const gain = s.shinyGain > 1 || hasShiny && s.shinyGain > 0 ? `<span class="pc-shiny-gain" title="沿最佳进化路径最多新增 ${s.shinyGain} 项闪光图鉴">可补 ${s.shinyGain}</span>` : '';
    const probability = s.probability < 1 ? `<span class="pc-probability" title="游戏随机决定进化阶段，此处为该阶段概率">候选 ${(s.probability * 100).toFixed(1)}%</span>` : '';
    const shiny = s.denominator ? `<span class="pc-shiny-odds" title="根据此路线实际生效的树果与地区图鉴">闪率 1/${number(s.denominator)}</span>` : '';
    const windowLabel = pinned && state === 'deferred' ? '<span class="pc-probability" title="接近目标时根据届时的时段与天气重新计算">临近核对路线</span>'
      : s.safe ? `<span class="pc-probability" title="已逐点验证入图序号并保留遭遇余量，仍需点击后复核">多落点 ${s.entries?.length || 0} 场</span>`
      : '<span class="pc-probability" title="单点或遭遇余量不足，自动换图会暂停">窄窗口</span>';
    const time = pinned ? ({ paused: '追踪已暂停', completed: '本次已结束', missed: '已错过进图', waiting: '已进图等待', settling: '等待战斗结算' }[state] || (state === 'deferred' ? '再遇 ' + number(need) + ' 场后复核' : '本次已选')) : need === 0 ? '现在进图' : '再遇 ' + number(need) + ' 场';
    return `<button type="button" class="pc-row${active ? ' active' : ''}" data-id="${s.id}" aria-pressed="${!!active}" data-pinned="${pinned}" aria-label="${escape(s.name)}，捕获概率 ${Math.round(s.captureChance * 100)}%，${dexLabel}">
      <span class="pc-rate ${rateClass}" title="${escape(s.captureLabel || '按当前生效捕获加成计算')}"><strong>${Math.round(s.captureChance * 100)}<small>%</small></strong><span>捕获率</span></span>
      <span class="pc-row-main"><span class="pc-row-name" title="${escape(s.name)}">${escape(s.name)}</span>
      <span class="pc-row-badges">${gain}${probability}${shiny}${windowLabel}</span>
      <span class="pc-row-meta"><span class="pc-row-place" title="${escape(chapter)}">${escape(chapter)}</span><span class="pc-row-time">${time}</span></span></span>
      <span class="pc-row-indicators"><span class="pc-choice" title="${active ? '当前追踪目标' : '点击选择追踪'}" aria-hidden="true">${active ? '✓' : ''}</span><span class="pc-dex-icon ${hasShiny ? 'have' : 'missing'}" title="${dexLabel}" aria-hidden="true">${hasShiny ? '✓' : '◇'}</span></span></button>`;
  }
  function tracking(target) {
    if (!target) return '<div class="pc-track-idle"><span class="pc-track-symbol" aria-hidden="true">◎</span><div><strong>选择一只精灵，开始追踪</strong><span>点击下方候选，规划本次闪光</span></div></div>';
    const states = { pending: '追踪中', ready: '准备进图', deferred: '目标暂存', waiting: '已进图', settling: '等待结算', missed: '已错过', paused: '已暂停', completed: '已结束' };
    return `<div class="pc-track-card" data-state="${escape(target.state)}"><div class="pc-track-heading"><span class="pc-mission-insignia" aria-hidden="true">R</span><strong title="${escape(target.name)}">${escape(target.name)}</strong><span>${states[target.state] || '追踪中'}</span></div><p>${escape(target.message)}</p></div>`;
  }
  root.PCG_HUD_UI = { defaults, emblem, markup, status, candidate, tracking };
})(typeof window !== 'undefined' ? window : globalThis);
