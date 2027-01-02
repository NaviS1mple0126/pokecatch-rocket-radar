// 用户显式选择名单、等级及收蛋授权；同账号已授权的托管可在刷新后恢复。
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const validUid=s=>typeof s==='string'&&s.length>0&&s.length<=128;
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n || (Number.isSafeInteger(id)?'#'+id:'待核实');
  const PAGE=60, FETCH=100, MAX_INVENTORY=20000;
  const member=m=>m&&validUid(m.uid)&&Number.isSafeInteger(m.id)&&m.id>0&&Number.isSafeInteger(m.level)&&m.level>=1&&m.level<=100&&
    typeof m.shiny==='boolean'&&typeof m.ditto==='boolean'&&['pc','team','nursery','underground'].includes(m.location)&&typeof m.eligible==='boolean'&&
    [true,false,null].includes(m.breedingEligible);
  const configurable=m=>member(m)&&(m.support===true?m.ditto===true&&m.autoDittoEligible===true:['pc','nursery'].includes(m.location)?m.eligible===true:m.eligible===false);
  const dittoAvailable=(v,u)=>[...(v?.residents||[]),...(v?.supportGroups||[])].some(r=>r.uid===u&&r.ditto===true)||v?.candidates?.some(r=>r.uid===u&&r.ditto===true&&(r.canSupport===true||validUid(r.canReplaceSupport)||r.canAdd===true));
  const rarityNames={common:'常见',uncommon:'少见',rare:'稀有',legendary:'传说',unique:'独特',mega:'至高'};
  const tier=(m,isParent=false)=>{const t=isParent&&Object.prototype.hasOwnProperty.call(rarityNames,m?.eggRarity)?m.eggRarity:m?.rarity;return Object.prototype.hasOwnProperty.call(rarityNames,t)?t:'unknown';};
  const validMarket=m=>m?.eggReference==='usual-species'&&Number.isSafeInteger(m?.eggSpecies)&&m.eggSpecies>0&&Number.isFinite(m.marketValue)&&m.marketValue>0;
  const location=m=>m.location==='nursery'?(m.support===true?'辅助位':'培育中'):m.location==='team'?'队伍 · 需先离队':m.location==='underground'?'地下通道 · 等待返回':'电脑';
  const promoted=m=>m.level<100&&Number.isSafeInteger(m.rank)&&m.rank>0;
  function filterMembers(rows,{query='',shiny='all',levels='all',rarity='all',market='level',isParent=false,listed=[],parents=[],wishScore=()=>Infinity}={}){
    const q=String(query).trim().normalize('NFKC').toLowerCase(),existing=new Set(listed.map(m=>m.uid)),hasDitto=parents.some(m=>!m.autoDitto&&!m.retireOnly&&(m.ditto===true||rows.some(r=>r.uid===m.uid&&r.ditto)));
    const filtered=rows.filter(m=>configurable(m)&&!existing.has(m.uid)&&
      (isParent?(m.ditto?!hasDitto:m.breedingEligible===true&&m.familyState!=='full'):!m.ditto)&&
      (shiny==='all'||m.shiny===(shiny==='shiny'))&&
      (levels==='all'||(levels==='max'?m.level===100:levels==='ranked'?promoted(m):m.level<100))&&
      (rarity==='all'||(rarity==='other'?!['common','uncommon','rare'].includes(tier(m,isParent)):tier(m,isParent)===rarity))&&
      (!q||name(m.id).normalize('NFKC').toLowerCase().includes(q)||String(m.id).includes(q)||
        isParent&&Number.isSafeInteger(m.eggSpecies)&&(name(m.eggSpecies).normalize('NFKC').toLowerCase().includes(q)||String(m.eggSpecies).includes(q))));
    const regular=(a,b)=>(isParent?Number(b.ditto)-Number(a.ditto):Number(promoted(b))-Number(promoted(a)))||a.level-b.level||a.id-b.id||a.uid.localeCompare(b.uid);
    if(!isParent||!['market','top5'].includes(market)){const rows=filtered.sort(regular);return isParent?root.PCG_NURSERY_WISHLIST_UI?.rankRows(rows,market,wishScore)||rows:rows;}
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
    '<select id="pc-nursery-task-'+prefix+'levels" aria-label="'+kind+'等级筛选"><option value="all">全部等级</option><option value="unfinished"'+(training?' selected':'')+'>未满级</option>'+(training?'<option value="ranked">已升阶未满级</option>':'')+'<option value="max">已满级</option></select>'+
    (training?'':'<select id="pc-nursery-task-parent-rarity" aria-label="蛋种稀有度筛选" title="优先按可核实的普通蛋种稀有度筛选，无蛋种记录时显示亲代本身稀有度"><option value="all">全部稀有度</option><option value="common">常见</option><option value="uncommon">少见</option><option value="rare">稀有</option><option value="other">其他/未知</option></select>')+'</div>';}
  function pages(prefix){return '<div class="pc-nursery-picker-pages"><span id="pc-nursery-task-'+prefix+'result-count" role="status">读取库存中</span><button type="button" id="pc-nursery-task-'+prefix+'prev" aria-label="上一页">‹</button><button type="button" id="pc-nursery-task-'+prefix+'next" aria-label="下一页">›</button></div>';}
  const feedKinds=[['berry-oran','橙橙果',5],['berry-pecha','桃桃果',15],['berry-sitrus','文柚果',30]];
  const normalizeFeed=f=>root.PCG_NURSERY_FEED?.normalize?.(f)||{enabled:false,fruits:{},fullOnly:false};
  const feedMarkup=()=>'<label class="pc-label pc-nursery-setting-row"><input id="pc-nursery-task-feed-enable" type="checkbox"><span>自动催蛋果</span></label>'+
    '<div id="pc-nursery-task-feed-options" class="pc-nursery-feed-options" hidden><details id="pc-nursery-task-feed-detail"><summary>果子种类 · 库存与保留</summary>'+feedKinds.map(([key,name,mins])=>
      '<div class="pc-nursery-feed-fruit"><label><input id="pc-nursery-task-feed-'+key+'" type="checkbox"> '+(root.PCG_MON_VISUALS?.gameIcon?.(key,'','pc-nursery-item-icon')||'')+'<b>'+name+'</b><small>+'+mins+' 分</small></label><span id="pc-nursery-task-stock-'+key+'">—</span><label class="pc-nursery-feed-reserve">保留 <input id="pc-nursery-task-reserve-'+key+'" type="number" min="0" max="999999" value="0" aria-label="'+name+'最低保留"></label></div>'
    ).join('')+'<small id="pc-nursery-task-feed-hint">有空蛋位且亲代就位时喂果，保留库存不动。</small></details></div>'+
    '<label class="pc-label pc-nursery-setting-row"><input id="pc-nursery-task-belue-enable" type="checkbox"><span>自动喂靛莓果 <small>蛋异色 ×2</small></span></label>'+
    '<div id="pc-nursery-task-belue-options" class="pc-nursery-feed-options" hidden><small id="pc-nursery-task-belue-status">等待读取</small><details id="pc-nursery-task-belue-detail"><summary>用果方式与保留</summary><div class="pc-nursery-feed-fruit"><label class="pc-nursery-feed-reserve">保留 <input id="pc-nursery-task-belue-reserve" type="number" min="0" max="999999" value="0" aria-label="靛莓果最低保留"></label></div><small><label class="pc-nursery-rule">用果方式 <select id="pc-nursery-task-belue-policy"><option value="smart">仅确定用果能变闪时</option><option value="each">每枚蛋用果</option></select></label><span id="pc-nursery-task-belue-note"></span></small></details></div>';
  const nat=n=>Number.isSafeInteger(n)&&n>=0;
  // Maximum cumulative goal includes already obtained + eligible pending eggs + slots for new eggs.
  const needed=(qty,g)=>nat(g?.maxQuantity)&&nat(g.actualAvailable)&&nat(qty)?Math.max(0,qty-(g.maxQuantity-g.actualAvailable)):null;
  const quotaFor=(m,b,target)=>root.PCG_NURSERY_TARGETS?.quotaFor(m,b,target)??null;
  function markup(monitor='',support=''){
    const btn=(id,title)=>'<button type="button" id="pc-nursery-task-'+id+'">'+title+'</button>';
    return `<section class="pc-nursery-task" aria-label="培育屋自动轮换">
    <div class="pc-nursery-master pc-nursery-task-actions">
      <button type="button" id="pc-nursery-task-start" role="switch" aria-label="自动托管" aria-checked="false">自动托管 · 关</button>
      <b id="pc-nursery-task-state" role="status">未开启</b>${btn('config','⚙ 设置')}
    </div>
    <p id="pc-nursery-task-message" role="status">等待读取库存</p>
    <div id="pc-nursery-task-home">
      <button type="button" id="pc-nursery-task-ordinary-setting" class="pc-nursery-entry" hidden>暂无匹配闪蛋 · 设置训练兼任 ›</button>
      <div class="pc-nursery-tabs" id="pc-nursery-task-mode" role="group" aria-label="轮换方式">
        ${btn('auto','自动轮换')}${btn('train','仅训练')}${btn('breed','仅繁育')}
      </div>
      <div id="pc-nursery-task-overview" class="pc-nursery-overview" aria-label="实时培养概览"><span>等待游戏实时状态</span></div>
      <div class="pc-nursery-quick" aria-label="预测快捷入口">
        ${support?'<button type="button" class="pc-nursery-entry" id="pc-nursery-task-support-open"><b>辅助与祈愿 ›</b><span>核对当前效果</span></button>':''}
        ${root.PCG_NURSERY_WISHLIST_UI?.markup()||''}<details id="pc-nursery-task-future" class="pc-nursery-future"><summary><b>未来蛋闪预测</b><small>点击查看条件预览</small></summary><p>当前布局预测；闪百门槛是假设同一蛋序和亲代的条件，不代表已持有或可换位，不会自动换位、喂果。</p><label>查看 <select id="pc-nursery-task-future-filter"><option value="all">全部蛋序</option><option value="shiny">闪光机会</option><option value="wish">愿望闪光</option></select></label><div id="pc-nursery-task-future-list"></div></details>
      </div>
      <button type="button" class="pc-nursery-entry" id="pc-nursery-task-goal-home" hidden><b>定向目标</b><span id="pc-nursery-task-goal-summary"></span>管理 ›</button>
      ${monitor}
      <div class="pc-nursery-list-links" aria-label="名单管理">
        <button type="button" class="pc-nursery-entry" id="pc-nursery-task-manage-parent"><b>繁育名单 ›</b><span id="pc-nursery-task-breeders"></span></button>
        <button type="button" class="pc-nursery-entry" id="pc-nursery-task-manage-train"><b>训练名单 ›</b><span id="pc-nursery-task-standby"></span></button>
      </div>
      <button type="button" class="pc-nursery-entry" id="pc-nursery-task-options" aria-label="管理收蛋和喂果"><span id="pc-nursery-task-flags"></span>收蛋与喂果 ›</button>
    </div>
    ${support?'<section id="pc-nursery-task-support" hidden><div class="pc-nursery-bar"><button type="button" id="pc-nursery-task-support-back">‹ 返回</button><b>辅助位管理</b></div>'+support+'</section>':''}
    <div id="pc-nursery-task-manager" hidden>
      <div class="pc-nursery-bar">${btn('back','‹ 返回')}<b>名单管理</b>${btn('sort','排序')}${btn('pick','＋ 添加')}</div>
      <div class="pc-nursery-tabs">${btn('list-train','训练名单 <span id="pc-nursery-task-train-count">0</span>')}${btn('list-parent','繁育名单 <span id="pc-nursery-task-parent-count">0</span>')}</div>
      <div id="pc-nursery-task-queue"></div>
      <div id="pc-nursery-task-goal-parking"><div id="pc-nursery-task-goal-editor" hidden class="pc-nursery-goal-editor">
        <b id="pc-nursery-task-goal-title" tabindex="-1"></b><div class="pc-goal-step"><label for="pc-nursery-task-goal-qty">累计目标</label><button type="button" id="pc-nursery-task-goal-minus" aria-label="减少目标">−</button><input id="pc-nursery-task-goal-qty" type="number" min="1" step="1" value="1"><button type="button" id="pc-nursery-task-goal-plus" aria-label="增加目标">＋</button></div>
        <div class="pc-goal-presets">${btn('goal-one','只要1只')}${btn('goal-max','补满家族')}</div><b id="pc-nursery-task-goal-needed" role="status"></b>
        <details class="pc-goal-calculation"><summary>目标怎么算？</summary><small>累计目标包括本任务已获得和可计入的待孵闪蛋。</small><small id="pc-nursery-task-goal-proof"></small><small id="pc-nursery-task-goal-limit"></small></details><small id="pc-nursery-task-goal-error" role="status"></small>
        <label><input id="pc-nursery-task-goal-normal" type="checkbox">无已核实定向机会时也允许产普通蛋</label>
        <div class="pc-nursery-bar">${btn('goal-save','保存目标')}${btn('goal-reload','重新核实')}${btn('goal-cancel','取消')}</div>
      </div></div>
      <div id="pc-nursery-task-parents"></div>
      <small id="pc-nursery-task-auto-ditto-note"></small>
    </div>
    <div id="pc-nursery-task-picker" hidden>
      <div class="pc-nursery-bar">${btn('cancel','‹ 名单')}<b id="pc-nursery-task-picker-title"></b>${btn('clear','清空勾选')}</div>
      <div id="pc-nursery-task-pick-train">
        ${filters('train-','训练',true)}${pages('train-')}
        <div id="pc-nursery-task-target" class="pc-nursery-choices"></div>
        <div class="pc-nursery-bar pc-nursery-picker-footer"><label>目标等级 <input type="number" id="pc-nursery-task-level" min="1" max="100" value="100"></label>${btn('add','加入训练名单')}</div>
      </div>
      <div id="pc-nursery-task-pick-parent">
        ${filters('parent-','蛋亲代')}
        <div class="pc-nursery-market-controls"><select id="pc-nursery-task-parent-market" aria-label="蛋亲代市场价值排行"><option value="level">按等级排序</option><option value="market">市场价值优先</option><option value="top5">库存热门前5</option>${root.PCG_NURSERY_WISHLIST_UI?.orderMarkup||''}</select><small>常规蛋种参考价值</small></div>
        ${pages('parent-')}<div id="pc-nursery-task-parent-target" class="pc-nursery-choices"></div>
        <div class="pc-nursery-bar pc-nursery-picker-footer"><label>目标数量 <input type="number" id="pc-nursery-task-parent-qty" min="1" step="1" placeholder="各自上限" aria-label="新蛋种统一自定义目标数量（留空各自上限）"> 只</label>${btn('parent-add','加入繁育名单')}<small id="pc-nursery-task-parent-limit"></small></div>
      </div>
    </div>
    <div id="pc-nursery-task-settings" hidden>
    <div class="pc-nursery-bar">${btn('close','‹ 返回')}<b>托管设置</b></div>
    <div class="pc-nursery-streams"><span>训练 <b id="pc-nursery-task-training-state"></b></span><span>繁育 <b id="pc-nursery-task-breeding-state"></b></span><span>收蛋 <b id="pc-nursery-task-collection-state"></b></span></div>
    <div class="pc-nursery-settings-group"><label class="pc-label pc-nursery-setting-row"><input id="pc-nursery-task-collect" type="checkbox"><span>自动收蛋（所有）<small>跳过会转成经验的异色重复蛋</small></span></label>
    <label class="pc-label pc-nursery-setting-row"><input id="pc-nursery-task-training-parents" type="checkbox"><span>训练兼任亲代<small>允许未达标的训练成员兼任</small></span></label></div>
    <div class="pc-nursery-settings-group"><b>喂果策略</b>${feedMarkup()}</div>
    <details><summary>托管规则与安全说明</summary>自动轮换有空蛋位时繁育，满位时训练，无待训练成员时取回当前成员。临近闪点优先抓闪，取回会重置本轮培养计数。满级时间按当前条件估算，孵化倒计时使用游戏时间（时:分）。</details></div>
    <div id="pc-nursery-task-recovery" class="pc-nursery-recovery" hidden>
      <b id="pc-nursery-task-recovery-title">上次操作保护</b><small id="pc-nursery-task-recovery-detail"></small>
      <label id="pc-nursery-task-recovery-confirm"><input id="pc-nursery-task-recovery-ack" type="checkbox">我已在游戏内核对上次结果</label>
      <button type="button" id="pc-nursery-task-recovery-release">确认解除并保持暂停</button>
    </div>
    </section>`;}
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
    const declared=value?.feed?.breeding,stored=cleanParents(value?.parents);
    const legacy=declared===undefined||root.PCG_NURSERY_TARGETS?.validConfig?.(declared,stored)!==true;
    const queue=clean(Array.isArray(value)?value:value?.queue),parents=legacy?[]:stored;
    const mode=Array.isArray(value)?'train':['auto','train','breed'].includes(value?.mode)?value.mode:'auto';
    return {queue,parents,mode,feed:normalizeFeed({...value?.feed,...(legacy?{breeding:{trainingParents:false,targets:[]}}:{})}),...(typeof value?.collectEggs==='boolean'?{collectEggs:value.collectEggs}:{})};
  }
  function bind($,options){
    const get=k=>$('pc-nursery-task-'+k),native=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local;
    let scope='',queue=[],parents=[],mode='auto',feed=normalizeFeed(null),loaded=false,loadedData=false,revision=0,view=null,lastOptions='',lastRows='',lastParentOptions='',lastParents='',message='等待读取库存',write=Promise.resolve(),latest=0,restore=null,transitioning=false,recovery=null,needsDiagnosis=false,recoveryAt=0,autoRestart=false,collectReady=false,collectPreference=false,suspended=false,resync=false,syncRetryAt=0,syncCanRestore=false,restoreRetryAt=0;
    let inventory=new Map(),scan=null,inventoryAt=0,inventoryReady=false,inventoryError=false,inventoryUnlocked=null,visibleIds={train:new Set(),parent:new Set()};
    let listedInventory=null,listedAt=0,listedKey='';
    const picker={train:{prefix:'train-',target:'target',page:0},parent:{prefix:'parent-',target:'parent-target',page:0}};
    let page='home',kind='train',sorting=false,expanded='',drag=null,goalEditor=null,futureKey='',futureAt=0,futurePaint=null;
    const selected={train:new Set(),parent:new Set()},previewCache=new WeakMap();let pulsing=false,pulseSnapshot=null;
    const pickerProof=root.PCG_NURSERY_TARGETS.createPickerProof((uids,watchUids)=>native.nurseryCycle(uids,false,false,{preview:true,watchUids}));
    function navigate(next,type=kind){
      if(page==='picker'||next==='picker')clearChoices();
      page=next;kind=type;sorting=false;expanded='';drag=null;goalEditor=null;if(next!=='home')resetFuture(true);if(next==='picker'){get('parent-qty').value='';inventoryAt=0;scan=null;advanceInventory(Date.now());}if(next==='manager')refreshListed(Date.now(),true);
      for(const id of ['home','manager','picker','settings'])get(id).hidden=page!==id;
      const supportPage=get('support'),preview=$('pc-support-preview');
      if(supportPage&&preview){supportPage.hidden=page!=='support';preview.open=page==='support';}
      for(const key of ['train','parent']){
        get('list-'+key).setAttribute('aria-pressed',String(key===kind));
        get('pick-'+key).hidden=key!==kind;
      }
      get('queue').hidden=kind!=='train';
      get('parents').hidden=get('auto-ditto-note').hidden=kind!=='parent';
      get('picker-title').textContent=kind==='train'?'添加训练成员':'添加繁育成员';
      get('config').hidden=page!=='home';if(next==='settings')for(const k of ['feed','belue'])get(k+'-detail').open=false;
      const body=$('pc-body');if(body)body.scrollTop=0;
      render();
    }
    function clearChoices(){
      selected[kind].clear();picker[kind].key=null;
      get(picker[kind].target).scrollTop=0;
    }
    for(const key of ['train','parent']){
      for(const action of ['manage','list'])get(action+'-'+key).onclick=()=>navigate('manager',key);
    }
    const wishUI=root.PCG_NURSERY_WISHLIST_UI?.bind(get,{scope:()=>scope,targets:()=>plan().targets,breeding:()=>breedingView(),parents:()=>parents,editable:()=>loaded&&collectReady&&!editingBlocked(),nurse:()=>feed.nurse,nurseFrame:()=>view?.scope===scope?view.nurse:null,nurseCandidates:()=>{const s=native.nurseryInventory({offset:0,limit:100,ids:[531]});return s?.scope===scope&&s.complete===true?s.rows.filter(m=>m.id===531&&['pc','nursery'].includes(m.location)):[];},setNurse:nurse=>new Set([...queue,...parents,{uid:nurse.uid}].map(x=>x.uid)).size<=128&&applyEdit(queue,parents,mode,normalizeFeed({...feed,nurse}),collectPreference),spiky:()=>plan().spiky,spikyPreview:uid=>{const s=native.nurseryCycle([uid],false,false,{preview:true,spikyUid:uid});return s?.scope===scope&&s.snapshotComplete===true?s.breeding?.spiky?.find(x=>x.uid===uid)||null:null;},spikyCandidates:()=>{const s=native.nurseryInventory({offset:0,limit:100,ids:[25,26]});return s?.scope===scope&&s.complete===true?s.rows.filter(m=>configurable(m)&&m.breedingEligible===true&&[25,26].includes(m.id)):[];},setSpiky:(spiky,m)=>{if(m&&m.uid!==spiky.uid)return false;const ps=m&&!parents.some(p=>p.uid===m.uid)?[...parents,{uid:m.uid,id:m.id,shiny:m.shiny,ditto:false}]:parents;return applyEdit(queue,ps,spiky.enabled&&mode==='train'?'auto':mode,normalizeFeed({...feed,breeding:{...plan(),spiky}}),collectPreference);},parentSeated:uid=>view?.scope===scope&&view.snapshotComplete===true?view.residents.some(m=>m.uid===uid):null,parentPairAuto:()=>plan().autoParents===true,setParentPairAuto:on=>applyEdit(queue,parents,mode,normalizeFeed({...feed,breeding:{...plan(),autoParents:on,...(plan().temporaryParents?.auto?{temporaryParents:{...plan().temporaryParents,enabled:on}}:{})}}),collectPreference),parentPair:()=>plan().temporaryParents,setParentPair:pair=>applyEdit(queue,parents,mode,normalizeFeed({...feed,breeding:{...plan(),temporaryParents:pair}}),collectPreference),automatic:()=>plan().wishAuto===true,order:()=>plan().wishOrder||[],liveScope:()=>native.liveScope?.(),setAutomatic:(on,order)=>applyEdit(queue,parents,mode,normalizeFeed({...feed,breeding:{...plan(),wishAuto:on,wishOrder:order}}),collectPreference),commit:next=>applyEdit(queue,next,mode,orderGoals(next)),browse:()=>{navigate('picker','parent');get('parent-market').value='wish-only';picker.parent.key=null;render();},invalidate:()=>{picker.parent.key=null;futureKey='';render();}});get('goal-home').onclick=()=>navigate('manager','parent');
    get('back').onclick=get('close').onclick=()=>navigate('home');
    if(get('support-open')&&get('support-back')){get('support-open').onclick=()=>navigate('support');get('support-back').onclick=()=>navigate('home');}
    get('options').onclick=get('config').onclick=()=>navigate('settings');
    get('ordinary-setting').onclick=()=>{if(get('ordinary-setting').dataset.goal==='true'){navigate('manager','parent');return;}navigate('settings');get('training-parents').focus?.();};
    get('pick').onclick=()=>navigate('picker');get('cancel').onclick=()=>navigate('manager');
    get('clear').onclick=()=>{clearChoices();render();};
    get('sort').onclick=()=>{sorting=!sorting;expanded='';goalEditor=null;render();};
    for(const value of ['auto','train','breed'])get(value).onclick=()=>applyEdit(queue,parents,value,feed);
    function resetInventory(){
      selected.train.clear();selected.parent.clear();expanded='';drag=null;goalEditor=null;get('parent-qty').value='';resetFuture(true);
      inventory=new Map();scan=null;inventoryAt=0;inventoryReady=false;inventoryError=false;inventoryUnlocked=null;visibleIds={train:new Set(),parent:new Set()};
      listedInventory=null;listedAt=0;listedKey='';
      for(const [key,p] of Object.entries(picker)){p.page=0;get(p.prefix+'search').value='';get(p.prefix+'shiny').value=key==='train'?'shiny':'all';get(p.prefix+'levels').value=key==='train'?'unfinished':'all';}get('parent-rarity').value='all';get('parent-market').value='level';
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
    // 按当前账号定向读取，空结果表示不在当前可读库存；失败不能冒充空库存。
    function readTargeted(uids){
      if(!scope||typeof native.nurseryInventory!=='function'||uids.length>128)return null;
      const rows=new Map();try{
        for(let i=0;i<uids.length;i+=FETCH){
          const batch=uids.slice(i,i+FETCH),r=native.nurseryInventory({offset:0,limit:batch.length,uids:batch});
          if(r?.scope!==scope||r.complete!==true||!Array.isArray(r.rows)||r.offset!==0||r.total!==r.rows.length||r.nextOffset!=null||r.rows.length>batch.length)return null;
          for(const m of r.rows){if(!member(m)||!batch.includes(m.uid)||rows.has(m.uid))return null;rows.set(m.uid,m);}
        }
      }catch{return null;}return rows;
    }
    function refreshListed(now,force=false){
      const uids=ids(),key=JSON.stringify([scope,uids]);
      if(!force&&key===listedKey&&now>=listedAt&&now-listedAt<2000)return;
      listedAt=now;listedKey=key;listedInventory=readTargeted(uids);
    }
    function freshMembers(kind){
      const uids=[...selected[kind]];
      if(!uids.length||uids.length>128||new Set([...ids(),...uids]).size>128)return null;
      const rows=readTargeted(uids);if(rows?.size!==uids.length)return null;
      return uids.every(u=>{const m=rows.get(u),old=inventory.get(u);return configurable(m)&&old?.id===m.id&&old.shiny===m.shiny;})?uids.map(u=>rows.get(u)):null;
    }
    const key=()=>scope?'pcg.nursery.queue.v1.'+String(root.PCG_ROAD_SHINY.hash(scope)):'';
    const coordinate=root.PCG_OPERATION_CLIENT?.create(undefined,{module:'nursery'})||{alive:()=>false,run:async()=>({acquired:false,reason:'后台培育操作协调暂不可用'}),hold:async()=>({acquired:false,reason:'后台培育操作协调暂不可用'})};
    const journal=root.PCG_NURSERY_RESUME.create(storage,s=>'pcg.nursery.session.v2.'+String(root.PCG_ROAD_SHINY.hash(s)),undefined,coordinate);
    const ledger=root.PCG_NURSERY_TARGETS?.createLedger(storage,s=>'pcg.nursery.targets.v1.'+String(root.PCG_ROAD_SHINY.hash(s)));
    function readCycle(uids,collect=false,feeding=false,forcePreview=false){
      const activeForecast=mode!=='train'&&(executor.enabled||restore?.active||autoRestart||transitioning)&&
        (feed.breeding?.trainingParents===true||!!feed.breeding?.targets?.length||feed.shinyPolicy==='smart');
      const snapshot=native.nurseryCycle(uids,collect,feeding,{preview:forcePreview===true||previewVisible()||!!activeForecast,watchUids:ledger?.watch(scope)||[],supportProbe:pulsing===true,supportFresh:executor?.pendingKind==='supportAuto',supportProgress:root.PCG_NURSERY_SUPPORT_UI?.supportProgressProof(view,scope,feed)});
      const observed=!snapshot||snapshot.scope!==scope||!loadedData||!feed.breeding||!snapshot.breeding||!ledger?snapshot:{...snapshot,breeding:{...snapshot.breeding,progress:ledger.observe(scope,feed.breeding,snapshot.breeding)}};
      // Only share executor -> display within the same synchronous pulse. Never feed cached display evidence to the executor.
      if(pulsing&&feeding){const expected=new Set(ids());if(uids.length===expected.size&&uids.every(u=>expected.has(u)))pulseSnapshot=observed;}
      return observed;
    }
    const executor=root.PCG_NURSERY_EXECUTOR.create({doc:root.document,read:readCycle,guard:options.guard,lock:options.lock,unlock:options.unlock,journal,coordinate,
      parentPairChange:(proposal,s)=>{if(s.scope!==scope||editingBlocked())return false;if(proposal.nurse)return applyEdit(queue,parents,mode,normalizeFeed({...feed,nurse:proposal.nurse}),collectPreference);if(!plan().autoParents)return false;const next={...plan()};if(proposal.clear){delete next.temporaryParents;next.autoParentLastK=proposal.k;}else next.temporaryParents=proposal;return applyEdit(queue,parents,mode,normalizeFeed({...feed,breeding:next}),collectPreference);},arm:(s,q,c,p,m,f)=>native.nurseryArm(s,q,c,p,m,f),disarm:g=>native.nurseryDisarm(g),returnResident:(i,t,g)=>native.nurseryReturn(i,t,g),addResident:(i,g)=>native.nurseryAdd(i,g),eggAction:(i,g)=>native.nurseryEggAction(i,g),feedAction:(i,g)=>native.nurseryFeed(i,g),dismissResult:(i,g)=>native.nurseryDismiss(i,g),
      status:s=>{message=s.text;if(s.phase==='stopped')needsDiagnosis=true;if(!pulsing)renderStatus();}});
    const ids=()=>[...new Set([...queue,...parents].map(q=>q.uid).concat([feed.nurse?.uid,feed.nurse?.loan?.home].filter(Boolean)))];
    const busy=()=>transitioning||!!restore?.active||autoRestart||executor.phase==='armed'||executor.pending;
    const editingBlocked=()=>transitioning||!!restore?.pending||executor.pending||!!recovery;
    const pendingIds=rec=>{
      const i=rec?.pending?.intent;
      return [...new Set([i?.uid,i?.replacement,rec?.feed?.nurse?.uid,...(i?.residentUids||[])].filter(validUid))];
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
    function renderStatus(){const state=executor;goalEditorStatus();
      // 会话授权与实际动作分开：已启用但遇到安全门槛时显示当前真正阻塞项。
      const waiting=restore?.active?gateReason(view,!!restore.pending,eggPending(restore)):state.phase==='armed'&&!state.pending&&
        /^(后台监测中|已启用|已恢复上次)/.test(message)?gateReason(view,true,get('collect').checked&&view?.eggs?.some(e=>e.ready===true)):'';
      const active=state.enabled||!!restore?.active||autoRestart;
      const toggle=get('start');toggle.textContent=active?'自动托管 · 开':syncRetryAt?'正在核实托管':'自动托管 · 关';toggle.setAttribute('aria-checked',String(active));
      toggle.disabled=!active&&(!collectReady||!loaded||!scope||view?.scope!==scope||inventoryUnlocked===false||busy()||!!recovery);
      const train=queue.filter(m=>!m.retireOnly),breed=parents.filter(m=>!m.retireOnly&&!m.ditto);
      const live=view?.scope===scope&&view?.snapshotComplete===true&&Array.isArray(view.residents)&&Array.isArray(view.candidates),res=live?view.residents:[],pc=live?view.candidates:[];
      const rows=new Map(active?[...pc,...res].map(m=>[m.uid,m]):[]), seated=new Set(res.map(m=>m.uid));
      const working=state.phase==='armed'&&live;
      const pending=state.pending,pendingKind=state.pendingKind,workMode=state.pendingMode;
      const training=mode==='breed'?'未开启':!active?'未开启':!train.length?'等待条件':working&&train.every(q=>rows.get(q.uid)?.level>=q.target)&&!train.some(q=>seated.has(q.uid))?'已完成':
        working&&(pending&&workMode==='train'||train.some(q=>seated.has(q.uid)&&rows.get(q.uid).level<q.target))?'运行中':'等待条件';
      const goals=feed.breeding?.targets||[],canTrainBreed=feed.breeding?.trainingParents===true&&train.length>0;
      const goalProgress=goals.map(t=>view?.breeding?.progress?.find(p=>p.id===t.id));
      const goalComplete=goals.length>0&&goalProgress.every((p,i)=>p&&!p.unknown&&!p.mismatch&&p.obtained>=goals[i].quantity);
      const trainStill=canTrainBreed&&train.some(q=>!(rows.get(q.uid)?.level>=q.target));
      let selection=null;
      if(working&&mode!=='train'&&feed.breeding)try{selection=root.PCG_NURSERY_CYCLE?.roster({queue,parents,mode,feed},view);}catch{}
      const ordinaryGoal=selection?.decision?.reason?.includes('目标设置允许普通产蛋')===true;get('ordinary-setting').dataset.goal=String(ordinaryGoal);get('ordinary-setting').textContent=ordinaryGoal?'未来闪蛋未核实 · 管理目标／允许普通产蛋 ›':'暂无匹配闪蛋 · 设置训练兼任 ›';get('ordinary-setting').hidden=page!=='home'||(!ordinaryGoal&&(feed.breeding?.trainingParents===true||!selection?.decision?.reason?.includes('等待训练兼任')));
      const settled=selection?.mode==='breed'&&selection.target?.length>=2&&selection.target.every(m=>seated.has(m.uid));
      const breedActive=!!(working&&(pending&&workMode==='breed'||settled));
      const breeding=mode==='train'||!active?'未开启':breedActive?'运行中':goalComplete&&!trainStill?'已完成':'等待条件';
      const activeBreeding=breed.length||canTrainBreed||goals.length;
      const collection=!collectPreference||!active?'未开启':pending&&['collect','resolve'].includes(pendingKind)?'运行中':'等待条件';
      get('training-state').textContent=training;get('breeding-state').textContent=breeding;get('collection-state').textContent=collection;
      const streams=[...(train.length&&mode!=='breed'?[training]:[]),...(activeBreeding&&mode!=='train'?[breeding]:[]),...(collectPreference?[collection]:[])];
      get('state').textContent=recovery?'待核实':syncRetryAt?'恢复中':!active?'未开启':pending||streams.includes('运行中')?'运行中':streams.length&&streams.every(s=>s==='已完成')?'已完成':'等待条件';
      const empty=active&&!queue.length&&!parents.length&&!collectPreference;
      get('training-state').title=!train.length?'尚未添加训练成员':training==='已完成'?'名单内成员均已达到目标等级':'';
      get('breeding-state').title=!activeBreeding?'尚未添加亲代':breeding==='已完成'?'定向目标已确认获得':'';
      get('collection-state').title=!collectPreference?'未勾选自动收蛋':collection==='等待条件'?'只收已就绪且允许收取的蛋':'';
      get('message').textContent=pending?message+' · 本次核实结束后可修改':empty?'暂无任务，添加名单或开启收蛋后自动继续':get('state').textContent==='已完成'?'当前名单目标已完成，保留托管等待新任务':waiting?(restore?.active?'等待接管：':'等待：')+waiting:message;
      for(const value of ['auto','train','breed']){
        get(value).disabled=editingBlocked();get(value).setAttribute('aria-pressed',String(value===mode));
      }
      const hint=get('message');
      const retiring=queue.filter(q=>q.retireOnly&&seated.has(q.uid));
      if(retiring.length&&!pending&&!recovery){
        const status=active?hint.textContent:'开启托管后取回';
        hint.textContent='待取回 '+retiring.length+' 只 · '+status;
      }
      if(active&&!pending&&!recovery&&!waiting&&/^(已启用|后台监测中|已恢复上次|训练名单已就位|新托管方案已应用)/.test(hint.textContent)){
        if(breedActive&&selection?.decision?.kind==='parent'){
          const d=selection.decision,m=rows.get(d.uid),action=d.opportunity==='natural'?'预计自然闪':d.opportunity==='preloaded'?'预计预存加成可闪':d.useBerry?'计划智能喂靛莓果':d.opportunity==='bridge'?'推进蛋序 · 预计 '+d.distance+' 枚后可闪':'预计普通蛋';
          hint.textContent=(m?name(m.id)+' · ':'')+(d.targetId?'定向繁育':'兼任亲代')+' · '+action;
        }else if(training==='运行中')hint.textContent=mode==='auto'&&view.eggs?.length===view.eggCap?'蛋位已满，正在训练，等待孵化':mode==='auto'&&selection?.decision?.kind==='unknown'?'正在训练 · 繁育：'+(selection.decision.reason||'下一枚蛋待核实'):'正在训练，达到目标等级后轮换';
        else if(breeding==='运行中')hint.textContent='亲代已就位，等待产蛋';
        else if(view?.eggs?.length===view?.eggCap&&!collectPreference&&activeBreeding)hint.textContent='蛋位已满，请手动收蛋';
        else if(selection?.decision?.kind==='unknown')hint.textContent=selection.decision.reason||'下一枚蛋待核实';
      }
      const flag=(title,on,value)=>'<span class="'+(on?'is-on':'')+'">'+title+' '+(value||(on?'开':'关'))+'</span>';
      const flags=flag('收蛋',collectPreference)+flag('喂果',feed.enabled)+(feed.breeding?.trainingParents?flag('兼任',true):'')+flag('靛莓果',feed.shinyReserve!==undefined,feed.shinyReserve===undefined?'关':feed.shinyPolicy==='smart'?'智能':'每蛋');
      if(get('flags').innerHTML!==flags)get('flags').innerHTML=flags;
      get('collect').disabled=!collectReady||editingBlocked();get('add').disabled=!loaded||!scope||editingBlocked()||!selected.train.size;get('parent-add').disabled=!loaded||!scope||editingBlocked()||!selected.parent.size;
      get('add').textContent='加入训练名单 · '+selected.train.size;
      get('parent-add').textContent='加入繁育名单 · '+selected.parent.size;
      const picks=[...selected.parent].map(u=>inventory.get(u)).filter(m=>m&&!m.ditto);
      const fresh=picks.filter(m=>!feed.breeding?.targets?.some(t=>t.id===m.eggSpecies));
      const proof=pickerProof(scope,fresh,ledger?.watch(scope)||[],Date.now(),page==='picker'&&kind==='parent'&&previewVisible());
      const limits=root.PCG_NURSERY_TARGETS.pickerLimits(fresh,proof),values=[...limits.values()],maximum=values.length&&values.every(c=>c!==null)?Math.min(...values.map(c=>c.max)):null;
      get('parent-qty').disabled=editingBlocked()||!fresh.length;get('parent-qty').max=maximum===null?'':String(maximum);
      const raw=String(get('parent-qty').value??'').trim(),custom=raw!=='',qty=Number(raw),valid=maximum!==null&&(!custom||nat(qty)&&qty>=1&&qty<=maximum);
      const production=valid?values.reduce((sum,c)=>sum+Math.max(0,(custom?qty:c.max)-(c.max-c.actual)),0):null;
      get('parent-limit').textContent=!picks.length?'同蛋种合并':!fresh.length?'加入已有目标，数量不变':
        maximum===null?'家族余量待核实，加入时重新核验':!valid?'各家族均须容纳，最多 '+maximum+' 只':
        (custom?'统一目标 '+qty+' 只':'按家族上限 · '+[...limits].slice(0,4).map(([id,c])=>name(id)+' '+c.max+' 只').join('；')+(limits.size>4?'；另 '+(limits.size-4)+' 种':''))+' · 新增 '+limits.size+' 个目标，需产闪蛋 '+production+' 颗';
      get('sort').textContent=sorting?'完成':'排序';
      for(const p of Object.values(picker))for(const suffix of ['search','shiny','levels'])get(p.prefix+suffix).disabled=false;get('parent-rarity').disabled=false;get('parent-market').disabled=false;renderRecovery();
    }
    function renderFeed(){
      get('feed-enable').checked=feed.enabled;get('feed-enable').disabled=editingBlocked();get('feed-options').hidden=!feed.enabled;
      const selectedShiny=feed.shinyReserve!==undefined,bonus=view?.feed?.belue;
      get('belue-enable').checked=selectedShiny;get('belue-enable').disabled=editingBlocked();get('belue-options').hidden=!selectedShiny;
      get('belue-reserve').disabled=editingBlocked()||!selectedShiny;
      get('training-parents').checked=feed.breeding?.trainingParents===true;get('training-parents').disabled=editingBlocked();
      get('belue-policy').value=feed.shinyPolicy==='smart'?'smart':'each';get('belue-policy').disabled=editingBlocked()||!selectedShiny;
      get('belue-note').textContent=feed.shinyPolicy==='smart'?'自然闪不用果；结果待核实时不消耗。':'每枚蛋用 1 颗，有预存时不重复喂。';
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
    const plan=()=>feed.breeding||{trainingParents:false,targets:[]};
    const breedingView=()=>view?.scope===scope&&view?.snapshotComplete===true?view.breeding:null;
    const goalState=t=>breedingView()?.progress?.find(p=>p.id===t.id);
    const previewVisible=()=>!root.document?.hidden&&!$('pc-panel')?.hidden&&!$('pc-growth-panel')?.hidden&&!$('pc-growth-nursery-body')?.hidden&&
      (typeof options.visible==='function'?options.visible():!!get('start').getClientRects?.().length||!!get('queue').getClientRects?.().length);
    function resetFuture(close=false){futureKey='';futurePaint=null;futureAt=0;get('future-list').innerHTML='';if(close)get('future').open=false;}
    function futureTick(now=Date.now()){
      if(page!=='home'||!get('future').open||!previewVisible())return;
      const box=get('future-list'),b=breedingView();if(!scope||!loaded||!b||!nat(b.eggIndex)){box.textContent=b?.reason||'等待核实当前蛋序';futureKey='';return;}
      const all=new Map([...(view.candidates||[]),...(view.residents||[])].map(m=>[m.uid,m]));
      const eligible=new Set([...parents.filter(p=>!p.retireOnly&&!p.ditto&&!p.autoDitto&&!p.manualDitto).map(m=>m.uid),
        ...(plan().trainingParents&&mode!=='train'?queue.filter(q=>!q.retireOnly&&all.get(q.uid)?.level<q.target).map(m=>m.uid):[])]);
      const modern=b.modernForecast===true;if(modern)for(const m of view.residents||[])if(!m.ditto)eligible.add(m.uid);const uids=[...eligible].filter(u=>modern?view.residents?.some(m=>m.uid===u&&!m.ditto):all.get(u)?.breedingEligible===true&&!all.get(u)?.ditto);
      if(!uids.length){futureKey='';box.textContent='暂无可核实的授权亲代';return;}
      if(!nat(b.boostQueued)||b.boostQueued>4||(modern&&(typeof b.modernKey!=='string'||!b.modernKey))){futureKey='';box.textContent='等待核实已喂果或当前辅助布局';return;}
      const wish=root.PCG_NURSERY_WISHLIST_UI?.project(scope,false,breedingView());const current=JSON.stringify([wish?.key,scope,b.eggIndex,b.boostQueued,uids,b.modernKey??null,b.opportunities?.filter(o=>eligible.has(o.uid)).map(o=>[o.uid,o.eggId,o.classification,o.deterministic])]);
      if(futureKey===current)return;futureKey='';futurePaint=null;if(now>=futureAt&&now-futureAt<1000){box.textContent='蛋序或亲代有变化，等待更新预测';return;}
      const horizon=modern?40:12;futureAt=now;let result;try{result=native.nurseryFuture?.(uids,horizon);}catch{}
      if(!result||result.scope!==scope||result.conditional!==true){box.textContent='预测数据待核实';return;}
      if(result.known!==true||!Array.isArray(result.rows)){box.textContent=result.reason||'游戏结果待核实';return;}
      if(result.eggIndex!==b.eggIndex||result.boostQueued!==b.boostQueued||modern&&result.layoutKey!==b.modernKey||result.horizon!==horizon||result.rows.length!==horizon||!result.rows.every((r,i)=>r&&r.offset===i&&nat(r.eggIndex)&&r.eggIndex===b.eggIndex+i&&r.boostQueued===Math.max(0,b.boostQueued-i)&&Array.isArray(r.opportunities)&&r.opportunities.length>0&&(!modern||r.opportunities.length===1&&uids.includes(r.opportunities[0]?.uid))&&r.opportunities.every(o=>o&&typeof o.uid==='string'&&(o.deterministic===false||o.deterministic===true&&nat(o.eggId)&&o.eggId>0&&['ordinary','natural','preloaded','berry-only'].includes(o.classification))))){box.textContent='预测数据待核实';return;}
      const labels={natural:'自然闪',preloaded:'已预存加成可闪','berry-only':'加靛莓果可闪'};
      const rows=result.rows.map(r=>{
        const helper=o=>modern&&nat(o.helper?.rank)&&o.helper.rank<=6&&typeof o.helper.berry==='boolean'?'闪百有效阶 '+o.helper.rank+(o.helper.berry?'＋靛莓果':'')+' 可闪':'';const hits=r.opportunities.filter(o=>eligible.has(o.uid)&&nat(o.eggId)&&o.eggId&&o.deterministic===true&&(Object.hasOwn(labels,o.classification)||helper(o)));const list=[...new Set(hits.map(o=>escape(name(o.eggId))+' · '+[labels[o.classification],helper(o)].filter(Boolean).join(' / ')+(Number.isFinite(wish?.score(o.eggId))?' · 愿望':'')))];
        const unknown=r.opportunities.some(o=>eligible.has(o.uid)&&o.deterministic!==true);
        const titles=modern?r.opportunities.filter(o=>eligible.has(o.uid)&&o.deterministic===true&&o.classification==='ordinary').map(o=>escape(name(o.eggId))+' · 普通').join('；'):'';return {shiny:!!list.length,wish:hits.some(o=>Number.isFinite(wish?.score(o.eggId))),html:'<div class="pc-nursery-future-row"><b>'+(r.offset===0?'下一枚':'+'+r.offset+' 枚')+(r.twin===true?' · 双胞胎':'')+'</b><span>'+(list.length?list.slice(0,4).join('；')+(list.length>4?' · 另 '+(list.length-4)+' 项':'')+(unknown?' · 部分待核实':''):unknown?'待核实':titles||'无已知闪光机会')+'</span></div>'};
      });futurePaint=()=>{const filter=get('future-filter').value,shown=rows.filter(r=>filter==='wish'?r.wish:filter==='shiny'?r.shiny:true);box.innerHTML=shown.map(r=>r.html).join('')||'本段没有符合筛选的闪光机会';};futurePaint();futureKey=current;
    }
    get('future-filter').onchange=()=>{if(futureKey&&get('future').open&&previewVisible())futurePaint?.();};get('future').ontoggle=()=>{if(!get('future').open)resetFuture();else futureTick();};
    function goalBlockedReason(){
      return recovery||restore?.pending?'上次操作结果待核实；请先核对并解除保护。':executor.pending?'本次培育操作尚在核实，完成后可修改。':transitioning?'正在应用托管方案，完成后可修改。':!loaded||!collectReady?'等待当前账号及托管名单读取完成。':'';
    }
    function freshGoalMember(t){
      const list=parents.filter(q=>t?.parents.includes(q.uid)&&!q.ditto&&!q.retireOnly);
      // Prefer a known representative; missing cache does not block opening the editor.
      const ordered=list.sort((a,b)=>Number(inventory.get(b.uid)?.eggSpecies===t.id)-Number(inventory.get(a.uid)?.eggSpecies===t.id));
      const rows=readTargeted(ordered.map(q=>q.uid));if(!rows)return null;
      for(const q of ordered){const m=rows.get(q.uid);if(configurable(m)&&m.id===q.id&&m.shiny===q.shiny&&m.eggSpecies===t.id)return m;}
      return null;
    }
    const goalFresh=s=>s?.scope===scope&&s.snapshotComplete===true&&s.sourceReady===true&&nat(s.observedAt)&&s.observedAt<=Date.now()&&Date.now()-s.observedAt<=5000;
    function goalEvidence(editor,t,s,fromInventory=false){
      const m=editor.member,wait=why=>({reason:why,at:s?.observedAt??0});
      if(!m)return wait('亲代身份或蛋种未核实，请重新读取');
      if(!goalFresh(s))return wait('蛋位或家族数据暂不可用、已过期，请重新核实');
      if(!t?.parents.includes(m.uid))return wait('亲代名单已变化，请重新核实');
      const breeding=s.breeding,cap=breeding?.opportunities?.find(o=>o.uid===m.uid&&o.eggId===t.id)?.capacity,
        stat=breeding?.progress?.find(p=>p.id===t.id);
      if(!cap||cap.known!==true||!nat(cap.remaining)||!stat||stat.unknown||!nat(stat.obtained)||!nat(stat.reserved))return wait('家族余量、已获记录或待孵蛋尚未核实');
      // The targeted inventory and native egg-family projection must agree at explicit verification.
      // Subsequent display-only refreshes use the same parent's live family capacity, not stale inventory.
      if(fromInventory&&m.familyRemaining!==cap.remaining)return wait('亲代家族余量与蛋位记录暂不一致，请稍后重试');
      const current={...m,familyRemaining:cap.remaining},maximum=quotaFor(current,breeding,t);
      if(maximum===null)return wait('当前家族累计目标上限待核实');
      return {at:s.observedAt,max:Math.min(999,maximum),maxQuantity:stat.maxQuantity,obtained:stat.obtained,reserved:stat.reserved,remaining:cap.remaining,familyOwned:stat.familyOwned,familyPending:stat.familyPending,actualAvailable:stat.actualAvailable};
    }
    function verifyGoal(){
      if(!goalEditor)return;
      const t=plan().targets.find(t=>t.id===goalEditor.id),editor=goalEditor;
      editor.error='';editor.member=freshGoalMember(t);let snapshot=null;
      try{snapshot=readCycle(ids(),false,true,true);}catch{}
      editor.evidence=goalEvidence(editor,t,snapshot,true);goalEditorStatus();
    }
    function goalEditorStatus(){
      const el=get('goal-editor');el.hidden=!(page==='manager'&&kind==='parent'&&goalEditor);
      if(el.hidden){parkGoal();return;}placeGoal();
      const editor=goalEditor,t=plan().targets.find(t=>t.id===editor.id),reason=goalBlockedReason(),e=editor.evidence;
      const valid=!!e&&!e.reason&&editor.scope===scope&&e.at<=Date.now()&&Date.now()-e.at<=5000,max=valid?e.max:null;
      const input=get('goal-qty');
      if(editor.autoDefault!=null&&input.value!==editor.autoDefault)editor.dirty=true;
      input.max=max===null?'':String(max);
      if(!editor.dirty&&max!==null){input.value=max>0?String(max):'';editor.autoDefault=input.value;}
      get('goal-proof').textContent=valid?'已核实 · 家族已拥有 '+(e.familyOwned??'待核实')+' · 家族原生空位 '+e.remaining+' · 本家族待孵闪 '+(e.familyPending??'待核实')+' 枚（本任务 '+e.reserved+'） · 本任务已获 '+e.obtained+' 只':'未核实 · '+(e?.reason||'上次数据已过期，请重新核实');
      get('goal-reload').hidden=valid;
      const room=valid?e.actualAvailable:null,typed=Number(input.value),over=valid&&(!nat(typed)||typed<1||typed>max);
      get('goal-limit').textContent=(reason?reason+' ':'')+(valid?'累计目标上限 '+max+' 只 · 实际还可补 '+room+' 只 · 已保存累计目标 '+(t?.quantity??'—')+' 只':'证据待核实，暂不能保存。已保存累计目标 '+(t?.quantity??'—')+' 只')+(over?' · 当前填写数量超出范围，请修改':'');
      get('goal-title').textContent='定向闪光 · '+name(editor.id);
      get('goal-error').textContent=editor.error||'';
      input.disabled=get('goal-normal').disabled=!!reason||max===null||max<1||!t||editor.scope!==scope;
      get('goal-save').disabled=input.disabled||over;
      const n=valid&&!over?needed(typed,e):null;
      get('goal-needed').textContent=reason||(!valid?(e?.reason||'等待核实目标上限'):over?(max?'请输入 1 至 '+max+' 之间的整数':'家族已无空位'):n===null?'还需产出数量待核实':'还需产出 '+n+' 颗目标闪蛋');
      for(const k of ['one','max','minus','plus'])get('goal-'+k).disabled=input.disabled||(k==='minus'&&typed<=1)||(k==='plus'&&typed>=max);
    }
    function showGoal(t){
      const body=$('pc-body');goalEditor={id:t.id,scope,member:null,error:'',evidence:null,autoDefault:null,dirty:false,scroll:body?.scrollTop??0};
      get('goal-qty').value='';get('goal-normal').checked=t.allowNormal;expanded='';render();
      verifyGoal();
      get('goal-title').focus?.({preventScroll:true});
      get('goal-editor').scrollIntoView?.({block:'nearest',behavior:'instant'});
    }
    function closeGoal(){
      const old=goalEditor;goalEditor=null;render();
      const body=$('pc-body');if(body&&old)body.scrollTop=old.scroll;
      if(old)get('parents').querySelector?.('[data-goal="'+old.id+'"]')?.focus?.({preventScroll:true});
    }
    // The single form moves only on opening/closing/changing target; live cards reconcile around it.
    function parkGoal(){const form=get('goal-editor'),park=get('goal-parking');if(form&&park?.append&&form.parentNode!==park)park.append(form);}
    function placeGoal(){const box=get('parents'),slot=goalEditor&&box.querySelector?.('[data-goal-slot="'+goalEditor.id+'"]'),form=get('goal-editor');if(slot&&form.parentNode!==slot)slot.append(form);}
    function updateParentCards(html){
      const box=get('parents'),open=[...(box.querySelectorAll?.('details[data-family-proof][open]')||[])].map(el=>el.dataset.familyProof);
      const restoreOpen=()=>{for(const id of open){const el=box.querySelector?.('details[data-family-proof="'+id+'"]');if(el)el.open=true;}};
      const form=get('goal-editor'),selector=goalEditor?'[data-goal-slot="'+goalEditor.id+'"]':'',slot=selector&&box.querySelector?.(selector);
      // 表单只在实际关闭、换目标或目标消失时移动；实时家族状态不会替换其它亲代图片。
      if(!slot||form.parentNode!==slot||!html.includes('data-goal-slot="'+goalEditor.id+'"'))parkGoal();
      patch(box,html,(old,next)=>old===slot&&old.contains?.(form)&&next.getAttribute('data-goal-slot')===old.getAttribute('data-goal-slot'));
      placeGoal();restoreOpen();
    }
    function render(){
      const res=view?.residents||[],pc=view?.candidates||[],wish=root.PCG_NURSERY_WISHLIST_UI?.project(scope,false,breedingView());wishUI?.render(wish);
      function select(kind,cache){
        const p=picker[kind],isParent=kind==='parent',market=isParent?get('parent-market').value||'level':'level';
        const query=get(p.prefix+'search').value,shiny=get(p.prefix+'shiny').value||'all',levels=get(p.prefix+'levels').value||'all',rarity=isParent?get('parent-rarity').value||'all':'all';
        const key=[inventory,queue,parents,query,shiny,levels,rarity,market,p.page,inventoryReady,inventoryError,isParent?wish?.key:null];if(p.key&&key.every((v,i)=>v===p.key[i]))return cache;
        const result=filterMembers([...inventory.values()],{query,shiny,levels,rarity,market,isParent,listed:isParent?parents:queue.filter(q=>!q.retireOnly),parents,wishScore:wish?.score});
        const pageCount=Math.max(1,Math.ceil(result.length/PAGE));p.page=Math.max(0,Math.min(p.page,pageCount-1));
        const list=result.slice(p.page*PAGE,(p.page+1)*PAGE);visibleIds[kind]=new Set(list.map(m=>m.uid));
        const label=result.length?(isParent?'选择百变怪或亲代':'选择训练成员'):inventoryError?'库存待核实':!inventoryReady?'正在读取库存':market==='top5'?'暂无可核实的热门蛋亲':market==='wish-only'?'暂无符合愿望且可繁育的亲代':'无符合筛选的成员';
        const opts=list.map(m=>{
          const info=isParent?(m.ditto?'':nat(m.familyRemaining)?' · 家族空位 '+m.familyRemaining+' 只':' · 家族余量待核实')+' · '+(rarityNames[tier(m,true)]||'未分类')+(validMarket(m)?' · 常规蛋 '+escape(name(m.eggSpecies))+(Number.isFinite(wish?.score(m.eggSpecies))?' · 愿望':'')+(['market','top5'].includes(market)?' · 价值 '+m.marketValue.toFixed(2):''):'')+(!m.ditto&&m.familyState==='unknown'?' · 家族待核实':''):promoted(m)?' · 已升阶':'';
          return '<label data-pcg-key="pick:'+escape(m.uid)+'"><input type="checkbox" value="'+escape(m.uid)+'"'+(selected[kind].has(m.uid)?' checked':'')+'>'+thumb(m.id,m.shiny)+'<span><b>'+escape(name(m.id))+(m.shiny?' ✦':'')+'</b><small>Lv.'+m.level+info+' · '+location(m)+'</small></span></label>';
        }).join('')||'<p>'+label+'</p>';
        if(opts!==cache)patch(get(p.target),opts);
        get(p.prefix+'result-count').textContent=(inventoryError?'库存待核实 · ':inventoryReady?'':'读取中 · ')+(market==='top5'?new Set(result.map(m=>m.eggSpecies)).size+' 蛋种 · ':'')+result.length+' 只'+(pageCount>1?' · '+(p.page+1)+'/'+pageCount+' 页':'');
        get(p.prefix+'prev').disabled=p.page===0;get(p.prefix+'next').disabled=p.page>=pageCount-1;
        key[8]=p.page;p.key=key;return opts;
      }
      lastOptions=select('train',lastOptions);
      lastParentOptions=select('parent',lastParentOptions);
      function thumb(id,shiny){return root.PCG_MON_VISUALS?.thumb?.(id,shiny,true)||'';}
      function rows(list,isParent,all=list){
        return list.map(q=>{const i=all.indexOf(q);const live=[...res,...pc].find(m=>m?.uid===q.uid),stored=page==='manager'?listedInventory?.get(q.uid):inventory.get(q.uid),m=live||stored,label=live?(res.some(m=>m?.uid===q.uid)?'培育中':'电脑'):stored?location(stored):page==='manager'&&listedInventory?'不在当前库存':'状态待核实',id=m?.id??q.id,shiny=m?m.shiny===true:q.shiny===true;
          const desc=isParent?(m?'Lv.'+m.level+' · ':'')+(m?.ditto||q.ditto?'百变怪 · ':'亲代 · ')+label+(q.autoDitto?' · 自动安排':q.manualDitto?' · 手选替换旧百变怪':q.retireOnly?' · 仅退回旧百变怪':'')+(m?.familyState==='full'?' · 家族已满 · 跳过':m?.familyState==='unknown'&&!m.ditto?' · 家族待核实':''):(m?'Lv.'+m.level+' → ':'目标 Lv.')+q.target+' · '+(m?.level>=q.target?'已达标':feed.breeding?.trainingParents&&res.some(r=>r.ditto)&&res.filter(r=>!r.ditto&&r.breedingEligible===true).length===1&&res.some(r=>r.uid===q.uid)?'兼任亲代':label==='培育中'?'训练中':label==='电脑'?'候补':label);
          const verified=stored?.uid===q.uid&&stored.id===id&&stored.shiny===shiny?stored:null,rarity=isParent?tier(live?.rarity!=null?live:verified):'unknown';
          const eggRarity=verified?.eggRarity,eggBadge=rarityNames[eggRarity]&&eggRarity!==rarity?' · 蛋种'+rarityNames[eggRarity]:'';
          const badge=isParent?'<span class="pc-nursery-rarity" data-rarity="'+rarity+'" title="亲代本体稀有度">'+(rarityNames[rarity]||'稀有度未知')+'</span>'+escape(eggBadge)+' · ':'';
          const blocked=editingBlocked()?' disabled':'',open=expanded===q.uid,identity=isParent?' data-uid="'+escape(q.uid)+'"':'';
          const controls=sorting?'<button type="button" aria-label="提高优先级" data-index="'+i+'"'+identity+' data-move="-1"'+(i?blocked:' disabled')+'>↑</button><button type="button" aria-label="降低优先级" data-index="'+i+'"'+identity+' data-move="1"'+(i<all.length-1?blocked:' disabled')+'>↓</button>':
            isParent?'<button type="button" data-top="'+i+'"'+identity+' title="置顶" aria-label="置顶'+escape(name(id))+'"'+(i?blocked:' disabled')+'>⇧</button><button type="button" data-remove="'+i+'"'+identity+' aria-label="移除'+escape(name(id))+'" title="移除亲代（在培育中会取回并重置本轮计数）"'+blocked+'>×</button>':
            '<button type="button" data-more="'+i+'" aria-expanded="'+open+'" aria-label="管理'+escape(name(id))+'">⋮</button>';
          const warning=!isParent&&parents.some(p=>p.uid===q.uid)?'仍在繁育名单，移除训练任务后保留在位':'取回将重置本轮培养计数';
          const editor=open?'<div class="pc-nursery-edit">'+(!isParent?'<label>目标 <input type="number" min="1" max="100" value="'+q.target+'"></label><button type="button" data-level="'+i+'"'+blocked+'>保存</button>':'')+
            '<button type="button" data-top="'+i+'"'+(i?blocked:' disabled')+'>置顶</button><button type="button" data-remove="'+i+'"'+blocked+'>移除</button>'+
            (label==='培育中'?'<span>'+warning+'</span>':'')+'</div>':'';
          return '<article data-pcg-key="member:'+escape(q.uid)+'" data-row="'+i+'" draggable="'+(sorting&&!blocked)+'">'+thumb(id,shiny)+'<b>'+escape(name(id))+(shiny?' ✦':'')+'</b><small>'+badge+escape(desc)+'</small><div class="pc-nursery-order">'+controls+'</div>'+editor+'</article>';
        }).join('')||(isParent?'<p>尚未添加繁育名单。</p>':'<p>尚未添加训练名单。</p>');
      }
      function preview(id,title,entries){
        const node=get(id),icons=entries.slice(0,4).map(q=>thumb(q.id,q.shiny)).join(''),caption=title+' '+entries.length,old=previewCache.get(node);
        // 原生图标 load/error 会修改 DOM 属性及 src，不能拿序列化后的 HTML 与模板比较。
        if(old?.icons===icons&&old.caption===caption)return;
        if(old?.icons===icons&&node.firstElementChild)node.firstElementChild.textContent=caption;else patch(node,'<span>'+caption+'</span>'+icons);
        previewCache.set(node,{icons,caption});
      }
      const waiting=queue.filter(q=>!q.retireOnly&&!res.some(m=>m.uid===q.uid)&&(pc.find(m=>m.uid===q.uid)?.level??inventory.get(q.uid)?.level??0)<q.target);
      preview('standby','候补',waiting);preview('breeders','亲代',parents.filter(q=>!q.retireOnly));
      const retiring=queue.filter(q=>q.retireOnly);
      const r=rows(queue.filter(q=>!q.retireOnly),false)+(retiring.length?'<p>待取回 '+retiring.length+' 只 · '+retiring.map(q=>escape(name(q.id))).join('、')+'</p>':'');
      const targets=plan().targets,focus=targets.find(t=>{const p=goalState(t);return p&&!p.unknown&&!p.mismatch&&p.obtained<t.quantity;})||targets.find(t=>{const p=goalState(t);return !p||p.unknown||p.mismatch;})||targets[0];
      get('goal-home').hidden=!focus;if(focus){const p=goalState(focus);get('goal-summary').textContent=name(focus.id)+' ✦ · '+(p&&!p.unknown?'已获 '+p.obtained+'/'+focus.quantity+' · 待孵 '+p.reserved:'目标 '+focus.quantity+' 只 · 待核实');}
      let p='';
      if(targets.length&&!sorting){
        const assigned=new Set(targets.flatMap(t=>t.parents));
        for(const t of targets){
          const g=goalState(t),known=g&&!g.unknown&&nat(g.obtained)&&nat(g.reserved);
          const b=breedingView(),evidence=known&&nat(g.maxQuantity)&&nat(g.familyFree)&&nat(g.familyPending)&&nat(g.actualAvailable);
          const familyOps=b?.opportunities?.filter(o=>t.parents.includes(o.uid))||[],missingParent=familyOps.length>0&&familyOps.every(o=>o.reason==='亲代不在当前背包或培育屋');
          const proofReason=familyOps.find(o=>o.capacity?.known!==true)?.capacity?.reason;
          const familyInfo=evidence?'家族已拥有 '+(g.familyOwned??'待核实')+' · 家族原生空位 '+g.familyFree+' · 本家族待孵闪 '+g.familyPending+' · 实际还可补 '+g.actualAvailable:(proofReason||'家族当前空位待核实');
          const family=parents.filter(q=>t.parents.includes(q.uid)),lead=family[0],op=b?.opportunities?.find(o=>o.uid===lead?.uid&&o.eggId===t.id&&o.deterministic===true);
          const next=op?.conditional===true?'单亲代试算：'+(({natural:'自然闪',preloaded:'已预存加成','berry-only':'用果可闪',ordinary:'普通'})[op.classification]||'待核实'):(({natural:'下一枚自然闪',preloaded:'下一枚已预存加成','berry-only':'下一枚用果可闪',ordinary:'下一枚普通'})[op?.classification]||'下一枚待核实');
          const n=evidence?needed(t.quantity,g):null,tip=g?.mismatch?'预测不符 · 暂停定向':!evidence?(missingParent?'亲代不在当前库存':'进度待核实'):t.quantity>g.maxQuantity?'家族空位不足':n===0?(g.obtained>=t.quantity?'已达标':'等待孵化'):'还需产出 '+n+' 颗';
          const bar=known?'<progress max="'+t.quantity+'" value="'+Math.min(t.quantity,g.obtained+g.reserved)+'" aria-label="已获得与待孵闪蛋合计"></progress>':'';
          p+='<section class="pc-nursery-family-card" data-goal-card="'+t.id+'"><div class="pc-nursery-goal">'+thumb(t.id,true)+
            '<div><b>'+escape(name(t.id))+' · 定向闪光</b><strong>'+tip+'</strong>'+
            '<small>已获 '+(known?g.obtained:'—')+' · 待孵 '+(known?g.reserved:'—')+' · 目标 '+t.quantity+'</small>'+bar+'</div>'+
            '<button type="button" data-goal="'+t.id+'" aria-expanded="'+(goalEditor?.id===t.id)+'">'+(goalEditor?.id===t.id?'收起':'改目标')+'</button></div>'+
            '<div data-goal-slot="'+t.id+'"></div><div class="pc-nursery-goal-parents">'+(lead?rows([lead],true,parents):'')+
            '<small class="pc-nursery-next">首选亲代 · '+next+'</small>'+
            '<details data-family-proof="'+t.id+'" class="pc-goal-calculation"><summary>家族详情'+(family.length>1?' · 其他亲代 '+(family.length-1):'')+'</summary><small>'+escape(familyInfo)+'</small>'+(family.length>1?rows(family.slice(1),true,parents):'')+'</details></div></section>';
        }
        const regular=parents.filter(q=>!assigned.has(q.uid));if(regular.length)p+='<div class="pc-nursery-group">百变怪</div>'+rows(regular,true,parents);
      }else p=rows(parents,true);
      if(r!==lastRows){lastRows=r;patch(get('queue'),r);}
      if(p!==lastParents){lastParents=p;updateParentCards(p);}
      goalEditorStatus();get('train-count').textContent=String(queue.filter(q=>!q.retireOnly).length);get('parent-count').textContent=String(parents.filter(p=>!p.retireOnly).length);const automatic=parents.find(p=>p.autoDitto);get('auto-ditto-note').textContent=mode==='train'?'仅训练，不自动寻找新百变怪':automatic?'自动百变怪 · '+(automatic.shiny?'异色':'非异色')+'（本轮已固定）':parents.some(p=>p.ditto&&!p.retireOnly)?'百变怪 · 手选优先':parents.length?'自动百变怪 · 异色优先（开始托管时确定）':'自动百变怪 · 有亲代名单后自动安排';renderFeed();renderStatus();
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
      return readCycle(pendingIds(rec),rec.collectEggs===true||['resolve','collect'].includes(rec.pending?.intent.kind),rec.pending?.intent.kind==='feed',rec.pending?.intent.kind==='parentSwap');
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
    const temporary=e=>['BUSY','STORAGE','CHANGED'].includes(e?.code);
    function syncLater(){syncRetryAt=Date.now()+1500;resync=true;collectReady=false;message='等待上次名单和托管授权恢复';renderStatus();}
    async function sync(s){
      if(!s||s===scope&&(!resync||syncRetryAt&&Date.now()<syncRetryAt))return;
      const firstAccount=s===scope&&syncRetryAt?syncCanRestore:!scope||resync&&s===scope,oldScope=scope,old=restore;syncCanRestore=firstAccount;syncRetryAt=0;restoreRetryAt=0;resync=false;
      if(old?.active)journal.pause(oldScope,old.session).catch(()=>{});
      restore=null;transitioning=false;autoRestart=false;setRecovery(null);needsDiagnosis=false;recoveryAt=0;executor.disable();scope=s;queue=[];parents=[];mode='auto';feed=normalizeFeed(null);loaded=loadedData=false;view=null;lastOptions=lastRows=lastParentOptions=lastParents='';collectReady=collectPreference=false;get('collect').checked=false;resetInventory();
      const rev=++revision,k=key();render();await write;
      let stored;try{if(!storage?.get)throw Error('存储未就绪');stored=(await storage.get(k))?.[k];}catch{if(rev===revision&&scope===s)syncLater();return;}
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
      }catch(e){if(rev===revision&&scope===s){if(temporary(e)){syncLater();return;}await diagnoseRecovery(s,rev);}}
      if(rev===revision&&scope===s){collectReady=true;get('collect').checked=collectPreference;
        if(stored!=null&&stored?.feed?.breeding===undefined){save();if(!recovery)message='培育方案已升级，旧亲代名单已清空；训练和果子设置已保留，请重新选择繁育目标后开启托管';}
        render();}
    }
    async function restoreWhenReady(){
      const r=restore;if(transitioning||!r||!loaded||Date.now()<restoreRetryAt||!(r.pending?canRestore(view,r):canArm(view)))return;
      const rev=revision,s=scope;transitioning=true;renderStatus();
      try{
        let rec=await journal.inspect(s,queue,parents,mode,feed);
        if(rev!==revision||scope!==s||restore!==r)return;
        if(!rec||rec.session!==r.session){restore=null;message='上次托管授权已变化，未自动恢复';return;}
        const observed=rec.pending?pendingSnapshot(rec):readCycle(ids(),rec.collectEggs,root.PCG_NURSERY_FEED.active(feed));if(!(rec.pending?canRestore(observed,rec):canArm(observed)))return;
        if(rec.pending){
          const result=root.PCG_NURSERY_CYCLE.verify(rec.pending.intent,rec.pending.before,observed,Date.now());
          if(result.kind!=='verified'&&result.kind!=='not-performed'){
            await journal.pause(s,rec.session);
            if(rev===revision&&scope===s){restore=null;await diagnoseRecovery(s,rev);}return;
          }
          rec=await journal.settle(s,rec.session,rec.pending.id,result.pause===true);
        }
        if(rev!==revision||scope!==s||restore!==r)return;
        const fresh=readCycle(ids(),false,true);
        if(!rec.active){restore=null;message='上次操作已核实，托管仍暂停';return;}
        if(!canArm(fresh)){restore=rec;return;}
        if(!executor.enable(s,rec.collectEggs,rec)){restore=rec;restoreRetryAt=Date.now()+1500;message='等待原生托管授权恢复';}
        else {restore=null;restoreRetryAt=0;message='已恢复上次明确授权的托管';}
      }catch(e){if(rev===revision&&scope===s){if(temporary(e)){restoreRetryAt=Date.now()+1500;message='等待后台托管记录核实';}else{restore=null;await diagnoseRecovery(s,rev);}}}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    }
    function pulseForDisplay(){pulseSnapshot=null;pulsing=true;try{executor.pulse();}finally{pulsing=false;}const next=root.PCG_NURSERY_SUPPORT_UI?.autoPairChange(feed.supportAuto,pulseSnapshot,scope);if(next&&executor.enabled&&!editingBlocked()&&!executor.supportAutoStatus?.().updating){const s=scope,rev=revision;void executor.updateSupportAuto(next,async f=>{if(scope!==s||revision!==rev)throw Error('自动配对账号或名单已变化');feed=f;save();await write;if(scope!==s||revision!==rev||!await savedConfig())throw Error('自动配对保存未确认');render();});}return pulseSnapshot;}
    function tick(){
      if(suspended)return;const now=Date.now();
      // 最短复核间隔本来就是250ms；先限频，再查布局/复制托管状态。
      if(now-latest<250)return;
      const visible=typeof options.visible==='function'?options.visible():!!get('start').getClientRects?.().length||!!get('queue').getClientRects?.().length;
      const period=executor.pending?250:busy()||visible?500:1000;
      if(now-latest<period)return;latest=now;if(wishUI?.synchronize(now))return;
      // 隐藏、已载入且未授权托管时只核对账号，不扫描完整养成库存。
      // 启动恢复、未结算操作、待取回名单以及实际运行中的任务仍走原来完整验证。
      if(!visible&&loaded&&collectReady&&!transitioning&&!autoRestart&&!restore&&!recovery&&!needsDiagnosis&&!executor.pending&&
        !queue.some(x=>x.retireOnly)&&!parents.some(x=>x.retireOnly)&&typeof native.liveScope==='function'&&native.liveScope()===scope){
        // Armed work takes its own fresh, permission-specific snapshot. No duplicate display/fruit read while hidden.
        if(executor.phase==='armed'){const previous=message,phase=executor.phase,s=pulseForDisplay();if(s)view=s.scope===scope?s:null;if(message!==previous||executor.phase!==phase)renderStatus();}return;
      }
      // 普通托管先复用执行器已核实投影。
      const pulsed=executor.phase==='armed'&&!restore&&!transitioning&&!autoRestart&&!recovery&&!needsDiagnosis&&loaded&&collectReady&&!queue.some(x=>x.retireOnly)&&!parents.some(x=>x.retireOnly);
      const snapshot=(pulsed&&pulseForDisplay())||readCycle(ids(),false,true),next=typeof snapshot?.scope==='string'?snapshot.scope:'';
      if(next&&(next!==scope||resync))sync(next);else view=next===scope?snapshot:null;
      if(goalEditor?.member&&goalEditor.scope===scope){
        const t=plan().targets.find(t=>t.id===goalEditor.id);
        // Use the native already-read snapshot; no new native scan on background refresh.
        goalEditor.evidence=goalEvidence(goalEditor,t,view);
      }
      if(!next){inventory=new Map();scan=null;inventoryReady=false;inventoryAt=0;inventoryError=true;inventoryUnlocked=null;visibleIds={train:new Set(),parent:new Set()};listedInventory=null;listedKey='';}
      if(loadedData&&!loaded&&scope)loaded=executor.edit(scope,queue,parents,mode,feed);
      restoreWhenReady();recoverWhenReady();
      if(loaded&&scope&&view?.scope===scope&&view.snapshotComplete===true&&view.sourceReady===true&&view.observedAt<=now&&now-view.observedAt<=1500&&!editingBlocked()&&queue.some(q=>q.retireOnly&&(executor.wasRetired(q.uid)||!view.residents.some(m=>m.uid===q.uid)))){
        applyEdit(queue.filter(q=>!q.retireOnly||!executor.wasRetired(q.uid)&&view.residents.some(m=>m.uid===q.uid)),parents,mode,feed);
      }
      if(!pulsed)executor.pulse();
      if(visible){if(next===scope&&(!inventoryReady||page==='picker'))advanceInventory(now);if(next===scope&&page==='manager')refreshListed(now);render();futureTick(now);}
      else if(pulsed)renderStatus();
    }
    function rejectBatch(reason){
      message=reason;if(goalEditor)goalEditor.error=reason;inventoryAt=0;scan=null;renderStatus();
    }
    function addBatch(type){
      if(editingBlocked()||!loaded)return;
      const batch=freshMembers(type);
      if(!batch)return rejectBatch('请核对勾选成员和名单容量（最多 128 只），本次未加入');
      if(type==='train'){
        const target=Number(get('level').value);
        if(!Number.isSafeInteger(target)||target<1||target>100)return rejectBatch('目标等级需为 1 至 100');
        if(batch.some(m=>m.level>=target))return rejectBatch('有成员已达到目标等级，请调整勾选或等级');
        if(batch.some(m=>m.ditto||queue.some(q=>q.uid===m.uid&&!q.retireOnly)))return rejectBatch('训练成员已变化，请重新选择');
        const added=batch.map(({uid,id,shiny})=>({uid,id,shiny,target}));
        const updated=[...queue.filter(q=>!q.retireOnly),...added,...queue.filter(q=>q.retireOnly&&!selected.train.has(q.uid))];
        if(!applyEdit(updated,parents,mode,feed))return;
      }else if(!addParents(batch))return;
      selected[type].clear();picker[type].key=null;
      if(!autoRestart&&!transitioning&&!executor.enabled)message='已加入 '+batch.length+' 只'+(type==='train'?'训练成员':'繁育成员');
      if(page==='picker')navigate('manager',type);else render();
    }
    get('add').onclick=()=>addBatch('train');
    get('parent-add').onclick=()=>addBatch('parent');get('parent-qty').oninput=()=>renderStatus();
    function changeList(e,isParent){
      const d=e.target?.dataset,list=isParent?parents:queue.filter(q=>!q.retireOnly);
      if(!d||isParent&&e.target?.closest?.('#pc-nursery-task-goal-editor')===get('goal-editor'))return;
      if(isParent&&d.goal!=null){
        const t=plan().targets.find(t=>t.id===Number(d.goal));if(!t)return rejectBatch('定向目标已变化，请重新读取名单');
        if(goalEditor?.id===t.id)closeGoal();else showGoal(t);return;
      }
      if(editingBlocked())return;
      if(isParent&&d.uid!=null&&list[Number(d.top??d.remove??d.index)]?.uid!==d.uid)return rejectBatch('亲代名单已变化，请重新核对个体');
      let updated=[...list];
      const index=Number(d.more??d.top??d.level??e.target?.closest?.('article')?.dataset.row);
      if(Number.isInteger(index)&&list[index]&&!sorting&&d.remove==null){
        const entry=list[index];
        if(d.top!=null)updated.unshift(...updated.splice(index,1));
        else if(d.level!=null&&!isParent){
          const target=Number(e.target.parentElement.querySelector('input').value);
          if(!Number.isSafeInteger(target)||target<1||target>100)return rejectBatch('目标等级需为 1 至 100');
          updated[index]={...entry,target};
        }else{
          if(e.target.closest?.('.pc-nursery-edit'))return;
          expanded=expanded===entry.uid?'':entry.uid;render();return;
        }
      }else if(d.remove!=null&&/^\d+$/.test(d.remove)){
        const i=Number(d.remove);if(i>=list.length)return;updated.splice(i,1);
      }else if(d.index!=null&&/^\d+$/.test(d.index)&&['-1','1'].includes(d.move)){
        const i=Number(d.index),to=i+Number(d.move);if(i>=list.length||to<0||to>=list.length)return;
        [updated[i],updated[to]]=[updated[to],updated[i]];
      }else return;
      expanded='';goalEditor=null;let after=isParent&&(d.top!=null||d.move!=null)?orderGoals(updated):feed;
      if(isParent&&d.remove!=null&&feed.breeding){const q=list[Number(d.remove)];if(q)after={...feed,breeding:{...plan(),targets:dropParent(plan().targets,q.uid)}};}
      applyEdit(isParent?queue:[...updated,...queue.filter(q=>q.retireOnly)],isParent?updated:parents,mode,after);
    }
    get('queue').onclick=e=>changeList(e,false);
    function orderGoals(roster){
      if(!feed.breeding?.targets?.length)return feed;
      const pos=new Map(roster.map((m,i)=>[m.uid,i]));
      const targets=plan().targets.map(t=>({...t,parents:[...t.parents].sort((a,b)=>pos.get(a)-pos.get(b))})).sort((a,b)=>pos.get(a.parents[0])-pos.get(b.parents[0]));
      return {...feed,breeding:{...plan(),targets}};
    }
    const dropParent=(targets,uid)=>targets.map(t=>({...t,parents:t.parents.filter(u=>u!==uid)})).filter(t=>t.parents.length);
    function directedFeed(batch,quantity,allowNormal,base=feed,projection){
      if(!scope||!batch.length||batch.some(m=>!nat(m.eggSpecies)||m.eggSpecies<1||m.eggSpecies!==batch[0].eggSpecies||m.ditto||m.breedingEligible!==true))return rejectBatch('定向目标须为同一已核实蛋种的可繁育亲代');
      const id=batch[0].eggSpecies,breeding=base.breeding||{trainingParents:false,targets:[]},old=breeding.targets.find(t=>t.id===id);
      // 满家族的已有任务只允许显式调整到已获数量以内，不添加新亲代或新任务。
      if(batch.some(m=>m.familyState==='full')&&(!old||quantity==null||batch.some(m=>!old.parents.includes(m.uid))))return rejectBatch('家族已满，不能加入新的繁育目标或亲代');
      const s=projection||readCycle([...new Set([...ids(),...batch.map(m=>m.uid)])],false,true,true);
      if(s?.scope!==scope||s.snapshotComplete!==true)return rejectBatch('当前账号和蛋位待核实，未更改目标');
      const limits=batch.map(m=>quotaFor(m,s.breeding,old));
      if(limits.some(n=>n===null)||!old&&!root.PCG_NURSERY_TARGETS.pickerLimits(batch,s.breeding).get(id))return rejectBatch('家族余量或任务进度待核实，未更改目标');
      const max=Math.min(...limits,999),n=quantity??old?.quantity??max;
      if(!nat(n)||n<1||n>max||n>999)return rejectBatch(max?'本次最多可定向 '+Math.min(max,999)+' 只，请调整目标':'家族没有可用名额');
      const task=old?old.task:root.crypto?.randomUUID?.();if(!old&&!validUid(task))return rejectBatch('无法建立独立任务');
      const t={id,quantity:n,parents:[...new Set([...(old?.parents||[]),...batch.map(m=>m.uid)])],allowNormal:allowNormal??old?.allowNormal??false,...(task?{task}:{})};
      return {...base,breeding:{...breeding,targets:old?breeding.targets.map(x=>x.id===id?t:x):[...breeding.targets,t]}};
    }
    get('goal-cancel').onclick=closeGoal;get('goal-reload').onclick=()=>{if(goalEditor)verifyGoal();};
    get('goal-qty').oninput=()=>{if(goalEditor){goalEditor.dirty=true;goalEditor.error='';goalEditorStatus();}};
    for(const [k,to] of Object.entries({one:()=>1,max:(_,m)=>m,minus:v=>v-1,plus:v=>v+1}))get('goal-'+k).onclick=()=>{
      if(!goalEditor)return;goalEditorStatus();const el=get('goal-qty'),m=Number(el.max);if(get('goal-'+k).disabled||el.disabled||!nat(m)||m<1)return;
      el.value=String(Math.max(1,Math.min(m,to(Number.isSafeInteger(Number(el.value))?Number(el.value):1,m))));el.oninput();
    };
    get('goal-save').onclick=()=>{
      if(!goalEditor)return;
      const reason=goalBlockedReason();if(reason)return rejectBatch(reason);
      const t=plan().targets.find(t=>t.id===goalEditor.id),m=goalEditor.scope===scope&&freshGoalMember(t);
      if(!m){goalEditor.member=null;goalEditor.evidence={reason:'亲代身份或家族已变化，请重新核实'};return rejectBatch('亲代身份或家族已变化，请重新核实；原目标未修改');}
      goalEditor.member=m;goalEditor.error='';
      const f=directedFeed([m],Number(get('goal-qty').value),get('goal-normal').checked===true);
      if(!f){if(/待核实|无法核实|已变化/.test(goalEditor.error)){goalEditor.evidence={reason:goalEditor.error};goalEditorStatus();}return;}
      if(applyEdit(queue,parents,mode,f))closeGoal();else rejectBatch(goalBlockedReason()||'新方案未能授权，原目标未修改，请重新核实');
    };
    function addParents(batch){
      const dittos=batch.filter(m=>m.ditto),uid=dittos[0]?.uid;
      if(dittos.length>1||uid&&parents.some(q=>q.ditto&&!q.autoDitto&&!q.retireOnly))return rejectBatch('只能手选一只百变怪');
      if(batch.some(m=>!m.ditto&&(m.breedingEligible!==true||m.familyState==='full')||parents.some(q=>q.uid===m.uid)))return rejectBatch('亲代状态已变化，请重新选择');
      const added=batch.map(({uid,id,ditto,shiny})=>({uid,id,ditto,shiny}));
      const updated=[...(uid?parents.filter(p=>!p.autoDitto&&!p.retireOnly):parents),...added];
      if(uid&&parents.some(p=>p.autoDitto||p.retireOnly)){
        const fresh=readCycle([uid,...parents.filter(p=>p.autoDitto||p.retireOnly).map(p=>p.uid)],false,false);
        const available=fresh?.scope===scope&&fresh.snapshotComplete===true&&dittoAvailable(fresh,uid);
        if(!available){message='手选百变怪当前不可用，保留原百变怪；返回电脑后可手选替换';renderStatus();return;}
        const old=[...fresh.residents,...fresh.supportGroups||[]].filter(r=>r.ditto===true&&r.uid!==uid&&parents.some(p=>p.uid===r.uid&&(p.autoDitto||p.retireOnly)));
        if(old.length>1){message='在位百变怪身份待核实，保留原方案';renderStatus();return;}
        if(old.length){added.find(m=>m.ditto).manualDitto=true;updated.push({uid:old[0].uid,id:132,ditto:true,shiny:old[0].shiny===true,retireOnly:true});}
      }
      let next=feed;const groups=new Map();
      for(const m of batch)if(!m.ditto){if(!groups.has(m.eggSpecies))groups.set(m.eggSpecies,[]);groups.get(m.eggSpecies).push(m);}
      if(groups.size){
        const projection=readCycle([...new Set([...ids(),...batch.map(m=>m.uid)])],false,true,true);
        const raw=String(get('parent-qty').value??'').trim(),quantity=raw===''?null:Number(raw);
        for(const [id,group] of groups){next=directedFeed(group,plan().targets.some(t=>t.id===id)?null:quantity,null,next,projection);if(!next)return;}
      }
      return applyEdit(queue,updated,mode,next);
    }
    get('parents').onclick=e=>changeList(e,true);
    for(const id of ['queue','parents']){
      const box=get(id),list=()=>id==='parents'?parents:queue.filter(q=>!q.retireOnly);
      const row=e=>Number(e.target.closest('article')?.dataset.row);
      box.ondragstart=e=>{drag=sorting?{id,entry:list()[row(e)]}:null;};
      box.ondragover=e=>{if(sorting&&drag?.id===id)e.preventDefault();};
      box.ondragend=()=>{drag=null;};
      box.ondrop=e=>{
        e.preventDefault();
        if(!sorting||drag?.id!==id||editingBlocked())return;
        const next=[...list()],from=next.indexOf(drag.entry),to=row(e);drag=null;
        if(from<0||!next[to]||from===to)return;
        next.splice(to,0,...next.splice(from,1));
        if(id==='parents')applyEdit(queue,next,mode,orderGoals(next));
        else applyEdit([...next,...queue.filter(q=>q.retireOnly)],parents,mode,feed);
      };
    }
    for(const [kind,p] of Object.entries(picker)){
      get(p.target).onchange=e=>{
        const uid=e.target?.value;
        if(!visibleIds[kind].has(uid))return;
        if(e.target.checked)selected[kind].add(uid);else selected[kind].delete(uid);
        p.key=null;renderStatus();
      };
      const change=()=>{p.page=0;get(p.target).scrollTop=0;render();};
      get(p.prefix+'search').oninput=change;get(p.prefix+'shiny').onchange=change;get(p.prefix+'levels').onchange=change;if(kind==='parent'){get('parent-rarity').onchange=change;get('parent-market').onchange=change;}
      get(p.prefix+'prev').onclick=()=>{p.page--;get(p.target).scrollTop=0;render();};
      get(p.prefix+'next').onclick=()=>{p.page++;get(p.target).scrollTop=0;render();};
    }
    get('training-parents').onchange=()=>changeFeed({...feed,breeding:{...plan(),trainingParents:get('training-parents').checked===true}});
    get('belue-policy').onchange=()=>{if(feed.shinyReserve===undefined)return render();const next={...feed};if(get('belue-policy').value==='smart')next.shinyPolicy='smart';else delete next.shinyPolicy;changeFeed(next);};
    get('belue-enable').onchange=()=>{const next={...feed};if(get('belue-enable').checked){next.shinyReserve=0;next.shinyPolicy='smart';get('belue-detail').open=true;}else{delete next.shinyReserve;delete next.shinyPolicy;}changeFeed(next);};
    get('belue-reserve').onchange=()=>{const n=Number(get('belue-reserve').value);if(feed.shinyReserve!==undefined&&Number.isSafeInteger(n)&&n>=0&&n<=999999)changeFeed({...feed,shinyReserve:n});else render();};
    get('feed-enable').onchange=()=>{if(get('feed-enable').checked)get('feed-detail').open=true;changeFeed({...feed,enabled:get('feed-enable').checked===true});};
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
      if(nextFeed?.breeding?.spiky&&!nextParents.some(p=>p.uid===nextFeed.breeding.spiky.uid)){const b={...nextFeed.breeding};delete b.spiky;nextFeed={...nextFeed,breeding:b};}if(nextFeed?.breeding?.temporaryParents&&!['home','borrow'].every(k=>nextFeed.breeding.targets.some(t=>t.parents.includes(nextFeed.breeding.temporaryParents[k])))){const b={...nextFeed.breeding};delete b.temporaryParents;nextFeed={...nextFeed,breeding:b};}if(nextFeed?.breeding?.wishAuto===true)nextFeed={...nextFeed,breeding:{...nextFeed.breeding,wishOrder:(nextFeed.breeding.wishOrder||[]).filter(id=>nextFeed.breeding.targets.some(t=>t.id===id))}};
      const oldRestore=restore?.active&&!restore.pending?restore:null,continuing=autoRestart||executor.phase==='armed'||!!oldRestore;
      // Explicit deletion of a training entry revokes addition, but retains a return-only instruction for that exact UID if still resident.
      const parentIds=new Set(nextParents.map(p=>p.uid)),requested=new Set(nextQueue.map(q=>q.uid));
      nextQueue=nextQueue.filter(q=>!q.retireOnly||!parentIds.has(q.uid));
      const revocations=new Map(queue.filter(q=>!q.retireOnly&&!requested.has(q.uid)&&!parentIds.has(q.uid)).map(q=>[q.uid,q]));
      for(const q of parents)if(!q.retireOnly&&!q.ditto&&!parentIds.has(q.uid)&&!requested.has(q.uid)&&!revocations.has(q.uid))revocations.set(q.uid,{uid:q.uid,id:q.id,shiny:q.shiny,target:100});
      const removed=[...revocations.values()];
      if(removed.length){
        const live=readCycle(ids(),false,false),known=live?.scope===scope&&live.snapshotComplete===true&&live.sourceReady===true&&live.observedAt<=Date.now()&&Date.now()-live.observedAt<=1500&&Array.isArray(live.residents);
        nextQueue=[...nextQueue,...removed.filter(q=>!known||live.residents.some(m=>m.uid===q.uid&&!m.ditto)).map(q=>({...q,retireOnly:true}))];
      }
      if(!nextParents.some(p=>p.autoDitto||p.manualDitto))nextParents=nextParents.filter(p=>!p.retireOnly);if(!executor.edit(scope,nextQueue,nextParents,nextMode,nextFeed))return false;
      const pausedRestore=oldRestore?journal.pause(scope,oldRestore.session):Promise.resolve(true);if(oldRestore){restore=null;++revision;pausedRestore.catch(()=>{});}
      queue=nextQueue;parents=nextParents;mode=nextMode;feed=nextFeed;collectPreference=collect===true;
      if(continuing&&mode!=='train'&&!parents.some(p=>p.autoDitto||p.ditto&&!p.retireOnly)){
        const chosen=chooseAutomaticDitto();if(JSON.stringify(chosen)!==JSON.stringify(parents)&&executor.edit(scope,queue,chosen,mode,feed))parents=chosen;
      }
      if(feed.breeding&&view?.scope===scope&&view.breeding)ledger?.observe(scope,feed.breeding,view.breeding);
      save();render();if(!continuing)return true;
      autoRestart=true;
      if(feed.enabled&&!Object.keys(feed.fruits).length&&feed.shinyReserve===undefined){message='托管配置已暂停更新，请先选择至少一种催产果子；选定后自动继续';pausedRestore.catch(()=>{autoRestart=false;message='旧托管授权暂停未确认，请重新开始';render();});render();return true;}
      const s=scope,rev=++revision;transitioning=true;message='正在应用新托管方案';render();
      void (async()=>{
        try{
          await pausedRestore;await write;if(rev!==revision||scope!==s)return;if(!await savedConfig()||rev!==revision||scope!==s)throw Error('名单保存未确认');
          const rec=await journal.enable(s,queue,collect,parents,mode,feed);
          if(rev!==revision||scope!==s){await journal.pause(s,rec.session);return;}
          const fresh=readCycle(ids(),false,true);
          if(rev!==revision||scope!==s||fresh?.scope&&fresh.scope!==s){await journal.pause(s,rec.session);return;}
          autoRestart=false;
          if(!canArm(fresh)){restore=rec;message='新方案已保存，等待安全时机自动继续';return;}
          if(!executor.enable(s,collect,rec)){restore=rec;restoreRetryAt=Date.now()+1500;message='新方案已保存，等待原生授权恢复';}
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
      if((!manual.length&&!(feed.breeding?.trainingParents===true&&queue.some(q=>!q.retireOnly)))||manual.some(p=>p.ditto))return manual;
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
        const batch=rows.slice(i,i+128),fresh=readCycle(batch.map(m=>m.uid),false,false);
        if(fresh?.scope!==scope||fresh.snapshotComplete!==true)return manual;
        const candidate=batch.find(m=>dittoAvailable(fresh,m.uid));
        if(!candidate)continue;
        const obsolete=[...fresh.residents,...fresh.supportGroups||[]].filter(r=>r.ditto===true&&r.uid!==candidate.uid);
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
        const fresh=readCycle(ids(),false,true);
        if(rev!==revision||scope!==s||fresh?.scope&&fresh.scope!==s){await journal.pause(s,rec.session);return;}
        if(!canArm(fresh)){restore=rec;message='授权已保存，等待游戏安全时机自动接管';return;}
        if(!executor.enable(s,collect,rec)){restore=rec;restoreRetryAt=Date.now()+1500;message='授权已保存，等待原生托管恢复';}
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
        const fresh=r.kind==='pending'?pendingSnapshot(r.record):readCycle(ids(),false,true);
        if(rev!==revision||scope!==s||recovery!==r||!canRestore(fresh)){message='等待当前账号和原生操作结算后再解除保护';return;}
        await journal.acknowledge(s,r.token,true,queue,parents,mode,feed,get('collect').checked,()=>
          rev===revision&&scope===s&&recovery===r&&canRestore(r.kind==='pending'?pendingSnapshot(r.record):readCycle(ids(),false,true)));
        if(rev===revision&&scope===s){restore=null;setRecovery(null);message='已解除上次保护，托管仍暂停；请重新开启自动托管';}
      }catch{if(rev===revision&&scope===s){setRecovery(null);await diagnoseRecovery(s,rev);if(!recovery)message='授权记录已变化，请重新核对后开始';}}
      finally{if(rev===revision&&scope===s){transitioning=false;render();}}
    };
    function stopHosting(){
      const rev=++revision,s=scope,session=restore?.session||executor.state().session;restore=null;restoreRetryAt=0;transitioning=false;autoRestart=false;
      if(s)journal.manualPause(s,session).catch(()=>{if(rev===revision&&s===scope){message='暂停授权未能保存';render();}});
      executor.disable();get('collect').checked=collectPreference;render();
    };
    // 今日首页低频只读状态，不触发扫描、配置变更或原生动作。
    function todaySummary(account){
      if(account!==scope||!loadedData)return null;
      const enabled=executor.enabled===true||restore?.active===true,needsReview=!!recovery&&['pending','corrupt'].includes(recovery.kind)||executor.phase==='stopped';
      const fresh=view?.scope===scope&&nat(view.observedAt)&&Date.now()>=view.observedAt&&Date.now()-view.observedAt<=5000;
      const b=fresh?breedingView():null,goals=plan().targets,focus=goals.find(t=>{const p=b?.progress?.find(x=>x.id===t.id);return p&&!p.unknown&&p.obtained<t.quantity;});
      const p=focus&&b.progress.find(x=>x.id===focus.id),reserve=feed.shinyReserve,stock=b?.berryStock;
      const berryShortage=enabled&&mode!=='train'&&feed.shinyPolicy==='smart'&&nat(reserve)&&nat(stock)&&stock<=reserve&&b?.known===true&&b.boostQueued===0&&goals.some(t=>{
        const g=b.progress?.find(x=>x.id===t.id);return g&&!g.unknown&&!g.mismatch&&g.remaining>0&&b.opportunities?.some(o=>t.parents.includes(o.uid)&&o.eggId===t.id&&o.deterministic===true&&o.classification==='berry-only');
      })&&!goals.some(t=>b.progress?.some(g=>g.id===t.id&&!g.unknown&&g.remaining>0)&&b.opportunities?.some(o=>t.parents.includes(o.uid)&&o.eggId===t.id&&o.deterministic===true&&o.shiny===true))?{key:'belue-berry',name:'靛莓果',amount:stock,reserve}:null;
      return {scope,enabled,phase:executor.phase,needsReview,reason:needsReview?String(message||'上次培育操作待核实').slice(0,120):'',collectEnabled:enabled&&collectPreference,pendingCollect:executor.pending&&['collect','resolve'].includes(executor.pendingKind),...(fresh?{eggUsed:Array.isArray(view.eggs)?view.eggs.length:undefined,eggCap:nat(view.eggCap)?view.eggCap:undefined}:{}),target:focus&&p?{id:focus.id,obtained:p.obtained,quantity:focus.quantity}:null,berryShortage};
    }
    root.addEventListener?.('pagehide',()=>{suspended=true;++revision;restore=null;autoRestart=false;transitioning=false;loaded=false;loadedData=false;collectReady=false;view=null;});
    root.addEventListener?.('pageshow',e=>{if(e.persisted===true){suspended=false;resync=true;latest=0;tick();}});
    return {tick,todaySummary,strategyContext:account=>account===scope&&loadedData&&collectReady?{ready:true,idle:!executor.enabled&&!executor.pending&&!transitioning&&!restore&&!recovery&&!needsDiagnosis&&!autoRestart&&!resync&&executor.phase!=='armed',trainingTargets:queue.filter(q=>!q.retireOnly).map(({uid,target})=>({uid,target})),parentUids:parents.map(p=>p.uid),supportAuto:feed.supportAuto??{enabled:false,locked:[]},mode,active:executor.enabled||restore?.active===true||autoRestart,autoStatus:executor.supportAutoStatus?.()??null}:null,setSupportAuto:(account,next)=>{const rev=revision;return root.PCG_NURSERY_SUPPORT_UI?.configureAuto({next,current:()=>account===scope&&native.liveScope?.()===account,ready:()=>loadedData&&collectReady&&!suspended,active:()=>executor.enabled||executor.phase==='armed',executor,feed:()=>feed,persist:async nextFeed=>{if(account!==scope||rev!==revision)throw Error('账号或托管配置已变化');feed=nextFeed;save();await write;if(account!==scope||rev!==revision||!await savedConfig())throw Error('辅助设置保存未确认');render();},edit:nextFeed=>applyEdit(queue,parents,mode,nextFeed,collectPreference),waitSaved:async()=>{await write;if(account!==scope||!await savedConfig())throw Error('辅助设置保存未确认');}});},trainingFor:account=>account===scope?queue.filter(q=>!q.retireOnly).map(q=>q.uid):[],breedingFor:account=>account===scope?{snapshot:view?.observedAt<=Date.now()&&Date.now()-view.observedAt<=5000?breedingView():null,targets:plan().targets}:null,targetFor:(account,uid)=>account===scope?queue.find(q=>q.uid===uid&&!q.retireOnly)?.target:undefined,get pending(){return executor.pending;}};
  }
  root.PCG_NURSERY_TASK_UI={markup,bind,filterMembers};
})(typeof window==='undefined'?globalThis:window);
