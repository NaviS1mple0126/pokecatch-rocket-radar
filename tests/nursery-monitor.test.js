const test=require('node:test'),assert=require('node:assert/strict'),M=require('../nursery-monitor');
const state=()=>({scope:'same',observedAt:10000,gameTime:600000,clockSure:true,lost:false,complete:true,unlocked:true,slots:3,incubator:2,
 residents:[{uid:'x',id:25,level:40,ditto:false,candyMs:60000},{uid:'d',id:132,level:10,ditto:true,candyMs:60000}],
 eggs:[{uid:'e',laidAt:0,hatchAt:1200000},{uid:'f',laidAt:0,hatchAt:300000}],eggGoalMs:14400000,eggMs:7200000,breedingActive:true,candyGoalMs:300000,eggWait:0});
test('训练、孵化与可信时钟，只显示已记录的进度和明确状态',()=>{
 const s=state(),v=M.project(s,'same',10000);
 assert.equal(v.kind,'ready');assert.equal(v.residents[0].candyProgress,20);assert.equal(v.residents[0].candyRemaining,240000);
 assert.equal(v.residents[1].candyRemaining,null);assert.equal(v.eggs[0].progress,50);assert.equal(v.eggs[1].ready,true);
 assert.equal(v.eggProgress,50);assert.equal(v.eggProgressText,'已记录 2小时 / 4小时');assert.match(M.render(v),/已就绪/);
 const unknown=M.project({...s,clockSure:false},'same',10000);assert.equal(unknown.eggs[1].ready,null);assert.equal(unknown.eggs[1].progress,null);
 assert.equal(M.project({...s,eggGoalMs:1},'same',10000).eggProgress,null);
 assert.doesNotMatch(M.render(v),/uid|异色蛋|随机|seed/);
});
test('账号、过期或损坏数据不能伪报状态',()=>{
 const s=state();for(const v of [{...s,lost:true},{...s,complete:false},{...s,scope:'other'},{...s,observedAt:10001},{...s,slots:0},{...s,eggs:[s.eggs[0],s.eggs[0]]}])
   assert.equal(M.project(v,'same',10000).kind,'wait');
 assert.equal(M.project(s,'same',16000).kind,'wait');
 assert.equal(M.project({...s,unlocked:false},'same',10000).kind,'locked');
});
test('养成中心模板按培育/糖果/性格/实力榜的顺序排列四个可访问切换页',()=>{
 const html=M.centerMarkup();for(const id of ['pc-growth-nursery','pc-growth-candy','pc-growth-ranking','pc-growth-nature','pc-growth-berry','pc-berry-panel','pc-growth-nursery-body','pc-growth-candy-body','pc-growth-ranking-body','pc-growth-nature-body','pc-nursery-body'])
   assert.match(html,new RegExp('id="'+id+'"'));
 assert.deepEqual([...html.matchAll(/<button[^>]+id="pc-growth-(nursery|candy|nature|berry|ranking)"[^>]+role="tab"/g)].map(m=>m[1]),['nursery','candy','nature','berry','ranking']);
 assert.match(html,/id="pc-growth-ranking-body"[^>]+hidden/);assert.match(html,/id="pc-growth-candy-body"[^>]+hidden/);
});
test('当前训练优先显示满级时间、实际等级上限和未知，蛋保持普通图标',()=>{
 const s=state();s.residents[0].trainingState='estimate';s.residents[0].trainingEtaMs=3*3600000;
 const v=M.project(s,'same',10000);assert.match(M.render(v),/预计满级 3小时/);assert.doesNotMatch(M.render(v),/下颗糖果/);
 s.residents[0].trainingState='cap';s.residents[0].trainingCap=60;
 assert.match(M.render(M.project(s,'same',10000)),/当前上限 Lv\.60/);
 s.residents[0].trainingState='estimate';s.clockSure=false;
 assert.match(M.render(M.project(s,'same',10000)),/满级时间待核实/);
});

test('仅真实繁育或有待领取蛋才显示繁育卡片',()=>{
 const s=state();s.residents=[s.residents[0]];s.breedingActive=false;
 let v=M.project(s,'same',10000);assert.equal(v.eggProgress,null);assert.doesNotMatch(M.render(v),/繁育进度|繁育组合待核实/);
 s.breedingActive=null;assert.doesNotMatch(M.render(M.project(s,'same',10000)),/繁育进度/);
 s.eggWait=2;assert.match(M.render(M.project(s,'same',10000)),/待领取蛋.*2 颗/);
 s.breedingActive=true;s.eggWait=0;assert.match(M.render(M.project(s,'same',10000)),/繁育进度.*2小时/);
});
test('精灵详情排名跳转直接打开实力榜并传递精确定位参数',()=>{
 const previous=globalThis.PCG_RANKING,seen=[],els=new Map();
 const $=id=>{if(!els.has(id))els.set(id,{hidden:false,attrs:{},setAttribute(k,v){this.attrs[k]=v;}});return els.get(id);};
 globalThis.PCG_RANKING={bind:()=>({pulse(){},locate(target){seen.push(target);return true;}})};
 try{
  const center=M.centerBind($),target={id:73731,type:'dragon',mode:'combined',scope:'same'};
  assert.equal(center.focusRanking(target),true);assert.deepEqual(seen,[target]);
  assert.equal($('pc-growth-ranking-body').hidden,false);assert.equal($('pc-growth-nursery-body').hidden,true);
  assert.equal($('pc-growth-ranking').attrs['aria-selected'],'true');
  $('pc-growth-candy').onclick();assert.equal($('pc-growth-candy-body').hidden,false);assert.equal($('pc-growth-ranking-body').hidden,true);assert.equal($('pc-growth-candy').attrs['aria-selected'],'true');
  assert.equal(center.focusRanking(target),true);assert.equal($('pc-growth-candy-body').hidden,true);
 }finally{if(previous===undefined)delete globalThis.PCG_RANKING;else globalThis.PCG_RANKING=previous;}
});

test('看板按账号与个体显示目标，蛋位倒计时向上取分且不泄露个体编号',()=>{
 const s=state(),v=M.project(s,'same',10000,(account,id)=>account==='same'&&id==='x'?75:undefined);
 v.eggs[0].remaining=13800001;
 const html=M.render(v);
 assert.match(html,/Lv\.40 → 75/);
 assert.match(html,/3:51/);assert.match(html,/已就绪 1/);
 assert.doesNotMatch(html,/uid=/);
});
test('蛋位按真实UID联结，已确认与预计闪光严格区分',()=>{
 const s=state(),snap={eggs:[{uid:'f',id:25,parentUid:'p',shinyState:'predicted-shiny'},{uid:'e',id:175,parentUid:'q',shinyState:'shiny',berryUsed:true}]};
 const v=M.project(s,'same',10000,null,()=>({snapshot:snap,targets:[{id:175,parents:['q']}]}));
 assert.deepEqual(v.eggs.map(e=>[e.id,e.shinyState]),[[175,'shiny'],[25,'predicted-shiny']]);assert.match(M.render(v),/已确认闪光.*匹配定向目标.*已用靛莓果/);
});

test('窄窗程序直达子页时只横移二级导航，不挪动正文纵向滚动',()=>{
 const previous=globalThis.PCG_RANKING,els=new Map();
 const nav={scrollWidth:420,clientWidth:280,scrollLeft:0,getBoundingClientRect:()=>({left:0,right:280})};
 const $=id=>{if(!els.has(id))els.set(id,{hidden:false,attrs:{},scrollTop:0,setAttribute(k,v){this.attrs[k]=v;}});return els.get(id);};
 const rank=$('pc-growth-ranking');rank.parentElement=nav;rank.getBoundingClientRect=()=>({left:318-nav.scrollLeft,right:420-nav.scrollLeft});
 globalThis.PCG_RANKING={bind:()=>({pulse(){},locate(){return true;}})};
 try{
  const center=M.centerBind($);assert.equal(center.focusRanking({id:25}),true);
  assert.equal(nav.scrollLeft,140);assert.equal($('pc-body').scrollTop,0);
  assert.equal(rank.attrs['aria-selected'],'true');
 }finally{if(previous===undefined)delete globalThis.PCG_RANKING;else globalThis.PCG_RANKING=previous;}
});

test('同种训练成员及同蛋种换位使用独立匿名 DOM 键，切换账号不得继承旧身份',()=>{
 const ctx=require('./helpers.cjs').load(),html={innerHTML:'',onclick:null,onkeydown:null};
 let live={trainer:{since:100,id:200}},s=state();
 s.residents=[{...s.residents[0],uid:'secret-a'},{...s.residents[0],uid:'secret-b',level:41}];
 s.eggs=[{...s.eggs[0],uid:'secret-egg-a',id:25},{...s.eggs[1],uid:'secret-egg-b',id:25}];
 const nativeScope=()=>live.trainer.since+':'+live.trainer.id+'|all';
 ctx.PCG_SAVE.read=()=>live;ctx.PCG_NATIVE_NAVIGATION={read:()=>live,nurseryStatus:()=>({...s,scope:nativeScope(),observedAt:Date.now()})};
 const monitor=ctx.PCG_NURSERY_MONITOR.bind(()=>html);
 const keys=()=>[...html.innerHTML.matchAll(/data-pcg-key="(resident:[0-9]+|egg:[0-9]+)"/g)].map(m=>m[1]);
 monitor.pulse(true);const first=keys();assert.equal(new Set(first).size,4);assert.doesNotMatch(html.innerHTML,/secret-/);
 s.residents.reverse();s.eggs.reverse();monitor.pulse(true);
 assert.deepEqual(keys(),[first[1],first[0],first[3],first[2]]);
 s.eggs[0].shinyState='shiny';monitor.pulse(true);
 assert.deepEqual(keys(),[first[1],first[0],first[3],first[2]],'实际异色变化只替换图片，不重建蛋位');
 live={trainer:{since:100,id:201}};monitor.pulse(true);
 assert.equal(keys().some(k=>first.includes(k)),false);
});

test('只显示已核实的原生产蛋进度差，不承诺墙钟到点一定产蛋',()=>{
 const s=state(),v=M.project(s,'same',10000);
 assert.equal(v.eggNeed,7200000);assert.match(M.render(v),/距下一蛋还差 2小时 基础进度/);
 for(const changed of [{eggGoalMs:1},{eggMs:null},{breedingActive:false}]){
   const u=M.project({...s,...changed},'same',10000);assert.equal(u.eggNeed,null);assert.doesNotMatch(M.render(u),/距下一蛋还差/);
 }
});

test('首屏概览把待领取和就绪区分，时钟未知不显示伪造的零；不依赖模拟',()=>{
 const v=M.project({...state(),supportSlots:2,supportCount:1,eggWait:3},'same',10000),summary=M.overview(v);
 assert.match(summary,/待领蛋<\/small><b>3/);
 assert.match(summary,/孵化就绪<\/small><b>1/);
 assert.match(summary,/训练位<\/small><b>2\/3/);assert.match(summary,/辅助位<\/small><b>1\/2/);
 assert.equal((summary.match(/needs-attention/g)||[]).length,2);
 const uncertain=M.overview(M.project({...state(),clockSure:false,eggWait:null},'same',10000));
 assert.match(uncertain,/待领蛋<\/small><b>待核实/);assert.match(uncertain,/孵化就绪<\/small><b>待核实/);
 assert.doesNotMatch(M.overview({kind:'wait'}),/孵化就绪/);
});
