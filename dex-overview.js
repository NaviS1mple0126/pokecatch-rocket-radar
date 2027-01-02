// 图鉴总览投影实际登记与当前账户库存；查找与原生详情导航均不修改图鉴或库存。
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const labels={kanto:'关都',johto:'城都',hoenn:'丰缘',sinnoh:'神奥',unova:'合众',kalos:'卡洛斯',other:'特殊'};
  const stateLabels={registered:'已登记',held:'已持有',evolve:'库存可进化',catch:'需捕获',unknown:'库存待核实'};
  const integer=x=>Number.isSafeInteger(x)&&x>0;
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function catalog(){
    return [...new Set([...Object.keys(root.PC_DATA||{}).map(Number),90025,90225])]
      .filter(id=>integer(id)&&id!==90125).sort((a,b)=>a-b).map(id=>{
        const base=root.PCG_SHINY_BONUS.baseOf(id), contribution=root.PCG_SHINY_BONUS.contribution(id);
        const region=root.PC_ENCOUNTER_DATA?.regions?.find(r=>base>=r.dex[0]&&base<=r.dex[1])?.key||'other';
        return {id,base,region,contribution,name:root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||('#'+id+' 特殊形态'),alias:root.PC_DATA?.[id]?.n||''};
      });
  }
  function regionOpen(save,key){
    if(typeof save?.regionUnlocked?.[key]==='boolean')return save.regionUnlocked[key];
    if(key==='other')return null;
    const i=root.PC_ENCOUNTER_DATA?.chapters?.findIndex(c=>c.region===key);
    return Number.isSafeInteger(save?.adv?.unlocked)&&i>=0?save.adv.unlocked>=i:null;
  }
  function ordinary(dex,id){
    if(!obj(dex))return null;
    const row=dex[id];return row==null?false:row.n===1?true:row.n===0?false:null;
  }
  function shiny(dex,id){
    if(!obj(dex))return null;
    const row=dex[id];return row==null?false:typeof row.shiny==='boolean'?row.shiny:row.shiny===undefined&&row.n!==undefined?false:null;
  }
  function ancestors(id,graph){
    const result=new Set([id]);let next=graph.parent.get(id);
    while(integer(next)&&!result.has(next)){result.add(next);next=graph.parent.get(next);}
    return result;
  }
  function awayUids(stock){
    const away=new Set();
    for(const slot of Array.isArray(stock?.under?.slots)?stock.under.slots:[])for(const m of Array.isArray(slot?.mons)?slot.mons:[])away.add(m?.uid||m);
    for(const x of [stock?.tradeOut,stock?.tradeIn,...(Array.isArray(stock?.worldOuts)?stock.worldOuts:[]),...(Array.isArray(stock?.mktOut)?stock.mktOut:[])])if(x?.mon?.uid)away.add(x.mon.uid);
    return away;
  }
  function project(save,stock=save){
    const all=catalog(), byId=new Map(all.map(row=>[row.id,row])), graph=root.PCG_SHINY_INVENTORY.graph(), dex=save?.dex;
    const stockKnown=!!stock&&Array.isArray(stock.mons)&&root.PCG_BERRIES.scope(stock)===root.PCG_BERRIES.scope(save);
    const holder={ordinary:new Map(),shiny:new Map()}, source={ordinary:new Map(),shiny:new Map()};
    const inPc={ordinary:new Map(),shiny:new Map()},away=awayUids(stock);
    if(stockKnown){
      for(const m of stock.mons){if(!m?.uid||typeof m.uid!=='string'||!integer(m.id)||m.lent||away.has(m.uid)||!(m.shiny===true||m.shiny===false||m.shiny==null))continue;
        const t=m.shiny===true?'shiny':'ordinary';if(!inPc[t].has(m.id))inPc[t].set(m.id,[]);inPc[t].get(m.id).push(m);}
    }
    const individuals=stockKnown?root.PCG_SHINY_INVENTORY.individuals(stock):[];
    for(const m of individuals){
      const mode=m.shiny===true?'shiny':m.shiny===false||m.shiny==null?'ordinary':null;
      if(!mode)continue;
      holder[mode].set(m.id,(holder[mode].get(m.id)||0)+1);
      const todo=[m.id],seen=new Set();
      while(todo.length){const id=todo.pop();if(seen.has(id))continue;seen.add(id);
        if(!source[mode].has(id))source[mode].set(id,new Set());
        source[mode].get(id).add(m.id);for(const next of graph.children.get(id)||[])todo.push(next);
      }
    }
    const registeredBases=new Set(all.filter(row=>shiny(dex,row.id)===true&&row.contribution!==null).map(row=>row.contribution));
    const natureIds=stockKnown?root.PCG_RANKING?.natureIds?.(stock,individuals):null;
    const byBase=new Map();
    for(const row of all){if(!byBase.has(row.contribution))byBase.set(row.contribution,[]);byBase.get(row.contribution).push(row.id);}
    function details(row,mode,ids,registered){
      const t=mode==='ordinary'?'ordinary':'shiny';
      const held=ids.reduce((n,id)=>n+(holder[t].get(id)||0),0);
      const evolveFrom=[...new Set(ids.flatMap(id=>[...(source[t].get(id)||[])].filter(from=>from!==id)))].map(id=>byId.get(id)||{id,name:'#'+id,alias:''});
      const canEvolve=evolveFrom.length>0;
      const stockState=held?'held':canEvolve?'evolve':stockKnown?'catch':'unknown';
      const status=registered===true?'registered':registered===null?'unknown':stockState;
      const lookupIds=[...new Set(ids.flatMap(id=>[...ancestors(id,graph)]))];
      const choices=[];
      if(registered===false&&stockState==='evolve')for(const id of ids){
        const seen=new Set([id]);let parent=graph.parent.get(id),distance=1,next=id;
        while(integer(parent)&&!seen.has(parent)){
          seen.add(parent);for(const m of inPc[t].get(parent)||[])choices.push({uid:m.uid,id:m.id,shiny:!!m.shiny,level:m.level||0,distance,next});
          next=parent;parent=graph.parent.get(parent);distance++;
        }
      }
      choices.sort((a,b)=>a.distance-b.distance||b.level-a.level||a.uid.localeCompare(b.uid));
      const target=choices[0],req=target?root.PCG_MON_VISUALS?.evolutionCondition?.(target.id,target.next):null;
      const hints=[];if(target&&req?.level&&target.level<req.level)hints.push((target.level?'Lv.'+target.level+' → ':'需 ')+'Lv.'+req.level);
      if(req?.time)hints.push(req.time==='night'?'夜间':'白天');
      if(req?.item)hints.push('道具进化');if(req?.extra)hints.push('特殊条件');if(target?.distance>1)hints.push('多阶段');
      const needsTraining=!!(target&&req?.level&&target.level<req.level);
      const evolveHint=hints.join(' · '),evolveAction=needsTraining?'去培养':evolveHint?'查看进化':'去进化';
      const evolveSource=target?{uid:target.uid,id:target.id,shiny:target.shiny}:null;
      const noBonus=row.contribution===null||mode==='forms'&&registered===false&&registeredBases.has(row.contribution);
      return {...row,mode,registered,noBonus,natureOwned:!!natureIds?.has(row.id)&&holder[t].has(row.id),held:stockKnown?held:null,stockState,status,canEvolve,evolveFrom,evolveSource,evolveHint,evolveAction,needsTraining,lookupIds,regionLocked:regionOpen(save,row.region)===false};
    }
    const rows={ordinary:[],forms:[],bonus:[]};
    for(const row of all){
      rows.ordinary.push(details(row,'ordinary',[row.id],ordinary(dex,row.id)));
      rows.forms.push(details(row,'forms',[row.id],shiny(dex,row.id)));
      if(row.id===row.contribution){
        const ids=byBase.get(row.id)||[row.id],actual=ids.map(id=>shiny(dex,id));
        rows.bonus.push(details(row,'bonus',ids,actual.includes(true)?true:actual.includes(null)?null:false));
      }
    }
    const progress=obj(dex)?root.PCG_SHINY_BONUS.create(save).progress():null;
    return {rows,stockKnown,scope:root.PCG_BERRIES.scope(save),
      progress:Object.entries(progress||{}).map(([key,p])=>({key,label:labels[key],...p,unlocked:regionOpen(save,key)}))};
  }
  function filter(model,{mode='bonus',region='all',stock='all',name=''}={}){
    const query=String(name).trim().toLocaleLowerCase();
    return (model?.rows?.[mode]||[]).filter(row=>(region==='all'||row.region===region)&&
      (stock==='all'||stock==='registered'&&row.registered===true||stock==='missing'&&row.registered===false||
        stock==='noBonus'&&row.noBonus||stock===row.stockState&&(stock!=='evolve'||row.registered===false))&&
      (!query||[row,...(stock==='evolve'?row.evolveFrom||[]:[])].some(r=>String(r.id).includes(query)||r.name.toLocaleLowerCase().includes(query)||r.alias.toLocaleLowerCase().includes(query))));
  }
  function lookup(row,scope){
    if(!scope||!row||row.mode==='ordinary'||row.registered!==false||row.stockState!=='catch'||!row.lookupIds?.length)return null;
    return {scope,id:row.id,name:row.name,ids:[...row.lookupIds],regionLocked:row.regionLocked,stockState:row.stockState};
  }
  function exactLookup(row,scope){
    if(!scope||!row||row.mode==='ordinary'||!root.PCG_ENCOUNTERS.hasRoadSource(row.id))return null;
    return {scope,id:row.id,name:row.name,ids:[row.id],exact:true,regionLocked:row.regionLocked,stockState:row.stockState};
  }
  function evolutionTarget(row,scope){
    if(!scope||row?.registered!==false||row.stockState!=='evolve'||!row.evolveSource)return null;
    return {...row.evolveSource,scope};
  }
  // 只创建独立愿望条目，不启动追踪或繁育任务。
  function wishEntry(row,save,kind,mode){
    if(!row||row.mode==='ordinary'||row.registered!==false||!['road','egg'].includes(kind)||!['mon','fam'].includes(mode))return null;
    const api=root.PCG_WISHLIST;if(!api)return null;
    if(mode==='mon'&&kind==='road'&&!root.PCG_ENCOUNTERS.hasRoadSource(row.id))return null;
    const id=mode==='fam'?api.familyRoot(save,row.id):row.id;if(!integer(id))return null;
    return {mode,id,name:mode==='mon'?row.name:(root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id),origin:'dex'};
  }
  function wishMarkup(row,save,lists){
    if(row.mode==='ordinary'||row.registered!==false||!lists)return '';
    let buttons='';
    for(const kind of ['road','egg'])for(const mode of ['mon','fam']){
      const wish=wishEntry(row,save,kind,mode);if(!wish)continue;
      const list=lists[kind],already=list.items.some(w=>w.mode===wish.mode&&w.id===wish.id);
      const title=(kind==='road'?'路闪':'蛋闪')+'·'+(mode==='mon'?'这只':'家族');
      buttons+='<button type="button" data-dex-wish="'+row.id+'" data-wish-kind="'+kind+'" data-wish-mode="'+mode+'" '+(!list.ready||already?'disabled ':'')+'>'+title+(already?' ✓':'')+'</button>';
    }
    return buttons?'<details class="pc-dex-wish" data-pcg-key="dexwish:'+row.id+'"><summary>加入愿望</summary><div>'+buttons+'</div></details>':'';
  }
  function connect($,selectTab,roadBrowser,actions={}){
    const controls=['mode','region','stock','search'], get=id=>$('pc-dex-'+id);let page=0,lastKey='',model=null,lastSummary='',lastRows='',visible=[],scope='',notice=null,noticeUntil=0;
    const repaint=(el,html,kind)=>{if(!el)return;if(kind==='summary'){if(html===lastSummary)return;lastSummary=html;}else{if(html===lastRows)return;lastRows=html;}patch(el,html);};
    function read(){
      const local=root.PCG_SAVE.read(),native=root.PCG_NATIVE_NAVIGATION?.read?.(),live=native||local;
      if(root.PCG_NATIVE_NAVIGATION&&!native)return null;
      const stock=local&&root.PCG_BERRIES.scope(local)===root.PCG_BERRIES.scope(live)?local:null;
      return live?{live,stock}:null;
    }
    const group=get('stock-choices'),chips=group?.querySelectorAll?.('[data-dex-stock]')||[],resetButton=get('filter-reset');
    function syncFilters(){
      for(const chip of chips){const on=chip.dataset.dexStock===(get('stock').value||'missing');
        if(chip.getAttribute('aria-pressed')!==String(on))chip.setAttribute('aria-pressed',String(on));}
      if(resetButton)resetButton.hidden=!(get('search').value||get('region').value&&get('region').value!=='all'||get('mode').value&&get('mode').value!=='bonus'||get('stock').value&&get('stock').value!=='missing');
    }
    if(chips.length){group.hidden=false;get('stock').hidden=true;
      for(const chip of chips)chip.onclick=()=>{get('stock').value=chip.dataset.dexStock;page=0;pulse();};}
    if(resetButton)resetButton.onclick=()=>{get('search').value='';get('region').value='all';get('mode').value='bonus';get('stock').value='missing';page=0;pulse();get('search').focus?.({preventScroll:true});};
    function pulse(){
      syncFilters();const snapshot=read(), id=snapshot&&root.PCG_BERRIES.scope(snapshot.live);
      if(!snapshot||!id){scope='';lastKey='';model=null;visible=[];repaint(get('summary'),'','summary');repaint(get('rows'),'','rows');get('status').textContent='等待当前账号实时图鉴';get('page').textContent='—';get('prev').disabled=get('next').disabled=true;return;}
      if(scope!==id){scope=id;notice=null;page=0;lastKey='';model=null;}
      const catalogReady=root.PCG_MON_VISUALS?.catalog?.(),key=JSON.stringify([id,root.document?.documentElement?.lang,catalogReady?.localized??null,catalogReady?.conditions?.size??0,Object.entries(snapshot.live.dex||{}).map(([n,r])=>[n,r?.n,r?.shiny]),snapshot.live.adv?.unlocked,snapshot.live.regionUnlocked,
        snapshot.stock&&Array.isArray(snapshot.stock.mons)?[root.PCG_SHINY_INVENTORY.individuals(snapshot.stock).map(m=>[m.uid,m.id,m.shiny,m.level]),
          snapshot.stock.mons.map(m=>[m?.uid,!!m?.lent]),[...awayUids(snapshot.stock)]]:null]);
      if(key!==lastKey||!model){lastKey=key;model=project(snapshot.live,snapshot.stock);}
      const stat=model.progress.map(p=>'<div class="pc-dex-region"><b>'+p.label+'</b><strong>'+p.n+'<small>/'+p.all+'</small></strong>'+
        '<small class="pc-dex-region-meta"><span>属性 +'+Math.round(p.bonus*100)+'%</span><span>'+(p.need?'下级差 '+p.need:'已满')+'</span></small>'+
        (p.unlocked===false?'<small class="pc-dex-lock">地区尚未解锁</small>':'')+'<progress value="'+p.n+'" max="'+p.all+'" aria-label="'+p.label+'异色属性图鉴进度"></progress></div>').join('');
      repaint(get('summary'),stat||'<p>地区进度待核实</p>','summary');
      const mode=get('mode').value||'bonus',region=get('region').value||'all',stock=get('stock').value||'missing',name=get('search').value||'';
      const rows=filter(model,{mode,region,stock,name}),size=24,max=Math.max(1,Math.ceil(rows.length/size));
      page=Math.max(0,Math.min(page,max-1));visible=rows.slice(page*size,(page+1)*size);
      const status=stock==='missing'?'未登记 '+rows.length+' 项':stock==='registered'?'已登记 '+rows.length+' 项':stock==='evolve'?'库存可进化 '+rows.length+' 项':
        '已登记 '+rows.filter(r=>r.registered===true).length+' / '+rows.length;
      get('status').textContent=notice&&Date.now()<noticeUntil?notice:status+(model.stockKnown?'':' · 库存待核实');get('page').textContent=(page+1)+' / '+max;
      const wishScope=root.PCG_WISHLIST?.scope(snapshot.live),wishLists=wishScope?{road:root.PCG_WISHLIST.get('road',wishScope),egg:root.PCG_WISHLIST.get('egg',wishScope)}:null;
      repaint(get('rows'),visible.map(row=>{
        const state=row.registered===null?'unknown':row.registered?'registered':row.stockState;
        const action=evolutionTarget(row,scope);
        const label=row.registered===null?'登记待核实':row.registered?'已登记'+(row.held?' · 持有 '+row.held+' 只':''):(row.stockState==='evolve'&&row.needsTraining?'库存待培养':stateLabels[row.stockState])+(row.held?' '+row.held+' 只':'')+(row.stockState==='evolve'&&!action?' · 待取回':'');
        return '<article class="pc-dex-row" data-pcg-key="dex:'+row.id+'"><div class="pc-dex-identity">'+(root.PCG_MON_VISUALS?.thumb?.(row.id,mode!=='ordinary',true)||'')+'<b>'+escape(row.name)+'</b><small>#'+row.id+'</small></div><div class="pc-dex-tags"><span class="pc-dex-tag" data-state="'+state+'">'+escape(label)+'</span>'+
          (row.stockState==='evolve'&&row.registered===false&&row.evolveSource?'<span class="pc-dex-tag" data-state="unknown">由 '+escape(row.evolveFrom.find(r=>r.id===row.evolveSource.id)?.name||('#'+row.evolveSource.id))+'</span>':'')+(row.stockState==='evolve'&&row.registered===false&&row.evolveHint?'<span class="pc-dex-tag" data-state="unknown">'+escape(row.evolveHint)+'</span>':'')+(mode==='forms'&&row.noBonus?'<span class="pc-dex-tag" data-state="noBonus">无新增属性加成</span>':'')+'</div>'+
          (action?'<button type="button" class="pc-dex-lookup pc-dex-evolve" data-dex-evolve="'+row.id+'">'+escape(row.evolveAction)+'</button>':'')+(exactLookup(row,scope)?'<button type="button" class="pc-dex-lookup" data-dex-lookup="'+row.id+'">找这只</button>' :'')+(row.natureOwned&&actions.openNature?'<button type="button" class="pc-dex-lookup" data-dex-nature="'+row.id+'">查看性格培养</button>':'')+wishMarkup(row,snapshot.live,wishLists)+'</article>';
      }).join('')||'<p class="pc-dex-empty">没有符合条件的图鉴。</p>','rows');
      get('prev').disabled=page===0;get('next').disabled=page+1>=max;
    }
    function showNotice(reason){notice=reason;noticeUntil=Date.now()+8000;get('status').textContent=reason;}
    function reset(){page=0;notice=null;pulse();}
    for(const id of controls){const el=get(id);if(el)el[id==='search'?'oninput':'onchange']=reset;}
    get('prev').onclick=()=>{page--;pulse();};get('next').onclick=()=>{page++;pulse();};
    get('rows').onclick=async e=>{
      const target=e.target?.closest?.('[data-dex-evolve],[data-dex-lookup],[data-dex-nature],[data-dex-wish]')||e.target;
      const wish=target?.dataset?.dexWish!=null,nature=target?.dataset?.dexNature!=null,evolve=target?.dataset?.dexEvolve!=null,id=Number(wish?target.dataset.dexWish:nature?target.dataset.dexNature:evolve?target.dataset.dexEvolve:target?.dataset?.dexLookup);
      if(!integer(id))return;const current=read(),liveScope=current&&root.PCG_BERRIES.scope(current.live);
      if(liveScope!==scope){if(nature)showNotice('游戏账号已变化，请重新选择');return;}const shown=visible.find(r=>r.id===id);
      if(!shown)return;const fresh=project(current.live,current.stock).rows[shown.mode].find(r=>r.id===id);
      if(wish){
        if(e?.isTrusted===false||target.disabled)return;
        const api=root.PCG_WISHLIST,kind=target.dataset.wishKind,mode=target.dataset.wishMode;
        const signed=wishEntry(fresh,current.live,kind,mode),account=api?.scope(current.live);
        if(!signed||!account){showNotice('图鉴或家族已变化，请重新选择');return;}
        target.disabled=true;const result=await api.add(kind,account,signed);
        if(api.scope(read()?.live)!==account)return;
        showNotice(result?.ok?'已加入'+(kind==='road'?'路闪':'蛋闪')+'愿望清单':result?.reason||'愿望保存待核实');
        pulse();return;
      }
      if(nature){
        if(e?.isTrusted===false)return;const ref={scope,id},checked=shown.natureOwned&&fresh?.natureOwned?root.PCG_RANKING?.natureTarget?.(ref):null;
        if(!checked?.target)showNotice(checked?.reason||'当前个体或账号已变化，请重新选择');else if(actions.openNature?.(checked.target)!==true)showNotice('性格培养正在运行或页面未就绪，请稍后重试');else notice=null;
        return;
      }
      if(evolve){
        const source=evolutionTarget(fresh,scope);
        if(!source){get('status').textContent='图鉴或库存已变化，刷新后重选';return;}
        if(actions.beforeOpen&&actions.beforeOpen()===false){get('status').textContent='等待当前操作完成后再打开详情';return;}
        const result=root.PCG_NATIVE_NAVIGATION?.openDexMon?.(source);
        if(result?.ok)actions.opened?.();
        else get('status').textContent=result?.reason||'原生详情入口未确认';
        return;
      }
      const q=exactLookup(fresh,scope);if(!q)return;
      selectTab('road');roadBrowser.lookup(q);
    };
    return {pulse};
  }
  root.PCG_DEX_OVERVIEW={project,filter,lookup,exactLookup,evolutionTarget,wishEntry,connect};
})(typeof window==='undefined'?globalThis:window);
