// 路闪诊断只保留白名单事实，按账号背包隔离，不导出账号、UID或完整存档。
(function (root) {
  'use strict';
  const PREFIX = 'pcg.roadJournal.v1.', LIMIT = 200;
  const number = v => Number.isSafeInteger(v) && v >= 0 ? v : null;
  const labels = { navigation: '进图等待', conditions: '投球条件', selected: '选择目标', route: '路线变更', source: '来源过章', landing: '进图核对',
    encounter: '实遇异色', state: '追踪状态', berry: '树果操作', result: '本轮结果', control: '操作开关', data: '实时数据' };
  function facts(track, save, now) {
    const a = save?.adv || {};
    return { target: number(track?.id), K: number(track?.K), chapter: number(a.chapter), node: number(a.node),
      base: number(save?.wildN), targetChapter: number(track?.chId),
      buffs: ['rare', 'dex', 'capture', 'shiny'].flatMap(family => {
        const b = root.PCG_BERRIES.active(save, family, now);
        return b ? [{ family, key: b.key, until: b.until }] : [];
      }) };
  }
  function clean(row) {
    if (!row || !Number.isFinite(row.at) || !labels[row.type]) return null;
    return { at: row.at, type: row.type, text: String(row.text || '').slice(0, 260),
      target: number(row.target), K: number(row.K), chapter: number(row.chapter), node: number(row.node),
      base: number(row.base), targetChapter: number(row.targetChapter), enemy: number(row.enemy),
      buffs: (Array.isArray(row.buffs) ? row.buffs : []).filter(b => ['rare', 'dex', 'capture', 'shiny'].includes(b?.family) &&
        root.PCG_BERRIES.catalog[b.key]?.family === b.family && Number.isFinite(b.until))
        .slice(0, 4).map(({ family, key, until }) => ({ family, key, until })) };
  }
  function create(options = {}) {
    const storage = options.storage || root.chrome?.storage?.local, clock = options.clock || Date.now;
    const scopes = new Map();
    let scope = '', previous = null, navigationKey = '', chain = Promise.resolve(), serial = 0, captureMemo = null;
    function bucket(key = scope) {
      if (!scopes.has(key)) scopes.set(key, { rows: [], loaded: false, dirty: false, revision: 0 });
      return scopes.get(key);
    }
    function sync(save) {
      const key = root.PCG_BERRIES.scope(save);
      if (key !== scope) { scope = key; previous = null; navigationKey = ''; captureMemo = null; }
      if (!key) return;
      const b = bucket();
      if (b.loading || b.loaded) return b.loading;
      const revision = b.revision;
      b.loading = Promise.resolve().then(() => storage?.get?.(PREFIX + key)).then(data => {
        if (b.revision !== revision) return;
        const old = (Array.isArray(data?.[PREFIX + key]) ? data[PREFIX + key] : []).map(clean).filter(Boolean);
        b.rows = [...old, ...b.rows].slice(-LIMIT);
      }).catch(() => {}).finally(() => { b.loaded = true; b.loading = null; });
      return b.loading;
    }
    function record(type, text, track, save, extra = {}) {
      sync(save);
      if (!scope || !labels[type]) return;
      const row = clean({ at: clock(), type, text, ...facts(track, save, clock()), enemy: extra.enemy });
      const b = bucket();
      const last = b.rows.at(-1);
      if (last && ['type', 'text', 'target', 'K', 'chapter', 'targetChapter', 'enemy'].every(k => last[k] === row[k])) return;
      b.rows.push(row); b.rows = b.rows.slice(-LIMIT); b.dirty = true; serial++;
    }
    function observe(track, save, state) {
      if (!save) return;
      sync(save);
      if (!track || track.scope !== scope) return;
      const key = track.id + ':' + track.K, a = save.adv || {};
      const current = { key, chapter: a.chapter, targetChapter: track.chId, restarted: !!track.restarted, retry:!!track.landingRecoveryUsed,
        failure: track.failure || '', state: state?.state, reason: state?.reason || '' };
      if (!previous || previous.key !== key) record('selected', (track.manual ? '手动选择目标：' : '自动选择目标：') + (root.PC_DATA[track.id]?.n || '#' + track.id), track, save);
      else {
        if (previous.targetChapter !== current.targetChapter) record('route', '目标路线重新规划', track, save);
        if (previous.chapter !== current.chapter) record(current.restarted ? 'route' : 'source',
          current.restarted ? '已确认进入目标章节，不再自动重开本轮' : '观察到来源章节变化，是否可继续以追踪复核为准', track, save);
        if (!previous.retry&&current.retry)record('landing','实地图 '+(track.landingRoute??'未知')+' 与计划 '+(track.expectedRoute??'未知')+' 不同；仅一次改用同目标下一入口 K '+track.entryK,track,save);
        if (!previous.restarted && current.restarted) record('landing', (track.landingUnverified?'原生进图已发生，实际地图落点未通过物种核对':'实际地图落点已通过核对')+' · 计划 '+(track.expectedRoute??'未知')+' / 实际 '+(track.landingRoute??'未知')+' · 节点 '+(track.landingIndex??'未知')+' · '+(track.landingPhase??'未知时段')+'/'+(track.landingWeather??'无天气或未知')+' · 预计物种 '+(track.landingSpecies?.join(',')||'未知'), track, save);
        if (current.failure && previous.failure !== current.failure) record('state', current.failure, track, save);
        if (state && (previous.state !== current.state || previous.reason !== current.reason))
          record('state', current.reason || root.PCG_ROAD_JOURNAL.stateName(current.state), track, save);
      }
      // 日志的预计投球说明不是捕获执行许可；同一只读原生快照和同一秒无需每75ms重复遍历图鉴。
      // 实遇战斗、路线/物种变化、新快照及下一秒都会重新核对，实际提交仍走精确复核。
      const captureKey=[track.id,track.K,track.chId,track.rate,track.veiled,track.special,track.roam,track.override,Math.floor(clock()/1000)].join('|');
      if(captureMemo?.save!==save||captureMemo.key!==captureKey)captureMemo={save,key:captureKey,result:root.PCG_CAPTURE_OUTCOME.evaluate(save,track,track.K)};
      const capture = captureMemo.result;
      current.capture = [capture.state, capture.note, capture.liveRate, capture.berryUntil].join('|');
      if (current.capture !== previous?.capture) record('conditions', (root.PC_DATA[track.id]?.n || '#' + track.id) +
        '：' + capture.label + ' · ' + (capture.note || capture.reason || '') +
        (capture.liveRate != null ? ' · 已按实际战斗捕获规则复核' : ''), track, save);
      // 高频观察不覆盖上一次低频状态，避免同一状态被每帧重复记录。
      if (!state && previous?.key === key) { current.state = previous.state; current.reason = previous.reason; }
      previous = current;
      const b = a.battle, enemy = b?.enemies?.find(e => e?.shiny);
      if (enemy && (b.wk === track.K || enemy.wk === track.K))
        record('encounter', (enemy.id === track.id ? '实遇目标异色；等待结算入包证据' : '实遇异色与所选物种不一致，保留实际阶段记录')+' · 原生捕获率 '+(b.rate??'未知')+' · 捕获开关 '+(a.capture?.on===true?'开':a.capture?.on===false?'关':'未知')+' / 异色优先 '+(a.capture?.shiny===true?'开':a.capture?.shiny===false?'关':'未知'), track, save, { enemy: enemy.id });
    }
    function navigation(track, save, text) {
      if (!track || !save || !text || track.restarted) return;
      sync(save);
      if (track.scope !== scope) return;
      const key = [scope, track.id, track.K, text].join('|');
      if (key === navigationKey) return;
      navigationKey = key; record('navigation', text, track, save);
    }
    function flush() {
      chain = chain.catch(() => {}).then(async () => {
        for (const [key, b] of scopes) {
          if (!b.dirty) continue;
          await b.loading;
          b.dirty = false;
          try { await storage?.set?.({ [PREFIX + key]: b.rows.slice(-LIMIT) }); }
          catch { b.dirty = true; }
        }
      });
      return chain;
    }
    function list() { return scope ? bucket().rows.map(row => clean(row)) : []; }
    function clear() {
      if (!scope) return;
      const b = bucket(); b.revision++; b.rows = []; b.dirty = true; serial++;
      void flush();
    }
    return { sync, record, observe, navigation, flush, list, clear,
      exportText: () => JSON.stringify({ format: 1, version: root.chrome?.runtime?.getManifest?.().version || '', events: list() }, null, 2),
      get serial() { return serial; } };
  }
  function stateName(state) {
    return ({ pending: '追踪中', ready: '准备进图', waiting: '已进图', deferred: '目标暂存', paused: '暂停复核',
      holding: '等待恢复', settling: '等待结算', missed: '已错过进图', completed: '本轮结束' })[state] || '等待目标';
  }
  function bind(host, journal) {
    const box = host.querySelector?.('#pc-road-journal');
    if (!box) return { render() {} };
    const out = box.querySelector('ol'), status = box.querySelector('[role="status"]'), all=box.querySelector('[data-journal="all"]');let round=null;
    function render() {
      if (!box.open) return;
      const rows = (round?journal.list().filter(row=>row.target===round.id&&row.K===round.K):journal.list().slice(-15)).reverse();if(all)all.hidden=!round;
      out.replaceChildren(...rows.map(row => {
        const li = root.document.createElement('li');
        li.textContent = new Date(row.at).toLocaleTimeString('zh-CN', { hour12: false }) + ' · ' + labels[row.type] +
          ' · ' + row.text + (row.K !== null ? '（目标 K=' + row.K + '）' : '');
        return li;
      }));
      status.textContent = round?(rows.length?'本轮目标记录 · '+rows.length+' 条':'当前账号暂无本轮记录'):rows.length ? '显示最近15条；导出包含当前账号背包最多200条记录，不含账号或个体UID。' : '当前账号背包暂无记录';
    }
    if(all)all.onclick=()=>{round=null;render();};
    box.addEventListener('toggle', render);
    box.querySelector('[data-journal="export"]').onclick = () => {
      try {
        const url = root.URL.createObjectURL(new Blob([journal.exportText()], { type: 'application/json' }));
        const a = root.document.createElement('a');
        a.href = url; a.download = '火箭队-路闪记录.json'; a.click();
        root.setTimeout(() => root.URL.revokeObjectURL(url), 1000);
      } catch { status.textContent = '导出失败，请稍后重试'; }
    };
    box.querySelector('[data-journal="clear"]').onclick = () => { journal.clear(); render(); };
    return { render, focusRound(id,K){round=Number.isSafeInteger(id)&&Number.isSafeInteger(K)?{id,K}:null;render();} };
  }
  root.PCG_ROAD_JOURNAL = { create, bind, stateName };
})(typeof window !== 'undefined' ? window : globalThis);
