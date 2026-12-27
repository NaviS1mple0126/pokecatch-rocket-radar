const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./helpers.cjs');
function make(){
 let advance=0,openReply=null;
 const c=load();
 for(const f of ['trade-plan.js','trade-auto-ui.js','trade-plan-ui.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
 const api=c.PCG_TRADE_AUTO_UI;
 const html=c.PCG_TRADE_PLAN_UI.markup();
 const els=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',innerHTML:'',textContent:'',checked:false,disabled:false,hidden:false}]));
 const get=id=>els.get('pc-trade-'+id),at=Date.now(),scope='1:2|all',day='2026-12-25';
 get('attempts').value='3';
 const a={uid:'a',id:10,shiny:true},b={uid:'b',id:10,shiny:true};
 const step={offerId:'world-a',uid:'a',give:10,want:1,receive:1,tier:0,fee:75000,level:10,walletKey:'all',region:'kanto',copyCount:2};
 const source={scope,day,resetAt:at+100000,complete:true,mode:'world',stock:{mons:[a,b],dex:{10:{shiny:1},11:{shiny:1},12:{shiny:1}}},targets:[],offers:[],wallets:{all:100000},quotas:[{tier:0,available:1}],slots:0};
 const s={scope,day,resetAt:source.resetAt,ready:true,boardReady:true,board:[step],wallets:{all:100000},quotas:source.quotas,offers:[],slots:0};
 let started=[],opened=[],renderCount=0,paused=0,restored=0,state={phase:'off',scope:null},status=s;
 const session={state:()=>state,restore:async()=>{restored++;},start:async p=>{started.push(p);state={scope,active:true,phase:'running',text:'已开始',counts:{total:1,success:0,open:0},fees:{success:0,loss:0,locked:0,refunded:0},jobs:p.jobs};},pause:async()=>{paused++;state={...state,active:false,phase:'paused'};},pulse:async()=>{}};
 const bind=api.bind(id=>els.get(id),{session,readPlan:()=>source,readStatus:()=>status,readFresh:()=>source,open:scope=>{opened.push(scope);return openReply;},visible:()=>true,clock:()=>at+advance,refresh:()=>{renderCount++;}});
 return {c,api,html,get,bind,s,source,session,started,opened,paused:()=>paused,restored:()=>restored,renderCount:()=>renderCount,setStatus:x=>{status=x;},advance:ms=>{advance+=ms;},openReply:x=>{openReply=x;}};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
test('真实市场即时单满挂单位仍可一键授权，默认没有主动撤单损失',async()=>{
 const h=make();h.bind.render();await settle();
 assert.match(h.get('auto-plan').innerHTML,/即时交换/);assert.match(h.get('auto-summary').innerHTML,/75,000/);
 assert.equal(h.get('start').disabled,false);
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,1);const p=h.started[0];
 assert.equal(p.jobs[0].uid,'a');assert.equal(p.jobs[0].offerId,'world-a');assert.equal(p.maxCost,75000);assert.equal(p.maxLoss,0);assert.equal(p.maxAttempts,1);assert.equal(p.allowCancel,false);
 assert.match(h.get('job').innerHTML,/额外损失/);assert.equal(h.get('pause').disabled,false);
 h.get('pause').onclick({isTrusted:true});await settle();assert.equal(h.paused(),1);
});
test('未读取真实闪光市场不推荐、明确提供打开市场入口；实时更换订单不得替用户确认',async()=>{
 const h=make();h.setStatus({...h.s,boardReady:false,board:[]});h.bind.render();await settle();
 assert.equal(h.get('start').disabled,true);assert.match(h.get('auto-summary').innerHTML,/扫描原生市场/);
 h.get('open-native').onclick({isTrusted:true});assert.equal(h.opened.length,1);
 h.setStatus(h.s);h.bind.render();await settle();h.get('start').onpointerdown({button:0});
 h.setStatus({...h.s,board:[{...h.s.board[0],offerId:'world-other'}]});h.bind.render();
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,0);
});
test('核实的总费用与额外损失分别展示，未知余额不冒充零；提速只在原生支持时开放',async()=>{
 const h=make();h.bind.render();await settle();assert.equal(h.get('speed').disabled,true);
 h.setStatus({...h.s,withdrawSupported:true});h.get('speed').checked=true;h.get('loss').value='50000';h.get('budget').value='125000';h.bind.render();
 assert.equal(h.get('speed').disabled,false);await h.get('start').onclick({isTrusted:true});
 assert.equal(h.started[0].maxCost,125000);assert.equal(h.started[0].maxLoss,0);assert.equal(h.started[0].allowCancel,false);
 const out=h.api.jobMarkup({scope:'x',counts:{total:2,success:1},fees:{success:75000,loss:150000,locked:75000,refunded:75000},text:'已核实'});
 assert.match(out,/150,000/);assert.match(out,/挂单占用/);assert.match(out,/已退费/);
});

test('单独授权推荐挂单，不能混入即时计划；费用说明收起且主按钮在列表前',async()=>{
 const h=make();h.source.slots=1;h.source.targets=[{want:1,tier:0,options:[{...h.s.board[0],offerId:undefined,demandMinutes:15}]}];
 h.setStatus({...h.s,slots:1,boardReady:false,board:[],ready:false,reason:'等待游戏结算'});h.bind.render();await settle();
 assert.match(h.get('advice').innerHTML,/挂单/);assert.equal(h.get('start').disabled,true);
 assert.ok(h.html.indexOf('pc-trade-start')<h.html.indexOf('pc-trade-auto-plan'));assert.match(h.html,/高级设置/);
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,0);
 assert.equal(h.get('post-start').disabled,false);await h.get('post-start').onclick({isTrusted:true});assert.equal(h.started.length,1);assert.ok(h.started[0].jobs.every(x=>x.kind==='post'));assert.equal(h.started[0].maxAttempts,3);
});

test('市场需求或其他展示信息变化不会使相同UID、目标和费用的一键执行失效',async()=>{
 const h=make();h.source.slots=1;const option={...h.s.board[0],offerId:undefined,demandMinutes:15};h.source.targets=[{want:1,tier:0,options:[option]}];
 h.setStatus({...h.s,slots:1});h.bind.render();await settle();h.get('start').onpointerdown({button:0});option.demandMinutes=16;
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,1);
});

test('面板隐藏：空闲只读取账号身份，已有挂单仍由事务跟进但不重复扫描市场',async()=>{
 const h=make(),els=new Map([...h.html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',innerHTML:'',textContent:'',checked:false,disabled:false,hidden:false}]));
 let now=1000,visible=false,state={scope:null,active:false,counts:{open:0}},scope='x',reads=0,restores=0,pulses=0;
 const session={state:()=>state,restore:async v=>{restores++;state={...state,scope:v};},pulse:async()=>{pulses++;}};
 const ui=h.api.bind(id=>els.get(id),{session,readPlan:()=>null,readStatus:()=>{reads++;return {scope};},scopeRead:()=>scope,visible:()=>visible,clock:()=>now});
 ui.tick();await settle();assert.equal(restores,1);assert.equal(reads,0);
 for(let i=0;i<4;i++){now+=1000;ui.tick();await settle();}
 assert.equal(reads,0);assert.equal(pulses,0);
 state={...state,counts:{open:1}};now+=1000;ui.tick();await settle();assert.equal(pulses,1);assert.equal(reads,0);
 scope='y';now+=1000;ui.tick();await settle();assert.equal(restores,2);assert.equal(reads,0);
 visible=true;now+=1000;ui.tick();await settle();assert.equal(reads,1);assert.equal(pulses,2);
});

test('省时挂单默认关闭，仅主动启用推荐挂单增加可自定义损失预算；自定义总额不被扩大',async()=>{
 for(const budget of ['', '100000', '600000']){
  const h=make();h.source.slots=1;h.source.targets=[{want:1,tier:0,options:[{...h.s.board[0],offerId:undefined,demandMinutes:15}]}];
  h.setStatus({...h.s,slots:1,withdrawSupported:true});h.bind.render();await settle();
  assert.equal(h.get('speed').checked,false);assert.equal(h.get('speed').disabled,false);
  h.get('speed').checked=true;h.get('budget').value=budget;h.get('loss').value=budget==='600000'?'400000':'150000';h.bind.render();
  await h.get('post-start').onclick({isTrusted:true});const p=h.started[0];
  assert.equal(p.speedMode,true);assert.equal(p.allowCancel,true);assert.equal(p.maxLoss,budget==='600000'?400000:150000);assert.equal(p.maxCost,budget?Number(budget):225000);
 }
});

test('三个开关常驻，设置和手动操作默认收起，核实额度后只显示一条提示',async()=>{
 const h=make(),get=h.get;
 assert.equal((h.html.match(/role="switch"/g)||[]).length,3);
 assert.match(h.html,/id="pc-trade-settings" hidden/);assert.ok(h.html.indexOf('id="pc-trade-mode-post"')<h.html.indexOf('id="pc-trade-timing"')&&h.html.indexOf('id="pc-trade-timing"')<h.html.indexOf('id="pc-trade-speed"'));
 assert.match(h.html,/id="pc-trade-once">/);
 assert.match(h.html,/class="pc-trade-offer-box">/);
 get('settings').hidden=true;
 get('config').setAttribute=(k,v)=>{get('config')[k]=v;};
 get('config').onclick();assert.equal(get('settings').hidden,false);
 get('config').onclick();assert.equal(get('config')['aria-expanded'],'false');
 h.bind.render();await settle();
 assert.equal(get('pause').hidden,true);
 assert.equal(get('mode-post-state').hidden,true);
 assert.match(get('counts').textContent,/即时 1 笔/);
 h.setStatus({...h.s,quotas:[5,2,1].map(cap=>({cap,used:cap,available:0}))});
 h.bind.render();assert.equal(get('once').hidden,true);
 assert.match(get('notice').textContent,/额度已用尽/);
 h.setStatus(h.s);h.bind.render();assert.equal(get('once').hidden,false);
});

test('本批记录与今日费用分开，暂停可见，异常无需展开，跨账号清除统计',async()=>{
 const h=make(),get=h.get;
 h.session.daily=()=>({success:225000,loss:150000});
 h.bind.render();await settle();
 await get('start').onclick({isTrusted:true});
 assert.equal(get('pause').hidden,false);
 assert.equal(get('history').hidden,false);
 assert.match(get('daily').innerHTML,/225,000/);
 assert.doesNotMatch(get('job').innerHTML,/225,000/);
 const record=h.session.state();
 h.session.state=()=>({...record,active:false,day:h.s.day,resumeAvailable:true});
 h.bind.render();assert.equal(get('start').hidden,false);assert.equal(get('pause').hidden,true);
 assert.match(get('start').textContent,/继续/);
 h.session.state=()=>({...record,blocked:'交易记录核对失败'});
 h.bind.render();assert.match(get('notice').textContent,/核对失败/);
 h.setStatus({...h.s,scope:'another'});h.bind.render();
 assert.equal(get('daily').hidden,true);assert.equal(get('history').hidden,true);
});

test('智能择时刷新读回本账号等待起点；切换账号不继承他人的等待上限或授权',async()=>{
 const h=make(),time=Date.UTC(2026,11,25,11,55),hour=Math.floor(time/3600000)*3600000,day='2026-12-25',makes=(i,l)=>({start:hour+i*3600000,level:l,speed:[.6,1,1.6,2.5][l]});
 const cfg={v:1,post:true,accept:false,speed:false,attempts:1,budget:null,loss:150000};
 const market={...makes(0,0),end:hour+3600000,future:[3,3,3,0,0,0].map((l,i)=>makes(i+1,l)),listing:{verified:true,life:180,jitter:.2,tick:[0,20,8,12],min:[3,3,3,12],slow:[3,3,3,12],first:[0,.06,.13,.8],floor:[0,.009,.009,.12],decay:.82,target:[180,180,90,120],after:.25}};
 const anchors=new Map([['accountA',{day,at:time-91*60000}]]),issued=[];
 let scope='accountB',at=time,state={scope:null},failWaitRead=false,failWaitWrite=false;
 const snapshot=()=>({...h.source,now:at,scope,day,resetAt:time+9*3600000,slots:1,market,targets:[{want:1,tier:0,options:[{...h.s.board[0],offerId:undefined,demandMinutes:20,demand:1}]}]});
 const native=()=>({...h.s,now:at,scope,day,resetAt:time+9*3600000,withdrawSupported:false,slots:1,board:[],ready:true});
 const binds=()=>h.api.bind(id=>h.get(id.slice('pc-trade-'.length)),{session:{state:()=>state,restore:async s=>{state={scope:s};return true;},pulse:async()=>{},daily:()=>({keys:[],net:0,loss:0,success:0}),dispatch:async j=>{issued.push(j.scope);return true;}},prefs:{read:async()=>cfg,use(){}},waitStore:{read:async k=>{if(failWaitRead)throw Error('unavailable');return anchors.get(k);},write:async(k,x)=>{if(failWaitWrite)throw Error('unavailable');anchors.set(k,x);}},scopeRead:()=>scope,readPlan:snapshot,readFresh:snapshot,readStatus:native,clock:()=>at});
 async function run(){const ui=binds();ui.render();await settle();ui.tick();await settle();await settle();}
 await run();assert.deepEqual(issued,[]);assert.equal(anchors.get('accountB').at,time);
 await run();assert.deepEqual(issued,[]);assert.equal(anchors.get('accountB').at,time);
 scope='accountA';at+=2000;await run();assert.deepEqual(issued,['accountA']);assert.equal(anchors.get('accountA'),null);assert.equal(anchors.get('accountB').at,time);
 scope='accountC';failWaitRead=true;await run();assert.equal(issued.at(-1),'accountC');
 scope='accountD';failWaitRead=false;failWaitWrite=true;await run();assert.equal(issued.at(-1),'accountD');
});

test('扫描按钮在市场状态暂时缺失时仍向已核实账号请求打开市场，而不静默取消',async()=>{
 const h=make();h.setStatus(null);h.source.complete=false;h.bind.render();await settle();
 assert.equal(h.get('open-native').disabled,false);h.get('open-native').onclick({isTrusted:true});
 assert.deepEqual(h.opened,[h.source.scope]);assert.match(h.get('auto-summary').innerHTML,/扫描|市场|库存/);
 assert.equal(h.started.length,0,'扫描从不自动授权交换');
 h.source.complete=true;h.setStatus(h.s);h.bind.render();await settle();
 assert.ok(h.renderCount()>0,'市场就绪后立即重读方案而不是等待旧缓存过期');
 assert.equal(h.get('start').disabled,false);assert.match(h.get('auto-summary').innerHTML,/可立即交换/);
});

test('NPC 扫描十秒内明确结束，已打开市场不反复点击，推荐挂单独立展示',async()=>{
 const h=make();h.source.slots=1;h.source.targets=[{want:1,tier:0,options:[{...h.s.board[0],offerId:undefined,demandMinutes:15}]}];
 h.setStatus({...h.s,slots:1,boardReady:false,board:[],boardReason:'原生 NPC 订单读取异常'});
 h.openReply({called:true,phase:'opened'});h.bind.render();await settle();
 h.get('open-native').onclick({isTrusted:true});assert.match(h.get('auto-summary').innerHTML,/剩余 10 秒.*读取异常/);
 assert.match(h.get('post-summary').textContent,/预计/);
 h.advance(5000);h.bind.render();assert.match(h.get('auto-summary').innerHTML,/剩余 5 秒/);assert.equal(h.opened.length,1);
 h.advance(5000);h.bind.render();assert.match(h.get('auto-summary').innerHTML,/扫描超时.*读取异常/);assert.equal(h.opened.length,1);
 h.advance(15000);h.bind.render();assert.match(h.get('auto-summary').innerHTML,/扫描超时/);assert.equal(h.get('start').disabled,true);
 h.setStatus({...h.s,slots:1});h.bind.render();assert.match(h.get('auto-summary').innerHTML,/可立即交换/);
});

test('全局交换资格缺失只显示一次诊断，不扫描、不新授权；已读空市场与单笔异常分开',async()=>{
 const h=make();h.source.complete=false;h.source.reason='交换接口未核实（9cd34683c1 · Game.questTrade），暂停新交易';
 h.setStatus({...h.s,ready:false,boardReady:false,board:[],interfaceIssue:['Game.questTrade']});h.bind.render();await settle();
 assert.match(h.get('notice').textContent,/9cd34683c1.*Game.questTrade/);
 assert.equal(h.get('open-native').hidden,true);assert.equal(h.get('start').disabled,true);assert.equal(h.get('post-start').disabled,true);
 assert.doesNotMatch(h.get('auto-summary').innerHTML,/Game.questTrade/);assert.doesNotMatch(h.get('post-summary').textContent,/Game.questTrade/);
 h.get('open-native').onclick({isTrusted:true});assert.deepEqual(h.opened,[]);assert.deepEqual(h.started,[]);
 h.source.complete=true;h.source.reason=null;h.setStatus({...h.s,boardReady:true,board:[],boardState:'empty'});h.bind.render();
 assert.match(h.get('auto-summary').innerHTML,/暂无匹配的 NPC 订单/);assert.equal(h.get('open-native').hidden,true);
 h.setStatus({...h.s,boardReady:false,board:[],boardState:'partial',boardReason:'部分原生 NPC 订单报价读取异常'});h.bind.render();
 assert.match(h.get('auto-summary').innerHTML,/部分原生 NPC 订单报价读取异常/);assert.equal(h.get('open-native').hidden,true);assert.equal(h.get('start').disabled,true);
});

test('中需求付费复核可放行，但零收益、未知行情、低需求或更优安全替代单都不付费',()=>{
 const h=make(),t=Date.UTC(2026,11,25,12),hour=3600000,row=i=>({start:t+i*hour,level:1,speed:1}),market={...row(0),future:Array.from({length:6},(_,i)=>row(i+1)),listing:{verified:true,life:180,jitter:.2,tick:[0,20,8,12],min:[3,3,3,12],slow:[3,3,3,12],first:[0,.06,.13,.8],floor:[0,.009,.009,.12],target:[180,180,90,120],after:.25,decay:.82}};
 const order={id:'old-order',uid:'sent',give:19,want:1,receive:1,shiny:true,world:true,demand:2,fee:75000,tier:0,walletKey:'all'},job={...order,kind:'post',recurring:true};
 const s={...h.s,slots:0,now:t+1000,offers:[order]},project={...h.source,slots:1,now:t+1000,market,review:{orderId:order.id,demand:2,demandMinutes:2,matchSure:false}};
 const plan=q=>q.benefitOnly?{...project,benefitOnly:true}:project;
 const ctx={remaining:100000,keys:['p:1'],jobs:[]};
 assert.equal(h.api.reviewWithdraw(job,s,order.id,plan,ctx).ok,true);
 project.targets=[{want:1,tier:0,options:[{...h.s.board[0],offerId:undefined,demand:3,demandMinutes:1,matchSure:true}]}];
 assert.match(h.api.reviewWithdraw(job,s,order.id,plan,ctx).reason,/更优/);
 project.targets=[];project.market=null;assert.match(h.api.reviewWithdraw(job,s,order.id,plan,ctx).reason,/机会不足/);
 order.demand=1;assert.match(h.api.reviewWithdraw(job,s,order.id,plan,ctx).reason,/低需求/);
 project.stock.dex={...project.stock.dex,422:{shiny:1},423:{shiny:1}};const form={...job,receive:42201,want:42201};order.want=42201;
 assert.match(h.api.reviewWithdraw(form,s,order.id,plan,ctx).reason,/无属性/);
});

test('自动双开仍能就地继续同账号旧单次任务，不把暂停挂单报作执行中、不开新单',async()=>{
 const h=make(),{scope,day}=h.s,cfg={v:1,accept:true,post:true,speed:true,attempts:5,budget:null,loss:5000000,timing:'now'};
 let time=Date.now(),resumed=0,dispatched=0,scans=0;
 const st={scope,day,resumeAvailable:true,active:false,jobs:[{kind:'post',state:'queued',uid:'a',tries:[]}]};
 const n={...h.s,slots:3,quotas:[{tier:0,available:3},{tier:1,available:2},{tier:2,available:0}]};
 const sess={state:()=>st,restore:async()=>true,daily:()=>({success:150000,loss:2475000,net:2625000,keys:[]}),pulse:async()=>{},dispatch:async()=>{dispatched++;},resume:async()=>{resumed++;st.active=true;st.resumeAvailable=false;return true;}};
 const ui=h.api.bind(id=>h.get(id.slice(9)),{session:sess,prefs:{read:async()=>cfg,use(){}},scopeRead:()=>scope,readPlan:()=>h.source,readFresh:()=>{scans++;return h.source;},readStatus:()=>n,clock:()=>time});
 ui.render();await settle();ui.tick();await settle();const btn=h.get('resume-once');
 for(const k of ['post','accept'])assert.match(h.get('mode-'+k+'-state').textContent,/原单次任务已暂停/);
 assert.equal(btn.hidden,false);assert.equal(scans,0);assert.equal(dispatched,0);assert.equal(resumed,0);
 await btn.onclick({isTrusted:false});assert.equal(resumed,0);
 st.pending={index:0};await btn.onclick({isTrusted:true});assert.equal(resumed,0);assert.equal(btn.hidden,true);
 st.pending=null;ui.render();await btn.onclick({isTrusted:true});assert.equal(resumed,1);assert.equal(btn.hidden,true);assert.equal(h.get('pause').hidden,false);
});

test('交换执行证明变更时立即清除旧推荐，不授权新单，恢复证明后重算',async()=>{
 const h=make();h.bind.render();await settle();assert.equal(h.get('start').disabled,false);
 h.setStatus({...h.s,executionReady:false});h.advance(1500);h.bind.render();await settle();
 assert.equal(h.get('start').disabled,true);assert.match(h.get('auto-summary').innerHTML,/新交换规则待核实/);
 await h.get('start').onclick({isTrusted:true});assert.deepEqual(h.started,[]);
 h.setStatus({...h.s,executionReady:true});h.advance(1500);h.bind.render();await settle();
 assert.equal(h.get('start').disabled,false);
});
