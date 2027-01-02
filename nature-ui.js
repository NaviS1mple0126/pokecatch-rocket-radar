// Nature forecast and explicit per-Pokémon flavor-block plan. No level-candy actions.
(function(root){
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stats={atk:'攻击',def:'防御',spa:'特攻',spd:'特防',spe:'速度'};
  const colors={atk:'红色',def:'绿色',spa:'蓝色',spd:'黄色',spe:'粉红色'};
  const natureNames={atk:{def:'怕寂寞',spa:'固执',spd:'顽皮',spe:'勇敢'},def:{atk:'大胆',spa:'淘气',spd:'乐天',spe:'悠闲'},spa:{atk:'内敛',def:'慢吞吞',spd:'马虎',spe:'冷静'},spd:{atk:'温和',def:'温顺',spa:'慎重',spe:'自大'},spe:{atk:'胆小',def:'急躁',spa:'爽朗',spd:'天真'}};
  const label=(up,dn)=>natureNames[up]?.[dn]?natureNames[up][dn]+' · ＋'+stats[up]+'／－'+stats[dn]:'未确定性格';
  const types={normal:'一般',fire:'火',water:'水',grass:'草',electric:'电',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'};
  const typeName=type=>Object.hasOwn(types,type)?types[type]+'系':'属性待核实';
  const moveName=m=>typeof m?.name==='string'&&m.name||root.PCG_RANKING_DATA?.moves?.find(x=>x[0]===m?.key)?.[1]||m?.key||'招式待核实';
  function moveMarkup(m,monLevel){
    if(!m||!['phys','spec'].includes(m.category)||!Number.isFinite(m.power)||m.power<=0)return '';
    const learn=Number.isSafeInteger(m.level)&&m.level>=0&&m.level<=m.maxLevel;
    return '<b>'+esc(moveName(m))+'</b> · '+(learn?'<span>'+(m.level===0?'继承招式':'Lv.'+esc(m.level)+' 学会'+(Number.isFinite(monLevel)&&m.level>monLevel?'（尚未达到学习等级）':''))+'</span> · ':'')+'<strong data-category="'+m.category+'">'+(m.category==='phys'?'物攻':'特攻')+'</strong>'+(m.stab===true?' <span class="pc-nature-stab">本系</span>':'')+' · 威力 '+esc(Math.round(m.power*10)/10)+(Number.isFinite(m.accuracy)&&m.accuracy>0&&m.accuracy<=100?' · 命中 '+esc(Math.round(m.accuracy*10)/10)+'%':'');
  }
  function recommendationMarkup(rec,role='output',monLevel){
    if(!rec)return '';
    const output=rec.output,support=rec.support,detail=rec.detail,selected=role;
    let advice='暂无输出建议';
    if(selected==='support')advice=support&&['def','spd'].includes(support.up)&&support.dn==='spe'?label(support.up,support.dn):'暂无辅助建议';
    else if(output?.kind==='mixed')advice=detail?.splitStab?'双本系物特分歧，优先保留双攻，也可专攻':'双攻接近，按主力招式选择';
    else if(output?.kind==='single'&&natureNames[output.up]?.[output.dn])advice=label(output.up,output.dn);
    const tabs=['output','support','custom'].map(k=>'<button type="button" data-nature-role="'+k+'" aria-pressed="'+String(k===selected)+'">'+(k==='output'?'输出':k==='support'?'辅助':'自选性格')+'</button>').join('');
    const names={hp:'HP',...stats},values=detail?.stats;
    const attributes=values&&Object.keys(names).every(k=>Number.isFinite(values[k])&&values[k]>0)?
      '<div class="pc-nature-attributes" aria-label="当前能力">'+Object.entries(names).map(([k,v])=>'<span><small>'+v+'</small><b>'+esc(Math.round(values[k]))+'</b></span>').join('')+'</div>':'';
    const entries=Array.isArray(detail?.stabMoves)?detail.stabMoves:[],overall=moveMarkup(detail?.move,monLevel);
    const rows=entries.map(({type,move})=>'<div class="pc-nature-best-move pc-nature-type-move"><span class="pc-nature-type-badge" data-type="'+esc(type)+'">'+esc(typeName(type))+'</span><span>'+ (moveMarkup(move,monLevel)||'暂无已核实的伤害招式')+'</span></div>').join('');
    const extra=overall&&!entries.some(x=>x?.move?.key===detail?.move?.key)?'<div class="pc-nature-best-move"><b>其他主力招式</b> '+overall+'</div>':'';
    const move=rows?'<div class="pc-nature-stab-moves"><b class="pc-nature-move-heading">满级主力招式 · 每种本系</b>'+rows+extra+'</div>':overall?'<div class="pc-nature-best-move"><b>满级主力招式</b> '+overall+'</div>':'';
    return '<div class="pc-nature-recommendation" title="依据满级完整技能表、物特攻、有效威力、命中率和本系；能力值仍显示当前个体"><b class="pc-nature-section-label">培养方向</b><div class="pc-nature-role-toggle" role="group" aria-label="培养方向">'+tabs+'</div><span>'+esc(selected==='custom'?'':advice)+'</span></div><details class="pc-nature-basis"><summary>推荐依据与当前能力</summary>'+attributes+move+'</details>';
  }
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id;
  const pct=n=>Number.isFinite(n)?(n*100).toFixed(1).replace(/\.0$/,'')+'%':'—';
  const uid=x=>typeof x==='string'&&x.length>0&&x.length<=128;
  const int=x=>Number.isSafeInteger(x)&&x>=0;
  const pageSize=10,defaultHorizon=10;
  const lossLabels=q=>(q.losses||[]).map(v=>(stats[v.stat]||v.stat)+' +'+pct(v.from)+' → +'+pct(v.to));
  function recipientMarkup(m,info,q){
    const shiny=(m.shiny??info.shiny)===true,level=m.level??info.level;
    const cost=q.resources.cost,risks=[q.needsReset?'清空原有培养':'',...lossLabels(q)].filter(Boolean);
    const thumb=root.PCG_MON_VISUALS?.thumb?.(m.id,shiny,true)||'';
    return '<span class="pc-nature-recipient-thumb">'+thumb+'</span><div><strong>'+esc(name(m.id))+(shiny?' ✦':'')+' · Lv.'+esc(level??'—')+' → '+esc(natureNames[q.up]?.[q.dn]||'未确定')+'</strong><small class="pc-nature-individual" title="'+esc(m.uid)+'">个体 '+esc(m.uid)+'</small><small class="pc-nature-pay">'+esc(cost==null?'费用待核实':cost?'购买 '+cost+' 对战点':'不花费对战点')+(risks.length?' · '+esc(risks.join('；')):' · 无加成损失')+'</small></div>';
  }
  function markup(){
    const opts=Object.keys(stats).map(k=>'<option value="'+k+'">'+colors[k]+' · '+stats[k]+'</option>').join('');
    return '<section class="pc-nature-wrap"><div class="pc-nature-header"><button id="pc-nature-back" type="button" hidden>‹ 返回名单</button><strong id="pc-nature-heading">性格预测</strong><button type="button" id="pc-nature-refresh">重新读取</button></div>'+
      '<div id="pc-nature-recovery" class="pc-nature-recovery" hidden><p id="pc-nature-recovery-label">上次操作未核实</p><label><input type="checkbox" id="pc-nature-ack">已核对游戏里的性格与库存</label><button id="pc-nature-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<div id="pc-nature-picker"><div class="pc-nature-filters"><input type="search" id="pc-nature-search" placeholder="搜索全部自有精灵名称 / 编号" aria-label="搜索全部自有精灵"><select id="pc-nature-filter" aria-label="精灵分类"><option value="topup" selected>口味待补全</option><option value="ranked">已升阶无性格</option><option value="maxrank">满阶无性格</option><option value="all">全部</option></select><label class="pc-nature-check"><input id="pc-nature-shiny" type="checkbox">仅异色</label></div>'+
      '<div class="pc-nature-list-head"><div id="pc-nature-inventory-note" class="pc-nature-muted" role="status"></div><small>查看不会消耗方块</small></div><button id="pc-nature-reset-filter" hidden type="button">清除筛选</button><div id="pc-nature-list" class="pc-nature-list"></div><div class="pc-nature-pager"><button id="pc-nature-prev" type="button">上一页</button><span id="pc-nature-page"></span><button id="pc-nature-next" type="button">下一页</button></div></div>'+
      '<article id="pc-nature-selected" class="pc-nature-selected" hidden><div id="pc-nature-current"></div><div id="pc-nature-recommendation"></div><div id="pc-nature-mixed"></div>'+
      '<div id="pc-nature-custom" class="pc-nature-custom pc-nature-target" hidden><b class="pc-nature-section-label">我的目标性格</b><label class="pc-nature-name-field">直接选性格名称<select id="pc-nature-name"><option value="">请选择性格</option>'+Object.entries(natureNames).flatMap(([u,d])=>Object.entries(d).map(([k,n])=>'<option value="'+u+':'+k+'">'+n+'（＋'+stats[u]+'／－'+stats[k]+'）</option>')).join('')+'</select></label><label>＋ 提高属性<select id="pc-nature-flavor"><option value="">选择属性</option>'+opts+'</select></label><label>－ 降低属性<select id="pc-nature-down"><option value="">选择属性</option>'+Object.entries(stats).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><p id="pc-nature-custom-note" class="pc-nature-muted">选择名称或分别选择提高、降低属性。</p></div>'+
      '<p id="pc-nature-target-label" class="pc-nature-target-label"></p><div id="pc-nature-choices"></div><button id="pc-nature-expand" type="button" hidden>扩大到 30 次（仅预览）</button>'+
      '<footer class="pc-nature-footer"><b class="pc-nature-section-label">用量与购买费用</b><div id="pc-nature-plan" class="pc-nature-plan" role="status"></div><div class="pc-nature-checkout"><div id="pc-nature-recipient" aria-live="off" hidden></div><div class="pc-nature-actions"><button id="pc-nature-start" type="button" aria-describedby="pc-nature-recipient pc-nature-plan" disabled>确认培养</button><button id="pc-nature-stop" type="button" hidden>暂停</button><button id="pc-nature-return-done" type="button" hidden>返回名单</button><button id="pc-nature-requote" type="button" hidden>重新预览剩余用量</button><button id="pc-nature-next-mon" type="button" hidden>查看下一只</button></div></div></footer>'+
      '<details id="pc-nature-settings"><summary>库存与保留设置</summary><div id="pc-nature-stock" class="pc-nature-stock"></div><div class="pc-nature-target"><label>彩虹保留<input id="pc-nature-reserve-rainbow" type="number" min="0" max="999999" value="0"></label><label>所选口味保留<input id="pc-nature-reserve-flavor" type="number" min="0" max="999999" value="0"></label></div></details>'+
      '<details id="pc-nature-more"><summary>查看其他方案</summary><div class="pc-nature-forecast-controls"><label>预测范围<select id="pc-nature-horizon"><option value="10" selected>未来10次</option><option value="15">未来15次</option><option value="30">未来30次</option><option value="64">未来64次</option></select></label><label class="pc-nature-check pc-nature-sequence-check"><input type="checkbox" id="pc-nature-sequence">完整预测</label><button id="pc-nature-review" type="button">查看本次报价 ↑</button></div><div id="pc-nature-forecast" class="pc-nature-forecast"></div></details>'+
      '</article><p id="pc-nature-status" role="status" class="pc-nature-status"></p><details id="pc-nature-history"><summary>已核实的培养记录</summary><div id="pc-nature-history-items"></div></details></section>';
  }
  function bind($,{inventoryRead,statusRead,previewRead,session,planner=root.PCG_NATURE_PLANNER,scopeRead,visible=()=>true,clock=Date.now}={}){
    const get=id=>$('pc-nature-'+id),ids=['refresh','search','filter','shiny','inventory-note','list','prev','next','page','selected','current','recommendation','flavor','horizon','target-label','forecast','stock','reserve-rainbow','reserve-flavor','plan','recipient','start','stop','recovery','ack','clear','status','picker','back','next-mon','return-done','requote','custom','custom-note','name','down','review','choices','more','expand','sequence','mixed','history','history-items','reset-filter','recovery-label'];
    if(!ids.every(id=>get(id)))return {pulse(){},tick(){}};
    let scope='',rows=new Map(),offset=0,complete=false,total=null,page=0,selected=null,snapshot=null,lastScan=0,lastStatus=0,lastRows='',latestOffer=null,pressedOfferKey=null,starting=false,readIssue='',skipped=0,role='output',run=null,wantedPage=null,retainedInfo=null,finishedDetail=false,receipt=null,resultCaptured=false;
    let reviewedScope='',reviewing=false,reviewRetryAt=0;
    let lastRecipient='',lastBill=null,reached=false,partial=false,chosenIdentity=null,mixed=null,chosen=null,direction=null,requested=null,quote=null,actual=null,scrollY=0,listOrder=[],historyRead=0,queryBefore=null;
    const scroller=()=>get('picker').closest?.('#pc-panel-body,.pc-body,.pc-panel-body')||null;
    const layout=()=>{get('picker').hidden=!!selected;get('selected').hidden=!selected;get('back').hidden=!selected;const heading=get('heading'),title=selected?'性格培养':'性格预测';if(heading&&heading.textContent!==title)heading.textContent=title;};
    const history=async()=>{if(!scope||!session.history)return;const id=++historyRead,owner=scope;try{const h=await session.history(owner);if(owner!==scope||id!==historyRead)return;get('history-items').innerHTML=(Array.isArray(h)?h:[]).map(x=>'<p>'+esc(name(x.id))+' · '+esc(label(x.nature?.up,x.nature?.dn))+' · 彩虹 '+esc(x.quantity?.rainbow)+' / 口味 '+esc(x.quantity?.flavor)+' · '+esc(x.spentBP)+' 对战点</p>').join('')||'暂无已核实的培养记录';}catch{if(scope===owner)get('history-items').textContent='历史记录暂不可读';}};
    const locations={pc:'电脑',team:'队伍',nursery:'培育屋',underground:'地下通道',reserved:'活动队伍'};
    const category=()=>['topup','ranked','maxrank','all'].includes(get('filter').value)?get('filter').value:'topup';
    const busy=()=>{const s=session.state();return starting||s.working||['waiting','running'].includes(s.phase);};
    function resetInventory(keepPage=false,keepDetail=false){
      wantedPage=keepPage?page:null;rows=new Map();offset=0;complete=false;total=null;page=0;
      latestOffer=pressedOfferKey=null;lastRows='';
      if(!keepDetail){retainedInfo=null;finishedDetail=false;receipt=null;reached=partial=false;resultCaptured=false;get('status').textContent='';selected=snapshot=null;get('selected').hidden=true;layout();chosen=mixed=direction=null;
        get('recommendation').innerHTML='';get('flavor').value='';}
      skipped=0;readIssue=scope?'':'等待游戏账号或背包就绪';
      renderList();renderStatus();
    }
    function resetScope(next){if(scope!==next){if(scope)session.stop();role='output';}const changed=scope!==next;scope=next;run=null;resetInventory();if(changed){reviewedScope='';reviewRetryAt=0;reviewAccount();get('history-items').textContent='';if(get('history').open)void history();}}
    // Only refresh after a terminal result from this exact UI-started session, not per individual block.
    function refreshAfterRun(){
      if(!run||starting)return false;
      const state=session.state();if(state.working||['waiting','running'].includes(state.phase))return false;
      const completed=run;run=null;
      const live=scopeRead?.()||'';
      if(live!==scope){resetScope(live);return false;}
      if(completed.scope!==scope||state.cfg?.scope!==scope||state.cfg?.uid!==completed.uid)return false;
      if(state.phase!=='done'&&!(state.spentRainbow>0||state.spentFlavor>0||state.spentBP>0))return false;
      retainedInfo=rows.get(completed.uid)||retainedInfo||snapshot?.mon;finishedDetail=true;partial=state.phase!=='done';resultCaptured=false;
      const color=colors[state.cfg.target?.topUpStat||state.cfg.target?.up]||'口味';
      receipt=(state.phase==='done'?'喂食完成':'本次已停止')+' · 已核实消耗：彩虹 '+(state.spentRainbow??0)+' 颗、'+color+' '+(state.spentFlavor??0)+' 颗 · 购买花费 '+(state.spentBP??0)+' 对战点';
      const actualResult=state.result;if(actualResult?.uid===completed.uid){const shifts=Object.keys(stats).filter(k=>Number.isFinite(actualResult.beforeMultipliers?.[k])&&Number.isFinite(actualResult.afterMultipliers?.[k])&&Math.abs(actualResult.beforeMultipliers[k]-actualResult.afterMultipliers[k])>.000001).map(k=>stats[k]+' '+pct(actualResult.beforeMultipliers[k]-1)+' → '+pct(actualResult.afterMultipliers[k]-1));receipt+=' · 实际 '+tag(actualResult.nature?.up,actualResult.nature?.dn)+(shifts.length?' · '+shifts.join('；'):'');}get('plan').textContent=receipt;
      resetInventory(true,true);readSelected();if(get('history').open)void history();return true;
    }
    function renderList(){
      const q=String(get('search').value||'').trim().toLowerCase(),filter=category();
      const all=[...rows.values()].filter(m=>(q||filter!=='topup'||m.needsTopUp===true)&&(!q||(/^\d+$/.test(q)?m.id===Number(q):name(m.id).toLowerCase().includes(q))));
      listOrder=all.map(m=>m.uid);get('reset-filter').hidden=all.length>0||!complete;
      const pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.max(0,Math.min(wantedPage??page,pages-1));if(complete||page===wantedPage)wantedPage=null;
      const html=all.slice(page*pageSize,page*pageSize+pageSize).map(m=>{
        const n=m.nature||{},boost=m.boostTotal??n.boostTotal,selectedAttr=m.uid===selected?' aria-pressed="true"':' aria-pressed="false"';
        return '<button type="button" class="pc-nature-mon" data-nature-uid="'+esc(m.uid)+'"'+selectedAttr+(m.eligible===false?' aria-label="仅查看精灵详情"':'')+'><span class="pc-nature-mon-img">'+(root.PCG_MON_VISUALS?.thumb?.(m.id,m.shiny===true,true)||'')+'</span><span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>Lv.'+esc(m.level??'—')+(int(m.rank)?' · R'+m.rank:'')+' · '+esc(label(n.up,n.dn))+(boost>0?' '+pct(boost):'')+' · <span class="pc-nature-location">'+esc(locations[m.location]||'位置待核实')+'</span>'+'</small></span><span class="pc-nature-mon-boost">'+(m.eligible===false?'仅查看':m.needsTopUp?'可补全':'看推荐')+'</span></button>';
      }).join('')||'<p class="pc-nature-muted">'+(readIssue?'自有精灵数据尚未读完整。':!complete?'正在读取符合筛选的自有精灵…':skipped?'部分个体待核实，已读名单无匹配项。':get('shiny').checked?'仅异色筛选下没有匹配；可清除筛选。':q?'自有名单没有这个名称或编号。':'此分类没有个体；可切换到全部。')+'</p>';
      if(html!==lastRows){lastRows=html;patch(get('list'),html);}
      get('inventory-note').textContent=(q?'搜索范围：全部自有精灵'+(get('shiny').checked?'（仅异色）':'')+' · ':'')+(readIssue?'暂未读完：'+readIssue:(complete?'已读取 ':'正在读取 ')+(complete?rows.size:offset)+(total!=null&&!complete?' / '+total:'')+' 只 · 符合筛选 '+all.length+' 只'+(skipped?' · '+skipped+' 只数据待核实':''));
      get('page').textContent=(page+1)+' / '+pages;get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
    }
    const setHtml=(e,h)=>patch(e,h);
    const tag=(u,d)=>natureNames[u]?.[d]||'未确定';
    const pick=(e,k)=>e.target?.closest?.('[data-'+k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())+']')?.dataset?.[k];
    const validTarget=t=>!!natureNames[t?.up]?.[t?.dn];
    const mixedTarget=(value,r)=>{
      if(r?.output?.kind!=='mixed')return null;
      if(value==='atk'||value==='spa')return {up:value,dn:value==='atk'?'spa':'atk'};
      if(r.detail?.splitStab===true&&(value==='atk:spe'||value==='spa:spe'))return {up:value.slice(0,3),dn:'spe'};
      return null;
    };
    const target=()=>{const r=snapshot?.recommendation;return role==='custom'?requested:role==='support'?r?.support:r?.output?.kind==='mixed'?mixedTarget(mixed,r):r?.output?.kind==='single'?r.output:null;};
    get('recommendation').onclick=e=>{if(busy()||finishedDetail)return;const k=pick(e,'natureRole');if(['output','support','custom'].includes(k)&&k!==role){const prev=target();if(k==='custom'&&!requested&&validTarget(prev))requested={up:prev.up,dn:prev.dn};role=k;chosen=null;renderCurrent();}};
    get('mixed').onclick=e=>{if(busy()||finishedDetail)return;const k=pick(e,'natureAttack');if(mixedTarget(k,snapshot?.recommendation)){mixed=k;chosen=null;renderCurrent();}};
    const summary=x=>x.resources?(x.resources.cost==null?'费用待核实':x.resources.cost?x.resources.cost+' 对战点':'无需购买'):x.reason||'无法达成';
    function renderCurrent(){
      layout();if(!selected||!snapshot?.mon)return;const m=snapshot.mon,info=rows.get(m.uid)||retainedInfo||{},n=m.nature||planner.natureOf(m.taste)||{},readonly=snapshot.readOnly===true||m.eligible!==true;
      if(get('selected').dataset)Object.assign(get('selected').dataset,{readOnly:String(readonly),unavailable:'false',finished:String(finishedDetail)});
      const mult=m.nature?.multipliers||planner.multipliers?.(m.taste)||{},positives=Object.keys(stats).filter(k=>mult[k]>1.000001);
      setHtml(get('current'),'<div class="pc-nature-current"><span>'+(root.PCG_MON_VISUALS?.thumb?.(m.id,(m.shiny??info.shiny)===true,true)||'')+'</span><div><b>'+esc(name(m.id))+((m.shiny??info.shiny)?' ✦':'')+'</b><small> Lv.'+esc(m.level??info.level??'—')+' · R'+esc(info.rank??'—')+' · '+esc(locations[m.location||info.location]||'位置待核实')+'</small><p>当前 '+esc(label(n.up,n.dn))+'</p><small>'+(positives.map(k=>stats[k]+' ＋'+pct(mult[k]-1)).join(' · ')||'尚未形成口味')+'</small><details><summary>个体编号</summary>'+esc(m.uid)+'</details></div></div>');
      const t=target(),has=validTarget(t),r=snapshot.recommendation,basis=get('recommendation').querySelector?.('details')?.open===true;
      const rx=recommendationMarkup(r||{output:null},role,m.level??info.level);
      setHtml(get('recommendation'),rx);if(basis&&get('recommendation').querySelector?.('details'))get('recommendation').querySelector('details').open=true;
      get('custom').hidden=role!=='custom';get('mixed').hidden=role!=='output'||r?.output?.kind!=='mixed';
      if(!get('mixed').hidden){
        const choices=preserve=>['atk','spa'].map(k=>{const move=r.detail?.moves?.[k],other=k==='atk'?'spa':'atk',dn=preserve?'spe':other,key=preserve?k+':spe':k,matched=r.detail?.stabMoves?.filter(x=>x.move?.category===(k==='atk'?'phys':'spec')).map(x=>typeName(x.type)).join(' / ');return '<button type="button" data-nature-attack="'+key+'" aria-pressed="'+(mixed===key)+'">'+esc(label(k,dn))+'<small>'+esc(matched?matched+' · ':'')+esc(moveName(move))+'</small></button>';}).join('');
        setHtml(get('mixed'),r.detail?.splitStab?'<div class="pc-nature-mixed-group"><b>保留双攻 · 降低速度</b>'+choices(true)+'</div><div class="pc-nature-mixed-group"><b>单攻专精 · 保留速度</b>'+choices(false)+'</div>':choices(false));
      }
      if(role==='custom'){get('flavor').value=requested?.up||'';get('down').value=requested?.dn||'';get('name').value=has?t.up+':'+t.dn:'';get('custom-note').textContent=has?'使用'+colors[t.up]+'方块，已自动查找匹配方案。':'选择性格名称即可自动填写增减项，也可分别选择两种不同属性。';}
      const P=planner,stock=snapshot.stock||{},icon=key=>root.PCG_MON_VISUALS?.gameIcon?.(key,'','pc-nature-item-icon')||'';
      setHtml(get('stock'),[P.RAINBOW,...Object.keys(stats).map(k=>P.ITEM[k])].map((k,i)=>'<span data-pcg-key="taste:'+esc(k)+'">'+icon(k)+(i?colors[Object.keys(stats)[i-1]]+' · '+stats[Object.keys(stats)[i-1]]:'彩虹')+' '+esc(stock[k]??'—')+'</span>').join(''));
      reached=false;latestOffer=actual=null;
      const horizon=Number(get('horizon').value)||10,rr=Number(get('reserve-rainbow').value),rf=Number(get('reserve-flavor').value),validRes=int(rr)&&int(rf)&&rr<=999999&&rf<=999999;
      const signature=stable({scope,m:[m.uid,m.id,m.baseId,m.location,m.td,m.taste],stock,shop:snapshot.shop,forecast:snapshot.forecast,t,rr,rf,horizon,readonly,fresh:int(snapshot.observedAt)&&snapshot.observedAt<=clock()&&clock()-snapshot.observedAt<=1500});
      if(!has||!validRes||finishedDetail||snapshot.compatibilityUnknown===true||!P.proposals){direction=quote=null;}
      else if(direction!==signature){direction=signature;quote=P.proposals({...snapshot,safe:true},t,{horizon,reserveRainbow:rr,reserveFlavor:rf,now:clock()});}
      const rs=quote?.rows||[];
      const identity=chosen!=null?stable({scope,uid:m.uid,id:m.id,td:m.td,taste:m.taste,t,step:rs.find(x=>x.td===chosen)?.final}):null;
      if(chosen!=null&&chosenIdentity!=null&&identity!==chosenIdentity){chosen=null;get('status').textContent='个体或目标已变化，请重新选择路线。';}
      if(chosen!=null)chosenIdentity=identity;else chosenIdentity=null;
      const q=chosen!=null?rs.find(x=>x.td===chosen):(quote?.best||rs.find(x=>x.exact&&x.final));actual=q||null;
      get('target-label').textContent=has?(q&&!q.exact?'已选替代：'+label(q.up,q.dn)+' · 原目标 '+tag(t.up,t.dn):'目标：'+label(t.up,t.dn))+(role==='support'?' · 辅助路线降低速度':''):'请选择培养方向或自选性格；查看不会消耗。';
      get('target-label').hidden=has&&(q?.exact!==false||chosen==null);
      const alt=quote?.keep,best=quote?.best||rs.find(x=>x.exact&&x.final),choices=[];
      const compares=alt&&!alt.exact&&alt.final&&!!best&&alt.td!==best.td;
      const aCost=alt?.resources?.cost,bCost=best?.resources?.cost;
      // Prices are compared only when both projected purchases are known. A
      // blocked route is still informative, never an executable offer.
      const delta=compares&&Number.isFinite(aCost)&&Number.isFinite(bCost)?bCost-aCost:null;
      const difference=compares?(delta===null?'价差待核实':delta===0?'购买费用相同':(delta>0?'比保留多花 ':'比保留少花 ')+Math.abs(delta)+' 点'):'';
      const button=(x,title,extra='')=>{
        const selectedRoute=chosen===x.td||(chosen==null&&x===q&&x.exact&&!x.needsReset);
        const loss=lossLabels(x),warn=[x.needsReset?'重抽会清空原培养':'',...loss].filter(Boolean);
        return '<button type="button" data-nature-td="'+x.td+'" aria-pressed="'+selectedRoute+'">'+
          '<span class="pc-nature-choice-head"><b>'+esc(title)+'</b><strong>'+esc(summary(x))+'</strong></span>'+
          '<span class="pc-nature-choice-result">'+esc(label(x.up,x.dn))+'</span>'+
          (extra?'<small class="pc-nature-choice-diff">'+esc(extra)+'</small>':'')+
          '<small class="pc-nature-choice-risk" data-loss="'+String(!!warn.length)+'">'+esc(warn.length?warn.join(' · '):'原有加成无损失')+'</small>'+
          (!x.executable&&!x.done&&x.reason?'<small class="pc-nature-choice-blocked">暂不可培养：'+esc(x.reason)+'</small>':'')+'</button>';
      };
      if(alt&&!alt.exact&&alt.final)choices.push(button(alt,'保留当前减项'));
      if(best&&(choices.length||best.needsReset||best.rainbows>0))choices.push(button(best,best.kind==='reroll'?'改为目标性格':'补全至目标',difference));
      setHtml(get('choices'),choices.join(''));get('choices').hidden=!choices.length||finishedDetail;
      get('expand').hidden=quote?.status!=='no-match'||horizon>=30;
      setHtml(get('forecast'),(get('sequence').checked?rs:rs.filter(x=>x.exact)).map(x=>'<button type="button" class="pc-nature-pred" data-nature-td="'+x.td+'"'+(x.exact?' data-recommended="true"':'')+' aria-pressed="'+(chosen===x.td)+'"'+(!x.final?' disabled':'')+'><b>'+(x.rainbows?'累计彩虹 ×'+x.rainbows:'不吃彩虹')+'</b><span>'+esc(x.final?label(x.up,x.dn):x.dn?'－'+stats[x.dn]+' · 无法达成':'尚未形成口味')+(x.final?(x.exact?' · 符合目标':' · 其他结果'):'')+'</span><small>'+esc(x.resources?colors[x.up]+' ×'+x.flavors+' · '+(x.resources.cost==null?'费用待核实':x.resources.cost?'购买 '+x.resources.cost+' 对战点':'无需购买'):x.reason||'无法达成')+'</small></button>').join('')||'当前范围没有符合目标的方案。');
      get('more').hidden=finishedDetail;
      let html=esc(!validRes?'保留数量须为 0 至 999999 的整数。':readonly?(snapshot.reason||'当前位置仅能查看；返回电脑后再试。'):!has?'请选择输出、辅助或自选不同的增减属性。':quote?.reason||'暂时无可核实的方案。'),action='确认培养';
      if(q?.resources){
        const res=q.resources,loss=(q.losses||[]).map(v=>stats[v.stat]+' +'+pct(v.from)+' → +'+pct(v.to));
        const infoRes=(v,c,kind)=>v?'<div class="pc-nature-quantity" data-kind="'+kind+'"><b>'+esc(c+' ×'+v.need)+'</b><small>'+esc('库存 '+(v.stock??'—')+' · 保留 '+v.reserve+' · 可用 '+(v.available??'—')+(v.short?' · 缺 '+v.short+' × '+(v.price??'待核')+' 点':''))+'</small></div>':'';

        const cost=res.cost==null?'购买价格尚未核实':res.cost?(snapshot.shop?.inPlace?'原地购买共 ':'购买共 ')+res.cost+' 对战点 · 余额 '+(res.bp??'—')+(res.bpAfter!=null?' → '+res.bpAfter:''):'不花费对战点';
        html='<div class="pc-nature-result"><span>'+esc(stats[q.up]+' +'+pct(Math.max(0,(mult[q.up]||1)-1))+' → +20%')+'</span></div>'+
          '<details class="pc-nature-calculation"><summary>'+esc('彩虹 ×'+q.rainbows+' · '+colors[q.up]+' ×'+q.flavors+' · 查看用量明细')+'</summary>'+
          '<div class="pc-nature-quantities">'+infoRes(res.rainbow,'彩虹','rainbow')+infoRes(res.flavor,colors[q.up]+' · '+stats[q.up],q.up)+'</div>'+
          '</details><div class="pc-nature-cost"><strong>'+esc(cost)+'</strong>'+(res.bpShort?'<small>'+esc('对战点还差 '+res.bpShort)+'</small>':'')+'</div>'+(!q.executable&&q.reason?'<p class="pc-nature-plan-note">'+esc(q.reason)+'</p>':'');
        const needPick=(q.needsReset||!q.exact)&&chosen!==q.td;
        if(needPick){html+='<p class="pc-nature-plan-note">请先选择上方路线，再确认本次消耗。</p>';action='先选择培养路线';}
        if(!readonly&&q.executable&&!needPick&&q.cfg&&q.rainbows+q.flavors>0){
          const cfg={...q.cfg,target:{...q.cfg.target,allowTradeoff:!!(q.needsReset||loss.length)}};
          latestOffer={cfg,key:stable({cfg,res,loss,stock,uid:m.uid,id:m.id,base:m.baseId,td:m.td,taste:m.taste,shop:snapshot.shop,location:m.location,step:snapshot.forecast?.slice(0,q.rainbows)}),risk:!!(q.needsReset||loss.length||res.cost)};
          action=res.cost?'花 '+res.cost+' 点购买并'+(q.rainbows?'重抽':'喂食'):q.rainbows?'确认重抽并喂食':loss.length?'确认调整并喂食':'确认补满'+stats[q.up]+' · '+colors[q.up]+' ×'+q.flavors;
        }
      }
      if((chosen==null&&quote?.status==='done')||(q?.final&&q.rainbows===0&&q.flavors===0)){reached=true;action='已达目标';html='已达目标，无需消耗。';latestOffer=null;}
      const recipient=get('recipient'),showRecipient=!!q?.resources&&!finishedDetail&&!reached;
      recipient.hidden=!showRecipient;const recipientHtml=showRecipient?recipientMarkup(m,info,q):'';
      if(lastRecipient!==recipientHtml){patch(recipient,lastRecipient=recipientHtml);}
      if(readonly)html='<strong>仅可查看</strong> · '+esc(snapshot.reason||'当前位置不允许喂食')+'<br>'+html;const plan=get('plan'),bill=finishedDetail?esc(receipt||'已结束'):html;
      if(lastBill!==bill){const calcOpen=plan.querySelector?.('.pc-nature-calculation')?.open;patch(plan,lastBill=bill);const calc=plan.querySelector?.('.pc-nature-calculation');if(calc&&calcOpen)calc.open=true;}get('start').textContent=action;renderStatus();
    }
    function renderStatus(text){
      if(text!==undefined)get('status').textContent=text;
      const state=session.state(),active=busy(),verified=!session.review||!scope||reviewedScope===scope,can=!!latestOffer&&!!snapshot&&!active&&!state.blocked&&!finishedDetail&&verified;
      get('recovery').hidden=!state.blocked;get('clear').disabled=active||!get('ack').checked||state.blocked?.kind!=='pending';
      if(state.blocked)get('recovery-label').textContent='上次操作待核实 · '+(state.blocked.uid||'个体未核实')+' · '+({purchase:'购买方块',flavor:'使用口味方块',rainbow:'使用彩虹方块'}[state.blocked.record?.intent?.kind]||'操作待核对')+'。请核对实际性格与库存。';
      for(const id of ['refresh','search','filter','shiny','back','name','flavor','down','horizon','sequence','expand','reserve-rainbow','reserve-flavor'])get(id).disabled=active;
      for(const id of ['choices','mixed','forecast','recommendation'])get(id).inert=active||finishedDetail;
      get('start').hidden=active||finishedDetail||reached||snapshot?.readOnly===true;get('return-done').hidden=!selected||!reached||active||finishedDetail;get('requote').hidden=!finishedDetail||!partial||active||!!state.blocked;get('start').disabled=!can;if(get('start').dataset)get('start').dataset.risk=String(!!latestOffer?.risk);
      get('stop').disabled=!active;get('stop').hidden=!active;get('next-mon').hidden=!finishedDetail;get('next-mon').disabled=active||!listOrder.some(k=>k!==selected);
      get('status').hidden=!get('status').textContent||finishedDetail&&state.phase==='done';
      if(active&&state.cfg&&selected===state.cfg.uid){lastBill=null;const c=state.cfg,u=c.target?.up;get('plan').textContent='正在培养 '+tag(u,c.target?.dn)+' · 彩虹已核实 '+(state.spentRainbow||0)+' / '+c.maxRainbow+' · '+(colors[u]||'口味')+'已核实 '+(state.spentFlavor||0)+' / '+c.maxFlavor+' · 已花 '+(state.spentBP||0)+' 对战点 · '+(state.phase==='waiting'?'等待游戏可操作':state.spentRainbow<c.maxRainbow?'下一步：核对彩虹方块':'下一步：核对剩余口味与购买缺口');}
    }
    let listStamp=null,nextListCheck=0;
    function scan(){
      if(!scope||complete||busy())return;
      const shinyOnly=get('shiny').checked===true,q=String(get('search').value||'').trim(),ids=/^\d+$/.test(q)&&Number.isSafeInteger(Number(q))&&Number(q)>0?[Number(q)]:[],filter=ids.length?'search':q?'all':category();
      const r=inventoryRead({scope,offset,limit:100,filter,shinyOnly,ids,scanPage:true});
      if(!r||r.scope!==scope||r.filter!==filter||r.shinyOnly!==shinyOnly||r.complete!==true||!Array.isArray(r.rows)||!int(r.total)||r.total>20000||r.offset!==offset||r.rows.some(m=>!uid(m?.uid)||!int(m.id)||rows.has(m.uid))){
        if(offset>0&&r?.scope===scope&&Array.isArray(r.rows)&&r.rows.some(m=>rows.has(m?.uid))){resetInventory(true,!!selected);return;}
        readIssue=!r?'游戏数据暂不可用':r.scope!==scope?'账号或背包已变化':r.reason||'库存分页待核实，请重新读取';renderList();return;
      }
      if(r.scanPage===true&&offset>0&&r.total!==total){const keep=!!selected;resetInventory(true,keep);readIssue='候选已变化，正在重新读取';renderList();return;}
      if(offset>0&&listStamp&&r.stamp&&r.stamp!==listStamp){resetInventory(true,!!selected);return;}
      listStamp=r.stamp??null;
      readIssue='';skipped=(r.scanPage===true?skipped:0)+(int(r.skipped)?r.skipped:0);
      for(const m of r.rows)rows.set(m.uid,{...m});total=r.total;
      if(r.nextOffset==null)complete=true;else if(int(r.nextOffset)&&r.nextOffset>offset&&r.nextOffset<=total)offset=r.nextOffset;else complete=true;
      renderList();
    }
    function readSelected(){
      if(!selected||finishedDetail&&resultCaptured)return;
      const info=rows.get(selected)||retainedInfo,horizon=Number(get('horizon').value)||defaultHorizon,request={uid:selected,scope,horizon,recommendation:true};
      get('selected').hidden=false;
      let s=statusRead(request);
      const valid=x=>x?.scope===scope&&x.sourceReady===true&&x.mon?.uid===selected&&x.mon?.id===info?.id&&Array.isArray(x.forecast);
      if(!valid(s)||s.readOnly!==true&&(s.mon.eligible!==true||!s.stock)){
        const failure=s?.reason,preview=previewRead?.({...request,readOnly:true});
        if(valid(preview)&&preview.complete===true){
          s={...preview,mon:{...preview.mon,eligible:false},readOnly:true,reason:preview.reason||failure||'当前仅可查看；原生喂食资格待核实'};
        }else{
          snapshot=latestOffer=quote=chosen=null;get('recipient').hidden=true;get('recipient').textContent=lastRecipient='';lastBill=null;if(get('selected').dataset)get('selected').dataset.unavailable='true';get('choices').hidden=get('expand').hidden=true;get('current').textContent=name(info?.id)+' · '+(preview?.reason||failure||'所选精灵暂不可核实');get('start').disabled=true;
          for(const id of ['forecast','stock','target-label','recommendation'])get(id).textContent='';
          get('plan').textContent=finishedDetail?receipt:'返回名单，重新读取后再试。';if(get('selected').dataset)get('selected').dataset.finished=String(finishedDetail);reached=false;renderStatus();return;
        }
      }
      snapshot=s;if(finishedDetail)resultCaptured=true;retainedInfo={...info,uid:s.mon.uid,id:s.mon.id};
      const location=s.readOnly===true?(s.mon.location||info?.location):['team','reserved'].includes(s.mon.location)?s.mon.location:'pc',eligible=s.readOnly!==true&&s.mon.eligible===true;
      if(rows.has(selected)&&info&&(info.location!==location||info.eligible!==eligible)){rows.set(selected,{...info,location,eligible});renderList();}
      renderCurrent();
    }
    const stable=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
    // Fast scheduler only advances an already-authorized session. Inventory and
    // recommendation reads remain on the regular UI cadence.
    function reviewAccount(){const owner=scope;if(!owner||!session.review||reviewing||reviewedScope===owner||busy()||clock()<reviewRetryAt)return;reviewing=true;void Promise.resolve(session.review(owner)).then(ok=>{if(owner===scope){if(ok===false)reviewRetryAt=clock()+1500;else reviewedScope=owner;}}).catch(()=>{reviewRetryAt=clock()+1500;}).finally(()=>{reviewing=false;renderStatus();});}
    function tick(){if(['running','waiting'].includes(session.state().phase))void session.pulse();}
    function pulse(force=false){
      if(!force&&!visible()&&!busy()&&!run)return;
      const now=clock(),next=scopeRead?.()||'';if(next!==scope)resetScope(next);reviewAccount();
      tick();const refreshed=refreshAfterRun();renderStatus();
      if(!visible()||busy())return;
      if(!scope){readIssue='等待游戏账号或背包就绪';renderList();return;}
      if(complete&&listStamp&&!selected&&(force||now>=nextListCheck)){
        nextListCheck=now+2000;const live=inventoryRead({scope,signalOnly:true});
        if(live?.scope===scope&&live.stamp&&live.stamp!==listStamp)resetInventory(true);
      }
      if(refreshed||force||now-lastScan>=500){lastScan=now;scan();}
      if(force||now-lastStatus>=1000){lastStatus=now;readSelected();}
    }
    function open(id){if(busy()||!rows.has(id))return false;const sc=scroller();if(!selected)scrollY=sc?.scrollTop??0;
      selected=id;lastBill=null;retainedInfo=rows.get(id);finishedDetail=false;receipt=null;reached=partial=false;resultCaptured=false;get('status').textContent='';snapshot=null;role='output';requested=mixed=chosen=direction=quote=null;get('more').open=false;get('settings').open=false;get('sequence').checked=false;get('horizon').value='10';layout();if(sc)sc.scrollTop=0;readSelected();get('back').focus?.({preventScroll:true});return true;}
    function back(){if(busy())return;const sc=scroller();selected=snapshot=latestOffer=actual=chosen=null;finishedDetail=false;get('status').textContent='';layout();renderList();if(sc)sc.scrollTop=scrollY;renderStatus();}
    get('back').onclick=get('return-done').onclick=back;
    get('requote').onclick=()=>{if(!selected||busy()||!finishedDetail||!partial||session.state().blocked)return;
      finishedDetail=partial=reached=resultCaptured=false;receipt=null;chosen=chosenIdentity=direction=quote=latestOffer=null;
      get('status').textContent='已重新预览；未继续喂食。';readSelected();
    };get('next-mon').onclick=()=>{const ix=listOrder.indexOf(selected);const id=listOrder.slice(ix+1).concat(listOrder.slice(0,ix)).find(x=>x!==selected);if(id)open(id);};
    get('history').ontoggle=()=>{if(get('history').open)void history();};
    get('refresh').onclick=()=>{if(busy())return;resetInventory(true,!!selected);direction=null;pulse(true);};
    get('search').oninput=()=>{if(busy())return;const q=String(get('search').value||'').trim(),old=queryBefore;if(q&&queryBefore==null)queryBefore=page;resetInventory();if(!q){wantedPage=old??0;queryBefore=null;}pulse(true);};
    get('filter').onchange=get('shiny').onchange=()=>{if(busy())return;queryBefore=null;resetInventory();pulse(true);};
    get('reset-filter').onclick=()=>{if(busy())return;get('search').value='';get('filter').value='all';get('shiny').checked=false;queryBefore=null;resetInventory();pulse(true);};
    get('prev').onclick=()=>{wantedPage=null;page--;renderList();};get('next').onclick=()=>{wantedPage=null;page++;renderList();};
    get('list').onclick=e=>open(pick(e,'natureUid'));
    const chooseRoute=e=>{if(busy()||finishedDetail)return false;const raw=pick(e,'natureTd');if(raw==null)return false;const td=Number(raw);if(!int(td)||!quote?.rows?.some(x=>x.td===td&&x.final))return false;chosen=td;chosenIdentity=null;renderCurrent();return true;};
    get('choices').onclick=chooseRoute;get('forecast').onclick=e=>{if(chooseRoute(e))get('plan').scrollIntoView?.({block:'nearest',behavior:'instant'});};
    get('name').onchange=()=>{if(busy()||finishedDetail)return;const [up,dn]=String(get('name').value).split(':');requested={up,dn};chosen=null;renderCurrent();};
    get('flavor').onchange=get('down').onchange=e=>{if(busy()||finishedDetail)return;requested={up:get('flavor').value,dn:get('down').value};if(requested.up&&requested.up===requested.dn){if(e?.currentTarget===get('down'))requested.up='';else requested.dn='';}chosen=null;renderCurrent();};
    get('review').onclick=()=>{if(!busy())get('plan').scrollIntoView?.({block:'nearest',behavior:'instant'});};
    get('expand').onclick=()=>{if(busy()||finishedDetail)return;get('horizon').value='30';get('horizon').onchange();};
    for(const id of ['horizon','reserve-rainbow','reserve-flavor','sequence'])get(id).onchange=()=>{if(busy()||finishedDetail)return;if(id==='horizon'){chosen=null;readSelected();}else renderCurrent();};
    async function startOffer(offer){
      if(!offer||offer!==latestOffer||!snapshot||busy()||session.state().blocked||session.review&&reviewedScope!==scope)return;
      run={scope:offer.cfg.scope,uid:offer.cfg.uid};starting=true;renderStatus();
      try{await session.start(offer.cfg,snapshot);}finally{
        starting=false;const refreshed=refreshAfterRun();
        if(refreshed&&scope&&visible()&&!busy()){lastScan=clock();scan();}
        renderStatus();renderCurrent();
      }
    }
    // If the visible plan changes during a pointer/keyboard activation, don't
    // treat the old button press as consent to a newly displayed risky plan.
    get('start').onpointerdown=e=>{if(e.button===0)pressedOfferKey=latestOffer?.key??'';};
    get('start').onpointercancel=()=>{pressedOfferKey=null;};
    get('start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat)pressedOfferKey=latestOffer?.key??'';};
    get('start').onclick=async e=>{
      const pressed=pressedOfferKey;pressedOfferKey=null;
      if(e?.isTrusted===false||get('start').disabled||!latestOffer||busy())return;
      if(pressed!=null&&pressed!==latestOffer.key){renderStatus('方案有变化，请核对新消耗后再开始。');return;}
      const seen=latestOffer.key;readSelected();if(!latestOffer||seen!==latestOffer.key){renderStatus('方案有变化，请核对新消耗后再开始。');return;}await startOffer(latestOffer);
    };
    get('stop').onclick=()=>{if(starting||['running','waiting'].includes(session.state().phase))session.stop();};
    get('ack').onchange=()=>renderStatus();
    get('clear').onclick=async()=>{await session.acknowledge(scope,get('ack').checked);get('ack').checked=false;renderStatus();};
    function openTarget(ref){
      const live=scopeRead?.()||'';if(!live||ref?.scope!==live||!int(ref?.id)||ref.id<1||busy())return false;
      if(live!==scope)resetScope(live);
      if(selected)back();get('filter').value='all';get('search').value=String(ref.id);get('shiny').checked=ref.shiny===true;
      resetInventory();pulse(true);
      if(uid(ref.uid)){
        if(!rows.has(ref.uid)){
          const direct=previewRead?.({scope:live,uid:ref.uid,horizon:0,readOnly:true});
          if(direct?.scope===live&&direct.complete===true&&direct.mon?.uid===ref.uid&&direct.mon.id===ref.id&&scopeRead?.()===live){
            rows.set(ref.uid,{...direct.mon});
            const opened=open(ref.uid);rows.delete(ref.uid);return opened;
          }
        }else if(rows.get(ref.uid)?.id===ref.id)return open(ref.uid);
        renderStatus('该个体状态已变化，请从下方同形态名单重新选择。');
      }
      return true;
    }
    return {pulse,tick,status:renderStatus,canOpen:()=>!busy(),openTarget,openSpecies:ref=>openTarget({scope:ref?.scope,id:ref?.id}),focusMon:openTarget,taskSummary(id){const s=session.state();return s.cfg?.scope===id?{scope:id,phase:s.phase,blocked:s.blocked}:null;}};
  }
  function mount($,options={}){
    const nav=root.PCG_NATIVE_NAVIGATION,storage=root.chrome?.storage?.local,scopeRead=()=>nav?.liveScope?.()||'';
    let ui;const session=root.PCG_NATURE_SESSION.create({planner:root.PCG_NATURE_PLANNER,storage,coordinate:root.PCG_OPERATION_CLIENT?.create(undefined,{module:'nature'})||{alive:()=>false,run:async()=>({acquired:false,reason:'后台性格操作协调暂不可用'})},guard:options.guard,lock:options.lock,unlock:options.unlock,waitReason:options.waitReason,
      read:(uid,horizon)=>nav?.natureStatus({uid,scope:scopeRead(),horizon}),
      arm:cfg=>nav?.natureArm(cfg),act:(intent,grant)=>nav?.natureAct(intent,grant),disarm:grant=>nav?.natureDisarm(grant),
      status:s=>ui?.status(s.text)});
    ui=bind($,{session,scopeRead,visible:options.visible,inventoryRead:input=>nav?.natureInventory(input),statusRead:input=>nav?.natureStatus(input),previewRead:input=>nav?.natureForecast(input)});
    return ui;
  }
  root.PCG_NATURE_UI={markup,bind,mount,label,stats,colors,recommendationMarkup};if(typeof module==='object'&&module.exports)module.exports=root.PCG_NATURE_UI;
})(typeof window==='undefined'?globalThis:window);
