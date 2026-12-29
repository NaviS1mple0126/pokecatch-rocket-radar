const test=require('node:test'),A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {harness}=require('./native-navigation-harness.cjs');
const Native=require('../today-evolution-native');
const time=Date.parse('2026-12-27T12:00:00Z'),scope='42:1|all';
function game(){
 let night=false,rank=0,blocked=false,bag=false,scans=0,levelReads=0,shop=true;
 const pan={uid:'pan',id:674,shiny:true,level:32},sprit={uid:'sprit',id:682,shiny:true,level:20};
 const s={mons:[pan,sprit],dex:{},pension:{mons:[]},items:{sachet:1},adv:{gifts:{sachet:1}}},rules={674:[{to:675,level:32}],682:[{to:683,item:'sachet'}]};
 const g={S:s,inSandbox:()=>false,getMon:uid=>s.mons.find(m=>m.uid===uid),rankOf:()=>rank,
  evoScan:fn=>{scans++;fn();},levelEvolution:m=>{levelReads++;return !blocked&&night&&m.id===674&&m.level>=32?rules[674][0]:null;},
  shopUnlocked:()=>shop,shopPrice:o=>o.price,bagOk:()=>bag?'wrong region':null,itemEvolutions:m=>!blocked&&m.id===682?rules[682]:[],itemCount:k=>s.items[k]||0,
  shinyDexIds:()=>[675,683],shinyGot:id=>!!s.dex[id]?.shiny,DEX:{674:{},675:{},682:{},683:{}}};
 const ns={Game:g,TabLock:{lost:false},Clock:{sure:true},FORMS:{LIST:[],baseOf:id=>id},DAYTIME:{matches:k=>!k||(k==='night'&&night)},
  STORY:{REGIONS:[{dex:[650,721]}]},CONFIG:{TIME_EVOLUTIONS:{675:'night'},SHOP:[{kind:'item',id:'sachet',price:500000,once:'sachet'}]},EVOLUTIONS:rules};
 return {ns,s,g,pan,sprit,read:(only=null,build='9cd34683c1')=>Native.read(ns,s,scope,build,time,only),
  night:v=>night=v,rank:v=>rank=v,block:v=>blocked=v,bag:v=>bag=v,shop:v=>shop=v,scans:()=>scans,levelReads:()=>levelReads};
}
test('实际游戏规则：顽皮熊猫32夜间与粉香香香囊分别核对，不改存档/不调用自动进化',()=>{
 const h=game(),before=JSON.stringify(h.s);A.deepEqual(h.read().entries.map(x=>x.to),[683]);A.equal(JSON.stringify(h.s),before);
 h.night(true);A.deepEqual(h.read().entries.map(x=>x.to),[675,683]);A.equal(h.read().entries[0].bonus,true);
 h.pan.level=22;A.deepEqual(h.read().entries.map(x=>x.to),[683]);h.pan.level=32;h.s.items.sachet=0;const missing=h.read();A.deepEqual(missing.entries.map(x=>x.to),[675,683]);A.equal(missing.readyCount,1);
 A.deepEqual(missing.entries[1],{uid:'sprit',id:682,to:683,bonus:true,kind:'item',ready:false,item:'sachet',buyable:true,price:500000});
 h.s.dex[675]={shiny:true};A.equal(h.read().readyCount,0);A.equal(h.read().count,1);h.s.items.sachet=1;h.bag(true);A.equal(h.read().count,0);
});
test('未知构建、未初始化培育屋、离线、重复UID、出借/挂单/地下和特殊未知路径均不报',()=>{
 const h=game();h.night(true);A.equal(h.read(null,'other'),null);h.ns.Clock.sure=false;A.equal(h.read(),null);h.ns.Clock.sure=true;
 const old=h.s.pension;delete h.s.pension;A.equal(h.read(),null);h.s.pension=old;
 h.s.worldOuts=[{mon:h.pan}];A.deepEqual(h.read().entries.map(x=>x.to),[683]);
 h.s.worldOuts=[];h.s.under={slots:[{mons:[h.pan]}]};A.deepEqual(h.read().entries.map(x=>x.to),[683]);h.s.under={slots:[]};
 h.s.mons.push({...h.pan});A.deepEqual(h.read().entries.map(x=>x.to),[683]);h.s.mons.pop();
 h.sprit.lent=true;h.ns.EVOLUTIONS[674][0].party=123;const n=h.levelReads();A.equal(h.read().count,0);A.equal(h.levelReads(),n);
 h.ns.EVOLUTIONS[674][0].party=null;h.ns.EVOLUTIONS[674][0].weather=['rain'];A.equal(h.read().count,0);
 h.ns.EVOLUTIONS[674][0].weather=null;h.rank(1);A.equal(h.read().count,0);h.rank(0);h.block(true);A.equal(h.read().count,0);
});
test('加成目标优先且同物种去重，精确UID复核不替用户挑另一个',()=>{
 const h=game();h.night(true);h.g.shinyDexIds=()=>[683];h.s.mons.push({...h.pan,uid:'a-pan'});
 const value=h.read();A.deepEqual(value.entries.map(x=>[x.uid,x.to,x.bonus]),[['sprit',683,true],['a-pan',675,false]]);
 A.equal(h.read({uid:'pan',id:674,to:675}).entries[0].uid,'pan');h.pan.level=22;
 A.equal(h.read({uid:'pan',id:674,to:675}).count,0);
});
test('原生桥：只读扫描和显式原生详情点击，删除道具/白天/账号状态变化时不得打开',()=>{
 const native=harness({clock:true,build:'9cd34683c1'}),g=native.namespace.Game,fixture=game();fixture.night(true);
 native.set({...native.get(),...fixture.s,trainer:native.get().trainer,adv:{...native.get().adv,gifts:{sachet:1}}});
 const s=native.get();Object.assign(g,Object.fromEntries(Object.entries(fixture.g).filter(([k])=>k!=='S'&&k!=='getMon')),{getMon:uid=>native.get().mons.find(m=>m.uid===uid)});
 Object.assign(native.namespace,{...Object.fromEntries(Object.entries(fixture.ns).filter(([k])=>!['Game','STORY','TabLock'].includes(k))),
  Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});
 native.namespace.STORY.REGIONS=[{dex:[650,721]}];native.native.navigator={onLine:true};native.document.hasFocus=()=>true;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../today-evolution-native.js'),'utf8'),native.native);
 let screen='adventure';native.namespace.App={get current(){return screen;},show(k){native.calls.push(['show',k]);screen=k;}};
 native.namespace.UI={monDetail(uid){native.calls.push(['detail',uid]);}};
 const report=native.bridge.evolutionSummary();A.ok(report);A.equal(report.entries.length,2);
 const row={...report.entries[0],scope:report.scope};
 // Opening details is read-only even in a stable factory battle; native evolution remains manual.
 s.adv.tower={kind:'candy'};s.adv.battle={kind:'trainer',tower:7};
 A.equal(native.bridge.openEvolution(row).ok,true);
 A.deepEqual(native.calls,[['show','team'],['detail','pan']]);native.calls.length=0;
 s.adv.pending={};A.equal(native.bridge.openEvolution(row).ok,false);A.deepEqual(native.calls,[]);delete s.adv.pending;
 delete s.adv.tower;delete s.adv.battle;
 fixture.night(false);
 A.equal(native.bridge.openEvolution(row).ok,false);A.deepEqual(native.calls,[]);
 fixture.night(true);A.equal(native.bridge.openEvolution(row).ok,true);A.deepEqual(native.calls,[['show','team'],['detail','pan']]);
 const item={...report.entries[1],scope:report.scope};s.items.sachet=0;A.equal(native.bridge.openEvolution(item).ok,false);A.equal(native.calls.length,2);
 const need=native.bridge.evolutionSummary().entries.find(x=>x.to===683);A.equal(need.ready,false);
 A.equal(native.bridge.openEvolution({...need,scope:report.scope}).ok,true);A.deepEqual(native.calls.slice(-2),[['show','team'],['detail','sprit']]);
 s.items.sachet=1;A.equal(native.bridge.openEvolution({...need,scope:report.scope}).ok,false);A.equal(native.calls.length,4);
});

test('真实 Today UI：高优先级提醒与独立可进化入口同在，点击目标UID精确，失败解释清楚',()=>{
 const {load}=require('./helpers.cjs'),ctx=load(),ui=ctx.PCG_TODAY_UI,els=new Map(),calls=[];
 const get=(id)=>{if(!els.has(id))els.set(id,{dataset:{},hidden:false,textContent:'',removeAttribute(){}});return els.get(id);};
 const panel={innerHTML:'',querySelector:id=>get(id)},view=ui.bind({querySelector:()=>panel},{canNavigate:()=>true,navigate:()=>false,
  openEvolution:e=>{calls.push(e);return {ok:false,reason:'现在未满足进化条件'};}});
 const report={scope:'42:1|all',observedAt:time,count:4,readyCount:1,entries:[{uid:'first',id:674,to:675,bonus:true,kind:'level',ready:true},{uid:'second',id:682,to:683,bonus:false,kind:'item',ready:false,item:'sachet',buyable:true,price:500000}]};
 const extra={alerts:[{id:'near',target:'quick-road',text:'即将进图',priority:1}],evolution:report};
 view.render(null,null,extra,'42:1|all');
 A.equal(get('#pc-today-alerts').hidden,false);A.equal(get('#pc-today-evolution').hidden,false);
 A.match(get('#pc-today-evolution-text').textContent,/可补加成.*1\/2.*共4种/);
 get('#pc-today-evolution-next').onclick();A.match(get('#pc-today-evolution-text').textContent,/可购买香囊后进化.*2\/2/);
 get('#pc-today-evolution-first').onclick();A.equal(calls[0].uid,'second');A.equal(calls[0].to,683);
 A.match(get('#pc-today-nav-note').textContent,/未满足进化条件/);
 view.render(null,null,null,'42:2|all');A.equal(get('#pc-today-evolution').hidden,true);A.match(get('#pc-today-evolution-proof').textContent,/待核实/);
});

test('缺道具仍提示但仅已找到一次且商店解锁才可购买；初次未获得、锁商店、未知来源不冒充可买',()=>{
 const h=game();h.s.items.sachet=0;h.pan.level=22;
 const one=()=>h.read().entries[0];
 A.equal(one().ready,false);A.equal(one().buyable,true);A.equal(one().price,500000);
 delete h.s.adv.gifts.sachet;A.equal(one().buyable,false);A.equal(one().price,undefined);
 h.s.adv.gifts.sachet=1;h.shop(false);A.equal(one().buyable,false);
 h.shop(true);h.ns.CONFIG.SHOP[0].region='kalos';h.ns.STORY.regionUnlocked=()=>false;A.equal(one().buyable,false);
 h.ns.STORY.regionUnlocked=()=>true;A.equal(one().buyable,true);
 delete h.ns.CONFIG.SHOP;A.equal(one().buyable,false);A.equal(one().ready,false);
 h.s.items.sachet=1;A.equal(one().ready,true);A.equal(one().buyable,undefined);
});

test('夜间可补加成的顽皮熊猫未达32级才显示待培养：原生可达等级、家族资格、精确UID和当前时段复核',()=>{
 const h=game();let capped=100,allowed=true,family=false;Object.assign(h.g,{capFor:()=>capped,reached:()=>allowed,evoBlocked:()=>family});
 h.pan.level=22;const training=()=>h.read().entries.find(x=>x.kind==='training');
 A.equal(training(),undefined);h.night(true);
 A.deepEqual(training(),{uid:'pan',id:674,to:675,bonus:true,kind:'training',ready:false,level:22,required:32,when:'night'});A.equal(h.read().trainingCount,1);A.equal(h.read().readyCount,1);
 capped=30;A.equal(training(),undefined);capped=100;allowed=false;A.equal(training(),undefined);allowed=true;family=true;A.equal(training(),undefined);family=false;
 h.g.shinyDexIds=()=>[683];A.equal(training(),undefined);h.g.shinyDexIds=()=>[675,683];
 h.s.dex[675]={shiny:true};A.equal(training(),undefined);delete h.s.dex[675];h.rank(1);A.equal(training(),undefined);h.rank(0);
 h.ns.EVOLUTIONS[674][0].party=1;A.equal(training(),undefined);delete h.ns.EVOLUTIONS[674][0].party;
 h.s.mons.push({...h.pan,uid:'nearer',level:30});A.equal(training().uid,'nearer');A.equal(h.read({id:674,to:675,uid:'pan'}).entries[0].uid,'pan');
 h.pan.level=32;A.equal(h.read().entries.find(x=>x.to===675).ready,true);A.equal(training(),undefined);
});
test('今日行动去培养原生桥：工厂战中仅打开确切顽皮熊猫详情；目标等级、时段或资格变更则拒绝',()=>{
 const native=harness({clock:true,build:'9cd34683c1'}),g=native.namespace.Game,fixture=game();fixture.night(true);fixture.pan.level=22;
 native.set({...native.get(),...fixture.s,trainer:native.get().trainer,adv:{...native.get().adv,gifts:{sachet:1},tower:{kind:'candy'},battle:{kind:'trainer',tower:91}}});
 const s=native.get();Object.assign(g,Object.fromEntries(Object.entries(fixture.g).filter(([k])=>k!=='S'&&k!=='getMon')),{getMon:uid=>native.get().mons.find(m=>m.uid===uid),capFor:()=>100,reached:()=>true,evoBlocked:()=>false});
 Object.assign(native.namespace,{...Object.fromEntries(Object.entries(fixture.ns).filter(([k])=>!['Game','STORY','TabLock'].includes(k))),Cloud:{checking:false},Adventure:{simulating:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});
 native.namespace.STORY.REGIONS=[{dex:[650,721]}];native.native.navigator={onLine:true};native.document.hasFocus=()=>true;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../today-evolution-native.js'),'utf8'),native.native);
 let screen='adventure';native.namespace.App={get current(){return screen;},show(k){native.calls.push(['show',k]);screen=k;}};
 native.namespace.UI={monDetail(uid){native.calls.push(['detail',uid]);}};
 const report=native.bridge.evolutionSummary(),row={...report.entries.find(x=>x.kind==='training'),scope:report.scope};
 A.equal(row.uid,'pan');const before=JSON.stringify(s);A.equal(native.bridge.openEvolution(row).ok,true);A.deepEqual(native.calls,[['show','team'],['detail','pan']]);A.equal(JSON.stringify(s),before);
 fixture.night(false);A.equal(native.bridge.openEvolution(row).ok,false);fixture.night(true);
 s.mons.find(m=>m.uid==='pan').level=32;A.equal(native.bridge.openEvolution(row).ok,false);A.equal(native.calls.length,2);
});
test('今日行动真实入口：待培养和现有进化提示分开，点击精确目标且不显示缺道具误计',()=>{
 const {load}=require('./helpers.cjs'),ctx=load(),ui=ctx.PCG_TODAY_UI,els=new Map(),calls=[];
 const get=id=>{if(!els.has(id))els.set(id,{dataset:{},hidden:false,textContent:'',removeAttribute(){}});return els.get(id);};
 const panel={innerHTML:'',querySelector:id=>get(id)},view=ui.bind({querySelector:()=>panel},{canNavigate:()=>true,navigate:()=>false,openEvolution:e=>{calls.push(e);return {ok:true};}});
 const report={scope:'42:1|all',observedAt:time,count:1,readyCount:0,trainingCount:1,entries:[{uid:'pan',id:674,to:675,bonus:true,kind:'training',ready:false,level:22,required:32,when:'night'}]};
 view.render(null,null,{evolution:report},report.scope);A.equal(get('#pc-today-evolution').hidden,false);A.match(get('#pc-today-evolution-text').textContent,/去培养.*22→32.*夜间/);A.match(get('#pc-today-evolution-proof').textContent,/缺道具 0 种.*待培养 1 种/);
 get('#pc-today-evolution-first').onclick();A.equal(calls[0].uid,'pan');A.equal(calls[0].kind,'training');
});

function dexMonHarness(){
 const h=harness({clock:true}),g=h.namespace.Game;let screen='adventure';
 h.document.hasFocus=()=>true;h.native.navigator={onLine:true};
 const mon={uid:'pc-y',id:366,shiny:true,level:30};
 h.set({...h.get(),mons:[mon],team:[]});
 g.getMon=uid=>h.get().mons.find(m=>m.uid===uid);
 h.namespace.App={get current(){return screen;},show(name){h.calls.push(['show',name]);screen=name;}};
 h.namespace.UI={monDetail(uid){h.calls.push(['detail',uid]);}};
 return {h,mon,target:()=>({scope:h.isolated.PCG_BERRIES.scope(h.bridge.read(true)),uid:'pc-y',id:366,shiny:true})};
}

test('库存去培养可在糖果工厂及其他稳定特殊战斗打开精确原生详情；进图、结算和账号保护不扩大',()=>{
 for(const flag of ['tower','event','zone','league']){
   const {h,target}=dexMonHarness();h.set({...h.get(),adv:{...h.get().adv,[flag]:{kind:'candy'},battle:{kind:'trainer',tower:91}}});
   const before=JSON.stringify(h.get()),r=h.bridge.openDexMon(target());A.equal(r.ok,true,flag);A.deepEqual(h.calls,[['show','team'],['detail','pc-y']]);A.equal(JSON.stringify(h.get()),before);
 }
 for(const flag of ['pending','reward']){
   const {h,target}=dexMonHarness();h.set({...h.get(),adv:{...h.get().adv,tower:{kind:'candy'},[flag]:true}});
   A.equal(h.bridge.openDexMon(target()).ok,false,flag);A.deepEqual(h.calls,[]);
 }
});

test('紧凑首页最多三个机会：四个可立即进化时保留一个当前时段待培养，达标则回到原排序',()=>{
 const h=game();h.night(true);h.pan.level=22;
 Object.assign(h.g,{capFor:()=>100,reached:()=>true,evoBlocked:()=>false,shinyDexIds:()=>[675,683,2,5,8,10],
 levelEvolution:m=>{const e=h.ns.EVOLUTIONS[m.id]?.[0];return e?.level&&m.level>=e.level?e:null;}});
 for(const [id,to] of [[1,2],[4,5],[7,8],[9,10]]){
   h.s.mons.push({uid:'ready'+id,id,level:20,shiny:true});h.ns.EVOLUTIONS[id]=[{to,level:16}];h.g.DEX[id]={};h.g.DEX[to]={};
 }
 const value=h.read();A.equal(value.entries.length,3);A.equal(value.readyCount,5);A.equal(value.trainingCount,1);A.equal(value.entries[2].kind,'training');A.equal(value.entries[2].uid,'pan');A.ok(value.entries.slice(0,2).every(x=>x.ready));
 h.pan.level=32;const done=h.read();A.equal(done.trainingCount,0);A.ok(done.entries.every(x=>x.ready));A.equal(done.count,6);
});

test('v0.6.35进化资格与旧版适配等价：夜间条件及香囊库存均使用原生查询，未验证 profile 拒绝',()=>{const h=game();h.night(true);const before=JSON.stringify(h.s);for(const build of ['cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])A.deepEqual(h.read(null,build),h.read());h.s.items.sachet=0;for(const build of ['cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417'])A.deepEqual(h.read(null,build),h.read());A.equal(h.read(null,'unknown'),null);A.equal(JSON.stringify(h.s),before.replace('"sachet":1','"sachet":0'));});

test('水跃鱼 Lv.5 普通等级进化有属性收益时提醒培养；达16级切换为可进化，已登记不重复',()=>{
 const h=game();h.s.mons=[{uid:'mudkip',id:258,level:5,shiny:true}];
 h.ns.EVOLUTIONS[258]=[{to:259,level:16}];h.g.DEX[258]={};h.g.DEX[259]={};
 Object.assign(h.g,{shinyDexIds:()=>[259],capFor:()=>100,reached:()=>true,evoBlocked:()=>false,levelEvolution:m=>m.level>=16?h.ns.EVOLUTIONS[258][0]:null});
 const v=h.read();A.deepEqual(v.entries,[{uid:'mudkip',id:258,to:259,bonus:true,kind:'training',ready:false,level:5,required:16,when:null}]);
 const {load}=require('./helpers.cjs'),c=load(),ui=c.PCG_TODAY_UI,els=new Map(),get=id=>{if(!els.has(id))els.set(id,{dataset:{},hidden:false,textContent:'',removeAttribute(){}});return els.get(id);};
 const calls=[],view=ui.bind({querySelector:()=>({querySelector:get})},{canNavigate:()=>true,navigate:()=>false,openEvolution:e=>{calls.push(e);return {ok:true};}});
 view.render(null,null,{evolution:v},scope);A.equal(get('#pc-today-evolution').hidden,false);A.match(get('#pc-today-evolution-text').textContent,/去培养.*水跃鱼.*5→16.*沼跃鱼/);
 A.doesNotMatch(get('#pc-today-evolution-text').textContent,/白天|夜间/);
 get('#pc-today-evolution-first').onclick();A.equal(calls[0].uid,'mudkip');
 h.s.mons[0].level=16;A.equal(h.read().entries[0].ready,true);h.s.dex[259]={shiny:true};A.equal(h.read().count,0);
});


test('已召回待领奖槽位与真实外出旧 UID 引用分开，今日培养提醒不整体消失',()=>{
 const h=game();h.night(true);h.s.under={slots:[null,{start:1,recalled:2},{mons:null}]};A.deepEqual(h.read().entries.map(x=>x.to),[675,683]);
 h.s.under.slots.push({mons:['pan']});A.deepEqual(h.read().entries.map(x=>x.to),[683]);
 h.s.under.slots.push({mons:'bad'});A.equal(h.read(),null);
});

test('未知构建的狭义等级提示单独标注，零条不能暗示全部进化资格已核实',()=>{
 const {load}=require('./helpers.cjs'),ui=load().PCG_TODAY_UI,els=new Map(),get=id=>{if(!els.has(id))els.set(id,{dataset:{},hidden:false,textContent:'',removeAttribute(){}});return els.get(id);};
 const view=ui.bind({querySelector:()=>({querySelector:get})},{canNavigate:()=>true,navigate:()=>false,openEvolution:()=>({ok:true})});
 const partial={scope,observedAt:time,partial:true,count:0,readyCount:0,trainingCount:0,entries:[]};
 view.render(null,null,{evolution:partial},scope);
 A.match(get('#pc-today-evolution-proof').textContent,/普通等级\/自有进化石进化 0 种.*其他条件待核实/);A.doesNotMatch(get('#pc-today-evolution-proof').textContent,/缺道具/);
 A.equal(get('#pc-today-evolution').hidden,true);
 view.render(null,null,{evolution:{...partial,count:1,trainingCount:1,entries:[{uid:'mudkip',id:258,to:259,kind:'training',level:5,required:16,when:null,ready:false,bonus:true}]}},scope);
 A.equal(get('#pc-today-evolution').hidden,false);
 A.match(get('#pc-today-evolution-proof').textContent,/进化 0 种.*待培养 1 种.*其他条件待核实/);
 A.match(get('#pc-today-evolution-text').textContent,/去培养.*水跃鱼.*5→16/);
});
