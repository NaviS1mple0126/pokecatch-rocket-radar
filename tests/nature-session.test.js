const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js'),S=require('../nature-session.js');
function fixture(){
 let time=4000,safe=true,guard=true,held=false,calls=0,arms=0,uncertain=false,replyReject=false,actualScope='42:123|all';
 const mon={uid:'one',id:25,baseId:25,td:7,taste:{h:'spa',up:{atk:23},sw:{},n:14},eligible:true};
 let current={scope:actualScope,observedAt:time,sourceReady:true,safe:true,mon,stock:Object.fromEntries(P.ITEMS.map(k=>[k,30])),forecast:[]};
 const backing=new Map(),storage={async get(k){return {[k]:backing.get(k)};},async set(v){for(const [k,x] of Object.entries(v))backing.set(k,JSON.parse(JSON.stringify(x)));}};
 const read=()=>JSON.parse(JSON.stringify({...current,scope:actualScope,safe,observedAt:++time}));
 const notices=[],controller=S.create({read,planner:P,storage,guard:own=>guard&&(!held||own),lock:()=>{if(held)return false;held=true;return true;},unlock:()=>{held=false;},now:()=>time,status:s=>notices.push(s.text),
  arm(){arms++;return {ok:true,grant:1,expires:time+100000};},disarm(){},
  act(intent){calls++;if(replyReject)return {available:true,called:false,retryable:true};if(uncertain)return {available:true,called:true,ok:false};
   current={...current,mon:{...current.mon,td:intent.expected.td,taste:intent.expected.taste},stock:intent.expected.stock};return {called:true,ok:true,uid:intent.uid,item:intent.item,after:read()};}});
 const cfg={enabled:true,scope:actualScope,uid:mon.uid,target:{up:'atk',dn:'spa',boost:.2,td:7},allowRainbow:false,allowFlavor:true,maxRainbow:0,maxFlavor:5,reserveRainbow:0,reserveFlavor:0};
 return {controller,read,cfg,backing,notices,calls:()=>calls,arms:()=>arms,unsafe:()=>{safe=false;},safe:()=>{safe=true;},guard:v=>{guard=v;},advance:n=>{time+=n;},unknown:()=>{uncertain=true;},reject:()=>{replyReject=true;},switchAccount:()=>{actualScope='99:123|all';}};
}
test('授权可以在暂不安全时排队，安全后只逐颗喂选中口味并在目标达成时停止',async()=>{
 const h=fixture();h.unsafe();assert.equal(await h.controller.start(h.cfg,h.read()),true);assert.equal(h.controller.state().phase,'waiting');
 await h.controller.pulse();assert.equal(h.calls(),0);assert.equal(h.arms(),0);
 h.safe();await h.controller.pulse();assert.equal(h.arms(),1);assert.equal(h.controller.state().phase,'running');
 for(let i=0;i<6&&h.controller.state().phase==='running';i++){h.advance(600);await h.controller.pulse();}
 assert.equal(h.controller.state().phase,'done');assert.ok(h.calls()>=1&&h.calls()<=5);assert.equal(h.controller.state().spentRainbow,0);assert.equal(h.read().stock['mystery-candy'],30);assert.equal(h.read().stock['taste-spicy'],30-h.calls());
});
test('原生未知结果持久记录阻止重复，明确未调用可有界重试',async()=>{
 const h=fixture();h.unknown();await h.controller.start(h.cfg,h.read());await h.controller.pulse();
 assert.equal(h.calls(),1);assert.equal(h.controller.state().phase,'stopped');assert.ok(h.controller.state().blocked);
 h.advance(2000);await h.controller.pulse();assert.equal(h.calls(),1);
 assert.equal(await h.controller.start(h.cfg,h.read()),false);assert.equal(h.calls(),1);
 assert.equal(await h.controller.acknowledge(h.cfg.scope,false),false);assert.equal(await h.controller.acknowledge(h.cfg.scope,true),true);
 const q=fixture();q.reject();await q.controller.start(q.cfg,q.read());for(let i=0;i<4;i++){q.advance(1600);await q.controller.pulse();}
 assert.equal(q.calls(),3);assert.equal(q.controller.state().phase,'stopped');assert.equal(q.controller.state().spentFlavor,0);
});
test('等待安全期间切换账号即停止，不调用原生授权或喂食',async()=>{
 const h=fixture();h.unsafe();await h.controller.start(h.cfg,h.read());h.switchAccount();h.safe();await h.controller.pulse();assert.equal(h.controller.state().phase,'stopped');assert.equal(h.arms(),0);assert.equal(h.calls(),0);
});
