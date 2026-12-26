'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),F=require('../nature-forecast.js');
const stats=['atk','def','spa','spd','spe'],ITEM={atk:'taste-spicy',def:'taste-sour',spa:'taste-dry',spd:'taste-bitter',spe:'taste-sweet'};
const copy=x=>JSON.parse(JSON.stringify(x));
function freeze(o){if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const v of Object.values(o))freeze(v);}return o;}
function fixture(){
  const mon=(uid,id,taste=null,td=0)=>({uid,id,level:60,rank:5,shiny:false,taste,td});
  const initial={h:'spa',up:{atk:10},sw:{},n:2};
  const save=freeze({mons:[mon('mine',25,initial,5),mon('new',4),mon('team',6),mon('borrowed',9),mon('away',10),mon('dup',11),mon('dup',12),mon('f:foreign',13),{...mon('lent',14),lent:true}],
    team:['team'],under:{slots:[{mons:[{uid:'away'}]}]},worldOuts:[{mon:{uid:'borrowed'}}],
    items:{'mystery-candy':2,'taste-spicy':9,'taste-sweet':30}});
  const rolls=[],fed=[];
  const tastes={ITEM,valid(t){return !!t&&stats.includes(t.h)&&Object.keys(t.up).every(k=>stats.includes(k)&&k!==t.h);},
    natureOf(t){if(!t)return null;const keys=Object.keys(t.up).sort((a,b)=>t.up[b]-t.up[a]);return {up:keys[0]||null,dn:t.h,key:keys.length?keys[0]+t.h:'none'};},
    mult(t,k){return !t?1:1+(t.up[k]||0)/125-(t.h===k?.2:0);},
    draw(old,rng){const hates=stats.filter(k=>k!==old?.h),h=hates[Math.floor(rng()*hates.length)],likes=stats.filter(k=>k!==h),u=likes[Math.floor(rng()*likes.length)];if(old)old.n=999;return {h,up:{[u]:12},sw:{},n:0};},
    feed(old,k){fed.push(k);if(!old||old.h===k||(old.up[k]||0)>=25)return {no:'blocked'};const next={h:old.h,up:{[k]:(old.up[k]||0)+1},sw:{},n:old.n+1};old.n=999;return {t:next};}};
  const game={rankOf:m=>Math.min(5,Math.max(0,Math.floor(+m?.rank||0))),getMon:k=>save.mons.find(m=>m.uid===k),bagOk:()=>null,tastesOpen:()=>true,itemCount:k=>save.items[k]??0,
    fixedRoll(kind,key,draw){rolls.push([kind,key,draw]);return draw===0?.26:.99;},
    useMystery(){throw Error('不得使用彩虹');},feedTaste(){throw Error('不得喂食');},save(){throw Error('不得保存');}};
  return {env:{game,tastes,config:{UNDERGROUND:{RANK_MAX:5},TASTES:{MAX:25,CAP:.2,DIS0:.2,RAISED:2}},forms:{baseOf:id=>id},save,scope:'owner-a|bag',sourceReady:true,safe:false,observedAt:100},rolls,fed,initial};
}
test('真实拥有电脑及主队分页，只投影唯一可核实个体，借用/地下/挂单与重复UID排除',()=>{
  const {env,rolls}=fixture(),a=F.inventory(env,{offset:0,limit:1,filter:'ranked'});
  assert.equal(a.complete,true);assert.equal(a.total,2);assert.equal(a.rows[0].uid,'new');assert.equal(a.nextOffset,1);
  const team=F.inventory(env,{filter:'ranked',offset:1}).rows[0];assert.equal(team.uid,'team');assert.equal(team.location,'team');assert.equal(team.eligible,true);
  assert.equal(a.rows[0].nature.up,null);assert.equal(a.rows[0].rank,5);assert.equal(a.rows[0].eligible,true);assert.equal(a.rows[0].taste,undefined);
  const b=F.inventory(env);assert.equal(b.total,1);assert.equal(b.rows[0].uid,'mine');assert.equal(b.rows[0].nature.up,'atk');assert.equal(b.rows[0].nature.dn,'spa');
  assert.equal(b.nextOffset,null);assert.ok(Math.abs(b.rows[0].nature.boost-.08)<1e-6);assert.deepEqual(rolls,[]);
  assert.equal(F.inventory(env,{scope:'other',offset:0,limit:1}).complete,false);
  assert.equal(F.inventory(env,{offset:0,limit:101}).complete,false);
  assert.deepEqual(F.inventory(env,{filter:'all'}).rows.map(r=>r.uid),['new','team','mine']);
  assert.equal(F.inventory(env,{filter:'shiny'}).complete,false);
});
test('彩虹方块按当前 UID:td 严格逐次原生draw，口味方块对副本预测目标，无写入、无消耗、无原始随机种子',()=>{
  const {env,rolls,fed,initial}=fixture(),before=JSON.stringify(env.save),r=F.preview(env,{scope:env.scope,uid:'mine',horizon:3,target:{up:'atk',dn:'spa',boost:.2}});
  assert.equal(r.complete,true);assert.equal(r.safe,false);assert.equal(r.mon.td,5);assert.equal(r.mon.taste.n,2);assert.equal(r.mon.nature.up,'atk');assert.equal(r.mon.nature.dn,'spa');
  assert.deepEqual(rolls,[['taste','mine:5',0],['taste','mine:5',1],['taste','mine:6',0],['taste','mine:6',1],['taste','mine:7',0],['taste','mine:7',1]]);
  assert.equal(r.forecast.length,3);assert.deepEqual(r.forecast.map(x=>x.td),[6,7,8]);assert.equal(r.rows[0].dn,'def');assert.equal(r.rows[0].up,'spe');
  assert.equal(r.plan.rainbows,0);assert.equal(r.plan.flavorStat,'atk');assert.equal(r.plan.flavorCount,15);assert.equal(r.plan.flavorShort,6);assert.equal(r.plan.available,false);
  assert.ok(Math.abs(r.plan.final.boost-.2)<1e-7);assert.equal(r.stock['mystery-candy'],2);assert.equal(r.stock['taste-spicy'],9);
  assert.equal(JSON.stringify(env.save),before);assert.equal(initial.n,2);assert.ok(fed.length>=15);assert.doesNotMatch(JSON.stringify(r),/seed|fixedRoll/);
});
test('目标不同减项须消耗精确彩虹次数，指定颜色普通方块只负责对应增项；可按指定td限定',()=>{
  const {env}=fixture(),r=F.preview(env,{uid:'mine',horizon:3,target:{up:'spe',dn:'def',boost:.2}});
  assert.equal(r.plan.rainbows,1);assert.equal(r.plan.targetTd,6);assert.equal(r.plan.flavorCount,13);assert.equal(r.plan.flavorItem,'taste-sweet');assert.equal(r.plan.available,true);
  const other=F.preview(env,{uid:'mine',horizon:3,target:{up:'spe',dn:'def',td:7}});
  assert.equal(other.plan,null,'指定td不匹配时不能引用其它步作为目标');
  const untouched=F.preview(env,{uid:'new',horizon:15});
  assert.equal(untouched.mon.taste,null);assert.equal(untouched.mon.td,0);assert.equal(untouched.forecast.length,15);assert.equal(untouched.plan,null);
});
test('缺失来源、未知规则、非法个体、预算或原生随机调用变化均停止预测，不发出任何喂食',()=>{
  const {env}=fixture();
  for(const uid of ['borrowed','away','dup','f:foreign','lent','not-owned'])assert.equal(F.preview(env,{uid}).complete,false,uid);
  assert.equal(F.preview({...env,sourceReady:false},{uid:'mine'}).complete,false);
  assert.equal(F.preview(env,{uid:'mine',horizon:65}).complete,false);
  assert.equal(F.preview(env,{uid:'mine',target:{up:'atk',dn:'atk'}}).complete,false);
  const limited={...env,game:{...env.game,bagOk:()=> 'link restriction'}};
  const r=F.preview(limited,{uid:'mine',horizon:1,target:{up:'atk',dn:'spa'}});
  assert.equal(r.mon.eligible,false);assert.equal(r.plan.available,false);
  const broken={...env,tastes:{...env.tastes,draw(){return {h:'atk',up:{spa:1},n:0,sw:{}};}}};
  assert.equal(F.preview(broken,{uid:'mine'}).complete,false);
  assert.equal(F.preview({...env,game:{...env.game,itemCount:()=>999}},{uid:'mine'}).complete,false);
});

test('待补全只列原生已经实际喂过且总正增益不足20%的合法个体，展示所有正项',()=>{
 const {env}=fixture(),newmon=(uid,id,taste)=>({uid,id,level:60,td:0,taste});
 const mons=[newmon('innate',1,{h:'spd',up:{atk:12},n:0}),newmon('paid',2,{h:'spd',up:{atk:10,spe:6},n:2}),
   newmon('full',3,{h:'spd',up:{atk:15,spe:10},n:20}),newmon('furfrou',676,{h:'spd',up:{atk:10},n:1})];
 const e={...env,save:{...env.save,mons},game:{...env.game,getMon:k=>mons.find(m=>m.uid===k)}};
 const r=F.inventory(e),rows=Object.fromEntries(r.rows.map(x=>[x.uid,x]));
 assert.equal(r.complete,true);assert.equal(r.total,2);assert.equal(rows.innate,undefined);
 assert.equal(rows.paid.tasteInvested,true);assert.equal(rows.paid.needsTopUp,true);assert.deepEqual(rows.paid.positiveStats,['atk','spe']);
 assert.ok(Math.abs(rows.paid.boostTotal-.128)<1e-7);assert.ok(rows.paid.nature.multipliers.atk>1);assert.ok(rows.paid.nature.multipliers.spe>1);
 assert.equal(rows.full,undefined);assert.equal(rows.furfrou.eligible,false);assert.equal(rows.furfrou.needsTopUp,true);
});

test('彩虹预测展示减项与所有合法指定颜色；补全可选不同于既有正项的颜色，不重抽并预告损失',()=>{
 const {env}=fixture(),r=F.preview(env,{uid:'mine',horizon:3,target:{up:'spe',dn:'spa',topUpStat:'spe',totalBoost:.2}});
 assert.equal(r.complete,true);assert.ok(r.plan);assert.equal(r.plan.rainbows,0);assert.equal(r.plan.targetTd,5);
 assert.equal(r.plan.final.up,'spe');assert.equal(r.plan.final.dn,'spa');assert.equal(r.plan.needsConfirmation,true);
 assert.equal(r.plan.effectChanges[0].stat,'atk');assert.equal(r.plan.effectChanges[0].lost,true);
 assert.ok(r.mon.allowedFlavorStats.includes('spe'));assert.ok(!r.mon.allowedFlavorStats.includes('spa'));
 assert.ok(r.rows.every(x=>x.allowedFlavorStats.length===4&&!x.allowedFlavorStats.includes(x.dn)));
 assert.ok(r.rows.every(x=>x.flavor===null),'补全模式绝不提出彩虹方案');
 const confirmed=F.preview(env,{uid:'mine',horizon:0,target:{up:'spe',dn:'spa',topUpStat:'spe',totalBoost:.2,allowTradeoff:true}});
 assert.equal(confirmed.plan.needsConfirmation,false);assert.equal(confirmed.plan.rainbows,0);
 assert.equal(F.preview(env,{uid:'mine',target:{up:'spe',dn:'def',topUpStat:'spe',totalBoost:.2}}).plan,null);
 assert.equal(F.preview(env,{uid:'mine',target:{up:'spe',dn:'spa',topUpStat:'spe',totalBoost:.2,td:6}}).plan,null);
 assert.equal(F.preview(env,{uid:'new',target:{up:'spe',dn:'spa',topUpStat:'spe',totalBoost:.2}}).plan,null);
});

test('已升阶及满阶由原生rankOf和实时上限判定；无性格只认缺少taste，分页仅传匹配名单',()=>{
 const {env}=fixture(),mons=[{uid:'rank0',id:1,level:100,rank:0},{uid:'rank1',id:2,level:60,rank:1},{uid:'rank4',id:3,level:60,rank:4},{uid:'rank5',id:4,level:60,rank:5},{uid:'hateOnly',id:5,level:60,rank:5,taste:{h:'def',up:{},sw:{},n:0}},{uid:'initial',id:6,level:60,rank:5,taste:{h:'def',up:{atk:10},n:0}},{uid:'unknown',id:7,level:60,rank:5,taste:{h:'bad'}}];
 const calls=[],e={...env,save:{...env.save,mons},game:{...env.game,getMon:k=>{calls.push(k);return mons.find(m=>m.uid===k);}}};
 const a=F.inventory(e,{filter:'ranked',limit:1});assert.equal(a.total,3);assert.equal(a.nextOffset,1);assert.equal(a.rows[0].uid,'rank1');assert.deepEqual(calls,['rank1','rank4','rank5']);
 const b=F.inventory(e,{filter:'ranked',offset:1,limit:100});assert.deepEqual(b.rows.map(m=>m.uid),['rank4','rank5']);
 const c=F.inventory(e,{filter:'maxrank'});assert.equal(c.total,1);assert.equal(c.rows[0].uid,'rank5');
 assert.equal(F.inventory({...e,config:{...e.config,UNDERGROUND:{RANK_MAX:4}}},{filter:'maxrank'}).rows[0].uid,'rank4');
 assert.equal(F.inventory({...e,config:{TASTES:e.config.TASTES}},{filter:'ranked'}).complete,false);
 assert.equal(F.inventory(e).total,0);
});

test('限定名称编号及仅异色先筛后分页；培育屋、地下通道只读也能列出口味不足',()=>{
 const {env}=fixture(),mon=(uid,id,shiny=true)=>({uid,id,level:60,rank:5,shiny,taste:{h:'atk',up:{spa:10},n:1,sw:{}}});
 const box=mon('box',25),resident=mon('resident',373),under=mon('under',373),team=mon('team',373,false),trade=mon('trade',373),duplicate=mon('duplicate',373);
 const save={...env.save,mons:[box,team,trade,duplicate],team:['team'],pension:{mons:[{mon:resident},{mon:duplicate}]},under:{slots:[{mons:[under]}]},worldOuts:[{mon:trade}]};
 const e={...env,save,game:{...env.game,getMon:k=>save.mons.find(x=>x.uid===k)}};
 const all=F.inventory(e);assert.equal(all.total,4);assert.deepEqual(new Set(all.rows.map(r=>r.location)),new Set(['pc','team','nursery','underground']));
 for(const r of all.rows.filter(x=>['nursery','underground'].includes(x.location)))assert.equal(r.eligible,false);
 assert.equal(all.rows.find(x=>x.uid==='team').eligible,true);
 const search=F.inventory(e,{filter:'search',ids:[373],shinyOnly:true,limit:1});
 assert.equal(search.total,2);assert.equal(search.rows[0].uid,'resident');assert.equal(search.rows[0].eligible,false);
 assert.equal(F.inventory(e,{filter:'search',ids:[]}).complete,false);
 assert.equal(F.inventory(e,{filter:'search',ids:[25]}).rows[0].uid,'box');
 const preview=F.preview(e,{uid:'resident',readOnly:true,horizon:15});assert.equal(preview.complete,true);assert.equal(preview.mon.eligible,false);assert.equal(preview.forecast.length,15);assert.equal(preview.plan,null);
});

test('电脑历史配队仅是预设；实际路线、战斗或当前活动才标记占用，列表与预测一致',()=>{
 const {env}=fixture();
 const saved={...env.save,eventTeams:{raid:['new'],card:['new'],'zone:123':['new']},link:{stash:{team:['new']}}};
 const e={...env,save:saved},row=()=>F.inventory(e,{filter:'ranked'}).rows.find(m=>m.uid==='new');
 assert.equal(row().location,'pc');assert.equal(row().eligible,true);
 assert.equal(F.preview(e,{uid:'new'}).mon.eligible,true);
 for(const adv of [{event:{id:'raid'}},{zone:{id:123}},{league:{team:['new']}},{battle:{allies:['new']}}]){
   saved.adv=adv;assert.equal(row().location,'reserved');assert.equal(row().eligible,true);
   assert.equal(F.preview(e,{uid:'new'}).mon.eligible,true);
   assert.equal(F.preview(e,{uid:'new',readOnly:true}).mon.eligible,false);
 }
 saved.adv={};saved.road=['new'];assert.equal(row().location,'reserved');
 saved.road=[];assert.equal(row().location,'pc');assert.equal(F.preview(e,{uid:'new'}).mon.eligible,true);
});

test('实际自有主队和路线活动队伍可完整预测并规划，错误背包及风险形态仍不允许喂食',()=>{
 const {env}=fixture(),mon=(uid,id=25,extra={})=>({uid,id,level:80,rank:5,shiny:true,td:3,taste:{h:'spa',up:{atk:23},n:3,sw:{}},...extra});
 const actual=mon('actual'),reserve=mon('reserve'),road=mon('road'),borrow=mon('t:borrow'),lent=mon('lent',25,{lent:true}),away=mon('away'),dup=mon('dup'),trim=mon('trim',676),trade=mon('trade'),locked=mon('locked');
 const save={...env.save,mons:[actual,reserve,road,borrow,lent,away,dup,trim,trade,locked],team:['actual','t:borrow','lent','away','dup','trim','trade','locked'],road:['actual','road'],adv:{battle:{allies:['actual','road']}},
  pension:{mons:[{mon:dup}]},under:{slots:[{mons:['away']}]},tradeOut:{mon:trade},worldOuts:[]};
 const e={...env,save,game:{...env.game,getMon:k=>save.mons.find(m=>m.uid===k),bagOk:m=>m.uid==='locked'?'错误地区':null}};
 const all=F.inventory(e),rows=new Map(all.rows.map(m=>[m.uid,m]));
 assert.equal(rows.get('actual').location,'team');assert.equal(rows.get('actual').eligible,true);
 assert.equal(rows.get('road').location,'reserved');assert.equal(rows.get('road').eligible,true);assert.equal(rows.get('reserve').location,'pc');
 for(const id of ['t:borrow','lent','away','dup','trade'])assert.equal(rows.has(id),false,id);
 assert.equal(rows.get('trim').eligible,false);assert.equal(rows.get('locked').eligible,false);
 const target={up:'atk',dn:'spa',boost:.2},preview=F.preview(e,{uid:'actual',target});
 assert.equal(preview.complete,true);assert.equal(preview.mon.location,'team');assert.equal(preview.mon.eligible,true);assert.equal(preview.plan.available,true);
 assert.equal(F.preview(e,{uid:'actual',readOnly:true}).mon.eligible,false);
 for(const id of ['t:borrow','lent','away','dup','trade'])assert.equal(F.preview(e,{uid:id}).complete,false,id);
 const r=F.preview(e,{uid:'road',target});assert.equal(r.mon.location,'reserved');assert.equal(r.mon.eligible,true);assert.equal(r.plan.available,true);
 const readonly=F.preview(e,{uid:'road',readOnly:true});assert.equal(readonly.mon.location,'reserved');assert.equal(readonly.mon.eligible,false);
 for(const id of ['trim','locked']){const r=F.preview(e,{uid:id,target});assert.equal(r.mon.eligible,false);assert.equal(r.plan.available,false);}
});
test('性格列表大库存逐页只做本页精确投影，与逐项全量核对同序同结果，跳过的精确筛选项不截断尾页',()=>{
 const {env}=fixture(),mons=Array.from({length:1375},(_,i)=>({uid:'m'+i,id:1+i%23,shiny:true,level:80,rank:3,taste:null}));
 const byId=new Map(mons.map(m=>[m.uid,m]));let projections=0;
 const e={...env,save:{...env.save,mons,team:[],under:null,worldOuts:[]},game:{...env.game,getMon:id=>{projections++;return byId.get(id);}}};
 const all=scanPage=>{let rows=[],offset=0,skipped=0;do{const p=F.inventory(e,{filter:'ranked',scanPage,offset});assert.equal(p.complete,true);rows.push(...p.rows);skipped+=p.skipped;offset=p.nextOffset;}while(offset!=null);return {rows,skipped};};
 const before=all(false);assert.equal(projections,14*1375);
 projections=0;assert.deepEqual(all(true),before);assert.equal(projections,1375);
 // Coarse top-up conditions include already full flavors; an empty exact first page must not hide the eligible tail.
 mons.forEach((m,i)=>{m.id=i+1;m.taste={h:'spd',up:{atk:25},sw:{},n:1};});mons.at(-1).taste.up.atk=10;
 let offset=0,found=[];do{const r=F.inventory(e,{filter:'topup',scanPage:true,offset});found.push(...r.rows.map(m=>m.uid));offset=r.nextOffset;}while(offset!=null);
 assert.deepEqual(found,['m1374']);
 // Through the picker entry the player opens: targeted scan, even with 13 empty projected slices.
 const U=require('../nature-ui'),els=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',hidden:false,checked:false,innerHTML:'',textContent:''}]));
 let now=4000,reads=0;const session={state:()=>({phase:'off'}),stop(){}};
 const ui=U.bind(id=>els.get(id),{session,scopeRead:()=>e.scope,clock:()=>now,inventoryRead:r=>{reads++;assert.equal(r.scanPage,true);return F.inventory(e,r);}});
 for(let i=0;i<14;i++){now+=1000;ui.pulse();}
 assert.equal(reads,14);assert.match(els.get('pc-nature-list').innerHTML,/m1374/);assert.match(els.get('pc-nature-inventory-note').textContent,/符合筛选 1 只/);
});
