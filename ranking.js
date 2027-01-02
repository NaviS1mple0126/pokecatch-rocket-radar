// Versioned, theoretical level-100 estimates; no game writes or account-dependent reranking.
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const D=root.PCG_RANKING_DATA;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite=x=>Number.isFinite(x)&&x>0;
  const compare=(mode,top,powerTop)=>(a,b)=>{
    const diff=top>0?(b[mode]-a[mode])/top*100:0;
    if(Math.abs(diff)>1e-9)return diff;
    const output=powerTop>0?(b.power-a.power)/powerTop*100:0;
    if(mode==='combined'&&Math.abs(output)>1e-9)return output;
    return a.id-b.id;
  };
  const score=(raw,top)=>top>0?Math.min(100,Math.max(0,raw/top*100)):0;
  function calculate(data){
    const all=new Map(data.types.map(([key])=>[key,[]]));
    for(const [id,name,types,hp,atk,def,spa,spd,learn] of data.mons){
      if(!Number.isSafeInteger(id)||!types.every(t=>all.has(t))||![hp,atk,def,spa,spd].every(finite))continue;
      const panel={hp:hp*2+110,atk:atk*2+5,def:def*2+5,spa:spa*2+5,spd:spd*2+5};
      for(const type of types){
        const skills=learn.map(i=>data.moves[i]).filter(m=>m?.[2]===type&&['spec','phys'].includes(m[3])&&finite(m[4])&&finite(m[5])&&m[5]<=100).map(([key,label,,category,power,accuracy])=>{
          const attack=category==='spec'?panel.spa:panel.atk;
          return {key,label,category,power,accuracy,attack,value:power*(accuracy/100)*1.5*attack};
        }).sort((a,b)=>b.value-a.value||(a.key<b.key?-1:a.key>b.key?1:0));
        if(!skills.length)continue;
        const power=skills[0].value, combined=power*panel.hp*(panel.def+panel.spd);
        all.get(type).push({id,name,types,type,panel,skills,power,combined});
      }
    }
    for(const [type,list] of all){
      const firstPower=list.reduce((m,r)=>Math.max(m,r.power),0),firstCombined=list.reduce((m,r)=>Math.max(m,r.combined),0);
      const orderedPower=[...list].sort(compare('power',firstPower,firstPower)),orderedCombined=[...list].sort(compare('combined',firstCombined,firstPower));
      orderedPower.forEach((r,i)=>{r.powerRank=i+1;r.powerScore=score(r.power,firstPower);});
      orderedCombined.forEach((r,i)=>{r.combinedRank=i+1;r.combinedScore=score(r.combined,firstCombined);});
      all.set(type,{power:orderedPower,combined:orderedCombined});
    }
    return all;
  }
  let cached=null;
  function rankings(){if(!D)return new Map();return cached||=calculate(D);}
  function speciesRanks(id){
    if(!Number.isSafeInteger(id)||id<1||!D)return null;
    const mon=D.mons.find(m=>m[0]===id);if(!mon)return null;
    const names=new Map(D.types),all=rankings();
    return {id,name:mon[1],types:mon[2].map(type=>{
      const row=all.get(type)?.power.find(r=>r.id===id);
      return {type,label:names.get(type)||type,powerRank:row?.powerRank??null,combinedRank:row?.combinedRank??null,
        powerScore:row?.powerScore??null,combinedScore:row?.combinedScore??null};
    })};
  }
  function ownedIds(save,individuals){
    if(!save||!root.PCG_BERRIES?.scope(save)||!Array.isArray(save.mons))return null;
    return new Set((individuals||root.PCG_SHINY_INVENTORY?.individuals(save)||[]).map(m=>m.id));
  }
  function natureIds(save,individuals){
    if(!Array.isArray(save?.mons)||!root.PCG_BERRIES?.scope(save))return new Set();
    const away=new Set([save.tradeIn,save.tradeOut,...(Array.isArray(save.mktOut)?save.mktOut:[]),...(Array.isArray(save.worldOuts)?save.worldOuts:[])].map(x=>x?.mon?.uid));
    return new Set((individuals||root.PCG_SHINY_INVENTORY?.individuals(save)||[]).filter(m=>typeof m?.uid==='string'&&m.uid&&!m.lent&&!away.has(m.uid)).map(m=>m.id));
  }
  // UI panels use a privacy-hashed account key, but MAIN verifies a raw trainer/bag scope.
  // Translate only via the same current native snapshot.
  function nativeScope(requested,nav=root.PCG_NATIVE_NAVIGATION){
    try{
      const live=nav?.liveScope?.();if(!requested||!live)return '';
      if(requested===live)return live;
      const state=nav.read?.(),t=state?.trainer,link=state?.link;
      if(t?.since==null||t?.id==null||root.PCG_BERRIES?.scope(state)!==requested)return '';
      const raw=t.since+':'+t.id+'|'+(link?link.from+'>'+link.to+':'+link.side:'all');
      return raw===live&&nav.liveScope()===live?live:'';
    }catch{return '';}
  }
  // Navigation proof only: never a training grant.
  function natureTarget({id,scope,uid}={},nav=root.PCG_NATIVE_NAVIGATION){
    if(!Number.isSafeInteger(id)||id<1)return {reason:'当前形态待核实'};
    const raw=nativeScope(scope,nav);if(!raw)return {reason:'游戏账号或背包已变化，请刷新后重选'};
    try{
      if(typeof uid==='string'&&uid.length>0&&uid.length<=128){
        const q=nav.natureForecast?.({scope:raw,uid,horizon:0,readOnly:true});
        if(q?.scope===raw&&q.sourceReady===true&&q.complete===true&&q.mon?.uid===uid&&q.mon.id===id&&nav.liveScope()===raw)return {target:{scope:raw,id,uid}};
      }
      const q=nav.natureInventory?.({scope:raw,ids:[id],filter:'search',limit:100,offset:0,scanPage:true});
      if(q?.scope!==raw||q.sourceReady!==true||q.complete!==true||!Array.isArray(q.rows)||nav.liveScope()!==raw)return {reason:q?.reason||'游戏库存或账号暂不可核实，请稍后重试'};
      if(!q.rows.some(m=>m?.id===id&&typeof m.uid==='string'&&m.uid.length>0))return {reason:'当前没有可读取的该形态自有精灵'};
      return {target:{scope:raw,id}};
    }catch{return {reason:'当前游戏库存暂不可读，请稍后重试'};}
  }
  const hasLiveIndividual=(ref,nav)=>!!natureTarget(ref,nav).target;
  function filterRows(rows,{search='',ownedOnly=false,owned=null}={}){
    const term=String(search).trim().toLowerCase();
    return rows.filter(r=>(!ownedOnly||owned?.has(r.id))&&(!term||r.name.toLowerCase().includes(term)||String(r.id).includes(term)));
  }
  const typeOptions=()=>D?.types.map(([key,name])=>'<option value="'+esc(key)+'">'+esc(name)+'</option>').join('')||'';
  function markup(){return '<section class="pc-rank-panel" aria-label="本系威力与综合实力榜"><div class="pc-rank-top"><strong>本系实力榜</strong><small>理论 Lv.100 · 每系第一 100 · 非实际胜率</small></div>'+
    '<div class="pc-rank-filters"><input type="search" id="pc-rank-search" aria-label="搜索精灵名称或编号" placeholder="名称 / 编号"><label class="pc-rank-owned"><input id="pc-rank-owned" type="checkbox"> 仅当前持有</label><label><span>属性</span><select id="pc-rank-type" aria-label="属性">'+typeOptions()+'</select></label>'+
    '<label><span>看哪项</span><select id="pc-rank-mode" aria-label="排序"><option value="power">本系威力</option><option value="combined">综合实力</option></select></label>'+
    '</div>'+
    '<p id="pc-rank-status" role="status"></p><div class="pc-rank-head"><span>排名</span><span>精灵 / 本系招式</span><span>威力</span><span>综合</span></div>'+
    '<div id="pc-rank-rows"></div><div class="pc-rank-pages"><button type="button" id="pc-rank-prev">上一页</button><span id="pc-rank-page"></span><button type="button" id="pc-rank-next">下一页</button></div>'+
    '<details class="pc-rank-explain"><summary>评分说明</summary>采用游戏 '+esc(D?.version||'未知')+' 版数据，含形态与继承招式。模拟 100 级、无星级/异色/口味等个体加成的最佳本系直接伤害招式；本系威力 = 有效威力 × 命中率 × 1.5 × 对应攻击面板；综合实力 = 本系威力 × HP ×（防御 + 特防）；综合同分时优先本系威力，再按图鉴编号。多段招式使用资料中的平均有效威力与命中率，未计真实战斗环境、对手、天气、速度、状态或其他特殊招式机制。榜单是理论比较，不等于实际胜率或推荐自动战斗设置。</details></section>';}
  function format(x,n=1){return Number(x).toFixed(n);}
  function rowsMarkup(list,owned,mode,highlight=null,nature=null){
    return list.map(r=>{const m=r.skills[0],rank=mode==='combined'?r.combinedRank:r.powerRank;
      const rows=r.skills.map(s=>'<li>'+esc(s.label)+' · '+(s.category==='spec'?'特攻':'物攻')+' · 威力 '+format(s.power,1)+' · 命中 '+format(s.accuracy,1)+'% · 攻击 '+s.attack+' · '+format(s.value,0)+'</li>').join('');
      return '<details class="pc-rank-row" data-rank-id="'+r.id+'"'+(r.id===highlight?' data-rank-focus="true" aria-current="true"':'')+'><summary><span class="pc-rank-number"'+([1,2,3].includes(rank)?' data-podium="'+rank+'"':'')+'>第'+rank+'名</span><span class="pc-rank-mon">'+(root.PCG_MON_VISUALS?.thumb(r.id,false,true)||'')+'<span class="pc-rank-mon-text"><b>'+esc(r.name)+(owned?.has(r.id)?' <small class="pc-rank-held">持有</small>':'')+'</b><small>'+esc(m.label)+' · '+(m.category==='spec'?'特攻':'物攻')+'</small>'+(nature?.has(r.id)?'<button type="button" class="pc-rank-nature-link" data-rank-nature="'+r.id+'">性格预测 ›</button>':'')+'</span></span><span data-rank-metric="power" data-current="'+String(mode==='power')+'" title="威力第 '+r.powerRank+' 名">'+format(r.powerScore)+'</span><span data-rank-metric="combined" data-current="'+String(mode==='combined')+'" title="综合第 '+r.combinedRank+' 名">'+format(r.combinedScore)+'</span></summary><div class="pc-rank-detail"><small>威力第 '+r.powerRank+' 名 · 综合第 '+r.combinedRank+' 名 · HP '+r.panel.hp+' · 防御 '+r.panel.def+' · 特防 '+r.panel.spd+'</small><ol>'+rows+'</ol></div></details>';
    }).join('');
  }
  function bind($,readSave,openNature){
    const get=id=>$('pc-rank-'+id),el=Object.fromEntries(['type','mode','search','owned','prev','next','rows','status','page'].map(key=>[key,get(key)]));
    if(!Object.values(el).every(Boolean))return {pulse(){},locate(){return false;}};
    let account='',page=0,previous=null,initialized=false,highlight=null,displayed=new Set(),notice=null,noticeUntil=0;
    const state=()=>{const save=typeof readSave==='function'?readSave():null;return {save,scope:root.PCG_BERRIES?.scope(save)||''};};
    const pulse=()=>{
      const {save,scope}=state();
      if(initialized&&account!==scope){notice=null;el.owned.checked=false;el.search.value='';page=0;previous=null;highlight=null;}
      account=scope;initialized=true;
      const type=el.type.value||D?.types[0]?.[0],mode=el.mode.value==='combined'?'combined':'power',rows=rankings().get(type)?.[mode]||[];
      const individuals=scope&&Array.isArray(save?.mons)?root.PCG_SHINY_INVENTORY?.individuals(save):null,owned=ownedIds(save,individuals);el.owned.disabled=!owned;
      const filtered=filterRows(rows,{search:el.search.value,ownedOnly:el.owned.checked,owned});
      const max=Math.max(0,Math.ceil(filtered.length/24)-1);page=Math.min(max,Math.max(0,page));
      const visible=filtered.slice(page*24,page*24+24);
      const nature=typeof openNature==='function'?natureIds(save,individuals):null;displayed=new Set(visible.filter(r=>nature?.has(r.id)).map(r=>r.id));
      const markup=rowsMarkup(visible,owned,mode,highlight,nature),text=(mode==='combined'?'综合实力':'本系威力')+' · 共 '+filtered.length+' / '+rows.length+' 种'+(owned?'':' · 当前库存待核实');
      if(markup!==previous){patch(el.rows,markup||'<p>暂无符合条件的精灵。</p>');previous=markup;}
      el.status.textContent=notice&&Date.now()<noticeUntil?notice:text;el.page.textContent=(page+1)+' / '+(max+1);el.prev.disabled=page===0;el.next.disabled=page===max;
    };
    function showNotice(reason){notice=reason;noticeUntil=Date.now()+8000;el.status.textContent=reason;}
    el.rows.onclick=e=>{
      if(e?.isTrusted===false)return;const targetEl=e.target?.closest?.('[data-rank-nature]')||e.target,id=Number(targetEl?.dataset?.rankNature);
      if(!Number.isSafeInteger(id)||!displayed.has(id))return;
      e.preventDefault?.();e.stopPropagation?.();
      const s=state();
      if(!s.scope||s.scope!==account)return showNotice('游戏账号已变化，请重新选择');
      if(!natureIds(s.save).has(id))return showNotice('当前已无该形态自有个体，请刷新榜单');
      const resolved=natureTarget({scope:account,id});
      if(!resolved.target)return showNotice(resolved.reason);
      if(openNature?.(resolved.target)!==true)return showNotice('性格培养正在运行或页面未就绪，请稍后重试');
      notice=null;
    };
    const reset=()=>{notice=null;page=0;highlight=null;pulse();};
    el.type.onchange=reset;el.mode.onchange=reset;el.search.oninput=reset;el.owned.onchange=reset;
    el.prev.onclick=()=>{page--;highlight=null;pulse();};el.next.onclick=()=>{page++;highlight=null;pulse();};
    function locate(target){
      const id=target?.id,type=target?.type,mode=target?.mode;
      if(!Number.isSafeInteger(id)||id<1||!['power','combined'].includes(mode)||!D?.types.some(([t])=>t===type))return false;
      const source=state(),rows=rankings().get(type)?.[mode]||[],index=rows.findIndex(r=>r.id===id);
      if(!source.scope||(target.scope!=null&&target.scope!==source.scope)||index<0)return false;
      // Initialize/account-reset first, then set the full, unfiltered leaderboard's original position.
      pulse();if(account!==source.scope)return false;
      el.type.value=type;el.mode.value=mode;el.search.value='';el.owned.checked=false;
      page=Math.floor(index/24);highlight=id;pulse();
      const show=()=>{
        if(highlight!==id||account!==source.scope||el.type.value!==type||el.mode.value!==mode)return;
        const body=$('pc-body'),row=el.rows.querySelector?.('[data-rank-id="'+id+'"][data-rank-focus="true"]');
        const a=body?.getBoundingClientRect?.(),b=row?.getBoundingClientRect?.();
        if(a?.height>0&&b?.height>0&&body.clientHeight>0){
          // Scroll only our panel, never the native detail modal or the page.
          body.scrollTop+=b.top-a.top-Math.max(0,(body.clientHeight-b.height)/3);
        }
      };
      if(highlight!==id||account!==source.scope)return false;
      if(typeof root.requestAnimationFrame==='function')root.requestAnimationFrame(show);else show();return true;
    }
    return {pulse,locate};
  }
  root.PCG_RANKING={calculate,rankings,speciesRanks,filterRows,ownedIds,natureIds,hasLiveIndividual,nativeScope,natureTarget,markup,rowsMarkup,bind};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.PCG_RANKING;
})(typeof window!=='undefined'?window:globalThis);
