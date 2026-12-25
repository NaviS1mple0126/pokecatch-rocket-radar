const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,save}=require('./helpers.cjs');
function ctx(){const c=load();vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../dex-overview.js'),'utf8'),c);return c;}
test('六区属性加成使用真实基础编号，未知图鉴多形态不重复加成',()=>{
 const c=ctx(),s=save({dex:{20101:{shiny:true,n:0},20102:{shiny:true,n:1},25:{shiny:true,n:0}},mons:[]});
 const m=c.PCG_DEX_OVERVIEW.project(s);assert.equal(m.rows.bonus.length,660);
 assert.deepEqual(Array.from(m.progress,p=>p.all),[146,94,125,91,138,66]);
 assert.equal(m.progress.find(p=>p.key==='johto').n,1);assert.equal(m.progress.find(p=>p.key==='kanto').n,1);
 assert.equal(m.rows.bonus.find(p=>p.id===201).registered,true);
 assert.equal(m.rows.ordinary.find(p=>p.id===20101).registered,false);assert.equal(m.rows.ordinary.find(p=>p.id===20102).registered,true);
 assert.equal(m.rows.forms.find(p=>p.id===20103).registered,false);assert.equal(m.rows.forms.find(p=>p.id===20103).noBonus,true);assert.ok(c.PCG_DEX_OVERVIEW.filter(m,{mode:'forms',stock:'noBonus'}).some(p=>p.id===20103));assert.equal(m.rows.forms.find(p=>p.id===90025).contribution,null);
 assert.equal(m.rows.forms.some(p=>p.id===90125),false);
});
test('库存仅当前账号且分普通/异色与实际分支，缺库存时不伪造需捕获',()=>{
 const c=ctx(),s=save({dex:{},mons:[{uid:'a',id:366,shiny:true},{uid:'b',id:67001,shiny:true},{uid:'c',id:25,shiny:false}]});
 const m=c.PCG_DEX_OVERVIEW.project(s), form=id=>m.rows.forms.find(p=>p.id===id), ord=id=>m.rows.ordinary.find(p=>p.id===id);
 assert.equal(form(366).stockState,'held');assert.equal(form(367).stockState,'evolve');assert.equal(form(368).stockState,'evolve');
 assert.equal(form(67101).stockState,'evolve');assert.equal(form(67102).stockState,'catch');
 assert.equal(ord(25).stockState,'held');assert.equal(form(25).stockState,'catch');
 const unknown=c.PCG_DEX_OVERVIEW.project(s,{...s,trainer:{id:'different',since:s.trainer.since}});
 assert.equal(unknown.rows.forms.find(r=>r.id===366).stockState,'unknown');
 const q=c.PCG_DEX_OVERVIEW.lookup(form(67101),m.scope);
 assert.ok(q.ids.includes(66901)&&q.ids.includes(67001));assert.ok(!q.ids.includes(67002));
 assert.equal(c.PCG_DEX_OVERVIEW.lookup(ord(25),m.scope),null);
 assert.ok(c.PCG_DEX_OVERVIEW.filter(m,{mode:'forms',region:'kalos',stock:'evolve',name:'花洁'}).some(p=>p.id===67101));
});
test('独立图鉴查找每次最多四个 K，精确前置/形态、不写偏好，账号变化清除',()=>{
 const c=ctx(),s=save(),scope=c.PCG_BERRIES.scope(s),el=new Map();
 const get=id=>{if(!el.has(id))el.set(id,{});return el.get(id);};let changes=0,remembered=0;
 const b=c.PCG_ROAD_DISPLAY_PLAN.browser({get,changed:()=>changes++,remember:()=>remembered++,visible:()=>false});
 const scan={merged:Array.from({length:10},(_,i)=>({gap:100*(i+1),tier:0}))},base=100,odds={next:x=>x.merged[0],eligible:()=>true};
 c.PCG_ROUTING.selectRoute=()=>true;let tested=[];
 const routeFor=hit=>{tested.push(hit.gap);return {species:[{id:hit.gap===600?67001:67002,chId:0,j:1,captureOutcome:{state:'catch'}}]};};
 const update=()=>b.update({base,scan,odds,K:200,scope,routeFor,enrich:x=>x,choose:browse=>({next:browse?.next||scan.merged[0],K:browse?.next?base+browse.next.gap:200}),includeNonBonusForms:false});
 b.lookup({scope,id:67101,name:'黄花',ids:[66901,67001,67101]});
 let r=update();assert.equal(r.lookup,true);assert.match(r.status,/本批未找到/);assert.ok(tested.length<=5);
 get('pc-road-find').onclick();r=update();assert.match(r.status,/已找到/);assert.equal(r.view.K,700);assert.equal(r.matches({id:67002}),false);assert.equal(remembered,0);
 b.restore(null);r=update();assert.equal(r.lookup,false);
});
