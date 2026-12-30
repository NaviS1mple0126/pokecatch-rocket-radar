// 抵达环境只是实测速度下的预警；始终保留进图前即时校验。
(function (root) {
  'use strict';
  const HOUR = 3600000, HORIZON = 8 * HOUR;
  function boundaries(save, start, end) {
    const points = new Set();
    const add = at => { if (Number.isFinite(at) && at > start && at <= end) points.add(at); };
    const period = ms => { for (let t = (Math.floor(start / ms) + 1) * ms; t <= end; t += ms) add(t); };
    period(root.PC_ENCOUNTER_DATA.weather.SLOT_MS || HOUR);
    period(3 * HOUR); period(24 * HOUR);
    const date = new Date(start);
    for (let d = 0; d <= 1; d++) for (const h of [0, 8, 10, 20])
      add(new Date(date.getFullYear(), date.getMonth(), date.getDate() + d, h).getTime());
    const parisDay = root.PCG_ENCOUNTERS.parisDay;
    if (parisDay(start) !== parisDay(end)) {
      let low = start, high = end;
      while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (parisDay(mid) === parisDay(start)) low = mid; else high = mid;
      }
      add(high);
    }
    for (const b of Object.values(save.buffs || {})) add(b?.until);
    for (const r of Object.values(save.roam?.at || {})) add(r?.until);
    add((save.vivz?.at || 0) + 30 * 24 * HOUR);
    return [...points].sort((a, b) => a - b);
  }
  function assess(track, save, eta, options = {}) {
    const now = options.now ?? Date.now();
    const unknown = text => ({ level: 'unknown', text, rank: 1 });
    if (!track || !save || track.failure || root.PCG_BERRIES.scope(save) !== track.scope)
      return unknown('等待有效目标与实时进度');
    if (!eta || eta.length !== 2 || !eta.every(v => Number.isFinite(v) && v >= 0) || eta[1] < eta[0])
      return unknown('实测速度尚未稳定，抵达环境暂不能估计');
    if (eta[1] > HORIZON) return unknown('目标较远，临近后再评估抵达环境');
    const early = now + eta[0], late = now + eta[1];
    const transitions = boundaries(save, now, late);
    const times = new Set([now, early, Math.floor((early + late) / 2), late]);
    for (const t of transitions) { times.add(t); times.add(t - 1); }
    if (times.size > 160) return unknown('环境变化过多，保留即时复核');
    const create = options.create || root.PCG_ENCOUNTERS.create, makeOdds = options.odds || root.PCG_ACTUAL_ODDS.create;
    const inspect = at => {
      const engine = create(save, at), odds = makeOdds(save, at);
      const nodes = engine.nodes(track.chId), base = root.PCG_ROAD_SHINY.wildBase(save).base;
      const entries = track.restarted ? [track.entryK] : (track.entryPool || track.entries || [track.entryK]).filter(k => k >= base);
      let best = 0;
      if(track.natural){const n=root.PCG_ROUTING.natural(save,base,track.K,engine,ch=>odds.eligible(ch, track.tier, track.K));best=n?.chId===track.chId?n.candidates.find(c=>c.id===track.id)?.probability||0:0;}
      else for (const entry of entries.slice(0, 24)) {
        const node = nodes[track.K - entry];
        if (!node) continue;
        const p = engine.predict(node, track.chId, track.K);
        const c = (p?.candidates || (p ? [{ id: p.id, probability: 1 }] : [])).find(c => c.id === track.id && !c.veiled);
        best = Math.max(best, c?.probability || 0);
      }
      if (!odds.eligible(track.chId, track.tier, track.K)) return { ok: false, reason: '闪率加成可能在抵达前失效' };
      const capture = root.PCG_CAPTURE_OUTCOME.evaluate(save, track, track.K, odds);
      if (capture.state !== 'catch') return { ok: false, reason: '投球条件可能在抵达前失效' };
      return best > 0 ? { ok: true, probability: best } : { ok: false, reason: '天气、时段、潮汐或遭遇池变化后可能遇不到目标' };
    };
    const current = inspect(now);
    for (const at of [...times].sort((a, b) => a - b)) {
      if (at < early || at > late) continue;
      const state = inspect(at);
      if (!state.ok || state.probability + 1e-9 < (track.probability || current.probability || 0))
        return { level: 'risk', rank: 2, at, text: '抵达预警：' + (state.reason || '目标阶段概率可能降低') + '；临近仍按实时条件复核' };
    }
    if (!current.ok) return { level: 'future', rank: 1, text: '抵达时可能恢复目标条件；当前仍等待实时路线，不提前进图' };
    return { level: 'stable', rank: 0, text: '按实测速度，预计抵达区间未发现环境冲突；临近仍需复核' };
  }
  function create() {
    let saveRef, key = '', value, until = 0;
    return { assess(track, save, eta, now = Date.now()) {
      const signature = [track?.id, track?.K, track?.chId, track?.entryK, track?.restarted,
        track?.probability, track?.entries?.join(','), eta?.map(x => Math.round(x / 1000)).join(',')].join('|');
      if (saveRef !== save || key !== signature || now >= until || now < until - 5000) {
        saveRef = save; key = signature; until = now + 5000; value = assess(track, save, eta, { now });
      }
      return value;
    } };
  }
  root.PCG_ARRIVAL_RISK = { assess, boundaries, create };
})(typeof window !== 'undefined' ? window : globalThis);
