const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const C=require('../native-trade-contract');
test('交易只读证明不信任被替换的实际市场函数，也不能授权执行',()=>{
 const proof={profile:'60316f0bbb',mood:'(N=he())=>f(Math.floor(N/6e4))',speed:'(N=he())=>v(Math.floor(N/6e4))',moodLevel:'(N=he())=>T(Math.floor(N/6e4))'};
 const c={SHINY_MOOD:[[1,.3,.6],[0,3,2.5]],SHINY_GOLDEN:['2023-11-14T22']},config={WORLD_TRADE:c};
 const make=wrong=>vm.runInNewContext('({mood:'+proof.mood+',speed:'+proof.speed+',moodLevel:'+proof.moodLevel+'})',{
  he:()=>1,T:minute=>wrong?0:c.SHINY_GOLDEN.includes(new Date(Math.floor(minute/60)*36e5).toISOString().slice(0,13))?1:0,
  f:minute=>wrong?.99:c.SHINY_MOOD[c.SHINY_GOLDEN.includes(new Date(Math.floor(minute/60)*36e5).toISOString().slice(0,13))?1:0][1],
  v:minute=>wrong?.99:c.SHINY_MOOD[c.SHINY_GOLDEN.includes(new Date(Math.floor(minute/60)*36e5).toISOString().slice(0,13))?1:0][2]});
 const ns={Clock:{steady:()=>1},CONFIG:config,WorldTrade:make(false)};
 assert.equal(C.runtime(ns,proof),true);ns.WorldTrade=make(true);assert.equal(C.runtime(ns,proof),false,'同文但闭包错误拒绝');
 ns.WorldTrade=make(false);ns.WorldTrade.speed=()=>1;assert.equal(C.runtime(ns,proof),false);
 assert.equal(C.forecast('unrelated source'),null);assert.equal(C.runtime(ns,null),false);
});
const directory=process.env.PCG_TRADE_NATIVE_EVIDENCE||process.env.PCG_TRADE_NATIVE_BUNDLE&&path.dirname(process.env.PCG_TRADE_NATIVE_BUNDLE);
if(directory&&['9cd34683c1','cd5ebdd3b7','60316f0bbb'].every(v=>fs.existsSync(path.join(directory,'app.'+v+'.js'))))test('三实际原生构建：局部改名可继续预测；完整执行闭包无关变化继续、费用/结算/算法变化明确拒绝',async()=>{
 const hash=async value=>crypto.createHash('sha256').update(value).digest('hex'),files=['9cd34683c1','cd5ebdd3b7','60316f0bbb'];
 for(const name of files){const file=path.join(directory,'app.'+name+'.js'),src=fs.readFileSync(file,'utf8');assert.equal((await hash(src)).slice(0,10),name);
  const proof=C.forecast(src);assert.ok(proof,name);assert.equal(await C.execution(src,hash),name);assert.equal(await C.timing(src,hash),name);
  assert.equal(await C.execution(src+'\n/* unrelated metadata */',hash),name);
  const fee=src.replace('SHINY_FEE:5','SHINY_FEE:6');assert.notEqual(fee,src);assert.ok(C.forecast(fee));assert.equal(await C.execution(fee,hash),null);assert.equal(await C.timing(fee,hash),name);
  const withdraw=src.replace('Retirer ton offre ?','Annuler ton offre ?');assert.notEqual(withdraw,src);assert.ok(C.forecast(withdraw));assert.equal(await C.execution(withdraw,hash),null);assert.equal(await C.timing(withdraw,hash),name);
 }
 const src=fs.readFileSync(path.join(directory,'app.60316f0bbb.js'),'utf8'),a=src.indexOf('function se(o,q=he())'),b=src.indexOf('const nt=()=>Array.isArray(A.S.worldOuts)',a);
 assert.ok(a>0&&b>a);const segment=src.slice(a,b);
 const alter=x=>src.slice(0,a)+x+src.slice(b),renamed=alter(segment.replace(/\bo\b/g,'__localOfferProof'));
 assert.notEqual(renamed,src);assert.ok(C.forecast(renamed));assert.equal(await C.execution(renamed,hash),null,'完整源码 alpha 由独立共享合同判定，不能把只读证明充作写授权');
 const matcher=alter(segment.replace('expires-5*6e4','expires-6*6e4'));assert.notEqual(matcher,src);assert.equal(C.forecast(matcher),null);assert.equal(await C.execution(matcher,hash),null);
 const timingChange=src.replace('SHINY_AFTER:.25','SHINY_AFTER:.26');assert.notEqual(timingChange,src);assert.ok(C.forecast(timingChange));assert.equal(await C.timing(timingChange,hash),null);
 const wrong=src.replace('?.ON&&t.WorldTrade||null,','?.ON&&t.OtherTrade||null,');assert.notEqual(wrong,src);assert.equal(C.forecast(wrong),null);assert.equal(await C.execution(wrong,hash),null);
 const random=src.replace('yt=o=>{let q=2166136261;','yt=o=>{let q=2166136262;');assert.notEqual(random,src);assert.equal(C.forecast(random),null);assert.equal(await C.execution(random,hash),null);
});
