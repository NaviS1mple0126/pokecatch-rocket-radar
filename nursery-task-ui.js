// 用户显式选择名单、等级及收蛋授权；同账号已授权的托管可在刷新后恢复。
(function(root){
  'use strict';
  const validUid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n || (Number.isSafeInteger(id)?'#'+id:'待核实');

  const PAGE=60, FETCH=100, MAX_INVENTORY=20000;
  const member=m=>m&&validUid(m.uid)&&Number.isSafeInteger(m.id)&&m.id>0&&Number.isSafeInteger(m.level)&&m.level>=1&&m.level<=100&&
    typeof m.shiny==='boolean'&&typeof m.ditto==='boolean'&&['pc','team','nursery','underground'].includes(m.location)&&typeof m.eligible==='boolean'&&
    [true,false,null].includes(m.breedingEligible);
  const configurable=m=>member(m)&&(['pc','nursery'].includes(m.location)?m.eligible===true:m.eligible===false);
  const rarityNames={common:'常见',uncommon:'少见',rare:'稀有',legendary:'传说',unique:'独特',mega:'至高'};
  const tier=(m,isParent=false)=>{const t=isParent&&Object.prototype.hasOwnProperty.call(rarityNames,m?.eggRarity)?m.eggRarity:m?.rarity;return Object.prototype.hasOwnProperty.call(rarityNames,t)?t:'unknown';};
  const validMarket=m=>m?.eggReference==='usual-species'&&Number.isSafeInteger(m?.eggSpecies)&&m.eggSpecies>0&&Number.isFinite(m.marketValue)&&m.marketValue>0;
  const location=m=>m.location==='nursery'?'培育中':m.location==='team'?'队伍 · 需先离队':m.location==='underground'?'地下通道 · 等待返回':'电脑';
  function filterMembers(rows,{query='',shiny='all',levels='all',rarity='all',market='level',isParent=false,listed=[],parents=[]}={}){
    const q=String(query).trim().normalize('NFKC').toLowerCase(),existing=new Set(listed.map(m=>m.uid)),hasDitto=parents.some(m=>!m.autoDitto&&!m.retireOnly&&(m.ditto===true||rows.some(r=>r.uid===m.uid&&r.ditto)));
    const filtered=rows.filter(m=>configurable(m)&&!existing.has(m.uid)&&
      (isParent?(m.ditto?!hasDitto:m.breedingEligible===true&&m.familyState!=='full'):!m.ditto)&&
      (shiny==='all'||m.shiny===(shiny==='shiny'))&&
      (levels==='all'||(levels==='max'?m.level===100:levels==='ranked'?m.level<100&&Number.isSafeInteger(m.rank)&&m.rank>0:m.level<100))&&
      (rarity==='all'||(rarity==='other'?!['common','uncommon','rare'].includes(tier(m,isParent)):tier(m,isParent)===rarity))&&
      (!q||name(m.id).normalize('NFKC').toLowerCase().includes(q)||String(m.id).includes(q)||
        isParent&&Number.isSafeInteger(m.eggSpecies)&&(name(m.eggSpecies).normalize('NFKC').toLowerCase().includes(q)||String(m.eggSpecies).includes(q))));
    const regular=(a,b)=>(isParent?Number(b.ditto)-Number(a.ditto):0)||a.level-b.level||a.id-b.id||a.uid.localeCompare(b.uid);
    if(!isParent||!['market','top5'].includes(market))return filtered.sort(regular);
    filtered.sort((a,b)=>Number(validMarket(b))-Number(validMarket(a))||
      (validMarket(a)&&validMarket(b)?b.marketValue-a.marketValue:0)||regular(a,b));
    if(market==='top5'){
      const eggs=new Set();
      for(const row of filtered)if(validMarket(row)&&eggs.size<5)eggs.add(row.eggSpecies);
      // 一蛋种可对应多只实际拥有的亲代，保留选择权，不替玩家选个体。
      return filtered.filter(row=>validMarket(row)&&eggs.has(row.eggSpecies));
    }
    return filtered;
  }
  function filters(prefix,kind,training=false){return '<div class="pc-nursery-filters'+(training?'':' pc-nursery-filters-parent')+'"><input id="pc-nursery-task-'+prefix+'search" type="search" autocomplete="off" placeholder="搜索名称 / 编号" aria-label="搜索'+kind+'名称或编号">'+
    '<select id="pc-nursery-task-'+prefix+'shiny" aria-label="'+kind+'异色筛选"><option value="all">全部</option><option value="shiny"'+(training?' selected':'')+'>异色</option><option value="normal">非异色</option></select>'+
    '<select id="pc-nursery-task-'+prefix+'levels" aria-label="'+kind+'等级筛选"><option value="all">全部等级</option><option value="unfinished">未满级</option>'+(training?'<option value="ranked" selected>已升阶未满级</option>':'')+'<option value="max">已满级</option></select>'+
    (training?'':'<select id="pc-nursery-task-parent-rarity" aria-label="蛋种稀有度筛选" title="优先按可核实的普通蛋种稀有度筛选，无蛋种记录时显示亲代本身稀有度"><option value="all">全部稀有度</option><option value="common">常见</option><option value="uncommon">少见</option><option value="rare">稀有</option><option value="other">其他/未知</option></select>')+'</div>';}
  function pages(prefix){return '<div class="pc-nursery-picker-pages"><span id="pc-nursery-task-'+prefix+'result-count" role="status">读取库存中</span><button type="button" id="pc-nursery-task-'+prefix+'prev" aria-label="上一页">‹</button><button type="button" id="pc-nursery-task-'+prefix+'next" aria-label="下一页">›</button></div>';}

  const feedKinds=[['berry-oran','橙橙果',5],['berry-pecha','桃桃果',15],['berry-sitrus','文柚果',30]];
  const normalizeFeed=f=>root.PCG_NURSERY_FEED?.normalize?.(f)||{enabled:false,fruits:{},fullOnly:false};
  const feedMarkup=()=>'<label class="pc-label pc-nursery-feed-toggle"><input id="pc-nursery-task-feed-enable" type="checkbox">自动喂果产蛋</label>'+
    '<div id="pc-nursery-task-feed-options" class="pc-nursery-feed-options" hidden>'+feedKinds.map(([key,name,mins])=>
      '<div class="pc-nursery-feed-fruit"><label><input id="pc-nursery-task-feed-'+key+'" type="checkbox"> '+(root.PCG_MON_VISUALS?.gameIcon?.(key,'','pc-nursery-item-icon')||'')+'<b>'+name+'</b><small>+'+mins+' 分</small></label><span id="pc-nursery-task-stock-'+key+'">—</span><label class="pc-nursery-feed-reserve">保留 <input id="pc-nursery-task-reserve-'+key+'" type="number" min="0" max="999999" value="0" aria-label="'+name+'最低保留"></label></div>'
    ).join('')+'<small id="pc-nursery-task-feed-hint">有空蛋位且亲代就位时喂果，保留库存不动。</small></div>'+
    '<label class="pc-label pc-nursery-feed-toggle"><input id="pc-nursery-task-belue-enable" type="checkbox">自动喂靛莓果（蛋异色 ×2）</label>'+
    '<div id="pc-nursery-task-belue-options" class="pc-nursery-feed-options" hidden><div class="pc-nursery-feed-fruit"><span id="pc-nursery-task-belue-status">等待读取</span><label class="pc-nursery-feed-reserve">保留 <input id="pc-nursery-task-belue-reserve" type="number" min="0" max="999999" value="0" aria-label="靛莓果最低保留"></label></div><small>每枚蛋用 1 颗，有预存时不重复喂。</small></div>';
  function markup(){return `<section class="pc-nursery-task" aria-label="培育屋自动轮换"><div class="pc-nursery-master pc-nursery-task-actions"><button type="button" id="pc-nursery-task-start" role="switch" aria-label="自动托管" aria-checked="false">自动托管 · 关</button><b id="pc-nursery-task-state" role="status">未开启</b></div>
    <div class="pc-nursery-streams"><span>训练 <b id="pc-nursery-task-training-state">未开启</b></span><span>繁育 <b id="pc-nursery-task-breeding-state">未开启</b></span><span>收蛋 <b id="pc-nursery-task-collection-state">未开启</b></span></div>
    <label class="pc-label">轮换方式 <select id="pc-nursery-task-mode"><option value="auto">自动（有蛋位繁育，满位训练）</option><option value="train">仅训练名单</option><option value="breed">仅繁育名单</option></select></label>
    <h5>要训练 <span id="pc-nursery-task-train-count">0</span></h5>${filters('train-','训练',true)}<div class="pc-nursery-task-select"><select id="pc-nursery-task-target" aria-label="选择训练个体"><option value="">正在读取库存</option></select><label>目标等级 <input type="number" id="pc-nursery-task-level" min="1" max="100" value="100"></label><button type="button" id="pc-nursery-task-add">加入</button></div>
    ${pages('train-')}<div id="pc-nursery-task-queue"></div>
    <h5>蛋亲代（按顺序） <span id="pc-nursery-task-parent-count">0</span></h5>${filters('parent-','蛋亲代')}<div class="pc-nursery-market-controls"><select id="pc-nursery-task-parent-market" aria-label="蛋亲代市场价值排行"><option value="level">按等级排序</option><option value="market">市场价值优先</option><option value="top5">库存热门前5</option></select><small>常规蛋种参考价值</small></div><div class="pc-nursery-task-select pc-nursery-parent-select"><select id="pc-nursery-task-parent-target" aria-label="选择百变怪或可繁育亲代"><option value="">正在读取库存</option></select><button type="button" id="pc-nursery-task-parent-add">加入</button></div>${pages('parent-')}<div id="pc-nursery-task-parents"></div>
    <label class="pc-label"><input id="pc-nursery-task-collect" type="checkbox">自动收蛋（所有）</label><small class="pc-nursery-collect-note">跳过会转成经验的异色重复蛋</small>
    ${feedMarkup()}
    <small id="pc-nursery-task-auto-ditto-note">自动百变怪 · 异色优先（开始托管时确定，手选优先）</small>
    <div id="pc-nursery-task-recovery" class="pc-nursery-recovery" hidden>
      <b id="pc-nursery-task-recovery-title">上次操作保护</b><small id="pc-nursery-task-recovery-detail"></small>
      <label id="pc-nursery-task-recovery-confirm"><input id="pc-nursery-task-recovery-ack" type="checkbox">我已在游戏内核对上次结果</label>
      <button type="button" id="pc-nursery-task-recovery-release">确认解除并保持暂停</button>
    </div>
    <p id="pc-nursery-task-message" role="status">等待读取库存</p><small>自动模式蛋位已满且无待训练成员时取回当前成员。临近闪点优先抓闪；取回会重置本轮培养计数。</small></section>`;}
  function clean(rows){
    if(!Array.isArray(rows))return [];
    const list=rows.slice(0,128).filter(x=>x&&validUid(x.uid)&&Number.isSafeInteger(x.target)&&x.target>=1&&x.target<=100);
    const unique=new Map();for(const x of list)unique.set(x.uid,{uid:x.uid,target:x.target,id:Number.isSafeInteger(x.id)?x.id:null,shiny:x.shiny===true,...(x.retireOnly===true?{retireOnly:true}:{})});return [...unique.values()];
  }
  function cleanParents(rows){
    if(!Array.isArray(rows))return [];
    const unique=new Map();for(const x of rows.slice(0,128))if(x&&validUid(x.uid))unique.set(x.uid,{uid:x.uid,id:Number.isSafeInteger(x.id)?x.id:null,shiny:x.shiny===true,ditto:x.ditto===true,...(x.autoDitto===true?{autoDitto:true}:{}),...(x.manualDitto===true?{manualDitto:true}:{}),...(x.retireOnly===true?{retireOnly:true}:{})});
    return [...unique.values()];
  }
  function cleanConfig(value){
    if(Array.isArray(value))return {queue:clean(value),parents:[],mode:'train',feed:normalizeFeed(null)};
    const queue=clean(value?.queue),parents=cleanParents(value?.parents),mode=['auto','train','breed'].includes(value?.mode)?value.mode:'auto';
    return {queue,parents,mode,feed:normalizeFeed(value?.feed),...(typeof value?.collectEggs==='boolean'?{collectEggs:value.collectEggs}:{})};
  }
  function bind($,options){
    const get=k=>$('pc-nursery-task-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    let scope='',queue=[],parents=[],mode='auto',feed=normalizeFeed(null),loaded=false,loadedData=false,revision=0,view=null,lastOptions='',lastRows='',lastParentOptions='',lastParents='',message='等待读取库存',write=Promise.resolve(),latest=0,restore=null,transitioning=false,recovery=null,needsDiagnosis=false,recoveryAt=0,autoRestart=false,collectReady=false,collectPreference=false;

    let inventory=new Map(),scan=null,inventoryAt=0,inventoryReady=false,inventoryError=false,inventoryUnlocked=null,visibleIds={train:new Set(),parent:new Set()};
    const picker={train:{prefix:'train-',target:'target',page:0},parent:{prefix:'parent-',target:'parent-target',page:0}};
    function resetInventory(){
      inventory=new Map();scan=null;inventoryAt=0;inventoryReady=false;inventoryError=false;inventoryUnlocked=null;visibleIds={train:new Set(),parent:new Set()};
      for(const [key,p] of Object.entries(picker)){p.page=0;get(p.prefix+'search').value='';get(p.prefix+'shiny').value=key==='train'?'shiny':'all';get(p.prefix+'levels').value=key==='train'?'ranked':'all';get(p.target).value='';}get('parent-rarity').value='all';get('parent-market').value='level';
    }
    function advanceInventory(now){
      if(!scope||typeof native.nurseryInventory!=='function'){inventoryError=true;return;}
      if(!scan){
        if(inventoryAt&&now-inventoryAt<8000)return;
        scan={rows:new Map(),offset:0,total:null};inventoryError=false;
      }
      // 每次最多三页，避免较大电脑库存锁住游戏主线程。
      for(let batch=0;batch<3&&scan;batch++){
        let page;try{page=native.nurseryInventory({offset:scan.offset,limit:FETCH});}catch{/* 等待新的完整库存 */}
        if(page?.scope!==scope||page.complete!==true||!Array.isArray(page.rows)||page.rows.length>FETCH||
           !Number.isSafeInteger(page.total)||page.total<0||page.total>MAX_INVENTORY||page.offset!==scan.offset||
           (scan.total!==null&&scan.total!==page.total)||page.rows.some(m=>!member(m)||scan.rows.has(m.uid))||
           new Set(page.rows.map(m=>m.uid)).size!==page.rows.length){
          scan=null;inventoryError=true;inventoryAt=now;return;
        }
        scan.total=page.total;inventoryUnlocked=typeof page.unlocked==='boolean'?page.unlocked:null;
        for(const m of page.rows)scan.rows.set(m.uid,m);
        if(!inventoryReady)inventory=new Map(scan.rows);
        const n=page.nextOffset;
        if(n===null||n===undefined){
          if(scan.rows.size!==scan.total){scan=null;inventoryError=true;inventoryAt=now;return;}
          inventory=scan.rows;scan=null;inventoryReady=true;inventoryAt=now;if(message==='等待读取库存')message='可直接配置名单';return;
        }
        if(!Number.isSafeInteger(n)||n!==scan.offset+page.rows.length||n<=scan.offset||n>=scan.total){
          scan=null;inventoryError=true;inventoryAt=now;return;
        }
        scan.offset=n;
      }
    }
    function freshMember(uid,kind){
      if(!validUid(uid)||!visibleIds[kind].has(uid)||typeof native.nurseryInventory!=='function')return null;
      try{
        const q=native.nurseryInventory({offset:0,limit:1,uids:[uid]});
        const m=q?.scope===scope&&q.complete===true&&q.rows?.length===1&&q.rows[0].uid===uid?q.rows[0]:null;
        if(configurable(m))return m;
      }catch{/* 不用过期库存授权 */}
      message='该成员状态已变化，请重新选择';inventoryAt=0;scan=null;renderStatus();return null;
    }
    const key=()=>scope?'pcg.nursery.queue.v1.'+String(root.PCG_ROAD_SHINY.hash(scope)):'';
    const journal=root.PCG_NURSERY_RESUME.create(storage,s=>'pcg.nursery.session.v2.'+String(root.PCG_ROAD_SHINY.hash(s)));
    const executor=root.PCG_NURSERY_EXECUTOR.create({doc:root.document,read:(ids,collect,feeding)=>native.nurseryCycle(ids,collect,feeding),guard:options.guard,lock:options.lock,unlock:options.unlock,journal,
      arm:(s,q,c,p,m,f)=>native.nurseryArm(s,q,c,p,m,f),disarm:g=>native.nurseryDisarm(g),returnResident:(i,t,g)=>native.nurseryReturn(i,t,g),addResident:(i,g)=>native.nurseryAdd(i,g),eggAction:(i,g)=>native.nurseryEggAction(i,g),feedAction:(i,g)=>native.nurseryFeed(i,g),dismissResult:(i,g)=>native.nurseryDismiss(i,g),
      status:s=>{message=s.text;if(s.phase==='stopped')needsDiagnosis=true;renderStatus();}});
    const ids=()=>[...new Set([...queue,...parents].map(q=>q.uid))];
    const busy=()=>transitioning||!!restore?.active||autoRestart||executor.phase==='armed'||executor.pending;
    const editingBlocked=()=>transitioning||!!restore?.pending||executor.pending||!!recovery;
    const pendingIds=rec=>{
      const i=rec?.pending?.intent;
      return [...new Set([i?.uid,i?.replacement,...(i?.residentUids||[])].filter(validUid))];
    };
    function describePending(rec){
      const i=rec?.pending?.intent;if(!i)return '上次操作记录无法解析';
      if(i.kind==='feed'){if(i.berry==='belue-berry')return '靛莓果消耗和预存数量';const fruit=feedKinds.find(x=>x[0]===i.berry)?.[1];return '催产果消耗'+(fruit?' · '+fruit:'');}
      if(i.kind==='resolve')return '确认已就绪蛋的结果';
      if(i.kind==='collect')return '收取已就绪蛋';
      const m=[...(view?.residents||[]),...(view?.candidates||[]),...inventory.values(),...queue,...parents].find(x=>x.uid===i.uid);
      const id=i.speciesId??m?.id;return (i.kind==='add'?'入驻培育屋':i.kind==='remove'?'取回培育成员':'上次操作')+(Number.isSafeInteger(id)&&id>0?' · '+name(id):' · 个体待核实');
    }
    function setRecovery(next){
      if(recovery?.token!==next?.token||recovery?.kind!==next?.kind)get('recovery-ack').checked=false;
      recovery=next;
    }
    function renderRecovery(){
      const r=recovery;get('recovery').hidden=!r;if(!r)return;
      const manual=r.kind==='pending'||r.kind==='corrupt';
      get('recovery-title').textContent=r.kind==='pending'?('上次操作待核实 · '+describePending(r.record)):
        r.kind==='corrupt'?'本账号授权记录损坏':r.kind==='foreign'?'记录账号无法确认':'授权存储暂不可用';
      get('recovery-detail').textContent=manual?'请核对游戏结果，确认后解除保护；不会补做，需重新开始托管。':
        r.kind==='foreign'?'账号不一致，未修改记录。':'记录暂不可用，请稍后再试。';
      get('recovery-confirm').hidden=!manual;get('recovery-release').hidden=!manual;
      get('recovery-ack').disabled=transitioning;get('recovery-release').disabled=!manual||!r.token||!get('recovery-ack').checked||
        transitioning||!loaded||executor.pending||executor.phase==='armed'||!canRestore(view);
    }
    function renderStatus(){const state=executor;
      // 会话授权与实际动作分开：已启用但遇到安全门槛时显示当前真正阻塞项。
      const waiting=restore?.active?gateReason(view,!!restore.pending,eggPending(restore)):state.phase==='armed'&&!state.pending&&
        /^(后台监测中|已启用|已恢复上次)/.test(message)?gateReason(view,true,get('collect').checked&&view?.eggs?.some(e=>e.ready===true)):'';
      const active=state.enabled||!!restore?.active||autoRestart;
      const toggle=get('start');toggle.textContent=active?'自动托管 · 开':'自动托管 · 关';toggle.setAttribute('aria-checked',String(active));
      toggle.disabled=!active&&(!collectReady||!loaded||!scope||view?.scope!==scope||inventoryUnlocked===false||busy()||!!recovery);
      const train=queue.filter(m=>!m.retireOnly),breed=parents.filter(m=>!m.retireOnly&&!m.ditto);
      const live=view?.scope===scope&&view?.snapshotComplete===true&&Array.isArray(view.residents)&&Array.isArray(view.candidates),res=live?view.residents:[],pc=live?view.candidates:[];
      const rows=new Map(active?[...pc,...res].map(m=>[m.uid,m]):[]), seated=new Set(res.map(m=>m.uid));
      const working=state.phase==='armed'&&live;
      const pending=state.pending,kind=state.pendingKind,workMode=state.pendingMode;
      const training=mode==='breed'?'未开启':!active?'未开启':!train.length?'等待条件':working&&train.every(q=>rows.get(q.uid)?.level>=q.target)&&!train.some(q=>seated.has(q.uid))?'已完成':
        working&&(pending&&workMode==='train'||train.some(q=>seated.has(q.uid)&&rows.get(q.uid).level<q.target))?'运行中':'等待条件';
      const breeding=mode==='train'||!active?'未开启':!breed.length?'等待条件':working&&breed.every(q=>rows.get(q.uid)?.familyState==='full')?'已完成':
        working&&(pending&&workMode==='breed'||res.length===2&&res.some(m=>m.ditto&&parents.some(q=>q.uid===m.uid&&!q.retireOnly))&&breed.some(q=>seated.has(q.uid)&&rows.get(q.uid).breedingEligible===true&&rows.get(q.uid).familyState!=='full')&&view.eggs?.length<view.eggCap)?'运行中':'等待条件';
      const collection=!collectPreference||!active?'未开启':pending&&['collect','resolve'].includes(kind)?'运行中':'等待条件';
      get('training-state').textContent=training;get('breeding-state').textContent=breeding;get('collection-state').textContent=collection;
      const streams=[...(train.length&&mode!=='breed'?[training]:[]),...(breed.length&&mode!=='train'?[breeding]:[]),...(collectPreference?[collection]:[])];
      get('state').textContent=recovery?'待核实':!active?'未开启':pending||streams.includes('运行中')?'运行中':streams.length&&streams.every(s=>s==='已完成')?'已完成':'等待条件';
      const empty=active&&!queue.length&&!parents.length&&!collectPreference;
      get('training-state').title=!train.length?'尚未添加训练成员':training==='已完成'?'名单内成员均已达到目标等级':'';
      get('breeding-state').title=!breed.length?'尚未添加亲代':breeding==='已完成'?'名单内亲代家族均已满':'';
      get('collection-state').title=!collectPreference?'未勾选自动收蛋':collection==='等待条件'?'只收已就绪且允许收取的蛋':'';
      get('message').textContent=pending?message+' · 本次核实结束后可修改':empty?'暂无任务，添加名单或开启收蛋后自动继续':get('state').textContent==='已完成'?'当前名单目标已完成，保留托管等待新任务':waiting?(restore?.active?'等待接管：':'等待：')+waiting:message;
      get('collect').disabled=!collectReady||editingBlocked();get('add').disabled=!loaded||!scope||editingBlocked()||!visibleIds.train.size;get('parent-add').disabled=!loaded||!scope||editingBlocked()||!visibleIds.parent.size;get('mode').disabled=editingBlocked();
      for(const p of Object.values(picker))for(const suffix of ['search','shiny','levels'])get(p.prefix+suffix).disabled=false;get('parent-rarity').disabled=false;get('parent-market').disabled=false;renderRecovery();
    }

    function renderFeed(){
      get('feed-enable').checked=feed.enabled;get('feed-enable').disabled=editingBlocked();get('feed-options').hidden=!feed.enabled;
      const selectedShiny=feed.shinyReserve!==undefined,bonus=view?.feed?.belue;
      get('belue-enable').checked=selectedShiny;get('belue-enable').disabled=editingBlocked();get('belue-options').hidden=!selectedShiny;
      get('belue-reserve').disabled=editingBlocked()||!selectedShiny;
      if(root.document?.activeElement!==get('belue-reserve'))get('belue-reserve').value=String(feed.shinyReserve??0);
      get('belue-status').textContent=bonus?'库存 '+bonus.stock+' · 已预存 '+bonus.waiting+'/4'+(bonus.waiting?' · 下一枚已加成':bonus.stock<=feed.shinyReserve?' · 已到保留库存':''):'等待百变怪与亲代就位';
      for(const [key] of feedKinds){
        const selected=Object.prototype.hasOwnProperty.call(feed.fruits,key),select=get('feed-'+key),reserve=get('reserve-'+key);
        select.checked=selected;select.disabled=editingBlocked()||!feed.enabled;
        if(root.document?.activeElement!==reserve)reserve.value=String(feed.fruits[key]??0);
        reserve.disabled=editingBlocked()||!feed.enabled||!selected;
        const stock=view?.feed?.stock?.[key];get('stock-'+key).textContent=Number.isSafeInteger(stock)&&stock>=0?'×'+stock:'—';
      }
      get('feed-hint').textContent=!Object.keys(feed.fruits).length?'选择要消耗的果子及保留库存':mode==='train'?'仅训练模式不会喂果':'有空蛋位且亲代就位时喂果，保留库存不动';
    }
    function changeFeed(next){
      if(!applyEdit(queue,parents,mode,normalizeFeed(next)))render();
    }
    function render(){

      const res=view?.residents||[],pc=view?.candidates||[];
      function select(kind,cache){
        const p=picker[kind],isParent=kind==='parent',market=isParent?get('parent-market').value||'level':'level';
        const query=get(p.prefix+'search').value,shiny=get(p.prefix+'shiny').value||'all',levels=get(p.prefix+'levels').value||'all',rarity=isParent?get('parent-rarity').value||'all':'all';
        // Inventory snapshots and edited lists are replaced, never mutated; paging/typing still updates immediately.
        const key=[inventory,queue,parents,query,shiny,levels,rarity,market,p.page,inventoryReady,inventoryError];if(p.key&&key.every((v,i)=>v===p.key[i]))return cache;
        const result=filterMembers([...inventory.values()],{query,shiny,levels,rarity,market,isParent,listed:isParent?parents:queue.filter(q=>!q.retireOnly),parents});
        const pageCount=Math.max(1,Math.ceil(result.length/PAGE));p.page=Math.max(0,Math.min(p.page,pageCount-1));
        const list=result.slice(p.page*PAGE,(p.page+1)*PAGE);visibleIds[kind]=new Set(list.map(m=>m.uid));
        const label=result.length?(isParent?'选择百变怪或亲代':'选择训练成员'):inventoryError?'库存待核实':!inventoryReady?'正在读取库存':market==='top5'?'暂无可核实的热门蛋亲':'无符合筛选的成员';
        const opts='<option value="">'+label+'</option>'+list.map(m=>'<option value="'+escape(m.uid)+'">'+escape(name(m.id))+(m.shiny?' ✦':'')+' · Lv.'+m.level+(isParent?' · '+(rarityNames[tier(m,true)]||'未分类'):'')+(isParent&&validMarket(m)?' · 常规蛋 '+escape(name(m.eggSpecies))+(market!=='level'?' · 价值 '+m.marketValue.toFixed(2):''):'')+' · '+location(m)+(isParent&&!m.ditto&&m.familyState==='unknown'?' · 家族待核实':'')+'</option>').join('');
        if(opts!==cache){const old=get(p.target).value;get(p.target).innerHTML=opts;get(p.target).value=visibleIds[kind].has(old)?old:'';}
        get(p.prefix+'result-count').textContent=(inventoryError?'库存待核实 · ':inventoryReady?'':'读取中 · ')+(market==='top5'?new Set(result.map(m=>m.eggSpecies)).size+' 蛋种 · ':'')+result.length+' 只'+(pageCount>1?' · '+(p.page+1)+'/'+pageCount+' 页':'');
        get(p.prefix+'prev').disabled=p.page===0;get(p.prefix+'next').disabled=p.page>=pageCount-1;
        key[8]=p.page;p.key=key;return opts;
      }
      lastOptions=select('train',lastOptions);
      lastParentOptions=select('parent',lastParentOptions);
      const thumb=(id,shiny)=>root.PCG_MON_VISUALS?.thumb?.(id,shiny,true)||'';
      function rows(list,isParent){
        return list.map((q,i)=>{const live=[...res,...pc].find(m=>m?.uid===q.uid),stored=inventory.get(q.uid),m=live||stored,label=live?(res.some(m=>m?.uid===q.uid)?'培育中':'电脑'):stored?location(stored):'状态待核实',id=m?.id??q.id,shiny=m?m.shiny===true:q.shiny===true;
          const desc=isParent?(m?'Lv.'+m.level+' · ':'')+(m?.ditto||q.ditto?'百变怪 · ':'亲代 · ')+label+(q.autoDitto?' · 自动安排':q.manualDitto?' · 手选替换旧百变怪':q.retireOnly?' · 仅退回旧百变怪':'')+(m?.familyState==='full'?' · 家族已满 · 跳过':m?.familyState==='unknown'&&!m.ditto?' · 家族待核实':''):(m?'Lv.'+m.level+' → ':'目标 Lv.')+q.target+' · '+label;
          return '<article>'+thumb(id,shiny)+'<b>'+escape(name(id))+(shiny?' ✦':'')+'</b><small>'+escape(desc)+'</small><div class="pc-nursery-order"><button type="button" aria-label="提高优先级" data-index="'+i+'" data-move="-1"'+(editingBlocked()||i===0?' disabled':'')+'>↑</button><button type="button" aria-label="降低优先级" data-index="'+i+'" data-move="1"'+(editingBlocked()||i===list.length-1?' disabled':'')+'>↓</button><button type="button" aria-label="移除" data-remove="'+i+'"'+(editingBlocked()?' disabled':'')+'>×</button></div></article>';
        }).join('')||(isParent?'<p>尚未添加繁育名单。</p>':'<p>尚未添加训练名单。</p>');
      }
      const retiring=queue.filter(q=>q.retireOnly).length,r=rows(queue.filter(q=>!q.retireOnly),false)+(retiring?'<p>待取回 '+retiring+' 只</p>':''),p=rows(parents,true);
      if(r!==lastRows){lastRows=r;get('queue').innerHTML=r;}
      if(p!==lastParents){lastParents=p;get('parents').innerHTML=p;}
      get('train-count').textContent=String(queue.filter(q=>!q.retireOnly).length);get('parent-count').textContent=String(parents.filter(p=>!p.retireOnly).length);const automatic=parents.find(p=>p.autoDitto);get('auto-ditto-note').textContent=mode==='train'?'仅训练，不自动寻找新百变怪':automatic?'自动百变怪 · '+(automatic.shiny?'异色':'非异色')+'（本轮已固定）':parents.some(p=>p.ditto&&!p.retireOnly)?'百变怪 · 手选优先':parents.length?'自动百变怪 · 异色优先（开始托管时确定）':'自动百变怪 · 有亲代名单后自动安排';get('mode').value=mode;renderFeed();renderStatus();
    }
    function save(){const k=key(),value=cleanConfig({queue,parents,mode,feed,collectEggs:collectPreference});if(k&&storage?.set)write=write.catch(()=>{}).then(()=>storage.set({[k]:value})).catch(()=>{message='名单未能保存，刷新后请重新选择';renderStatus();});}
    async function savedConfig(){const k=key(),stored=(await storage?.get?.(k))?.[k];return !!k&&JSON.stringify(cleanConfig(stored))===JSON.stringify(cleanConfig({queue,parents,mode,feed,collectEggs:collectPreference}));}
    // arm 只登记当前账号会话权限，不执行培育动作；真实动作仍由 executor 的原生/路闪/锁三重检查保护。
    const eggPending=rec=>['collect','resolve'].includes(rec?.pending?.intent?.kind);
    function gateReason(s,action,egg=false){
      if(!s||s.scope!==scope||!Number.isSafeInteger(s.observedAt)||Date.now()-s.observedAt>1500||s.observedAt>Date.now())return '等待读取游戏数据';
      if(s.activeTab!==true)return '等待游戏主标签页';
      if(s.online!==true)return '等待网络恢复';
      if(s.clockSure!==true||s.sourceReady!==true)return '等待游戏同步';
      if(s.snapshotComplete!==true)return '等待读取培育屋数据';
      if(!action)return '';
      const eggSafe=egg&&s.eggActionIdle===true&&s.eggSettlementIdle===true;
      if(egg&&!eggSafe&&typeof s.eggActionReason==='string'&&s.eggActionReason)return s.eggActionReason;
      if(!eggSafe&&s.settlementIdle!==true)return s.nativeActionReason||'战斗、事件或奖励尚未结算';
      if(s.modalIdle!==true)return '请先处理游戏弹窗';
      if(!eggSafe&&s.nativeActionIdle!==true)return '等待游戏当前操作结束';
      const guard=options.guard(false);
      if(guard?.offlineIdle!==true)return '离线预测期间暂停操作';
      if(guard?.trackingIdle!==true)return guard?.trackingReason||'路闪关键操作优先';
      if(guard?.operationIdle!==true)return '等待其他自动操作结束';
      return '';
    }
    const canArm=s=>!gateReason(s,false), canRestore=(s,rec)=>!gateReason(s,true,eggPending(rec));
    function pendingSnapshot(rec){
      return native.nurseryCycle(pendingIds(rec),rec.collectEggs===true||['resolve','collect'].includes(rec.pending?.intent.kind),rec.pending?.intent.kind==='feed');
    }
    function recoveryMessage(kind){
      return kind==='pending'?'上次操作结果待核实，已暂停。不会自动重试。':kind==='corrupt'?'本账号授权记录损坏，请核对后解除保护。':
        kind==='foreign'?'授权记录账号无法确认，不会覆盖其他账号。':'授权存储暂不可用，请稍后重试。';
    }
    async function diagnoseRecovery(s,rev){
      let d=await journal.diagnose(s);
      if(rev!==revision||scope!==s)return;
      if(d.kind==='pending'){
        // Ensure even a migrated older active record is actually durable-paused before enabling acknowledgment.
        try{await journal.pause(s,d.record.session);d=await journal.diagnose(s);}
        catch{d={kind:'unavailable'};}
      }
      if(rev!==revision||scope!==s)return;
      if(d.kind==='ok'){
        if(recovery){setRecovery(null);message='授权记录已核实，可以重新开始托管';}
        return;
      }
      setRecovery(d);message=recoveryMessage(d.kind);
    }
    async function recoverWhenReady(){
      if(transitioning||!loaded||!scope||restore?.active||executor.pending||executor.phase==='armed')return;
      if(!needsDiagnosis&&!recovery)return;
      if(!needsDiagnosis&&(['corrupt','foreign'].includes(recovery?.kind)||recovery?.kind==='pending'&&!canRestore(view,recovery.record)))return;
      const now=Date.now();if(!needsDiagnosis&&now-recoveryAt<2000)return;
      const s=scope,rev=revision;recoveryAt=now;needsDiagnosis=false;transitioning=true;renderStatus();
      try{
        // Pending proof may reference an old configuration; query its exact UIDs, never the new list.
        if(!recovery||recovery.kind!=='pending'){await diagnoseRecovery(s,rev);return;}
        const d=await journal.diagnose(s);if(rev!==revision||scope!==s)return;
        if(d.kind!=='pending'||d.record.active!==false){await diagnoseRecovery(s,rev);return;}
        setRecovery(d);
        const current=pendingSnapshot(d.record);if(!canRestore(current,d.record))return;
        const result=root.PCG_NURSERY_CYCLE.verify(d.record.pending.intent,d.record.pending.before,current,Date.now());
        if(result.kind==='verified'||result.kind==='not-performed'){
          await journal.settle(s,d.record.session,d.record.pending.id,true);
          if(rev===revision&&scope===s){setRecovery(null);message=result.kind==='not-performed'?'已确认上次未收蛋，托管仍暂停，可重新开始':'上次操作已核实，托管仍暂停，可重新开始';}
        }
      }catch{if(rev===revision&&scope===s){setRecovery({kind:'unavailable'});message=recoveryMessage('unavailable');}}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    }

    async function sync(s){
      if(!s||s===scope)return;
      const firstAccount=!scope,oldScope=scope,old=restore;
      if(old?.active)journal.pause(oldScope,old.session).catch(()=>{});
      restore=null;transitioning=false;autoRestart=false;setRecovery(null);needsDiagnosis=false;recoveryAt=0;executor.disable();scope=s;queue=[];parents=[];mode='auto';feed=normalizeFeed(null);loaded=loadedData=false;view=null;lastOptions=lastRows=lastParentOptions=lastParents='';collectReady=collectPreference=false;get('collect').checked=false;resetInventory();
      const rev=++revision,k=key();render();await write;
      let stored;try{stored=(await storage?.get?.(k))?.[k];}catch{message='无法读取上次名单，可重新选择';}
      if(rev!==revision||scope!==s)return;
      const saved=cleanConfig(stored);({queue,parents,mode,feed}=saved);collectPreference=saved.collectEggs===true;loadedData=true;loaded=executor.edit(scope,queue,parents,mode,feed);
      try{
        let rec=await journal.inspect(s,queue,parents,mode,feed);if(rev!==revision||scope!==s)return;
        // Older settings stored the choice only in the last session. Migrate that preference,
        // but never restore an active authorization that disagrees with the saved choice.
        if(typeof saved.collectEggs!=='boolean'&&rec)collectPreference=rec.collectEggs;
        if(rec?.active&&(!firstAccount||rec.collectEggs!==collectPreference)){await journal.pause(s,rec.session);rec={...rec,active:false};}
        if(rev!==revision||scope!==s)return;
        if(rec?.active&&rec.signature===root.PCG_NURSERY_RESUME.signature(queue,parents,mode,feed)){
          restore=rec;message='检测到上次授权，等待游戏安全时机自动恢复';
        }else if(rec?.pending){await diagnoseRecovery(s,rev);}
      }catch{if(rev===revision&&scope===s)await diagnoseRecovery(s,rev);}
      if(rev===revision&&scope===s){collectReady=true;get('collect').checked=collectPreference;render();}
    }
    async function restoreWhenReady(){
      const r=restore;if(transitioning||!r||!loaded||!(r.pending?canRestore(view,r):canArm(view)))return;
      const rev=revision,s=scope;transitioning=true;renderStatus();
      try{
        let rec=await journal.inspect(s,queue,parents,mode,feed);
        if(rev!==revision||scope!==s||restore!==r)return;
        if(!rec||rec.session!==r.session)throw Error('上次授权已变化');
        const observed=rec.pending?pendingSnapshot(rec):native.nurseryCycle(ids(),rec.collectEggs,root.PCG_NURSERY_FEED.active(feed));if(!(rec.pending?canRestore(observed,rec):canArm(observed)))return;
        if(rec.pending){
          const result=root.PCG_NURSERY_CYCLE.verify(rec.pending.intent,rec.pending.before,observed,Date.now());
          if(result.kind!=='verified'&&result.kind!=='not-performed'){
            await journal.pause(s,rec.session);
            if(rev===revision&&scope===s){restore=null;await diagnoseRecovery(s,rev);}return;
          }
          rec=await journal.settle(s,rec.session,rec.pending.id,result.pause===true);
        }
        if(rev!==revision||scope!==s||restore!==r)return;
        const fresh=native.nurseryCycle(ids(),false,true);
        if(!rec.active){restore=null;message='上次操作已核实，托管仍暂停';return;}
        if(!canArm(fresh)){restore=rec;return;}
        restore=null;
        if(!executor.enable(s,rec.collectEggs,rec)){await journal.pause(s,rec.session);message='原生恢复授权未确认，请重新启用';}
        else message='已恢复上次明确授权的托管';
      }catch{if(rev===revision&&scope===s){restore=null;await diagnoseRecovery(s,rev);}}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    }
    function tick(){
      const now=Date.now();
      // 最短复核间隔本来就是250ms；先限频，再查布局/复制托管状态。
      if(now-latest<250)return;
      const visible=typeof options.visible==='function'?options.visible():!!get('queue').getClientRects?.().length;
      const period=executor.pending?250:busy()||visible?500:1000;
      if(now-latest<period)return;latest=now;
      // 隐藏、已载入且未授权托管时只核对账号，不扫描完整养成库存。
      // 启动恢复、未结算操作、待取回名单以及实际运行中的任务仍走原来完整验证。
      if(!visible&&loaded&&collectReady&&!transitioning&&!autoRestart&&!restore&&!recovery&&!needsDiagnosis&&!executor.pending&&
        !queue.some(x=>x.retireOnly)&&!parents.some(x=>x.retireOnly)&&typeof native.liveScope==='function'&&native.liveScope()===scope){
        // Armed work takes its own fresh, permission-specific snapshot. No duplicate display/fruit read while hidden.
        if(executor.phase==='armed')executor.pulse();return;
      }
      const snapshot=native.nurseryCycle(ids(),false,true),next=typeof snapshot?.scope==='string'?snapshot.scope:'';
      if(next&&next!==scope)sync(next);else view=next===scope?snapshot:null;
      if(!next){inventory=new Map();scan=null;inventoryReady=false;inventoryAt=0;inventoryError=true;inventoryUnlocked=null;visibleIds={train:new Set(),parent:new Set()};}
      if(loadedData&&!loaded&&scope)loaded=executor.edit(scope,queue,parents,mode,feed);
      restoreWhenReady();recoverWhenReady();
      // Once a removed member is confirmed outside the nursery, discard the one-shot return authorization.
      // This also handles a manual retrieval while paused; never authorize later re-entry/return of that UID.
      if(loaded&&scope&&view?.scope===scope&&view.snapshotComplete===true&&!editingBlocked()&&queue.some(q=>q.retireOnly&&(executor.wasRetired(q.uid)||!view.residents.some(m=>m.uid===q.uid)))){
        applyEdit(queue.filter(q=>!q.retireOnly||!executor.wasRetired(q.uid)&&view.residents.some(m=>m.uid===q.uid)),parents,mode,feed);
      }
      executor.pulse();
      if(visible){if(next===scope)advanceInventory(now);render();}
    }
    get('add').onclick=()=>{
      const uid=get('target').value,target=Number(get('level').value);if(editingBlocked()||!loaded)return;const m=freshMember(uid,'train');
      if(!m||m.ditto||queue.some(q=>q.uid===uid&&!q.retireOnly)||!Number.isSafeInteger(target)||target<1||target>100||new Set([...ids(),uid]).size>128)return;
      if(m.level>=target){message='该成员已达到目标等级';renderStatus();return;}
      const updated=[...queue.filter(q=>!q.retireOnly),{uid,id:m.id,target,shiny:m.shiny===true},...queue.filter(q=>q.retireOnly&&q.uid!==uid)];applyEdit(updated,parents,mode,feed);
    };
    function changeList(e,isParent){
      const d=e.target?.dataset,list=isParent?parents:queue.filter(q=>!q.retireOnly);
      if(editingBlocked()||!d)return;let updated=[...list];
      if(d.remove!=null&&/^\d+$/.test(d.remove)){
        const i=Number(d.remove);if(i>=list.length)return;updated.splice(i,1);
      }else if(d.index!=null&&/^\d+$/.test(d.index)&&['-1','1'].includes(d.move)){
        const i=Number(d.index),to=i+Number(d.move);if(i>=list.length||to<0||to>=list.length)return;
        [updated[i],updated[to]]=[updated[to],updated[i]];
      }else return;
      applyEdit(isParent?queue:[...updated,...queue.filter(q=>q.retireOnly)],isParent?updated:parents,mode,feed);
    }
    get('queue').onclick=e=>changeList(e,false);
    get('parent-add').onclick=()=>{
      const uid=get('parent-target').value;if(editingBlocked()||!loaded)return;const m=freshMember(uid,'parent');
      if(!m||(!m.ditto&&(m.breedingEligible!==true||m.familyState==='full'))||parents.some(q=>q.uid===uid)||m.ditto&&parents.some(q=>q.ditto&&!q.autoDitto&&!q.retireOnly)||new Set([...ids(),uid]).size>128)return;
      let updated=[...(m.ditto?parents.filter(p=>!p.autoDitto&&!p.retireOnly):parents),{uid,id:m.id,ditto:m.ditto===true,shiny:m.shiny===true}];
      if(m.ditto&&parents.some(p=>p.autoDitto||p.retireOnly)){
        const fresh=native.nurseryCycle([uid,...parents.filter(p=>p.autoDitto||p.retireOnly).map(p=>p.uid)],false,false);
        const available=fresh?.scope===scope&&fresh.snapshotComplete===true&&(fresh.residents.some(r=>r.uid===uid&&r.ditto===true)||fresh.candidates.some(r=>r.uid===uid&&r.ditto===true&&r.canAdd===true));
        if(!available){message='手选百变怪当前不可用，保留原百变怪；返回电脑后可手选替换';renderStatus();return;}
        const old=fresh.residents.filter(r=>r.ditto===true&&r.uid!==uid&&parents.some(p=>p.uid===r.uid&&(p.autoDitto||p.retireOnly)));
        if(old.length>1){message='在位百变怪身份待核实，保留原方案';renderStatus();return;}
        if(old.length){updated[updated.length-1].manualDitto=true;updated.push({uid:old[0].uid,id:132,ditto:true,shiny:old[0].shiny===true,retireOnly:true});}
      }
      applyEdit(queue,updated,mode,feed);
    };
    get('parents').onclick=e=>changeList(e,true);

    for(const [kind,p] of Object.entries(picker)){
      const change=()=>{p.page=0;get(p.target).value='';render();};
      get(p.prefix+'search').oninput=change;get(p.prefix+'shiny').onchange=change;get(p.prefix+'levels').onchange=change;if(kind==='parent'){get('parent-rarity').onchange=change;get('parent-market').onchange=change;}
      get(p.prefix+'prev').onclick=()=>{p.page--;get(p.target).value='';render();};
      get(p.prefix+'next').onclick=()=>{p.page++;get(p.target).value='';render();};
    }
    get('mode').onchange=()=>{const next=get('mode').value;if(!['auto','train','breed'].includes(next)||!applyEdit(queue,parents,next,feed))get('mode').value=mode;};

    get('belue-enable').onchange=()=>{const next={...feed};if(get('belue-enable').checked)next.shinyReserve=0;else delete next.shinyReserve;changeFeed(next);};
    get('belue-reserve').onchange=()=>{const n=Number(get('belue-reserve').value);if(feed.shinyReserve!==undefined&&Number.isSafeInteger(n)&&n>=0&&n<=999999)changeFeed({...feed,shinyReserve:n});else render();};
    get('feed-enable').onchange=()=>changeFeed({...feed,enabled:get('feed-enable').checked===true});
    for(const [key] of feedKinds){
      const select=get('feed-'+key),reserve=get('reserve-'+key);
      select.onchange=()=>{const fruits={...feed.fruits};if(select.checked)fruits[key]=0;else delete fruits[key];changeFeed({...feed,fruits});};
      reserve.onchange=()=>{const n=Number(reserve.value);if(!Number.isSafeInteger(n)||n<0||n>999999){render();return;}if(Object.prototype.hasOwnProperty.call(feed.fruits,key))changeFeed({...feed,fruits:{...feed.fruits,[key]:n}});};
    }
    get('collect').onchange=()=>{
      if(!collectReady||!loaded||editingBlocked()){get('collect').checked=collectPreference;return;}
      if(executor.phase==='armed'||autoRestart||restore?.active){if(!applyEdit(queue,parents,mode,feed,get('collect').checked))get('collect').checked=collectPreference;}
      else {collectPreference=get('collect').checked===true;save();renderStatus();}
    };
    function applyEdit(nextQueue,nextParents,nextMode,nextFeed,collect=get('collect').checked){
      if(editingBlocked()||!loaded||!collectReady)return false;
      const oldRestore=restore?.active&&!restore.pending?restore:null,continuing=autoRestart||executor.phase==='armed'||!!oldRestore;
      // Explicit deletion of a training entry revokes addition, but retains a return-only instruction for that exact UID if still resident.
      const parentIds=new Set(nextParents.map(p=>p.uid)),requested=new Set(nextQueue.map(q=>q.uid));
      nextQueue=nextQueue.filter(q=>!q.retireOnly||!parentIds.has(q.uid));
      const removed=queue.filter(q=>!q.retireOnly&&!requested.has(q.uid)&&!parentIds.has(q.uid));
      if(removed.length){
        const live=native.nurseryCycle(ids(),false,false),known=live?.scope===scope&&live.snapshotComplete===true&&Array.isArray(live.residents);
        nextQueue=[...nextQueue,...removed.filter(q=>!known||live.residents.some(m=>m.uid===q.uid&&!m.ditto)).map(q=>({...q,retireOnly:true}))];
      }

      if(!nextParents.some(p=>p.autoDitto||p.manualDitto))nextParents=nextParents.filter(p=>!p.retireOnly);if(!executor.edit(scope,nextQueue,nextParents,nextMode,nextFeed))return false;
      const pausedRestore=oldRestore?journal.pause(scope,oldRestore.session):Promise.resolve(true);if(oldRestore){restore=null;++revision;pausedRestore.catch(()=>{});}
      queue=nextQueue;parents=nextParents;mode=nextMode;feed=nextFeed;collectPreference=collect===true;
      if(continuing&&mode!=='train'&&!parents.some(p=>p.autoDitto||p.ditto&&!p.retireOnly)){
        const chosen=chooseAutomaticDitto();if(JSON.stringify(chosen)!==JSON.stringify(parents)&&executor.edit(scope,queue,chosen,mode,feed))parents=chosen;
      }
      save();render();if(!continuing)return true;
      autoRestart=true;
      if(feed.enabled&&!Object.keys(feed.fruits).length&&feed.shinyReserve===undefined){message='托管配置已暂停更新，请先选择至少一种催产果子；选定后自动继续';pausedRestore.catch(()=>{autoRestart=false;message='旧托管授权暂停未确认，请重新开始';render();});render();return true;}
      const s=scope,rev=++revision;transitioning=true;message='正在应用新托管方案';render();
      void (async()=>{
        try{
          await pausedRestore;await write;if(rev!==revision||scope!==s)return;if(!await savedConfig()||rev!==revision||scope!==s)throw Error('名单保存未确认');
          const rec=await journal.enable(s,queue,collect,parents,mode,feed);
          if(rev!==revision||scope!==s){await journal.pause(s,rec.session);return;}
          const fresh=native.nurseryCycle(ids(),false,true);
          if(rev!==revision||scope!==s||fresh?.scope!==s){await journal.pause(s,rec.session);return;}
          autoRestart=false;
          if(!canArm(fresh)){restore=rec;message='新方案已保存，等待安全时机自动继续';return;}
          if(!executor.enable(s,collect,rec)){await journal.pause(s,rec.session);message='新方案授权未确认，请重新开始';}
          else message='新托管方案已应用，继续运行';
        }catch{if(rev===revision&&scope===s){autoRestart=false;await diagnoseRecovery(s,rev);if(!recovery)message='新方案保存未确认，请重新开始';}}
        finally{if(rev===revision&&scope===s){transitioning=false;render();}}
      })();return true;
    }
    // Exact account-scoped, bounded read-only species search immediately before the user's Start.
    // No stored/renewed authorization silently expands its original roster.
    function chooseAutomaticDitto(){
      if(mode==='train')return parents;
      const manual=parents.filter(p=>!p.autoDitto&&!p.retireOnly);
      if(!manual.length||manual.some(p=>p.ditto))return manual;
      const rows=[];let offset=0,total=null;
      while(offset<MAX_INVENTORY){
        const page=native.nurseryInventory({ids:[132],offset,limit:FETCH});
        if(page?.scope!==scope||page.complete!==true||page.offset!==offset||!Number.isSafeInteger(page.total)||page.total>MAX_INVENTORY||!Array.isArray(page.rows)||total!=null&&page.total!==total)return manual;
        total=page.total;rows.push(...page.rows.filter(m=>m.id===132&&m.ditto===true&&m.autoDittoEligible===true&&configurable(m)));
        const next=page.nextOffset;if(next==null)break;if(next!==offset+page.rows.length||next<=offset||next>=total)return manual;offset=next;
      }
      rows.sort((a,b)=>Number(b.shiny)-Number(a.shiny)||Number(b.location==='nursery')-Number(a.location==='nursery')||a.uid.localeCompare(b.uid));
      // Projection independently confirms actual current residents or exact available PC identity.
      for(let i=0;i<rows.length;i+=128){
        const batch=rows.slice(i,i+128),fresh=native.nurseryCycle(batch.map(m=>m.uid),false,false);
        if(fresh?.scope!==scope||fresh.snapshotComplete!==true)return manual;
        const candidate=batch.find(m=>fresh.residents.some(r=>r.uid===m.uid&&r.ditto===true)||fresh.candidates.some(r=>r.uid===m.uid&&r.ditto===true&&r.canAdd===true));
        if(!candidate)continue;
        const obsolete=fresh.residents.filter(r=>r.ditto===true&&r.uid!==candidate.uid);
        if(obsolete.length>1||new Set([...queue,...manual,{uid:candidate.uid},...obsolete].map(x=>x.uid)).size>128)return manual;
        return [{uid:candidate.uid,id:132,ditto:true,shiny:candidate.shiny===true,autoDitto:true},...manual,...obsolete.map(r=>({uid:r.uid,id:132,ditto:true,shiny:r.shiny===true,retireOnly:true}))];
      }
      return manual;
    }
    get('start').onclick=async()=>{
      if(executor.enabled||autoRestart||restore?.active){stopHosting();return;}
      if(recovery){message=recoveryMessage(recovery.kind);renderStatus();return;}
      if(busy()||!loaded||!collectReady||!scope||view?.scope!==scope||view.activeTab!==true||view.online!==true||inventoryUnlocked===false){message='请确认当前账号和培育屋解锁状态';renderStatus();return;}
      if(feed.enabled&&!Object.keys(feed.fruits).length&&feed.shinyReserve===undefined){message='请选择至少一种催产果子';renderStatus();return;}
      const s=scope,rev=revision,collect=get('collect').checked===true;collectPreference=collect;save();restore=null;transitioning=true;render();
      try{
        await write;if(rev!==revision||scope!==s)return;const chosen=chooseAutomaticDitto();if(JSON.stringify(chosen)!==JSON.stringify(parents)){if(!executor.edit(scope,queue,chosen,mode,feed))return;parents=chosen;save();await write;}if(rev!==revision||scope!==s)return;if(!await savedConfig()||rev!==revision||scope!==s)throw Error('名单保存未确认');const rec=await journal.enable(s,queue,collect,parents,mode,feed);
        const fresh=native.nurseryCycle(ids(),false,true);
        if(rev!==revision||scope!==s||fresh?.scope!==s){await journal.pause(s,rec.session);return;}
        if(!canArm(fresh)){restore=rec;message='授权已保存，等待游戏安全时机自动接管';return;}
        if(!executor.enable(s,collect,rec)){await journal.pause(s,rec.session);message='授权未确认，请检查当前账号和游戏状态';}
      }catch(e){if(rev===revision&&scope===s){
        if(e?.code==='FRUIT')message='请选择至少一种催产果子';
        else if(e?.code==='CONFIG')message='请检查训练/亲代名单及目标等级';
        else {await diagnoseRecovery(s,rev);if(!recovery)message='授权保存或核验失败，请检查扩展存储后重试';}
      }}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    };
    get('recovery-ack').onchange=renderStatus;
    get('recovery-release').onclick=async()=>{
      const r=recovery,s=scope,rev=revision;
      if(!r||!['pending','corrupt'].includes(r.kind)||!r.token||!get('recovery-ack').checked||!loaded||busy()||!canRestore(view))return;
      transitioning=true;renderStatus();
      try{
        const fresh=r.kind==='pending'?pendingSnapshot(r.record):native.nurseryCycle(ids(),false,true);
        if(rev!==revision||scope!==s||recovery!==r||!canRestore(fresh)){message='等待当前账号和原生操作结算后再解除保护';return;}
        await journal.acknowledge(s,r.token,true,queue,parents,mode,feed,get('collect').checked,()=>
          rev===revision&&scope===s&&recovery===r&&canRestore(r.kind==='pending'?pendingSnapshot(r.record):native.nurseryCycle(ids(),false,true)));
        if(rev===revision&&scope===s){restore=null;setRecovery(null);message='已解除上次保护，托管仍暂停；请重新开启自动托管';}
      }catch{if(rev===revision&&scope===s){setRecovery(null);await diagnoseRecovery(s,rev);if(!recovery)message='授权记录已变化，请重新核对后开始';}}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    };
    function stopHosting(){
      const rev=++revision,s=scope;restore=null;transitioning=false;autoRestart=false;
      if(s)journal.pauseCurrent(s).catch(()=>{if(rev===revision&&s===scope){message='暂停授权未能保存';render();}});
      executor.disable();get('collect').checked=collectPreference;render();
    };
    return {tick,get pending(){return executor.pending;}};
  }
  root.PCG_NURSERY_TASK_UI={markup,bind,filterMembers};
})(typeof window==='undefined'?globalThis:window);
