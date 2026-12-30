// 概率仅取真实生效树果和地区图鉴；不改变游戏状态或底层扫描算法。
(function (root) {
  'use strict';
  function create(save, now = Date.now()) {
    const rules = root.PCG_BERRIES, data = root.PC_ENCOUNTER_DATA, regions = new Map();
    const labels = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
    const frame=root.PCG_ROAD_SHINY.rateFrame(save);
    const native = save.adv?.roadRate?.capture, rawCapture=save.buffs?.capture;
    const capture = native ? (rawCapture?.until>now && !(rawCapture.side==='from'&&save.link?.side==='to') ? rawCapture : null) : rules.active(save, 'capture', now), shiny = rules.active(save, 'shiny', now);
    // 预览和远期使用这份独立快照中的果效、到期时间与原生配置，不沿用当前帧的生效倍数。
    const captureMult = native ? (capture ? native.berryRates?.[capture.key]??NaN : 1) : data.buffBerries[capture?.key]?.mult || 1;
    const shinyMult = data.buffBerries[shiny?.key]?.mult || 1;
    const captureLabel = capture ? (rules.catalog[capture.key]?.name||'捕获树果') + ' ×' + captureMult + '（生效中）' : '未使用捕获树果';
    function at(ch) {
      const key = data.chapters[ch]?.region;
      if (!regions.has(key)) regions.set(key, root.PCG_ROAD_SHINY.regionBonus(save, key));
      const dex = regions.get(key), dexMult = dex?.mult || 1;
      return { captureMult, captureLabel, capture, shinyMult, dexMult, mult: shinyMult * dexMult,
        denominator: frame?1/Math.min(1,(frame.regions?.[key]??frame.base*dexMult)*shinyMult):null, region: key,
        regionLabel: labels[key] || dex?.label || key || '当前地区',
        shinyLabel: shiny ? rules.catalog[shiny.key].name + ' ×' + shinyMult : '未使用闪率树果' };
    }
    function eligible(ch, tier,K) { if(save.nativeEncounterData?.regionOpen?.[data.chapters[ch]?.region]===false)return false;
      if(K!==undefined)tier=root.PCG_ROAD_SHINY.tierAt(save,K,tier);if(!frame||frame.regions&&!Number.isFinite(frame.regions[data.chapters[ch]?.region]))return false;
      return (tier??0)>=0&&at(ch).mult >= 2 ** (tier || 0); }
    function captureChance(id, rate, mult = captureMult, liveRate = null) {
      if(native===false)return NaN;
      // 普通路线的传说/幻兽使用游戏独立基础率，不能套普通物种的图鉴捕获值。
      const base = root.PCG_ENCOUNTERS.baseOf(id);
      if(native){const species=save.nativeEncounterData?.rates?.[id];if(!Number.isInteger(species))return NaN;
        const raw=liveRate ?? (species===-1?native.legend:species*native.bonus);return Math.min(1,native.maximum*mult, raw/255*mult);}
      if(liveRate!=null)return Math.min(.6*mult,liveRate/255*mult);
      return root.PC_CATCH.leg.includes(base) ? Math.min(1, 3 / 255 * mult)
        : root.PCG_ROAD_SHINY.captureChance(rate, mult);
    }
    let max;
    function next(scan) {
      if (max === undefined) {
        const unlocked = Math.min(data.chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
        const keys = new Set(data.chapters.slice(0, unlocked + 1).map(c => c.region));
        max = Math.max(1, ...[...keys].map(key => at(data.chapters.findIndex(c => c.region === key)).mult));
      }
      return scan.merged?.find(hit => hit.gap >= 0 && 2 ** (hit.tier || 0) <= max) || null;
    }
    return { at, eligible, next, captureChance,baseRate:frame?.base??null };
  }
  root.PCG_ACTUAL_ODDS = { create };
})(typeof window !== 'undefined' ? window : globalThis);
