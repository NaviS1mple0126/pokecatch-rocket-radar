const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {load,save}=require('./helpers.cjs');
const flush=()=>new Promise(r=>setImmediate(r));
test('首页运行摘要只使用同账号、真实实时路闪，非当前账号与同类果冲突不显示提醒',()=>{
 const ctx=load(),s=save({items:{'starf-berry':1},buffs:{shiny:{key:'starf-berry',until:Date.now()+120000}}}),scope=ctx.PCG_TRADE_PLAN.account(s),region=ctx.PCG_BERRIES.scope(s);
 const view={snapshot:{scope},save:s,base:{live:true,base:100},target:{id:10,name:'精灵',K:108,scope:region},auto:true,near:true,eta:[1000,2000],
  berry:{loaded:true,scope:region,enabled:1,rows:[{key:'starf-berry',name:'星桃果',family:'shiny',selected:true,amount:1,config:{reserve:1},remaining:120000,until:Date.now()+120000}]},
  house:{kind:'ready',residents:[{}],slots:4,eggs:[{ready:true}],incubator:4,clock:true},nursery:{scope,enabled:true,collectEnabled:false,phase:'armed'},trade:{scope:'other',needsReview:true}};
 const r=ctx.PCG_TODAY_OVERVIEW.project(view);assert.equal(r.road.remaining,8);assert.equal(r.road.near,true);assert.equal(r.berry.rows[0].shortage,true);assert.equal(r.nursery.readyEggs,1);assert.equal(r.trade,null);
 assert.equal(ctx.PCG_TODAY_OVERVIEW.project({...view,auto:false}).road.near,false);
 assert.equal(ctx.PCG_TODAY_OVERVIEW.project({...view,target:{...view.target,scope:'old'}}).road,null);
 assert.equal(ctx.PCG_TODAY_OVERVIEW.project({...view,snapshot:{scope:'old'}}),null);
 const other={...s,buffs:{shiny:{key:'pomeg-berry',until:Date.now()+120000}}};
 const actual=ctx.PCG_BERRIES.active(other,'shiny');
 if(actual&&actual.key!=='starf-berry')assert.equal(ctx.PCG_TODAY_OVERVIEW.project({...view,save:other}).berry.rows[0].shortage,false);
});
test('真实首页 runtime 收获每20秒低频采样、账号/北京时间日切拒绝旧回包；只读不触发导航',async()=>{
 const dir=path.join(__dirname,'..');let now=Date.parse('2026-12-26T12:00:00Z'),scope='1:1|all',valid=true,reads=0,rendered=[],msgs=[],nav=0;
 class Clock extends Date{static now(){return now;}}
 const root={Date:Clock,Intl,document:{getElementById(){nav++;return null;}},PCG_TODAY_TASKS:{compute:s=>({dayKey:s?'2026-12-26':null,gameTime:s?.gameTime??null,tasks:[]}),dayKey:()=> '2026-12-26'},
  PCG_TODAY_ROAD_LEDGER:{dateKey:time=>new Date(time+8*3600000).toISOString().slice(0,10)},
  PCG_TODAY_UI:{bind:()=>({render:(t,r,o,s)=>rendered.push({o,s}),avatar(){}})},PCG_TODAY_ALERTS:{build:()=>[]},
  PCG_NATIVE_NAVIGATION:{dailyStatus:()=>valid?{scope,observedAt:now,lost:false,clockSure:true,gameTime:now,stats:{shinyMet:0,shinyGot:0}}:null,
   harvestStatus:()=>{reads++;return {scope,observedAt:now,gameTime:now,recent:[],dexIds:[]};}},PCG_TODAY_ROAD:{observe:()=>Promise.resolve(null)},
  chrome:{runtime:{sendMessage:m=>new Promise(resolve=>msgs.push({m,resolve}))}}};
 root.window=root;vm.runInNewContext(fs.readFileSync(path.join(dir,'today-runtime.js'),'utf8'),root);
 const app=root.PCG_TODAY_RUNTIME.bind({},()=>true,{}),day=()=>root.PCG_TODAY_ROAD_LEDGER.dateKey(now);
 app.pulse();assert.equal(reads,1);assert.equal(msgs.length,1);
 const count=rendered.length;for(let i=0;i<10;i++){now+=75;app.pulse();}assert.equal(rendered.length,count);now-=750;
 now+=1000;app.pulse();assert.equal(reads,1);
 scope='2:2|all';now+=1000;app.pulse();assert.equal(reads,2);assert.equal(rendered.at(-1).o.harvest,null);
 msgs[1].resolve({day:day(),recorded:true,total:2});await flush();assert.equal(rendered.at(-1).o.harvest.total,2);
 msgs[0].resolve({day:day(),recorded:true,total:999});await flush();assert.equal(rendered.at(-1).o.harvest.total,2);
 now+=19000;app.pulse();assert.equal(reads,2);now+=1000;app.pulse();assert.equal(reads,3);
 now=Date.parse('2026-12-26T16:00:00Z');app.pulse();assert.equal(reads,4);assert.equal(rendered.at(-1).o.harvest,null);
 valid=false;now+=1000;app.pulse();assert.equal(msgs.at(-1).m.evidence,null);const n=msgs.length;now+=1000;app.pulse();assert.equal(msgs.length,n);
 assert.equal(nav,0);
});
