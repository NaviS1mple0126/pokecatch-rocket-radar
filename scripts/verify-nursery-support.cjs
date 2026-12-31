'use strict';
// 实际游戏原包与隔离合成账号；生产命令只预览，独立对照才在另一份存档调用原生许愿。
const {fixture}=require('./verify-historical-road-runtime.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs');
const fs=require('node:fs'),assert=require('node:assert/strict');
const file=process.argv[2],now=Date.parse('2026-12-31T07:00:00Z'),s=fixture(),mon=(id,uid,level,rank=0)=>({id,uid,level,rank,reg:'kanto',xp:0,caughtAt:now-1e7});
s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,eggs:[],mons:[20,51,80,1].map((n,i)=>({mon:mon([1,4,7,25][i],'train'+i,n),candy:0})),prep:{wishes:0}};
s.mons.push(mon(385,'jirachi',100,4),mon(494,'victini',100,0),mon(10,'waiting',10));
const lab=openHistoricalGame(file,s,{modules:['sandbox/nursery-support.js'],originalBusiness:true,fullModules:true,clockFixture:true});
const result=lab.runJSON(`(()=>{const g=T.Game,original=JSON.stringify(g.S),out=[];let n=0;
 for(const [rank,lift] of [[0,false],[4,false],[4,true],[5,false],[5,true]]){
  const snap=JSON.parse(original);snap.mons.find(m=>m.uid==='jirachi').rank=rank;
  if(lift){const v=snap.mons.find(m=>m.uid==='victini');snap.mons=snap.mons.filter(m=>m!==v);snap.pension.mons.push({mon:v,sup:1,at:1});}
  const found=new Set();
  for(let k=1;k<=110;k++){
   snap.pension.prep.wishes=k-1;
   const one=JSON.parse(JSON.stringify(snap));
   runtime.restore(JSON.stringify(one));const before=JSON.stringify(g.S),p=nurserySupportPreview(T,{uid:'jirachi',training:['waiting']});if(before!==JSON.stringify(g.S))throw Error('预览修改当前存档');
   const v=p.variants.find(x=>x.label==='free');if(!v?.prize)throw Error('候选错误 '+JSON.stringify(p));
   const key=v.prize.key;if(found.has(key))continue;
   const actualCopy=JSON.parse(JSON.stringify(snap));
   const a=g.sandbox(actualCopy,()=>{const placed=g.toPension('jirachi',Infinity,true);if(placed.error)throw Error('原生入驻失败 '+placed.error);
    const prize=g.makeWish(),levels=g.S.pension.mons.filter(x=>!x.sup).map(x=>x.mon.level);
    return {prize,levels,cool:g.penWish()};});
   if(a.prize?.key!==key||a.prize.n!==v.prize.n||v.k!==k||a.cool!==86400000||v.cooldown!==0)throw Error('实际祈愿不一致 '+JSON.stringify({v,a}));
   if(key==='levels'){if(JSON.stringify(v.members.map(x=>x.after))!==JSON.stringify(a.levels)||!v.recommend.some(x=>x.uid==='waiting')||v.members.some(x=>x.id===385||x.id===494))throw Error('训练位预测不符');
    out.push({rank,lift,effective:v.rank,k,added:v.prize.n,levels:a.levels});}
   found.add(key);n++;
  }
  if(!found.has('levels'))throw Error('未覆盖升级奖励');
 }
 // 各序号用同一初始快照独立执行原生许愿，避免将前一奖励的状态变化当成预测误差。
 let calendarChecks=0,calendarExamples=[];
 for(const [rank,lift,start] of [[0,false,0],[1,false,10],[2,false,20],[3,false,25],[4,false,27],[4,true,27],[5,true,17]]){
  const snap=JSON.parse(original);snap.pension.prep.wishes=start;snap.mons.find(m=>m.uid==='jirachi').rank=rank;
  if(lift){const v=snap.mons.find(m=>m.uid==='victini');snap.mons=snap.mons.filter(m=>m!==v);snap.pension.mons.push({mon:v,sup:1,at:1});}
  runtime.restore(JSON.stringify(snap));const before=JSON.stringify(g.S),projection=nurserySupportPreview(T,{uid:'jirachi'}).variants.find(v=>v.label==='free');
  if(JSON.stringify(g.S)!==before||projection.calendar.length!==20||projection.calendar[0].k!==start+1||projection.calendar[19].k!==start+20||JSON.stringify(projection.calendar[0].prize)!==JSON.stringify(projection.prize))throw Error('日历序号/原生状态不符');
  const rows=projection.calendar;
  for(const row of rows){
   const copy=JSON.parse(JSON.stringify(snap));copy.pension.prep.wishes=row.k-1;
   const actual=g.sandbox(copy,()=>{const placed=g.toPension('jirachi',Infinity,true);if(placed.error)throw Error('原生入驻失败 '+placed.error);const prize=g.makeWish(),levels=g.penGuests().map(r=>r.mon.level);return {prize,levels};});
   if(actual.prize.key!==row.prize.key||actual.prize.n!==row.prize.n||actual.prize.t!==row.prize.t)throw Error('日历奖励不一致 '+JSON.stringify({row,actual}));
   if(row.prize.key==='levels'){
    const delta=actual.levels.reduce((a,lv,i)=>a+lv-snap.pension.mons.filter(r=>!r.sup)[i].mon.level,0);
    if(row.delta!==delta||row.all100!==(delta>0&&actual.levels.every(lv=>lv===100)))throw Error('日历升级收益不一致');
   }calendarChecks++;
  }
  calendarExamples.push({rank,lift,start,nearestUpgrade:rows.find(r=>r.prize.key==='levels')||null,nearestFull:rows.find(r=>r.all100)||null});
 }
 // 1、100 两个上限实际原生对照，以及不接受越界、浮点或字符串。
 const long=JSON.parse(original);long.pension.prep.wishes=9;runtime.restore(JSON.stringify(long));
 const longest=nurserySupportPreview(T,{uid:'jirachi',horizon:100}).variants[0];
 const shortest=nurserySupportPreview(T,{uid:'jirachi',horizon:1}).variants[0];
 if(longest.calendar.length!==100||shortest.calendar.length!==1||JSON.stringify(shortest.calendar[0])!==JSON.stringify(longest.calendar[0]))throw Error('预测上下限不一致');
 for(const row of longest.calendar){
  const copy=JSON.parse(JSON.stringify(long));copy.pension.prep.wishes=row.k-1;
  const actual=g.sandbox(copy,()=>{g.toPension('jirachi',Infinity,true);const prize=g.makeWish();return {prize,levels:g.penGuests().map(r=>r.mon.level)};});
  if(actual.prize.key!==row.prize.key||actual.prize.n!==row.prize.n||actual.prize.t!==row.prize.t)throw Error('100次奖励不一致');
  if(row.prize.key==='levels'&&(row.delta!==actual.levels.reduce((n,lv,i)=>n+lv-long.pension.mons[i].mon.level,0)||row.all100!==actual.levels.every(lv=>lv===100)))throw Error('100次收益不一致');
 }
 for(const invalid of [0,101,1.2,'20',null]){try{nurserySupportPreview(T,{uid:'jirachi',horizon:invalid});throw Error('接受非法次数');}catch(e){if(e.message==='接受非法次数')throw e;}}
 const overflow=JSON.parse(original);overflow.pension.prep.wishes=Number.MAX_SAFE_INTEGER-19;runtime.restore(JSON.stringify(overflow));try{nurserySupportPreview(T,{uid:'jirachi'});throw Error('接受了溢出序列');}catch(e){if(e.message==='接受了溢出序列')throw e;}
 const edge=[];for(const kind of ['empty','full','lent']){
 const snap=JSON.parse(original);snap.pension.prep.wishes=27;
 if(kind==='empty')snap.pension.mons=[];if(kind==='full')for(const r of snap.pension.mons)r.mon.level=100;if(kind==='lent')snap.pension.mons[0].mon.lent=1;
 runtime.restore(JSON.stringify(snap));const x=nurserySupportPreview(T,{uid:'jirachi'}).variants[0];
 const actual=g.sandbox(JSON.parse(JSON.stringify(snap)),()=>{g.toPension('jirachi',Infinity,true);const prize=g.makeWish();return {key:prize.key,levels:g.penGuests().map(r=>r.mon.level)};});
 if(x.prize.key!=='levels'||actual.key!=='levels'||JSON.stringify(x.members.map(m=>m.after))!==JSON.stringify(actual.levels))throw Error('空位/满级/外借边界不符 '+kind);
 if((kind==='empty'||kind==='full')&&x.calendar.some(r=>r.all100||r.delta>0))throw Error('当前无收益不得标全100');edge.push({kind,levels:actual.levels});}
 // 两个辅助均留置：预览不绕过实际锁，真实换位须等锁结束。仅剩另一位的兼容性独立核验。
 let lockedSwapChecks=0,lockedExamples=[];
 for(const ids of [[531,132],[531,494],[531,151]]){
  const snap=JSON.parse(original);snap.pension.prep.wishes=27;
  snap.mons=snap.mons.filter(m=>!ids.includes(m.id));
  for(let i=0;i<ids.length;i++)snap.pension.mons.push({mon:{id:ids[i],uid:'locked'+i,level:100,rank:4,reg:'kanto',xp:0},sup:1,at:${now}-(i?30:315)*60000,candy:0});
  runtime.restore(JSON.stringify(snap));const before=JSON.stringify(g.S),p=nurserySupportPreview(T,{uid:'jirachi',horizon:100});
  if(JSON.stringify(g.S)!==before||p.variants.length!==2)throw Error('留置状态污染原生存档');
  for(let i=0;i<2;i++){
   const v=p.variants.find(r=>r.label==='locked'+i),left=g.supportLeft('locked'+i),shouldBlock=ids.includes(151)&&ids[i]!==151;
   if(shouldBlock){if(!v.blocked||v.prize)throw Error('真正冲突错误放行');continue;}
   if(v.replaceWait!==left||left!==(i?330:45)*60000||v.calendar.length!==100)throw Error('留置预测未正常输出 '+JSON.stringify({ids:i,left,v}));
   const actualCopy=JSON.parse(JSON.stringify(snap));
   const blocked=g.sandbox(actualCopy,()=>g.swapPension('jirachi','locked'+i));
   if(!blocked?.error)throw Error('原生留置必须真实阻止实际换位');
   const after=JSON.parse(JSON.stringify(snap));after.pension.mons.find(r=>r.mon.uid==='locked'+i).at=1;
   const actual=g.sandbox(after,()=>{const done=g.swapPension('jirachi','locked'+i);if(done.error)throw Error('留置结束仍不允许实际换位 '+done.error);const rank=g.supportRank(g.penSupports().find(r=>r.mon.uid==='jirachi').mon),prize=g.makeWish();return {rank,prize};});
   if(actual.rank!==v.rank||actual.prize.key!==v.prize.key||actual.prize.n!==v.prize.n)throw Error('锁定换位预测实际不一致');
   lockedSwapChecks++;lockedExamples.push({ids,replaced:ids[i],wait:left,rank:v.rank,prize:v.prize});
  }
 }
 // 闪蛋奖励用另一固定子序列；每次实际许愿在独立初始快照运行，不累计前序蛋或图鉴。
 let eggChecks=0,eggCases=[];
 function verifyEgg(snapshot,label,expected){
  runtime.restore(JSON.stringify(snapshot));const before=JSON.stringify(g.S);
  const preview=nurserySupportPreview(T,{uid:'jirachi',horizon:100}).variants.find(v=>v.label==='free');
  if(JSON.stringify(g.S)!==before)throw Error('闪蛋预览修改外层存档');
  const eggs=preview.calendar.filter(r=>r.prize.key==='egg');
  if(!eggs.length)throw Error('100次未含闪蛋奖励 '+label);
  const outcomes=[];
  for(const row of eggs){
   const copy=JSON.parse(before);copy.pension.prep.wishes=row.k-1;
   const actual=g.sandbox(copy,()=>{
    const p=g.toPension('jirachi',Infinity,true);if(p.error)throw Error(p.error);
    const old=JSON.parse(JSON.stringify(g.S.dex)),slots=g.S.pension.eggs.length;
    const reward=g.makeWish(),egg=reward?.egg,mon=egg?.mon,id=egg?.id??mon?.id;
    return {id,shiny:!!mon?.shiny,home:mon?.reg,duplicate:!!egg?.duplicate,registered:!!old?.[id]?.shiny,registeredAfter:!!g.S.dex?.[id]?.shiny,slotsAfter:g.S.pension.eggs.length,slots,received:g.S.mons.some(m=>m.uid===mon?.uid),receiptNew:egg?.isNew??null};
   });
   const p=row.prize,actualNew=!actual.registered&&actual.registeredAfter;
   if(p.eggId!==actual.id||p.eggShiny!==actual.shiny||p.eggHome!==actual.home||p.eggDuplicate!==actual.duplicate||p.eggRegistered!==actual.registered||p.eggNew!==actualNew||actual.received===actual.duplicate||actual.slots!==actual.slotsAfter)throw Error('闪蛋物种/入库/图鉴预测不符 '+JSON.stringify({label,row,actual}));
   if(expected&&!expected(actual))throw Error('原生夹具类型未达预期 '+JSON.stringify({label,actual}));
   eggChecks++;outcomes.push({k:row.k,id:p.eggId,new:p.eggNew,registered:p.eggRegistered,duplicate:p.eggDuplicate,home:p.eggHome,receiptNew:actual.receiptNew});
  }
  eggCases.push({label,outcomes});
 }
 const eggBase=JSON.parse(original);eggBase.adv.unlocked=3;eggBase.adv.badges=[];eggBase.mons.find(m=>m.uid==='jirachi').rank=5;
 eggBase.pension.prep.wishes=0;
 // 满四蛋槽、满队伍不妨碍当前原生祈愿蛋直接入库。
 for(let i=0;i<5;i++){const m={id:10+i,uid:'fullteam'+i,level:20,rank:0,reg:'kanto',xp:0};eggBase.mons.push(m);eggBase.team.push(m.uid);}
 eggBase.pension.eggs=Array.from({length:4},(_,i)=>({id:1,uid:'occupied'+i,k:i,laidAt:${now},hatchAt:${now}+86400000,reg:'kanto',shiny:false}));
 verifyEgg(eggBase,'新异色图鉴、满队伍满孵化槽',a=>a.registeredAfter&&!a.duplicate&&!a.registered);
 const ordinary=JSON.parse(JSON.stringify(eggBase));ordinary.dex={};for(let id=1;id<=151;id++)ordinary.dex[id]={caught:1,n:1,regs:{kanto:1}};
 verifyEgg(ordinary,'已有普通图鉴、异色新登记',a=>a.registeredAfter&&!a.duplicate&&!a.registered&&a.receiptNew===false);
 const registered=JSON.parse(JSON.stringify(ordinary));for(const d of Object.values(registered.dex))d.shiny=1;
 verifyEgg(registered,'已登记异色、无同种实物可入库',a=>a.registered&&a.registeredAfter&&!a.duplicate);
 const full=JSON.parse(JSON.stringify(registered));
 for(let id=1;id<=151;id++)for(let i=0;i<6;i++)full.mons.push({id,uid:'fullshiny'+id+'-'+i,level:5,rank:0,reg:'kanto',xp:0,shiny:true});
 verifyEgg(full,'家族已满、原生重复转经验',a=>a.duplicate&&a.registered);
 // 区域和交易寄存变化：不预设蛋列表，只用实际原生回执对照。
 const escrow=JSON.parse(JSON.stringify(eggBase));escrow.tradeOut={mon:{id:1,uid:'escrow',reg:'kanto',level:5,shiny:true,xp:0,rank:0}};escrow.adv.unlocked=100;escrow.adv.badges=['Maître'];
 verifyEgg(escrow,'地区开放和交易暂存改变奖池',null);
 const mixed=JSON.parse(original);mixed.mons.push({...mixed.mons.find(m=>m.uid==='jirachi'),uid:'shiny-b',shiny:true,rank:3},{...mixed.mons.find(m=>m.uid==='jirachi'),uid:'shiny-d',shiny:true,rank:4},{...mixed.mons.find(m=>m.uid==='jirachi'),uid:'shiny-c',shiny:true,rank:4});
 runtime.restore(JSON.stringify(mixed));const preferred=nurserySupportPreview(T);if(preferred.uid!=='shiny-c'||nurserySupportPreview(T,{uid:'jirachi'}).uid!=='jirachi')throw Error('默认异色/高阶选择或手动选择不符');
 const queued=JSON.parse(original);queued.team.push('jirachi');runtime.restore(JSON.stringify(queued));const teamForecast=nurserySupportPreview(T,{uid:'jirachi'}).variants.find(r=>r.label==='free');if(!teamForecast.prize||!teamForecast.prerequisite?.includes('队伍')||!g.S.team.includes('jirachi'))throw Error('队伍中的基拉祈应可只读预览，不得离队');
 const copy=JSON.parse(original),j=copy.mons.find(m=>m.uid==='jirachi');copy.mons=copy.mons.filter(m=>m!==j);copy.pension.mons.push({mon:j,sup:1,at:${now},hold:86400000});copy.pension.prep.wishAt=${now};
 runtime.restore(JSON.stringify(copy));const before=JSON.stringify(g.S),locked=nurserySupportPreview(T,{uid:'jirachi'});if(locked.variants[0].cooldown!==86400000||locked.current[0].hold!==86400000)throw Error('实际冷却/留置错误');
 if(JSON.stringify(g.S)!==before)throw Error('预览改变外层存档');
 return {nativeComparisons:n,calendarChecks,custom100Checks:100,lockedSwapChecks,lockedExamples,eggChecks,eggCases,preferred:preferred.uid,calendarExamples,edge,teamForecast:teamForecast.prerequisite,levels:out,cooldown:locked.variants[0].cooldown,outerUnchanged:true};})()`);
console.log(JSON.stringify({sha:lab.sha,...result}));
s.mons.find(m=>m.uid==='jirachi').rank=5;const prod=openHistoricalGame(file,s,{modules:['sandbox/nursery-support.js']});
prod.runJSON('(()=>{'+fs.readFileSync('sandbox/raidlab-engine.js','utf8')+';globalThis.command=dispatch;return true})()');
prod.startAsync(`(async()=>{await command({name:'init',source:raw,save});const result=await command({name:'nurserySupport',args:{uid:'jirachi',now:${now},training:['waiting'],horizon:100},save});return {egg:result.variants[0]?.calendar?.find(r=>r.prize.key==='egg')?.prize,source:'sandbox/raidlab-engine.js',kind:result.variants[0]?.prize?.key,calendar:result.variants[0]?.calendar?.length,options:result.candidates.length}})()`);
const dispatched=prod.finishAsync();assert.ok(dispatched.kind);assert.equal(dispatched.calendar,100);assert.ok(Number.isInteger(dispatched.egg?.eggId));console.log(JSON.stringify(dispatched));
