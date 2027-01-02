// 只读原生培育状态，不预演蛋种、异色、随机值，也不调用原生初始化。
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const uid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const int=n=>Number.isSafeInteger(n)&&n>=0;
  const num=n=>Number.isFinite(n)&&n>=0;
  const pct=(n,d)=>Math.max(0,Math.min(100,Math.trunc(100*n/d)));
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const species=id=>root.PCG_MON_VISUALS?.name(id)||root.PC_DATA?.[id]?.n||'#'+id;
  const thumb=(id,shiny)=>root.PCG_MON_VISUALS?.thumb(id,shiny,true)||'';
  const eggFallback='<span class="pc-growth-icon egg" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M16 3C10 3 5 13 5 20a11 11 0 0 0 22 0C27 13 22 3 16 3Z"/><path d="M10 19c4-4 6 0 9-3s5 1 7 1"/></svg></span>';
  const trophyFallback='<span class="pc-growth-icon trophy" aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M9 5h14v9a7 7 0 0 1-14 0Zm0 3H4v4a6 6 0 0 0 5 6m14-10h5v4a6 6 0 0 1-5 6M16 21v6m-6 0h12"/></svg></span>';
  const growthIcon=(key,fallback,className)=>root.PCG_MON_VISUALS?.gameIcon?.(key,fallback.replace(/^<span[^>]*>|<\/span>$/g,''),className)||fallback;
  const eggIcon=growthIcon('egg',eggFallback,'pc-growth-icon egg');
  const trophyIcon=growthIcon('ranking',trophyFallback,'pc-growth-icon trophy');
  const candyIcon=growthIcon('candy','<span class="pc-growth-icon" aria-hidden="true">◆</span>','pc-growth-icon candy');
  const natureIcon=growthIcon('nature','<span class="pc-growth-icon nature" aria-hidden="true">✦</span>','pc-growth-icon nature');
  const names={wait:'等待游戏实时状态',locked:'培育屋尚未解锁',ready:'实时培养状态'};
  function duration(ms){
    if(!num(ms))return '待核实';
    const m=Math.ceil(ms/60000);return m>=1440?Math.floor(m/1440)+'天'+(Math.floor(m%1440/60)?' '+Math.floor(m%1440/60)+'小时':''):m>=60?Math.floor(m/60)+'小时'+(m%60?' '+m%60+'分':''):m+'分钟';
  }
  function project(s,scope,now=Date.now(),targetFor,breedingFor){
    const wait=(why)=>({kind:'wait',why,residents:[],eggs:[]});
    if(!s||!uid(scope)||s.scope!==scope||s.lost!==false||s.complete!==true||!int(s.observedAt)||now<s.observedAt||now-s.observedAt>5000)return wait('实时培养数据待核实');
    if(s.unlocked===false)return {kind:'locked',residents:[],eggs:[]};
    if(s.unlocked!==true||!int(s.slots)||s.slots<1||s.slots>4||!int(s.incubator)||s.incubator<1||s.incubator>4||
      !Array.isArray(s.residents)||!Array.isArray(s.eggs)||s.residents.length>s.slots||s.eggs.length>s.incubator)return wait('培养容量待核实');
    const mons=s.residents,eggs=s.eggs;
    if(mons.some(m=>!uid(m?.uid)||!int(m.id)||m.id<1||!int(m.level)||m.level<1||typeof m.ditto!=='boolean')||
      eggs.some(e=>!uid(e?.uid)||!int(e.laidAt)||!int(e.hatchAt)||e.hatchAt<e.laidAt)||
      new Set(mons.map(m=>m.uid)).size!==mons.length||new Set(eggs.map(e=>e.uid)).size!==eggs.length)return wait('培养成员或蛋位记录待核实');
    const clock=s.clockSure===true&&int(s.gameTime);const candyKnown=s.candyGoalMs===300000;
    const residents=mons.map(m=>({uid:m.uid,id:m.id,level:m.level,target:targetFor?.(scope,m.uid),ditto:m.ditto,shiny:m.shiny===true,
      trainingState:['estimate','max','cap','ditto','unknown'].includes(m.trainingState)?m.trainingState:'unknown',
      trainingEtaMs:clock&&num(m.trainingEtaMs)?m.trainingEtaMs:null,trainingCap:int(m.trainingCap)&&m.trainingCap<=100?m.trainingCap:null,
      candyProgress:!m.ditto&&candyKnown&&num(m.candyMs)?pct(m.candyMs,s.candyGoalMs):null,
      candyRemaining:!m.ditto&&candyKnown&&num(m.candyMs)?Math.max(0,s.candyGoalMs-m.candyMs):null}));
    const task=breedingFor?.(scope),snapshot=task?.snapshot,lookup=new Map((Array.isArray(snapshot?.eggs)?snapshot.eggs:[]).map(e=>[e.uid,e]));
    const incubating=eggs.map(e=>{const record=lookup.get(e.uid)||e,id=int(record.id)&&record.id>0?record.id:null;
      const state=['shiny','ordinary','predicted-shiny','predicted-ordinary'].includes(record.shinyState)?record.shinyState:'unknown';
      const target=id&&task?.targets?.find(t=>t.id===id&&uid(record.parentUid)&&t.parents.includes(record.parentUid));
      const detail=[target?'匹配定向目标':id&&task?.targets?.some(t=>t.id===id)?'蛋种匹配，亲代归属待核实':'未匹配当前定向目标',record.berryUsed===true?'已用靛莓果':record.berryUsed===false?'未用靛莓果':'靛莓果加成待核实',record.duplicate===true?'可能重复转为经验':record.duplicate===false?'非重复':'重复判定以游戏为准'].join(' · ');
      return {uid:e.uid,id,shinyState:state,...(Object.hasOwn(record,'twin')?{twin:record.twin&&['shiny','ordinary','predicted-shiny','predicted-ordinary'].includes(record.twin.shinyState)?record.twin.shinyState:'unknown'}:{}),detail,ready:clock?s.gameTime>=e.hatchAt:null,
      remaining:clock?Math.max(0,e.hatchAt-s.gameTime):null,
      progress:clock&&e.hatchAt>e.laidAt?pct(s.gameTime-e.laidAt,e.hatchAt-e.laidAt):null};});
    const breedingActive=s.breedingActive===true;
    const eggProgress=breedingActive&&s.eggGoalMs===14400000&&num(s.eggMs)?pct(s.eggMs,s.eggGoalMs):null;
    // 原生记录是已积累的产蛋进度，不等同于实际在线等待时长（可能有喂果或速率变化）。
    const eggNeed=eggProgress!==null?Math.max(0,s.eggGoalMs-s.eggMs):null;
    return {kind:'ready',slots:s.slots,incubator:s.incubator,residents,eggs:incubating,clock,breedingActive,eggProgress,eggNeed,...(int(s.supportCount)&&int(s.supportSlots)&&s.supportSlots<=2&&s.supportCount<=s.supportSlots?{supportCount:s.supportCount,supportSlots:s.supportSlots}:{}),
      eggProgressText:eggProgress!==null?'已记录 '+duration(s.eggMs)+' / 4小时':breedingActive?'繁育进度待核实':'有待领取的蛋',eggWait:int(s.eggWait)?s.eggWait:null};
  }
  function markup(){
    const body='<div id="pc-nursery-body"><p role="status">等待游戏实时状态</p></div>',support=root.PCG_NURSERY_SUPPORT_UI?.markup()||'';
    return root.PCG_NURSERY_TASK_UI?.markup(body,support)||body+support;
  }
  // 首屏概览只使用已读取的原生槽位和时钟，不另起预测或后台模拟。
  function overview(v){
    if(v.kind!=='ready')return '<span>'+escape(v.why||names[v.kind]||names.wait)+'</span>';
    const metric=(title,value,active=false)=>'<div class="pc-nursery-metric'+(active?' needs-attention':'')+'"><small>'+title+'</small><b>'+value+'</b></div>';
    return metric('待领蛋',v.eggWait??'待核实',v.eggWait>0)+metric('孵化就绪',v.clock?v.eggs.filter(e=>e.ready===true).length:'待核实',v.clock&&v.eggs.some(e=>e.ready===true))+
      metric('训练位',v.residents.length+'/'+v.slots)+metric('辅助位',int(v.supportCount)?v.supportCount+'/'+v.supportSlots:'待核实');
  }
  function meter(value,label){return value===null?'': '<progress max="100" value="'+value+'" aria-label="'+escape(label)+'"></progress>';}
  function render(v,expanded=null,rowKey=(kind,row,i)=>kind+':'+i){
    if(v.kind!=='ready')return '<p class="pc-nursery-message" role="status">'+escape(v.why||names[v.kind]||names.wait)+'</p>';

    const trainingText=m=>m.ditto?'孵蛋亲代':m.level>=100?'已满级':m.trainingState==='cap'&&m.trainingCap!==null?'当前上限 Lv.'+m.trainingCap:m.trainingState==='estimate'&&m.trainingEtaMs!==null?'预计满级 '+duration(m.trainingEtaMs):'满级时间待核实';
    const slotNo=i=>'<span class="pc-nursery-index">'+String(i+1).padStart(2,'0')+'</span>';
    const res=v.residents.map((m,i)=>'<article class="pc-nursery-slot training" data-pcg-key="'+rowKey('resident',m,i)+'">'+slotNo(i)+thumb(m.id,m.shiny)+'<div><b>'+escape(species(m.id))+(m.shiny?' <span class="pc-growth-shiny">✦</span>':'')+'</b><small>Lv.'+m.level+(m.target?' → '+m.target:'')+' · '+trainingText(m)+'</small>'+(!m.ditto?meter(Math.min(100,m.level),'当前等级（满级100）'):'')+'</div></article>');
    for(let i=res.length;i<v.slots;i++)res.push('<article class="pc-nursery-slot vacant">'+slotNo(i)+'<div><b>空余训练位</b></div></article>');
    const eggs=v.eggs.map((e,i)=>{
      const mins=Math.ceil(e.remaining/60000);
      const time=e.ready===true?'已就绪':e.ready===null?'待核实':Math.floor(mins/60)+':'+String(mins%60).padStart(2,'0');
      const text={shiny:'已确认闪光',ordinary:'已确认普通','predicted-shiny':'预测闪光','predicted-ordinary':'预测普通'}[e.shinyState]||'待游戏确认';
      const what=e.id?species(e.id):'蛋种待核实',art=e.id?thumb(e.id,e.shinyState==='shiny'):'';
      return '<article class="pc-nursery-slot incubation'+(e.ready?' ready':'')+'" role="button" tabindex="0" data-pcg-key="'+rowKey('egg',e,i)+'" data-egg-slot="'+i+'" aria-expanded="'+(!!expanded&&e.uid===expanded)+'" aria-label="蛋位 '+(i+1)+'" title="'+escape([what,text,'剩余 '+duration(e.remaining),e.detail].filter(Boolean).join(' · '))+'">'+(art||eggIcon)+'<b>'+escape(what)+'</b><small>'+escape(text)+'</small>'+(Object.hasOwn(e,'twin')?'<small>双胞胎 · '+escape({shiny:'闪光',ordinary:'普通','predicted-shiny':'预测闪光','predicted-ordinary':'预测普通'}[e.twin]||'待核实')+'</small>':'')+'<strong>'+time+'</strong>'+meter(e.progress,'孵化进度')+'</article>';
    });
    while(eggs.length<v.incubator)eggs.push('<article class="pc-nursery-slot vacant">空蛋位</article>');
    return '<h4>孵化器 '+v.eggs.length+' / '+v.incubator+'<span>已就绪 '+(v.clock?v.eggs.filter(e=>e.ready).length:'—')+'</span></h4>'+
      '<div class="pc-nursery-eggs">'+eggs.join('')+'</div>'+(expanded&&v.eggs.some(e=>e.uid===expanded)?'<p class="pc-nursery-slot-detail">'+escape(v.eggs.find(e=>e.uid===expanded).detail||'等待游戏确认')+'</p>':'')+
      (v.breedingActive||v.eggWait>0?'<div class="pc-nursery-egg-progress"><b>'+(v.breedingActive?'繁育进度':'待领取蛋')+'</b><small>'+(v.breedingActive?escape(v.eggProgressText)+(num(v.eggNeed)?' · 距下一蛋还差 '+duration(v.eggNeed)+' 基础进度':'')+(v.eggWait>0?' · 待领取 '+v.eggWait:''):v.eggWait+' 颗')+'</small>'+meter(v.eggProgress,'已记录繁育进度')+'</div>':'')+
      '<h4>当前训练 '+v.residents.length+' / '+v.slots+(int(v.supportCount)?'<span>辅助 '+v.supportCount+' / '+v.supportSlots+'</span>':'')+'</h4><div class="pc-nursery-grid">'+res.join('')+'</div>'+
      (v.clock?'':'<p class="pc-nursery-message">时钟未确认，孵化时间待核实。</p>');
  }
  function supportSummary(save,live){
    const helpers=save?.pension?.mons?.filter(r=>r.sup&&!r.lay);
    if(!Array.isArray(helpers)||!Number.isSafeInteger(live?.supportSlots)||helpers.length!==live.supportCount)return '祈愿预测';
    const labels=helpers.map(r=>species(r.mon?.id)+(r.mon?.shiny?' ✦':''));
    if(live.wishMode==='daily'&&live.clockSure===true&&int(live.gameTime)&&[...(save.mons||[]),...save.pension.mons.map(r=>r.mon)].some(m=>m?.id===385)){
      const date=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris'});
      const at=Math.max(save.wish?.at||0,save.pension.prep?.wishAt||0);
      if(int(at))labels.push(at&&date.format(at)===date.format(live.gameTime)?'祈愿已用 · 巴黎零点重置':'祈愿就绪');
    }
    if(!labels.length)return '辅助空位 '+live.supportSlots+' · 祈愿预测';
    // 仅在已核实构建/原生时钟下预估冷却；无需为了摘要加载原包。
    if(helpers.some(r=>r.mon?.id===385)&&live.clockSure===true&&int(live.gameTime)&&live.wishMode==='support'){
      const at=save.pension?.prep?.wishAt??0;if(int(at))labels.push(at+86400000<=live.gameTime?'祈愿就绪':'祈愿 '+duration(Math.min(86400000,at+86400000-live.gameTime)));
    }
    return labels.join(' · ');
  }
  function bind($,targetFor,breedingFor){
    const box=$('pc-nursery-body');let last='',lastAt=0,expanded=null,account=null,model=null;
    // 同种、同形态的两个个体也要保持各自的卡片。真实 UID 只在内存中映射，不写入展示 DOM。
    const keys=new Map();let sequence=0;
    const identity=(kind,row)=>kind+':'+row.uid;
    function rowKey(kind,row){const id=identity(kind,row);if(!keys.has(id))keys.set(id,kind+':'+(++sequence));return keys.get(id);}
    function draw(){
      if(model.kind==='ready'){
        const active=new Set([...model.residents.map(row=>identity('resident',row)),...model.eggs.map(row=>identity('egg',row))]);
        for(const id of keys.keys())if(!active.has(id))keys.delete(id);
      }
      const html=render(model,expanded,rowKey);if(html!==last){last=html;patch(box,html);}
    }
    function activate(e){
      const slot=e.target?.closest?.('[data-egg-slot]'),i=Number(slot?.dataset.eggSlot),egg=Number.isInteger(i)&&model?.eggs?.[i];
      if(!egg||!slot)return;expanded=expanded===egg.uid?null:egg.uid;draw();
      if(e.type==='keydown')box.querySelector?.('[data-egg-slot="'+i+'"]')?.focus();
    }
    if(box){box.onclick=activate;box.onkeydown=e=>{if(['Enter',' '].includes(e.key)&&e.target?.closest?.('[data-egg-slot]')){e.preventDefault();activate(e);}};}
    return {pulse(force=false){
      if(!box)return;const now=Date.now();
      if(!force&&now-lastAt<1000)return;lastAt=now;
      let s=null,scope=null,verifiedSave=null;
      try{
        const live=root.PCG_NATIVE_NAVIGATION?.read(),saved=root.PCG_SAVE.read();
        const local=root.PCG_BERRIES.scope(saved),current=root.PCG_BERRIES.scope(live);
        if(local&&local===current){scope=local;
          // 轻量原生命名空间使用明文训练器作用域，仅本地比对、不写入日志。
          const link=live.link;
          const nativeScope=live.trainer.since+':'+live.trainer.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
          s=root.PCG_NATIVE_NAVIGATION.nurseryStatus();scope=nativeScope;verifiedSave=live;
        }
      }catch{/* 等待新的原生数据 */}
      if(account!==scope){account=scope;expanded=null;keys.clear();}model=project(s,scope,Date.now(),targetFor,breedingFor);if(expanded&&!model.eggs.some(e=>e.uid===expanded))expanded=null;draw();const summary=$('pc-nursery-task-overview');if(summary&&summary!==box){const content=overview(model);if(summary.innerHTML!==content)summary.innerHTML=content;}const entry=$('pc-nursery-task-support-open')?.querySelector?.('span');if(entry){const text=supportSummary(verifiedSave,s);if(entry.textContent!==text){entry.textContent=text;entry.title=text;}}
    }};
  }
  function centerMarkup(berryPanel='<section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-growth-berry" hidden></section>',berryIcon=growthIcon('berry','<span class="pc-growth-icon" aria-hidden="true">◆</span>','pc-growth-icon berry')){
    return '<div class="pc-growth-tabs" role="tablist" aria-label="养成管理"><button type="button" id="pc-growth-nursery" role="tab" aria-selected="true" aria-controls="pc-growth-nursery-body" tabindex="0">'+eggIcon+'培育屋</button><button type="button" id="pc-growth-candy" role="tab" aria-selected="false" aria-controls="pc-growth-candy-body" tabindex="-1">'+candyIcon+'糖果培养</button><button type="button" id="pc-growth-nature" role="tab" aria-selected="false" aria-controls="pc-growth-nature-body" tabindex="-1">'+natureIcon+'性格预测</button><button type="button" id="pc-growth-berry" role="tab" aria-selected="false" aria-controls="pc-berry-panel" tabindex="-1">'+berryIcon+'果子管理</button><button type="button" id="pc-growth-ranking" role="tab" aria-selected="false" aria-controls="pc-growth-ranking-body" tabindex="-1">'+trophyIcon+'实力榜</button></div>'+
      '<div id="pc-growth-nursery-body" role="tabpanel" aria-labelledby="pc-growth-nursery">'+markup()+'</div>'+'<div id="pc-growth-candy-body" role="tabpanel" aria-labelledby="pc-growth-candy" hidden></div>'+'<div id="pc-growth-nature-body" role="tabpanel" aria-labelledby="pc-growth-nature" hidden></div>'+berryPanel+'<div id="pc-growth-ranking-body" role="tabpanel" aria-labelledby="pc-growth-ranking" hidden></div>';
  }
  // 只延后展示DOM。培育屋的后台托管及跨页核验仍由原执行器独立运行。
  function materialize($){
    for(const [name,api] of [['candy',root.PCG_CANDY_UI],['nature',root.PCG_NATURE_UI],['ranking',root.PCG_RANKING]]){
      const body=$('pc-growth-'+name+'-body');if(!body||body.dataset.materialized==='true'||!api?.markup)continue;
      body.innerHTML=api.markup();body.dataset.materialized='true';
    }
  }
  function centerBind($,options){
    const task=options?.task||(options&&root.PCG_NURSERY_TASK_UI?.bind($,options));
    const support=root.PCG_NURSERY_SUPPORT_UI?.bind($,task?.trainingFor,{context:task?.strategyContext,setAuto:task?.setSupportAuto,executor:options?.supportExecutor}),nursery=bind($,task?.targetFor,task?.breedingFor),ranking=root.PCG_RANKING?.bind($,()=>{
      const live=root.PCG_NATIVE_NAVIGATION?.read(),save=root.PCG_SAVE.read(),scope=root.PCG_BERRIES.scope(save);
      return scope&&(!root.PCG_NATIVE_NAVIGATION||scope===root.PCG_BERRIES.scope(live))?save:null;
    },options?.openNature);
    let current='nursery';const tabs=['nursery','candy','nature','berry','ranking'],scroll={nursery:0,candy:0,nature:0,berry:0,ranking:0};
    function pulse(force=false){if(current==='nursery'){nursery.pulse(force);support?.pulse();}else if(current==='ranking')ranking?.pulse();else if(current==='candy')options?.candy?.pulse(force);else if(current==='berry'&&force)options?.refreshBerry?.();}
    function choose(tab){
      const body=$('pc-body');
      if(tab!==current&&body)scroll[current]=body.scrollTop||0;
      const changed=tab!==current;current=tab;
      for(const name of tabs){
        const button=$('pc-growth-'+name);button.setAttribute('aria-selected',String(name===current));button.tabIndex=name===current?0:-1;
        $(name==='berry'?'pc-berry-panel':'pc-growth-'+name+'-body').hidden=name!==current;
      }
      if(changed&&body)body.scrollTop=scroll[current];
      // 只横移二级导航，避免原生详情直达性格/实力榜时激活项藏在可视区外。
      function reveal(){
        if(current!==tab)return;
        const active=$('pc-growth-'+current),nav=active?.parentElement;
        if(!nav||nav.scrollWidth<=nav.clientWidth||!active.getBoundingClientRect||!nav.getBoundingClientRect)return;
        const a=active.getBoundingClientRect(),n=nav.getBoundingClientRect(),left=n.left+(nav.clientLeft||0),right=left+nav.clientWidth;
        const delta=a.left<left?a.left-left-4:a.right>right?a.right-right+4:0;
        if(!delta)return;
        const x=Math.max(0,Math.min(nav.scrollWidth-nav.clientWidth,nav.scrollLeft+delta));
        if(typeof nav.scrollTo==='function')nav.scrollTo({left:x,behavior:'instant'});else nav.scrollLeft=x;
      }
      reveal();root.requestAnimationFrame?.(reveal);
    }
    for(const tab of tabs){const button=$('pc-growth-'+tab);button.onclick=()=>{choose(tab);pulse(true);};button.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=e.key==='Home'?0:e.key==='End'?tabs.length-1:(tabs.indexOf(tab)+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length,target=$('pc-growth-'+tabs[index]);target.onclick();target.focus?.({preventScroll:true});};}
    function focusRanking(target){
      if(!ranking?.locate)return false;
      choose('ranking');
      const ok=ranking.locate(target);
      if(ok!==true)pulse(true);
      return ok===true;
    }
    return {pulse,tick:()=>task?.tick(),focusRanking,showNature:()=>choose('nature'),show:tab=>{if(tabs.includes(tab)){choose(tab);pulse(true);}}};
  }
  const api={project,markup,render,overview,bind,centerMarkup,centerBind,materialize,duration,supportSummary};root.PCG_NURSERY_MONITOR=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
