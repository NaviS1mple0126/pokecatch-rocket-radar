// 用户显式选择名单、等级及收蛋授权；同账号已授权的托管可在刷新后恢复。
(function(root){
  'use strict';
  const validUid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PC_DATA?.[id]?.n || (Number.isSafeInteger(id)?'#'+id:'待核实');
  function markup(){return `<section class="pc-nursery-task" aria-label="培育屋自动轮换"><h4>自动轮换 <span id="pc-nursery-task-state">未启用</span></h4>
    <div class="pc-nursery-task-select"><select id="pc-nursery-task-target" aria-label="选择训练个体"><option value="">请打开原生培育屋</option></select><label>目标等级 <input type="number" id="pc-nursery-task-level" min="1" max="100" value="100"></label><button type="button" id="pc-nursery-task-add">加入</button></div>
    <div id="pc-nursery-task-queue"></div><label class="pc-label"><input id="pc-nursery-task-collect" type="checkbox">自动收取已就绪的蛋（独立授权）</label>
    <div class="pc-nursery-task-actions"><button type="button" id="pc-nursery-task-start">启用自动轮换</button><button type="button" id="pc-nursery-task-stop">暂停</button></div>
    <p id="pc-nursery-task-message" role="status">先打开原生培育屋，从可见的成员中勾选训练名单。自动取回会重置已完成成员的培养计数；不会碰名单以外的成员。</p><small>前台原生培育屋运行；请暂停路闪自动追踪。同账号刷新后自动恢复，操作结果不明时停止。</small></section>`;}
  function clean(rows){
    if(!Array.isArray(rows))return [];
    const list=rows.slice(0,128).filter(x=>x&&validUid(x.uid)&&Number.isSafeInteger(x.target)&&x.target>=1&&x.target<=100);
    const unique=new Map();for(const x of list)unique.set(x.uid,{uid:x.uid,target:x.target,id:Number.isSafeInteger(x.id)?x.id:null});return [...unique.values()];
  }
  function bind($,options){
    const get=k=>$('pc-nursery-task-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    let scope='',queue=[],loaded=false,loadedData=false,revision=0,view=null,lastOptions='',lastRows='',message='等待打开培育屋',write=Promise.resolve(),latest=0,restore=null,transitioning=false;
    const key=()=>scope?'pcg.nursery.queue.v1.'+String(root.PCG_ROAD_SHINY.hash(scope)):'';
    const journal=root.PCG_NURSERY_RESUME.create(storage,s=>'pcg.nursery.session.v2.'+String(root.PCG_ROAD_SHINY.hash(s)));
    const executor=root.PCG_NURSERY_EXECUTOR.create({doc:root.document,read:ids=>native.nurseryCycle(ids),guard:options.guard,lock:options.lock,unlock:options.unlock,journal,
      arm:(s,q,c)=>native.nurseryArm(s,q,c),disarm:g=>native.nurseryDisarm(g),returnResident:(i,t,g)=>native.nurseryReturn(i,t,g),
      status:s=>{message=s.text;renderStatus();}});
    const busy=()=>transitioning||!!restore?.active||executor.state().phase==='armed'||executor.state().pending;
    function renderStatus(){const state=executor.state();
      get('state').textContent=restore?.active?'等待恢复':transitioning?'正在核对':({off:'未启用',armed:'运行中',paused:'已暂停',stopped:'已停止'}[state.phase]||state.phase);
      get('message').textContent=message;get('start').disabled=!loaded||!scope||view?.scope!==scope||busy()||(!queue.length&&!get('collect').checked);
      get('stop').disabled=!transitioning&&!restore?.active&&!['armed','paused','stopped'].includes(state.phase);
      get('collect').disabled=busy();get('add').disabled=!loaded||!scope||busy();
    }
    function render(){
      const res=view?.residents||[],pc=view?.candidates||[];
      const mons=[...res,...pc].filter(m=>m&&!m.ditto&&validUid(m.uid)&&!queue.some(q=>q.uid===m.uid)&&(res.includes(m)||m.eligible&&m.buttonVisible));
      const opts='<option value="">'+(view?.nurseryScreen?'选择可见训练成员':'请打开原生培育屋')+'</option>'+mons.map(m=>'<option value="'+escape(m.uid)+'">'+escape(name(m.id))+' · Lv.'+m.level+'</option>').join('');
      if(opts!==lastOptions){const old=get('target').value;lastOptions=opts;get('target').innerHTML=opts;get('target').value=mons.some(m=>m.uid===old)?old:'';}
      const rows=queue.map((q,i)=>{const m=[...res,...pc].find(m=>m?.uid===q.uid),resident=res.some(m=>m?.uid===q.uid),label=m?(resident?'培育中':'在PC'):'状态待核实';
        return '<article><b>'+escape(name(m?.id??q.id))+'</b><small>'+(m?'Lv.'+m.level+' → ':'目标 Lv.')+q.target+' · '+label+'</small><button type="button" data-remove="'+i+'"'+(busy()?' disabled':'')+'>移除</button></article>';}).join('')||'<p>尚未添加训练名单。</p>';
      if(rows!==lastRows){lastRows=rows;get('queue').innerHTML=rows;}renderStatus();
    }
    function save(){const k=key(),value=clean(queue);if(k&&storage?.set)write=write.catch(()=>{}).then(()=>storage.set({[k]:value})).catch(()=>{message='名单未能保存，刷新后请重新选择';renderStatus();});}
    const canRestore=s=>s?.scope===scope&&s.activeTab===true&&s.foreground===true&&s.online===true&&s.nurseryScreen===true&&
      s.snapshotComplete===true&&s.clockSure===true&&s.modalIdle===true&&s.settlementIdle===true&&options.guard(false)?.trackingIdle===true&&options.guard(false)?.offlineIdle===true&&options.guard(false)?.operationIdle===true;
    async function sync(s){
      if(!s||s===scope)return;
      const firstAccount=!scope,oldScope=scope,old=restore;
      if(old?.active)journal.pause(oldScope,old.session).catch(()=>{});
      restore=null;executor.disable();scope=s;queue=[];loaded=loadedData=false;view=null;lastOptions=lastRows='';get('collect').checked=false;
      const rev=++revision,k=key();render();await write;
      let stored;try{stored=(await storage?.get?.(k))?.[k];}catch{message='无法读取上次名单，可重新选择';}
      if(rev!==revision||scope!==s)return;
      queue=clean(stored);loadedData=true;loaded=executor.edit(scope,queue);
      try{
        let rec=await journal.inspect(s,queue);if(rev!==revision||scope!==s)return;
        if(!firstAccount&&rec?.active){await journal.pause(s,rec.session);rec={...rec,active:false};}
        if(rev!==revision||scope!==s)return;
        if(rec?.active&&rec.signature===root.PCG_NURSERY_RESUME.signature(queue)){
          restore=rec;get('collect').checked=rec.collectEggs;message='检测到上次授权，原生培育屋可用时自动恢复';
        }else if(rec?.pending){restore={...rec,active:false};message='上次操作结果待核实，未自动启用';}
      }catch{message='托管授权读取失败，请明确启用';}
      render();
    }
    async function restoreWhenReady(){
      const r=restore;if(transitioning||!r||!loaded||!canRestore(view))return;
      const rev=revision,s=scope;transitioning=true;renderStatus();
      try{
        let rec=await journal.inspect(s,queue);
        if(rev!==revision||scope!==s||restore!==r)return;
        if(!rec||rec.session!==r.session)throw Error('上次授权已变化');
        const observed=native.nurseryCycle(queue.map(q=>q.uid));if(!canRestore(observed))return;
        if(rec.pending){
          const result=root.PCG_NURSERY_CYCLE.verify(rec.pending.intent,rec.pending.before,observed,Date.now());
          if(result.kind!=='verified'){
            await journal.pause(s,rec.session);
            if(rev===revision&&scope===s){restore=null;get('collect').checked=false;message='上次操作结果待核实，已停止，不自动重试。请核对游戏实际结果';}return;
          }
          rec=await journal.settle(s,rec.session,rec.pending.id,result.pause===true);
        }
        if(rev!==revision||scope!==s||restore!==r)return;
        const fresh=native.nurseryCycle(queue.map(q=>q.uid));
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
      const snapshot=native.nurseryCycle(queue.map(q=>q.uid)),next=typeof snapshot?.scope==='string'?snapshot.scope:'';
      if(next&&next!==scope)sync(next);else view=next===scope?snapshot:null;
      if(loadedData&&!loaded&&scope)loaded=executor.edit(scope,queue);
      restoreWhenReady();executor.pulse();
      if(get('queue').getClientRects?.().length)render();
    }
    get('add').onclick=()=>{
      const uid=get('target').value,target=Number(get('level').value),m=[...(view?.residents||[]),...(view?.candidates||[])].find(x=>x?.uid===uid);
      if(busy()||!loaded||!m||m.ditto||queue.some(q=>q.uid===uid)||!Number.isSafeInteger(target)||target<1||target>100||queue.length>=128)return;
      const updated=[...queue,{uid,id:m.id,target}];if(!executor.edit(scope,updated))return;queue=updated;save();render();
    };
    get('queue').onclick=e=>{const raw=e.target?.dataset?.remove;if(busy()||raw==null||!/^\d+$/.test(raw))return;const updated=queue.filter((_,i)=>i!==Number(raw));if(!executor.edit(scope,updated))return;queue=updated;save();render();};
    get('collect').onchange=renderStatus;
    get('start').onclick=async()=>{
      if(transitioning||!loaded||!scope||!canRestore(view)){message=options.guard(false)?.trackingIdle!==true?'请先暂停路闪自动追踪和垫步':'请打开原生培育屋并等待当前操作结束';renderStatus();return;}
      const s=scope,rev=revision,collect=get('collect').checked;restore=null;transitioning=true;render();
      try{
        await write;if(rev!==revision||scope!==s)return;const rec=await journal.enable(s,queue,collect);
        if(rev!==revision||scope!==s||!canRestore(native.nurseryCycle(queue.map(q=>q.uid)))){await journal.pause(s,rec.session);return;}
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
