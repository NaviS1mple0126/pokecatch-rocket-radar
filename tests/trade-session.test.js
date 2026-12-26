const test=require('node:test'),assert=require('node:assert/strict'),T=require('../trade-session.js');
const copy=x=>JSON.parse(JSON.stringify(x));
const job={kind:'post',uid:'u',give:1,want:2,receive:2,tier:0,walletKey:'all',fee:75};
function fixture(kind='post'){
 let now=1000,record=null,held=false,allow=true,n=0,armed=false,reply=null;
 const s={scope:'account',day:'date',resetAt:100000,now,ready:true,slots:3,wallets:{all:900},quotas:[{tier:0,available:5}],trades:0,taken:[],owned:[{uid:'u',id:1,shiny:true,level:10}],offers:[{id:'manual',uid:'other',give:3,want:4,fee:75,walletKey:'all'}],receipts:[],phase:'idle'};
 const calls=[];
 const deps={now:()=>now,readNative:request=>{if(request)calls.push(['recover',copy(request)]);return {...copy(s),now};},load:()=>record&&copy(record),save:(_,v)=>{record=copy(v);},lock:()=>{assert.equal(held,false);held=true;return true;},unlock:()=>{assert.equal(held,true);held=false;},guard:own=>allow&&(own?held:!held),arm:r=>{armed=true;calls.push(['arm',r.scope]);return {called:true,scope:'account'};},disarm:()=>{armed=false;},
 act:r=>{
  assert.equal(held,true);assert.equal(armed,true);assert.equal(record.pending.phase,'sent');calls.push([r.kind,r.uid??null]);
  if(reply)return reply;
  if(r.kind==='advance'){const o={id:'owned-'+(++n),uid:'u',give:1,want:2,fee:75,walletKey:'all'};s.offers.push(o);s.owned=[];s.wallets.all-=75;s.phase='idle';return {called:true,phase:'submitted'};}
  s.phase='confirm';return {called:true,phase:'confirm'};
 }};
 const plan={scope:'account',day:'date',resetAt:100000,maxCost:75,maxLoss:0,maxAttempts:2,allowCancel:false,jobs:[kind==='post'?job:{...job,kind:'instant',offerId:'bid'}]};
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
 const next={...h.plan,maxAttempts:3,jobs:[{...job,uid:'v',give:3,want:5,receive:5}]};
 assert.equal(await h.session.start(next),true);
 assert.equal(h.record().jobs[0].attemptCap,1);assert.equal(h.record().jobs[1].attemptCap,3);
 h.settle('restored',75,true);await h.session.pulse();
 assert.equal(h.record().jobs[0].state,'failed','不能按第二批的3次重挂第一批');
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
