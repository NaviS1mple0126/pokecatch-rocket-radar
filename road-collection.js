// 收集编排共用既有追踪控制器；队列和恢复只交付重新校验的目标。
(function (root) {
  'use strict';
  function bind(options) {
    const queue = root.PCG_ROAD_QUEUE.create(), resume = root.PCG_ROAD_RESUME.create();
    const doc = root.document, box = doc.getElementById('pc-collection-tools');
    const status = doc.getElementById('pc-collection-status'), toggle = doc.getElementById('pc-queue-on');
    const restoreBox = doc.getElementById('pc-resume-road');
    let authorized = false, scope = '', lease = null, acquiring = false, release = null, serial = 0;
    let loading = null, rendered = '', planning = null, plannedKey = '', plannedAt = 0;
    const read = options.read;
    function releaseLock() { serial++; if (release) release(); release = null; lease = null; acquiring = false; }
    function acquire(save) {
      const key = root.PCG_BERRIES.scope(save);
      if (lease === key) return true;
      if (acquiring || !key) return false;
      if (!root.navigator?.locks?.request) { if (status) status.textContent = '当前浏览器不支持任务互斥锁，保留队列但不自动启动或恢复'; return false; }
      acquiring = true; const token = ++serial;
      root.navigator.locks.request('pcg.road.collection.' + key, { ifAvailable: true }, async lock => {
        if (token !== serial) return;
        acquiring = false;
        if (!lock) return;
        lease = key;
        await new Promise(resolve => { release = resolve; options.refresh?.(); });
        if (token === serial) lease = null;
      }).catch(() => { if (token === serial) acquiring = false; });
      return false;
    }
    function dirty() { rendered = ''; plannedKey = ''; options.cancel?.(); options.refresh?.(); }
    if (restoreBox) restoreBox.onchange = e => {
      resume.configure(e.target.checked);
      if (e.target.checked) resume.authorize();
      dirty();
    };
    if (toggle) toggle.onchange = e => {
      if (!queue.state().loaded) return;
      authorized = !!e.target.checked;
      queue.toggle(authorized);
      if (authorized) { resume.authorize(); options.cancelAutomatic?.(); options.enable?.(); }
      else options.cancelQueue?.();
      dirty();
    };
    const form = doc.getElementById('pc-queue-add');
    if (form) form.onclick = () => {
      const query = doc.getElementById('pc-queue-species')?.value?.trim() || '';
      const id = /^#?\d+$/.test(query) ? Number(query.replace('#', '')) :
        Number(Object.keys(root.PC_DATA).find(id => root.PC_DATA[id]?.n === query));
      const amount = Number(doc.getElementById('pc-queue-amount')?.value || 1);
      if (!queue.add(id, amount)) { if (status) status.textContent = '请输入准确精灵名称或编号，数量1～99'; return; }
      dirty();
    };
    const list = doc.getElementById('pc-queue-list');
    if (list) list.onclick = e => {
      const id = Number(e.target?.closest?.('[data-remove-target]')?.dataset.removeTarget);
      if (!Number.isSafeInteger(id)) return;
      queue.remove(id); options.cancelQueue?.(id); dirty();
    };
    box?.addEventListener?.('toggle', () => render());
    function render() {
      const state = queue.state(), rs = resume.state();
      if (restoreBox) restoreBox.checked = rs.enabled;
      if (toggle) { toggle.checked = state.enabled && authorized; toggle.disabled = !state.loaded || !state.rows.some(r => r.done < r.amount); }
      if (status) status.textContent = !state.loaded || !rs.loaded ? '正在读取当前账号的收集任务' : rs.pending ? rs.message || '等待恢复旧任务'
        : state.enabled && authorized && lease !== scope ? '等待本账号其他标签释放追踪权' :
          state.enabled && !authorized ? '队列已保存，点击启用后继续；刷新自动续接需开启下方选项' : state.message || rs.message ||
            (state.enabled && authorized ? '按最早可执行闪点安排指定目标，失败不扣数量' : '队列未启动；数量按本任务新入包计算');
      if (!list || !box?.open) return;
      const signature = JSON.stringify(state.rows);
      if (signature === rendered) return;
      rendered = signature;
      list.replaceChildren(...state.rows.map(row => {
        const li = doc.createElement('li'), label = doc.createElement('span'), button = doc.createElement('button');
        label.textContent = (root.PC_DATA[row.id]?.n || '#' + row.id) + ' · 已核实 ' + row.done + '/' + row.amount + ' 只';
        button.type = 'button'; button.textContent = '移除'; button.dataset.removeTarget = String(row.id);
        li.append(label, button); return li;
      }));
    }
    function before(save) {
      const key = root.PCG_BERRIES.scope(save);
      if (scope !== key) { if (scope) options.cancelQueue?.(); releaseLock(); scope = key; authorized = false; plannedKey = ''; }
      const promise = queue.sync(save);
      if (promise !== loading) { loading = promise; promise.then(() => { if (loading === promise) { render(); } }); }
      const rs = resume.state(), qs = queue.state();
      if (!rs.loaded || !qs.loaded) { render(); return { hold: false }; }
      if (rs.blocked && options.enabled?.()) options.stop?.();
      if (rs.pending) {
        if (options.hold?.()) { render(); return { hold: true }; }
        if (!acquire(save)) { render(); return { hold: true }; }
        const result = resume.take(save);
        if (result.action === 'restore' || result.action === 'ended') {
          authorized = qs.enabled;
          if (result.settings) options.settings?.(result.settings);
          if (result.action === 'ended') { queue.settle(save, result.track); options.nextRound?.(); }
          else options.restore?.(result.track);
        } else if (result.action === 'reject') { authorized = false; options.stop?.(); releaseLock(); }
        render(); return { hold: result.action === 'wait' };
      }
      if (qs.enabled && !authorized) { render(); return { hold: true }; }
      if ((authorized && qs.enabled || rs.enabled && options.enabled?.()) && !acquire(save)) { render(); return { hold: true }; }
      render(); return { hold: false };
    }
    function plan(save, scan, routingFor, current) {
      const state = queue.state();
      if (!state.enabled || !authorized || lease !== scope) return null;
      if (current?.manual || current?.restarted || current?.failure) return null;
      if (current?.queueTarget && queue.wanted(current.id) && scan.base <= current.K &&
        root.PCG_CAPTURE_OUTCOME.evaluate(save, current, current.K).state === 'catch') return null;
      const signature = [state.revision, scan.base, root.PCG_ENCOUNTERS.create(save).cacheKey(),
        (scan.merged || []).slice(0, 12).map(h => scan.base + h.gap).join(',')].join('|');
      if (signature !== plannedKey || Date.now() - plannedAt > 1000) {
        plannedKey = signature; plannedAt = Date.now(); planning = queue.plan(save, scan, routingFor);
      }
      return planning || { waiting: true };
    }
    function observe(track, save, opts) {
      if (track?.queueTarget) queue.begin(track);
      const wasRunning = queue.state().enabled && authorized;
      queue.settle(save, track);
      if (track?.queueTarget && track.failure) { authorized = false; resume.stop(track.failure); options.stop?.(); releaseLock(); }
      if (wasRunning && !queue.state().enabled) { authorized = false; resume.stop('队列已完成，不继续抓取其他目标'); options.stop?.(); releaseLock(); }
      resume.observe(track, save, opts);
      render();
    }
    function stop() { authorized = false; queue.toggle(false); resume.stop(); releaseLock(); dirty(); }
    function manual() { resume.authorize(); if (queue.state().enabled && !authorized) authorized = true; }
    function suspend() { resume.stop('离线任务已接管，旧路闪不自动恢复'); authorized = false; releaseLock(); }
    function pagehide() { void resume.saved(); void queue.saved(); releaseLock(); }
    root.addEventListener?.('pagehide', pagehide);
    resume.ready.then(() => { render(); options.refresh?.(); });
    return { before, plan, observe, stop, manual, suspend, render,
      ready: () => !root.chrome?.storage?.local || resume.state().loaded && queue.state().loaded,
      active: () => queue.state().enabled && authorized,
      accepts: id => !queue.state().enabled || !authorized || queue.wanted(id),
      queue, resume };
  }
  root.PCG_ROAD_COLLECTION = { bind };
})(typeof window !== 'undefined' ? window : globalThis);
