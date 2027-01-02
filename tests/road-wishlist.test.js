const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs');
const {boot}=require('./hud-selection-fixture.cjs');
function mock(items,ready=true){return {scope:s=>s?.trainer?.id?String(s.trainer.id):'',get:()=>({ready,items}),familyRoot:(_s,id)=>({2:1,3:1}[id]||id),priority(a,id,r){const i=a.findIndex(x=>x.mode==='mon'?x.id===id:x.id===r);return i<0?Infinity:i;}};}
function wishFixture(){
 const c=load(),S=save(),P=c.PCG_ROAD_DISPLAY_PLAN,base=100,K=200;
 S.adv.capture={on:true,shiny:true};const items=[{mode:'mon',id:25,name:'皮卡丘'},{mode:'fam',id:1,name:'妙蛙种子'}];c.PCG_WISHLIST=mock(items);
 const held=new Set(),full=new Set(),bad=new Set(),fruit=new Set();
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:bad.has(row.id)?'flee':'catch',withoutBerry:!fruit.has(row.id),dependency:fruit.has(row.id),weight:1});
 const inv={inspect:id=>({held:Number(held.has(id)),otherHeld:0,registered:true,gain:0}),bonusGain:()=>0,roadFamily:id=>({owned:id===1?1:0,remaining:full.has(id)?0:2})};
 const row=(id,K=200,probability=1)=>({id,name:c.PC_DATA[id].n,rate:255,probability,chId:0,j:2,entryK:K-2});
 const odds={next:scan=>scan.merged?.[0],eligible:()=>true};
 return {c,S,P,base,K,items,held,full,bad,fruit,inv,row,odds};
}
test('按愿望顺序优先，家族匹配精确根；已满足形态、满家族、果依赖、脱球与随机候选均跳过',()=>{
 const h=wishFixture(),{P,S,base,K,items,row,odds,inv}=h;
 const rows=[row(2),row(25),row(10)];
 const pick=(r=rows,filter={})=>P.wishedRow(r,base,K,S,odds,filter,inv,items);
 assert.equal(pick().id,25);assert.equal(pick().wishlistTarget,true);
 h.held.add(25);assert.equal(pick().id,2);h.held.clear();
 h.full.add(25);assert.equal(pick().id,2);h.full.clear();
 h.bad.add(25);assert.equal(pick().id,2);h.bad.clear();
 h.fruit.add(25);assert.equal(pick().id,2);h.fruit.clear();
 assert.equal(pick([row(25,K,.5),row(2)]).id,2);
 assert.equal(pick(rows,{name:'不存在'}),null);
 S.adv.capture.shiny=false;assert.equal(pick(),null);
});
test('前12个闪点窗口内顺序优先于更早低优先愿望；无安全愿望回原推荐；已锁定K不改',()=>{
 const h=wishFixture(),{P,S,row,base,items,odds,inv}=h;
 const scan={merged:[{gap:100,tier:0},{gap:200,tier:0}]};
 const args={save:S,base,scan,odds,includeNonBonusForms:'bonus',allowFallback:true,wishItems:items,inventoryFor:()=>inv,
  routingFor:hit=>({species:[row(hit.gap===100?2:25,base+hit.gap)]})};
 assert.equal(P.planNext(args).next.gap,200);
 assert.equal(P.planNext({...args,track:{id:2,K:200,manual:true,fixedTarget:true}}).next.gap,100);
 h.full.add(25);assert.equal(P.planNext(args).next.gap,100);
 h.full.add(2);assert.equal(P.planNext(args).wish,undefined);
});
test('真实HUD：关闭自动时清单无动作，开启等待清单；读取后按愿望推荐，编辑不更换当前目标',async()=>{
 let items=[{mode:'mon',id:25,name:'皮卡丘'}],ready=false;
 const w=mock(items);w.get=()=>({ready,items});
 const h=boot({empty:true,setup(c){c.PCG_WISHLIST=w;c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});}});
 const get=id=>h.elements.get('pc-'+id),s=h.snapshot();
 h.setSave({...s,dex:Object.fromEntries(Object.keys(h.ctx.PC_DATA).map(id=>[id,{shiny:true}])),adv:{...s.adv,capture:{on:true,shiny:true}}});
 h.ready();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.deepEqual(h.selected(),[]);
 ready=true;h.tick();assert.deepEqual(h.selected(),['25']);assert.match(get('track').innerHTML,/愿望清单优先/);
 items=[{mode:'mon',id:1,name:'妙蛙种子'}];h.tick();assert.deepEqual(h.selected(),['25']);assert.deepEqual(h.actions,[]);
});
test('愿望编辑UI：名字搜索、精确形态/家族添加、移动删除只保存偏好，切账号不能提交旧清单按钮',async()=>{
 const c=load(),elements=new Map();let s=save(),rows=[],writes=[],fail=false;
 class El{
  constructor(){this.ownerDocument=doc;this.value='';this.children=[];this.disabled=false;this.textContent='';}
  append(...args){this.children.push(...args);}
  replaceChildren(...args){this.children=args;this.value=args[0]?.value||'';}
  setAttribute(){}
 }
 const doc={createElement:()=>new El()},get=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id);};
 const w=mock(rows);w.get=()=>({ready:true,items:rows});
 w.add=async(kind,scope,e)=>{if(fail)return {ok:false,reason:'已达上限'};writes.push([kind,scope,'add',e]);rows=[...rows,e];return {ok:true};};
 w.move=async(kind,scope,e,delta)=>{writes.push([kind,scope,'move',e,delta]);const i=rows.findIndex(x=>x.id===e.id&&x.mode===e.mode);[rows[i],rows[i+delta]]=[rows[i+delta],rows[i]];return {ok:true};};
 w.remove=async(kind,scope,e)=>{writes.push([kind,scope,'remove',e]);rows=rows.filter(x=>x.id!==e.id||x.mode!==e.mode);return {ok:true};};
 c.PCG_WISHLIST=w;const ui=c.PCG_ROAD_DISPLAY_PLAN.bindWishUI({get,read:()=>s});
 ui.render(s);const query=get('pc-road-wish-search'),match=get('pc-road-wish-match'),list=get('pc-road-wish-list');
 query.value='25';query.oninput();match.value='25';get('pc-road-wish-add').onclick();await new Promise(setImmediate);
 query.value='2';query.oninput();match.value='2';get('pc-road-wish-family').onclick();await new Promise(setImmediate);
 assert.deepEqual(rows.map(x=>[x.mode,x.id]),[['mon',25],['fam',1]]);
 list.children[1].children[1].children[0].onclick();await new Promise(setImmediate);assert.equal(rows[0].id,1);
 list.children[0].children[1].children[2].onclick();await new Promise(setImmediate);assert.equal(rows.length,1);
 fail=true;get('pc-road-wish-add').onclick();await new Promise(setImmediate);assert.match(get('pc-road-wish-note').textContent,/上限/);
 const oldButton=list.children[0].children[1].children[2];s={...s,trainer:{...s.trainer,id:77}};oldButton.onclick();await new Promise(setImmediate);assert.equal(writes.length,4);
});
test('从闪光图鉴加入的愿望补齐后退出自动优先级，手动收藏仍可按库存补齐，满家族继续拒绝',()=>{
 const h=wishFixture(),{c,P,S,base,K,row,odds,inv}=h;
 let completed=new Set([25]);
 c.PCG_WISHLIST.completion=(_s,w)=>completed.has(w.id)?'complete':'pending';
 const rows=[row(2),row(25)];
 const items=[{mode:'mon',id:25,origin:'dex',name:'皮卡丘'},{mode:'fam',id:1,origin:'dex',name:'妙蛙种子'}];
 const pick=(list=items)=>P.wishedRow(rows,base,K,S,odds,{},inv,list);
 assert.equal(pick().id,2);
 assert.equal(pick([{...items[0],origin:undefined},items[1]]).id,25);
 completed.add(1);assert.equal(pick(),null);
 const scan={merged:[{gap:100,tier:0}]},args={save:S,base,scan,odds,allowFallback:true,includeNonBonusForms:'bonus',inventoryFor:()=>inv,routingFor:()=>({species:rows}),wishItems:items};
 assert.equal(P.planNext(args).wish,undefined);
 completed.clear();h.full.add(25);assert.equal(pick().id,2);h.full.add(2);assert.equal(pick(),null);
});
test('图鉴愿望已补齐时编辑页面仍保留行，明确标记图鉴完成',()=>{
 const c=load(),elements=new Map(),s=save(),items=[{mode:'mon',id:25,origin:'dex',name:'皮卡丘'}];
 class E{constructor(){this.ownerDocument=d;this.value='';this.children=[];}append(...a){this.children.push(...a);}replaceChildren(...a){this.children=a;this.value=a[0]?.value||'';}setAttribute(){}}
 const d={createElement:()=>new E()},get=id=>{if(!elements.has(id))elements.set(id,new E());return elements.get(id);};
 c.PCG_WISHLIST=mock(items);c.PCG_WISHLIST.completion=()=> 'complete';
 const ui=c.PCG_ROAD_DISPLAY_PLAN.bindWishUI({get,read:()=>s});ui.render(s);
 const list=get('pc-road-wish-list');assert.equal(list.children.length,1);
 assert.match(list.children[0].children[0].textContent,/图鉴愿望.*图鉴已补齐/);assert.equal(items.length,1);
});
test('愿望读取长时间无回执：短时等待后旧自动授权按普通安全候选续接，迟到的愿望不换已选目标',async()=>{
 let ready=false;
 const items=[{mode:'mon',id:25,name:'皮卡丘'}],w=mock(items);w.get=()=>({ready,items:ready?items:[]});
 const h=boot({clock:true,empty:true,setup(c){c.PCG_WISHLIST=w;c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});}});
 const get=id=>h.elements.get('pc-'+id),s=h.snapshot();
 h.setSave({...s,dex:{},adv:{...s.adv,capture:{on:true,shiny:true}}});h.ready();await new Promise(setImmediate);h.tick();
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.deepEqual(h.selected(),[]);
 h.advance(4000);h.tick();
 assert.ok(h.selected().length>0,'不可让可选愿望永久阻断旧自动授权');
 const picked=h.selected();ready=true;h.tick();assert.deepEqual(h.selected(),picked);assert.deepEqual(h.actions,[]);
});
test('规则通过生产规划入口选出缺失形态，排除满家族或费果，不取代人工锁定',()=>{
 const {c,P,S,base,row,odds,inv,full,fruit}=wishFixture();
 c.PCG_WISHLIST=require('../wishlist.js'); const original=inv.inspect;
 inv.inspect=id=>({...original(id),registered:id!==25});
 const first={gap:100,tier:0},second={gap:200,tier:0};
 const args={save:S,base,scan:{merged:[first,second]},odds,allowFallback:true,wishItems:[{mode:'rule',need:'entry'}],inventoryFor:()=>inv,routingFor:hit=>({species:[row(hit===first?2:25,base+hit.gap)]})};
 assert.equal(P.planNext(args).wish.id,25);
 assert.equal(P.planNext({...args,track:{id:2,K:200,manual:true,fixedTarget:true}}).next,first);
 full.add(25);assert.equal(P.planNext(args).wish,undefined);
 full.clear();fruit.add(25);assert.equal(P.planNext(args).wish,undefined);
});
test('真实HUD：仅追愿望，不命中时不得自动选择已有图鉴候选',async()=>{
 const items=[{mode:'mon',id:999999,name:'不可能的候选'}],w=mock(items);
 const h=boot({empty:true,setup(c){c.PCG_WISHLIST=w;c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});}});
 const get=id=>h.elements.get('pc-'+id);h.ready();await new Promise(setImmediate);
 const control=get('road-wish-fallback');assert.ok(control);control.value='skip';control.onchange({target:control});
 get('road-auto-recommend').onclick();h.tick();assert.deepEqual(h.selected(),[]);assert.deepEqual(h.actions,[]);
});
test('新用户默认补缺，已开启的旧自动授权迁移保留任意兜底；显式仅愿望不改写',()=>{
 const c=load(),p=c.PCG_ROAD_PREFERENCES;
 assert.equal(p.restoreOptions({}, {autoTrack:true,roadMode:'automatic'}).wishFallback,'any');
 assert.equal(p.restoreOptions({}, {autoTrack:false,roadMode:'idle'}).wishFallback,'new');
 assert.equal(p.restoreOptions({}, {autoTrack:true,roadMode:'automatic',wishFallback:'skip'}).wishFallback,'skip');
});
test('队列只接受同账号精确K、合法概率，重复K首项保留，按K排序',()=>{
 const q=load().PCG_ROAD_DISPLAY_PLAN.cleanQueue;
 const make=(K,id=1,scope='mine',probability=1)=>({K,id,scope,probability});
 assert.deepEqual(JSON.parse(JSON.stringify(q([make(400),make(200),make(200,25),make(300,25,'other'),make(500,25,'mine',2)],'mine'))),[make(200),make(400)]);
});
test('真实HUD顺序执行两个K：只在用户授权启动后选择，第一只捕获回执成功才激活第二只',async()=>{
 const data={},storage={get:async k=>Object.fromEntries((Array.isArray(k)?k:[k]).map(key=>[key,data[key]])),set:async v=>Object.assign(data,structuredClone(v))};
 const initial=boot(),acct=initial.ctx.PCG_BERRIES.scope(initial.snapshot()),key='pcg.roadPreferences.v1.'+acct;
 data[key]={roadMode:'idle',autoTrack:false,roadQueueRunning:false,roadQueue:[{id:1,K:200,probability:1,scope:acct},{id:25,K:400,probability:1,scope:acct}]};
 const h=boot({storage}),get=id=>h.elements.get('pc-'+id);
 await new Promise(setImmediate);h.tick();assert.deepEqual(h.actions,[]);assert.deepEqual(h.selected(),[]);
 get('road-queue-start').onclick();await new Promise(setImmediate);h.tick();assert.match(get('track').innerHTML,/200/);
 h.setSave({...h.snapshot(),wildN:197});h.tick();await new Promise(setImmediate);h.tick();assert.deepEqual(h.actions,[0]);
 assert.equal(data[key].roadQueue.length,2);
 h.setSave({...h.snapshot(),wildN:201,mons:[{id:1,uid:'queue-verified',shiny:true,wk:200}]});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(data[key].roadQueue.length,1);assert.match(get('track').innerHTML,/400/);
});
test('真实HUD：队首回执缺失时不删除、不启动后续K，暂停保留',async()=>{
 const data={},storage={get:async k=>Object.fromEntries((Array.isArray(k)?k:[k]).map(key=>[key,data[key]])),set:async v=>Object.assign(data,structuredClone(v))};
 const initial=boot(),acct=initial.ctx.PCG_BERRIES.scope(initial.snapshot()),key='pcg.roadPreferences.v1.'+acct;
 data[key]={roadMode:'idle',autoTrack:false,roadQueueRunning:false,roadQueue:[{id:1,K:200,probability:1,scope:acct},{id:25,K:400,probability:1,scope:acct}]};
 const h=boot({storage}),get=id=>h.elements.get('pc-'+id);await new Promise(setImmediate);h.tick();
 get('road-queue-start').onclick();await new Promise(setImmediate);h.tick();
 h.setSave({...h.snapshot(),wildN:197});h.tick();await new Promise(setImmediate);h.tick();assert.deepEqual(h.actions,[0]);
 h.setSave({...h.snapshot(),wildN:201,mons:[]});h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(data[key].roadQueue.length,2);assert.equal(data[key].roadQueueRunning,false);assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[0]);
});
test('预约未来天气试算只返回已通过捕获与形态概率的时段，不消耗树果',()=>{
 const c=load(),S=save(),P=c.PCG_ROAD_DISPLAY_PLAN,now=Date.now(),head={id:25,K:200,probability:1};
 c.PCG_ARRIVAL_RISK.boundaries=()=>[now+1000,now+2000,now+3000];
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,_row,_k,o)=>({state:'catch',withoutBerry:o.at===now+3000,dependency:o.at!==now+3000});
 const calls=[],options={create:(_s,at)=>({at}),odds:(_s,at)=>({at,eligible:()=>true}),build:(_s,_base,_k,e)=>{calls.push(e.at);return [{id:25,name:'皮卡丘',rate:255,probability:e.at===now+1000?.5:1,chId:0,j:2,entryK:198}];}};
 const before=JSON.stringify(S),future=P.futureQueueRow(S,head,100,0,now,options);
 assert.equal(future.at,now+3000);assert.equal(future.row.id,25);assert.equal(calls.length,3);assert.equal(JSON.stringify(S),before);
});
test('同一真实路线的同族60%+40%组合可追，单形态愿望不合并，任一形态脱球/家族未知拒绝',()=>{
 const {c,P,S,base,K,row,odds,inv,items,full,bad}=wishFixture();
 const rows=[row(2,K,.6),row(3,K,.4)];
 const family=[items[1]],pick=(w=family)=>P.wishedRow(rows,base,K,S,odds,{},inv,w);
 const got=pick();assert.equal(got.probability,1);assert.deepEqual(JSON.parse(JSON.stringify(got.familyMembers.map(m=>m.id))),[2,3]);
 assert.equal(pick([{mode:'mon',id:2}]),null);
 bad.add(3);assert.equal(pick(),null);bad.clear();full.add(3);assert.equal(pick(),null);
});
test('家族回执仅认已授权成员同K新增UID，原物种精确目标仍拒绝另一形态',()=>{
 const c=load(),s=save(),C=c.PCG_CAPTURE_OUTCOME,K=200;
 const family={id:2,K,scope:c.PCG_BERRIES.scope(s),familyMembers:[{id:2},{id:3}]};
 const snapshot=C.snapshot(s,family);
 const hit={...s,mons:[{uid:'new',id:3,shiny:true,wk:K}]};
 assert.equal(C.confirmed(snapshot,hit)?.id,3);assert.equal(C.confirmed({...snapshot,familyIds:null},hit),null);
 assert.equal(C.confirmed(snapshot,{...s,mons:[{uid:'other',id:4,shiny:true,wk:K}]}),null);
 assert.equal(c.PCG_TRACKING.candidateOf(family,[{id:2,probability:.6},{id:3,probability:.4}]).probability,1);
});
test('队列树果预算单项单颗且账户绑定，损坏配方不降级成普通预约',()=>{
 const q=load().PCG_ROAD_DISPLAY_PLAN.cleanQueue,record={id:1,K:200,scope:'acct',probability:1,keys:['enigma-berry'],spent:['enigma-berry']};
 assert.deepEqual(JSON.parse(JSON.stringify(q([record],'acct'))),[record]);
 assert.equal(q([{...record,keys:['enigma-berry','enigma-berry']}],'acct').length,0);
 assert.equal(q([{...record,spent:['golden-razz-berry']}],'acct').length,0);
 assert.equal(q([record],'other').length,0);
});
test('热门愿望原生目录必须完整，按已核实热门先后且满家族绝不选',()=>{
 const {c,P,S,base,K,row,odds,inv,full}=wishFixture();
 c.PCG_WISHLIST=require('../wishlist.js');
 const items=[{mode:'rule',need:'hot'}];c.PCG_WISHLIST.roadCatalog=()=>null; // 模块对象冻结，测试使用代理
 c.PCG_WISHLIST={...c.PCG_WISHLIST,roadCatalog:()=>null,familyRoot:(_s,id)=>id};
 const pick=()=>P.wishedRow([row(25),row(10)],base,K,S,odds,{},inv,items);
 assert.equal(pick(),null);
 c.PCG_WISHLIST.roadCatalog=()=>({hot:[10,25],meta:{}});
 assert.equal(pick().id,10);full.add(10);assert.equal(pick().id,25);
});

test('HUD队首未进图且原K经过，不能静默更换同形态K或开启下一项',async()=>{
 const data={},storage={get:async k=>Object.fromEntries((Array.isArray(k)?k:[k]).map(key=>[key,data[key]])),set:async v=>Object.assign(data,structuredClone(v))};
 const initial=boot(),acct=initial.ctx.PCG_BERRIES.scope(initial.snapshot()),key='pcg.roadPreferences.v1.'+acct;
 data[key]={roadMode:'idle',autoTrack:false,roadQueueRunning:false,roadQueue:[{id:1,K:200,probability:1,scope:acct},{id:25,K:400,probability:1,scope:acct}]};
 const h=boot({storage}),get=id=>h.elements.get('pc-'+id);await new Promise(setImmediate);h.tick();
 get('road-queue-start').onclick();await new Promise(setImmediate);h.tick();assert.match(get('track').innerHTML,/200/);
 h.setSave({...h.snapshot(),wildN:201,mons:[]});for(let i=0;i<5;i++){h.tick();await new Promise(setImmediate);}
 assert.equal(get('auto-track').checked,false,get('track').innerHTML);assert.equal(data[key].roadQueue.length,2);assert.equal(data[key].roadQueueRunning,false);
 assert.equal(data[key].reservation.K,200);assert.equal(data[key].reservation.queueExact,true);assert.deepEqual(h.actions,[]);
});

test('任意安全兜底轮换真实已获野遇家族，稀有先行，绝不放宽满族、随机、脱球或需果',()=>{
 const {c,P,S,base,K,row,odds,inv,full,bad,fruit}=wishFixture();
 const rare=Object.keys(c.PC_ENCOUNTER_DATA.tiers).map(Number).find(id=>c.PC_ENCOUNTER_DATA.tiers[id]==='rare'&&c.PC_DATA[id]&&id!==1&&id!==25);
 const common=Object.keys(c.PC_ENCOUNTER_DATA.tiers).map(Number).find(id=>c.PC_ENCOUNTER_DATA.tiers[id]==='common'&&c.PC_DATA[id]&&id!==1&&id!==rare);
 const candidates=[row(common),row(rare)],pick=(s=S)=>P.fallbackRow(candidates,base,K,s,odds,{rotate:true},inv)?.id;
 assert.ok(rare&&common);assert.equal(pick(),rare);
 const s={...S,wildN:100,mons:[{uid:'native-receipt',id:rare,shiny:true,wk:90}]};
 assert.equal(pick(s),common);full.add(common);assert.equal(pick(s),rare);
 bad.add(rare);assert.equal(pick(s),undefined);bad.clear();fruit.add(rare);assert.equal(pick(s),undefined);
});
test('幼崽、提醒和特殊来源仅选择/展示，固定目标与消耗授权不改变',()=>{
 const {P,S,base,K,row,odds,inv}=wishFixture();
 const rows=[row(2),row(1)];inv.roadFamily=()=>({owned:0,remaining:2});
 assert.equal(P.autoRows(rows,base,inv,{young:true})[0].id,1);
 assert.equal(P.reminderDue(180,200,20,null),true);assert.equal(P.reminderDue(180,200,0,null),false);
 assert.equal(P.reminderDue(180,200,20,200),false);assert.equal(P.reminderDue(201,200,20,null),false);
 const text=P.readOnlyHints({...S,adv:{...S.adv,gifts:{'rotom-tv':true},node:0,nodes:[{special:true,specialPoolHint:[25]},{special:true,event:true,specialPoolHint:[1]}]}});
 assert.equal(text.length,7);assert.match(text[0],/已解锁/);assert.match(text[1],/需先捕获普通洛托姆/);assert.match(text[6],/仅来源提示/);
 assert.equal(P.planNext({save:S,base,scan:{merged:[{gap:100,tier:0}]},odds,track:{id:2,K,manual:true,fixedTarget:true},routingFor:()=>({species:rows}),nearFilter:{young:true,rotate:true}}).next.gap,100);
});
