const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,save}=require('./helpers.cjs');
function ctx(){const c=load();vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../dex-overview.js'),'utf8'),c);return c;}
test('六区属性加成使用真实基础编号，未知图鉴多形态不重复加成',()=>{
 const c=ctx(),s=save({dex:{20101:{shiny:true,n:0},20102:{shiny:true,n:1},25:{shiny:true,n:0}},mons:[]});
 const m=c.PCG_DEX_OVERVIEW.project(s);assert.equal(m.rows.bonus.length,660);
 assert.deepEqual(Array.from(m.progress,p=>p.all),[146,94,125,91,138,66]);
 assert.equal(m.progress.find(p=>p.key==='johto').n,1);assert.equal(m.progress.find(p=>p.key==='kanto').n,1);
 assert.equal(m.rows.bonus.find(p=>p.id===201).registered,true);
 assert.equal(m.rows.ordinary.find(p=>p.id===20101).registered,false);assert.equal(m.rows.ordinary.find(p=>p.id===20102).registered,true);
 assert.equal(m.rows.forms.find(p=>p.id===20103).registered,false);assert.equal(m.rows.forms.find(p=>p.id===20103).noBonus,true);assert.ok(c.PCG_DEX_OVERVIEW.filter(m,{mode:'forms',stock:'noBonus'}).some(p=>p.id===20103));assert.equal(m.rows.forms.find(p=>p.id===90025).contribution,null);
 assert.equal(m.rows.forms.some(p=>p.id===90125),false);
});
test('库存仅当前账号且分普通/异色与实际分支，缺库存时不伪造需捕获',()=>{
 const c=ctx(),s=save({dex:{},mons:[{uid:'a',id:366,shiny:true},{uid:'b',id:67001,shiny:true},{uid:'c',id:25,shiny:false}]});
 const m=c.PCG_DEX_OVERVIEW.project(s), form=id=>m.rows.forms.find(p=>p.id===id), ord=id=>m.rows.ordinary.find(p=>p.id===id);
 assert.equal(form(366).stockState,'held');assert.equal(form(367).stockState,'evolve');assert.equal(form(368).stockState,'evolve');
 assert.equal(form(67101).stockState,'evolve');assert.equal(form(67102).stockState,'catch');
 assert.equal(ord(25).stockState,'held');assert.equal(form(25).stockState,'catch');
 const unknown=c.PCG_DEX_OVERVIEW.project(s,{...s,trainer:{id:'different',since:s.trainer.since}});
 assert.equal(unknown.rows.forms.find(r=>r.id===366).stockState,'unknown');
 const source=c.PCG_DEX_OVERVIEW.evolutionTarget(form(67101),m.scope);
 assert.equal(source.uid,'b');assert.equal(source.id,67001);assert.equal(source.shiny,true);
 assert.ok(form(67101).lookupIds.includes(66901)&&form(67101).lookupIds.includes(67001));assert.ok(!form(67101).lookupIds.includes(67002));
 assert.equal(c.PCG_DEX_OVERVIEW.lookup(form(67101),m.scope),null,'库存可进化不显示查候选');
 const q=c.PCG_DEX_OVERVIEW.lookup(form(67102),m.scope);assert.ok(q.ids.includes(67002)&&!q.ids.includes(67001));
 assert.equal(c.PCG_DEX_OVERVIEW.lookup(ord(25),m.scope),null);
 assert.ok(c.PCG_DEX_OVERVIEW.filter(m,{mode:'forms',region:'kalos',stock:'evolve',name:'花洁'}).some(p=>p.id===67101));
});
test('独立图鉴查找每次最多四个 K，精确前置/形态、不写偏好，账号变化清除',()=>{
 const c=ctx(),s=save(),scope=c.PCG_BERRIES.scope(s),el=new Map();
 const get=id=>{if(!el.has(id))el.set(id,{});return el.get(id);};let changes=0,remembered=0;
 const b=c.PCG_ROAD_DISPLAY_PLAN.browser({get,changed:()=>changes++,remember:()=>remembered++,visible:()=>false});
 const scan={merged:Array.from({length:10},(_,i)=>({gap:100*(i+1),tier:0}))},base=100,odds={next:x=>x.merged[0],eligible:()=>true};
 c.PCG_ROUTING.selectRoute=()=>true;let tested=[];
 const routeFor=hit=>{tested.push(hit.gap);return {species:[{id:hit.gap===600?67001:67002,chId:0,j:1,captureOutcome:{state:'catch'}}]};};
 const update=()=>b.update({base,scan,odds,K:200,scope,routeFor,enrich:x=>x,choose:browse=>({next:browse?.next||scan.merged[0],K:browse?.next?base+browse.next.gap:200}),includeNonBonusForms:false});
 b.lookup({scope,id:67101,name:'黄花',ids:[66901,67001,67101]});
 let r=update();assert.equal(r.lookup,true);assert.match(r.status,/本批未找到/);assert.ok(tested.length<=5);
 get('pc-road-find').onclick();r=update();assert.match(r.status,/已找到/);assert.equal(r.view.K,700);assert.equal(r.matches({id:67002}),false);assert.equal(remembered,0);
 b.restore(null);r=update();assert.equal(r.lookup,false);
});

test('图鉴未登记才能去进化，选择最近真实前置个体；已登记或在培育屋不可跳错个体',()=>{
 const c=ctx(),s=save({dex:{367:{shiny:true,n:0}},mons:[{uid:'base',id:366,shiny:true,level:30},{uid:'wrong',id:367,shiny:true,level:100}],pension:{mons:[{mon:{uid:'resident',id:67001,shiny:true,level:100}}]}});
 const api=c.PCG_DEX_OVERVIEW,m=api.project(s),row=id=>m.rows.forms.find(x=>x.id===id);
 assert.equal(api.evolutionTarget(row(367),m.scope),null);
 assert.equal(api.evolutionTarget(row(368),m.scope).uid,'base');
 assert.equal(api.evolutionTarget(row(67101),m.scope),null);
 assert.equal(row(67101).stockState,'evolve');
 assert.equal(api.lookup(row(67101),m.scope),null);
 assert.ok(!api.filter(m,{mode:'forms',stock:'evolve'}).some(x=>x.id===367));
});
test('图鉴页面状态筛选仅四个选项，未登记默认、库存标签行内，不重复列筛选；查找按钮样式明确',()=>{
 const c=ctx(),markup=c.PCG_HUD_UI.markup,stock=markup.match(/id="pc-dex-stock">([\s\S]*?)<\/select>/)[1];
 assert.equal((stock.match(/<option /g)||[]).length,4);
 assert.match(stock,/value="missing" selected/);assert.match(stock,/value="evolve"/);
 assert.doesNotMatch(stock,/value="(?:held|catch|unknown|noBonus)"/);
 assert.ok(markup.indexOf('id="pc-dex-prev"')<markup.indexOf('id="pc-dex-rows"'),'分页在列表前可直接操作');
});

test('实际图鉴UI缺项的去进化按钮打开正确前置，已登记的迟到点击不执行',()=>{
 const c=ctx(),api=c.PCG_DEX_OVERVIEW,els=new Map(),actions=[];
 let snapshot=save({dex:{},mons:[{uid:'x',id:366,level:35,shiny:true},{uid:'wrong',id:367,level:99,shiny:true}]});
 const get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 c.PCG_SAVE.read=()=>snapshot;c.PCG_NATIVE_NAVIGATION.read=()=>snapshot;
 c.PCG_NATIVE_NAVIGATION.openDexMon=q=>{actions.push(q);return {ok:true};};
 let collapsed=0;const ui=api.connect(get,()=>assert.fail('去进化不得跳路闪'),{lookup:()=>assert.fail('不查候选')},{opened:()=>collapsed++});
 get('pc-dex-mode').value='forms';get('pc-dex-region').value='all';get('pc-dex-stock').value='evolve';get('pc-dex-search').value='368';
 ui.pulse();assert.match(get('pc-dex-rows').innerHTML,/data-dex-evolve="368">查看进化/);assert.match(get('pc-dex-rows').innerHTML,/道具进化/);assert.match(get('pc-dex-rows').innerHTML,/\/assets\/pokemon\/art\/shiny\/still\/368\.png/);assert.doesNotMatch(get('pc-dex-rows').innerHTML,/查候选/);
 get('pc-dex-rows').onclick({target:{dataset:{dexEvolve:'368'}}});
 assert.equal(actions.length,1);assert.equal(actions[0].uid,'x');assert.equal(collapsed,1);
 snapshot={...snapshot,dex:{368:{shiny:true,n:0}}};get('pc-dex-rows').onclick({target:{dataset:{dexEvolve:'368'}}});assert.equal(actions.length,1);
 ui.pulse();assert.doesNotMatch(get('pc-dex-rows').innerHTML,/去进化/);
});

test('顽皮熊猫 Lv.22 的闪光库存可补霸道熊猫，但明确显示 Lv.32 夜间以及培养入口，兼容旧名搜索',()=>{
 const c=ctx(),api=c.PCG_DEX_OVERVIEW,els=new Map(),actions=[];
 let snapshot=save({dex:{674:{shiny:true,n:1}},mons:[{uid:'pancham-shiny',id:674,level:22,shiny:true},{uid:'other',id:674,level:50,shiny:false}]});
 const get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 c.PCG_SAVE.read=()=>snapshot;c.PCG_NATIVE_NAVIGATION.read=()=>snapshot;
 c.PCG_NATIVE_NAVIGATION.openDexMon=q=>{actions.push(q);return {ok:true};};
 const ui=api.connect(get,()=>assert.fail('不切路闪'),{lookup:()=>assert.fail('不查候选')});
 get('pc-dex-mode').value='forms';get('pc-dex-region').value='all';get('pc-dex-stock').value='evolve';get('pc-dex-search').value='流氓熊猫';
 ui.pulse();let html=get('pc-dex-rows').innerHTML;
 assert.match(html,/霸道熊猫/);assert.match(html,/库存待培养/);assert.match(html,/Lv.22 → Lv.32 · 夜间/);assert.match(html,/data-dex-evolve="675">去培养/);
 get('pc-dex-rows').onclick({target:{dataset:{dexEvolve:'675'}}});assert.equal(actions[0].uid,'pancham-shiny');
 snapshot={...snapshot,mons:[{...snapshot.mons[0],level:32},snapshot.mons[1]]};ui.pulse();html=get('pc-dex-rows').innerHTML;
 assert.match(html,/夜间/);assert.doesNotMatch(html,/库存待培养|去培养/);assert.match(html,/data-dex-evolve="675">查看进化/);
});

test('库存可进化可搜索真实持有前置名称及编号，找到芳香精并打开准确粉香香，不误混普通或已登记',()=>{
 const c=ctx(),api=c.PCG_DEX_OVERVIEW,els=new Map(),actions=[];
 let snapshot=save({dex:{682:{shiny:true,n:1}},mons:[{uid:'spritzee-shiny',id:682,level:94,shiny:true},{uid:'normal',id:682,level:100,shiny:false}]});
 const scope=c.PCG_BERRIES.scope(snapshot),model=api.project(snapshot);
 for(const q of ['粉','粉香香','682','芳香精','683'])assert.equal(api.filter(model,{mode:'bonus',stock:'evolve',name:q}).some(x=>x.id===683),true,q);
 assert.ok(!api.filter(model,{mode:'bonus',stock:'missing',name:'粉香香'}).some(x=>x.id===683));
 const get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 c.PCG_SAVE.read=()=>snapshot;c.PCG_NATIVE_NAVIGATION.read=()=>snapshot;c.PCG_NATIVE_NAVIGATION.openDexMon=q=>{actions.push(q);return {ok:true};};
 const ui=api.connect(get,()=>assert.fail('不切路闪'),{lookup:()=>assert.fail('不查候选')});
 get('pc-dex-mode').value='bonus';get('pc-dex-region').value='all';get('pc-dex-stock').value='evolve';get('pc-dex-search').value='粉';
 ui.pulse();const html=get('pc-dex-rows').innerHTML;assert.match(html,/芳香精/);assert.match(html,/由 粉香香/);assert.match(html,/道具进化/);
 get('pc-dex-rows').onclick({target:{dataset:{dexEvolve:'683'}}});assert.equal(actions.length,1);assert.equal(actions[0].uid,'spritzee-shiny');assert.equal(actions[0].scope,scope);
 snapshot={...snapshot,dex:{...snapshot.dex,683:{shiny:true,n:1}}};get('pc-dex-rows').onclick({target:{dataset:{dexEvolve:'683'}}});assert.equal(actions.length,1);ui.pulse();assert.doesNotMatch(get('pc-dex-rows').innerHTML,/芳香精/);
});

test('各地区登记与属性加成始终位于图鉴查询前，无折叠开关',()=>{
 const hud=fs.readFileSync(path.resolve(__dirname,'../hud-ui.js'),'utf8');
 const panel=hud.slice(hud.indexOf('id="pc-dex-panel"'),hud.indexOf('id="pc-dex-search"'));
 assert.match(panel,/各地区登记与属性加成[\s\S]*id="pc-dex-summary"/);
 assert.doesNotMatch(panel,/<details/);
});

test('图鉴缺项加入独立路闪/蛋闪愿望，实时核对账号和登记，不自动追踪',async()=>{
 const c=ctx(),els=new Map(),get=id=>{if(!els.has(id))els.set(id,{});return els.get(id);};
 vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../wishlist.js'),'utf8'),c);
 let snapshot=save({dex:{},mons:[],adv:{roadFamily:{roots:{25:25}}}}),adds=[],stored={road:[],egg:[]};
 c.PCG_SAVE.read=()=>snapshot;c.PCG_NATIVE_NAVIGATION.read=()=>snapshot;
 const w=c.PCG_WISHLIST;c.PCG_WISHLIST={...w,get:kind=>({ready:true,items:stored[kind]}),add:async(kind,scope,entry)=>{adds.push({kind,scope,entry});stored[kind].push(entry);return {ok:true};}};
 const ui=c.PCG_DEX_OVERVIEW.connect(get,()=>assert.fail('不得自动切路闪'),{lookup:()=>assert.fail('不得追踪')});
 get('pc-dex-mode').value='forms';get('pc-dex-region').value='all';get('pc-dex-stock').value='missing';get('pc-dex-search').value='25';
 ui.pulse();assert.match(get('pc-dex-rows').innerHTML,/data-dex-wish="25" data-wish-kind="road" data-wish-mode="mon"/);
 const click=(kind,mode,isTrusted=true)=>get('pc-dex-rows').onclick({isTrusted,target:{dataset:{dexWish:'25',wishKind:kind,wishMode:mode}}});
 await click('road','mon',false);assert.equal(adds.length,0);
 await click('road','mon');await click('egg','fam');assert.equal(adds.length,2);assert.equal(adds[0].entry.id,25);assert.equal(adds[1].entry.mode,'fam');assert.equal(adds[0].entry.origin,'dex');
 assert.match(get('pc-dex-rows').innerHTML,/路闪·这只 ✓/);
 snapshot={...snapshot,dex:{25:{shiny:true,n:1}}};await click('road','fam');assert.equal(adds.length,2);
});
