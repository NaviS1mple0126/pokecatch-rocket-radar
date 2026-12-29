// 只接受五个经完整 SHA 校验的公开包。产蛋、序号、选亲、莓果队列及结果运行原函数。
// 数据源、个体 UID、普通家族/地区/形态目录使用合成输入，不访问账号或浏览器。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {fixtureTools:{hashes,sha,context,evaluate,data,one,exact,def}}=require('../../scripts/verify-historical-read.cjs');
const E=require('../../native-prediction-contract.js'),P=require('../../nursery-target-prediction.js');
const id='[\\w$]+', re=x=>new RegExp(x),esc=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function build(source){
 const ex=E.egg(source),out=E.eggOutcome(source);assert.ok(ex&&out);
 const cfg=data(source,'PENSION',['LAYS','SHINY_RATE','SHINY_PARENT_RATE','SHINY_PARENT_RATE_OLD','SHINY_BERRY','SHINY_BERRY_MAX','SHINY_BERRY_MULT','SHINY_LOCK','HATCH_MIN','EGG_MIN','ONE_ONLY','SPIKY_PICHU','INCUBATOR']);
 const start=one(source,re('const ('+id+')='+id+'=>('+id+')\\.SHINY_RATE,'+id+'=\\[24348,41597,15337,49222\\];function '+id+'\\('));
 const gameAt=exact(source,'.Game={get S(){return'),body=source.slice(gameAt-100000,gameAt);
 const lay=one(body,re('function ('+id+')\\(('+id+'),'+id+'=('+id+')\\(\\)\\)\\{const '+id+'=('+id+')\\(\\),'+id+'=\\2\\[Math.floor\\('+id+'\\.roll\\(0\\)\\*\\2\\.length\\)\\]\\.mon;let '+id+'='+id+'\\.LAYS'));
 const decl=name=>def(body,one(body,re('function '+esc(name)+'\\(')).index),laySrc=decl(lay[1]),nextSrc=decl(lay[4]);
 const pen=one(nextSrc,/const [\w$]+=([\w$]+)\(\);Number\.isFinite/)[1],uid=one(nextSrc,/,uid:([\w$]+)\(\),roll:/)[1];
 const ns=one(laySrc,/\?\?([\w$]+)\.FORMS\?\./)[1],pa=one(laySrc,/,pa:([\w$]+)\(/)[1];
 const result=one(body,/function ([\w$]+)\([\w$]+\)\{return"shiny"in /)[1],s=one(out.save,/return ([\w$]+)/)[1];
 const rngEnd=exact(source,out.rng)+out.rng.length+1,rng=source.slice(start.index,rngEnd);
 assert(rng.endsWith(';')&&rng.length<1500&&laySrc.length<750&&nextSrc.length<300);
 const c=context();
 evaluate(c,'let '+s+'={trainer:{},pension:{}};const '+start[2]+'='+JSON.stringify(cfg)+','+ns+'={FORMS:{eggOf:m=>null}},'+pen+'=()=>'+s+'.pension,'+uid+'=()=>"hist-egg-"+'+s+'.pension.laid,'+pa+'=m=>({uid:m.uid}),'+lay[3]+'=()=>100,'+ex.famHead+'=m=>m===25?172:m===491?490:1,'+ex.regOf+'=m=>m.reg;'+rng+'const '+ex.eggRate+'='+out.rate+';'+decl(result)+';'+nextSrc+';'+laySrc+';globalThis.api={init:x=>{'+s+'=JSON.parse(x)},lay:ms=>'+lay[1]+'(JSON.parse(ms).map(mon=>({mon})),100),queue:()=>'+s+'.pension.bx??0,rate:'+ex.eggRate+',roll:'+ex.fixedRoll+',outcome:'+result+'};');
 return {cfg,api:evaluate(c,'api')};
}
function run(dir,setup,report){
 for(const sum of hashes){
  const raw=fs.readFileSync(path.join(dir,'app.'+sum.slice(0,10)+'.js'));assert.equal(sha(raw),sum);
  const {cfg,api}=build(new TextDecoder('utf-8',{fatal:true}).decode(raw));
  const c=setup(),s=c.save,g=c.game,pc=s.pension,parents=s.mons;
  const dt={uid:'d',id:132,reg:'kanto',shiny:true};s.mons=[];pc.mons=[{mon:dt},...parents.map(mon=>({mon}))];
  c.config.PENSION=cfg;c.expectedBuild=null;c.readPrediction=true;g.eggRate=api.rate;g.fixedRoll=api.roll;
  g.famHead=m=>m===25?172:m===491?490:1;
  for(const n of [25,172,17201,490,491])g.DEX[n]={};
  g.pensionLayers=()=>pc.mons.filter(row=>row.mon!==dt);g.pensionDitto=()=>dt;
  c.readFamily=E.family({Game:g,CONFIG:c.config,FORMS:c.forms,SPECIALS:c.specials},s);assert.equal(c.readFamily,true);
  let cases=0;const states=new Set(),outcomes=new Set(),eggKinds=new Set();
  function seed(k,b){pc.laid=k;pc.bx=b;api.init(JSON.stringify({trainer:s.trainer,pension:{laid:k,bx:b,eggs:[]}}));}
  for(const variant of [2,25])for(const reverse of [false,true])for(const bx of [0,1,4]){
   parents[0].id=variant;const ordered=reverse?[parents[1],parents[0]]:[...parents];pc.mons=[{mon:dt},...ordered.map(mon=>({mon}))];
   c.parentUids=[...ordered].reverse().map(m=>m.uid);
   for(let batch=0;batch<24;batch++){
    seed(batch*12,bx);const before=JSON.stringify(s),forecast=P.future(c,12);assert(forecast.known);assert.equal(JSON.stringify(s),before);
    for(const row of forecast.rows){
     const snapshot=P.project(c),egg=api.lay(JSON.stringify(ordered)),opp=snapshot.opportunities.find(r=>r.selectedNow),future=row.opportunities.find(r=>r.uid===egg.pa.uid);
     assert.equal(snapshot.executionVerified,false);assert(snapshot.actualParentKnown&&opp&&future);
     assert.deepEqual([opp.uid,opp.eggId,row.eggIndex,opp.shiny,future.eggId,future.shiny,future.withBerry],[egg.pa.uid,egg.id,egg.k,api.outcome(egg),egg.id,api.outcome(egg),api.outcome({...egg,bx:1})]);
     assert.equal(row.boostQueued,pc.bx??0);assert.equal(egg.hatchAt-egg.laidAt,cfg.HATCH_MIN*60000);
     states.add(opp.classification);outcomes.add(egg.pa.uid);eggKinds.add(egg.id);
     pc.laid++;pc.bx=api.queue();cases++;
    }
   }
  }
  assert.deepEqual([...states].sort(),['berry-only','natural','ordinary','preloaded']);assert.equal(outcomes.size,2);assert(eggKinds.has(17201));
  parents[0].id=491;seed(80,1);const locked=P.project(c).opportunities.find(x=>x.uid===parents[0].uid);assert.equal(locked.deterministic,false);
  assert.equal(api.outcome(api.lay(JSON.stringify([parents[0]]))),false);
  c.parentUids=[];pc.mons=[];assert.equal(P.project(c).actualParentKnown,false);assert.equal(P.project(c).opportunities.length,0);
  pc.wait=[{id:1}];assert.equal(P.future(c,12).known,false);
  report({sha256:sum,serials:cases,nativeParents:outcomes.size,eggIds:[...eggKinds].sort((a,b)=>a-b),classes:[...states].sort(),locked:true,empty:true,giftBlocked:true,grants:0});
 }
}
module.exports={run};
