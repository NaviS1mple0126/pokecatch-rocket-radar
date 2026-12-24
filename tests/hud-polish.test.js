const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const hud = read('hud.css'), berry = read('berry.css');
const tokens = Object.fromEntries([...hud.matchAll(/^\s*(--pc-[\w-]+):\s*(#[\da-f]{6});/gmi)].map(m => [m[1],m[2]]));
const ratio = (a,b) => {
  const luminance = hex => hex.match(/[\da-f]{2}/gi).map(n => parseInt(n,16)/255).map(x => x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
    .reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
  const l=[luminance(tokens[a]||a),luminance(tokens[b]||b)].sort((x,y)=>y-x);
  return (l[0]+.05)/(l[1]+.05);
};
test('HUD 共用高对比令牌，主要状态文字达到 WCAG AA 常规文字对比度', () => {
  for(const [a,b] of [['--pc-text','--pc-surface'],['--pc-muted','--pc-surface'],['--pc-muted','--pc-card'],['--pc-paper','--pc-red'],
    ['--pc-paper','#c4233e'],['--pc-paper','#a91832'],['--pc-warning','--pc-warning-bg'],['--pc-success','--pc-success-bg'],
    ['--pc-success','#20232e'],['#ffd5de','--pc-red-soft'],['--pc-focus','--pc-card-hover']]) {
    assert.ok(ratio(a,b)>=4.5, a+' / '+b+' '+ratio(a,b));
  }
  assert.match(hud,/--pc-primary-fill:/);
  assert.match(berry,/background: var\(--pc-card-fill\)/);
});
test('入场只在稳定页签发生，禁用循环动画、全属性过渡与每秒候选动画', () => {
  assert.doesNotMatch(hud+berry,/animation\s*:[^;}]*\binfinite\b|transition\s*:\s*all\b/i);
  assert.match(hud,/prefers-reduced-motion: no-preference[\s\S]*?\[role="tabpanel"\]:not\(\[hidden\]\) \{ animation: pc-page-enter \.18s/);
  assert.match(hud,/prefers-reduced-motion: reduce[\s\S]*?animation: none; transition: none/);
  assert.match(berry,/prefers-reduced-motion: reduce[\s\S]*?transition: none/);
  assert.doesNotMatch(hud,/\.pc-row\s*\{[^{}]*animation\s*:/);
  assert.match(hud,/hover: hover\) and \(pointer: fine\)/);
});
test('手机果子和路闪列表由外层正文滚动，保留桌面独立列表', () => {
  assert.match(hud,/\.pc-list \{[^{}]*overflow-y: auto/);
  assert.match(hud,/#pc-road-panel \.pc-list \{[^{}]*overflow: visible/);
  assert.match(berry,/\.pc-berry-list \{[^{}]*overflow-y: auto/);
  assert.match(berry,/\(max-width: 500px\)[\s\S]*?\.pc-body:has\(> #pc-berry-panel:not\(\[hidden\]\)\) \{[^{}]*overflow-y: auto/);
  assert.match(berry,/#pc-berry-panel \.pc-berry-list \{[^{}]*overflow: visible/);
});
