const test=require('node:test'),assert=require('node:assert/strict');
const {estimate,speedyReturn}=require('../trade-forecast.js');
const {nurseryHarness}=require('./native-navigation-harness.cjs');
const build='c66a5bfb29';
const market={speed:t=>[.6,1,1.6,2.5][Math.floor(t/3600000)%4],mood:()=>1.6};
// Oracle cases captured from the verified game 0.6.332 matcher, with a market
// speed crossing an hour boundary and fixed native offer IDs.
function order(i=0){
  const at=1798252740000+i*10003,k=i%4;
  return {id:'world-'+at,at,expires:at+180*60000,world:true,mon:{id:10,uid:'give',shiny:true},want:1,
    tx:[20,8,12,8][k],t0:[3,22,12,9][k]*(1+(i%21)/20),tp:[.009,.009,.12,.009][k],tf:[.06,.13,.8,.13][k],
    tr:.82,sure:k===2,tt:[180,90,120,90][k],ta:.25,ready:0};
}
test('原生固定编号及市场速度预测匹配与退回时间，不改变挂单',()=>{
  const rows=[order(0),order(1),order(2),order(3)];
  const expected=[{outcome:'match',at:1798254832500},{outcome:'return',at:1798263550003},{outcome:'match',at:1798253255006},{outcome:'return',at:1798263570009}];
  for(let i=0;i<rows.length;i++){
    const d=Object.freeze(rows[i]),before=JSON.stringify(d);
    assert.deepEqual(estimate(d,market,build),expected[i]);
    assert.equal(JSON.stringify(d),before);
  }
});
test('高需求保底匹配、旧 ask/roll 判据与未确认原生版本的保守回退',()=>{
  const d=order(2),sure={...d,tf:0,tp:0};
  assert.deepEqual(estimate(sure,market,build),{outcome:'match',at:d.at+120*60000});
  const ready=d.at+600000;
  assert.deepEqual(estimate({...d,ready,ask:.5,roll:.79},market,build),{outcome:'match',at:ready});
  assert.deepEqual(estimate({...d,ready,ask:.5,roll:.8},market,build),{outcome:'return',at:d.expires});
  assert.equal(estimate(d,market,'unknown'),null);
  assert.equal(estimate({...d,no:false,ready},market,build),null,'原生已确定时不另行预测');
  assert.equal(estimate({...d,at:d.at+1},market,build),null);
  assert.equal(estimate({...d,tx:-5},market,build),null);
  assert.equal(estimate(d,{speed:()=>-1},build),null);
});
test('真实原生桥挂单投影：仅匹配已核实版本、预测不改变原生 verdict 或交易数据',()=>{
  for(const version of [build,'9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417','123abc']){
    const h=nurseryHarness({build:version});h.namespace.App.current='trade';
    h.namespace.CONFIG.WORLD_TRADE={ON:true};h.namespace.WorldTrade=market;
    const d=order(0),before={...h.get(),worldOuts:[d],tradeLog:[]};h.set(before);
    const snapshot=JSON.stringify(h.get()),v=h.bridge.tradeNotice().offers[0];
    assert.equal(v.verdict,'waiting');
    if(version!=='123abc')assert.equal(JSON.stringify(v.forecast),JSON.stringify({outcome:'match',at:1798254832500}));
    else assert.equal(v.forecast,undefined);
    assert.equal(JSON.stringify(h.get()),snapshot);assert.deepEqual(h.calls,[]);
    d.no=true;const terminal=h.bridge.tradeNotice().offers[0];assert.equal(terminal.verdict,'returning');assert.equal(terminal.forecast,undefined);
  }
});

test('省时撤单仅限经验证的未保底常见少见异色世界订单，剩余至少半小时',()=>{
 const o={...order(1),dem:2,sure:false},before=JSON.stringify(o);
 assert.equal(speedyReturn(o,market,build,o.at,0),true);assert.equal(speedyReturn(o,market,build,o.at,1),true);
 for(const [change,ver,at,tier] of [
 [{},'unknown',o.at,0],[{},build,o.at,2],[{},build,o.expires-29*60000,0],
 [{sure:true},build,o.at,0],[{dem:3},build,o.at,0],[{ready:o.at+10000},build,o.at,0],
 [{no:false},build,o.at,0],[{sending:true},build,o.at,0],[{world:false},build,o.at,0],
 [{...order(0),dem:1},build,order(0).at,0]
 ])assert.equal(speedyReturn({...o,...change},market,ver,at,tier),false,JSON.stringify(change));
 assert.equal(speedyReturn({...o,no:true},market,build,o.at,0),true);
 assert.equal(JSON.stringify(o),before);
});

test('新版普通异色可预判；神秘单、无有效速度不能预测或以预测撤单',()=>{
 for(const version of ['9cd34683c1','cd5ebdd3b7','60316f0bbb','443c0fff1a','a01ad7ce1a','a8d6877e98','a1d85fb417']){const o={...order(1),dem:2,sure:false};assert.ok(speedyReturn(o,market,version,o.at,0));
 for(const no of [true,null]){const m={...o,myst:true,no};assert.equal(estimate(m,market,version),null);assert.equal(speedyReturn(m,market,version,o.at,0),false);}
 for(const v of [NaN,0,undefined])assert.equal(estimate(o,{speed:()=>v},version),null);
 for(const bad of [{at:o.at+1},{want:0},{id:'world-invalid'},{expires:o.at-1}])assert.equal(speedyReturn({...o,no:true,...bad},market,version,o.at,0),false);}
});
// Optional offline differential for both reviewed official builds. No account, market access,
// packaging of third-party code or real orders: the native matcher acts only on fixture copies.
if(process.env.PCG_TRADE_NATIVE_BUNDLE)test('真实原生普通异色撮合函数：未来逐次市场变化与退回/成交结果一致',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),src=fs.readFileSync(process.env.PCG_TRADE_NATIVE_BUNDLE,'utf8');
 const sum=crypto.createHash('sha256').update(src).digest('hex'),current=sum==='9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b',latest=sum==='cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba',fresh=sum==='60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9';
 assert.ok(fresh||latest||current||sum==='c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734');
 const i=src.indexOf(fresh?'yt=o=>{let q=2166136261;':latest?'kt=o=>{let q=2166136261;':current?'ht=n=>{let O=2166136261;':'Pe=d=>{let Le=2166136261;'),j=src.indexOf(fresh?'const nt=()=>Array.isArray(A.S.worldOuts)':latest?'const ot=()=>Array.isArray(A.S.worldOuts)':current?'const tt=()=>Array.isArray($.S.worldOuts)':'const Z=()=>Array.isArray(S.S.worldOuts)',i);
 assert.ok(i>0&&j>i&&j-i<2200);
 const matcher=vm.runInNewContext('const '+src.slice(i,j)+';'+(latest||fresh?'se':current?'ee':'lt'),{zt:()=>market,Xe:()=>market},{timeout:300,contextCodeGeneration:{strings:false,wasm:false}});
 const outcomes=new Set();
 for(let i=0;i<128;i++){const data=order(i),copy=structuredClone(data);matcher(copy,data.expires);
  const oracle=copy.no?{outcome:'return',at:copy.expires}:{outcome:'match',at:copy.ready};
  assert.deepEqual(estimate(data,market,sum.slice(0,10)),oracle);outcomes.add(oracle.outcome);}
 assert.equal(outcomes.size,2);
});

// Optional offline paired check of the actual public world market closures.
// Only fixture data is supplied and no board, order, save or network action is invoked.
if(process.env.PCG_TRADE_NATIVE_OLD_BUNDLE&&process.env.PCG_TRADE_NATIVE_BUNDLE)test('两版原生指定目标需求、评分、六小时行情与额度一致；神秘订单规则不作兼容',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
 const fixture=(file,expected,alias)=>{
  const raw=fs.readFileSync(file,'utf8');assert.equal(crypto.createHash('sha256').update(raw).digest('hex'),expected);
  const vmOpts={timeout:500,contextCodeGeneration:{strings:false,wasm:false}},start=raw.indexOf('WORLD_TRADE:{'),end=raw.indexOf(',MARKET:{',start);
  assert.ok(start>0&&end>start&&end-start<3000);
  const config=vm.runInNewContext('({'+raw.slice(start,end)+'})',{},vmOpts);
  const stats=(hp)=>({hp,atk:hp,def:hp,spa:hp,spd:hp,spe:hp});
  const game={DEX:{10:{stats:stats(50)},25:{stats:stats(70)},26:{stats:stats(90)}},S:{adv:{badges:[]}},regionOfDex:()=> 'kanto',tierIndex:()=>0};
  const ns={CONFIG:config,Game:game,FORMS:{baseOf:x=>x},STORY:{REGIONS:[{key:'kanto',dex:[10,25,26]}],firstChapterOf:()=>0},Clock:{steady:()=>1798252740000},HABITATS:{a:{base:{10:1,25:2,26:3}}},EVOLUTIONS:{25:[{to:26}]}};
  const i=raw.indexOf('function(){const a=()=>t.CONFIG.WORLD_TRADE,'),j=raw.indexOf(alias+'.MarketFx=',i);
  assert.ok(i>0&&j>i&&j-i<100000);
  vm.runInNewContext('('+raw.slice(i,j-1)+')',{t:ns,Rs:ns},vmOpts);
  return {game,config,market:ns.WorldTrade};
 };
 const oldHash=crypto.createHash('sha256').update(fs.readFileSync(process.env.PCG_TRADE_NATIVE_OLD_BUNDLE)).digest('hex'),newHash=crypto.createHash('sha256').update(fs.readFileSync(process.env.PCG_TRADE_NATIVE_BUNDLE)).digest('hex'),legacy='9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b',previous='cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba',fresh='60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9';
 assert.ok([legacy,previous].includes(oldHash)&&[previous,fresh].includes(newHash));
 const old=fixture(process.env.PCG_TRADE_NATIVE_OLD_BUNDLE,oldHash,oldHash===legacy?'t':'Rs'),
  modern=fixture(process.env.PCG_TRADE_NATIVE_BUNDLE,newHash,'Rs');
 for(const a of [old,modern])assert.equal(typeof a.market.shinyDemand,'function');
 for(let i=0;i<168;i++){const time=1798252740000+i*3600000;for(const method of ['mood','moodLevel','speed'])assert.equal(old.market[method](time),modern.market[method](time));}
 for(const id of [10,25,26])for(const want of [10,25,26])for(const level of [1,20,100])for(const iv of [0,15,31])for(const shiny of [true,false]){
  const mon={id,level,ivs:{hp:iv,atk:iv},shiny};
  for(const [method,args] of [['monScore',[mon]],['shinyDemand',[mon,want]],['delayMin',[mon,want]]])assert.equal(old.market[method](...args),modern.market[method](...args));
 }
 for(const badges of [[],['Maître Johto'],['Maître Johto','Maître Sinnoh','Maître Kalos']]){
  old.game.S.adv.badges=badges;modern.game.S.adv.badges=badges;
  assert.deepEqual(Array.from(old.market.caps()),Array.from(modern.market.caps()));
 }
 const config=(x)=>JSON.parse(JSON.stringify(x.config));const a=config(old),b=config(modern);
 if(oldHash===legacy)assert.notDeepEqual(a.WORLD_TRADE.SHINY_MYST.POP,b.WORLD_TRADE.SHINY_MYST.POP);else assert.deepEqual(a,b);
 delete a.WORLD_TRADE.SHINY_MYST.POP;delete b.WORLD_TRADE.SHINY_MYST.POP;assert.deepEqual(a,b);
 const myst={...order(1),myst:true,no:true,dem:1};assert.equal(estimate(myst,market,'cd5ebdd3b7'),null);assert.equal(speedyReturn(myst,market,'cd5ebdd3b7',myst.at,0),false);
});

test('原生退回日志先于入包：未见原 UID 时只显示待确认，不能声称已退费',()=>{
 const h=nurseryHarness({build:'a1d85fb417'}),ns=h.namespace,at=Date.now()-60000,id='world-'+at;
 ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};ns.WorldTrade=market;
 const mon={id:10,uid:'out',shiny:true,level:25},o={id,at,expires:at+7200000,world:true,mon,want:1,paid:75000,tx:10,tp:0,sure:false};
 h.set({...h.get(),stats:{trades:2},worldOuts:[o],tradeLog:[]});assert.equal(h.bridge.tradeNotice().offers.length,1);
 h.advance(1);const log={tid:id,step:'world-back',uid:mon.uid,id:mon.id,shiny:true,at:h.native.Date.now()};
 h.set({...h.get(),worldOuts:[],tradeLog:[log]});assert.equal(h.bridge.tradeNotice().recent[0].outcome,'unknown');
 h.set({...h.get(),mons:[...h.get().mons,mon]});const row=h.bridge.tradeNotice().recent[0];
 assert.equal(row.outcome,'restored');assert.equal(row.refunded,undefined);assert.deepEqual(h.calls,[]);
});
test('仅有账本增长不能把其它捕获当成交；确切新个体或唯一交易计数才核实',()=>{
 const h=nurseryHarness({build:'a1d85fb417'}),ns=h.namespace,at=Date.now()-60000,id='world-'+at;
 ns.App.current='trade';ns.CONFIG.WORLD_TRADE={ON:true};ns.WorldTrade={...market,trainerFor:()=>({name:'NPC'})};
 const given={id:10,uid:'out',shiny:true,level:25},o={id,at,expires:at+7200000,world:true,mon:given,want:1,tx:10,tp:0,sure:false,npc:{name:'NPC'}};
 const old={id:1,uid:'old',shiny:true,level:25,ot:'NPC',caughtAt:h.native.Date.now()+1};
 h.set({...h.get(),mons:[old],dex:{1:{caught:1}},stats:{trades:2},worldOuts:[o],tradeLog:[]});
 h.bridge.tradeNotice();h.advance(1);const log={tid:id,step:'world-done',uid:given.uid,id:given.id,shiny:true,at:h.native.Date.now()};
 h.set({...h.get(),worldOuts:[],tradeLog:[log],dex:{1:{caught:2}}});
 assert.equal(h.bridge.tradeNotice().recent[0].outcome,'unknown','无新交易计数，旧个体和无关图鉴不能证明新交易');
 h.set({...h.get(),stats:{trades:3}});assert.equal(h.bridge.tradeNotice().recent[0].outcome,'success');
 assert.deepEqual(h.calls,[]);
});
