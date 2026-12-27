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
  for(const version of [build,'9cd34683c1','123abc']){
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
 const o={...order(1),dem:2,sure:false},version='9cd34683c1';assert.ok(speedyReturn(o,market,version,o.at,0));
 for(const no of [true,null]){const m={...o,myst:true,no};assert.equal(estimate(m,market,version),null);assert.equal(speedyReturn(m,market,version,o.at,0),false);}
 for(const v of [NaN,0,undefined])assert.equal(estimate(o,{speed:()=>v},version),null);
 for(const bad of [{at:o.at+1},{want:0},{id:'world-invalid'},{expires:o.at-1}])assert.equal(speedyReturn({...o,no:true,...bad},market,version,o.at,0),false);
});
// Optional offline differential for both reviewed official builds. No account, market access,
// packaging of third-party code or real orders: the native matcher acts only on fixture copies.
if(process.env.PCG_TRADE_NATIVE_BUNDLE)test('真实原生普通异色撮合函数：未来逐次市场变化与退回/成交结果一致',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),src=fs.readFileSync(process.env.PCG_TRADE_NATIVE_BUNDLE,'utf8');
 const sum=crypto.createHash('sha256').update(src).digest('hex'),current=sum==='9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b';
 assert.ok(current||sum==='c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734');
 const i=src.indexOf(current?'ht=n=>{let O=2166136261;':'Pe=d=>{let Le=2166136261;'),j=src.indexOf(current?'const tt=()=>Array.isArray($.S.worldOuts)':'const Z=()=>Array.isArray(S.S.worldOuts)',i);
 assert.ok(i>0&&j>i&&j-i<2200);
 const matcher=vm.runInNewContext('const '+src.slice(i,j)+';'+(current?'ee':'lt'),{zt:()=>market},{timeout:300,contextCodeGeneration:{strings:false,wasm:false}});
 const outcomes=new Set();
 for(let i=0;i<128;i++){const data=order(i),copy=structuredClone(data);matcher(copy,data.expires);
  const oracle=copy.no?{outcome:'return',at:copy.expires}:{outcome:'match',at:copy.ready};
  assert.deepEqual(estimate(data,market,sum.slice(0,10)),oracle);outcomes.add(oracle.outcome);}
 assert.equal(outcomes.size,2);
});
