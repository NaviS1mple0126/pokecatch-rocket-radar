// 每日待办纯计算；只消费已投影的游戏快照，不调用任何游戏动作或联网入口。
(function (root) {
  'use strict';
  const zone = 'Europe/Paris';
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const timestamp = n => Number.isFinite(n) && n >= 0 && n <= 8640000000000000;
  const validDate = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const labels = { candy: '糖果工厂', bloc: '口味方块', under: '地下通道', raid: '每日异色团体战', trade: '每日闪光交换', gifts: '好友礼物' };
  const tiers = ['常见', '少见', '稀有'];
  const regionLabels = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  // Cache exact civil-day boundaries, not a 24-hour approximation; DST days can be 23/25h.
  let boundary=null;
  const dayKey = time => {
    if (!timestamp(time)) return null;
    if(boundary&&time>=boundary.start&&time<boundary.end)return boundary.day;
    const p = Object.fromEntries(fmt.formatToParts(time).map(x => [x.type, x.value]));
    return p.year + '-' + p.month + '-' + p.day;
  };
  // 不假设每天24小时，按当地民用日期二分找到下一个零点。
  function nextDay(time) {
    const day = dayKey(time);
    if (!validDate(day)) return null;
    if(boundary?.day===day&&time>=boundary.start&&time<boundary.end)return boundary.end;
    let low = Math.floor(time), high = low + 26 * 3600000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (dayKey(middle) === day) low = middle; else high = middle;
    }
    boundary={day,start:time,end:high};return high;
  }
  function count(record, field, day, legacy = false) {
    if (record === null) return 0; // 原生未初始化的完整快照
    if (!object(record)) return null;
    const d = record[field];
    if (d == null) return (legacy ? record.runs : record.sent) == null || (legacy ? record.runs : record.sent) === 0 ? 0 : null;
    if (!validDate(d) || d > day) return null;
    if (d !== day) return 0;
    if (legacy) return record.runs == null ? 1 : natural(record.runs) ? record.runs : null;
    return natural(record.sent) ? record.sent : null;
  }
  function compute(snapshot, generatedAt = Date.now()) {
    const trusted = object(snapshot) && typeof snapshot.scope === 'string' && !!snapshot.scope &&
      !snapshot.lost && snapshot.clockSure === true && validDate(dayKey(snapshot.gameTime ?? snapshot.time)) &&
      timestamp(snapshot.observedAt) && timestamp(generatedAt) && generatedAt >= snapshot.observedAt - 1000 &&
      generatedAt - snapshot.observedAt <= 5000;
    const time = trusted ? snapshot.gameTime ?? snapshot.time : null;
    const day = dayKey(time), resetAt = nextDay(time), observedAt = trusted ? snapshot.observedAt : null;
    const source = trusted ? 'live' : 'none', freshness = trusted ? 'live' : 'unknown';
    // priority 表示下一步：待领与等待必须分开；不由 UI 从“已用次数”反推。
    const priorities = { todo: 'start', 'in-progress': 'running', done: 'done', locked: 'locked', unknown: 'sync', 'await-page': 'sync' };
    const captions = { todo: '待处理', 'in-progress': '进行中', done: '已完成', locked: '未解锁', unknown: '待同步', 'await-page': '待同步' };
    const row = (id, state, progress, hint, extra = {}) => ({ id, label: labels[id], progress, state,
      priority: priorities[state], nextStep: captions[state],
      source, sourceDay: day, observedAt, freshness, resetAt, hint, ...extra });
    const progress = (value, limit, meaning) => ({ value, limit, meaning });
    const unknown = (id, hint) => row(id, 'unknown', null, hint);
    const unavailable = (id, hint) => row(id, 'await-page', null, hint);
    const guard = id => snapshot.unlocked?.[id] === true ? null : snapshot.unlocked?.[id] === false
      ? row(id, 'locked', null, '尚未解锁，不计入待完成任务')
      : unknown(id, '无法确认当前解锁条件');
    const dayfile = snapshot?.dayfile;
    const fileReady = object(dayfile) && dayfile.v === 1 && dayfile.day === day;
    function dailyRun(id, label) {
      const stopped = guard(id); if (stopped) return stopped;
      const data = snapshot[id], limit = snapshot.limits?.[id];
      const used = count(data, 'played', day, true), meaning = id === 'candy' ? 'used' : 'completed';
      if (!natural(limit) || !limit || used === null) return unknown(id, '次数或每日额度数据不完整');
      const p = progress(used, limit, meaning);
      const today = fileReady && object(dayfile[id]) && dayfile[id].day === day &&
        (id === 'candy' ? typeof dayfile.candy.type === 'string' && !!dayfile.candy.type :
          natural(dayfile.bloc.boss) && dayfile.bloc.boss > 0 && typeof dayfile.bloc.taste === 'string' && !!dayfile.bloc.taste);
      if (id === 'candy' && data?.run != null && !object(data.run)) return unknown(id, '无法读取当前工厂轮次');
      const running = id === 'candy' && !!data?.run;
      const remaining = Math.max(0, limit - used);
      const details = id === 'candy' ? { running } : undefined;
      if (running) {
        if (!validDate(data.run.day) || data.run.day > day) return unknown(id, '工厂当前轮次日期不可信');
        // CandyRun 写入的 run.floor 就是当前挑战层，不是上一层结算成绩。
        if (natural(data.run.floor) && data.run.floor > 0) details.floor = data.run.floor;
        const floor = details.floor ? ' · 当前第 ' + details.floor + ' 层' : '';
        return row(id, 'in-progress', p, (data.run.day === day
          ? '已开始 ' + used + ' 次，当前轮次尚未结算' : '上一日轮次仍在运行，本日额度按日期单独统计') + floor,
          { details, nextStep: '进行中 · 剩余 ' + remaining + ' 次' });
      }
      if (!today) return row(id, 'await-page', p, '已记录次数；今日原生计划待加载，请进入对应游戏页面', { details });
      if (id === 'candy' && dayfile.candy.reset != null && dayfile.candy.reset !== 0) {
        const reset = dayfile.candy.reset;
        if (!timestamp(reset)) return unknown(id, '今日工厂重置时间不可信');
        if (data?.last?.day === day && !timestamp(data.last.at)) return unknown(id, '上次工厂结算时间不完整');
        if (data?.last?.day === day && data.last.at < reset) return row(id, 'todo', p, '今日任务已重置，可按原生规则补跑', { details, nextStep: '可补跑' });
      }
      return row(id, used >= limit ? 'done' : 'todo', p,
        used >= limit ? '今日' + label + '已完成' : '还可进行 ' + remaining + ' 次', { details, nextStep: used >= limit ? '已完成' : '剩余 ' + remaining + ' 次' });
    }
    function under() {
      const stopped = guard('under'); if (stopped) return stopped;
      const data = snapshot.under, base = snapshot.limits?.underBase, gains = snapshot.limits?.underGains;
      const extra = data === null || data?.extra == null ? 0 : data.extra;
      if (!natural(base) || base < 1 || !Array.isArray(gains) || gains.some(x => !natural(x)) || !natural(extra)) return unknown('under', '无法确认地下派队额度');
      const limit = base + gains.slice(0, extra).reduce((sum, value) => sum + value, 0);
      const used = count(data, 'day', day);
      if (used === null || used > limit) return unknown('under', '地下今日派队记录不可信');
      const slots = data === null ? [] : data.slots;
      if (!Array.isArray(slots)) return unknown('under', '无法确认地下队伍或领奖状态');
      const details = { running: 0, waitingRewards: 0, previousRunning: 0, previousRewards: 0, unknownSlots: 0 };
      for (const slot of slots) {
        if (!object(slot) || !timestamp(slot.start) || slot.start > time ||
          (slot.recalled != null && (!timestamp(slot.recalled) || slot.recalled < slot.start || slot.recalled > time)) ||
          (slot.recalled == null && (!timestamp(slot.end) || slot.end < slot.start))) { details.unknownSlots++; continue; }
        const ready = slot.recalled != null || time >= slot.end;
        const current = dayKey(slot.start) === day;
        if (current) details[ready ? 'waitingRewards' : 'running']++;
        else details[ready ? 'previousRewards' : 'previousRunning']++;
      }
      const exploring = details.running + details.previousRunning, ready = details.waitingRewards + details.previousRewards;
      const outstanding = exploring + ready;
      const hint = '已派出 ' + used + '/' + limit + '；今日进行中 ' + details.running + '，待领取 ' + details.waitingRewards +
        (details.previousRunning + details.previousRewards ? '；跨日进行中 ' + details.previousRunning + '，待领取 ' + details.previousRewards : '') +
        (details.unknownSlots ? '；' + details.unknownSlots + ' 个槽位状态未知' : '');
      const state = details.unknownSlots ? 'unknown' : outstanding ? 'in-progress' : used >= limit ? 'done' : 'todo';
      if (state === 'unknown') return row('under', state, progress(used, limit, 'used'), hint, { details });
      return row('under', state, progress(used, limit, 'used'), hint, { details,
        priority: ready ? 'claim' : exploring && used >= limit ? 'wait' : priorities[state],
        nextStep: outstanding ? [exploring ? '探索中 ' + exploring : '', ready ? '待领 ' + ready : ''].filter(Boolean).join(' · ')
          : used >= limit ? '今日已完成' : '剩余 ' + (limit - used) + ' 次' });
    }
    function raid() {
      const stopped = guard('raid'); if (stopped) return stopped;
      if (!Array.isArray(snapshot.raidEligible)) return unknown('raid', '无法确认原生开放且已通关地区');
      const eligible = [...new Set(snapshot.raidEligible)].filter(reg => Object.hasOwn(regionLabels, reg));
      if (!eligible.length) return row('raid', 'locked', null, '暂无已开放且已通关的可参加地区');
      const plan = fileReady && dayfile.raids;
      if (!object(plan) || !object(plan.bossesToday)) return unavailable('raid', '今日团体战规则未同步，请进入原生团体战页面查看');
      if (plan.drawFrom != null && !validDate(plan.drawFrom)) return unknown('raid', '日抽签规则日期不可信');
      const drawing = validDate(plan.drawFrom) && day >= plan.drawFrom;
      let regions = eligible;
      if (drawing) {
        const draw = snapshot.dayDraw;
        if (!object(draw) || draw.day !== day || !eligible.includes(draw.reg)) return unavailable('raid', '今日抽签地区尚未加载');
        regions = [draw.reg];
      }
      if (!regions.length || regions.some(reg => !natural(plan.bossesToday[reg]) || plan.bossesToday[reg] < 1))
        return unavailable('raid', '当日首领数据未完整加载');
      const data = snapshot.raids;
      const done = data === null ? {} : data?.doneTodayByRegion;
      const bosses = data === null ? {} : data?.doneBossTodayByRegion;
      if (!object(done) || !object(bosses)) return unknown('raid', '无法确认今日捕获记录');
      const details = { regions: regions.map(region => {
        const boss = plan.bossesToday[region], mark = done[region], id = bosses[region];
        const known = mark == null || mark === 0 ? false : !timestamp(mark) || mark <= 0 ? null
          : id == null ? null : natural(id) ? id === boss : null;
        const active = !!snapshot.raidEvent?.raid && snapshot.raidEvent.reg === region &&
          snapshot.raidEvent.date === day && snapshot.raidEvent.id === boss;
        return { region, regionLabel: regionLabels[region], boss, done: known, active };
      }) };
      const uncertain = details.regions.some(r => r.done === null);
      const n = details.regions.filter(r => r.done).length, active = details.regions.some(r => !r.done && r.active);
      const state = uncertain ? 'unknown' : n === regions.length ? 'done' : active ? 'in-progress' : 'todo';
      const names = regions.map(reg => regionLabels[reg]).join('、');
      return row('raid', state, uncertain ? null : progress(n, regions.length, 'completed'),
        names + ' · ' + (uncertain ? '旧捕获记录或首领无法核对' : active ? '正在进行，捕获成功才算完成'
          : n === regions.length ? '今日捕获已完成' : '等待今日捕获成功'), { details,
          nextStep: state === 'todo' ? '待捕获' + (regions.length > 1 ? ' · 剩余 ' + (regions.length - n) + ' 个地区' : '') : captions[state] });
    }
    function gifts() {
      const g = snapshot.gifts;
      if (g?.state === 'sign-in') return unavailable('gifts', '登录游戏账号后查看好友礼物');
      if (dayKey(snapshot.observedAt) !== day || g?.state !== 'ready' || !natural(g.incoming) || !natural(g.sendable))
        return unavailable('gifts', '打开好友页同步礼物');
      return row('gifts', g.incoming || g.sendable ? 'todo' : 'done', null,
        g.incoming || g.sendable ? '打开好友页收取或赠送礼物' : '当前没有待收或可送的礼物',
        { details: { incoming: g.incoming, sendable: g.sendable }, priority: g.incoming ? 'claim' : g.sendable ? 'start' : 'done',
          nextStep: g.incoming || g.sendable ? ['待收 ' + g.incoming, '可送 ' + g.sendable].join(' · ') : '已完成' });
    }
    function trade() {
      const data = snapshot.trade;
      if (!object(data)) return unknown('trade', '交换数据未就绪');
      if (data.on === false) return unknown('trade', '在线交换额度需由游戏页面被动加载，尚无可靠记录');
      if (data.on !== true) return unknown('trade', '交换模式未确认');
      // 原生 WorldTrade 按本机 Date 的巴黎日期清零，而其他项目用 Game.time。
      if (dayKey(snapshot.observedAt) !== day) return unknown('trade', '交易日期与游戏日期不同，等待时钟校准');
      const caps = data.caps;
      if (!Array.isArray(caps) || caps.length !== 3 || caps.some(c => !natural(c) || c < 1)) return unknown('trade', '交换等级额度数据不完整');
      const current = data.day;
      let uses = [0, 0, 0];
      if (data.reset1912 && current != null) {
        if (!object(current) || !validDate(current.d) || current.d > day) return unknown('trade', '交换日期记录不可信');
        if (current.d === day) {
          if (!Array.isArray(current.ns) || current.ns.length !== 3 || current.ns.some(n => !natural(n))) return unknown('trade', '当日交换计数不完整');
          uses = current.ns;
        }
      }
      if (!Array.isArray(data.outs)) return unknown('trade', '无法确认当日挂单预留');
      const reserved = [0, 0, 0];
      for (const out of data.outs) {
        if (!object(out) || (out.day != null && (!validDate(out.day) || out.day > day))) return unknown('trade', '挂单日期不可信');
        if (out.day != null && out.day !== day) continue;
        if (!natural(out.tier) || out.tier >= 3) return unknown('trade', '挂单等级未识别');
        reserved[out.tier]++;
      }
      const breakdown = tiers.map((label, i) => ({ label, value: uses[i], limit: caps[i], reserved: reserved[i],
        remaining: Math.max(0, caps[i] - uses[i] - reserved[i]) }));
      const total = uses.reduce((a, b) => a + b, 0), limit = caps.reduce((a, b) => a + b, 0);
      const occupied = reserved.reduce((a, b) => a + b, 0), available = breakdown.reduce((n, b) => n + b.remaining, 0);
      const finished = breakdown.every(b => b.value >= b.limit), waiting = occupied > 0 && available === 0;
      return row('trade', finished && !occupied ? 'done' : occupied ? 'in-progress' : 'todo',
        progress(total, limit, 'completed'), occupied ? '已成交 ' + total + ' 次，另有 ' + occupied + ' 个挂单占用额度（尚未成交）'
          : finished ? '今日交换额度已用完' : '按三个稀有度额度分别计算，成交才算完成',
        { breakdown, details: { confirmed: total, occupied, available,...(natural(data.postSlots)?{postSlots:data.postSlots}:{}) }, priority: waiting ? 'wait' : finished ? 'done' : 'start',
          nextStep: waiting ? '等待结算 · 挂单占用 ' + occupied : finished ? '已完成' : '剩余额度 ' + available + ' 次' + (occupied ? ' · 挂单占用 ' + occupied : '') });
    }
    const tasks = trusted ? [dailyRun('candy', '糖果工厂'), dailyRun('bloc', '口味方块'), under(), raid(), trade(), gifts()]
      : Object.keys(labels).map(id => unknown(id, snapshot?.lost ? '游戏活动权已丢失，等待实时来源' : '游戏时钟或实时数据待核对'));
    return { dayKey: day, resetAt, resetZone: zone, generatedAt, gameTime: trusted ? time : null, tasks };
  }
  function read() {
    // 调用方可见时每秒一次；独立实时来源，失联不回退未经验证的落盘记录。
    return compute(root.document?.hidden ? null : root.PCG_NATIVE_NAVIGATION?.dailyStatus?.() ?? null);
  }
  root.PCG_TODAY_TASKS = { compute, read, dayKey, nextDay };
})(typeof window !== 'undefined' ? window : globalThis);
