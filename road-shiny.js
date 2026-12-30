/* Poke'Catch 伊布助手 —— 路闪(野外闪光)预测
 *
 * 游戏 v0.5.184 起把野外闪光也改成「按账号序号 k 定死」,和化石闪光是同一套内核:
 *
 *   // 游戏本体(生成野生遭遇时)
 *   const Ya = d.nextWild();                      // 取出当前 wildN 并 +1
 *   const vt = d.fixedRoll("wild", Ya) < Math.min(1, d.shinyRate(region) * d.buffMult("shiny"));
 *
 *   // nextWild():wildN 不存在时先用 stats.battles 初始化,之后每次调用 +1
 *   // fixedRoll(上下文, k) = 本文件 hash(`${since}:${id}|wild|${k}|0`)
 *   // shinyRate(region)    = 1/2048 (基础)  × (该地区图鉴集齐 ? 2 : 1)
 *   // buffMult("shiny")    = 树果加成(Frista/Myrte 系,×2 起)
 *
 * 所以「第 k 次野外遭遇会不会闪光」是完全可以提前算出来的,只跟 k 有关,
 * 跟地区、跟遇到的是哪只都无关 —— 只有「闪不闪」看 k,「闪的是谁」看当时刷出什么。
 *
 * 本模块只读存档,不碰游戏、不改存档、不自动操作,纯预测。
 *
 * 输出三条线(按所需加成档位):
 *   plain —— 1/2048 无加成;
 *   dex   —— 1/1024 一种加成(异色果 Frista 或 图鉴集齐,任一生效);
 *   both  —— 1/512  两种加成同时生效(异色果 ×2 × 图鉴集齐 ×2)。
 * 三条线逐层包含:plain ⊆ dex ⊆ both。面板把三条线按「还差多少场」
 * 合并成一条清单,每行标出至少需要哪一档加成。
 */
(function (root) {
  'use strict';

  if (root.PCG_ROAD_SHINY) return;

  /* ------------------------------------------------------------------ *
   * 0. 与游戏逐位一致的哈希(和 underground-forecast.js / content.js 同一份)
   * ------------------------------------------------------------------ */
  var multiply32 = Math.imul;
  function hash(text) {
    var i = 1779033703 ^ (24348 << 16 | 41597);
    var k = 3144134277 ^ (15337 << 16 | 49222);
    for (var p = 0; p < text.length; p++) {
      var ch = text.charCodeAt(p);
      i = multiply32(i ^ ch, 2654435761); k = multiply32(k ^ ch, 1597334677);
    }
    i = multiply32(i ^ i >>> 16, 2246822507) ^ multiply32(k ^ k >>> 13, 3266489909);
    k = multiply32(k ^ k >>> 16, 2246822507) ^ multiply32(i ^ i >>> 13, 3266489909);
    return (4294967296 * (2097151 & k) + (i >>> 0)) / 9007199254740992;
  }
  /* 与游戏 fixedRoll("wild", k) 等价:sub 固定 0 */
  function wildRoll(s, k) {
    var t = (s && s.trainer) || {};
    return hash(String(t.since == null ? '' : t.since) + ':' +
      String(t.id == null ? '' : t.id) + '|wild|' + k + '|0');
  }
  /* 与游戏 fixedRoll(ctx, k, sub) 完全一致:hash(`${since}:${id}|${ctx}|${k}|${sub}`)
   * 游戏里野外「闪不闪」用 ctx="wild"、sub=0;
   * 野外「刷出哪只」用的是 ctx="wildsp" —— 和闪光是两套独立 hash,不能混用。 */
  function fixedRoll(s, ctx, k, sub) {
    var t = (s && s.trainer) || {};
    return hash(String(t.since == null ? '' : t.since) + ':' +
      String(t.id == null ? '' : t.id) + '|' + ctx + '|' + k + '|' +
      (sub == null ? 0 : sub));
  }
  /* 野外「刷出哪只」的取值源。
   * 游戏代码:me(xt) 默认上下文 h="wildsp",返回 () => fixedRoll("wildsp", xt, i++)。
   * 命中顺序(oe):第 1 次调用 = 决定精灵(sub),第 2 次 = 决定等级(sub+1)。
   * 注意:有幻兽的地区(kanto/johto/hoenn/sinnoh/unova)会先花掉一次 sub=0 做梦幻判定,
   * 所以那些地区的精灵 roll 在 sub=1;kalos 无幻兽,精灵 roll 在 sub=0。 */
  function speciesRoll(s, k, sub) {
    return fixedRoll(s, 'wildsp', k, sub == null ? 0 : sub);
  }
  function accountKey(s) {
    var t = s && s.trainer;
    return t && t.since != null && t.id != null ? String(hash(String(t.since) + ':' + String(t.id))) : '';
  }
  function num(v, d) {
    v = Number(v);
    return isFinite(v) ? v : (d == null ? 0 : d);
  }

  /* 游戏普通野外、无捕获树果加成时的基础捕获概率。 */
  function captureChance(captureRate, multiplier) {
    var base = Math.min(0.6, Math.max(0, num(captureRate)) * 0.6 / 255);
    return Math.min(1, base * Math.max(0, num(multiplier, 1)));
  }

  var EVOLUTION_CACHE = null;
  function evolutionCache() {
    var data = root.PC_CATCH || {};
    var prevo = data.prevo || {};
    var forms = root.PC_FORM_DATA || {};
    if (EVOLUTION_CACHE && EVOLUTION_CACHE.prevo === prevo && EVOLUTION_CACHE.forms === forms) return EVOLUTION_CACHE;
    var children = new Map();
    function addChild(parent, child) {
      if (!Number.isFinite(child) || !Number.isFinite(parent)) return;
      if (!children.has(parent)) children.set(parent, []);
      if (children.get(parent).indexOf(child) < 0) children.get(parent).push(child);
    }
    Object.keys(prevo).forEach(function (childKey) {
      addChild(Number(prevo[childKey]), Number(childKey));
    });
    Object.keys(forms).forEach(function (formKey) {
      var form = forms[formKey];
      for (var i = 0; i < form.evolvesTo.length; i++) addChild(Number(formKey), Number(form.evolvesTo[i]));
    });
    EVOLUTION_CACHE = {
      prevo: prevo,
      forms: forms,
      children: children
    };
    return EVOLUTION_CACHE;
  }

  /* 当前形态沿一条最佳进化路径最多可新增多少项闪光图鉴。 */
  function shinyDexGain(speciesId, shinyDex) {
    var id = Number(speciesId);
    if (!Number.isFinite(id)) return 0;
    var cache = evolutionCache();
    var known = shinyDex && typeof shinyDex.has === 'function' ? shinyDex : new Set();
    var memo = new Map();

    function gain(current, visiting) {
      if (memo.has(current)) return memo.get(current);
      if (visiting.has(current)) return 0;
      visiting.add(current);
      var bestNext = 0;
      var next = cache.children.get(current) || [];
      for (var i = 0; i < next.length; i++) bestNext = Math.max(bestNext, gain(next[i], visiting));
      visiting.delete(current);
      var total = (known.has(current) ? 0 : 1) + bestNext;
      memo.set(current, total);
      return total;
    }

    return gain(id, new Set());
  }

  /* ------------------------------------------------------------------ *
   * 1. 当前野外序号 k
   * ------------------------------------------------------------------ *
   * 游戏侧:
   *   nextWild():Number.isFinite(wildN) || (wildN = max(0, floor(stats.battles)))
   *              return wildN++
   * 所以「下一次遭遇」用的 k == 存档里的 wildN;
   * 老存档还没有 wildN 字段时,游戏会用 stats.battles 兜底 —— 这里照样模拟,
   * 只是要标一句「按战斗数推算」,让玩家知道口径。 */
  function wildBase(s) {
    if (!s || typeof s !== 'object') return { ready: false, why: '还没读到游戏存档' };
    if (!accountKey(s)) return { ready: false, why: '未读到训练师标识' };
    var st = s.stats || {};
    var raw = s.wildN;
    if (Number.isFinite(Number(raw)) && raw != null) {
      return { ready: true, base: Math.max(0, Math.floor(Number(raw))), from: 'wildN', live: true };
    }
    var battles = Number(st.battles);
    if (Number.isFinite(battles)) {
      return { ready: true, base: Math.max(0, Math.floor(battles)), from: 'battles', live: false,
        why: '存档里还没有野外序号(游戏会在下一次遭遇时用「战斗数」初始化),这里是按战斗数推算的起点' };
    }
    return { ready: false, why: '存档里既没有野外序号,也没有战斗计数 —— 先在野外遇一场再看' };
  }

  /* ------------------------------------------------------------------ *
   * 2. 各地区的当前闪率
   * ------------------------------------------------------------------ *
   * 游戏 shinyRate(region) = min(1, SHINY_RATE * (该地区图鉴集齐 ? 2 : 1))
   * SHINY_RATE = 1/2048。图鉴是否集齐看 STORY.REGIONS 里该地区的 dex 区间
   * 是否每一号都在 save.dex 里点亮。 */
  var BASE = 1 / 2048;
  var ONE = BASE * 2;      // 一种加成:1/1024
  var BOTH = BASE * 4;     // 两种加成同时:1/512
  // 原生快照明确核验失败，不把旧数值冒充实时预测。旧导出/离线存档仍可参考旧档位。
  function rateFrame(save) {
    var raw=save?.adv?.roadRate;
    if(raw===null)return null;
    if(raw==='baseline'||raw===undefined)return {base:BASE,regions:null};
    return raw&&typeof raw.base==='number'&&raw.base>0&&raw.base<=1&&raw.regions&&typeof raw.regions==='object'?raw:null;
  }
  function tierAt(save,K,fallback) {
    var frame=rateFrame(save);
    if(!frame||!Number.isSafeInteger(K)||K<0)return -1;
    if(save?.adv?.roadRate===undefined&&arguments.length>=3)return fallback??0;
    return tierOf(wildRoll(save,K),frame.base);
  }
  var TIERS = [
    { key: 'none', label: '无加成', short: '无加成' },
    { key: 'one', label: '一种加成(异色果 或 图鉴集齐)', short: '一种加成' },
    { key: 'both', label: '两种加成(异色果 + 图鉴集齐同时)', short: '两种加成' }
  ];

  /* v1.188 修复:PCG_DEX_DATA.regions 是**对象**({kanto:[1,151,'关都'], ...}),
   * 不是数组。老代码 `Array.isArray(d.regions)` 恒假 → 地区表恒空 →
   * 每个地区都算不出 complete → 加成档数恒为 1 → 「下一颗闪光」永远只落在
   * tier<=1 的行上,清单里看着就像「只识别到无加成」,图鉴状态也永远「未知」。
   * 这里同时兼容对象 / 数组两种形状(dex-data.js 以后若改成数组也不会再断)。 */
  function regionEntries(d, only) {
    var src = (d && d.regions) || null;
    var out = [];
    if (!src) return out;
    if (Array.isArray(src)) {
      for (var i = 0; i < src.length; i++) {
        var r = src[i];
        if (r && r.key && (!only || only === r.key)) out.push({ key: r.key, ids: regionDexIds(d, r.key) });
      }
      return out;
    }
    for (var key in src) {
      if ((only && only !== key) || !Object.prototype.hasOwnProperty.call(src, key)) continue;
      out.push({ key: key, ids: regionDexIds(d, key) });
    }
    return out;
  }
  function regionDexIds(d, regKey) {
    var src = (d && d.regions) || null;
    if (!src) return [];
    /* 对象形状:{key: [firstId, lastId, '中文名']} */
    if (!Array.isArray(src)) {
      var row = src[regKey];
      if (!row) return [];
      if (Array.isArray(row.ids) && row.ids.length) return row.ids;
      if (Array.isArray(row) && row.length >= 2) return rangeIds(row[0], row[1]);
      if (Array.isArray(row.dex) && row.dex.length === 2) return rangeIds(row.dex[0], row.dex[1]);
      return [];
    }
    /* 数组形状(老 / 未来):[{key, ids}] 或 [{key, dex:[a,b]}] */
    for (var i = 0; i < src.length; i++) {
      var r = src[i];
      if (!r || r.key !== regKey) continue;
      if (Array.isArray(r.ids) && r.ids.length) return r.ids;
      if (Array.isArray(r.dex) && r.dex.length === 2) return rangeIds(r.dex[0], r.dex[1]);
      return [];
    }
    return [];
  }
  function rangeIds(a, b) {
    var out = [];
    for (var id = num(a, 0), end = num(b, 0); id <= end; id++) out.push(id);
    return out;
  }

  /* 读 dex-data.js 的地区表(插件唯一权威地区定义) */
  function dexData() {
    return root.PCG_DEX_DATA || (root.PC_ENCOUNTER_DATA ? { regions: root.PC_ENCOUNTER_DATA.regions } : null);
  }

  function regions(s, only) {
    var d = dexData();
    var out = [];
    var frame=rateFrame(s);if(!frame)return out;
    var list = regionEntries(d, only);
    if (list.length) {
      list.forEach(function (r) {
        if (!r || !r.key) return;
        var ids = r.ids;
        var have = 0;
        for (var i = 0; i < ids.length; i++) if ((s.dex || {})[ids[i]] || (root.PC_ENCOUNTER_DATA?.forms || []).some(f => f.base === ids[i] && s.dex?.[f.id]) || (ids[i] === 201 && Object.keys(s.dex || {}).some(id => +id > 20100 && +id <= 20127))) have++;
        out.push({
          key: r.key,
          label: (d.regionLabel && d.regionLabel(r.key)) || r.label || r.key,
          total: ids.length,
          have: have,
          /* v1.188:只有真的算出「该地区一共几只」时才敢说集齐与否;
             地区表读不出来时 complete 保持 null(未知),不再谎报 false。 */
          complete: frame.regions&&Number.isFinite(frame.regions[r.key])?frame.regions[r.key] > frame.base:ids.length > 0 ? (have >= ids.length) : null,
          left: ids.length > 0 ? Math.max(0, ids.length - have) : null,
          rate: frame.regions?.[r.key] ?? (ids.length > 0 ? Math.min(1, frame.base * (have >= ids.length ? 2 : 1)) : frame.base)
        });
      });
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 2.5 单个地区的图鉴加成(给「是否异色×2」用)
   * ------------------------------------------------------------------
   * 游戏:shinyRate(region) = min(1, SHINY_RATE * (该地区图鉴集齐 ? 2 : 1))
   * 图鉴页把这条加成画成地区名旁边的「异色 ×2」小标 —— 有它就是 ×2 生效。
   * 这里给一个统一入口,面板 / 悬浮窗 / 路闪捕捉都用同一份判定,
   * 避免三处各写一套后算出来的档位不一致(以前就是这样只识别到「无加成」)。 */
  function regionBonus(s, regKey) {
    if (!s || !regKey) return null;
    var list = regions(s, regKey), i;
    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].key === regKey) {
        return {
          key: list[i].key, label: list[i].label,
          complete: list[i].complete,        // true / false / null(未知)
          total: list[i].total, have: list[i].have, left: list[i].left,
          mult: list[i].complete === true ? 2 : 1
        };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * 3. 扫描接下来的命中位置
   * ------------------------------------------------------------------ *
   * 三条线:
   *   plain —— 1/2048 无加成
   *   dex   —— 1/1024 异色果或图鉴集齐,任一
   *   both  —— 1/512  两种加成同时生效
   * 判据逐层放宽,完整名单上 plain ⊆ dex ⊆ both。
   * merged 是 both 按「还差多少场」升序、逐条标出所需档位后的清单;
   * 同一个 k 只出现一次,按**最低**所需档位归类。
   *
   * 输出的数字一律是「还差多少场」= k - base,和游戏界面一致:
   * 存档里 base 是下一次遭遇要用的 k,所以 0 表示下一场就是。 */
  var HORIZON = 65536;            // 单次最多往后扫多少次遭遇
  var KEEP = 120;                 // 缓存里保留多少条命中(够 100 格显示)
  var CACHE = new Map();

  function scan(s, limit) {
    var b = wildBase(s);
    if (!b.ready) return { ready: false, why: b.why };
    limit = Math.max(1, Math.min(100, Math.floor(num(limit, 20))));
    var frame=rateFrame(s);if(!frame)return {ready:false,why:"游戏路闪基础率待核实，保留现有目标"};
    var regs = regions(s);
    var acct = accountKey(s)+":"+frame.base;
    var cached = CACHE.get(acct);

    /* v1.175:增量推进。每遇一场 base 就 +1,整段重扫 6.5 万次太浪费。
     * 旧缓存还够用(base 落在缓存区间内、且剩余命中够多)就只丢掉已过去的部分;
     * 其余情况(回档、命中快用完)重扫一次。 */
    if (cached) {
      var shift = b.base - cached.base;
      var enough = 0;
      /* 用最宽的那条线判缓存是否够用(它条数最多),plain 只有它的一半左右。 */
      for (var i = 0; i < cached.both.length; i++) if (cached.both[i] >= shift) enough++;
      if (shift === 0) { /* 原样可用 */ }
      else if (shift > 0 && b.base <= cached.hi && Number.isSafeInteger(cached.hi)) {
        var remaining = trimFrom(cached, b.base);
        // 低余量时补齐原本需要全扫的窗口。重叠区由账号和绝对场次唯一决定。
        if (shift <= cached.hi - b.base && enough > 40) {
          cached = remaining;
          CACHE.set(acct, cached);
        } else cached = freshScan(s, b.base, acct, remaining,frame.base);
      }
      else cached = null;
    }
    if (!cached) cached = freshScan(s, b.base, acct,null,frame.base);

    var merged = mergeHits(s, cached, b.base, Math.max(20, limit),frame.base);
    var first = merged.length ? merged[0] : null;
    return {
      base: b.base, baseRate:frame.base,cached: cached,
      ready: true, from: b.from, note: b.why || '',
      regions: regs,
      completeRegions: regs.filter(function (r) { return r.complete === true; }),
      emptyRegions: regs.filter(function (r) { return r.complete === false && r.total > 0; }),
      knownRegions: regs.filter(function (r) { return r.total > 0; }),
      plain: cached.plain.slice(0, limit),
      dex: cached.dex.slice(0, limit),
      both: cached.both.slice(0, limit),
      next: {
        plain: cached.plain.length ? cached.plain[0] : null,
        dex: cached.dex.length ? cached.dex[0] : null,
        both: cached.both.length ? cached.both[0] : null,
        merged: first
      },
      /* 合并清单:20 行,一行一个 k,带 tier(0=无加成 1=一种 2=两种) */
      merged: merged.slice(0, limit),
      /* 完整名单(截断前),给档位判定与测试用 */
      plainAll: cached.plain,
      dexAll: cached.dex,
      bothAll: cached.both,
      plainTotal: cached.plain.length,
      dexTotal: cached.dex.length,
      bothTotal: cached.both.length
    };
  }

  /* 把 both(最宽档位)的命中按档位归类。
   * 因为 plain ⊆ dex ⊆ both,遍历 both 就覆盖了三档全部命中;
   * 同一个 k 只出一行,tier 取它**最低**需要的加成档。 */
  function tierOf(v,rate=BASE) {
    return v < rate ? 0 : (v < Math.min(1,rate*2) ? 1 : (v < Math.min(1,rate*4) ? 2 : -1));
  }
  function mergeHits(s, c, base, limit,rate) {
    var out = [], i, gap, t;
    for (i = 0; i < c.both.length && out.length < limit; i++) {
      gap = c.both[i];
      t = tierOf(wildRoll(s, base + gap),rate);
      if (t < 0) continue;                 // 理论上不会发生
      out.push({ gap: gap, k: base + gap, tier: t, label: TIERS[t].label });
    }
    return out;
  }

  /* 全量扫一次:存的是 gap(base 之后的偏移量),base 变了只做平移。 */
  function freshScan(s, base, acct, remaining,rate) {
    var plain = remaining ? remaining.plain : [], dex = remaining ? remaining.dex : [], both = remaining ? remaining.both : [];
    var hi = remaining ? remaining.hi - base : -1;
    for (var k = hi + 1; k < HORIZON && plain.length < KEEP; k++) {
      var v = wildRoll(s, base + k);
      if (v < rate) plain.push(k);
      if (v < Math.min(1,rate*2)) dex.push(k);
      if (v < Math.min(1,rate*4)) both.push(k);
      hi = k;
    }
    var out = { base: base, hi: base + hi, plain: plain, dex: dex, both: both };
    CACHE.set(acct, out);
    if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
    return out;
  }

  /* 丢掉「已经过去」(gap < shift)的命中,剩下的 gap 统一减 shift。 */
  function trimFrom(c, newBase) {
    var shift = newBase - c.base;
    function cut(list) {
      var out = [], i;
      for (i = 0; i < list.length; i++) if (list[i] >= shift) out.push(list[i] - shift);
      return out;
    }
    return { base: newBase, hi: c.hi, plain: cut(c.plain), dex: cut(c.dex), both: cut(c.both) };
  }

  /* ------------------------------------------------------------------ *
   * 4. state():给面板用的完整快照
   * ------------------------------------------------------------------ *
   * content.js 的 moduleState('PCG_ROAD_SHINY') 会调这个。
   * 只读 PCG_SAVE,不改任何东西。limit 从面板传进来(默认 20 行)。 */
  var LAST_LIMIT = 20;

  function state(limit) {
    if (limit != null) LAST_LIMIT = Math.max(1, Math.min(100, Math.floor(num(limit, 10))));
    var save = null;
    try { save = root.PCG_NATIVE_NAVIGATION ? root.PCG_NATIVE_NAVIGATION.read() : root.PCG_SAVE && root.PCG_SAVE.read(); } catch (e) { save = null; }
    if (!save) return { ready: false, why: '还没读到游戏存档,刷新一次游戏页' };
    var r;
    try { r = scan(save, LAST_LIMIT); } catch (e) { return { ready: false, why: '预测失败:' + ((e && e.message) || e) }; }
    if (!r.ready) return r;
    r.at = Date.now();
    r.limit = LAST_LIMIT;
    /* v1.188:补上「玩家当前所在地区」的图鉴加成状态,面板直接写「合众 异色×2」 */
    try {
      var curKey = '';
      var MC = root.PCG_MAP_CYCLE;
      if (MC && typeof MC.regionNow === 'function') curKey = MC.regionNow(save) || '';
      var cb = curKey ? regionBonus(save, curKey) : null;
      r.curRegion = curKey || '';
      r.curRegionLabel = cb ? cb.label : '';
      r.curRegionMult = cb ? cb.mult : null;
      r.curRegionComplete = cb ? cb.complete : null;
      r.curRegionLeft = cb ? cb.left : null;
    } catch (e2) { /* 位置未知不影响预测 */ }
    return r;
  }

  /* ------------------------------------------------------------------ *
   * 5. 对外接口
   * ------------------------------------------------------------------ */
  root.PCG_ROAD_SHINY = {
    BASE: BASE, ONE: ONE, BOTH: BOTH, TIERS: TIERS,
    hash: hash, wildRoll: wildRoll, fixedRoll: fixedRoll, speciesRoll: speciesRoll, accountKey: accountKey,
    wildBase: wildBase, regions: regions, scan: scan, state: state,
    captureChance: captureChance, shinyDexGain: shinyDexGain,
    regionBonus: regionBonus,
    regionDexIds: regionDexIds, regionEntries: regionEntries,
    HORIZON: HORIZON, tierOf: tierOf,rateFrame,tierAt,
    /* 给冒烟测试用:清缓存 */
    _clear: function () { CACHE.clear(); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PCG_ROAD_SHINY;
})(typeof window !== 'undefined' ? window : globalThis);
