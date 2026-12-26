const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {load,root}=require('./helpers.cjs');
function make(){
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
 const bind=api.bind(id=>els.get(id),{session,readPlan:()=>source,readStatus:()=>status,readFresh:()=>source,open:scope=>opened.push(scope),visible:()=>true,clock:()=>at,refresh:()=>{renderCount++;}});
 return {c,api,html,get,bind,s,source,session,started,opened,paused:()=>paused,restored:()=>restored,renderCount:()=>renderCount,setStatus:x=>{status=x;}};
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
 assert.match(h.html,/id="pc-trade-settings" hidden/);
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
