const test=require('node:test'),assert=require('node:assert/strict'),C=require('../nursery-cycle'),{nurseryHarness}=require('./native-navigation-harness.cjs');
test('原生蛋种判定以实际地区的重复转换为准，天气/雌性/刺耳皮丘可能缺一个仍保留，未知不误标满',()=>{
 const h=nurseryHarness(),ns=h.namespace,g=ns.Game,m=g.getMon('y');
 m.id=25;m.reg='kanto';ns.CONFIG.PENSION.LAYS={25:172};ns.CONFIG.PENSION.SPIKY_PICHU={egg:172,parents:[25],rate:.01,form:17201};
 ns.FORMS.LIST=[{base:172,id:17202,weather:['rain']},{base:172,id:17203,female:true}];
 Object.assign(ns.FORMS,{eggOf:()=>null,hatchForm:id=>id,regionOf:()=>null});
 g.famHead=id=>id;g.regOf=m=>m.reg;g.homeKey=home=>home;
 g.DEX={172:{},17201:{},17202:{},17203:{}};let missing=17203;
 const seen=[];g.isDup=(mon,region)=>{seen.push([mon.id,mon.shiny,region]);return mon.id!==missing;};
 const row=()=>h.bridge.nurseryInventory({uids:['y']}).rows[0];
 assert.equal(row().familyState,'missing');assert.ok(seen.every(r=>r[1]===true&&r[2]==='kanto'));
 assert.deepEqual(new Set(seen.map(r=>r[0])),new Set([172,17201,17202,17203]));
 missing=null;assert.equal(row().familyState,'full');assert.equal(row().breedingEligible,true);
 delete g.DEX[17201];assert.equal(row().familyState,'unknown');assert.equal(h.calls.length,0);
});
test('名单内亲代实际重复变满后先暂退百变怪，再按名单优先级清理完成者，不动名单外成员',()=>{
 const mon=(uid,extra)=>({uid,id:25,level:50,singleGroup:null,groupKnown:true,eligible:true,canAdd:true,ditto:false,breedingEligible:true,...extra});
 const ditto=mon('ditto',{ditto:true,breedingEligible:null}),full=mon('full',{familyState:'full'}),b=mon('b',{familyState:'missing'}),c=mon('c',{familyState:'missing'});
 const config={enabled:true,scope:'a',mode:'breed',queue:[],parents:[ditto,full,b,c].map(({uid})=>({uid}))};
 const obs={scope:'a',observedAt:1000,online:true,activeTab:true,sourceReady:true,clockSure:true,operationIdle:true,trackingIdle:true,offlineIdle:true,modalIdle:true,userIdle:true,snapshotComplete:true,nativeActionIdle:true,settlementIdle:true,cap:2,eggCap:4,eggs:[],hatched:0,pcSpaceKnown:true,pcFree:10,switchSafe:true,residents:[ditto,full],candidates:[b,c]};
 let p=C.plan(config,obs,1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'ditto');assert.equal(p.reason,'isolate');
 p=C.plan(config,{...obs,residents:[full],candidates:[ditto,b,c]},1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'full');assert.equal(p.replacement,'b');
 p=C.plan(config,{...obs,residents:[],candidates:[ditto,full,b,c]},1000);assert.equal(p.kind,'add');assert.equal(p.uid,'b');
 p=C.plan(config,{...obs,residents:[b],candidates:[ditto,full,c]},1000);assert.equal(p.kind,'add');assert.equal(p.uid,'ditto');
 p=C.plan(config,{...obs,cap:3,residents:[ditto,b,full],candidates:[]},1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'ditto');assert.equal(p.reason,'isolate');
 p=C.plan(config,{...obs,residents:[ditto,full],candidates:[]},1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'ditto');assert.equal(p.reason,'isolate');
 p=C.plan(config,{...obs,residents:[full],candidates:[ditto]},1000);assert.equal(p.kind,'wait');assert.match(p.reason,/家族已满/);
 p=C.plan({...config,parents:[ditto,b].map(({uid})=>({uid}))},obs,1000);assert.equal(p.kind,'remove');assert.equal(p.uid,'ditto');assert.equal(p.reason,'isolate');
});
test('主世界重新核对家族变化后才授权取回，账号/名单约束继续生效，并在新请求重新读取',()=>{
 const h=nurseryHarness(),ns=h.namespace,g=ns.Game,s=h.get();
 s.pension.mons[0].mon.id=132;s.pension.mons[1].mon.reg='kanto';g.getMon('y').reg='kanto';
 ns.CONFIG.PENSION.LAYS={};ns.FORMS.LIST=[];Object.assign(ns.FORMS,{eggOf:()=>null,hatchForm:id=>id,regionOf:()=>null});
 Object.assign(g,{famHead:id=>id,regOf:m=>m.reg,homeKey:x=>x,DEX:{1:{},4:{},132:{}}});
 let full=true;g.isDup=m=>m.id===1&&full;
 const uids=['x','z','y'],snap=h.bridge.nurseryCycle(uids);
 const grant=h.bridge.nurseryArm(snap.scope,[],false,uids.map(uid=>({uid})),'breed');assert.equal(grant.ok,true);
 assert.equal(snap.residents.find(m=>m.uid==='z').familyState,'full');
 const intent={scope:snap.scope,uid:'z',mode:'breed',reason:'switch',replacement:'y',residentUids:Array.from(snap.residents,m=>m.uid),eggUids:Array.from(snap.eggs,e=>e.uid),hatched:snap.hatched};
 // If the player traded a member away after planning, the first family is no longer complete.
 full=false;assert.equal(h.bridge.nurseryReturn(intent,null,grant.grant).called,false);assert.deepEqual(h.calls,[]);
 full=true;const a=h.bridge.nurseryArm(snap.scope,[],false,uids.map(uid=>({uid})),'breed');
 assert.equal(h.bridge.nurseryReturn(intent,null,a.grant).ok,true);assert.deepEqual(h.calls,[['remove','z']]);
});
