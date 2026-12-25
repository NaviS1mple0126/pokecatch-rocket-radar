// 用户显式选择名单、等级及收蛋授权；同账号已授权的托管可在刷新后恢复。
(function(root){
  'use strict';
  const validUid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n || (Number.isSafeInteger(id)?'#'+id:'待核实');
  function markup(){return `<section class="pc-nursery-task" aria-label="培育屋自动轮换"><h4>自动轮换 <span id="pc-nursery-task-state">未启用</span></h4>
    <label class="pc-label">轮换方式 <select id="pc-nursery-task-mode"><option value="auto">自动（有蛋位繁育，满位训练）</option><option value="train">仅训练名单</option><option value="breed">仅繁育名单</option></select></label>
    <h5>要训练 <span id="pc-nursery-task-train-count">0</span></h5><div class="pc-nursery-task-select"><select id="pc-nursery-task-target" aria-label="选择训练个体"><option value="">请打开原生培育屋</option></select><label>目标等级 <input type="number" id="pc-nursery-task-level" min="1" max="100" value="100"></label><button type="button" id="pc-nursery-task-add">加入</button></div>
    <div id="pc-nursery-task-queue"></div>
    <h5>蛋亲代 <span id="pc-nursery-task-parent-count">0</span></h5><div class="pc-nursery-task-select pc-nursery-parent-select"><select id="pc-nursery-task-parent-target" aria-label="选择百变怪或可繁育亲代"><option value="">请打开原生培育屋</option></select><button type="button" id="pc-nursery-task-parent-add">加入</button></div><div id="pc-nursery-task-parents"></div>
    <label class="pc-label"><input id="pc-nursery-task-collect" type="checkbox">自动收蛋（所有）</label><small class="pc-nursery-collect-note">跳过会转成经验的异色重复蛋</small>
    <div class="pc-nursery-task-actions"><button type="button" id="pc-nursery-task-start">开始托管</button><button type="button" id="pc-nursery-task-stop">暂停</button></div>
    <p id="pc-nursery-task-message" role="status">等待打开培育屋</p><small>仅操作名单成员；取回重置本轮培养计数。<br>前台培育屋运行 · 需暂停路闪 · 同账号刷新恢复</small></section>`;}
  function clean(rows){
    if(!Array.isArray(rows))return [];
    const list=rows.slice(0,128).filter(x=>x&&validUid(x.uid)&&Number.isSafeInteger(x.target)&&x.target>=1&&x.target<=100);
    const unique=new Map();for(const x of list)unique.set(x.uid,{uid:x.uid,target:x.target,id:Number.isSafeInteger(x.id)?x.id:null,shiny:x.shiny===true});return [...unique.values()];
  }
  function cleanParents(rows){
    if(!Array.isArray(rows))return [];
    const unique=new Map();for(const x of rows.slice(0,128))if(x&&validUid(x.uid))unique.set(x.uid,{uid:x.uid,id:Number.isSafeInteger(x.id)?x.id:null,shiny:x.shiny===true,ditto:x.ditto===true});
    return [...unique.values()];
  }
  function cleanConfig(value){
    if(Array.isArray(value))return {queue:clean(value),parents:[],mode:'train'};
    const queue=clean(value?.queue),parents=cleanParents(value?.parents),mode=['auto','train','breed'].includes(value?.mode)?value.mode:'auto';
    return {queue,parents,mode};
  }
  function bind($,options){
    const get=k=>$('pc-nursery-task-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    let scope='',queue=[],parents=[],mode='auto',loaded=false,loadedData=false,revision=0,view=null,lastOptions='',lastRows='',lastParentOptions='',lastParents='',message='等待打开培育屋',write=Promise.resolve(),latest=0,restore=null,transitioning=false;
    const key=()=>scope?'pcg.nursery.queue.v1.'+String(root.PCG_ROAD_SHINY.hash(scope)):'';
    const journal=root.PCG_NURSERY_RESUME.create(storage,s=>'pcg.nursery.session.v2.'+String(root.PCG_ROAD_SHINY.hash(s)));
    const executor=root.PCG_NURSERY_EXECUTOR.create({doc:root.document,read:(ids,collect)=>native.nurseryCycle(ids,collect),guard:options.guard,lock:options.lock,unlock:options.unlock,journal,
      arm:(s,q,c,p,m)=>native.nurseryArm(s,q,c,p,m),disarm:g=>native.nurseryDisarm(g),returnResident:(i,t,g)=>native.nurseryReturn(i,t,g),eggAction:(i,g)=>native.nurseryEggAction(i,g),dismissResult:(i,g)=>native.nurseryDismiss(i,g),
      status:s=>{message=s.text;renderStatus();}});
    const ids=()=>[...new Set([...queue,...parents].map(q=>q.uid))];
    const busy=()=>transitioning||!!restore?.active||executor.state().phase==='armed'||executor.state().pending;
    function renderStatus(){const state=executor.state();
      get('state').textContent=restore?.active?'等待恢复':transitioning?'正在核对':({off:'未启用',armed:'运行中',paused:'已暂停',stopped:'已停止'}[state.phase]||state.phase);
      get('message').textContent=message;get('start').disabled=!loaded||!scope||view?.scope!==scope||busy()||(!queue.length&&!parents.length&&!get('collect').checked);
      get('stop').disabled=!transitioning&&!restore?.active&&!['armed','paused','stopped'].includes(state.phase);
      get('collect').disabled=busy();get('add').disabled=!loaded||!scope||busy();get('parent-add').disabled=!loaded||!scope||busy();get('mode').disabled=busy();
    }
    function render(){
      const res=view?.residents||[],pc=view?.candidates||[],visible=[...res,...pc].filter(m=>m&&validUid(m.uid)&&(res.includes(m)||m.eligible&&m.buttonVisible));
      function select(which,list,cache,text){
        const opts='<option value="">'+(view?.nurseryScreen?text:'请打开原生培育屋')+'</option>'+list.map(m=>'<option value="'+escape(m.uid)+'">'+escape(name(m.id))+(m.shiny?' ✦':'')+' · Lv.'+m.level+'</option>').join('');
        if(opts!==cache){const old=get(which).value;get(which).innerHTML=opts;get(which).value=list.some(m=>m.uid===old)?old:'';}
        return opts;
      }
      lastOptions=select('target',visible.filter(m=>!m.ditto&&!queue.some(q=>q.uid===m.uid)),lastOptions,'选择可见训练成员');
      lastParentOptions=select('parent-target',visible.filter(m=>(m.ditto||m.breedingEligible===true)&&!parents.some(q=>q.uid===m.uid)&&(!m.ditto||!parents.some(q=>q.ditto||[...res,...pc].find(v=>v.uid===q.uid)?.ditto))),lastParentOptions,'选择百变怪或亲代');
      const thumb=(id,shiny)=>root.PCG_MON_VISUALS?.thumb?.(id,shiny)||'';
      function rows(list,isParent){
        return list.map((q,i)=>{const m=[...res,...pc].find(m=>m?.uid===q.uid),resident=res.some(m=>m?.uid===q.uid),label=m?(resident?'培育中':'在PC'):'状态待核实',id=m?.id??q.id,shiny=m?m.shiny===true:q.shiny===true;
          const desc=isParent?(m?'Lv.'+m.level+' · ':'')+(m?.ditto||q.ditto?'百变怪 · ':'亲代 · ')+label:(m?'Lv.'+m.level+' → ':'目标 Lv.')+q.target+' · '+label;
          return '<article>'+thumb(id,shiny)+'<b>'+escape(name(id))+(shiny?' ✦':'')+'</b><small>'+escape(desc)+'</small><div class="pc-nursery-order"><button type="button" aria-label="提高优先级" data-index="'+i+'" data-move="-1"'+(busy()||i===0?' disabled':'')+'>↑</button><button type="button" aria-label="降低优先级" data-index="'+i+'" data-move="1"'+(busy()||i===list.length-1?' disabled':'')+'>↓</button><button type="button" aria-label="移除" data-remove="'+i+'"'+(busy()?' disabled':'')+'>×</button></div></article>';
        }).join('')||(isParent?'<p>尚未添加繁育名单。</p>':'<p>尚未添加训练名单。</p>');
      }
      const r=rows(queue,false),p=rows(parents,true);
      if(r!==lastRows){lastRows=r;get('queue').innerHTML=r;}
      if(p!==lastParents){lastParents=p;get('parents').innerHTML=p;}
      get('train-count').textContent=String(queue.length);get('parent-count').textContent=String(parents.length);get('mode').value=mode;renderStatus();
    }
    function save(){const k=key(),value=cleanConfig({queue,parents,mode});if(k&&storage?.set)write=write.catch(()=>{}).then(()=>storage.set({[k]:value})).catch(()=>{message='名单未能保存，刷新后请重新选择';renderStatus();});}
    const canRestore=s=>s?.scope===scope&&s.activeTab===true&&s.foreground===true&&s.online===true&&s.nurseryScreen===true&&
      s.snapshotComplete===true&&s.clockSure===true&&s.modalIdle===true&&s.settlementIdle===true&&options.guard(false)?.trackingIdle===true&&options.guard(false)?.offlineIdle===true&&options.guard(false)?.operationIdle===true;
    async function sync(s){
      if(!s||s===scope)return;
      const firstAccount=!scope,oldScope=scope,old=restore;
      if(old?.active)journal.pause(oldScope,old.session).catch(()=>{});
      restore=null;executor.disable();scope=s;queue=[];parents=[];mode='auto';loaded=loadedData=false;view=null;lastOptions=lastRows=lastParentOptions=lastParents='';get('collect').checked=false;
      const rev=++revision,k=key();render();await write;
      let stored;try{stored=(await storage?.get?.(k))?.[k];}catch{message='无法读取上次名单，可重新选择';}
      if(rev!==revision||scope!==s)return;
      ({queue,parents,mode}=cleanConfig(stored));loadedData=true;loaded=executor.edit(scope,queue,parents,mode);
      try{
        let rec=await journal.inspect(s,queue,parents,mode);if(rev!==revision||scope!==s)return;
        if(!firstAccount&&rec?.active){await journal.pause(s,rec.session);rec={...rec,active:false};}
        if(rev!==revision||scope!==s)return;
        if(rec?.active&&rec.signature===root.PCG_NURSERY_RESUME.signature(queue,parents,mode)){
          restore=rec;get('collect').checked=rec.collectEggs;message='检测到上次授权，原生培育屋可用时自动恢复';
        }else if(rec?.pending){restore={...rec,active:false};message='上次操作结果待核实，未自动启用';}
      }catch{message='托管授权读取失败，请明确启用';}
      render();
    }
    async function restoreWhenReady(){
      const r=restore;if(transitioning||!r||!loaded||!canRestore(view))return;
      const rev=revision,s=scope;transitioning=true;renderStatus();
      try{
        let rec=await journal.inspect(s,queue,parents,mode);
        if(rev!==revision||scope!==s||restore!==r)return;
        if(!rec||rec.session!==r.session)throw Error('上次授权已变化');
        const observed=native.nurseryCycle(ids(),rec.collectEggs===true||['resolve','collect'].includes(rec.pending?.intent.kind));if(!canRestore(observed))return;
        if(rec.pending){
          const result=root.PCG_NURSERY_CYCLE.verify(rec.pending.intent,rec.pending.before,observed,Date.now());
          if(result.kind!=='verified'){
            await journal.pause(s,rec.session);
            if(rev===revision&&scope===s){restore=null;get('collect').checked=false;message='上次操作结果待核实，已停止，不自动重试。请核对游戏实际结果';}return;
          }
          rec=await journal.settle(s,rec.session,rec.pending.id,result.pause===true);
        }
        if(rev!==revision||scope!==s||restore!==r)return;
        const fresh=native.nurseryCycle(ids());
        if(!rec.active){restore=null;get('collect').checked=false;message='上次操作已核实，托管仍暂停';return;}
        if(!canRestore(fresh)){restore=rec;return;}
        restore=null;
        if(!executor.enable(s,rec.collectEggs,rec)){await journal.pause(s,rec.session);message='原生恢复授权未确认，请重新启用';}
        else message='已恢复上次明确授权的托管';
      }catch{if(rev===revision&&scope===s){restore=null;message='上次操作记录异常，自动恢复已停止';}}
      finally{transitioning=false;render();}
    }
    function tick(){
      const now=Date.now();if(now-latest<500)return;latest=now;
      const snapshot=native.nurseryCycle(ids()),next=typeof snapshot?.scope==='string'?snapshot.scope:'';
      if(next&&next!==scope)sync(next);else view=next===scope?snapshot:null;
      if(loadedData&&!loaded&&scope)loaded=executor.edit(scope,queue,parents,mode);
      restoreWhenReady();executor.pulse();
      if(get('queue').getClientRects?.().length)render();
    }
    get('add').onclick=()=>{
      const uid=get('target').value,target=Number(get('level').value),m=[...(view?.residents||[]),...(view?.candidates||[])].find(x=>x?.uid===uid);
      if(busy()||!loaded||!m||m.ditto||queue.some(q=>q.uid===uid)||!Number.isSafeInteger(target)||target<1||target>100||new Set([...ids(),uid]).size>128)return;
      const updated=[...queue,{uid,id:m.id,target,shiny:m.shiny===true}];if(!executor.edit(scope,updated,parents,mode))return;queue=updated;save();render();
    };
    function changeList(e,isParent){
      const d=e.target?.dataset,list=isParent?parents:queue;
      if(busy()||!d)return;let updated=[...list];
      if(d.remove!=null&&/^\d+$/.test(d.remove)){
        const i=Number(d.remove);if(i>=list.length)return;updated.splice(i,1);
      }else if(d.index!=null&&/^\d+$/.test(d.index)&&['-1','1'].includes(d.move)){
        const i=Number(d.index),to=i+Number(d.move);if(i>=list.length||to<0||to>=list.length)return;
        [updated[i],updated[to]]=[updated[to],updated[i]];
      }else return;
      if(!executor.edit(scope,isParent?queue:updated,isParent?updated:parents,mode))return;
      if(isParent)parents=updated;else queue=updated;save();render();
    }
    get('queue').onclick=e=>changeList(e,false);
    get('parent-add').onclick=()=>{
      const uid=get('parent-target').value,m=[...(view?.residents||[]),...(view?.candidates||[])].find(x=>x?.uid===uid);
      if(busy()||!loaded||!m||(!m.ditto&&m.breedingEligible!==true)||parents.some(q=>q.uid===uid)||m.ditto&&parents.some(q=>q.ditto)||new Set([...ids(),uid]).size>128)return;
      const updated=[...parents,{uid,id:m.id,ditto:m.ditto===true,shiny:m.shiny===true}];if(!executor.edit(scope,queue,updated,mode))return;
      parents=updated;save();render();
    };
    get('parents').onclick=e=>changeList(e,true);
    get('mode').onchange=()=>{const next=get('mode').value;if(busy()||!loaded||!['auto','train','breed'].includes(next)||!executor.edit(scope,queue,parents,next)){get('mode').value=mode;return;}mode=next;save();render();};
    get('collect').onchange=renderStatus;
    get('start').onclick=async()=>{
      if(transitioning||!loaded||!scope||!canRestore(view)){message=options.guard(false)?.trackingIdle!==true?'请先暂停路闪自动追踪和垫步':'请打开原生培育屋并等待当前操作结束';renderStatus();return;}
      const s=scope,rev=revision,collect=get('collect').checked;restore=null;transitioning=true;render();
      try{
        await write;if(rev!==revision||scope!==s)return;const rec=await journal.enable(s,queue,collect,parents,mode);
        if(rev!==revision||scope!==s||!canRestore(native.nurseryCycle(ids()))){await journal.pause(s,rec.session);return;}
        if(!executor.enable(s,collect,rec)){await journal.pause(s,rec.session);message='授权未确认，请检查当前账号和原生培育屋';}
      }catch{message='授权或上次操作记录无法确认，已停止；请核对游戏实际结果';}
      finally{transitioning=false;render();}
    };
    get('stop').onclick=()=>{
      revision++;const s=scope;restore=null;
      if(s)journal.pauseCurrent(s).catch(()=>{message='暂停授权未能保存';render();});
      executor.disable();get('collect').checked=false;render();
    };
    return {tick};
  }
  root.PCG_NURSERY_TASK_UI={markup,bind};
})(typeof window==='undefined'?globalThis:window);
