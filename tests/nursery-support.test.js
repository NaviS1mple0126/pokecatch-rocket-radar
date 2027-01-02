'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const u=require('../nursery-support-ui.js'),pkg=require('../scripts/package.cjs'),manifest=require('../manifest.json');
const variants=(a)=>({current:[],variants:[{label:'free',rank:4,key:'wish',hold:0,cooldown:0,k:28,prize:{key:'levels',n:70},...a}]});
test('上线入口与打包：预测不导致真实游戏执行',()=>{
 const m=require('../nursery-monitor.js').markup();assert.match(m,/pc-support-preview/);
 for(const k of ['nursery-support-ui.js','sandbox/nursery-support.js'])assert.ok(pkg.files().includes(k));
 assert.ok(manifest.content_scripts.find(x=>x.js?.includes('nursery-monitor.js')).js.includes('nursery-support-ui.js'));
 assert.match(fs.readFileSync('sandbox/raidlab.html','utf8'),/src="nursery-support.js"/);
 const s=fs.readFileSync('sandbox/nursery-support.js','utf8');assert.doesNotMatch(s,/\.(makeWish|toPension|swapPension|save|fromPension|giveGeode|useItem)\s*\(/);
});
test('不把升级、全满和零收益混为一谈',()=>{
 assert.match(u.render(variants({prize:{key:'money',n:1200}})),/下次不是升级：金币/);
 assert.match(u.render(variants({members:[{id:1,level:10,after:80}]})),/不会全部到 Lv.100/);
 assert.match(u.render(variants({members:[{id:1,level:55,after:100}]})),/全部达到 Lv.100/);
 assert.match(u.render(variants({members:[{id:1,level:100,after:100}]})),/无等级收益/);
 assert.match(u.render(variants({members:[]})),/无等级收益/);
 assert.doesNotMatch(u.render(variants({blocked:'<script>拒绝'})),/<script>/);
});
function harness(onTimer){
 const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,{open:true,value:'',textContent:'',innerHTML:'',options:[],replaceChildren(){this.options=[];this.value='';},appendChild(o){this.options.push(o);},ownerDocument:{createElement(){return {};}}});return elements.get(id);};
 const trainer={id:42,since:100},s={trainer,mons:[{uid:'j',id:385,rank:4},{uid:'v',id:494,rank:0},{uid:'q',id:1,level:10}],team:[],pension:{mons:[{mon:{uid:'train',id:4,level:20,reg:'kanto'}}]},adv:{badges:[]}};
 const live={complete:true,clockSure:true,lost:false,scope:'100:42|all',gameTime:3000000,residents:[{uid:'train',id:4,level:20}]};
 let release,closed=0,count=0,lastUid='',hash='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';live.nurseryRuleBuild=hash;
 const w={PCG_SAVE:{raw:()=>JSON.stringify(s),parse:JSON.parse,read:()=>s},PCG_NATIVE_NAVIGATION:{nurseryStatus:()=>live},
 PCG_RAID_POOL:{identity:()=>'/bundle/app.js|'+hash,openReader:()=>({close(){closed++;},ready:Promise.resolve([{task:async(name,a)=>{assert.equal(name,'nurserySupport');assert.deepEqual([...a.training],['q']);count++;lastUid=a.uid;await new Promise(r=>release=r);return {...variants({prize:{key:'levels',n:70},basis:[{uid:'train',id:4,reg:'kanto',lent:false,cap:100,level:20}],calendar:Array.from({length:a.horizon},(_,i)=>({k:28+i,prize:i?{key:'money',n:9}:{key:'levels',n:70}}))}),uid:a.uid,slots:2,candidates:[{uid:'j',id:385},{uid:'v',id:494}]};}}])})}};
 if(onTimer){w.setTimeout=(cb,ms)=>{if(ms!==20000)setImmediate(()=>{onTimer(ms,live);cb();});return 1;};w.clearTimeout=()=>{};}
 vm.runInNewContext(fs.readFileSync('nursery-support-ui.js','utf8'),{window:w});
 el('pc-support-horizon').value='20';const h=w.PCG_NURSERY_SUPPORT_UI.bind(el,()=>['q']);return {el,h,s,live,release:()=>release?.(),unknown:(v='unknown')=>hash=v,count:()=>count,lastUid:()=>lastUid,closed:()=>closed};
}
const flush=()=>new Promise(setImmediate);
test('实际绑定入口：正常训练和候补升级不重启 reader，实时更新收益',async()=>{
 const a=harness();a.el('pc-support-preview').ontoggle();assert.equal(a.count(),0);const run=a.el('pc-support-refresh').onclick();await flush();a.release();await run;await flush();
 assert.match(a.el('pc-support-result').innerHTML,/金币/);assert.equal(a.count(),1);
 a.s.mons[1].level++;a.live.residents[0].level=30;a.h.pulse();assert.match(a.el('pc-support-result').innerHTML,/Lv.30 → <b>100/);assert.equal(a.count(),1);
});
test('账号切换、关闭、未知构建均不显示过期的成功',async()=>{
 for(const mode of ['account','close','build']){
  const a=harness();if(mode==='build')a.unknown();
  const box=a.el('pc-support-preview');box.ontoggle();assert.equal(a.count(),0);a.el('pc-support-refresh').onclick();await flush();
  if(mode==='account')a.live.scope='100:99|all';if(mode==='close'){box.open=false;box.ontoggle();}
  a.release();await flush();assert.doesNotMatch(a.el('pc-support-result').innerHTML,/金币/);
  if(mode==='build')assert.equal(a.count(),0);assert.ok(a.closed()>0);
 }
});

test('实际查询：未列入旧整包名单、已核实同一原生规则即可查询；回包期间撤销则隐藏',async()=>{
 for(const revoke of [false,true]){
  const a=harness(),digest='e'.repeat(64);a.unknown(digest);a.live.nurseryRuleBuild=digest;
  a.el('pc-support-preview').ontoggle();assert.equal(a.count(),0);
  const run=a.el('pc-support-refresh').onclick();await flush();assert.equal(a.count(),1);
  if(revoke)a.live.nurseryRuleBuild=null;
  a.release();await run;
  assert.equal(a.el('pc-support-result').innerHTML.includes('金币'),!revoke);
 }
});
test('已打开的查询在规则稍后就绪时原地完成，无刷新、无二次点击',async()=>{
 const digest='c'.repeat(64);let waits=0;
 const a=harness((ms,live)=>{waits++;if(waits===2)live.nurseryRuleBuild=digest;});a.unknown(digest);
 a.el('pc-support-preview').ontoggle();const run=a.el('pc-support-refresh').onclick();
 for(let i=0;i<10&&!a.count();i++)await flush();
 assert.equal(waits,2);assert.equal(a.count(),1);a.release();await run;
 assert.match(a.el('pc-support-result').innerHTML,/金币/);
});
test('打开时快照未就绪，不必关闭重开面板，首次查询能初始化并完成',async()=>{
 const a=harness();a.live.lost=true;a.el('pc-support-preview').ontoggle();a.live.lost=false;
 const run=a.el('pc-support-refresh').onclick();await flush();assert.equal(a.count(),1);a.release();await run;
 assert.match(a.el('pc-support-result').innerHTML,/金币/);
});
test('按需查询在长等待后关闭副本，规则就绪自动续接；用户收起则不再运行',async()=>{
 for(const close of [false,true]){
  const a=harness(()=>{}),digest='f'.repeat(64);a.unknown(digest);const box=a.el('pc-support-preview');
  box.ontoggle();await a.el('pc-support-refresh').onclick();assert.equal(a.count(),0);assert.ok(a.closed()>0);
  if(close){box.open=false;box.ontoggle();}
  a.live.nurseryRuleBuild=digest;a.h.pulse();await flush();assert.equal(a.count(),close?0:1);
  a.release();await flush();
 }
});
test('祈愿日历明确区分最近升级和全100，不累计，逐项保留20条奖励',()=>{
 const rows=Array.from({length:20},(_,i)=>({k:i+28,prize:{key:'money',n:150000}}));
 rows[3]={k:31,prize:{key:'levels',n:70},delta:170,all100:false};
 rows[12]={k:40,prize:{key:'levels',n:100},delta:248,all100:true};
 rows[18]={k:46,prize:{key:'geode',n:1,t:3}};
 const html=u.render(variants({calendar:rows}));
 assert.match(html,/最近升级<\/strong> 第 31 次 · 还需祈愿 4 次（含该次）/);
 assert.match(html,/当前训练位全100<\/strong> 第 40 次 · 还需祈愿 13 次（含该次）/);
 assert.match(html,/每次冷却24小时，等待不能跳过/);assert.match(html,/查看全部 20 次奖励/);
 assert.match(html,/传说晶洞 ×1/);assert.match(html,/每只最多 \+100 级/);
 assert.equal((html.match(/pc-support-calendar-list/g)||[]).length,1);
 assert.equal((html.match(/class="pc-support-calendar-hit"/g)||[]).length,2);
 const zero=rows.map(r=>({...r,delta:0,all100:false}));
 assert.match(u.render(variants({calendar:zero})),/未来20次内无此有效升级机会/);
 assert.match(u.render(variants({calendar:zero})),/当前训练位无等级收益/);
});
test('实际绑定入口：许愿序号变化立即作废日历快照',async()=>{
 const a=harness();a.el('pc-support-preview').ontoggle();assert.equal(a.count(),0);const run=a.el('pc-support-refresh').onclick();await flush();a.release();await run;await flush();
 assert.match(a.el('pc-support-result').innerHTML,/金币/);a.s.pension.prep={wishes:1};a.h.pulse();
 assert.match(a.el('pc-support-result').textContent,/请重新查询/);assert.equal(a.el('pc-support-candidate').value,'j');
});

test('预测范围1至100：输入变更立即作废，非法输入不启动原生读取',async()=>{
 for(const bad of ['0','101','1.5','']){
  const a=harness();a.el('pc-support-horizon').value=bad;a.el('pc-support-preview').ontoggle();await a.el('pc-support-refresh').onclick();assert.equal(a.count(),0);assert.match(a.el('pc-support-result').textContent,/1至100/);
 }
 const a=harness();a.el('pc-support-preview').ontoggle();assert.equal(a.count(),0);const run=a.el('pc-support-refresh').onclick();await flush();a.release();await run;await flush();
 a.el('pc-support-horizon').value='100';a.el('pc-support-horizon').oninput();assert.match(a.el('pc-support-result').textContent,/预测次数已改变/);
});

test('实时收益可独立从最新等级更新；未知成员不声称旧收益有效',()=>{
 const base={current:[],variants:[{prize:{key:'levels',n:70},basis:[{uid:'a',id:4,reg:'kanto',lent:false,cap:100,level:20}],calendar:[{k:1,prize:{key:'levels',n:70},delta:70,all100:false}]}]};
 const frame={s:{team:[],mons:[],pension:{mons:[{mon:{uid:'a',id:4,reg:'kanto',level:20}}]}},q:[],live:{residents:[{uid:'a',id:4,level:31}]}};
 const v=u.trainingView(base,frame).variants[0];assert.equal(v.members[0].after,100);assert.equal(v.calendar[0].delta,69);assert.equal(v.calendar[0].all100,true);
 frame.live.residents=[{uid:'b',id:7,level:50}];const unknown=u.trainingView(base,frame).variants[0];assert.equal(unknown.gainUnknown,true);assert.equal(unknown.calendar[0].delta,undefined);assert.equal(unknown.calendar[0].prize.n,70);
});

test('默认先异色基拉祈、再高阶、稳定UID，无异色用普通',()=>{
 const mons=[{uid:'a',id:385,rank:5},{uid:'b',id:385,rank:4,shiny:true},{uid:'d',id:385,rank:5,shiny:true},{uid:'c',id:385,rank:5,shiny:true}];
 assert.equal(u.defaultWish(mons).uid,'c');assert.equal(u.defaultWish(mons.slice(0,2)).uid,'b');assert.equal(u.defaultWish(mons.slice(0,1)).uid,'a');
});

test('查找编号或闪光候选：基拉祈置顶，保留当前手选项',()=>{
 const mons=[{uid:'a',id:385,rank:4},{uid:'b',id:385,rank:3,shiny:true},{uid:'v',id:494,rank:5,shiny:true},{uid:'c',id:385,rank:5,shiny:true}];
 assert.deepEqual(u.filterCandidates(mons,'',null).map(m=>m.uid),['c','b','a','v']);
 assert.deepEqual(u.filterCandidates(mons,'385 闪光','a').map(m=>m.uid),['c','b','a']);
 assert.deepEqual(u.filterCandidates(mons,'494','a').map(m=>m.uid),['a','v']);
});

test('打开和输入筛选不查询；点击查询与回车只启动一次，手动切换不自动加载',async()=>{
 const a=harness();a.el('pc-support-preview').ontoggle();assert.equal(a.count(),0);
 a.el('pc-support-search').value='385';a.el('pc-support-search').oninput();assert.equal(a.count(),0);
 a.el('pc-support-search').onkeydown({key:'Enter',preventDefault(){}});await flush();assert.equal(a.count(),1);
 a.el('pc-support-refresh').onclick();await flush();assert.equal(a.count(),1);
 a.release();await flush();assert.match(a.el('pc-support-result').innerHTML,/金币/);
 a.el('pc-support-candidate').onchange();assert.equal(a.count(),1);assert.match(a.el('pc-support-result').textContent,/点击查询/);
});

test('输入其它辅助后明确查询只查询匹配项；无匹配不启动reader',async()=>{
 const a=harness();a.el('pc-support-preview').ontoggle();assert.equal(a.el('pc-support-candidate').value,'j');
 a.el('pc-support-search').value='494';a.el('pc-support-search').oninput();assert.equal(a.count(),0);assert.equal(a.el('pc-support-candidate').value,'j');
 const run=a.el('pc-support-refresh').onclick();await flush();assert.equal(a.lastUid(),'v');a.release();await run;
 a.el('pc-support-search').value='无此结果';a.el('pc-support-search').oninput();await a.el('pc-support-refresh').onclick();assert.equal(a.count(),1);assert.match(a.el('pc-support-result').textContent,/没有匹配/);
});

test('留置中的相容替换仍显示预测、明确等待；冲突方案不显示奖励',()=>{
 const html=u.render(variants({replaceWait:45*60000,calendar:Array.from({length:20},(_,i)=>({k:i+28,prize:{key:'money',n:1}}))}));
 assert.match(html,/暂不能实际替换 · 最早 45 分钟 后/);assert.match(html,/祈愿日历/);
 const blocked=u.render(variants({blocked:'即使留置结束，与另一在位辅助仍不相容'}));assert.doesNotMatch(blocked,/祈愿日历/);
});

test('闪蛋预览展示精灵、异色图鉴和原生重复转经验，日历保留逐次奖励',()=>{
 const eggs=[{k:28,prize:{key:'egg',eggId:1,eggShiny:true,eggNew:true,eggRegistered:false,eggDuplicate:false}},{k:29,prize:{key:'egg',eggId:4,eggShiny:true,eggNew:false,eggRegistered:true,eggDuplicate:true}}];
 const html=u.render(variants({prize:eggs[0].prize,calendar:eggs}));
 assert.match(html,/闪光蛋 · #1 · 新异色图鉴/);
 assert.match(html,/最近闪蛋/);assert.match(html,/#4/);assert.match(html,/重复转经验/);
 assert.match(html,/无需空孵化位/);assert.match(html,/查看全部 2 次奖励/);
});
test('异色图鉴、库存、交易中和地下暂存改变即作废；普通训练等级改变不会重查',()=>{
 const s={trainer:{id:42,since:100},mons:[{uid:'j',id:385,rank:4,shiny:true}],pension:{mons:[{mon:{uid:'train',id:4,level:20,reg:'kanto'}}]},dex:{},adv:{badges:[]}},live={supportSlots:2};
 const stamp=()=>u.rewardStamp(s,live,'j'),start=stamp();
 s.pension.mons[0].mon.level=21;assert.equal(stamp(),start);
 s.dex[1]={caught:1};assert.equal(stamp(),start);
 s.dex[1].shiny=true;assert.notEqual(stamp(),start);delete s.dex[1];
 const check=(key,value)=>{s[key]=value;assert.notEqual(stamp(),start,key);delete s[key];};
 check('under',{slots:[{mons:[{id:1,shiny:true,reg:'kanto'}]}]});
 check('tradeOut',{mon:{id:1,shiny:true,reg:'kanto'}});
 check('mktOut',[{mon:{id:4,shiny:true,reg:'johto'}}]);
 check('worldOuts',[{mon:{id:25,shiny:true,reg:'kanto'}}]);
 s.mons.push({id:16,shiny:true,reg:'kanto'});assert.notEqual(stamp(),start);
});
test('辅助预测独立子页保留单一入口和返回，避免把所有预测挤进训练看板',()=>{
 require('../nursery-task-ui.js');const mark=globalThis.PCG_NURSERY_TASK_UI.markup('<div id="pc-nursery-body"></div>',u.markup());
 const home=mark.indexOf('id="pc-nursery-task-home"'),task=mark.indexOf('id="pc-nursery-task-support"'),preview=mark.indexOf('id="pc-support-preview"');
 assert.ok(home<mark.indexOf('id="pc-nursery-task-support-open"')&&mark.indexOf('id="pc-nursery-body"')<task&&task<preview);
 assert.match(mark,/id="pc-nursery-task-support" hidden/);
 assert.match(mark,/id="pc-nursery-task-support-back"/);
});

test('双子页保留完整预测，策略按明确训练目标重算且保护手动成员/繁育亲代',()=>{
 const shared=require('../nursery-strategy-plan.js');
 const q=(uid,id,level,current,protectedMember,target)=>({uid,id,level,after:Math.min(100,level+70),cap:100,target,current,protected:protectedMember,eligible:true,gain:Math.min(100,level+70)-level,graduates:target!==null&&level<target&&level+70>=target,canLay:false});
 const basis=[q('manual',1,30,true,true,null),q('parent',4,50,true,true,100),q('old',7,90,true,false,100),q('new',25,1,false,false,100)];
 const strategy={available:true,basis,slots:3,parentKnown:true,dittoActive:false,amount:70};
 strategy.graduate=shared.recommend(basis,3,true,false,'graduate',70);strategy.gain=shared.recommend(basis,3,true,false,'gain',70);
 const frame={s:{trainer:{id:42,since:100},mons:[{uid:'j',id:385,shiny:true,rank:4},{uid:'new',id:25,level:1}],pension:{mons:basis.filter(m=>m.current).map(m=>({mon:{uid:m.uid,id:m.id,level:m.level}}))}},live:{scope:'100:42|all',residents:basis.filter(m=>m.current).map(m=>({...m}))},ctx:{ready:true,idle:true,trainingTargets:[{uid:'old',target:100},{uid:'new',target:100},{uid:'parent',target:100}],parentUids:['parent']}};
 const v={label:'free',rank:4,key:'wish',k:28,prize:{key:'levels',n:70},cooldown:0,hold:0,strategy};
 const model={uid:'j',slots:2,current:[],candidates:[{uid:'j',id:385,shiny:true}],variants:[v]};
 const gain=u.arrangement(model,v,'gain',frame);
 assert.deepEqual(gain.payload.guests,['manual','parent','new']);assert.deepEqual(gain.payload.supports,['j']);
 assert.deepEqual(u.arrangement(model,v,'graduate',frame).payload.guests,['manual','parent','old']);
 assert.match(u.renderStrategy(model,frame,{label:'free',method:'gain',available:true}),/最大等级收益/);
 assert.match(u.renderStrategy(model,frame,{label:'free',method:'gain',available:true,confirmed:true}),/确认安排/);
 assert.match(u.markup(),/智能策略<\/button>.*效果预测<\/button>/);
 const stable=u.membershipStamp(frame);frame.live.residents[0].level=40;assert.equal(u.membershipStamp(frame),stable);
 const refreshed=u.refreshStrategy(strategy,frame);assert.equal(refreshed.basis[0].level,40);
 frame.ctx.trainingTargets[0].target=95;assert.notEqual(u.membershipStamp(frame),stable);
 assert.equal(u.arrangement(model,{...v,replaceWait:10},'gain',frame).payload,undefined);
 frame.ctx.idle=false;assert.match(u.arrangement(model,v,'gain',frame).reason,/停止培育屋托管/);
 frame.ctx.idle=true;
 assert.match(u.arrangement(model,{...v,strategy:{...strategy,gain:{members:[basis[2],basis[3]]}}},'gain',frame).reason,/保留非名单成员/);
});
test('明确展示百变怪在位新增亲代风险；未知风险不能安排',()=>{
 const s={trainer:{id:42,since:100},mons:[{uid:'j',id:385},{uid:'new',id:25}],pension:{mons:[{sup:1,mon:{uid:'ditto',id:132}}]}};
 const frame={s,live:{scope:'100:42|all'},ctx:{ready:true,idle:true,trainingTargets:[{uid:'new',target:100}],parentUids:['ditto']}};
 const v={label:'free',rank:4,key:'wish',k:28,prize:{key:'levels',n:70},cooldown:0,hold:0,strategy:{gain:{members:[{uid:'new',id:25,level:1,after:71,target:100}],gain:70,graduates:0,breedingRisk:{added:['new'],unknown:false}}}};
 const model={uid:'j',slots:2,current:[{uid:'ditto',id:132,key:'eggs'}],candidates:[{uid:'j',id:385}],variants:[v]};
 assert.equal(u.arrangement(model,v,'gain',frame).payload.allowBreedingRisk,true);
 assert.match(u.renderStrategy(model,frame,{label:'free',method:'gain',available:true,confirmed:true}),/可能进入产蛋池/);
 assert.match(u.arrangement(model,{...v,label:'ditto'},'gain',frame).reason,/保留繁育辅助/);
 v.strategy.gain.breedingRisk.unknown=true;assert.match(u.arrangement(model,v,'gain',frame).reason,/产蛋条件待核实/);
});

test('主看板摘要仅使用已核实当前辅助身份，不触发原包读取',()=>{
 const M=require('../nursery-monitor.js'),s={pension:{mons:[{sup:1,mon:{id:132,shiny:true}},{sup:1,mon:{id:385}}]}};
 assert.match(M.supportSummary(s,{supportSlots:2,supportCount:2}),/#132 ✦.*#385/);
 assert.equal(M.supportSummary(s,{supportSlots:2,supportCount:1}),'祈愿预测');
 assert.doesNotMatch(M.supportSummary(s,{supportSlots:2,supportCount:2,clockSure:true,gameTime:3000000}),/祈愿就绪/);
 assert.match(M.supportSummary(s,{supportSlots:2,supportCount:2,clockSure:true,gameTime:3000000,wishMode:'daily'}),/祈愿就绪/);
});

test('辅助自动设置默认关、同页配置立即交给执行器，非运行持久保存后才回报',async()=>{
 const clean=u.cleanSupportAuto({enabled:true,locked:['b','a','a',null]});assert.deepEqual(clean,{enabled:true,locked:['a','b']});assert.deepEqual(u.cleanSupportAuto(null),{enabled:false,locked:[]});
 let calls=[],feed={enabled:false},armed=true;
 const opts={next:{enabled:true,locked:['a']},current:()=>true,ready:()=>true,active:()=>armed,feed:()=>feed,
  executor:{async updateSupportAuto(v,persist){calls.push(['update',v]);await persist({...feed,supportAuto:v});return {ok:true};}},
  async persist(f){calls.push(['persist',f]);feed=f;},edit(f){calls.push(['edit',f]);feed=f;return true;},async waitSaved(){calls.push(['verified']);}};
 assert.equal((await u.configureAuto(opts)).ok,true);assert.deepEqual(calls.map(a=>a[0]),['update','persist']);assert.equal(feed.supportAuto.enabled,true);
 armed=false;assert.equal((await u.configureAuto({...opts,next:{enabled:false,locked:[]}})).ok,true);assert.deepEqual(calls.slice(2).map(a=>a[0]),['edit','verified']);assert.equal(feed.supportAuto?.enabled??false,false);
 assert.equal((await u.configureAuto({...opts,current:()=>false})).ok,false);
});

test('定向余量只传同账号已核实的新鲜帧及准确蛋位证明，旧帧不授权辅助',()=>{
 require('../nursery-targets.js');
 const scope='1:2|all',feed={supportAuto:{enabled:true,locked:[]},breeding:{targets:[{id:25,quantity:3,parents:['p']}]}};
 const row={id:25,obtained:1,reserved:0,remaining:2,maxQuantity:3,unknown:false,mismatch:false};
 const view={scope,observedAt:1000,snapshotComplete:true,residents:[{uid:'p'}],supportUids:['ditto'],eggs:[{uid:'e'}],breeding:{eggIndex:8,progress:[row]}};
 assert.deepEqual(u.supportProgressProof(view,scope,feed,1100),{scope,observedAt:1000,eggIndex:8,residentUids:['p'],supportUids:['ditto'],eggUids:['e'],rows:[row]});
 assert.equal(u.supportProgressProof(view,scope,feed,2501),undefined);assert.equal(u.supportProgressProof(view,'2:2|all',feed,1100),undefined);
 row.unknown=true;assert.equal(u.supportProgressProof(view,scope,feed,1100),undefined);
});

test('辅助首屏先列当前原生状态，保留同一搜索、对象、次数和只读查询入口',()=>{
 const html=u.markup(),ids=['pc-support-current','pc-support-strategy-tab','pc-support-auto-box','pc-support-search','pc-support-candidate','pc-support-horizon','pc-support-refresh','pc-support-result'];
 for(const id of ids)assert.equal(html.split('id="'+id+'"').length,2);
 assert.ok(html.indexOf('id="pc-support-current"')<html.indexOf('id="pc-support-strategy-tab"'));
 const day=u.render(variants({calendar:[{k:28,prize:{key:'money',n:9}}]}));
 assert.match(day,/pc-support-calendar-summary/);assert.match(day,/查看全部 1 次奖励/);
});

test('定向蛋序协同默认关；保存开启项随原辅助授权，关闭不留下旧项',()=>{
 assert.deepEqual(u.cleanSupportAuto({enabled:false,locked:[]}),{enabled:false,locked:[]});
 const enabled={enabled:true,locked:['existing'],eggAware:true};
 assert.deepEqual(u.cleanSupportAuto(enabled),enabled);
 assert.deepEqual(u.cleanSupportAuto({...enabled,eggAware:false}),{enabled:true,locked:['existing']});
 assert.match(u.markup(),/id="pc-support-egg-aware" role="switch" aria-checked="false"/);
});

test('合法至尊晶洞在下次奖励及未来日历均按原生等级展示',()=>{
 const prize={key:'geode',t:4,n:1};
 const html=u.render(variants({prize,calendar:[{k:28,prize}]}));
 assert.match(html,/下次不是升级：至尊晶洞 ×1/);
 assert.match(html,/至尊晶洞 ×1/);
});
