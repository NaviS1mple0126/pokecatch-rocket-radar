// 目标识别和副本结果收集均只读输入；可同时用于观察窗与隔离沙盒。
(function (root) {
  'use strict';
  const stages = { chromaCapture: '异色捕获阶段', chromaChallenge: '异色挑战阶段', elite: '精英挑战阶段',
    megaCapture: 'Mega 捕获阶段', megaRaid: 'Mega 团战', raid: '活动团战捕获', riddle: '谜题阶段',
    legend: '神兽区域', event: '活动挑战阶段' };
  const idOf = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  const challenge = target => ['chromaChallenge', 'elite', 'riddle', 'event', 'megaRaid'].includes(target?.stage);
  function describe(save) {
    const adv = save?.adv;
    if (!adv) return null;
    if (adv.zone) {
      const zone = adv.zone, id = idOf(zone.foe ?? zone.id), zoneId = idOf(zone.id);
      if (!id || !zoneId) return null;
      const stage = zone.riddle ? 'riddle' : zone.chroma === 2 ? 'chromaCapture' : zone.chroma === 1 ? 'chromaChallenge'
        : zone.mcap ? 'megaCapture' : zone.mch ? 'megaRaid' : zone.elite ? 'elite' : 'legend';
      return { kind: 'zone', id, zoneId, stage, shiny: zone.chroma === 1 || zone.chroma === 2 ? true : null };
    }
    if (adv.event) {
      const id = idOf(adv.event.id);
      if (!id) return null;
      return { kind: 'event', id, zoneId: null, stage: adv.event.raid ? 'raid' : 'event', shiny: null };
    }
    return null;
  }
  function same(a, b) {
    return !a && !b || !!a && !!b && ['kind', 'id', 'zoneId', 'stage', 'shiny'].every(key => a[key] === b[key]);
  }
  function create(requestedSave, loadedSave, isLegend) {
    const target = describe(requestedSave), loaded = describe(loadedSave), matches = same(target, loaded);
    const events = [], recorded = new Set(), summaries = new Set();
    const owned = save => [...(save?.mons || []), ...(save?.pension?.mons || []).map(row => row?.mon)].filter(Boolean);
    const baseline = new Set(owned(loadedSave).map(mon => mon.uid).filter(Boolean));
    let previous = 0, count = 0, captured = false, exit = null, current = loaded, pending = false, completed = false;
    const record = (capture, from, to, source) => {
      const id = idOf(capture.id);
      if (!id) return;
      const shiny = typeof capture.shiny === 'boolean' ? capture.shiny : null, legend = !!isLegend(id);
      if (target?.id === id && (target.shiny !== true || shiny === true)) captured = true;
      if (!(legend || shiny || /raid|mega/i.test(capture.where || '') || source === 'raid')) return;
      const key = id + '|' + shiny;
      if (recorded.has(key)) return;
      recorded.add(key);
      events.push({ id, shiny, legend, from, to, source });
    };
    function collect(sum, save, from, to) {
      const captures = sum.captures || [];
      for (let i = previous; i < captures.length; i++) { record(captures[i], from, to, 'capture'); count++; }
      previous = captures.length;
      for (const source of ['legend', 'raid']) {
        const item = sum[source], id = idOf(item?.id), key = source + '|' + id;
        if (!item?.caught || !id || summaries.has(key)) continue;
        // 原生汇总与入包发生在同一步，只扫描一次；避免完成后每步遍历整份背包。
        summaries.add(key);
        // 精英胜利或区域完成不能单独作为成功捕获证据。
        if (source === 'legend' && target?.id === id && challenge(target)) continue;
        if (captures.some(row => Number(row.id) === id)) continue;
        const received = owned(save).find(mon => Number(mon.id) === id && mon.uid && !baseline.has(mon.uid));
        if (!received) { if (target?.id === id) completed = true; continue; }
        const shiny = typeof item.shiny === 'boolean' ? item.shiny
          : typeof received.shiny === 'boolean' ? received.shiny
            : matches && target?.id === id && target.shiny === true ? true : null;
        record({ ...item, shiny }, from, to, source); count++;
      }
      current = describe(save);
      pending = !!save?.adv?.pending;
      if (target && matches && !exit && !same(target, current)) {
        exit = { from, to, kind: !current ? 'left' : current.id !== target.id || current.kind !== target.kind ? 'changed' : 'stageChanged',
          target: current };
      }
    }
    function report() {
      const status = !matches ? 'mismatch' : !target ? 'noTarget' : captured ? 'captured'
        : completed ? 'completedUnconfirmed' : exit ? exit.kind : pending ? 'pending' : 'active';
      return { target, loaded, matches, status, current, exit, captured };
    }
    return { collect, report, events, get captures() { return count; } };
  }
  function statusText(row) {
    if (row?.status === 'mismatch') return '副本装载后的目标或阶段与快照不一致，本次不能提供目标重进建议，请回游戏重新准备。';
    if (!row?.target || row.status === 'noTarget') return '快照中没有特殊区域目标，副本按普通路线推进。';
    if (row.status === 'captured') return '副本记录到目标捕获成功，实际结果仍以游戏结算为准。';
    if (row.status === 'completedUnconfirmed') return '副本记录到特殊区域完成，但缺少目标成功入包证据，不能当作已经捕获；请回游戏核对。';
    if (row.status === 'left') return challenge(row.target)
      ? '副本已退出挑战区域，随后按普通章节推进；挑战胜利不等于捕获，请在游戏中确认已进入捕获阶段。'
      : '副本已离开目标区域，未记录到目标成功捕获，请回游戏核对当前区域与活动状态。';
    if (row.status === 'changed') return '副本目标已改变，未记录到原目标捕获，请重新核对目标。';
    if (row.status === 'stageChanged') return '副本中的目标阶段已变化，未记录到目标捕获，请回游戏核对。';
    if (row.status === 'pending') return '副本正在等待游戏选择或奖励处理，未记录到目标成功捕获。';
    return challenge(row.target) ? '快照处于挑战阶段，本次未记录到目标成功捕获，请先确认已进入捕获阶段。'
      : '副本结束时仍在目标区域，本次覆盖时间内未记录到目标成功捕获；不代表没有遭遇。';
  }
  root.PCG_OFFLINE_TARGET = { describe, same, create, stages, challenge, statusText };
})(globalThis);
