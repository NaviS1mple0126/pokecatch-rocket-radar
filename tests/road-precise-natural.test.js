const test=require('node:test'),assert=require('node:assert/strict');
const {legacyBoot:boot}=require('./hud-selection-fixture.cjs');
const {load,save}=require('./helpers.cjs');
const turn=()=>new Promise(setImmediate);
function single(h, entry=198, id=25, ch=1) {
 const c=h.ctx;
 c.PCG_ROUTING.build=()=>[{id,chId:ch,j:200-entry,entryK:entry,probability:1,name:c.PC_DATA[id].n,rate:190,routes:[{id,chId:ch,j:200-entry,entryK:entry,probability:1}]}];
 c.PCG_ENCOUNTERS.create=()=>({cacheKey:()=> 'single',nodes:()=>[{},{},{}],predict:()=>({candidates:[{id,probability:1}]})});
}
test('跨地图单一精准入图点可执行，仍等待战斗结算，恰好只入图一次并保留绝对K',async()=>{
 const h=boot({empty:true,clock:true});single(h);h.setSave({...h.snapshot(),wildN:195});
 h.tick();assert.deepEqual(h.selected(),['25']);assert.match(h.elements.get('pc-list').innerHTML,/精准入图/);
 h.setSave({...h.snapshot(),wildN:198,adv:{...h.snapshot().adv,battle:{kind:'wild',wk:197}}});
 h.pulse();await turn();assert.deepEqual(h.actions,[]);
 h.setSave({...h.snapshot(),adv:{...h.snapshot().adv,battle:null}});h.pulse();await turn();h.pulse();
 assert.deepEqual(h.actions,[1]);assert.match(h.elements.get('pc-track').innerHTML,/已进图|已确认进图/);h.pulse();assert.deepEqual(h.actions,[1]);
});
test('真正过期的单点折叠只读，点击旧卡也不会提交旧入口',async()=>{
 const h=boot({empty:true,clock:true});single(h);const build=h.ctx.PCG_ROUTING.build;h.ctx.PCG_ROUTING.build=()=>[...build(),{id:10,chId:0,j:2,entryK:198,probability:1,name:'绿毛虫',rate:255,routes:[{id:10,chId:0,j:2,entryK:198,probability:1},{id:10,chId:0,j:1,entryK:199,probability:1}]}];h.elements.get('pc-auto-track').onchange({target:{checked:false}});
 h.setSave({...h.snapshot(),wildN:195});h.tick();const stale=h.elements.get('pc-list').rows.find(r=>r.dataset.id==='25');assert.ok(stale);assert.deepEqual(h.selected(),[],'现代空闲模式不能擅自建立目标');
 h.setSave({...h.snapshot(),wildN:199});h.tick();const folded=h.elements.get('pc-list').rows.find(r=>r.dataset.id==='25'&&!r.pressed);
 assert.match(h.elements.get('pc-list').innerHTML,/暂不可追踪（1）/);assert.ok(folded?.disabled||h.elements.get('pc-list').innerHTML.includes('aria-disabled="true"'));
 const before=h.selected();stale.onclick();h.tick();assert.deepEqual(h.selected(),before);assert.deepEqual(h.actions,[]);
});
test('实际普通地图节点和绝对 K 对齐时自然继续，战斗已消耗的野怪不重复计数；不触发地图操作',async()=>{
 const h=boot({empty:true,clock:true}),c=h.ctx;
 const route={name:'真实道路',bg:'prairie',areas:['a'],lv:[20,20],explicitIndoor:false};
 const node={...route,type:'wild',indoor:false};
 c.PCG_ENCOUNTERS.create=()=>({cacheKey:()=> 'real-route',nodes:()=>[route],predict:()=>({id:25,level:20,candidates:[{id:25,probability:1}]})});
 c.PCG_ROUTING.build=()=>[]; // only natural path is possible, no static restart point
 let s=h.snapshot();h.setSave({...s,wildN:199,adv:{...s.adv,chapter:0,node:0,runs:1,nodes:[node,{type:'item'},node,node],battle:{kind:'wild',wk:198}}});
 assert.equal(c.PCG_ROUTING.natural(h.snapshot(),199,200,c.PCG_ENCOUNTERS.create()).index,3);
 h.tick();await turn();assert.deepEqual(h.selected(),['25']);assert.match(h.elements.get('pc-track').innerHTML,/无需重开/);
 h.elements.get('pc-fast-padding')?.onchange?.({target:{checked:true}});
 h.pulse();await turn();h.setSave({...h.snapshot(),wildN:200,adv:{...h.snapshot().adv,node:2,battle:{kind:'wild',wk:199}}});h.tick();h.pulse();
 assert.deepEqual(h.actions,[]);assert.match(h.elements.get('pc-track').innerHTML,/无需重开/);
 h.setSave({...h.snapshot(),wildN:201,adv:{...h.snapshot().adv,node:3,battle:{kind:'wild',wk:200,enemies:[{id:25,shiny:true}]}}});h.tick();assert.deepEqual(h.actions,[]);assert.match(h.elements.get('pc-track').innerHTML,/等待结算/);
});
test('当前实际前方出现特殊野怪、节点身份缺失或精确属性不同，不声称自然对齐',()=>{
 const c=load(),route={name:'A',bg:'prairie',areas:['a'],lv:[10,10],explicitIndoor:false},good={...route,type:'wild',indoor:false};
 const engine={nodes:()=>[route],predict:()=>({id:25})};
 const s=save({wildN:10,adv:{chapter:0,node:0,nodes:[good,good]}});
 const natural=c.PCG_ROUTING.natural;assert.ok(natural(s,10,11,engine));
 for(const n of [{type:'wild'},{...good,phenom:true},{...good,lv:[11,11]},{...good,areas:['b']},{...good,weatherOverride:true},{...good,veil:true},{...good,veilIds:[25]},{...good,hasVeil:true}]){
  assert.equal(natural({...s,adv:{...s.adv,nodes:[good,n]}},10,11,engine),null);
 }
 assert.equal(natural({...s,adv:{...s.adv,nodes:[{...good,roam:true},good]}},10,11,engine),null);
});

test('原生真实草格身份字典去重，不传敌人、令牌或真实对象，足以证明自然路线',()=>{
 const {harness}=require('./native-navigation-harness.cjs'),h=harness();
 const route={name:'Route 1',bg:'prairie',areas:['red-blue:route-1-area'],lv:[2,4],indoor:false,type:'wild',token:'private-token',enemies:[{uid:'secret'}]};
 const raw=h.get();h.set({...raw,adv:{...raw.adv,chapter:0,node:0,nodes:[route,{...route}]},wildN:100});
 const snap=h.bridge.read(true);assert.equal(snap.adv.routeIdentities.length,1);assert.equal(snap.adv.nodes[0].routeId,snap.adv.nodes[1].routeId);assert.ok(!JSON.stringify(snap.adv).includes('private-token'));assert.ok(!JSON.stringify(snap.adv).includes('secret'));
 const c=load(),engine={nodes:()=>[{name:route.name,bg:route.bg,areas:route.areas,lv:route.lv}],predict:()=>({id:25})};
 assert.equal(c.PCG_ROUTING.natural(snap,100,101,engine).candidates[0].id,25);
 h.set({...raw,adv:{...raw.adv,chapter:0,node:0,nodes:[route,{...route,veilIds:[25]}]},wildN:100});
 const veiled=h.bridge.read(true);assert.equal(veiled.adv.routeIdentities[1].hasVeil,true);assert.equal(c.PCG_ROUTING.natural(veiled,100,101,engine),null);
});

test('K159492 热带龙静态第6草格，实际第6草格已变成Route15袋龙：落地不得声称目标已核实',()=>{
 const c=load(),ch=83,K=159492,base=159486,data=c.PC_ENCOUNTER_DATA.chapters[ch],a=data.routes.find(r=>r.name==='Route 14'),b=data.routes.find(r=>r.name==='Route 15');
 const asNode=r=>({...r,type:'wild',indoor:r.explicitIndoor}),nodes=c.PCG_ENCOUNTERS.create(save()).nodes(ch);
 const engine={nodes:()=>[...Array(6).fill(a),a,b],cacheKey:()=> 'fixture',phase:'day',weather:()=>null,predict:r=>({id:r===b?115:357})};
 const state=save({wildN:base,adv:{chapter:ch,unlocked:101,node:0,nodes:[...Array(6).fill(asNode(a)),{type:'item',phenom:true},asNode(b)]}});
 c.PCG_ACTUAL_ODDS.create=()=>({eligible:()=>true});
 const t={id:357,K,entries:[base,base+1],chId:ch,tier:0,probability:1,scope:c.PCG_BERRIES.scope(state),lastBase:base};
 assert.ok(c.PCG_TRACKING.landing(t,state,base,engine)); // historical hypothetical result
 const plan=c.PCG_TRACKING.landed(t,state,base,engine);
 assert.equal(plan.landingUnverified,true);assert.equal(plan.expectedRoute,'Route 14');assert.equal(plan.landingRoute,'Route 15');assert.deepEqual([...plan.landingSpecies],[115]);
 const matched=c.PCG_TRACKING.landed(t,{...state,adv:{...state.adv,nodes:[...Array(7).fill(asNode(a))]}},base,engine);
 assert.equal(matched.landingUnverified,false);
 c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch'});
 const retry=c.PCG_TRACKING.landingRetry(t,plan,state,engine);assert.deepEqual([...retry.entries],[base+1]);assert.equal(retry.landingRecoveryUsed,true);
 assert.equal(c.PCG_TRACKING.landingRetry({...t,...retry},plan,state,engine),null);
 assert.equal(c.PCG_TRACKING.landingRetry(t,plan,{...state,adv:{...state.adv,battle:{kind:'wild'}}},engine),null);
 assert.equal(c.PCG_TRACKING.landingRetry(t,{...plan,landingSpecies:[]},state,engine),null);
});
