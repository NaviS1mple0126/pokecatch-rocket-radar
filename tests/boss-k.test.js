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
function fixture({K=38,auth=true,raids=true,activeRaid=null,offlineBusy=false,rotom=false}={}){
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
 const doc={hidden:false,getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),addEventListener(){}};
 let live={scope:'17:42|all',revision:1,K,raid:activeRaid},padReply={phase:'armed',reason:'垫刀中',K},armCalls=[],sweeps=[],holds=[],timers=new Map(),serial=0;
 const options=()=>[{key:'normal',base:true,label:'普通神兽',prob:.01},{key:'roam',base:true,label:'游走神兽',prob:.1},{key:'rotom',base:true,label:'洛托姆静态',prob:.1,onceUsed:!rotom,night:true,unlocked:true,chapter:49},
 {key:'zone:150:150:0',id:150,foe:150,region:'kanto',label:'普通神兽',prob:.01},
 ...(raids?[{key:'raid:kanto:date:132',id:132,foe:132,region:'kanto',date:'date',label:'每日团闪',prob:.01,pity:0,pityLimit:150},{key:'raid:johto:date:201',id:201,foe:201,region:'johto',date:'date',label:'每日团闪',prob:.008,pity:0,pityLimit:150}]:[])];
 const r=()=>({start:live.K,draws:Array.from({length:3000},(_,i)=>{const k=live.K+i+1;return k===98?.1:k===40?.5:1-1e-6;}),options:options()});
 const cfg={scope:live.scope,on:auth};const save=()=>({trainer:{since:17,id:42},bossN:live.K});
 const context={document:doc,console,Date,CustomEvent:class{constructor(name,{detail}){this.detail=detail;}},dispatchEvent:e=>holds.push(e.detail),addEventListener(){},
 setInterval:(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;},clearInterval:id=>timers.delete(id),setTimeout(){},
 PCG_NATIVE_NAVIGATION:{bossState:()=>live,bossPad:(command,fields)=>{if(command==='bossPadCheck')return {verified:true,rotom:true,raid:true};armCalls.push({command,fields});if(command==='bossPadCancel')return {phase:'stopped',reason:'已停止',K:live.K};if(command==='bossPadArm')return {phase:'armed',reason:'垫刀中',K:live.K};return padReply;}},
 PCG_SAVE:{raw:()=>JSON.stringify(save()),parse:JSON.parse,read:save},PCG_RAID_POOL:{identity:()=> 'actual-fixture',openReader:()=>({ready:Promise.resolve([{task:async()=>r()}]),close(){}})},
 PCG_MON_VISUALS:{name:id=>({150:'超梦',132:'百变怪',201:'未知图腾'}[id])},PCG_UPDATE_UI:{riskAccepted:()=>true},
 PCG_OFFLINE_TRANSITION_ALLOWED:()=>true,PCG_OFFLINE_AUTO_V2_API:{cfg,busy:offlineBusy,todaySummary:()=>null,setOn:async(on)=>{cfg.on=on;}},
 PCG_LEGEND_SWEEP_API:{setSweepList:list=>sweeps.push({list}),sweep:async(_,w,ms,options)=>{sweeps.push({options});return {ok:true,done:1};}}};
 context.window=context;vm.runInNewContext(code,context);
 const get=id=>elements.get('pc-boss-k'+(id?'-'+id:''));
 return {context,get,cfg,armCalls,sweeps,holds,async select(key){get('target').value=key;get('target').onchange();await tick();},
 async pulse(ms=1000){for(const t of [...timers.values()])if(t.ms===ms)t.fn();await tick();await tick();},
 change(values){live={...live,...values};},reply(r){padReply=r;},setRaidAvailable(value){raids=value;},setRotomAvailable(value){rotom=value;}};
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
