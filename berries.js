// 树果规则对照 app.2c1dc664ea.js；本模块只读背包和生效快照。
(function (root) {
  'use strict';
  const names = {
    'razz-berry': '蔓莓果', 'golden-razz-berry': '金色蔓莓果', 'cheri-berry': '樱子果', 'bluk-berry': '墨莓果',
    'nanab-berry': '蕉香果', 'enigma-berry': '谜芝果', 'pinap-berry': '凰梨果', 'lansat-berry': '兰萨果',
    'starf-berry': '星桃果', 'rowap-berry': '雾莲果', 'pomeg-berry': '榴石果',
    'belue-berry': '靛莓果', 'berry-oran': '橙橙果', 'berry-pecha': '桃桃果', 'berry-sitrus': '文柚果'
  };
  const effects = {
    'razz-berry': '捕获概率 ×1.25', 'golden-razz-berry': '捕获概率 ×1.5', 'cheri-berry': '野外只遇见普通稀有度精灵',
    'bluk-berry': '较稀有精灵遭遇权重 ×2', 'nanab-berry': '稀有精灵遭遇权重 ×2',
    'enigma-berry': '当前地区未收录普通图鉴精灵的遭遇权重 ×3', 'pinap-berry': '经验获取 ×1.25',
    'lansat-berry': '金钱获取 ×1.25', 'starf-berry': '闪光概率 ×2', 'rowap-berry': '游走精灵在区域停留时间 ×2',
    'pomeg-berry': '群体遭遇概率 ×2', 'belue-berry': '培育屋百变怪下一枚蛋闪光概率 ×2（每枚最多叠加 4 颗）',
    'berry-oran': '培育屋下一枚蛋产出等待减少 5 分钟', 'berry-pecha': '培育屋下一枚蛋产出等待减少 15 分钟',
    'berry-sitrus': '培育屋下一枚蛋产出等待减少 30 分钟'
  };
  const buffs = root.PC_ENCOUNTER_DATA.buffBerries;
  const nursery = new Set(['belue-berry', 'berry-oran', 'berry-pecha', 'berry-sitrus']);
  const catalog = Object.fromEntries(Object.keys(names).map(key => [key, Object.freeze({ key, name: names[key], effect: effects[key],
    family: buffs[key]?.family || null, minutes: buffs[key] ? 60 : null, automatic: !!buffs[key], nursery: nursery.has(key) })]));
  function scope(save) {
    const account = root.PCG_ROAD_SHINY.accountKey(save);
    if (!account) return '';
    const link = save?.link;
    return account + '|' + (link ? link.from + '>' + link.to + ':' + link.side : 'all');
  }
  function active(save, family, now = Date.now()) {
    const b = save?.buffs?.[family];
    return b && b.until > now && buffs[b.key] && !(b.side === 'from' && save.link?.side === 'to') ? b : null;
  }
  const count = (save, key) => Math.max(0, Number(save?.items?.[key]) || 0);
  function normalize(keys) {
    const families = new Map();
    for (const key of Array.isArray(keys) ? keys : []) if (catalog[key]?.automatic) families.set(catalog[key].family, key);
    return [...families.values()];
  }
  function inventory(save, selected = [], now = Date.now()) {
    const picked = new Set(normalize(selected));
    const keys = new Set([...Object.keys(save?.items || {}), ...Object.keys(save?.link?.stash?.items || {}),
      ...picked, ...Object.values(save?.buffs || {}).map(b => b?.key)]);
    return [...keys].filter(key => typeof key === 'string' && !catalog[key]?.nursery && (catalog[key] || /berry|^berry-/.test(key))).map(key => {
      const row = catalog[key] || { key, name: key, effect: '本版本尚未核对效果，不自动使用', automatic: false, family: null };
      const amount = count(save, key), other = Math.max(0, Number(save?.link?.stash?.items?.[key]) || 0);
      const current = row.family ? active(save, row.family, now) : null;
      if (!amount && !other && !picked.has(key) && current?.key !== key) return null;
      let status = row.automatic ? '未开启自动续吃' : '效果未核对，请手动确认';
      if (picked.has(key)) status = !amount ? '当前背包缺货，等待补货' : current ? current.key === key ? '生效中，到期续吃' : '等待同类效果结束' : '等待自动使用 1 颗';
      else if (current?.key === key) status = '生效中，未开启续吃';
      return { ...row, amount, other, selected: picked.has(key), status,
        until: current?.key === key ? current.until : null, remaining: current?.key === key ? Math.max(0, current.until - now) : 0 };
    }).filter(Boolean).sort((a, b) => Number(b.selected) - Number(a.selected) || Number(b.automatic) - Number(a.automatic) || a.name.localeCompare(b.name, 'zh-CN'));
  }
  function due(save, keys, now = Date.now()) {
    return normalize(keys).filter(key => count(save, key) > 0 && !active(save, catalog[key].family, now))
      .sort((a, b) => Number(catalog[b].family === 'shiny') - Number(catalog[a].family === 'shiny'));
  }
  function targetKey(track, save, mode = 'rarity') {
    if (!track || !Number.isSafeInteger(track.id)) return null;
    const tiers = root.PC_ENCOUNTER_DATA?.tiers || {};
    const baseOf = root.PCG_ENCOUNTERS?.baseOf;
    const tier = tiers[track.id] || (baseOf ? tiers[baseOf(track.id)] : null);
    const rarityBerry = { rare: 'nanab-berry', uncommon: 'bluk-berry', common: 'cheri-berry' }[tier];
    if (mode === 'rarity' || !rarityBerry) return rarityBerry || null;
    const chapter = root.PC_ENCOUNTER_DATA?.chapters?.[track.chId];
    const home = chapter?.region;
    const caught = home ? !!save?.dex?.[track.id]?.regs?.[home] : true;
    return caught ? rarityBerry : 'enigma-berry';
  }
  function targetPlan(track, save, options = {}) {
    const state = (reason, key = null, ready = false) => ({ key, ready, reason });
    if (!options.enabled) return state('目标吃果未开启');
    if (!options.autoTrack) return state('等待开启自动追踪');
    if (options.offlineHold) return state('离线预测期间暂停目标吃果');
    if (!track) return state('等待选择追踪目标');
    if (!save) return state('等待实时进度恢复');
    if (track.scope !== scope(save) || track.failure) return state('追踪来源已停止，目标吃果暂停');
    const base = root.PCG_ROAD_SHINY.wildBase(save).base;
    if (!Number.isFinite(base) || base < track.lastBase) return state('等待有效追踪进度');
    if (!track.restarted && track.origin && !root.PCG_TRACKING_CONTROLLER.source(track, save, base)) return state('追踪来源变化，目标吃果暂停');
    if (track.restarted && save.adv?.chapter !== track.chId) return state('已离开目标章节，目标吃果暂停');
    const remaining = track.K - base;
    if (!(remaining > 0)) return state('目标已出现，不再为本轮吃果');
    const key = targetKey(track, save, options.mode);
    if (!key) return state('当前目标没有适用的自动遭遇果');
    const name = catalog[key].name;
    const entry = (track.entries || [track.entryK]).find(k => Number.isFinite(k) && k >= base);
    const lead = Math.max(10, (options.lead || 5) + 2);
    if (remaining > 10 && (track.restarted || !Number.isFinite(entry) || entry - base > lead)) return state('等待临近进图后使用' + name, key);
    const now = options.now ?? Date.now(), effect = active(save, catalog[key].family, now);
    if (effect) return state(effect.key === key ? name + '已生效' : '同类' + (catalog[effect.key]?.name || '效果') + '生效中，不覆盖', key);
    if (count(save, key) <= 0) return state(name + '缺货，不阻塞进图', key);
    if (options.retryAt > now) return state('等待' + name + '操作冷却，不阻塞进图', key);
    if (options.eta?.[1] > 50 * 60000) return state('距目标过久，暂缓使用' + name, key);
    return state('准备使用' + name + '，生效后重新核对路线', key, true);
  }
  root.PCG_BERRIES = { catalog, scope, active, count, normalize, inventory, due, targetKey, targetPlan };
})(typeof window !== 'undefined' ? window : globalThis);
