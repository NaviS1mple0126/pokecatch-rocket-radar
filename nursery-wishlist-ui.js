// 蛋愿望只影响只读推荐；明确点击整理时才更新现有繁育目标顺序。
(function(root){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const validId=id=>Number.isSafeInteger(id)&&id>0;
 const label=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id;
 const markup=()=>`<details id="pc-nursery-task-wishes" class="pc-nursery-future"><summary><b>蛋闪愿望清单</b><small id="pc-nursery-task-wish-count">点击管理</small></summary>
 <p>从闪光图鉴添加物种／家族。愿望优先只在已授权目标中挑选，不增加亲代或喂果权限。</p><label><input id="pc-nursery-task-wish-auto" type="checkbox"> 托管时自动按愿望优先</label>
 <details id="pc-nursery-task-nurse"><summary>Mega 差不多娃娃 · 孵化25次</summary><p>普通／闪光分别累计，沿用已授权收蛋，不额外喂果。选择自有个体，开启托管后仅用安全空槽或已授权非亲代训练槽，完成或关闭后原位归还；定向蛋闪与刺耳任务优先。</p><div class="pc-nursery-bar"><select id="pc-nursery-task-nurse-uid" aria-label="选择护士"></select><button id="pc-nursery-task-nurse-toggle" type="button">护士策略 · 关</button></div><p id="pc-nursery-task-nurse-status" role="status"></p></details><details id="pc-nursery-task-spiky"><summary>刺刺耳皮丘 · 定向自动孵蛋</summary><div class="pc-nursery-bar"><select id="pc-nursery-task-spiky-parent" aria-label="皮卡丘／雷丘"></select><select id="pc-nursery-task-spiky-type"><option value="normal">普通刺耳</option><option value="shiny">闪光刺耳</option></select></div><label><input id="pc-nursery-task-spiky-bridge" type="checkbox"> 自动收取该亲代的普通过渡蛋</label><button id="pc-nursery-task-spiky-preview" type="button">核对未来K</button><button id="pc-nursery-task-spiky-toggle" type="button">开启定向</button><p id="pc-nursery-task-spiky-status"></p></details><div class="pc-nursery-bar"><select id="pc-nursery-task-parent-home" aria-label="原亲代"></select><select id="pc-nursery-task-parent-borrow" aria-label="借用亲代"></select><button id="pc-nursery-task-parent-temp" type="button">临时亲代 · 关</button><button id="pc-nursery-task-parent-auto" type="button">自动选配亲代 · 关</button><button id="pc-nursery-task-parent-clear" type="button">清除配对</button></div><small id="pc-nursery-task-parent-temp-status"></small><div class="pc-nursery-bar"><select id="pc-nursery-task-wish-rule"><option value="entry">全部未登记闪光</option><option value="familyBox">盒藏缺少家族成员</option></select><button id="pc-nursery-task-wish-rule-add" type="button">添加规则</button></div><div id="pc-nursery-task-wish-rows"></div><div class="pc-nursery-bar"><select id="pc-nursery-task-wish-goal" aria-label="现有定向蛋种"></select><button type="button" id="pc-nursery-task-wish-add">加入愿望</button></div>
 <div class="pc-nursery-bar"><button type="button" id="pc-nursery-task-wish-browse">找愿望亲代</button><button type="button" id="pc-nursery-task-wish-sort">按愿望整理现有目标</button></div><small id="pc-nursery-task-wish-msg" role="status"></small></details>`;
 const orderMarkup='<option value="wish">愿望优先</option><option value="wish-only">仅愿望蛋种</option>';
 let completionFrame;
 const project=(scope,force=false,breeding=null)=>{
  const api=root.PCG_WISHLIST,nav=root.PCG_NATIVE_NAVIGATION,save=nav?.read?nav.read(force):root.PCG_SAVE?.read?.(force),owner=api?.scope?.(save),ok=scope&&scope===owner;
  const status=ok?api.get('egg',owner):null,items=status?.ready===true&&Array.isArray(status.items)?status.items:[];
  const listKey=JSON.stringify([owner,status?.ready===true,items]);
  if(!completionFrame||completionFrame.save!==save||completionFrame.api!==api||completionFrame.listKey!==listKey){
   const states=items.map(w=>{try{return api?.completion?.(save,w)||'unknown';}catch{return 'unknown';}});
   // 图鉴愿望仅在原生登记状态明确仍缺失时参与排序；手动收藏愿望不受图鉴状态限制。
   completionFrame={save,api,listKey,states};
  }
  const states=completionFrame.states,priorityItems=items.filter((w,i)=>w.origin!=='dex'||states[i]==='pending');
  const eggs=Array.isArray(breeding?.eggs)?breeding.eggs.flatMap(e=>[e,...(e.twin?[e.twin]:[])]):null;
  const eggProof=eggs&&eggs.every(e=>typeof e.uid==='string'&&validId(e.id)&&e.exactForm===true&&['shiny','predicted-shiny','ordinary','predicted-ordinary'].includes(e.shinyState));
  const booked=eggProof?eggs.filter(e=>['shiny','predicted-shiny'].includes(e.shinyState)):null;
  let inventory=null,baseInventory=null;
  const stock=id=>{
   if(!booked||!save?.dex)return null;
   const registered=!!save.dex[id]?.shiny||booked.some(e=>e.id===id);
   let out={registered};
   // 用原生家族 UID 与落盘同一批个体交叉核实，无法证实完整时不推断盒藏缺口。
   const cap=breeding.opportunities?.find(o=>o.eggId===id&&o.capacity?.known)?.capacity;
   if(!Array.isArray(cap?.ownedUids)||!Array.isArray(save.mons))return out;
   try{
    const mod=root.PCG_SHINY_INVENTORY,head=api.familyRoot(save,id);
    if(!head||!mod?.create)return out;
    baseInventory??=mod.create(save);
    const members=baseInventory.individuals().filter(m=>m.shiny&&api.familyRoot(save,m.id)===head);
    const live=cap.ownedUids.slice().sort();
    if(JSON.stringify(members.map(m=>m.uid).sort())!==JSON.stringify(live))return out;
    inventory??=mod.create({...save,mons:[...save.mons,...booked.map(e=>({uid:'nursery-egg:'+e.uid,id:e.id,shiny:true}))]});
    return {...out,boxGain:inventory.boxGain?.(id)};
   }catch{return out;}
  };
  const memo=new Map(),score=id=>{if(!validId(id)||!priorityItems.length)return Infinity;if(!memo.has(id)){let p=Infinity;try{const fam=priorityItems.some(x=>x.mode==='fam')?api.familyRoot(save,id):null;p=api.priority(priorityItems,id,fam,priorityItems.some(x=>x.mode==='rule')?stock(id):null);}catch{}memo.set(id,p);}return memo.get(id);};
  return {api,owner,ready:status?.ready===true,items,states,priorityCount:priorityItems.length,score,key:JSON.stringify([listKey,states,booked?.map(e=>[e.uid,e.id])])};
 };
 function rankRows(rows,mode,score){
  if(!['wish','wish-only'].includes(mode))return rows;
  const ranked=rows.map((m,i)=>({m,i,p:m.ditto?Infinity:score(m.eggSpecies)}));
  return ranked.filter(x=>mode==='wish'||Number.isFinite(x.p)||x.m.ditto).sort((a,b)=>a.p-b.p||a.i-b.i).map(x=>x.m);
 }
 function reorder(parents,targets,score){
  const byUid=new Map(targets.flatMap(t=>t.parents.map(u=>[u,t.id]))),p=parents.map((m,i)=>({m,i,p:score(byUid.get(m.uid))}));
  // 百变怪及未配置为定向亲代的成员位置不动；明确授权的定向亲代按愿望顺序重排。
  const actionable=p.filter(x=>byUid.has(x.m.uid)),ranked=actionable.slice().sort((a,b)=>a.p-b.p||a.i-b.i);
  let i=0;return p.map(x=>byUid.has(x.m.uid)?ranked[i++].m:x.m);
 }
 function bind(get,options){
  const details=get('wishes');if(!details)return null;
  let key='',lastGoals='',renderedOwner=null,busy=false,wishOrderAt=0,pairKey='',spikyKey='',spikyRows=[],spikyPreview=null,nurseRows=[],nurseKey='',nurseOwner=null;
  const current=()=>project(options.scope(),true,options.breeding?.()),active=x=>x.ready&&x.owner===options.scope(),message=msg=>{get('wish-msg').textContent=msg;};
  function render(p=current()){
   get('wish-count').textContent=p.ready?p.priorityCount+' 项待匹配 · '+p.items.length+' 项':'等待愿望清单';
   if(!details.open)return;renderedOwner=p.owner;const control=get('wish-auto');if(control){control.checked=options.automatic?.()===true;control.disabled=!p.ready||!options.editable();}
   const nurse=get('nurse'),nSelect=get('nurse-uid'),nToggle=get('nurse-toggle'),nStatus=get('nurse-status');
   if(nurse?.open&&nSelect&&nToggle&&nStatus&&options.setNurse){if(nurseOwner!==options.scope()){nurseOwner=options.scope();nurseRows=options.nurseCandidates?.()||[];nurseKey='';}const f=options.nurse?.(),frame=options.nurseFrame?.(),k=JSON.stringify([options.scope(),f?.uid,nurseRows]);if(k!==nurseKey){nurseKey=k;const prior=nSelect.value;nSelect.innerHTML='<option value="">选择差不多娃娃</option>'+nurseRows.map(m=>'<option value="'+esc(m.uid)+'">'+(m.shiny?'闪光':'普通')+' · '+esc(m.uid.slice(-4))+'</option>').join('');nSelect.value=f?.uid||prior;}nSelect.disabled=!!f?.enabled||!!f?.loan||!options.editable();nToggle.disabled=!options.editable()||!!f?.loan&&!f.enabled;nToggle.textContent='护士策略 · '+(f?.enabled?'开':'关');nStatus.textContent=(frame?.variants?.map(x=>(x.shiny?'闪光':'普通')+' '+x.n+'/25'+(x.found?' 已获石':'' )).join('；')||'等待原生累计核验')+(f?.loan?' · '+(f.loan.phase==='borrowed'?'临时驻留，保持原槽，完成或停止后归还':'已保存原槽，等待安全入驻'):'')+(!frame?.opened?' · 需完成卡洛斯':'');}
   const spiky=get('spiky'),spParent=get('spiky-parent'),spType=get('spiky-type'),spBridge=get('spiky-bridge'),spBtn=get('spiky-toggle'),spStatus=get('spiky-status');
   if(spiky?.open&&options.setSpiky&&spParent&&spType&&spBridge&&spBtn&&spStatus){
    const policy=options.spiky?.(),frame=options.breeding?.()?.spiky?.find(x=>x.uid===policy?.uid),active=policy?.enabled===true,k=JSON.stringify([policy,spikyRows.map(x=>x.uid)]);
    if(k!==spikyKey){spikyKey=k;const previous=spParent.value;spParent.innerHTML='<option value="">选择皮卡丘／雷丘</option>'+spikyRows.map(m=>'<option value="'+esc(m.uid)+'">'+esc(label(m.id))+(m.shiny?' ✦':'')+' · '+esc(m.uid.slice(-4))+(m.location==='team'?' · 需手动离队':m.location==='underground'?' · 等待远征返回':'')+'</option>').join('');spParent.value=policy?.uid||previous;spType.value=policy?.shiny?'shiny':'normal';spBridge.checked=policy?.bridge===true;}
    spParent.disabled=spType.disabled=spBridge.disabled=active||!options.editable();spBtn.disabled=!options.editable();spBtn.textContent=active?'停止定向':'开启定向';
    const target=policy?.shiny?'shiny':'normal',hit=frame?.timeline?.[target];
    spStatus.textContent=active?(frame?(policy.shiny?frame.shinyOwned:frame.normalOwned)?'已持有目标 · 停止推进':frame.pending.some(e=>e.shiny===policy.shiny)?'目标蛋已入槽，等待原生孵化':(!Number.isFinite(hit)?'当前原生条件下未来10000颗未核实匹配':'预计 K='+hit+' · 当前 K='+frame.eggIndex+(Number.isFinite(frame.timeline?.berry)?'；可另行手动喂果 K='+frame.timeline.berry:'')):'等待指定亲代或原生辅助就位'):spikyPreview&&spikyPreview.uid===spParent.value&&spikyPreview.scope===options.scope()?((spikyPreview.row?['normal','shiny','berry'].map((key,i)=>['普通刺耳','闪光刺耳','需果闪刺耳'][i]+' '+(Number.isFinite(spikyPreview.row.timeline?.[key])?'K='+spikyPreview.row.timeline[key]:'未来10000颗未核实')).join('；')+' · 当时 K='+spikyPreview.row.eggIndex+'，条件预览':'原生城都或辅助百变怪/特殊蛋条件待核实')+'。不额外喂果。'):'选定普通/闪光及确切亲代，主托管开启后自然推进，不额外喂果、不收其它闪蛋；未勾过渡蛋收取需手动腾出蛋位。';
   }
   const goals=options.targets(),pair=options.parentPair?.(),home=get('parent-home'),borrow=get('parent-borrow'),temp=get('parent-temp'),status=get('parent-temp-status');
   if(home&&borrow&&temp&&status&&options.setParentPair){
    const rows=options.parents().filter(m=>goals.some(t=>t.parents.includes(m.uid))),k=JSON.stringify([pair?.home,pair?.borrow,rows.map(m=>m.uid)]);
    if(k!==pairKey){pairKey=k;const fill=(el,saved)=>{const old=el.value;el.innerHTML='<option value="">选择已授权亲代</option>'+rows.map(m=>'<option value="'+esc(m.uid)+'">'+esc(label(m.id))+' · '+esc(m.uid.slice(-4))+'</option>').join('');el.value=saved||old;};fill(home,pair?.home);fill(borrow,pair?.borrow);}
    const auto=options.parentPairAuto?.()===true,autoBtn=get('parent-auto'),clear=get('parent-clear');
    home.disabled=borrow.disabled=!options.editable()||auto||pair?.enabled===true;temp.disabled=!options.editable()||auto;if(autoBtn){autoBtn.disabled=!options.editable()||!auto&&!!pair&&!pair.auto;autoBtn.textContent='自动选配亲代 · '+(auto?'开':'关');}if(clear){clear.hidden=!pair;clear.disabled=!options.editable()||pair?.enabled===true||options.parentSeated?.(pair?.borrow)!==false;}
    temp.textContent='临时亲代 · '+(pair?.enabled?'开':'关');
    status.textContent=auto?'仅在已经选择的定向亲代间自动选优，原槽单步交换、完成后按原生条件归还。不会扩名单、喂果或借队伍。':'只在已授权电脑亲代间借用与归还；队伍或远征成员须先手动返回。原目标仍需允许普通蛋或有闪蛋机会才换回。';
   }
   const chosen=get('wish-goal'),previous=chosen.value,gkey=JSON.stringify([p.owner,goals.map(t=>t.id)]);
   if(gkey!==lastGoals){lastGoals=gkey;chosen.innerHTML=goals.map(t=>'<option value="'+t.id+'">'+esc(label(t.id))+'</option>').join('');if(goals.some(t=>String(t.id)===previous))chosen.value=previous;}
   get('wish-add').disabled=busy||!p.ready||!goals.length;
   get('wish-browse').disabled=!p.ready||!p.priorityCount;
   get('wish-sort').disabled=!p.ready||!p.priorityCount||!goals.length||!options.editable();
   const k=p.key+'|'+busy;if(k===key)return;key=k;
   const blocked=busy?' disabled':'';
   get('wish-rows').innerHTML=p.ready?p.items.map((w,i)=>'<div class="pc-nursery-future-row pc-nursery-wish-row"><b>'+esc(w.name||label(w.id))+' · '+(w.mode==='rule'?'动态规则':w.mode==='fam'?'家族':'物种')+'<small> · '+(w.mode==='rule'?'按当前库存核对':p.states[i]==='complete'?(w.mode==='fam'?'家族已完成':'图鉴已登记')+(w.origin==='dex'?'':' · 仍可补收藏'):p.states[i]==='pending'?'待登记':'图鉴待核实')+'</small></b><span><button data-op="up" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+(w.mode==='rule'?esc(p.api.identity(w)):w.id)+'" aria-label="上移"'+(i?blocked:' disabled')+'>↑</button> <button data-op="down" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+(w.mode==='rule'?esc(p.api.identity(w)):w.id)+'" aria-label="下移"'+(i<p.items.length-1?blocked:' disabled')+'>↓</button> <button data-op="remove" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+(w.mode==='rule'?esc(p.api.identity(w)):w.id)+'"'+blocked+'>移除</button></span></div>').join('')||'<p>尚无愿望，可从图鉴或现有定向目标添加。</p>':'<p>等待读取当前账号愿望。</p>';
  }
  async function change(action){
   const p=current();if(busy||!active(p))return;busy=true;render(p);try{
    const ret=await action(p);if(p.owner===options.scope()&&active(current()))message(ret===false||ret?.ok===false?(ret?.reason||'未修改愿望，请重新打开核对。'):'愿望清单已更新');
   }catch{if(p.owner===options.scope())message('愿望修改失败，请重试');}finally{busy=false;key='';options.invalidate();render();}
  }
  get('wish-rows').onclick=e=>{const d=e.target?.closest?.('[data-op]')?.dataset;if(!d||renderedOwner!==options.scope())return;void change(p=>{const w=p.items.find(x=>x.mode===d.mode&&(x.mode==='rule'?p.api.identity(x):String(x.id))===d.id);if(!w)return false;if(d.op==='remove')return p.api.remove('egg',p.owner,w);if(['up','down'].includes(d.op))return p.api.move('egg',p.owner,w,d.op==='up'?-1:1);return false;});};
  get('wish-add').onclick=()=>{const id=Number(get('wish-goal').value);if(renderedOwner===options.scope()&&options.targets().some(t=>t.id===id))void change(p=>p.api.add('egg',p.owner,{mode:'mon',id,name:label(id)}));};
  get('wish-browse').onclick=()=>{const p=current();if(renderedOwner===options.scope()&&active(p)&&p.priorityCount)options.browse();};
  const spiky=get('spiky'),spBtn=get('spiky-toggle');
  if(spiky&&spBtn&&options.setSpiky){
   const preview=get('spiky-preview');if(preview)preview.onclick=()=>{const u=get('spiky-parent').value,owner=options.scope();if(!u||!owner)return;spikyPreview={uid:u,scope:owner,row:options.spikyPreview?.(u)||null};render();};
   spiky.ontoggle=()=>{if(spiky.open){spikyRows=options.spikyCandidates?.()||[];spikyKey='';render();}};
   spBtn.onclick=()=>{if(!options.editable())return;const old=options.spiky?.();if(old?.enabled)options.setSpiky({...old,enabled:false},null);else{const m=spikyRows.find(x=>x.uid===get('spiky-parent').value);if(m)options.setSpiky({enabled:true,uid:m.uid,shiny:get('spiky-type').value==='shiny',bridge:get('spiky-bridge').checked===true},m);}spikyKey='';render();};
  }
  const clear=get('parent-clear');if(clear)clear.onclick=()=>{const pair=options.parentPair?.();if(pair&&!pair.enabled&&options.parentSeated?.(pair.borrow)===false&&options.editable())options.setParentPair(null);render();};
  const pa=get('parent-auto');if(pa&&options.setParentPairAuto)pa.onclick=()=>{if(options.editable())options.setParentPairAuto(!options.parentPairAuto?.());render();};
  const pt=get('parent-temp');if(pt&&options.setParentPair)pt.onclick=()=>{const old=options.parentPair?.(),home=get('parent-home').value,borrow=get('parent-borrow').value;if(old?.enabled)options.setParentPair({...old,enabled:false});else if(home&&borrow&&home!==borrow)options.setParentPair({enabled:true,home,borrow});render();};
  const addRule=get('wish-rule-add');if(addRule)addRule.onclick=()=>{const need=get('wish-rule').value;if(renderedOwner===options.scope()&&['entry','familyBox'].includes(need))void change(p=>p.api.add('egg',p.owner,{mode:'rule',need}));};
  function desiredOrder(p){return active(p)?options.targets().map(t=>({id:t.id,p:p.score(t.id)})).filter(t=>Number.isFinite(t.p)).sort((a,b)=>a.p-b.p).map(t=>t.id):null;}
  function synchronize(now){
   const scope=options.scope();if(!options.automatic?.()||!options.editable()||!scope||now-wishOrderAt<1500||options.liveScope?.()!==scope)return false;
   wishOrderAt=now;const next=desiredOrder(project(scope,false,options.breeding?.()));
   if(!next||JSON.stringify(next)===JSON.stringify(options.order?.()||[]))return false;
   return options.setAutomatic?.(true,next)===true;
  }
  const control=get('wish-auto');if(control)control.onchange=()=>{if(renderedOwner!==options.scope()||!active(current())||!options.editable()||!options.setAutomatic?.(control.checked===true,control.checked===true?desiredOrder(current()):[]))render();};
  get('wish-sort').onclick=()=>{const p=current();if(renderedOwner!==options.scope()||!active(p)||!p.priorityCount||!options.editable())return;const old=options.parents(),next=reorder(old,options.targets(),p.score);if(next.every((x,i)=>x===old[i])){message('现有目标顺序无需调整；新愿望仍需手选合法亲代。');return;}message(options.commit(next)?'已按愿望整理现有明确授权的目标':'未能安全调整，保留原目标');render();};
  const nurse=get('nurse'),nSelect=get('nurse-uid'),nToggle=get('nurse-toggle');if(nurse&&nSelect&&nToggle){nurse.ontoggle=()=>{if(nurse.open){nurseOwner=options.scope();nurseRows=options.nurseCandidates?.()||[];nurseKey='';render();}};nToggle.onclick=()=>{if(!options.editable()||nurseOwner!==options.scope())return;const f=options.nurse?.();if(f?.enabled){options.setNurse({...f,enabled:false});render();return;}const m=nurseRows.find(x=>x.uid===nSelect.value);if(m&&!f?.loan)options.setNurse({enabled:true,uid:m.uid,shiny:m.shiny===true});render();};}
  details.ontoggle=()=>{key='';render();};
  return {render,synchronize};
 }
 const api={markup,orderMarkup,project,rankRows,reorder,bind};root.PCG_NURSERY_WISHLIST_UI=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
