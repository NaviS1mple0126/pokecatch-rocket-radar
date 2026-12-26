const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const {nurseryHarness}=require('./native-navigation-harness.cjs'),C=require('../nursery-cycle'),F=require('../nursery-feed'),R=require('../nursery-resume');
const mon=(uid,id,shiny=false)=>({uid,id,level:20,shiny});
const flags={operationIdle:true,trackingIdle:true,offlineIdle:true,userIdle:true};
const wait=()=>new Promise(r=>setImmediate(r));
function fixture(old=false){
 const h=nurseryHarness(),g=h.namespace.Game,s=h.get(),train=Array.from({length:4},(_,i)=>mon('train'+i,10+i)),parent=Array.from({length:3},(_,i)=>mon('p'+i,20+i)),ditto=mon('shiny-d',132,true),normal=mon('plain-d',132,false);
 const residents=old?[normal,...train.slice(0,3)]:train,teamMon=mon('team-d',132,true),roadMon=mon('road-d',132,true),away=mon('under-d',132,true);
 h.set({...s,team:[teamMon.uid],road:[roadMon.uid],mons:[...parent,ditto,...(old?[train[3]]:[normal]),teamMon,roadMon],under:{slots:[{mons:[away]}]},pension:{...s.pension,mons:residents.map(mon=>({mon,candy:0})),open:{slots:4,eggs:4},eggs:[],egg:0,eggGoal:14400000,tick:600000},items:{'berry-oran':12,'berry-pecha':0,'berry-sitrus':0}});
 h.namespace.CONFIG.PENSION={...h.namespace.CONFIG.PENSION,OFFLINE_MS:28800000,BERRIES:Object.fromEntries(F.keys.map(k=>[k,{minutes:F.durations[k]/60000}]))};
 h.namespace.Game.DEX=Object.fromEntries([...train,...parent,ditto].map(m=>[m.id,{}]));
 vm.runInContext(fs.readFileSync(require.resolve('../nursery-feed.js'),'utf8'),h.native);
 g.pensionDitto=()=>h.get().pension.mons.find(r=>r.mon.id===132)?.mon;
 g.pensionLayers=()=>h.get().pension.mons.filter(r=>r.mon.id!==132);
 g.pensionEggGoal=()=>14400000;g.itemCount=k=>h.get().items[k]??0;g.save=()=>h.calls.push(['save']);
 g.usePensionBerry=k=>{const s=h.get(),p=s.pension;h.calls.push(['feed',k]);h.set({...s,items:{...s.items,[k]:s.items[k]-1},pension:{...p,tick:600001,egg:p.egg+300001}});return {key:k,gained:300000,eggs:[],ditto:true,full:false};};
 const parents=[{uid:ditto.uid,autoDitto:true},...parent.map(m=>({uid:m.uid})),...(old?[{uid:normal.uid,retireOnly:true}]:[])],queue=train.map(m=>({uid:m.uid,target:100}));
 const cfg={enabled:true,scope:h.bridge.nurseryCycle([]).scope,mode:'auto',queue,parents,collectEggs:false,feed:F.normalize({enabled:true,fruits:{'berry-oran':0}})};
 const snapshot=()=>({...h.bridge.nurseryCycle([...queue,...parents].map(x=>x.uid),false,true),...flags});
 return {...h,cfg,snapshot,ditto,normal,parent,train};
}
test('正式MAIN/isolated桥：四训练位满、四孵化空，异色百变怪只配第一可用亲代，之后按用户保底催蛋',()=>{
 const h=fixture(),cfg=h.cfg,grant=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);
 assert.equal(grant.ok,true);
 const inventory=h.bridge.nurseryInventory({ids:[132]});const rows=Array.from(inventory.rows);
 assert.equal(rows.find(m=>m.uid==='shiny-d').autoDittoEligible,true);assert.equal(rows.find(m=>m.uid==='team-d').autoDittoEligible,false);assert.equal(rows.find(m=>m.uid==='road-d').autoDittoEligible,false);assert.equal(rows.find(m=>m.uid==='under-d').autoDittoEligible,false);
 const sequence=[];for(let i=0;i<6;i++){const s=h.snapshot(),p=C.plan(cfg,s,s.observedAt);sequence.push([p.kind,p.uid]);assert.ok(['remove','add'].includes(p.kind),p.reason);const result=p.kind==='remove'?h.bridge.nurseryReturn(p,100,grant.grant):h.bridge.nurseryAdd(p,grant.grant);assert.equal(result.ok,true,result.reason);}
 assert.deepEqual(new Set(h.get().pension.mons.map(r=>r.mon.uid)),new Set(['shiny-d','p0']));assert.deepEqual(sequence.at(-1),['add','shiny-d']);
 const s=h.snapshot(),p=C.plan(cfg,s,s.observedAt);assert.equal(p.kind,'feed',p.reason);
 const r=h.bridge.nurseryFeed(p,grant.grant);assert.equal(r.ok,true,r.reason);assert.equal(h.get().items['berry-oran'],11);
 assert.equal(h.get().team[0],'team-d');assert.equal(h.get().road[0],'road-d');
});
test('只允许准确旧普通Ditto为明确新Ditto退回；同轮新Ditto不可用时禁止用旧普通后备',()=>{
 const h=fixture(true),cfg=h.cfg,s=h.snapshot(),g=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);
 const p=C.plan(cfg,s,s.observedAt);assert.equal(p.kind,'remove');assert.equal(p.uid,'plain-d');assert.equal(p.replacement,'shiny-d');
 assert.equal(h.bridge.nurseryReturn({...p,replacement:'p0'},100,g.grant).called,false);
 const grant=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);
 assert.equal(h.bridge.nurseryReturn(p,100,grant.grant).ok,true);
 const after=h.snapshot();const bad={...C.plan(cfg,after,after.observedAt),uid:'plain-d'};
 assert.equal(h.bridge.nurseryAdd(bad,grant.grant).called,false);
 const blocked=fixture(true),ss=blocked.snapshot();const filtered={...ss,candidates:ss.candidates.filter(m=>m.uid!=='shiny-d')};
 assert.equal(C.plan(blocked.cfg,filtered,filtered.observedAt).kind,'wait');
});
test('持久授权签名保留自动百变怪与仅退出标志；旧版名单签名不自动扩大',async()=>{
 const h=fixture(true),cfg=h.cfg,memory={};const j=R.create({get:async k=>({[k]:memory[k]}),set:async v=>Object.assign(memory,v)},k=>k,()=>String(1));
 const record=await j.enable(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);
 const stored=JSON.parse(record.signature);assert.deepEqual(stored.parents[0],{uid:'shiny-d',autoDitto:true});assert.deepEqual(stored.parents.at(-1),{uid:'plain-d',retireOnly:true});
 const inspected=await j.inspect(cfg.scope,cfg.queue,cfg.parents.map(x=>({uid:x.uid})),cfg.mode,cfg.feed);
 assert.equal(inspected.active,false);
});

test('亲代授权池里排第四的训练成员不能作为实际产蛋层，先隔离已授权百变怪、原生催果拒绝',()=>{
 const h=fixture(),s=h.get(),cfg=h.cfg,extra=h.train[0];cfg.parents.push({uid:extra.uid});
 h.set({...s,mons:[...s.mons.filter(m=>!['shiny-d','p0','p1'].includes(m.uid)),...h.train.slice(1)],pension:{...s.pension,mons:[h.ditto,h.parent[0],h.parent[1],extra].map(mon=>({mon,candy:0}))}});
 const view=h.snapshot(),target=C.roster(cfg,view).target;
 assert.deepEqual(target.map(m=>m.uid),['shiny-d','p0']);assert.ok(!target.some(m=>m.uid===extra.uid));
 const proposal=C.plan(cfg,view,view.observedAt);assert.equal(proposal.kind,'remove');assert.equal(proposal.reason,'isolate');assert.equal(proposal.uid,'shiny-d');
 const stale=F.plan(cfg,view,view.observedAt);assert.equal(stale.kind,'feed');assert.equal(F.plan(cfg,view,view.observedAt,target).kind,'wait');
 const grant=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);assert.equal(grant.ok,true);
 assert.equal(h.bridge.nurseryFeed(stale,grant.grant).called,false);assert.ok(!h.calls.some(c=>c[0]==='feed'));
 assert.equal(h.bridge.nurseryReturn(proposal,null,grant.grant).ok,true);
});

test('近满产蛋进度：逐次五秒自然tick只在最终精确亲代就位后生蛋，多次原生催果填四位再先隔离Ditto恢复训练',()=>{
 const h=fixture(),cfg=h.cfg,g=h.namespace.Game,GOAL=14400000,initial=h.get();let time=600000,serial=0;
 const born=[];
 h.set({...initial,items:{'berry-oran':0,'berry-pecha':0,'berry-sitrus':40},pension:{...initial.pension,egg:GOAL-60000,tick:time}});
 cfg.feed=F.normalize({enabled:true,fruits:{'berry-sitrus':0}});
 g.time=()=>time;
 function produce(p,via){
  const layers=p.mons.filter(r=>r.mon.id!==132).map(r=>r.mon.uid);
  assert.deepEqual(new Set(layers),new Set(['p0']),via+' 任何非目标亲代不可参与原生生产');
  born.push({via,layers});const e={uid:'new-egg-'+(++serial),id:20,laidAt:time,hatchAt:time+GOAL};p.eggs.push(e);p.egg-=GOAL;return e;
 }
 function tick(){
  const p=h.get().pension,elapsed=time-p.tick;p.tick=time;
  if(p.mons.some(r=>r.mon.id===132)&&p.mons.some(r=>r.mon.id!==132)&&p.eggs.length<4){p.egg+=elapsed;if(p.egg>=GOAL)produce(p,'natural');}
 }
 const originalAdd=g.toPension,originalReturn=g.fromPension;
 g.toPension=uid=>{tick();return originalAdd(uid);};g.fromPension=uid=>{tick();return originalReturn(uid);};
 g.usePensionBerry=k=>{tick();const s=h.get(),p=s.pension,gained=Math.min(F.durations[k],GOAL-p.egg);assert.ok(gained>0);p.egg+=gained;s.items[k]--;const eggs=p.egg>=GOAL?[produce(p,'fruit')]:[];h.calls.push(['feed',k]);return {key:k,gained,eggs,ditto:true,full:p.eggs.length>=4};};
 const grant=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);assert.equal(grant.ok,true);
 function step(){time+=5000;tick();h.advance(5000);const s=h.snapshot(),p=C.plan(cfg,s,s.observedAt);if(p.kind==='wait')throw Error(p.reason);let r;if(p.kind==='remove')r=h.bridge.nurseryReturn(p,100,grant.grant);else if(p.kind==='add')r=h.bridge.nurseryAdd(p,grant.grant);else if(p.kind==='feed')r=h.bridge.nurseryFeed(p,grant.grant);else throw Error(p.kind);assert.equal(r.ok,true,r.reason);return p;}
 for(let i=0;i<6;i++){const p=step();assert.notEqual(p.kind,'feed');if(i<5)assert.ok(!h.get().pension.mons.some(r=>r.mon.id===132));else assert.equal(p.uid,'shiny-d');}
 assert.equal(born.length,0);let fed=0;while(h.get().pension.eggs.length<4&&fed<40){assert.equal(step().kind,'feed');fed++;}
 assert.equal(h.get().pension.eggs.length,4);assert.ok(fed>1);assert.equal(born.length,4);
 const first=step();assert.equal(first.reason,'isolate');assert.equal(first.uid,'shiny-d');
 for(let i=0;i<5;i++)step();
 assert.deepEqual(new Set(h.get().pension.mons.map(r=>r.mon.uid)),new Set(h.train.map(m=>m.uid)));assert.equal(h.get().pension.eggs.length,4);
 const empty={...cfg,queue:[]},newGrant=h.bridge.nurseryArm(cfg.scope,[],false,cfg.parents,cfg.mode,cfg.feed);assert.equal(newGrant.ok,true);
 for(let i=0;i<4;i++){const view=h.snapshot(),none=C.plan(empty,view,view.observedAt);assert.equal(none.kind,'remove');assert.equal(none.reason,'idle-clear');assert.equal(h.bridge.nurseryReturn(none,null,newGrant.grant).ok,true);}
 const view=h.snapshot();assert.equal(view.residents.length,0);assert.equal(view.eggs.length,4);assert.equal(C.plan(empty,view,view.observedAt).kind,'wait');
});

test('空蛋位却已无可繁育目标时只安全隔离已授权Ditto，保留名单外普通层；满蛋位且无训练不无谓移动',()=>{
 const h=fixture(),s=h.get(),g=h.namespace.Game,cfg=h.cfg,outsider=mon('outside',25);
 cfg.queue=[];cfg.parents=[{uid:'shiny-d',autoDitto:true}];cfg.feed=F.normalize({enabled:false});
 h.set({...s,mons:s.mons.filter(m=>m.uid!=='shiny-d'),pension:{...s.pension,mons:[h.ditto,outsider].map(mon=>({mon,candy:0}))}});
 const view=h.snapshot(),p=C.plan(cfg,view,view.observedAt);assert.equal(p.kind,'remove');assert.equal(p.uid,'shiny-d');assert.equal(p.reason,'isolate');
 const grant=h.bridge.nurseryArm(cfg.scope,[],false,cfg.parents,cfg.mode,cfg.feed);assert.equal(grant.ok,true);
 const save=h.get();save.pension.eggs=Array.from({length:4},(_,i)=>({uid:'full'+i,id:20,laidAt:0,hatchAt:999999}));
 const full=h.snapshot();assert.equal(C.plan(cfg,full,full.observedAt).kind,'wait');
 assert.equal(h.bridge.nurseryReturn({...p,eggUids:full.eggs.map(e=>e.uid)},null,grant.grant).called,false);
 save.pension.eggs=[];assert.equal(h.bridge.nurseryReturn(p,null,grant.grant).ok,true);
 assert.deepEqual(h.get().pension.mons.map(r=>r.mon.uid),['outside']);
});

test('波克基斯优先：暂在地下时用次位，返回电脑后隔离百变怪、换回首位，再允许喂果',()=>{
 const h=fixture(),s=h.get(),cfg=h.cfg,[first,second,last]=h.parent;
 [first.id,second.id,last.id]=[468,306,589];[first,second,last].forEach(m=>{m.shiny=true;m.level=100;});
 s.mons=[h.ditto,second,last];s.pension.mons=[];s.under.slots=[{mons:[first]}];
 const grant=h.bridge.nurseryArm(cfg.scope,cfg.queue,false,cfg.parents,cfg.mode,cfg.feed);assert.equal(grant.ok,true);
 const apply=(kind,uid)=>{const v=h.snapshot(),p=C.plan(cfg,v,v.observedAt);assert.deepEqual([p.kind,p.uid],[kind,uid]);
 const r=kind==='add'?h.bridge.nurseryAdd(p,grant.grant):h.bridge.nurseryReturn(p,null,grant.grant);assert.equal(r.ok,true,r.reason);};
 apply('add',second.uid);apply('add',h.ditto.uid);
 const current=h.get();current.under.slots=[];current.mons.push(first);
 apply('remove',h.ditto.uid);apply('add',first.uid);apply('remove',second.uid);apply('add',h.ditto.uid);
 const v=h.snapshot(),p=C.plan(cfg,v,v.observedAt);assert.equal(p.kind,'feed');assert.equal(h.bridge.nurseryFeed(p,grant.grant).ok,true);
 assert.deepEqual(new Set(h.get().pension.mons.map(r=>r.mon.uid)),new Set([h.ditto.uid,first.uid]));
});
