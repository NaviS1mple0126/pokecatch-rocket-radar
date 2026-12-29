// 历史原包局部运行差分：仅执行 SHA 核实且已由生产合同匹配的计算片段。
// 不启动原游戏、存储、云、交易结算或孵化；输出数据而不是授权。node --expose-internals ...
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm');
const acorn=require('internal/deps/acorn/acorn/dist/acorn');
const E=require('../native-prediction-contract.js'),T=require('../native-trade-contract.js'),F=require('../trade-forecast.js');
const hashes=[
 '443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682',
 'a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4',
 'a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623',
 'a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f',
 'ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'
];
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const id='[A-Za-z_$][\\w$]*';
const options={ecmaVersion:'latest'};
const context=()=>vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
const evaluate=(c,s)=>vm.runInContext(s,c,{timeout:15000});
function one(source,re){const hits=[...source.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];assert.equal(hits.length,1,'原生片段锚点缺失或重复');return hits[0];}
function exact(source,key){const index=source.indexOf(key);assert.ok(index>=0&&source.indexOf(key,index+key.length)<0,'原生片段锚点不唯一');return index;}
function nodeAt(source,index){const node=acorn.parseExpressionAt(source,index,options);return node.type==='SequenceExpression'?node.expressions[0]:node;}
function def(source,index){const node=nodeAt(source,index);return source.slice(node.start,node.end);}
function data(source,name,keys){
 const i=exact(source,name+':{')+name.length+1,raw=def(source,i);
 const ast=acorn.parseExpressionAt(raw,0,options);
 // 不执行配置表达式。只接受原包中有限数字运算、字面对象、数组、布尔。
 function value(n){
  if(n.type==='Literal'&&['number','string','boolean'].includes(typeof n.value))return n.value;
  if(n.type==='UnaryExpression'&&['!','-','+'].includes(n.operator)){const v=value(n.argument);return n.operator==='!'?!v:n.operator==='-'?-v:+v;}
  if(n.type==='BinaryExpression'&&['*','/','+','-','**'].includes(n.operator)){const a=value(n.left),b=value(n.right);assert.ok(Number.isFinite(a)&&Number.isFinite(b));return n.operator==='*'?a*b:n.operator==='/'?a/b:n.operator==='+'?a+b:n.operator==='-'?a-b:a**b;}
  if(n.type==='ArrayExpression')return n.elements.map(value);
  if(n.type==='ObjectExpression'){const res=Object.create(null);for(const p of n.properties){assert.ok(p.type==='Property'&&!p.computed&&!p.method&&p.kind==='init');const k=p.key.name??p.key.value;assert.ok(k!=null&&!Object.hasOwn(res,k));res[k]=value(p.value);}return res;}
  throw Error('配置存在未审查表达式 '+n.type);
 }
 assert.equal(ast.type,"ObjectExpression");
 return Object.fromEntries(keys.map(k=>{const matches=ast.properties.filter(p=>(p.key?.name??p.key?.value)===k);assert.equal(matches.length,1,k);return [k,JSON.parse(JSON.stringify(value(matches[0].value)))];}));
}
function eggOracle(raw){
 const proof=E.eggOutcome(raw);assert.ok(proof,'产蛋结果合同未通过');
 const cfg=data(raw,'PENSION',['SHINY_RATE','SHINY_PARENT_RATE','SHINY_PARENT_RATE_OLD','SHINY_BERRY_MULT','SHINY_LOCK']);
 const saveName=one(proof.save,/return ([\w$]+)/)[1];
 const rngStart=one(raw,new RegExp('const ('+id+')='+id+'=>('+id+')\\.SHINY_RATE,'+id+'=\\[24348,41597,15337,49222\\];function '+id+'\\('));
 const rngAt=exact(raw,proof.rng),rngEnd=rngAt+proof.rng.length;assert.equal(raw[rngEnd],';');
 const rngDef=raw.slice(rngStart.index,rngEnd+1);assert.ok(rngDef.length<1500);
 const rateAt=exact(raw,proof.rate),rateName=one(raw.slice(rateAt-45,rateAt),new RegExp('const ('+id+')=$'))[1];
 const result=one(raw,new RegExp('function ('+id+')\\('+id+'\\)\\{return"shiny"in '));
 const outcome=def(raw,result.index);assert.ok(outcome.length<400&&outcome.includes('SHINY_LOCK'));
 const rngName=one(raw.slice(rngAt-40,rngAt),new RegExp(',('+id+')=$'))[1];
 const save={trainer:{since:1700000000,id:'synthetic-history-egg'}},c=context();
 evaluate(c,'const '+saveName+'='+JSON.stringify(save)+','+rngStart[2]+'='+JSON.stringify(cfg)+';'+rngDef+'const '+rateName+'='+proof.rate+';'+outcome+';globalThis.oracle={result:'+result[1]+',rng:'+rngName+',rate:'+rateName+'};');
 const rows=[];
 for(let k=0;k<512;k++)for(const sp of [undefined,1,2])for(const bx of [undefined,1])rows.push({id:1,k,reg:'kanto',sp,bx});
 const native=JSON.parse(evaluate(c,'JSON.stringify('+JSON.stringify(rows)+'.map(e=>oracle.result(e)))'));
 const expected=rows.map(e=>E.eggOutcomeRead(save,{SOLO:true,PENSION:cfg},e));
 assert.deepEqual(native,expected);assert.ok(native.includes(true)&&native.includes(false));
 const locked=evaluate(c,'oracle.result({id:490,k:17,sp:2,bx:1})');assert.equal(locked,false);
 assert.equal(E.eggOutcomeRead(save,{SOLO:true,PENSION:cfg},{id:490,k:17}),null);
 return {cases:rows.length,shiny:native.filter(Boolean).length,lockedRejected:true};
}
async function marketOracle(raw,sum){
 const proof=T.forecast(raw);assert.ok(proof,'普通交易合同未通过');
 const cfg=data(raw,'WORLD_TRADE',['SHINY_MOOD','SHINY_GOLDEN']),c=context(),marker=exact(raw,'?.ON&&t.WorldTrade||null,');
 const window=raw.slice(marker,marker+2500);
 const roll=one(window,new RegExp('('+id+')='+id+'=>\\{let '+id+'=2166136261;for\\(const'));
 const rollStart=marker+roll.index+roll[1].length+1,rollBody=def(raw,rollStart);
 const matchAt=rollStart+rollBody.length+1;assert.equal(raw[matchAt-1],';');
 const matcher=def(raw,matchAt),matchName=one(matcher,new RegExp('^function ('+id+')\\('))[1];
 assert.ok(matcher.length<1500&&matcher.includes('.expires-5*6e4'));
 const alias=one(raw.slice(marker-100,marker+40),new RegExp('('+id+')=\\(\\)=>'+id+'\\.WORLD_TRADE\\?\\.ON&&t.WorldTrade'));
 const world=exact(raw,'()=>t.CONFIG.WORLD_TRADE,'),start=raw.lastIndexOf('function(){',world);
 const worldNode=nodeAt(raw,start);assert.equal(worldNode.type,'CallExpression');assert.equal(worldNode.callee.type,'FunctionExpression');const worldBody=raw.slice(worldNode.callee.start,worldNode.callee.end),worldEnd=start+worldBody.length;
 assert.equal(raw.slice(worldEnd,worldEnd+2),'()');assert.ok(worldBody.length<100000);
 // 原生行情模块只初始化独立命名空间；没有 Game、Cloud、网络或存档能力。
 const nsName=one(worldBody,new RegExp('('+id+')\\.WorldTrade=\\{mood:'))[1];
 evaluate(c,'const t={CONFIG:{WORLD_TRADE:'+JSON.stringify(cfg)+'},Clock:{steady:()=>1798252740000}};'+(nsName==='t'?'':'const '+nsName+'=t;')+'('+worldBody+')();const '+alias[1]+'=()=>t.WorldTrade,'+roll[1]+'='+rollBody+';'+matcher+';globalThis.market=t.WorldTrade;globalThis.apply='+matchName+';');
 const ns={CONFIG:{WORLD_TRADE:cfg},WorldTrade:evaluate(c,'market'),Clock:{steady:()=>1798252740000}};
 assert.equal(T.runtime(ns,proof),true,'实际行情闭包核对');
 const rows=[];for(let i=0;i<1000;i++){const at=1798252740000+i*100003,k=i%4;
  rows.push({id:'world-'+at,at,expires:at+180*60000,world:true,mon:{id:10,uid:'fixture-'+i,shiny:true},want:1,tx:[20,8,12,8][k],t0:[3,22,12,9][k]*(1+(i%21)/20),tp:[.009,.009,.12,.009][k],tf:[.06,.13,.8,.13][k],tr:.82,sure:k===2,tt:[180,90,120,90][k],ta:.25,ready:0});
 }
 const outcomes=JSON.parse(evaluate(c,'JSON.stringify('+JSON.stringify(rows)+'.map(o=>{apply(o,o.expires);return o.no?{outcome:"return",at:o.expires}:{outcome:"match",at:o.ready}}))'));
 const before=JSON.stringify(rows),pred=rows.map(o=>F.estimate(o,ns.WorldTrade,proof.profile));
 assert.deepEqual(pred,outcomes);assert.equal(JSON.stringify(rows),before);assert.ok(outcomes.some(x=>x.outcome==='match')&&outcomes.some(x=>x.outcome==='return'));
 // Actual MAIN/isolated bridge from the production code. The original market methods come
 // from the isolated oracle above; only the surrounding account, screen and cache are fixtures.
 const {nurseryHarness}=require('../tests/native-navigation-harness.cjs'),path=require('node:path'),bytes=Buffer.from(raw),build=sum.slice(0,10),url='https://pokecatch-online.app/bundle/app.'+build+'.js';
 let reads=0;const h=nurseryHarness({build,beforeCapture(native){
  Object.assign(native,{crypto:crypto.webcrypto,TextEncoder,TextDecoder,clearTimeout,setTimeout,fetch:async()=>{reads++;return {ok:true,status:200,url,headers:{get:()=>null},body:new Blob([bytes]).stream()};}});
  for(const f of ['native-capabilities.js','native-prediction-contract.js','native-trade-contract.js','native-padding-contract.js','native-execution-compat-data.js','native-execution-compat.js','nursery-target-prediction.js'])
   vm.runInContext(fs.readFileSync(path.resolve(__dirname,'..',f),'utf8'),native);
 }});
 h.namespace.App.current='trade';h.namespace.CONFIG.WORLD_TRADE={...cfg,ON:true};h.namespace.WorldTrade=ns.WorldTrade;
 h.namespace.Clock={sure:true,steady:()=>1798252740000};h.namespace.Screens.trade={};
 const o=structuredClone(rows[0]);h.set({...h.get(),worldOuts:[o],tradeLog:[]});
 const beforeBridge=JSON.stringify(h.get()),read=()=>h.bridge.tradeNotice()?.offers?.[0];
 for(let i=0;i<600&&!read()?.forecast;i++)await new Promise(r=>setTimeout(r,20));
 const projected=read();assert.deepEqual(JSON.parse(JSON.stringify(projected?.forecast)),outcomes[0],'生产桥显示真实原包撮合结果');
 assert.equal(projected.verdict,'waiting');assert.equal(JSON.stringify(h.get()),beforeBridge);assert.deepEqual(h.calls,[]);
 // Native matcher accepted/returned is not settlement or a received Pokémon.
 if(outcomes[0].outcome==='match'){o.ready=outcomes[0].at;o.no=false;}else o.no=true;
 const terminal=read();assert.equal(terminal.verdict,outcomes[0].outcome==='match'?'accepted':'returning');assert.equal(terminal.forecast,undefined);
 assert.deepEqual(h.calls,[]);
 const bridgeCommands=['tradeArm','tradeAct','tradeExecute','tradeAccept','tradePost','tradeWithdraw'];
 assert.ok(bridgeCommands.every(k=>typeof h.bridge[k]==='undefined'),'被移除的交易提交入口不得恢复');
 return {cases:rows.length,matches:outcomes.filter(x=>x.outcome==='match').length,returns:outcomes.filter(x=>x.outcome==='return').length,unchanged:true,runtimeProof:true,bridgeReads:reads,bridgeForecast:true,retiredWritesAbsent:true};
}

async function berryOracle(raw){
 const gameAt=exact(raw,'.Game={get S(){return'),gameStart=one(raw,/function\(\)\{const ([\w$]+)=[\w$]+\.CONFIG,[\w$]+=\{\};for\(/);
 assert.ok(gameAt>gameStart.index&&gameAt-gameStart.index<150000);const body=raw.slice(gameStart.index,gameAt);
 // Exact source declarations from the unique export, its inventory lookup and buff implementation.
 const exp=raw.slice(gameAt,gameAt+20000),useName=one(exp,new RegExp('useBuffBerry:('+id+')[,}]'))[1],
  countName=one(exp,new RegExp('itemCount:('+id+')[,}]'))[1],saveName=one(exp,/^\.Game=\{get S\(\)\{return ([\w$]+)\}/)[1];
 const useAt=exact(body,'function '+useName+'('),nativeUse=def(body,useAt);
 assert.ok(nativeUse.length<1300&&nativeUse.includes('.BUFF_STACK')&&nativeUse.includes('.BUFF_MIN')&&nativeUse.includes('.Roaming?.boost?.()'));
 const cfgName=one(nativeUse,new RegExp('=('+id+')\\.BUFF_BERRIES\\['))[1];assert.equal(cfgName,gameStart[1]);
 const from=exact(body,'const '+countName+'='),end=useAt+nativeUse.length;
 assert.ok(from<useAt&&end-from<2500);
 const span=body.slice(from,end),now=one(span,new RegExp('\\.BUFF_MIN\\*6e4,'+id+'=('+id+')\\(\\)'))[1];
 const timeFn=one(body,new RegExp(','+now+'=\\(\\)=>t\\.Clock\\?\\.now\\(\\)\\?\\?Date\\.now\\(\\),'));
 const time=1798252740000,keys=['razz-berry','golden-razz-berry','cheri-berry','bluk-berry','nanab-berry','enigma-berry','pinap-berry','lansat-berry','starf-berry','rowap-berry','pomeg-berry'];
 const params=one(raw,/BUFF_MIN:(\d+),BUFF_STACK:(\d+),BUFF_TOPUP:(\d+),BUFF_BERRIES:/),config={BUFF_MIN:+params[1],BUFF_STACK:+params[2],BUFF_TOPUP:+params[3],BUFF_BERRIES:data(raw,'BUFF_BERRIES',keys)};
 assert.deepEqual([config.BUFF_MIN,config.BUFF_STACK,config.BUFF_TOPUP],[60,8,5]);
 const c=context();
 evaluate(c,'const t={Clock:{now:()=>'+time+'}},'+cfgName+'='+JSON.stringify(config)+';let '+saveName+';const '+timeFn[0].slice(1,-1)+';'+span+';globalThis.setup=x=>'+saveName+'=x;globalThis.snapshot=()=>JSON.stringify('+saveName+');globalThis.useNative='+useName+';');
 const {load,save}=require('../tests/helpers.cjs');
 let clicks=0,key='',modal=false;
 const read=()=>JSON.parse(evaluate(c,'snapshot()')),set=s=>evaluate(c,'setup('+JSON.stringify(s)+')');
 const cell={disabled:false,getClientRects:()=>[{}],click(){clicks++;evaluate(c,'useNative('+JSON.stringify(key)+')');}};
 const doc={querySelector:s=>s==='#modal-root.open'&&modal?{}:s==='#screen-adventure.active'?{}:s.includes('bag-cell.berry')?cell:null,querySelectorAll:s=>s==='#modal-root.open'&&modal?[{}]:[]};
 class Clock extends Date{static now(){return time;}}
 const app=load({Date:Clock,document:doc,setTimeout:f=>f()});
 app.PCG_NATIVE_NAVIGATION.read=read;
 assert.deepEqual(JSON.parse(JSON.stringify(app.PC_ENCOUNTER_DATA.buffBerries)),config.BUFF_BERRIES);
 let cases=0,allowed=0,blocked=0;
 for(key of keys){
  const family=config.BUFF_BERRIES[key].family,fixture=(amount,minutes)=>save({items:{[key]:amount},stats:{},buffs:minutes?{[family]:{key,until:time+minutes*60000}}:{}});
  for(const [stock,minutes,reserve,success] of [[2,0,1,true],[2,420,1,true],[2,425,1,true],[2,426,1,false],[2,480,1,false],[1,0,1,false]]){
   set(fixture(stock,minutes));const before=read(),n=clicks,
    result=await app.PCG_BERRY_ACTIONS.eat(key,()=>true,{stack:minutes>0,duration:480,reserve});
   assert.equal(result.ok,success,key+' '+minutes+' '+JSON.stringify(result));assert.equal(clicks-n,success?1:0);
   const after=read();if(success){assert.equal(after.items[key],stock-1);assert.equal(after.buffs[family].until,time+Math.min((minutes||0)+60,480)*60000);allowed++;}
   else{assert.deepEqual(after,before);blocked++;}cases++;
  }
  set(fixture(2,0));const before=read(),n=clicks;
  const cancelled=await app.PCG_BERRY_ACTIONS.eat(key,()=>false,{reserve:1});assert.equal(cancelled.clicked,false);assert.equal(clicks,n);assert.deepEqual(read(),before);blocked++;cases++;
 }
 return {cases,allowed,blocked,actualClicks:clicks,actualNativeConsumption:true,scope:'生产 eat 入口+合成 DOM 触发实际原生消费闭包；未运行完整原生 UI 或游走副作用'};
}

async function main(){
 const input=process.argv.slice(2);assert.equal(input.length,hashes.length);
 for(const [i,p] of input.entries()){
  const bytes=fs.readFileSync(p),sum=sha(bytes);assert.equal(sum,hashes[i]);
  const source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  console.log(JSON.stringify({sha256:sum,egg:eggOracle(source),trade:await marketOracle(source,sum),berry:await berryOracle(source),basis:'实际历史原包局部闭包与生产预测、用果入口差分；独立内存合成数据，不启动完整游戏，不提交真实操作；不计完整路径'}));
 }
}
if(require.main===module)main().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={eggOracle,marketOracle,berryOracle,hashes,sha,one,exact,def,data,context,evaluate};
module.exports.fixtureTools={hashes,sha,context,evaluate,data,one,exact,def};
