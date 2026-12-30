const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs');
const clean=x=>JSON.parse(JSON.stringify(x));
test('绝对 K 的路由缓存只覆盖已验证的入图范围：普通推进复用，旧窗口失效/回退/环境与加成变化重算',()=>{
  const c=load(),cache=new Map(),s=save({adv:{chapter:0,unlocked:0}}),K=200,one={},two={};
  let predictions=0,condition='A',available=true;
  const engine={cacheKey:()=>condition,nodes:()=>[one,one,two,two],predict:(node,ch,k)=>{
    assert.equal(k,K);predictions++;return {id:node===one?1:10,level:10,candidates:[{id:node===one?1:10,probability:1}]};
  }};
  const odds={eligible:()=>available};
  const get=(base,K0=K)=>c.PCG_ROAD_DISPLAY_PLAN.buildRouting(cache,s,base,K0,engine,odds,0);
  const a=get(100);assert.equal(predictions,2);assert.equal(a.through,197);
  assert.equal(get(195),a);assert.equal(get(197),a);
  const b=get(198);assert.notEqual(b,a);assert.ok(b.species.filter(r=>r.safe).every(r=>r.entryK>=198));
  assert.equal(predictions,4);assert.notEqual(get(105),b);assert.equal(predictions,6);
  condition='B';get(106);assert.equal(predictions,8);
  available=false;assert.equal(get(107).species.length,0);available=true;assert.ok(get(108).species.length);
  s.adv.chapter=1;const before=predictions;get(109);assert.ok(predictions>before,'source change invalidates only the broad candidate cache');
});
test('物种跨章节、分段概率、窗口空洞与截止前后：按新索引选的每个入图点与独立朴素求解一致',()=>{
  const c=load();
  function reference(row,base,safeOnly){
    const plans=[];
    for(const r of row.routes){
      if(r.entryK<base)continue;
      const entries=[...new Set(row.routes.filter(x=>x.chId===r.chId&&x.probability>=r.probability&&x.entryK>=base).map(x=>x.entryK))].sort((a,b)=>a-b);
      const groups=[];for(const k of entries){if(groups.length&&k===groups.at(-1).end+1)groups.at(-1).end=k;else groups.push({start:k,end:k});}
      const window=groups.find(w=>r.entryK>=w.start&&r.entryK<=w.end),safe=!!window,normal=window.end>window.start;
      plans.push({...r,natural:false,entries,window,safe,normal,precise:!normal});
    }
    return plans.sort((a,b)=>Number(b.normal)-Number(a.normal)||b.probability-a.probability||a.entryK-b.entryK||(b.window.end-b.window.start)-(a.window.end-a.window.start))[0]||null;
  }
  for(let mask=1;mask<128;mask+=3){const routes=[];
    for(let ch=0;ch<3;ch++)for(let i=0;i<7;i++)if((mask>>(i+ch)%7)&1)routes.push({id:25,chId:ch,j:i,entryK:18-i,probability:[1,.7,.3][(i+ch)%3]});
    const row={routes};
    for(let base=11;base<=19;base++)for(const safe of [false,true])assert.deepEqual(clean(c.PCG_ROUTING.selectRoute(row,base,safe)),reference(row,base,safe));
  }
});
test('原生路由引擎按同一节点、同一章节与固定K复用，不对自定义动态路由猜测跨场有效期',()=>{
  const c=load(),cache=new Map(),s=save(),engine={cacheKey:()=>'a'},odds={eligible:()=>true};let builds=0;
  c.PCG_ROUTING.build=()=>{builds++;return [{id:25,entryK:200}];};
  const get=base=>c.PCG_ROAD_DISPLAY_PLAN.buildRouting(cache,s,base,200,engine,odds,0);
  get(1);get(1);get(2);assert.equal(builds,2);
});

test('缓存键随实际正在生效的果效/游走天气及粉蝶地区到期边界改变，不等待整分钟',()=>{
  const c=load(),t=Date.UTC(2026,11,26,12,15),base=save(),key=(s,now=t)=>c.PCG_ENCOUNTERS.create(s,now).cacheKey();
  for(const s of [
    {...base,buffs:{capture:{key:'golden-razz-berry',until:t+123}}},
    {...base,roam:{at:{382:{ch:1,until:t+123}}}},
    {...base,vivz:{z:'cn',at:t+123-30*86400000}},
  ]){assert.equal(key(s,t),key(s,t+122));assert.notEqual(key(s,t+122),key(s,t+123));}
  // Ordinary natural chapter progress does not invalidate the selected tracking context.
  assert.equal(key(base),key({...base,adv:{...base.adv,chapter:base.adv.chapter+1}}));
});

test('真实遭遇引擎固定K的捕获果新增方案：复算真实路线与四次投球，比较只读且不成为自动候选',()=>{
  // Game encounter phases/seasons follow browser-local date fields; fix those as well as the absolute weather slot.
  const now=Date.UTC(2026,11,27,12);
  class FixedUTCDate extends Date {
    static now(){return now;}
    constructor(...args){super(...(args.length?args:[now]));}
    getHours(){return this.getUTCHours();}
    getDate(){return this.getUTCDate();}
    getMonth(){return this.getUTCMonth();}
    getFullYear(){return this.getUTCFullYear();}
    getDay(){return this.getUTCDay();}
  }
  const c=load({Date:FixedUTCDate});
  const s=save({wildN:100,items:{'golden-razz-berry':2},adv:{chapter:2,unlocked:2,gifts:{},badges:[],capture:{on:true,shiny:true}}});
  const original=JSON.stringify(s),odds=c.PCG_ACTUAL_ODDS.create(s,now),engine=c.PCG_ENCOUNTERS.create(s,now),K=2262;
  assert.equal(engine.phase,'day');assert.equal(engine.season,'autumn');assert.equal(engine.slot,499548);
  const hit=c.PCG_ROAD_SHINY.scan(s,100).merged.find(h=>h.k===K);
  assert.ok(hit&&odds.next({merged:[hit]}));
  const rows=c.PCG_ROUTING.build(s,s.wildN,K,engine,ch=>odds.eligible(ch,hit.tier));
  const preview=c.PCG_TARGET_BERRIES.createPreview();
  let builds=0;
  const originalBuild=c.PCG_ROUTING.build;
  c.PCG_ROUTING.build=(...args)=>{builds++;return originalBuild(...args);};
  const options={base:100,now,includeNonBonusForms:'all'};
  assert.equal(preview(s,hit,rows,options).proposals.length,0);
  const result=preview(s,hit,rows,{...options,compareCapture:true});
  assert.equal(result.best,null);
  // Independently calculate the four-ball threshold per exact route, not from the preview result.
  const required=Math.max(...[0,1,2,3].map(i=>c.PCG_ROAD_SHINY.fixedRoll(s,'wildcatch',K,i)))**4;
  const candidates=Array.from(rows).filter(row=>c.PCG_ROUTING.selectRoute(row,s.wildN,true)&&
    (row.rate/255)*.6<=required&&(row.rate/255)*.6*1.5>required).map(row=>row.id).sort((a,b)=>a-b);
  assert.deepEqual(candidates,[10,16,19,21,50]);
  assert.deepEqual(Array.from(result.proposals,p=>p.track.id).sort((a,b)=>a-b),candidates);
  for(const p of result.proposals){
    const actual=rows.find(r=>r.id===p.track.id);
    assert.ok(c.PCG_ROUTING.selectRoute(actual,s.wildN,true));
    assert.equal(c.PCG_CAPTURE_OUTCOME.evaluate(s,actual,K,odds).state,'flee');
    assert.deepEqual(Array.from(p.keys),['golden-razz-berry']);
    const projected=c.PCG_TARGET_BERRIES.project(s,p.keys,now);
    assert.equal(c.PCG_CAPTURE_OUTCOME.evaluate(projected,p.track,K,c.PCG_ACTUAL_ODDS.create(projected,now)).state,'catch');
  }
  assert.equal(builds,0,'捕获果仅改变投球，不重建全图路由');
  assert.equal(JSON.stringify(s),original);
});

test('候选行家族阶段使用该路线已生成的概率；跨场只读显示不另做预测，换环境时证据同步更新',()=>{
 const c=load(),s=save({adv:{chapter:0,unlocked:0}}),cache=new Map(),one={},two={};
 let predicts=0,key='day';const engine={cacheKey:()=>key,nodes:()=>[one,one,two,two],predict:n=>{
  predicts++;const p=n===one?.8:.6,d=key==='day'?2:3;
  return {id:1,level:10,candidates:[{id:1,probability:p},{id:n===one?d:10,probability:1-p}]};
 }};
 const get=base=>c.PCG_ROAD_DISPLAY_PLAN.buildRouting(cache,s,base,200,engine,{eligible:()=>true},0);
 const a=get(100),r=a.species.find(r=>r.id===1);assert.equal(predicts,2);
 const expected=r.j<2?2:10;
 assert.deepEqual(clean(c.PCG_ROUTING.stageCandidates(r)).map(v=>v.id),[1,expected]);
 for(let i=0;i<10;i++)for(const row of get(101+i).species)assert.ok(c.PCG_ROUTING.stageCandidates(row));
 assert.equal(predicts,2);key='night';const b=get(111);assert.equal(predicts,4);
 const next=b.species.find(r=>r.id===1);assert.deepEqual(clean(c.PCG_ROUTING.stageCandidates(next)).map(v=>v.id),[1,next.j<2?3:10]);
 assert.equal(c.PCG_ROUTING.stageCandidates({...next,routes:clean(next.routes)}),undefined,'无同一原生路由对象时不会套用旧显示证据');
});

test('纯展示窗口不与执行共享可变对象：复制、回退、越过落点、不同K与自然路线均按实时输入计算',()=>{
  const c=load(),api=c.PCG_ROUTING,s=save({adv:{chapter:0,unlocked:0}});
  const node={},engine={nodes:()=>[node,node,node,node],predict:()=>({id:1,level:11,candidates:[{id:1,probability:1}]})};
  const [row]=api.build(s,100,110,engine);
  for(const b of [98,100,106,107,108,109,110,111])for(const K of [undefined,109,110]){
    const r={...row,K};
    assert.deepEqual(clean(api.displayRoute(r,b,true)),clean(api.selectRoute(r,b,true)));
  }
  assert.ok(Object.isFrozen(row.routes)&&row.routes.every(Object.isFrozen));
  const first=api.displayRoute(row,106,true);
  first.entries.length=0;first.window.start=-1;row.window.end=-3;row.entries.length=0;
  assert.deepEqual(clean(api.displayRoute(row,106,true)),clean(api.selectRoute(row,106,true)));
  const natural={...row,routes:[...row.routes,{...row.routes[0],natural:true,entryK:106,j:4}]};
  assert.equal(api.displayRoute(natural,106,true).natural,true);
  assert.equal(api.displayRoute({...row,routes:[]},106,true),null);
});

test('单区加成只核对当前图鉴：多地区结构、异形/未知与原地库存变更保持实时',()=>{
  const c=load(),api=c.PCG_ROAD_SHINY;
  for(const regions of [{a:[1,2],b:[50,51]},[{key:'a',dex:[1,2]},{key:'b',ids:[50,51]}]]){
    c.PCG_DEX_DATA={regions};
    c.PC_ENCOUNTER_DATA={forms:[{base:2,id:20001}]};
    const owned={1:true,20001:true};
    const s={dex:new Proxy(owned,{get(o,k){assert.notEqual(k,'50');assert.notEqual(k,'51');return o[k];}})};
    assert.deepEqual(clean(api.regionBonus(s,'a')),{key:'a',label:'a',complete:true,total:2,have:2,left:0,mult:2});
    delete owned[20001];assert.equal(api.regionBonus(s,'a').mult,1);
    assert.equal(api.regionBonus(s,'missing'),null);
    assert.equal(api.regions({dex:owned}).length,2);
  }
});
