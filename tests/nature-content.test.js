const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {boot}=require('./hud-selection-fixture.cjs'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const flush=()=>new Promise(r=>setImmediate(r));
for(const buy of [false,true])test('真实内容页队伍椰蛋树'+(buy?'先精确购买缺口再':'')+'逐颗喂满，保留完成详情',async()=>{
 const native=nurseryHarness({build:'cd5ebdd3b7'}),ns=native.namespace,s=native.get(),g=ns.Game;
 for(const file of ['nature-forecast.js','nature-planner.js','native-execution-compat.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),native.native);
 const P=native.native.PCG_NATURE_PLANNER;let disk=null;const persist=()=>{disk=JSON.stringify(s)};native.native.localStorage.getItem=k=>k==='synthetic-save'?disk:null;
 ns.CONFIG.UNDERGROUND={RANK_MAX:5};ns.CONFIG.TASTES={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2};
 ns.TASTES={ORDER:P.ORDER,ITEM:P.ITEM,valid:t=>P.normalizeTaste(t)!==undefined,natureOf:P.natureOf,mult:(t,k)=>P.multipliers(t)[k],
   draw:(t,r)=>P.forecast({uid:'y',td:0,taste:t},()=>r(),1)[0].taste,feed:(t,k)=>({t:P.feed(t,k)})};
 const m=g.getMon('y');m.id=103;m.rank=5;m.level=100;m.shiny=true;s.team.push('y');s.items=Object.fromEntries(P.ITEMS.map(k=>[k,99]));
 ns.FORMS.baseOf=id=>id;g.rankOf=m=>Math.min(5,m.rank||0);g.DEX={103:{},1:{legendary:false,mythical:false}};g.bagOk=()=>null;g.tastesOpen=()=>true;g.itemCount=k=>s.items[k]??0;g.fixedRoll=(_,__,sub)=>sub===0?.1:.8;
 g.useMystery=uid=>{native.calls.push(['rainbow',uid]);const before=m.taste??null;let sub=0;m.taste=ns.TASTES.draw(before,()=>g.fixedRoll('taste',uid+':'+(m.td??0),sub++));m.td=(m.td??0)+1;s.items[P.RAINBOW]--;persist();native.advance(1);h.advance(1);return {taste:m.taste,before,trim:null};};
 g.feedTaste=(uid,stat)=>{native.calls.push(['flavor',uid,stat]);m.taste=ns.TASTES.feed(m.taste,stat).t;s.items[P.ITEM[stat]]--;persist();native.advance(1);h.advance(1);return {t:m.taste,trim:null};};
 const memory=new Map(),records=[];const storage={async get(k){return {[k]:memory.get(k)};},async set(v){for(const [k,x] of Object.entries(v)){memory.set(k,JSON.parse(JSON.stringify(x)));if(k.startsWith('pcg.nature.pending'))records.push(x);}}};
 if(buy){
   s.items[P.RAINBOW]=0;s.items[P.ITEM.spa]=0;s.items[P.ITEM.atk]=0;s.tower={bp:1000};
   ns.CONFIG.TOWER={SHOP:Object.entries(P.prices).map(([id,price])=>({id,price,region:'unova',...(id===P.RAINBOW?{league:'unova'}:{})}))};
   ns.Tower={unlocked:()=>true};ns.STORY.regionUnlocked=()=>true;g.regionDone=()=>true;ns.UI={fmt:String};
   ns.App.show=page=>{ns.App.current=page;};
   let tab='tower',quantities={};const oldAll=native.document.querySelectorAll,oldOne=native.document.querySelector;
   // Reproduce the hidden stale game dialog that used to block all purchases.
   const stale={isConnected:true,hidden:true};native.document.querySelector=sel=>sel.includes('[aria-modal="true"]')?stale:oldOne(sel);
   function el(data,selected,onClick,text=''){return {dataset:data,isConnected:true,disabled:false,hidden:false,classList:{contains:k=>k==='on'&&selected},textContent:text,onclick:onClick,click:onClick};}
   native.document.querySelectorAll=sel=>{
     if(sel.includes('[aria-modal="true"]'))return [stale];
     if(!sel.startsWith('#screen-tower.active'))return oldAll(sel);
     if(ns.App.current!=='tower')return [];
     if(sel.includes('data-tw-tab'))return [el({twTab:'shop'},tab==='shop',()=>{tab='shop';})];
     if(tab!=='shop')return [];
     const item=sel.match(/data-tw-(?:q|buy)="([^"]+)"/)?.[1];if(!item)return [];
     if(sel.includes('data-tw-q')){const n=sel.match(/data-n="(\d+)"/)?.[1]??String(quantities[item]||1);
       return [el({twQ:item,n},String(quantities[item]||1)===n,()=>{quantities[item]=Number(n);})];}
     const qty=quantities[item]||1,cost=P.prices[item]*qty;
     return [el({twBuy:item},false,()=>{native.calls.push(['purchase',item,qty]);s.tower.bp-=cost;s.items[item]+=qty;persist();native.advance(1);h.advance(1);},String(cost))];
   };
 }
 const h=boot({clock:true,storage,setup(ctx){
   for(const method of ['liveScope','natureInventory','natureStatus','natureForecast','natureArm','natureAct','natureDisarm'])ctx.PCG_NATIVE_NAVIGATION[method]=native.bridge[method];
   ctx.PCG_NATIVE_NAVIGATION.read=()=>ctx.PCG_SAVE.read();
 }});
 // Two isolated test clocks represent the same browser wall clock, even under parallel test load.
 native.advance(h.ctx.Date.now()-native.native.Date.now());
 const el=id=>h.elements.get('pc-'+id),next=async()=>{h.advance(600);native.advance(600);h.tick();await flush();await flush();};
 const fast=async()=>{h.advance(150);native.advance(150);h.pulse();await flush();await flush();};
 el('auto-track').onchange({target:{checked:false}});await next();
 el('launcher').onclick();el('tab-growth').onclick();el('growth-nature').onclick();await next();
 el('nature-filter').value='maxrank';el('nature-filter').onchange();assert.match(el('nature-list').innerHTML,/椰蛋树.*队伍/);
 el('nature-list').onclick({target:{closest:()=>({dataset:{natureUid:'y'}})}});
 assert.equal(el('nature-selected').hidden,false);assert.equal(el('nature-picker').hidden,true);
 el('nature-reserve-rainbow').value='0';el('nature-reserve-flavor').value='0';el('nature-horizon').value='10';
 const dn=native.bridge.natureStatus({uid:'y',horizon:1}).forecast[0].taste.h,up=dn==='spa'?'atk':'spa';
 el('nature-recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'custom'}})}});el('nature-name').value=up+':'+dn;el('nature-name').onchange();el('nature-sequence').checked=true;el('nature-sequence').onchange();assert.equal(el('nature-forecast').innerHTML.match(/data-nature-td/g).length,11);
 el('nature-forecast').onclick({target:{closest:()=>({dataset:{natureTd:'1'}})}});assert.equal(el('nature-start').disabled,false);assert.match(el('nature-start').textContent,buy?/花 .+ 点购买并重抽/:/确认重抽并喂食/);if(buy)assert.match(el('nature-plan').innerHTML,/对战点/);
 // Ordinary non-shiny combat permits feeding the actual team member while retaining route/party proof.
 s.adv={chapter:1,node:0,nodes:[{type:'wild'}],battle:{kind:'wild',wk:s.wildN-1,enemies:[{id:1,shiny:false}],allies:['y']}};
 const route=JSON.stringify([s.adv,s.team,s.wildN]);
 native.document.hidden=true;native.document.hasFocus=()=>false;
 const listReads=()=>native.requests.filter(r=>r.command==='natureInventory').length,readsBeforeStart=listReads();
 await el('nature-start').onclick();await flush();
 const startedAt=h.ctx.Date.now();
 for(let i=0;i<90;i++){await fast();if(m.taste?.up?.[up]===25)break;assert.equal(listReads(),readsBeforeStart);}
 assert.ok(h.ctx.Date.now()-startedAt<(buy?14000:6500),'fast tick completes independently of the one-second UI refresh');
 const feedCalls=native.calls.filter(c=>c[0]!=='purchase');assert.equal(feedCalls[0]?.[0],'rainbow',el('nature-status').textContent);assert.equal(native.calls.filter(c=>c[0]==='rainbow').length,1);
 assert.ok(feedCalls.slice(1).every(c=>c[0]==='flavor'&&c[2]===up));
 if(buy){const buys=native.calls.filter(c=>c[0]==='purchase');assert.equal(buys.filter(c=>c[1]===P.RAINBOW).reduce((n,c)=>n+c[2],0),1);assert.equal(buys.filter(c=>c[1]===P.ITEM[up]).reduce((n,c)=>n+c[2],0),feedCalls.length-1);assert.equal(s.tower.bp,1000-150-20*(feedCalls.length-1));assert.equal(s.items[P.RAINBOW],0);assert.equal(s.items[P.ITEM[up]],0);assert.equal(ns.App.current,'pension');}
 assert.equal(m.taste.up[up],25,JSON.stringify([native.calls,el('nature-status').textContent,m.taste]));assert.equal(m.taste.h,dn);assert.equal(m.td,1);
 assert.equal(JSON.stringify([s.adv,s.team,s.wildN]),route);assert.ok(records.some(r=>r?.stage==='prepared'));assert.ok(records.some(r=>r?.stage==='sent'));assert.equal(records.at(-1),null);
 // Let the actual session acknowledge completion; the first subsequent UI pulse reloads this category exactly once.
 for(let i=0;i<5&&listReads()===readsBeforeStart;i++)await next();
 assert.equal(listReads(),readsBeforeStart+1);assert.doesNotMatch(el('nature-list').innerHTML,/椰蛋树/);
 assert.equal(el('nature-selected').hidden,false);assert.match(el('nature-current').innerHTML,/20/);assert.equal(el('nature-start').disabled,true);assert.equal(el('nature-filter').value,'maxrank');
 await next();await next();assert.equal(listReads(),readsBeforeStart+1);

});
