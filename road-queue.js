// 指定队列只管理扩展任务；只有对应K新UID的异色入包证据才能减数。
(function (root) {
  'use strict';
  const PREFIX = 'pcg.roadQueue.v1.';
  function normalize(rows) {
    const out = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const id = Number(row?.id), amount = Number(row?.amount), done = Number(row?.done || 0);
      if (!Number.isSafeInteger(id) || !root.PC_DATA[id] || !Number.isSafeInteger(amount) || amount < 1 || amount > 99 ||
        !Number.isSafeInteger(done) || done < 0 || done > amount || out.some(r => r.id === id)) continue;
      out.push({ id, amount, done }); if (out.length >= 24) break;
    }
    return out;
  }
  function create(options = {}) {
    const storage = options.storage || root.chrome?.storage?.local;
    let scope = '', rows = [], enabled = false, loaded = false, generation = 0, pending = null;
    let proofs = [], attempts = [], after = {}, message = '', writing = Promise.resolve(), revision = 0;
    function persist() {
      if (!scope || !loaded) return writing;
      const key = PREFIX + scope, value = { rows: normalize(rows), enabled, proofs: proofs.slice(-200),
        attempts: attempts.slice(-24), after: { ...after } };
      writing = writing.catch(() => {}).then(() => storage?.set?.({ [key]: value })).catch(() => { message = '队列未能保存，刷新前请重试'; });
      return writing;
    }
    function sync(save) {
      const next = root.PCG_BERRIES.scope(save);
      if (next === scope && (loaded || pending)) return pending || Promise.resolve();
      scope = next; rows = []; enabled = false; loaded = false; proofs = []; attempts = []; after = {}; message = '';
      const token = ++generation;
      if (!scope) { loaded = true; return Promise.resolve(); }
      const key = PREFIX + scope;
      pending = writing.catch(() => {}).then(() => storage?.get?.(key)).then(data => {
        if (token !== generation) return;
        const value = data?.[key]; rows = normalize(value?.rows);
        enabled = !!value?.enabled && rows.some(r => r.done < r.amount);
        proofs = (Array.isArray(value?.proofs) ? value.proofs : []).filter(v => typeof v === 'string').slice(-200);
        attempts = (Array.isArray(value?.attempts) ? value.attempts : []).filter(a => Number.isSafeInteger(a.id) && Number.isSafeInteger(a.K) && Array.isArray(a.uids)).slice(-24);
        for (const [id, K] of Object.entries(value?.after || {})) if (Number.isSafeInteger(K)) after[id] = K;
      }).catch(() => { if (token === generation) message = '读取队列失败，未自动启动'; }).finally(() => {
        if (token === generation) { loaded = true; pending = null; revision++; }
      });
      return pending;
    }
    function change(fn) { if (!loaded || !scope) return false; fn(); generation++; revision++; void persist(); return true; }
    function add(id, amount = 1) {
      id = Number(id); amount = Number(amount);
      if (!root.PC_DATA[id] || !Number.isSafeInteger(amount) || amount < 1 || amount > 99) return false;
      return change(() => {
        const row = rows.find(r => r.id === id);
        if (row) row.amount = Math.min(99, row.amount + amount);
        else if (rows.length < 24) rows.push({ id, amount, done: 0 });
      });
    }
    function remove(id) { return change(() => { rows = rows.filter(r => r.id !== Number(id)); if (!rows.some(r => r.done < r.amount)) enabled = false; }); }
    function toggle(on) { return change(() => { enabled = !!on && rows.some(r => r.done < r.amount); message = ''; }); }
    function wanted(id) { return enabled && rows.some(r => r.id === id && r.done < r.amount); }
    function skipped(id, K) { after[id] = Math.max(after[id] ?? -1, K); revision++; void persist(); }
    function begin(track) {
      if (!wanted(track?.id) || track.scope !== scope || !track.captureBefore) return;
      if (!attempts.some(a => a.id === track.id && a.K === track.K)) {
        attempts.push({ ...track.captureBefore }); attempts = attempts.slice(-24); void persist();
      }
    }
    function settle(save, track) {
      if (!loaded || root.PCG_BERRIES.scope(save) !== scope) return 0;
      let count = 0;
      for (const before of attempts) {
        const mon = root.PCG_CAPTURE_OUTCOME.confirmed(before, save);
        if (!mon) continue;
        const key = before.id + ':' + before.K + ':' + mon.uid;
        if (proofs.includes(key)) continue;
        proofs.push(key); proofs = proofs.slice(-200);
        const row = rows.find(r => r.id === before.id);
        if (row && row.done < row.amount) { row.done++; count++; }
      }
      if (track?.queueTarget && track.scope === scope &&
        root.PCG_TRACKING_CONTROLLER.round(track, save, save.wildN) === 'ended' && (after[track.id] ?? -1) < track.K) skipped(track.id, track.K);
      if (count) {
        if (!rows.some(r => r.done < r.amount)) { enabled = false; message = '指定队列已全部核实入包'; }
        else message = '已核实 ' + count + ' 只异色入包，重新规划剩余目标';
        revision++; void persist();
      }
      return count;
    }
    function plan(save, scan, routingFor, capture = root.PCG_CAPTURE_OUTCOME.evaluate) {
      if (!loaded || !enabled || root.PCG_BERRIES.scope(save) !== scope) return null;
      const base = scan.base, odds = root.PCG_ACTUAL_ODDS.create(save);
      // 按可执行闪点排序，同K以添加顺序决胜；失败不扣数量，顺延下一次机会。
      for (const hit of (scan.merged || []).slice(0, 12)) {
        const K = base + hit.gap;
        if (hit.gap < 0 || !odds.next({ merged: [hit] })) continue;
        const routing = routingFor(hit);
        for (const request of rows) {
          if (request.done >= request.amount || K <= (after[request.id] ?? -1)) continue;
          const row = routing.species.find(r => r.id === request.id);
          const route = row && root.PCG_ROUTING.selectRoute(row, base, true);
          if (!route || capture(save, route, K, odds).state !== 'catch') continue;
          return { next: hit, routing, row: { ...row, ...route, queueTarget: true } };
        }
      }
      return null;
    }
    function state() { return { scope, rows: rows.map(r => ({ ...r })), enabled, loaded, message, revision }; }
    return { sync, add, remove, toggle, wanted, begin, settle, plan, state, saved: () => writing };
  }
  root.PCG_ROAD_QUEUE = { create, normalize };
})(typeof window !== 'undefined' ? window : globalThis);
