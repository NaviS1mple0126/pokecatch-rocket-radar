const test=require('node:test'),assert=require('node:assert/strict'),T=require('../nursery-targets.js'),F=require('../nursery-feed.js');
const goal=(id,parents,quantity=1)=>({id,quantity,parents,allowNormal:false});
const base={trainingParents:true,targets:[goal(147,['d']),goal(4,['c'])]};
const mon=(uid,shiny=false)=>({uid,shiny});
const op=(uid,eggId,shiny,withBerry,seated=false,remaining=3)=>({uid,eggId,shiny,withBerry,seated,deterministic:true,classification:shiny?'natural':withBerry?'berry-only':'ordinary',capacity:{known:true,remaining,familyKey:'family'+eggId}});
const p=(id,remaining=1,extra={})=>({id,obtained:0,reserved:0,remaining,maxQuantity:3,unknown:false,mismatch:false,...extra});
const fixture=(ops,progress=[p(147),p(4)])=>({breeding:{known:true,eggIndex:150,boostQueued:0,berryStock:4,opportunities:ops,progress},feed:{belue:{stock:4,waiting:0}}});
const pools={ditto:mon('ditto',true),trainingPool:[mon('t')],regularPool:[],targetPool:[mon('d'),mon('c',true)]};
test('配置只授予明确目标亲代，旧授权结构不变，重复个体拒绝',()=>{
 assert.deepEqual(T.normalize(base),base);assert.equal(T.validConfig(base,[{uid:'d'},{uid:'c'}]),true);assert.equal(T.validConfig(base,[{uid:'d'}]),false);
 assert.equal(T.normalize({...base,targets:[goal(1,['d']),goal(2,['d'])]}),undefined);
 assert.equal(F.normalize({enabled:false,fruits:{},fullOnly:false}).breeding,undefined);
 assert.deepEqual(F.normalize({enabled:false,fruits:{},fullOnly:false,breeding:base,shinyReserve:1,shinyPolicy:'smart'}).breeding,base);
});
test('普通亲代自然闪先于异色亲代，自然闪不额外用果，完成目标不得重排',()=>{
 const cfg={feed:{breeding:base,shinyReserve:1,shinyPolicy:'smart'}},ops=[op('d',147,true,true),op('c',4,true,true),op('t',393,false,false)];
 let r=T.choose(cfg,fixture(ops),pools);assert.equal(r.uid,'d');assert.equal(r.targetId,147);assert.equal(r.useBerry,false);
 r=T.choose(cfg,fixture(ops,[p(147,0),p(4)]),pools);assert.equal(r.uid,'c');
});
test('只有加果才闪的目标消耗单颗，有预留或达到保留量不安排；普通蛋交训练',()=>{
 const cfg={feed:{breeding:base,shinyReserve:1,shinyPolicy:'smart'}},ops=[op('d',147,false,false),op('c',4,false,true),op('t',393,false,false)];
 let s=fixture(ops),a=T.choose(cfg,s,pools);assert.equal(a.uid,'c');assert.equal(a.useBerry,true);
 s.breeding.berryStock=1;a=T.choose(cfg,s,pools);assert.equal(a.uid,'t');assert.equal(a.useBerry,false);
 a=T.choose(cfg,fixture(ops,[p(147,0),p(4,0)]),pools);assert.equal(a.uid,'t');
});
test('未知、失配与没有有效结果都暂停定向，不把普通结果猜成已知',()=>{
 const cfg={feed:{breeding:base}},s=fixture([]);s.breeding.known=false;assert.equal(T.choose(cfg,s,pools).kind,'unknown');
 const known=fixture([op('d',147,false,false),op('t',393,false,false)],[p(147,1,{mismatch:true}),p(4)]);
 assert.equal(T.choose(cfg,known,pools).kind,'unknown');
});
const e=(uid,id,shinyState='predicted-shiny',familyKey='family'+id)=>({uid,id,shinyState,familyKey,eggIndex:4,exactForm:true,ready:false});
test('目标实蛋预留且只记一次，消失但没有原生所属证明不计；核实获得才计数',()=>{
 const config={trainingParents:true,targets:[goal(147,['d'],2)]},a=T.state('account'),b={eggs:[e('e1',147)],opportunities:[op('d',147,true,true)],ownedMatchesKnown:true,watchedUids:[],ownedMatches:[]};
 let r=T.reconcile(a,config,b);assert.equal(r.goals[0].watch.length,1);r=T.reconcile(r,config,b);assert.equal(r.goals[0].watch.length,1);
 let q=T.progress(r,config,b)[0];assert.equal(q.reserved,1);assert.equal(q.obtained,0);assert.equal(q.remaining,1);
 const unverified={...b,eggs:[]};r=T.reconcile(r,config,unverified);assert.equal(r.goals[0].watch.length,1);
 const confirmed={...unverified,watchedUids:['e1'],ownedMatches:[{uid:'e1',id:147,shiny:true}]};r=T.reconcile(r,config,confirmed);assert.deepEqual(r.goals[0].acquired,['e1']);r=T.reconcile(r,config,confirmed);assert.equal(r.goals[0].acquired.length,1);
 assert.equal(T.progress(r,config,confirmed)[0].obtained,1);
});
test('预测实际失配暂停、重复转经验不计；同家族其他已确认蛋扣减上限',()=>{
 const config={trainingParents:true,targets:[goal(147,['d'],3)]},b={eggs:[e('a',147),e('b',148,'shiny','family147')],opportunities:[op('d',147,true,true,false,3)],ownedMatchesKnown:true,watchedUids:[],ownedMatches:[]};let r=T.reconcile(T.state('account'),config,b);
 const q=T.progress(r,config,b)[0];assert.equal(q.maxQuantity,2);assert.equal(q.remaining,1);
 r=T.reconcile(r,config,{...b,eggs:[e('a',147,'ordinary'),b.eggs[1]]});assert.equal(r.goals[0].mismatch,true);assert.equal(r.goals[0].acquired.length,0);
 let repeat=T.reconcile(T.state('account'),config,b);repeat=T.reconcile(repeat,config,{...b,eggs:[b.eggs[1]],watchedUids:['a']});assert.equal(repeat.goals[0].watch.length,0);assert.equal(repeat.goals[0].acquired.length,0);
});
test('实际在位亲代下一蛋预计闪，后续原生蛋普通即记失配；任务重建不继承旧计数',()=>{
 const config={trainingParents:true,targets:[{...goal(147,['d']),task:'first'}]};
 const b={known:true,eggIndex:4,actualParentKnown:true,actualParentUid:'d',eggs:[],opportunities:[op('d',147,true,true)],ownedMatchesKnown:true,watchedUids:[]};
 let r=T.reconcile(T.state('account'),config,b);assert.deepEqual(r.goals[0].expected,{eggIndex:4,parentUid:'d'});
 r=T.reconcile(r,config,{...b,eggIndex:5,eggs:[e('different',147,'ordinary')]});assert.equal(r.goals[0].mismatch,true);
 r=T.reconcile(r,{...config,targets:[{...config.targets[0],task:'second'}]},b);assert.equal(r.goals[0].mismatch,false);
});
test('实际同账号持久进度需要回读，跨账号不复用',async()=>{
 const db={},storage={get:async k=>({[k]:db[k]}),set:async v=>{Object.assign(db,v);}};
 const ledger=T.createLedger(storage,s=>s),config={trainingParents:false,targets:[{...goal(147,['d']),task:'one'}]},b={eggs:[e('e1',147)],opportunities:[op('d',147,true,true)],ownedMatchesKnown:true,watchedUids:[]};
 const tick=()=>new Promise(r=>setImmediate(r));
 assert.equal(ledger.observe('A',config,b)[0].unknown,true);await tick();
 ledger.observe('A',config,b);await tick();assert.equal(ledger.observe('A',config,b)[0].reserved,1);assert.deepEqual(ledger.watch('A'),['e1']);
 assert.equal(ledger.observe('B',config,{...b,eggs:[]})[0].unknown,true);assert.deepEqual(ledger.watch('B'),[]);await tick();ledger.observe('B',config,{...b,eggs:[]});await tick();
 assert.equal(ledger.observe('B',config,{...b,eggs:[]})[0].reserved,0);
});

test('同种未watch的已存在蛋仍可纳入累计目标，但生产需求只使用真实未占位家族空位',()=>{
 const t={...goal(175,['p'],1),task:'togepi'},config={trainingParents:false,targets:[t]},b={eggs:[e('one',175),{...e('two',175,'shiny'),eggIndex:5}],opportunities:[op('p',175,true,true,false,2)],ownedMatchesKnown:true,watchedUids:[],ownedMatches:[]};
 let r=T.reconcile(T.state('A'),config,b),p=T.progress(r,config,b)[0];assert.equal(p.reserved,1);assert.equal(p.maxQuantity,2);assert.equal(p.actualAvailable,0);assert.equal(p.remaining,0);
 const expanded={...config,targets:[{...t,quantity:2}]};r=T.reconcile(r,expanded,b);p=T.progress(r,expanded,b)[0];
 assert.deepEqual(r.goals[0].watch.map(w=>w.uid),['one','two']);assert.equal(p.reserved,2);assert.equal(p.maxQuantity,2);assert.equal(p.remaining,0);assert.equal(p.actualAvailable,0);
 const other={...b,eggs:[b.eggs[0],e('wrong-form',176,'shiny','family175')]};
 assert.equal(T.capacityForGoal(t,other).maxQuantity,1);assert.equal(T.capacityForGoal(t,other).actualAvailable,0);
 const watchedByOther={...b,watchedUids:['one']};assert.equal(T.capacityForGoal(t,watchedByOther).maxQuantity,1);
 assert.equal(T.capacityForGoal(t,{...b,eggs:[{...b.eggs[0],familyKey:null}]}),null);
 assert.equal(T.capacityForGoal(t,{...b,eggs:[{...b.eggs[0],shinyState:'unknown'}]}),null);
});

test('亲代余量预览只读取选中的 UID，按选择、账号、家族快照失效并限制轮询',()=>{
 const m={uid:'p',eggSpecies:175,eggFamily:'family175',familyRemaining:3},watch=['claimed'],reads=[];
 let now=1000,scope='A',sourceReady=true,projection={eggs:[],opportunities:[op('p',175,false,false)]};
 const read=T.createPickerProof((uids,watched)=>{reads.push([uids,watched]);return {scope,snapshotComplete:true,sourceReady,observedAt:now,breeding:projection};});
 assert.equal(read('A',[m],watch,now,false),null);assert.equal(reads.length,0);
 assert.equal(T.pickerLimits([m],read('A',[m],watch,now,true)).get(175).max,3);
 now+=500;read('A',[m],watch,now,true);assert.equal(reads.length,1);assert.deepEqual(reads[0],[['p'],watch]);
 assert.equal(read('B',[m],watch,now,true),null);assert.equal(reads.length,2);
 scope='B';sourceReady=false;now+=2000;assert.equal(read('B',[m],watch,now,true),null);
 sourceReady=true;now+=2000;projection={eggs:[],opportunities:[{...op('p',175,false,false),capacity:{known:true,remaining:3,familyKey:'wrong'}}]};
 assert.equal(T.pickerLimits([m],read('B',[m],watch,now,true)).get(175),null);
});

test('向已有目标追加亲代时同蛋种同余量也不能跨家族借用已有进度',()=>{
 const t=goal(175,['old'],2),b={eggs:[],progress:[p(175,1,{familyFree:3,maxQuantity:3})],opportunities:[op('old',175,true,true),op('new',175,true,true)]};
 const m={uid:'new',eggSpecies:175,familyRemaining:3,eggFamily:'family175'};
 assert.equal(T.quotaFor(m,b,t),3);
 b.opportunities[1].capacity.familyKey='other-region';m.eggFamily='other-region';
 assert.equal(T.quotaFor(m,b,t),null);
 assert.equal(T.pickerLimits([{uid:'old',eggSpecies:175,familyRemaining:3,eggFamily:'family175'},m],b).get(175),null);
 b.opportunities.pop();assert.equal(T.quotaFor(m,b,t),null);
});

test('自动轮换仅推进已核实的定向普通过渡蛋：未授权兼任时仍可达未来闪蛋；满家族、未知、仅训练／仅繁育不隐式扩权',()=>{
 const cfg={mode:'auto',feed:{breeding:{trainingParents:false,targets:[goal(4,['c'])]},shinyReserve:1,shinyPolicy:'smart'}};
 const pool={...pools,trainingPool:[],targetPool:[mon('c',true)]};
 const s=fixture([op('c',4,false,false)], [p(4,1,{actualAvailable:1})]);
 Object.assign(s.breeding,{source:'native-local',eggs:[],bridges:[{uid:'c',eggId:4,eggIndex:150,natural:6,berry:null}]});
 const a=T.choose(cfg,s,pool);assert.equal(a.uid,'c');assert.equal(a.targetId,4);assert.equal(a.distance,6);assert.equal(a.opportunity,'bridge');assert.equal(a.useBerry,false);
 for(const mode of ['train','breed'])assert.equal(T.choose({...cfg,mode},s,pool).kind,'unknown');
 assert.equal(T.choose(cfg,{...s,breeding:{...s.breeding,boostQueued:1}},pool).kind,'unknown');
 assert.equal(T.choose(cfg,{...s,breeding:{...s.breeding,progress:[p(4,0,{actualAvailable:0})]}},pool).kind,'unknown');
 const fruit={...s,breeding:{...s.breeding,bridges:[{uid:'c',eggId:4,eggIndex:150,natural:null,berry:6}],berryStock:1}};
 assert.equal(T.choose(cfg,fruit,pool).kind,'unknown');fruit.breeding.berryStock=2;assert.equal(T.choose(cfg,fruit,pool).opportunity,'bridge');
 for(const patch of [{eggIndex:151},{eggId:5},{uid:'other'},{natural:12}]){
   const changed={...s,breeding:{...s.breeding,bridges:[{...s.breeding.bridges[0],...patch}]}};
   assert.equal(T.choose(cfg,changed,pool).kind,'unknown');
 }
});


test('定向繁育取得的头盖龙实际换出后自动补回进度；进化或在途占位的 UID 不误扣',()=>{
 const goalRow={...goal(408,['parent'],2),task:'cranidos'},config={trainingParents:false,targets:[goalRow]};
 const snapshot=(ids,remaining)=>({eggs:[],opportunities:[{...op('parent',408,false,false),capacity:{known:true,familyKey:'family408',owned:ids.length,ownedUids:ids,remaining}}],ownedMatchesKnown:true,ownedMatches:[],watchedUids:[]});
 const r=T.state('account');r.goals=[{id:408,task:'cranidos',acquired:['egg1'],watch:[],mismatch:false,expected:null}];
 let p=T.progress(r,config,snapshot(['parent','egg1'],1))[0];assert.equal(p.obtained,1);assert.equal(p.remaining,1);
 p=T.progress(r,config,snapshot(['parent'],2))[0];assert.equal(p.obtained,0);assert.equal(p.remaining,2);assert.equal(p.unknown,false);
 p=T.progress(r,config,snapshot(['parent','egg1'],1))[0];assert.equal(p.obtained,1);assert.equal(p.remaining,1);
 assert.deepEqual(r.goals[0].acquired,['egg1'],'历史凭证不删除，当前持有实时计算');
 const replacement={...snapshot(['parent'],2),eggs:[e('new',408,'shiny','family408')]};
 const next=T.reconcile(r,config,replacement);assert.equal(next.goals[0].watch.length,1);assert.equal(T.progress(next,config,replacement)[0].remaining,1);
});


test('缺失波克比亲代不阻塞其他已核实目标；未知目标不参与普通兼任或用果，重新出现后按原目标恢复',()=>{
 const cfg={mode:'auto',feed:{breeding:base,shinyReserve:1,shinyPolicy:'smart'}};
 const missing=p(147,0,{unknown:true}),known=p(4);
 const pool={...pools,trainingPool:[mon('d'),mon('t')],regularPool:[mon('d')]};
 let s=fixture([op('d',147,true,true),op('c',4,true,true),op('t',393,false,false)],[missing,known]);
 assert.equal(T.choose(cfg,s,pool).uid,'c');
 s=fixture([op('d',147,true,true),op('c',4,false,true)],[missing,known]);
 assert.equal(T.choose(cfg,s,pool).uid,'c');assert.equal(T.choose(cfg,s,pool).useBerry,true);
 s=fixture([op('d',147,true,true),op('c',4,false,false),op('t',393,false,false)],[missing,known]);
 assert.equal(T.choose(cfg,s,pool).uid,'t');assert.equal(T.choose(cfg,s,pool).useBerry,false);
 s=fixture([op('d',147,true,true),op('c',4,false,false)],[missing,p(4,1,{actualAvailable:1})]);
 Object.assign(s.breeding,{source:'native-local',eggs:[],bridges:[{uid:'c',eggId:4,eggIndex:150,natural:3,berry:null}]});
 assert.equal(T.choose(cfg,s,pool).opportunity,'bridge');assert.equal(T.choose(cfg,s,pool).uid,'c');
 s.breeding.progress=[missing,p(4,0,{unknown:true})];assert.equal(T.choose(cfg,s,pool).kind,'unknown');
 s.breeding.progress=[p(147),known];assert.equal(T.choose(cfg,s,pool).uid,'d');
 s.breeding.executionVerified=false;assert.equal(T.choose(cfg,s,pool).kind,'unknown');
});

test('双胞胎共用物理蛋位但各自预留家族名额，第一次孵化后不得重复计数或丢弃第二颗',()=>{
 const target=goal(147,['d'],3),config={trainingParents:true,targets:[target]},primary=e('first',147),twin={...e('second',147),eggIndex:5};
 const b={eggs:[{...primary,twin}],opportunities:[op('d',147,true,true,false,3)],ownedMatchesKnown:true,watchedUids:[],ownedMatches:[]};
 let r=T.reconcile(T.state('account'),config,b);assert.deepEqual(r.goals[0].watch.map(x=>x.uid),['first','second']);
 assert.equal(T.capacityForGoal(target,b,r).familyPending,2);assert.equal(T.progress(r,config,b)[0].reserved,2);assert.equal(T.progress(r,config,b)[0].unknown,false);assert.equal(T.validProgress(T.progress(r,config,b),config),true);
 const after={...b,eggs:[twin],watchedUids:['first','second'],ownedMatches:[{uid:'first',id:147,shiny:true}]};
 r=T.reconcile(r,config,after);assert.deepEqual(r.goals[0].acquired,['first']);assert.deepEqual(r.goals[0].watch.map(x=>x.uid),['second']);
 assert.equal(T.capacityForGoal(target,{...b,eggs:[{...primary,twin:null}]},r),null);
});
