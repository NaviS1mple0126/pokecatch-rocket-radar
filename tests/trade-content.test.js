// Real content entry plus native event bridge; synthetic game and extension storage only.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {boot}=require('./hud-selection-fixture.cjs'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const {install:installCatalogue}=require('./fixtures/trade-native-catalogue.cjs');
const flush=()=>new Promise(r=>setImmediate(r));
for(const mode of ['compat','instant','post','upgrade','legacy-unknown','legacy-bound','single-instant','single-post','single-stale-team','single-stale-dex','auto-switches','auto-zero-bonus','auto-benefit-changed','execution-unknown'])test('manifest + content Chrome 存储重排、模式 '+mode,async()=>{
 const speed=mode.startsWith('speed-'),singleton=mode.startsWith('single-'),postFirst=mode!=='instant'&&mode!=='single-instant',firstId=singleton?(postFirst?161:19):10,secondId=singleton?19:13,firstName=singleton?(postFirst?'尾立':'小拉达'):'绿毛虫',secondName=singleton?'小拉达':'独角虫';
 // 旧式市场/时钟合成 fixture 对应已审核 c66 规则；只有明确的未知旧单场景不授予新交易能力。
 const n=nurseryHarness(['legacy-unknown','execution-unknown'].includes(mode)?{build:'0123456789'}:{build:'c66a5bfb29'}),ns=n.namespace,g=ns.Game,s=n.get(),scope=s.trainer.since+':'+s.trainer.id+'|all';
 vm.runInContext(fs.readFileSync(require.resolve('../trade-native.js'),'utf8'),n.native);
 const m={uid:'trade-a',id:firstId,shiny:true,level:20,reg:'kanto'},backup={uid:'trade-b',id:10,shiny:true,level:40,reg:'kanto'};
 const second={uid:'trade-c',id:secondId,shiny:true,level:20,reg:'kanto'},secondBackup={uid:'trade-d',id:13,shiny:true,level:40,reg:'kanto'};
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(n.native.Date.now());
 n.set({...s,mons:singleton?(postFirst?[m,second]:[m]):postFirst?[m,backup,second,secondBackup]:[m,backup],team:[],pension:{...s.pension,mons:[],eggs:[]},under:{slots:[]},worldOuts:[],worldTaken:[],tradeLog:[],worldReset1912:1,worldDay:{d:day,ns:[0,0,0]},stats:{trades:0},money:200000,dex:{1:{n:1,caught:0},10:{n:1,shiny:1},11:{n:1,shiny:1},12:{n:1,shiny:1},13:{n:1,shiny:1},14:{n:1,shiny:1},15:{n:1,shiny:1},19:{n:1,shiny:1},20:{n:1,shiny:1},161:{n:1,shiny:1},162:{n:1,shiny:1},4:{n:1}}});
 const calls=[];let modal=null,selected=false,market=[],posting=false;
 const el=(props={})=>({isConnected:true,hidden:false,disabled:false,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
 const shiny=el(),species=title=>el({title,'.shiny-ico':[shiny]});
 const entry=el({click(){posting=true;calls.push('entry');modal=targetModal;}});
 const target=el({'.ot-box.get':[species('妙蛙种子')],click(){calls.push('target');modal=individual;}});
 const chosen=el({'.ot-box.give':[species(firstName)],'.ot-cell-l':[el({textContent:'Lv. 20'})],click(){calls.push('individual');modal=confirm;}});
 const final=el({textContent:'交换 · 75 000 ₽',click(){calls.push(posting?'post-confirm':'confirm');modal=null;const save=n.get();if(posting){const own=save.mons.find(x=>x.uid===m.uid);n.set({...save,money:save.money-75000,mons:save.mons.filter(x=>x.uid!==m.uid),worldOuts:[{id:'world-'+n.native.Date.now(),world:true,mon:own,want:1,paid:75000,day,expires:n.native.Date.now()+(speed?180*60000:600000),...(speed?{at:n.native.Date.now(),dem:mode==='speed-standing-mid'?2:1,sure:false,ready:0,tx:20,tp:0,tf:0,tr:.82,tt:180,ta:.25,t0:10}:{})}]});return;}n.set({...save,stats:{trades:1},money:save.money-75000,mons:[...save.mons.filter(x=>x.uid!==(postFirst?second.uid:m.uid)),{uid:'received',id:postFirst?4:1,shiny:true,level:20,reg:'kanto'}],worldTaken:[{id:'world-test-1'}]});}});
 const banner=id=>el({'.shiny-ico':[shiny],'.ot-bn-mon img.art':[el({getAttribute:()=>'/'+id})]});
 const group=el({dataset:{k:postFirst?'4:1':'1:1'},click(){posting=false;calls.push('group');selected=true;}});
 const tile=el({dataset:{oid:'world-test-1'},'.ot-box.get':[species(postFirst?'小火龙':'妙蛙种子')],'.ot-box.give':[el({classList:{contains:k=>k==='any'},'.shiny-ico':[shiny]})],click(){calls.push('tile');modal=individual;}});
 const targetModal=el({classList:{contains:k=>k==='ot-pickdlg'},'.ot-cell:not(.ot-wait):not(.ot-fav)':[target]});
 const chosen2=el({'.ot-box.give':[species(secondName)],'.ot-cell-l':[el({textContent:'Lv. 20'})],click(){calls.push('individual');modal=confirm;}});
 const individual=el({classList:{contains:k=>k==='ot-pickdlg'},get '.ot-cell:not(.ot-wait):not(.ot-fav)'(){return posting||!postFirst?[chosen]:[chosen2];}});
 const confirm=el({'.ot-bn-side.give':[banner(postFirst?secondId:firstId)],'.ot-bn-side.get':[banner(postFirst?4:1)],'.ot-box.get':[species('妙蛙种子')],'.ot-box.give':[species(firstName)],'button.primary':[final]});
 const withdraw=()=>{const o=n.get().worldOuts[0];if(!o)return [];return [el({dataset:{wd:o.id},click(){calls.push('withdraw');modal=el({'.ot-box.give':[species(firstName)],'button.danger':[el({click(){calls.push('withdraw-confirm');modal=null;const save=n.get();n.set({...save,worldOuts:[],mons:[...save.mons,o.mon],tradeLog:[...save.tradeLog,{at:n.native.Date.now(),tid:o.id,uid:m.uid,id:m.id,shiny:true,step:'world-withdraw'}]});}})]});}})];};
 n.document.querySelectorAll=sel=>sel.includes('[data-wd]')?withdraw():sel==='#modal-root.open > .modal.ot-dlg'||sel==='#modal-root.open'?(modal?[modal]:[]):sel.includes('.ot-sp[data-k]')?[group]:sel.includes('.ot-tile[data-oid]')?(selected?[tile]:[]):sel.includes('[data-ot-tab="1"].on')||sel.includes('#ot-offers')||sel.includes('.ot-box.get.add')?[entry]:[];
 n.document.querySelector=sel=>n.document.querySelectorAll(sel)[0]||null;
 ns.UI={...ns.UI,artSrc:id=>'/'+id};ns.App.current='road';ns.App.show=k=>{ns.App.current=k;calls.push('screen:'+k);};ns.CONFIG.WORLD_TRADE={ON:true,SHINY_ONLINE:true,OFFERS:postFirst?1:3,SHINY_OFFERS:postFirst?1:3};ns.STORY.REGIONS=[{open:true,dex:[1]}];ns.EVOLUTIONS={};
 Object.assign(g,{DEX:{1:{name:'妙蛙种子'},4:{name:'小火龙'},13:{name:'独角虫'},14:{name:'铁壳蛹'},15:{name:'大针蜂'},10:{name:'绿毛虫'},11:{name:'铁甲蛹'},12:{name:'巴大蝶'}},tierIndex:()=>0,questTrade:()=>true,shinyTradeOk:()=>true,normalCaught:id=>id===1||postFirst&&id===4,reached:()=>true,tradeBlock:()=>null,tradeFee:()=>150000,tradePreview:id=>({id,dup:false}),regOf:mon=>mon.reg,groupOf:()=>0,onSideWild:()=>true,regionOfDex:()=> 'kanto',walletMoney:()=>n.get().money});
 if(singleton){installCatalogue(ns);g.DEX[firstId].name=firstName;g.DEX[secondId].name=secondName;g.DEX[1].name='妙蛙种子';g.DEX[4].name='小火龙';}
 ns.WorldTrade={shinyDemand:()=>1,caps:()=>[5,2,1],tier:()=>0,moodLevel:()=>1,mood:()=>1,speed:()=>1,monScore:()=>1,delayMin:()=>10,board:()=>market};
 // chrome.storage serializes dictionaries independently of property insertion order.
 const ordered=v=>v===null||typeof v!=='object'?v:Array.isArray(v)?v.map(ordered):Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])]));
 const mem=new Map(),storage={async get(k){return {[k]:ordered(mem.get(k))}},async set(o){for(const [k,v]of Object.entries(o))mem.set(k,ordered(JSON.parse(JSON.stringify(v))));}};
 const h=boot({clock:true,storage,setup(ctx){for(const method of ['tradePlan','tradeStatus','tradeArm','tradeAct','tradeDisarm','liveScope'])ctx.PCG_NATIVE_NAVIGATION[method]=n.bridge[method];ctx.PCG_NATIVE_NAVIGATION.read=()=>ctx.PCG_SAVE.read();}});
 n.advance(h.ctx.Date.now()-n.native.Date.now());h.setSave(n.get());const get=id=>h.elements.get('pc-'+id);
 if(mode==='upgrade'||mode.startsWith('legacy-')){
 const native=n.bridge.tradeStatus(),job={kind:'post',uid:m.uid,give:10,want:1,receive:1,tier:0,fee:75000,walletKey:'0'};
 const plan={scope:native.scope,day:native.day,resetAt:native.resetAt,maxCost:75000,maxLoss:0,maxAttempts:2,allowCancel:false,jobs:[job]};
 const rec={v:1,id:'6.0.6-first-write',plan,jobs:[{...job,index:0,tries:[],state:'queued',attemptCap:2}],seq:0,active:true,pending:null};
 if(mode.startsWith('legacy-'))rec.pending={phase:'sent',id:'old:1',index:0,kind:'post',action:1,at:n.native.Date.now(),beforeOwned:[m.uid,backup.uid,second.uid,secondBackup.uid],beforeTaken:[],beforeTrades:0,level:20,receive:1,beforeIds:[],walletBefore:275000};
 if(mode==='legacy-bound'){
  const posted=n.native.Date.now(),tid='world-'+posted;ns.WorldTrade.trainerFor=()=>({name:'Trading partner'});
  n.set({...n.get(),mons:[backup,second,secondBackup,{uid:'real-received',id:1,shiny:true,level:20,ot:'Trading partner',reg:'kanto',caughtAt:posted}],
    stats:{trades:1},tradeLog:[{at:posted,uid:m.uid,id:m.id,tid,shiny:true,level:20,step:'world-done'}]});h.setSave(n.get());
 }
 mem.set('pcg.trade.'+(mode==='upgrade'?'instant':'session')+'.v1:'+encodeURIComponent(native.scope),ordered(rec));
 }
 if(mode==='compat'){
  delete g.normalCaught;
  market=[{id:'world-test-1',fake:true,world:true,give_shiny:true,give_id:1,want_id:10,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
  const plan=n.bridge.tradePlan();
  assert.equal(plan.complete,true);assert.ok(plan.targets.some(t=>t.want===1));
  assert.ok(n.bridge.tradeStatus().board.length>0);
  for(const row of [{shiny:1,n:0},{shiny:1},{n:'1'}]){
   n.set({...n.get(),dex:{...n.get().dex,1:row}});
   assert.equal(n.bridge.tradeStatus().board.length,0);
   assert.ok(!n.bridge.tradePlan().targets.some(t=>t.want===1));
  }
  // Real bundle has no normalCaught method. The exact registered form is not interchangeable.
  n.set({...n.get(),dex:{...n.get().dex,1:{n:0,shiny:1},4:{n:1}}});
  assert.equal(n.bridge.tradeStatus().board.length,0);
  n.set({...n.get(),dex:{...n.get().dex,1:{n:1},4:{n:1}}});
  const preview=g.tradePreview;g.tradePreview=id=>{if(id===1)throw Error('single native quote');return preview(id);};
  const partial=n.bridge.tradePlan();assert.equal(partial.complete,true);assert.ok(partial.quoteFailures>0);assert.ok(partial.targets.some(x=>x.want===4));assert.ok(!partial.targets.some(x=>x.want===1));
  g.tradePreview=preview;
  market=[];const empty=n.bridge.tradeStatus();assert.equal(empty.boardReady,true);assert.equal(empty.boardState,'empty');assert.equal(empty.board.length,0);
  delete g.questTrade;const unsupported=n.bridge.tradeStatus();assert.equal(unsupported.ready,false);assert.ok(unsupported.interfaceIssue.includes('Game.questTrade'));assert.match(n.bridge.tradePlan().reason,/交换接口未核实/);
  assert.deepEqual(calls,[]);return;
 }
 const next=async()=>{h.advance(1100);n.advance(1100);h.setSave(n.get());h.tick();await flush();await flush();};
 // 上一版保留的托管设置不得在新界面恢复授权。
 if(mode==='auto-switches')mem.set('pcg.trade.switches.v1:'+encodeURIComponent(scope),{v:1,accept:true,post:true,speed:true,loss:150000,budget:null,attempts:20,timing:'now'});
 get('auto-track').onchange({target:{checked:false}});await next();get('launcher').onclick();get('subtab-trade').onclick();await next();await next();
 assert.equal(get('trade-mode-post'),undefined);assert.equal(get('trade-mode-accept'),undefined);assert.equal(get('trade-speed'),undefined);
 if(mode==='execution-unknown'){
  const status=n.bridge.tradeStatus();assert.equal(status.executionReady,false);assert.equal(status.ready,true);
  for(let i=0;i<10;i++)await next();
  assert.equal(get('trade-start').disabled,true);assert.ok(!calls.includes('confirm')&&!calls.includes('post-confirm')&&!calls.includes('entry'));
  assert.equal(n.get().money,200000);return;
 }
 if(mode==='auto-zero-bonus'){
  g.DEX[42201]={name:'无壳海兔（东海形态）'};g.DEX[422]={name:'无壳海兔'};g.DEX[423]={name:'海兔兽'};g.normalCaught=id=>id===42201;ns.STORY.REGIONS=[{open:true,dex:[42201]}];
  n.set({...n.get(),dex:{...n.get().dex,422:{n:1,shiny:1},423:{n:1,shiny:1},42201:{n:1}}});await next();get('trade-refresh').onclick();await next();
  assert.equal(get('trade-start').disabled,true);assert.doesNotMatch(get('trade-auto-plan').innerHTML,/无壳海兔/);
  market=[{id:'world-form-only',fake:true,world:true,give_shiny:true,give_id:42201,want_id:firstId,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
  for(let i=0;i<15;i++)await next();assert.ok(!calls.includes('post-confirm')&&!calls.includes('confirm'));assert.equal(n.get().money,200000);return;
 }
 if(mode==='legacy-bound'){for(let i=0;i<8;i++)await next();assert.deepEqual(calls,[]);assert.match(get('trade-job').innerHTML,/已成交 1/);return;}
 if(mode==='legacy-unknown'){for(let i=0;i<8;i++)await next();assert.deepEqual(calls,[]);assert.equal(get('trade-start').disabled,true);assert.match(get('trade-notice').textContent,/原生|核实|确认/);return;}
 if(mode==='upgrade'||mode==='auto-switches'){
  for(let i=0;i<20;i++)await next();assert.deepEqual(calls,[]);assert.equal(n.get().money,200000);
  if(mode==='upgrade'){const r=mem.get('pcg.trade.instant.v1:'+encodeURIComponent(scope));assert.equal(r.active,false);assert.equal(r.jobs[0].state,'failed');}
  if(mode==='auto-switches'){get('launcher').onclick();for(let i=0;i<20;i++)await next();assert.deepEqual(calls,[]);}
  return;
 }
 if(postFirst){
  assert.match(get('trade-auto-plan').innerHTML,/挂单/);if(singleton)assert.match(get('trade-auto-plan').innerHTML,/低价值单闪/);
  assert.equal(get('trade-start').disabled,false,get('trade-auto-summary').innerHTML);await get('trade-start').onclick({isTrusted:true});
  if(mode.startsWith('single-stale')||mode==='auto-benefit-changed'){
   for(let i=0;i<12&&!calls.includes('individual');i++)await next();assert.ok(calls.includes('individual'),JSON.stringify(calls)+' '+get('trade-job').innerHTML);
   const current=n.get();
   if(mode.endsWith('team'))n.set({...current,team:[m.uid]});
   else if(mode.endsWith('dex'))n.set({...current,dex:{...current.dex,[firstId+1]:{n:0,shiny:0}}});
   else n.set({...current,dex:{...current.dex,1:{n:1,shiny:1},2:{n:1,shiny:1},3:{n:1,shiny:1}}});
   await next();for(let i=0;i<10;i++)await next();assert.equal(calls.filter(x=>x==='post-confirm').length,0);assert.equal(n.get().money,200000);return;
  }
  for(let i=0;i<18&&!calls.includes('post-confirm');i++)await next();await next();await next();
  assert.equal(n.get().worldOuts.length,1,get('trade-job').innerHTML);assert.equal(calls.filter(x=>x==='post-confirm').length,1);
  // 真实退款后不得自动重挂；下一单必须由玩家重新应用。
  const order=n.get().worldOuts[0],save=n.get();
  n.set({...save,money:save.money+75000,mons:[...save.mons,order.mon],worldOuts:[],tradeLog:[{at:n.native.Date.now(),tid:order.id,uid:m.uid,id:m.id,shiny:true,step:'world-back'}]});
  for(let i=0;i<22;i++)await next();assert.equal(calls.filter(x=>x==='post-confirm').length,1);assert.equal(n.get().worldOuts.length,0);assert.equal(n.get().money,200000);assert.ok(!calls.includes('withdraw'));
  return;
 }
 market=[{id:'world-test-1',fake:true,world:true,give_shiny:true,give_id:1,want_id:0,have:[1],min:0,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
 await next();get('trade-refresh').onclick();await next();assert.equal(get('trade-start').disabled,false,get('trade-auto-summary').innerHTML);if(singleton)assert.match(get('trade-auto-plan').innerHTML,/低价值单闪/);
 await get('trade-start').onclick({isTrusted:true});for(let i=0;i<20&&!calls.includes('confirm');i++)await next();
 assert.deepEqual(calls,['screen:trade','group','tile','individual','confirm'],get('trade-job').innerHTML);await next();await next();
 assert.equal(n.get().money,125000);assert.equal(n.get().worldOuts.length,0);assert.match(get('trade-job').innerHTML,/已成交 1/);assert.deepEqual(n.calls,[]);
});
