// 运行用户提供的经校验历史 JS 与生产双世界桥。合成账号、内存存储，无联网、无页面登录。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{attach}=require('./historical-bridge-harness.cjs');
const fixture={trainer:{id:42,since:1700000000},lastTick:1798000000000,wildN:100,money:100000,items:{'enigma-berry':2},dex:{},seen:{},buffs:{},stats:{},
 pension:{mons:[],eggs:[]},mons:[],team:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},badges:[],speed:1,paused:false,loops:[],runs:0,kept:{},layout:6}};
async function verify(file,berrySourceFixture=null,cold=false){
 const lab=openHistoricalGame(file,fixture,{originalBusiness:true,fullModules:true,clockFixture:true,berrySourceFixture});
 const time=lab.runJSON('(()=>{T.Game.save();return T.Game.time()})()');
 const probe='(()=>{const n=PCG_NATIVE_NAVIGATION;const s=n.read(true);return n.berryCommand(false,{scope:n.liveScope(),revision:s.accountRevision,key:"enigma-berry",amount:2,until:0,stack:false,reserve:1,duration:60})})()';
 const original=fs.readFileSync(file),bytes=berrySourceFixture?require('./berry-source-fixtures.cjs').fixtureBytes(original,berrySourceFixture):original;
 const bridge=attach(lab,bytes,{holdout:false,cacheMode:cold?'miss':'hit',modules:['save-store.js','berry-native.js','cloud-account-epoch.js'],probeExpression:probe,ready:r=>r?.ready===true});
 let clicks=0,commits=0,lost=false;
 const mem={},storage={async get(k){return {[k]:structuredClone(mem[k])};},async set(v){Object.assign(mem,structuredClone(v));}},
  runtime=require('../tests/operation-port-fixture.cjs').runtime(storage),client=require('../operation-client.js').create(runtime,{module:'berry'});
 class Clock extends Date{static now(){return time;}}
 const app=require('../tests/helpers.cjs').load({Date:Clock,document:{querySelector:s=>s.includes('data-screen')?{click(){clicks++},getClientRects:()=>[{}]}:null,querySelectorAll:()=>[]},setTimeout:fn=>fn(),clearTimeout});
 const read=()=>lab.runJSON('PCG_NATIVE_NAVIGATION.read(true)'),nativeScope=()=>lab.runJSON('PCG_NATIVE_NAVIGATION.liveScope()');
 app.PCG_NATIVE_NAVIGATION.read=read;app.PCG_NATIVE_NAVIGATION.liveScope=nativeScope;
 const disk=()=>lab.runJSON('T.SaveWire.unpack(runtime.savedCopy())');app.PCG_SAVE.read=disk;
 const coord=app.PCG_BERRY_ACTIONS.createCoordinator({coordinate:client,storage,read,nativeScope,clock:()=>time});
 const send=(use,args)=>lab.runJSON('PCG_NATIVE_NAVIGATION.berryCommand('+use+','+JSON.stringify(args)+')');
 app.PCG_NATIVE_NAVIGATION.berryCommand=(use,args)=>{
  if(use){assert.equal(mem[app.PCG_BERRY_ACTIONS.journalKey(nativeScope())]?.proof?.amount,args.amount,'执行前尚未写入账本');commits++;}
  const r=send(use,args);if(use){assert(r.called===true&&r.ok===true,JSON.stringify(r));if(lost)return null;}return r;
 };
 const use=app.PCG_BERRY_ACTIONS.bindUse(coord,{canRun:()=>true,cancel:()=>{},acquire:()=>({}),release:()=>{},allowed:()=>true});
 const key='enigma-berry';const run=()=>use(key,()=>true,{reserve:1,duration:60});
 const before=app.PCG_BERRIES.proof(read(),key),s=read(),arg={scope:nativeScope(),revision:s.accountRevision,key,amount:2,until:0,stack:false,reserve:1,duration:60};
 assert.equal(send(true,{...arg,grant:-1}).called,false);assert.equal(disk().items[key],2);
 const check=send(false,arg);assert(check.ready);assert.equal(send(true,{...arg,reserve:0,grant:check.grant}).called,false);
 const success=await run();assert(success.ok,'失败 '+JSON.stringify(success));assert.equal(await coord.peek(),null);assert.equal(commits,1);assert(app.PCG_BERRIES.verified(before,disk(),time));assert.equal(disk().items[key],1);assert.equal(read().wildN,100);
 assert.equal(send(true,{...arg,grant:check.grant}).called,false);assert.equal((await run()).clicked,false);assert.equal(commits,1);
 lab.runJSON('(()=>{T.Game.S.items["enigma-berry"]=2;T.Game.S.buffs={};T.Game.save();return true})()');
 lost=true;const missing=await run();assert(missing.pending&&!missing.ok&&missing.clicked);assert.equal(commits,2);assert.equal(disk().items[key],1);
 assert.equal((await run()).clicked,false);assert.equal(commits,2);assert.equal(clicks,0);
 lab.runJSON('(()=>{T.Game.load();return true})()');assert.equal(disk().items[key],1);
 // 同一正式 MAIN 命令与原 Game/SaveWire：全部 11 类、八小时上限、保底与高阶覆盖。
 const matrix=lab.runJSON(`(()=>{
 const g=T.Game,n=PCG_NATIVE_NAVIGATION,keys=Object.keys(T.CONFIG.BUFF_BERRIES);let yes=0,no=0;
 const eq=(ok,msg)=>{if(!ok)throw Error(msg)};
 for(const key of keys)for(const [minutes,stock,accepted] of [[0,2,true],[420,2,true],[425,2,true],[426,2,false],[480,2,false],[0,1,false]]){
  const s=g.S,at=g.time(),family=T.CONFIG.BUFF_BERRIES[key].family;s.buffs={};s.items[key]=stock;
  if(minutes)s.buffs[family]={key,until:at+minutes*60000};g.save();const snapshot=n.read(true);
  const args={scope:n.liveScope(),revision:snapshot.accountRevision,key,amount:stock,until:minutes?at+minutes*60000:0,stack:minutes>0,reserve:1,duration:480};
  const p=n.berryCommand(false,args);eq(p?.ready===accepted,key+' '+minutes+' '+JSON.stringify(p));
  if(!accepted){no++;eq(g.itemCount(key)===stock,'拒绝修改了库存');continue;}
  const r=n.berryCommand(true,{...args,grant:p.grant}),disk=T.SaveWire.unpack(runtime.savedCopy());
  eq(r?.ok===true&&g.itemCount(key)===stock-1&&disk.items[key]===stock-1&&disk.buffs[family].until===r.until&&disk.wildN===100,key+' 回执 '+JSON.stringify(r));yes++;
 }
 const s=g.S,at=g.time();s.items['cheri-berry']=2;s.buffs={rare:{key:'nanab-berry',until:at+9000}};g.save();
 const p=n.berryCommand(false,{scope:n.liveScope(),revision:n.read(true).accountRevision,key:'cheri-berry',amount:2,until:at+9000,stack:true,reserve:0,duration:480});
 eq(!p.ready&&g.itemCount('cheri-berry')===2&&g.S.buffs.rare.key==='nanab-berry','原生高阶替换未保留');
 return {keys:keys.length,approved:yes,refused:no,protectedHigherRank:true};
 })()`);
 return {build:lab.sha,bridge,matrix,knownReviewedSource:!berrySourceFixture,controlledMutation:berrySourceFixture,reference:lab.referenceSha,actualNativeRuntime:true,zeroPageClicks:clicks,consumptions:commits,success:true,sourceGuard:true,alteredPlanRejected:true,oldGrantRejected:true,lostReceiptRetained:true,noDuplicate:true,persistedReload:true};
}
if(require.main===module)(async()=>{for(const file of process.argv.slice(2).filter(a=>!a.startsWith('--')))console.log(JSON.stringify(await verify(file,process.argv.includes('--numbers')?'berry-native-numbers':null,process.argv.includes('--cold'))));})().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={verify};
