// 只读原生培育状态，不预演蛋种、异色、随机值，也不调用原生初始化。
(function(root){
  'use strict';
  const uid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const int=n=>Number.isSafeInteger(n)&&n>=0;
  const num=n=>Number.isFinite(n)&&n>=0;
  const pct=(n,d)=>Math.max(0,Math.min(100,Math.trunc(100*n/d)));
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const species=id=>root.PC_DATA?.[id]?.n||'#'+id;
  const names={wait:'等待游戏实时状态',locked:'培育屋尚未解锁',ready:'实时培养状态'};
  function duration(ms){
    if(!num(ms))return '待核实';
    const m=Math.ceil(ms/60000);return m>=60?Math.floor(m/60)+'小时'+(m%60?' '+m%60+'分':''):m+'分钟';
  }
  function project(s,scope,now=Date.now()){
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
    const residents=mons.map(m=>({id:m.id,level:m.level,ditto:m.ditto,shiny:m.shiny===true,
      candyProgress:!m.ditto&&candyKnown&&num(m.candyMs)?pct(m.candyMs,s.candyGoalMs):null,
      candyRemaining:!m.ditto&&candyKnown&&num(m.candyMs)?Math.max(0,s.candyGoalMs-m.candyMs):null}));
    const incubating=eggs.map(e=>({ready:clock?s.gameTime>=e.hatchAt:null,
      remaining:clock?Math.max(0,e.hatchAt-s.gameTime):null,
      progress:clock&&e.hatchAt>e.laidAt?pct(s.gameTime-e.laidAt,e.hatchAt-e.laidAt):null}));
    const eggProgress=mons.some(m=>m.ditto)&&s.eggGoalMs===14400000&&num(s.eggMs)?pct(s.eggMs,s.eggGoalMs):null;
    return {kind:'ready',slots:s.slots,incubator:s.incubator,residents,eggs:incubating,clock,eggProgress,
      eggProgressText:eggProgress!==null?'已记录 '+duration(s.eggMs)+' / 4小时':'繁育组合待核实',eggWait:int(s.eggWait)?s.eggWait:null};
  }
  function markup(){return '<div class="pc-page-heading"><div><strong>培育屋</strong><p>训练位、糖果与孵化进度</p></div></div><div id="pc-nursery-body"><p role="status">等待游戏实时状态</p></div>'+(root.PCG_NURSERY_TASK_UI?.markup()||'');}
  function meter(value,label){return value===null?'': '<progress max="100" value="'+value+'" aria-label="'+escape(label)+'"></progress>';}
  function render(v){
    if(v.kind!=='ready')return '<p class="pc-nursery-message" role="status">'+escape(v.why||names[v.kind]||names.wait)+'</p>';
    const res=v.residents.map((m,i)=>'<article class="pc-nursery-slot"><span>'+String(i+1).padStart(2,'0')+'</span><div><b>'+escape(species(m.id))+(m.shiny?' ✦':'')+'</b><small>Lv.'+m.level+' · '+(m.ditto?'百变怪':m.candyRemaining===null?'糖果进度待核实':'已记录至下颗糖果 '+duration(m.candyRemaining))+'</small>'+meter(m.candyProgress,'糖果进度')+'</div></article>');
    for(let i=res.length;i<v.slots;i++)res.push('<article class="pc-nursery-slot vacant"><span>'+String(i+1).padStart(2,'0')+'</span><div><b>空余训练位</b></div></article>');
    const eggs=v.eggs.map((e,i)=>'<article class="pc-nursery-slot"><span>'+String(i+1).padStart(2,'0')+'</span><div><b>蛋位 '+(i+1)+'</b><small>'+ (e.ready===true?'已就绪':e.ready===null?'时钟待核实':'剩余 '+duration(e.remaining))+'</small>'+meter(e.progress,'孵化进度')+'</div></article>');
    for(let i=eggs.length;i<v.incubator;i++)eggs.push('<article class="pc-nursery-slot vacant"><span>'+String(i+1).padStart(2,'0')+'</span><div><b>空余孵化位</b></div></article>');
    return '<div class="pc-nursery-summary"><div><small>训练位</small><b>'+v.residents.length+' / '+v.slots+'</b></div><div><small>孵化位</small><b>'+v.eggs.length+' / '+v.incubator+'</b></div><div><small>已就绪</small><b>'+(v.clock?v.eggs.filter(e=>e.ready).length:'—')+'</b></div></div>'+
      '<h4>当前训练</h4><div class="pc-nursery-grid">'+res.join('')+'</div><h4>孵化器</h4><div class="pc-nursery-grid">'+eggs.join('')+'</div>'+
      '<div class="pc-nursery-egg-progress"><b>繁育进度</b><small>'+escape(v.eggProgressText)+(v.eggWait!==null&&v.eggWait>0?' · 待领取 '+v.eggWait:'')+'</small>'+meter(v.eggProgress,'已记录繁育进度')+'</div>'+
      '<p class="pc-nursery-message">糖果与繁育展示原生已记录进度；'+(v.clock?'孵化剩余使用游戏时间。':'时钟未确认，孵化时间待核实。')+'</p>';
  }
  function bind($){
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
      const html=render(project(s,scope,Date.now()));if(html!==last){last=html;box.innerHTML=html;}
    }};
  }
  function centerMarkup(){
    return '<div class="pc-growth-tabs" role="tablist"><button type="button" id="pc-growth-nursery" role="tab" aria-selected="true" aria-controls="pc-growth-nursery-body">培育屋</button><button type="button" id="pc-growth-ranking" role="tab" aria-selected="false" aria-controls="pc-growth-ranking-body">实力榜</button></div>'+
      '<div id="pc-growth-nursery-body" role="tabpanel" aria-labelledby="pc-growth-nursery">'+markup()+'</div><div id="pc-growth-ranking-body" role="tabpanel" aria-labelledby="pc-growth-ranking" hidden>'+(root.PCG_RANKING?.markup()||'')+'</div>';
  }
  function centerBind($,options){
    const nursery=bind($),ranking=root.PCG_RANKING?.bind($,()=>{
      const live=root.PCG_NATIVE_NAVIGATION?.read(),save=root.PCG_SAVE.read(),scope=root.PCG_BERRIES.scope(save);
      return scope&&(!root.PCG_NATIVE_NAVIGATION||scope===root.PCG_BERRIES.scope(live))?save:null;
    });
    const task=options&&root.PCG_NURSERY_TASK_UI?.bind($,options);let current='nursery';
    function pulse(force=false){if(current==='nursery')nursery.pulse(force);else ranking?.pulse();}
    for(const tab of ['nursery','ranking'])$('pc-growth-'+tab).onclick=()=>{
      current=tab;
      for(const name of ['nursery','ranking']){
        $('pc-growth-'+name).setAttribute('aria-selected',String(name===current));
        $('pc-growth-'+name+'-body').hidden=name!==current;
      }
      pulse(true);
    };
    return {pulse,tick:()=>task?.tick()};
  }
  const api={project,markup,render,bind,centerMarkup,centerBind,duration};root.PCG_NURSERY_MONITOR=api;if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='undefined'?globalThis:window);
