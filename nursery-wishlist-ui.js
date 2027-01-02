// 蛋愿望只影响只读推荐；明确点击整理时才更新现有繁育目标顺序。
(function(root){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const validId=id=>Number.isSafeInteger(id)&&id>0;
 const label=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id;
 const markup=()=>`<details id="pc-nursery-task-wishes" class="pc-nursery-future"><summary><b>蛋闪愿望清单</b><small id="pc-nursery-task-wish-count">点击管理</small></summary>
 <p>从闪光图鉴添加物种／家族。愿望只优先推荐实际可产出的蛋种，百变怪仍可选。不会自动加入亲代、喂果或领取。</p>
 <div id="pc-nursery-task-wish-rows"></div><div class="pc-nursery-bar"><select id="pc-nursery-task-wish-goal" aria-label="现有定向蛋种"></select><button type="button" id="pc-nursery-task-wish-add">加入愿望</button></div>
 <div class="pc-nursery-bar"><button type="button" id="pc-nursery-task-wish-browse">找愿望亲代</button><button type="button" id="pc-nursery-task-wish-sort">按愿望整理现有目标</button></div><small id="pc-nursery-task-wish-msg" role="status"></small></details>`;
 const orderMarkup='<option value="wish">愿望优先</option><option value="wish-only">仅愿望蛋种</option>';
 let completionFrame;
 const project=(scope,force=false)=>{
  const api=root.PCG_WISHLIST,nav=root.PCG_NATIVE_NAVIGATION,save=nav?.read?nav.read(force):root.PCG_SAVE?.read?.(force),owner=api?.scope?.(save),ok=scope&&scope===owner;
  const status=ok?api.get('egg',owner):null,items=status?.ready===true&&Array.isArray(status.items)?status.items:[];
  const listKey=JSON.stringify([owner,status?.ready===true,items]);
  if(!completionFrame||completionFrame.save!==save||completionFrame.api!==api||completionFrame.listKey!==listKey){
   const states=items.map(w=>{try{return api?.completion?.(save,w)||'unknown';}catch{return 'unknown';}});
   // 图鉴愿望仅在原生登记状态明确仍缺失时参与排序；手动收藏愿望不受图鉴状态限制。
   completionFrame={save,api,listKey,states};
  }
  const states=completionFrame.states,priorityItems=items.filter((w,i)=>w.origin!=='dex'||states[i]==='pending');
  const memo=new Map(),score=id=>{if(!validId(id)||!priorityItems.length)return Infinity;if(!memo.has(id)){let p=Infinity;try{const fam=priorityItems.some(x=>x.mode==='fam')?api.familyRoot(save,id):null;p=api.priority(priorityItems,id,fam);}catch{}memo.set(id,p);}return memo.get(id);};
  return {api,owner,ready:status?.ready===true,items,states,priorityCount:priorityItems.length,score,key:JSON.stringify([listKey,states])};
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
  let key='',lastGoals='',renderedOwner=null,busy=false;
  const current=()=>project(options.scope(),true),active=x=>x.ready&&x.owner===options.scope(),message=msg=>{get('wish-msg').textContent=msg;};
  function render(p=current()){
   get('wish-count').textContent=p.ready?p.priorityCount+' 项待匹配 · '+p.items.length+' 项':'等待愿望清单';
   if(!details.open)return;renderedOwner=p.owner;
   const goals=options.targets();
   const chosen=get('wish-goal'),previous=chosen.value,gkey=JSON.stringify([p.owner,goals.map(t=>t.id)]);
   if(gkey!==lastGoals){lastGoals=gkey;chosen.innerHTML=goals.map(t=>'<option value="'+t.id+'">'+esc(label(t.id))+'</option>').join('');if(goals.some(t=>String(t.id)===previous))chosen.value=previous;}
   get('wish-add').disabled=busy||!p.ready||!goals.length;
   get('wish-browse').disabled=!p.ready||!p.priorityCount;
   get('wish-sort').disabled=!p.ready||!p.priorityCount||!goals.length||!options.editable();
   const k=p.key+'|'+busy;if(k===key)return;key=k;
   const blocked=busy?' disabled':'';
   get('wish-rows').innerHTML=p.ready?p.items.map((w,i)=>'<div class="pc-nursery-future-row pc-nursery-wish-row"><b>'+esc(w.name||label(w.id))+' · '+(w.mode==='fam'?'家族':'物种')+'<small> · '+(p.states[i]==='complete'?(w.mode==='fam'?'家族已完成':'图鉴已登记')+(w.origin==='dex'?'':' · 仍可补收藏'):p.states[i]==='pending'?'待登记':'图鉴待核实')+'</small></b><span><button data-op="up" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+w.id+'" aria-label="上移"'+(i?blocked:' disabled')+'>↑</button> <button data-op="down" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+w.id+'" aria-label="下移"'+(i<p.items.length-1?blocked:' disabled')+'>↓</button> <button data-op="remove" data-i="'+i+'" data-mode="'+esc(w.mode)+'" data-id="'+w.id+'"'+blocked+'>移除</button></span></div>').join('')||'<p>尚无愿望，可从图鉴或现有定向目标添加。</p>':'<p>等待读取当前账号愿望。</p>';
  }
  async function change(action){
   const p=current();if(busy||!active(p))return;busy=true;render(p);try{
    const ret=await action(p);if(p.owner===options.scope()&&active(current()))message(ret===false||ret?.ok===false?(ret?.reason||'未修改愿望，请重新打开核对。'):'愿望清单已更新');
   }catch{if(p.owner===options.scope())message('愿望修改失败，请重试');}finally{busy=false;key='';options.invalidate();render();}
  }
  get('wish-rows').onclick=e=>{const d=e.target?.closest?.('[data-op]')?.dataset;if(!d||renderedOwner!==options.scope())return;void change(p=>{const w=p.items.find(x=>x.mode===d.mode&&String(x.id)===d.id);if(!w)return false;if(d.op==='remove')return p.api.remove('egg',p.owner,w);if(['up','down'].includes(d.op))return p.api.move('egg',p.owner,w,d.op==='up'?-1:1);return false;});};
  get('wish-add').onclick=()=>{const id=Number(get('wish-goal').value);if(renderedOwner===options.scope()&&options.targets().some(t=>t.id===id))void change(p=>p.api.add('egg',p.owner,{mode:'mon',id,name:label(id)}));};
  get('wish-browse').onclick=()=>{const p=current();if(renderedOwner===options.scope()&&active(p)&&p.priorityCount)options.browse();};
  get('wish-sort').onclick=()=>{const p=current();if(renderedOwner!==options.scope()||!active(p)||!p.priorityCount||!options.editable())return;const old=options.parents(),next=reorder(old,options.targets(),p.score);if(next.every((x,i)=>x===old[i])){message('现有目标顺序无需调整；新愿望仍需手选合法亲代。');return;}message(options.commit(next)?'已按愿望整理现有明确授权的目标':'未能安全调整，保留原目标');render();};
  details.ontoggle=()=>{key='';render();};
  return {render};
 }
 const api={markup,orderMarkup,project,rankRows,reorder,bind};root.PCG_NURSERY_WISHLIST_UI=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);
