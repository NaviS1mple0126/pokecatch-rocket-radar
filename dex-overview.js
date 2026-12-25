// 图鉴总览仅投影游戏的实际登记与当前账户库存；图鉴查找不执行任何操作。
(function(root){
  'use strict';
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
        return {id,base,region,contribution,name:root.PC_DATA?.[id]?.n||('#'+id+' 特殊形态')};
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
  function project(save,stock=save){
    const all=catalog(), graph=root.PCG_SHINY_INVENTORY.graph(), dex=save?.dex;
    const stockKnown=!!stock&&Array.isArray(stock.mons)&&root.PCG_BERRIES.scope(stock)===root.PCG_BERRIES.scope(save);
    const holder={ordinary:new Map(),shiny:new Map()}, source={ordinary:new Map(),shiny:new Map()};
    if(stockKnown)for(const m of root.PCG_SHINY_INVENTORY.individuals(stock)){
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
    const byBase=new Map();
    for(const row of all){if(!byBase.has(row.contribution))byBase.set(row.contribution,[]);byBase.get(row.contribution).push(row.id);}
    function details(row,mode,ids,registered){
      const t=mode==='ordinary'?'ordinary':'shiny';
      const held=ids.reduce((n,id)=>n+(holder[t].get(id)||0),0);
      const canEvolve=ids.some(id=>[...(source[t].get(id)||[])].some(from=>from!==id));
      const stockState=held?'held':canEvolve?'evolve':stockKnown?'catch':'unknown';
      const status=registered===true?'registered':registered===null?'unknown':stockState;
      const lookupIds=[...new Set(ids.flatMap(id=>[...ancestors(id,graph)]))];
      const noBonus=row.contribution===null||mode==='forms'&&registered===false&&registeredBases.has(row.contribution);
      return {...row,mode,registered,noBonus,held:stockKnown?held:null,stockState,status,canEvolve,lookupIds,regionLocked:regionOpen(save,row.region)===false};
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
        stock==='noBonus'&&row.noBonus||stock===row.stockState)&&
      (!query||String(row.id).includes(query)||row.name.toLocaleLowerCase().includes(query)));
  }
  function lookup(row,scope){
    if(!scope||!row||row.mode==='ordinary'||row.registered!==false||!row.lookupIds?.length)return null;
    return {scope,id:row.id,name:row.name,ids:[...row.lookupIds],regionLocked:row.regionLocked,stockState:row.stockState};
  }
  function connect($,selectTab,roadBrowser){
    const controls=['mode','region','stock','search'], get=id=>$('pc-dex-'+id);let page=0,lastKey='',model=null,lastSummary='',lastRows='',visible=[],scope='';
    const repaint=(el,html,kind)=>{if(!el)return;if(kind==='summary'){if(html===lastSummary)return;lastSummary=html;}else{if(html===lastRows)return;lastRows=html;}el.innerHTML=html;};
    function read(){
      const local=root.PCG_SAVE.read(),native=root.PCG_NATIVE_NAVIGATION?.read?.(),live=native||local;
      if(root.PCG_NATIVE_NAVIGATION&&!native)return null;
      const stock=local&&root.PCG_BERRIES.scope(local)===root.PCG_BERRIES.scope(live)?local:null;
      return live?{live,stock}:null;
    }
    function pulse(){
      const snapshot=read(), id=snapshot&&root.PCG_BERRIES.scope(snapshot.live);
      if(!snapshot||!id){scope='';lastKey='';model=null;visible=[];repaint(get('summary'),'','summary');repaint(get('rows'),'','rows');get('status').textContent='等待当前账号实时图鉴';return;}
      if(scope!==id){scope=id;page=0;lastKey='';model=null;}
      const key=JSON.stringify([id,Object.entries(snapshot.live.dex||{}).map(([n,r])=>[n,r?.n,r?.shiny]),snapshot.live.adv?.unlocked,snapshot.live.regionUnlocked,
        snapshot.stock&&Array.isArray(snapshot.stock.mons)?root.PCG_SHINY_INVENTORY.individuals(snapshot.stock).map(m=>[m.id,m.shiny]):null]);
      if(key!==lastKey||!model){lastKey=key;model=project(snapshot.live,snapshot.stock);}
      const stat=model.progress.map(p=>'<div><b>'+p.label+'</b><strong>'+p.n+'/'+p.all+'</strong>'+
        '<small>属性加成 '+Math.round(p.bonus*100)+'% · '+(p.need?'下一级还差 '+p.need+' 项':'已满')+'</small>'+
        (p.unlocked===false?'<small class="pc-dex-lock">地区尚未解锁</small>':'')+'<progress value="'+p.n+'" max="'+p.all+'" aria-label="'+p.label+'异色属性图鉴进度"></progress></div>').join('');
      repaint(get('summary'),stat||'<p>地区进度待核实</p>','summary');
      const mode=get('mode').value||'bonus',region=get('region').value||'all',stock=get('stock').value||'all',name=get('search').value||'';
      const rows=filter(model,{mode,region,stock,name}),size=24,max=Math.max(1,Math.ceil(rows.length/size));
      page=Math.max(0,Math.min(page,max-1));visible=rows.slice(page*size,(page+1)*size);
      const title=mode==='bonus'?'异色属性加成图鉴':mode==='ordinary'?'普通图鉴':'全部异色形态';
      get('status').textContent=title+' · 已登记 '+rows.filter(r=>r.registered===true).length+'/'+rows.length+' · '+(page+1)+'/'+max+' 页'+(model.stockKnown?'':' · 库存待核实');
      repaint(get('rows'),visible.map(row=>'<div><b>'+escape(row.name)+'</b><small>#'+row.id+'</small><span>'+
        (row.registered===null?'登记待核实':row.registered?'已登记'+(row.held?' · 持有 '+row.held+' 只':''):stateLabels[row.stockState]+(row.held?' '+row.held+' 只':''))+
        (mode==='forms'&&row.noBonus?' · 无新增属性加成':'')+'</span>'+
        (lookup(row,scope)?'<button type="button" data-dex-lookup="'+row.id+'">查候选</button>':'')+'</div>').join('')||'<p>没有符合条件的图鉴。</p>','rows');
      get('prev').disabled=page===0;get('next').disabled=page+1>=max;
    }
    function reset(){page=0;pulse();}
    for(const id of controls){const el=get(id);if(el)el[id==='search'?'oninput':'onchange']=reset;}
    get('prev').onclick=()=>{page--;pulse();};get('next').onclick=()=>{page++;pulse();};
    get('rows').onclick=e=>{
      const target=e.target?.closest?.('[data-dex-lookup]')||e.target,id=Number(target?.dataset?.dexLookup);
      if(!integer(id))return;const current=read(),liveScope=current&&root.PCG_BERRIES.scope(current.live);
      if(liveScope!==scope)return;const row=visible.find(r=>r.id===id);
      const q=lookup(row,scope);if(!q)return;
      selectTab('road');roadBrowser.lookup(q);
    };
    return {pulse};
  }
  root.PCG_DEX_OVERVIEW={project,filter,lookup,connect};
})(typeof window==='undefined'?globalThis:window);
