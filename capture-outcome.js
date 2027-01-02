// 普通路闪的单次投球判定；不预测战斗胜负，不操作库存或捕获偏好。
(function (root) {
  'use strict';
  function evaluate(save, row, K, odds = root.PCG_ACTUAL_ODDS.create(save)) {
    if(Array.isArray(row?.familyMembers)&&row.familyMembers.length>1){
      const outcomes=row.familyMembers.map(member=>evaluate(save,{...row,...member,familyMembers:null},K,odds));
      const first=outcomes[0];
      if(outcomes.every(x=>x.state==='catch'&&x.withoutBerry===true&&x.dependency===false))return {...first,label:'家族各形态投球通过',reason:'已逐形态核对原生投球，均不依赖捕获果'};
      return {...first,state:'unknown',withoutBerry:false,dependency:true,label:'家族投球待核对',weight:0};
    }
    const unknown = reason => ({ state: 'unknown', label: '待核对', reason, weight: 0 });
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null ||
      !Number.isSafeInteger(K) || K < 0 || !Number.isSafeInteger(row?.id) || !(row.rate > 0 || Number.isInteger(save.nativeEncounterData?.rates?.[row.id])) || row.veiled) {
      return unknown('未读到完整账号、遭遇序号或物种规则');
    }
    if (row.special || row.roam || row.override) return unknown('特殊捕获流程，不能套用普通路闪判定');
    if(save.adv?.roadRate===null||save.adv?.roadRate==='baseline'||save.adv?.roadRate?.capture===false)return unknown('原生捕获公式或投球流程已变化；不据此自动选择目标');
    const battle = save.adv?.battle;
    const enemy = battle?.enemies?.find(mon => mon?.id === row.id && (mon.wk === K || battle.wk === K));
    const liveRate = enemy && battle.rate != null ? battle.rate : null;
    if (liveRate != null && (!Number.isFinite(liveRate) || liveRate < 0)) return unknown('实际战斗捕获规则无法核对');
    const actualProbability = mult => save.adv?.roadRate?.capture ? odds.captureChance(row.id,row.rate,mult,liveRate) : liveRate == null ? odds.captureChance(row.id, row.rate, mult)
      : Math.min(0.6 * mult, liveRate / 255 * mult);
    const frame=odds.at?.(row.chId);
    const mult = frame?.captureMult ?? (root.PCG_BERRIES.active(save, 'capture')
      ? root.PC_ENCOUNTER_DATA.buffBerries[root.PCG_BERRIES.active(save, 'capture').key]?.mult || 1 : 1);
    const probability = actualProbability(mult);
    if (!(probability >= 0 && probability <= 1)) return unknown('当前捕获加成无法核对');
    const threshold = Math.pow(probability, 0.25);
    const plainProbability = actualProbability(1);
    let caught = true, withoutBerry = true;
    for (let sub = 0; sub < 4; sub++) {
      const roll = root.PCG_ROAD_SHINY.fixedRoll(save, 'wildcatch', K, sub);
      if (!Number.isFinite(roll) || roll < 0 || roll >= 1) return unknown('捕获判定无法核对');
      if (roll >= threshold) caught = false;
      if (roll >= Math.pow(plainProbability, 0.25)) withoutBerry = false;
    }
    const conditional = row.probability < 1 ? '仅在刷出本阶段时适用；' : '';
    const berry = frame&&Object.hasOwn(frame,'capture')?frame.capture:root.PCG_BERRIES.active(save, 'capture');
    const dependency = caught && !withoutBerry;
    const berryName = berry ? root.PCG_BERRIES.catalog[berry.key]?.name || '捕获果' : '';
    const enabled = save.adv?.capture?.on !== false;
    let note = !enabled ? '游戏捕获开关已关闭' : dependency ? '依赖' + berryName : caught ? '无需捕获果' : '按当前加成';
    if (enabled && save.adv?.capture?.shiny === false) note += ' · 未开启异色优先，请核对捕获偏好';
    return { state: !enabled ? 'unknown' : caught ? 'catch' : 'flee',
      label: !enabled ? '捕获已关闭' : caught ? '预计投球通过' : '预计会脱球', weight: enabled && caught ? 1 : 0,
      probability, liveRate, dependency, withoutBerry, berryUntil: dependency ? berry?.until : null, note,
      reason: (frame?.captureLabel || '当前实际生效加成') + '。' + conditional +
        note + '。按本 K 核对标准投球，不代表已入包；须开启相应捕获偏好且有容量，转糖与特殊捕获另算。' };
  }
  function priority(row) {
    return row.shinyGain * (row.captureOutcome ? row.captureOutcome.weight : row.captureChance) * row.probability;
  }
  function snapshot(save, row) {
    return { id: row.id, familyIds:row.familyMembers?.map(m=>m.id), K: row.K, scope: root.PCG_BERRIES.scope(save), uids: (root.PCG_SHINY_INVENTORY?.individuals(save) || save.mons || []).map(m => m.uid) };
  }
  function settlement(before, save, evidence) {
    if (!before) return '结果待确认';
    const caught = confirmed(before, save, evidence);
    return caught ? '已核实异色入包' : '结果待确认：未发现对应新精灵，可能脱球、未投球或已转糖';
  }
  function confirmed(before, save, evidence) {
    if (!before || !Array.isArray(before.uids)) return null;
    if(Array.isArray(before.familyIds)&&before.familyIds.length>1){
      const original={...before,familyIds:null};
      for(const id of before.familyIds){
        const result=confirmed({...original,id},save,evidence?.id===id?evidence:null);
        if(result)return result;
      }
      return null;
    }
    const proven = evidence?.scope === before.scope && evidence.id === before.id && evidence.K === before.K
      ? evidence.caught || [] : [];
    return [...(root.PCG_SHINY_INVENTORY?.individuals(save) || save.mons || []), ...proven].find(m => m.uid &&
      m.id === before.id && m.shiny && m.wk === before.K && !before.uids.includes(m.uid)) || null;
  }
  function observeEncounter(track, save) {
    if(!track || root.PCG_BERRIES.scope(save)!==track.scope)return;
    const battle=save.adv?.battle, enemies=battle?.enemies?.filter(e=>e?.shiny&&(e.wk===track.K||battle.wk===track.K))||[], enemy=enemies.find(e=>e.id===track.id)||enemies[0];
    if(enemy&&Number.isSafeInteger(enemy.id)&&enemy.id>0)track.actualEncounter={id:enemy.id,K:track.K};
  }
  function roundResult(track,save,evidence) {
    const caughtTarget=confirmed(track.captureBefore,save,evidence?.(track))||track.familyMembers?.map(m=>confirmed({...track.captureBefore,id:m.id,familyIds:null},save,evidence?.({...track,id:m.id}))).find(Boolean);
    if(caughtTarget)return {stop:false,text:'已核实异色入包'};
    const actual=track.actualEncounter;
    if(actual&&actual.id!==track.id){
      const before=track.captureBefore&&{...track.captureBefore,id:actual.id};
      const caught=confirmed(before,save,evidence?.({...track,id:actual.id}));
      const name=root.PC_DATA[actual.id]?.n||'#'+actual.id;
      return {stop:true,text:'实遇 '+name+'（非目标）'+(caught?'：已核实异色入包':'：捕获结果待核实')+'，已暂停追踪'};
    }
    return {stop:true,text:settlement(track.captureBefore,save,null)};
  }
  root.PCG_CAPTURE_OUTCOME = { evaluate, priority, snapshot, settlement, confirmed, observeEncounter, roundResult };
})(typeof window !== 'undefined' ? window : globalThis);
