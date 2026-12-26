// 今日首页只读展示：接收当天原生任务与本地观察结果，不访问游戏、网络或存储。
(function (root) {
  'use strict';
  const TASKS = Object.freeze([
    ['candy', '糖果工厂'], ['bloc', '口味方块'], ['under', '地下通道'],
    ['raid', '每日异色团体战'], ['trade', '每日闪光交换'], ['gifts', '好友礼物']
  ]);
  const TASK_LINKS = { candy:'去工厂', bloc:'去方块', under:'去通道', raid:'去团战', trade:'去交换', gifts:'去好友' };
  const QUICK = [['road','路闪追踪','✦','road'],['nursery','培育屋','▣','egg'],['berry','果子管理','▥','berry']];
  const gameIcon=(key,fallback)=>root.PCG_MON_VISUALS?.gameIcon?.(key,fallback,'pc-nav-icon')||fallback;
  const TASK_ICONS={candy:['candy','▣'],bloc:['taste-sweet','◇'],under:['underground','⌑'],raid:['raid','✦'],trade:['trade','⇄'],gifts:['gift','✉']};
  const states = { done: '已完成', todo: '待做', 'in-progress': '进行中', unknown: '待核实',
    locked: '未解锁', 'await-page': '待同步', loading: '读取中', stale: '需更新' };
  const meanings = { used: '已用次数', completed: '已完成', claimed: '已领取' };
  const sources = { live: '实时游戏数据', 'live-save': '实时存档', saved: '缓存存档',
    'page-observed': '原生页面读取', 'local-observed': '本地观察', none: '来源待核实' };
  const gapReasons = { 'day-boundary': '跨日归属待核实', 'timezone-changed': '旧巴黎日统计跨北京零点，无法准确拆分', 'more-gaps': '更多合并缺口',
    'owner-changed': '观察标签切换', 'backpack-changed': '背包切换', 'watermark-rollback': '累计计数回退',
    'account-changed': '账号切换', 'tab-lost': '游戏活动权丢失', unavailable: '实时来源不可用',
    'below-watermark': '累计计数低于历史水位', 'counter-overflow': '计数异常', 'observation-gap': '观察中断' };
  const regions = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const epoch = n => Number.isFinite(n) && n > 0 && n < 8.64e15;
  const day = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
  const text = s => typeof s === 'string' ? s.trim().slice(0, 240) : '';
  const number = n => count(n) ? n.toLocaleString('en-US') : '—';
  function localTime(value, withDate = false, timeZone = 'Europe/Paris') {
    if (!epoch(value)) return '';
    try {
      return new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit',
        minute: '2-digit', hourCycle: 'h23', ...(withDate ? { month: '2-digit', day: '2-digit' } : {}) }).format(value);
    } catch { return ''; }
  }
  const paris = (value, withDate = false) => localTime(value, withDate);
  const beijing = value => localTime(value, false, 'Asia/Shanghai');
  function progress(raw) {
    if (!count(raw?.value) || !count(raw?.limit) || !raw.limit || !Object.hasOwn(meanings, raw.meaning)) return null;
    return { value: raw.value, limit: raw.limit, meaning: raw.meaning };
  }
  function taskDetails(id, task) {
    const out = [], d = task.details || {};
    const parts = (obj, labels) => labels.flatMap(([key, label]) => count(obj[key]) ? [label + ' ' + number(obj[key])] : []);
    if (id === 'candy' && d.running === true) out.push('本日工厂任务进行中');
    if (id === 'under') {
      const row = parts(d, [['running','本日探索中'],['waitingRewards','本日待收奖励'],
        ['previousRunning','跨日探索中'],['previousRewards','跨日待收奖励'],['unknownSlots','待核实槽位']]);
      if (row.length) out.push(row.join(' · '));
    }
    if (id === 'trade' && Array.isArray(task.breakdown)) {
      for (const raw of task.breakdown.slice(0, 8)) {
        const label = text(raw?.label);
        if (!label) continue;
        const value = count(raw.value) && count(raw.limit) ? number(raw.value) + '/' + number(raw.limit) : '待核实';
        const extra = parts(raw, [['reserved','占用'],['remaining','剩余']]);
        out.push(label + ' ' + value + (extra.length ? ' · ' + extra.join(' · ') : ''));
      }
    }
    if (id === 'raid' && Array.isArray(d.regions)) {
      for (const raw of d.regions.slice(0, 12)) {
        const region = text(raw?.region);
        const label = text(raw?.regionLabel) || regions[region.toLowerCase()] || region || '地区待核实';
        const boss = count(raw?.boss) ? root.PC_DATA?.[raw.boss]?.n || '#' + raw.boss : text(raw?.boss);
        out.push([label, boss, raw?.done === true ? '已完成' : raw?.active === true ? '进行中' :
          raw?.done === false ? '待完成' : '待核实'].filter(Boolean).join(' · '));
      }
    }
    // 不展示原始 JSON、账号/个体标识或未经约定的详情字段。
    return out.join('\n');
  }
  // 默认页只保留能立即决定下一步的短提示，原始长说明留在同一详情面板。
  function compactHint(id, data, state, sameDay) {
    if (!sameDay) return state === 'stale' ? '等待今日同步' : '';
    if (state === 'await-page') return id === 'gifts' ? text(data.hint) : '进入游戏对应页面同步';
    const d = data.details || {};
    const hints = [];
    if (id === 'under') {
      for (const [field, label] of [['running','探索中'],['waitingRewards','待领'],['previousRunning','跨日探索中'],
        ['previousRewards','跨日待领'],['unknownSlots','槽位待核实']]) {
        if (count(d[field]) && d[field] > 0) hints.push(label + ' ' + number(d[field]));
      }
    }
    if (id === 'trade' && Array.isArray(data.breakdown)) {
      for (const item of data.breakdown.slice(0, 3)) {
        const name = text(item?.label);
        if (name && count(item.value) && count(item.limit)) hints.push(name + ' ' + number(item.value) + '/' + number(item.limit));
      }
    }
    if (id === 'raid' && Array.isArray(d.regions) && d.regions.length) {
      const names = d.regions.map(item => text(item?.regionLabel) || regions[text(item?.region).toLowerCase()] || text(item?.region)).filter(Boolean);
      if (names.length) hints.push(names.length > 2 ? names[0] + '等' + names.length + '区' : names.join('、'));
      if (d.regions.length === 1 && count(d.regions[0]?.boss)) hints.push(root.PC_DATA?.[d.regions[0].boss]?.n || '#' + d.regions[0].boss);
    }
    return hints.join(' · ');
  }
  function shortReset(resetAt, data, road, key) {
    if (!resetAt) return '重置待核实';
    // 设备生成时间不是游戏时间。只有可信同日游戏时钟或当前路闪观察水位才能用于倒计时。
    const r = road?.road || road || {};
    const gameTime = epoch(data.gameTime) ? data.gameTime : epoch(r.coverageEnd) &&
      day(r.dayKey) === root.PCG_TODAY_ROAD_LEDGER.dateKey(r.coverageEnd) && root.PCG_TODAY_TASKS.dayKey(r.coverageEnd) === key &&
      ['observed','partial'].includes(r.confidence) ? r.coverageEnd : null;
    const remaining = gameTime === null ? null : resetAt - gameTime;
    if (remaining === null || remaining <= 0 || remaining > 26 * 3600000) return '重置 ' + paris(resetAt);
    const minutes = Math.ceil(remaining / 60000), h = Math.floor(minutes / 60), m = minutes % 60;
    return '重置 ' + (h ? h + '时' : '') + (m ? m + '分' : h ? '' : '1分');
  }
  function taskView(id, label, raw, key, resetAt, isLoading) {
    const data = raw || {};
    const sourceDay = day(data.sourceDay);
    const priorDay = !!sourceDay && !!key && sourceDay !== key;
    let state = Object.hasOwn(states, data.state) ? data.state : isLoading && !raw ? 'loading' : 'unknown';
    const sameDay = !!key && sourceDay === key;
    const sourceKnown = sameDay && ['live', 'cached', 'stale'].includes(data.freshness);
    if (priorDay && state !== 'locked') state = 'stale';
    else if (!sourceKnown && ['done','todo','in-progress','locked'].includes(state)) state = 'unknown';
    else if (data.freshness === 'stale' && ['done','todo','in-progress'].includes(state)) state = 'stale';
    const p = sourceKnown && !['locked','loading'].includes(state) ? progress(data.progress) : null;
    const giftCounts = id === 'gifts' && sameDay && data.freshness === 'live' && ['done','todo'].includes(state) &&
      count(data.details?.incoming) && count(data.details?.sendable) ? data.details : null;
    const usedUp = state === 'done' && p?.meaning === 'used';
    const status = usedUp ? '次数用完' : states[state];
    const observed = paris(data.observedAt);
    const source = sources[data.source] || '来源待核实';
    const meta = [source];
    if (data.freshness === 'cached' || data.freshness === 'stale') meta.push(observed ? '截至 ' + observed + '（巴黎）' : '缓存时间待核实');
    else if (observed) meta.push('同步 ' + observed + '（巴黎）');
    if (priorDay) meta.push('非今日数据，不计入进度');
    if (epoch(data.resetAt) && data.resetAt !== resetAt) meta.push('重置 ' + paris(data.resetAt, true) + '（巴黎）');
    const hint = priorDay ? '等待今日数据' : text(data.hint);
    const detail = sameDay && state !== 'locked' ? taskDetails(id, data) : '';
    const remaining = id === 'trade' && sameDay && data.freshness==='live' && Array.isArray(data.breakdown) && data.breakdown.length === 3 &&
      data.breakdown.every(r=>count(r?.remaining)) ? data.breakdown.reduce((n,r)=>n+r.remaining,0) : null;
    const realtime=sameDay&&data.freshness==='live';
    const action = (sameDay && sourceKnown && !['done','locked','loading'].includes(state) || state === 'await-page' || (id === 'gifts' && realtime && state === 'done')) ? TASK_LINKS[id] : null;
    const boss = id === 'raid' && sameDay && data.freshness==='live' && data.details?.regions?.length === 1 ? data.details.regions[0].boss : null;
    return { id, label, state, realtime, action, remaining, bossId: count(boss)&&boss>0&&boss<=999999?boss:null, status: id === 'raid' && state === 'todo' ? '待捕获' : status,
      progress: p, value: giftCounts ? '待收 ' + number(giftCounts.incoming) : p ? number(p.value) + ' / ' + number(p.limit) : '—',
      meaning: giftCounts ? '可送 ' + number(giftCounts.sendable) : p ? meanings[p.meaning] : '', hint, compactHint: compactHint(id, data, state, sameDay), meta: meta.join(' · '), detail };
  }
  function roadView(raw, key) {
    const r = raw?.road || raw || {};
    const valid = !!key && day(r.dayKey) === key && ['observed', 'partial'].includes(r.confidence);
    const started = valid ? beijing(r.coverageStart) : '';
    const ended = valid ? beijing(r.coverageEnd) : '';
    const gapRows = valid && Array.isArray(r.gaps) ? r.gaps : [];
    const gapDetails = gapRows.slice(0, 8).map(g => {
      const from = beijing(g?.from), to = beijing(g?.to);
      return [from && to ? from + '–' + to : '时间待核实', gapReasons[g?.reason] || text(g?.reason) || '观察缺口', g?.excluded === true ? '未计入' : ''].filter(Boolean).join(' · ');
    });
    if (gapRows.length > 8) gapDetails.push('另有 ' + (gapRows.length - 8) + ' 段');
    const coverage = valid ? [
      started ? '自 ' + started + ' 开始观察' : '开始时间待核实',
      ended ? '截至 ' + ended + '（北京时间）' : '',
      r.confidence === 'partial' || gapRows.length ? '覆盖不完整，可能漏记' : '仅统计有效观察范围，并非全天完整数据'
    ].filter(Boolean).join(' · ') : '尚未建立可信观察基线，暂不显示数值。';
    const missed = valid && count(r.missedTargets) ? number(r.missedTargets) : '—';
    const partial=valid&&(r.confidence==='partial'||gapRows.length>0);
    const quality=!valid?'unknown':partial?'partial':'observed';
    const compactCoverage=!valid?'暂未记录到有效数据（北京时间）':partial?'有部分时间未记录，实际数量可能更多。':'仅计入本机实际记录的路闪（北京时间）。';
    return { encounters: valid ? number(r.encounters) : '—', caught: valid ? number(r.caught) : '—',
      missed, missedKnown: missed !== '—', status: !valid?'等待记录':partial?'记录不完整':'记录中',quality,
      coverage, compactCoverage, gapCount: gapRows.length, gapDetails: gapDetails.join('\n') };
  }
  function quickView(value) {
    const v=value||{},r=v.road||{},b=v.berry||{},n=v.nursery||{},l=v.legends||{};
    const metric=(value,unknown)=>!count(value)||unknown!==false&&value===0?'—':unknown===false?number(value):'≥'+number(value);
    const pending=[l.normalUnknown!==false||!count(l.normal)?'普通':'',l.chromaUnknown!==false||!count(l.chroma)?'异色':''].filter(Boolean);
    const legend={normal:metric(l.normal,l.normalUnknown),chroma:metric(l.chroma,l.chromaUnknown),
      status:pending.length?pending.join('、')+'待同步':'',quality:pending.length?'partial':'confirmed'};
    const nursery=count(n.residents)&&count(n.capacity)&&n.capacity>0&&n.residents<=n.capacity ? n.residents+' / '+n.capacity+' 培养中' : '查看进度';
    return {
      road:count(r.remaining) ? r.remaining.toLocaleString('en-US')+' 场 · '+(text(r.name)||'当前目标') : '查看候选',
      legend,
      nursery:count(n.readyEggs)&&n.readyEggs>0 ? '待收蛋 '+n.readyEggs : nursery,
      berry:count(b.enabled)&&count(b.active)?'生效 '+b.active+' · 自动 '+b.enabled:'查看库存',
      routeIcon:count(r.remaining)&&count(r.id)&&r.id>0&&r.id<=999999?r.id:null
    };
  }
  function eventView(raw,now){
    if(!Array.isArray(raw)||!epoch(now))return [];
    const phases={'shield-sync':'护盾待同步',shield:'挑战护盾',spent:'等待全服破盾',capture:'可捕获阿尔宙斯',caught:'本期已捕获',held:'暂不可挑战','sign-in':'登录后可挑战',
      sync:'首领待同步',base:'需持有原形态',done:'本期已完成',challenge:'可挑战捕获',chroma:'可挑战异色',elite:'精英挑战'};
    const validPhases={arceus:['shield-sync','shield','spent','capture','caught','held','sign-in'],mega:['sync','base','done','challenge','chroma','elite']};
    const shown=new Set();
    return raw.slice(0,2).flatMap(e=>{
      if(!e||!Object.hasOwn(validPhases,e.kind)||!validPhases[e.kind].includes(e.phase)||shown.has(e.kind)||!epoch(e.until)||e.until<=now)return [];
      shown.add(e.kind);
      const label=e.kind==='arceus'?'阿尔宙斯':'传说超级团体战';
      const boss=count(e.boss)&&e.boss>0&&e.boss<=999999?e.boss:null;
      const name=e.kind==='mega'&&boss?root.PC_DATA?.[boss]?.n:'';
      const phase=e.kind==='arceus'&&(e.phase==='spent'&&e.remaining!==0||e.phase==='shield'&&(!count(e.remaining)||e.remaining===0))?'shield-sync':
        e.kind==='mega'&&(!boss||e.phase==='elite'&&!(count(e.step)&&e.step>=1&&e.step<=5))?'sync':e.phase;
      const status=phases[phase]+(phase==='shield'?' · 剩 '+number(e.remaining)+' 次':phase==='elite'?' '+e.step:'');
      const stage=e.kind==='arceus'?phase==='spent'?'今日护盾次数已用完':phase==='shield'||phase==='shield-sync'?'护盾阶段':phase==='capture'||phase==='caught'?'捕获阶段':'':'';
      // 一项限时活动计为一个待办，按当前原生阶段判定，而不是累计阶段数。
      // 护盾次数今日用尽不代表本期捕获完成；进入捕获阶段重新成为待办。
      const state=['caught','spent','done'].includes(phase)?'done':phase==='base'?'locked':
        ['capture','shield','challenge','chroma','elite'].includes(phase)?'todo':'unknown';
      return [{kind:e.kind,label,boss,state,status,detail:[name,stage,localTime(e.until,true,'Asia/Shanghai')+(e.kind==='arceus'&&!['capture','caught','held'].includes(e.phase)?' 重置':' 结束')+'（北京时间）'].filter(Boolean).join(' · '),shiny:e.phase==='chroma'}];
    });
  }
  function model(taskSnapshot, roadSnapshot, overview) {
    const data = taskSnapshot || {};
    const key = day(data.dayKey);
    // 游戏任务按巴黎游戏日，路闪按北京时间。不可用一个日期键过滤另一类数据。
    const reference = data.gameTime ?? data.generatedAt ?? (roadSnapshot?.road || roadSnapshot)?.coverageEnd;
    const roadKey = epoch(reference) ? root.PCG_TODAY_ROAD_LEDGER.dateKey(reference) : null;
    const rows = Array.isArray(data.tasks) ? data.tasks : [];
    const resetAt = epoch(data.resetAt) && data.resetZone === 'Europe/Paris' ? data.resetAt : null;
    const tasks = TASKS.map(([id, label]) => taskView(id, label, rows.find(r => r?.id === id), key, resetAt, !taskSnapshot));
    const events = key && root.PCG_TODAY_TASKS.dayKey(data.gameTime)===key ? eventView(overview?.legends?.events,data.gameTime) : [];
    const checklist = [...tasks,...events], total = checklist.length;
    const done = checklist.filter(t => t.state === 'done').length;
    const todo = checklist.filter(t => ['todo','in-progress'].includes(t.state)).length;
    const locked = checklist.filter(t => t.state === 'locked').length;
    const pending = total - done - todo - locked;
    const confirmed = total - pending;
    return {
      day: key ? '巴黎游戏日 · ' + key : '巴黎游戏日 · 待同步',
      reset: resetAt ? '下次重置 ' + paris(resetAt, true) + '（巴黎）' : '重置时间待核实',
      resetShort: shortReset(resetAt, data, roadSnapshot, key),
      total, done, todo, locked, pending, confirmed,
      headline: done || pending === 0 ? done + ' / ' + total : '— / ' + total,
      summary: [...(confirmed ? ['待做 ' + todo] : []), '待同步 ' + pending, ...(locked ? ['未解锁 ' + locked] : [])].join(' · '),
      compactSummary: [todo ? '待做 ' + todo : '', pending ? '待同步 ' + pending : '', locked ? '未解锁 ' + locked : ''].filter(Boolean).join(' · ') || '今日全部完成',
      tasks, events, road: roadView(roadSnapshot, roadKey), quick: quickView(overview)
    };
  }
  const meterMarkup = (id, aria) => `<div class="pc-today-meter" id="pc-today-${id}-meter" hidden>
    <progress hidden id="pc-today-${id}-progress" ${aria}></progress><span id="pc-today-${id}-fill" aria-hidden="true"></span></div>`;
  // A single native button covers each navigable card. Other rows stay plain list items.
  const cardJump = (id, label) => `<button type="button" class="pc-today-card-jump" id="pc-today-${id}-jump" aria-label="打开${label}页面" aria-describedby="pc-today-${id}-status" hidden><span aria-hidden="true">›</span></button>`;
  const cardHead = (id, label, icon, event=false) => `<span class="pc-today-task-icon" id="pc-today-${id}-icon" aria-hidden="true">${icon}</span>
    <strong class="pc-today-card-title" id="pc-today-${id}-label">${label}</strong>
    <span class="pc-today-state" id="pc-today-${id}-${event?'badge':'status'}">读取中</span>`;
  const rowMarkup = ([id, label]) => `<li class="pc-today-task pc-today-card" id="pc-today-${id}" data-state="loading">
    ${cardHead(id,label,gameIcon(...TASK_ICONS[id]))}
    <div class="pc-today-task-value"><strong id="pc-today-${id}-value">—</strong><small id="pc-today-${id}-meaning"></small></div>
    ${meterMarkup(id, `aria-labelledby="pc-today-${id}-label pc-today-${id}-meaning"`)}
    <p class="pc-today-task-hint" id="pc-today-${id}-hint" hidden></p>
    ${cardJump(id,label)}
  </li>`;
  const eventMarkup = (kind, label) => {
    const id='event-'+kind;
    return `<li class="pc-today-task pc-today-card" id="pc-today-${id}" hidden>
      ${cardHead(id,'','',true)}
      <strong class="pc-today-phase" id="pc-today-${id}-status"></strong>
      <p class="pc-today-task-hint" id="pc-today-${id}-detail"></p>${cardJump(id,label)}
    </li>`;
  };
  // 不请求头像文件；复用当前账号侧栏已加载的静态像素图，使用本地画布显示。
  const leader = `<div id="pc-today-leader" class="pc-today-leader" role="img" aria-label="当前游戏账号头像">
    <span id="pc-today-avatar-placeholder" aria-hidden="true">R</span><canvas id="pc-today-avatar-canvas" width="80" height="80" hidden aria-hidden="true"></canvas>
  </div>`;
  const spriteName = /^[A-Za-z0-9_-]{1,80}$/;
  function bindAvatar(get) {
    const canvas = get('avatar-canvas'), placeholder = get('avatar-placeholder');
    let shown = null;
    function clear() {
      if (canvas) {
        if (shown) { try { canvas.getContext('2d')?.clearRect(0, 0, 80, 80); } catch {} }
        canvas.hidden = true;
      }
      if (placeholder) placeholder.hidden = false;
      shown = null;
    }
    function update(value) {
      try {
        if (!canvas || !placeholder || typeof value?.scope !== 'string' || !value.scope ||
          typeof value.sprite !== 'string' || !spriteName.test(value.sprite)) { clear(); return; }
        if (shown && (shown.scope !== value.scope || shown.sprite !== value.sprite)) clear();
        const img = root.document?.querySelector?.('#trainer-btn .side-av .tr-win img');
        const raw = img?.currentSrc || img?.src;
        if (!img?.complete || typeof raw !== 'string' || !raw ||
          !Number.isSafeInteger(img.naturalWidth) || img.naturalWidth < 1 ||
          !Number.isSafeInteger(img.naturalHeight) || img.naturalHeight < 1 || !root.location?.origin) { clear(); return; }
        const url = new URL(raw, root.location.href || root.location.origin + '/');
        const match = /^\/assets\/trainers\/still\/([A-Za-z0-9_-]{1,80})\.png$/.exec(url.pathname);
        if (url.origin !== root.location.origin || url.username || url.password || url.hash ||
          (url.search && !/^\?v=\d{1,12}$/.test(url.search)) || match?.[1] !== value.sprite) { clear(); return; }
        if (shown && shown.img === img && shown.url === url.href &&
          shown.width === img.naturalWidth && shown.height === img.naturalHeight) return;
        clear();
        const ctx = canvas.getContext?.('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, 80, 80);
        ctx.imageSmoothingEnabled = false;
        const scale = 80 / Math.max(img.naturalWidth, img.naturalHeight);
        const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
        ctx.drawImage(img, Math.floor((80 - w) / 2), Math.floor((80 - h) / 2), w, h);
        shown = { scope: value.scope, sprite: value.sprite, img, url: url.href, width: img.naturalWidth, height: img.naturalHeight };
        canvas.hidden = false; placeholder.hidden = true;
      } catch { clear(); }
    }
    return update;
  }
  const markup = `<section class="pc-today-summary" aria-labelledby="pc-today-title">
    ${leader}
    <div class="pc-today-brief">
      <div class="pc-today-heading"><h2 id="pc-today-title">今日待办 <span class="pc-today-r" aria-hidden="true">R</span></h2><span id="pc-today-reset-short">重置待核实</span></div>
      <div class="pc-today-overview"><strong id="pc-today-headline" aria-live="polite">— / 5</strong><small>已完成 / 用完</small><span id="pc-today-summary">等待读取任务</span></div>
      ${meterMarkup('total', 'max="5" aria-label="今日已完成任务数"')}
    </div>
  </section>
  <section id="pc-today-events" class="pc-today-events" aria-label="限时活动" hidden>
    <div class="pc-today-heading"><h2>限时活动</h2></div>
    <ul class="pc-today-tasks">${eventMarkup('arceus','阿尔宙斯活动')}${eventMarkup('mega','传说超级团体战活动')}</ul>
  </section>
  <ul class="pc-today-tasks" aria-label="每日任务">${TASKS.map(rowMarkup).join('')}</ul>
  <section class="pc-today-road" aria-labelledby="pc-today-road-title">
    <div class="pc-today-heading"><h2 id="pc-today-road-title"><span aria-hidden="true">✦</span> 今日路闪记录</h2><span class="pc-today-state" id="pc-today-road-status" data-quality="unknown">等待记录</span></div>
    <div class="pc-today-road-metrics"><div data-kind="met"><small>遇到闪光</small><span class="pc-road-stat-value"><strong id="pc-today-road-met">—</strong><span class="pc-road-stat-unit">只</span></span></div><div data-kind="caught"><small>成功捕获</small><span class="pc-road-stat-value"><strong id="pc-today-road-caught">—</strong><span class="pc-road-stat-unit">只</span></span></div></div>
    <p id="pc-today-road-coverage">暂未记录到有效数据（北京时间）</p>
    <p id="pc-today-road-missed" hidden></p>
  </section>
  <section class="pc-today-quick-grid" aria-label="火箭队快捷与神兽状态">${QUICK.map(([id,label,icon,key],i)=>`
    <button type="button" class="pc-today-quick" id="pc-today-quick-${id}" aria-label="打开${label}">
      <span class="pc-today-quick-icon" ${id==='road'?'id="pc-today-quick-road-icon"':''} aria-hidden="true">${gameIcon(key,icon)}</span><span><strong>${label}</strong><small id="pc-today-quick-${id}-status">查看</small></span><span class="pc-today-arrow" aria-hidden="true">›</span>
    </button>${i===0?`<button type="button" class="pc-today-quick pc-today-legend-card" id="pc-today-legend-card" aria-label="查看离线神兽">
      <span class="pc-today-quick-icon" aria-hidden="true">${gameIcon('offline','◇')}</span>
      <span><strong>当前可抓神兽</strong><span class="pc-today-legend-metrics"><span>普通 <b id="pc-today-legend-normal">—</b></span><span>异色 <b id="pc-today-legend-chroma">—</b></span></span><small id="pc-today-legend-status">普通、异色待同步</small></span><span class="pc-today-arrow" aria-hidden="true">›</span>
    </button>`:''}`).join('')}</section>
  <p class="pc-today-nav-note" id="pc-today-nav-note" role="status" hidden></p>
  <details id="pc-today-sources" class="pc-today-more"><summary>详情 · 数据来源与统计口径</summary>
    <p><span id="pc-today-day">巴黎游戏日 · 待同步</span> · <span id="pc-today-reset">重置时间待核实</span></p>
    <ul>${TASKS.map(([id,label]) => `<li><strong>${label}</strong><p id="pc-today-${id}-meta">来源待核实</p><p id="pc-today-${id}-detail" hidden></p></li>`).join('')}</ul>
    <p>待同步并非零次。神兽每15秒核实当前原生开放且未完成的普通/异色入口，不是理论捕获数或胜率；≥ 表示已核实的最低数量。限时活动按当前阶段计入今日待办；护盾次数用尽计为完成，进入捕获阶段重新待办。日常任务仅显示已读到的游戏数据，不会自动开始、领奖或交换。</p>
    <strong>路闪观察范围</strong><p id="pc-today-road-coverage-full">尚未建立可信观察基线，暂不显示数值。</p>
    <p id="pc-today-road-note">脱球、转糖及错过暂未独立统计，不能以遇闪减捕获推算脱球。</p>
    <div id="pc-today-road-gaps" hidden><strong id="pc-today-road-gap-summary">观察缺口</strong><p id="pc-today-road-gap-details"></p></div>
    <p class="pc-today-footnote">任务仅展示实时游戏证据；路闪计数仅保存于本机当前账号观察记录。</p>
  </details>`;
  const bound = new WeakMap();
  function bind(host, options={}) {
    const panel = host?.querySelector?.('#pc-today-panel') || root.document?.getElementById?.('pc-today-panel');
    if (!panel) return { render() {}, avatar() {}, setNavigation(){} };
    if (bound.has(panel)) {const existing=bound.get(panel);if(options&&typeof options.navigate==='function')existing.setNavigation(options);return existing;}
    panel.innerHTML = markup;
    const get = id => panel.querySelector?.('#pc-today-' + id) || root.document?.getElementById?.('pc-today-' + id);
    const avatar = bindAvatar(get), meters=new Map(), previousTasks=new Map(), icons=new Map([['raid-icon',null],['quick-road-icon',null]]);
    let lastContext=null, lastModel=null, navigator=options;
    function canNavigate(action) {
      try {return typeof navigator.navigate==='function'&&navigator.canNavigate?.(action)!==false;}catch{return false;}
    }
    function setNavigation(options) { navigator=options||{}; }
    function jump(action, allowed) {
      if (!allowed()||!canNavigate(action))return;
      let result=false;
      try {result=navigator.navigate(action)===true;}catch{}
      set('nav-note',result?'':'当前操作尚未完成或页面未就绪，请稍后再试');visible('nav-note',!result);
    }
    for(const [id] of TASKS){const button=get(id+'-jump');if(button)button.onclick=()=>jump(id,()=>!!lastModel?.tasks.find(t=>t.id===id)?.action);}
    for(const [id] of QUICK){const button=get('quick-'+id);if(button)button.onclick=()=>jump('quick-'+id,()=>true);}
    const legendButton=get('legend-card');if(legendButton)legendButton.onclick=()=>jump('quick-offline',()=>true);
    for(const kind of ['arceus','mega']){const button=get('event-'+kind+'-jump');if(button)button.onclick=()=>jump('eventhub',()=>!!lastModel?.events.some(e=>e.kind===kind));}
    function icon(id,species,fallback='',shiny=true) {
      const el=get(id),key=species?species+':'+shiny:species;if(!el||icons.get(id)===key)return;
      icons.set(id,key);
      el.innerHTML=species?root.PCG_MON_VISUALS?.thumb?.(species,shiny,true)||fallback:fallback;

    }
    const set = (id, value) => { const el = get(id); if (el && el.textContent !== value) el.textContent = value; };
    const visible = (id, show) => { const el = get(id); if (el && el.hidden !== !show) el.hidden = !show; };
    const meter = (id, data, context) => {
      const el = get(id);
      if (!el) return;
      const row=id.replace(/-progress$/,''),wrap=get(row+'-meter'),fill=get(row+'-fill');
      visible(id, !!data);visible(row+'-meter',!!data);
      if (!data) { el.removeAttribute?.('value');meters.delete(id);if(wrap?.dataset)wrap.dataset.motion='none';if(fill?.style)fill.style.width='0%';return; }
      if (el.max !== data.limit) el.max = data.limit;
      const amount = Math.min(data.value, data.limit), prior=meters.get(id);
      if (el.value !== amount) el.value = amount;
      if(!prior||prior.amount!==amount||prior.limit!==data.limit||prior.context!==context){
        const advance=!!context&&prior?.context===context&&prior.limit===data.limit&&amount>prior.amount;
        if(wrap?.dataset)wrap.dataset.motion=advance?'advance':'none';
        if(fill?.style)fill.style.width=(amount/data.limit*100)+'%';
        meters.set(id,{amount,limit:data.limit,context});
      }
    };
    function render(taskSnapshot, roadSnapshot, overview=null, scope=null) {
      const v = model(taskSnapshot, roadSnapshot, overview), key=day(taskSnapshot?.dayKey), context=key?JSON.stringify([scope,key]):null;
      if(context!==lastContext){lastContext=context;previousTasks.clear();meters.clear();}
      lastModel=v;
      set('day', v.day); set('reset', v.reset); set('reset-short', v.resetShort);
      set('headline', v.headline); set('summary', v.compactSummary);
      meter('total-progress', v.confirmed === v.total ? { value: v.done, limit: v.total } : null,v.tasks.every(t=>t.realtime)?context:null);
      for (const t of v.tasks) {
        const el = get(t.id);
        if (el?.dataset && el.dataset.state !== t.state) el.dataset.state = t.state;
        if(el?.dataset){
          const prior=previousTasks.get(t.id);
          if(context&&prior?.realtime&&t.realtime&&['todo','in-progress'].includes(prior.state)&&t.state==='done')el.dataset.completePulse='true';
          else if((!prior||t.state!=='done')&&el.dataset.completePulse!=='false')el.dataset.completePulse='false';
          previousTasks.set(t.id,{state:t.state,realtime:t.realtime});
        }
        const go=!!t.action&&canNavigate(t.id);
        visible(t.id+'-jump',go);
        if(t.id==='raid')icon('raid-icon',t.bossId,gameIcon(...TASK_ICONS.raid));
        set(t.id + '-status', t.id === 'gifts' && t.state === 'done' ? '暂无待办' : states[t.state]); set(t.id + '-value', t.value); set(t.id + '-meaning', t.meaning);
        visible(t.id + '-meaning', !!t.meaning);
        meter(t.id + '-progress', t.progress, t.realtime?context:null);
        set(t.id + '-hint',t.compactHint||t.hint); visible(t.id + '-hint',!!t.compactHint);
        set(t.id + '-meta', [t.meta, t.hint, count(t.remaining)?'可交换余量 '+t.remaining+' 次':''].filter(Boolean).join(' · '));
        set(t.id + '-detail', t.detail); visible(t.id + '-detail', !!t.detail);
      }
      visible('events',v.events.length>0);
      for(const kind of ['arceus','mega']){
        const row=v.events.find(e=>e.kind===kind),id='event-'+kind;visible(id,!!row);
        const el=get(id);if(el?.dataset && el.dataset.state!==(row?.state||'unknown'))el.dataset.state=row?.state||'unknown';
        visible(id+'-jump',!!row&&canNavigate('eventhub'));set(id+'-badge',row?states[row.state]:'');
        set(id+'-label',row?.label||'');set(id+'-status',row?.status||'');set(id+'-detail',row?.detail||'');
        icon(id+'-icon',row?.boss||null,gameIcon('raid','✦'),row?.shiny===true);
      }
      set('road-status', v.road.status); const roadStatus=get('road-status');if(roadStatus?.dataset)roadStatus.dataset.quality=v.road.quality; set('road-met', v.road.encounters); set('road-caught', v.road.caught);
      set('road-coverage', v.road.compactCoverage); set('road-coverage-full', v.road.coverage);
      set('road-gap-summary', '观察缺口 · ' + v.road.gapCount + ' 段');
      set('road-gap-details', v.road.gapDetails); visible('road-gaps', !!v.road.gapCount);
      set('road-missed', '错过已选目标 ' + v.road.missed + '（不计入实际遇闪）'); visible('road-missed', v.road.missedKnown);
      for(const [id] of QUICK){set('quick-'+id+'-status',v.quick[id]);const button=get('quick-'+id);if(button)button.disabled=!canNavigate('quick-'+id);}
      set('legend-normal',v.quick.legend.normal);set('legend-chroma',v.quick.legend.chroma);set('legend-status',v.quick.legend.status);
      visible('legend-status',!!v.quick.legend.status);const legendCard=get('legend-card');if(legendCard){legendCard.disabled=!canNavigate('quick-offline');if(legendCard.dataset)legendCard.dataset.quality=v.quick.legend.quality;}
      icon('quick-road-icon',v.quick.routeIcon,gameIcon('road','✦'));
      set('road-note', '脱球、转糖' + (v.road.missedKnown ? '' : '及错过') + '暂未独立统计，不能以遇闪减捕获推算脱球。');
      return v;
    }
    const api = { render, avatar, setNavigation };
    bound.set(panel, api);
    render(null, null);
    return api;
  }
  root.PCG_TODAY_UI = { bind, model, markup };
})(typeof window !== 'undefined' ? window : globalThis);
