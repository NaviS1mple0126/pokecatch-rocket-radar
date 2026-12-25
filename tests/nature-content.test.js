const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {boot}=require('./hud-selection-fixture.cjs'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const flush=()=>new Promise(r=>setImmediate(r));
test('真实内容页队伍椰蛋树在普通刷怪时经授权快速逐颗喂满，完成自动重读名单',async()=>{
 const native=nurseryHarness(),ns=native.namespace,s=native.get(),g=ns.Game;
 for(const file of ['nature-forecast.js','nature-planner.js','nature-native.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),native.native);
 const P=native.native.PCG_NATURE_PLANNER;
 ns.CONFIG.UNDERGROUND={RANK_MAX:5};ns.CONFIG.TASTES={MAX:25,CAP:.2,LIN:.4,LIKE0:.1,DIS0:.2,RAISED:2};
 ns.TASTES={ORDER:P.ORDER,ITEM:P.ITEM,valid:t=>P.normalizeTaste(t)!==undefined,natureOf:P.natureOf,mult:(t,k)=>P.multipliers(t)[k],
   draw:(t,r)=>P.forecast({uid:'y',td:0,taste:t},()=>r(),1)[0].taste,feed:(t,k)=>({t:P.feed(t,k)})};
 const m=g.getMon('y');m.id=103;m.rank=5;m.level=100;m.shiny=true;s.team.push('y');s.items=Object.fromEntries(P.ITEMS.map(k=>[k,99]));
 ns.FORMS.baseOf=id=>id;g.rankOf=m=>Math.min(5,m.rank||0);g.DEX={103:{},1:{legendary:false,mythical:false}};g.bagOk=()=>null;g.tastesOpen=()=>true;g.itemCount=k=>s.items[k]??0;g.fixedRoll=(_,__,sub)=>sub===0?.1:.8;
 g.useMystery=uid=>{native.calls.push(['rainbow',uid]);const before=m.taste??null;let sub=0;m.taste=ns.TASTES.draw(before,()=>g.fixedRoll('taste',uid+':'+(m.td??0),sub++));m.td=(m.td??0)+1;s.items[P.RAINBOW]--;native.advance(1);h.advance(1);return {taste:m.taste,before,trim:null};};
 g.feedTaste=(uid,stat)=>{native.calls.push(['flavor',uid,stat]);m.taste=ns.TASTES.feed(m.taste,stat).t;s.items[P.ITEM[stat]]--;native.advance(1);h.advance(1);return {t:m.taste,trim:null};};
 const memory=new Map(),records=[];const storage={async get(k){return {[k]:memory.get(k)};},async set(v){for(const [k,x] of Object.entries(v)){memory.set(k,JSON.parse(JSON.stringify(x)));if(k.startsWith('pcg.nature.pending'))records.push(x);}}};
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
 assert.equal(el('nature-selected').hidden,false);assert.equal(el('nature-forecast').innerHTML.match(/data-nature-td/g).length,11);
 el('nature-reserve-rainbow').value='0';el('nature-reserve-flavor').value='0';el('nature-horizon').value='10';
 const dn=native.bridge.natureStatus({uid:'y',horizon:1}).forecast[0].taste.h,up=dn==='spa'?'atk':'spa';
 el('nature-flavor').value=up;el('nature-flavor').onchange();
 el('nature-forecast').onclick({target:{closest:()=>({dataset:{natureTd:'1'}})}});assert.equal(el('nature-start').disabled,false);assert.equal(el('nature-start').textContent,'开始喂食');
 // Ordinary non-shiny combat permits feeding the actual team member while retaining route/party proof.
 s.adv={chapter:1,node:0,nodes:[{type:'wild'}],battle:{kind:'wild',wk:s.wildN-1,enemies:[{id:1,shiny:false}],allies:['y']}};
 const route=JSON.stringify([s.adv,s.team,s.wildN]);
 native.document.hidden=true;native.document.hasFocus=()=>false;
 const listReads=()=>native.requests.filter(r=>r.command==='natureInventory').length,readsBeforeStart=listReads();
 await el('nature-start').onclick();await flush();
 const startedAt=h.ctx.Date.now();
 for(let i=0;i<40;i++){await fast();if(m.taste?.up?.[up]===25)break;assert.equal(listReads(),readsBeforeStart);}
 assert.ok(h.ctx.Date.now()-startedAt<6500,'fast tick completes independently of the one-second UI refresh');
 assert.equal(native.calls[0]?.[0],'rainbow',el('nature-status').textContent);assert.equal(native.calls.filter(c=>c[0]==='rainbow').length,1);
 assert.ok(native.calls.slice(1).every(c=>c[0]==='flavor'&&c[2]===up));assert.equal(m.taste.up[up],25,JSON.stringify([native.calls,el('nature-status').textContent,m.taste]));assert.equal(m.taste.h,dn);assert.equal(m.td,1);
 assert.equal(JSON.stringify([s.adv,s.team,s.wildN]),route);assert.ok(records.some(r=>r?.stage==='prepared'));assert.ok(records.some(r=>r?.stage==='sent'));assert.equal(records.at(-1),null);
 // Let the actual session acknowledge completion; the first subsequent UI pulse reloads this category exactly once.
 for(let i=0;i<5&&listReads()===readsBeforeStart;i++)await next();
 assert.equal(listReads(),readsBeforeStart+1);assert.doesNotMatch(el('nature-list').innerHTML,/椰蛋树/);
 assert.equal(el('nature-selected').hidden,true);assert.equal(el('nature-start').disabled,true);assert.equal(el('nature-filter').value,'maxrank');
 await next();await next();assert.equal(listReads(),readsBeforeStart+1);

});
