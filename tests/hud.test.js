const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');

test('路闪偏好刷新恢复，账号隔离且迟到读取不覆盖新操作', async () => {
  const h = load(), data = {}, pending = [];
  let state = { mode: 'off' }, defer=true;
  const storage = { get: key => defer?new Promise(resolve => pending.push(() => resolve({ [key]: data[key] }))):Promise.resolve({[key]:data[key]}),
    set: async row => Object.assign(data, row) };
  const make = () => h.PCG_ROAD_PREFERENCES.create({ read: () => ({ ...state }), apply: value => { state = value; },
    storage, changed() {} });
  const save = { trainer: { id: 42, since: 17 } }, prefs = make();
  const reading = prefs.sync(save); state.mode = 'auto'; defer=false;await prefs.remember();defer=true; pending.shift()(); await reading;
  assert.equal(state.mode, 'auto');
  state = { mode: 'off' };
  const next = make(), restored = next.sync(save); pending.shift()(); await restored;
  assert.equal(state.mode, 'auto');
  const other = next.sync({ trainer: { id: 43, since: 17 } }); pending.shift()(); await other;
  assert.equal(state.mode, 'off');
});
test('迁移旧筛选项不覆盖原记录，异常配置不授权垫步、追踪和用果', async () => {
  const h = load();
  let state;
  const defaults = { autoTrack: false, trackBerry: false, padding: { enabled: false, mode: 'speed' } };
  const old = { autoTrack: true, candidateName: '皮卡丘', candidateTier: 'rare', includeNonBonusForms: true };
  let record = old, writes = 0;
  const prefs = h.PCG_ROAD_PREFERENCES.create({ read: () => defaults, apply: v => { state = v; }, changed() {},
    storage: { get: async key => ({ [key]: record }), set: () => { writes++; } } });
  const sync = id => prefs.sync({ trainer: { id, since: 17 } });
  await sync(1);
  assert.equal(state.autoTrack, true); assert.equal(state.autoName, '皮卡丘');
  assert.equal(state.autoTier, 'rare'); assert.equal(state.candidateScope, 'missing');
  record = { autoTrack: true, roadMode: 'broken', padding: { enabled: 'false' }, trackBerry: 'false', targetCapture: 1 };
  await sync(2);
  assert.equal(state.autoTrack, false); assert.equal(state.trackBerry, false);
  assert.equal(state.targetCapture, false); assert.equal(state.padding.enabled, false);
  record = { roadMode: 'fixed', autoTrack: true, padding: null };
  await sync(3); assert.equal(state.autoTrack, false); assert.equal(state.padding.enabled, false);
  assert.equal(writes, 0); assert.equal(old.autoName, undefined);
});
const ui = load().PCG_HUD_UI;

test('离线全自动开关使用有效 HTML 属性，默认关闭并复用面板开关样式', () => {
  const label = ui.markup.match(/<label class="pc-label"[^>]*><input type="checkbox" id="pc-offline-auto-v2"><span class="pc-control-name">([^<]+)<\/span><\/label>/);
  assert.ok(label, '开关类型、ID 和样式类必须能被浏览器正确解析');
  assert.equal(label[1], '启用自动抓取');
  assert.doesNotMatch(ui.markup, /(?:class|title|type|id)\s*=\s*[“”]/);
});

test('长精灵名和章节名完整保留在独立元素，特殊字符不能注入界面', () => {
  const name = '南瓜精（特大尺寸）<script>"测试"</script>';
  const html = ui.candidate({ id: 71003, name, captureChance: 0.71, shinyGain: 2, probability: 0.737 }, {
    hasShiny: false, chapter: 'Badge "Lutte" <试验>', need: 1044, active: true
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('南瓜精（特大尺寸）&lt;script&gt;&quot;测试&quot;'));
  assert.ok(html.includes('Badge &quot;Lutte&quot; &lt;试验&gt;'));
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /再遇 1,044 场/);
  assert.match(html, /遇到本形态 73\.7%/);
});

test('概要明确区分当前序号、目标序号与实际生效加成', () => {
  const data = { base: 101515, gap: 1044, targetK: 102559, phase: 'day', tier: 2, actual: { regionLabel: '关都', denominator: 512, dexMult: 2, shinyLabel: '星桃果 ×2', captureLabel: '金色蔓莓果 ×1.5（生效中）' } };
  const html = ui.status(data) + ui.statusDetails(data);
  assert.match(html, /\+1,044/);
  assert.match(html, /当前 k <b>101,515/);
  assert.match(html, /目标 k <b>102,559/);
  assert.match(html, /当前路闪率 1\/512（非捕获率）/);
  assert.match(html, /地区图鉴 ×2/);
  assert.match(html, /金色蔓莓果 ×1.5（生效中）/);
  assert.match(html, /白天/);
  assert.match(html, /aria-label="当前实际加成"/);
  assert.ok(!html.includes('pc-live-pill'), '移除重复的实际加成徽章');
  assert.match(html, /星桃果 ×2/);
});

test('当前图最近闪点单独展示，缺少当前图结果时不拿候选目标填充', () => {
  const html = ui.status({ base: 100, gap: 2100, targetK: 2200, nearestGap: 5 });
  assert.match(html, /最近闪点<\/span><strong>\+5/);
  assert.match(html, /K全地图共用/);
  assert.match(ui.statusDetails({ base: 100, gap: 2100, targetK: 2200 }), /候选目标 k <b>2,200/);
  const missing = ui.status({ base: 100, gap: 2100, targetK: 2200, nearestGap: null });
  assert.match(missing, /暂无可核对闪点/);
  assert.doesNotMatch(missing, /<strong>\+2,100/);
});

test('最近闪点只读诊断区分当前展示与安全追踪，并保留折叠节点', () => {
  const ctx = load(), diag = ctx.PCG_ROAD_DIAGNOSTIC;
  const snapshot = { trainer: { id: 1, since: 2 }, dex: {}, adv: {} };
  const rows = [{ id: 25, name: '<皮卡丘>', rate: 190, chId: 0, j: 2, entryK: 108, routes: [
    { id: 25, chId: 0, j: 3, entryK: 107, probability: 1 }, { id: 25, chId: 0, j: 2, entryK: 108, probability: 1 }
  ] }];
  ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', label: '预计投球通过' });
  const inventory = { inspect: () => ({ registered: false, gain: 1 }), bonusGain: () => 1 };
  const options = { nearest: { gap: 10, tier: 0 }, base: 100, save: snapshot, odds: {}, inventory,
    routingFor: () => ({ species: rows }), targetK: 110, includeNonBonusForms: false, tier: 'all', showAll: false };
  const hidden = diag.inspect({ ...options, name: '绿毛虫' });
  assert.equal(hidden.short, '列表筛选隐藏'); assert.equal(hidden.visible, 0); assert.equal(hidden.eligible, 1);
  const visible = diag.inspect({ ...options, name: '' });
  assert.equal(visible.short, '存在可捕获候选'); assert.equal(visible.visible, 1);
  const elements = { 'pc-nearest-summary': {}, 'pc-nearest-details': {} };
  const original = JSON.stringify(snapshot);
  ctx.PCG_HUD_UI.renderNearestDiagnostic(id => elements[id], visible);
  assert.match(elements['pc-nearest-details'].innerHTML, /pc-diag-stats/);
  assert.match(elements['pc-nearest-details'].innerHTML, /预计可捕获<\/span><strong>1<\/strong>/);
  assert.doesNotMatch(elements['pc-nearest-details'].innerHTML, /皮卡丘|<li>/);
  assert.match(elements['pc-nearest-details'].innerHTML, /最近闪点 \+10 场/);
  assert.doesNotMatch(elements['pc-nearest-summary'].textContent, /\+10/);
  assert.equal(elements['pc-nearest-summary'].title, '最近闪点 +10 场');
  assert.doesNotMatch(elements['pc-nearest-details'].innerHTML, /<皮卡丘>/);
  assert.match(ctx.PCG_HUD_UI.markup, /id="pc-outside-filter-target"[^>]*hidden[\s\S]*?id="pc-pinned-target"[\s\S]*?<\/details>[\s\S]*?id="pc-list"/);
  assert.match(ctx.PCG_HUD_UI.markup, /id="pc-nearest-diagnostic"[\s\S]*?id="pc-nearest-summary"[\s\S]*?id="pc-nearest-details"[\s\S]*?<\/details>/);
  diag.update(id => elements[id], { ...options, routingFor: () => { throw Error('诊断失败'); } });
  assert.match(elements['pc-nearest-summary'].textContent, /暂不可用/);
  assert.equal(JSON.stringify(snapshot), original);
});
test('最近闪点大量预测仍只显示紧凑统计且刷新保留更多统计展开', () => {
  const ctx = load(), result = { short: '存在可捕获候选', reason: '存在符合条件的可捕获候选',
    gap: 307, items: Array.from({length:182},(_,i)=>({name:'精灵'+i})), routes: 1189,
    catches:175, flee:7, unknown:0, unregistered:34, gain:34, evolutionGain:0,
    bonusGain:26, nonBonus:8, dexOnly:8, bonusUnknown:0, eligible:17, visibleGroups:22,
    visible:22, includeNonBonusForms:false };
  let html = '', more = {open:false}, writes=0;
  const body = { querySelector: () => more, get innerHTML(){return html;},
    set innerHTML(value){html=value;more={open:false};writes++;} };
  const elements = {'pc-nearest-summary':{},'pc-nearest-details':body};
  const render = value => ctx.PCG_HUD_UI.renderNearestDiagnostic(id=>elements[id],value);
  render(result);
  assert.equal((html.match(/class="pc-diag-stat"/g)||[]).length,4);
  assert.match(html,/预计可捕获<\/span><strong>175<\/strong>/);
  assert.match(html,/安全候选<\/span><strong>17<\/strong>/);
  assert.match(html,/<details class="pc-diag-more"><summary>更多统计<\/summary>/);
  assert.doesNotMatch(html,/精灵\d|<li>/);
  assert.ok(html.length<1600);
  more.open=true; render(result); assert.equal(writes,1); assert.equal(more.open,true);
  render({...result,gap:306}); assert.equal(writes,2); assert.equal(more.open,true);
});
test('新图鉴显示两态：已登记祖形须有实际进化收益，零收益库存与未知收益口径保持', () => {
  const rows = [
    { id: 1, collection: { registered: true, gain: 0 }, shinyBonusGain: 3 },
    { id: 55001, collection: { registered: false }, shinyBonusGain: 0 },
    { id: 25, collection: { registered: false }, shinyBonusGain: 2 },
    { id: 479, collection: { registered: false }, shinyBonusGain: null },
    { id: 20102, collection: { registered: false, coveredByStock: true }, shinyBonusGain: 0 },
    { id: 10, collection: { registered: false }, shinyBonusGain: 1 },
    { id: 366, collection: { registered: true, gain: 1 }, shinyGain: 1, shinyBonusGain: 1 },
    { id: 133, collection: { registered: true, gain: 1 }, shinyGain: 1, shinyBonusGain: 0 },
    { id: 25, collection: { registered: true, gain: 0 }, shinyBonusGain: 0 }
  ];
  const ids = result => Array.from(result, row => row.id);
  assert.deepEqual(ids(ui.displayDexCandidates(rows)), [25, 10, 366]);
  assert.deepEqual(ids(ui.displayDexCandidates(rows, true)), [25, 10, 366, 479, 55001, 20102, 133]);
  assert.equal(rows.length, 9);
  assert.match(ui.candidate(rows[6], {}), /进化补图鉴 1 项/);
  assert.match(ui.candidate(rows[3], {}), /属性加成进度待核实/);
  assert.match(ui.candidate(rows[4], {}), /无新增属性加成进度/);
  assert.match(ui.candidate(rows[0], { pinned: true }), /已选目标保留/);
});
test('紧凑开关保留完整用途提示，常态速度和垫步仍有独立状态入口', () => {
  for (const id of ['pc-auto-track', 'pc-road-scope', 'pc-padding-mode', 'pc-pace', 'pc-padding-status']) {
    assert.ok(ui.markup.includes('id="' + id + '"'));
  }
  assert.match(ui.markup, /全部未登记闪光/);
  assert.match(ui.markup, /垫步决定抵达目标闪点前在哪里刷，临近目标仍须核实安全入图窗口/);
  assert.ok(!ui.markup.includes('pc-control-note'));
  const text = '暂停：天气条件变化 <请复核>'.repeat(20);
  const html = ui.tracking({ name: '泡沫栗鼠', state: 'paused', message: text });
  assert.ok(html.includes(text.replaceAll('<', '&lt;').replaceAll('>', '&gt;')), '暂停说明不能截断或注入');
});

test('家族说明只展示该路线的真实阶段候选及概率，不把进化链当必然结果', () => {
  const row = { id: 328, name: '大颚蚁', probability: 0.7, stageCandidates: [
    { id: 328, probability: 0.7 }, { id: 329, probability: 0.25 }, { id: 330, probability: 0.05 }
  ] };
  const html = ui.candidate(row, { hasShiny: false, chapter: '沙漠', need: 5 });
  for (const text of ['家族候选', '大颚蚁 70.0%', '超音波幼虫 25.0%', '沙漠蜻蜓 5.0%', '进化阶段随机']) assert.ok(html.includes(text), text);
  assert.ok(!ui.candidate({ ...row, stageCandidates: [{ id: 328, probability: 1 }] }, {}).includes('pc-row-family'));
  const hidden = ui.candidate({ ...row, stageCandidates: [...row.stageCandidates, { id: 25, probability: 0 },
    { id: 1, probability: 0.1, veiled: true }] }, {});
  assert.ok(!hidden.includes('皮卡丘'));
  assert.match(hidden, /妙蛙种子 10.0%（暂不可捕获）/);
});

test('名称与真实稀有度组合筛选支持空白和全角，不能修改原候选或混淆闪率档位', () => {
  const rows = Object.freeze([
    Object.freeze({ id: 328, name: '大颚蚁', tier: 2 }),
    Object.freeze({ id: 329, name: '超音波幼虫', tier: 0 }),
    Object.freeze({ id: 150, name: '超梦', tier: 0 }),
    Object.freeze({ id: 25, name: '皮卡丘（Test）', tier: 2 })
  ]);
  assert.equal(ui.rarity(328), 'common');
  assert.equal(ui.rarity(329), 'uncommon');
  assert.equal(ui.rarity(150), 'legendary');
  assert.equal(ui.rarity(999999), 'unknown');
  assert.deepEqual(Array.from(ui.filterCandidates(rows, { name: ' 超 ', tier: 'uncommon' }), row => row.id), [329]);
  assert.deepEqual(Array.from(ui.filterCandidates(rows, { name: 'ＴＥＳＴ' }), row => row.id), [25]);
  assert.equal(ui.filterCandidates(rows, { name: '<script>' }).length, 0);
  assert.equal(ui.filterCandidates(rows, { name: '蚁', tier: 'rare' }).length, 0);
  assert.equal(ui.filterCandidates(rows).length, 4);
  const select = ui.markup.match(/<select id="pc-road-rarity"[^>]*>([\s\S]*?)<\/select>/)[1];
  assert.deepEqual(Array.from(select.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g), m => [m[1], m[2]]),
    [['all', '全部'], ['common', '常见'], ['uncommon', '少见'], ['rare', '稀有']]);
  assert.match(ui.candidate({ id: 329, name: '超音波幼虫' }, {}), />少见<\/span>/);
  assert.match(ui.candidate({ id: 328, name: '大颚蚁' }, {}), />常见<\/span>/);
});

test('路闪自动追踪与补图鉴、扫荡临时禁招与好友助战默认勾选，自动抓取仍关闭', () => {
  const checked = Array.from(ui.markup.matchAll(/<input[^>]*\bchecked[^>]*>/g), m => m[0]);
  assert.deepEqual(checked.map(tag => tag.match(/id="([^"]+)"/)[1]).sort(),
    ['pc-auto-track', 'pc-sweep-ban', 'pc-sweep-borrow']);
  assert.equal(ui.defaults.autoTrack, true);
  assert.equal(ui.defaults.filterDex, true);
  assert.equal(ui.defaults.includeNonBonusForms, false);
  assert.equal(ui.defaults.goldenRazz, undefined);
  assert.ok(!ui.markup.includes('pc-debug-btn'));
  assert.ok(!ui.markup.includes('调试'));
  assert.ok(!ui.markup.includes('pc-golden-razz'));
  assert.match(ui.markup, /id="pc-panel"[^>]*hidden/);
  assert.match(ui.markup, /id="pc-launcher"/);
  assert.match(ui.markup, /火箭队/);
  assert.match(ui.markup, /本插件完全免费 · 请勿花钱购买/);
  assert.match(ui.markup, /作者 清明上河笑<\/span>/);
  assert.doesNotMatch(ui.markup, /锁定闪光/);
  assert.match(ui.markup, /id="pc-panel-lock"[^>]*aria-pressed="true"/);
  assert.equal((ui.markup.match(/data-pc-pixel-brand="r16"/g)||[]).length,2);
  assert.match(ui.markup, /data-pc-pixel-banner="hq"/);
  const ids = Array.from(ui.markup.matchAll(/\bid="([^"]+)"/g), m => m[1]);
  assert.equal(ids.length, new Set(ids).size, '品牌装饰与页面元素 ID 必须唯一');
});

test('离线操作手册解释真实准备与结算流程，明确样本不是捕获率', () => {
  assert.match(ui.markup, /id="pc-offline-guide-open"[^>]*aria-haspopup="dialog"/);
  assert.match(ui.markup, /id="pc-offline-guide"[^>]*hidden/);
  assert.match(ui.markup, /aria-labelledby="pc-offline-guide-title"/);
  for (const text of ['规则已准备', '手动关闭', '保留预测窗', '不需要禁用网络', '稳定 15 秒',
    '2/2 是样本记录', '不代表 100%', '手动重进游戏', '最多 8 小时', '巴黎日期', '恢复在线操作']) {
    assert.ok(ui.markup.includes(text), text);
  }
});

test('图鉴项数与抓取只数明确区分，一只初阶可以补两个图鉴', () => {
  const c = load(), s = { dex: {}, mons: [] };
  c.PC_CATCH.prevo = { 528: 527 }; c.PC_FORM_DATA = {};
  const inv = c.PCG_SHINY_INVENTORY.create(s);
  assert.equal(inv.gain(527), 2); assert.equal(inv.inspect(527).familyNeed, 1);
  const html = c.PCG_HUD_UI.candidate({ id: 527, name: '滚滚蝙蝠', shinyGain: inv.gain(527), collection: inv.inspect(527) }, {});
  assert.match(html, /可补图鉴 2 项/); assert.match(html, /家族需抓 1 只/);
  assert.match(html, /图鉴项数不等于抓取只数/);
});
test('只看可捕获仅过滤展示，未知和脱球可主动展开，原清单不变', () => {
  const rows = Object.freeze(['catch', 'flee', 'unknown'].map((state, id) => Object.freeze({ id, name: '测试', captureOutcome: { state } })));
  assert.deepEqual(Array.from(ui.filterCandidates(rows, { capturableOnly: true }), r => r.id), [0]);
  assert.equal(ui.filterCandidates(rows, { capturableOnly: false }).length, 3);
  assert.equal(rows.length, 3);
  assert.match(ui.markup, /id="pc-show-all">/);
  assert.match(ui.markup, /id="pc-road-settings"/);
});

test('垫步与智能树果保留唯一控制入口与原授权', () => {
  const toolbar = ui.markup.slice(ui.markup.indexOf('id="pc-road-pref-route-page"'), ui.markup.indexOf('id="pc-road-pref-fruit-page"'));
  assert.match(ui.markup, /<label hidden><input type="checkbox" id="pc-auto-track"/);
  assert.doesNotMatch(ui.markup, /class="pc-road-toolbar"/);
  assert.match(toolbar, /pc-padding-mode.*value="off".*value="speed".*value="giant".*value="custom"/);
  assert.doesNotMatch(ui.markup, /pc-fast-padding|吃果范围|pc-padding-mode-label/);
  assert.match(ui.markup, /pc-track-berry" aria-pressed="false"/);
});

test('智能用果单开关，关闭清除额外授权', () => {
  const nodes = {}, get = id => nodes[id] ||= { setAttribute(k, v) { this[k] = v; } };
  const changes = [];
  ui.bindBerryMode(get, (...args) => changes.push(args));
  get('pc-track-berry').onclick();
  assert.equal(get('pc-extra-fruit').hidden, false);
  get('pc-target-shiny').checked = get('pc-target-capture').checked = true;
  get('pc-track-berry').onclick();
  assert.equal(get('pc-extra-fruit').hidden, true);
  assert.equal(get('pc-target-shiny').checked || get('pc-target-capture').checked, false);
  assert.equal(get('pc-track-berry')['aria-pressed'], 'false');
  assert.deepEqual(changes, [[true, false], [false, true]]);
});

test('首页单搜索与浏览筛选、设置、运行诊断四个独立页', () => {
  const markup=ui.markup,home=markup.slice(markup.indexOf('id="pc-road-home"'),markup.indexOf('id="pc-road-browser"')),
    browser=markup.slice(markup.indexOf('id="pc-road-browser"'),markup.indexOf('id="pc-road-settings-page"')),
    settings=markup.slice(markup.indexOf('id="pc-road-settings-page"'),markup.indexOf('id="pc-road-auto-section"')),
    detail=markup.slice(markup.indexOf('id="pc-road-detail"'),markup.indexOf('id="pc-road-view-tabs"'));
  for(const id of ['pc-road-search','pc-road-suggestions','pc-road-recent','pc-road-target-results','pc-road-query-count','pc-road-query-status'])assert.ok(home.includes('id="'+id+'"'),id);
  assert.equal((home.match(/type="search"/g)||[]).length,1);
  const shared=markup.slice(markup.indexOf('id="pc-road-panel"'),markup.indexOf('id="pc-road-home"'));
  assert.match(shared,/id="pc-road-task-actions"[^>]*hidden/);
  for(const id of ['pc-track','pc-capture-last','pc-road-task-eta','pc-pace','pc-nearest-summary','pc-road-task-pause','pc-road-task-stop','pc-road-task-change','pc-road-browse-all','pc-road-browser-back'])assert.ok(shared.includes('id="'+id+'"'),id);
  for(const id of ['pc-road-query-random','pc-road-query-fruit','pc-road-query-save'])assert.ok(new RegExp('<button id="'+id+'" type="button" hidden>').test(home),id);
  assert.match(home,/id="pc-road-query-count-label" hidden/);assert.match(home,/id="pc-road-target-results"[^>]*hidden/);
  for(const id of ['pc-road-browse-scope','pc-road-browse-sort','pc-road-rarity','pc-road-browse-search','pc-road-browse-clear','pc-road-browse-find','pc-road-prev','pc-road-next','pc-list'])assert.ok(browser.includes('id="'+id+'"'),id);
  for(const id of ['pc-road-scope','pc-road-sort','pc-road-auto-name','pc-road-auto-tier','pc-padding-mode','pc-track-berry','pc-target-capture','pc-target-shiny'])assert.ok(settings.includes('id="'+id+'"'),id);
  assert.ok(shared.includes('id="pc-road-task-k"')&&shared.includes('id="pc-pace"'));assert.match(shared,/pc-metrics-details[\s\S]*?id="pc-status"[\s\S]*?id="pc-status-details"/);assert.match(detail,/id="pc-padding-options"/);assert.ok(markup.indexOf('id="pc-road-auto-recommend"')>markup.indexOf('id="pc-list"'));
  assert.match(settings,/class="pc-help"/);assert.doesNotMatch(home,/id="pc-road-scope"|id="pc-road-rarity"|id="pc-list"|id="pc-status-details"/);
});

test('收集任务及指定队列、刷新恢复入口彻底移除', () => {
  assert.doesNotMatch(ui.markup, /pc-collection-tools|pc-queue-|pc-resume-road|收集任务/);
});

test('任务卡区分目标距离与最近闪点，异常文本转义且不添加恢复动作', () => {
  const html = ui.tracking({ name: '测试<目标>', state: 'paused', message: '<来源变化>', remaining: 50, K: 150 });
  assert.match(html, /距目标<\/span> <strong>50<\/strong>/);
  assert.match(html, /目标 K 150/);
  assert.match(html, /测试&lt;目标&gt;/);
  assert.match(html, /&lt;来源变化&gt;/);
  assert.doesNotMatch(html, /<button/);
  assert.doesNotMatch(ui.tracking({ name: '等待', state: 'paused', message: '等待' }), /pc-mission-distance/);
  assert.match(ui.tracking({ name: '完成', state: 'completed', remaining: -2, K: 150 }), /距目标<\/span> <strong>0<\/strong>/);
});

test('候选捕获状态独立标记，临近复核不能冒充确定通过，风险说明保留', () => {
  for (const state of ['catch', 'flee', 'unknown']) {
    const html = ui.candidate({ id: 25, name: '皮卡丘', captureOutcome: { state, label: '测试', reason: '说明', note: '捕获果可能到期' } }, {});
    assert.ok(html.includes('data-outcome="' + state + '"'));
    assert.match(html, /捕获果可能到期/);
    assert.match(html, /pc-capture-result/);
  }
  const html = ui.candidate({ id: 25, name: '皮卡丘', captureOutcome: { state: 'catch', label: '预计投球通过' } }, { pinned: true, state: 'deferred' });
  assert.match(html, /data-outcome="unknown"/);
  assert.match(html, /临近复核/);
});

test('中断重选默认关闭，等待秒数可调整且开关只出现一次', () => {
  assert.match(ui.markup, /<input type="checkbox" id="pc-auto-reselect">/);
  assert.equal((ui.markup.match(/id="pc-auto-reselect"/g) || []).length, 1);
  assert.match(ui.markup, /id="pc-reselect-seconds" min="5" max="300" step="1" value="30"/);
  assert.match(ui.markup, /中断后自动重选/);
});

test('移动候选只使用正文滚动，长诊断、预演及已选卡片不限内部高度，桌面回顶部入口隐藏', () => {
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'hud.css'), 'utf8');
  const mobile = css.slice(css.indexOf('/* 手机路闪：'));
  assert.match(mobile, /#pc-hud #pc-road-top \{ display: none; \}/);
  assert.match(mobile, /@media \(max-width: 500px\), \(hover: none\) and \(pointer: coarse\) and \(max-width: 900px\)/);
  assert.match(mobile, /\.pc-body \{[^}]*overflow-y: auto;[^}]*overscroll-behavior-y: contain;[^}]*overflow-anchor: none;[^}]*touch-action: pan-y pinch-zoom;/);
  assert.match(mobile, /\.pc-candidates \{[^}]*height: auto;/);
  assert.match(mobile, /\.pc-list \{[^}]*height: auto; overflow: visible;/);
  assert.match(mobile, /#pc-nearest-details, #pc-pinned-target, \.pc-preview, \.pc-track-card p, \.pc-journal-body\) \{[^}]*max-height: none; overflow: visible;/);
  assert.match(mobile, /\.pc-list-title \{[^}]*position: sticky; top: 0;/);
  assert.match(mobile, /\.pc-row \{ touch-action: pan-y pinch-zoom;/);
  assert.match(ui.markup, /<button type="button" id="pc-road-top" aria-label="返回路闪状态顶部">↑ 顶部<\/button>/);
  assert.match(css.slice(0, css.indexOf('/* 手机路闪：')), /\.pc-list \{[^}]*overflow-y: auto; overscroll-behavior: contain;/);
});

test('路闪顶部按任务名/状态、距离/K、最近闪点、独立诊断分层，窄窗保留单正文回退', () => {
  const html = ui.tracking({ name: '花蓓蓓（黄花）', state: 'deferred', remaining: 651, K: 143340, message: '临近重新复核' });
  assert.match(html, /pc-track-heading[\s\S]*花蓓蓓（黄花）[\s\S]*pc-track-state">目标暂存<\/span><\/div>[\s\S]*pc-mission-count[\s\S]*<strong>651<\/strong>[\s\S]*<small>目标 K 143,340<\/small>[\s\S]*临近重新复核/);
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'hud.css'), 'utf8');
  const top = css.slice(css.indexOf('/* 路闪顶部：'));
  assert.match(top, /\.pc-track-card \{[^}]*grid-template-columns: minmax\(0,1fr\) minmax\(138px,max-content\);[^}]*background: var\(--pc-card-fill\)/);
  assert.match(top, /\.pc-track-heading \{[^}]*grid-template-rows: auto auto;[^}]*background: transparent/);
  assert.match(top, /\.pc-mission-distance \{[^}]*flex-direction: column;[^}]*align-items: flex-end/);
  assert.match(top, /\.pc-road-metrics \{[^}]*grid-template-columns: minmax\(0,1fr\)/);
  assert.match(top, /\.pc-next \{[^}]*flex-wrap: nowrap/);
  assert.match(top, /\[data-candidate-inline="true"\]\) #pc-road-panel \.pc-list,[\s\S]*?overflow: visible; overscroll-behavior: auto/);
});

test('路闪候选、当前目标与树果预演显示精确异色形态的原生静态立绘，不改变选择入口',()=>{
  const ui=load().PCG_HUD_UI,mon={id:67001,name:'花蓓蓓',probability:1,shinyGain:1,K:123,lastBase:100};
  const sprite=/\/assets\/pokemon\/art\/shiny\/still\/67001\.png/;
  const row=ui.candidate(mon,{hasShiny:false,chapter:'测试',need:23,active:false});
  assert.match(row,sprite);assert.match(row,/data-id="67001" aria-pressed="false"/);assert.match(row,/pc-row-name-text/);
  assert.match(ui.tracking({...mon,state:'pending',remaining:23}),sprite);
  assert.match(ui.berryPreview([{track:mon,keys:[]}],true),sprite);
  assert.doesNotMatch(ui.tracking({name:'等待',state:'paused'}),/data-pcg-mon-sprite/);
});

test('路闪默认主视图：最近闪点诊断邻接且独立折叠，快捷搜索和追踪开关仍可直接使用', () => {
  const block=ui.markup.slice(ui.markup.indexOf('class="pc-road-metrics"'),ui.markup.indexOf('id="pc-road-detail"'));
  assert.match(block,/class="pc-metrics-details"[\s\S]*?id="pc-status-details"[\s\S]*?<\/details>\s*<details id="pc-nearest-diagnostic"[\s\S]*?<\/details>/);
  assert.doesNotMatch(block,/details[^>]*\bopen(?:=|\s|>)/);
  assert.match(ui.markup,/id="pc-road-find"[^>]*>找这只<\/button>/);
  assert.match(ui.markup,/可追踪候选/);
});

test('指定目标显示追踪/改追的明确行动，保留距离、禁用行不宣称执行',()=>{
 const row={id:25,name:'皮卡丘',rate:255,probability:1,captureOutcome:{state:'catch',label:'预计投球通过'},routePlan:{safe:true}};
 const opts={hasShiny:false,chapter:'常磐森林',need:12,active:false,actionLabel:'改追 皮卡丘'};
 let html=ui.candidate(row,opts);assert.match(html,/再遇 12 场/);assert.match(html,/pc-row-start">改追 皮卡丘/);assert.match(html,/无需额外用果/);
 html=ui.candidate(row,{...opts,readOnly:true});assert.match(html,/disabled aria-disabled="true"/);assert.doesNotMatch(html,/改追 皮卡丘/);
 const fruit={...row,fruitPlan:{keys:['enigma-berry']},fruitReason:'仅预演 · 可本次用果并追踪'};
 html=ui.candidate(fruit,opts);assert.match(html,/本次用果并改追/);assert.match(html,/需谜芝果/);assert.doesNotMatch(html,/无需额外用果/);
 html=ui.candidate(fruit,{...opts,readOnly:true});assert.doesNotMatch(html,/本次用果并改追/);assert.match(html,/未实际生效/);
});

test('路闪与中断重选首次读取失败按同账号重试，保留旧授权并尊重手停', async () => {
  for (const mode of ['road','reselect']) {
    const h=load(), save={trainer:{id:42,since:17}};
    let time=0, reads=0, writes=0, state=mode==='road'?{autoTrack:false,roadMode:'idle'}:{enabled:false,seconds:30};
    const enabled=mode==='road'?{autoTrack:true,roadMode:'automatic'}:{enabled:true,seconds:60};
    let saved=enabled;
    const opts={read:()=>state,get:()=>state,apply:value=>{state=value;},changed(){},reset(){},clock:()=>time,
      storage:{get:async key=>{if(++reads===1)throw Error('短暂失联');return {[key]:saved};},set:async values=>{writes++;saved=Object.values(values)[0];}}};
    const prefs=mode==='road'?h.PCG_ROAD_PREFERENCES.create(opts):h.PCG_ROAD_PREFERENCES.reselect(opts);
    await prefs.sync(save);
    if(mode==='road')assert.equal(prefs.ready,false);
    await prefs.sync(save);assert.equal(reads,1);
    time+=1500;await prefs.sync(save);
    assert.equal(mode==='road'?state.autoTrack:state.enabled,true);assert.equal(writes,0);
    state=mode==='road'?{autoTrack:false,roadMode:'idle'}:{enabled:false,seconds:60};await prefs.remember();
    time+=1500;await prefs.sync(save);assert.equal(mode==='road'?state.autoTrack:state.enabled,false);assert.equal(reads,3);assert.equal(writes,1);
  }
});

test('路闪与重选设置写入失败保留旧记录，提示并限频重试，只恢复当前明确选择',async()=>{
 for(const mode of ['road','reselect']){
  const h=load(),save={trainer:{id:42,since:17}},data={};let state={enabled:false,autoTrack:false,roadMode:'idle'},time=0,reject=true,writes=0;
  const opts={read:()=>state,get:()=>state,apply:s=>{state=s;},changed(){},reset(){},clock:()=>time,
   storage:{get:async k=>({[k]:data[k]}),set:async values=>{writes++;if(reject)throw Error('quota');Object.assign(data,structuredClone(values));}}};
  const prefs=mode==='road'?h.PCG_ROAD_PREFERENCES.create(opts):h.PCG_ROAD_PREFERENCES.reselect(opts);
  await prefs.sync(save);state={...state,enabled:true,autoTrack:true,roadMode:'automatic'};await prefs.remember();
  assert.equal(prefs.persisted,false);assert.match(prefs.issue,/未保存.*暂停/);assert.equal(Object.keys(data).length,0);
  if(mode==='road')assert.equal(prefs.canExecute,false);
  await prefs.sync(save);assert.equal(writes,1);
  state={...state,enabled:false,autoTrack:false,roadMode:'idle'};await prefs.remember();assert.equal(writes,2);
  reject=false;time=1500;await prefs.sync(save);assert.equal(prefs.persisted,true);assert.equal(prefs.issue,'');
  const saved=Object.values(data)[0];assert.equal(saved.autoTrack,false);assert.equal(saved.enabled,false);
 }
});

test('设置必须写后回读，存储返回旧值时保留现场并禁止以假成功恢复自动任务',async()=>{
 const h=load(),data={},save={trainer:{id:42,since:17}};let state={autoTrack:false,roadMode:'idle'},write=false,time=0;
 const prefs=h.PCG_ROAD_PREFERENCES.create({read:()=>state,apply:s=>{state=s;},changed(){},clock:()=>time,
  storage:{get:async k=>({[k]:data[k]}),set:async o=>{if(write)Object.assign(data,o);}}});
 await prefs.sync(save);state={autoTrack:true,roadMode:'automatic'};await prefs.remember();
 assert.equal(prefs.persisted,false);assert.equal(prefs.canExecute,false);assert.equal(state.autoTrack,true);
 write=true;time=1500;await prefs.sync(save);assert.equal(prefs.canExecute,true);assert.equal(prefs.persisted,true);
});

test('连续设置写入串行化，较早的异步保存不会覆盖最后一次选择',async()=>{
 const h=load(),data={},save={trainer:{id:42,since:17}};let state={mode:'old'},release,held=true;
 const prefs=h.PCG_ROAD_PREFERENCES.create({read:()=>state,apply:s=>{state=s;},changed(){},
  storage:{get:async k=>({[k]:data[k]}),set:async o=>{if(held){held=false;await new Promise(r=>release=r);}Object.assign(data,structuredClone(o));}}});
 await prefs.sync(save);state={mode:'first'};const a=prefs.remember();await new Promise(setImmediate);
 state={mode:'second'};const b=prefs.remember();state={mode:'last'};const c=prefs.remember();
 release();await Promise.all([a,b,c]);assert.equal(Object.values(data)[0].mode,'last');assert.equal(prefs.persisted,true);
});

test('切换账号后旧保存失败不能关闭新账号设置或显示其他账号错误',async()=>{
 const h=load(),data={};let state={autoTrack:false,roadMode:'idle'},release;
 const prefs=h.PCG_ROAD_PREFERENCES.create({read:()=>state,apply:s=>{state=s;},changed(){},
  storage:{get:async k=>({[k]:data[k]}),set:async()=>new Promise((resolve,reject)=>{release=()=>reject(Error('旧账号失败'));})}});
 await prefs.sync({trainer:{id:42,since:17}});state={autoTrack:true,roadMode:'automatic'};const old=prefs.remember();await new Promise(setImmediate);
 await prefs.sync({trainer:{id:43,since:17}});release();await old;
 assert.equal(state.autoTrack,false);assert.equal(prefs.issue,'');assert.equal(prefs.persisted,true);
});

test('糖果和性格界面首次进入养成时才绑定，反复切换不会重复初始化',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs');let candy=0,nature=0;
 const h=boot({setup(c){for(const [key,count] of [['PCG_CANDY_UI',()=>candy++],['PCG_NATURE_UI',()=>nature++]]){const mount=c[key].mount;c[key].mount=(...args)=>{count();return mount(...args);};}}});
 await new Promise(setImmediate);h.tick();assert.equal(candy,0);assert.equal(nature,0);assert.equal(h.elements.has('pc-candy-start'),false);assert.equal(h.elements.has('pc-nature-start'),false);
 h.elements.get('pc-tab-growth').onclick();assert.equal(candy,1);assert.equal(nature,1);assert.equal(h.elements.has('pc-candy-start'),true);assert.equal(h.elements.has('pc-nature-start'),true);
 h.elements.get('pc-tab-today').onclick();h.elements.get('pc-tab-growth').onclick();assert.equal(candy,1);assert.equal(nature,1);
});

test('切换账号的第一帧不显示旧账号的追踪任务，浏览候选不被当成正在运行',async()=>{
 const {boot}=require('./hud-selection-fixture.cjs'),data={},storage={get:async()=>structuredClone(data),set:async values=>Object.assign(data,structuredClone(values))};
 const h=boot({storage});await new Promise(setImmediate);h.elements.get('pc-panel').hidden=false;h.tick();
 assert.doesNotMatch(h.elements.get('pc-tasks-list').innerHTML,/data-task-open="road"/);
 h.elements.get('pc-road-auto-recommend').onclick();await new Promise(setImmediate);h.tick();assert.match(h.elements.get('pc-tasks-list').innerHTML,/data-task-open="road"/);
 h.setSave({...h.snapshot(),trainer:{id:999,since:18}});h.tick();assert.doesNotMatch(h.elements.get('pc-tasks-list').innerHTML,/data-task-open="road"/);
});
