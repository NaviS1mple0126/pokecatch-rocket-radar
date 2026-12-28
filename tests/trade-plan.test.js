const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {load,root}=require('./helpers.cjs');
function context(){const c=load();for(const f of ['trade-plan.js','trade-plan-ui.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);return c;}
const mon=(uid,id)=>({uid,id,shiny:true});
function fixture(){return {scope:'1:2|all',complete:true,mode:'world',wallet:200000,slots:2,giveCount:4,market:{level:2,speed:2,mood:1.25},resetAt:1000,
  quotas:[{tier:0,cap:5,used:1,reserved:1,available:3}],offers:[],stock:{
  dex:{10:{n:1,shiny:true},11:{n:1,shiny:true},12:{n:1,shiny:true},129:{n:1,shiny:true},130:{n:1,shiny:true}},
  mons:[mon('a',10),mon('b',10),mon('unique',129),mon('keep',133)]},
  targets:[{want:1,tier:0,options:[{give:10,uid:'a',receive:1,level:10,tier:0,fee:75000,copyCount:2,demandMinutes:10,demand:1},
    {give:129,uid:'unique',receive:1,level:10,tier:0,fee:75000,copyCount:1,demandMinutes:2}]},
    {want:4,tier:0,options:[{give:133,uid:'keep',receive:4,level:10,tier:0,fee:75000,copyCount:1,demandMinutes:2}]}]};}
test('交换方案采用现有图鉴+进化库存边际收益，保护仍可补图鉴个体及默认唯一闪',()=>{
 const c=context(),s=fixture(),p=c.PCG_TRADE_PLAN.project(s,{trainer:{since:1,id:2}});
 assert.equal(p.ready,true);assert.equal(p.rows.length,2);assert.equal(p.rows.some(r=>r.uid==='keep'),false);
 assert.ok(p.rows.every(r=>r.gain>0&&r.bonusGain>0));
 const a=c.PCG_TRADE_PLAN.filter(p);assert.equal(a.length,1);assert.equal(a[0].uid,'a');assert.equal(a[0].demand,1);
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
 Object.assign(s.quotas[0],{used:1,reserved:4,available:0});page.pulse(true);assert.match(elements.get('pc-trade-rows').innerHTML,/挂单占用/);
 Object.assign(s.quotas[0],{used:5,reserved:0});page.pulse(true);assert.match(elements.get('pc-trade-rows').innerHTML,/额度已用尽/);assert.equal(elements.get('pc-trade-count').textContent,'0 个方案');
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

function batchFixture(){
 const f=fixture(),shiny={n:1,shiny:true};
 f.day='2026-12-25';f.slots=2;f.wallets={from:150000,to:75000};
 f.stock.dex={...f.stock.dex,16:shiny,17:shiny,18:shiny,19:shiny,20:shiny};
 f.stock.mons.push(mon('bird-a',16),mon('bird-b',16),mon('rat-a',19),mon('rat-b',19));
 const opt=(uid,give,want,walletKey,fee=75000,extra={})=>({uid,give,want,receive:want,walletKey,region:walletKey==='from'?'kanto':'johto',fee,level:10,tier:0,copyCount:2,demandMinutes:10,...extra});
 f.immediate=[opt('a',10,1,'from',0,{offerId:'npc-1'}),opt('b',10,7,'to',0,{offerId:'npc-2'})];
 f.targets=[{want:4,tier:0,options:[opt('bird-a',16,4,'from')]},{want:7,tier:0,options:[opt('rat-a',19,7,'to')]}];
 return {f,opt};
}
test('批量先确认即时NPC单，即时不占自有挂单空位，后续按真实余额/额度/预算与UID分配',()=>{
 const c=context(),{f}=batchFixture(),before=JSON.stringify(f),p=c.PCG_TRADE_PLAN.batch(f,{budget:75000});
 assert.equal(p.ready,true);assert.equal(p.steps.map(x=>x.kind).join(','),'instant,post');
 assert.equal(p.steps[0].offerId,'npc-1');assert.equal(p.steps[0].uid,'a');assert.equal(p.steps[1].uid,'rat-a');
 assert.equal(p.cost,75000);assert.equal(p.byWallet.to,75000);assert.equal(p.remainingSlots,1);assert.equal(p.remainingQuotas[0].available,1);
 assert.equal(new Set(p.steps.map(x=>x.uid)).size,p.steps.length);assert.equal(JSON.stringify(f),before);
 // Full hanging slots must not disable a free verified immediate NPC offer.
 f.slots=0;const only=c.PCG_TRADE_PLAN.batch(f,{budget:0});assert.equal(only.steps.length,1);assert.equal(only.steps[0].kind,'instant');assert.equal(only.remainingSlots,0);
 f.quotas[0].available=0;assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:999999}).steps.length,0);
});
test('逐地区钱包不能借用另一钱包，预算总额严格约束；后继挂单保留真实副本并按潜在图鉴增益重新分配',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];f.slots=4;f.quotas[0].available=5;f.wallets={from:0,to:150000};
 f.targets=[{want:4,tier:0,options:[opt('a',10,4,'from')]},{want:7,tier:0,options:[opt('bird-a',16,7,'to')]},{want:1,tier:0,options:[opt('rat-a',19,1,'to')]}];
 const p=c.PCG_TRADE_PLAN.batch(f,{budget:75000});assert.equal(p.steps.length,1);assert.equal(p.steps[0].walletKey,'to');assert.equal(p.cost,75000);
 const two=c.PCG_TRADE_PLAN.batch(f,{budget:150000});assert.equal(two.steps.length,2);assert.equal(two.byWallet.to,150000);assert.ok(two.steps.every(x=>x.walletKey==='to'));
 // Same source species with two copies must not both be spent, and unique-copy candidates never enter an automatic batch.
 f.wallets.from=999999;f.targets=[{want:1,tier:0,options:[opt('a',10,1,'from')]},{want:4,tier:0,options:[opt('b',10,4,'from')]},{want:25,tier:0,options:[opt('unique',129,25,'from',1,{copyCount:1})]}];
 const one=c.PCG_TRADE_PLAN.batch(f,{budget:999999});assert.equal(one.steps.length,1);assert.equal(one.steps[0].give,10);
});
test('在途目标、实际进化资源与同家族新单相互排除，未知接收结果不烧钱',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];f.quotas[0].available=5;f.slots=4;f.wallets={from:999999,to:999999};
 f.stock.mons.push(mon('eevee-a',133),mon('eevee-b',133));
 f.offers=[{shiny:true,receive:1,want:1,phase:'pending'}];
 f.targets=[{want:2,tier:0,options:[opt('a',10,2,'from')]},{want:4,tier:0,options:[opt('eevee-a',133,4,'from')]},
  {want:7,tier:0,options:[opt('bird-a',16,7,'from')]},{want:8,tier:0,options:[opt('rat-a',19,8,'from')]}];
 const p=c.PCG_TRADE_PLAN.batch(f,{budget:999999});assert.equal(p.steps.length,1);assert.equal(p.steps[0].want,7);
 // A pending Eevee must not justify trading a real evolution resource.
 f.offers=[{shiny:true,receive:133,want:133,phase:'pending'}];f.targets=[{want:1,tier:0,options:[opt('eevee-a',133,1,'from')]}];
 assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:999999}).steps.length,0);
 f.offers=[{shiny:true,want:1,receive:null}];const invalid=c.PCG_TRADE_PLAN.batch(f,{budget:999999});assert.equal(invalid.ready,false);assert.match(invalid.reason,/在途/);
 f.offers=[];f.wallets={from:null};assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:999999}).ready,false);
});

test('同等收益和费用优先低价值常见重复，保护进化后实力、特殊形态及高耐久潜力；自动不能辨认的个体保持手动',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];f.slots=2;f.quotas[0].available=1;f.wallets={from:200000,to:75000};
 // Pidgey may evolve into Mega Pidgeot, a high-ranked attacking species. Rattata has much lower reachable strength.
 f.targets=[{want:1,tier:0,options:[opt('bird-a',16,1,'from',75000,{demandMinutes:1}),opt('rat-a',19,1,'from',75000,{demandMinutes:80})]}];
 const low=c.PCG_TRADE_PLAN.batch(f,{budget:75000});assert.equal(low.steps.length,1);assert.equal(low.steps[0].uid,'rat-a');assert.equal(low.steps[0].valueLabel,'低价值重复');
 f.targets[0].options[1].autoEligible=false;
 const high=c.PCG_TRADE_PLAN.batch(f,{budget:75000});assert.equal(high.steps[0].uid,'bird-a');assert.equal(high.steps[0].valueLabel,'高潜力重复');
 f.targets[0].options[1].autoEligible=true;f.stock.mons.find(m=>m.uid==='rat-a').cultivated=true;
 assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000}).steps[0].uid,'bird-a');
 f.stock.mons.find(m=>m.uid==='rat-a').cultivated=false;f.stock.mons.find(m=>m.uid==='rat-a').importantSupport=true;
 assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000}).steps[0].valueLabel,'高潜力重复');
 // Read-only manual page still includes indistinguishable duplicate; its own wallet is the funding source.
 f.wallet=999999;f.wallets={from:0,to:99999};f.targets[0].options[1].autoEligible=false;
 const manual=c.PCG_TRADE_PLAN.project(f).rows;assert.equal(manual.length,2);assert.ok(manual.every(r=>!r.canPost));
 f.wallets.from=75000;assert.ok(c.PCG_TRADE_PLAN.project(f).rows.every(r=>r.canPost));
});

test('推荐挂单先选游戏保底匹配的安全重复闪，非保底仍可作为备选；预测不是已成交',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];f.slots=1;f.quotas[0].available=1;f.wallets={from:150000,to:150000};
 f.targets=[{want:1,tier:0,options:[opt('bird-a',16,1,'from',75000,{demand:1,matchSure:false,demandMinutes:1})]},
  {want:7,tier:0,options:[opt('rat-a',19,7,'to',75000,{demand:3,matchSure:true,demandMinutes:80})]}];
 const p=c.PCG_TRADE_PLAN.batch(f,{budget:75000});assert.equal(p.steps[0].uid,'rat-a');assert.equal(p.steps[0].matchSure,true);
 const card=c.PCG_TRADE_PLAN_UI.offers({mode:'world',offers:[{give:19,want:7,phase:'pending',forecast:{outcome:'match',at:1798254832500}}]});
 assert.match(card,/预计匹配/);assert.doesNotMatch(card,/已成交/);
 f.targets=f.targets.slice(0,1);assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000}).steps[0].matchSure,false);
});

test('同等图鉴和安全库存中先选真实需求，再选匹配更快的挂单；无需把等级当成成功权重',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];f.wallets={from:150000,to:150000};f.slots=1;
 f.stock.dex={...f.stock.dex,161:{n:1,shiny:true},162:{n:1,shiny:true}};f.stock.mons.push(mon('sentret-a',161),mon('sentret-b',161));
 f.targets=[{want:1,tier:0,options:[opt('rat-a',19,1,'from',75000,{level:4,demand:2,demandMinutes:30}),opt('sentret-a',161,1,'from',75000,{level:80,demand:2,demandMinutes:8})]}];
 const plan=()=>c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1}).steps[0];
 assert.equal(plan().uid,'sentret-a');
 f.targets[0].options[0].demand=3;assert.equal(plan().uid,'rat-a');
 f.targets[0].options[0].matchSure=true;f.targets[0].options[1].demand=3;assert.equal(plan().uid,'rat-a');
});

test('我的挂单变化立即核对，不在十五秒缓存内继续展示上一单的预测；不增加平时的读取',()=>{
 const c=context(),s=fixture(),u=c.PCG_TRADE_PLAN_UI,elements=new Map([...u.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',innerHTML:'',textContent:''}]));
 const live={trainer:{since:1,id:2},worldOuts:[{id:'world-1',want:1}]};let calls=0;
 const view=u.bind(id=>elements.get(id),()=>{calls++;return s;},()=>live);
 view.pulse();view.pulse();assert.equal(calls,1);live.worldOuts=[{id:'world-2',want:1}];view.pulse();assert.equal(calls,2);
 live.worldOuts=[];s.offers=[];view.pulse();assert.equal(calls,3);assert.match(elements.get('pc-trade-offers').innerHTML,/暂无挂单/);
});

test('大库存推荐与手动投影按快照复用边际证明，不为每个换出个体重建全库存',()=>{
 const c=context(),ids=Object.keys(c.PC_DATA).map(Number).filter(id=>id>=1&&id<=721),give=ids.filter(id=>id%4===0).slice(0,97);
 const mons=give.flatMap(id=>[1,2].map(n=>({uid:'s'+id+'-'+n,id,shiny:true}))),dex=Object.fromEntries(ids.map(id=>[id,{n:1,shiny:give.includes(id)||id%5===0}]));
 const targets=ids.filter(id=>!dex[id].shiny).slice(0,120).map((want,i)=>({want,tier:0,options:Array.from({length:13},(_,j)=>{
   const id=give[(i+j)%give.length];return {give:id,uid:'s'+id+'-1',want,receive:want,tier:0,fee:75000,level:5,copyCount:2,demandMinutes:10,demand:3,region:'kanto',walletKey:'all'};
 })}));
 const snapshot={scope:'1:2|all',day:'2026-12-27',complete:true,mode:'world',stock:{mons,dex},targets,wallets:{all:16000000},wallet:16000000,slots:3,quotas:[{tier:0,available:4},{tier:1,available:2},{tier:2,available:0}],immediate:[],offers:[]};
 const before=JSON.stringify(snapshot);let creates=0,plans=0;
 const original=c.PCG_SHINY_INVENTORY.create,bonus=c.PCG_SHINY_BONUS.create;
 c.PCG_SHINY_INVENTORY.create=(...args)=>{creates++;return original(...args);};
 c.PCG_SHINY_BONUS.create=(...args)=>{plans++;return bonus(...args);};
 const projected=c.PCG_TRADE_PLAN.project(snapshot);
 assert.equal(projected.rows.length,1116);assert.equal(creates,1);assert.equal(plans,1);
 creates=plans=0;const batch=c.PCG_TRADE_PLAN.batch(snapshot,{budget:16000000});
 assert.equal(batch.steps.length,3);assert.equal(batch.cost,225000);
 assert.equal(new Set(batch.steps.map(s=>s.uid)).size,3);assert.ok(creates<=6);assert.ok(plans<=6);assert.equal(JSON.stringify(snapshot),before);
});

test('自动交换严格排除零属性的东海无壳海兔，手动补形态仍保留',()=>{
 const c=context(),{f,opt}=batchFixture(),shiny={n:1,shiny:true};
 f.immediate=[];f.stock.dex[422]=shiny;f.stock.dex[423]=shiny;
 f.targets=[{want:42201,tier:0,options:[opt('rat-a',19,42201,'to')]}];
 const manual=c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1});assert.equal(manual.steps.length,1);assert.equal(manual.steps[0].bonusGain,0);
 const automatic=c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1,automatic:true});assert.equal(automatic.steps.length,0);
 f.immediate=[{...f.targets[0].options[0],offerId:'form-only'}];f.targets=[];assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000,automatic:true}).steps.length,0);
});
test('同属性收益自动优先原生保底、完整窗口机会，手动保留库存原排序',()=>{
 const c=context(),{f,opt}=batchFixture();f.immediate=[];const t=Date.UTC(2026,11,25,12),h=3600000;
 f.now=t+1000;f.marketNow=f.now;
 const row=i=>({start:t+i*h,level:1,speed:1});
 f.market={...row(0),end:t+h,future:Array.from({length:6},(_,i)=>row(i+1)),listing:{verified:true,life:180,jitter:.2,tick:[0,20,8,12],min:[3,3,3,12],slow:[3,3,3,12],first:[0,.06,.13,.8],floor:[0,.009,.009,.12],target:[180,180,90,120],after:.25,decay:.82}};
 f.targets=[{want:4,tier:0,options:[opt('rat-a',19,4,'to',75000,{demand:1,demandMinutes:50}),opt('bird-a',16,4,'from',75000,{demand:3,demandMinutes:2,matchSure:true})]}];
 const p=c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1,automatic:true});assert.equal(p.steps[0].uid,'bird-a');assert.equal(p.steps[0].matchSure,true);
 const old=c.PCG_TRADE_PLAN.listingOpportunity(f.targets[0].options[0],f.market,f.now),good=c.PCG_TRADE_PLAN.listingOpportunity({...f.targets[0].options[1],demand:2,matchSure:false},f.market,f.now);
 assert.ok(old.chanceLow<good.chanceLow);assert.ok(old.occupied>good.occupied);
 f.targets[0].options[1].demand=2;f.targets[0].options[1].matchSure=false;
 assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1,automatic:true}).steps[0].uid,'bird-a');
 f.market=null;assert.equal(c.PCG_TRADE_PLAN.batch(f,{budget:75000,maxSteps:1,automatic:true}).steps[0].uid,'bird-a');
});

test('推荐初始阶段：禁止中间、最终阶段及已补属性的特殊形态，即使原生报价可用',()=>{
 const c=context(),s=fixture(),p=c.PCG_TRADE_PLAN;
 s.day='2026-12-25';s.wallets={all:200000};s.immediate=[];s.quotas=[{tier:0,available:3}];
 const option={...s.targets[0].options[0],region:'kanto',walletKey:'all',demand:3};
 s.targets=[2,3,1,42201].map(want=>({want,tier:0,options:[{...option,receive:want}]}));
 Object.assign(s.stock.dex,{422:{shiny:1},423:{shiny:1}});
 const out=p.batch(s,{budget:200000,recommendation:true,allDex:false});assert.equal(out.steps.length,1);assert.equal(out.steps[0].receive,1);
 s.targets=s.targets.filter(t=>t.want!==1);
 assert.equal(p.batch(s,{budget:200000,recommendation:true,allDex:false}).steps.length,0);
});

test('推荐初始阶段挂单先比较保底及匹配机会，不机械优先低价值换出个体',()=>{
 const c=context(),s=fixture(),p=c.PCG_TRADE_PLAN;
 s.day='2026-12-25';s.wallets={all:200000};s.immediate=[];s.quotas=[{tier:0,available:1}];
 s.stock.mons.push(mon('h',13),mon('i',13));Object.assign(s.stock.dex,{13:{shiny:1},14:{shiny:1},15:{shiny:1}});
 const low={...s.targets[0].options[0],region:'kanto',walletKey:'all',demand:1,demandMinutes:60};
 const high={...low,uid:'h',give:13,matchSure:true,demand:3,demandMinutes:1};
 s.targets=[{want:1,tier:0,options:[low,high]}];
 const r=p.batch(s,{budget:200000,recommendation:true,allDex:false});assert.equal(r.steps[0].uid,'h');
});

test('每日常见剩2但全部挂单位已满时，当前可新挂必须显示0，额度仍显示2',()=>{
 const c=context(),s=fixture();s.slots=0;s.quotas=[{tier:0,cap:5,used:0,reserved:3,available:2},{tier:1,cap:2,used:2,reserved:0,available:0},{tier:2,cap:1,used:1,reserved:0,available:0}];
 const html=c.PCG_TRADE_PLAN_UI.summary(s);
 assert.match(html,/data-tier="0" data-quota="empty"><span>常见<\/span><b>0<\/b><small>当前可新挂<\/small><small>剩余额度 2 · 已成交 0\/5/);
});
