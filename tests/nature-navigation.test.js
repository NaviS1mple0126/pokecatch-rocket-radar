const test=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('./hud-selection-fixture.cjs'),{save,load}=require('./helpers.cjs');
for(const which of ['dex','rank'])test('真实 HUD '+which+' 入培养仅展示对应形态的自有个体；多人同种不预选、不授予消费',()=>{
 const calls=[],ui=boot({setup(ctx){
   const nav=ctx.PCG_NATIVE_NAVIGATION;
   nav.read=()=>ctx.PCG_SAVE.read();nav.liveScope=()=>ctx.PCG_BERRIES.scope(ctx.PCG_SAVE.read());
   nav.natureInventory=req=>{calls.push(['read',Array.from(req.ids||[])]);const all=ctx.PCG_SAVE.read().mons.filter(m=>!m.lent&&(!req.ids?.length||req.ids.includes(m.id))).map(m=>({...m,location:'pc',eligible:true,rank:1}));
     return {scope:nav.liveScope(),sourceReady:true,complete:true,filter:req.filter,shinyOnly:req.shinyOnly===true,offset:0,total:all.length,nextOffset:null,scanPage:true,rows:all};};
   for(const k of ['natureStatus','natureForecast','natureArm','natureAct','tradeArm','tradeAct','openDexMon'])nav[k]=()=>{calls.push([k]);throw Error('只读入口不能调用 '+k);};
 }});
 const mons=[{uid:'first',id:6,level:21,shiny:true},{uid:'second',id:6,level:86,shiny:true},{uid:'other',id:16,level:21,shiny:true}];ui.setSave(save({mons,dex:{6:{shiny:true,n:1}}}));
 const el=id=>ui.elements.get('pc-'+id);el('launcher').onclick();
 if(which==='dex'){el('dex-mode').value='forms';el('dex-region').value='all';el('dex-stock').value='all';el('dex-search').value='喷火龙';el('tab-dex').onclick();
   assert.match(el('dex-rows').innerHTML,/data-dex-nature="6"/);el('dex-rows').onclick({target:{dataset:{dexNature:'6'}}});}
 else{el('tab-growth').onclick();el('growth-ranking').onclick();el('rank-type').value='fire';el('rank-search').value='喷火龙';el('rank-search').oninput();
   assert.match(el('rank-rows').innerHTML,/data-rank-nature="6"/);el('rank-rows').onclick({target:{dataset:{rankNature:'6'}}});}
 assert.equal(el('growth-nature-body').hidden,false);assert.equal(el('nature-selected').hidden,true);
 assert.match(el('nature-list').innerHTML,/data-nature-uid="first" aria-pressed="false"/);assert.match(el('nature-list').innerHTML,/data-nature-uid="second" aria-pressed="false"/);
 assert.doesNotMatch(el('nature-list').innerHTML,/data-nature-uid="other"/);assert.equal(el('nature-start').disabled,true);assert.ok(calls.some(c=>c[1]?.[0]===6));
 assert.ok(calls.every(c=>c[0]==='read'));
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
