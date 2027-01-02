'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../candy-planner.js'),S=require('../candy-session.js');
const scope='1000:1|all',uid='own',cp=x=>structuredClone(x),zeros=()=>Object.fromEntries(P.ITEMS.map(k=>[k,0]));
const input=()=>({scope,uid,policy:{bigFirst:true,rare:true},reserve:zeros()});
function quote(){const mon={uid,id:128,shiny:false,level:20,xp:3},stock={...zeros(),'exp-candy-s':10,[P.RARE]:4},use={...zeros(),'exp-candy-s':2,[P.RARE]:3};return {scope,uid,policy:input().policy,reserve:zeros(),before:{mon,stock},target:24,use};}
function fixture({q=quote(),result=null}={}){
 const data={},calls=[],storage={async get(k){return {[k]:cp(data[k])};},async set(v){Object.assign(data,cp(v));}};
 const record=()=>Object.values(data).find(x=>x?.v===3)??null;
 const session=S.create({storage,guard:()=>true,lock:()=>({}),unlock(){},planner:P});
 const after={scope,mon:{...q.before.mon,level:q.target,xp:0},stock:Object.fromEntries(P.ITEMS.map(k=>[k,q.before.stock[k]-q.use[k]]))};
 const api=(phase,arg)=>{calls.push(phase);if(phase==='Begin')return {available:true,ok:true,token:1};if(phase==='Step')return {available:true,ok:true,quote:cp(q)};if(phase==='Commit'){assert.deepEqual(record()?.quote,q,'真实调用前已持久化并回读完整原生报价');assert.deepEqual(arg.quote,q);return {available:true,called:true,pending:true};}if(phase==='Poll')return result??{available:true,called:true,ok:true,after,verifiedUse:q.use};if(phase==='Cancel')return {ok:true};};
 return {session,record,calls,q,api};
}
test('已确认插件目标、同UID和精确配方完全一致时原生MAX直接触发，成功核对后清旧记录',async()=>{
 const {session,record,calls,q,api}=fixture();let approvals=0;
 assert.equal(await session.runNative(input(),api,()=>{approvals++;return true;},{target:q.target,use:q.use,before:q.before}),true);
 assert.equal(approvals,0);assert.deepEqual(calls,['Begin','Step','Commit','Poll','Cancel']);assert.equal(record(),null);assert.equal(session.state().phase,'done');assert.deepEqual(session.state().spent,q.use);
});
test('原生Max与旧报价不符，明确新报价后才调用；取消不消耗、不遗留待核记录',async()=>{
 const {session,record,calls,q,api}=fixture();let approvals=0;
 assert.equal(await session.runNative(input(),api,x=>{approvals++;assert.deepEqual(x,q);return false;},{target:q.target-1,use:q.use,before:q.before}),false);
 assert.equal(approvals,1);assert.deepEqual(calls,['Begin','Step','Cancel']);assert.equal(record(),null);
});
test('原生UI无既有精确配方时只需确认实际完整新报价一次，持久意图优先于点击',async()=>{
 const {session,record,calls,q,api}=fixture();let approvals=0;
 assert.equal(await session.runNative(input(),api,x=>{approvals++;assert.deepEqual(x,q);return true;}),true);
 assert.equal(approvals,1);assert.equal(calls.filter(x=>x==='Commit').length,1);assert.equal(record(),null);
});
test('原生执行后本地回执失败保留v3完整记录，不会再次触发原生确认',async()=>{
 const {session,record,calls,q,api}=fixture({result:{available:true,called:true,ok:false,reason:'原生保存失败'}});
 assert.equal(await session.runNative(input(),api,()=>true),false);assert.deepEqual(record()?.quote,q);assert.equal(S.validRecord(record(),scope),true);
 assert.equal(await session.runNative(input(),api,()=>true),false);assert.equal(calls.filter(x=>x==='Commit').length,1);assert.equal(session.state().blocked.scope,scope);
});
test('原生报价拒绝不精确数量、超保留、错UID以及策略禁止的神奇糖',async()=>{
 const q=quote(),bad=[{...q,use:{...q.use,[P.RARE]:1000}},{...q,reserve:{...q.reserve,[P.RARE]:2}},{...q,uid:'other'},{...q,policy:{bigFirst:true,rare:false}}];
 for(const x of bad){assert.equal(S.validNativeQuote(x,scope),false);const {session,calls,api}=fixture({q:x});assert.equal(await session.runNative(input(),api,()=>true),false);assert.equal(calls.includes('Commit'),false);}
});
test('等待原生报价的新确认时暂停，原生调用未发出并清临时状态',async()=>{
 const {session,record,calls,api}=fixture();let ready;const seen=new Promise(r=>ready=r);
 const running=session.runNative(input(),api,()=>new Promise(()=>ready()));await seen;session.stop();assert.equal(await running,false);assert.equal(record(),null);assert.equal(calls.includes('Commit'),false);assert.equal(session.state().phase,'paused');
});

test('保持当前页：原生 MAX 的 MAIN 入口不得打开详情，授权在途也不能借弹窗确认',()=>{
 const fs=require('node:fs'),vm=require('node:vm');let opens=0;
 const ctx=vm.createContext({document:{addEventListener(){}},PCG_CANDY_PLANNER:P,PCG_PAGE_POLICY:{strict:()=>true}});
 vm.runInContext(fs.readFileSync(require.resolve('../candy-native-ui.js'),'utf8'),ctx);
 const a=ctx.PCG_CANDY_NATIVE_UI.create({openDetail:()=>opens++});
 for(const k of ['begin','step','commit']){const r=a[k]({});assert.equal(r.called,false);assert.match(r.reason,/保持当前页面/);}
 assert.equal(opens,0);
});

test('玩家编辑输入框时，旧原生详情兜底不打开任何窗口',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),focus={tagName:'INPUT',type:'search',value:'小火龙',selectionStart:1,selectionEnd:2};let opens=0;
 const ctx=vm.createContext({document:{activeElement:focus,addEventListener(){}},PCG_CANDY_PLANNER:P,PCG_PAGE_POLICY:{strict:()=>false}});
 for(const file of ['native-execution-compat.js','candy-native-ui.js'])vm.runInContext(fs.readFileSync(require.resolve('../'+file),'utf8'),ctx);
 const a=ctx.PCG_CANDY_NATIVE_UI.create({openDetail:()=>opens++});
 const r=a.begin({});assert.equal(r.called,false);assert.match(r.reason,/正在输入/);assert.equal(opens,0);assert.equal(focus.value,'小火龙');
});

test('两种全局模式下生产MAIN旧糖果详情命令都不可打开原生窗口，保留独立直接用糖',()=>{
 const {harness}=require('./native-navigation-harness.cjs'),h=harness({clock:true}),mon={uid:'pc-y',id:366,shiny:true,level:30};
 h.document.hasFocus=()=>true;h.set({...h.get(),mons:[mon],team:[]});h.namespace.Game.getMon=uid=>h.get().mons.find(m=>m.uid===uid);
 h.namespace.App={current:'adventure',show(name){this.current=name;h.calls.push(['show',name]);}};h.namespace.UI={monDetail(uid){h.calls.push(['detail',uid]);}};
 const t={...mon,scope:h.bridge.liveScope()};
 h.native.PCG_CANDY_NATIVE_UI={create({openDetail}){return {begin(req,c){return openDetail({...req,scope:t.scope,uid:t.uid,species:t.id,shiny:t.shiny},c);}};}};
 const ask=()=>h.bridge.candyUi('Begin',{input:{scope:t.scope,uid:t.uid}});
 assert.equal(ask().ok,false);assert.deepEqual(h.calls,[]);
 h.namespace.App.show('team');h.calls.length=0;
 assert.equal(ask().ok,false);assert.deepEqual(h.calls,[]);
 const original=h.document.querySelector;h.document.querySelector=q=>q==='#screen-team.active'?{isConnected:true}:original(q);
 for(const strict of [false,true]){h.native.PCG_PAGE_POLICY={strict:()=>strict};for(const phase of ['Begin','Step','Commit']){const reply=h.bridge.candyUi(phase,{input:{scope:t.scope,uid:t.uid},token:1});assert.equal(reply.ok,false,JSON.stringify(reply));assert.equal(reply.called,false);assert.match(reply.reason,/保持当前页面/);}assert.deepEqual(h.calls,[]);}
});
