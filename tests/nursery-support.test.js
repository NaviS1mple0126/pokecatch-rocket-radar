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
function harness(){
 const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,{open:true,value:'',textContent:'',innerHTML:'',options:[],replaceChildren(){this.options=[];this.value='';},appendChild(o){this.options.push(o);},ownerDocument:{createElement(){return {};}}});return elements.get(id);};
 const trainer={id:42,since:100},s={trainer,mons:[{uid:'j',id:385,rank:4},{uid:'v',id:494,rank:0},{uid:'q',id:1,level:10}],team:[],pension:{mons:[{mon:{uid:'train',id:4,level:20,reg:'kanto'}}]},adv:{badges:[]}};
 const live={complete:true,clockSure:true,lost:false,scope:'100:42|all',gameTime:3000000,residents:[{uid:'train',id:4,level:20}]};
 let release,closed=0,count=0,lastUid='',hash='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';
 const w={PCG_SAVE:{raw:()=>JSON.stringify(s),parse:JSON.parse,read:()=>s},PCG_NATIVE_NAVIGATION:{nurseryStatus:()=>live},
 PCG_RAID_POOL:{identity:()=>'/bundle/app.js|'+hash,openReader:()=>({close(){closed++;},ready:Promise.resolve([{task:async(name,a)=>{assert.equal(name,'nurserySupport');assert.deepEqual([...a.training],['q']);count++;lastUid=a.uid;await new Promise(r=>release=r);return {...variants({prize:{key:'levels',n:70},basis:[{uid:'train',id:4,reg:'kanto',lent:false,cap:100,level:20}],calendar:Array.from({length:a.horizon},(_,i)=>({k:28+i,prize:i?{key:'money',n:9}:{key:'levels',n:70}}))}),uid:a.uid,slots:2,candidates:[{uid:'j',id:385},{uid:'v',id:494}]};}}])})}};
 vm.runInNewContext(fs.readFileSync('nursery-support-ui.js','utf8'),{window:w});
 el('pc-support-horizon').value='20';const h=w.PCG_NURSERY_SUPPORT_UI.bind(el,()=>['q']);return {el,h,s,live,release:()=>release?.(),unknown:()=>hash='unknown',count:()=>count,lastUid:()=>lastUid,closed:()=>closed};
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
