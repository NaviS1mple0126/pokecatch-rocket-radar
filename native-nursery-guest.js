// 0.6.40 已审查原生训练位入口。辅助位和繁育策略独立，不因恢复训练取回/入驻而获得授权。
(function(root){
'use strict';
const hashes=new Set(['279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47']);
const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128,eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=a=>Array.isArray(a)&&a.every(uid)&&new Set(a).size===a.length;
const ids=rows=>rows.map(x=>x.mon.uid),setEq=(a,b)=>unique(a)&&unique(b)&&a.length===b.length&&a.every(u=>b.includes(u));
function sourceProof(s,sha){
 try{
  if(!hashes.has(sha)||typeof s!=='string')return null;
  const at=s.indexOf('.Game={get S(){return'),end=s.indexOf('.Mega=function',at),out={};
  if(at<0||end<at||end-at>24000)return null;
  for(const k of ['toPension','fromPension','pensionTick','supportBlock','supportHeld','feedDittoBerry','usePensionBerry']){
   const keys=[...s.slice(at,end).matchAll(new RegExp('(?:^|,)'+k+':([\\w$]+)(?=[,}])','g'))];
   if(keys.length!==1)return null;const name=keys[0][1],start=s.lastIndexOf('function '+name+'(',at);
   const stop=s.indexOf('function ',start+9);
   if(start<0||stop<=start||at-start>150000||stop-start>12000)return null;
   out[k]={name,tail:s.slice(start,stop)};
  }
  return out.toPension.tail.includes('sup:1')&&out.toPension.tail.includes('out:')&&out.fromPension.tail.includes('PC est plein')?out:null;
 }catch{return null;}
}
function runtime(ns,p){
 try{const g=ns.Game;return !!p&&ns.CONFIG.PENSION.SUPPORT===2&&Object.keys(p).every(k=>typeof g[k]==='function'&&g[k].name===p[k].name&&p[k].tail.startsWith(Function.prototype.toString.call(g[k])))&&root.PCG_NATIVE_EXECUTION_COMPAT.saveHooks(g)!==null&&g.inSandbox()===false;}
 catch{return false;}
}
function layers(ns,s){
 try{
  const g=ns.Game,L=root.PCG_NURSERY_ETA.supportLayout(s.pension,ns.CONFIG.PENSION);
  if(!L||g.S!==s||L.guests.some(x=>(ns.FORMS?.baseOf?.(x.mon.id)??x.mon.id)===531&&!(s.mega?.g&&s.mega?.s)))return null;
  const rows=g.pensionLayers();return Array.isArray(rows)&&rows.every(x=>L.guests.includes(x))&&new Set(rows).size===rows.length&&g.S===s?ids(rows):null;
 }catch{return null;}
}
// 新版普通百变怪有独立繁育位，已有个体必须先核对取回，不能隐式替换。
function independentLayer(g,m){
 return typeof g.penLay==='function'&&m?.id===g.DITTO&&!m.shiny;
}
function supportCandidate(ns,m){
 if(independentLayer(ns.Game,m))return !ns.Game.pensionDitto()&&!ns.Game.penLay();
 try{return m?.id===ns.Game.DITTO&&ns.Game.supportKey(m.id)==='eggs'&&ns.Game.supportBlock(m)==null;}catch{return false;}
}
function supportReplacement(ns,m,old){
 if(independentLayer(ns.Game,m))return old?.mon.id===ns.Game.DITTO&&!ns.Game.penLay()&&!ns.Game.supportHeld(old.mon.uid);
 try{return !!old?.sup&&old.mon?.id===ns.Game.DITTO&&m?.id===ns.Game.DITTO&&m.uid!==old.mon.uid&&ns.Game.supportKey(m.id)==='eggs'&&!ns.Game.supportHeld(old.mon.uid)&&ns.Game.supportBlock(m,old)==null;}catch{return false;}
}
function act(kind,r,c,env){
 const reject=reason=>({available:true,called:false,retryable:true,reason});
 const g=env.ns.Game,s=c.save,p=s.pension,L=root.PCG_NURSERY_ETA.supportLayout(p,env.ns.CONFIG.PENSION);
 if(!env.verified()||!env.authorized()||!L||env.ns.TabLock.mine()!==true||env.ns.TabLock.lost!==false||g.saveFailed!==false||g.S!==s||typeof env.idle!=='function'||!env.idle())return reject('训练位原生凭证或现场待核实');
 const view=env.view(),planned=view&&root.PCG_NURSERY_CYCLE.plan(env.cfg(),view,view.observedAt);
 if(kind==='supportAuto')return root.PCG_NATIVE_NURSERY_AUTO_EXEC?.act(r,c,env,view,planned)??reject('辅助自动执行规则待核实');
 if(!view?.guestReady||!view.switchSafe||planned?.kind!==kind||planned.uid!==r.uid||planned.mode!==r.mode||planned.reason!==r.reason||(planned.role??null)!==(r.role??null)||
   (planned.replacement??null)!==(r.replacement??null)||(planned.eggIndex??null)!==(r.eggIndex??null)||!eq(planned.breedingProgress??null,r.breedingProgress??null)||!eq(planned.residentUids,r.proof)||!eq(planned.supportUids,r.supportProof)||
   !eq(planned.eggUids,r.eggUids)||planned.hatched!==r.hatched||!eq(ids(L.guests),r.proof)||!eq(ids(L.supports),r.supportProof))return reject('训练方案、辅助位或蛋位已变化');
 const oldGuests=ids(L.guests),oldSupports=ids(L.supports),oldPC=s.mons.map(m=>m.uid),oldEggs=p.eggs.map(e=>e.uid),route=env.route(),road=x=>JSON.stringify([x.wildN,x.adv?.chapter,x.adv?.node,x.adv?.battle,x.adv?.tower,x.team,x.road]),oldRoad=road(s);
 if(!unique(oldPC)||!unique(oldEggs))return reject('存档个体身份待核实');
 const support=r.role==='support',oldSupport=support&&kind==='remove'?L.supports.find(x=>x.mon.uid===r.uid):null;
 const mon=kind==='add'?s.mons.find(m=>m.uid===r.uid):(support?oldSupport:L.guests.find(x=>x.mon.uid===r.uid))?.mon;
 if(!mon||mon.lent||(support?(kind==='add'?!supportCandidate(env.ns,mon):!supportReplacement(env.ns,s.mons.find(m=>m.uid===r.replacement),oldSupport)):mon.id===g.DITTO)||s.team.includes(r.uid)||kind==='add'&&(!oldPC.includes(r.uid)||(support?!independentLayer(g,mon)&&L.supports.length>=L.supportSlots:L.guests.length>=L.slots)||g.getMon(r.uid)!==mon)||kind==='remove'&&(oldPC.includes(r.uid)||g.storageFull()!==false))return reject('该训练个体当前不可操作');
 if(kind==='add'){
  const group=env.ns.FORMS.single(mon.id);
  if(group!==null&&(!Number.isSafeInteger(group)||[...L.guests,...L.supports].some(x=>env.ns.FORMS.single(x.mon.id)===group)))return reject('原生同族替换会移动其他成员');
 }
 try{
  const result=kind==='add'?g.toPension(r.uid,Infinity,support):g.fromPension(r.uid),current=g.S,after=root.PCG_NURSERY_ETA.supportLayout(current.pension,env.ns.CONFIG.PENSION);
  const addLayer=kind==='add'&&support&&independentLayer(g,mon);
  const expectedGuests=support?oldGuests:kind==='add'?[...oldGuests,r.uid]:oldGuests.filter(x=>x!==r.uid),expectedSupports=support&&!addLayer?(kind==='add'?[...oldSupports,r.uid]:oldSupports.filter(x=>x!==r.uid)):oldSupports,expectedPC=kind==='add'?oldPC.filter(x=>x!==r.uid):[...oldPC,r.uid];
  const ok=!!result&&!result.error&&!result.out&&result.mon?.uid===r.uid&&after&&after.layer?.mon.uid===(addLayer?r.uid:L.layer?.mon.uid)&&eq(ids(after.guests),expectedGuests)&&eq(ids(after.supports),expectedSupports)&&setEq(current.mons.map(x=>x.uid),expectedPC)&&
   current.stats.hatched===r.hatched&&eq(current.pension.eggs.map(e=>e.uid),oldEggs)&&env.scope(current)===r.scope&&road(current)===oldRoad&&env.routeIntact(route)&&env.receipt(current);
  if(ok){if(kind==='remove'&&r.reason==='retire')env.retire(r.uid);env.refresh();}else env.revoke();
  return {available:true,called:true,ok:!!ok,uid:r.uid};
 }catch{env.revoke();return {available:true,called:true,ok:false};}
}
// 新版固定当前原生布局预览：辅助位与亲代分离；双胞胎占一个槽但消耗两个独立蛋序号和至多两次靛莓果。
// 只读，不调用 pensionTick/产蛋/收蛋，也不将条件预测转成自动换位或喂果授权。
function forecast(c,horizon,{supportPension,canInspect,species,spiky,candidate=null}){
 const nn=x=>Number.isSafeInteger(x)&&x>=0,id=x=>nn(x)&&x>0,prob=x=>Number.isFinite(x)&&x>=0&&x<=1;
 const fail=reason=>({known:false,reason,rows:[],conditional:true});
 try{
  if(!supportPension(c)||c.modernVerified!==true||c.config.SOLO!==true||c.cloud?.eggServer!==false||!nn(horizon)||horizon<1||horizon>12)return fail('新版未来蛋预测合同待核实');
  const {game:g,save}=c,p=save.pension,cfg=c.config.PENSION,layout=root.PCG_NURSERY_ETA?.supportLayout(p,cfg);
  if(!layout||!nn(p.laid)||!nn(p.bx??0)||(p.bx??0)>4||!Array.isArray(p.wait??[])||(p.wait??[]).length||p.eggs.some(e=>nn(e.k)&&e.k>=p.laid||nn(e.two?.k)&&e.two.k>=p.laid))return fail('蛋序、已喂果或赠礼蛋待核实');
  if(layout.guests.some(x=>!canInspect(c,x.mon))||!['pensionDitto','pensionLayers','penGuests','penSupports','supportKey','supportRank','supportFor','supportTwice'].every(k=>typeof g[k]==='function'))return fail('亲代与辅助接口待核实');
  const ditto=g.pensionDitto(),nativeLayers=g.pensionLayers(),guests=g.penGuests(),supports=g.penSupports();
  if(g.S!==save||!ditto||layout.layer?.mon!==ditto&&!layout.supports.some(x=>x.mon===ditto)||ditto.id!==g.DITTO||!Array.isArray(nativeLayers)||nativeLayers.length>4||!nativeLayers.every(x=>layout.guests.includes(x))||new Set(nativeLayers).size!==nativeLayers.length||
    !Array.isArray(guests)||guests.length!==layout.guests.length||guests.some((x,i)=>x!==layout.guests[i])||!Array.isArray(supports)||supports.length!==layout.supports.length||supports.some((x,i)=>x!==layout.supports[i]))return fail('未找到确切的辅助百变怪及可产蛋训练位');
  // 谢米会在原生结算中自行选择并消耗催产果及靛莓果；未来蛋的预存数并非当前 bx 的简单递减。
  // 未核对未来自动催果的完整顺序前，不承诺确定闪蛋，也不重复喂果。实际在槽蛋仍可独立核对。
  if(supports.some(x=>(c.forms?.baseOf?.(x.mon.id)??x.mon.id)===492||g.supportKey(x.mon.id)==='spare'))return fail('原生辅助精灵将自动催果，未来蛋果效待核实');
  // 候选亲代试算假设它是唯一可产蛋成员，不改变原生阵容。保留当前辅助增益和真实蛋序。
  if(candidate&&(!uid(candidate.uid)||candidate.lent||candidate.id===g.DITTO||!canInspect(c,candidate)||g.canLay(candidate)!==true||![...save.mons,...guests.map(x=>x.mon)].includes(candidate)))return fail('候选亲代不可产蛋');
  const layers=candidate?[{mon:candidate}]:nativeLayers;if(!layers.length)return fail('暂无原生可产蛋训练位');
  const rank=g.supportRank(ditto),sd=ditto.shiny?g.supportFor(ditto.id,rank):1;
  const hatch=supports.find(x=>g.supportKey(x.mon.id)==='hatch'),hatchRank=hatch?g.supportRank(hatch.mon):null,twinChance=hatch?cfg.SUPPORTS?.hatch?.two?.[hatchRank]:0;
  if(!nn(rank)||rank>6||g.supportTwice('eggs')!==false||!Number.isFinite(sd)||sd<1||sd>2||!Number.isFinite(twinChance)||twinChance<0||twinChance>100||!Array.isArray(cfg.ONE_ONLY))return fail('辅助闪率或双胞胎规则待核实');
  let k=p.laid,queued=p.bx??0;const rows=[];
  const predict=(mon,id,index,twin)=>{const spec={id,reg:g.regOf(mon),...(mon.shiny?{sp:2}:{}),...(sd!==1?{sd}:{})};
    const r=g.fixedRoll('egg',index,0),a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),locked=cfg.SHINY_LOCK.includes(id);
    if(!uid(spec.reg)||!prob(r)||r===1||!prob(a)||!prob(b)||a>b)throw Error('原生蛋概率不一致');
    const natural=!locked&&r<a,boosted=!locked&&r<b,shiny=queued?boosted:natural,classification=natural?'natural':boosted?(queued?'preloaded':'berry-only'):'ordinary';
    return {eggIndex:index,offset:rows.length,twin,boostQueued:queued,opportunities:[{uid:mon.uid,eggId:id,shiny,withBerry:boosted,classification,deterministic:true,reason:null}]};
  };
  while(rows.length<horizon){
    const r=g.fixedRoll('egg',k,1);if(!prob(r)||r===1)return fail('亲代随机域待核实');
    const mon=layers[Math.floor(r*layers.length)].mon,usual=species(c,mon),alt=spiky(c,mon,usual);
    if(!id(usual))return fail('原生蛋种待核实');
    const eggId=alt&&g.fixedRoll('egg',k,2)<alt.rate?alt.form:usual;
    const tw=!cfg.ONE_ONLY.includes(eggId)&&g.fixedRoll('two',k,0)*100<twinChance;
    rows.push(predict(mon,eggId,k++,false));queued=Math.max(0,queued-1);
    if(tw&&rows.length<horizon){rows.push(predict(mon,eggId,k++,true));queued=Math.max(0,queued-1);}
  }
  return {known:true,source:'native-local',conditional:true,...(candidate?{candidateUid:candidate.uid}:{}),eggIndex:p.laid,boostQueued:p.bx??0,horizon,rows,actualParentUid:rows[0]?.opportunities[0]?.uid,sd,layoutKey:JSON.stringify([layers.map(x=>[x.mon.uid,x.mon.id,x.mon.shiny]),supports.map(x=>[x.mon.uid,x.mon.id,g.supportRank(x.mon),x.mon.shiny]),sd,twinChance])};
 }catch{return fail('新版未来蛋预览待核实');}
}
root.PCG_NATIVE_NURSERY_GUEST=Object.freeze({sourceProof,runtime,act,forecast,layers,supportCandidate,supportReplacement});
})(typeof window!=='undefined'?window:globalThis);
