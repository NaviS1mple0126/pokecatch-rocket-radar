// 新构建先进行结构核对；此检查不执行下载代码，也不代表未来规则永远兼容。
(function (root) {
  'use strict';
  const PROTOCOL = 1;
  function inspect(source) {
    if (typeof source !== 'string' || source.length > 12000000) throw new Error('规则脚本缺失或大小异常');
    const text = source.trimEnd();
    const entry = text.match(/,([$A-Z_a-z][$\w]*)\(\)\}\(\)\}\)\(\);$/);
    if (!entry || !/\.App=\{refresh:[\s\S]{1,700}$/.test(text.slice(Math.max(0, entry.index - 700), entry.index))) {
      throw new Error('页面启动结构不兼容，无法隔离在线主循环');
    }
    const exports = text.match(/\.Adventure=\{([\s\S]{1,5000}?)\}\}\(\)/);
    const offline = exports?.[1].match(/(?:^|,)offline:([$A-Z_a-z][$\w]*)(?:,|$)/)?.[1];
    const definition = offline && text.match(new RegExp('function ' + offline.replace(/\$/g, '\\$') + '\\([^)]*\\)\\{[^]{0,250}?\\.awayDice\\('));
    if (!offline || !definition || !/\.Game=\{get S\(\)/.test(text) ||
      !['.setAway(', '.setClock(', '.setDice(', 'captures:[]', 'OFFLINE_MAX_MS', 'get progress()', 'run('].every(key => text.includes(key))) {
      throw new Error('离线接口结构不兼容，需更新适配');
    }
    return { protocol: PROTOCOL, offline, bootstrap: entry[1], stripAt: entry.index };
  }
  function sourceWithoutStartup(source) {
    const check = inspect(source);
    return source.trimEnd().slice(0, check.stripAt) + '}()})();';
  }
  root.PCG_OFFLINE_COMPAT = { PROTOCOL, inspect, sourceWithoutStartup };
})(typeof window !== 'undefined' ? window : globalThis);
