const test=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs'),{save,load}=require('./helpers.cjs');
for(const which of ['dex','rank'])test('真实 HUD '+which+' 入培养仅展示对应形态的自有个体；多人同种不预选、不授予消费',()=>{
 const calls=[],ui=boot({setup(ctx){
   const nav=ctx.PCG_NATIVE_NAVIGATION;
   nav.read=()=>ctx.PCG_SAVE.read();nav.liveScope=()=>{const s=ctx.PCG_SAVE.read(),t=s.trainer,l=s.link;return t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all');};
   nav.natureInventory=req=>{assert.equal(req.scope,nav.liveScope());calls.push(['read',Array.from(req.ids||[])]);const all=ctx.PCG_SAVE.read().mons.filter(m=>!m.lent&&(!req.ids?.length||req.ids.includes(m.id))).map(m=>({...m,location:'pc',eligible:true,rank:1}));
     return {scope:nav.liveScope(),sourceReady:true,complete:true,filter:req.filter,shinyOnly:req.shinyOnly===true,offset:0,total:all.length,nextOffset:null,scanPage:true,rows:all};};
   for(const k of ['natureStatus','natureForecast','natureArm','natureAct','tradeArm','tradeAct','openDexMon'])nav[k]=()=>{calls.push([k]);throw Error('只读入口不能调用 '+k);};
 }});
 const mons=[{uid:'first',id:6,level:21,shiny:true},{uid:'second',id:6,level:86,shiny:true},{uid:'other',id:16,level:21,shiny:true}];ui.setSave(save({mons,dex:{6:{shiny:true,n:1}}}));
 const el=id=>ui.elements.get('pc-'+id);el('launcher').onclick();
 if(which==='dex'){el('dex-mode').value='forms';el('dex-region').value='all';el('dex-stock').value='all';el('dex-search').value='喷火龙';el('tab-dex').onclick();
   assert.match(el('dex-rows').innerHTML,/data-dex-nature="6"/);el('dex-rows').onclick({target:{dataset:{dexNature:'6'}}});}
 else{el('tab-growth').onclick();el('growth-ranking').onclick();el('rank-type').value='fire';el('rank-search').value='喷火龙';el('rank-search').oninput();
   assert.match(el('rank-rows').innerHTML,/<summary>[^]*data-rank-nature="6"[^]*<\/summary>/);el('rank-rows').onclick({target:{dataset:{rankNature:'6'}}});}
 assert.equal(el('growth-nature-body').hidden,false);assert.equal(el('nature-selected').hidden,true);
 assert.match(el('nature-list').innerHTML,/data-nature-uid="first" aria-pressed="false"/);assert.match(el('nature-list').innerHTML,/data-nature-uid="second" aria-pressed="false"/);
 assert.doesNotMatch(el('nature-list').innerHTML,/data-nature-uid="other"/);assert.equal(el('nature-start').disabled,true);assert.ok(calls.some(c=>c[1]?.[0]===6));
 assert.ok(calls.every(c=>c[0]==='read'));assert.notEqual(ui.ctx.PCG_BERRIES.scope(ui.snapshot()),ui.ctx.PCG_NATIVE_NAVIGATION.liveScope());
});
test('换号、实时缺失、只持有同族不同形态、借用或已送出均不能跳成自己的培养对象',()=>{
 const ctx=load(),api=ctx.PCG_RANKING,id=201,scope='42:7|all';
 const form={id:20101,uid:'unown-form',shiny:true,level:12},loan={id:201,uid:'borrowed',lent:true,shiny:true,level:10},listed={id:201,uid:'on-market',level:23,shiny:true};
 const local=save({mons:[form,loan,listed],mktOut:[{mon:listed}],dex:{20101:{shiny:true}}});
 const proj=ctx.PCG_DEX_OVERVIEW.project(local);
 assert.equal(api.natureIds(local).has(201),false);assert.equal(proj.rows.bonus.find(x=>x.id===201).natureOwned,false);
 for(const [sc,rows] of [[scope,[]],[scope,[form]],['other',[{id,uid:'x'}]]]){
   assert.equal(api.hasLiveIndividual({id,scope},{liveScope:()=>sc,natureInventory:()=>({scope:sc,rows,complete:true,sourceReady:true})}),false);}
 let switched=false;assert.equal(api.hasLiveIndividual({id,scope},{liveScope:()=>switched?'new':scope,natureInventory:()=>{switched=true;return {scope,rows:[{id,uid:'x'}],complete:true,sourceReady:true};}}),false);
});

test('真实 content 原生电脑点击打开新卡绑定精确 UID，点击紧凑性格入口直达指定个体，原生翻页无 UID 时仅列同形态',async()=>{
 const origin='https://pokecatch-online.app',calls=[],listeners=new Map(),nativeRoot={id:'modal-root',children:[]},afterEvents=[];let card=null,section=null,closed=0,h;
 const fixtureMons=[{uid:'first',id:6,baseId:6,level:10,rank:0,shiny:true,td:0,taste:null,location:'pc',eligible:true},{uid:'second',id:6,baseId:6,level:90,rank:0,shiny:true,td:0,taste:null,location:'pc',eligible:true},{uid:'other',id:16,baseId:16,level:40,rank:0,shiny:true,td:0,taste:null,location:'pc',eligible:true}];
 function makeCard(id,{otherModal=false}={}){
  const modal={classList:{contains:k=>k==='modal'},parentElement:nativeRoot};nativeRoot.children=otherModal?[modal,{classList:{contains:k=>k==='modal'}}]:[modal];
  const badges={after(n){section=n;n.isConnected=true;},querySelectorAll:()=>[]},img={getAttribute:key=>key==='src'?'assets/pokemon/art/'+id+'.gif':null};
  return {id,badges,isConnected:true,getClientRects:()=>[{}],querySelector:s=>s===':scope > .dc-top'?{}:null,closest:s=>s==='.modal.dexcard-modal.mon-modal'?modal:null,
   querySelectorAll:s=>s===':scope > .dc-top > .dc-id > .badges'?[badges]:s===':scope > .dc-top > .dc-hero > .w > img.art'?[img]:
    s===':scope > .dc-head > .dc-sum > .dc-x'?[{click(){closed++;card=null;}}]:[]};
 }
 h=boot({setup(ctx,els,doc){
  ctx.location={origin};ctx.URL=URL;doc.baseURI=origin+'/';doc.hidden=false;ctx.setTimeout=(fn,ms)=>{if(ms===0)afterEvents.push(fn);return 1;};ctx.clearTimeout=()=>{};
  doc.addEventListener=(type,fn)=>{if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);};
  const oldGet=doc.getElementById,oldCreate=doc.createElement;
  doc.getElementById=id=>id==='modal-root'?nativeRoot:oldGet(id);
  doc.querySelectorAll=s=>s==='#modal-root.open > .modal.dexcard-modal.mon-modal > .modal-body > .dexcard.v2.mon-card'&&card?[card]:[];
  doc.createElement=tag=>card&&tag==='div'?{isConnected:false,setAttribute(){},contains:b=>b?.panel===section,remove(){this.isConnected=false;}}:oldCreate(tag);
  const nav=ctx.PCG_NATIVE_NAVIGATION;nav.read=()=>ctx.PCG_SAVE.read();nav.available=()=>true;nav.liveScope=()=>{const t=ctx.PCG_SAVE.read().trainer;return t.since+':'+t.id+'|all';};
  const scope=()=>nav.liveScope(),P=ctx.PCG_NATURE_PLANNER;
  nav.natureInventory=req=>{assert.equal(req.scope,scope());const rows=fixtureMons.filter(m=>!req.ids?.length||req.ids.includes(m.id));calls.push(['read',req.scope]);return {scope:scope(),sourceReady:true,complete:true,filter:req.filter,shinyOnly:req.shinyOnly===true,offset:0,total:rows.length,nextOffset:null,scanPage:true,rows};};
  const read=req=>{assert.equal(req.scope,scope());calls.push(['uid',req.uid]);return {scope:scope(),complete:true,sourceReady:true,readOnly:true,safe:true,observedAt:Date.now(),mon:fixtureMons.find(m=>m.uid===req.uid),stock:Object.fromEntries(P.ITEMS.map(k=>[k,10])),forecast:[],recommendation:{output:{kind:'single',up:'atk',dn:'spa'}}};};
  nav.natureForecast=read;nav.natureStatus=read;
  for(const k of ['natureArm','natureAct','tradeArm','tradeAct','openDexMon'])nav[k]=()=>assert.fail('导航不应执行 '+k);
 }});
 h.setSave(save({mons:fixtureMons}));const el=id=>h.elements.get('pc-'+id);
 const trigger=async(uid,id)=>{const cell={isConnected:true,getAttribute:k=>k==='data-uid'?uid:null};const e={isTrusted:true,button:0,target:{closest:s=>s.includes('#pc-grid')?cell:null}};
   for(const fn of listeners.get('click')||[])fn(e);
   // A trusted Chrome event may drain microtasks between capture and target listeners.
   await new Promise(r=>setImmediate(r));Promise.resolve().then(()=>{card=makeCard(id);});await Promise.resolve();
   while(afterEvents.length)afterEvents.shift()();h.tick();};
 const click=()=>{const panel=section,btn={panel,dataset:{},closest:s=>s==='.pcg-rank-nature-chip'?btn:null};panel.onclick({isTrusted:true,target:btn,preventDefault(){},stopPropagation(){}});};
 await trigger('second',6);assert.match(section.innerHTML,/pcg-rank-nature-chip[^>]*data-nature-source="uid"/);click();assert.equal(el('panel').hidden,false);assert.equal(el('growth-nature-body').hidden,false);assert.equal(el('nature-selected').hidden,false);
 assert.ok(calls.some(c=>c[0]==='uid'&&c[1]==='second'));assert.ok(!calls.some(c=>c[0]==='uid'&&c[1]==='first'));assert.equal(closed,1);
 el('nature-back').onclick();calls.length=0;card=makeCard(6);h.tick();assert.match(section.innerHTML,/data-nature-source="species"/);click();assert.equal(el('nature-selected').hidden,true);assert.match(el('nature-list').innerHTML,/data-nature-uid="first"/);assert.match(el('nature-list').innerHTML,/data-nature-uid="second"/);assert.ok(!calls.some(c=>c[0]==='uid'));
 // Any extra modal disables automatic dismissal.
 card=makeCard(6,{otherModal:true});h.tick();const before=closed;click();assert.equal(closed,before);assert.match(section.innerHTML,/请关闭精灵详情/);
});

test('账号原生 scope 与哈希 scope 仅在实时背包完全一致时转换，切号及联动换包不复用',()=>{
 const ctx=load(),api=ctx.PCG_RANKING;
 let current=save({link:{from:'kanto',to:'johto',side:'from'}}),native='1700000000:42|kanto>johto:from';
 const old=ctx.PCG_BERRIES.scope(current),nav={liveScope:()=>native,read:()=>current};
 assert.equal(api.nativeScope(old,nav),native);assert.equal(api.nativeScope('unknown',nav),'');
 native='1700000000:42|kanto>johto:to';assert.equal(api.nativeScope(old,nav),'');
 current={...current,link:{...current.link,side:'to'}};assert.equal(api.nativeScope(old,nav),'');assert.equal(api.nativeScope(ctx.PCG_BERRIES.scope(current),nav),native);
 current={...current,trainer:{...current.trainer,id:43}};assert.equal(api.nativeScope(ctx.PCG_BERRIES.scope(current),nav),'');
});
test('实力榜目的个体刚离开时不跳转且失败提示不过一个 UI 刷新就消失',()=>{
 const h=boot({setup(ctx){
  const nav=ctx.PCG_NATIVE_NAVIGATION;nav.read=()=>ctx.PCG_SAVE.read();nav.liveScope=()=>{const s=ctx.PCG_SAVE.read();return s.trainer.since+':'+s.trainer.id+'|all';};
  nav.natureInventory=req=>({scope:nav.liveScope(),complete:true,sourceReady:true,rows:[],total:0});
 }});
 h.setSave(save({mons:[{uid:'held',id:6,shiny:true,level:40}]}));const el=id=>h.elements.get('pc-'+id);el('launcher').onclick();el('tab-growth').onclick();el('growth-ranking').onclick();el('rank-type').value='fire';el('rank-search').value='喷火龙';el('rank-search').oninput();
 const e={target:{dataset:{rankNature:'6'}},preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};
 el('rank-rows').onclick(e);assert.equal(e.prevented,true);assert.equal(e.stopped,true);assert.equal(el('growth-ranking-body').hidden,false);assert.match(el('rank-status').textContent,/没有可读取/);h.tick();assert.match(el('rank-status').textContent,/没有可读取/);
});
