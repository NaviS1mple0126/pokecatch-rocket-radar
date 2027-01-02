// 0.6.40 已审查原生训练位入口。辅助位和繁育策略独立，不因恢复训练取回/入驻而获得授权。
(function(root){
'use strict';
const hashes=new Set(['6dc1e3bcd9477f01dd188061a403e3ed79e237fbc571fe642c99ec2cfa0d425e','279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336','b24eef46296f786b553799317c35bab96ca95d9cb3f69efde312d363ecf2bde9','5af94fde344872f0a30bde49125fdb702b36acd4be675f5190cf3ba27773d36e','f69a4c4cb9f1f9c219c236d05f53e88977d3eb1d6f316399520e4f836f592e47']);
const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128,eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=a=>Array.isArray(a)&&a.every(uid)&&new Set(a).size===a.length;
const ids=rows=>rows.map(x=>x.mon.uid),setEq=(a,b)=>unique(a)&&unique(b)&&a.length===b.length&&a.every(u=>b.includes(u));
// 只读预览和真实写入分开核对。只读副本依赖前段原生规则与尾部启动/借用；
// 调整界面标题不影响这些规则。任何未核实的业务代码变化均不据此开放写入。
const nativeCores=Object.freeze({
 '1cd378b01185c3bd78d20511b08de4357c37e7ab9969031528ac35ab25c06999':'6dc1e3bcd9',
 '452ac2a3fa23f2a9956846d32e64f69225d332e99d5db012fd09bdc1c0cba0ce':'95b6422fe0',
 'd5df8e48d92d5cd456599c3fb300c53e68076b04ce881b627b35e32ae6b3f01f':'b24eef4629',
 'd79467aa395a14a4092b92ffdaf85f58fe4408185f59711b6d75e612f05cde5b':'5af94fde34',
 '1adee0919db262d454a1223745c455b0df4966cb57a39e9b6e597efb01d21a02':'f69a4c4cb9'
});
const nativeTextProfiles=Object.freeze({
 '63dbfc2832cbd7c9026d1ff83e436c5d9427d21bcc976e98c4f2ab82ef199bb5':'6dc1e3bcd9',
 'fec1eb39e2ddf699527b2c84f0dc6419da42b37f2c0c98357c82b2290b757e6f':'95b6422fe0',
 'f3503a82935c35bc6338031360bd05580dc6ae6d3fa29619e053cbf5101d979e':'b24eef4629',
 '94f6d8ace9346bfb2bb43b2de49fc2a49c954f3f49714b2921aafc9d23046bed':'5af94fde34',
 '34602560b024a0936bd26b24ac35ffbbf8c55acf8f7d7d101050f115e655f74e':'f69a4c4cb9'
});
// 原生函数组单独核对；仅凭蛋闪接口不能给祈愿预测作证。
const wishProfiles=Object.freeze({
 '6dc1e3bcd9':'00cf5c5387678fa73907f56df65a33d18bd5b87e29e0df0dfa35b775d0462159',
 '95b6422fe0':'df3a715bef50c7a16c5a4e4eee92df8a53ac33e8667aea5f2786642bd6eae3b4',
 'b24eef4629':'41289b9c1c2c589585c1f3e0a249f96fba861419f625a902ca7d9fee1e2abf1f',
 '5af94fde34':'6b8fabf5ad756fd6388f6bb7c90d30f0239e66102dd1eb52ce1dd62247de61fc',
 'f69a4c4cb9':'5c03e3e10317d0a6fee2af19258fad44c303b85fb5a942b71c8dc09afdca7154'
});
const wishRuntimeCache=new WeakMap();
function wishRuntime(ns,expected,demand=false){
 try{
  const g=ns.Game;if(!expected||!g||!root.crypto?.subtle)return false;
  const keys='supportKey supportRank supportFor supportBlock supportLeft penOpen wishGifts fixedRoll capFor roadLast godOut sandbox time supportLift supportCopy supportId penWish twinRate supportAim nativeHome homeHere homeKey isDup eggReady canLay pensionHasDitto getMon makeWish'.split(' ');
  if(g.wishMon)keys.push('wishMon','wishRank','wishLeft','supportOf');
  const rows=keys.map(k=>[k,g[k]]);
  rows.push(['Tower.eggList',ns.Tower?.eggList],['Underground.giveGeode',ns.Underground?.giveGeode],['FORMS.regionOf',ns.FORMS?.regionOf],['FORMS.single',ns.FORMS?.single],['SPECIALS.noShiny',ns.SPECIALS?.noShiny]);
  if(rows.some(([k,f])=>typeof f!=='function'&&!(k==='penWish'&&typeof g.wishMon==='function')))return false;
  const refs=[ns.CONFIG?.PENSION,ns.CONFIG?.PENSION?.SUPPORTS,ns.Tower,ns.Underground,ns.FORMS,ns.SPECIALS,...rows.map(row=>row[1])];
  const previous=wishRuntimeCache.get(g);
  if(previous?.expected===expected&&refs.length===previous.refs.length&&refs.every((f,i)=>f===previous.refs[i]))return previous.ok;
  if(!demand)return false;
  const checked={expected,refs,ok:false};
  wishRuntimeCache.set(g,checked);
  const msg=JSON.stringify(rows.map(([k,f])=>[k,typeof f==='function'?Function.prototype.toString.call(f):null]));
  void root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(msg)).then(bytes=>{
   checked.ok=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')===expected;
  },()=>{});
 }catch{/* 原生规则尚未完成核对 */}
 return false;
}
async function compatibleSource(s,sha,hash){
 if(hashes.has(sha))return {guest:sourceProof(s,sha),read:wishProfiles[sha.slice(0,10)]?sha:null,wish:wishProfiles[sha.slice(0,10)]||null,collect:true};
 if(typeof s!=='string'||s.length>12000000||!/^[a-f0-9]{64}$/.test(sha)||typeof hash!=='function')return null;
 const start=s.indexOf('.Screens='),end=s.indexOf('.FriendLend=');
 if(start<0||end<=start||s.indexOf('.FriendLend=',end+1)!==-1)return null;
 const enc=new TextEncoder(),prefix=s.slice(0,start),tail=s.slice(end);
 const key=await hash(enc.encode(JSON.stringify([prefix,tail])));
 if(!nativeCores[key])return null;
 // 仅 14 个普通文本节点允许换文案；HTML、模板插值、函数、云端写入均按完整字节核对。
 const text=s.slice(start,end).replace(/(\.textContent=")([\p{L}\p{N} .,!?…’:+–—-]{1,80})"/gu,'$1#"');
 const textKey=await hash(enc.encode(prefix+text+tail.trimEnd())),profile=nativeTextProfiles[textKey];
 const ref=profile===nativeCores[key]&&Array.from(hashes).find(h=>h.startsWith(profile));
 const guest=ref?sourceProof(s,ref):null;
 return {guest,read:ref?sha:null,wish:ref?wishProfiles[profile]:null,collect:!!guest};
}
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
 try{const g=ns.Game;const ok=!!p&&ns.CONFIG.PENSION.SUPPORT===2&&Object.keys(p).every(k=>typeof g[k]==='function'&&g[k].name===p[k].name&&p[k].tail.startsWith(Function.prototype.toString.call(g[k])))&&root.PCG_NATIVE_EXECUTION_COMPAT.saveHooks(g)!==null&&g.inSandbox()===false;if(ok&&typeof g.wishMon==='function')root.PCG_NATIVE_NURSERY_STRATEGY?.primeRuntime?.(ns);return ok;}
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
function nurseSnapshot(ns,selected){
 try{
  const g=ns.Game,M=ns.Mega,s=g.S,p=s.pension,base=m=>ns.FORMS.baseOf(m.id);
  if(M?.NURSE!==531||M.NURSE_EGGS!==25||typeof M.open!=='function'||typeof M.nurseCount!=='function'||typeof M.nurseWaits!=='function'||typeof M.found!=='function'||typeof g.regionDone!=='function'||!Number.isSafeInteger(p.laid))return null;
  // Mega.found/nurseWaits 会按需初始化 mega.g/s。未初始化账号只读已有库存，不能在预览中创建存档字段。
  const opened=M.open()===true&&g.regionDone('kalos')===true,variants=[false,true].map(shiny=>{const q=M.nurseCount(shiny),map=s.mega?.[shiny?'s':'g'],valid=map===undefined||map!==null&&typeof map==='object'&&!Array.isArray(map),found=valid?(map===undefined?false:M.found('audinite',shiny)):null;return Number.isSafeInteger(q?.n)&&q.n>=0&&q.n<=25&&q.need===25&&typeof found==='boolean'?{shiny,n:q.n,need:q.need,found}:null;});
  if(variants.some(x=>!x))return null;
  const rows=g.pension().mons.map(x=>x.mon),nurses=rows.filter(m=>base(m)===531).map(m=>({uid:m.uid,shiny:m.shiny===true}));
  const available=[...selected].map(u=>g.getMon(u)).filter(m=>m&&s.mons.includes(m)&&base(m)===531).map(m=>({uid:m.uid,shiny:m.shiny===true,waiting:opened&&!variants[+!!m.shiny].found&&g.penGuests().length>0&&(s.mega?.[m.shiny?'s':'g']===undefined||M.nurseWaits(m)===true)}));
  if(!unique(nurses.map(m=>m.uid))||!unique(available.map(m=>m.uid)))return null;
  return {opened,laid:p.laid,variants,nurses,available};
 }catch{return null;}
}
function nurseAct(kind,r,c,env,L,oldGuests,oldSupports,oldPC,route,oldRoad,road){
 const reject=reason=>({available:true,called:false,retryable:true,reason});
 const g=env.ns.Game,s=c.save,p=s.pension,policy=env.cfg().feed?.nurse,loan=policy?.loan,direction=r.reason==='nurse-in';
 if(!loan||!policy.uid||r.eggIndex!==p.laid||root.PCG_NATIVE_NURSERY_STRATEGY?.runtimeProof(env.ns)!==true)return reject('护士原生授权待核实');
 const outgoing=kind==='parentSwap'?r.replacement:kind==='remove'?r.uid:null,incoming=kind==='remove'?null:r.uid;
 const old=outgoing&&L.guests.find(x=>x.mon.uid===outgoing),mon=incoming&&s.mons.find(x=>x.uid===incoming),before=nurseSnapshot(env.ns,new Set([policy.uid])),layer=layers(env.ns,s);
 if(!before?.opened||!Array.isArray(layer)||!layer.length||outgoing&&!old||incoming&&(!mon||mon.lent||g.getMon(incoming)!==mon||g.godOut(mon))||[incoming,outgoing].filter(Boolean).some(u=>s.team.includes(u)||env.protected?.(u)))return reject('护士/原槽当前不可操作');
 if(direction&&(!policy.enabled||incoming!==policy.uid||!before.available.some(x=>x.uid===incoming&&x.shiny===policy.shiny&&x.waiting)||before.variants[+policy.shiny].found||layer.includes(outgoing)))return reject('原生护士条件或产蛋亲代变化');
 if(!direction&&(outgoing!==policy.uid||incoming&&(typeof g.canLay!=='function'||g.canLay(mon)!==false)))return reject('归还原训练成员会改变产蛋亲代，保留原槽记录');
 if(mon){const group=env.ns.FORMS.single(mon.id);if(group!==null&&(!Number.isSafeInteger(group)||[...L.guests,...L.supports].some(x=>x!==old&&env.ns.FORMS.single(x.mon.id)===group)))return reject('同族替换会影响其它成员');}
 if(kind==='remove'&&g.storageFull()!==false)return reject('等待电脑空位归还护士');
 const expected=kind==='parentSwap'?oldGuests.map(u=>u===outgoing?incoming:u):kind==='add'?[...oldGuests,incoming]:oldGuests.filter(u=>u!==outgoing),pc=[...oldPC.filter(u=>u!==incoming),...(outgoing?[outgoing]:[])],egg=JSON.stringify(p.eggs),stock=JSON.stringify(s.items),page=env.ns.App?.current;
 try{
  const result=kind==='parentSwap'?g.swapPension(incoming,outgoing):kind==='add'?g.toPension(incoming):g.fromPension(outgoing),current=g.S,after=root.PCG_NURSERY_ETA.supportLayout(current.pension,env.ns.CONFIG.PENSION),n=nurseSnapshot(env.ns,new Set([policy.uid]));
  const ok=result&&!result.error&&result.mon?.uid===r.uid&&(kind==='parentSwap'?result.out?.uid===outgoing:!result.out)&&after&&eq(ids(after.guests),expected)&&eq(ids(after.supports),oldSupports)&&setEq(current.mons.map(x=>x.uid),pc)&&current.pension.laid===r.eggIndex&&current.stats.hatched===r.hatched&&JSON.stringify(current.pension.eggs)===egg&&JSON.stringify(current.items)===stock&&eq(n?.variants,before.variants)&&eq(layers(env.ns,current),direction?layer:loan.layers)&&road(current)===oldRoad&&env.routeIntact(route)&&env.ns.App?.current===page&&env.receipt(current);
  if(ok)env.refresh();else env.revoke();return {available:true,called:true,ok:!!ok,uid:r.uid};
 }catch{env.revoke();return {available:true,called:true,ok:false};}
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
 if(['nurse-in','nurse-return'].includes(r.reason))return nurseAct(kind,r,c,env,L,oldGuests,oldSupports,oldPC,route,oldRoad,road);
 if(kind==='supportLoanReturn'){
  const pair=env.cfg().feed?.supportAuto?.temporary,A=env.cfg().feed?.supportAuto,old=L.supports.find(x=>x.mon.uid===r.uid);
  if(A?.autoPair!==true||pair?.enabled!==true||pair.home!==null||pair.borrow!==r.uid||pair.phase!=='borrowed'||!old||!eq(oldSupports,[...pair.baselineSupports,r.uid])||g.supportLeft(r.uid)!==0||g.supportHeld(r.uid)||g.storageFull()!==false||env.protected?.(r.uid)||old.mon.lent||s.team.includes(r.uid)||root.PCG_NATIVE_NURSERY_STRATEGY?.runtimeProof(env.ns)!==true)return reject('空辅助位归还授权或原生留置、电脑待核实');
  const laid=p.laid,stock={...s.items},eggs=JSON.stringify(p.eggs),page=env.ns.App?.current;
  try{const result=g.fromPension(r.uid),current=g.S,after=root.PCG_NURSERY_ETA.supportLayout(current.pension,env.ns.CONFIG.PENSION),ok=result&&!result.error&&result.mon?.uid===r.uid&&after&&eq(ids(after.guests),oldGuests)&&eq(ids(after.supports),pair.baselineSupports)&&setEq(current.mons.map(m=>m.uid),[...oldPC,r.uid])&&current.pension.laid===laid&&current.stats.hatched===r.hatched&&JSON.stringify(current.pension.eggs)===eggs&&Object.keys(stock).every(k=>(current.items[k]??0)>=stock[k])&&road(current)===oldRoad&&env.routeIntact(route)&&env.ns.App?.current===page&&env.receipt(current);if(ok)env.refresh();else env.revoke();return {available:true,called:true,ok:!!ok,uid:r.uid};}catch{env.revoke();return {available:true,called:true,ok:false};}
 }
 if(kind==='parentSwap'){
  const old=r.replacement,incoming=s.mons.find(m=>m.uid===r.uid),out=L.guests.find(x=>x.mon.uid===old),pair=env.cfg().feed?.breeding?.temporaryParents;
  if(r.role!=='parent'||pair?.enabled!==true||pair.auto!==true||![pair.home,pair.borrow].includes(old)||![pair.home,pair.borrow].includes(r.uid)||old===r.uid||oldGuests[pair.homeIndex]!==old||!incoming||!out||incoming.lent||out.mon.lent||s.team.includes(r.uid)||s.team.includes(old)||g.godOut(incoming)||env.protected?.(r.uid)||env.protected?.(old)||g.getMon(r.uid)!==incoming||root.PCG_NATIVE_NURSERY_STRATEGY?.runtimeProof(env.ns)!==true)return reject('临时亲代授权、原槽或原生接口待核实');
  const group=env.ns.FORMS.single(incoming.id);if(group!==null&&(!Number.isSafeInteger(group)||[...L.guests,...L.supports].some(x=>x!==out&&env.ns.FORMS.single(x.mon.id)===group)))return reject('原生同族换位会移动其他成员');
  const expected=oldGuests.map(u=>u===old?r.uid:u),pc=[...oldPC.filter(u=>u!==r.uid),old],laid=p.laid,stock={...s.items},eggProof=JSON.stringify(p.eggs),page=env.ns.App?.current;
  try{
   const result=g.swapPension(r.uid,old),current=g.S,after=root.PCG_NURSERY_ETA.supportLayout(current.pension,env.ns.CONFIG.PENSION);
   const ok=result&&!result.error&&result.mon?.uid===r.uid&&result.out?.uid===old&&after&&eq(ids(after.guests),expected)&&eq(ids(after.supports),oldSupports)&&setEq(current.mons.map(x=>x.uid),pc)&&current.pension.laid===laid&&current.stats.hatched===r.hatched&&JSON.stringify(current.pension.eggs)===eggProof&&Object.keys(stock).every(k=>(current.items[k]??0)>=stock[k])&&road(current)===oldRoad&&env.routeIntact(route)&&env.ns.App?.current===page&&env.receipt(current);
   if(ok)env.refresh();else env.revoke();return {available:true,called:true,ok:!!ok,uid:r.uid};
  }catch{env.revoke();return {available:true,called:true,ok:false};}
 }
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
   current.stats.hatched===r.hatched&&eq(current.pension.eggs.map(e=>e.uid),oldEggs)&&(r.reason!=='support-hold'||current.pension.laid===r.eggIndex)&&env.scope(current)===r.scope&&road(current)===oldRoad&&env.routeIntact(route)&&env.receipt(current);
  if(ok){if(kind==='remove'&&r.reason==='retire')env.retire(r.uid);env.refresh();}else env.revoke();
  return {available:true,called:true,ok:!!ok,uid:r.uid};
 }catch{env.revoke();return {available:true,called:true,ok:false};}
}
// 新版固定当前原生布局预览：辅助位与亲代分离；双胞胎占一个槽但消耗两个独立蛋序号和至多两次靛莓果。
// 只读，不调用 pensionTick/产蛋/收蛋，也不将条件预测转成自动换位或喂果授权。
function forecast(c,horizon,{supportPension,canInspect,species,spiky,candidate=null,helperHints=false}){
 const nn=x=>Number.isSafeInteger(x)&&x>=0,id=x=>nn(x)&&x>0,prob=x=>Number.isFinite(x)&&x>=0&&x<=1;
 const fail=reason=>({known:false,reason,rows:[],conditional:true});
 try{
  if(!supportPension(c)||c.modernVerified!==true||c.config.SOLO!==true||c.cloud?.eggServer!==false||!nn(horizon)||horizon<1||horizon>40)return fail('新版未来蛋预测合同待核实');
  const {game:g,save}=c,p=save.pension,cfg=c.config.PENSION,layout=root.PCG_NURSERY_ETA?.supportLayout(p,cfg);
  if(!layout||!nn(p.laid)||!nn(p.laid+horizon-1)||!nn(p.bx??0)||(p.bx??0)>4||!Array.isArray(p.wait??[])||(p.wait??[]).length||p.eggs.some(e=>nn(e.k)&&e.k>=p.laid||nn(e.two?.k)&&e.two.k>=p.laid))return fail('蛋序、已喂果或赠礼蛋待核实');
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
  // 只对展开的蛋序表估计辅助门槛，不影响自动托管的单颗决策。有效阶不等于玩家持有或可以立即换入。
  const levels=cfg.SUPPORTS?.eggs?.v;
  const ranks=helperHints&&Array.isArray(levels)&&levels.length>0&&levels.length<=7?levels.map((_,i)=>g.supportFor(g.DITTO,i)):[];
  const trustedRanks=ranks.length&&ranks.every((v,i)=>Number.isFinite(v)&&v>=1&&v<=2&&v===levels[i]&&(!i||v>=ranks[i-1]));
  let k=p.laid,queued=p.bx??0;const rows=[];
  const predict=(mon,id,index,twin)=>{const spec={id,reg:g.regOf(mon),...(mon.shiny?{sp:2}:{}),...(sd!==1?{sd}:{})};
    const r=g.fixedRoll('egg',index,0),a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),locked=cfg.SHINY_LOCK.includes(id);
    if(!uid(spec.reg)||!prob(r)||r===1||!prob(a)||!prob(b)||a>b)throw Error('原生蛋概率不一致');
    const natural=!locked&&r<a,boosted=!locked&&r<b,shiny=queued?boosted:natural,classification=natural?'natural':boosted?(queued?'preloaded':'berry-only'):'ordinary';
    let helper=null;
    if(trustedRanks&&!locked&&!natural){
      // 固定这一颗的蛋序与亲代，仅比较不同的闪百有效阶；不假设换位后出蛋顺序不变，也不修改现场。
      for(const berry of [false,true]){
        if(berry&&boosted)break;
        const threshold=v=>g.eggRate({...spec,sd:v,...(berry?{bx:1}:{})}),max=threshold(ranks[ranks.length-1]);
        if(!prob(max)||r>=max)continue;
        const rank=ranks.findIndex(v=>{const rate=threshold(v);return prob(rate)&&r<rate;});
        if(rank>=0){helper={rank,berry};break;}
      }
    }
    return {eggIndex:index,offset:rows.length,twin,boostQueued:queued,opportunities:[{uid:mon.uid,eggId:id,shiny,withBerry:boosted,classification,deterministic:true,reason:null,...(helper?{helper}: {})}]};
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
// 特殊蛋种由原生蛋 K 域2决定；与异色域0、靛莓果独立。不调用产蛋或消耗。
const exactSpiky=c=>{
 const r=c?.config?.PENSION?.SPIKY_PICHU,p=c?.config?.PENSION;
 return c?.modernVerified===true&&r?.egg===172&&r.form===17201&&r.rate===.01&&JSON.stringify(r.parents)==='[25,26]'&&p.ONE_ONLY?.includes(r.form)&&p.NO_EGG_FORMS?.includes(r.form)?r:null;
};
const eggShiny=(c,e)=>{
 const r=exactSpiky(c),g=c.game;
 if(!r||!e||typeof e.uid!=='string')return null;
 if(e.so===0||e.so===1)return e.so===1;
 if(typeof e.shiny==='boolean')return e.shiny;
 if(c.cloud?.eggServer!==false||!Number.isSafeInteger(e.k)||e.k<0)return null;
 const rate=g.eggRate(e),roll=g.fixedRoll('egg',e.k,0);return Number.isFinite(rate)&&rate>=0&&rate<=1&&Number.isFinite(roll)&&roll>=0&&roll<1?roll<rate:null;
};
const spikyOutcome=(c,e)=>{const r=exactSpiky(c);return r&&e?.id===r.form&&!e.two&&r.parents.includes(e.pa?.id)&&Number.isSafeInteger(e.k)&&c.game.fixedRoll('egg',e.k,2)<r.rate?eggShiny(c,e):null;};
function spikyCollect(c,policy,uid){
 try{
  if(policy?.enabled!==true||!exactSpiky(c)||typeof policy.uid!=='string')return false;
  const e=c.save.pension.eggs.find(x=>x.uid===uid),g=c.game,r=exactSpiky(c);
  if(!e)return false;
  const reg=g.homeKey(c.forms.regionOf(r.form)||e.reg),needed=typeof reg==='string'&&g.isDup({id:r.form,shiny:policy.shiny,reg},reg)===false;
  return needed&&(spikyOutcome(c,e)===policy.shiny||policy.bridge===true&&e.pa?.uid===policy.uid&&r.parents.includes(e.pa?.id)&&[r.egg,r.form].includes(e.id)&&eggShiny(c,e)===false);
 }catch{return false;}
}
let spikyMemo=new Map();
function spikyState(c,roster,opportunities,forecastFor){
 try{
  const r=exactSpiky(c),g=c.game,p=c.save.pension;if(!r||typeof c.spikyUid!=='string'||c.cloud?.eggServer!==false||!Number.isSafeInteger(p.laid)||!Array.isArray(p.eggs))return [];
  const out=[];
  for(const [u,m] of roster){
   if(u!==c.spikyUid||!m||m.lent||!r.parents.includes(m.id)||g.canLay(m)!==true||(c.config.PENSION.LAYS?.[m.id]??c.forms.eggOf(m.id)??g.famHead(m.id))!==r.egg)continue;
   const reg=g.homeKey(c.forms.regionOf(r.form)||g.regOf(m)),route={id:r.form,reg};if(typeof reg!=='string')continue;
   const normal=g.isDup({...route,shiny:false},reg),shiny=g.isDup({...route,shiny:true},reg);
   if(typeof normal!=='boolean'||typeof shiny!=='boolean')continue;
   const pending=p.eggs.map(e=>({uid:e.uid,shiny:spikyOutcome(c,e)})).filter(e=>e.shiny!==null);
   const o=opportunities.find(v=>v.uid===u),forecast=forecastFor(m),timeline={normal:null,shiny:null,berry:null};
   if(forecast?.known){
    const k=p.laid,rank=g.pensionDitto()?.shiny?forecast.sd:1,hatch=g.penSupports().find(x=>g.supportKey(x.mon.id)==='hatch'),tw=hatch?g.twinRate(g.supportRank(hatch.mon)):0,
      spec={id:r.form,reg:g.regOf(m),...(m.shiny?{sp:2}:{}),...(rank!==1?{sd:rank}:{})},a=g.eggRate(spec),b=g.eggRate({...spec,bx:1}),
      key=JSON.stringify([c.scope,u,m.shiny,reg,k,p.bx??0,rank,tw,a,b]),prior=spikyMemo.get(key);
    if(!Number.isFinite(tw)||!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<a||b>1)continue;
    if(prior)Object.assign(timeline,prior);
    else{
     let queued=p.bx??0;
     for(let i=k;i<k+10000;i++){
      const hit=g.fixedRoll('egg',i,2)<r.rate;
      if(hit){const roll=g.fixedRoll('egg',i,0);if(roll<(queued?b:a))timeline.shiny??=i;else timeline.normal??=i;if(!queued&&roll>=a&&roll<b)timeline.berry??=i;if(timeline.normal!==null&&timeline.shiny!==null&&timeline.berry!==null)break;}
      const twin=!hit&&g.fixedRoll('two',i,0)*100<tw;queued=Math.max(0,queued-1-Number(twin));if(twin)i++;
     }
     if(spikyMemo.size>=32)spikyMemo.clear();spikyMemo.set(key,{...timeline});
    }
   }
   out.push({uid:u,id:m.id,form:r.form,normalOwned:normal,shinyOwned:shiny,pending,bridgeUids:p.eggs.filter(e=>e.pa?.uid===u&&r.parents.includes(e.pa?.id)&&[r.egg,r.form].includes(e.id)&&eggShiny(c,e)===false).map(e=>e.uid),known:o?.deterministic===true,actual:o?.eggId===r.form?o.shiny:null,eggIndex:p.laid,timeline});
  }
  return out;
 }catch{return [];}
}
// 摘要重绘只读取已核实证据；显式查询才启动核验，且不能绕过运行对象或镜像变更。
function supportRead({allowed,demand,resolve,proof,old,missing,references}){
 if(!allowed)return null;
 if(demand)return resolve()?proof()||null:null;
 const p=proof();if(!p||!old||missing)return null;
 try{const refs=references();return old.every((f,i)=>f===refs[i])?p:null;}catch{return null;}
}
root.PCG_NATIVE_NURSERY_GUEST=Object.freeze({sourceProof,compatibleSource,supportRead,wishRuntime,runtime,act,forecast,layers,supportCandidate,supportReplacement,spikyState,spikyCollect,nurseSnapshot});
})(typeof window!=='undefined'?window:globalThis);
