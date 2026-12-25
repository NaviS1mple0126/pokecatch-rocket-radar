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
