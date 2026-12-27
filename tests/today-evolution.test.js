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
 const row={...report.entries[0],scope:report.scope};fixture.night(false);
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
