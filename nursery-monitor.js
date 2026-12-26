// 只读原生培育状态，不预演蛋种、异色、随机值，也不调用原生初始化。
(function(root){
  'use strict';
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
  const natureIcon=growthIcon('nature','<span class="pc-growth-icon nature" aria-hidden="true">✦</span>','pc-growth-icon nature');
  const names={wait:'等待游戏实时状态',locked:'培育屋尚未解锁',ready:'实时培养状态'};
  function duration(ms){
    if(!num(ms))return '待核实';
    const m=Math.ceil(ms/60000);return m>=1440?Math.floor(m/1440)+'天'+(Math.floor(m%1440/60)?' '+Math.floor(m%1440/60)+'小时':''):m>=60?Math.floor(m/60)+'小时'+(m%60?' '+m%60+'分':''):m+'分钟';
  }
  function project(s,scope,now=Date.now(),targetFor){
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
    const residents=mons.map(m=>({id:m.id,level:m.level,target:targetFor?.(scope,m.uid),ditto:m.ditto,shiny:m.shiny===true,
      trainingState:['estimate','max','cap','ditto','unknown'].includes(m.trainingState)?m.trainingState:'unknown',
      trainingEtaMs:clock&&num(m.trainingEtaMs)?m.trainingEtaMs:null,trainingCap:int(m.trainingCap)&&m.trainingCap<=100?m.trainingCap:null,
      candyProgress:!m.ditto&&candyKnown&&num(m.candyMs)?pct(m.candyMs,s.candyGoalMs):null,
      candyRemaining:!m.ditto&&candyKnown&&num(m.candyMs)?Math.max(0,s.candyGoalMs-m.candyMs):null}));
    const incubating=eggs.map(e=>({ready:clock?s.gameTime>=e.hatchAt:null,
      remaining:clock?Math.max(0,e.hatchAt-s.gameTime):null,
      progress:clock&&e.hatchAt>e.laidAt?pct(s.gameTime-e.laidAt,e.hatchAt-e.laidAt):null}));
    const breedingActive=s.breedingActive===true;
    const eggProgress=breedingActive&&s.eggGoalMs===14400000&&num(s.eggMs)?pct(s.eggMs,s.eggGoalMs):null;
    return {kind:'ready',slots:s.slots,incubator:s.incubator,residents,eggs:incubating,clock,breedingActive,eggProgress,
      eggProgressText:eggProgress!==null?'已记录 '+duration(s.eggMs)+' / 4小时':breedingActive?'繁育进度待核实':'有待领取的蛋',eggWait:int(s.eggWait)?s.eggWait:null};
  }
  function markup(){
    const body='<div id="pc-nursery-body"><p role="status">等待游戏实时状态</p></div>';
    return root.PCG_NURSERY_TASK_UI?.markup(body)||body;
  }
  function meter(value,label){return value===null?'': '<progress max="100" value="'+value+'" aria-label="'+escape(label)+'"></progress>';}
  function render(v){
    if(v.kind!=='ready')return '<p class="pc-nursery-message" role="status">'+escape(v.why||names[v.kind]||names.wait)+'</p>';

    const trainingText=m=>m.ditto?'孵蛋亲代':m.level>=100?'已满级':m.trainingState==='cap'&&m.trainingCap!==null?'当前上限 Lv.'+m.trainingCap:m.trainingState==='estimate'&&m.trainingEtaMs!==null?'预计满级 '+duration(m.trainingEtaMs):'满级时间待核实';
    const slotNo=i=>'<span class="pc-nursery-index">'+String(i+1).padStart(2,'0')+'</span>';
    const res=v.residents.map((m,i)=>'<article class="pc-nursery-slot training">'+slotNo(i)+thumb(m.id,m.shiny)+'<div><b>'+escape(species(m.id))+(m.shiny?' <span class="pc-growth-shiny">✦</span>':'')+'</b><small>Lv.'+m.level+(m.target?' → '+m.target:'')+' · '+trainingText(m)+'</small>'+(!m.ditto?meter(Math.min(100,m.level),'当前等级（满级100）'):'')+'</div></article>');
    for(let i=res.length;i<v.slots;i++)res.push('<article class="pc-nursery-slot vacant">'+slotNo(i)+'<div><b>空余训练位</b></div></article>');
    const eggs=v.eggs.map((e,i)=>{
      const mins=Math.ceil(e.remaining/60000);
      const time=e.ready===true?'已就绪':e.ready===null?'待核实':Math.floor(mins/60)+':'+String(mins%60).padStart(2,'0');
      return '<article class="pc-nursery-slot incubation'+(e.ready?' ready':'')+'" aria-label="蛋位 '+(i+1)+'" title="剩余 '+duration(e.remaining)+'">'+eggIcon+'<b>'+time+'</b>'+meter(e.progress,'孵化进度')+'</article>';
    });
    while(eggs.length<v.incubator)eggs.push('<article class="pc-nursery-slot vacant">空蛋位</article>');
    return '<h4>当前训练 '+v.residents.length+' / '+v.slots+'</h4><div class="pc-nursery-grid">'+res.join('')+'</div>'+
      '<h4>孵化器 '+v.eggs.length+' / '+v.incubator+'<span>已就绪 '+(v.clock?v.eggs.filter(e=>e.ready).length:'—')+'</span></h4>'+
      '<div class="pc-nursery-eggs">'+eggs.join('')+'</div>'+
      (v.breedingActive||v.eggWait>0?'<div class="pc-nursery-egg-progress"><b>'+(v.breedingActive?'繁育进度':'待领取蛋')+'</b><small>'+(v.breedingActive?escape(v.eggProgressText)+(v.eggWait>0?' · 待领取 '+v.eggWait:''):v.eggWait+' 颗')+'</small>'+meter(v.eggProgress,'已记录繁育进度')+'</div>':'')+
      (v.clock?'':'<p class="pc-nursery-message">时钟未确认，孵化时间待核实。</p>');
  }
  function bind($,targetFor){
    const box=$('pc-nursery-body');let last='',lastAt=0;
    return {pulse(force=false){
      if(!box)return;const now=Date.now();
      if(!force&&now-lastAt<1000)return;lastAt=now;
      let s=null,scope=null;
      try{
        const live=root.PCG_NATIVE_NAVIGATION?.read(),saved=root.PCG_SAVE.read();
        const local=root.PCG_BERRIES.scope(saved),current=root.PCG_BERRIES.scope(live);
        if(local&&local===current){scope=local;
          // 轻量原生命名空间使用明文训练器作用域，仅本地比对、不写入日志。
          const link=live.link;
          const nativeScope=live.trainer.since+':'+live.trainer.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
          s=root.PCG_NATIVE_NAVIGATION.nurseryStatus();scope=nativeScope;
        }
      }catch{/* 等待新的原生数据 */}
      const html=render(project(s,scope,Date.now(),targetFor));if(html!==last){last=html;box.innerHTML=html;}
    }};
  }
  function centerMarkup(berryPanel='',berryIcon=''){
    return '<div class="pc-growth-tabs" role="tablist" aria-label="养成管理"><button type="button" id="pc-growth-nursery" role="tab" aria-selected="true" aria-controls="pc-growth-nursery-body">'+eggIcon+'培育屋</button><button type="button" id="pc-growth-berry" role="tab" aria-selected="false" aria-controls="pc-berry-panel">'+berryIcon+'果子管理</button><button type="button" id="pc-growth-nature" role="tab" aria-selected="false" aria-controls="pc-growth-nature-body">'+natureIcon+'性格预测</button><button type="button" id="pc-growth-ranking" role="tab" aria-selected="false" aria-controls="pc-growth-ranking-body">'+trophyIcon+'实力榜</button></div>'+
      '<div id="pc-growth-nursery-body" role="tabpanel" aria-labelledby="pc-growth-nursery">'+markup()+'</div>'+(berryPanel||'<section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-growth-berry" hidden></section>')+'<div id="pc-growth-nature-body" role="tabpanel" aria-labelledby="pc-growth-nature" hidden>'+(root.PCG_NATURE_UI?.markup()||'<p>性格预测待加载</p>')+'</div><div id="pc-growth-ranking-body" role="tabpanel" aria-labelledby="pc-growth-ranking" hidden>'+(root.PCG_RANKING?.markup()||'')+'</div>';
  }
  function centerBind($,options){
    const nursery=bind($,options?.task?.targetFor),ranking=root.PCG_RANKING?.bind($,()=>{
      const live=root.PCG_NATIVE_NAVIGATION?.read(),save=root.PCG_SAVE.read(),scope=root.PCG_BERRIES.scope(save);
      return scope&&(!root.PCG_NATIVE_NAVIGATION||scope===root.PCG_BERRIES.scope(live))?save:null;
    });
    const task=options?.task||(options&&root.PCG_NURSERY_TASK_UI?.bind($,options));let current='nursery';const scroll={nursery:0,berry:0,nature:0,ranking:0};
    function pulse(force=false){if(current==='nursery')nursery.pulse(force);else if(current==='ranking')ranking?.pulse();}
    function choose(tab){
      const body=$('pc-body');
      if(tab!==current&&body)scroll[current]=body.scrollTop||0;
      const changed=tab!==current;current=tab;
      for(const name of ['nursery','berry','nature','ranking']){
        $('pc-growth-'+name).setAttribute('aria-selected',String(name===current));
        $(name==='berry'?'pc-berry-panel':'pc-growth-'+name+'-body').hidden=name!==current;
      }
      if(changed&&body)body.scrollTop=scroll[current];
    }
    for(const tab of ['nursery','berry','nature','ranking'])$('pc-growth-'+tab).onclick=()=>{choose(tab);pulse(true);};
    function focusRanking(target){
      if(!ranking?.locate)return false;
      choose('ranking');
      const ok=ranking.locate(target);
      if(ok!==true)pulse(true);
      return ok===true;
    }
    return {pulse,tick:()=>task?.tick(),focusRanking};
  }
  const api={project,markup,render,bind,centerMarkup,centerBind,duration};root.PCG_NURSERY_MONITOR=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
