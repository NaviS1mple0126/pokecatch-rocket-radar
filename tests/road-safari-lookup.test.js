const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {load,save,oracle,freeze,root}=require('./helpers.cjs'),{boot}=require('./hud-selection-fixture.cjs');
const NOW=Date.UTC(2026,11,27,4,26),K=157184,BASE=K-6;
class BeijingDate extends Date {
  static now(){return NOW;}
  constructor(...a){super(...(a.length?a:[NOW]));}
  local(){return new Date(this.getTime()+8*3600000);}
  getHours(){return this.local().getUTCHours();}
  getDate(){return this.local().getUTCDate();}
  getMonth(){return this.local().getUTCMonth();}
  getFullYear(){return this.local().getUTCFullYear();}
}
function fixture(id=58225,gold=true,extra={}){
  const dex=Object.fromEntries(Array.from({length:721},(_,i)=>[i+1,{n:1,shiny:i+1!==682,regs:[35,39,209,684].includes(i+1)?{kalos:true}:{}}]));
  return freeze(save({trainer:{since:1700000000,id},wildN:BASE,adv:{chapter:101,unlocked:101,node:0,capture:{on:true,shiny:true}},
    dex,mons:[],items:{'enigma-berry':2,'golden-razz-berry':8},buffs:gold?{capture:{key:'golden-razz-berry',until:NOW+8*3600000}}:{},...extra}));
}
const candidate=(ctx,save,base,k=K)=>{const e=ctx.PCG_ENCOUNTERS.create(save,NOW),odds=ctx.PCG_ACTUAL_ODDS.create(save,NOW);
  return ctx.PCG_ROUTING.build(save,base,k,e,ch=>odds.eligible(ch,0)).find(r=>r.id===682);};
test('朋友狩猎真实轮换池、8小时金果及五草窗口：与游戏纯函数夹具核对同一合成 K',()=>{
  const ctx=load({Date:BeijingDate}),s=fixture(23192),engine=ctx.PCG_ENCOUNTERS.create(s,NOW);
  const node=engine.nodes(101)[0],ref=oracle(ctx,s,NOW,101);
  assert.equal(node.name,'Safari des Amis');assert.equal(engine.phase,'day');
  assert.equal(engine.weather(node,101),null);
  assert.equal(engine.day%18,6);assert.equal(engine.nodes(101).filter(n=>n.name===node.name).length,5);
  ref.a.DAYTIME.phase=()=>({key:'day'});ref.a.DAYTIME.season=()=>({key:engine.season});
  const expected=[[35,1],[39,.5],[209,.5],[682,.5],[684,.5]];
  const pool=rows=>Array.from(rows.filter(r=>r.w>0),r=>[r.id,r.w]);
  assert.deepEqual(pool(engine.pool(node,101)),expected);
  assert.deepEqual(pool(ref.pool({...node,ch:101},101)),expected);
  assert.ok(ctx.PCG_ROAD_SHINY.wildRoll(s,K)<1/2048);
  for(let k=BASE;k<K;k++)assert.equal(ctx.PCG_ROAD_SHINY.tierOf(ctx.PCG_ROAD_SHINY.wildRoll(s,k)),-1);
  const row=candidate(ctx,s,BASE),odds=ctx.PCG_ACTUAL_ODDS.create(s,NOW);
  const safari=row.routes.filter(r=>r.chId===101&&r.j<=4);
  assert.deepEqual(Array.from(safari,r=>r.entryK).sort((a,b)=>a-b),[K-4,K-3,K-2,K-1,K]);
  assert.equal(ctx.PCG_ROUTING.selectRoute({...row,routes:safari},BASE,true).entryK,K-4);
  assert.equal(ctx.PCG_ROUTING.selectRoute({...row,routes:safari},K,true).precise,true);
  assert.equal(ctx.PCG_ROUTING.selectRoute({...row,routes:safari},K+1,true),null);
  assert.equal(odds.at(101).captureMult,1.5);
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(s,row,K,odds).state,'catch');
  const without=fixture(23192,false);
  assert.equal(ctx.PCG_CAPTURE_OUTCOME.evaluate(without,row,K,ctx.PCG_ACTUAL_ODDS.create(without,NOW)).state,'flee');
  // 原地已走至目标五草前的第二草，不重新开图也有明确正常草格身份可复核。
  const grass={...node,type:'wild',indoor:false};
  const aligned={...s,wildN:K-3,adv:{...s.adv,node:1,nodes:[grass,grass,{type:'trainer'},grass,grass,grass]}};
  const natural=ctx.PCG_ROUTING.natural(aligned,K-3,K,engine,()=>true);
  assert.equal(natural?.index,5);assert.ok(natural.candidates.some(c=>c.id===682));
  assert.equal(ctx.PCG_ROUTING.natural({...aligned,adv:{...aligned.adv,nodes:[grass,grass,{type:'trainer'},grass,grass,{...grass,phenom:true}]}},K-3,K,engine),null);
});
function userPage(id,gold=true,extra={}){
  let eats=0;
  const h=boot({empty:true,realCapture:true,setup(c){
    c.Date=BeijingDate;
    // Restore actual encounters/routing, only limit the list of scan points for the test;
    // the exact K and tier come from the unmodified seed/roll above.
    for(const file of ['encounters.js','routing.js'])vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),c);
    c.PCG_ROAD_SHINY.scan=s=>s.trainer.id!==id?{ready:false}:({ready:true,base:s.wildN,merged:[K].filter(k=>k>=s.wildN).map(k=>({k,gap:k-s.wildN,tier:c.PCG_ROAD_SHINY.tierOf(c.PCG_ROAD_SHINY.wildRoll(s,k))}))});
    c.PCG_BERRY_ACTIONS.eat=async()=>{eats++;throw Error('未授权不得吃果');};
  }});
  h.setSave(fixture(id,gold,extra));
  h.elements.get('pc-auto-track').onchange({target:{checked:false}});
  h.tick();
  return {h,eats:()=>eats};
}
function lookup(h){
  const get=id=>id==='list'&&h.elements.get('pc-road-target-results')?.hidden===false?h.elements.get('pc-road-target-results'):h.elements.get('pc-'+id);
  get('panel').hidden=false;get('tab-dex').onclick();
  get('dex-mode').value='bonus';get('dex-region').value='all';get('dex-stock').value='missing';
  get('dex-search').value='粉香香';get('dex-search').oninput();
  assert.match(get('dex-rows').innerHTML,/data-dex-lookup="682"/);
  get('dex-rows').onclick({target:{dataset:{dexLookup:'682'}}});
  assert.match(get('road-browse-status').textContent,/查看 K 157184.*图鉴查找：粉香香/);
  return get;
}
test('实际图鉴查候选入口：金果已满8h但需谜芝遭遇方案，先只读显示K+6，实际生效后标准候选可选',async()=>{
  const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();
  const c=h.ctx,s=h.snapshot(),engine=c.PCG_ENCOUNTERS.create(s,NOW),route=engine.nodes(101)[0];
  assert.equal(engine.predict(route,101,K).id,684);
  const actual=JSON.stringify(s),get=lookup(h);
  assert.match(get('road-browse-status').textContent,/当前果效无目标遭遇.*用果试算.*未生效/);
  assert.match(get('list').innerHTML,/粉香香.*谜芝果/s);
  assert.equal(get('road-near-plans').hidden,true);assert.match(get('list').innerHTML,/data-fruit-plan=/);
  assert.equal(get('list').rows.some(r=>r.dataset.id==='682'&&!r.dataset.fruitPlan&&!r.disabled),false);
  assert.equal(JSON.stringify(h.snapshot()),actual);assert.equal(a.eats(),0);assert.deepEqual(h.actions,[]);
  // 玩家手动使果效真正生效的只读新快照，必须直接恢复实际候选，不用再找下一个闪点。
  h.setSave({...s,buffs:{...s.buffs,dex:{key:'enigma-berry',until:NOW+3600000}}});h.tick();
  assert.match(get('road-browse-status').textContent,/查看 K 157184.*当前可选 1 种/);
  const row=get('list').rows.find(r=>r.dataset.id==='682'&&!r.disabled);
  assert.ok(row);assert.match(get('list').innerHTML,/粉香香/);
  assert.equal(a.eats(),0);assert.deepEqual(h.actions,[]);row.onclick();assert.ok(h.selected().includes('682'));assert.equal(a.eats(),0);
});
test('图鉴查候选遇到最早投球失败或未知时保留只读个体，当前金果实际生效后才成为可选',async()=>{
 for(const [id,gold,expected] of [[23192,false,/当前预计脱球/],[40750,true,/当前预计脱球/],[23192,true,/投球待核实/]]){
  const extra=id===23192&&gold?{adv:{...fixture(id).adv,capture:{on:false,shiny:true}}}:{};
  const a=userPage(id,gold,extra),h=a.h;await new Promise(setImmediate);h.tick();
  const get=lookup(h);assert.match(get('road-browse-status').textContent,expected);
  const row=get('list').rows.find(r=>r.dataset.id==='682');
  assert.ok(row?.disabled);row.onclick?.();assert.equal(a.eats(),0);assert.deepEqual(h.actions,[]);
  if(id===23192&&!gold)assert.match(get('list').innerHTML,/金色蔓莓果/);
 }
});

test('图鉴查找本批未命中留在远K后，真实遭遇条件变化回核最近；主动浏览远点不抢回',()=>{
 const c=load(),s=fixture(),scope=c.PCG_BERRIES.scope(s),el=new Map(),get=id=>{if(!el.has(id))el.set(id,{});return el.get(id);};
 const browser=c.PCG_ROAD_DISPLAY_PLAN.browser({get,changed:()=>{},remember:()=>{},visible:()=>false});
 let environment='A';
 const scan={merged:[6,100,200,300,400].map(gap=>({gap,tier:0}))},odds={eligible:()=>true,next:scan=>scan.merged[0]};
 const view=(browsing)=>({next:browsing?.next,K:browsing?.next?BASE+browsing.next.gap:0});
 const update=()=>browser.update({base:BASE,scan,odds,K,scope,lookupContext:environment,
   routeFor:hit=>({species:environment==='B'&&hit.gap===6?[{id:682,chId:101,rate:200,j:4,entryK:K-4,probability:1,captureOutcome:{state:'catch'}}]:[]}),
   enrich:x=>x,choose:view,includeNonBonusForms:'missing'});
 browser.lookup({scope,id:682,name:'粉香香',ids:[682]});
 assert.equal(update().view.K,BASE+300);
 environment='B';assert.equal(update().view.K,K);
 get('pc-road-next').onclick();assert.equal(update().view.K,BASE+400);
 environment='A';assert.equal(update().view.K,BASE+400);
});

test('普通智能吃果也能识别朋友狩猎 K+6 粉香香谜芝果方案，不依赖只读图鉴预演',()=>{
 const c=load({Date:BeijingDate}),s=fixture(58225),engine=c.PCG_ENCOUNTERS.create(s,NOW),odds=c.PCG_ACTUAL_ODDS.create(s,NOW),before=JSON.stringify(s);
 const hit={gap:K-BASE,k:K,tier:c.PCG_ROAD_SHINY.tierOf(c.PCG_ROAD_SHINY.wildRoll(s,K))},rows=c.PCG_ROUTING.build(s,BASE,K,engine,ch=>odds.eligible(ch,hit.tier));
 const opt={base:BASE,now:NOW,includeNonBonusForms:'bonus',mode:'bonus',name:'',tier:'all',selected:['golden-razz-berry'],lead:5,etaFor:()=>[10000,20000],retryAt:{}};
 const regular=c.PCG_TARGET_BERRIES.createPreview()(s,hit,rows,opt),discovery=c.PCG_TARGET_BERRIES.discover(s,{ready:true,base:BASE,merged:[hit]},opt);
 for(const p of [regular.best,discovery]){
   assert.equal(p?.track?.id,682);assert.deepEqual(Array.from(p.keys),['enigma-berry']);assert.equal(p.track.entryK,K-4);
   const plan=c.PCG_TARGET_BERRIES.opportunityPlan(p,s,opt);assert.equal(plan.ready,true);assert.equal(plan.key,'enigma-berry');
 }
 assert.equal(JSON.stringify(s),before);
});

test('图鉴查候选与自动用果统一：点击黄色精灵才建立预约，实际果效生效后转为普通追踪',async()=>{
 const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();
 const get=lookup(h),keys=[];h.ctx.PCG_BERRY_ACTIONS.eat=async(key,valid)=>{
   keys.push(key);assert.equal(valid(),true);const live=h.snapshot();
   h.setSave({...live,buffs:{...live.buffs,dex:{key,until:NOW+3600000}}});
   return {ok:true,clicked:true};
 };
 const readonly=get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');assert.ok(readonly&&!readonly.disabled);assert.match(get('list').innerHTML,/本次用果并追踪/);
 get('auto-track').onchange({target:{checked:true}});get('track-berry').onclick();h.tick();await new Promise(setImmediate);
 assert.deepEqual(keys,[],'只搜索和打开智能模式不应消费');
 const yellow=get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');assert.ok(yellow&&!yellow.disabled,get('list').innerHTML);assert.match(get('list').innerHTML,/需谜芝果.*追踪时自动准备/);
 assert.equal(get('preview').hidden,true);assert.equal(get('road-near-plans').hidden,true);
 yellow.onclick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry']);assert.match(get('track').innerHTML,/粉香香/);assert.ok(h.snapshot().buffs.dex);
 assert.ok(get('list').rows.some(r=>r.dataset.id==='682'&&!r.dataset.fruitPlan&&!r.disabled));
});

test('朋友狩猎黄色候选切页不消费，明确预约后果子管理启停续吃仍锁原K，真实扣一生效才转可追踪',async()=>{
 const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();
 const get=lookup(h),before=h.snapshot(),keys=[],consumed=[];
 let finish;
 h.ctx.PCG_BERRY_ACTIONS.eat=(key,valid)=>new Promise(resolve=>{
   keys.push(key);
   finish=()=>{
     assert.equal(valid(),true);
     const live=h.snapshot();consumed.push(key);
     h.setSave({...live,items:{...live.items,[key]:live.items[key]-1},
       buffs:{...live.buffs,dex:{key,until:NOW+3600000}}});
     resolve({ok:true,clicked:true});
   };
 });
 get('auto-track').onchange({target:{checked:true}});get('track-berry').onclick();h.tick();await new Promise(setImmediate);
 const yellow=()=>get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');
 assert.ok(yellow()&&!yellow().disabled);assert.match(get('list').innerHTML,/需谜芝果.*追踪时自动准备/);
 get('tab-growth').onclick();get('growth-berry').onclick();h.tick();await new Promise(setImmediate);
 get('berry-list').onchange({target:{dataset:{berry:'golden-razz-berry'},checked:true}});
 assert.match(get('berry-list').innerHTML,/data-berry="golden-razz-berry" checked/);
 get('berry-stop').onclick();
 assert.doesNotMatch(get('berry-list').innerHTML,/data-berry="golden-razz-berry" checked/);
 get('tab-road').onclick();h.tick();await new Promise(setImmediate);
 assert.ok(yellow()&&!yellow().disabled);
 assert.deepEqual(keys,[]);assert.equal(JSON.stringify(h.snapshot()),JSON.stringify(before));
 assert.deepEqual(h.actions,[]);
 yellow().onclick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry']);
 assert.match(get('track').innerHTML,/粉香香.*157,184/);
 assert.ok(!get('list').rows.some(r=>r.dataset.id==='682'&&!r.dataset.fruitPlan&&!r.disabled));
 get('tab-growth').onclick();get('growth-berry').onclick();
 get('berry-list').onchange({target:{dataset:{berry:'golden-razz-berry'},checked:true}});
 get('berry-stop').onclick();h.tick();await new Promise(setImmediate);
 assert.equal(get('berry-panel').hidden,false);
 assert.match(get('track').innerHTML,/粉香香.*157,184/);
 assert.deepEqual(keys,['enigma-berry']);assert.deepEqual(consumed,[]);assert.deepEqual(h.actions,[]);
 finish();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();
 assert.equal(get('berry-panel').hidden,false);
 get('tab-road').onclick();h.tick();await new Promise(setImmediate);
 assert.match(get('track').innerHTML,/粉香香.*157,184/);
 assert.ok(get('list').rows.some(r=>r.dataset.id==='682'&&!r.dataset.fruitPlan&&!r.disabled));
 assert.deepEqual(keys,['enigma-berry']);assert.deepEqual(consumed,['enigma-berry']);
 assert.equal(h.snapshot().items['enigma-berry'],1);
 assert.equal(h.snapshot().items['golden-razz-berry'],8);
 assert.equal(h.snapshot().buffs.capture.until,before.buffs.capture.until);
 assert.deepEqual(h.actions,[]);
});

test('智能用果全局关闭时，名称查找最早可用果目标，一次明确追踪只准本次所需果、不开全局智能用果',async()=>{
 const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();const get=id=>id==='list'&&h.elements.get('pc-road-target-results')?.hidden===false?h.elements.get('pc-road-target-results'):h.elements.get('pc-'+id);
 get('panel').hidden=false;get('tab-road').onclick();get('road-search').value='粉香香';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 const yellow=get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');
 assert.ok(yellow&&!yellow.disabled,get('list').innerHTML);assert.match(get('list').innerHTML,/本次用果并追踪/);
 assert.match(get('road-browse-status').textContent,/查看 K 157184/);assert.equal(a.eats(),0);
 const keys=[];h.ctx.PCG_BERRY_ACTIONS.eat=async(key,valid)=>{
   keys.push(key);assert.equal(valid(),true);const live=h.snapshot();
   h.setSave({...live,items:{...live.items,[key]:live.items[key]-1},buffs:{...live.buffs,dex:{key,until:NOW+3600000}}});
   return {ok:true,clicked:true};
 };
 yellow.onclick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry']);assert.equal(get('auto-track').checked,true);assert.equal(get('track-berry').getAttribute('aria-pressed'),'false');
 assert.match(get('track').innerHTML,/粉香香.*157,184/);
 assert.ok(get('list').rows.some(r=>r.dataset.id==='682'&&!r.dataset.fruitPlan&&!r.disabled));
 assert.equal(h.snapshot().items['enigma-berry'],1);assert.deepEqual(h.actions,[]);
 get('reservation-cancel').onclick();h.tick();
 assert.equal(get('auto-track').checked,false);assert.equal(get('track-berry').getAttribute('aria-pressed'),'false');
 assert.match(get('road-browse-status').textContent,/查看 K 157184/);
 assert.deepEqual(keys,['enigma-berry']);
});
test('明确把黄色树果方案入队时不立即消费；开始队列后该项目最多一次，果效消失不能重复投放',async()=>{
 const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();const get=id=>id==='list'&&h.elements.get('pc-road-target-results')?.hidden===false?h.elements.get('pc-road-target-results'):h.elements.get('pc-'+id);
 get('panel').hidden=false;get('tab-road').onclick();get('road-search').value='粉香香';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 const yellow=get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');assert.ok(yellow&&!yellow.disabled);
 const keys=[];h.ctx.PCG_BERRY_ACTIONS.eat=async(key,valid)=>{keys.push(key);assert.equal(valid(),true);const live=h.snapshot();h.setSave({...live,items:{...live.items,[key]:live.items[key]-1},buffs:{...live.buffs,dex:{key,until:NOW+3600000}}});return {ok:true,clicked:true};};
 get('road-queue-add').checked=true;yellow.onclick();await new Promise(setImmediate);h.tick();assert.deepEqual(keys,[]);assert.match(get('road-queue-note').textContent,/已添加明确树果限额/);
 get('road-queue-add').checked=false;get('road-queue-start').onclick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry']);assert.equal(h.snapshot().items['enigma-berry'],1);assert.equal(get('track-berry').getAttribute('aria-pressed'),'false');
 const live=h.snapshot();h.setSave({...live,buffs:{...live.buffs,dex:undefined}});h.advance(70000);h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry'],'每项限额只可一次，不因果效消失重复');
});
test('队列用果原生回执不明时暂停且仍保留原限额，不自动重放',async()=>{
 const a=userPage(58225),h=a.h;await new Promise(setImmediate);h.tick();const get=id=>id==='list'&&h.elements.get('pc-road-target-results')?.hidden===false?h.elements.get('pc-road-target-results'):h.elements.get('pc-'+id);
 get('panel').hidden=false;get('tab-road').onclick();get('road-search').value='粉香香';get('road-search').oninput({target:get('road-search')});get('road-find').onclick();h.tick();
 const yellow=get('list').rows.find(r=>r.dataset.id==='682'&&r.dataset.fruitPlan==='1');assert.ok(yellow&&!yellow.disabled);
 const keys=[];h.ctx.PCG_BERRY_ACTIONS.eat=async(key,valid)=>{keys.push(key);assert.equal(valid(),true);return {clicked:true,ok:false,reason:'回执未知'};};
 get('road-queue-add').checked=true;yellow.onclick();await new Promise(setImmediate);h.tick();assert.deepEqual(keys,[]);
 get('road-queue-start').onclick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();await new Promise(setImmediate);h.tick();
 assert.deepEqual(keys,['enigma-berry']);assert.equal(get('auto-track').checked,false);assert.match(get('road-queue-note').textContent,/额度|预算|暂停/);
 h.advance(70000);h.tick();await new Promise(setImmediate);h.tick();assert.deepEqual(keys,['enigma-berry']);
});
