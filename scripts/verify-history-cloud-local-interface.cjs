// 仅独立固定历史原包：核对 Cloud.touch 到本地保存的实际同步副作用与签出早退出。
// 不是兼容放行器，不执行真实认证，不证明完整云迁移等价。
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const training=['a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
const additional=['443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623','a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f'];
const componentHoldout=['60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9', 'cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba'];
function sourceAudit(raw){
 const at=raw.indexOf('.Cloud=function(){'),end=raw.indexOf('.Gifts=function(){',at);assert(at>=0&&end>at&&end-at<100000);const s=raw.slice(at,end);
 const one=re=>{const xs=[...s.matchAll(new RegExp(re.source,'g'))];assert.equal(xs.length,1,re.source);return xs[0]},esc=x=>x.replace(/[.*+?^$\{\}()|[\]\\]/g,'\\$&');
 const [,idle,game,dirty,mark,rush]=one(/touch\(([\w$]+)\)\{([\w$]+)\(\)\.S\.updatedAt=Date\.now\(\),([\w$]+)=!0,\1\|\|([\w$]+)\(\),([\w$]+)\(\)\}/);
 const [,owner]=one(/get user\(\)\{return ([\w$]+)\}/),[,base]=one(/linked:\(\)=>!!localStorage\.getItem\(([\w$]+)\)/);
 one(new RegExp(esc(game)+'=\\(\\)=>t\\.Game'));
 const markName=esc(mark),baseKey=esc(base),rushName=esc(rush);
 const markPrefix=one(new RegExp('function '+markName+'\\(\\)\\{if\\(!([\\w$]+)\\(\\)\\)\\{([\\w$]+)\\+\\+,([\\w$]+)=!0,([\\w$]+)&&\\(\\4\\.played=!0\\);try\\{const ([\\w$]+)=JSON\\.parse\\(localStorage\\.getItem\\('+baseKey+'\\)\\);\\5&&typeof \\5=="object"&&\\5\\.played!==!0&&localStorage\\.setItem\\('+baseKey+',JSON\\.stringify\\(\\{\\.\\.\\.\\5,played:!0\\}\\)\\)\\}catch\\{\\}\\}\\}'));
 one(new RegExp(esc(markPrefix[1])+'=\\(\\)=>t\\.TabLock\\?\\.mine\\(\\)===!1'));
 const [,pending,ready,last,interval,submit]=one(new RegExp('function '+rushName+'\\(\\)\\{([\\w$]+)&&([\\w$]+)&&Date\\.now\\(\\)-([\\w$]+)>=([\\w$]+)\\(\\)&&([\\w$]+)\\(!0,!1,\\{why:"rush"\\}\\)\\}'));
 const [,client]=one(new RegExp('async function '+esc(submit)+'\\([\\w$]+,[\\w$]+,[\\w$]+=\\{\\}\\)\\{if\\(!([\\w$]+)\\|\\|!'+esc(owner)+'\\)return;'));
 return {touchUsesActualGame:true,marksOnlyExistingBinding:true,rushInvokesSubmit:true,submitChecksSameOwnerBeforeOtherLogic:true,intervalOuterDependency:interval,fixtureNames:{owner,pending,ready,last,interval,client},
  movedRecoveryKnown:s.includes('error?.message!=="moved"'),notFullCloudProof:true};
}
function fixture(){return {trainer:{id:42,since:1700000000,name:'synthetic-cloud-local'},lastTick:1798000000000,money:0,items:{'rare-candy':2},dex:{},seen:{},stats:{},pension:{mons:[],eggs:[]},mons:[{id:6,uid:'fixtureA',level:20,xp:3,rank:0,shiny:false}],team:[],road:[],adv:{unlocked:1,chapter:0,node:0,nodes:[],gifts:{starter:true},paused:true}}}
function local(names){
 const check=(v,m)=>{if(!v)throw Error(m)},prior=memoryStorage,key=T.CONFIG.SAVE_KEY;let backing,watch=false,writes=[],rt;
 memoryStorage=data=>{if(data.has(key)){backing=data;const real=data.set.bind(data);data.set=(k,v)=>{if(watch)writes.push(k);return real(k,v)}}return prior(data)};
 // 独立测试探针：保存时已签出但仍有待处理 rush 的私有输入；不替换原生 touch/提交。
 const at=raw.indexOf('.Cloud=function(){'),tail=raw.indexOf('.Gifts=function(){',at),block=raw.slice(at,tail),point=block.indexOf('get user(){');
 check(point>=0&&block.indexOf('get user(){',point+1)<0,'原生 Cloud 导出 getter 锚点');
 const {owner,pending,ready,last,interval,client}=names;
 // 两种真实导出（return 对象字面量、命名对象）均仅插入探针属性而不改现有属性。
 const probe='__localTouchProbe:{prime(){if('+owner+')throw Error("非签出场景");'+client+'={calls:0,rpc(){this.calls++;throw Error("测试禁止 RPC")},from(){this.calls++;throw Error("测试禁止表请求")}};'+pending+'=!0;'+ready+'=!0;'+last+'=0},state(){return {pending:'+pending+',ready:'+ready+',last:'+last+',interval:'+interval+'(),owner:!!'+owner+',calls:'+client+'?.calls??0}}},';
 const hooked=raw.slice(0,at+point)+probe+raw.slice(at+point);
 const x=PCG_OFFLINE_COMPAT.sourceWithoutStartup(hooked),original=x.slice(0,-8)+officialFreezeHook+x.slice(-8);
 try{rt=boot(original,save);rt.restore(save)}finally{memoryStorage=prior}
 globalThis.localStorage={getItem:k=>rt.getSaveRaw(k)};
 T.App.__historyFreeze();const g=T.Game,c=T.Cloud;
 check(!c.user&&!c.linked()&&c.saveState==='off'&&Object.isFrozen(T.CONFIG),'独立签出 fixture 不符');
 const ownerScope=s=>String(s.trainer?.since)+':'+String(s.trainer?.id),project=s=>{const m=s.mons.find(x=>x.uid==='fixtureA');return [m.level,m.xp,s.items['rare-candy']]};
 const out={};
 for(const mode of ['unlinked','linked','pendingUnlinked']){const linked=mode==='linked';
  watch=false;rt.restore(save);rt.clock.raidTime+=1000;
  if(linked)backing.set('pokecatch-cloud-user',JSON.stringify({user:'synthetic-old',played:false,base:'synthetic'}));
  if(mode==='pendingUnlinked'){c.__localTouchProbe.prime();const p=c.__localTouchProbe.state();check(p.pending&&p.ready&&!p.owner&&rt.clock.raidTime-p.last>=p.interval,'未命中实际 rush 条件');}
  const linkedBefore=c.linked(),beforePush=c.pushedAt,beforeUpdated=g.S.updatedAt??null,before=project(g.S);
  check(linkedBefore===linked&&!c.user,'合成绑定输入未命中');
  writes=[];watch=true;const result=g.useItem('fixtureA','rare-candy');watch=false;
  const exact=PCG_NATIVE_EXECUTION_COMPAT.localReceipt(T,g.S,ownerScope,project);
  const binding=JSON.parse(backing.get('pokecatch-cloud-user')||'null');
  check(result?.levels===1&&exact&&g.S.updatedAt!==beforeUpdated&&g.itemCount('rare-candy')===1&&!g.saveFailed&&c.pushedAt===beforePush,'真实本地糖果回执');
  if(linked)check(binding?.played===true&&writes.includes('pokecatch-cloud-user'),'签出但有旧云绑定时原生 mark 副作用未命中');
  else check(!binding&&!writes.includes('pokecatch-cloud-user'),'无绑定也修改了云绑定');
  if(mode==='pendingUnlinked')check(c.__localTouchProbe.state().calls===0,'无账号提前退出未阻止模拟 RPC');
  const after=project(g.S);g.load();check(JSON.stringify(project(g.S))===JSON.stringify(after),'本地重载不一致');
  out[mode==='pendingUnlinked'?'signedOutUnlinkedPendingRush':linked?'signedOutLinked':'signedOutUnlinked']={before,after,localReceipt:exact,localWrites:writes.map(k=>k===key?'game-save':k),cloudOwnerAbsent:!c.user,cloudState:c.saveState,pushedAtUnchanged:c.pushedAt===beforePush,oldBindingMarked:binding?.played===true,pendingRushTransportCalls:mode==='pendingUnlinked'?c.__localTouchProbe.state().calls:null};
 }
 return {out,officialFreeze:true,network:false};
}
if(require.main===module){
 const args=process.argv.slice(2),held=args[0]==='--additional',fresh=args[0]==='--component-holdout',files=held||fresh?args.slice(1):args,checked=held?additional:fresh?componentHoldout:training;assert.equal(files.length,checked.length);
 for(const [i,f] of files.entries()){
  const data=fs.readFileSync(f),sha=crypto.createHash('sha256').update(data).digest('hex');assert.equal(sha,checked[i]);const src=new TextDecoder('utf-8',{fatal:true}).decode(data);
  const proof=sourceAudit(src),names=proof.fixtureNames;delete proof.fixtureNames;
  const lab=openHistoricalGame(f,fixture(),{originalBusiness:true,fullModules:true,clockFixture:true,officialEvolutionFreeze:true,modules:['native-execution-compat.js']});
  console.log(JSON.stringify({sha,additionalHistoricalReplay:held,...(fresh?{componentHoldout:true}:{}),static:proof,runtime:lab.runJSON('('+local.toString()+')('+JSON.stringify(names)+')'),grants:[],scope:'签出实际公开接口与原生同步保存副作用；不验证云服务或完整 Cloud 迁移等价'}));
 }
}
