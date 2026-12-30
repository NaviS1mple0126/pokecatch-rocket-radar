'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const C=require('../native-padding-contract.js');
function fixture(){
  // 合成模块，仅验证静态调用链与真实函数身份；不载入或执行任何游戏源码。
  return '(function(){const t={CONFIG:{},POKEDEX:[],STORY:{CHAPTERS:[{},{},{}],regionOf:()=>({open:true})},Screens:{},UI:{$:()=>{}},App:null};0,'+
    'function(){const cfg=t.CONFIG,dex={};const saved=input;function enterRegion(ch){}function healTeam(){}function save(){}t.Game={get S(){return saved},enterRegion:enterRegion,healTeam:healTeam,save:save}}(),t.Mega=function(){},'+
    'function(){const cfg=t.CONFIG,story=t.STORY,g=t.Game,{rand:r,pick:p,random:m}=g,adv=()=>g.S.adv;function ensure(){return adv()}function build(ch){adv().chapter=ch;adv().node=0;adv().battle=null;calls.push(ch)}'+
    'function select(ch){const state=ensure();return ch<0||ch>state.unlocked||ch>=story.CHAPTERS.length?!1:(reset(),state.event=null,build(ch),g.healTeam(),g.save(),!0)}'+
    'function reset(){const state=adv(),battle=state.battle;battle?.kind==="wild"&&Number.isInteger(battle.wk)&&g.S.wildN===battle.wk+1&&(g.S.wildN=battle.wk),state.battle=null}'+
    't.Adventure={ensure:ensure,setChapter:select,simulate:p,buildChapter:build,get state(){return ensure()},get simulating(){return false}}}(),t.Underground=function(){},'+
    'function(){const x=t.UI,a=t.Adventure,ctx=t.CONFIG;let label="",view=null;t.Screens.adventure={goChapter(ch){(ch!==a.state.chapter||a.state.event||a.state.zone)&&a.setChapter(ch)&&(label="",view=null),t.App.show("adventure")},restartChapter(ch){a.setChapter(ch)&&(label="",view=null),t.App.show("adventure")}}}(),'+
    'function(){const{$:$}=t.UI;function show(name){}function refresh(){}t.App={refresh:refresh,refreshHeader:refresh,show:show,get current(){return "adventure"}},refresh()}(),0;return t})()';
}
function modules(source,input={wildN:100,adv:{chapter:1,unlocked:2,node:1,nodes:[{type:'wild'},{type:'trainer'}],battle:{kind:'trainer'}}},calls=[]){
  return vm.runInNewContext(source,{input,calls});
}
test('垫步原生调用链关联实际模块导出、当前存档 getter、K回退规则与屏幕同一引用',()=>{
  const source=fixture(),proof=C.extract(source);assert.ok(proof);
  const ns=modules(source);assert.ok(C.runtime(ns,proof));assert.deepEqual(C.runtime(ns,proof),C.references(ns));
  const renamed=source.replaceAll('function select(ch){const state=ensure();return ch<0||ch>state.unlocked||ch>=story.CHAPTERS.length?!1:(reset(),state.event=null,build(ch),g.healTeam(),g.save(),!0)}','function select(chapter){const current=ensure();return chapter<0||chapter>current.unlocked||chapter>=story.CHAPTERS.length?!1:(reset(),current.event=null,build(chapter),g.healTeam(),g.save(),!0)}');
  assert.ok(C.extract(renamed));assert.ok(C.runtime(modules(renamed),C.extract(renamed)));
  assert.equal(C.runtime(modules(renamed),proof),null,'来源实际函数体不同不可套用旧合同');
  for(const [from,to] of [['battle.wk+1','battle.wk+2'],['battle?.kind==="wild"','battle?.kind==="trainer"'],['g.S.wildN=battle.wk','g.S.wildN=battle.wk-1'],
    ['state.event=null,build(ch)','state.event=null,build(ch+1)'],['g.healTeam(),g.save()','g.save(),g.healTeam()'],['get state(){return ensure()}','get state(){return another()}'],
    ['a=t.Adventure,','a=t.Other,'],['a.setChapter(ch)&&(label="",view=null),t.App.show','a.setChapter(ch)||(label="",view=null),t.App.show']]){
    assert.equal(C.extract(source.replace(from,to)),null,from);
  }
  for(const [module,field,other] of [['Adventure','setChapter',function select(_){return true;}],['Adventure','buildChapter',function build(){}],['Game','save',function save(){return true;}],['App','show',function show(){}],['Screens','adventure',{goChapter(){},restartChapter(){}}]]){
    const altered=modules(source);altered[module][field]=other;assert.equal(C.runtime(altered,proof),null,module+'.'+field);
  }
});
test('未知垫步只匹配当前原生地图允许条件、同一重开入口与实际K规则，无关模块可变化',()=>{
  const nativeMap='function(){const{$:$}=t.UI,m=t.Game,a=t.Adventure,z=()=>t.Screens.adventure,q=()=>[];let track=0;'+
    'function allow(first,last){const state=a.state;return state.event||state.zone||state.tower||state.league||state.chapter<first||state.chapter>last?"":`<button class="btn outline mp-restart" data-restart="${first}">${tr("Recommencer")}</button>`}'+
    'function render(h){q(".mp-restart[data-restart]",h).forEach(el=>el.onclick=()=>{track=0,z().restartChapter(+el.dataset.restart)})}t.Screens.map={render:render}}(),';
  const a=fixture().replace('(),0;return t})()', '(),'+nativeMap+'0;return t})()');
  assert.ok(C.scoped(a));assert.equal(C.scoped(a).scope,'native-padding-entry-v1');
  for(const [from,to] of [['state.tower||state.league','state.tower&&state.league'],['z().restartChapter(+el.dataset.restart)','z().goChapter(+el.dataset.restart)'],['z=()=>t.Screens.adventure','z=()=>t.Screens.friend'],['battle.wk+1','battle.wk+2']]){
    assert.notEqual(a.replace(from,to),a);assert.equal(C.scoped(a.replace(from,to)),null);
  }
  assert.ok(C.scoped(a+'/* unrelated source changes */'));
});
test('未知构建通过完整等价门槛的合成桥可在授权刷法截点重开；实际模块替换后拒绝，普通进图保持',()=>{
  const {harness}=require('./native-navigation-harness.cjs'),source=fixture(),proof=C.extract(source);assert.ok(proof);
  let saved,calls=[],refs=null,blocked=false;
  const h=harness({build:'1234567890',beforeCapture(native){
    const ns=native.namespaceFixture;saved=ns.Game.S;
    Object.assign(ns,modules(source,saved,calls),{Cloud:{checking:false},CatchUp:{held:false,busy:false,pending:false,launching:false}});native.navigator={onLine:true};
    // 上游完整构建等价认证的合成桩；必须继续检查实际模块引用。
    native.PCG_GAME_COMPAT={bind:()=> (cap,n)=>{
      if(cap!=='padding'||blocked)return null;
      const live=C.references(n);if(!live||refs&&refs.some((x,i)=>x!==live[i])){blocked=true;return null;}
      if(!refs){refs=C.runtime(n,proof);if(!refs)return null;}return '60316f0bbb';
    }};
  }});
  saved.adv= {...saved.adv,chapter:1,node:1,nodes:[{type:'wild'},{type:'trainer'}],battle:{kind:'trainer'}};
  assert.equal(h.bridge.commit(1,()=>true,()=>true,'opening').clicked,true);assert.deepEqual(calls,[1]);
  saved.adv.node=1;saved.adv.battle={kind:'trainer'};h.namespace.Game.enterRegion=function enterRegion(){throw Error('changed')};
  assert.equal(h.bridge.commit(1,()=>true,()=>true,'opening').clicked,false);assert.deepEqual(calls,[1]);
  saved.adv.battle=null;assert.equal(h.bridge.commit(1,()=>true,()=>true,'opening').clicked,false);assert.deepEqual(calls,[1]);
  assert.equal(h.bridge.commit(1,()=>true,()=>true).clicked,true);assert.deepEqual(calls,[1,1]);
});
// 可选维护者差分审计：只读取已下载的三份公开原始文件，不执行原生函数。
if(process.env.PCG_PADDING_NATIVE_DIR)test('三份已审核原生构建实际调用链与关键规则变异',async()=>{
 const pins=['9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b','cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba','60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9'];
 for(const pin of pins){const s=fs.readFileSync(require('node:path').join(process.env.PCG_PADDING_NATIVE_DIR,'app.'+pin.slice(0,10)+'.js'),'utf8');
  assert.equal(crypto.createHash('sha256').update(s).digest('hex'),pin);assert.ok(C.extract(s),pin);
  assert.equal(C.extract(s.replace('wk+1','wk+2')),null,pin);assert.equal(C.extract(s.replace('setChapter(s)&&','setChapter(s)||')),null,pin);
  const build=pin.slice(0,10);assert.equal(await C.cosmeticProfile(s),build);
  for(const change of [
   s.replace('"assets/pokemon/1.png":[23,35,44,53]','"assets/pokemon/1.png":[24,35,44,53]'),
   s.replace('.ICON_REV="?i=2012"','.ICON_REV="?i=2013"'),
   s.replace('.ART_STILL={n:[70801,','.ART_STILL={n:[1,70801,'),
   s+'\n/* pure unrelated annotation */'
  ]){assert.notEqual(change,s);assert.equal(await C.cosmeticProfile(change),build);}
  for(const change of [
   s.replace('wk+1','wk+2'),
   s.replace('setChapter(s)&&','setChapter(s)||'),
   s.replace('t.Cloud?.touch(', 't.Cloud?.otherTouch('),
   s.replace('Badge Roche','Badge Changed'),
   s.replace('delete ', 'void '),
   s.replace('"assets/pokemon/1.png":[23,35,44,53]','"__proto__":[23,35,44,53]'),
   s.replace('"assets/pokemon/1.png":[23,35,44,53]','"assets/pokemon/1.png":[4444,35,44,53]'),
   s+'\nGame.S.wildN=0;',
   s+'\n/* safe */ Game.S.wildN=0; /* still comment */'
  ]){assert.notEqual(change,s);assert.equal(await C.cosmeticProfile(change),null);}

 }
});

test('页面身份未就绪时后台垫步不借冒险页，恢复后正常重开',()=>{
 const {harness}=require('./native-navigation-harness.cjs');
 for(const page of [undefined,null,'', ' ',42,{},false]){
  const h=harness({build:'a1d85fb417'});h.namespace.App.current=page;
  const paused=h.bridge.commit(1,()=>true,()=>true,'opening');
  assert.equal(paused.clicked,false);assert.equal(paused.wait,true);assert.match(paused.reason,/页面身份/);
  assert.deepEqual(h.calls,[]);assert.equal(h.get().adv.chapter,1);
  h.namespace.App.current='adventure';
  assert.equal(h.bridge.commit(1,()=>true,()=>true,'opening').clicked,true);assert.deepEqual(h.calls,[['restart',1]]);
 }
});

test('外围数值合同仅归一化有界字面量，执行时必须匹配同一真实原生配置',()=>{
 const source='t.CONFIG={SHINY_STAT_BONUS:.1,SHINY_RATE:1/4096,SHINY_STAT_BONUS:.1,XP_GROWTH_FROM:10,XP_SCALE:4,REGION_XP:{},RANK_MAX:5,RANK_STAT:1.15,RANK_XP:2,STAGE_ODDS:[70,25,5],TRAINER_ITEM_EVO_LEVEL:30}';
 const p=C.independentNumbers(source);
 assert.ok(p?.changed);assert.deepEqual(p.values,{base:1/4096,scale:4,rankXp:2,stage:[70,25,5]});
 const text=C.independentProjection(source,p,true);assert.match(text,/SHINY_RATE:1\/2048/);assert.match(text,/XP_SCALE:3/);assert.match(text,/RANK_XP:1.5/);
 assert.match(text,/RANK_MAX:5,RANK_STAT:1.15/);
 for(const [a,b] of [['1/4096','1/0'],['XP_SCALE:4','XP_SCALE:0'],['RANK_XP:2','RANK_XP:Math.random()'],['XP_SCALE:4','XP_SCALE:1001']])assert.equal(C.independentNumbers(source.replace(a,b)),null,a);
 assert.equal(C.independentProjection(source+source,p,true),null);
 const ns={CONFIG:{SHINY_RATE:1/4096,XP_SCALE:4,UNDERGROUND:{RANK_XP:2},STAGE_ODDS:[70,25,5]}};
 assert.equal(C.independentRuntime(ns,p.values),true);
 for(const [o,k,v] of [[ns.CONFIG,'SHINY_RATE',1/2048],[ns.CONFIG,'XP_SCALE',3],[ns.CONFIG.UNDERGROUND,'RANK_XP',1.5],[ns.CONFIG.STAGE_ODDS,0,15]]){
  const old=o[k];o[k]=v;assert.equal(C.independentRuntime(ns,p.values),false,k);o[k]=old;
 }
 Object.defineProperty(ns.CONFIG,'XP_SCALE',{get(){throw Error('不应执行 getter')}});
 assert.equal(C.independentRuntime(ns,p.values),false);
});

test('保持当前页面模式：未验证页面入口不准借页，兼容模式恢复旧入口',()=>{
 const {harness}=require('./native-navigation-harness.cjs'),h=harness({build:'a1d85fb417'}),setting={value:'strict'};
 h.document.getElementById=id=>id==='pc-page-mode'?setting:null;
 for(const page of ['pokedex','adventure','friends',undefined]){
  h.namespace.App.current=page;
  const result=h.bridge.commit(0,()=>true,()=>true);
  assert.equal(result.clicked,false);assert.match(result.reason,/保持当前页面|页面身份/);
  assert.deepEqual(h.calls,[]);
 }
 setting.value='compatible';h.namespace.App.current='adventure';assert.equal(h.bridge.commit(0,()=>true,()=>true).clicked,true);
});
test('原页交互收据检查焦点、中文文本、选区、滚动位置，不主动恢复',()=>{
 const ctx=vm.createContext({document:{activeElement:{value:'异色宝可梦',selectionStart:1,selectionEnd:3,selectionDirection:'forward',scrollTop:5},scrollingElement:{scrollTop:27},hasFocus:()=>true,getElementById:()=>null},scrollX:0,scrollY:30});
 vm.runInContext(fs.readFileSync(require.resolve('../native-padding-contract.js'),'utf8'),ctx);
 const api=ctx.PCG_NATIVE_PADDING_CONTRACT,done=api.interaction('pokedex');
 assert.equal(done(),true);
 ctx.document.activeElement.selectionEnd=4;assert.equal(done(),false);ctx.document.activeElement.selectionEnd=3;
 assert.equal(done(),true);ctx.document.activeElement.value='被替换';assert.equal(done(),false);
});

test('双档页面设置：旧配置默认兼容、读取期间不借页、切换撤销旧准备、刷新及合成输入均守约束',async()=>{
 const callbacks={},doc={hidden:false,addEventListener:(kind,fn)=>{callbacks[kind]=fn;}};const store={};let readyResolve;
 const storage={get:()=>new Promise(resolve=>{readyResolve=resolve;}),set:async value=>Object.assign(store,value)};
 const ctx=vm.createContext({document:doc,Date,chrome:{storage:{local:storage}},setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync(require.resolve('../map-actions.js'),'utf8'),ctx);const P=ctx.PCG_PAGE_POLICY,select={value:'compatible'},note={};
 P.bind(select,note);assert.equal(P.strict(),true,'未读取旧设置时不能先借页');readyResolve({});await new Promise(setImmediate);assert.equal(P.strict(),false);
 const old=P.ticket();select.value='strict';select.onchange();assert.equal(old.alive(),false);assert.equal(P.strict(),true);await new Promise(setImmediate);readyResolve(store);await new Promise(setImmediate);assert.equal(select.value,'strict');assert.equal(P.strict(),true);
 const live=P.ticket();callbacks.compositionstart({isTrusted:true});assert.equal(live.alive(),false);assert.equal(P.composing(),true);assert.equal(P.ticket().alive(),false);
 callbacks.compositionend({isTrusted:true});assert.equal(P.ticket().alive(),true);
 const restore=P.ticket();select.value='compatible';select.onchange();assert.equal(restore.alive(),false);await new Promise(setImmediate);readyResolve(store);await new Promise(setImmediate);assert.equal(P.strict(),false);
});
