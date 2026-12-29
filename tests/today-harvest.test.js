const test=require('node:test'), A=require('node:assert/strict'), crypto=require('node:crypto').webcrypto;
const native=require('../today-harvest-native'),L=require('../today-harvest-ledger'),B=require('../today-harvest-background');
const t=Date.parse('2026-12-26T12:00:00Z'),D=86400000,H=n=>n.toString(16).padStart(64,'0');
const row=(k,id,at=t+9000,source='unknown')=>({key:H(k),speciesId:id,caughtAt:at,source});
const frame=(at,dex=[],recent=[],extra={})=>({account:H(1000),scope:H(2000),tab:1,observedAt:at,gameTime:at,recent,dexIds:dex,...extra});
function h(){let state=L.empty();return{observe:(...args)=>{const r=L.apply(state,frame(...args));state=r.state;return r.harvest;},state:()=>state};}
test('真实持有投影：首次库存不误记，待孵蛋、交易挂单、借用与预览不属于获得',()=>{
  const mon={uid:'abc:123',shiny:true,id:25,caughtAt:t-2,wk:1,private:'never project'}, egg={uid:'egg1',id:24,shiny:true,caughtAt:t-1,egg:true}, lent={...mon,uid:'f:loan'},out={...mon,uid:'out'};
  const s={mons:[mon,lent,out,{...mon,uid:'loan',lent:true},{...mon,uid:'old',caughtAt:t-120000}],pension:{mons:[{mon:egg}],eggs:[{...mon,uid:'predicted'}]},
    worldOuts:[{mon:out}],dex:{25:{shiny:1},24:{shiny:1},11:{caught:5}},team:[mon.uid],tradeIn:{mon:{...mon,uid:'incoming'}}};
  const ns={Game:{S:s,time:()=>t},TabLock:{lost:false},Clock:{sure:true}};
  const v=native.read(ns,s,'s:u|all',t);
  A.deepEqual(v.recent.map(x=>[x.uid,x.source]),[[mon.uid,'road'],[egg.uid,'nursery']]);A.deepEqual(v.dexIds.sort(),[24,25]);
  A.ok(!JSON.stringify(v).includes('never project'));ns.TabLock.lost=true;A.equal(native.read(ns,s,'s:u|all',t),null);
  ns.TabLock.lost=false;ns.Game.saveFailed=true;A.equal(native.read(ns,s,'s:u|all',t),null);
});
test('来源只按确证原生字段：不以 OT 的旧来源/物种或事件名猜来源',()=>{
  A.equal(native.source({egg:true,ot:'npc',orig:{how:'egg'}}),'unknown');A.equal(native.source({where:'Raid · Pikachu'}),'raid');
  A.equal(native.source({ot:'npc',orig:{},rid:7}),'trade');A.equal(native.source({how:'npc'}),'trade');A.equal(native.source({wk:0}),'road');A.equal(native.source({id:493,where:'Cave',how:'wild'}),'unknown');
});
test('UID 去重、领取后不回扣，换位 / 进化 / 点亮图鉴不新增领取',()=>{
  const a=h();A.equal(a.observe(t,[20],[row(1,20,t-1)]).total,null);
  const x=row(2,25);const first=a.observe(t+10000,[20,25],[x,x,row(1,20,t-1)]);
  A.deepEqual([first.total,first.dexNew,first.recent[0].newDex,first.bySource.unknown],[1,1,true,1]);
  const moved=a.observe(t+20000,[20,25,26],[{...x,speciesId:26}]);
  A.equal(moved.total,1);A.equal(moved.dexNew,2);A.equal(moved.entries[0].speciesId,25);
  A.equal(a.observe(t+30000,[20,25,26],[]).total,1);
  // Same species with two acquired UIDs, one dex unlock, no attribution guess.
  const z=a.observe(t+40000,[20,25,26,30],[row(3,30,t+35001),row(4,30,t+35002)]);
  A.equal(z.total,3);A.equal(z.dexNew,3);A.equal(z.recent[0].newDex,null);
});
test('基线和断档不补算；账号、关联背包、分区、迟到与第二标签隔离',()=>{
  const a=h();a.observe(t,[20]);a.observe(t+10000,[20,25],[row(1,25)]);
  A.equal(a.observe(t+12000,[20,25],[row(1,25)],{tab:3}).total,1);
  const gap=a.observe(t+150000,[20,25,30],[row(3,30,t+149000)]);A.equal(gap.total,1);A.ok(gap.partial);A.equal(gap.dexNew,1);
  A.equal(a.observe(t+160000,[20,25,30],[row(3,30,t+149000)],{scope:H(2001)}).total,1);
  A.equal(a.observe(t+165000,[],[],{account:H(1001),scope:H(52)}).total,null);A.equal(a.observe(t+150000,[20],[]).total,1);
  const cut=L.interrupt(a.state(),1,null,t+170000);const re=L.apply(cut,frame(t+180000,[20,25,30,33],[row(4,33,t+177000)]));A.equal(re.harvest.total,1);
});
test('北京零点按实际取得时间拆分，未注明时间的图鉴不跨日归属，缺天不是零',()=>{
  const midnight=Date.parse('2026-12-26T16:00:00Z'),a=h();a.observe(midnight-10000,[]);
  const e=a.observe(midnight+10000,[11,22],[row(1,11,midnight-5000),row(2,22,midnight+9000)]);
  A.equal(e.day,'2026-12-27');A.deepEqual(e.history.map(x=>x.total),[1,1]);A.equal(e.dexNew,null);A.equal(e.recent[0].newDex,null);
  const future=a.observe(midnight+3*D,[11,22],[]);A.deepEqual(future.history.map(x=>x.day),['2026-12-27','2026-12-26']);
  A.equal(future.total,null);a.observe(midnight+3*D+20000,[11,22],[]);
  const pruned=a.observe(midnight+7*D,[11,22],[]);A.deepEqual(pruned.history.map(x=>x.day),['2026-12-30']);
});
test('敏感数据不持久化，多标签并发、休眠后台重启、坏时钟、来源错误',async()=>{
  const data={},writes=[];let now=t;const storage={get:async k=>({[k]:structuredClone(data[k])}),set:async o=>{Object.assign(data,structuredClone(o));writes.push(o);}};
  const service=()=>B.create({storage,crypto,now:()=>now});let s=service();
  const m=(id,sp=25,tm=now-1)=>({uid:id,speciesId:sp,caughtAt:tm,source:'nursery',token:'never-save'});
  const input=(mons,dex,scope='since:rawTrainer|all')=>({scope,observedAt:now,gameTime:now,recent:mons,dexIds:dex,save:{password:'never-save'}});
  A.equal((await s.request(input([m('old-uid')],[1]),1)).total,null);now+=10000;
  const x=m('real-uid');const r=await Promise.all([s.request(input([x],[1,25]),1),s.request(input([x],[1,25]),2)]);A.equal(r[0].total,1);
  A.ok(writes.length>=2);const disk=JSON.stringify(data);for(const p of ['real-uid','old-uid','rawTrainer','since:','never-save'])A.ok(!disk.includes(p));
  A.ok(!JSON.stringify(r).includes('real-uid'));s=service();now+=20000;A.equal((await s.request(input([x],[1,25]),1)).total,1);
  now+=10000;await s.request(null,1);now+=10000;const y=await s.request(input([m('offscreen')],[1,25,50]),1);A.equal(y.total,1);A.ok(y.partial);
  now+=1000;A.equal((await s.request({...input([],[]),observedAt:now-6000},1)).recorded,false);
  A.ok(B.senderOK({id:'ext',frameId:0,tab:{id:2},url:'https://pokecatch-online.app/'},'ext'));
  A.ok(!B.senderOK({id:'ext',frameId:3,tab:{id:2},url:'https://evil.invalid/'},'ext'));
});

test('首次只有基线不显示0；跨页20秒观测可记录真实收获，真实分来源历史仅含已观察天',()=>{
  const a=h(),base=a.observe(t,[25],[row(1,25,t-99)]);
  A.equal(base.recorded,false);A.equal(base.total,null);A.deepEqual(base.history,[]);
  const b=a.observe(t+30000,[25,26],[row(2,26,t+21750,'nursery')]);
  A.deepEqual([b.day,b.history[0].bySource.nursery,b.total,b.recent[0].newDex],['2026-12-26',1,1,true]);
  const backpack=a.observe(t+51000,[25,26],[row(2,26,t+21750,'nursery'),row(3,27,t+49999)],{scope:H(3010)});
  A.equal(backpack.total,1);A.equal(backpack.recent[0].speciesId,26);
  A.equal(a.observe(t+72000,[25,26,27],[row(3,27,t+49999)],{scope:H(3010)}).total,1);
});
test('神兽分类核对原生成功回执的UID（不是模拟、挑战胜利、同种、tries或昵称）',()=>{
  const stock=id=>({uid:'u'+id,id,shiny:true,caughtAt:t-1,tries:5,where:'Cave'});
  const s={mons:[stock(101),stock(102),stock(103),stock(104)],dex:{},elite:{101:{cx:{uid:'u101',caught:t-1}},102:{cxf:{102:{uid:'u102',caught:t-1}}},103:{mc:{uid:'u103',caught:t-1}},104:{cx:{uid:'u104',won:t-1}}}};
  const ns={Game:{S:s,time:()=>t,inSandbox:()=>false},TabLock:{lost:false},Clock:{sure:true}};
  A.deepEqual(native.read(ns,s,'a:b|all',t).recent.map(x=>x.source),['legend','legend','legend','unknown']);
  ns.Game.inSandbox=()=>true;A.equal(native.read(ns,s,'a:b|all',t),null);
});

test('后到的原生成功回执只补来源，不新增个体或图鉴，不覆盖已核实的其他来源',()=>{
  const a=h();a.observe(t,[]);const m=row(1,11,t+6000);
  let v=a.observe(t+20000,[11],[m]);A.equal(v.bySource.unknown,1);
  v=a.observe(t+40000,[11],[{...m,source:'legend'}]);A.deepEqual([v.total,v.dexNew,v.bySource.legend,v.bySource.unknown],[1,1,1,0]);
  v=a.observe(t+60000,[11],[{...m,source:'road'}]);A.deepEqual([v.total,v.bySource.legend,v.bySource.road],[1,1,0]);
});

test('断档仅补有同一已持有个体和准确时间的原生神兽成功回执，仍提示不完整',()=>{
  const a=h();a.observe(t,[]);const later=t+180000;
  const x={...row(4,150,later-1000,'legend'),settledAt:later-999};
  let v=a.observe(later,[150],[x,row(5,151,later-700)]);
  A.deepEqual([v.total,v.bySource.legend,v.partial,v.dexKnown],[1,1,true,false]);
  v=a.observe(later+20000,[150,151],[x]);A.equal(v.total,1);
  const s=h();s.observe(t,[]);A.equal(s.observe(later,[150],[x],{scope:H(2123)}).total,null);
  const z=h();A.equal(z.observe(later,[150],[x]).total,null);
});

function npcFixture(){
  const s={mons:[],dex:{},worldTaken:[],worldOuts:[],tradeLog:[],stats:{trades:19}},scope='trainer:one|all',now=t;
  const trainerFor=(seed,id)=>({name:'NPC-'+seed+'-'+id}),ns={Game:{S:s,time:()=>now},TabLock:{lost:false},Clock:{sure:true},WorldTrade:{trainerFor}};
  return {s,scope,trainerFor,read(at=t){ns.Game.time=()=>at;return native.read(ns,s,scope,at);}};
}
function restamp(uid,id,caughtAt,ot){return {uid,id,caughtAt,shiny:true,level:26,ot,orig:{ot}};}
test('即时交换：原生 worldTaken 仅含 id/until，收到的 UID 已重签且没有 rid；不能把购买或只刷新板面算作交换',()=>{
  const {s,trainerFor,read}=npcFixture();const minute=Math.floor(t/60000),slot='x2',id=198;
  const ot=trainerFor(minute+':'+slot+':'+id,id).name,m=restamp('received',id,t-1,ot);
  // The trade actually happens after the batch opens; the order remains in worldTaken after refresh.
  m.caughtAt=t+1000;s.mons.push(m);s.worldTaken.push({id:'world-from-'+minute+'-'+slot,until:t+20000});
  A.equal(read(t+1100).recent[0].source,'trade');
  s.worldTaken=[];A.equal(read(t+1200).recent[0].source,'unknown');
  s.worldTaken=[{id:'world-from-'+minute+'-'+slot,until:t+20000}];s.mons.push({...m,uid:'same'});
  A.deepEqual(read(t+1300).recent.map(x=>x.source),['unknown','unknown']);
  s.mons.pop();s.mktDay={day:'2026-12-26',n:1,shiny:1};A.equal(read(t+1400).recent[0].source,'unknown');
  s.mktDay.shiny=0;s.mons[0].ot='unrelated';A.equal(read(t+1500).recent[0].source,'unknown');
});
test('挂单：先记 world-done 再入库，日志是交出 UID；尾部失败、原个体退回、未消失和错误级别都不能确认',()=>{
  const {s,trainerFor,read}=npcFixture(),id='world-'+(t-60000),uid='out',sp=252;
  const m=restamp('in',sp,t+1,trainerFor(uid+':'+sp+':'+(t-60000),sp).name);
  const done={at:t,step:'world-done',tid:id,uid,id:399,shiny:true,level:26};s.mons=[m];s.tradeLog=[done];
  A.equal(read(t+100).recent[0].source,'trade');s.worldOuts=[{id,mon:{uid}}];A.equal(read(t+200).recent[0].source,'unknown');
  s.worldOuts=[];s.mons.push({uid,id:399});A.equal(read(t+300).recent[0].source,'unknown');
  s.mons.pop();s.tradeLog.push({...done,step:'world-fail'});A.equal(read(t+400).recent[0].source,'unknown');
  s.tradeLog=[{...done,level:24}];A.equal(read(t+500).recent[0].source,'unknown');
});
test('升级后当日超两分钟的交易回执只能改已有个体来源；不造历史，不覆盖已知来源，同日账号隔离，重启仍有效',async()=>{
  const {s,scope,trainerFor,read}=npcFixture();const id=198,minute=Math.floor(t/60000),slot='0',ot=trainerFor(minute+':'+slot+':'+id,id).name;
  const actual=restamp('already',id,t+1000,ot);let now=t;const data={},storage={get:async k=>({[k]:structuredClone(data[k])}),set:async o=>Object.assign(data,structuredClone(o))};
  const service=()=>B.create({storage,crypto,now:()=>now});let bg=service();
  const sample=(at,sc=scope)=>{now=at;return bg.request({...read(at),scope:sc},1);};
  await sample(t);s.mons=[actual];s.dex[id]={shiny:1};let out=await sample(t+5000);A.equal(out.bySource.unknown,1);
  s.worldTaken.push({id:'world-'+minute+'-'+slot,until:t+60000});
  const late=t+3600000;const evidence=read(late);A.deepEqual(evidence.recent,[]);A.equal(evidence.repairs[0].uid,'already');
  await sample(late,'other:trainer|all');bg=service();out=await sample(late+1000);
  A.deepEqual([out.total,out.dexNew,out.bySource.trade,out.bySource.unknown],[1,1,1,0]);
  const disk=JSON.stringify(data);A.ok(!disk.includes('already'));A.ok(!disk.includes(ot));bg=service();
  A.equal((await sample(late+2000)).bySource.trade,1);
  A.equal(read(t+D).repairs,undefined);
  // Backfill cannot populate an unobserved slot, even with a valid native receipt.
  const b=await sample(late+3000,'other:trainer|all');A.ok(!b.total);A.equal(b.bySource.trade,0);
});
test('神秘 NPC 单：同一有效观测内唯一实际收货、唯一新已接订单、交换次数和闪光额度各+1，且无闪光购买',()=>{
  function run(block){
    const s={mons:[],dex:{},worldTaken:[],stats:{trades:11},worldDay:{d:'2026-12-26',ns:[1,0,0]},mktDay:{day:'2026-12-26',n:1,shiny:1}};
    const ns={Game:{S:s,time:()=>t},Clock:{sure:true},TabLock:{lost:false},WorldTrade:{trainerFor:()=>({name:'different'})},CONFIG:{WORLD_TRADE:{ON:true}}};
    native.read(ns,s,'one:owner|all',t);
    s.worldTaken.push({id:'world-'+Math.floor(t/60000)+'-x1',until:t+20000});
    s.stats.trades++;s.worldDay.ns[0]++;s.mons=[restamp('myst',198,t+500,'NPC-A')];
    if(block==='purchase')s.mktDay={...s.mktDay,n:2,shiny:2};
    if(block==='xp')s.mons=[];
    if(block==='pause'){ns.TabLock.lost=true;native.read(ns,s,'one:owner|all',t+1000);ns.TabLock.lost=false;}
    if(block==='quota')s.worldDay.ns[0]--;
    if(block==='ambiguous')s.mons.push(restamp('other',222,t+500,'NPC-B'));
    ns.Game.time=()=>t+2000;return native.read(ns,s,block==='switch'?'other:owner|all':'one:owner|all',t+2000).recent.map(x=>x.source);
  }
  A.deepEqual(run(null),['trade']);for(const bad of ['purchase','switch','pause','quota'])A.deepEqual(run(bad),['unknown']);
  A.deepEqual(run('xp'),[]);A.deepEqual(run('ambiguous'),['unknown','unknown']);
});

test('对战塔实际获得的异色蛋采用原生 where+tw；待领、重复经验、转手均不作塔蛋入库',()=>{
 const make=(uid,extra={})=>({uid,id:25,shiny:true,caughtAt:t+1000,where:'Tour de Combat',tw:'2026-12-21:10',...extra});
 const s={mons:[make('actual'),make('bad',{tw:'2026-12-22:10'}),make('other',{where:'other'}),
   make('transferred',{orig:{ot:'old'},ot:'old'}),make('ordinary',{shiny:false})],
   tower:{eggs:[make('preview')],duplicate:make('dup')},dex:{25:{shiny:true}}};
 const read=at=>native.read({Game:{S:s,time:()=>at},TabLock:{lost:false},Clock:{sure:true}},s,'a:b|all',at);
 let v=read(t+5000);A.deepEqual(v.recent.map(m=>[m.uid,m.source]),[['actual','tower'],['bad','unknown'],['other','unknown'],['transferred','unknown']]);
 v=read(t+150000);A.deepEqual(v.repairs,[{uid:'actual',speciesId:25,caughtAt:t+1000,source:'tower'}]);
 A.equal(read(t+D).repairs,undefined);
});

test('同一已观测背包断档后可核实当日实际持有塔蛋；旧库存、错背包、重放不补算',async()=>{
 const a=h();a.observe(t,[25]);
 const egg=row(11,25,t+1000,'tower'),late=t+300000;
 let v=a.observe(late,[25],[],{repairs:[egg,row(10,25,t-1000,'tower')]});
 A.deepEqual([v.total,v.bySource.tower,v.partial,v.dexNew],[1,1,true,null]);
 v=a.observe(late+20000,[25],[],{repairs:[egg]});A.equal(v.total,1);
 v=a.observe(late+300000,[25],[],{scope:H(40),repairs:[row(12,25,late+21000,'tower')]});A.equal(v.total,1);
 const b=h();A.equal(b.observe(late,[25],[],{repairs:[egg]}).total,null);
 const c=h();c.observe(t,[]);c.observe(t+10000,[25],[{...egg,source:'unknown'}]);
 v=c.observe(late,[25],[],{repairs:[egg]});A.deepEqual([v.total,v.bySource.tower,v.dexNew],[1,1,1]);
 let now=t;const store={};const service=B.create({crypto,now:()=>now,storage:{get:async k=>({[k]:store[k]}),set:async v=>Object.assign(store,v)}});
 const frame=(repairs=[])=>({scope:'a:b|all',observedAt:now,gameTime:now,dexIds:[25],recent:[],repairs});
 await service.request(frame(),1);now=late;
 v=await service.request(frame([{uid:'raw-actual',speciesId:25,caughtAt:t+1000,source:'tower'}]),1);
 A.deepEqual([v.total,v.bySource.tower],[1,1]);A.ok(!JSON.stringify(store).includes('raw-actual'));
});
