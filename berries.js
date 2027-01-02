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
    'razz-berry': '捕获概率 ×1.25', 'golden-razz-berry': '捕获概率 ×1.5', 'cheri-berry': '野外只遇见常见稀有度精灵',
    'bluk-berry': '较稀有精灵遭遇权重 ×2', 'nanab-berry': '稀有精灵遭遇权重 ×2',
    'enigma-berry': '当前地区未收录普通图鉴精灵的遭遇权重 ×3', 'pinap-berry': '经验获取 ×1.25',
    'lansat-berry': '金钱获取 ×1.25', 'starf-berry': '闪光概率 ×2', 'rowap-berry': '游走精灵在区域停留时间 ×2',
    'pomeg-berry': '群体遭遇概率 ×2', 'belue-berry': '培育屋百变怪下一枚蛋闪光概率 ×2（每枚消耗 1 颗，最多预存 4 颗）',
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
  // 0.6.42 起地区钱包分别存放 buffs；归档中的旧 side 仅作历史字段，
  // 不能再次遮蔽已切换到当前钱包的真实生效果。旧版仍按旧规则。
  function currentBuff(save, family, now = Date.now()) {
    const b=save?.buffs?.[family], split=save?.buffWallet===true||!!save?.link?.stash?.buffs;
    return b&&b.until>now&&(split||!(b.side==='from'&&save.link?.side==='to'))?b:null;
  }
  function active(save, family, now = Date.now()) {
    const b=currentBuff(save,family,now);
    return b&&buffs[b.key]?b:null;
  }
  // 唯一实时来源：原生桥一旦接管，等待新快照而非从旧持久化存档确认消费。
  function read() { return root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read(true) : root.PCG_SAVE.read(true); }
  const HOUR = 3600000, MAX = 8 * HOUR, HEADROOM = 5 * 60000;
  function preference(value) {
    const duration = Number(value?.duration);
    return { duration: Number.isInteger(duration) && duration >= 60 && duration <= 480 && duration % 60 === 0 ? duration : 60,
      reserve: Number.isSafeInteger(value?.reserve) && value.reserve >= 0 ? Math.min(value.reserve, 999999999) : 0 };
  }
  function plan(save, key, value, now = Date.now()) {
    const row = catalog[key], p = preference(value);
    if (!row?.automatic || !scope(save) || !Number.isSafeInteger(save?.items?.[key]) || count(save,key) <= p.reserve) return null;
    // 原始加成槽可能来自另一地区，原生不能安全覆盖，更不能为未知槽叠加。
    const raw = save?.buffs?.[row.family], current = active(save,row.family,now);
    if (raw && (!Number.isFinite(raw.until) || raw.until > now && !current)) return null;
    if (!current) return { key, stack: false, reserve: p.reserve, duration: p.duration };
    if (current.key !== key || p.duration <= 60) return null;
    const left = current.until-now, target = p.duration * 60000;
    // 原生剩余时长超过 7 小时 55 分钟才拒绝叠加，不应在 6 小时 55 分钟提前停止。
    // 保留用户目标时长和五分钟余量，避免自动白白消耗果子。
    if (left > MAX - HEADROOM || left + HOUR > target + HEADROOM) return null;
    return { key, stack: true, reserve:p.reserve, duration:p.duration };
  }
  function proof(save,key,now=Date.now()) {
    return { scope:scope(save),key,amount:count(save,key),until:active(save,catalog[key]?.family,now)?.until || 0 };
  }
  function verified(before,save,now=Date.now()) {
    if (!before || !before.scope || !catalog[before.key]?.automatic || before.scope !== scope(save)) return false;
    const b = active(save,catalog[before.key].family,now);
    return count(save,before.key) === before.amount-1 && b?.key === before.key && b.until > before.until;
  }
  function safeWindow(key,save,action,state={}) {
    if (state.offlineHold || !save) return false;
    const family=catalog[key]?.family;
    if (state.runner?.critical && (action?.stack || ['xp','money'].includes(family))) return false;
    if (action?.stack && state.autoTrack && state.track && state.track.scope===scope(save)) {
      const base=root.PCG_ROAD_SHINY.wildBase(save).base;
      const entry=(state.track.entries||[state.track.entryK]).find(k=>Number.isFinite(k)&&k>=base);
      if (!Number.isFinite(base) || state.track.restarted || (Number.isFinite(entry) && entry-base <= 12)) return false;
    }
    return true;
  }
  const count = (save, key) => Math.max(0, Number(save?.items?.[key]) || 0);
  function normalize(keys) {
    const families = new Map();
    for (const key of Array.isArray(keys) ? keys : []) if (catalog[key]?.automatic) families.set(catalog[key].family, key);
    return [...families.values()];
  }
  function inventory(save, selected = [], now = Date.now(), prefs = {}, blocked = {}) {
    const picked = new Set(normalize(selected));
    const keys = new Set([...Object.keys(save?.items || {}), ...Object.keys(save?.link?.stash?.items || {}),
      ...picked, ...Object.keys(prefs), ...Object.keys(blocked), ...Object.values(save?.buffs || {}).map(b => b?.key)]);
    return [...keys].filter(key => typeof key === 'string' && !catalog[key]?.nursery && (catalog[key] || /berry|^berry-/.test(key))).map(key => {
      const row = catalog[key] || { key, name: key, effect: '本版本尚未核对效果，不自动使用', automatic: false, family: null };
      const amount = count(save, key), other = Math.max(0, Number(save?.link?.stash?.items?.[key]) || 0);
      const current = row.family ? active(save, row.family, now) : null, config=preference(prefs[key]);
      if (!amount && !other && !picked.has(key) && current?.key !== key && !prefs[key] && !blocked[key]) return null;
      let status = row.automatic ? '未开启自动续吃' : '效果未核对，请手动确认';
      if (picked.has(key)) status = !amount ? '当前背包缺货，等待补货' : current ? current.key === key ? '生效中，到期续吃' : '等待同类效果结束' : '等待自动使用 1 颗';
      else if (current?.key === key) status = '生效中，未开启续吃';
      if (blocked[key]) status = '使用结果待核对，已暂停，避免重复消耗';
      else if (picked.has(key) && amount && amount<=config.reserve) status='已达保底库存，等待补货';
      else if (picked.has(key) && current?.key===key && config.duration>60) status='生效中，按目标时长补续';
      return { ...row, amount, other, selected: picked.has(key), status, config, blocked:!!blocked[key],
        until: current?.key === key ? current.until : null, remaining: current?.key === key ? Math.max(0, current.until - now) : 0 };
    }).filter(Boolean).sort((a, b) => Number(b.selected) - Number(a.selected) || Number(b.automatic) - Number(a.automatic) || a.name.localeCompare(b.name, 'zh-CN'));
  }
  function due(save, keys, now = Date.now(), prefs = {}) {
    return normalize(keys).filter(key => plan(save,key,prefs[key],now))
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
    const entry = (track.entries || [track.entryK]).find(k => Number.isFinite(k) && k >= base);
    const lead = Math.max(10, (options.lead || 5) + 2);
    if (remaining > 10 && (track.restarted || !Number.isFinite(entry) || entry - base > lead)) return state('等待临近进图后比较目标树果');
    if (options.eta?.[1] > 50 * 60000) return state('距目标过久，暂缓使用目标树果');
    if (track.special || track.roam || track.override || track.veiled) return state('特殊目标不自动使用遭遇果');
    const now = options.now ?? Date.now();
    const plan = (options.planner || root.PCG_TARGET_BERRIES).choose(track, save, options);
    if (!plan.key) return state(plan.reason);
    if ((typeof options.retryAt === 'object' ? options.retryAt?.[plan.key] || 0 : options.retryAt || 0) > now) return state('等待' + catalog[plan.key].name + '操作冷却，不阻塞进图', plan.key);
    return { ...plan, ready: true };

  }
  root.PCG_BERRIES = { catalog, scope, active, currentBuff, count, normalize, inventory, due, targetKey, targetPlan, read, preference, plan, proof, verified, safeWindow };
})(typeof window !== 'undefined' ? window : globalThis);
