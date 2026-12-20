const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');
const ui = load().PCG_HUD_UI;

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
  assert.match(html, /候选 73\.7%/);
});

test('概要明确区分当前序号、目标序号与实际生效加成', () => {
  const html = ui.status({ base: 101515, gap: 1044, targetK: 102559, phase: 'day', tier: 2, actual: { regionLabel: '关都', denominator: 512, dexMult: 2, shinyLabel: '星桃果 ×2', captureLabel: '金色蔓莓果 ×1.5（生效中）' } });
  assert.match(html, /\+1,044/);
  assert.match(html, /当前 k <b>101,515/);
  assert.match(html, /目标 k <b>102,559/);
  assert.match(html, /当前闪率 1\/512/);
  assert.match(html, /地区图鉴 ×2/);
  assert.match(html, /金色蔓莓果 ×1.5（生效中）/);
  assert.match(html, /白天/);
});

test('面板保留两项默认开关，移除手动概率估算并使用侧边入口', () => {
  const checked = Array.from(ui.markup.matchAll(/<input[^>]*\bchecked[^>]*>/g), m => m[0]);
  assert.equal(checked.length, 2);
  assert.match(checked[0], /id="pc-auto-track"/);
  assert.match(checked[1], /id="pc-filter-dex"/);
  assert.equal(ui.defaults.autoTrack, true);
  assert.equal(ui.defaults.filterDex, true);
  assert.equal(ui.defaults.goldenRazz, undefined);
  assert.ok(!ui.markup.includes('pc-debug-btn'));
  assert.ok(!ui.markup.includes('调试'));
  assert.ok(!ui.markup.includes('pc-golden-razz'));
  assert.match(ui.markup, /id="pc-panel"[^>]*hidden/);
  assert.match(ui.markup, /id="pc-launcher"/);
  assert.match(ui.markup, /火箭队/);
  assert.match(ui.markup, /本插件完全免费 · 请勿花钱购买/);
  assert.match(ui.markup, /作者 清明/);
  assert.match(ui.markup, /id="pc-panel-lock"[^>]*aria-pressed="true"/);
  assert.match(ui.markup, /pc-badge-gold-launcher/);
  assert.match(ui.markup, /pc-badge-red-header/);
  const ids = Array.from(ui.markup.matchAll(/\bid="([^"]+)"/g), m => m[1]);
  assert.equal(ids.length, new Set(ids).size, '徽章渐变与页面元素 ID 必须唯一');
});

test('离线操作手册解释真实准备与结算流程，明确样本不是捕获率', () => {
  assert.match(ui.markup, /id="pc-offline-guide-open"[^>]*aria-haspopup="dialog"/);
  assert.match(ui.markup, /id="pc-offline-guide"[^>]*hidden/);
  assert.match(ui.markup, /aria-labelledby="pc-offline-guide-title"/);
  for (const text of ['规则已准备', '手动关闭', '保留预测窗', '不需要禁用网络', '稳定 15 秒',
    '2/2 是样本记录', '不代表 100%', '手动重进游戏', '最多 8 小时', '巴黎日期', '恢复本页在线操作']) {
    assert.ok(ui.markup.includes(text), text);
  }
});
