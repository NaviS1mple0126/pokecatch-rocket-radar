const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('./helpers.cjs');
function context(){const c=load();for(const f of ['trade-plan.js','trade-plan-ui.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);return c;}
const mon=(uid,id)=>({uid,id,shiny:true});
function fixture(){return {scope:'1:2|all',complete:true,mode:'world',wallet:200000,slots:2,giveCount:4,market:{level:2,speed:2,mood:1.25},resetAt:1000,
  quotas:[{tier:0,cap:5,used:1,reserved:1,available:3}],offers:[],stock:{
  dex:{10:{n:1,shiny:true},11:{n:1,shiny:true},12:{n:1,shiny:true},129:{n:1,shiny:true},130:{n:1,shiny:true}},
  mons:[mon('a',10),mon('b',10),mon('unique',129),mon('keep',133)]},
  targets:[{want:1,tier:0,options:[{give:10,uid:'a',receive:1,level:10,tier:0,fee:75000,copyCount:2,demandMinutes:10},
    {give:129,uid:'unique',receive:1,level:10,tier:0,fee:75000,copyCount:1,demandMinutes:2}]},
    {want:4,tier:0,options:[{give:133,uid:'keep',receive:4,level:10,tier:0,fee:75000,copyCount:1,demandMinutes:2}]}]};}
test('交换方案采用现有图鉴+进化库存边际收益，保护仍可补图鉴个体及默认唯一闪',()=>{
 const c=context(),s=fixture(),p=c.PCG_TRADE_PLAN.project(s,{trainer:{since:1,id:2}});
 assert.equal(p.ready,true);assert.equal(p.rows.length,2);assert.equal(p.rows.some(r=>r.uid==='keep'),false);
 assert.ok(p.rows.every(r=>r.gain>0&&r.bonusGain>0));
 const a=c.PCG_TRADE_PLAN.filter(p);assert.equal(a.length,1);assert.equal(a[0].uid,'a');assert.equal(a[0].demand,2);
 const b=c.PCG_TRADE_PLAN.filter(p,{unique:true,query:'129'});assert.equal(b.length,1);assert.equal(b[0].unique,true);
 assert.equal(c.PCG_TRADE_PLAN.project(s,{trainer:{since:1,id:9}}).ready,false);
});
test('无额度仅供比较；无实际库存/模式或补图鉴未知不得推荐',()=>{
 const c=context(),s=fixture();s.quotas[0].available=null;
 const p=c.PCG_TRADE_PLAN.project(s);assert.equal(p.rows[0].canPost,false);
 assert.equal(c.PCG_TRADE_PLAN.project({...s,mode:'online'}).ready,false);
 assert.equal(c.PCG_TRADE_PLAN.project({...s,stock:null}).ready,false);
 const filtered=c.PCG_TRADE_PLAN.filter({rows:[{tier:0,unique:false,bonusGain:0,gain:1,want:1,give:10,receive:1}]});
 assert.equal(filtered.length,0);
 assert.equal(c.PCG_TRADE_PLAN.filter({rows:[{tier:0,unique:false,bonusGain:0,gain:1,want:1,give:10,receive:1}]},{allDex:true}).length,1);
});
test('UI 使用统一 IDs、明确仅供参考/不执行，挂单到期不报告已成交，过滤与分页可用',()=>{
 const c=context(),s=fixture(),u=c.PCG_TRADE_PLAN_UI,m=u.markup();
 assert.match(m,/pc-trade-tier/);assert.match(m,/非实际成交概率/);assert.match(m,/不自动挂单或撤回/);
 assert.match(u.summary(s),/NPC 模拟市场/);assert.match(u.offers({mode:'world',offers:[{give:10,want:1,phase:'due'}]}),/等待原生结算/);
 assert.doesNotMatch(u.offers({mode:'world',offers:[{give:10,want:1,phase:'due'}]}),/已成交/);
 const elements=new Map([...m.matchAll(/id="([^"]+)"/g)].map(a=>[a[1],{value:'',checked:false,innerHTML:'',textContent:''}]));
 elements.get('pc-trade-tier').value='all';
 let calls=0;const page=u.bind(id=>elements.get(id),()=>{calls++;return s;},()=>({trainer:{since:1,id:2}}));
 page.pulse();assert.match(elements.get('pc-trade-rows').innerHTML,/有保留副本/);page.pulse();assert.equal(calls,1);
 elements.get('pc-trade-unique').checked=true;elements.get('pc-trade-query').value='129';elements.get('pc-trade-query').oninput();
 assert.match(elements.get('pc-trade-rows').innerHTML,/唯一闪/);
 assert.doesNotThrow(()=>u.bind(()=>null).pulse());
});
