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
    ['--pc-paper','#cf243f'],['--pc-paper','#a81530'],['--pc-warning','--pc-warning-bg'],['--pc-success','--pc-success-bg'],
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
  assert.match(berry,/\(max-width: 500px\)[\s\S]*?\.pc-body:has\(> #pc-growth-panel:not\(\[hidden\]\) > #pc-berry-panel:not\(\[hidden\]\)\) \{[^{}]*overflow-y: auto/);
  assert.match(berry,/#pc-berry-panel \.pc-berry-list \{[^{}]*overflow: visible/);
});

test('五个主导航图标及分组子页保持无障碍语义与身份，机壳视觉层不覆盖命中区及布局', () => {
  const markup = require('./helpers.cjs').load().PCG_HUD_UI.markup;
  const nav = markup.slice(markup.indexOf('<nav class="pc-nav"'), markup.indexOf('</nav>'));
  const buttons = [...nav.matchAll(/<button[^>]*id="pc-tab-([^"]+)"[^>]*role="tab"[^>]*aria-selected="(true|false)"[^>]*aria-controls="pc-[^"]+"[^>]*aria-label="[^"]+"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.deepEqual(buttons.map(m=>m[1]),['today','road','offline','growth','more']);
  assert.equal(buttons.filter(m=>m[2]==='true').length,1);assert.match(nav,/aria-label="更多工具"/);
  assert.match(markup,/id="pc-collection-panel" role="tabpanel" aria-labelledby="pc-tab-dex" hidden/);
  assert.doesNotMatch(markup,/pc-trade-panel|pc-tab-trade|交换方案/);assert.match(markup,/id="pc-growth-candy" role="tab" aria-selected="false" aria-controls="pc-growth-candy-body"/);
  const icons=buttons.map(m=>m[3].match(/<svg class="pc-nav-icon"[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>/)?.[0]);
  assert.ok(icons.every(Boolean));assert.equal(new Set(icons).size,5);
  assert.match(markup,/class="pc-city"[^>]*aria-hidden="true"/);
  assert.match(markup,/class="pc-brand-icon"/);
  assert.match(hud,/grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(hud,/\.pc-nav button\{flex-direction:column/);
  const treatment=hud.slice(hud.indexOf('/* R 终端机壳'),hud.indexOf('/* 公共任务入口'));
  // 机壳层不重定义面板宽高、正文滚动、层叠优先级和按钮命中/拖动方式。
  assert.doesNotMatch(treatment,/\.pc-widget\s*\{[^}]*(?:width|height|grid-template-columns|position|overflow)\s*:/);
  assert.doesNotMatch(treatment,/\.pc-body\s*\{|(?:touch-action|overflow-y)\s*:/);
  assert.match(treatment,/\.pc-header::after\s*\{[^}]*pointer-events: none;/);
  assert.match(treatment,/\.pc-nav button\[aria-selected="true"\][\s\S]*?var\(--pc-active-shadow\)/);
  assert.match(treatment,/\.pc-dex-identity \.pc-mon-thumb \{ flex: 0 0 44px; width: 44px; height: 44px; \}/);
});

test('图鉴直接展示，养成子导航固定在正文顶部，窄面板单行横向滚动且不遮挡果子暂停操作', () => {
  const nursery=read('nursery.css');
  const markup=require('./helpers.cjs').load().PCG_HUD_UI.markup;
  assert.match(markup, /id="pc-growth-panel"[^>]*>\s*<div class="pc-growth-tabs" role="tablist"/);
  assert.match(markup, /id="pc-collection-panel"[^>]*>\s*<section id="pc-dex-panel"/);
  assert.match(nursery,/\.pc-growth-tabs\{[^{}]*position:sticky;top:0;z-index:4;flex:0 0 auto;[^{}]*background:var\(--pc-bg\)/);
  assert.match(nursery,/--pc-subtab-height:51px;scroll-padding-top:var\(--pc-subtab-height\)/);
  assert.match(hud,/data-panel-narrow="true"[^{}]*#pc-body:has[^{}]*\{ --pc-subtab-height:58px; \}/);
  assert.match(hud,/data-panel-narrow="true"[^{}]*>\.pc-growth-tabs \{[^{}]*display:flex; flex-wrap:nowrap;[^{}]*overflow-x:auto/);
  assert.match(nursery,/grid-auto-rows:42px;gap:6px;padding:4px 0/);
  assert.equal([...berry.matchAll(/position: sticky; top: var\(--pc-subtab-height, 0px\); z-index: 2/g)].length,2);
});

test('全页主要文字提升且保留窄面板布局；交换辅助说明默认折叠',()=>{
 const nursery=read('nursery.css'),ranking=read('ranking.css'),offline=read('offline.css');
 assert.match(hud,/\.pc-nav button\{font-size:14px\}/);
 assert.match(hud,/\.pc-today-task-value strong\{font-size:19px\}/);
 assert.match(hud,/#pc-road-panel \.pc-row-name\{font-size:18px\}/);
 assert.match(hud,/#pc-dex-panel \.pc-dex-lookup\{min-height:32px\}/);
 assert.match(hud,/#pc-offline-panel :is\(\.pc-offline-catchable-list,\.pc-offline-catchable-head button,#pc-offline-message\)\{font-size:14px\}/);
 assert.match(nursery,/\.pc-nursery-task-actions button\{min-height:36px\}/);
 assert.match(nursery,/\[data-panel-tight="true"\][^{}]*article\{grid-template-columns:44px minmax\(0,1fr\) auto\}/);
 assert.match(berry,/\.pc-berry-config :is\(select,input,button\)\{font-size:14px;min-height:32px\}/);
 assert.match(ranking,/\.pc-rank-mon-text>b\{font-size:15px/);
 assert.match(offline,/\.result strong\{font-size:20px\}/);
});

test('两组固定子导航覆盖正文左右留白，顶部与主导航衔接为不透明实底',()=>{
 const nursery=read('nursery.css');
 assert.match(nursery,/--pc-subtab-gutter:14px;padding-top:0;overflow-x:hidden/);
 assert.match(nursery,/@media\(max-width:500px\)[^\n]*--pc-subtab-gutter:12px/);
 assert.match(nursery,/#pc-growth-panel\{min-width:0;padding:0 4px 4px;--pc-subtab-panel-gutter:4px/);
 assert.match(nursery,/:is\(#pc-growth-panel,#pc-collection-panel\)>\.pc-growth-tabs\{margin-inline:calc\(0px - var\(--pc-subtab-gutter,14px\) - var\(--pc-subtab-panel-gutter,0px\)\);padding-inline:calc\(var\(--pc-subtab-gutter,14px\) \+ var\(--pc-subtab-panel-gutter,0px\)\);background:var\(--pc-bg\)\}/);
});

test('离线模式提示靠近切换按钮，只有实际进度和错误才显示状态，风险卡独立保留',()=>{
 const markup=require('./helpers.cjs').load().PCG_HUD_UI.markup;
 assert.match(markup,/class="pc-offline-mode-head">[\s\S]*?class="pc-offline-tabs"[\s\S]*?pc-offline-hint-manual[\s\S]*?pc-offline-hint-auto[\s\S]*?id="pc-offline-message" class="pc-offline-note" role="status"><\/p>/);
 assert.match(markup,/id="pc-offline-auto-view">[\s\S]*?自动抓取风险提示/);
 assert.match(hud,/#pc-hud #pc-offline-message:empty \{ display: none; \}/);
 assert.match(hud,/\.pc-offline-mode-head:has\(#pc-offline-tab-auto\[aria-selected="true"\]\) \.pc-offline-hint-auto \{ display: inline; \}/);
 assert.doesNotMatch(hud,/#pc-hud #pc-offline-message \{ min-height: 64px/);
});

test('五区映射：视图互斥，路闪和离线神兽直达，图鉴归属更多，不隐式执行',()=>{
  const ui=require('./helpers.cjs').load().PCG_HUD_UI,els=new Map();
  const $=id=>{if(!els.has(id))els.set(id,{attrs:{},setAttribute(k,v){this.attrs[k]=v;}});return els.get(id);};
  for(const tab of ['today','road','growth','more','offline','dex']){
    ui.showPage($,tab);
    const active=['today','road','offline','growth','more'].filter(id=>$('pc-tab-'+id).attrs['aria-selected']==='true');
    assert.deepEqual(active,[['dex'].includes(tab)?'more':tab]);
    assert.deepEqual(['today','road','growth','more','offline','dex'].filter(id=>!$('pc-'+id+'-panel').hidden),[tab]);
  }
});
test('兼容诊断仅在展开时读取，未取得证据不展示已兼容；复制不包含原因、账号与原始报文',async()=>{
  const ctx=require('./helpers.cjs').load(),els=new Map();let saved='',reads=0,checks=0,snap=null;
  const make=()=>({dataset:{},kids:[],events:{},textContent:'',addEventListener(k,fn){this.events[k]=fn;},append(...x){this.kids.push(...x);},replaceChildren(){this.kids=[];}});
  const get=id=>{if(!els.has(id))els.set(id,make());return els.get(id);};
  ctx.PCG_NATIVE_NAVIGATION={compatStatus:()=>{reads++;return snap;},compatRecheck:()=>{checks++;}};
  ctx.navigator={clipboard:{writeText:async x=>{saved=x;}}};
  ctx.PCG_HUD_SHELL.bindDiagnostics({createElement:make,getElementById:get});
  assert.equal(reads,0);let box=get('pc-compat-details');box.open=true;box.events.toggle();assert.match(get('pc-compat-build').textContent,/未取得/);
  snap={build:'a123456789',capabilities:[{capability:'candy',state:'paused',reason:'private save path /profiles/user777',scope:'secret account',verifiedAt:0}]};
  await get('pc-compat-refresh').onclick();assert.equal(checks,1);await get('pc-compat-copy').onclick();assert.match(saved,/糖果：已暂停/);assert.doesNotMatch(saved,/secret|private|user777/);
  let wake;
  ctx.setTimeout=fn=>{wake=fn;return 1;};
  ctx.clearTimeout=()=>{wake=null;};
  snap.phase='cache';
  snap.capabilities=[{capability:'ownedRoster',state:'pending'}];
  await get('pc-compat-copy').onclick();
  assert.match(saved,/游戏缓存/);
  assert.match(saved,/自有精灵：待核验/);
  snap.phase='complete';
  snap.capabilities[0].state='verified';snap.capabilities[0].access='read';
  snap.capabilities.push({capability:'naturePurchase',state:'verified',access:'open-shop'},{capability:'candyUse',state:'verified',access:'in-place'},{capability:'nature',state:'paused',access:'in-place'});
  wake();
  const labels=get('pc-compat-list').kids.map(li=>li.kids[0].textContent);
  assert.match(labels[0],/已核实 · 仅可读取/);assert.match(labels[1],/需先打开原生塔商店/);
  assert.match(labels[2],/符合条件时可原地执行/);assert.doesNotMatch(labels[3],/原地执行/);
  snap.capabilities.push({capability:'roadQuiet',state:'verified',access:'in-place'},{capability:'berryRenew',state:'verified',access:'in-place'},{capability:'tradeExecute',state:'verified',access:'in-place'},{capability:'withdraw',state:'verified'},{capability:'timing',state:'verified'},{capability:'trade',state:'verified',access:'read'});
  await get('pc-compat-copy').onclick();
  assert.match(saved,/原地进图：已核实 · 符合条件时可原地执行/);assert.match(saved,/原地续果：已核实 · 符合条件时可原地执行/);assert.match(saved,/交换：已核实 · 仅可读取/);assert.doesNotMatch(saved,/交换执行|撤单|交换时机|tradeExecute|withdraw|timing/);
  assert.equal(wake,null);
});
