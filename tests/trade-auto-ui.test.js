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
test('推荐显示确切成本与初始阶段；用户点击才应用，单次、不自动重挂撤单',async()=>{
 const h=make();h.bind.render();await settle();
 assert.match(h.get('auto-plan').innerHTML,/即时交换/);assert.match(h.get('auto-summary').innerHTML,/75,000/);
 assert.match(h.html,/一键应用推荐/);assert.doesNotMatch(h.html,/role="switch"|自动托管|省时挂单|挂单最多尝试/);
 for(let i=0;i<6;i++){h.advance(1100);h.bind.tick();await settle();}
 assert.equal(h.started.length,0);assert.equal(h.get('start').disabled,false);
 await h.get('start').onclick({isTrusted:false});assert.equal(h.started.length,0);
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,1);const p=h.started[0];
 assert.equal(p.jobs[0].uid,'a');assert.equal(p.jobs[0].offerId,'world-a');assert.equal(p.maxCost,75000);assert.equal(p.maxLoss,0);assert.equal(p.maxAttempts,1);assert.equal(p.allowCancel,false);
 assert.equal(h.get('pause').disabled,false);await h.get('pause').onclick({isTrusted:true});assert.equal(h.paused(),1);
});
test('市场未读取给扫描入口，换单发生在点击之前不能沿用旧授权',async()=>{
 const h=make();h.setStatus({...h.s,boardReady:false,board:[]});h.bind.render();await settle();
 assert.equal(h.get('start').disabled,true);assert.match(h.get('auto-summary').innerHTML,/扫描原生市场/);
 h.get('open-native').onclick({isTrusted:true});assert.equal(h.opened.length,1);
 h.setStatus(h.s);h.bind.render();await settle();h.get('start').onpointerdown({button:0});
 h.setStatus({...h.s,board:[{...h.s.board[0],offerId:'world-other'}]});h.bind.render();
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,0);
});
test('即时和挂单合并成同批且预算按实际费用，不重复占用同一 UID 或同族',async()=>{
 const h=make();h.source.slots=1;h.source.stock.mons.push({uid:'c',id:13,shiny:true},{uid:'d',id:13,shiny:true});
 Object.assign(h.source.stock.dex,{13:{shiny:1},14:{shiny:1},15:{shiny:1}});
 h.source.targets=[{want:4,tier:0,options:[{...h.s.board[0],uid:'c',give:13,receive:4,offerId:undefined,demandMinutes:15,demand:2}]}];
 h.source.quotas[0].available=2;h.source.wallets.all=200000;
 h.setStatus({...h.s,slots:1,wallets:{all:200000}});h.bind.render();await settle();
 assert.match(h.get('auto-plan').innerHTML,/即时交换/);assert.match(h.get('auto-plan').innerHTML,/挂单/);
 h.get('budget').value='150000';h.get('budget').oninput();
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,1);assert.equal(h.started[0].jobs.length,2);
 assert.equal(h.started[0].maxCost,150000);assert.equal(h.started[0].maxAttempts,1);
});
test('初始阶段且异色属性有增益才进入一键推荐，其他参考不提升为执行授权',async()=>{
 const h=make();h.source.slots=1;
 h.setStatus({...h.s,board:[{...h.s.board[0],want:2,receive:2}],slots:1});h.bind.render();await settle();
 assert.equal(h.get('start').disabled,true);assert.match(h.get('auto-summary').innerHTML,/初始阶段/);
 h.setStatus({...h.s,board:[{...h.s.board[0],want:42201,receive:42201}],slots:1});Object.assign(h.source.stock.dex,{422:{shiny:1},423:{shiny:1}});
 h.bind.render();assert.equal(h.get('start').disabled,true);
});
test('面板隐藏：空闲只读取账号身份，已挂单只继续核验不扫描市场',async()=>{
 const h=make(),els=new Map([...h.html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',innerHTML:'',textContent:'',checked:false,disabled:false,hidden:false}]));
 let now=1000,visible=false,state={scope:null,active:false,counts:{open:0}},scope='1:2|all',reads=0,restores=0,pulses=0;
 const session={state:()=>state,restore:async v=>{restores++;state={...state,scope:v};},pulse:async()=>{pulses++;}};
 const ui=h.api.bind(id=>els.get(id),{session,readPlan:()=>null,readStatus:()=>{reads++;return {scope};},scopeRead:()=>scope,visible:()=>visible,clock:()=>now});
 ui.tick();await settle();assert.equal(restores,1);assert.equal(reads,0);
 for(let i=0;i<4;i++){now+=1000;ui.tick();await settle();}
 assert.equal(reads,0);assert.equal(pulses,0);
 state={...state,counts:{open:1}};now+=1000;ui.tick();await settle();assert.equal(pulses,1);assert.equal(reads,0);
 scope='1:3|all';now+=1000;ui.tick();await settle();assert.equal(restores,2);
 visible=true;state={...state,counts:{open:0}};now+=1000;ui.tick();await settle();assert.equal(reads,1);
});
test('原生规则未核实或费用超限不应用；恢复后由玩家重新点',async()=>{
 const h=make();h.setStatus({...h.s,executionReady:false});h.bind.render();await settle();
 assert.equal(h.get('start').disabled,true);await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,0);
 h.setStatus(h.s);h.bind.render();h.get('budget').value='70000';h.get('budget').oninput();assert.equal(h.get('start').disabled,true);
 h.get('budget').value='100000';h.get('budget').oninput();assert.equal(h.get('start').disabled,false);
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started[0].maxCost,75000);
});
test('已知实际费用与挂单占用分别展示，不把预计匹配当实际完成',()=>{
 const h=make(),out=h.api.jobMarkup({scope:'x',counts:{total:2,success:1},fees:{success:75000,loss:150000,locked:75000,refunded:75000},text:'已核实'});
 assert.match(out,/150,000/);assert.match(out,/挂单占用/);assert.match(out,/已退费/);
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


test('交易恢复协调暂不可用不永久锁住推荐，限频重试且不自动下单',async()=>{
 const h=make();let reads=0;h.session.restore=async()=>++reads===1?null:false;
 h.bind.render();await settle();assert.equal(h.get('start').disabled,true);assert.equal(reads,1);
 h.advance(1000);h.bind.tick();await settle();assert.equal(reads,1);
 h.advance(1000);h.bind.tick();await settle();assert.equal(reads,2);
 assert.equal(h.get('start').disabled,false);assert.equal(h.started.length,0);
});

test('应用入口直接显示本批数量和费用，明确点击成功后展开订单且停止后不自动追加',async()=>{
 const h=make(),start=h.session.start;h.session.start=async p=>{await start(p);return true;};h.bind.render();await settle();
 assert.match(h.get('start').textContent,/1 笔.*75,000 ₽/);
 assert.equal(h.started.length,0);assert.notEqual(h.get('history').open,true);
 await h.get('start').onclick({isTrusted:true});assert.equal(h.started.length,1);assert.equal(h.get('history').open,true);
 h.bind.render();await settle();assert.equal(h.started.length,1);
 await h.get('pause').onclick({isTrusted:true});h.bind.render();await settle();assert.equal(h.started.length,1);
});

test('推荐本批及安全暂停先于挂单和市场；对象、费用和手动参考仍有入口',()=>{
  const h=make(),pos=s=>h.html.indexOf(s);
  assert.ok(pos('id="pc-trade-pause"')<pos('id="pc-trade-offers"'));
  assert.ok(pos('id="pc-trade-auto-plan"')<pos('id="pc-trade-start"')&&pos('id="pc-trade-start"')<pos('id="pc-trade-offers"'));
  assert.ok(pos('id="pc-trade-offers"')<pos('id="pc-trade-summary"'));
  assert.match(h.html,/<details class="pc-trade-offer-box"><summary>我的挂单/);assert.match(h.html,/其他补图鉴方案/);
});
