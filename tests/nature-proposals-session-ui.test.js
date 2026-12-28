'use strict';
const test=require('node:test'),A=require('node:assert/strict'),P=require('../nature-planner'),S=require('../nature-session'),U=require('../nature-ui');
test('真实 UI、方案规划、session 三层串联：购买后暂停，再确认只补剩余缺口，不重复购买',async()=>{
 let time=4000,mon={uid:'m1',id:25,baseId:25,td:7,taste:{h:'spe',up:{def:15},n:8,sw:{}},location:'pc',eligible:true,level:60,rank:3,shiny:true,needsTopUp:true};
 let stock=Object.fromEntries(P.ITEMS.map(k=>[k,0])),shop={bp:1000,prices:P.prices},held=false,arms=0,steps=[];
 const scope='own|all',rec={output:{kind:'single',up:'spa',dn:'atk'}};
 const read=(uid,range)=>({scope,observedAt:++time,sourceReady:true,safe:true,mon:structuredClone(mon),stock:structuredClone(stock),
   shop:structuredClone(shop),forecast:P.forecast(mon,(td,n)=>n===0?.1:.4,range),recommendation:rec});
 const db=new Map(),storage={get:async k=>({[k]:db.get(k)}),set:async v=>{for(const [k,x] of Object.entries(v))db.set(k,structuredClone(x));}};
 const session=S.create({planner:P,storage,read,now:()=>time,guard:own=>!held||own,lock:()=>{held=true;return true;},unlock:()=>{held=false;},
   arm(){arms++;return {ok:true,grant:arms,expires:time+100000};},disarm(){},
   act(intent){steps.push([intent.kind,intent.item,intent.quantity??1,intent.cost??0]);
     mon={...mon,td:intent.expected.td,taste:intent.expected.taste};stock=structuredClone(intent.expected.stock);
     if(intent.expected.shop)shop=structuredClone(intent.expected.shop);
     return {called:true,ok:true,item:intent.item,uid:intent.uid,after:read(mon.uid,0)};}});
 const e=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,dataset:{},innerHTML:'',textContent:''}]));
 const g=k=>e.get('pc-nature-'+k);g('filter').value='topup';g('reserve-rainbow').value=g('reserve-flavor').value='0';
 const ui=U.bind(k=>e.get(k),{scopeRead:()=>scope,visible:()=>true,clock:()=>time,planner:P,session,
   inventoryRead:r=>({...r,complete:true,total:1,nextOffset:null,rows:[mon]}),statusRead:r=>read(r.uid,r.horizon)});
 const dispatch=(key,value)=>({target:{closest:()=>({dataset:{[key]:value}})}}),step=async()=>{time+=250;await session.pulse();ui.pulse(true);};
 const choose=()=>{const td=g('choices').innerHTML.match(/data-nature-td="(\d+)"[^>]*><span class="pc-nature-choice-head"><b>改为目标性格/)?.[1];A.ok(td);g('choices').onclick(dispatch('natureTd',td));};
 ui.pulse(true);await new Promise(resolve=>setImmediate(resolve));g('list').onclick(dispatch('natureUid','m1'));A.equal(arms,0);A.equal(g('start').disabled,true);
 choose();A.match(g('recipient').innerHTML,/购买 470 对战点.*清空原有培养.*防御/);A.match(g('plan').innerHTML,/购买共 470 对战点/);
 await g('start').onclick();A.equal(arms,1);await step();A.equal(steps[0][0],'purchase');A.equal(shop.bp,850);
 g('stop').onclick();ui.pulse(true);A.equal(session.state().phase,'off');
 A.equal(g('requote').hidden,false);g('requote').onclick();A.equal(arms,1);
 A.match(g('plan').innerHTML,/购买共 320 对战点/);choose();await g('start').onclick();A.equal(arms,2);
 for(let i=0;i<45&&session.state().phase==='running';i++)await step();
 A.equal(session.state().phase,'done');A.equal(mon.taste.h,'atk');A.equal(mon.taste.up.spa,25);A.equal(shop.bp,530);
 A.equal(steps.filter(s=>s[0]==='purchase'&&s[1]===P.RAINBOW).length,1);
 A.equal(steps.filter(s=>s[0]==='rainbow').length,1);A.equal(steps.filter(s=>s[0]==='flavor').length,16);
 A.equal((await session.history(scope))[0].spentBP,320,'本次历史仅计第二次授权实际新增消费');
});
