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
test('无额度/挂单满不再推荐；无实际库存/模式或补图鉴未知不得推荐',()=>{
 const c=context(),s=fixture();s.quotas[0].available=null;
 const p=c.PCG_TRADE_PLAN.project(s);assert.equal(p.rows.length,0);
 s.quotas[0].available=0;assert.equal(c.PCG_TRADE_PLAN.project(s).rows.length,0);
 s.quotas[0].available=1;s.slots=0;assert.equal(c.PCG_TRADE_PLAN.project(s).rows.length,0);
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
 s.quotas[0].available=0;page.pulse(true);assert.match(elements.get('pc-trade-rows').innerHTML,/额度已用尽/);assert.equal(elements.get('pc-trade-count').textContent,'0 个方案');
 assert.doesNotThrow(()=>u.bind(()=>null).pulse());
});

test('未来六小时预报北京时间跨日，额度用完仍显示原生氛围与匹配速度',()=>{
 const c=context(),s=fixture(),start=Date.parse('2026-12-25T15:00:00Z');s.now=start+1000;s.quotas[0].available=0;
 s.market={start,end:start+3600000,level:1,speed:1,future:Array.from({length:6},(_,i)=>({start:start+(i+1)*3600000,level:i%4,speed:1+i,golden:i===3}))};
 const html=c.PCG_TRADE_PLAN_UI.summary(s);assert.match(html,/未来6小时 · 北京时间/);assert.match(html,/data-market-level="1"/);assert.match(html,/data-tier="0" data-quota="empty"/);assert.match(html,/data-tier="2" data-quota=/);assert.match(html,/次日 00:00/);assert.match(html,/火爆 · 黄金/);assert.match(html,/×6/);assert.equal((html.match(/data-level=/g)||[]).length,6);
 s.market.future=[];assert.match(c.PCG_TRADE_PLAN_UI.summary(s),/游戏时间待核实/);
});

test('原生数字异色登记不误报已登记的完整家族；只剩真正未登记的进化项',()=>{
 const c=context(),s=fixture();
 for(const id of [1,2,3])s.stock.dex[id]={n:1,shiny:1};
 assert.equal(c.PCG_TRADE_PLAN.project(s).rows.length,0,'一整条已登记闪光进化线不能再报可补3项');
 delete s.stock.dex[3];
 const rows=c.PCG_TRADE_PLAN.project(s).rows;
 assert.ok(rows.length>0);assert.match(c.PCG_TRADE_PLAN_UI.card(rows[0]),/进化可补 1/);assert.ok(rows.every(r=>r.gain===1&&r.bonusGain===1),'只剩最终进化一项');
});
test('同一换出 UID 不重复推荐，真实备选个体可分别匹配；按具体目标搜索仍显示替代项',()=>{
 const c=context(),s=fixture(),p=c.PCG_TRADE_PLAN.project(s);
 const first=p.rows[0],other={...first,give:129,uid:'unique',unique:false,demandMinutes:2.3};
 const rows=[{...first,want:10,receive:10,demandMinutes:2.2},{...first,want:265,receive:265,demandMinutes:2.2},
  {...first,want:506,receive:506,demandMinutes:2.2},{...other,want:265,receive:265}];
 const shown=c.PCG_TRADE_PLAN.filter({rows});
 assert.equal(shown.length,2);assert.equal(new Set(shown.map(r=>r.uid)).size,2);
 assert.equal(shown.find(r=>r.uid===first.uid).alternativeCount,2);
 const search=c.PCG_TRADE_PLAN.filter({rows},{query:'506'});
 assert.equal(search.length,1);assert.equal(search[0].want,506);
});
