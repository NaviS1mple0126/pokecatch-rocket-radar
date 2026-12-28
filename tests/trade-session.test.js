const test=require('node:test'),assert=require('node:assert/strict'),T=require('../trade-session.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const job={kind:'post',uid:'u',give:1,want:2,receive:2,tier:0,walletKey:'all',fee:75};
function fixture(kind='post',speed=false,tier=0,fee=75){
 let now=1000,record=null,held=false,allow=true,n=0,armed=false,reply=null;
 const s={scope:'account',day:'date',resetAt:100000,now,ready:true,slots:3,wallets:{all:900},quotas:[{tier:0,available:5}],trades:0,taken:[],owned:[{uid:'u',id:1,shiny:true,level:10}],offers:[{id:'manual',uid:'other',give:3,want:4,fee:75,walletKey:'all'}],receipts:[],phase:'idle'};
 if(speed){s.resetAt=now+8*3600000;s.withdrawSupported=true;s.quotas=[{tier,cap:5,used:0,reserved:0,available:5}];}
 const calls=[];
 const deps={now:()=>now,readNative:request=>{if(request?.recover?.length)calls.push(['recover',copy(request)]);return {...copy(s),now};},load:()=>record&&copy(record),save:(_,v)=>{record=copy(v);},lock:()=>{assert.equal(held,false);held=true;return true;},unlock:()=>{assert.equal(held,true);held=false;},guard:own=>allow&&(own?held:!held),arm:r=>{armed=true;calls.push(['arm',r.scope]);return {called:true,scope:'account'};},disarm:()=>{armed=false;},
 act:r=>{
  assert.equal(held,true);assert.equal(armed,true);assert.equal(record.pending.phase,'sent');calls.push([r.kind,r.uid??null]);
  if(reply)return reply;
  if(speed&&r.kind==='advance'&&record.pending.kind==='withdraw'){
    const o=s.offers.find(o=>o.id===record.pending.orderId);assert.ok(o);s.offers=s.offers.filter(x=>x!==o);
    s.owned=[{uid:'u',id:1,shiny:true,level:10}];s.quotas[0].reserved--;s.quotas[0].available++;
    s.receipts.push({...o,orderId:o.id,charged:fee,refunded:0,retryable:true,outcome:'withdrawn',at:now});s.phase='idle';return {called:true,phase:'submitted'};
  }
  if(r.kind==='advance'){const o={id:'owned-'+(++n),uid:'u',give:1,want:2,fee,walletKey:'all'};if(speed){Object.assign(o,{world:true,shiny:true,tier,day:s.day,expires:now+3*3600000,speedReturn:true});s.quotas[0].reserved++;s.quotas[0].available--;}s.offers.push(o);s.owned=[];s.wallets.all-=fee;s.phase='idle';return {called:true,phase:'submitted'};}
  s.phase='confirm';return {called:true,phase:'confirm'};
 }};
 const plan={scope:'account',day:'date',resetAt:s.resetAt,maxCost:75,maxLoss:0,maxAttempts:2,allowCancel:false,jobs:[kind==='post'?{...job,tier,fee}:{...job,kind:'instant',offerId:'bid'}]};
 return {s,plan,calls,deps,session:T.create(deps),record:()=>record,held:()=>held,guard:v=>{allow=v;},time:n=>{now=n;},setReply:r=>{reply=r;},
 settle(outcome,refunded,retryable=false){const order=s.offers.find(o=>o.id!=='manual');s.offers=s.offers.filter(o=>o.id==='manual');s.receipts.push({...order,orderId:order.id,outcome,charged:75,refunded,retryable,at:now});if(outcome!=='success'){s.owned=[{uid:'u',id:1,shiny:true,level:10}];s.wallets.all+=refunded;}}};
}

test('远路闪/安全时按已确认UID发起；每次真实原生确认分别持锁；临界暂停点击',async()=>{
 const h=fixture();assert.equal(await h.session.start(h.plan),true);await h.session.pulse();assert.equal(h.held(),false);assert.equal(h.record().pending.phase,'sent');
 h.guard(false);await h.session.pulse();assert.deepEqual(h.calls.filter(x=>x[0]!=='recover'),[['arm','account'],['post','u']]);
 h.guard(true);await h.session.pulse();assert.equal(h.held(),false);await h.session.pulse();assert.equal(h.session.state().counts.open,1);assert.equal(h.session.state().fees.locked,75);
 h.settle('success',0);await h.session.pulse();assert.equal(h.session.state().phase,'done');assert.equal(h.session.state().fees.success,75);assert.equal(h.session.state().fees.locked,0);
 assert.deepEqual(h.s.offers.map(o=>o.id),['manual']);
});
test('自然失败全额退款，只用原确认个体及目标有限重挂；主动撤单默认关闭',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 h.settle('restored',75,true);await h.session.pulse();assert.equal(h.session.state().fees.refunded,75);assert.equal(h.session.state().fees.loss,0);
 await h.session.pulse();await h.session.pulse();h.settle('restored',75,true);await h.session.pulse();
 assert.equal(h.session.state().phase,'done');assert.equal(h.session.state().counts.failed,1);assert.equal(h.calls.filter(x=>x[0]==='post').length,2);
});
test('重启已经写入sent但无证据的任务，保持保护且不重放；手工订单不属于作业',async()=>{
 const h=fixture();await h.session.start(h.plan);await h.session.pulse();
 const restarted=T.create(h.deps);assert.equal(await restarted.restore('account'),true);
 await restarted.pulse();assert.equal(restarted.state().active,false);assert.equal(restarted.state().pending.phase,'sent');
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);assert.equal(h.calls.filter(x=>x[0]==='advance').length,0);
});
test('持续托管刷新后只查证，不推进旧弹窗，匹配原单后按原预算恢复',async()=>{
 const h=fixture(),cfg={post:true,loss:0,budget:150,attempts:2};
 const make=()=>T.create({...h.deps,policy:()=>cfg});
 const first=make();assert.equal(await first.dispatch(h.plan),true);await first.pulse();
 const restored=make();assert.equal(await restored.restore('account'),true);
 await restored.pulse();await restored.pulse();
 assert.ok(restored.state().blocked);assert.equal(h.calls.some(([kind])=>kind==='advance'),false);
 h.s.phase='idle';h.s.owned=[];h.s.wallets.all-=75;
 h.s.offers.push({id:'new',uid:'u',give:1,want:2,fee:75,walletKey:'all'});
 await restored.pulse();
 assert.equal(restored.state().pending,null);assert.equal(restored.state().blocked,null);
 assert.equal(restored.state().active,true);assert.equal(restored.state().fees.locked,75);
 assert.equal(h.calls.filter(([kind])=>kind==='arm').length,1);
 h.settle('success',0);await restored.pulse();
 assert.equal(restored.state().phase,'done');assert.equal(restored.daily('date').net,75);
 assert.equal(h.calls.filter(([kind])=>kind==='post').length,1);
});
test('持续托管恢复期间关闭授权、暂停、跨日或超时均不重放',async()=>{
 for(const mode of ['off','pause','day','timeout']){
  const h=fixture(),cfg={post:true,loss:0,budget:150,attempts:2};
  const make=()=>T.create({...h.deps,policy:()=>cfg});
  const first=make();await first.dispatch(h.plan);await first.pulse();
  const restored=make();await restored.restore('account');
  if(mode==='off')cfg.post=false;
  if(mode==='pause')await restored.pause();
  if(mode==='day')h.s.day='tomorrow';
  if(mode==='timeout')h.time(48000);
  await restored.pulse();await restored.pulse();
  assert.equal(restored.state().active,false,mode);
  assert.equal(h.calls.filter(([kind])=>kind==='post').length,1);
  assert.equal(h.calls.some(([kind])=>kind==='advance'),false);
 }
});
test('暂停后跟踪已实际挂出的单，收到原生退款仍不再挂；跨日未发起新交易',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 await h.session.pause();h.settle('restored',75,true);await h.session.pulse();assert.equal(h.session.state().active,false);assert.equal(h.session.state().fees.refunded,75);assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
 const z=fixture();await z.session.start(z.plan);z.time(100001);await z.session.pulse();assert.equal(z.session.state().active,false);assert.equal(z.calls.filter(x=>x[0]==='post').length,0);
});
test('未确认原生动作回执不自动重放；明确没有提交的原生返回允许重规划',async()=>{
 const h=fixture();await h.session.start(h.plan);h.setReply(null);await h.session.pulse();h.setReply({called:false,notSubmitted:true,reason:'原生未提交'});
 await h.session.pulse();assert.equal(h.session.state().pending,null);assert.equal(h.session.state().active,true);
 const x=fixture();await x.session.start(x.plan);x.setReply({unknown:true});await x.session.pulse();assert.equal(x.session.state().active,false);assert.equal(x.session.state().pending.phase,'sent');
});

test('即时应单只接受原生订单号与UID的确切收据，其他手工成交不计入预算',async()=>{
 const h=fixture('instant');await h.session.start(h.plan);await h.session.pulse();
 const unrelated={id:'manual-other',uid:'u',give:1,want:2,fee:75,walletKey:'all',outcome:'success',charged:75,refunded:0,at:1000};
 h.s.owned=[];h.s.phase='idle';h.s.receipts.push(unrelated);await h.session.pulse();assert.equal(h.session.state().counts.pending,1);
 h.s.receipts.push({...unrelated,id:'bid'});await h.session.pulse();assert.equal(h.session.state().fees.success,75);assert.equal(h.session.state().phase,'done');
 assert.equal(h.calls.filter(x=>x[0]==='accept').length,1);
});
test('换号与无法核实的消失订单不触发新动作，持久记录保留原账号',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 h.s.offers=h.s.offers.filter(o=>o.id==='manual');await h.session.pulse();assert.equal(h.session.state().counts.open,1);
 h.s.scope='other';await h.session.pulse();assert.equal(h.session.state().active,false);assert.equal(h.record().plan.scope,'account');assert.equal(h.session.state().scope,null);
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
});

test('持久化已挂订单恢复精确原生watch证据，并重授权时计入仍占用的手续费；无记录的新账号清除旧界面',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 const r=h.record(),attempt=r.jobs[0].tries[0];assert.equal(attempt.proof.level,10);assert.deepEqual(attempt.proof.beforeOwned,['u']);assert.deepEqual(attempt.proof.beforeTaken,[]);assert.equal(attempt.proof.beforeTrades,0);
 const restarted=T.create(h.deps);assert.equal(await restarted.restore('account'),true);
 await restarted.pulse();const recover=h.calls.filter(x=>x[0]==='recover').at(-1)[1].recover[0];assert.equal(recover.orderId,attempt.orderId);assert.equal(recover.receive,2);assert.deepEqual(recover.beforeOwned,['u']);assert.equal(recover.scope,'account');
 h.settle('success',0);await restarted.pulse();assert.equal(restarted.state().fees.success,75);
 // Distinct account storage does not return the former record.
 const isolated=T.create({...h.deps,load:scope=>scope==='account'?h.record():null});
 await isolated.restore('account');await isolated.restore('new');assert.equal(isolated.state().scope,null);
});
test('无挂单且预算或者原生额度不足时结束当前批次，明确告知未执行',async()=>{
 const h=fixture();await h.session.start(h.plan);h.s.quotas[0].available=0;await h.session.pulse();
 assert.equal(h.session.state().phase,'done');assert.match(h.session.state().text,/未执行/);assert.equal(h.calls.filter(x=>x[0]==='post').length,0);
});

test('新动作在共享锁内重新确认换出无图鉴损失且目标仍有边际收益，变化后明确跳过',async()=>{
 const h=fixture();const session=T.create({...h.deps,validate:(j,s)=>{assert.equal(h.held(),true);assert.equal(j.uid,'u');assert.equal(s.scope,'account');return {ok:false,reason:'目标已登记'};}});
 await session.start(h.plan);await session.pulse();
 assert.equal(session.state().counts.failed,1);assert.match(session.state().text,/目标已登记/);
 assert.equal(h.calls.filter(x=>x[0]==='post').length,0);assert.equal(h.record().pending,null);assert.equal(h.held(),false);
});

test('原生明确作业填单未提交时暂停清除本次发送标记，不把正常暂停误认成未知扣费',async()=>{
 const h=fixture();const session=T.create({...h.deps,disarm:()=>({called:true,notSubmitted:true,scope:'account',uid:'u',kind:'post'})});
 await session.start(h.plan);await session.pulse();assert.equal(session.state().pending.phase,'sent');
 await session.pause();assert.equal(session.state().pending,null);assert.equal(session.state().active,false);assert.equal(session.state().fees.charged,0);
});

test('已授权可在短暂游戏繁忙时开启，并在数据恢复后自动执行',async()=>{
 const h=fixture();h.s.ready=false;assert.equal(await h.session.start(h.plan),true);assert.equal(h.session.state().active,true);
 await h.session.pulse();assert.equal(h.calls.filter(x=>x[0]==='post').length,0);
 h.s.ready=true;await h.session.pulse();assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
});

test('明确从未提交的失效订单只跳过该笔，不锁死已授权批次',async()=>{
 const h=fixture();await h.session.start(h.plan);h.setReply({called:false,skip:true,reason:'即时单消失'});
 await h.session.pulse();assert.equal(h.session.state().active,true);assert.equal(h.session.state().pending,null);
 assert.equal(h.session.state().counts.failed,1);assert.equal(h.session.state().blocked,null);await h.session.pulse();
 assert.equal(h.session.state().phase,'done');assert.equal(h.session.state().resumeAvailable,false);
});

test('暂停后保留原授权，明确退费的挂单可以一键继续，不要求重新确认整批',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 await h.session.pause();assert.equal(h.session.state().resumeAvailable,true);
 h.settle('restored',75,true);await h.session.pulse();assert.equal(h.session.state().active,false);
 assert.equal(await h.session.resume(),true);await h.session.pulse();assert.equal(h.calls.filter(x=>x[0]==='post').length,2);
});

test('待核实的已挂单费用仍保留，但不阻断其他已授权且独立的交换',async()=>{
 const h=fixture();h.plan.maxCost=150;h.plan.jobs.push({...job,uid:'other-u',give:3,want:4});
 h.s.owned.push({uid:'other-u',id:3,shiny:true,level:20});await h.session.start(h.plan);
 for(let i=0;i<3;i++)await h.session.pulse();h.s.offers=h.s.offers.filter(o=>o.id==='manual');h.s.owned=[{uid:'other-u',id:3,shiny:true,level:20}];await h.session.pulse();
 assert.equal(h.session.state().fees.locked,75);assert.deepEqual(h.calls.filter(x=>x[0]==='post'),[['post','u'],['post','other-u']]);
});

test('原生明确未提交的同一笔命令即使回执丢失也可恢复，不能错误地重放旧 token',async()=>{
 const h=fixture();await h.session.start(h.plan);await h.session.pulse();const id=h.record().pending.id;
 h.s.phase='idle';h.s.unsubmitted={scope:'account',uid:'u',kind:'post',token:'old',skip:true,reason:'旧凭据'};await h.session.pulse();assert.equal(h.session.state().pending.id,id);
 h.s.unsubmitted.token=id;await h.session.pulse();assert.equal(h.session.state().pending,null);assert.equal(h.session.state().counts.failed,1);
});

test('页面刷新后同一笔确切无净交易证据可清除旧锁，仍需用户主动继续',async()=>{
 const h=fixture();await h.session.start(h.plan);await h.session.pulse();
 const restarted=T.create(h.deps);await restarted.restore('account');h.time(7000);h.s.phase='idle';h.s.logs=[];
 await restarted.pulse();assert.equal(restarted.state().active,false);assert.equal(restarted.state().pending,null);
 assert.equal(restarted.state().blocked,null);assert.equal(restarted.state().resumeAvailable,true);
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);await restarted.resume();await restarted.pulse();
 assert.equal(h.calls.filter(x=>x[0]==='post').length,2);
});

test('挂单等待时追加独立即时授权；退款到达时不能覆盖已发送即时操作',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 assert.equal(h.session.state().appendAvailable,true);
 h.s.owned.push({uid:'v',id:3,shiny:true,level:10});
 const instant={...h.plan,jobs:[{...job,kind:'instant',uid:'v',give:3,want:5,receive:5,offerId:'bid'}],maxAttempts:1};
 assert.equal(await h.session.start(instant),true);assert.equal(h.record().plan.maxCost,150);
 await h.session.pulse();assert.equal(h.record().pending.kind,'accept');assert.equal(h.record().pending.index,1);
 h.settle('restored',75,true);h.setReply({called:true,phase:'confirm'});await h.session.pulse();
 assert.equal(h.record().jobs[0].state,'queued');assert.equal(h.record().pending.index,1);
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
 // Resolve the exact instant receipt, then (not before) retry the original refunded post.
 h.s.receipts.push({id:'bid',orderId:'bid',uid:'v',give:3,want:5,fee:75,walletKey:'all',outcome:'success',charged:75,refunded:0,at:1000});
 h.s.phase='idle';h.setReply(null);await h.session.pulse();
 assert.equal(h.record().jobs[1].state,'success');assert.equal(h.calls.filter(x=>x[0]==='post').length,2);
});

test('昨日已知挂单只追踪，不因新日授权重新挂单，也不挡新日即时',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 h.time(100001);h.s.day='new-date';h.s.resetAt=200000;await h.session.pulse();
 h.s.owned.push({uid:'v',id:3,shiny:true,level:10});
 const instant={...h.plan,day:'new-date',resetAt:200000,jobs:[{...job,kind:'instant',uid:'v',give:3,want:5,receive:5,offerId:'bid'}]};
 assert.equal(await h.session.start(instant),true);assert.equal(h.record().jobs[0].noRetry,true);
 h.settle('restored',75,true);h.s.owned.push({uid:'v',id:3,shiny:true,level:10});await h.session.pulse();
 assert.equal(h.record().jobs[0].state,'failed');assert.equal(h.record().pending.kind,'accept');assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
});

test('追加较多尝试次数的独立挂单不扩大已有挂单的原授权次数',async()=>{
 const h=fixture();const first={...h.plan,maxAttempts:1};
 await h.session.start(first);for(let i=0;i<3;i++)await h.session.pulse();
 assert.equal(h.record().jobs[0].state,'open');
 h.s.owned.push({uid:'v',id:3,shiny:true,level:10});
 const next={...h.plan,maxAttempts:20,jobs:[{...job,uid:'v',give:3,want:5,receive:5}]};
 assert.equal(await h.session.start(next),true);
 assert.equal(h.record().jobs[0].attemptCap,1);assert.equal(h.record().jobs[1].attemptCap,20);
 h.settle('restored',75,true);await h.session.pulse();
 assert.equal(h.record().jobs[0].state,'failed','不能按第二批的20次重挂第一批');
});

const storageOrder=v=>v==null||typeof v!=='object'?v:Array.isArray(v)?v.map(storageOrder):Object.fromEntries(Object.keys(v).sort().map(k=>[k,storageOrder(v[k])]));
test('6.0.6 已留在 Chrome 的排序键授权：首次出错但未提交，升级后同一账号恢复且只提交一次',async()=>{
 const h=fixture();
 // This is the exact first-write state left by the previous JSON string comparison
 // failure: stored active authorization, no prepared/sent native call.
 const plan=T.normalize(h.plan);
 let journal=storageOrder({v:1,id:'old-authorization',plan,jobs:[{...plan.jobs[0],index:0,tries:[],state:'queued',attemptCap:plan.maxAttempts}],seq:0,active:true,pending:null});
 const store=h.deps.save;
 // Mirror writes into the fixture used by its native act assertions.
 h.deps.load=()=>storageOrder(journal);
 h.deps.save=(scope,v)=>{journal=storageOrder(v);store(scope,journal);};
 const recovered=T.create(h.deps);
 assert.equal(await recovered.restore('account'),true);
 for(let i=0;i<3;i++)await recovered.pulse();
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
 assert.equal(recovered.state().counts.open,1);
 assert.equal(recovered.state().fees.locked,75);
 assert.equal(await recovered.restore('different-account'),false);
 assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
});
test('真正回读金额变化必须锁定：不再次覆盖、不调用原生交易、不猜测状态', async()=>{
 const h=fixture();let writes=0;
 const save=h.deps.save;h.deps.save=(scope,v)=>{writes++;save(scope,v);};
 const load=h.deps.load;h.deps.load=scope=>{const r=load(scope);if(r)r.plan.maxCost++;return r;};
 const session=T.create(h.deps);
 assert.equal(await session.start(h.plan),false);assert.match(session.state().blocked,/持久交换记录核对失败/);
 for(let i=0;i<4;i++)await session.pulse();
 assert.equal(writes,1);assert.equal(h.calls.length,0);
});
test('存储 Promise 拒绝：保持真实阻塞且不进入游戏交易', async()=>{
 const h=fixture();let tries=0;
 h.deps.save=async()=>{tries++;throw Error('storage unavailable');};
 const session=T.create(h.deps);
 assert.equal(await session.start(h.plan),false);assert.match(session.state().blocked,/storage unavailable/);
 await session.pulse();assert.equal(tries,1);assert.equal(h.calls.length,0);
});

test('省时模式只主动撤两次，第三次保留自然等待；逐笔真实扣费，原UID不变',async()=>{
 const h=fixture('post',true);Object.assign(h.plan,{maxCost:225,maxLoss:150,maxAttempts:3,allowCancel:true,speedMode:true});
 assert.equal(await h.session.start(h.plan),true);
 for(let i=0;i<25;i++){h.time(1000+i*2000);await h.session.pulse();}
 assert.equal(h.calls.filter(x=>x[0]==='post').length,3);
 assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,2);
 const st=h.session.state();assert.equal(st.fees.loss,150);assert.equal(st.fees.locked,75);assert.equal(st.counts.open,1);assert.equal(h.s.wallets.all,675);
 assert.equal(h.s.offers.filter(o=>o.id==='manual').length,1);
});
test('省时模式默认关闭、费用余额不足、预测成交、临近到期、稀有单均不撤',async()=>{
 for(const reason of ['off','budget','wallet','match','near','rare','quota','unknown']){
  const h=fixture('post',true);Object.assign(h.plan,{maxCost:225,maxLoss:150,maxAttempts:3,allowCancel:reason!=='off',speedMode:reason!=='off'});
  if(reason==='budget')h.plan.maxCost=75;
  assert.equal(await h.session.start(h.plan),true);
  for(let i=0;i<2;i++)await h.session.pulse();
  const o=h.s.offers.find(o=>o.id!=='manual');assert.ok(o,reason);
  if(reason==='wallet')h.s.wallets.all=74;
  if(reason==='match')o.speedReturn=false;
  if(reason==='near')o.expires=1000+29*60000;
  if(reason==='rare')o.tier=2;
  if(reason==='quota')h.s.quotas[0].reserved=0;
  if(reason==='unknown')h.s.withdrawSupported=false;
  for(let i=0;i<8;i++){h.time(1000+i*1000);await h.session.pulse();}
  assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,0,reason);assert.equal(h.session.state().fees.loss,0,reason);
 }
});
test('已有普通挂单可显式打开省时，关开不重置损失额，不自动唤醒暂停作业',async()=>{
 const h=fixture('post',true);h.plan.maxAttempts=3;
 assert.equal(await h.session.start(h.plan),true);for(let i=0;i<3;i++)await h.session.pulse();
 assert.equal(h.session.state().speedMode,false);assert.equal(await h.session.setSpeedMode(true,225),true);
 assert.equal(h.session.state().speedMode,true);assert.equal(h.session.state().maxCost,225);
 for(let i=0;i<9&&h.session.state().fees.loss===0;i++)await h.session.pulse();
 assert.equal(h.session.state().fees.loss,75);await h.session.pause();
 assert.equal(await h.session.setSpeedMode(false),true);assert.equal(h.session.state().speedMode,false);assert.equal(h.session.state().fees.loss,75);
 assert.equal(await h.session.setSpeedMode(true,225),true);assert.equal(h.session.state().active,false);
 assert.equal(h.session.state().fees.loss,75);assert.equal(h.session.state().maxCost,225);
});

test('少见挂单可按自定义损失与本稀有度额度重挂两次；预算不足时只撤一次',async()=>{
 for(const [limit,expect] of [[300,2],[200,1]]){
  const h=fixture('post',true,1,150);Object.assign(h.plan,{maxCost:150+limit,maxLoss:limit,maxAttempts:3,allowCancel:true,speedMode:true});
  assert.equal(await h.session.start(h.plan),true);
  for(let i=0;i<28;i++){h.time(1000+i*2000);await h.session.pulse();}
  const st=h.session.state();assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,expect);
  assert.equal(h.calls.filter(x=>x[0]==='post').length,expect+1);assert.equal(st.fees.loss,expect*150);assert.equal(st.fees.locked,150);
 }
});
test('已有挂单修改额外损失为30万，重启或再次开关保持授权账本；拒绝低于已损失的额度',async()=>{
 const h=fixture('post',true);h.plan.maxAttempts=3;await h.session.start(h.plan);
 for(let i=0;i<3;i++)await h.session.pulse();
 assert.equal(await h.session.setSpeedMode(true,null,300000),true);
 assert.equal(h.session.state().speedLimit,300000);assert.equal(h.session.state().maxCost,300075);
 const r=T.create(h.deps);assert.equal(await r.restore('account'),true);assert.equal(r.state().speedLimit,300000);
});

test('持续交换：关闭只停止本模式；已提交仍结算，日账本/失败键刷新后保留，次日重新开放',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:true,speed:true,loss:75,budget:225};
 const make=()=>T.create({...h.deps,policy:scope=>scope==='account'?cfg:null});let t=make();
 const post={...h.plan,maxCost:225,maxLoss:75,maxAttempts:2,allowCancel:true,speedMode:true};
 assert.equal(await t.dispatch(post),true);
 for(let i=0;i<15&&t.state().fees.loss<75;i++)await t.pulse();assert.equal(t.daily('date').loss,75);
 for(let i=0;i<7&&t.state().counts.open!==1;i++)await t.pulse();assert.equal(t.state().counts.open,1);
 cfg.post=false;await t.pulse();h.settle('restored',75,true);await t.pulse();
 assert.equal(t.state().counts.open,0);assert.equal(t.daily('date').net,75);
 cfg.post=true;t=make();assert.equal(await t.restore('account'),true);
 assert.equal(await t.dispatch(post),false,'same target cannot get a fresh set of retries');
 h.s.owned.push({uid:'b',id:3,shiny:true,level:10});
 const instant={...post,allowCancel:false,speedMode:false,maxAttempts:1,maxLoss:0,jobs:[{kind:'accept',offerId:'new',uid:'b',give:3,want:4,receive:4,tier:0,walletKey:'all',fee:75}]};
 assert.equal(await t.dispatch(instant),true);assert.equal(t.daily('date').loss,75);
 assert.equal(h.record().ledger.loss,75);assert.ok(h.record().ledger.keys.includes('p:2'));
 await t.pulse();assert.equal(t.state().pending.kind,'accept');
 h.s.receipts.push({id:'new',uid:'b',give:3,want:4,fee:75,walletKey:'all',outcome:'success',charged:75,refunded:0,at:1000});
 h.s.owned=h.s.owned.filter(m=>m.uid!=='b');h.s.phase='idle';await t.pulse();
 assert.equal(t.daily('date').net,150);
 cfg.budget=200;const another={...post,jobs:[{...post.jobs[0],want:5,receive:5}]};
 assert.equal(await t.dispatch(another),false,'75 more would exceed 200 daily');
 t=make();await t.restore('account');assert.equal(await t.dispatch(another),false);
 h.time(h.s.resetAt+1);h.s.day='new-day';h.s.resetAt+=86400000;cfg.budget=75;
 assert.equal(await t.dispatch({...post,day:h.s.day,resetAt:h.s.resetAt}),true);
 assert.equal(t.daily('new-day').loss,0);
});
test('关闭持续模式时尚未确认的原生界面不再点确认，不确定是否已提交时不重放',async()=>{
 const h=fixture(),cfg={post:true,accept:false,speed:false,loss:150,budget:null};
 const t=T.create({...h.deps,policy:()=>cfg});assert.equal(await t.dispatch(h.plan),true);await t.pulse();
 cfg.post=false;await t.pulse();assert.equal(t.state().active,false);assert.equal(t.state().pending.phase,'sent');
 cfg.post=true;for(let i=0;i<4;i++)await t.pulse();assert.equal(h.calls.filter(x=>x[0]==='advance').length,0);
 assert.equal(await t.dispatch(h.plan),false);
});
test('持续挂单已挂出后才开启省时，无新候选仍可按原 UID 撤单，不重复拨付损失额',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:false,speed:false,loss:75,budget:150};
 const t=T.create({...h.deps,policy:()=>cfg});await t.dispatch(h.plan);await t.pulse();await t.pulse();
 assert.equal(t.state().counts.open,1);cfg.speed=true;assert.equal(await t.setSpeedMode(true,150,75),true);
 for(let i=0;i<10&&t.daily('date').loss!==75;i++)await t.pulse();
 assert.equal(t.daily('date').loss,75);assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,1);
});
test('昨日尚未结算的自动挂单不消耗今日预算，也不会被复挂，今日独立订单照常授权',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:true,speed:false,loss:75,budget:75};
 const t=T.create({...h.deps,policy:()=>cfg});await t.dispatch(h.plan);await t.pulse();await t.pulse();assert.equal(t.state().counts.open,1);
 h.time(h.s.resetAt+1);h.s.day='tomorrow';h.s.resetAt+=86400000;
 h.s.owned.push({uid:'tomorrow-uid',id:3,shiny:true,level:10});
 assert.equal(await t.dispatch({...h.plan,day:h.s.day,resetAt:h.s.resetAt,jobs:[{...job,kind:'instant',offerId:'tomorrow-o',uid:'tomorrow-uid',give:3,want:4,receive:4}]}),true);
 assert.equal(t.daily(h.s.day).locked,0);assert.equal(t.state().counts.open,1);
 h.settle('restored',75,true);await t.pulse();assert.equal(t.daily(h.s.day).refunded,0);
 assert.equal(t.state().jobs[0].state,'failed');
});
test('开关关闭并未提交的候选不记作失败，重新开启后仍能选中原目标',async()=>{
 const h=fixture(),cfg={post:true,accept:false,speed:false,loss:75,budget:null};
 const t=T.create({...h.deps,policy:()=>cfg});assert.equal(await t.dispatch(h.plan),true);cfg.post=false;await t.pulse();
 assert.equal(h.calls.filter(x=>x[0]==='post').length,0);assert.ok(!t.daily('date').keys.includes('p:2'));
 cfg.post=true;assert.equal(await t.dispatch(h.plan),true);await t.pulse();assert.equal(h.calls.filter(x=>x[0]==='post').length,1);
});
test('持续模式原生提交待确认时修改省时设置：结算后无新推荐也按新设置撤单',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:false,speed:false,loss:75,budget:150};
 const t=T.create({...h.deps,policy:()=>cfg});await t.dispatch(h.plan);await t.pulse();assert.equal(t.state().pending.kind,'post');
 cfg.speed=true;assert.equal(await t.setSpeedMode(true,150,75),false,'cannot modify grant during pending native action');
 for(let i=0;i<12&&t.daily('date').loss!==75;i++)await t.pulse();
 assert.equal(t.daily('date').loss,75);assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,1);
});

test('自定义20次合法，非法上限不能授权；20次也不能超额损失或重试未知回执',async()=>{
 const x=fixture('post',true);Object.assign(x.plan,{maxAttempts:20,maxCost:150,maxLoss:75,allowCancel:true,speedMode:true});
 assert.equal(T.normalize(x.plan).maxAttempts,20);
 for(const invalid of [0,21,1.5,'20',NaN,Infinity])assert.equal(T.normalize({...x.plan,maxAttempts:invalid}),null);
 await x.session.start(x.plan);
 for(let i=0;i<30;i++)await x.session.pulse();
 assert.equal(x.calls.filter(c=>c[0]==='withdraw').length,1);
 assert.equal(x.session.state().fees.loss,75);
 assert.equal(x.session.state().jobs[0].attemptCap,20);
 const y=fixture();y.plan.maxAttempts=20;await y.session.start(y.plan);y.setReply({unknown:true});await y.session.pulse();
 for(let i=0;i<5;i++)await y.session.pulse();
 assert.equal(y.calls.filter(c=>c[0]==='post').length,1);assert.equal(y.session.state().active,false);
});

test('已有托管失败单从1次升20次，持久化重评估；实际损失与总预算保留',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:false,speed:true,loss:75,budget:75,attempts:1};
 let t=T.create({...h.deps,policy:()=>cfg});assert.equal(await t.dispatch({...h.plan,maxAttempts:1}),true);await t.pulse();await t.pulse();
 assert.equal(t.state().counts.open,1);assert.equal(t.state().jobs[0].attemptCap,1);
 await t.pulse();assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,0);
 cfg.attempts=20;cfg.loss=3000000;await t.pulse();
 assert.equal(t.state().jobs[0].attemptCap,20);assert.equal(t.state().counts.open,1);assert.match(t.state().text,/总费用额度不足/);
 t=T.create({...h.deps,policy:()=>cfg});await t.restore('account');
 assert.equal(t.state().jobs[0].attemptCap,20);
 cfg.budget=150;for(let i=0;i<15&&t.daily('date').loss!==75;i++)await t.pulse();
 assert.equal(t.daily('date').loss,75);assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,1);
 cfg.attempts=1;for(let i=0;i<10;i++)await t.pulse();
 assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,1);assert.equal(t.daily('date').loss,75);
 assert.ok(t.state().jobs[0].attemptCap>=t.state().jobs[0].tries.length);
});
test('已有单提至20次不会动预计成功、未知、稀有、手动或关闭后的订单',async()=>{
 for(const mode of ['match','unknown','rare','manual','disabled','settled']){
  const h=fixture('post',true,mode==='rare'?2:0),cfg={post:mode!=='manual',accept:false,speed:true,loss:1000,budget:1000,attempts:1};
  const t=T.create({...h.deps,policy:()=>cfg}),p={...h.plan,maxAttempts:1};
  assert.equal(await (mode==='manual'?t.start(p):t.dispatch(p)),true,mode);await t.pulse();await t.pulse();
  const o=h.s.offers.find(x=>x.id!=='manual');assert.ok(o,mode);
  if(mode==='match'){o.speedReturn=false;o.ready=1001;}
  if(mode==='unknown')o.speedReturn=false;
  if(mode==='disabled'){cfg.post=false;await t.pulse();cfg.post=true;}
  if(mode==='settled'){h.settle('success',0);await t.pulse();}
  cfg.attempts=20;for(let i=0;i<5;i++)await t.pulse();
  assert.equal(t.state().jobs[0].attemptCap,1,mode);
  assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,0,mode);
 }
});

test('刷新恢复两张确切在途失败单，同时使用新上限；缩小次数保留各单真实历史',async()=>{
 const h=fixture('post',true);
 const cfg={post:true,accept:false,speed:true,loss:3000000,budget:200,attempts:20};
 const plan=T.normalize({...h.plan,maxCost:225,maxLoss:75,maxAttempts:3,allowCancel:true,speedMode:true,jobs:[job,{...job,uid:'v',give:3,want:4,receive:4}]});
 const tries=[{id:'a1',at:900,orderId:'old-a',result:{outcome:'withdrawn',charged:75,refunded:0,retryable:true}},{id:'a2',at:970,orderId:'active-a'}];
 const jobs=[{...plan.jobs[0],index:0,state:'open',recurring:true,issueDay:plan.day,paid:true,attemptCap:3,tries},{...plan.jobs[1],index:1,state:'open',recurring:true,issueDay:plan.day,paid:true,attemptCap:1,tries:[{id:'b1',at:990,orderId:'active-b'}]}];
 h.deps.save('account',{v:1,id:'auto',seq:991,plan,jobs,active:true,pending:null,settingStamp:[true,75,225]});
 h.s.owned=[];h.s.quotas[0]={tier:0,cap:5,used:0,reserved:2,available:3};
 h.s.offers=jobs.map(j=>({id:j.tries.at(-1).orderId,uid:j.uid,give:j.give,want:j.want,fee:j.fee,walletKey:j.walletKey,tier:0,day:'date',shiny:true,world:true,speedReturn:true,expires:1000+3*3600000}));
 const t=T.create({...h.deps,policy:()=>cfg});assert.equal(await t.restore('account'),true);
 await t.pulse();assert.deepEqual(t.state().jobs.map(j=>j.attemptCap),[20,20]);assert.equal(t.daily('date').loss,75);assert.equal(t.daily('date').locked,150);assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,0);
 cfg.attempts=1;await t.pulse();assert.deepEqual(t.state().jobs.map(j=>j.attemptCap),[2,1]);assert.equal(t.state().jobs[0].tries.length,2);assert.equal(t.daily('date').loss,75);assert.equal(h.calls.filter(c=>c[0]==='withdraw').length,0);
});

test('关闭付费省时仍可调整已核实失败单的免费重挂次数，不主动撤单',async()=>{
 const h=fixture('post',true),cfg={post:true,accept:false,speed:false,loss:75,budget:150,attempts:1},t=T.create({...h.deps,policy:()=>cfg});
 await t.dispatch({...h.plan,maxAttempts:1});await t.pulse();await t.pulse();
 const o=h.s.offers.find(o=>o.id!=='manual');o.no=true;o.speedReturn=false;o.expires=h.s.now+10*60000;
 cfg.attempts=20;await t.pulse();assert.equal(t.state().jobs[0].attemptCap,20);
 assert.equal(h.calls.filter(x=>x[0]==='withdraw').length,0);
 h.settle('restored',75,true);h.s.quotas[0].available++;h.s.quotas[0].reserved--;
 await t.pulse();await t.pulse();assert.equal(h.calls.filter(x=>x[0]==='post').length,2);assert.equal(t.daily('date').loss,0);
});

test('同目标更优替换只在已免费退回后开放，跨其它新作业持久化剩余尝试次数',async()=>{
 const h=fixture(),cfg={post:true,accept:false,speed:false,loss:150,budget:450,attempts:3},replacement={...job,uid:'v',give:3},other={...job,uid:'w',give:4,want:5,receive:5};
 const t=T.create({...h.deps,policy:()=>cfg,validate:j=>j.uid==='u'&&j.tries.length?{reason:'优先其他更合适的属性交换',replacement}:true});
 assert.equal(await t.dispatch({...h.plan,maxAttempts:3}),true);await t.pulse();await t.pulse();
 assert.equal(t.state().counts.open,1);
 h.settle('restored',75,true);await t.pulse();
 assert.equal(t.state().jobs[0].state,'failed');
 assert.equal(t.daily('date').refunded,75);assert.equal(t.daily('date').loss,0);
 assert.equal(t.daily('date').replacements[0].uid,'v');
 h.s.owned.push({uid:'v',id:3,shiny:true,level:10},{uid:'w',id:4,shiny:true,level:10});
 assert.equal(await t.dispatch({...h.plan,maxAttempts:3,jobs:[other]}),true);
 assert.equal(t.daily('date').replacements[0].uid,'v');
 const reload=T.create({...h.deps,policy:()=>cfg});assert.equal(await reload.restore('account'),true);
 assert.equal(await reload.dispatch({...h.plan,maxAttempts:3,jobs:[{...replacement,uid:'unapproved'}]}),false);
 assert.equal(await reload.dispatch({...h.plan,maxAttempts:3,jobs:[replacement]}),true);
 const newJob=reload.state().jobs.find(j=>j.uid==='v');assert.equal(newJob.priorAttempts,1);assert.equal(newJob.attemptCap,2);assert.equal(reload.daily('date').refunded,75);
 assert.equal(reload.daily('date').replacements.length,0);
});

test('暂停发生于原生调用返还前：持锁至本笔对账结束，避免其他任务抢跑',async()=>{
 const h=fixture();let start,finish;
 const called=new Promise(r=>{start=r;});
 const t=T.create({...h.deps,act:async r=>{const value=h.deps.act(r);start();await new Promise(resolve=>{finish=resolve;});return value;}});
 assert.equal(await t.start(h.plan),true);
 const pulse=t.pulse();await called;
 assert.equal(h.held(),true);
 await t.pause();
 assert.equal(h.held(),true,'原生回执仍在途，暂停不提前释放操作锁');
 finish();await pulse;
 assert.equal(h.held(),false);
 await t.pulse();
 assert.equal(h.calls.filter(([kind])=>kind==='post').length,1);
 assert.equal(h.calls.some(([kind])=>kind==='advance'),false);
});

test('交换只读恢复短暂失联返回待重试，而非无记录；恢复旧手动订单不提交新单',async()=>{
 const h=fixture();await h.session.start(h.plan);for(let i=0;i<3;i++)await h.session.pulse();
 const original=h.record(),before=h.calls.filter(x=>x[0]==='post').length;
 let reads=0;const restored=T.create({...h.deps,manualOnly:true,actor:'new-page',load:()=>{if(++reads===1)throw Error('暂时不可用');return h.record();}});
 assert.equal(await restored.restore('account'),null);assert.equal(restored.state().scope,null);assert.deepEqual(h.record(),original);
 assert.equal(await restored.restore('account'),true);await restored.pulse();
 assert.equal(h.calls.filter(x=>x[0]==='post').length,before);assert.equal(restored.state().counts.open,1);
});
