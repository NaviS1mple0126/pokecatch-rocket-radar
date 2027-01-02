'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../boss-k-ui.js');
test('首领固定K使用严格四球门槛，当前K之后才命中；按类别或具体目标独立过滤',()=>{
 const p=.0625,draw=Math.pow(p,.25),r={start:63,draws:[draw,draw-.00001,.9,.1],options:[{key:'daily',base:true,prob:p},{key:'roam',base:true,prob:.1},{key:'exact',prob:1}]};
 assert.equal(P.hit(draw,p),false);assert.equal(P.hit(draw-.00001,p),true);assert.equal(P.hit(-1,p),false);
 assert.deepEqual(P.matchRows(r,'daily').map(x=>x.K),[65,67]);
 assert.deepEqual(P.matchRows(r,'exact').map(x=>x.K),[64,65,66,67]);
 assert.deepEqual(P.matchRows(r,'all').map(x=>x.K),[64,65,67]);
 assert.equal(P.matchRows({...r,start:-1}).length,0);assert.equal(P.matchRows({...r,draws:Array(3001).fill(.1)}).length,0);
});
test('监测只认同一账号世代；达到目标前一位，目标K已经越过则禁止判定到达',()=>{
 const m={scope:'1:2|all',revision:3,K:80};
 for(const [K,expected] of [[63,'waiting'],[78,'waiting'],[79,'at'],[80,'passed'],[81,'passed']])assert.equal(P.monitorState(m,{scope:m.scope,revision:3,K}),expected);
 assert.equal(P.monitorState(m,{scope:'different',revision:3,K:79}),'unknown');
 assert.equal(P.monitorState(m,{scope:m.scope,revision:4,K:79}),'unknown');
});
test('推荐每日团闪来源按首次固定命中或保底剩余排序，不误选指定团闪',()=>{
 const draw=Math.pow(.01,.25),r={start:63,draws:[.9,.9,draw-.001,.9,.9,.9],options:[
 {key:'raid:a',prob:.01,pity:0,pityLimit:150},{key:'raid:b',prob:.01,pity:148,pityLimit:150},{key:'raid:c',prob:1,pity:149,pityLimit:150}]};
 assert.deepEqual(P.padCandidates(r,70,'raid:a').map(x=>[x.key,x.capacity]),[['raid:b',2],['raid:c',1]]);
 assert.deepEqual(P.padCandidates(r,66,'other').map(x=>[x.key,x.covered]),[['raid:a',2],['raid:b',2],['raid:c',1]]);
 assert.equal(P.padCandidates(r,64,'all').length,0);
});

test('当前原生团闪与指定目标的完整活动键一致，不用目标本身垫刀',()=>{
 assert.equal(P.currentRaidKey({raid:{reg:'kanto',date:'2026-12-31',id:132}}),'raid:kanto:2026-12-31:132');
 assert.equal(P.currentRaidKey({raid:null}),null);
});

const fs=require('node:fs'),vm=require('node:vm');
const markup=fs.readFileSync(require.resolve('../hud-ui.js'),'utf8'),code=fs.readFileSync(require.resolve('../boss-k-ui.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({K=38,auth=true,raids=true,activeRaid=null,offlineBusy=false,rotom=false,storage=null,targetCapability=false,eliteCapability=false,eliteTarget=false,megaCapability=false,megaTarget=false,raidTargetCapability=false,worldTargetCapability=false,worldTarget=false,roamTarget=false,optionalTarget=false,optionalCapability=false,wishes=[],wishesReady=true,initialThrows=100,initialScope='17:42|all'}={}){
 class Element{
  constructor(tag='div',id=''){this.tagName=tag.toUpperCase();this.id=id;this.hidden=false;this.disabled=false;this.children=[];this.dataset={};this.value='';this.textContent='';this.attributes={};this.parentElement={hidden:false};this.classList={toggle:(key,on)=>this.attributes[key]=on};}
  append(el){this.children.push(el);el.parentElement=this;}
  replaceChildren(){this.children=[];this.value='';this.textContent='';}
  get options(){return this.children.flatMap(x=>x.tagName==='OPTGROUP'?x.children:[x]).filter(x=>x.tagName==='OPTION');}
  setAttribute(k,v){this.attributes[k]=v;}
  click(){if(!this.disabled&&!this.hidden)return this.onclick?.();}
 }
 const elements=new Map([...markup.matchAll(/<([a-z]+)[^>]*id="(pc-(?:boss-k[^"]*|offline-panel|panel))"[^>]*>/g)].map(([html,tag,id])=>[id,Object.assign(new Element(tag,id),{hidden:/\shidden(?:\s|>)/.test(html)})]));
 elements.get('pc-offline-panel').hidden=false;elements.get('pc-panel').hidden=false;
 const listeners={},rootListeners={};const doc={hidden:false,getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),addEventListener(name,fn){listeners[name]=fn;}};
 let build='actual-fixture',live={scope:initialScope,revision:1,K,throws:initialThrows,raid:activeRaid},padReply={phase:'armed',reason:'垫刀中',K},armCalls=[],sweeps=[],holds=[],timers=new Map(),serial=0;
 const options=()=>[{key:'normal',base:true,label:'普通神兽',prob:.01},{key:'roam',base:true,label:'游走神兽',prob:.1},{key:'rotom',base:true,label:'洛托姆静态',prob:.1,onceUsed:!rotom,night:true,unlocked:true,chapter:49},
 {key:'zone:150:150:0',id:150,foe:150,region:'kanto',label:'普通神兽',prob:.01},...(eliteTarget?[{key:'zone:150:150:1',id:150,foe:150,region:'kanto',label:'精英异色',chroma:true,prob:.01}]:[]),...(megaTarget?[{key:'zone:73831:73831:0',id:73831,foe:73831,region:'kalos',label:'Mega团',megaZone:true,prob:.01}]:[]),
 ...(optionalTarget?[{key:'zone:151:151:0',id:151,foe:151,region:'kanto',label:'普通神兽',prob:.1,padRisk:{kind:'normal',p:.1,tries:0,from:250,growth:.001,cap:.9,ready:true}},{key:'zone:721:721:1',id:721,foe:721,region:'kalos',chroma:true,label:'精英异色',prob:.01,padRisk:{kind:'elite',p:.01,tries:0,from:0,growth:0,cap:1,ready:true}},{key:'zone:73831:73831:0',id:73831,foe:73831,megaZone:true,region:'kalos',label:'Mega团',prob:.01,padRisk:{kind:'mega',p:.01,tries:249,from:250,growth:.001,cap:1,ready:true}},{key:'world:1',id:493,foe:493,edition:1,label:'阿尔宙斯',prob:.01,padRisk:{kind:'world',p:.01,tries:0,from:0,growth:0,cap:1,ready:true}}]:[]),
 ...(roamTarget?[{key:'roam:243',id:243,foe:243,region:'johto',roaming:true,masterBall:true,label:'游走神兽（自然遭遇）',prob:.04,chapterName:'Badge Zéphyr'}]:[]),
 ...(worldTarget?[{key:'world:1',id:493,foe:493,edition:1,label:'阿尔宙斯',prob:.01},{key:'world:1:shiny:493',id:493,foe:493,chroma:true,edition:1,label:'阿尔宙斯异色',prob:.01}]:[]),
 ...(raids?[{key:'raid:kanto:date:132',id:132,foe:132,region:'kanto',date:'date',label:'每日团闪',prob:.01,pity:0,pityLimit:150},{key:'raid:johto:date:201',id:201,foe:201,region:'johto',date:'date',label:'每日团闪',prob:.008,pity:0,pityLimit:150}]:[])];
 const r=()=>({start:live.K,draws:Array.from({length:3000},(_,i)=>{const k=live.K+i+1;return k===98?.1:k===40?.5:1-1e-6;}),options:options()});
 const cfg={scope:live.scope,on:auth};const save=()=>({trainer:{since:17,id:42},bossN:live.K,stats:{throws:live.throws},adv:{event:live.raid?{raid:true,...live.raid}:null,battle:live.battle||null}});
 const paceCalls=[],paceResult={simulated:true,samples:2,msPerK:52000,bossSamples:3,failureRate:1/3};let paceWait=null,readerCloses=0;
 const context={document:doc,console,Date,CustomEvent:class{constructor(name,{detail}){this.detail=detail;}},dispatchEvent:e=>holds.push(e.detail),addEventListener(name,fn){rootListeners[name]=fn;},
 setInterval:(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},clearInterval:id=>timers.delete(id),setTimeout(){},
 PCG_NATIVE_NAVIGATION:{bossState:()=>live,bossPad:(command,fields)=>{if(command==='bossPadCheck')return {verified:true,rotom:true,raid:true,target:targetCapability,targetElite:eliteCapability,targetMega:megaCapability,targetRaid:raidTargetCapability,targetWorld:worldTargetCapability,optionalPad:optionalCapability};armCalls.push({command,fields});if(command==='bossPadCancel')return {phase:'stopped',reason:'已停止',K:live.K};if(command==='bossPadTargetArm')return {phase:'target-armed',reason:'原生进入目标',K:live.K};if(command==='bossPadArm'||command==='bossPadOptionalArm')return {phase:'armed',reason:'垫刀中',K:live.K};return padReply;}},
 PCG_WISHLIST:{scope:()=>live.scope,get:()=>({ready:wishesReady,items:wishes}),familyRoot:(_,id)=>id,priority:(rows,id,fam)=>{const i=rows.findIndex(x=>x.mode==='mon'&&x.id===id||x.mode==='fam'&&x.id===fam);return i<0?Infinity:i;}},
 PCG_SAVE:{raw:()=>JSON.stringify(save()),parse:JSON.parse,read:save},PCG_RAID_POOL:{identity:()=>build,openReader:()=>({ready:Promise.resolve([{task:async(name,args)=>{if(name!=='bossPadPace')return r();paceCalls.push(args.key);if(paceWait)await paceWait;return {...paceResult,key:args.key,K:live.K};}}]),close(){readerCloses++;}})},
 PCG_MON_VISUALS:{name:id=>({150:'超梦',132:'百变怪',201:'未知图腾'}[id])},PCG_UPDATE_UI:{riskAccepted:()=>true},
 PCG_OFFLINE_TRANSITION_ALLOWED:()=>true,PCG_OFFLINE_AUTO_V2_API:{cfg,busy:offlineBusy,todaySummary:()=>null,setOn:async(on)=>{cfg.on=on;}},
 PCG_LEGEND_SWEEP_API:{setSweepList:list=>sweeps.push({list}),sweep:async(_,w,ms,options)=>{sweeps.push({options});return {ok:true,done:1};}}};
 if(storage)context.chrome={storage:{local:storage}};context.window=context;vm.runInNewContext(code,context);
 const get=id=>elements.get('pc-boss-k'+(id?'-'+id:''));
 return {context,get,cfg,armCalls,sweeps,holds,paceCalls,get readerCloses(){return readerCloses;},setPaceWait(p){paceWait=p;},async select(key){get('target').value=key;get('target').onchange();await tick();},
 async pulse(ms=1000){for(const t of [...timers.values()])if(t.ms===ms)t.fn();await tick();await tick();},
 change(values){live={...live,...values};},setBuild(value){build=value;},hide(value){doc.hidden=value;listeners.visibilitychange?.();},pagehide(){rootListeners.pagehide?.();},reply(r){padReply=r;},setRaidAvailable(value){raids=value;},setRotomAvailable(value){rotom=value;}};
}
test('仅目标与单独垫刀两页，不要求旧离线授权，不保留旧入口',async()=>{
 const h=fixture({auth:false});await tick();assert.equal(h.get('tab-target').attributes['aria-selected'],'true');
 assert.equal(h.get('offline'),undefined);assert.equal(h.get('go-offline'),undefined);
 await h.select('zone:150:150:0');assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.get('gap').textContent,'59 次');assert.equal(h.get('auto-stop').hidden,false);
 h.get('tab-pad').click();h.get('tab-target').click();assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.armCalls.length,0);assert.equal(h.sweeps.length,0);
});
test('单独垫刀自定 K 允许无命中点，保持目标，停在 K 前一位而不调用扫荡',async()=>{
 const h=fixture();await tick();h.get('tab-pad').click();await h.select('manual');h.get('manual').value='51';h.get('manual-set').click();
 assert.equal(h.get('plan-k').textContent,'K 51');assert.equal(h.get('gap').textContent,'12 次');
 h.get('auto-stop').click();assert.equal(h.armCalls[0].fields.targetK,51);assert.equal(h.get('tab-target').disabled,true);
 h.change({K:50});h.reply({phase:'reached',reason:'目标前一 K 原生退出',K:50});await h.pulse(100);
 assert.equal(h.sweeps.length,0);assert.equal(h.get('stop').hidden,true);assert.match(h.get('monitor').textContent,/原生退出/);assert.equal(h.holds.at(-1),false);
});
test('指定目标无需垫刀时只传一个目标与精确 K，保留原生核验',async()=>{
 const h=fixture({K:97,raids:false});await tick();await h.select('zone:150:150:0');
 assert.equal(h.get('plan-source').textContent,'无需垫刀');h.get('auto-stop').click();await tick();await tick();
 assert.equal(h.armCalls.length,0);assert.equal(h.sweeps.length,0);assert.match(h.get('monitor').textContent,/K=98.*原生.*超梦/);assert.equal(h.holds.at(-1),false);
});
test('无团闪来源明确显示原因；仅监测不会发起任何投球或抓捕，停止不会自动重启',async()=>{
 const h=fixture({raids:false});await tick();await h.select('zone:150:150:0');
 assert.equal(h.get('auto-stop').hidden,true);assert.match(h.get('plan-note').textContent,/暂无可用/);
 h.get('readonly').click();assert.match(h.get('monitor').textContent,/仅监测/);h.change({K:97});await h.pulse();assert.match(h.get('monitor').textContent,/下一次/);
 h.get('stop').click();await h.pulse();assert.equal(h.armCalls.length,0);assert.equal(h.sweeps.length,0);assert.match(h.get('monitor').textContent,/已停止/);
});
test('提前捕获团闪重新核对原 K；换账号、错过 K 或未授权不能发送抓捕',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();
 h.change({K:40});h.reply({phase:'ended',reason:'团闪提前捕获',K:40});await h.pulse(100);
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,2);assert.equal(h.armCalls.at(-1).fields.targetK,98);
 h.change({K:97,scope:'new',revision:2});h.reply({phase:'reached',reason:'回执',K:97});await h.pulse(100);
 assert.equal(h.sweeps.length,0);assert.equal(h.holds.at(-1),false);
 const p=fixture();await tick();await p.select('zone:150:150:0');p.change({K:39});p.get('auto-stop').click();assert.equal(p.armCalls.length,0);assert.match(p.get('monitor').textContent,/刷新/);
});
test('当前团闪等于指定目标/手选其他团闪时不误用；耗时只按实际样本估计',()=>{
 const r={start:38,draws:Array(60).fill(.9),options:[{key:'raid:kanto:d:132',prob:.01,pity:0,pityLimit:150}]},v={scope:'s',revision:1,K:38,raid:{reg:'kanto',date:'d',id:132}};
 const m={scope:'s',revision:1,K:98,key:'raid:kanto:d:132'};
 assert.equal(P.sourcePlan(r,m,v).ok,false);assert.equal(P.sourcePlan(r,{...m,key:'normal'},v,'raid:johto:d:201').ok,false);
 assert.equal(P.sourcePlan(r,{...m,key:'normal'},v).current,true);assert.equal(P.estimateTime({K:38,at:0},39,58,60000),'');
 assert.match(P.estimateTime({K:38,at:0},40,57,120000),/57 分钟/);
});
test('垫刀原生提前结束但序号未推进，不循环重发；任务状态只显示同账号',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();
 assert.match(h.context.PCG_BOSS_K_UI.todaySummary({trainer:{id:42,since:17}}).reason,/目标 K 98/);
 assert.equal(h.context.PCG_BOSS_K_UI.todaySummary({trainer:{id:99,since:17}}),null);
 h.reply({phase:'ended',reason:'未知结束',K:38});await h.pulse(100);
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,1);
 assert.match(h.get('monitor').textContent,/未确认推进/);assert.equal(h.holds.at(-1),false);
});
test('严格原地模式允许原生垫刀，不承诺自动出发',async()=>{
 const h=fixture();await tick();h.context.PCG_PAGE_POLICY={strict:()=>true};await h.select('zone:150:150:0');
 assert.equal(h.get('auto-stop').hidden,false);h.get('auto-stop').onclick();assert.equal(h.armCalls[0].fields.targetK,98);assert.equal(h.sweeps.length,0);
});
test('停止后保留原 K 且禁止自动重发；刷新仍匹配原 K 时不重选更近点',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();
 h.get('stop').click();assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.get('auto-stop').hidden,true);
 const before=h.armCalls.length;h.get('auto-stop').onclick();assert.equal(h.armCalls.length,before);
 h.get('refresh').click();await tick();await tick();assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.get('auto-stop').hidden,false);
});

test('洛托姆夜间解锁且未完成才可垫刀；优先洛托姆，首次命中为该来源容量',()=>{
 const r={start:10,draws:[.9,.1,.9],options:[{key:'rotom',night:true,unlocked:true,onceUsed:false,chapter:49,prob:.1},{key:'raid:a',prob:.01,pity:0,pityLimit:150}]};
 assert.deepEqual(P.padCandidates(r,14,'zone:150:150:1').map(x=>[x.key,x.capacity]),[['rotom',2],['raid:a',2]]);
 for(const bad of [{night:false},{unlocked:false},{onceUsed:true},{chapter:null}])assert.deepEqual(P.padCandidates({...r,options:[{...r.options[0],...bad}]},14,'zone:150:150:1'),[]);
});
test('只有洛托姆的定向抓捕可启动；捕获后改用团闪且保持同一目标 K',async()=>{
 const h=fixture({raids:false,rotom:true});await tick();await h.select('zone:150:150:0');
 assert.equal(h.get('auto-stop').hidden,false);assert.match(h.get('plan-source').textContent,/洛托姆/);
 h.get('auto-stop').click();assert.equal(h.armCalls[0].fields.source.key,'rotom');assert.equal(h.armCalls[0].fields.targetK,98);
 h.setRotomAvailable(false);h.setRaidAvailable(true);h.change({K:40});h.reply({phase:'ended',reason:'洛托姆已捕获',K:40});await h.pulse(100);
 assert.match(h.armCalls.at(-1).fields.source.key,/^raid:/);assert.equal(h.armCalls.at(-1).fields.targetK,98);
 h.change({K:97});h.reply({phase:'reached',reason:'原生退出',K:97});await h.pulse(100);
 assert.equal(h.sweeps.length,0);assert.match(h.get('monitor').textContent,/K=98.*原生.*超梦/);
});

test('特殊静态形态只有原生条件核实才加入来源，未核实洛托姆接口可优先已核实团闪',()=>{
 const r={start:10,draws:[.9,.1,.9],options:[{key:'rotom',eligible:false,chapter:49,prob:.1},{key:'rotom:rotom-fan',eligible:true,chapter:49,prob:.1},{key:'rotom:rotom-heat',eligible:false,chapter:65,prob:.1},{key:'raid:a',prob:.01,pity:0,pityLimit:150}]};
 const v={K:10,scope:'s',revision:1},m={K:14,scope:'s',revision:1,key:'zone:150:150:1'};
 assert.deepEqual(P.padCandidates(r,14,m.key).map(x=>x.key),['rotom:rotom-fan','raid:a']);
 assert.equal(P.sourcePlan(r,m,v,'auto',{verified:true,rotom:false,raid:true}).source.key,'raid:a');
});

test('原生确认洛托姆未生成且 K 未推进时只换来源，不循环尝试同一形态',async()=>{
 const h=fixture({rotom:true,raids:true});await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();
 assert.equal(h.armCalls[0].fields.source.key,'rotom');h.reply({phase:'unusable',reason:'原生返回，洛托姆未生成',K:38});await h.pulse(100);
 assert.match(h.armCalls.at(-1).fields.source.key,/^raid:/);assert.equal(h.armCalls.at(-1).fields.targetK,98);
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm'&&x.fields.source?.key==='rotom').length,1);
});

test('固定K：来源选择位于目标主卡、无需打开预测列表，选择只读、开始后唯一停止且来源禁止更改',async()=>{
 const sourceAt=markup.indexOf('id="pc-boss-k-source-row"'),advancedAt=markup.indexOf('id="pc-boss-k-advanced"'),actionAt=markup.indexOf('class="pc-boss-actions"');
 assert.ok(sourceAt>markup.indexOf('id="pc-boss-k-plan"')&&sourceAt<actionAt&&actionAt<advancedAt);
 const h=fixture({rotom:true});await tick();await h.select('zone:150:150:0');
 assert.equal(h.get('source-row').hidden,false);assert.equal(h.get('source').disabled,false);
 assert.equal(h.armCalls.length,0);
 h.get('source').value='raid:kanto:date:132';h.get('source').onchange();
 assert.equal(h.armCalls.length,0);assert.match(h.get('plan-source').textContent,/百变怪/);
 h.get('auto-stop').click();
 assert.equal(h.get('source-row').hidden,true);assert.equal(h.get('source').disabled,true);
 assert.equal(h.get('stop').hidden,false);assert.equal(h.get('auto-stop').hidden,true);
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,1);assert.equal(h.armCalls[0].fields.targetK,98);
 h.get('stop').click();assert.equal(h.armCalls.filter(x=>x.command==='bossPadCancel').length,1);
});

test('只读预测网络失败保留已选精确 K；重新核实不启垫刀或重选目标',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');const pool=h.context.PCG_RAID_POOL,real=pool.openReader;
 pool.openReader=()=>({ready:Promise.reject(Error('网络暂不可达')),close(){}});
 h.get('refresh').click();await tick();assert.equal(h.get('plan-k').textContent,'K 98');assert.match(h.get('monitor').textContent,/保留原定 K/);assert.equal(h.get('auto-stop').hidden,true);
 pool.openReader=real;h.get('refresh').click();await tick();assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.get('auto-stop').hidden,false);assert.deepEqual(h.armCalls,[]);
});

test('中途隐藏预测只取消本读取器，返回同账号恢复读取；迟到任务不重启垫刀',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');const pool=h.context.PCG_RAID_POOL,real=pool.openReader;let reject,closed=0,calls=0;
 pool.openReader=()=>{calls++;return {ready:new Promise((_,r)=>reject=r),close(){closed++;reject(Error('已取消'));}};};
 h.get('refresh').click();await tick();h.context.document.hidden=true;await h.pulse();assert.ok(closed>=1);
 pool.openReader=(...args)=>{calls++;return real(...args);};h.context.document.hidden=false;await h.pulse();assert.equal(calls,2);assert.equal(h.get('plan-k').textContent,'K 98');assert.deepEqual(h.armCalls,[]);
});

test('中断后切换账号或完整构建不恢复旧目标，不使用已核实前一构建回执',async()=>{
 for(const mode of ['scope','build']){
  const h=fixture();await tick();await h.select('zone:150:150:0');const pool=h.context.PCG_RAID_POOL,real=pool.openReader;let reject,calls=0;
  pool.openReader=()=>({ready:new Promise((_,r)=>reject=r),close(){reject(Error('取消'));}});
  h.get('refresh').click();await tick();h.context.document.hidden=true;await h.pulse();
  if(mode==='scope')h.change({scope:'17:99|all'});else pool.identity=()=> 'other-build';
  pool.openReader=(...a)=>{calls++;return real(...a);};h.context.document.hidden=false;await h.pulse();
  assert.equal(calls,0);assert.equal(h.get('plan').hidden,true);assert.deepEqual(h.armCalls,[]);
 }
});

test('团闪保底仅是连续打同场的条件预览，不进入可执行固定 K 表',()=>{
 const key='raid:kanto:d:25',r={start:63,draws:[.9,.9,.9],options:[{key,prob:.01,pity:148,pityLimit:150}]};
 assert.match(P.raidPityPreview(r,key),/K=65.*还需 2 次.*换来源/);assert.deepEqual(P.matchRows(r,key),[]);
 assert.match(P.raidPityPreview({...r,draws:[.1,.9,.9]},key),/先在 K=64/);
 assert.equal(P.raidPityPreview({...r,draws:[]},key),'');assert.equal(P.raidPityPreview(r,'all'),'');
});
test('已到指定 K 前一格时，进行中的团闪仍须原生立即退出',()=>{
 const f={scope:'s',revision:1},v={...f,K:97,raid:{reg:'kanto',date:'d',id:25}};
 assert.deepEqual(P.sourcePlan({start:97,draws:[.9],options:[]},{...f,K:98,key:'zone:150:150:0'},v),{ok:true,current:true,gap:0});
});
test('两个真实控件入口：选团闪只展示同场条件；目标已到点时命令只要求原生立即退出',async()=>{
 const h=fixture({K:97,activeRaid:{reg:'kanto',date:'date',id:132}});await tick();
 h.get('tab-pad').click();await h.select('raid:kanto:date:132');assert.match(h.get('rows').children[0].textContent,/先在 K=98/);
 assert.equal(h.armCalls.length,0);h.get('tab-target').click();await h.select('zone:150:150:0');
 assert.match(h.get('plan-source').textContent,/原生立即退出/);h.get('auto-stop').click();assert.equal(h.armCalls[0].fields.targetK,98);h.reply({phase:'reached',reason:'立即原生退出',K:97});await h.pulse(100);
 assert.equal(h.sweeps.length,0);assert.match(h.get('monitor').textContent,/K=98.*超梦/);
});

test('多类别只选真实基准命中，选择顺序不改变 K',()=>{
 const r={start:10,draws:[.5,.2,.01],options:[{key:'daily',base:true,prob:.01},{key:'roam',base:true,prob:.1},{key:'rotom',base:true,prob:1},{key:'world',base:true,prob:.0001}]};
 assert.equal(P.groupKey(['roam','daily','rotom']),'group:daily,roam');
 assert.deepEqual(P.matchRows(r,'group:daily,roam').map(x=>[x.K,x.matches.map(o=>o.key)]),[[11,['roam']],[12,['daily','roam']],[13,['daily','roam']]]);
 assert.deepEqual(P.matchRows(r,'group:'),[]);
});
test('多类别控件点击时更新最近 K，移除全部类别不保留旧可执行 K',async()=>{
 const h=fixture();await tick();h.get('tab-pad').click();await h.select('group');
 const box=h.get('categories');assert.equal(box.hidden,false);
 const normal=box.children.find(x=>x.textContent==='普通神兽'),roam=box.children.find(x=>x.textContent==='游走神兽');
 normal.click();assert.equal(h.get('plan-k').textContent,'K 98');roam.click();assert.equal(h.get('plan-k').textContent,'K 40');
 normal.click();roam.click();assert.equal(h.get('plan').hidden,true);assert.equal(h.armCalls.length,0);
});
test('实测速率排序，不改变来源资格、容量、目标和选择限制',()=>{
 const r={start:10,draws:[.9,.9,.1,.9],options:[{key:'raid:a',prob:.01,pity:0,pityLimit:150},{key:'raid:b',prob:.01,pity:0,pityLimit:150},{key:'rotom',eligible:false,chapter:1,prob:.1}]};
 let m={scope:'s',revision:1,K:15,key:'normal'},v={scope:'s',revision:1,K:10};
 const speed=new Map([['raid:a',5000],['raid:b',1000],['rotom',1]]);
 assert.equal(P.sourcePlan(r,m,v,'auto',null,speed).source.key,'raid:b');assert.equal(P.sourcePlan(r,m,v,'raid:a',null,speed).source.key,'raid:a');
 assert.equal(P.padCandidates(r,15,'raid:b',speed)[0].key,'raid:a');
});

test('提前命中后依余下序列重新计划代垫，各来源最多一次且不使用目标',()=>{
 const r={start:10,draws:[.9,.1,.9,.9,.9],options:[{key:'raid:a',prob:.01,pity:0,pityLimit:150},{key:'raid:b',prob:.01,pity:149,pityLimit:150},{key:'raid:target',prob:.01,pity:0,pityLimit:150}]};
 const first=P.padCandidates(r,16,'raid:target')[0];
 assert.deepEqual(P.padRoutePreview(r,16,'raid:target',first),{segments:[{key:'raid:a',count:2},{key:'raid:b',count:1}],remaining:2});
});

test('原生确认团闪不可用时只排除该来源，未知/进行中不得自动切换',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();
 const first=h.armCalls[0].fields.source.key;h.reply({phase:'unusable',reason:'本来源已完成，未发起团闪',K:38});await h.pulse(100);
 const arms=h.armCalls.filter(x=>x.command==='bossPadArm');assert.equal(arms.length,2);assert.notEqual(arms[1].fields.source.key,first);assert.equal(arms[1].fields.targetK,98);
 h.reply({phase:'idle',reason:'等待操作结束',K:38});await h.pulse(100);assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,2);assert.equal(h.holds.at(-1),false);
});
test('同账号但构建更新时提前捕获回执不得重新发起任务',async()=>{
 const h=fixture();await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();h.setBuild('different');
 h.change({K:40});h.reply({phase:'ended',reason:'已原生退出',K:40});await h.pulse(100);
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,1);assert.equal(h.holds.at(-1),false);assert.match(h.get('monitor').textContent,/未确认推进/);
});

function memoryStorage(seed={}){
 const data={...seed},writes=[];return {data,writes,get:async keys=>Object.fromEntries(keys.filter(k=>k in data).map(k=>[k,data[k]])),set:async value=>{writes.push(value);Object.assign(data,value);}};
}
const checkpoint=phase=>({v:1,scope:'17:42|all',build:'actual-fixture',key:'zone:150:150:0',K:98,lastK:38,throws:100,mode:'target',phase,resume:true,sourceKey:'raid:kanto:date:132',at:Date.now(),expiresAt:Date.now()+6*3600000,speeds:[],unavailable:[]});
test('恢复依据：仅同活动 armed 或已回执退出且真实投球增量一致允许自动恢复',()=>{
 const key={scope:'17:42|all',revision:7,K:40,throws:102,raid:{reg:'kanto',date:'date',id:132}},s={bossN:40,stats:{throws:102},adv:{event:{raid:true,...key.raid}}};
 const r=P.readCheckpoint(checkpoint('armed'),key,'actual-fixture');assert.equal(P.resumableCheckpoint(r,key,s),true);
 for(const phase of ['pending','uncertain','paused','reached','missed'])assert.equal(P.resumableCheckpoint(P.readCheckpoint(checkpoint(phase),key,'actual-fixture'),key,s),false);
 assert.equal(P.readCheckpoint(checkpoint('armed'),key,'different'),null);
 assert.equal(P.readCheckpoint({...checkpoint('armed'),scope:'other'},key,'actual-fixture'),null);
 assert.equal(P.readCheckpoint({...checkpoint('armed'),at:0},key,'actual-fixture'),null);
 assert.equal(P.resumableCheckpoint(r,{...key,throws:103},s),false);
});
test('刷新后仅原生同场景已核实活动自动恢复，pending、跨K、玩家停止均不发 Arm',async()=>{
 const storeKey=P.checkpointKey('17:42|all'),raid={reg:'kanto',date:'date',id:132};
 for(const phase of ['armed','pending','uncertain','stopped']){
  const record=checkpoint(phase);if(phase==='stopped')record.resume=false;
  const h=fixture({storage:memoryStorage({[storeKey]:record}),activeRaid:raid,K:40,initialThrows:102});
  await tick();await tick();await h.pulse();
  assert.equal(h.get('plan-k').textContent,'K 98');assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,phase==='armed'?1:0);
 }
 const h=fixture({storage:memoryStorage({[storeKey]:checkpoint('armed')}),K:99,initialThrows:161});await tick();await tick();await h.pulse();
 assert.match(h.get('monitor').textContent,/越过原定 K/);assert.equal(h.armCalls.length,0);
});
test('Arm 前先写 pending；用户停止与原生结果未知均不保留自动恢复',async()=>{
 const storage=memoryStorage(),key=P.checkpointKey('17:42|all'),h=fixture({storage});await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();await tick();await tick();
 const phases=storage.writes.map(w=>w[key]?.phase);assert.deepEqual(phases.slice(0,2),['pending','armed']);
 h.reply({phase:'uncertain',reason:'落盘未确认',K:38});await h.pulse(100);
 assert.equal(storage.data[key].phase,'uncertain');assert.equal(storage.data[key].resume,false);
});

test('真正隐藏后已确认原生退出，返回前台自动恢复原目标；不成功退出则停',async()=>{
 const storeKey=P.checkpointKey('17:42|all'),store=memoryStorage(),h=fixture({storage:store});
 await tick();await h.select('zone:150:150:0');h.get('auto-stop').click();await tick();await tick();
 h.change({K:39,throws:101,raid:null});h.reply({phase:'stopped',reason:'已原生退出',K:39});h.hide(true);await tick();await tick();
 assert.equal(store.data[storeKey].phase,'stopped');assert.equal(store.data[storeKey].resume,true);
 h.hide(false);await h.pulse();await tick();await tick();
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').length,2);assert.equal(h.armCalls.filter(x=>x.command==='bossPadArm').at(-1).fields.targetK,98);
 const u=fixture({storage:memoryStorage()});await tick();await u.select('zone:150:150:0');u.get('auto-stop').click();await tick();await tick();
 u.reply({phase:'uncertain',reason:'退出回执未知',K:38});u.hide(true);await tick();u.hide(false);await u.pulse();
 assert.equal(u.armCalls.filter(x=>x.command==='bossPadArm').length,1);
});

test('指定目标自动抓默认关闭，显式勾选后只在 K−1 一次原生出发并等待结果',async()=>{
 const h=fixture({K:97,raids:false,targetCapability:true,storage:memoryStorage()});await tick();await h.select('zone:150:150:0');
 assert.equal(h.get('auto-target').checked,false);assert.equal(h.get('auto-target-row').hidden,false);
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadTargetArm');assert.equal(calls.length,1);assert.equal(calls[0].fields.targetK,98);assert.equal(calls[0].fields.consent,true);
 h.change({K:98,throws:101});h.reply({phase:'target-caught',reason:'指定神兽入包已核实',K:98});await h.pulse(100);await h.pulse();
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadTargetArm').length,1);assert.match(h.get('monitor').textContent,/入包已核实/);
});
test('目标自动捕获原生未知回执，不再出发且 checkpoint 不授恢复许可',async()=>{
 const store=memoryStorage(),h=fixture({K:97,raids:false,targetCapability:true,storage:store});await tick();await h.select('zone:150:150:0');
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 h.reply({phase:'uncertain',reason:'原生回执未知',K:97});await h.pulse(100);await h.pulse();
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadTargetArm').length,1);
 assert.equal(store.data[P.checkpointKey('17:42|all')].resume,false);
});

test('精英异色只在专门原生契约已核实并明确勾选时执行该异色目标',async()=>{
 for(const available of [false,true]){
 const h=fixture({K:97,raids:false,targetCapability:true,eliteCapability:available,eliteTarget:true,storage:memoryStorage()});await tick();await h.select('zone:150:150:1');
 assert.equal(h.get('auto-target-row').hidden,!available);assert.equal(h.get('auto-target').checked,false);
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadTargetArm');assert.equal(calls.length,available?1:0);
 if(available){assert.equal(calls[0].fields.source.key,'zone:150:150:1');assert.equal(calls[0].fields.source.chroma,true);assert.equal(calls[0].fields.targetK,98);}
 }
});

test('Mega指定目标只在独立能力已核实且主动勾选时执行，未认证仍保留手动',async()=>{
 for(const available of [false,true]){
 const h=fixture({K:97,raids:false,targetCapability:true,megaCapability:available,megaTarget:true,storage:memoryStorage()});await tick();await h.select('zone:73831:73831:0');
 assert.equal(h.get('auto-target-row').hidden,!available);assert.equal(h.get('auto-target').checked,false);
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadTargetArm');assert.equal(calls.length,available?1:0);
 if(available)assert.equal(calls[0].fields.source.key,'zone:73831:73831:0');
 }
});

test('每日团闪选择指定日期地区形态，不默认启动或代选其他来源',async()=>{
 for(const available of [false,true]){
 const h=fixture({K:97,raids:true,targetCapability:true,raidTargetCapability:available,storage:memoryStorage()});await tick();await h.select('raid:kanto:date:132');
 assert.equal(h.get('auto-target-row').hidden,!available);assert.equal(h.get('auto-target').checked,false);
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadTargetArm');assert.equal(calls.length,available?1:0);
 if(available){assert.equal(calls[0].fields.source.key,'raid:kanto:date:132');assert.equal(calls[0].fields.targetK,98);}
 }
});

test('世界首领指定普通及异色仅按独立原生能力和显式授权执行',async()=>{
 for(const available of [false,true])for(const key of ['world:1','world:1:shiny:493']){
 const h=fixture({K:97,raids:false,targetCapability:true,worldTargetCapability:available,worldTarget:true,storage:memoryStorage()});await tick();await h.select(key);
 assert.equal(h.get('auto-target-row').hidden,!available);assert.equal(h.get('auto-target').checked,false);
 h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadTargetArm');assert.equal(calls.length,available?1:0);
 if(available){assert.equal(calls[0].fields.source.key,key);assert.equal(calls[0].fields.targetK,98);}
 }
});

test('普通游走只列自然遭遇目标，显示位置时效与大师球说明，永不代投',async()=>{
 const h=fixture({K:97,raids:false,targetCapability:true,roamTarget:true,storage:memoryStorage()});await tick();await h.select('roam:243');
 assert.equal(h.get('auto-target-row').hidden,true);h.get('auto-target').checked=true;h.get('auto-stop').click();await tick();await tick();await tick();
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadTargetArm').length,0);assert.match(h.get('monitor').textContent,/自然遭遇/);assert.match(h.get('monitor').textContent,/大师球/);assert.match(h.get('monitor').textContent,/位置可能变化/);
});

test('到位后指定游走自然出现时不拦，遇到其他定点或游走才提醒',async()=>{
 const h=fixture({K:97,raids:false,targetCapability:true,roamTarget:true,storage:memoryStorage()});await tick();await h.select('roam:243');h.get('auto-stop').click();await tick();await tick();await tick();
 h.change({battle:{roam:true,enemies:[{id:243}]}});await h.pulse();assert.match(h.get('monitor').textContent,/已自然遇到指定游走目标/);
 h.change({battle:{roam:true,enemies:[{id:244}]}});await h.pulse();assert.match(h.get('monitor').textContent,/请立即手动暂停或离开/);
});

test('额外四类默认关闭，保底增长纳入非命中区间，遇命中换已授权来源，无替代停止',()=>{
 const a={key:'zone:151:151:0',id:151,foe:151,padRisk:{kind:'normal',p:.1,tries:249,from:250,growth:.1,cap:1,ready:true}},b={key:'world:1',id:493,foe:493,padRisk:{kind:'world',p:.01,tries:0,from:0,growth:0,cap:1,ready:true}};
 const r={start:10,draws:[.9,.6,.2,.9],options:[a,b]};assert.deepEqual(P.optionalSources(r,15,'manual'),[]);assert.equal(P.optionalProbability(a,1),.2);
 const allowed=new Set([a.key,b.key]);const route=P.optionalRoute(r,15,'manual',allowed,new Set(),null,a.key);assert.deepEqual(route.segments,[{key:a.key,from:11,until:11},{key:b.key,from:12,until:12}]);assert.equal(route.remaining,2);
 assert.equal(P.optionalSources(r,15,a.key,allowed).some(x=>x.key===a.key),false);assert.equal(P.optionalSources(r,15,'manual',allowed,new Set([a.key])).some(x=>x.key===a.key),false);
 const expired={...b,padRisk:{...b.padRisk,end:100}};assert.equal(P.optionalSources({...r,options:[expired]},15,'manual',new Set([b.key]),new Set(),null,101)[0].covered,0);
});
test('额外来源每只勾选且显式前台自动确认后才出发，愿望清单保护、隐藏停止、刷新不重发',async()=>{
 const store=memoryStorage(),h=fixture({K:38,raids:false,optionalTarget:true,optionalCapability:true,targetCapability:true,wishes:[{mode:'mon',id:493}],storage:store});await tick();await h.select('zone:150:150:0');
 const details=h.get('optional');details.open=true;details.ontoggle();await tick();const rows=h.get('optional-list').children;assert.equal(rows.length,4);assert(rows.every(row=>row.children[0].checked===false));assert.equal(h.get('optional-run').checked,false);
 const world=rows.find(row=>row.children[0].dataset.source==='world:1').children[0];assert.equal(world.disabled,true);const normal=rows.find(row=>row.children[0].dataset.source==='zone:151:151:0').children[0];normal.checked=true;normal.onchange();
 h.get('source').value='zone:151:151:0';h.get('source').onchange();assert.equal(h.get('auto-stop').hidden,true);
 h.get('optional-run').checked=true;h.get('optional-run').onchange();assert.equal(h.get('auto-stop').hidden,false);h.get('auto-stop').click();await tick();await tick();await tick();
 const arm=h.armCalls.filter(x=>x.command==='bossPadOptionalArm');assert.equal(arm.length,1);assert.equal(arm[0].fields.source.key,'zone:151:151:0');assert.equal(arm[0].fields.stopK,39);assert.equal(arm[0].fields.targetK,98);assert.equal(arm[0].fields.startK,38);assert.equal(arm[0].fields.consent,true);
 const saved=store.data[P.checkpointKey('17:42|all')];assert.equal(saved.resume,false);assert.equal(saved.optional,true);assert.equal(saved.sourceStopK,39);
 h.reply({phase:'stopped',reason:'原生退出',K:38});h.hide(true);await tick();assert.equal(h.armCalls.filter(x=>x.command==='bossPadOptionalArm').length,1);
 const restored=fixture({K:38,raids:false,optionalTarget:true,optionalCapability:true,targetCapability:true,storage:store});await tick();await tick();assert.equal(restored.armCalls.filter(x=>x.command==='bossPadOptionalArm').length,0);assert.equal(restored.get('optional-run').checked,false);
});
test('额外源第一处达到预计命中边界，真实退出回执后只换到另一明确勾选的安全源',async()=>{
 const store=memoryStorage(),h=fixture({K:38,raids:false,optionalTarget:true,optionalCapability:true,targetCapability:true,eliteCapability:true,storage:store});await tick();await h.select('zone:150:150:0');const details=h.get('optional');details.open=true;details.ontoggle();await tick();
 for(const key of ['zone:151:151:0','zone:721:721:1']){const check=h.get('optional-list').children.find(row=>row.children[0].dataset.source===key).children[0];check.checked=true;check.onchange();}
 h.get('source').value='zone:151:151:0';h.get('source').onchange();h.get('optional-run').checked=true;h.get('optional-run').onchange();h.get('auto-stop').click();await tick();await tick();await tick();
 assert.equal(h.armCalls.filter(x=>x.command==='bossPadOptionalArm').length,1);h.change({K:39,throws:101});h.reply({phase:'optional-ended',reason:'下一球可能命中，已原生退出',K:39});await h.pulse(100);await tick();await tick();await tick();
 const calls=h.armCalls.filter(x=>x.command==='bossPadOptionalArm');assert.equal(calls.length,2);assert.equal(calls[1].fields.source.key,'zone:721:721:1');assert.equal(calls[1].fields.targetK,98);assert.equal(calls[1].fields.startK,39);assert.equal(calls[1].fields.startThrows,101);assert.equal(calls[1].fields.stopK,97);
 h.change({K:98,throws:160});h.reply({phase:'uncertain',reason:'越过安全区间',K:98});await h.pulse(100);await tick();assert.equal(h.armCalls.filter(x=>x.command==='bossPadOptionalArm').length,2);assert.equal(store.data[P.checkpointKey('17:42|all')].resume,false);
});

test('原生垫刀速度按需隔离试算、显示样本；取消与隐藏不调用任何原生动作',async()=>{
 const h=fixture({K:38,raids:true,optionalTarget:true,targetCapability:true,optionalCapability:true});await tick();await h.select('zone:150:150:0');assert.equal(h.paceCalls.length,0);const p=h.get('pace');assert.equal(p.disabled,false);await p.onclick();assert(h.paceCalls.length>0&&h.paceCalls.length<=4);assert.match(h.get('pace-note').textContent,/52 秒\/K.*2 球.*失败 33%/);const first=h.paceCalls.length;await p.onclick();assert.equal(h.paceCalls.length,first);assert.equal(h.armCalls.length,0);
 const h2=fixture({K:38,raids:true});await tick();await h2.select('zone:150:150:0');let resolve;h2.setPaceWait(new Promise(r=>resolve=r));const started=h2.get('pace').onclick();await tick();const n=h2.readerCloses;h2.hide(true);assert(h2.readerCloses>n);resolve();await started;assert.equal(h2.armCalls.length,0);assert.match(h2.get('pace-note').textContent,/取消/);
});
