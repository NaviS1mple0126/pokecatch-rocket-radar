/* Poke'Catch 防掉线助手 —— 统一存档读取层（隔离世界 / document_start）
 *
 * 各功能（图鉴 / 培育屋 / 黑市 / 刷取 / 神兽追踪 / 联盟刷钱）都从这里取存档。
 *
 * 线上游戏把存档存在 localStorage["gachamon-save-v1"]。直接读、容错解析即可：
 * 兼容「双重 JSON」「{data:...} 包裹」「尾部多出日志/分隔符」这几种常见情况。
 * 不做任何「形状打分 / 字段白名单」——游戏改版增删字段也要照样能读，
 * 解析成功即采用，避免误判成「读不到存档」。
 *
 * 边界：全程只读，绝不写游戏域名下任何 localStorage / sessionStorage。
 * 配置、统计、日志照旧只写扩展自己的 chrome.storage。
 */
(function (root) {
  'use strict';

  if (root.PCG_SAVE) return;

  var CFG = root.PCG_CONFIG || {};
  var PRIMARY = CFG.SAVE_KEY || 'gachamon-save-v1';
  var CACHE_MS = 240;

  var S = { at: 0, obj: null, raw: '', src: '', err: '' };

  /* 一层容错 JSON 解析：裸 JSON、双重 JSON、尾部多余字符都能兜住。 */
  function jsonParse(s) {
    if (typeof s !== 'string') return null;
    var t = s.replace(/^\uFEFF/, '').replace(/^\s+|\s+$/g, '');
    if (!t) return null;
    try {
      return JSON.parse(t);
    } catch (e) {
      /* 继续尝试 */
    }
    // 双重 JSON 由 parse() 下一层解码；失败后不重复解析同一个输入。
    // 尾部多出日志 / 分隔符时，截到最后一个完整括号
    var end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (end > 0 && end < t.length - 1) {
      try {
        return JSON.parse(t.slice(0, end + 1));
      } catch (e3) {
        /* ignore */
      }
    }
    return null;
  }

  /* 容忍一层 {data:...} / {save:...} / {state:...} 包裹。 */
  function unwrap(v) {
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v;
    var names = ['data', 'save', 'state', 'value', 'payload', 'S', 'game', 'result', 'record'];
    for (var i = 0; i < names.length; i++) {
      var c = v[names[i]];
      if (!c) continue;
      if (c && typeof c === 'object') return c;
      if (typeof c === 'string' && c.length > 20) {
        var p = jsonParse(c);
        if (p && typeof p === 'object') return p;
      }
    }
    return v;
  }

  /* ------------------------------------------------------------------ *
   * SaveWire 解包(v1.180)
   * ------------------------------------------------------------------ *
   * 游戏 v0.5.18x 起把存档压成自家格式再落盘:
   *
   *   { ...顶层的普通字段..., fmt:2, mz:{ m:[...], r:[...], w:[...], dx:1, s:[...], o:[...] } }
   *
   *   mons      → 整段搬进 mz.m,每只压成定长数组
   *               [uid, id, level, xp, 地区下标, 地点下标, caughtAt 相对 uid 的差值, 其余字段对象]
   *   dex       → 值从对象压成数组 [caught, firstAt, 地区位图, shiny, n],且 mz.dx=1
   *   seen      → 只留「dex 里没有的那些 id」,放进 mz.s
   *   pcOrder   → 压成「mons 的下标」,放进 mz.o
   *
   * 所以直接 JSON.parse 出来的对象是**有壳没肉**的:能解析(兼容性检测因此照样
   * 全绿),但 mons / seen 根本不存在 —— 各功能就会报「还没读到存档」。
   * 这里按游戏 SaveWire.unpack 的原始逻辑原样还原,只做只读解包,不回写。
   *
   * 判据(与游戏一致):fmt===2 且 mz 是对象才解包;其余形状原样返回,
   * 老存档 / 云端裸 JSON 照旧能用。 */
  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function isInt(v) {
    return typeof v === 'number' && Number.isSafeInteger(v);
  }
  /* uid 前 8 位是 36 进制的「捕获时刻」秒数,caughtAt 存的是相对它的差值 */
  function uidClock(uid) {
    if (typeof uid !== 'string' || !/^[0-9a-z]{8}/.test(uid)) return NaN;
    return parseInt(uid.slice(0, 8), 36);
  }
  /* 单只宝可梦:定长数组 → 对象 */
  function unpackMon(row, regs, wheres) {
    if (!Array.isArray(row)) return row;
    var m = { shiny: false };
    if (row[0] != null) m.uid = row[0];
    if (row[1] != null) m.id = row[1];
    if (row[2] != null) m.level = row[2];
    if (row[3] != null) m.xp = row[3];
    if (row[4] != null) m.reg = regs[row[4]];
    if (row[5] != null) m.where = wheres[row[5]];
    var clock = uidClock(row[0]);
    if (isInt(row[6]) && Math.abs(row[6]) < 1e15 && isInt(clock)) m.caughtAt = clock + row[6];
    if (isObj(row[7])) {
      for (var k in row[7]) {
        if (Object.prototype.hasOwnProperty.call(row[7], k)) m[k] = row[7][k];
      }
    }
    return m;
  }
  /* 单条图鉴:数组 → 对象(地区用位图还原) */
  function unpackDex(row, regs) {
    if (!Array.isArray(row)) return row;
    var d = {};
    if (isInt(row[2]) && row[2] >= 0) {
      d.regs = {};
      for (var i = 0; i < regs.length; i++) if (row[2] & (1 << i)) d.regs[regs[i]] = 1;
    }
    if (row[0] != null) d.caught = row[0];
    if (row[1] != null) d.firstAt = row[1];
    if (row.length > 3 && row[3] !== null) d.shiny = row[3];
    if (row.length > 4 && row[4] !== null) d.n = row[4];
    return d;
  }
  function unpackWire(k) {
    if (!isObj(k) || k.fmt !== 2 || !isObj(k.mz)) return k;
    var mz = k.mz,
      out = {},
      key;
    for (key in k) if (Object.prototype.hasOwnProperty.call(k, key)) out[key] = k[key];
    delete out.mz;
    delete out.fmt;
    var regs = Array.isArray(mz.r) ? mz.r : [];
    var wheres = Array.isArray(mz.w) ? mz.w : [];
    out.mons = Array.isArray(mz.m)
      ? mz.m.map(function (row) {
          return unpackMon(row, regs, wheres);
        })
      : [];
    if (mz.dx === 1 && isObj(k.dex)) {
      out.dex = {};
      for (key in k.dex) {
        if (Object.prototype.hasOwnProperty.call(k.dex, key))
          out.dex[key] = unpackDex(k.dex[key], regs);
      }
    }
    /* seen 只存了「dex 里没有的」,解包时要与 dex 的键合并回去 */
    if (Array.isArray(mz.s)) {
      out.seen = {};
      var ids = Object.keys(isObj(out.dex) ? out.dex : {}).concat(mz.s);
      for (var i = 0; i < ids.length; i++) out.seen[ids[i]] = true;
    }
    /* pcOrder 存的是 mons 下标,还原成 uid */
    if (Array.isArray(mz.o)) {
      out.pcOrder = mz.o.map(function (v) {
        return isInt(v) ? out.mons[v] && out.mons[v].uid : v;
      });
    }
    return out;
  }

  function parse(raw, onWire) {
    var v = jsonParse(raw);
    if (!v) return null;
    if (typeof v === 'string') {
      v = jsonParse(v);
      if (!v || typeof v !== 'object') return null;
    }
    v = unwrap(v);
    /* 解包要放在 unwrap 之后:云端那条路径可能把打包结果再套一层 {data:...} */
    if (!isObj(v)) return v;
    /* 解包失败(游戏又改结构 / 存档残缺)时绝不能把整次读取拖死 ——
     * 退回原始对象,让上层按「字段缺失」处理,至少兼容性面板还看得见。 */
    try {
      var decoded = unpackWire(v);
      if (decoded !== v && onWire) onWire();
      return decoded;
    } catch (e) {
      return v;
    }
  }

  /* force=true 绕过时间缓存,用于「此刻」就要最新数据的地方(收藏 / 战斗结算)。 */
  function read(force) {
    var now = Date.now();
    if (!force && S.obj && now - S.at < CACHE_MS) return S.obj;
    var raw = '';
    try {
      raw = root.localStorage.getItem(PRIMARY) || '';
    } catch (e) {
      raw = '';
    }
    if (S.obj && raw === S.raw) {
      S.at = now;
      return S.obj;
    }
    S.wired = false;
    var obj = raw
      ? parse(raw, function () {
          S.wired = true;
        })
      : null;
    S.at = now;
    S.obj = obj;
    S.raw = obj ? raw : '';
    S.src = obj ? 'localStorage' : '';
    S.err = obj ? '' : 'localStorage 里没有 ' + PRIMARY;
    return obj;
  }

  function rawOf(force) {
    read(force);
    return S.raw;
  }

  function diag() {
    read();
    var o = S.obj || {};
    var mons = Array.isArray(o.mons) ? o.mons.length : 0;
    var dex = o.dex && typeof o.dex === 'object' ? Object.keys(o.dex).length : 0;
    return {
      ok: !!S.obj,
      src: S.src,
      key: PRIMARY,
      err: S.err,
      bytes: S.raw.length,
      mons: mons,
      dex: dex,
      wired: !!S.wired,
      brief: S.obj
        ? '存档 OK · ' +
          S.src +
          ':' +
          PRIMARY +
          (S.wired ? '(已解包)' : '') +
          ' · ' +
          mons +
          ' 只' +
          (dex ? ' · 图鉴 ' + dex + ' 条' : '')
        : '读不到存档 · ' + (S.err || '未知原因')
    };
  }

  /* 返回已收录闪光图鉴的精灵 ID，供列表展示与筛选共用。 */
  function shinyDexIds(save) {
    var out = new Set();
    var dex = save && isObj(save.dex) ? save.dex : {};
    for (var id in dex) {
      if (!Object.prototype.hasOwnProperty.call(dex, id)) continue;
      if (!dex[id] || !dex[id].shiny) continue;
      var numericId = Number(id);
      if (Number.isFinite(numericId)) out.add(numericId);
    }
    return out;
  }

  root.PCG_SAVE = {
    read: read,
    raw: rawOf,
    publicDayRaw: function () {
      try {
        var raw = root.localStorage.getItem('pokecatch.dayfile') || '';
        return raw.length <= 1048576 ? raw : '';
      } catch { return ''; }
    },
    diag: diag,
    parse: function (raw) {
      return parse(raw);
    },
    unpackWire: unpackWire,
    shinyDexIds: shinyDexIds,
    PRIMARY: PRIMARY
  };
})(typeof window !== 'undefined' ? window : this);
