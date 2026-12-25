// Historical, theoretical level-100 estimates; no game writes or account-dependent reranking.
(function(root){
  'use strict';
  const D=root.PCG_RANKING_DATA;
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite=x=>Number.isFinite(x)&&x>0;
  const compare=(mode)=>(a,b)=>b[mode]-a[mode]||a.id-b.id;
  const score=(raw,top)=>top>0?raw/top*100:0;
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
      const orderedPower=[...list].sort(compare('power')),orderedCombined=[...list].sort(compare('combined'));
      const firstPower=orderedPower[0]?.power||0,firstCombined=orderedCombined[0]?.combined||0;
      orderedPower.forEach((r,i)=>{r.powerRank=i+1;r.powerScore=score(r.power,firstPower);});
      orderedCombined.forEach((r,i)=>{r.combinedRank=i+1;r.combinedScore=score(r.combined,firstCombined);});
      all.set(type,{power:orderedPower,combined:orderedCombined});
    }
    return all;
  }
  let cached=null;
  function rankings(){if(!D)return new Map();return cached||=calculate(D);}
  function ownedIds(save){
    if(!save||!root.PCG_BERRIES?.scope(save)||!Array.isArray(save.mons))return null;
    return new Set((root.PCG_SHINY_INVENTORY?.individuals(save)||[]).map(m=>m.id));
  }
  function filterRows(rows,{search='',ownedOnly=false,owned=null}={}){
    const term=String(search).trim().toLowerCase();
    return rows.filter(r=>(!ownedOnly||owned?.has(r.id))&&(!term||r.name.toLowerCase().includes(term)||String(r.id).includes(term)));
  }
  const typeOptions=()=>D?.types.map(([key,name])=>'<option value="'+esc(key)+'">'+esc(name)+'</option>').join('')||'';
  function markup(){return '<section class="pc-rank-panel" aria-label="本系威力与综合实力榜"><div class="pc-rank-top"><strong>实力榜</strong><small>理论 Lv.100 · 每系第一名 100</small></div>'+
    '<div class="pc-rank-filters"><label><span>属性</span><select id="pc-rank-type" aria-label="属性">'+typeOptions()+'</select></label>'+
    '<label><span>排序</span><select id="pc-rank-mode" aria-label="排序"><option value="power">本系威力</option><option value="combined">综合实力</option></select></label>'+
    '<input id="pc-rank-search" aria-label="搜索精灵名称或编号" placeholder="名称 / 编号">'+
    '<label class="pc-rank-owned"><input id="pc-rank-owned" type="checkbox"> 仅当前持有</label></div>'+
    '<p id="pc-rank-status" role="status"></p><div class="pc-rank-head"><span>排名</span><span>精灵 / 本系招式</span><span>威力</span><span>综合</span></div>'+
    '<div id="pc-rank-rows"></div><div class="pc-rank-pages"><button type="button" id="pc-rank-prev">上一页</button><span id="pc-rank-page"></span><button type="button" id="pc-rank-next">下一页</button></div>'+
    '<details class="pc-rank-explain"><summary>评分说明</summary>采用已打包的历史游戏 '+esc(D?.version||'未知')+' 数据，当前技能继承及特殊形态的完整实时规则未验证。模拟 100 级、无星级/异色/口味等个体加成的最佳本系直接伤害招式；本系威力 = 有效威力 × 命中率 × 1.5 × 对应攻击面板；综合实力 = 本系威力 × HP ×（防御 + 特防）。多段招式使用资料中的平均有效威力与命中率，未计真实战斗环境、对手、天气、速度、状态或其他特殊招式机制。榜单是理论比较，不等于实际胜率或推荐自动战斗设置。</details></section>';}
  function format(x,n=1){return Number(x).toFixed(n);}
  function rowsMarkup(list,owned,mode){
    return list.map(r=>{const m=r.skills[0],rank=mode==='combined'?r.combinedRank:r.powerRank;
      const rows=r.skills.map(s=>'<li>'+esc(s.label)+' · '+(s.category==='spec'?'特攻':'物攻')+' · 威力 '+format(s.power,1)+' · 命中 '+format(s.accuracy,1)+'% · 攻击 '+s.attack+' · '+format(s.value,0)+'</li>').join('');
      return '<details class="pc-rank-row" data-medal="'+(rank<=3?rank:0)+'"><summary><span class="pc-rank-number">#'+rank+'</span><span class="pc-rank-mon">'+(root.PCG_MON_VISUALS?.thumb(r.id,false)||'')+'<span class="pc-rank-mon-text"><b>'+esc(r.name)+(owned?.has(r.id)?' <small class="pc-rank-held">持有</small>':'')+'</b><small>'+esc(m.label)+' · '+(m.category==='spec'?'特攻':'物攻')+'</small></span></span><span title="威力第 '+r.powerRank+' 名">'+format(r.powerScore)+'</span><span title="综合第 '+r.combinedRank+' 名">'+format(r.combinedScore)+'</span></summary><div class="pc-rank-detail"><small>威力第 '+r.powerRank+' 名 · 综合第 '+r.combinedRank+' 名 · HP '+r.panel.hp+' · 防御 '+r.panel.def+' · 特防 '+r.panel.spd+'</small><ol>'+rows+'</ol></div></details>';
    }).join('');
  }
  function bind($,readSave){
    const get=id=>$('pc-rank-'+id),el=Object.fromEntries(['type','mode','search','owned','prev','next','rows','status','page'].map(key=>[key,get(key)]));
    if(!Object.values(el).every(Boolean))return {pulse(){}};
    let account='',page=0,previous=null,initialized=false;
    const state=()=>{const save=typeof readSave==='function'?readSave():null;return {save,scope:root.PCG_BERRIES?.scope(save)||''};};
    const pulse=()=>{
      const {save,scope}=state();
      if(initialized&&account!==scope){el.owned.checked=false;el.search.value='';page=0;previous=null;}
      account=scope;initialized=true;
      const type=el.type.value||D?.types[0]?.[0],mode=el.mode.value==='combined'?'combined':'power',rows=rankings().get(type)?.[mode]||[];
      const owned=ownedIds(save);el.owned.disabled=!owned;
      const filtered=filterRows(rows,{search:el.search.value,ownedOnly:el.owned.checked,owned});
      const max=Math.max(0,Math.ceil(filtered.length/24)-1);page=Math.min(max,Math.max(0,page));
      const visible=filtered.slice(page*24,page*24+24);
      const markup=rowsMarkup(visible,owned,mode),text='共 '+filtered.length+' / '+rows.length+' 种'+(owned?'':' · 当前库存待核实');
      if(markup!==previous){el.rows.innerHTML=markup||'<p>暂无符合条件的精灵。</p>';previous=markup;}
      el.status.textContent=text;el.page.textContent=(page+1)+' / '+(max+1);el.prev.disabled=page===0;el.next.disabled=page===max;
    };
    const reset=()=>{page=0;pulse();};
    el.type.onchange=reset;el.mode.onchange=reset;el.search.oninput=reset;el.owned.onchange=reset;
    el.prev.onclick=()=>{page--;pulse();};el.next.onclick=()=>{page++;pulse();};
    return {pulse};
  }
  root.PCG_RANKING={calculate,rankings,filterRows,ownedIds,markup,rowsMarkup,bind};
  if(typeof module!=='undefined'&&module.exports)module.exports=root.PCG_RANKING;
})(typeof window!=='undefined'?window:globalThis);
