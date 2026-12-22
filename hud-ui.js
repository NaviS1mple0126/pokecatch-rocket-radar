// 展示函数只接收实际计算结果，不访问或修改游戏状态。
(function (root) {
  'use strict';
  const defaults = Object.freeze({ autoTrack: true, filterDex: true });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => Number(value).toLocaleString('en-US');
  const rarityLabels = { common: '普通', uncommon: '少见', rare: '稀有', legendary: '传说／幻兽', unknown: '未分类' };
  const rarityRank = { legendary: 4, rare: 3, uncommon: 2, common: 1 };
  function rarity(id) {
    const tiers = root.PC_ENCOUNTER_DATA?.tiers || {};
    const key = tiers[id] || tiers[root.PCG_ENCOUNTERS?.baseOf(id)];
    return rarityLabels[key] ? key : 'unknown';
  }
  function filterCandidates(rows, { name = '', tier = 'all' } = {}) {
    const query = String(name).normalize('NFKC').trim().toLocaleLowerCase();
    return rows.filter(row => (tier === 'all' || rarity(row.id) === tier) &&
      (!query || String(row.name || '').normalize('NFKC').toLocaleLowerCase().includes(query)));
  }
  function sortCandidates(rows, mode = 'dex') {
    const byDex = (a, b) =>
      b.shinyPriority - a.shinyPriority ||
      b.shinyGain - a.shinyGain ||
      b.captureChance - a.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    const rank = row => rarityRank[rarity(row.id)] || 0;
    const byRarity = (a, b) =>
      rank(b) - rank(a) ||
      (b.captureOutcome?.weight || 0) - (a.captureOutcome?.weight || 0) ||
      a.captureChance - b.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    return [...rows].sort(mode === 'rarity' ? byRarity : byDex);
  }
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
      <nav class="pc-nav" id="pc-nav" role="tablist" aria-label="助手功能">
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
      <div id="pc-offline-guide" class="pc-guide-overlay" hidden>
        <section class="pc-guide-card" role="dialog" aria-labelledby="pc-offline-guide-title" aria-describedby="pc-offline-guide-summary">
          <header class="pc-guide-head"><div><span>火箭队 · 操作手册</span><h2 id="pc-offline-guide-title">离线神兽怎么用</h2></div><button type="button" id="pc-offline-guide-close" aria-label="关闭使用手册">×</button></header>
          <div class="pc-guide-scroll" id="pc-offline-guide-scroll">
            <p class="pc-guide-summary" id="pc-offline-guide-summary">先准备，再选手动预测或全自动：手动保留预测窗并手动结算；全自动自动离开、离线模拟、到点自动继续（可重抽）。</p>
            <ol class="pc-guide-steps">
              <li><strong>联网准备好游戏</strong><p>在游戏里进入要刷的神兽区域，配好队伍和捕获设置，确认所需树果已实际生效。处理礼物、奖励和其他待选弹窗，确认游戏可以正常推进。</p></li>
              <li><strong>打开独立预测窗，等规则准备好</strong><p>点击“打开独立预测窗”。暂时保留游戏标签，直到预测窗提示“规则已准备，请关闭游戏标签并保留本窗”。浏览器若拦截弹窗，请允许本网站弹出窗口。</p></li>
              <li><strong>关闭游戏标签，保留预测窗</strong><p>手动关闭正在推进这份存档的游戏标签，其他同存档游戏标签也要关闭。不要关闭预测窗或退出浏览器；不需要禁用网络。等待期间不要在其他标签或设备继续玩同一存档。</p></li>
              <li><strong>等待计算，读懂结果</strong><p>游戏关闭后，快照连续稳定 15 秒才开始计算。插件运行两份本地副本，展示首次捕获的离线时间区间；这个区间不是计算需要等待的时长。</p><p>两份都记录到时，可参考卡片给出的日期时间，在该时刻之后手动重进。只有一份记录到时，暂不给出重进时刻。<b>2/2 是样本记录，不代表 100% 捕获成功。</b></p></li>
              <li><strong>到参考时间后，手动重进游戏</strong><p>用浏览器重新打开游戏官网，等待游戏正常完成离线结算，再查看实际捕获与图鉴。预测结果不会写回真实存档；实际结算可能与副本不同。</p></li>
            </ol>
            <section class="pc-guide-details" aria-label="结果与常见问题">
              <h3>常见问题</h3>
              <details><summary>“首次成功捕获神兽后停止”是什么？</summary><p>只让计算副本在首次成功捕获神兽后结束。取消勾选会继续模拟可用范围；它不会暂停或替你操作真实游戏。</p></details>
              <details><summary>“离线神兽全自动”是什么？</summary><p>检测到神兽捕获战后，自动离开游戏并离线模拟，到点自动点击原生“继续”结算；预测超过阈值自动重抽，超过上限后按当前结果结算。阈值和上限可在离线神兽页设置。全自动期间与路闪进图/垫步/续吃互斥，页面右上角会显示当前阶段与倒计时。</p></details>
              <details><summary>为什么没有结果，或提示没有战斗？</summary><p>未记录捕获不等于没有遭遇。请检查区域、队伍、捕获设置，以及游戏是否暂停或卡在待选奖励。需要改变配置时，先回游戏调整，再重新准备预测。</p></details>
              <details><summary>在抓异色神兽，为什么只列出普通闪光？</summary><p>先看预测窗的“快照目标”和阶段。异色挑战与异色捕获是两个阶段，挑战胜利不等于捕获；原生离线可能退出挑战区域、回普通章节。结果会分别说明两份副本是否仍在目标区域、已退出、等待选择或捕获成功。目标或阶段与游戏画面不一致时，回游戏确认进入捕获阶段并等待保存，再重新准备预测。</p></details>
              <details><summary>白屏、规则未准备或兼容核对失败怎么办？</summary><p>不要先关游戏标签。确认已允许弹窗；若仍白屏，关闭预测窗，重新加载扩展并刷新游戏后再打开。规则核对失败时按提示处理，旧结果不能继续作为依据。</p></details>
              <details><summary>为什么预测不到完整 8 小时？</summary><p>范围最多 8 小时，同时受游戏离线上限和已缓存的巴黎日期限制。接近日界会缩短范围；跨日或快照已变化时，需要重新准备并计算。</p></details>
              <details><summary>“重新计算”“停止预测”和“恢复本页在线操作”有什么区别？</summary><p>“重新计算”重新核对规则并运行副本；“停止预测”停止计算副本。游戏页的“恢复在线操作”仅解除本插件在该页的进图、续吃暂停，不负责联网，也不会代替游戏结算。仍在离线预测时请继续保留独立预测窗，避免推进真实存档。</p></details>
            </section>
          </div>
          <footer class="pc-guide-foot"><span>以游戏实际结算为准</span><button type="button" id="pc-offline-guide-done">我知道了</button></footer>
        </section>
      </div>
      <div class="pc-body" id="pc-body">
        <div id="pc-road-panel" role="tabpanel" aria-labelledby="pc-tab-road">
          <div class="pc-status-box" id="pc-status">正在读取预测…</div>
          <div id="pc-track" aria-live="polite"></div>
          <div class="pc-controls" aria-label="追踪选项">
            <label class="pc-label" title="自动进图追踪，结算后继续追踪下一轮"><input type="checkbox" id="pc-auto-track"${defaults.autoTrack ? ' checked' : ''}><span class="pc-control-name">自动追踪</span></label>
            <label class="pc-label" title="只显示可补充闪光图鉴的候选，按补图鉴收益排序"><input type="checkbox" id="pc-filter-dex"${defaults.filterDex ? ' checked' : ''}><span class="pc-control-name">只看可补图鉴</span></label>
            <label class="pc-label" title="按所选策略垫步，速度优先实测比较不同循环，临近目标交回精准追踪"><input type="checkbox" id="pc-fast-padding"><span class="pc-control-name">自动垫步</span></label>
            <label class="pc-label" title="临近目标 K 时自动吃与该目标稀有度（或补图鉴）对应的果子，默认关闭"><input type="checkbox" id="pc-track-berry"><span class="pc-control-name">目标吃果</span></label>
          <details class="pc-padding-options" id="pc-padding-options">
            <summary>策略<span id="pc-padding-mode-label">速度优先 · 实测比较</span></summary>
            <div class="pc-padding-fields">
              <label>策略<select id="pc-padding-mode"><option value="speed">速度优先 · 实测比较</option><option value="income">收益优先 · 保持当前图</option><option value="custom">指定地图循环</option></select></label>
              <label id="pc-padding-chapter-field" hidden>地图<select id="pc-padding-chapter"><option value="-1">请选择已解锁地图</option></select></label>
              <label id="pc-padding-cutoff-field" hidden>重开时机<select id="pc-padding-cutoff"><option value="grass">草段结算后</option><option value="items">草段与道具房结束后</option></select></label>
              <p id="pc-padding-tip">收益优先保持当前图正常挂机；临近闪点自动切换。开启上方“自动垫步”后执行。</p>
              <p id="pc-padding-measure">等待读取自动垫步执行状态</p>
              <p id="pc-padding-compare">速度优先默认刷开头连续草段，可比较完整草段；至少两轮、六次有效遭遇及15秒后比较。</p>
            </div>
          </details>
          </div>
          <div class="pc-road-progress" role="status"><span id="pc-pace">正在采样实际遭遇速度</span><span id="pc-padding-status">未开启快速垫步</span></div>
          <p id="pc-capture-last" class="pc-capture-last" role="status"></p>
          <section class="pc-candidates" aria-label="下次闪光候选">
            <div class="pc-list-title"><div><strong>候选精灵</strong><span id="pc-road-sort-label">按补图鉴收益优先</span></div><span class="pc-count" id="pc-count">—</span></div>
            <div class="pc-candidate-filters" aria-label="候选列表筛选">
              <select id="pc-road-sort" aria-label="候选排序方式" title="高稀有度且可捕获的候选排前面"><option value="dex">补图鉴收益优先</option><option value="rarity">高稀有度可捕获优先</option></select>
              <select id="pc-road-rarity" aria-label="按稀有度筛选"><option value="all">全部</option><option value="common">普通</option><option value="uncommon">少见</option><option value="rare">稀有</option></select>
              <input id="pc-road-search" type="search" maxlength="80" placeholder="搜索精灵名称" aria-label="按精灵名称筛选" autocomplete="off">
              <button type="button" id="pc-road-filter-clear" title="清空名称和稀有度筛选" aria-label="清空候选筛选">重置</button>
            </div>
            <div class="pc-list" id="pc-list">正在计算…</div>
          </section>
          <footer class="pc-footer"><details class="pc-help"><summary>捕获与追踪说明 <span aria-hidden="true">⌄</span></summary><p>普通野怪 K 全地图共用。“最近闪点”按当前地区图鉴和实际树果加成计算；候选目标可能更远，途中仍可出现其他闪光。单次捕获结论按账号、目标 K、物种和实际加成核对，须先战胜、开启相应捕获偏好且有容量；转糖与特殊捕获另算。随机进化阶段单独展示。自动垫步默认关闭，收益优先保持当前图；速度优先正常测图，指定地图可保留道具房，临近目标提前交接。</p><p>等待自动恢复：战斗、奖励、弹窗、续果、实时数据暂缺；回前台后重新复核。天气、时段、加成或路线失效时优先重规划同物种，再按补图鉴收益选择安全目标；无安全路线继续等待，错过本轮则结算后续追。换号、真实回退、外部换图或节点重置、进图结果不明需重新选择目标。手动关闭自动追踪或保持离线预测期间不自动启用；关闭自动垫步仍继续精确追踪。收起面板不停止已授权操作。</p></details><span class="pc-readonly"><i></i>正常按钮操作</span></footer>
        </div>
        <section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-tab-berry" hidden>
          <div class="pc-page-heading"><div><strong>果子与自动续吃</strong><p>当前背包库存与生效状态</p></div><span class="pc-count" id="pc-berry-count">未选择</span></div>
          <p class="pc-berry-note">无同类效果时使用 1 颗，到期后再续；同类只选一种，缺货等待补货。</p>
          <div class="pc-berry-list" id="pc-berry-list"></div>
          <div class="pc-berry-footer"><span id="pc-berry-message">读取背包中…</span><button type="button" id="pc-berry-stop">全部暂停</button></div>
        </section>
        <section id="pc-trade-panel" role="tabpanel" aria-labelledby="pc-tab-trade" hidden><div class="pc-trade-toolbar"><div class="pc-operation-banner"><span class="pc-operation-badge" aria-hidden="true">R</span><span>交换情报</span></div><label class="pc-trade-filter" for="pc-trade-tier" title="仅筛选发布前方案，已发布判定始终显示全部">方案<select id="pc-trade-tier" aria-label="补图鉴方案稀有度"><option value="all">全部</option><option value="0">普通</option><option value="1">少见</option><option value="2">稀有</option></select></label></div><div id="pc-trade-content">读取中…</div></section>
        <section id="pc-offline-panel" role="tabpanel" aria-labelledby="pc-tab-offline" hidden>
          <div class="pc-page-heading"><div><strong>离线神兽</strong><p>独立预测 · 自动抓取</p></div><button type="button" id="pc-offline-guide-open" aria-haspopup="dialog" aria-controls="pc-offline-guide" aria-expanded="false">使用手册</button></div>
          <div class="pc-offline-tabs" role="tablist" aria-label="离线模式">
            <button type="button" id="pc-offline-tab-manual" class="pc-offline-tab on" role="tab" aria-selected="true">手动预测</button>
            <button type="button" id="pc-offline-tab-auto" class="pc-offline-tab" role="tab" aria-selected="false">自动抓取</button>
          </div>
          <div id="pc-offline-manual-view">
            <p class="pc-offline-note">手动预测：打开独立预测窗，等规则准备好后关闭游戏标签、保留预测窗，到点后手动重进结算。</p>
            <div class="pc-offline-actions"><button type="button" id="pc-offline-open">打开独立预测窗</button><button type="button" id="pc-offline-resume">恢复在线操作</button></div>
          </div>
          <div id="pc-offline-auto-view" hidden>
            <p class="pc-offline-risk">⚠ 自动抓取会模拟点击游戏按钮、频繁刷新与结算，可能被游戏判定为异常操作，风险请自行承担。</p>
            <section class="pc-auto-card pc-offline-mode" aria-label="自动抓取控制">
              <div class="pc-auto-heading"><strong>当前神兽自动抓取</strong><span id="pc-auto-state" class="pc-auto-state">未启用</span></div>
              <p class="pc-auto-copy">先进入神兽捕获战，再开启自动抓取。自动预测、重抽并继续结算。</p>
              <label class="pc-label" title="自动版使用 Worker 引擎，检测到神兽捕获战后自动离开、离线模拟、到点自动点击原生“继续”结算；预测过慢自动重抽"><input type="checkbox" id="pc-offline-auto-v2"><span class="pc-control-name">启用自动抓取</span></label>
              <div class="pc-offline-auto-fields">
                <label><span>重抽阈值</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-cut" min="1" max="120" step="1" value="8"> 分钟</span></label>
                <label><span>重抽上限</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-limit" min="0" max="500" step="1" value="100"> 次</span></label>
              </div>
              <p class="pc-auto-help">预计耗时超过阈值时重抽；达到次数上限后停止。</p>
            </section>
            <section class="pc-auto-card pc-offline-catchable" aria-label="批量扫荡">
              <div class="pc-auto-heading"><strong>批量扫荡</strong><span id="pc-sweep-count" class="pc-auto-state">未选择目标</span></div>
              <p class="pc-auto-copy">选择当前可抓的神兽，按顺序配队、进图并自动抓取。</p>
              <div class="pc-offline-winrate-row" id="pc-offline-winrate-group" role="radiogroup" aria-label="最低胜率阈值">
                <span class="pc-offline-winrate-label">配队最低胜率</span>
                <button type="button" class="pc-winrate-btn" data-winrate="50" aria-pressed="false">≥ 50%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="75" aria-pressed="true">≥ 75%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="90" aria-pressed="false">≥ 90%</button>
              </div>
              <div class="pc-offline-catchable-head">
                <strong>扫荡目标</strong>
                <button type="button" id="pc-offline-sweep-all">全选</button>
                <button type="button" id="pc-offline-sweep-clear">清空</button>
                <button type="button" id="pc-offline-list-refresh">刷新列表</button>
              </div>
              <div id="pc-offline-catchable-list" class="pc-offline-catchable-list">先刷新列表，再选择当前可抓的目标。</div>
              <div class="pc-auto-action"><button type="button" id="pc-offline-sweep" class="primary" disabled>请先勾选扫荡目标</button></div>
            </section>
          </div>
          <p id="pc-offline-message" class="pc-offline-note" role="status">打开预测窗或全自动后暂停本页进图和续吃；关闭预测窗或刷新游戏页后恢复。</p>
        </section>
      </div>
    </section>`;
  function status({ base, gap, targetK, phase, tier, actual, nearestGap = gap }) {
    const phaseLabel = { morning: '早晨', day: '白天', night: '夜晚' }[phase] || '';
    const bonus = actual ? `<span>${escape(actual.regionLabel)} · 当前闪率 1/${number(actual.denominator)}</span><span>${escape(actual.shinyLabel)} · 地区图鉴 ×${actual.dexMult}</span><span>捕获：${escape(actual.captureLabel)}</span>` : '';
    const nearest = Number.isFinite(nearestGap) ? `<strong>+${number(nearestGap)}</strong><span>场</span>` : '<span>暂无可核对闪点</span>';
    return `<div class="pc-summary-top"><div class="pc-next" title="普通野怪K全地图共用；此处按当前地区图鉴和实际树果加成显示最近普通野外闪点，与候选目标分别计算"><span>最近闪点（当前加成）</span>${nearest}</div><span class="pc-phase"><i></i>${phaseLabel}</span></div>
      <div class="pc-k-values"><span>当前 k <b>${number(base)}</b></span><span title="下方候选列表对应的目标，可能跳过途中其他闪光">候选目标 k <b>${number(targetK)}</b>（+${number(gap)} 场）</span></div>
      <div class="pc-tier" aria-label="当前实际加成">${bonus}</div>`;
  }
  function candidate(s, { hasShiny, chapter, need, active, pinned = false, state }) {
    const outcome = s.captureOutcome || { state: 'unknown', label: '待核对', reason: '单次捕获条件尚未核对' };
    const provisional = pinned && state === 'deferred';
    const rateClass = provisional ? 'mid' : outcome.state === 'catch' ? 'hi' : outcome.state === 'flee' ? 'lo' : 'mid';
    const dexLabel = hasShiny ? '闪光图鉴已收录' : '闪光图鉴未收录';
    const gain = s.shinyGain > 1 || hasShiny && s.shinyGain > 0 ? `<span class="pc-shiny-gain" title="沿最佳进化路径最多新增 ${s.shinyGain} 项闪光图鉴">可补 ${s.shinyGain}</span>` : '';
    const probability = s.probability < 1 ? `<span class="pc-probability" title="游戏随机决定进化阶段，此处为该阶段概率">候选 ${(s.probability * 100).toFixed(1)}%</span>` : '';
    const stages = (s.stageCandidates || []).filter(p => p.probability > 0);
    const familyText = stages.length > 1 ? stages.map(p => `${root.PC_DATA[p.id]?.n || '#' + p.id} ${(p.probability * 100).toFixed(1)}%${p.veiled ? '（暂不可捕获）' : ''}`).join(' / ') : '';
    const family = familyText ? `<span class="pc-row-family" title="当前路线家族候选：${escape(familyText)}。进化阶段随机，捕获结论仅对实际出现的阶段适用。">${s.deferred ? '当前家族候选（临近复核）' : '家族候选'}：${escape(familyText)}</span>` : '';
    const shiny = s.denominator ? `<span class="pc-shiny-odds" title="根据此路线实际生效的树果与地区图鉴">闪率 1/${number(s.denominator)}</span>` : '';
    const rarityBadge = `<span class="pc-probability">${rarityLabels[rarity(s.id)]}</span>`;
    const windowLabel = pinned && state === 'deferred' ? '<span class="pc-probability" title="接近目标时根据届时的时段与天气重新计算">临近核对路线</span>'
      : s.safe ? `<span class="pc-probability" title="已逐点验证入图序号并保留遭遇余量，仍需点击后复核">多落点 ${s.entries?.length || 0} 场</span>`
      : '<span class="pc-probability" title="单点或遭遇余量不足，自动换图会暂停">窄窗口</span>';
    const time = pinned ? ({ paused: '追踪已暂停', holding: '等待自动恢复', completed: '本次已结束', missed: '已错过进图', waiting: '已进图等待', settling: '等待战斗结算' }[state] || (state === 'deferred' ? '再遇 ' + number(need) + ' 场后复核' : '本次已选')) : need === 0 ? '现在进图' : '再遇 ' + number(need) + ' 场';
    return `<button type="button" class="pc-row${active ? ' active' : ''}" data-id="${s.id}" aria-pressed="${!!active}" data-pinned="${pinned}" aria-label="${escape(s.name)}，预计${escape(outcome.label)}，${dexLabel}${familyText ? '，家族候选：' + escape(familyText) + '，进化阶段随机' : ''}">
      <span class="pc-rate pc-capture-result ${rateClass}" title="${escape(outcome.reason)}"><strong>${escape(outcome.label)}</strong><span>${provisional ? '临近复核' : '本次预计'}</span></span>
      <span class="pc-row-main"><span class="pc-row-name" title="${escape(s.name)}">${escape(s.name)}</span>
      <span class="pc-row-badges">${gain}${probability}${rarityBadge}${shiny}${windowLabel}</span>${family}
      ${outcome.note ? `<span class="pc-row-capture-note">${escape(outcome.note)}${provisional ? ' · 按当前加成' : ''}</span>` : ''}
      <span class="pc-row-meta"><span class="pc-row-place" title="${escape(chapter)}">${escape(chapter)}</span><span class="pc-row-time">${time}</span></span></span>
      <span class="pc-row-indicators"><span class="pc-choice" title="${active ? '当前追踪目标' : '点击选择追踪'}" aria-hidden="true">${active ? '✓' : ''}</span><span class="pc-dex-icon ${hasShiny ? 'have' : 'missing'}" title="${dexLabel}" aria-hidden="true">${hasShiny ? '✓' : '◇'}</span></span></button>`;
  }
  function tracking(target) {
    if (!target) return '<div class="pc-track-idle"><span class="pc-track-symbol" aria-hidden="true">◎</span><div><strong>选择一只精灵，开始追踪</strong><span>点击下方候选，规划本次闪光</span></div></div>';
    const states = { pending: '追踪中', ready: '准备进图', deferred: '目标暂存', holding: '等待恢复', waiting: '已进图', settling: '等待结算', missed: '已错过', paused: '已暂停', completed: '已结束' };
    return `<div class="pc-track-card" data-state="${escape(target.state)}"><div class="pc-track-heading"><span class="pc-mission-insignia" aria-hidden="true">R</span><strong title="${escape(target.name)}">${escape(target.name)}</strong><span>${states[target.state] || '追踪中'}</span></div><p>${escape(target.message)}</p></div>`;
  }
  root.PCG_HUD_UI = { defaults, emblem, markup, status, candidate, tracking, rarity, filterCandidates, sortCandidates };
})(typeof window !== 'undefined' ? window : globalThis);
