const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, root } = require('./helpers.cjs');
const key = '2026-12-24', time = Date.UTC(2026, 11, 24, 12, 10), reset = Date.UTC(2026, 11, 24, 23);
function ctx() {
  const c = load();
  if (!c.PCG_TODAY_UI) vm.runInContext(fs.readFileSync(path.join(root, 'today-ui.js'), 'utf8'), c, { filename: 'today-ui.js' });
  return c;
}
const task = (id, state, value, limit, meaning='completed', extra={}) => ({
  id, state, progress: value === null ? null : { value, limit, meaning }, source: 'live',
  sourceDay: key, observedAt: time, freshness: 'live', ...extra
});
const snapshot = tasks => ({ dayKey:key, resetAt:reset, resetZone:'Europe/Paris', generatedAt:time, tasks });
const plain = value => JSON.parse(JSON.stringify(value));

test('今日初始六项等待读取，无数据不填0，也不假定任务上限或捕获次数', () => {
  const ui = ctx().PCG_TODAY_UI, v = ui.model(null, null);
  assert.equal(v.headline, '— / 6');
  assert.equal(v.pending, 6);
  assert.equal(v.summary, '待同步 6');
  assert.equal(v.day, '巴黎游戏日 · 待同步');
  assert.equal(v.reset, '重置时间待核实');
  assert.deepEqual(plain(v.tasks.map(t => [t.id, t.label, t.value, t.state])), [
    ['candy','糖果工厂','—','loading'], ['bloc','口味方块','—','loading'], ['under','地下通道','—','loading'],
    ['raid','每日异色团体战','—','loading'], ['trade','每日闪光交换','—','loading'], ['gifts','好友礼物','—','loading']
  ]);
  assert.equal(v.road.encounters, '—'); assert.equal(v.road.caught, '—');
});

test('按真实动态上限和成功/已用语义显示，锁定、待同步与未完成分开', () => {
  const c = ctx(), ui = c.PCG_TODAY_UI;
  const data = snapshot([
    task('candy','done',2,2,'used',{details:{running:true}}),
    task('bloc','todo',0,2,'completed'),
    task('under','in-progress',3,8,'used',{details:{running:2,waitingRewards:1,previousRunning:1,previousRewards:0,unknownSlots:0}}),
    task('raid','locked',null,null,'completed'),
    task('trade','await-page',null,null,'completed',{source:'none',sourceDay:null,freshness:'unknown',hint:'请进入游戏交换所'})
  ]);
  const before=JSON.stringify(data), v=ui.model(data,null);
  assert.equal(v.headline,'1 / 6'); assert.equal(v.summary,'待做 2 · 待同步 2 · 未解锁 1');
  assert.equal(v.tasks[0].status,'次数用完'); assert.equal(v.tasks[0].meaning,'已用次数');
  assert.equal(v.tasks[1].value,'剩余 2 次'); assert.equal(v.tasks[1].meaning,'');
  assert.equal(v.tasks[2].value,'待领 1 份');assert.equal(v.tasks[2].cardHint,'可派 5 次 · 探索中 3'); assert.match(v.tasks[2].detail,/本日探索中 2.*跨日探索中 1/);
  assert.equal(v.tasks[3].state,'locked'); assert.equal(v.tasks[3].value,'—');
  assert.equal(v.tasks[4].state,'await-page'); assert.equal(v.tasks[4].hint,'请进入游戏交换所');
  assert.equal(v.tasks[4].value,'—'); assert.match(v.reset,/巴黎/); assert.equal(JSON.stringify(data),before);
});

test('跨日缓存不计入今日，当前日旧证据显示时间但不计完成，未知状态不显示数值', () => {
  const ui=ctx().PCG_TODAY_UI, v=ui.model(snapshot([
    task('candy','done',2,2,'used',{sourceDay:'2026-12-23',freshness:'cached'}),
    task('bloc','done',2,2,'completed',{freshness:'stale'}),
    task('under','todo',0,10,'used',{source:'none',sourceDay:null,freshness:'unknown'}),
    task('raid','unknown',null,null,'completed'),
    task('trade','done',8,8,'completed',{breakdown:[{label:'常见',value:4,limit:4,reserved:0,remaining:0}]})
  ]),null);
  assert.equal(v.tasks[0].state,'stale'); assert.equal(v.tasks[0].value,'—'); assert.match(v.tasks[0].meta,/非今日数据/);
  assert.equal(v.tasks[1].state,'stale'); assert.equal(v.tasks[1].value,'2 / 2'); assert.match(v.tasks[1].meta,/截至/);
  assert.equal(v.tasks[2].state,'unknown'); assert.equal(v.tasks[2].value,'—');
  const knownUsed = ui.model(snapshot([task('under','unknown',4,8,'used')]), null).tasks[2];
  assert.equal(knownUsed.state, 'unknown'); assert.equal(knownUsed.value, '4 / 8');
  assert.equal(v.done,1); assert.equal(v.pending,5); assert.match(v.tasks[4].detail,/常见 4\/4/);
});

test('正常捕获和实遇仅按原生差值独立展示，缺口、当前日基线与数据过日明确', () => {
  const ui=ctx().PCG_TODAY_UI;
  const r={dayKey:key,encounters:6,caught:4,confidence:'partial',coverageStart:time-3600000,coverageEnd:time,
    gaps:[{from:time-3000000,to:time-2000000,reason:'期间未持续观察',excluded:true}],missedTargets:null};
  const v=ui.model(snapshot([]),r).road;
  assert.equal(v.encounters,'6'); assert.equal(v.caught,'4'); assert.equal(v.missed,'—'); assert.equal(v.status,'记录不完整');assert.equal(v.quality,'partial');
  assert.match(v.coverage,/自 .*开始观察.*可能漏记/); assert.equal(v.gapCount,1);
  assert.match(v.gapDetails,/期间未持续观察.*未计入/);
  const translated = ui.model(snapshot([]), {...r, gaps:[{from:time-5000,to:time,reason:'observation-gap',excluded:false}]}).road;
  assert.match(translated.gapDetails, /观察中断/); assert.doesNotMatch(translated.gapDetails, /未计入|observation-gap/);
  const base=ui.model(snapshot([]),{...r,encounters:0,caught:0,confidence:'observed',gaps:[]}).road;
  assert.equal(base.encounters,'0'); assert.match(base.coverage,/并非全天完整数据/);
  assert.equal(ui.model(snapshot([]),{...r,dayKey:'2026-12-23'}).road.encounters,'—');
  assert.equal(ui.model(snapshot([]),{...r,confidence:'unknown'}).road.caught,'—');
  assert.doesNotMatch(ui.markup,/脱球\s*<strong/);assert.match(ui.markup,/遇到闪光/);assert.match(ui.markup,/成功捕获/);
});

test('绑定只建一次静态区域，秒级数据刷新更新独立文本和进度且保留展开、滚动与焦点', () => {
  const ui=ctx().PCG_TODAY_UI, nodes=new Map();
  let writes=0;
  const panel={scrollTop:100,set innerHTML(value){ writes++; this.html=value; },
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector,{dataset:{},hidden:false,textContent:'',open:false,max:1,value:0,removeAttribute(){}});
      return nodes.get(selector);
    }};
  const host={querySelector:selector=>selector==='#pc-today-panel'?panel:null};
  const bind=ui.bind(host), get=name=>panel.querySelector('#pc-today-'+name);
  const detail=get('sources'); detail.open=true; const focus=get('road-gaps'); focus.open=true;
  const data=snapshot([task('candy','todo',1,2,'used',{hint:'<测试>'})]);
  bind.render(data,{dayKey:key,encounters:1,caught:0,coverageStart:time,coverageEnd:time,confidence:'observed'});
  assert.equal(get('candy-value').textContent,'剩余 1 次'); assert.equal(get('total-progress').value,0);
  assert.equal(get('total-progress').max,6); assert.equal(get('total-progress').hidden,false);
  assert.equal(get('candy-hint').textContent,'<测试>'); assert.equal(get('candy-hint').hidden,true); assert.doesNotMatch(panel.html,/<测试>/);
  bind.render(snapshot([task('candy','done',2,2,'used')]),{dayKey:key,encounters:2,caught:1,coverageStart:time,coverageEnd:time,confidence:'observed'});
  assert.equal(get('candy-status').textContent,'已完成'); assert.equal(get('total-progress').value,1);
  assert.equal(get('road-caught').textContent,'1'); assert.equal(panel.scrollTop,100);
  assert.equal(detail.open,true); assert.equal(focus.open,true); assert.equal(writes,1);
  assert.equal(ui.bind(host),bind); assert.equal(writes,1);
  bind.render(null,null); assert.equal(get('total-progress').hidden,true); assert.equal(get('road-met').textContent,'—');
});

test('今日首导航默认选择且五主入口与详情保留；窄窗单行五入口和唯一正文滚动，任务只提供页面跳转', () => {
  const c=ctx(), markup=c.PCG_HUD_UI.markup, today=c.PCG_TODAY_UI.markup;
  const css=fs.readFileSync(path.join(root,'hud.css'),'utf8');
  assert.match(markup, /id="pc-tab-today" role="tab" aria-selected="true".*aria-controls="pc-today-panel" aria-label="今日行动"/);
  assert.match(markup, /<span class="pc-nav-long">今日行动<\/span><span class="pc-nav-short" aria-hidden="true">今日<\/span><\/button>/);
  assert.match(markup, /id="pc-tab-road" role="tab" aria-selected="false"/);
  assert.match(markup, /id="pc-today-panel" role="tabpanel".*<p role="status">/);
  assert.match(markup, /id="pc-road-panel" role="tabpanel" aria-labelledby="pc-tab-road" hidden/);
  assert.match(markup, /id="pc-growth-candy"/);assert.match(markup,/id="pc-growth-berry"/);assert.doesNotMatch(markup,/id="pc-(?:road-tabs|subtab-(?:road|berry))"/);assert.doesNotMatch(markup,/id="pc-road-berry-(?:open|back)"/);assert.doesNotMatch(markup, /id="pc-tab-berry"/); assert.match(markup, /id="pc-tab-offline"/); assert.match(markup, /id="pc-tab-dex"/); assert.match(markup, /id="pc-tab-growth"/); assert.doesNotMatch(markup, /id="pc-subtab-trade"/);assert.doesNotMatch(markup, /id="pc-tab-trade"/);
  assert.equal((today.match(/<button type="button" class="pc-today-card-jump"/g)||[]).length,9);
  assert.equal((today.match(/<button type="button" class="pc-today-quick"/g)||[]).length,3);
  assert.match(today, /<button type="button" class="pc-today-quick pc-today-legend-card" id="pc-today-legend-card"/);
  assert.doesNotMatch(today,/id="pc-today-quick-offline"|查看预测/);
  assert.doesNotMatch(today, /<(?:input|a)\b/);
  assert.match(markup,/id="pc-general-open"[^>]*aria-controls="pc-general-settings"/);
  assert.match(markup,/id="pc-title-continue" type="checkbox" disabled/);
  assert.doesNotMatch(today, /(?:开始|领取|立即交换)<\/button>/);
  assert.match(css, /\.pc-nav \{[^}]*grid-template-columns: repeat\(5,/);
  assert.match(css, /#pc-tab-today span \{[^}]*overflow-wrap: anywhere/);
  assert.match(css, /\.pc-widget:has\(#pc-today-panel:not\(\[hidden\]\)\) \.pc-body \{[^}]*overflow-y: auto;/);
  assert.match(css, /\.pc-nav-long \{ display: none; \}/);
  assert.match(css, /\.pc-nav-short \{ display: inline; \}/);
  const scoped=css.slice(css.indexOf('/* 今日：'));
  assert.doesNotMatch(scoped, /\.pc-today-(?:tasks|task|road|more)[^\{]*\{[^}]*overflow-y: auto/);
});


test('紧凑简报仅展示必要状态、分类和待领取；可信游戏时钟产生短倒计时，设备时间不冒充游戏时钟', () => {
  const ui=ctx().PCG_TODAY_UI, data={...snapshot([
    task('candy','done',2,2,'used',{hint:'工厂已结束'}),
    task('bloc','todo',1,2,'completed',{hint:'方块尚未完成'}),
    task('under','in-progress',6,10,'used',{details:{running:2,waitingRewards:1,previousRewards:1,unknownSlots:0}}),
    task('raid','todo',0,1,'completed',{details:{regions:[{region:'kanto',regionLabel:'关都',boss:25,done:false,active:false}]}}),
    task('trade','todo',4,8,'completed',{breakdown:[{label:'常见',value:2,limit:5,reserved:1},{label:'少见',value:1,limit:2},{label:'稀有',value:1,limit:1}]})
  ]),gameTime:reset-3*3600000-12*60000};
  const v=ui.model(data,{dayKey:'2026-12-25',encounters:6,caught:4,confidence:'partial',coverageStart:data.gameTime-3600000,coverageEnd:data.gameTime,gaps:[{reason:'中间未观测'}]});
  assert.equal(v.resetShort,'重置 3时12分'); assert.equal(v.compactSummary,'待做 4 · 待同步 1');
  assert.equal(v.tasks[0].compactHint,''); assert.equal(v.tasks[1].compactHint,'');
  assert.match(v.tasks[2].compactHint,/探索中 2 · 待领 1 · 跨日待领 1/);
  assert.equal(v.tasks[3].status,'待捕获'); assert.match(v.tasks[3].compactHint,/关都.*皮卡丘/);
  assert.equal(v.tasks[4].compactHint,'常见 2/5 · 少见 1/2 · 稀有 1/1'); assert.match(v.tasks[4].detail,/占用 1/);
  assert.match(v.road.compactCoverage,/有部分时间未记录/); assert.doesNotMatch(v.road.compactCoverage,/不能|观察范围/);
  assert.equal(ui.model({...data,gameTime:null},null).resetShort,'重置待同步');
  assert.equal(ui.model({...data,gameTime:null},{dayKey:'2026-12-23',coverageEnd:time,confidence:'observed'}).resetShort,'重置待同步');
  assert.equal(ui.model(null,null).resetShort,'重置待核实');
});

test('当前游戏账号方形像素头像，数据来源默认折叠，通用设置移至全局顶部，桌面按内容高度显示', () => {
  const ui=ctx().PCG_TODAY_UI, html=ui.markup, css=fs.readFileSync(path.join(root,'hud.css'),'utf8');
  const details=html.indexOf('<details id="pc-today-sources"');
  assert.ok(details>html.indexOf('id="pc-today-road-caught"'));
  for(const id of ['fold-sync','fold-done','fold-locked','sources','harvest-details','road-log','alert-first','history'])assert.ok(html.includes('id="pc-today-'+id+'"'));
  assert.doesNotMatch(html,/<details[^>]*\bopen\b/);
  assert.match(html, /id="pc-today-leader" class="pc-today-leader" role="img" aria-label="当前游戏账号头像"/);
  assert.match(html, /<canvas id="pc-today-avatar-canvas" width="80" height="80" hidden/);
  assert.doesNotMatch(html.slice(html.indexOf('id="pc-today-leader"'),html.indexOf('class="pc-today-brief"')), /<img[^>]*src=/);
  assert.match(html, /id="pc-today-title">今日行动/);
  assert.match(css, /\.pc-today-leader \{ width: 80px; height: 80px; \}/);
  assert.match(css, /\.pc-today-leader \{ width: 48px; height: 48px; \}/);
  assert.match(css, /\.pc-today-leader \{[^}]*width: 56px; height: 56px;/);
  assert.match(css, /#pc-today-avatar-canvas \{[^}]*image-rendering: pixelated/);
  assert.doesNotMatch(html, /(?:src|href)="https?:/);
  assert.doesNotMatch(html.slice(0,details), /数据来源与统计口径|巴黎游戏日/);
  assert.match(html.slice(html.indexOf('id="pc-today-road-log"'),details), /脱球、转糖/);
  assert.match(css, /\.pc-widget:has\(#pc-today-panel:not\(\[hidden\]\)\) \{ height: auto; \}/);
});

test('当前账号像素头像只绘制确切的已加载原生图；切号/切形象/失联清旧，不新增网络、重绘或持久化', () => {
  const old = 'icons/today-action.webp';
  const manifest = require('../manifest.json');
  assert.equal(fs.existsSync(path.join(root, old)), false);
  assert.equal(manifest.web_accessible_resources.some(r => r.resources.includes(old)), false);
  assert.equal(require('../scripts/package.cjs').files().includes(old), false);
  assert.equal(require('../scripts/prepare-upload.cjs').names.includes(old), false);
  const c = ctx(), nodes = new Map(), draws = [], clears = [], queries = [], network = [];
  c.URL = URL;
  c.location = { origin: 'https://pokecatch-online.app', href: 'https://pokecatch-online.app/' };
  c.fetch = arg => { network.push(arg); throw Error('不能请求网络'); };
  c.Image = function () { network.push('new image'); throw Error('不能新建图片'); };
  c.localStorage = { setItem() { throw Error('不能持久化头像'); } };
  const source = (uri, extra={}) => ({ currentSrc: uri, complete: true, naturalWidth: 32, naturalHeight: 48, ...extra });
  let img = source('https://pokecatch-online.app/assets/trainers/still/red.png');
  c.document = { querySelector(sel) { queries.push(sel); return img; } };
  const context = { clearRect(...args) { clears.push(args); }, drawImage(...args) { draws.push(args); } };
  const canvas = { hidden: true, getContext: () => context }, empty = { hidden: false };
  const panel = { innerHTML: '', querySelector(sel) {
    if (sel === '#pc-today-avatar-canvas') return canvas;
    if (sel === '#pc-today-avatar-placeholder') return empty;
    if (!nodes.has(sel)) nodes.set(sel, { dataset: {}, removeAttribute() {} });
    return nodes.get(sel);
  } };
  const host = { querySelector: () => panel }, view = c.PCG_TODAY_UI.bind(host);
  const active = { scope: '1:1|all', sprite: 'red' };
  view.avatar(active);
  assert.equal(canvas.hidden, false); assert.equal(empty.hidden, true);
  assert.equal(context.imageSmoothingEnabled, false);
  assert.equal(draws.length, 1); assert.equal(draws[0][0], img);
  assert.deepEqual(draws[0].slice(1), [13, 0, 53, 80]);
  view.avatar(active); view.render(null, null);
  assert.equal(draws.length, 1, '原图无变化不重绘');
  img=null;view.avatar(active);assert.equal(canvas.hidden,false,'同账号原生头像暂时重绘不闪回标识');
  img=source('https://pokecatch-online.app/assets/trainers/still/red.png',{complete:false});view.avatar(active);assert.equal(canvas.hidden,false);
  img=source('https://pokecatch-online.app/assets/trainers/still/red.png');view.avatar(active);assert.equal(draws.length,1,'原生节点更换但素材不变无需重绘');
  view.avatar({ ...active, scope: '2:2|all' });
  assert.equal(draws.length, 2, '同款但新账号也需清旧并核验后重绘');
  view.avatar({ ...active, sprite: 'rocketgrunt-hgss' });
  assert.equal(canvas.hidden, true); assert.equal(empty.hidden, false);
  img = source('/assets/trainers/still/rocketgrunt-hgss.png?v=1019');
  const custom = { scope: '2:2|all', sprite: 'rocketgrunt-hgss' };
  view.avatar(custom); assert.equal(draws.length, 3); assert.equal(canvas.hidden, false);
  for (const uri of ['https://evil.example/assets/trainers/still/rocketgrunt-hgss.png',
    'https://pokecatch-online.app:8080/assets/trainers/still/rocketgrunt-hgss.png',
    'https://user:pw@pokecatch-online.app/assets/trainers/still/rocketgrunt-hgss.png',
    '/assets/trainers/still/rocketgrunt-hgss.png?v=abc', '/assets/trainers/still/rocketgrunt-hgss.png#x',
    '/assets/trainers/still/red.png', 'data:image/png;base64,AAAA', '/avatar/rocketgrunt-hgss.png']) {
    img = source(uri); view.avatar(custom);
    assert.equal(canvas.hidden, true, uri); assert.equal(empty.hidden, false, uri);
  }
  img = source('/assets/trainers/still/rocketgrunt-hgss.png', { complete: false });
  view.avatar(custom); assert.equal(canvas.hidden, true);
  img = source('/assets/trainers/still/rocketgrunt-hgss.png');
  view.avatar(custom); assert.equal(draws.length, 4);
  view.avatar(null); assert.equal(canvas.hidden, true); assert.equal(empty.hidden, false);
  view.avatar({ ...custom, sprite: '../other' }); assert.equal(canvas.hidden, true);
  view.avatar({ ...custom, sprite: null }); assert.equal(canvas.hidden, true);
  assert.ok(clears.length >= 4);
  assert.ok(queries.every(sel => sel === '#trainer-btn .side-av .tr-win img'));
  assert.deepEqual(network, []);
});

test('北京时间覆盖标签和缺口时间独立于巴黎任务日期，午夜后旧北京日不显示', () => {
  const ui=ctx().PCG_TODAY_UI;
  const gameTime=Date.parse('2026-12-24T18:52:00Z');
  const data={...snapshot([task('candy','done',2,2,'used')]),gameTime};
  const r={dayKey:'2026-12-25',encounters:2,caught:2,confidence:'partial',
    coverageStart:Date.parse('2026-12-24T16:00:00Z'),coverageEnd:gameTime,
    gaps:[{from:Date.parse('2026-12-24T17:00:00Z'),to:Date.parse('2026-12-24T17:10:00Z'),reason:'observation-gap'}]};
  const v=ui.model(data,r);
  assert.equal(v.day,'巴黎游戏日 · 2026-12-24');
  assert.equal(v.tasks[0].value,'2 / 2');
  assert.equal(v.road.encounters,'2');
  assert.match(v.road.coverage,/自 00:00 开始观察.*截至 02:52（北京时间）/);assert.doesNotMatch(v.road.compactCoverage,/00:00|02:52/);
  assert.match(v.road.gapDetails,/01:00–01:10/);
  assert.match(v.reset,/巴黎/);
  assert.equal(ui.model(data,{...r,dayKey:'2026-12-24'}).road.encounters,'—');
});

test('已确认交换余量、同一账号真实进度微动效与完成高亮只播放一次，跳转未完成页',()=>{
 const ui=ctx().PCG_TODAY_UI,nodes=new Map(),calls=[];
 const panel={set innerHTML(v){this.html=v;},querySelector(selector){if(!nodes.has(selector))nodes.set(selector,{dataset:{},style:{},hidden:false,removeAttribute(){}});return nodes.get(selector);}};
 const host={querySelector:()=>panel}, view=ui.bind(host,{navigate:id=>{calls.push(id);return true;},canNavigate:()=>true}),get=name=>panel.querySelector('#pc-today-'+name);
 const make=(v,state='todo',freshness='live')=>snapshot([task('trade',state,v,8,'completed',{freshness,breakdown:[{remaining:3},{remaining:0},{remaining:0}]}),task('candy',v>=8?'done':'todo',Math.min(v,2),2,'used')]);
 view.render(make(1),null,null,'scope-a');
 assert.equal(get('total-meter').dataset.motion,'none');assert.equal(get('total-fill').style.width,'0%');assert.match(get('trade-meta').textContent,/可交换余量 3 次/);
 get('trade-jump').onclick();assert.deepEqual(calls,['trade']);get('quick-berry').onclick();assert.deepEqual(calls,['trade','quick-berry']);
 view.render(make(2),null,null,'scope-a');assert.equal(get('total-meter').dataset.motion,'none');assert.equal(get('trade-value').textContent,'余 3 次额度');
 view.render(make(2),null,null,'scope-a');assert.equal(get('total-meter').dataset.motion,'none');
 view.render(make(8,'done'),null,null,'scope-a');assert.equal(get('trade').dataset.completePulse,'true');assert.equal(get('trade-jump').hidden,true);
 get('trade-jump').onclick();assert.equal(calls.length,2,'已完成不可由陈旧按钮跳转');
 view.render(make(8,'done'),null,null,'scope-a');assert.equal(get('trade').dataset.completePulse,'true');
 view.render(make(8,'done'),null,null,'scope-b');assert.equal(get('trade').dataset.completePulse,'false');assert.equal(get('total-meter').dataset.motion,'none');
 view.render(make(3,'todo','stale'), null,null,'scope-b');assert.doesNotMatch(get('trade-meta').textContent,/可交换余量/);assert.equal(get('total-meter').dataset.motion,'none');
 view.render(null,null,null,'scope-b');assert.equal(get('total-meter').hidden,true);assert.equal(get('total-fill').style.width,'0%');
 const css=fs.readFileSync(path.join(root,'hud.css'),'utf8');assert.match(css,/transition: width 320ms/);assert.match(css,/pc-today-complete 480ms ease-out 1/);
 assert.match(css,/@media \(prefers-reduced-motion: reduce\) \{[^}]*pc-today-meter[^}]*transition: none/);
});
test('快捷入口真实值只用受检字段，未核实不假定数值',()=>{
 const ui=ctx().PCG_TODAY_UI, v=ui.model(snapshot([]),null,{road:{remaining:149,name:'卡比兽',id:143},berry:{active:2,enabled:3},nursery:{residents:3,capacity:4,readyEggs:1},legends:{normal:4,chroma:2,normalUnknown:false,chromaUnknown:false}});
 assert.equal(v.quick.road,'149 场 · 卡比兽');assert.equal(v.quick.routeIcon,143);assert.equal(v.quick.berry,'生效 2 · 自动 3');
 assert.equal(v.quick.nursery,'待收蛋 1 · 3 / 4 培养中');assert.equal(v.quick.legend.normal,'4');assert.equal(v.quick.legend.chroma,'2');assert.equal(v.quick.legend.status,'');
 const empty=ui.model(null,null,{road:{remaining:-1,id:-1},berry:{enabled:8},nursery:{residents:5,capacity:4}});
 assert.equal(empty.quick.road,'查看候选');assert.equal(empty.quick.routeIcon,null);assert.equal(empty.quick.berry,'查看库存');assert.equal(empty.quick.nursery,'查看进度');
});

test('原生任务只在玩家点击且前台守卫通过时打开精确菜单和子页，从不点击开始任务按钮',()=>{
 const c=ctx(),now=Date.now(),day=c.PCG_TODAY_TASKS.dayKey(now),nodes=new Map(),calls=[];
 let screen='',page='',guard=false,modal=false;
 const element=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},style:{},hidden:false,removeAttribute(){}});return nodes.get(id);};
 const panel={set innerHTML(v){this.html=v;},querySelector:selector=>element(selector.slice(1))},host={querySelector:()=>panel};
 const menu=id=>({click(){screen=id;page='';calls.push('menu:'+id);},getClientRects:()=>[{}]});
 const child=id=>({click(){page=id;calls.push('page:'+id);}});
 c.document={getElementById:id=>element(id),hidden:false,hasFocus:()=>true,querySelector(sel){
   if(sel==='#tabs button[data-screen="friends"]')return menu('friends');
   if(sel==='#tabs button[data-screen="raid"]')return menu('raid');
   if(sel==='#tabs button[data-screen="underground"]')return menu('underground');
   if(sel==='#screen-'+screen+'.active')return {};
   if(screen==='raid'&&sel==='#screen-raid.active button[data-raid-page="candy"]')return child('candy');
   if(screen==='raid'&&page&&sel==='#screen-raid.active .rh-back[data-raid-page="home"]')return child('home');
   return null;
 }};
 c.PCG_MAP_ACTIONS.hasModal=()=>modal;
 c.PCG_NATIVE_NAVIGATION.dailyStatus=()=>({scope:'mine',lost:false,clockSure:true,observedAt:now,gameTime:now,stats:{shinyMet:1,shinyGot:1},
   unlocked:{candy:true,bloc:true,under:true,raid:true},limits:{candy:2,bloc:2,underBase:8,underGains:[]},
   candy:{played:day,runs:1,run:null},bloc:null,under:null,trade:{on:false},dayfile:{v:1,day,candy:{day,type:'normal'},bloc:{day,boss:25,taste:'sweet'}}});
 c.PCG_NATIVE_NAVIGATION.legendSummary=()=>({scope:'mine',observedAt:now,normal:0,chroma:0,normalUnknown:false,chromaUnknown:false,events:[{kind:'arceus',boss:493,phase:'shield',until:now+60000}]});
 c.PCG_TODAY_ROAD.observe=()=>Promise.resolve(null);
 const runtime=c.PCG_TODAY_RUNTIME.bind(host,()=>true,{beforeNative:()=>guard,afterNative:id=>calls.push('closed:'+id)});
 runtime.pulse();assert.deepEqual(calls,[]);const jump=element('pc-today-candy-jump');assert.equal(jump.hidden,false);
 jump.onclick();assert.deepEqual(calls,[]);assert.equal(element('pc-today-nav-note').hidden,false);
 guard=true;modal=true;jump.onclick();assert.deepEqual(calls,[]);
 modal=false;jump.onclick();assert.deepEqual(calls,['menu:raid','page:candy','closed:candy']);assert.equal(page,'candy');
 assert.equal(element('pc-today-nav-note').hidden,true);
 assert.equal(element('pc-today-event-arceus-jump').hidden,false);element('pc-today-event-arceus-jump').onclick();assert.deepEqual(calls.slice(-2),['page:home','closed:eventhub']);
 element('pc-today-under-jump').onclick();assert.deepEqual(calls.slice(-2),['menu:underground','closed:under']);
 element('pc-today-gifts-jump').onclick();assert.deepEqual(calls.slice(-2),['menu:friends','closed:gifts']);
});

test('神兽卡按已核实开放入口展示普通/异色数字，部分未知用下界或破折号，零只仅完全核实才显示',()=>{
 const ui=ctx().PCG_TODAY_UI,legend=l=>ui.model(null,null,{legends:l}).quick.legend;
 assert.deepEqual(plain(legend(null)),{normal:'—',chroma:'—',status:'普通、异色待同步',quality:'partial'});
 assert.deepEqual(plain(legend({normal:3,chroma:0,normalUnknown:true,chromaUnknown:false})),{normal:'≥3',chroma:'0',status:'普通待同步',quality:'partial'});
 assert.deepEqual(plain(legend({normal:0,chroma:2,normalUnknown:true,chromaUnknown:true})),{normal:'—',chroma:'≥2',status:'普通、异色待同步',quality:'partial'});
 assert.deepEqual(plain(legend({normal:0,chroma:0,normalUnknown:false,chromaUnknown:false})),{normal:'0',chroma:'0',status:'',quality:'confirmed'});
 const card=ui.markup.match(/<button type="button" class="pc-today-quick pc-today-legend-card"[\s\S]*?<\/button>/)[0];
 assert.match(card,/aria-label="查看神兽抓捕"/);assert.doesNotMatch(card,/<a\b|onclick|tabindex|当前原生开放资格/);
});

test('阿尔宙斯护盾次数用尽仅显示等待全服破盾，捕获另为一阶段',()=>{
 const ui=ctx().PCG_TODAY_UI,data={...snapshot([]),gameTime:time};
 const event=(phase,remaining)=>ui.model(data,null,{legends:{events:[{kind:'arceus',boss:493,phase,remaining,until:time+60000}]}}).events[0];
 assert.equal(event('shield',3).status,'挑战护盾 · 剩 3 次');
 assert.match(event('shield',3).detail,/护盾阶段/);
 assert.equal(event('spent',0).status,'等待全服破盾');
 assert.match(event('spent',0).detail,/今日护盾次数已用完/);
 assert.equal(event('capture').status,'可捕获阿尔宙斯');
 assert.match(event('capture').detail,/捕获阶段.*结束/);
 assert.equal(event('caught').status,'本期已捕获');
});

test('限时活动按当前阶段动态计入今日完成、待办、未知和总数，过期或无可信游戏日不计',()=>{
  const ui=ctx().PCG_TODAY_UI,data={...snapshot([
    task('candy','done',2,2,'used'),task('bloc','done',2,2),task('under','todo',1,8,'used'),
    task('raid','todo',0,1),task('trade','todo',0,8),task('gifts','todo',null,null,'completed',{details:{incoming:2,sendable:3}})
  ]),gameTime:time};
  const arceus=(phase,remaining,extra={})=>({kind:'arceus',phase,remaining,boss:493,until:time+60000,...extra});
  const mega=(phase,extra={})=>({kind:'mega',phase,boss:73821,until:time+60000,...extra});
  const view=(...events)=>ui.model(data,null,{legends:{events}});
  const check=(v,done,todo,pending,locked,total)=>{
    assert.deepEqual([v.done,v.todo,v.pending,v.locked,v.total,v.confirmed],[done,todo,pending,locked,total,total-pending]);
    assert.equal(v.headline,done+' / '+total);
  };
  check(view(),2,4,0,0,6);
  check(view(arceus('shield',2)),2,5,0,0,7);
  check(view(arceus('spent',0)),3,4,0,0,7);
  assert.equal(view(arceus('spent',0)).compactSummary,'待做 4');
  check(view(arceus('capture')),2,5,0,0,7);
  check(view(arceus('caught')),3,4,0,0,7);
  for(const phase of ['shield-sync','held','sign-in'])check(view(arceus(phase,0)),2,4,1,0,7);
  check(view(arceus('shield',null)),2,4,1,0,7);
  check(view(arceus('spent',null)),2,4,1,0,7);
  assert.doesNotMatch(view(arceus('spent',null)).events[0].detail,/今日护盾次数已用完/);
  for(const phase of ['challenge','chroma','elite'])check(view(mega(phase,{step:3})),2,5,0,0,7);
  check(view(mega('done')),3,4,0,0,7);
  check(view(mega('base')),2,4,0,1,7);
  check(view(mega('sync',{boss:null})),2,4,1,0,7);
  check(view(mega('done',{boss:null})),2,4,1,0,7);
  check(view(mega('elite',{step:9})),2,4,1,0,7);
  check(view(arceus('spent',0),mega('done')),4,4,0,0,8);
  check(view(arceus('spent',0),mega('chroma')),3,5,0,0,8);
  check(view(arceus('spent',0),mega('sync')),3,4,1,0,8);
  check(view(arceus('spent',0,{until:time})),2,4,0,0,6);
  check(view(arceus('done',0)),2,4,0,0,6); // 并非该首领有效阶段
  check(view(arceus('spent',0),arceus('spent',0)),3,4,0,0,7);
  assert.equal(ui.model({...data,gameTime:null},null,{legends:{events:[arceus('spent',0)]}}).total,6);
  assert.equal(ui.model({...data,dayKey:'2026-12-23'},null,{legends:{events:[arceus('spent',0)]}}).total,6);
});

test('限时和日常共用 36px 图标槽、定宽状态列和单个原生整卡入口；隐藏活动不能由旧焦点打开', () => {
  const ui=ctx().PCG_TODAY_UI, html=ui.markup, css=fs.readFileSync(path.join(root,'hud.css'),'utf8');
  const cards=[...html.matchAll(/<li class="pc-today-task pc-today-card"[^>]*>([\s\S]*?)<\/li>/g)];
  assert.equal(cards.length,9);
  for(const [,inside] of cards){
    assert.match(inside,/class="pc-today-task-icon"/);assert.match(inside,/class="pc-today-state"/);
    assert.equal((inside.match(/<button\b/g)||[]).length,1);
    assert.match(inside,/type="button" class="pc-today-card-jump"[^>]*aria-label="打开[^"]+页面"[^>]*hidden><span aria-hidden="true">›<\/span>/);
  }
  assert.match(css,/\.pc-today-card > \.pc-today-task-icon\s*\{[^}]*width: 36px; height: 36px/);
  assert.match(css,/button\.pc-today-card-jump\s*\{[^}]*position: absolute; inset: 0; width: 100%; height: 100%/);
  assert.match(css,/@container today-panel \(max-width: 375px\)/);
  const nodes=new Map(),calls=[];
  const panel={set innerHTML(v){},querySelector(k){if(!nodes.has(k))nodes.set(k,{dataset:{},removeAttribute(){}});return nodes.get(k);}};
  const view=ui.bind({querySelector:()=>panel},{navigate:id=>{calls.push(id);return true;},canNavigate:()=>true});
  const get=name=>panel.querySelector('#pc-today-'+name);
  const events=[{kind:'arceus',phase:'spent',boss:493,remaining:0,until:time+5000},{kind:'mega',phase:'challenge',boss:25,until:time+60000}];
  const show=(now)=>view.render({...snapshot([]),gameTime:now},null,{legends:{events}});
  show(time);assert.equal(get('event-arceus-badge').textContent,'已完成');assert.equal(get('event-arceus-status').textContent,'等待全服破盾');
  const expired=get('event-arceus-jump');expired.onclick();show(time+5001);assert.equal(expired.hidden,true);expired.onclick();
  get('event-mega-jump').onclick();assert.deepEqual(calls,['eventhub','eventhub']);
});

test('待处理固定顺序：活动、日常；完成、待同步和锁定独立，首页只有一条总进度条',()=>{
  const ui=ctx().PCG_TODAY_UI,data={...snapshot([
    task('candy','in-progress',0,2,'used',{priority:'wait'}),task('bloc','todo',0,2),
    task('under','in-progress',10,10,'used',{priority:'claim',nextStep:'待领 2',details:{previousRewards:2}}),
    task('raid','locked',null,null),task('trade','done',8,8)]),gameTime:time};
  const model=ui.model(data,null,{legends:{events:[{kind:'arceus',phase:'capture',boss:493,until:time+60000}]}});
  assert.deepEqual(plain(model.groups),{active:['event-arceus','candy','bloc','under'],done:['trade'],locked:['raid'],sync:['gifts']});
  assert.equal(model.tasks[2].nextStep,'待领 2');
  assert.equal((ui.markup.match(/<progress /g)||[]).length,1);
  assert.ok(ui.markup.indexOf('运行状态')<ui.markup.indexOf('今日闪光收获'));
});
test('提醒按可信优先级/期限稳定去重，仅允许已知跳转，列表渲染不会执行动作',()=>{
  const ui=ctx().PCG_TODAY_UI;
  const a=(id,target,priority,deadline)=>({id,text:id,target,priority,deadline});
  const v=ui.model(null,null,{alerts:[a('soon','eventhub',3,time),a('invalid','claim-now',0),a('under','under',4),a('urgent','quick-road',1),a('under','under',4),a('earlier','eventhub',3,time-100)]});
  assert.deepEqual(plain(v.alerts.map(a=>a.id)),['urgent','earlier','soon','under']);
});
test('收获使用独立北京日期、缺失/部分记录、未知图鉴分别表示，不从路闪计数反推',()=>{
  const ui=ctx().PCG_TODAY_UI,data={...snapshot([]),gameTime:Date.parse('2026-12-24T19:00:00Z')},d='2026-12-25';
  const rows=[{speciesId:25,at:data.gameTime-2000,source:'trade',newDex:null},{speciesId:133,at:data.gameTime-1000,source:'nursery',newDex:true}];
  const overview={harvest:{day:d,recorded:true,partial:true,total:2,dexNew:0,dexKnown:false,bySource:{trade:1,nursery:1},entries:rows,history:[{day:d,total:2,dexKnown:false,partial:true}]}};
  const h=ui.model(data,null,overview).harvest;
  assert.deepEqual([h.total,h.dex,h.partial,h.entries[0].speciesId,h.entries[1].newDex],[2,null,true,133,null]);
  assert.equal(h.sources,'孵化 1 · 交换 1');assert.equal(ui.model(data,null,{harvest:{...overview.harvest,entries:[...rows,{...rows[0],at:time-86400000}]}}).harvest.entries.length,2);assert.equal(h.history.length,1);
  assert.equal(ui.model(data,null,{harvest:{...overview.harvest,day:key}}).harvest.total,null);
  assert.equal(ui.model(data,null,{harvest:{...overview.harvest,recorded:false,total:0}}).harvest.total,null);
});

test('运行卡优先展示经核实的测速区间、垫刀状态及续吃阻塞',()=>{
  const ui=ctx().PCG_TODAY_UI,v=ui.model(null,null,{road:{id:25,name:'皮卡丘',auto:true,remaining:44,eta:[64000,145000]},offline:{active:true,index:1,total:3,name:'超梦'},berry:{rows:[{shortage:true,name:'靛莓果',amount:2}]}});
  assert.match(v.quick.road,/44 场.*皮卡丘.*2–3 分钟/);assert.equal(v.quick.offlineLine,'垫刀中 · 超梦');assert.equal(v.quick.berry,'靛莓果库存 2 · 无法续吃');
  assert.doesNotMatch(ui.model(null,null,{road:{remaining:4,eta:[90000,45000]}}).quick.road,/分钟/);
});

test('折叠芯片各有独立按钮和关联区域，跨组更新保留展开，同日换号清除状态',()=>{
 const ui=ctx().PCG_TODAY_UI, nodes=new Map();
 const panel={set innerHTML(v){this.html=v;},querySelector(sel){if(!nodes.has(sel))nodes.set(sel,{dataset:{},hidden:false,attrs:{},setAttribute(k,v){this.attrs[k]=v;},getAttribute(k){return this.attrs[k];}});return nodes.get(sel);}};
 const view=ui.bind({querySelector:()=>panel}),get=k=>panel.querySelector('#pc-today-'+k);
 const data=snapshot([task('candy','done',2,2,'used'),task('raid','locked',null,null)]);
 view.render(data,null,null,'a');
 for(const k of ['done','locked','sync']){
   assert.ok(ui.markup.includes('id="pc-today-summary-'+k+'" aria-expanded="false" aria-controls="pc-today-fold-'+k+'"'));
   assert.equal(get('summary-'+k).hidden,false);assert.equal(get('fold-'+k).hidden,true);
 }
 get('summary-done').onclick();get('summary-locked').onclick();view.render(data,null,null,'a');
 assert.equal(get('fold-done').hidden,false);assert.equal(get('fold-locked').hidden,false);
 get('summary-done').onclick();assert.equal(get('summary-done').attrs['aria-expanded'],'false');
 assert.equal(get('summary-locked').attrs['aria-expanded'],'true');
 view.render(data,null,null,'b');assert.equal(get('fold-locked').hidden,true);
});

test('只突出当日有入库证据且能确定最近物种的收获；排行、图鉴增量和并列不同种都不能冒充',()=>{
 const ui=ctx().PCG_TODAY_UI,data={...snapshot([]),gameTime:time},d=ctx().PCG_TODAY_ROAD_LEDGER.dateKey(time);
 const e={speciesId:133,source:'unknown',at:time},record={day:d,recorded:true,total:1,dexKnown:true,dexNew:1,recent:[e]};
 const view=(entries,extra={})=>ui.model(data,null,{harvest:{...record,entries,...extra}}).harvest;
 assert.equal(view([e]).latest.speciesId,133);assert.equal(view([]).latest,null);assert.equal(view([]).recent.length,0);
 assert.equal(view([e],{day:'2026-12-23'}).latest,null);assert.equal(view([e],{total:0}).latest,null);
 assert.equal(view([{...e,at:time-86400000}]).latest,null);assert.equal(view([{...e,at:time-86400000}]).recent.length,0);assert.equal(view([e,{...e,speciesId:25}]).latest,null);
 assert.equal(view([e,{...e,speciesId:25,at:time-1}]).latest.speciesId,133);
});

test('暂停果效显示具体对象；培养守住靛莓库存，已有异常原因优先',()=>{
 const ui=ctx().PCG_TODAY_UI,view=overview=>ui.model(null,null,overview).quick;
 assert.match(view({berry:{rows:[{name:'星桃果',blocked:true}]}}).berry,/星桃果使用结果待核实，已暂停/);
 const nursery={berryShortage:{name:'靛莓果',amount:1,reserve:1}};
 assert.match(view({nursery}).nursery,/靛莓果已到保留量/);
 assert.match(view({nursery:{...nursery,reason:'等待确认收蛋结果'}}).nursery,/等待确认收蛋结果/);
});

test('每日交换显示额度和挂单占用，忽略旧托管状态',()=>{
 const ui=ctx().PCG_TODAY_UI,view=freshness=>ui.model(snapshot([task('trade','todo',1,8,'completed',{freshness,
   breakdown:[{remaining:3},{remaining:1},{remaining:0}],details:{occupied:2}})]),null,{trade:{needsReview:true,reason:'上次挂单尚未核实'}}).tasks[4];
 assert.equal(view('live').value,'余 4 次额度');assert.match(view('live').cardHint,/^挂单占用 2$/);
 assert.doesNotMatch(view('cached').cardHint,/托管|上次挂单/);
});

test('收获详情三视图按需渲染，保持筛选与单一首页入口，换号/北京零点清理旧分栏与筛选',()=>{
 const c=ctx();
 const ui=c.PCG_TODAY_UI,nodes=new Map(),make=()=>({dataset:{},hidden:false,open:false,value:'',textContent:'',children:[],
   setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},removeAttribute(){},appendChild(e){this.children.push(e);},replaceChildren(f){this.children=f.children;}});
 const tabs=['today','history','road-log'].map(report=>({...make(),dataset:{report}}));
 const doc={createElement:make,createDocumentFragment:make};
 const panel={ownerDocument:doc,innerHTML:'',querySelector(k){
   if(!nodes.has(k))nodes.set(k,make());return nodes.get(k);
 }};
 const get=k=>panel.querySelector('#pc-today-'+k);get('harvest-details').querySelectorAll=()=>tabs;
 const view=ui.bind({querySelector:()=>panel}),harvest={day:key,recorded:true,total:2,dexKnown:true,dexNew:1,
   bySource:{trade:1,tower:1},entries:[{speciesId:73831,at:time-20,source:'trade',newDex:true},{speciesId:70062,at:time-40,source:'tower',newDex:false}],
   history:[{day:key,total:2,dexKnown:true,dexNew:1}]};
 const overview={harvest,alerts:[{id:'near',target:'quick-road',text:'即将进图',priority:1},{id:'later',target:'under',text:'待领',priority:4}]};
 view.render(snapshot([]),null,overview,'a');assert.equal(get('harvest-entries').children.length,0);
 assert.equal(get('alert-text').textContent,'即将进图　›');assert.equal(get('gain-0').dataset.latest,'true');
 const review={id:'offline:review',target:'quick-offline',text:'离线结算待核对',priority:2};
 view.render(snapshot([]),null,{...overview,alerts:[...overview.alerts,review]},'a');
 assert.equal(get('alert-text').textContent,'离线结算待核对　›');assert.ok(ui.markup.indexOf('id="pc-today-alerts"')<ui.markup.indexOf('id="pc-today-title"'));
 const evolution=ui.markup.indexOf('id="pc-today-evolution"');
 assert.ok(ui.markup.indexOf('id="pc-today-check-title"')<ui.markup.indexOf('id="pc-today-legend-card"'));
 assert.ok(ui.markup.indexOf('id="pc-today-check-title"')<evolution&&evolution<ui.markup.indexOf('id="pc-today-idle"'));
 assert.equal(get('harvest-recent').hidden,false);
 view.render(snapshot([]),null,{...overview,harvest:{...harvest,partial:true}},'a');assert.equal(get('harvest-total').textContent,'已记录 2 只');assert.equal(get('harvest-dex').textContent,'新增异色图鉴 +1');assert.match(get('harvest-coverage').textContent,/记录不完整.*可能低于实际收获/);assert.ok(ui.markup.slice(ui.markup.indexOf('id="pc-today-sources"')).includes('id="pc-today-harvest-coverage"'));
 view.render(snapshot([]),null,overview,'a');get('harvest-details').open=true;get('harvest-details').ontoggle();assert.equal(get('harvest-entries').children.length,2);
 assert.match(get('harvest-entries').children[0].textContent,/原始固拉多/);assert.match(get('harvest-entries').children[1].textContent,/超级喷火龙Y.*对战塔异色蛋/);
 get('harvest-source').value='trade';get('harvest-source').onchange();assert.equal(get('harvest-entries').children.length,1);
 tabs[1].onclick();assert.equal(get('history').hidden,false);assert.equal(get('history-list').children.length,1);assert.equal(get('road-log').hidden,true);assert.equal(get('report-today').hidden,true);
 tabs[2].onclick();assert.equal(get('road-log').hidden,false);assert.equal(get('history-list').children.length,0);
 tabs[0].onclick();assert.equal(get('report-today').hidden,false);assert.equal(get('harvest-entries').children.length,1);
 view.render(snapshot([]),null,overview,'a');assert.equal(get('harvest-source').value,'trade');
 tabs[1].onclick();view.render(snapshot([]),null,null,'b');assert.equal(get('history').hidden,true);assert.equal(get('harvest-source').value,'');assert.equal(get('harvest-entries').children.length,0);
 tabs[1].onclick();assert.equal(get('history-list').children[0].textContent,'暂无可信记录');
 assert.equal(tabs[1].disabled,undefined);assert.equal(get('harvest-total').textContent,'等待记录');
 assert.doesNotMatch(ui.markup,/id="pc-today-alert-more"|id="pc-today-latest-name"/);
});
