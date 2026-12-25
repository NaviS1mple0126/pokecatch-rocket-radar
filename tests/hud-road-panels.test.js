const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');
const fs=require('node:fs'), path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../hud.css'),'utf8');
test('设置和运行详情保留唯一原生控件，测速按钮位于诊断和正文之前',()=>{
  const markup=load().PCG_HUD_UI.markup;
  for(const id of ['pc-padding-cutoff','pc-auto-reselect','pc-reselect-seconds','pc-filter-include-nonbonus','pc-show-all','pc-show-details','pc-road-journal','pc-speed-test','pc-speed-clear','pc-padding-diagnostic'])
    assert.equal((markup.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(markup,/pc-settings-links[\s\S]*?data-journal="export"[\s\S]*?data-journal="clear"/);
  assert.match(markup,/pc-run-info[\s\S]*?id="pc-speed-test"[\s\S]*?id="pc-speed-clear"[\s\S]*?id="pc-padding-status"[\s\S]*?class="pc-run-diagnostic"[\s\S]*?id="pc-padding-diagnostic"/);
  assert.match(css,/#pc-padding-cutoff \{ flex: 0 1 106px; width: 106px; max-width: 106px; \}/);
  assert.match(css,/:is\(\.pc-settings-body,\.pc-run-info\) \{[\s\S]*?position: absolute; inset: 116px 14px auto;[\s\S]*?max-height: none; overflow: visible;/);
  assert.match(css,/data-road-panels-inline="true"[\s\S]*?position: static; inset: auto; min-height: 0; height: auto; overflow: visible/);
  assert.match(css,/\.pc-settings-links :is\(\.pc-help-body,\.pc-journal-body\) \{[\s\S]*?overflow-y: auto/);
});
test('原生详情互斥、关闭/切页无残留、Escape逐层返回、超长运行详情回退稳定',()=>{
  let active=null;
  const listeners=new Map();
  const make=()=>{const node={open:false,hidden:false,offsetHeight:200,children:{},
    querySelector(sel){return this.children[sel]},addEventListener(event,fn){listeners.set(this,event==='toggle'?fn:listeners.get(this));},
    focus(){active=node},contains(target){return target===this||Object.values(this.children).includes(target)}};
    return node;
  };
  const settings=make(),run=make(),help=make(),journal=make(),diagnostic=make(),runBody=make();
  for(const el of [settings,run,help,journal,diagnostic])el.children.summary=make();
  Object.assign(settings.children,{'.pc-help':help,'#pc-road-journal':journal});
  Object.assign(run.children,{'.pc-run-info':runBody,'.pc-run-diagnostic':diagnostic});
  const settingsClose=make(),runClose=make(),panel={dataset:{},hidden:false,clientHeight:696};
  const ids={'pc-road-settings':settings,'pc-padding-options':run,'pc-road-settings-close':settingsClose,'pc-road-run-close':runClose};
  const doc={getElementById:id=>ids[id],get activeElement(){return active}};
  const api=load().PCG_HUD_SHELL.bindRoadPanels(doc,panel);
  settings.open=true;settings.children.summary.focus();listeners.get(settings)();
  assert.equal(active,settingsClose);
  help.open=true;listeners.get(help)();assert.equal(api.escape(),true);assert.equal(help.open,false);assert.equal(active,help.children.summary);assert.ok(settings.open);
  journal.open=true;listeners.get(journal)();run.open=true;run.children.summary.focus();listeners.get(run)();assert.equal(settings.open,false);assert.equal(journal.open,false);assert.equal(active,runClose);
  assert.equal(panel.dataset.runInline,undefined);
  runBody.offsetHeight=600;api.measure();assert.equal(panel.dataset.runInline,'true');
  runBody.offsetHeight=550;api.measure();assert.equal(panel.dataset.runInline,'true');
  runBody.offsetHeight=300;api.measure();assert.equal(panel.dataset.runInline,'false');
  diagnostic.open=true;assert.equal(api.escape(),true);assert.equal(diagnostic.open,false);assert.equal(run.open,true);
  runClose.onclick();assert.equal(run.open,false);assert.equal(active,run.children.summary);
  settings.open=true;help.open=true;api.closeAll();assert.equal(settings.open,false);assert.equal(help.open,false);
});

test('新的运行详情保持原测速/清除事件入口，精简状态与完整诊断同时更新，不自动测速', () => {
  const c = load(), { save } = require('./helpers.cjs'), nodes = new Map(), calls = [];
  const document = { getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { hidden: false, open: false, textContent: '', innerHTML: '' });
    return nodes.get(id);
  } };
  const el = id => document.getElementById(id);
  const meter = { testing: false, records: () => [{ chapter: 1, speed: 36 }] };
  const controller = {
    meter, benchmark(clear) { calls.push(clear); meter.testing = !clear; },
    describe: () => '完整循环采样 36 遇/分',
    diagnostic: () => ({ mode: '速度优先', chapter: '测试地图', node: 4, cutoff: '前段草', type: '野怪',
      routeKnown: true, start: 2, lastGrass: 6, end: 6, leaderHere: '无', leaderInRoute: '尾部馆主',
      preparation: '等待真实结算', reason: '安全交接' })
  };
  const ui = c.PCG_PADDING_UI.bind({ get: () => controller, changed() {}, name: n => '地图' + n, document });
  ui.restore({ mode: 'speed', cutoff: 'opening', enabled: true });
  ui.render(save());
  assert.deepEqual(calls, []);
  assert.equal(el('pc-speed-tools').hidden, false);
  assert.equal(el('pc-speed-test').textContent, '智能测速');
  assert.match(el('pc-padding-brief').textContent, /速度优先.*测试地图.*节点 4.*前段草/);
  assert.match(el('pc-padding-diagnostic').textContent, /草段起止索引 2–6.*尾部馆主.*等待真实结算.*安全交接/);
  el('pc-speed-test').onclick();
  assert.equal(el('pc-speed-test').textContent, '停止测速');
  el('pc-speed-clear').onclick();
  assert.equal(el('pc-speed-test').textContent, '智能测速');
  assert.deepEqual(calls, [false, true]);
  ui.restore({ mode: 'giant', cutoff: 'opening', enabled: true });
  ui.render(save());
  assert.equal(el('pc-speed-tools').hidden, true, '非速度优先沿用原测速可用条件');
  assert.deepEqual(calls, [false, true]);
});

test('智能树果与额外授权集中在路闪设置，垫步刷法同组且不仅预演仍在主候选区',()=>{
  const ui=load().PCG_HUD_UI,markup=ui.markup;
  const toolbar=markup.slice(markup.indexOf('class="pc-road-toolbar"'),markup.indexOf('id="pc-padding-fields"'));
  const fruit=['pc-berry-off','pc-preview-berry','pc-track-berry','pc-target-capture','pc-target-shiny'];
  for (const id of fruit) assert.equal((markup.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  const settings=toolbar.slice(toolbar.indexOf('id="pc-road-settings"'));
  assert.ok(fruit.every(id=>settings.includes('id="'+id+'"')));
  assert.match(toolbar,/pc-road-switches[\s\S]*?id="pc-padding-mode"[\s\S]*?id="pc-padding-cutoff-field"[\s\S]*?id="pc-road-settings"/);
  assert.match(markup,/class="pc-candidate-notices"[\s\S]*?id="pc-target-berry-status"[\s\S]*?id="pc-preview"/);
  const el=Object.fromEntries(fruit.map(id=>[id,{setAttribute(){},checked:false}]));
  el['pc-extra-fruit']={hidden:true};const calls=[];
  ui.bindBerryMode(id=>el[id],(auto,preview)=>calls.push([auto,preview]));
  el['pc-track-berry'].onclick();assert.equal(el['pc-extra-fruit'].hidden,false);
  el['pc-target-capture'].checked=el['pc-target-shiny'].checked=true;
  el['pc-preview-berry'].onclick();assert.equal(el['pc-extra-fruit'].hidden,true);
  el['pc-berry-off'].onclick();assert.deepEqual(calls,[[true,false],[false,true],[false,false]]);
});

test('设置内智能树果三段控件紧凑等宽，附加授权和说明沿同列对齐，预约查看语义清晰',()=>{
  assert.match(css,/\.pc-fruit-controls \{ display: grid; grid-column: 1 \/ -1; grid-template-columns: 64px minmax\(0,264px\); justify-content: start/);
  assert.match(css,/\.pc-mode-buttons \{ display: grid; grid-template-columns: repeat\(3,minmax\(0,1fr\)\); width: 100%; max-width: 264px/);
  assert.match(css,/\.pc-settings-common #pc-extra-fruit \{ display: grid; grid-column: 1 \/ -1; grid-template-columns: 64px max-content max-content; justify-content: start/);
  assert.match(css,/data-panel-tight="true"\] \.pc-settings-common \.pc-fruit-controls \{ grid-template-columns: minmax\(0,1fr\)/);
  const markup=load().PCG_HUD_UI.markup;
  assert.match(markup,/id="pc-reservation-view" title="仅切换候选浏览到预约K，不改变预约或自动操作" aria-label="查看预约闪点：仅切换候选浏览到预约K，不改变预约或自动操作"/);
});
