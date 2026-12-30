// 只解释顶部当前地区最近闪点；不参与规划、目标选择或进图。
(function (root) {
  'use strict';
  function inspect({ nearest, base, save, odds, inventory, routingFor, targetK, track, includeNonBonusForms, name, tier, showAll }) {
    if (!nearest) return null;
    const K = base + nearest.gap, rows = routingFor(nearest).species.filter(row => !odds.eligible || odds.eligible(row.chId, nearest.tier));
    const items = rows.map(row => {
      const captureOutcome = root.PCG_CAPTURE_OUTCOME.evaluate(save, row, K, odds);
      const collection = inventory.inspect(row.id), shinyBonusGain = inventory.bonusGain(row.id);
      const validRoutes = (row.routes || [row]).filter(r => r.entryK >= base && r.j <= nearest.gap).length;
      const safe = !!(root.PCG_ROUTING.displayRoute || root.PCG_ROUTING.selectRoute)(row, base, true);
      const dexPass = root.PCG_HUD_UI.displayDexPass({ collection, shinyBonusGain }, includeNonBonusForms);
      const listPass = root.PCG_HUD_UI.filterCandidates([{ ...row, captureOutcome }], { name, tier, capturableOnly: !showAll }).length > 0;
      return { id: row.id, name: row.name, validRoutes, safe, captureOutcome, collection, shinyBonusGain, dexPass, listPass,
        visible: targetK === K && dexPass && listPass && safe && captureOutcome.state==='catch' };
    });
    const count = predicate => items.filter(predicate).length;
    const catches = count(r => r.captureOutcome.state === 'catch');
    const flee = count(r => r.captureOutcome.state === 'flee');
    const unknown = items.length - catches - flee;
    const safeCatch = count(r => r.safe && r.captureOutcome.state === 'catch');
    const eligible = count(r => r.safe && r.dexPass && r.captureOutcome.state === 'catch');
    const shown = count(r => r.safe && r.dexPass && r.listPass && r.captureOutcome.state === 'catch');
    const locked = !!track && track.K !== K && (!track.scope || track.scope === root.PCG_BERRIES.scope(save));
    const cause = r => r.captureOutcome.state === 'flee' ? 'flee' : r.captureOutcome.state !== 'catch' ? 'unknown'
      : !r.safe ? 'unsafe' : !r.dexPass ? r.collection.registered && !r.collection.gain ? 'duplicate' :
        r.shinyBonusGain === null ? 'bonusUnknown' : 'scope' : !r.listPass ? 'filter' : 'current';
    const reasons = Object.fromEntries(['flee','unknown','unsafe','duplicate','bonusUnknown','scope','filter','current'].map(key =>
      [key, count(r => cause(r) === key)]));
    items.forEach(r => { r.exclusion = cause(r); });
    let reason = '存在符合条件的可捕获候选', short = '存在可捕获候选';
    if (!items.length) { reason = '未找到当前可达路线的预测物种'; short = '无预测物种'; }
    else if (!catches) {
      reason = unknown ? '暂无预计投球通过候选，部分判定待核对' : '该闪点所有预测物种均预计会脱球';
      short = unknown ? '待核对' : '全部预计脱球';
    }
    else if (!safeCatch) { reason = '存在预计投球通过候选，但无安全入图路线'; short = '无安全路线'; }
    else if (!eligible) {
      const bonusPending = items.some(r => r.safe && r.captureOutcome.state === 'catch' && (!r.collection.registered || r.collection.gain > 0) && r.shinyBonusGain === null);
      reason = bonusPending ? '存在可捕获候选，但属性加成进度待核实或不满足当前图鉴筛选' : '存在可捕获候选，但不满足当前图鉴筛选';
      short = bonusPending ? '图鉴加成待核实' : '图鉴筛选排除'+(reasons.duplicate?'（仅重复 '+reasons.duplicate+' 种）':'');
    }
    else if (!shown) { reason = '存在可捕获候选，但被名称或稀有度筛选隐藏'; short = '列表筛选隐藏'; }
    else if (locked) { reason = '存在可捕获候选，当前追踪目标已锁定，暂未切换'; short = '当前目标锁定'; }
    else if (targetK !== K) { reason = '存在可捕获候选，当前候选列表对应其他闪点'; short = '候选目标不同'; }
    return { raw: rows, K, gap: nearest.gap, targetK, reason, short, items, catches, flee, unknown, eligible, locked, reasons, shown,
      routes: items.reduce((sum, row) => sum + row.validRoutes, 0),
      unregistered: count(r => !r.collection.registered), gain: count(r => r.collection.gain > 0), evolutionGain: count(r => r.collection.registered && r.collection.gain > 0),
      bonusGain: count(r => (!r.collection.registered || r.collection.gain > 0) && r.shinyBonusGain > 0),
      nonBonus: count(r => (!r.collection.registered || r.collection.gain > 0) && r.shinyBonusGain === 0),
      dexOnly: count(r => r.shinyBonusGain === 0 && r.collection.gain > 0),
      bonusUnknown: count(r => (!r.collection.registered || r.collection.gain > 0) && r.shinyBonusGain === null), visible: count(r => r.visible),
      visibleGroups: root.PCG_HUD_UI.displayGroupCount(items.filter(r => r.visible), includeNonBonusForms), includeNonBonusForms };
  }
  let rngScope='',rngAt=0,rngState=null;
  function updateRng(get,options){
    const row=get('pc-road-rng-status'),details=get('pc-nearest-diagnostic');if(!row)return;
    const scope=root.PCG_BERRIES.scope(options?.save),now=Date.now();
    if(scope!==rngScope){rngScope=scope;rngAt=0;rngState=null;}
    if(!scope||root.document?.hidden||(!details?.open&&!options?.track)){row.hidden=true;return;}
    if(!rngAt||now-rngAt>=2000){rngAt=now;rngState=root.PCG_NATIVE_NAVIGATION?.roadRuleStatus?.()||null;}
    const rng=rngState?.verified?'路闪基础随机序列已核验（不代表已核实所有路线或投球规则）':'路闪基础随机序列待独立核验；其他能力按各自状态判断';
    const w=options.save?.adv?.stageOdds,text=rng+(w===undefined?'':w==='baseline'?'；家族权重与随包基线一致，原生算法待核实':Array.isArray(w)?'；普通野遇家族权重 '+w.join(' / ')+'（原生）':'；家族概率待核实，仍可预测不依赖它的落点');
    const h=options.save?.adv?.habitatStamp,detail=text+(h?h.verified?'；已核实普通栖息地基础权重读取（新物种/条件变化另行核实）':h.rejected?'；栖息地规则变化，受影响落点待核实':'；栖息地规则待核实，未变化的表按随包参考':'');
    const snapshot=options.save,current=options.track?.chId??snapshot?.adv?.chapter,world=snapshot?.nativeEncounterData;
    const messages=[];
    if(snapshot?.adv?.roadRate?.capture===false)messages.push('投球规则已变，等待适配，不按旧概率自动追踪');
    if(world?.chapters?.[current]===false)messages.push('该章地图或地区规则有变，已保留目标');
    if(world?.world&&world.world.weather!==true)messages.push('室外天气规则待核实');
    const all=[detail,...messages].join('；');row.hidden=false;if(row.textContent!==all)row.textContent=all;
  }
  function update(get, options) {
    // 诊断故障不阻断原有主循环；等待实时数据时主动清空旧结论。
    let result = null;
    try { if (options) result = inspect(options); } catch { /* 诊断暂不可用 */ }
    try { root.PCG_HUD_UI.renderNearestDiagnostic(get, result); } catch { /* 不干扰原有业务 */ }
    try { updateRng(get,options); } catch { /* 只读诊断失败不影响现有追踪 */ }
    return result;
  }
  function bindExecutionRecovery(get,coordinator,{pause,notice,changed,clock=Date.now}){
    let record=null,checkedAt=0,lastScope='',flight=false;
    function paint(){
      const row=get('pc-road-execution-recovery'),reason=get('pc-road-execution-reason'),button=get('pc-road-execution-reset');
      if(!row||!reason||!button)return;
      row.hidden=!record;button.hidden=!!record?.invalid;
      reason.textContent=record?(record.invalid?'进图操作记录暂不可核实，已暂停自动切图':'上次进图结果待核实，确认当前地图与闪点后解除；不会自动继续'):'';
    }
    function sync(save){
      const scope=root.PCG_BERRIES.scope(save),now=clock();
      if(scope!==lastScope){record=null;lastScope=scope;checkedAt=0;paint();}
      if(!scope||flight||now-checkedAt<1000)return;
      checkedAt=now;flight=true;
      coordinator.peek(save).then(r=>{if(r!==undefined&&scope===lastScope){record=r;paint();}}).catch(()=>{}).finally(()=>{flight=false;});
    }
    const button=get('pc-road-execution-reset');
    if(button)button.onclick=async e=>{
      if(e?.isTrusted!==true||!record||record.invalid)return;
      const expected=record;pause();
      if(await coordinator.reset(expected)){if(record?.id===expected.id)record=null;notice('进图记录保护已解除，追踪保持暂停，请重新选择目标');}
      else notice('其他页面仍在核实或记录已变化，未解除保护');
      paint();changed();
    };
    return {sync,get blocked(){return !!record;}};
  }
  root.PCG_ROAD_DIAGNOSTIC = { inspect, update,bindExecutionRecovery };
})(typeof window !== 'undefined' ? window : globalThis);
