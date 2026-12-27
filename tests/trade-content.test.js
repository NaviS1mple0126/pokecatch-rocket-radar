// Real content entry plus native event bridge; synthetic game and extension storage only.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {boot}=require('./hud-selection-fixture.cjs'),{nurseryHarness}=require('./native-navigation-harness.cjs');
const {install:installCatalogue}=require('./fixtures/trade-native-catalogue.cjs');
const flush=()=>new Promise(r=>setImmediate(r));
for(const mode of ['compat','instant','post','upgrade','legacy-unknown','legacy-bound','single-instant','single-post','single-stale-team','single-stale-dex','speed-post','speed-existing','speed-standing-retry','speed-standing-mid','auto-switches','timed-post','perf-post','attempts-setting','auto-zero-bonus','auto-benefit-changed','execution-unknown'])test('manifest + content Chrome 存储重排、模式 '+mode,async()=>{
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
 get('auto-track').onchange({target:{checked:false}});await next();get('launcher').onclick();get('subtab-trade').onclick();get('trade-attempts').value='2';get('trade-budget').value='';get('trade-loss').value='0';
 await next();get('trade-attempts').onchange();assert.equal(get('trade-start').disabled,true,get('trade-auto-summary').innerHTML);
 if(mode==='execution-unknown'){
  const status=n.bridge.tradeStatus();assert.equal(status.executionReady,false);assert.equal(status.ready,true);
  get('trade-mode-post').checked=true;await get('trade-mode-post').onchange({isTrusted:true});
  get('trade-mode-accept').checked=true;await get('trade-mode-accept').onchange({isTrusted:true});
  for(let i=0;i<10;i++)await next();
  assert.ok(!calls.includes('confirm')&&!calls.includes('post-confirm')&&!calls.includes('entry'));
  assert.equal(n.get().money,200000);assert.equal(n.get().worldOuts.length,0);return;
 }
 if(mode==='auto-zero-bonus'){
  g.DEX[42201]={name:'无壳海兔（东海形态）'};g.DEX[422]={name:'无壳海兔'};g.DEX[423]={name:'海兔兽'};g.normalCaught=id=>id===42201;ns.STORY.REGIONS=[{open:true,dex:[42201]}];
  n.set({...n.get(),dex:{...n.get().dex,422:{n:1,shiny:1},423:{n:1,shiny:1},42201:{n:1}}});await next();get('trade-refresh').onclick();await next();
  assert.match(get('trade-advice').innerHTML,/无壳海兔/);assert.match(get('trade-advice').innerHTML,/加成 \+0/);assert.equal(get('trade-post-start').disabled,false);
  get('trade-mode-post').checked=true;await get('trade-mode-post').onchange({isTrusted:true});get('trade-mode-accept').checked=true;await get('trade-mode-accept').onchange({isTrusted:true});
  market=[{id:'world-form-only',fake:true,world:true,give_shiny:true,give_id:42201,want_id:firstId,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
  for(let i=0;i<35;i++)await next();assert.ok(!calls.includes('post-confirm')&&!calls.includes('confirm'));assert.equal(n.get().money,200000);assert.equal(n.get().worldOuts.length,0);return;
 }
 if(mode==='auto-benefit-changed'){
  get('trade-mode-post').checked=true;await get('trade-mode-post').onchange({isTrusted:true});
  for(let i=0;i<30&&!calls.includes('individual');i++)await next();assert.ok(calls.includes('individual'));
  const current=n.get();n.set({...current,dex:{...current.dex,1:{n:1,shiny:1},2:{n:1,shiny:1},3:{n:1,shiny:1}}});await next();for(let i=0;i<10;i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,0);assert.equal(n.get().money,200000);return;
 }
 if(mode==='speed-standing-retry'||mode==='speed-standing-mid'){
  if(mode==='speed-standing-mid'){
   Object.assign(ns.CONFIG.WORLD_TRADE,{SHINY_TICK:[0,20,8,12],SHINY_SLOW:[3,3,3,12],SHINY_MIN:[3,3,3,12],SHINY_LIFE:180,SHINY_TARGET:[180,180,90,120],SHINY_AFTER:.25,SHINY_TICK_P:[0,.009,.009,.12],SHINY_TICK_FIRST:[0,.06,.13,.8],SHINY_TICK_DECAY:.82,SHINY_SURE:[0,0,0,1],JITTER:.2});
   ns.WorldTrade.shinyDemand=()=>2;ns.WorldTrade.delayMin=()=>2;
  }
  const set=async(id,v)=>{const el=get(id);if(typeof v==='boolean')el.checked=v;else el.value=String(v);await el.onchange({isTrusted:true});};
  await set('trade-attempts',1);await set('trade-loss',75000);await set('trade-speed',true);await set('trade-mode-post',true);
  for(let i=0;i<40&&!calls.includes('post-confirm');i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,1,get('trade-mode-post-state').textContent);for(let i=0;i<6;i++)await next();
  const key='pcg.trade.instant.v1:'+encodeURIComponent(scope);assert.equal(mem.get(key).jobs[0].attemptCap,1);assert.ok(!calls.includes('withdraw'));
  await set('trade-attempts',20);await set('trade-loss',3000000);
  for(let i=0;i<38&&!calls.includes('withdraw-confirm');i++)await next();
  assert.equal(mem.get(key).jobs[0].attemptCap,20);
  if(mode==='speed-standing-mid'){assert.equal(calls.filter(x=>x==='withdraw-confirm').length,1,get('trade-job').innerHTML);assert.equal(mem.get(key).jobs[0].tries[0].result.outcome,'withdrawn');return;}
  assert.equal(calls.filter(x=>x==='withdraw-confirm').length,0,get('trade-job').innerHTML);assert.equal(mem.get(key).jobs[0].state,'open');assert.match(get('trade-job').innerHTML,/低需求挂单等待免费退回/);assert.equal(n.get().money,125000);return;
 }
 if(mode==='attempts-setting'){
  const input=get('trade-attempts'),key='pcg.trade.switches.v1:'+encodeURIComponent(scope);
  input.value='20';await input.onchange({isTrusted:true});assert.equal(mem.get(key).attempts,20);
  for(const invalid of ['', '0', '21','2.5','NaN','1e1','-1']){
   input.value=invalid;await input.onchange({isTrusted:true});assert.equal(mem.get(key).attempts,20);
   assert.equal(get('trade-post-start').disabled,true);assert.match(get('trade-notice').textContent,/1–20/);
  }
  input.value='20';await input.onchange({isTrusted:true});await next();assert.equal(get('trade-post-start').disabled,false);
  await get('trade-post-start').onclick({isTrusted:true});
  const journal=mem.get('pcg.trade.instant.v1:'+encodeURIComponent(scope));assert.equal(journal.plan.maxAttempts,20);assert.equal(journal.jobs[0].attemptCap,20);
  return;
 }
 if(mode==='perf-post'){
  if(get('trade-manual'))get('trade-manual').hidden=true; // mirror actual hidden markup in synthetic DOM
  const original=ns.WorldTrade.board,delay=ns.WorldTrade.delayMin,batch=h.ctx.PCG_TRADE_PLAN.batch,project=h.ctx.PCG_TRADE_PLAN.project;
  let boards=0,quotes=0,batches=0,projects=0;
  ns.WorldTrade.board=(...args)=>{boards++;return original(...args);};
  ns.WorldTrade.delayMin=(...args)=>{quotes++;return delay(...args);};
  h.ctx.PCG_TRADE_PLAN.batch=(...args)=>{batches++;return batch(...args);};
  h.ctx.PCG_TRADE_PLAN.project=(...args)=>{projects++;return project(...args);};
  const metrics=()=>({boards,quotes,batches,projects});
  const full=n.bridge.tradePlan();quotes=0;
  const light=process.env.TRADE_PERF_BASELINE?null:n.bridge.tradePlan({summaryOnly:true});
  if(!process.env.TRADE_PERF_BASELINE){assert.equal(light.summaryOnly,true);assert.equal(light.complete,false);assert.equal(light.giveCount,full.giveCount);assert.deepEqual(JSON.stringify(light.offers),JSON.stringify(full.offers));assert.equal(quotes,0);assert.equal(light.targets.length,0);}
  const post=get('trade-mode-post');post.checked=true;await post.onchange({isTrusted:true});
  for(let i=0;i<30&&!calls.includes('entry');i++)await next();
  assert.ok(calls.includes('entry'));boards=quotes=batches=projects=0;
  for(let i=0;i<15&&!calls.includes('post-confirm');i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,1);const pending=metrics();
  assert.equal(n.get().money,125000);
  boards=quotes=batches=projects=0;
  for(let i=0;i<35;i++)await next();const idle=metrics();assert.equal(calls.filter(x=>x==='post-confirm').length,1);
  console.log('PERF POST CONFIRM',JSON.stringify({pending,idle}));
  if(!process.env.TRADE_PERF_BASELINE){
    assert.equal(pending.boards,0);assert.equal(pending.batches,0);assert.equal(pending.projects,0);
    assert.equal(idle.boards,0);assert.equal(idle.quotes,0);assert.equal(idle.batches,0);assert.equal(idle.projects,0);
  }
  return;
 }
 if(mode==='timed-post'){
  const hour=3600000,start=Math.ceil(n.native.Date.now()/86400000)*86400000+11*hour,gameDay=new Date(start).toISOString().slice(0,10);
  const jump=at=>{const delta=at-n.native.Date.now();h.advance(delta);n.advance(delta);};
  jump(start+55*60000);n.set({...n.get(),worldDay:{d:gameDay,ns:[0,0,0]}});
  Object.assign(ns.CONFIG.WORLD_TRADE,{SHINY_TICK:[0,20,8,12],SHINY_SLOW:[3,3,3,12],SHINY_MIN:[3,3,3,12],SHINY_LIFE:180,SHINY_TARGET:[180,180,90,120],SHINY_AFTER:.25,SHINY_TICK_P:[0,.009,.009,.12],SHINY_TICK_FIRST:[0,.06,.13,.8],SHINY_TICK_DECAY:.82,JITTER:.2});
  ns.WorldTrade.delayMin=()=>20;ns.WorldTrade.moodLevel=at=>at>=start+hour&&at<start+4*hour?3:0;ns.WorldTrade.speed=at=>ns.WorldTrade.moodLevel(at)===3?2.5:.6;
  const post=get('trade-mode-post'),set=async(el,value)=>{el.checked=value;await el.onchange({isTrusted:true});};
  await next();const plan=n.bridge.tradePlan();assert.equal(plan.market.listing.life,180);assert.equal(plan.market.future[0].speed,2.5);assert.equal(get('trade-timing').value,'smart');
  await set(post,true);await next();await next();
  assert.deepEqual(calls.filter(x=>x==='post-confirm'),[]);assert.match(get('trade-mode-post-state').textContent,/复核/);
  const k='pcg.trade.market-wait.v1:'+encodeURIComponent(scope);assert.equal(mem.get(k).day,gameDay);
  await set(post,false);jump(start+hour+30000);for(let i=0;i<18;i++)await next();
  assert.deepEqual(calls.filter(x=>x==='post-confirm'),[],'托管关闭时不补挂，不能只依赖一个过期定时器');
  await set(post,true);
  for(let i=0;i<36&&!calls.includes('post-confirm');i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,1,get('trade-mode-post-state').textContent);
  assert.equal(n.get().worldOuts.length,1);assert.equal(n.get().money,125000);
  ns.WorldTrade.moodLevel=()=>0;for(let i=0;i<20;i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,1);assert.ok(!calls.includes('withdraw'));return;
 }
 if(mode==='auto-switches'){
  const instant=get('trade-mode-accept'),post=get('trade-mode-post'),set=async(el,value)=>{el.checked=value;await el.onchange({isTrusted:true});};
  assert.equal(instant.checked,false);assert.equal(post.checked,false);assert.equal(post.disabled,false);
  await set(post,true);assert.equal(post.checked,true);assert.equal(instant.checked,false);
  get('launcher').onclick(); // hidden plugin, still in the primary game tab
  for(let i=0;i<30&&!calls.includes('post-confirm');i++)await next();
  assert.equal(n.get().worldOuts.length,1,get('trade-job').innerHTML);assert.equal(calls.filter(x=>x==='post-confirm').length,1);
  get('launcher').onclick();get('subtab-trade').onclick();await next();await set(instant,true);await set(post,false);
  const prefs=mem.get('pcg.trade.switches.v1:'+encodeURIComponent(scope));assert.equal(prefs.accept,true);assert.equal(prefs.post,false);
  market=[{id:'world-test-1',fake:true,world:true,give_shiny:true,give_id:4,want_id:0,have:[1,4,firstId],min:0,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
  // No click on a batch, even when all posting slots are occupied.
  for(let i=0;i<30&&!calls.includes('confirm');i++)await next();
  assert.ok(calls.includes('confirm'),JSON.stringify(calls)+' '+get('trade-job').innerHTML);assert.equal(n.get().worldOuts.length,1);
  const order=n.get().worldOuts[0],save=n.get();
  n.set({...save,money:save.money+75000,mons:[...save.mons,order.mon],worldOuts:[],tradeLog:[{at:n.native.Date.now(),tid:order.id,uid:m.uid,id:m.id,shiny:true,step:'world-back'}]});
  for(let i=0;i<28;i++)await next();
  assert.equal(calls.filter(x=>x==='post-confirm').length,1);assert.equal(n.get().worldOuts.length,0);
  n.set({...n.get(),worldDay:{d:day,ns:[5,2,1]}});await next();assert.match(get('trade-mode-accept-state').textContent,/今日完成/);
  assert.equal(get('trade-once').hidden,true);
  assert.equal(get('trade-mode-accept-state').hidden,true);
  assert.match(get('trade-notice').textContent,/重置后自动继续/);
  assert.equal(instant.checked,true);assert.equal(post.checked,false);assert.deepEqual(n.calls,[]);return;
 }
 if(mode==='legacy-bound'){for(let i=0;i<8;i++)await next();assert.deepEqual(calls,[]);assert.match(get('trade-job').innerHTML,/已成交 1/);return;}
 if(mode==='legacy-unknown'){for(let i=0;i<8;i++)await next();assert.deepEqual(calls,[]);assert.equal(get('trade-post-start').disabled,true);assert.match(get('trade-post-summary').textContent,/原生|核实|确认/);return;}
 if(mode!=='upgrade'){
 assert.match(get('trade-advice').innerHTML,/挂单/);if(singleton)assert.match(get('trade-advice').innerHTML,/低价值单闪/);assert.match(get('trade-auto-summary').innerHTML,/暂无.*NPC|暂无.*安全.*补图鉴/);
 await get('trade-start').onclick({isTrusted:true});assert.deepEqual(calls,[]);
 }
 if(mode==='speed-post'){get('trade-loss').value='150000';assert.equal(get('trade-speed').disabled,false);assert.equal(get('trade-speed').checked,false);get('trade-speed').checked=true;await get('trade-speed').onchange({isTrusted:true});}
 if(postFirst){if(mode!=='upgrade'){assert.equal(get('trade-post-start').disabled,false);await get('trade-post-start').onclick({isTrusted:true});assert.doesNotMatch(get('trade-post-summary').textContent,/持久交换记录核对失败/);}
 if(mode.startsWith('single-stale')){for(let i=0;i<12&&!calls.includes('individual');i++)await next();assert.ok(calls.includes('individual'));const current=n.get();n.set(mode.endsWith('team')?{...current,team:[m.uid]}:{...current,dex:{...current.dex,162:{shiny:false}}});for(let i=0;i<8;i++)await next();assert.ok(!calls.includes('post-confirm'));assert.equal(n.get().money,200000);assert.ok(n.get().mons.some(x=>x.uid===m.uid));return;}
 for(let i=0;i<14&&!calls.includes('post-confirm');i++)await next();await next();await next();if(!speed)assert.equal(n.get().worldOuts.length,1,get('trade-job').innerHTML);}
 if(speed){
  if(mode==='speed-existing'){
   assert.equal(n.get().worldOuts.length,1);assert.equal(get('trade-speed').checked,false);
   // A better IV copy arrives after original authorization. The paid retry must
   // revalidate and rehang the original UID rather than replace the approved mon.
   ns.WorldTrade.monScore=mon=>(.9+.2*mon.level/100)*(.9+.2*(mon.ivs?Object.values(mon.ivs).reduce((a,b)=>a+b,0)/(31*Object.values(mon.ivs).length):.5));
   const current=n.get();n.set({...current,mons:current.mons.map(x=>x.uid===backup.uid?{...x,ivs:{hp:31,atk:31,def:31,spa:31,spd:31,spe:31}}:x)});h.setSave(n.get());
   get('trade-loss').value='300000';await get('trade-loss').onchange({isTrusted:true});
   get('trade-speed').checked=true;await get('trade-speed').onchange({isTrusted:true});
   assert.equal(get('trade-speed').checked,true);assert.equal(get('trade-loss').value,'300000');
  }
  for(let i=0;i<30&&calls.filter(x=>x==='post-confirm').length<2;i++)await next();
  await next();await next();
  assert.equal(calls.filter(x=>x==='withdraw-confirm').length,1,get('trade-job').innerHTML);
  assert.equal(calls.filter(x=>x==='post-confirm').length,2,get('trade-job').innerHTML);
  assert.equal(n.get().money,50000);assert.equal(n.get().worldOuts[0].mon.uid,m.uid);
  assert.match(get('trade-job').innerHTML,/75,000/);assert.deepEqual(n.calls,[]);
  for(let i=0;i<8;i++)await next();assert.equal(calls.filter(x=>x==='withdraw-confirm').length,1);return;
 }
 market=[{id:'world-test-1',fake:true,world:true,give_shiny:true,give_id:postFirst?4:1,want_id:0,have:postFirst?[1,4,firstId]:[1],min:0,expires_at:new Date(n.native.Date.now()+600000).toISOString()}];
 await next();get('trade-refresh').onclick();await next();assert.equal(get('trade-start').disabled,false,get('trade-auto-summary').innerHTML);if(singleton)assert.match(get('trade-auto-plan').innerHTML,/低价值单闪/);
 await get('trade-start').onclick({isTrusted:true});
 for(let i=0;i<16&&!calls.includes('confirm');i++)await next();
 assert.deepEqual(calls,postFirst?['screen:trade','entry','target','individual','post-confirm','group','tile','individual','confirm']:['screen:trade','group','tile','individual','confirm'],get('trade-job').innerHTML);
 await next();await next();assert.equal(n.get().money,postFirst?50000:125000);assert.equal(n.get().worldOuts.length,postFirst?1:0);assert.match(get('trade-job').innerHTML,/已成交 1/);
 if(postFirst){
 const order=n.get().worldOuts[0],save=n.get();
 n.set({...save,money:save.money+75000,mons:[...save.mons,order.mon],worldOuts:[],tradeLog:[{at:n.native.Date.now(),tid:order.id,uid:m.uid,id:m.id,shiny:true,step:'world-back'}]});
 for(let i=0;i<20&&calls.filter(x=>x==='post-confirm').length<2;i++)await next();
 assert.equal(calls.filter(x=>x==='post-confirm').length,2,get('trade-job').innerHTML);
 await next();const renewed=n.get().worldOuts[0];assert.ok(renewed);assert.notEqual(renewed.id,order.id);
 const after=n.get();n.set({...after,dex:{...after.dex,1:{...after.dex[1],caught:1}},worldOuts:[],stats:{trades:after.stats.trades+1},mons:[...after.mons,{uid:'post-received',id:1,shiny:true,level:20,reg:'kanto'}],tradeLog:[...after.tradeLog,{at:n.native.Date.now(),tid:renewed.id,uid:m.uid,id:m.id,shiny:true,step:'world-done'}]});
 await next();await next();assert.match(get('trade-job').innerHTML,/已成交 2/);
 }
 assert.deepEqual(n.calls,[],'must never call game save/chapter/mutations directly');
});
