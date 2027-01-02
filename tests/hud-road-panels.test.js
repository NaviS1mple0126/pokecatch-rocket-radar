const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers.cjs');
const fs=require('node:fs'), path=require('node:path');
const css=fs.readFileSync(path.join(__dirname,'../hud.css'),'utf8');
test('赶路学习开关独立于指定地图字段，隐藏地图不会隐藏共享容器',()=>{
  const markup=load().PCG_HUD_UI.markup;
  const dashboard=fs.readFileSync(path.join(__dirname,'../dashboard.css'),'utf8');
  assert.match(markup,/id="pc-padding-fields"[\s\S]*?id="pc-padding-chapter-field" hidden[\s\S]*?id="pc-padding-speed-learning"[\s\S]*?id="pc-padding-speed-status"/);
  for(const sheet of [css,dashboard])assert.doesNotMatch(sheet,/(?:\.pc-padding-fields|#pc-padding-fields):has\([^)]*\[hidden\]/);
});
test('设置和运行详情保留唯一原生控件，测速按钮位于诊断和正文之前',()=>{
  const markup=load().PCG_HUD_UI.markup;
  for(const id of ['pc-padding-cutoff','pc-auto-reselect','pc-reselect-seconds','pc-road-scope','pc-show-all','pc-show-details','pc-road-journal','pc-speed-test','pc-speed-clear','pc-padding-diagnostic'])
    assert.equal((markup.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(markup,/id="pc-road-pref-journal-page"[\s\S]*?data-journal="export"[\s\S]*?data-journal="clear"/);
  assert.match(markup,/pc-run-info[\s\S]*?id="pc-speed-test"[\s\S]*?id="pc-speed-clear"[\s\S]*?id="pc-padding-status"[\s\S]*?class="pc-run-diagnostic"[\s\S]*?id="pc-padding-diagnostic"/);
  assert.match(css,/#pc-padding-cutoff \{ flex: 0 1 106px; width: 106px; max-width: 106px; \}/);
  assert.match(css,/:is\(\.pc-settings-body,\.pc-run-info\) \{[\s\S]*?position: absolute; inset: 116px 14px auto;[\s\S]*?max-height: none; overflow: visible;/);
  assert.match(css,/data-road-panels-inline="true"[\s\S]*?position: static; inset: auto; min-height: 0; height: auto; overflow: visible/);
  assert.match(css,/\.pc-road-pref-page :is\(\.pc-help-body,\.pc-journal-body\) \{[\s\S]*?overflow:visible/);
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
  const toolbar=markup.slice(markup.indexOf('id="pc-road-pref-route-page"'),markup.indexOf('id="pc-road-pref-fruit-page"'));
  const fruit=['pc-track-berry','pc-target-capture','pc-target-shiny'];assert.doesNotMatch(markup,/id="pc-(?:preview-berry|berry-off)"/);
  for (const id of fruit) assert.equal((markup.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  const settings=markup.slice(markup.indexOf('id="pc-road-settings-page"'),markup.indexOf('id="pc-road-auto-section"'));
  assert.ok(fruit.every(id=>settings.includes('id="'+id+'"')));
  assert.match(toolbar,/pc-road-route-prefs[\s\S]*?id="pc-padding-mode"[\s\S]*?id="pc-padding-cutoff-field"/);
  assert.match(markup,/class="pc-candidate-notices"[\s\S]*?id="pc-target-berry-status"[\s\S]*?id="pc-preview"/);
  const el=Object.fromEntries(fruit.map(id=>[id,{setAttribute(){},checked:false}]));
  el['pc-extra-fruit']={hidden:true};const calls=[];
  ui.bindBerryMode(id=>el[id],(auto,preview)=>calls.push([auto,preview]));
  el['pc-track-berry'].onclick();assert.equal(el['pc-extra-fruit'].hidden,false);
  el['pc-target-capture'].checked=el['pc-target-shiny'].checked=true;
  el['pc-track-berry'].onclick();assert.equal(el['pc-extra-fruit'].hidden,true);assert.deepEqual(calls,[[true,false],[false,true]]);
});

test('设置内智能树果单开关紧凑，附加授权和说明沿同列对齐，预约查看语义清晰',()=>{
  assert.match(css,/\.pc-fruit-controls \{ display: grid; grid-column: 1 \/ -1; grid-template-columns: 64px minmax\(0,264px\); justify-content: start/);
  assert.match(css,/\.pc-mode-buttons \{ display: grid; grid-template-columns:minmax\(0,1fr\); width: 100%; max-width: 264px/);
  assert.match(css,/\.pc-settings-common #pc-extra-fruit \{ display: grid; grid-column: 1 \/ -1; grid-template-columns: 64px max-content max-content; justify-content: start/);
  assert.match(css,/data-panel-tight="true"\] \.pc-settings-common \.pc-fruit-controls \{ grid-template-columns: minmax\(0,1fr\)/);
  const markup=load().PCG_HUD_UI.markup;
  assert.match(markup,/id="pc-reservation-view" title="仅切换候选浏览到目标K，不改变目标或自动操作" aria-label="查看目标闪点：仅切换候选浏览到目标K，不改变目标或自动操作"/);
});

test('四页真实绑定只切可见界面，各自滚动恢复，返回偏好和运行详情不更换追踪',()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id)){const el={id,dataset:{},hidden:false,open:false,scrollTop:0,focus(){doc.activeElement=el;}};nodes.set(id,el);}return nodes.get(id);};
 const doc={getElementById:get,activeElement:null},body=get('pc-body'),route=get('pc-road-panel'),api=load().PCG_HUD_SHELL.bindRoadViews(doc,{dataset:{}},()=>{});
 assert.equal(api.current,'home');assert.equal(get('pc-road-home').hidden,false);assert.equal(get('pc-road-browser').hidden,true);
 body.scrollTop=41;get('pc-road-browse-all').onclick();assert.equal(api.current,'browser');assert.equal(body.scrollTop,0);
 body.scrollTop=82;get('pc-list').scrollTop=120;get('pc-road-browser-settings').focus();get('pc-road-browser-settings').onclick();
 assert.equal(api.current,'settings');assert.equal(get('pc-road-settings').open,true);body.scrollTop=19;get('pc-list').scrollTop=0;
 get('pc-road-settings-close').onclick();assert.equal(api.current,'browser');assert.equal(body.scrollTop,82);assert.equal(get('pc-list').scrollTop,120);assert.equal(doc.activeElement.id,'pc-road-browser-settings');
 get('pc-road-browser-back').onclick();assert.equal(api.current,'home');assert.equal(body.scrollTop,41);
 get('pc-road-task-detail').onclick();assert.equal(api.current,'detail');assert.equal(get('pc-padding-options').open,true);assert.equal(api.escape(),true);assert.equal(body.scrollTop,41);
 get('pc-road-task-detail').onclick();body.scrollTop=96;get('pc-road-run-close').onclick();
 assert.equal(api.current,'home');assert.equal(body.scrollTop,41);assert.equal(get('pc-padding-options').open,false);
 assert.equal(doc.activeElement.id,'pc-road-task-detail');
 get('pc-road-task-detail').onclick();get('pc-road-task-change').onclick();assert.equal(api.current,'home');assert.equal(doc.activeElement.id,'pc-road-search');assert.equal(get('pc-road-home').hidden,false);assert.equal(route.dataset.view,'home');assert.equal(get('pc-road-task-pause').onclick,undefined,'UI壳不擅自实现停止/追踪');
});

 test('设置目录真实子页返回保留滚动和焦点，切页不改任何授权或目标',()=>{
  const nodes=new Map(),get=id=>{if(!nodes.has(id)){const el={id,dataset:{},hidden:false,open:false,scrollTop:0,textContent:'',checked:false,value:'',selectedOptions:[{textContent:'选项'}],attributes:{},
    addEventListener(){},setAttribute(k,v){this.attributes[k]=v;},getAttribute(k){return this.attributes[k]},removeAttribute(k){delete this.attributes[k]},querySelector(sel){return get(sel)},focus(){doc.activeElement=el;}};nodes.set(id,el);}return nodes.get(id);};
  const doc={getElementById:get,activeElement:null},body=get('pc-body'),raw={track:false,fruit:false,target:'粉香香'};
  get('pc-auto-track').checked=raw.track;get('pc-track-berry').setAttribute('aria-pressed','false');get('pc-track').querySelector('.pc-track-heading strong').textContent=raw.target;
  const actions=get('pc-road-task-actions');actions.dataset.mode='fixed';actions.dataset.running='false';
  const api=load().PCG_HUD_SHELL.bindRoadViews(doc,{dataset:{}},()=>{});
  get('pc-road-settings-open').onclick();assert.ok(!get('pc-road-settings-menu').hidden);assert.equal(get('pc-road-settings-fixed-note').hidden,false);
  assert.equal(get('pc-road-settings-target').textContent,raw.target);assert.equal(get('pc-road-settings-state').textContent,'已暂停 · 目标保留');
  body.scrollTop=91;get('pc-road-pref-dex').onclick();assert.ok(!get('pc-road-pref-dex-page').hidden);assert.equal(get('pc-road-settings-menu').hidden,true);assert.equal(body.scrollTop,0);
  assert.equal(get('pc-road-settings-title').textContent,'自动补图鉴');get('pc-road-settings-close').onclick();assert.equal(body.scrollTop,91);assert.equal(doc.activeElement.id,'pc-road-pref-dex');
  get('pc-road-pref-interrupt').onclick();assert.equal(get('pc-road-reselect-delay').hidden,true);get('pc-auto-reselect').checked=true;api.refreshSettings();assert.equal(get('pc-road-reselect-delay').hidden,false);
  api.escape();get('pc-road-pref-journal').onclick();assert.equal(get('pc-road-journal').open,true);api.escape();assert.equal(get('pc-road-journal').open,false);
  get('pc-road-settings-close').onclick();assert.equal(api.current,'home');assert.equal(get('pc-auto-track').checked,raw.track);assert.equal(get('pc-track-berry').getAttribute('aria-pressed'),'false');assert.equal(get('pc-track').querySelector('.pc-track-heading strong').textContent,raw.target);
  assert.equal(get('pc-road-task-stop').onclick,undefined,'壳不改停止事件');
 });

test('有任务首屏只显示当前目标；换目标和返回保持原任务并恢复滚动',()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id)){const n={id,hidden:false,dataset:{},scrollTop:0,focus(){doc.activeElement=n;}};nodes.set(id,n);}return nodes.get(id);};
 const doc={getElementById:get,activeElement:null},body=get('pc-body'),actions=get('pc-road-task-actions'),panel=get('pc-road-panel');
 actions.dataset.taskKey='scope|357|891';actions.dataset.targetName='热带龙';actions.dataset.running='true';
 const api=load().PCG_HUD_SHELL.bindRoadViews(doc,{dataset:{}},()=>{});api.refreshSettings();
 assert.equal(panel.dataset.task,'active');assert.equal(get('pc-road-home').hidden,true);
 body.scrollTop=83;get('pc-road-task-change').onclick();
 assert.equal(get('pc-road-home').hidden,false);assert.equal(get('pc-road-replace-banner').hidden,false);
 assert.equal(get('pc-road-replace-label').textContent,'仍在追踪 热带龙');assert.equal(get('pc-road-task-pause').onclick,undefined);
 get('pc-road-replace-back').onclick();assert.equal(body.scrollTop,83);assert.equal(get('pc-road-home').hidden,true);
 assert.equal(actions.dataset.taskKey,'scope|357|891');assert.equal(actions.dataset.running,'true');
 actions.hidden=true;api.refreshSettings();assert.equal(panel.dataset.task,'idle');assert.equal(get('pc-road-home').hidden,false);
});

test('等待提示区分特殊地图、游戏结算、垫刀占用，手动暂停和未知结果不承诺自动恢复',()=>{
 const hint=load().PCG_HUD_UI.roadTaskHint;
 const x={target:{scope:'a'},currentScope:'a',running:true,save:{adv:{zone:83}}};
 assert.match(hint(x),/等待离开特殊地图/);assert.match(hint({...x,save:{adv:{reward:{}}}}),/完成当前结算/);
 assert.match(hint({...x,offline:true}),/神兽垫刀/);assert.match(hint({...x,currentScope:'b'}),/核对当前账号/);
 assert.equal(hint({...x,running:false}),'');assert.match(hint({...x,manualCheck:true}),/不能重做/);
 assert.equal(hint({...x,target:{scope:'a',restarted:true}}),'');assert.equal(hint({...x,save:{adv:{}}}),'');
});

test('换目标的实际共享 UI：高级候选来回浏览总能返回原任务，恢复滚动并终止隐藏查询',()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id)){const n={id,hidden:false,dataset:{},scrollTop:0,focus(){doc.activeElement=n;}};nodes.set(id,n);}return nodes.get(id);};
 const doc={getElementById:get,activeElement:null},body=get('pc-body'),actions=get('pc-road-task-actions'),panel=get('pc-road-panel');
 Object.assign(actions.dataset,{taskKey:'scope|357|891',targetName:'热带龙',running:'true'});
 let returned=0,clicks=0;
 const api=load().PCG_HUD_SHELL.bindRoadViews(doc,{dataset:{}},()=>{});api.onFindReturn(()=>returned++);api.refreshSettings();
 const click=id=>{clicks++;get(id).onclick();};
 body.scrollTop=77;click('pc-road-task-change');click('pc-road-browse-all');
 assert.equal(api.current,'browser');assert.equal(get('pc-road-replace-banner').hidden,false);
 assert.equal(get('pc-road-replace-label').textContent,'仍在追踪 热带龙');
 body.scrollTop=164;get('pc-list').scrollTop=55;click('pc-road-replace-back');
 assert.equal(clicks,3);assert.equal(returned,1);assert.equal(api.current,'home');
 assert.equal(panel.dataset.finding,'false');assert.equal(get('pc-road-replace-banner').hidden,true);
 assert.equal(get('pc-road-home').hidden,true);assert.equal(body.scrollTop,77);assert.equal(doc.activeElement.id,'pc-road-task-change');
 assert.deepEqual(actions.dataset,{taskKey:'scope|357|891',targetName:'热带龙',running:'true'});
 actions.dataset.running='false';api.refreshSettings();click('pc-road-task-change');assert.equal(get('pc-road-replace-label').textContent,'仍保留目标 热带龙');
 assert.equal(api.escape(),true);assert.equal(returned,2);
 get('pc-road-task-change').disabled=true;get('pc-road-task-change').title='本轮操作或结算待核对，暂不能换目标';api.refreshSettings();
 assert.equal(get('pc-road-switch-reason').hidden,false);assert.match(get('pc-road-switch-reason').textContent,/结算待核对/);
 get('pc-road-task-change').disabled=false;api.refreshSettings();assert.equal(get('pc-road-switch-reason').hidden,true);
});

test('等待文案只描述已知状态：活动结算、兼容降级、连续查找和人工核验优先',()=>{
 const hint=load().PCG_HUD_UI.roadTaskHint;
 const x={target:{scope:'a'},currentScope:'a',running:true,save:{adv:{}}};
 const m='加速赶路待核验，保留目标并按普通追踪复核';
 assert.equal(hint({...x,paddingMessage:m}),m);
 assert.match(hint({...x,paddingMessage:m,save:{adv:{event:1}}}),/当前活动结束/);
 assert.match(hint({...x,paddingMessage:m,manualCheck:true}),/不能重做/);
 assert.equal(hint({...x,paddingMessage:m,running:false}),'');
 assert.match(hint({...x,target:null}),/按当前偏好查找.*暂停或停止/);
 assert.equal(hint({...x,target:null,running:false}),'');
});

test('路闪停止是主任务操作而非更多菜单，自动补图鉴无需展开，搜索和推荐共享唯一入口',()=>{
 const markup=load().PCG_HUD_UI.markup;
 const actions=markup.slice(markup.indexOf('id="pc-road-task-actions"'),markup.indexOf('id="pc-road-switch-reason"'));
 assert.match(actions,/id="pc-road-task-pause"[\s\S]*id="pc-road-task-change"[\s\S]*id="pc-road-task-stop"/);
 assert.doesNotMatch(actions,/pc-road-task-menu|pc-road-task-more/);
 assert.match(markup,/<div id="pc-road-auto-intent">[\s\S]*?<button type="button" id="pc-road-auto-recommend"[^>]*>开始/);
 assert.ok(markup.indexOf('id="pc-road-search"')<markup.indexOf('id="pc-road-pick"'));
 assert.match(css,/#pc-road-view-tabs:not\(\[hidden\]\) \{ display:flex; \}/);
});

test('运行中直接切全闪点与找精灵，不取消或改动原任务',()=>{
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,{id,dataset:{},hidden:false,scrollTop:0,focus(){},setAttribute(){}});return nodes.get(id);};
 const doc={getElementById:get},actions=get('pc-road-task-actions');
 Object.assign(actions.dataset,{taskKey:'s|25|400',running:'true',targetName:'皮卡丘'});
 const api=load().PCG_HUD_SHELL.bindRoadViews(doc,{dataset:{}},()=>{});
 get('pc-road-browse-all').onclick();
 assert.equal(api.current,'browser');assert.equal(get('pc-road-browser').hidden,false);
 get('pc-road-browser-back').onclick();
 assert.equal(api.current,'home');assert.equal(get('pc-road-home').hidden,false);
 assert.equal(get('pc-road-replace-label').textContent,'仍在追踪 皮卡丘');
 assert.equal(actions.dataset.taskKey,'s|25|400');assert.equal(actions.dataset.running,'true');
});
