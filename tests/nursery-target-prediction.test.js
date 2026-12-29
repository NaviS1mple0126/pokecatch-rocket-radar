'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),P=require('../nursery-target-prediction.js');
function setup(){
 const parent=(uid,shiny)=>({uid,id:2,reg:'kanto',shiny});
 const p={laid:42,eggs:[],mons:[]},save={items:{'belue-berry':8},trainer:{since:1,id:'test-only'},mons:[parent('single',false),parent('spark',true)],pension:p};
 const g={S:save,itemCount:k=>save.items[k]||0,DITTO:132,DEX:{1:{},2:{},3:{},25:{}},canLay:()=>true,regOf:m=>m.reg,groupOf:()=> 'all',homeKey:x=>x,famHead:()=>1,famRoot:id=>id===25?25:1,
 famPool:(home,shiny)=>save.mons.filter(v=>v.shiny===shiny),famPlaces:()=>[1,2,3],famFree:(e,pool)=>Math.max(4-pool.length,0),
 unplaced:(e,pool)=>Math.max(0,pool.length-4),isDup(m,home){return this.famPool(home,true).some(v=>v.id===m.id)&&this.famFree(m.id,this.famPool(home,true))===0;},
 fixedRoll:()=>0.08,eggRate:e=>((e.sp===2)?1/16:1/512)*(e.bx?2:1),time:()=>100};
 const cfg={SOLO:true,PENSION:{LAYS:{},ONE_ONLY:[],SHINY_BERRY:'belue-berry',SHINY_BERRY_MULT:2,SHINY_BERRY_MAX:4}};
 const c={save,game:g,forms:{LIST:[],eggOf:()=>null,regionOf:()=>null},config:cfg,cloud:{eggServer:false},specials:{noShiny:()=>false},
 scope:'fixture',parentUids:['single','spark'],expectedBuild:'c66a5bfb29',clockSure:true};return c;
}
test('same real serial, different actual parents; strict threshold, queue never double boosts',()=>{
 const c=setup(),log=[];c.game.fixedRoll=(...args)=>(log.push(args),0.08);
 let out=P.project(c);assert.ok(out.known);assert.deepEqual(out.opportunities.map(v=>v.classification),['ordinary','berry-only']);assert.equal(out.opportunities[1].shiny,false);
 assert.equal(out.opportunities[1].withBerry,true);assert.deepEqual(log,[['egg',42,0]]);
 c.save.pension.bx=3;out=P.project(c);assert.equal(out.boostQueued,3);assert.equal(out.opportunities[1].classification,'preloaded');assert.equal(c.save.pension.bx,3);
 c.save.pension.bx=0;c.game.fixedRoll=()=>1/16;assert.equal(P.project(c).opportunities[1].classification,'berry-only');
 c.game.fixedRoll=()=>0.0005;assert.deepEqual(P.project(c).opportunities.map(v=>v.classification),['natural','natural']);
});
test('server, gifts, no serial, wrong build and uncertain queue never project future rolls',()=>{
 for(const set of [c=>c.cloud.eggServer=true,c=>c.config.SOLO=false,c=>c.save.pension.wait=[{id:3}],c=>delete c.save.pension.laid,c=>c.expectedBuild='new',c=>c.save.pension.bx=5]){
  const c=setup();set(c);let calls=0;c.game.fixedRoll=()=>(calls++,0);
  const r=P.project(c);assert.equal(r.known,false);assert.ok(r.opportunities.every(p=>p.shiny==null&&!p.deterministic));assert.equal(calls,0);
 }
});
test('actual UID/source distinguishes server-confirmed, unconfirmed, duplicate and conditional forms',()=>{
 const c=setup();c.cloud.eggServer=true;c.forms.LIST.push({base:3,weather:['rain'],id:9});
 c.save.pension.eggs=[{uid:'x',k:40,id:1,so:1,pa:{uid:'spark'},laidAt:1,hatchAt:50},{uid:'y',k:41,id:3,so:1,laidAt:1,hatchAt:105}];
 let r=P.project(c);assert.deepEqual(r.eggs.map(x=>[x.shinyState,x.ready,x.exactForm]),[['shiny',true,true],['unknown',false,false]]);
 delete c.save.pension.eggs[0].so;r=P.project(c);assert.equal(r.eggs[0].shinyState,'unknown');
 c.save.pension.eggs[1].uid='x';assert.equal(P.project(c).eggs.length,0);
});
test('family capacity uses actual shiny pool including escrow, and actual target duplicate rule for special cases',()=>{
 const c=setup(),m=c.save.mons[0];
 assert.deepEqual(P.family(c,m),{known:true,eggId:1,familyKey:'["all",1]',owned:1,ownedUids:['spark'],cap:4,remaining:3,reason:null});
 c.config.PENSION.ONE_ONLY=[1];c.game.famPool=()=>[{uid:'escrow',id:1,shiny:true}];c.game.isDup=()=>true;
 assert.equal(P.family(c,m).remaining,0);
 c.forms.LIST=[{base:1,female:true}];assert.equal(P.family(c,m).known,false);
});
test('forecast never calls actions; pending boost or a timer does not become a confirmed acquired individual',()=>{
 const c=setup();c.watchUids=['x','lent','out','t:friend','amb'];c.save.mons.push({id:1,uid:'x',shiny:true},{id:1,uid:'lent',shiny:true,lent:true},{id:1,uid:'out',shiny:true},{id:1,uid:'t:friend',shiny:true},{id:1,uid:'amb',shiny:true});
 c.save.tradeOut={mon:{uid:'out'}};c.save.under={slots:[{mons:['amb']}]};
 for(const k of ['openEgg','hatchEgg','feedDittoBerry','toPension','pensionTick','usePensionBerry','save'])c.game[k]=()=>{throw Error('mutation');};
 const before=JSON.stringify(c.save);const out=P.project(c);assert.deepEqual(out.ownedMatches,[{id:1,uid:'x',shiny:true}]);assert.equal(out.ownedMatchesKnown,false);assert.deepEqual(out.watchedUids,[]);assert.equal(JSON.stringify(c.save),before);
});
test('spiky/native extra slot and uncertain forms, neither inherited nature nor ditto changes classification',()=>{
 const c=setup();c.config.PENSION.SPIKY_PICHU={egg:1,parents:[2],form:25,rate:.25};c.game.fixedRoll=(k,n,slot)=>slot===2?.2:0;
 assert.equal(P.family(c,c.save.mons[0]).known,false);
 const r=P.project(c);assert.deepEqual(r.opportunities.map(x=>x.eggId),[25,25]);assert.ok(r.opportunities.every(x=>x.classification==='natural'));
 c.forms.LIST=[{base:25,id:26,female:true}];assert.ok(P.project(c).opportunities.every(x=>!x.deterministic));
});
// Optional reproducible native differential; supply the public, hash-pinned game bundle.
// Only the native local nursery functions run in an isolated VM on synthetic data;
// no real save, player credentials, network, signed outcome or server call participates.
if(process.env.PCG_NURSERY_NATIVE_BUNDLE)test('pinned game native lay + result match every projected species, serial and berry outcome',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),hash=require('node:crypto'),src=fs.readFileSync(process.env.PCG_NURSERY_NATIVE_BUNDLE,'utf8');
 const sum=hash.createHash('sha256').update(src).digest('hex'),current=sum==='9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b',latest=sum==='cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba',fresh=sum==='60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9';
 assert.ok(fresh||latest||current||sum==='c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734','仅运行已审查的官方构建');
 const part=(a,b)=>{let x=src.indexOf(a),y=src.indexOf(b,x);assert.ok(x>=0&&y>x);return src.slice(x,y);};
 const source=fresh?part('const ai=h=>Jn.SHINY_RATE,Vi=','function Ni(){return Number.isFinite(l.wildN')+
 part('function Xi(h){return"shiny"in h?',',ir=(h,me=ye())')+';'+
 part('function ol(h,me=ye()){const pt=Wi()', 'const Bi=()=>+vs().bx||0;')+';({lay:ol,outcome:Xi,rate:Ki,roll:hi})':
 latest?part('const Jr=h=>Vn.SHINY_RATE,Yi=','function Ri(){return Number.isFinite(l.wildN')+
 part('function Ji(h){return"shiny"in h?',',ir=(h,he=ye())')+';'+
 part('function ol(h,he=ye()){const pt=Vi()', 'const Bi=()=>+ws().bx||0;')+';({lay:ol,outcome:Ji,rate:Wi,roll:xi})':
 current?part('const Ts=m=>O.SHINY_RATE,Zo=','function cr(){return Number.isFinite(p.wildN')+
 part('function zr(m){return"shiny"in m?',',Gr=(m,xe=Ge())')+';'+
 part('function is(m,xe=Ge()){const ft=Vn()', 'const Zs=()=>+ie().bx||0;')+';({lay:is,outcome:zr,rate:Pr,roll:lo})':
 part('const Oe=h=>Ne.SHINY_RATE,pt=','function Ls(){return Number.isFinite(c.wildN')+
 part('function Hn(h){return"shiny"in h?',',mo=(h,Ee=Ie())')+';'+
 part('function er(h,Ee=Ie()){const gt=Qs()', 'const eo=()=>+_e().bx||0;')+';({lay:er,outcome:Hn,rate:Xo,roll:nn})';
 const c=setup();Object.assign(c.config.PENSION,{SHINY_RATE:1/512,SHINY_PARENT_RATE:1/16,SHINY_PARENT_RATE_OLD:.1,HATCH_MIN:240,SPIKY_PICHU:{egg:1,parents:[2],form:25,rate:.25}});
 const fake={...c.save,pension:{laid:0,eggs:[]}},sandbox={c:fake,t:{FORMS:c.forms},Ne:c.config.PENSION,_e:()=>fake.pension,Je:()=>'fixture-egg',Mi:()=>1,Ir:m=>m.reg,li:m=>({uid:m.uid}),Ie:()=>0};
 if(current){c.expectedBuild=sum.slice(0,10);c.config.PENSION.SHINY_LOCK=[490];Object.assign(sandbox,{p:fake,O:c.config.PENSION,ie:sandbox._e,tt:sandbox.Je,Ai:sandbox.Mi,Fr:sandbox.Ir,Oa:sandbox.li,Ge:sandbox.Ie});}
 if(latest){c.expectedBuild=sum.slice(0,10);c.config.PENSION.SHINY_LOCK=[490];Object.assign(sandbox,{l:fake,Vn:c.config.PENSION,ws:sandbox._e,Ye:sandbox.Je,ki:sandbox.Mi,cr:sandbox.Ir,Vo:sandbox.li,ye:sandbox.Ie});}
 if(fresh){c.expectedBuild=sum.slice(0,10);c.config.PENSION.SHINY_LOCK=[490];Object.assign(sandbox,{l:fake,Jn:c.config.PENSION,vs:sandbox._e,Ye:sandbox.Je,bi:sandbox.Mi,cr:sandbox.Ir,Vo:sandbox.li,ye:sandbox.Ie});}
 const native=vm.runInNewContext(source,sandbox,{timeout:400,contextCodeGeneration:{strings:false,wasm:false}});c.game.fixedRoll=native.roll;c.game.eggRate=native.rate;
 const observed=new Set();
 for(let k=0;k<1024;k++)for(const [i,m] of c.save.mons.entries())for(const bx of [0,1,3]){
  c.save.pension.laid=k;c.save.pension.bx=bx;c.parentUids=[m.uid];
  const p=P.project(c).opportunities[0];fake.pension.laid=k;fake.pension.bx=bx;
  const egg=native.lay([{mon:m}],0);assert.equal(egg.k,k);assert.equal(p.eggId,egg.id);
  assert.equal(p.shiny,native.outcome(egg));assert.equal(p.withBerry,native.outcome({...egg,bx:1}));
  assert.equal(egg.pa.uid,m.uid);assert.equal(fake.pension.bx??0,Math.max(bx-1,0));observed.add(p.classification);
 }
 for(const state of ['natural','preloaded','berry-only','ordinary'])assert.ok(observed.has(state));
 // P2 predicts a bounded hypothetical sequence; re-run the real native laying
 // code repeatedly against its own detached egg serial and preloaded berry queue.
 for(const m of c.save.mons)for(const bx of [0,1,3]){
  c.save.pension.laid=32;c.save.pension.bx=bx;c.parentUids=[m.uid];const forecast=P.future(c,12);
  fake.pension.laid=32;fake.pension.bx=bx;assert.equal(forecast.known,true);
  for(const row of forecast.rows){
   const expected=row.opportunities[0];assert.equal(row.boostQueued,fake.pension.bx??0);
   const egg=native.lay([{mon:m}],0);assert.equal(row.eggIndex,egg.k);assert.equal(expected.eggId,egg.id);
   assert.equal(expected.shiny,native.outcome(egg));assert.equal(expected.withBerry,native.outcome({...egg,bx:1}));
  }
 }
});
test('actual selected parent follows native layer order, not configured order or Ditto shininess',()=>{
 const c=setup(),[a,b]=c.save.mons,ditto={uid:'d',id:132,shiny:true};c.save.mons=[];
 const slots=c.save.pension.mons=[{mon:ditto},{mon:b},{mon:a}];c.game.pensionDitto=()=>ditto;c.game.pensionLayers=()=>slots.slice(1);
 c.game.fixedRoll=(kind,index,slot)=>slot===1?.2:.002;
 const p=P.project(c);assert.equal(p.actualParentUid,'spark');assert.equal(p.actualParentKnown,true);
 assert.deepEqual(p.opportunities.map(v=>[v.uid,v.classification,v.selectedNow]),[['single','berry-only',false],['spark','natural',true]]);
 c.cloud.eggServer=true;assert.equal(P.project(c).actualParentKnown,false);
});
test('laid egg prediction, actual confirmed shiny and exact individual are distinct evidence',()=>{
 const c=setup(),p=c.save.pension;c.game.fixedRoll=()=>0;p.eggs=[{uid:'egg-a',id:1,k:38,reg:'kanto',laidAt:0,hatchAt:200,pa:{uid:'spark'}}];c.watchUids=['egg-a'];
 let e=P.project(c).eggs[0];assert.deepEqual([e.shinyState,e.confirmed,e.deterministic,e.familyKey],['predicted-shiny',false,true,'["all",1]']);
 assert.deepEqual(P.project(c).ownedMatches,[]);p.eggs[0].so=1;e=P.project(c).eggs[0];assert.equal(e.shinyState,'shiny');assert.equal(e.confirmed,true);assert.deepEqual(P.project(c).ownedMatches,[]);
 p.eggs=[];c.save.mons.push({uid:'egg-a',id:1,shiny:true});assert.deepEqual(P.project(c).ownedMatches,[{uid:'egg-a',id:1,shiny:true}]);
 p.eggs=[{uid:'gift',id:1,k:39,place:'unverified',laidAt:0,hatchAt:200}];assert.equal(P.project(c).eggs[0].familyKey,null);
});
if(process.env.PCG_NURSERY_NATIVE_BUNDLE)test('family budget matches published native duplicate and branch placement over 128 synthetic family pools',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),hash=require('node:crypto'),src=fs.readFileSync(process.env.PCG_NURSERY_NATIVE_BUNDLE,'utf8');
 const sum=hash.createHash('sha256').update(src).digest('hex'),current=sum==='9cd34683c1bceb74f19f53de068e52e0629d502dc4a2f80499b1b9dacac8727b',latest=sum==='cd5ebdd3b78b6384e06f3e8f38a896509d54ea5cdfa9539d42524a17f7c6ebba',fresh=sum==='60316f0bbbfb54a4055c3838bc220d561f2c3987e4f12ed3c17f07c5f5166fc9';
 assert.ok(fresh||latest||current||sum==='c66a5bfb2905558a9461b7262ca97c0689b6693031aa5c8d346c11de140b5734','仅运行已审查的官方构建');
 const part=(a,b)=>{const x=src.indexOf(a),y=src.indexOf(b,x);assert.ok(x>=0&&y>x);return src.slice(x,y);},source=fresh?
 part('function zt(h,me,pt=!1){','const Ut=h=>O(h)')+
 part('function Za(h,me){','const _a=(h,me)=>')+
 'const '+part('Eo=(h,me)=>',',no=(h,me)=>')+';({dup:Eo,unplaced:zt})':
 latest?
 part('function zt(h,he,pt=!1){','const Ut=h=>O(h)')+
 part('function Za(h,he){','const _a=(h,he)=>')+
 'const '+part('Eo=(h,he)=>',',no=(h,he)=>')+';({dup:Eo,unplaced:zt})':
 current?part('function pn(m,xe,ft=!1){','const an=m=>Ua(m)')+
 part('function be(m,xe){','const wt=(m,xe)=>')+
 'const '+part('Ke=(m,xe)=>',',xt=(m,xe)=>')+';({dup:Ke,unplaced:pn})':
 part('function bn(h,Ee,gt=!1){const Jt=Pn(h)','const Tn=h=>Pn(h)')+
 part('function ro(h,Ee){const gt=Ms(Ee||h.reg,h.shiny)','const Me=(h,Ee)=>')+
 'const '+part('Ct=(h,Ee)=>(Re(h.id)||!Ma(h.id)&&!ro(h,Ee))',',We=(h,Ee)=>!h.shiny')+';({dup:Ct,unplaced:bn})';
 for(let n=0;n<128;n++){
  const c=setup(),tree={1:[2,3],2:[],3:[]},pool=[],v={Pn:()=>1,xt:id=>tree[id]??[],Ws:()=>false,hn:()=>[],$n:()=>false,ci:()=>true,fn:1,
   Re:id=>n>=64&&id===1,Ma:()=>false,Ms:()=>pool,Tn:()=>false};
  if(fresh||latest||current){
   c.expectedBuild=sum.slice(0,10);c.config.PENSION.SHINY_LOCK=[490];
   if(fresh)Object.assign(v,{O:v.Pn,be:v.Ws,sr:v.xt,Wn:v.hn,jo:v.$n,Si:v.ci,J:v.fn,ho:v.Re,Va:v.Ma,_e:v.Ms,Ut:v.Tn});
   else if(latest)Object.assign(v,{O:v.Pn,be:v.Ws,ar:v.xt,Kn:v.hn,jo:v.$n,$i:v.ci,J:v.fn,ho:v.Re,Wa:v.Ma,_e:v.Ms,Ut:v.Tn});
   else Object.assign(v,{Ua:v.Pn,qn:v.Ws,$a:v.xt,xn:v.hn,Hs:v.$n,Ci:v.ci,Is:v.fn,Ot:v.Re,La:v.Ma,Mn:v.Ms,an:v.Tn});
  }
  const native=vm.runInNewContext(source,v,{timeout:450,contextCodeGeneration:{strings:false,wasm:false}});
  for(let i=0;i<3;i++)for(let j=0;j<((n>>(2*i))&3);j++)pool.push({uid:'owned'+i+'_'+j,id:i+1,shiny:true,reg:'kanto'});
  c.config.PENSION.ONE_ONLY=n>=64?[1]:[];c.game.unplaced=native.unplaced;c.game.isDup=native.dup;c.game.famPool=()=>pool;
  let r=P.family(c,c.save.mons[0]);assert.ok(r.known);const before=pool.length;while(!native.dup({id:1,reg:'kanto',shiny:true},'kanto')){
   pool.push({uid:'hatched'+pool.length,id:1,reg:'kanto',shiny:true});assert.ok(pool.length-before<=4);
  }assert.equal(r.remaining,pool.length-before);assert.equal(r.owned,before);
 }
});
test('stock matches native inventory without a seated parent, watch echoes only structurally verified proof',()=>{
 const c=setup();assert.equal(P.project({...c,parentUids:[]}).berryStock,8);
 c.game.itemCount=()=>9;assert.equal(P.project(c).berryStock,null);
 c.game.itemCount=()=>-1;assert.equal(P.project(c).berryStock,null);
 delete c.save.items['belue-berry'];c.game.itemCount=()=>0;assert.equal(P.project(c).berryStock,0);
 assert.deepEqual(P.project({...c,watchUids:['one','two']}).watchedUids,['one','two']);
 const duplicate=P.project({...c,watchUids:['one','one']});assert.equal(duplicate.ownedMatchesKnown,false);assert.deepEqual(duplicate.watchedUids??[],[]);
 c.save.under={slots:'malformed'};const malformed=P.project({...c,watchUids:['one']});assert.equal(malformed.ownedMatchesKnown,false);assert.deepEqual(malformed.watchedUids??[],[]);
});
test('large configured list shares one current egg roll and one family check per equivalent parent, no roll scan',()=>{
 const c=setup(),m=c.save.mons[0];c.save.mons=Array.from({length:128},(_,i)=>({...m,uid:'m'+i}));c.parentUids=c.save.mons.map(m=>m.uid);
 let draws=0,checks=0;c.game.fixedRoll=()=>{draws++;return 0};const real=c.game.famPool;c.game.famPool=(...args)=>{checks++;return real(...args)};
 const p=P.project(c);assert.ok(p.known);assert.equal(p.opportunities.length,128);assert.equal(draws,1);assert.equal(checks,2);
});
test('folded future table begins at actual next serial; queue is consumed only in the hypothesis, never in save',()=>{
 const c=setup();c.save.pension.bx=2;c.game.fixedRoll=(kind,index,slot)=>slot===0?.08:.5;
 const before=JSON.stringify(c.save),out=P.future(c,5);
 assert.equal(out.known,true);assert.equal(out.conditional,true);assert.equal(out.eggIndex,42);assert.equal(out.horizon,5);
 assert.deepEqual(out.rows.map(x=>[x.eggIndex,x.offset,x.boostQueued]),[[42,0,2],[43,1,1],[44,2,0],[45,3,0],[46,4,0]]);
 assert.deepEqual(out.rows.map(x=>x.opportunities[1].classification),['preloaded','preloaded','berry-only','berry-only','berry-only']);
 assert.deepEqual(out.rows[0].opportunities,P.project(c).opportunities.map(({uid,eggId,shiny,withBerry,classification,deterministic,reason})=>({uid,eggId,shiny,withBerry,classification,deterministic,reason})));
 assert.ok(out.rows.every(x=>x.opportunities.every(o=>o.deterministic)));assert.equal(JSON.stringify(c.save),before);
});
test('future forecast strictly bounded, native-known only; gifts, mismatched build and online ambiguity do not scan',()=>{
 for(const n of [0,13,1.5,Infinity,null]){const c=setup();let calls=0;c.game.fixedRoll=()=>{calls++;return 0;};assert.equal(P.future(c,n).known,false);assert.equal(calls,0);}
 for(const change of [c=>c.cloud.eggServer=true,c=>c.save.pension.wait=[{id:1}],c=>c.expectedBuild='new',c=>delete c.save.pension.laid]){
  const c=setup();let calls=0;c.game.fixedRoll=()=>{calls++;return 0;};change(c);
  assert.equal(P.future(c).known,false);assert.equal(calls,0);
 }
 const c=setup();c.save.pension.laid=Number.MAX_SAFE_INTEGER;assert.equal(P.future(c,2).known,false);
});
test('future preview special form handled per serial, keeps derivation independent of automatic decisions',()=>{
 const c=setup();c.config.PENSION.SPIKY_PICHU={egg:1,parents:[2],form:25,rate:.5};
 const rolls=[];c.game.fixedRoll=(kind,index,slot)=>{rolls.push([index,slot]);return slot===2?(index%2===0?.3:.7):0;};
 const p=P.future(c,12);assert.equal(p.rows.length,12);
 assert.deepEqual(p.rows.slice(0,4).map(r=>r.opportunities.map(o=>o.eggId)),[[25,25],[1,1],[25,25],[1,1]]);
 assert.equal(rolls.length,24);assert.equal(new Set(rolls.map(JSON.stringify)).size,24);
 assert.equal(P.project(c).eggIndex,42);
});

test('新版锁闪蛋以游戏规则为准：忽略旧 so，保留强制闪赠礼；坏配置不能授权',()=>{
 const c=setup();c.expectedBuild='9cd34683c1';c.config.PENSION.SHINY_LOCK=[1];c.game.fixedRoll=()=>0;
 c.save.pension.eggs=[{uid:'locked',k:40,id:1,so:1,laidAt:1,hatchAt:10},{uid:'gift',k:41,id:1,so:0,shiny:true,laidAt:1,hatchAt:10}];
 const r=P.project(c);assert.equal(r.known,true);assert.deepEqual(r.eggs.map(e=>e.shinyState),['ordinary','shiny']);
 assert.ok(r.opportunities.every(x=>!x.deterministic));assert.ok(!P.family(c,c.save.mons[0]).known);
 for(const broken of [undefined,'490',[0]]){c.config.PENSION.SHINY_LOCK=broken;assert.equal(P.project(c).known,false);}
});

test('未知构建家族和已确认蛋位独立显示；仅在原生预测合同通过时显示未来蛋，不授予繁育操作',()=>{
 const c=setup(),m=c.save.mons[0];c.expectedBuild=null;c.config.PENSION.SHINY_LOCK=[490];c.readFamily=true;
 c.save.pension.eggs=[{uid:'confirmed',id:1,k:40,reg:'kanto',shiny:true,laidAt:0,hatchAt:100}];
 const before=JSON.stringify(c.save);
 assert.equal(P.family(c,m).remaining,3);let r=P.project(c);
 assert.equal(r.known,false);assert.equal(r.executionVerified,false);assert.equal(r.eggs[0].shinyState,'shiny');assert.equal(r.opportunities[0].capacity.remaining,3);
 assert.equal(P.future(c).known,false);
 c.readPrediction=true;r=P.project(c);
 assert.equal(r.known,true);assert.equal(r.executionVerified,false);assert.equal(r.opportunities[1].classification,'berry-only');assert.equal(P.future(c).known,true);assert.deepEqual(P.bridges(c,r),[]);
 const T=require('../nursery-targets');const plan=T.choose({mode:'auto',feed:{breeding:{trainingParents:false,targets:[{id:1,quantity:1,parents:['spark'],allowNormal:false}]}}},{breeding:r},{ditto:{},targetPool:[{uid:'spark',shiny:true}]});
 assert.equal(plan.kind,'unknown');assert.match(plan.reason,/自动繁育/);assert.equal(JSON.stringify(c.save),before);
});

test('single projection indexes each native region once; new projection immediately observes inventory change',()=>{
 const c=setup(),g=c.game,families=40,extra=Array.from({length:1200},(_,i)=>({uid:'pc'+i,id:200+i%families,reg:'kanto',shiny:true}));
 c.save.mons=Array.from({length:families},(_,i)=>({uid:'parent'+i,id:200+i,reg:'kanto',shiny:false})).concat(extra);
 c.parentUids=c.save.mons.slice(0,families).map(m=>m.uid);g.famHead=x=>x;g.DEX=Object.fromEntries(c.parentUids.map((_,i)=>[200+i,{}]));
 let pools=0,roots=0,dups=0;g.famPool=()=>{pools++;return c.save.mons.filter(m=>m.shiny)};g.famRoot=x=>{roots++;return x};
 g.famPlaces=()=>[1,2,3];g.famFree=(e,p)=>Math.max(4-p.length,0);g.unplaced=(e,p)=>Math.max(0,p.length-4);g.isDup=()=>{dups++;return true};
 const r=P.project(c);assert.equal(r.opportunities.length,families);assert.ok(r.opportunities.every(x=>x.capacity.known&&x.capacity.remaining===0));
 assert.equal(pools,1);assert.equal(dups,families);assert.equal(roots,1200+families);
 c.save.mons=c.save.mons.filter(m=>m.id!==200||!m.shiny);g.isDup=m=>m.id!==200;
 const fresh=P.project(c);assert.equal(pools,2);assert.equal(fresh.opportunities[0].capacity.known,true);
 assert.equal(fresh.opportunities[0].capacity.remaining,4);assert.equal(fresh.opportunities[1].capacity.remaining,0);
});


test('亲代被交易移出当前背包时返回具体缺失原因，而不是将其当作未知闪蛋',()=>{
 const c=setup();c.save.mons=c.save.mons.filter(m=>m.uid!=='spark');
 const row=P.project(c).opportunities.find(o=>o.uid==='spark');
 assert.equal(row.reason,'亲代不在当前背包或培育屋');assert.equal(row.capacity.known,false);assert.equal(row.deterministic,false);
});

// 五个原包目录由验收人提供；默认单测不下载、不持有玩家档案。
if(process.env.PCG_NURSERY_HISTORY_DIR)test('五个历史原包：产蛋与未来12枚在真实顺序、莓果消耗和特例下逐颗差分',()=>{
 require('./fixtures/history-nursery-oracle.cjs').run(process.env.PCG_NURSERY_HISTORY_DIR,setup,row=>console.log(JSON.stringify(row)));
});
