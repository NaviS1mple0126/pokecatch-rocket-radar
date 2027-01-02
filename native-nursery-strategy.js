// 只适用于已独立核验的原包。用户一次确认的辅助/训练名单安排；不许愿，不改游戏存档字段。
(function(root){
'use strict';
const S=()=>root.PCG_NURSERY_STRATEGY_SESSION;
const ids=rows=>rows.map(x=>x.mon.uid),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const setEqual=(a,b)=>S().list(a,100000)&&S().list(b,100000)&&S().setEq(a,b);
const fail=reason=>({available:true,ok:false,called:false,reason});
const unknown=reason=>({available:true,ok:false,called:true,unknown:true,reason});
const roster=L=>({guests:ids(L.guests),supports:ids(L.supports)});
const validProof=x=>S().roster(x);
const nowAction=r=>Number.isSafeInteger(r.action)&&r.action>0&&Number.isSafeInteger(r.deadline)&&r.deadline>=Date.now()&&r.deadline-Date.now()<=500;
const pack=m=>[m.uid,m.id,m.level,m.xp,m.rank,!!m.shiny,!!m.lent];
function tuple(s){
 const p=s.pension;return [s.stats?.hatched,p.laid,p.bx,p.egg,p.eggGoal,p.tick,p.prep,s.wish,p.wait,p.eggs,p.mons.map(r=>[pack(r.mon),r.sup,r.at,r.hold,r.candy,r.got,r.goal,r.of]),s.mons.map(pack),s.items,s.money,s.team,s.road,s.wildN,s.adv?.chapter,s.adv?.node];
}
function makeSteps(plan,mon,group){
 let current={guests:[...plan.beforeGuests],supports:[...plan.beforeSupports]},steps=[];
 const emit=(role,kind,uid,out=null)=>{
  const k=role==='guest'?'guests':'supports',before=current,after={...before,[k]:kind==='add'?[...before[k],uid]:kind==='remove'?before[k].filter(u=>u!==uid):before[k].map(u=>u===out?uid:u)};
  const step={role,kind,uid,out,before,after};if(!S().validStep(step))throw Error('名单步骤待确认');
  steps.push(step);current=after;
 };
 // 先核对唯一辅助变更；不会临时腾出其他辅助或自动覆盖同族。
 const supportOut=S().diff(current.supports,plan.supports),supportIn=S().diff(plan.supports,current.supports);
 if(supportOut.length&&supportIn.length)emit('support','swap',supportIn[0],supportOut[0]);
 else if(supportOut.length)emit('support','remove',supportOut[0]);
 else if(supportIn.length)emit('support','add',supportIn[0]);
 const inGuests=S().diff(plan.guests,current.guests),outGuests=S().diff(current.guests,plan.guests);
 // 原生同族替换不能被隐式触发。优先用合法的目标同组槽，其余按已确认的移出名单逐项换位。
 for(const u of [...inGuests]){
  const key=group(mon(u).id),at=key===null?-1:outGuests.findIndex(v=>group(mon(v).id)===key);
  if(at>=0){emit('guest','swap',u,outGuests[at]);outGuests.splice(at,1);inGuests.splice(inGuests.indexOf(u),1);}
 }
 while(inGuests.length&&outGuests.length)emit('guest','swap',inGuests.shift(),outGuests.shift());
 while(outGuests.length)emit('guest','remove',outGuests.shift());
 while(inGuests.length)emit('guest','add',inGuests.shift());
 if(!S().setEq(current.guests,plan.guests)||!S().setEq(current.supports,plan.supports))throw Error('名单目标待核实');
 return steps;
}
function create(env){
 let grant=null,last=0;
 const reset=()=>{grant=null;};
 const ns=()=>env.namespace();
 function base(c,write=false){
  const n=ns(),g=n?.Game,s=c?.save;
  if(!g||!s||g.S!==s||!env.verified()||!env.sourceReady()||n.TabLock?.mine?.()!==true||n.TabLock?.lost!==false||g.saveFailed!==false||g.inSandbox?.()!==false)return null;
  const L=root.PCG_NURSERY_ETA?.supportLayout(s.pension,n.CONFIG?.PENSION);
  if(!L||!Array.isArray(s.mons)||!Array.isArray(s.team)||!S().list(s.mons.map(m=>m?.uid),100000)||!S().list([...ids(L.guests),...ids(L.supports),...s.mons.map(m=>m.uid)],100006)||!['getMon','toPension','fromPension','swapPension','supportKey','supportBlock','supportHeld','supportLeft','storageFull'].every(k=>typeof g[k]==='function'))return null;
  // swapPension 是当前原包已审查的独立入口，不能仅凭同名函数给未知实现写权限。
  if(!runtimeProof(n))return null;
  if(write&&(!env.autoIdle()||!env.idle(c)||root.document.hidden!==false||root.document.hasFocus?.()!==true))return null;
  return {n,g,s,L};
 }
 const monAt=(b,uid)=>[...b.L.guests,...b.L.supports].find(r=>r.mon.uid===uid)?.mon||b.s.mons.find(m=>m.uid===uid);
 function incoming(b,c,u){
  const m=b.s.mons.find(x=>x.uid===u);
  return m&&!m.lent&&!b.s.team.includes(u)&&!env.protected(u,c)&&b.g.getMon(u)===m?m:null;
 }
 const group=(b,m)=>{
  const v=b.n.FORMS?.single?.(m.id);if(v!==null&&!Number.isSafeInteger(v))throw Error('原生同族条件待核实');return v;
 };
 function membersMatch(b,plan){
  if(plan.wishProof&&((b.s.wish?.n??b.s.pension.prep?.wishes??0)!==plan.wishProof.wishes||(b.s.wish?.at??b.s.pension.prep?.wishAt??0)!==plan.wishProof.wishAt))return false;
  return (plan.members||[]).every(p=>{const m=monAt(b,p.uid);return m&&m.id===p.id&&(p.rank===undefined||(m.rank||0)===p.rank)&&(p.shiny===undefined||!!m.shiny===p.shiny);});
 }
 function checkStep(b,c,step,plan,checkTick=true){
  const {g,s,L}=b;
  if(!S().validStep(step)||!eq(roster(L),step.before)||!membersMatch(b,plan))return '当前辅助、训练名单或个体身份已变化，请重新预测';
  if(checkTick&&env.switchSafe(c)!==true)return '等待本轮训练、产蛋或自动辅助自然结算';
  const support=step.role==='support',rows=support?L.supports:L.guests,old=step.kind==='swap'?step.out:step.kind==='remove'?step.uid:null,removed=old?rows.find(r=>r.mon.uid===old):null,m=step.kind==='remove'?null:incoming(b,c,step.uid);
  if(old&&(!removed||removed.mon.lent||s.team.includes(old)||(!support&&(!plan.training.includes(old)||plan.parents.includes(old)))||(support&&!plan.replaceSupports.includes(old))))return '不能移出未授权成员或指定亲代';
  if(step.kind==='remove'&&g.storageFull()!==false)return '电脑空间不足，暂不能取回';
  if(step.kind!=='remove'&&(!m||(support?!g.supportKey(m.id):m.id===g.DITTO)))return '目标不在可入驻库存，先手动结束队伍、外借或远征';
  if(step.kind==='add'&&rows.length>=(support?L.supportSlots:L.slots))return '当前没有空位';
  if(support&&removed&&(g.supportHeld(removed.mon.uid)||g.supportLeft(removed.mon.uid)!==0))return '辅助仍在原生留置中';
  if(support&&m&&g.supportBlock(m,removed??null)!=null)return '原生辅助组合不相容或留置未结束';
  if(m){
   const k=group(b,m);if(k!==null&&[...L.guests,...L.supports].some(r=>r!==removed&&group(b,r.mon)===k))return '原生同族替换会移动其他成员，先手动确认组合';
  }
  // 不在定向繁育有可产蛋亲代时挪走百变怪；也不主动放入未授权的可产蛋亲代。
  const layers=g.pensionLayers?.(),ditto=L.supports.some(r=>g.supportKey(r.mon.id)==='eggs');
  if(!Array.isArray(layers)||layers.some(r=>!L.guests.includes(r)))return '原生亲代身份待核实';
  if(L.incubator>s.pension.eggs.length){
   if(support&&removed&&g.supportKey(removed.mon.id)==='eggs'&&layers.length&&plan.parents.some(u=>layers.some(r=>r.mon.uid===u))&&(!m||g.supportKey(m.id)!=='eggs'))return '定向繁育仍需百变怪，不中断生效组合';
   if(!support&&m&&ditto&&!plan.parents.includes(m.uid)){
    const can=g.canLay?.(m);if(typeof can!=='boolean')return '目标原生亲代资格待核实';
    if(can&&plan.allowBreedingRisk!==true)return '当前有空蛋位，目标可能产出名单外的蛋，请先核对亲代';
   }
   if(support&&m&&g.supportKey(m.id)==='eggs'){
    for(const r of L.guests.filter(r=>!plan.parents.includes(r.mon.uid))){const can=g.canLay?.(r.mon);if(typeof can!=='boolean')return '现有成员原生亲代资格待核实';if(can&&plan.allowBreedingRisk!==true)return '现有训练位可能产出名单外的蛋，请先核对亲代';}
   }
  }
  return '';
 }
 function disk(b){return root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(b.n,b.s,env.scope,tuple)===true;}
 function status(c){
  try{const b=base(c);return b?{available:true,ok:true,scope:env.scope(b.s),...roster(b.L),ready:env.autoIdle()&&env.idle(c)}:fail('原生辅助操作接口待核实');}catch{return fail('原生辅助状态待核实');}
 }
 function arm(r,c){
  grant=null;if(!nowAction(r)||r.action<=last)return fail('授权过期，请重新确认方案');last=r.action;
  try{
   const plan=r.plan,b=base(c,true);if(!b||!S().validPlan(plan)||plan.scope!==env.scope(b.s)||!eq(roster(b.L),{guests:plan.beforeGuests,supports:plan.beforeSupports})||!membersMatch(b,plan))return fail('名单、账号或实际原生状态已变化，请重新确认');
   if(plan.guests.length>b.L.slots||plan.supports.length>b.L.supportSlots||!disk(b))return fail('培养容量或本地存档待核实');
   const additions=[...S().diff(plan.guests,plan.beforeGuests),...S().diff(plan.supports,plan.beforeSupports)];
   if(additions.some(u=>!incoming(b,c,u)))return fail('待入驻成员在原生库存中不可操作');
   const targetGroups=[...plan.guests,...plan.supports].map(u=>group(b,monAt(b,u))).filter(x=>x!==null);
   if(new Set(targetGroups).size!==targetGroups.length)return fail('目标组合存在原生同族替换冲突');
   const steps=makeSteps(plan,u=>monAt(b,u),id=>b.n.FORMS.single(id));
   // 在第一步前验证所有静态条件，避免先换上辅助才发现后续名单显然非法。
   const afterDitto=plan.supports.some(u=>b.g.supportKey(monAt(b,u).id)==='eggs'),withRoom=b.s.pension.eggs.length<b.L.incubator;
   for(const step of steps){
    const m=step.kind==='remove'?null:monAt(b,step.uid),out=step.kind==='swap'?step.out:step.kind==='remove'?step.uid:null;
    if(m&&(step.role==='support'?!b.g.supportKey(m.id):m.id===b.g.DITTO))return fail('成员身份或辅助效果不符合已确认方案');
    if(step.kind==='remove'&&b.g.storageFull()!==false)return fail('电脑空间不足，暂不能取回');
    if(withRoom&&afterDitto&&step.role==='guest'&&m&&!plan.parents.includes(m.uid)){
     const can=b.g.canLay?.(m);if(typeof can!=='boolean')return fail('后续训练成员原生亲代资格待核实');
     if(can&&plan.allowBreedingRisk!==true)return fail('当前有空蛋位，后续训练成员可能产出名单外的蛋，请先核对亲代');
    }
    if(m){const k=group(b,m);if(k!==null&&[...step.before.guests,...step.before.supports].some(u=>u!==out&&group(b,monAt(b,u))===k))return fail('原生同族替换会移动其他成员，先手动确认组合');}
   }
   if(steps.length){const reason=checkStep(b,c,steps[0],plan);if(reason)return fail(reason);}
   grant={id:r.action,save:b.s,plan:JSON.parse(JSON.stringify(plan)),steps,index:0,expires:Date.now()+120000,revision:env.revision()};
   return {available:true,ok:true,grant:grant.id,steps:JSON.parse(JSON.stringify(steps))};
  }catch{return fail('原生安排规则待核实');}
 }
 function receipt(r,c){
  try{
   const b=base(c),p=r.record;if(!b||!S().validRecord(p,env.scope(b.s))||!disk(b))return {available:true,ok:false,kind:'unknown'};
   const current=roster(b.L),old=p.step.before,next=p.step.after;
   const matches=layout=>eq(current,layout)&&[p.step.uid,p.step.out].filter(Boolean).every(u=>
    [...layout.guests,...layout.supports].includes(u)||b.s.mons.some(m=>m.uid===u));
   // 只核对当前原生和独立落盘，以及其余相关成员确在电脑，不推断过去是否真正派发，不自动重发。
   return {available:true,ok:true,kind:matches(next)?'after':matches(old)?'before':'changed',scope:env.scope(b.s),current};
  }catch{return {available:true,ok:false,kind:'unknown'};}
 }
 function act(r,c){
  const deny=reason=>{reset();return fail(reason);};
  if(!nowAction(r)||r.action<=last)return deny('安排凭证已失效，不重发');last=r.action;
  const G=grant;if(!G||G.id!==r.grant||G.revision!==env.revision()||Date.now()>G.expires||r.index!==G.index||!eq(r.step,G.steps[G.index]))return deny('安排步骤凭证已失效，不重发');
  let called=false;try{
   const b=base(c,true),step=G.steps[G.index];if(!b||b.s!==G.save||env.scope(b.s)!==G.plan.scope)return deny('账号、托管或原生状态已变化');
   const reason=checkStep(b,c,step,G.plan);if(reason)return deny(reason);
   if(!disk(b))return deny('本地存档尚未同步，停止安排');
   const {g,n,s,L}=b,oldPC=s.mons.map(m=>m.uid),oldEggs=JSON.stringify(s.pension.eggs),oldHatched=s.stats?.hatched,oldLaid=s.pension.laid,oldBx=s.pension.bx,oldWish=s.pension.prep?.wishes??0,
    oldStock={...s.items},oldMoney=s.money,oldRoad=JSON.stringify([s.wildN,s.adv?.chapter,s.adv?.node,s.adv?.battle,s.adv?.tower,s.team,s.road]),route=env.route(c),page=n.App?.current;
   const expectedPC=step.kind==='remove'?[...oldPC,step.uid]:step.kind==='add'?oldPC.filter(u=>u!==step.uid):[...oldPC.filter(u=>u!==step.uid),step.out];
   // 在实际调用前消费步号；原生报错或回执不完整，不为本次授权生成重试权限。
   G.index++;called=true;
   let result;try{result=step.kind==='swap'?g.swapPension(step.uid,step.out):step.kind==='add'?g.toPension(step.uid,Infinity,step.role==='support'):g.fromPension(step.uid);}catch{reset();return unknown('原生安排返回异常，必须核对，不重复调用');}
   const after=base(env.context());
   const ok=!!result&&!result.error&&result.mon?.uid===step.uid&&(step.kind==='swap'?result.out?.uid===step.out:!result.out)&&after&&env.scope(after.s)===G.plan.scope&&eq(roster(after.L),step.after)&&setEqual(after.s.mons.map(m=>m.uid),expectedPC)&&
    JSON.stringify(after.s.pension.eggs)===oldEggs&&after.s.stats?.hatched===oldHatched&&after.s.pension.laid===oldLaid&&after.s.pension.bx===oldBx&&(after.s.pension.prep?.wishes??0)===oldWish&&Object.keys(oldStock).every(k=>(after.s.items?.[k]??0)>=oldStock[k])&&after.s.money>=oldMoney&&
    JSON.stringify([after.s.wildN,after.s.adv?.chapter,after.s.adv?.node,after.s.adv?.battle,after.s.adv?.tower,after.s.team,after.s.road])===oldRoad&&env.routeIntact(route)&&page===n.App?.current&&disk(after);
   if(!ok){reset();return unknown('原生安排结果待核实，不重复执行');}
   if(G.index===G.steps.length){reset();env.refresh();}
   return {available:true,ok:true,called:true,step,complete:G.index===G.steps.length};
  }catch{reset();return called?unknown('安排回执核对异常，不重复执行'):fail('执行前原生条件待核实，未操作');}
 }
 return {reset,handle(r,c){if(r.command==='nurseryStrategyDisarm'){if(grant?.id===r.grant)reset();return {available:true,ok:true};}return r.command==='nurseryStrategyStatus'?status(c):r.command==='nurseryStrategyReceipt'?receipt(r,c):r.command==='nurseryStrategyArm'?arm(r,c):act(r,c);}};
}
// 来自实测 app.95b6422fe0.js 的原生函数体，独立核对待调用函数不是被替换的同名入口。
const SWAP="function bn(n,m){const L=ni(n),V=Fr(),te=V.mons.findIndex(Ga=>Ga.mon.uid===m);if(!L||te<0)return{error:e(\"Pokémon introuvable.\")};if(E.team.includes(n))return{error:e(\"Retire-le d'abord de l'équipe.\")};if(li(n))return{error:zi};const Ke=!!V.mons[te].sup,wt=Ke&&Qe(L,V.mons[te]);if(wt)return{error:wt};const ua=sn(L.id)?V.mons.findIndex(Ga=>sn(Ga.mon.id)===sn(L.id)):-1;if(ua>=0&&ua!==te)return xa(n);ki();const na=V.mons[te].mon;return A(V.mons[te]),E.mons=E.mons.filter(Ga=>Ga.uid!==n),Ro(na),V.mons[te]={mon:L,candy:0,...Ke?{sup:1,at:He()}:{}},tc(),qe(),{mon:L,out:na}}";
const LEFT="n=>{const m=$r().find(V=>V.mon.uid===n);if(m&&br(m.mon.id)===\"wish\"&&Vt()===0)return 0;const L=m?.hold||ir.SUPPORT_HOLD_MS;return m?.at?Math.max(0,Math.min(L,m.at+L-He())):0}";
const READ_PROOFS=Object.freeze({supportKey:'n=>{if(x[n]?.mega)return null;n=ml(n);const m=Hl.get(n);return m&&kl(m)&&_l(ir.SUPPORTS[m].of?.[n])?m:null}',canLay:'n=>!ji(n)&&!Ml(n)&&!t.Mega?.nurseWaits?.(n)&&(ma(_s(n.id))<3||ir.LAYS?.[n.id]!=null)',pensionLayers:'()=>Mr().filter(n=>ui(n.mon))',getMon:'n=>{const m=typeof n=="string"&&n[1]===":"?n[0]:"";return m==="t"?t.Tower?.runMon(n):m==="c"?t.CandyRun?.runMon(n):m==="f"?tt&&Ol(n)||t.FriendLend?.mon(n):Ol(n)||t.Raids?.allyMon(n)}',godOut:'n=>!n||!ha(n.id)?null:(E?.under?.slots||[]).find(m=>(m.mons||[]).some(L=>ha(L?.id)&&!L.shiny==!n.shiny))||null',storageFull:'()=>!1'});
const DAILY_PROOFS=Object.freeze({
  "supportKey": "s=>{if(S[s]?.mega)return null;s=Ii(s);const y=Xi.get(s);return y&&Sl(y)&&Ir(sr.SUPPORTS[y].of?.[s])?y:null}",
  "canLay": "s=>!Ai(s)&&!zl(s)&&!a.Mega?.nurseWaits?.(s)&&(ma(ra(s.id))<3||sr.LAYS?.[s.id]!=null)",
  "pensionLayers": "()=>Kr().filter(s=>dc(s.mon))",
  "getMon": "s=>{const y=typeof s==\"string\"&&s[1]===\":\"?s[0]:\"\";return y===\"t\"?a.Tower?.runMon(s):y===\"c\"?a.CandyRun?.runMon(s):y===\"f\"?Je&&ul(s)||a.FriendLend?.mon(s):ul(s)||a.Raids?.allyMon(s)}",
  "godOut": "s=>!s||!ha(s.id)?null:(O?.under?.slots||[]).find(y=>(y.mons||[]).some(I=>ha(I?.id)&&!I.shiny==!s.shiny))||null",
  "storageFull": "()=>!1",
  "swapPension": "function lr(s,y){const I=hr(),H=I.mons.find(rn=>rn.mon.uid===y),ce=Fr(s)||H?.sup&&Sn(s);let He=I.mons.indexOf(H);if(H?.lay)return ho(s);if(!ce||He<0)return{error:e(\"Pokémon introuvable.\")};if(O.team.includes(s))return{error:e(\"Retire-le d'abord de l'équipe.\")};if(ir(s))return{error:Oi};const Ke=!!I.mons[He].sup,Qt=Ke&&Pa(ce,I.mons[He]);if(Qt)return{error:Qt};const ea=Oa(ce.id)?I.mons.findIndex(rn=>Oa(rn.mon.id)===Oa(ce.id)):-1;if(ea>=0&&ea!==He)return Lo(s);jl();const ka=I.mons[He].mon;return O.mons=O.mons.filter(rn=>rn.uid!==s),Ke&&(xs(s),He=I.mons.findIndex(rn=>rn.mon===ka)),jr(ka),I.mons[He]={mon:ce,candy:0,...Ke?{sup:1,at:qe()}:{}},Vi(),Ve(),{mon:ce,out:ka}}",
  "supportLeft": "s=>{const y=Pr().find(H=>H.mon.uid===s),I=(sr.SUPPORTS[y&&vr(y.mon.id)]?.hold||0)*36e5;return y?.at?Math.max(0,Math.min(I,y.at+I-qe())):0}",
  "supportOf": "s=>s&&(s.id!==ci||s.shiny)?vr(s.id):null",
  "penSupports": "()=>hr().mons.filter(s=>s.sup&&!s.lay)",
  "wishMon": "()=>Ui().filter(s=>s.id===Tn.mon).sort((s,y)=>Fn(y)-Fn(s)||!!y.shiny-!!s.shiny)[0]||null",
  "wishRank": "s=>s.rank==null?0:Fn(s)"
});
// 换位入口在 0.6.42 改为仅接收可入驻个体。核对实际运行的整个方法组，不以游戏版本放行。
const methodDigests=new Set(['bbf471760be6dae49c47b6d6dfc982afd5703b45181d97bfd9b1995e61736ac5','4ce5ce6c086c24fc03cb5dd994ce45263a9aefd07cd4db5d964ef8cd4faab549','c2855803f3e279f934abe5ea6b4bbd36cda214694ebc73890e585d38b0afcf85']);
const verifiedGroups=new WeakMap();
function currentGroup(n){
 const g=n?.Game;if(!g)return null;
 const refs=[...Object.keys(DAILY_PROOFS).map(k=>g[k]),n.FORMS?.single];
 return refs.every(f=>typeof f==='function')?refs:null;
}
function prepareRuntime(n){
 const refs=currentGroup(n);if(!refs||!root.crypto?.subtle)return null;
 const old=verifiedGroups.get(n.Game);
 if(old&&refs.every((f,i)=>old.refs[i]===f))return old;
 const group={refs,ok:false};verifiedGroups.set(n.Game,group);
 try{
  const bytes=new TextEncoder().encode(JSON.stringify(refs.map(f=>Function.prototype.toString.call(f))));
  void root.crypto.subtle.digest('SHA-256',bytes).then(raw=>{
   group.ok=methodDigests.has(Array.from(new Uint8Array(raw),x=>x.toString(16).padStart(2,'0')).join(''));
   return group.ok;
  },()=>false);
 }catch{/* 无可核实的方法组时不写入 */}
 return group;
}
function runtimeProof(n){
 try{const g=n?.Game;
  if(g?.wishMon)return prepareRuntime(n)?.ok===true||Object.entries(DAILY_PROOFS).every(([k,body])=>typeof g[k]==='function'&&Function.prototype.toString.call(g[k])===body)&&Function.prototype.toString.call(n.FORMS.single)==="q=>Z.has(qt(q))?qt(q):null";
  return !!g&&Function.prototype.toString.call(g.swapPension)===SWAP&&Function.prototype.toString.call(g.supportLeft)===LEFT&&
  Object.entries(READ_PROOFS).every(([k,source])=>typeof g[k]==='function'&&Function.prototype.toString.call(g[k])===source)&&
  typeof n.FORMS?.single==='function'&&Function.prototype.toString.call(n.FORMS.single)==='D=>_.has(Ht(D))?Ht(D):null';}catch{return false;}
}
root.PCG_NATIVE_NURSERY_STRATEGY=Object.freeze({create,runtimeProof,primeRuntime:n=>{prepareRuntime(n);},receiptTuple:tuple});
})(typeof window!=='undefined'?window:globalThis);
