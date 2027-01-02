// MAIN: 游戏原生 Max 交互能力，与游戏直接写合同独立；只打开/点击原生明确控件，绝不直接调用 useItem。
(function(root){
 'use strict';
 const P=root.PCG_CANDY_PLANNER,eq=P.eq,nat=P.nat,keys=P.ITEMS,key=P.RARE,src=f=>typeof f==='function'?Function.prototype.toString.call(f):'',esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const fail=reason=>({available:true,called:false,ok:false,reason}),unknown=reason=>({available:true,called:true,ok:false,reason});
 const pending=()=>({available:true,pending:true});
 // 仅识别实际原生 UI 函数的最小入口语义，不以游戏版本或云实现放行。
 function inspect(ns){
  try{
   const ui=ns.UI,game=ns.Game,forms=ns.FORMS,detail=ui.monDetail,text=src(detail),modal=src(ui.modal);
   if(!Object.isFrozen(ns.CONFIG)||!Object.isFrozen(game.DEX)||!forms||!P.EXP.every(k=>ns.CONFIG.EXP_CANDIES?.[k])||Object.keys(ns.CONFIG.EXP_CANDIES).length!==P.EXP.length)return null;
   const bind=text.match(/^function [\w$]+\(([\w$]+),[\w$]+,[\w$]+=!1\)\{const ([\w$]+)=([\w$]+)\.getMon\(\1\);if\(!\2\|\|\2\.lent\)return;/);if(!bind)return null;
   const [,uid,mon,g]=bind,plan=text.match(/const ([\w$]+)=([\w$]+)\(([\w$]+),([\w$]+)&&([\w$]+)\);let [\w$]+=null;/);
   if(!plan||!new RegExp('const ([\\w$]+)='+esc(plan[2])+'\\('+esc(plan[3])+','+esc(plan[4])+'&&'+esc(plan[5])+'\\),[\\w$]+=\\1\\.to>'+esc(mon)+'\\.level').test(text)||
      !text.includes('class="dc-candy dc-candy-max"')||!text.includes('className:"dexcard-modal cmax-modal"')||!text.includes('label:e("Donner les bonbons"),cls:"gold",value:!0')||
      !text.includes(g+'.holdSave(!0);try{for(const[')||!text.includes('finally{'+g+'.holdSave(!1)}'+g+'.save()')||!text.includes(g+'.useItem('+uid+',')||!text.includes(g+'.S.candyBig=')||!text.includes(g+'.S.candyRare=')||!text.includes('"rare-candy"].map(')||!text.includes('.cmax-list')||!text.includes('.dc-candies')||!text.includes(g+'.S.mons.includes('+mon+')?`<button class="dc-fav"'))return null;
   const isForm=src(forms.isForm).match(/^([\w$]+)=>!!([\w$]+)\[\1\]$/),base=src(forms.baseOf).match(/^([\w$]+)=>([\w$]+)\[\1\]\?\.base\?\?\1$/);
   if(!isForm||!base||isForm[2]!==base[2]||!modal.includes('class="modal ${')||!modal.includes('class="modal-actions"'))return null;
   // 原生 itemSrc/itemName 及 modal button handler 须来自这组实际 UI 函数，而不是碰巧同名的 DOM。
   const item=src(ui.itemSrc),title=src(ui.itemName),monName=src(ui.monName);
   if(!/^([\w$]+)=>[\w$]+\([\w$]+\.DEX\[\1\.id\]\.name\)\+\(\1\.shiny\?" "\+[\w$]+\(\):""\)$/.test(monName)||!/^([\w$]+)=>[\w$]+\.PENSION\.BERRIES\[\1\]\?\.src\|\|\(\1==="link-cable"\?[\w$]+:\1==="coin"\?"assets\/ui\/coin-case\.png":`assets\/items\/\$\{\1\}\.png`\)$/.test(item)||!/^([\w$]+)=>[\w$]+\.ITEM_NAMES\[\1\]\|\|\1$/.test(title))return null;
   return {detail,text,modal,modalRef:ui.modal,itemName:ui.itemName,itemSrc:ui.itemSrc,monName:ui.monName,ui,forms,baseOf:forms.baseOf,isForm:forms.isForm};
  }catch{return null;}
 }
 const display=n=>n>=1e9?`${+(n/1e9).toFixed(1)}Md`:n>=1e6?`${+(n/1e6).toFixed(1)}M`:n>=1e3?`${+(n/1e3).toFixed(1)}k`:String(n);
 const stocks=s=>P.counts(Object.fromEntries(keys.map(k=>[k,s?.items?.[k]??0])));
 function monShape(m){return m&&typeof m.uid==='string'&&m.uid.length>0&&m.uid.length<=128&&m.uid[1]!==':'&&typeof m.shiny==='boolean'&&nat(m.id)&&m.id>0&&nat(m.level)&&m.level>=1&&m.level<=100&&nat(m.xp)?{uid:m.uid,id:m.id,shiny:m.shiny,level:m.level,xp:m.xp}:null;}
 function away(s,uid){
  const rows=[s.pension?.mons,s.under?.slots,s.worldOuts,s.mktOut];if(rows.some(x=>x!=null&&!Array.isArray(x)))return true;
  const uidOf=x=>x?.mon?.uid??x?.uid??x?.mon??x,check=x=>uidOf(x)===uid;
  return (s.pension?.mons||[]).some(check)||(s.under?.slots||[]).some(x=>x?.mons!=null&&(!Array.isArray(x.mons)||x.mons.some(check)))||[s.tradeIn,s.tradeOut,...s.worldOuts||[],...s.mktOut||[]].some(x=>x?.mon&&check(x));
 }
 function create({getNamespace,context,scopeOf,sourceReady,ownedRead,allow,openDetail,hasModal,now=Date.now}){
  let job=null,last=0,cached=null;
  const doc=root.document;for(const event of ['pointerdown','keydown'])doc.addEventListener(event,e=>{if(job&&e.isTrusted===true&&!e.target?.closest?.('#pc-hud')){if(job.phase==='sent')job.interacted=true;else job=null;}},true);
  const visible=el=>!!el&&el.isConnected!==false&&!el.hidden&&!!el.getClientRects?.().length&&root.getComputedStyle?.(el)?.display!=='none';
  function proof(){
   const ns=getNamespace(),f=ns?.UI?.monDetail;if(!ns||!allow()||!ownedRead())return null;
   if(cached){if(f!==cached.detail||ns.UI!==cached.ui||ns.UI.modal!==cached.modalRef||ns.UI.itemName!==cached.itemName||ns.UI.itemSrc!==cached.itemSrc||ns.UI.monName!==cached.monName||ns.FORMS!==cached.forms||ns.FORMS.baseOf!==cached.baseOf||ns.FORMS.isForm!==cached.isForm||!Object.isFrozen(ns.CONFIG)||!Object.isFrozen(ns.Game.DEX))return null;return cached;}
   cached=inspect(ns);return cached;
  }
  function identity(m,ns,p){const x=monShape(m);if(!x)return null;const displayId=p.baseOf(x.id);return nat(displayId)&&displayId>0&&ns.Game.DEX?.[displayId]&&ns.Game.DEX?.[x.id]?displayId:null;}
  function candidate(m,ns,p){try{return !!monShape(m)&&!m.lent&&m.level<100&&identity(m,ns,p)!=null;}catch{return false;}}
  // 用真实 baseOf 判定所有可见图鉴号/异色的重复。读取库存时只标记这一类原生候选，不推算上限/配方。
  function candidates(s){const p=proof(),ns=getNamespace();if(!p||sourceReady()!==true||ns?.Game?.S!==s||ns.TabLock?.lost!==false||ns.TabLock?.mine?.()!==true||!Array.isArray(s?.mons))return null;const groups=new Map();for(const m of s.mons){const id=identity(m,ns,p);if(id!=null){const k=id+':'+m.shiny;groups.set(k,(groups.get(k)||0)+1);}}return m=>candidate(m,ns,p)&&groups.get(identity(m,ns,p)+':'+m.shiny)===1;}
  function base(c,uid){
   const ns=getNamespace(),p=proof(),g=ns?.Game,s=c?.save;
   if(!p||!s||g.S!==s||sourceReady()!==true||doc.hidden||doc.hasFocus?.()!==true||ns.TabLock?.lost!==false||ns.TabLock?.mine?.()!==true||g.inSandbox?.()!==false||g.saveFailed!==false||c.adv?.pending||c.adv?.reward)return null;
   const own=s.mons?.filter(m=>m.uid===uid),m=own?.[0],b=candidates(s);if(own?.length!==1||!b?.(m)||away(s,uid)||g.getMon(uid)!==m)return null;
   const mon=monShape(m),stock=stocks(s),displayId=identity(m,ns,p);return stock&&{ns,p,g,s,m,mon,stock,displayId,scope:scopeOf(s)};
  }
  const shape=(s,uid)=>{const m=s.mons?.filter(x=>x.uid===uid);const mon=m?.length===1&&monShape(m[0]),stock=stocks(s);return mon&&stock?{mon,stock}:null;};
  const receipt=b=>root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(b.ns,b.s,scopeOf,s=>shape(s,b.m.uid))===true;
  function intact(j){const b=base(context(),j.uid);return b&&b.s===j.s&&b.g===j.g&&b.m===j.m&&b.scope===j.scope&&b.p.detail===j.p.detail&&b.p.ui===j.p.ui&&b.p.baseOf===j.p.baseOf&&eq({mon:b.mon,stock:b.stock},j.before)?b:null;}
  const modalRoot=()=>doc.querySelector('#modal-root.open');
  function oneModal(selector){const r=modalRoot(),rows=r?.querySelectorAll('.modal');if(!r||!visible(r)||rows?.length!==1||!rows[0].matches(selector)||!visible(rows[0])||hasModal(x=>x===r))return null;return rows[0];}
  function titleOK(el,b,isMax=false){
   if(!el)return false;const template=doc.createElement('template');template.innerHTML=b.p.monName({id:isMax?b.mon.id:b.displayId,shiny:b.mon.shiny});const expected=template.content;
   return el.textContent.trim()===expected.textContent.trim()&&!!el.querySelector('.shiny-mk')===b.mon.shiny&&!!expected.querySelector('.shiny-mk')===b.mon.shiny;
  }
  function policyUI(box,j){
   const size=[...box.querySelectorAll('.cmax-seg > button[data-big]')],want=size.filter(b=>b.dataset.big===(j.policy.bigFirst?'1':'0')),toggles=box.querySelectorAll('.cmax-rare'),rare=toggles[0];
   if(size.length!==2||want.length!==1||!size.some(b=>b.dataset.big==='0')||!size.some(b=>b.dataset.big==='1')||size.some(b=>!j.p.text.includes(src(b.onclick))||!src(b.onclick))||toggles.length>1||!!rare!==(j.before.stock[key]>0)||j.policy.rare&&j.before.stock[key]>0&&!rare||rare&&(!src(rare.onclick)||!j.p.text.includes(src(rare.onclick))))return false;
   if(!want[0].classList.contains('on')){if(!visible(want[0])||want[0].disabled)return false;want[0].click();}
   if(rare&&(rare.getAttribute('aria-checked')==='true')!==j.policy.rare){if(!visible(rare))return false;rare.click();}
   return true;
  }
  function parseQuote(box,b,j){
   const head=box.querySelector('.dc-id .genus'),from=box.querySelector('.cmax-facts .dc-fact b')?.firstChild?.textContent?.trim(),target=Number(box.querySelector('.cmax-to')?.textContent?.trim());
   if(!titleOK(head,b,true)||from!==String(b.mon.level)||!nat(target)||target<=b.mon.level||target>100)return null;
   const size=[...box.querySelectorAll('.cmax-seg > button[data-big]')],active=size.filter(x=>x.classList.contains('on')),rare=box.querySelectorAll('.cmax-rare'),hasRare=b.stock[key]>0,allowRare=rare[0]?.getAttribute('aria-checked')==='true';
   if(size.length!==2||active.length!==1||active[0].dataset.big!==(j.policy.bigFirst?'1':'0')||rare.length!==Number(hasRare)||hasRare&&(allowRare!==j.policy.rare||rare[0].getAttribute('aria-checked')!==String(j.policy.rare))||!!b.s.candyBig!==j.policy.bigFirst||hasRare&&!!b.s.candyRare!==j.policy.rare)return null;
   const wanted=keys.filter(k=>k!==key||hasRare),rows=[...box.querySelectorAll('.cmax-list > .dc-candy')],used=Object.fromEntries(keys.map(k=>[k,0])),seen=new Set();if(rows.length!==wanted.length)return null;
   for(const r of rows){const path=r.querySelector(':scope > img')?.getAttribute('src'),k=wanted.find(x=>path===b.p.itemSrc(x)&&path==='assets/items/'+x+'.png'),v=r.querySelector(':scope > span')?.textContent?.trim();
    if(!k||seen.has(k)||r.title!==b.p.itemName(k)||r.querySelector(':scope > i')?.textContent?.trim()!==display(b.stock[k])||!(v==='—'||/^−[1-9][0-9]{0,2}$/.test(v)))return null;
    const n=v==='—'?0:Number(v.slice(1));if(n>Math.max(0,b.stock[k]-(j.reserve[k]||0))||r.classList.contains('on')!==(n>0))return null;seen.add(k);used[k]=n;
   }
   const all=box.querySelectorAll('.modal-actions > button'),button=box.querySelector('.modal-actions > button.btn.gold');
   if(all.length!==2||!button||button.disabled||!visible(button)||button.textContent.trim()!==b.ns.I18n.t('Donner les bonbons')||!src(button.onclick)||!j.p.modal.includes(src(button.onclick))||!P.totalUse(used))return null;
   return {button,quote:{scope:j.scope,uid:j.uid,before:j.before,policy:j.policy,target,use:used,reserve:j.reserve}};
  }
  const strict=()=>root.PCG_PAGE_POLICY?.strict()===true;
  const waitDetail=()=>fail('保持当前页面：此构建仅支持详情弹窗配方，请手动喂糖');
  function begin(req,c){
   if(strict())return waitDetail();
   if(root.PCG_NATIVE_EXECUTION_COMPAT?.playerEditing?.())return fail('玩家正在输入，请结束后再打开原生详情配方');
   if(!nat(req.action)||req.action<=last||!nat(req.deadline)||req.deadline<now()||req.deadline-now()>500)return fail('原生授权已失效');last=req.action;
   if(job)return fail('上一原生培养尚未核实');const x=req.input,b=x&&base(c,x.uid);if(!b||b.scope!==x.scope||!x.policy||typeof x.policy.bigFirst!=='boolean'||typeof x.policy.rare!=='boolean'||!P.counts(x.reserve)||hasModal()||!receipt(b))return fail('精灵身份、保存或原生前台未核实');
   const j={...b,uid:x.uid,id:req.action,before:{mon:b.mon,stock:b.stock},policy:{bigFirst:x.policy.bigFirst,rare:x.policy.rare},reserve:P.counts(x.reserve),expires:now()+45000,phase:'detail'};job=j;
   const r=openDetail({scope:x.scope,uid:x.uid,species:b.mon.id,shiny:b.mon.shiny,action:req.action,deadline:req.deadline},c);if(!r?.ok){job=null;return fail(r?.reason||'原生详情未核实');}return {available:true,ok:true,token:j.id};
  }
  function step(req){
   if(strict()){if(job?.phase!=='sent')job=null;return waitDetail();}
   const j=job;if(!j||req.token!==j.id||j.phase==='sent')return fail('原生报价已失效');const b=intact(j);if(!b||now()>j.expires){job=null;return fail('原生精灵或账号已变化');}
   if(j.phase==='detail'){
    const modal=oneModal('.mon-modal'),card=modal?.querySelector('.mon-card');if(!modal){if(modalRoot())return fail('出现其他原生弹窗');return pending();}
    const button=card?.querySelectorAll('.dc-candies > button.dc-candy-max'),max=button?.[0];
    if(!card||modal.querySelectorAll('.mon-card').length!==1||card.querySelectorAll('.dc-head > button.dc-fav').length!==1||!titleOK(card.querySelector('.dc-head h2'),b)||Number(card.querySelector('.dc-sum b')?.textContent.trim())!==b.displayId||card.querySelector('.dc-facts .lvl')?.textContent.trim()!==b.ns.I18n.t('Nv. {n}',{n:b.mon.level})||button.length!==1||max.disabled||!visible(max)||!src(max.onclick)||!j.p.text.includes(src(max.onclick))){job=null;return fail('原生个体详情或最大按钮不可核实，请手动处理');}
    j.phase='max';max.click();return pending();
   }
   const box=oneModal('.cmax-modal');if(!box){if(modalRoot())return fail('出现其他原生弹窗');return pending();}
   if(j.box&&j.box!==box){job=null;return fail('原生报价窗口已变化');}if(!j.box){j.box=box;if(!policyUI(box,j)){job=null;return fail('原生偏好无法同步');}}
   const q=parseQuote(box,b,j);if(!q){job=null;return fail('原生配方数量、保留库存或目标无法精确核实，请手动查看');}
   if(j.offer&&!eq(j.offer.quote,q.quote)){job=null;return fail('原生配方已变化，请重新确认');}j.offer=q;j.phase='quote';return {available:true,ok:true,token:j.id,quote:q.quote};
  }
  function commit(req){
   if(strict()){if(job?.phase!=='sent')job=null;return waitDetail();}
   const j=job;if(!j||j.id!==req.token||j.phase!=='quote'||now()>j.expires)return fail('原生报价已失效');
   const b=intact(j),box=oneModal('.cmax-modal'),q=b&&box===j.box&&parseQuote(box,b,j);
   if(!q||q.button!==j.offer.button||!eq(req.quote,q.quote)||!eq(j.offer.quote,q.quote)||!receipt(b)){job=null;return fail('原生方案、保存或按钮已变化，未调用');}
   j.phase='sent';j.expires=now()+15000;try{q.button.click();}catch{job=null;return unknown('原生确认调用结果待核实');}return {available:true,called:true,pending:true};
  }
  // MAX 正常返回时仅关闭本轮实际同一唯一自有卡。原生进化/其他弹窗一律保留给玩家。
  function finishOwnCard(j,c,after){
   try{
    if(strict()||j.interacted||doc.hidden||doc.hasFocus?.()!==true||sourceReady()!==true||j.ns.App.current!=='team'||!proof())return {};
    const m=oneModal('.mon-modal'),card=m?.querySelector('.mon-card'),close=card?.querySelectorAll('.dc-head .dc-x'),current={...j,mon:after.mon};
    // 去掉已满级限制，只验证仍是同一实际拥有个体、可见同基形态的唯一卡片。
    if(!card||m.querySelectorAll('.mon-card').length!==1||card.querySelectorAll('.dc-head > button.dc-fav').length!==1||!titleOK(card.querySelector('.dc-head h2'),current)||Number(card.querySelector('.dc-sum b')?.textContent.trim())!==j.displayId||card.querySelector('.dc-facts .lvl')?.textContent.trim()!==j.ns.I18n.t('Nv. {n}',{n:after.mon.level})||
       c.save.mons.filter(x=>j.p.baseOf(x.id)===j.displayId&&x.shiny===after.mon.shiny).length!==1||close?.length!==1||!visible(close[0])||!src(close[0].onclick)||!j.p.text.includes(src(close[0].onclick)))return {};
    // 只复刻本次详情自然关闭，不强行切回冒险页（可能重新启动原生战斗循环）。
    close[0].click();return {nativeCardClosed:!modalRoot()};
   }catch{return {};}
  }
  function poll(req){
   const j=job;if(!j||j.id!==req.token||j.phase!=='sent')return unknown('原生培养结果待核实');
   const c=context(),ns=getNamespace(),s=c?.save,g=ns?.Game,after=s&&shape(s,j.uid),old=j.before;
   if(!after||s!==j.s||g!==j.g||scopeOf(s)!==j.scope||ns.TabLock?.lost!==false||ns.TabLock?.mine?.()!==true||g.inSandbox?.()!==false||g.saveFailed===true||g.getMon(j.uid)!==j.m){job=null;return unknown('原生账号、个体或保存结果待核实');}
   const exact=after.mon.level===j.offer.quote.target&&after.mon.id===old.mon.id&&after.mon.shiny===old.mon.shiny&&keys.every(k=>old.stock[k]-after.stock[k]===j.offer.quote.use[k]);
   if(exact&&root.PCG_NATIVE_EXECUTION_COMPAT?.localReceipt(ns,s,scopeOf,save=>{const v=shape(save,j.uid),m=save.mons?.find(x=>x.uid===j.uid);return v&&m?{...v,hp:m.hp??null,rank:m.rank??null,bigFirst:!!save.candyBig,rare:!!save.candyRare}:null;})===true&&!!s.candyBig===j.policy.bigFirst&&(old.stock[key]===0||!!s.candyRare===j.policy.rare)){
    // 本地回执与原生实际库存已证实，不关闭原生详情或后续进化弹窗。
    const view=finishOwnCard(j,c,after);job=null;return {available:true,called:true,ok:true,after:{scope:j.scope,...after},verifiedUse:j.offer.quote.use,...view};
   }
   if(now()>j.expires){job=null;return unknown('原生本地保存结果待核实，禁止重试');}return {available:true,called:true,pending:true};
  }
  function cancel(req){if(req?.token!=null&&job?.id!==req.token)return {available:true,ok:false};job=null;return {available:true,ok:true};}
  return {candidates,begin,step,commit,poll,cancel};
 }
 const api={create,inspect};root.PCG_CANDY_NATIVE_UI=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof globalThis==='undefined'?this:globalThis);
