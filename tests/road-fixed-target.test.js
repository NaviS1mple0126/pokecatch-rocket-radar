const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs'),{boot}=require('./hud-selection-fixture.cjs');
const plain=o=>JSON.parse(JSON.stringify(o));
const route=(id,K,probability=1)=>({id,name:'fixture '+id,K,chId:0,j:2,entryK:K-2,probability,rate:255,captureOutcome:{state:'catch'},routes:[K-3,K-2].map(k=>({id,chId:0,j:K-k,entryK:k,probability}))});
function browserFixture(records,fruit=()=>[],options={}){
 const timers=[],ctx=load({setTimeout:fn=>timers.push(fn)}),elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};
 const state=save({mons:[]}),scope=ctx.PCG_BERRIES.scope(state);let base=100,context='a',result,reads=[],changes=0,remembered=0;
 const scan=()=>({merged:Array.from({length:7},(_,i)=>({gap:100*(i+2)-base,tier:0})).filter(h=>h.gap>=0)});
 const odds={next:x=>x.merged[0],eligible:()=>true};
 const api=ctx.PCG_ROAD_DISPLAY_PLAN.browser({get,changed:()=>{changes++;update();},remember:()=>remembered++,visible:()=>true});
 function update(){result=api.update({base,scan:scan(),odds,K:200,scope,lookupContext:context,routeFor:h=>{const K=base+h.gap;reads.push(K);return{species:records(K)};},lookupPreview:(h,rows,ids)=>fruit(base+h.gap,rows,ids),enrich:x=>x,choose:browse=>({next:browse?.next||null,K:browse?.next?base+browse.next.gap:null,raw:browse?.routing?.species||[]}),candidateName:'nonmatching old filter',candidateTier:'rare',includeNonBonusForms:'bonus',...options});return result;}
 return {ctx,api,get,scope,update,result:()=>result,reads,timers,changes:()=>changes,remembered:()=>remembered,base:n=>base=n,context:v=>context=v};
}
test('本地联想只读，选中准确形态后跨批第五点自动续查，无须第二次点击',()=>{
 const h=browserFixture(K=>K===600?[route(67001,K)]:[route(67002,K)]);
 h.api.localInput('67001',h.scope);assert.equal(h.reads.length,0);assert.equal(h.remembered(),0);
 assert.deepEqual(plain(h.api.suggestions('67001')).map(r=>r.id),[67001]);
 h.api.selectExact(67001,h.scope);assert.match(h.result().status,/自动继续/);assert.deepEqual([...new Set(h.reads)], [200,300,400,500]);
 h.timers.shift()();assert.equal(h.result().view.K,600);assert.match(h.result().status,/最近无需额外用果/);
 assert.equal(h.result().matches({id:67002}),false);assert.equal(h.result().matches({id:67001}),true);
});
test('切换查询或账号立即丢弃旧批次，失败闪点不跳过也不冒充未找到',()=>{
 const h=browserFixture(K=>K===400?[route(67002,K)]:K===600?[route(67001,K)]:[]);
 h.api.selectExact(67001,h.scope);const old=h.timers.shift();h.api.selectExact(67002,h.scope);assert.equal(h.result().view.K,400);const n=h.reads.length;old();assert.equal(h.reads.length,n);assert.equal(h.result().view.K,400);
 let fail=true;const b=browserFixture(K=>{if(K===300&&fail)throw Error('offline route');return K===400?[route(67001,K)]:[];});
 b.api.selectExact(67001,b.scope);assert.match(b.result().status,/计算失败.*待核实/);assert.ok(!b.reads.includes(400));fail=false;b.get('pc-road-find').onclick();assert.equal(b.result().view.K,400);
});
test('同形态直追优先；随机候选可直接点选，预览不等于授权',()=>{
 const h=browserFixture(K=>K===600?[route(67001,K)]:K===300?[route(67001,K,.25)]:[],K=>K===200?[{track:route(67001,K),keys:['enigma-berry']}]:[]);
 h.api.selectExact(67001,h.scope);h.timers.shift()();assert.equal(h.result().view.K,600);assert.match(h.get('pc-road-query-fruit').textContent,/提前 400 场/);
 assert.equal(h.get('pc-road-query-fruit').hidden,false);h.get('pc-road-query-fruit').onclick();assert.equal(h.result().view.K,200);
 const random=browserFixture(K=>K===300?[route(67001,K,.25)]:[route(67002,K)]);
 random.api.selectExact(67001,random.scope);while(random.timers.length)random.timers.shift()();
 assert.match(random.result().status,/可直接追踪所选形态/);assert.equal(random.result().view.raw[0].safe,true);
 assert.equal(random.get('pc-road-query-random').hidden,true);assert.equal(random.result().view.K,300);assert.equal(random.result().allowRandom,true);
});
test('无结果收藏不创建任务授权；存档推进后丢弃已过期的结果',()=>{
 const h=browserFixture(K=>K===200?[route(67001,K)]:[]);h.api.selectExact(67001,h.scope);assert.equal(h.result().view.K,200);
 h.base(201);h.update();while(h.timers.length)h.timers.shift()();assert.equal(h.result().view.K,null);assert.match(h.result().status,/未找到/);
 h.get('pc-road-query-save').onclick();assert.equal(h.api.savedQuery,67001);assert.match(h.get('pc-road-query-save').textContent,/未授权/);
});
function reservationFixture(goal=1){
 const ctx=load(),elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);};
 let state=save({mons:[]}),done=[],captured=[],native=[],cleared=0;
 const scope=ctx.PCG_BERRIES.scope(state),id=67001,K=200;
 ctx.PCG_SAVE.read=()=>state;ctx.PCG_ROAD_SHINY.wildBase=s=>({ready:true,live:true,base:s.wildN});
 ctx.PCG_NATIVE_NAVIGATION={evidence:q=>({scope,id:q.id,K:q.K,caught:native})};ctx.PCG_TRACKING_CONTROLLER.round=()=> 'ended';
 ctx.PCG_MAP_ACTIONS.settling=()=>false;
 const api=ctx.PCG_ROAD_RESERVATION.create({get,remember(){},changed(){},clearTrack(){cleared++;},view(){},current:()=>({save:state,base:state.wildN}),canChange:()=>true,completed:p=>done.push(p),captured:p=>captured.push(p)});
 const select=()=>api.select({...route(id,K),scope,tier:0,fixedTarget:true,goal,keys:['enigma-berry']},state,state.wildN);
 return {ctx,api,scope,id,K,select,get,done,captured,cleared:()=>cleared,set:x=>state={...state,...x},current:()=>state,native:x=>native=x};
}
test('固定目标仅接受同账号同精确形态同 K 新异色：历史实时 UID、同族、旧K 均不完成',()=>{
 const h=reservationFixture();const mon=(uid,id=h.id,K=h.K)=>({uid,id,wk:K,shiny:true});
 h.native([mon('already-native')]);assert.equal(h.select(),true);assert.deepEqual(plain(h.api.record.before),['already-native']);
 h.set({wildN:201,mons:[mon('wrong-form',67002),mon('wrong-K',h.id,199),mon('already-native')]});assert.equal(h.api.settleCaptured(h.current(),null),false);assert.equal(h.done.length,0);
 h.native([mon('fresh')]);assert.equal(h.api.settleCaptured(h.current(),null),true);assert.equal(h.done.length,1);assert.equal(h.done[0].fixedTarget,true);assert.equal(h.done[0].oneTimeTrack,true);assert.equal(h.api.active,false);
});
test('多只目标的计数与K独立，只有真实入包才加一；下一K清空本次果授权并保持精确形态',()=>{
 const h=reservationFixture(2);assert.equal(h.select(),true);
 h.set({wildN:201,mons:[{uid:'new-1',id:h.id,wk:200,shiny:true}]});assert.equal(h.api.settleCaptured(h.current(),null),true);
 assert.equal(h.api.record.count,1);assert.equal(h.api.record.needsNext,true);assert.deepEqual(plain(h.api.record.keys),[]);assert.equal(h.done.length,0);
 assert.equal(h.api.settleCaptured(h.current(),null),false,'不能重复计数同一入包');
 assert.equal(h.api.advanceFixed(route(67002,300),300,'ctx',0,h.current(),201,()=>true),false);
 assert.equal(h.api.advanceFixed(route(h.id,300,.25),300,'ctx',0,h.current(),201,()=>true),false);
 assert.equal(h.api.advanceFixed(route(h.id,300),300,'ctx',0,h.current(),201,()=>true),true);assert.equal(h.api.record.count,1);assert.equal(h.api.record.K,300);assert.deepEqual(plain(h.api.record.keys),[]);
 h.set({wildN:301,mons:[...h.current().mons,{uid:'new-2',id:h.id,wk:300,shiny:true}]});assert.equal(h.api.settleCaptured(h.current(),null),true);assert.equal(h.done.length,1);
});
test('固定模式下一点只查精确形态且不使用旧用果授权，跨批才命中时自动接续扫描',()=>{
 const c=load(),search=c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch(),scope='a',base=100;
 const record={fixedTarget:true,needsNext:true,id:67001,K:150,scope},scan={merged:[200,300,400,500,600].map(k=>({gap:k-base,tier:0}))};
 const input={record,scope,base,scan,contextKey:'a',odds:{next:x=>x.merged[0],eligible:()=>true},routeFor:h=>{const K=base+h.gap;return{species:K===600?[route(67001,K)]:[route(67002,K)]};},enrich:r=>r};
 assert.equal(search(input),null);assert.equal(search(input).K,600);
});

test('主入口新账号空闲；旧自动补图鉴须单独授权，查询/清空不改变其运行目标',()=>{
 const h=boot(), get=id=>h.elements.get('pc-'+id);h.setSave({...h.snapshot(),mons:[]});h.tick();
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.selected(),[]);
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/绿毛虫/);
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});
 assert.match(get('track').innerHTML,/绿毛虫/);get('road-find').onclick();h.tick();
 assert.match(get('track').innerHTML,/绿毛虫/);assert.ok(get('road-target-results').rows.some(r=>r.dataset.id==='25'&&!r.disabled));
 assert.deepEqual(h.actions,[]);get('road-filter-clear').onclick();h.tick();assert.match(get('track').innerHTML,/绿毛虫/);
});
test('已授权旧账号自动补图鉴恢复，换成无授权账号必须空闲',async()=>{
 const data={},storage={get:async()=>data,set:async x=>Object.assign(data,x)};
 const h=boot({storage}),get=id=>h.elements.get('pc-'+id);await new Promise(setImmediate);h.tick();
 const key='pcg.roadPreferences.v1.'+h.ctx.PCG_BERRIES.scope(h.snapshot());data[key]={autoTrack:true};
 const restored=boot({storage}),control=()=>restored.elements.get('pc-auto-track');
 await new Promise(setImmediate);restored.tick();assert.equal(control().checked,true);
 const live=restored.snapshot();restored.setSave({...live,trainer:{...live.trainer,id:'different-account'}});restored.tick();await new Promise(setImmediate);restored.tick();
 assert.equal(control().checked,false);assert.deepEqual(restored.actions,[]);
});
test('主入口明确选取目标后暂停和取消不能偷偷恢复自动补图鉴',()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);h.setSave({...h.snapshot(),mons:[]});h.tick();
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 const row=get('road-target-results').rows.find(r=>r.dataset.id==='25');assert.ok(row&&!row.disabled);row.onclick();h.tick();
 assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/皮卡丘/);assert.equal(get('road-task-stop').textContent,'停止追踪');
 get('road-task-pause').onclick();h.tick();assert.equal(get('auto-track').checked,false);assert.match(get('track').innerHTML,/皮卡丘/);
 get('road-task-stop').onclick();h.tick();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
});

test('空闲浏览全部闪点手选一次后只运行该形态，不开启持续自动补图鉴',async()=>{
 const h=boot({storage:{get:async()=>({}),set:async()=>{}}}),get=id=>h.elements.get('pc-'+id);await new Promise(setImmediate);h.tick();assert.equal(get('auto-track').checked,false);
 get('road-browse-all').onclick();h.tick();const row=get('list').rows.find(r=>r.dataset.id==='25');assert.ok(row&&!row.disabled);row.onclick();h.tick();
 assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/皮卡丘/);
 get('road-task-stop').onclick();h.tick();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
});

test('未安装的固定用果预约严格过期且本轮完结后，仅放弃旧单次果授权并继续同目标；不算成功或失败',()=>{
 const h=reservationFixture(2);assert.ok(h.select());h.api.record.oneTimeFruit=true;
 h.set({wildN:200});h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),false,'到 K 不等于经过');
 h.set({wildN:201});h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),true);
 assert.equal(h.api.record.id,h.id);assert.equal(h.api.record.goal,2);assert.equal(h.api.record.count,0);assert.equal(h.api.record.needsNext,true);
 assert.equal(h.api.record.oneTimeFruit,false);assert.deepEqual(plain(h.api.record.keys),[]);assert.equal(h.done.length,0);
 assert.equal(h.api.advanceFixed(route(h.id,300),300,'ctx',0,h.current(),201,()=>true),true);
 assert.equal(h.api.record.K,300);assert.deepEqual(plain(h.api.record.keys),[]);
});
test('过期预约有进图准备、已进图、人工暂停、结算等待、账户变化、入包未知任一证据时不得自动重搜',()=>{
 for(const reason of ['armed','entered','paused','settling','account','unknown-evidence','track']){
   const h=reservationFixture(2);assert.ok(h.select());h.set({wildN:201});let track=null;
   if(reason==='armed'||reason==='entered')h.api.record[reason]=true;
   if(reason==='paused')h.api.paused('用户手动暂停');
   if(reason==='settling')h.ctx.PCG_TRACKING_CONTROLLER.round=()=> 'settling';
   if(reason==='account')h.set({trainer:{...h.current().trainer,id:999999}});
   if(reason==='unknown-evidence')h.ctx.PCG_NATIVE_NAVIGATION.evidence=()=>null;
   if(reason==='track')track={id:h.id,K:h.K,scope:h.scope};
   h.api.evaluate(h.current(),{},track);assert.equal(h.api.advanceExpiredUninstalled(h.current(),track),false,reason);
   assert.equal(h.api.record.needsNext,false,reason);assert.deepEqual(plain(h.api.record.keys),['enigma-berry'],reason);
 }
});
test('旧闪点已捕获但尚未交接的预约优先真实入包计数而非按过期继续',()=>{
 const h=reservationFixture(2);assert.ok(h.select());h.set({wildN:201});h.native([{id:h.id,wk:h.K,uid:'captured-after-selection',shiny:true}]);
 h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),true);
 assert.equal(h.api.record.count,1);assert.equal(h.captured.length,1);assert.equal(h.api.record.needsNext,true);
});

test('自动补图鉴等待安全候选时也有常驻暂停/停止，停止不自动复启',async()=>{
 const h=boot({empty:true,storage:{get:async()=>({}),set:async()=>{}}}),get=id=>h.elements.get('pc-'+id);
 await new Promise(setImmediate);h.tick();assert.equal(get('road-task-actions').hidden,true);
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);
 assert.equal(get('road-task-actions').hidden,false);assert.equal(get('road-task-stop').disabled,false);assert.equal(get('road-task-stop').textContent,'停止补图鉴');assert.match(get('road-task-stop').title,/停止自动补图鉴/);
 get('road-task-stop').onclick();h.tick();assert.equal(get('auto-track').checked,false);assert.equal(get('road-task-actions').hidden,true);
 h.ready();h.tick();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
});

test('指定查询和用果预览按同一实时进度显示距闪点场数，切换不授权',()=>{
 const h=browserFixture(K=>K===600?[route(67001,K)]:[],K=>K===200?[{track:route(67001,K),keys:['enigma-berry']}]:[]);
 h.api.selectExact(67001,h.scope);h.timers.shift()();
 const fruit=h.get('pc-road-query-fruit');
 assert.match(fruit.textContent,/100 场后.*提前 400 场/);
 assert.doesNotMatch(fruit.textContent,/K \d/);
 h.base(110);h.update();assert.match(fruit.textContent,/90 场后/);
 fruit.onclick();assert.match(h.get('pc-road-query-direct').textContent,/490 场后/);
 assert.equal(h.get('pc-road-query-status').textContent,'');
 h.get('pc-road-query-direct').onclick();assert.equal(h.result().view.K,600);
 const html=h.ctx.PCG_HUD_UI.candidate(route(67001,600),{chapter:'路线',distance:490,need:488,actionLabel:'开始追踪'});
 assert.match(html,/490 场后/);assert.doesNotMatch(html,/488|家族需抓|pc-choice/);
});
test('清空后再次查询同一精灵，保持可点击且不启动自动追踪',()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);
 h.setSave({...h.snapshot(),mons:[]});h.tick();
 for(let i=0;i<2;i++){
  const input=get('road-search');input.value='25';input.oninput({target:input});get('road-find').onclick();h.tick();
  assert.match(get('road-target-results').innerHTML,/pc-quick-plan/);
  assert.equal(get('auto-track').checked,false);
  get('road-filter-clear').onclick();h.tick();
  assert.equal(get('road-target-results').hidden,true);
 }
 assert.deepEqual(h.actions,[]);
});

test('空查询仅主动点击时显示历史，刷新和清空不重复展开',()=>{
 const h=browserFixture(()=>[]),input=h.get('pc-road-search'),recent=h.get('pc-road-recent');
 input.value='';h.api.bindSearch(()=>h.scope);h.api.restore(null,[67001,67001]);h.update();
 input.onfocus();assert.equal(recent.hidden,true);
 input.onclick();h.update();assert.equal(recent.hidden,false);
 assert.equal((recent.innerHTML.match(/data-road-recent=/g)||[]).length,1);
 input.onblur({relatedTarget:null});h.update();assert.equal(recent.hidden,true);
 input.onclick();h.api.clearQuery();assert.equal(recent.hidden,true);
});

test('首页切换垫步、关闭再开启均保留刷法与地图',()=>{
 const h=boot(),get=id=>h.elements.get('pc-padding-'+id);
 const change=(id,value)=>get(id).onchange({target:{value}});
 change('mode','custom');change('chapter','0');change('cutoff','items');h.tick();
 assert.equal(get('cutoff').value,'items');
 change('mode','off');h.tick();assert.equal(get('cutoff-field').hidden,true);
 change('mode','giant');h.tick();assert.equal(get('cutoff').value,'items');
 assert.equal(get('chapter-field').hidden,true);
 change('mode','custom');h.tick();assert.equal(get('chapter').value,'0');
 assert.equal(get('chapter-field').hidden,false);assert.deepEqual(h.actions,[]);
});

test('同级浏览保持精确查询、用果选择与原任务独立，切回自动复核过期点',()=>{
 const h=browserFixture(K=>K===600?[route(67001,K)]:[],K=>K===200?[{track:route(67001,K),keys:['enigma-berry']}]:[]);
 h.api.selectExact(67001,h.scope);h.timers.shift()();h.get('pc-road-query-fruit').onclick();assert.equal(h.result().view.K,200);
 assert.equal(h.api.setMode('browser'),true);h.update();assert.equal(h.api.exact,false);assert.equal(h.api.allMode,true);
 h.api.view(300,100,25);h.update();assert.equal(h.result().view.K,300);
 h.api.setMode('home');h.update();assert.equal(h.result().view.K,200);assert.equal(h.api.exact,true);
 h.api.setMode('browser');h.base(201);h.update();h.api.setMode('home');h.update();while(h.timers.length)h.timers.shift()();
 assert.equal(h.result().view.K,600);assert.equal(h.get('pc-road-query-fruit').hidden,true);
 h.api.setMode('browser');h.api.restore(null,[]);h.api.setMode('home');h.update();assert.equal(h.api.exact,false);
});
test('只要有已验证更早用果点，就并列距离；不足旧阈值不隐藏',()=>{
 const h=browserFixture(K=>K===204?[route(67001,K)]:[],K=>K===200?[{track:route(67001,K),keys:['enigma-berry']}]:[],{scan:{merged:[{gap:100,tier:0},{gap:104,tier:0}]}});
 h.base(100);h.api.selectExact(67001,h.scope);assert.match(h.get('pc-road-query-fruit').textContent,/提前 4 场/);
 assert.equal(h.get('pc-road-query-fruit').hidden,false);
 assert.equal(h.get('pc-road-query-direct').hidden,false);
});

test('指定精灵按路闪来源而非全图鉴搜索，名称、编号、旧收藏和图鉴入口使用同一规则',()=>{
 const h=browserFixture(()=>[]),input=h.get('pc-road-search'),box=h.get('pc-road-suggestions'),c=h.ctx;
 h.api.bindSearch(()=>h.scope);input.value='洛';input.oninput({target:input});
 assert.match(box.innerHTML,/洛托姆/);assert.doesNotMatch(box.innerHTML,/洛奇亚|雷吉洛克|美洛耶塔/);
 for(const id of [249,377,648,64801]){
   input.value='#'+id;input.oninput({target:input});input.onkeydown({key:'Enter'});
   assert.equal(h.api.selectExact(id,h.scope),false);assert.equal(h.api.lookup({scope:h.scope,id,ids:[id]}),false);
   assert.equal(c.PCG_DEX_OVERVIEW.exactLookup({id,mode:'shiny'},h.scope),null);
 }
 assert.equal(h.reads.length,0);assert.equal(h.remembered(),0);
 h.api.restore(null,[249,682,377,479],648);assert.deepEqual([...h.api.recent],[682,479]);assert.equal(h.api.savedQuery,null);
 assert.ok(c.PCG_DEX_OVERVIEW.exactLookup({id:479,mode:'shiny',regionLocked:true},h.scope)?.regionLocked);
 assert.ok(c.PCG_ENCOUNTERS.hasRoadSource(47901));assert.ok(!c.PCG_ENCOUNTERS.hasRoadSource(66604));assert.ok(!c.PCG_ENCOUNTERS.hasRoadSource(66613));
 assert.equal(c.PCG_DEX_OVERVIEW.exactLookup({id:66604,mode:'shiny'},h.scope),null);assert.equal(c.PCG_DEX_OVERVIEW.exactLookup({id:66613,mode:'shiny'},h.scope),null);
 assert.equal(c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch()({record:{id:249,scope:h.scope,fixedTarget:true,needsNext:true},scope:h.scope}),null);
});

test('精确目标：点名称仅展开详情，明确追踪按钮才绑定执行，成本与距离在折叠外仍可看',()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);
 h.setSave({...h.snapshot(),mons:[]});h.tick();
 const input=get('road-search');input.value='25';input.oninput({target:input});get('road-find').onclick();h.tick();
 const html=get('road-target-results').innerHTML;
 assert.match(html,/<details class="pc-quick-details"><summary[^>]*aria-label="查看皮卡丘路线详情"/);
 assert.doesNotMatch(html.match(/<details class="pc-quick-details">[\s\S]*?<\/details>/)?.[0]||'',/<button|data-id=/);
 assert.match(html,/<\/details>[\s\S]*?无需额外用果[\s\S]*?<button type="button" class="pc-row pc-quick-start" data-id="25"/);
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
});

test('首屏推荐仅一个已核对的形态，详情与返回不启动，明确点击只授权单只',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id),button={};
 get('road-pick-card').querySelector=s=>s==='.pc-quick-start'?button:null;
 await new Promise(setImmediate);get('panel').hidden=false;get('tab-road').onclick();h.tick();
 assert.equal(get('road-pick').hidden,false);const markup=get('road-pick-card').innerHTML;
 assert.match(markup,/无需额外用果/);assert.match(markup,/追踪这只/);
 assert.equal((markup.match(/class="pc-quick-start"|class="pc-row pc-quick-start"/g)||[]).length,1);
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);assert.equal(get('road-pick-card').onclick,undefined);
 const before=h.snapshot(),id=Number(markup.match(/data-id="(\d+)"/)[1]);button.onclick();h.tick();
 assert.equal(get('auto-track').checked,true);assert.equal(get('road-task-actions').dataset.mode,'fixed');
 assert.match(get('track').innerHTML,new RegExp(h.ctx.PC_DATA[id].n));assert.equal(get('road-pick').hidden,true);
 assert.deepEqual(h.snapshot().items,before.items);assert.deepEqual(h.actions,[]);
});

test('已显示的旧推荐在切号后不可开始；没有可达路线不展示启动按钮',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id),button={};get('road-pick-card').querySelector=()=>button;
 await new Promise(setImmediate);get('panel').hidden=false;get('tab-road').onclick();h.tick();const stale=button.onclick;
 assert.equal(typeof stale,'function');let live=h.snapshot();h.setSave({...live,trainer:{...live.trainer,id:'other-account'}});
 stale();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 h.unavailable();h.tick();await new Promise(setImmediate);h.tick();
 assert.doesNotMatch(get('road-pick-card').innerHTML,/pc-quick-start/);assert.deepEqual(h.actions,[]);
});

test('实际首页推荐与高级名称/稀有度筛选隔离，恢复首页后仍一次明确启动单只',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id),btn={};let clicks=0;const click=node=>{clicks++;node.onclick();};
 get('road-pick-card').querySelector=()=>btn;
 await new Promise(setImmediate);get('panel').hidden=false;click(get('tab-road'));h.tick();
 const first=get('road-pick-card').innerHTML,id=Number(first.match(/data-id="(\d+)"/)[1]),before=h.snapshot();
 click(get('road-browse-all'));const search=get('road-browse-search');search.value='无法匹配的旧名称';search.oninput({target:search});get('road-rarity').onchange({target:{value:'rare'}});
 assert.equal(get('list').rows.filter(r=>!r.disabled).length,0);
 // 同一浏览/任务状态机切回首页，不清除列表筛选。
 click(get('road-browser-back'));h.tick();
 assert.equal(get('road-pick').hidden,false);assert.equal(get('road-pick-card').innerHTML,first);assert.equal(clicks,3);
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);assert.deepEqual(h.snapshot(),before);
 const previous=clicks;click(btn);h.tick();assert.equal(clicks-previous,1,'看到推荐至授权只点一次');
 assert.equal(get('auto-track').checked,true);assert.equal(get('road-task-actions').dataset.mode,'fixed');assert.match(get('track').innerHTML,new RegExp(h.ctx.PC_DATA[id].n));
 assert.deepEqual(h.snapshot().items,before.items);assert.deepEqual(h.actions,[]);
});

test('首页推荐尊重明确追踪偏好且拒绝陈旧按钮，手动全角编号仍可精确预览',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id),btn={};get('road-pick-card').querySelector=()=>btn;
 await new Promise(setImmediate);get('panel').hidden=false;get('tab-road').onclick();h.tick();
 const original=Number(get('road-pick-card').innerHTML.match(/data-id="(\d+)"/)[1]),stale=btn.onclick;
 const preferred=original===25?10:25;get('road-auto-name').oninput({target:{value:h.ctx.PC_DATA[preferred].n}});h.tick();
 assert.match(get('road-pick-card').innerHTML,new RegExp('data-id="'+preferred+'"'));
 stale();h.tick();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 get('road-auto-name').oninput({target:{value:'无匹配名称'}});h.tick();
 assert.doesNotMatch(get('road-pick-card').innerHTML,/pc-quick-start/);
 const input=get('road-search');input.value='＃２５';input.oninput({target:input});
 assert.equal(get('road-pick').hidden,true);
 let clicks=0;const click=node=>{clicks++;node.onclick();};click(get('road-find'));h.tick();
 const row=get('road-target-results').rows.find(r=>r.dataset.id==='25'&&!r.disabled);assert.ok(row,'手动查找不受自动名称限制');
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 click(row);h.tick();assert.equal(clicks,2,'输入准确编号后一次查找、一次明确追踪');
 assert.match(get('track').innerHTML,/皮卡丘/);assert.equal(get('road-task-actions').dataset.mode,'fixed');
 click(get('road-task-pause'));h.tick();assert.equal(get('auto-track').checked,false);
 click(get('road-task-pause'));h.tick();assert.equal(clicks,4);assert.equal(get('auto-track').checked,true);assert.deepEqual(h.actions,[]);
});

test('推荐只展示可达的确定形态，尊重补加成/未登记/全部范围与额外果限制',()=>{
 const ctx=load(),inventory=ctx.PCG_SHINY_INVENTORY.create(save()),pick=(r,b,s,f)=>ctx.PCG_ROAD_DISPLAY_PLAN.recommendedRow(r,b,s,f,inventory),base=100,rows=[
  {...route(1,200),collection:{registered:false},shinyBonusGain:0},
  {...route(10,200),collection:{registered:true,gain:0},shinyBonusGain:0},
  {...route(25,200),collection:{registered:false},shinyBonusGain:1},
 ];
 assert.equal(pick(rows,base,'bonus',{}).id,25);
 assert.equal(pick(rows.slice(0,2),base,'bonus',{}),undefined);
 assert.equal(pick(rows.slice(0,2),base,'missing',{}).id,1);
 assert.equal(pick(rows.slice(1,2),base,'all',{}).id,10);
 assert.equal(pick([{...rows[2],captureOutcome:{state:'catch',dependency:'capture-fruit'}}],base,'bonus',{}),undefined);
 assert.equal(pick([{...route(25,200,.25),collection:{registered:false},shinyBonusGain:1}],base,'bonus',{}),undefined);
 assert.equal(pick(rows,201,'all',{}),undefined);
});

test('下一闪点只读失败：保留精确目标和本 K，有退避地复核，不提前扫描后一个点',()=>{
 const c=load(),base=201,scope='fixture',record={id:25,K:200,scope,lastBase:201,fixedTarget:true,needsNext:true};
 let now=10000,failing=true,calls=[];
 const search=c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch(()=>now),scan={merged:[300,400].map(k=>({gap:k-base,tier:0}))};
 const input={record,scope,base,scan,contextKey:'same',odds:{next:x=>x.merged[0],eligible:()=>true},routeFor:h=>{
   const k=base+h.gap;calls.push(k);if(failing)throw Error('temporary data gap');return {species:[route(25,k)]};},enrich:r=>r};
 assert.equal(search(input).waiting,true);assert.deepEqual(calls,[300]);
 for(let i=0;i<7;i++)assert.equal(search(input).waiting,true);assert.deepEqual(calls,[300]);
 now+=1000;assert.equal(search(input).waiting,true);assert.deepEqual(calls,[300,300]);failing=false;
 now+=1999;assert.equal(search(input).waiting,true);now++;
 assert.equal(search(input).K,300);assert.equal(search(input).K,300,'接手成功前不能跳过这个合法 K');
 for(const fields of [{scope:'other'},{base:199},{record:{...record,paused:'手动暂停'}},{record:{...record,entered:true}},{record:{...record,armed:true}}]){
   const n=calls.length;assert.equal(search({...input,...fields}),null);assert.equal(calls.length,n);
 }
 assert.equal(record.needsNext,true);assert.equal(record.K,200);
});
test('固定目标主入口：临时路线缺失不改已授权开关，库存未就绪不跳过同一 K，恢复后才接续',async()=>{
 let reads=0,fail=true;
 const ctx=load(),scope=ctx.PCG_BERRIES.scope(save({})),key='pcg.roadPreferences.v1.'+scope;
 const data={[key]:{autoTrack:true,roadMode:'fixed',reservation:{id:25,K:150,base:100,lastBase:100,tier:0,scope,keys:[],oneTimeTrack:true,
   fixedTarget:true,needsNext:true,goal:2,count:1,before:[]}}};
 const h=boot({clock:true,storage:{get:async k=>({[k]:plain(data[k]??null)}),set:async v=>Object.assign(data,plain(v))},setup(c){
   const make=c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch;
   c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch=()=>{const find=make();return options=>find({...options,routeFor:hit=>{
     reads++;if(fail)throw Error('fixture: route data pending');return options.routeFor(hit);
   }});};
 }});
 const get=id=>h.elements.get('pc-'+id);h.setSave({...h.snapshot(),wildN:155,mons:null});await new Promise(setImmediate);h.tick();
 assert.ok(reads>0);assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/路线暂未读全/);
 const startReads=reads;for(let i=0;i<4;i++)h.tick();assert.equal(reads,startReads);assert.deepEqual(h.actions,[]);
 fail=false;h.advance(30000);h.tick();assert.match(get('track').innerHTML,/同目标闪点 K 200.*库存/);
 assert.equal(data[key].reservation.K,150);assert.equal(data[key].reservation.count,1);
 h.setSave({...h.snapshot(),mons:[]});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,true);assert.equal(data[key].reservation.K,200);
 assert.equal(data[key].reservation.id,25);assert.equal(data[key].reservation.count,1);assert.equal(data[key].reservation.needsNext,false);
 assert.deepEqual(h.actions,[],'离临界进图还远，只重建同目标计划');
});

test('固定路闪主入口：临时关闭游戏捕获后保留原K，不跳点、不消耗；恢复条件自动重建原路线',async()=>{
 let captureOn=true;
 const ctx=load(),scope=ctx.PCG_BERRIES.scope(save({})),key='pcg.roadPreferences.v1.'+scope,data={};
 const h=boot({storage:{get:async k=>({[k]:plain(data[k]??null)}),set:async v=>Object.assign(data,plain(v))},setup(c){
   c.PCG_ROAD_SHINY.wildRoll=()=>0;
   c.PCG_CAPTURE_OUTCOME.evaluate=()=>captureOn?{state:'catch',label:'可捕获',weight:1}:{state:'unknown',label:'捕获已关闭',weight:0};
 }});
 const get=id=>h.elements.get('pc-'+id);h.setSave({...h.snapshot(),buffs:{},mons:[]});await new Promise(setImmediate);h.tick();
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 get('road-target-results').rows.find(r=>r.dataset.id==='25').onclick();h.tick();await new Promise(setImmediate);
 assert.equal(data[key].reservation.K,200);assert.equal(get('auto-track').checked,true);
 captureOn=false;h.setSave({...h.snapshot(),wildN:110,adv:{...h.snapshot().adv,capture:false}});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(data[key].reservation.K,200);assert.equal(data[key].reservation.needsNext,false);assert.equal(get('auto-track').checked,true);assert.match(get('track').innerHTML,/皮卡丘/);
 assert.deepEqual(h.actions,[]);
 captureOn=true;h.setSave({...h.snapshot(),wildN:111,adv:{...h.snapshot().adv,capture:true}});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(data[key].reservation.K,200);assert.equal(data[key].reservation.needsNext,false);assert.equal(get('auto-track').checked,true);
 assert.ok(h.selected().includes('25'));assert.deepEqual(h.actions,[]);
});

test('未进图原K过期：实际入包记录短暂缺失只等核对；原生证据恢复才续查，不算捕获',()=>{
 const h=reservationFixture(2);assert.ok(h.select());h.set({wildN:201});
 const present=h.ctx.PCG_NATIVE_NAVIGATION.evidence;h.ctx.PCG_NATIVE_NAVIGATION.evidence=()=>null;
 h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),false);
 assert.equal(h.api.plan.state,'holding');assert.ok(!h.api.record.paused);assert.equal(h.api.record.K,200);assert.equal(h.api.record.needsNext,false);
 h.ctx.PCG_NATIVE_NAVIGATION.evidence=present;h.api.evaluate(h.current(),{},null);
 assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),true);assert.equal(h.api.record.count,0);assert.equal(h.api.record.needsNext,true);
});

test('原K等待重建不撤销已提交、结果未知、来源回退或账号切换',()=>{
 for(const cause of ['armed','entered','restarted','landingRecoveryUsed','failure','account','rollback']){
   const h=reservationFixture(2);const state=h.current(),row=route(h.id,h.K);
   assert.equal(h.api.activateOrdinary(row,h.K,'ctx',0,state,state.wildN,()=>true,true,true,2),true);
   let track={...row,scope:h.scope};
   if(['armed','entered'].includes(cause))h.api.record[cause]=true;
   else if(cause==='account')h.set({trainer:{...state.trainer,id:'other-account'}});
   else if(cause==='rollback')h.set({wildN:state.wildN-1});
   else track[cause]=true;
   assert.equal(h.api.holdCurrent(h.current(),track,h.current().wildN),false,cause);
   assert.equal(h.api.record.K,h.K);assert.equal(h.api.record.needsNext,false);assert.equal(h.api.installed,true);
 }
});

test('新一轮闪点的未知投球判定不推进游标；捕获偏好变化后重新核对最近K',()=>{
 const c=load(),base=201,scope='fixture',record={id:25,K:200,scope,lastBase:201,fixedTarget:true,needsNext:true};
 let outcome='unknown',calls=[];const search=c.PCG_ROAD_DISPLAY_PLAN.createFixedSearch(()=>10000);
 const input={record,scope,base,scan:{merged:[300,400].map(k=>({gap:k-base,tier:0}))},odds:{next:x=>x.merged[0],eligible:()=>true},contextKey:'捕获关闭',routeFor:h=>{
   const k=base+h.gap;calls.push(k);return{species:[route(25,k)]};},enrich:r=>({...r,captureOutcome:{state:outcome}})};
 assert.match(search(input).reason,/投球条件待核实/);assert.equal(search(input).waiting,true);assert.deepEqual(calls,[300]);
 outcome='catch';assert.equal(search({...input,contextKey:'捕获开启'}).K,300);assert.deepEqual(calls,[300,300]);
});

test('定向执行即使已安装普通无果路线，也必须与预约绝对K和形态一致',()=>{
 const h=reservationFixture(2),state=h.current(),row=route(h.id,h.K);
 assert.equal(h.api.activateOrdinary(row,h.K,'ctx',0,state,state.wildN,()=>true,true,true,2),true);
 const track={...row,scope:h.scope};assert.equal(h.api.canRun(state,track),true);
 assert.equal(h.api.canRun(state,{...track,K:h.K+1}),false);assert.equal(h.api.canRun(state,{...track,id:67002}),false);
 assert.equal(h.api.canRun(state,null),false);
});

test('默认隐藏未知和脱球，开启后折叠只读；失效定向目标仅保留原预约，条件恢复再安装原路线', () => {
  const h = require('./hud-selection-fixture.cjs').legacyBoot(), ctx = h.ctx;
  ctx.PCG_ROAD_SHINY.wildRoll = () => 0;
  h.elements.get('pc-auto-track').onchange({ target: { checked: false } });
  h.elements.get('pc-list').rows.find(r => r.dataset.id === '1').onclick();
  ctx.PCG_CAPTURE_OUTCOME.evaluate = (s, row) => ({ state: row.id === 1 ? 'flee' : row.id === 25 ? 'unknown' : 'catch', label: row.id === 1 ? '会脱球' : row.id === 25 ? '待核对' : '可捕获', weight: row.id === 10 ? 1 : 0 });
  h.tick();
  const card = () => h.elements.get('pc-track').innerHTML;
  assert.match(card(), /data-target-id="1".*目标 K 200/);
  assert.equal(h.elements.get('pc-auto-track').checked, true);
  assert.deepEqual(h.selected(), [], '失效的旧执行路线已卸下，原目标仍在任务卡');
  assert.deepEqual(h.elements.get('pc-list').rows.map(r => r.dataset.id).sort(), ['10']);
  h.elements.get('pc-show-all').onchange({ target: { checked: true } });
  assert.deepEqual(h.elements.get('pc-list').rows.map(r => r.dataset.id).sort(), ['1', '10', '25']);
  for (const id of ['1','25']) assert.ok(h.elements.get('pc-list').rows.find(r=>r.dataset.id===id).disabled);
  assert.match(h.elements.get('pc-list').innerHTML,/暂不可追踪（2）/);
  assert.match(card(), /data-target-id="1".*目标 K 200/);
  assert.deepEqual(h.selected(), []);
  assert.deepEqual(h.actions, []);
  // 真正恢复捕获条件后，只安装原 K、原形态，不能以列表里的绿毛虫替代。
  ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state:'catch', label:'可捕获', weight:1 });
  h.setSave({...h.snapshot(),wildN:101,buffs:{},mons:[]});h.tick();h.tick();
  assert.match(card(), /data-target-id="1".*目标 K 200/);
  assert.deepEqual(h.selected(), ['1']);
  assert.deepEqual(h.actions, []);
});

async function familyHud(initial=.3) {
  const weights=[{id:704,probability:(1-initial)*.8},{id:705,probability:initial},{id:706,probability:(1-initial)*.2}];
  let blocked=false;
  const h=boot({setup(ctx){
    ctx.PCG_ROUTING.build=(_s,_base,k)=>weights.map(({id,probability})=>({...route(id,k,probability),name:ctx.PC_DATA[id].n}));
    const before=ctx.PCG_ENCOUNTERS.create;
    ctx.PCG_ENCOUNTERS.create=s=>({...before(s),predict:()=>({candidates:weights})});
    ctx.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:blocked&&row.id===705?'flee':'catch',weight:1,label:'合成投球判定'});
  }});
  const get=id=>h.elements.get('pc-'+id);
  await new Promise(setImmediate);h.tick();get('road-browse-all').onclick();h.tick();
  return {h,get,block:()=>{blocked=true;},change:p=>{weights[1].probability=p;weights[0].probability=(1-p)*.8;weights[2].probability=(1-p)*.2;}};
}
test('黏美儿：直接从全部候选点名锁定 705，不用搜索或开启随机模式',async()=>{
  const {h,get}=await familyHud(),row=get('list').rows.find(x=>x.dataset.id==='705');assert.ok(row&&!row.disabled);
  assert.equal(get('auto-track').checked,false);row.onclick();h.tick();
  assert.equal(get('auto-track').checked,true,get('selection-note').textContent);
  assert.match(get('track').innerHTML,/黏美儿/);assert.deepEqual(h.selected(),['705']);
  assert.equal(get('road-search').value||'','');assert.deepEqual(h.actions,[]);
});
test('黏美儿：旧候选的投球条件改变或换账号，点击不能启动或消耗',async()=>{
  for(const why of ['ball','account']){
    const {h,get,block}=await familyHud(),row=get('list').rows.find(x=>x.dataset.id==='705');assert.ok(row&&!row.disabled);
    if(why==='ball')block();else{const s=h.snapshot();h.setSave({...s,trainer:{...s.trainer,id:'other'}});}
    row.onclick();h.tick();assert.equal(get('auto-track').checked,false);assert.deepEqual(h.selected(),[]);assert.deepEqual(h.actions,[]);
  }
});
test('实际遭遇计算：K48977 两条原生路线的黏美儿阶段概率不同，只承认目标入包',()=>{
  const now=Date.UTC(2026,11,29,12),K=48977,base=48962;
  class TestDay extends Date{static now(){return now;}getHours(){return this.getUTCHours();}getFullYear(){return this.getUTCFullYear();}getMonth(){return this.getUTCMonth();}getDate(){return this.getUTCDate();}}
  const c=load({Date:TestDay}),s=save({wildN:base,items:{},mons:[],buffs:{capture:{key:'golden-razz-berry',until:now+3600000}},adv:{chapter:0,unlocked:101,gifts:{},badges:[],capture:{on:true,shiny:true}}});
  const e=c.PCG_ENCOUNTERS.create(s,now),od=c.PCG_ACTUAL_ODDS.create(s,now),tier=c.PCG_ROAD_SHINY.tierOf(c.PCG_ROAD_SHINY.wildRoll(s,K));
  assert.equal(tier,0);const r=c.PCG_ROUTING.build(s,base,K,e,ch=>od.eligible(ch,tier)).find(x=>x.id===705);
  assert.equal(r.name,'黏美儿');assert.equal(r.chId,94);assert.equal(r.entryK,48967);
  assert.equal(r.probability,14/19);assert.ok(r.routes.some(x=>x.chId===91&&x.probability===5/19));
  const capture=c.PCG_CAPTURE_OUTCOME.evaluate(s,r,K,od),ui=c.PCG_HUD_UI.candidate({...r,captureOutcome:capture},{chapter:'测试',need:5});
  assert.equal(capture.state,'catch');assert.match(ui,/遇到本形态 73.7%/);
  const track={id:705,K,scope:c.PCG_BERRIES.scope(s),captureBefore:c.PCG_CAPTURE_OUTCOME.snapshot(s,{id:705,K})};
  const sibling={id:706,wk:K,shiny:true,uid:'sibling'},final={...s,wildN:K+1,mons:[sibling]};
  c.PCG_CAPTURE_OUTCOME.observeEncounter(track,{...s,adv:{...s.adv,battle:{wk:K,enemies:[sibling]}}});
  assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(track,final).stop,true);assert.match(c.PCG_CAPTURE_OUTCOME.roundResult(track,final).text,/黏美龙（非目标）/);
  assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult({...track,actualEncounter:null},{...final,mons:[]}).stop,true);
  assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(track,{...final,mons:[{...sibling,id:705,wk:K-1}]}).stop,true);
  assert.equal(c.PCG_CAPTURE_OUTCOME.roundResult(track,{...final,mons:[{id:705,shiny:true,wk:K,uid:'new-target'}]}).stop,false);
});
test('确切查询的随机需果候选在无果方案前只展示试算，不扩大自动补图鉴选择',()=>{
  const h=browserFixture(k=>k===500?[route(705,k)]:[],k=>k===200?[{track:route(705,k,.3),keys:['enigma-berry'] }]:[]);
  h.api.selectExact(705,h.scope);h.timers.shift()?.();
  assert.equal(h.result().view.K,500);assert.equal(h.result().allowRandom,false);
  h.get('pc-road-query-fruit').onclick();assert.equal(h.result().view.K,200);assert.equal(h.result().allowRandom,true);
  h.get('pc-road-query-direct').onclick();assert.equal(h.result().allowRandom,false);
});

test('同一已有预约点选概率路线只更新该物种的意图，不清空基线或重置回执',()=>{
 const h=reservationFixture();assert.ok(h.select());const record=h.api.record,before=plain(record.before);
 const proposal={...route(h.id,h.K,.25),scope:h.scope,tier:0,keys:['enigma-berry'],fixedTarget:true,allowRandom:true};
 record.armed=true;assert.ok(h.api.select(proposal,h.current(),h.current().wildN));assert.equal(record.allowRandom,false);
 record.armed=false;assert.ok(h.api.select(proposal,h.current(),h.current().wildN));assert.equal(record.allowRandom,true);
 assert.equal(h.api.record,record);assert.deepEqual(plain(record.before),before);assert.deepEqual(plain(record.keys),['enigma-berry']);assert.equal(record.count,0);
});

test('无果名单点击：已明确接受概率则实时重算，不因阶段概率变化反复让玩家确认',async()=>{
 for(const [before,after,allowed] of [[.3,.25,true],[.3,1,true],[.3,0,false],[1,.25,false]]){
   const {h,get,change}=await familyHud(before),row=get('list').rows.find(x=>x.dataset.id==='705');assert.ok(row&&!row.disabled);
   change(after);row.onclick();h.tick();assert.equal(get('auto-track').checked,allowed,`${before}→${after}:`+get('selection-note').textContent);
   assert.deepEqual(h.selected(),allowed?['705']:[]);assert.deepEqual(h.actions,[]);
 }
});
test('仅限原授权用果：同精度浮点误差或更好的阶段机会不阻断，显著变差、可能落空或无效数值须重选',()=>{
 const {acceptsManualChance:ok}=load().PCG_ROAD_DISPLAY_PLAN;
 for(const after of [.2999999999999999,.3001,.4,1])assert.equal(ok(.3,after,true),true);
 for(const after of [.2,0,NaN,Infinity,1.1])assert.equal(ok(.3,after,true),false);
 assert.equal(ok(1,.9999999999,true),false);assert.equal(ok(.3,.2,false),true);
});

test('已经安装但从未提交的固定目标错过K，核对入包后继续同形态；已提交或实遇待确认不自动跳过',()=>{
 for(const reason of ['missed','armed','entered','observed','unknown']){
  const h=reservationFixture(2),row=route(h.id,h.K);
  assert.equal(h.api.activateOrdinary(row,h.K,'ctx',0,h.current(),100,()=>true,true,true,2),true);
  const t={id:h.id,K:h.K,scope:h.scope,lastBase:100};
  if(reason==='armed'||reason==='entered')h.api.record[reason]=true;
  if(reason==='observed')t.actualEncounter={id:h.id,K:h.K};
  if(reason==='unknown')h.ctx.PCG_NATIVE_NAVIGATION.evidence=()=>null;
  h.set({wildN:201});
  if(['armed','entered','observed'].includes(reason)){assert.equal(h.api.releaseMissedUnentered(h.current(),t,201),false);continue;}
  assert.equal(h.api.releaseMissedUnentered(h.current(),t,201),true);
  h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),reason==='missed');
  assert.equal(h.api.record.id,h.id);assert.equal(h.api.record.count,0);
 }
});

test('已暂停的未提交来源异常：主界面继续按钮直接核对原K与指定物种，无需取消再搜',async()=>{
 const ctx=load(),scope=ctx.PCG_BERRIES.scope(save({})),key='pcg.roadPreferences.v1.'+scope,data={};let realRecheck,fail=true;
 const h=boot({paddingVerified:true,storage:{get:async k=>({[k]:plain(data[k]??null)}),set:async v=>Object.assign(data,plain(v))},setup(c){
  realRecheck=c.PCG_TRACKING_CONTROLLER.recheck;
  c.PCG_TRACKING_CONTROLLER.recheck=(t,r)=>fail?{kind:'unsafe',save:r()}:realRecheck(t,r);
 }});
 const get=id=>h.elements.get('pc-'+id);const s=h.snapshot();
 h.setSave({...s,accountRevision:1,adv:{...s.adv,node:1,runs:10,nodes:Array(10).fill({type:'wild'}),paddingRuleVerified:true}});
 await new Promise(setImmediate);h.tick();
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 get('road-target-results').rows.find(r=>r.dataset.id==='25').onclick();h.tick();await new Promise(setImmediate);
 const K=data[key].reservation.K;
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,node:0}});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,false);
 assert.equal(get('road-task-pause').textContent,'重新核对并继续');
 fail=false;get('road-task-pause').onclick();h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,true);assert.equal(data[key].reservation.K,K);assert.equal(data[key].reservation.id,25);assert.equal(data[key].reservation.paused,'');
 assert.deepEqual(h.actions,[]);
});

test('隐藏返回或换背包：旧账号指定目标不能显示/执行于新背包，已停止配置仍不启动',async()=>{
 const h=boot(),get=id=>h.elements.get('pc-'+id);await new Promise(setImmediate);h.tick();
 get('road-search').value='25';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 get('road-target-results').rows.find(r=>r.dataset.id==='25').onclick();h.tick();await new Promise(setImmediate);
 assert.match(get('track').innerHTML,/皮卡丘/);assert.equal(get('auto-track').checked,true);
 const before=h.snapshot();h.document.hidden=true;h.lifecycle('visibilitychange');
 h.setSave({...before,trainer:{...before.trainer,id:'different-account'},wildN:197});
 h.document.hidden=false;h.lifecycle('visibilitychange');await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 assert.doesNotMatch(get('track').innerHTML,/皮卡丘/);
});

test('真实UI 普通刷新恢复已授权精确目标；停止保存并读回后再次刷新不复启',async()=>{
 const data={},storage={get:async k=>({[k]:plain(data[k]??null)}),set:async v=>Object.assign(data,plain(v))};
 const first=boot({storage}),get=(h,id)=>h.elements.get('pc-'+id);
 await new Promise(setImmediate);first.tick();
 get(first,'road-search').value='25';get(first,'road-search').oninput({target:get(first,'road-search')});get(first,'road-find').onclick();first.tick();
 get(first,'road-target-results').rows.find(r=>r.dataset.id==='25').onclick();first.tick();await new Promise(setImmediate);
 const key='pcg.roadPreferences.v1.'+first.ctx.PCG_BERRIES.scope(first.snapshot()),record=data[key].reservation;
 assert.equal(record.id,25);assert.equal(data[key].autoTrack,true);
 const restored=boot({storage});restored.setSave(first.snapshot());await new Promise(setImmediate);restored.tick();await new Promise(setImmediate);restored.tick();
 assert.equal(get(restored,'auto-track').checked,true);assert.match(get(restored,'track').innerHTML,/皮卡丘/);assert.equal(data[key].reservation.K,record.K);assert.deepEqual(restored.actions,[]);
 get(restored,'road-task-stop').onclick();await new Promise(setImmediate);restored.tick();assert.equal(data[key].autoTrack,false);
 const stopped=boot({storage});stopped.setSave(first.snapshot());await new Promise(setImmediate);stopped.tick();
 assert.equal(get(stopped,'auto-track').checked,false);assert.deepEqual(stopped.actions,[]);
});

test('队列精确K过期：回执确认未捕获时暂停保留，不转入固定形态下一K',()=>{
 const h=reservationFixture(1);assert.ok(h.select());h.api.record.queueExact=true;
 h.set({wildN:201});h.api.evaluate(h.current(),{},null);
 assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),false);
 assert.match(h.api.record.paused,/队列原K已过/);assert.equal(h.api.record.needsNext,false);
 assert.equal(h.api.record.K,200);assert.equal(h.api.awaitNext(),false);
 assert.equal(h.api.advanceFixed(route(h.id,300),300,'ctx',0,h.current(),201,()=>true),false);
});

test('刷新恢复队列逐项果预算与精确K意图，历史错误续追状态不得迁移到新K',()=>{
 const h=reservationFixture(1);assert.ok(h.select());
 h.api.restore({...plain(h.api.record),queueExact:true,queueFruit:true,needsNext:true});
 assert.equal(h.api.record.queueExact,true);assert.equal(h.api.record.queueFruit,true);
 assert.equal(h.api.record.needsNext,false);
 h.set({wildN:201});h.api.evaluate(h.current(),{},null);assert.equal(h.api.advanceExpiredUninstalled(h.current(),null),false);
 assert.match(h.api.record.paused,/队列原K已过/);assert.equal(h.api.record.K,200);
});
