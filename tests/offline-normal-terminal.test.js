const test=require('node:test'),assert=require('node:assert/strict');
const rules=require('../offline-preferences.js');
const t={kind:'zone',id:150,foe:150,normal:true},scope='17:42|all';
const save={lastTick:100000,stats:{caught:0},mons:[],adv:{zone:{id:150,foe:150},nodes:[{type:'static',zone:150,id:150,name:'Caverne Azurée'}]}};
const j={id:150,target:t,tick:99000,normalEvidence:rules.normalCaptureBaseline({target:t},{...save,lastTick:98000})};
const live={scope,lost:false,lockKnown:true,cloud:false,catchup:false,simulating:false,normalCapture:{id:150,foe:150,tick:100000}};
test('普通神兽明确达到上限仍在原场且无原生捕获，允许终止旧轮；所有未知证据都保留',()=>{
 assert.equal(rules.terminalNormal(j,save,live,scope),true);
 for(const [job,s,n] of [
  [{...j,normalEvidence:null},save,live],[j,{...save,lastTick:99000},live],[j,{...save,stats:{caught:1}},live],
  [j,{...save,mons:[{id:150,uid:'new'}]},live],[j,{...save,zoneWins:{150:{at:100000}}},live],
  [j,{...save,adv:{...save.adv,zone:{id:150,foe:150,won:true}}},live],
  [j,{...save,adv:{...save.adv,nodes:[{type:'static',id:150,zone:150,name:'other'}]}},live],
  [j,save,{...live,scope:'18:43|all'}],[j,save,{...live,cloud:true}],[j,save,{...live,normalCapture:null}],
  [j,save,{...live,normalCapture:{...live.normalCapture,tick:99999}}]
 ])assert.equal(rules.terminalNormal(job,s,n,scope),false);
});
test('核对归档必须完整写入回读且再次确认活动任务，否则旧记录不得撤下',async()=>{
 for(const mode of ['ok','writeFail','wrongReadback','oldChanged','newChanged','duplicate']){
  const old={owner:'[42,17]',target:t,tick:99000,attemptKey:'old',continueIssued:true,stoppedPending:true};
  const target={kind:'zone',id:721,foe:721,chroma:true};let data={},cleared=0,afterWrite=false;
  const opts={old,target,scope,ready:()=>!(mode==='newChanged'&&afterWrite),stillCurrent:async()=>!(mode==='oldChanged'&&afterWrite),
    get:async()=>mode==='wrongReadback'&&afterWrite?{}:structuredClone(data),
    set:async row=>{if(mode==='writeFail')throw Error('写失败');Object.assign(data,structuredClone(row));afterWrite=true;},
    clear:async()=>{cleared++},now:()=>100000};
  if(mode==='duplicate')data['pcg.offlineAutoAbandoned.v1:'+encodeURIComponent(scope)]=[{job:old,at:99999,next:target}];
  if(['writeFail','wrongReadback'].includes(mode))await assert.rejects(rules.archiveAbandoned(opts));
  else assert.equal(await rules.archiveAbandoned(opts),['ok','duplicate'].includes(mode),mode);
  assert.equal(cleared,['ok','duplicate'].includes(mode)?1:0,mode);
  if(mode!=='writeFail')assert.equal(data['pcg.offlineAutoAbandoned.v1:'+encodeURIComponent(scope)].length,1,mode);
 }
});

test('SOLO 无竞技榜并非放宽成功证据：原生准确新 UID、tries、地点与时间全部满足才认定',()=>{
  const api=require('../offline-preferences.js'),target={kind:'zone',id:150,foe:150,normal:true};
  const pre={lastTick:99000,mons:[{id:150,uid:'old'}],stats:{caught:10},adv:{zone:{id:150,foe:150},nodes:[{type:'static',zone:150,id:150,name:'Caverne Azurée'}]}};
  const job={target,tick:99000,normalEvidence:api.normalCaptureBaseline({target},pre)};
  assert.ok(job.normalEvidence);
  const mon={id:150,uid:'new',shiny:false,caughtAt:100000,where:'Caverne Azurée',tries:116};
  const good={lastTick:100010,mons:[mon],dex:{150:{n:1}},stats:{caught:11},legTries:{}};
  assert.deepEqual(api.normalCaptureReceipt(job,good),{uid:'new',caughtAt:100000});
  for(const bad of [
    {...good,mons:[{...mon,uid:'old'}]},{...good,mons:[{...mon,caughtAt:98000}]},
    {...good,mons:[{...mon,tries:0}]},{...good,mons:[{...mon,where:'other'}]},
    {...good,mons:[{...mon,ot:'friend'}]},{...good,mons:[{...mon,egg:true}]},
    {...good,mons:[{...mon,lent:true}]},{...good,mons:[{...mon,orig:{how:'trade'}}]},
    {...good,mons:[mon,mon]},{...good,stats:{caught:10}},{...good,legTries:{150:1}},
    {...good,dex:{}},{...good,lastTick:90000}
  ])assert.equal(api.normalCaptureReceipt(job,bad),null,JSON.stringify(bad));
  assert.equal(api.normalCaptureReceipt({...job,normalEvidence:null},good),null);
  assert.equal(api.normalCaptureBaseline({target},{...pre,adv:{...pre.adv,nodes:[]}}),null);
});
