// One selected exact individual, always-visible bill, explicit one-shot consent.
(function(root){
  'use strict';
  const P=root.PCG_CANDY_PLANNER,labels={'exp-candy-s':'经验糖 S','exp-candy-m':'经验糖 M','exp-candy-xl':'经验糖 XL','exp-candy-big':'特大经验糖','rare-candy':'神奇糖果'},keys=[...P.EXP].reverse().concat(P.RARE);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=id=>root.PCG_MON_VISUALS?.name?.(id)||root.PC_DATA?.[id]?.n||'#'+id,thumb=m=>root.PCG_MON_VISUALS?.thumb?.(m.id,m.shiny,true)||'';
  const gemLabel=k=>{const [type,level]=String(k).split(':');return ({normal:'一般',fire:'火',water:'水',electric:'电',grass:'草',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'}[type]||type)+'·'+(['常见','少见','稀有','传说','至尊'][Number(level)]||'未知')+'宝石';};
  const fmt=n=>Number.isSafeInteger(n)?n.toLocaleString('zh-CN'):'—';
  function markup(){
    return '<section class="pc-candy" aria-label="糖果培养"><div class="pc-candy-top"><b>糖果库存</b><button type="button" id="pc-candy-refresh">↻ 刷新</button></div>'+
      '<div id="pc-candy-stock" class="pc-candy-stock"></div><div id="pc-candy-recovery" hidden><p>上次操作结果待核实，请先在游戏中检查该精灵与库存。</p><label><input id="pc-candy-ack" type="checkbox"> 已核对</label><button id="pc-candy-clear" type="button">解除保护（保持暂停）</button></div>'+
      '<div id="pc-candy-picker"><div class="pc-candy-picker-tools"><input type="search" id="pc-candy-search" placeholder="名称 / 编号" aria-label="搜索宝可梦"><div class="pc-candy-filters"><label><input id="pc-candy-ranked" type="checkbox" checked> 已升阶</label><label><input id="pc-candy-shiny" type="checkbox" checked> 异色</label><label><input id="pc-candy-legend" type="checkbox"> 仅传说</label></div></div><div class="pc-candy-page"><span id="pc-candy-page" role="status"></span><div class="pc-candy-pagination"><button type="button" id="pc-candy-prev" aria-label="上一页">‹</button><button type="button" id="pc-candy-next" aria-label="下一页">›</button></div></div><div id="pc-candy-list"></div></div>'+
      '<div id="pc-candy-detail" hidden><button type="button" id="pc-candy-back">‹ 名单</button><div id="pc-candy-member" class="pc-candy-member"></div><div class="pc-candy-fields"><label>目标等级 <input id="pc-candy-target" type="number" min="2" max="100" step="1"></label><button type="button" id="pc-candy-max">当前上限</button></div>'+
      '<div class="pc-candy-fields"><label>用糖策略 <select id="pc-candy-policy"><option value="saveRare">节省神奇糖果</option><option value="expOnly">仅经验糖果</option><option value="balanced">智能均衡</option><option value="saveExp">节省经验糖果</option></select></label></div>'+
      '<details id="pc-candy-reserve"><summary>糖果保留及均衡估值</summary>'+keys.map(k=>'<label>'+labels[k]+' 保留 <input type="number" min="0" step="1" max="999999999" value="0" id="pc-candy-reserve-'+k+'" aria-label="'+labels[k]+'保留"></label>').join('')+'<label>神奇糖果估值（XP）<input type="number" min="1" step="1" value="4000000" id="pc-candy-value"></label></details>'+
      '<div id="pc-candy-budget"></div><p id="pc-candy-availability" class="pc-candy-hint" role="status"></p><div id="pc-candy-rank" class="pc-candy-hint"></div><p class="pc-candy-hint">只喂所选精灵，不自动买糖、升阶或进化；实际进度或库存变化后需重新确认。</p><div class="pc-candy-actions"><button type="button" id="pc-candy-start" disabled>确认培养</button><button type="button" id="pc-candy-stop" hidden>暂停</button></div></div><p id="pc-candy-status" role="status"></p><p id="pc-candy-receipt" hidden></p></section>';
  }
  function mount($,{visible=()=>true,guard=()=>false,waitReason=()=>'',lock=()=>false,unlock=()=>{}}={}){
    const get=k=>$('pc-candy-'+k),native=root.PCG_NATIVE_NAVIGATION;
    if(!get('list'))return {pulse(){},tick(){},canOpen:()=>false};
    let scope='',rows=[],offset=0,total=null,complete=false,selected=null,snapshot=null,bill=null,bag=null,page=0,lastScan=0,lastRead=0,lastScopeCheck=0,reviewing=false,lastList='',requested=false,lastStock='',reviewScope='',offerKey=null,pressedKey=null,scanId=null,checked=0,unreadable=0,failures=0,scanError='',planKey=null;
    const PAGE=30,session=root.PCG_CANDY_SESSION.create({read:r=>native.candyStatus(r),arm:c=>native.candyArm(c),act:(i,g)=>native.candyAct(i,g),disarm:g=>native.candyDisarm(g),storage:root.chrome?.storage?.local,guard,waitReason,lock,unlock,status:s=>{if(s.text)get('status').textContent=s.text;requested=true;}});
    const busy=()=>{const s=session.state();return s.working||['running','waiting'].includes(s.phase);};
    const syncScope=next=>{
      if(scope===next)return;if(scope&&busy())session.stop();scope=next;get('status').textContent='';reviewScope='';selected=snapshot=bill=null;planKey=offerKey=null;resetList();bag=null;layout();stock();list();actionState();
      if(next&&!busy())reviewAccount();
    };
    function reviewAccount(){const owner=scope;if(!owner||reviewing||busy())return;reviewing=true;void session.review(owner).finally(()=>{reviewing=false;if(owner===scope)reviewScope=owner;requested=true;});}
    const num=k=>String(get(k).value??'').trim()===''?NaN:Number(get(k).value);
    const options=()=>({target:num('target'),policy:get('policy').value,rareValue:num('value'),reserve:Object.fromEntries(keys.map(k=>[k,num('reserve-'+k)]))});
    function layout(){get('picker').hidden=!!selected;get('detail').hidden=!selected;}
    function resetList(){rows=[];offset=0;total=null;scanId=null;checked=unreadable=failures=0;scanError='';complete=false;lastList='';page=0;lastScan=0;}
    function stock(){const v=snapshot?.stock??bag?.stock,values=snapshot?.values??bag?.values;const html=keys.map(k=>'<div class="pc-candy-stock-item" title="'+esc(labels[k])+'">'+(root.PCG_MON_VISUALS?.gameIcon?.(k,'','pc-candy-icon')||'')+'<span>'+esc(labels[k])+'</span><b>'+fmt(v?.[k])+'</b>'+(k===P.RARE?'<small>+1 级</small>':'<small>+'+fmt(values?.[k])+' XP</small>')+'</div>').join('');if(html!==lastStock){lastStock=html;get('stock').innerHTML=html;}}
    function list(){
      const query=String(get('search').value??'').trim().toLowerCase(),filtered=rows.filter(m=>(!get('ranked').checked||m.rank>0)&&(!get('shiny').checked||m.shiny)&&(!get('legend').checked||m.legendary)&&(!query||name(m.id).toLowerCase().includes(query)||String(m.id).includes(query))).sort((a,b)=>b.rank-a.rank||b.level-a.level||a.id-b.id||a.uid.localeCompare(b.uid));
      const pages=Math.max(1,Math.ceil(filtered.length/PAGE));page=Math.max(0,Math.min(page,pages-1));const html=filtered.slice(page*PAGE,(page+1)*PAGE).map(m=>'<button type="button" class="pc-candy-row" data-uid="'+esc(m.uid)+'">'+thumb(m)+'<span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>'+m.rank+'阶 · Lv.'+m.level+' / '+m.cap+' · '+(m.location==='team'?'队伍':'电脑')+'</small></span>›</button>').join('')||'<p>'+(scanError?esc(scanError):!complete?'正在读取培养名单…':'无符合当前筛选的可培养宝可梦')+'</p>';
      if(html!==lastList){lastList=html;get('list').innerHTML=html;}
      get('page').textContent=(complete?filtered.length+' 只 · '+(page+1)+' / '+pages:scanError?'名单待核实':filtered.length?filtered.length+' 只已加载 · '+(page+1)+' / '+pages:'读取名单…')+
        (!complete&&total!==null?' · '+rows.length+'/'+total:'')+(complete&&unreadable?' · '+unreadable+' 只状态待核实':'');get('prev').disabled=page===0;get('next').disabled=page>=pages-1;
    }
    function actionState(){
      const state=session.state(),run=busy(),spent=state.scope===scope?keys.filter(k=>state.spent?.[k]>0):[];get('receipt').hidden=!spent.length;get('receipt').textContent=spent.length?'已核实消耗：'+spent.map(k=>labels[k]+' ×'+fmt(state.spent[k])).join(' · '):'';get('recovery').hidden=state.blocked?.scope!==scope;get('clear').disabled=run||!get('ack').checked;
      get('start').disabled=run||reviewing||state.blocked?.scope===scope||(!snapshot?.safe&&!snapshot?.waitable)||!bill||!Object.values(bill.use).some(n=>n>0);get('stop').hidden=!run;get('stop').textContent=state.phase==='waiting'?'取消等待':'暂停';
      for(const k of ['back','refresh','target','max','policy','value',...keys.map(k=>'reserve-'+k)])get(k).disabled=run;
    }
    function availabilityView(){
      const text=!snapshot||snapshot.safe?'':snapshot.waitable?'可先确认消耗，等待安全战斗间隙（最多45秒）；不会停止战斗或超过确认用量。':'当前只读：'+(snapshot.reason||'等待原生条件核实');
      if(get('availability').textContent!==text)get('availability').textContent=text;
      const start=snapshot?.waitable?'确认并等待战斗间隙':bill?(bill.gap?'确认培养至 Lv.'+bill.end:'确认培养至 Lv.'+bill.requested):'确认培养';
      if(get('start').textContent!==start)get('start').textContent=start;actionState();
    }
    function replan(){
      if(!selected||!snapshot){planKey=offerKey=bill=null;get('budget').textContent='该成员暂不可核实为可培养个体（可能已达标、外出或游戏未同步），请刷新或返回名单';availabilityView();return;}
      const m=snapshot.mon,o=options(),key=JSON.stringify([P.proof(snapshot),o]);
      if(planKey===key){availabilityView();return;}planKey=key;offerKey=null;
      get('member').innerHTML=thumb(m)+'<span><b>'+esc(name(m.id))+(m.shiny?' ✦':'')+'</b><small>'+m.rank+'阶 · Lv.'+m.level+' · 上限 '+m.cap+' · 当前 XP '+fmt(m.xp)+'</small></span>';
      const budget=snapshot.rankBudget;get('rank').textContent=budget?'下一阶：需 '+budget.need+' 颗属性宝石，现有 '+budget.have+'（'+budget.kinds.map(k=>gemLabel(k.key)+' ×'+k.have).join(' / ')+'）；升阶后 Lv.5（仅预览）':'';
      bill=P.plan(snapshot,o);
      if(!bill){get('budget').textContent=m.level===m.cap?'已达到当前等级上限':'目标或保留数量无效，请调整';availabilityView();return;}
      get('budget').innerHTML='<b>'+esc(name(m.id))+' · Lv.'+m.level+' → Lv.'+bill.end+'</b><small>'+(bill.gap?'距离目标尚差 '+bill.gap+' 级（约需 '+fmt(bill.gapXp)+' XP 或 '+bill.gap+' 颗神奇糖果）':'当前方案可达到目标')+(!bill.exact?' · 有界组合估算':'')+'</small>'+
        '<div class="pc-candy-table"><span>糖果</span><span>库存</span><span>消耗</span><span>剩余</span>'+keys.map(k=>'<span>'+esc(labels[k])+'</span><span>'+fmt(snapshot.stock[k])+'</span><b>'+fmt(bill.use[k])+'</b><span>'+fmt(bill.remaining[k])+'</span>').join('')+'</div>'+
        '<small>经验糖 '+fmt(bill.amount)+' XP · 不保留的溢出 '+fmt(bill.waste)+' XP</small>';
      offerKey=JSON.stringify([P.proof(snapshot),o,bill.use]);
      availabilityView();
    }
    function readSelected(reset=false){
      if(!selected||busy())return;const live=native.candyStatus({scope,uid:selected});
      if(!P.valid(live)||live.scope!==scope){snapshot=null;replan();return;}
      if(reset||!snapshot){get('target').value=String(live.mon.cap);}
      get('target').min=String(Math.min(live.mon.cap,live.mon.level+1));get('target').max=String(live.mon.cap);
      const changed=!snapshot||!P.same(snapshot,live)||snapshot.safe!==live.safe||snapshot.waitable!==live.waitable||snapshot.reason!==live.reason;snapshot=live;
      if(reset||changed){stock();replan();}
      else actionState();
    }
    function pick(id){if(busy()||!rows.some(m=>m.uid===id))return;selected=id;snapshot=null;bill=null;planKey=offerKey=null;layout();readSelected(true);}
    get('list').onclick=e=>{const uid=e.target?.closest?.('[data-uid]')?.dataset.uid||e.target?.dataset?.uid;if(uid)pick(uid);};
    for(const k of ['search','ranked','shiny','legend'])get(k)[k==='search'?'oninput':'onchange']=()=>{page=0;list();};
    get('prev').onclick=()=>{page--;list();get('list').scrollTop=0;};get('next').onclick=()=>{page++;list();get('list').scrollTop=0;};
    get('back').onclick=()=>{if(busy())return;selected=snapshot=bill=null;planKey=offerKey=null;resetList();layout();list();pulse();};
    get('refresh').onclick=()=>{if(busy())return;if(selected)readSelected();else{resetList();list();pulse();}};
    for(const k of ['target','value',...keys.map(k=>'reserve-'+k)])get(k).oninput=replan;
    get('policy').onchange=replan;get('max').onclick=()=>{if(snapshot){get('target').value=String(snapshot.mon.cap);replan();}};
    get('ack').onchange=actionState;get('clear').onclick=async e=>{if(e?.isTrusted===false||native.liveScope()!==scope)return;if(await session.clear(scope,get('ack').checked)){get('ack').checked=false;actionState();}};
    get('start').onpointerdown=e=>{if(e.button===0&&e.isTrusted!==false)pressedKey=offerKey??'';};
    get('start').onpointercancel=()=>{pressedKey=null;};
    get('start').onkeydown=e=>{if(['Enter',' '].includes(e.key)&&!e.repeat&&e.isTrusted!==false)pressedKey=offerKey??'';};
    get('start').onclick=async e=>{
      const pressed=pressedKey;pressedKey=null;
      if(e?.isTrusted===false||native.liveScope()!==scope||busy()||get('start').disabled||!snapshot||!bill||!offerKey)return;
      const seen=offerKey;if(pressed!==null&&pressed!==seen){get('status').textContent='方案已变化，请核对新消耗后再确认';return;}
      readSelected();replan();if(seen!==offerKey||(!snapshot?.safe&&!snapshot?.waitable)){get('status').textContent='方案已变化，请核对新消耗后再确认';return;}
      const s=snapshot,o=options(),use={...bill.use};get('start').disabled=true;await session.start(s,o,use);actionState();
    };
    get('stop').onclick=()=>session.stop();
    function pulse(){
      if(!visible()){if(busy())session.stop();return;}
      const now=Date.now();if(now-lastScopeCheck>=500){lastScopeCheck=now;const current=native.liveScope();if(current!==scope)syncScope(current||'');}
      if(busy()){const s=session.state();if(s.before&&P.valid(s.before)&&(!snapshot||!P.same(snapshot,s.before))){snapshot=s.before;stock();replan();}actionState();return;}
      if(scope&&reviewScope!==scope)reviewAccount();if(requested){requested=false;if(selected){readSelected();replan();}else actionState();}
      if(selected){if(now-lastRead>=700){lastRead=now;readSelected();}return;}
      if(!scope||complete||failures>=3||now-lastScan<400)return;lastScan=now;
      const r=native.candyInventory({scope,offset,limit:100,scanId});
      const validReply=r?.complete&&r.scope===scope&&r.offset===offset&&P.nat(r.scanId)&&Array.isArray(r.rows)&&r.rows.length<=100&&P.nat(r.total)&&r.total<=20000&&
        P.nat(r.checked)&&P.nat(r.unreadable)&&(!offset||r.scanId===scanId&&r.total===total)&&r.rows.every(m=>typeof m?.uid==='string'&&P.nat(m.id)&&P.nat(m.level)&&P.nat(m.rank));
      // Same-account stock is independently useful even when an ownership record
      // prevents proving the list. Never present an incomplete scan as zero matches.
      if(r?.scope===scope&&r.stock&&r.values)bag=r;
      const seen=new Set(rows.map(m=>m.uid)),duplicates=validReply&&(new Set(r.rows.map(m=>m.uid)).size!==r.rows.length||r.rows.some(m=>seen.has(m.uid)));
      if(!validReply||duplicates||r.nextOffset!==null&&(r.nextOffset!==offset+r.rows.length||r.nextOffset>=r.total)||r.nextOffset===null&&offset+r.rows.length!==r.total){
        rows=[];offset=0;total=null;scanId=null;complete=false;failures++;lastScan=now+1500;
        scanError=(r?.reason||'培养名单暂不可核实')+(failures>=3?'，请点击刷新':'，正在重新读取');
        get('status').textContent=scanError;stock();list();actionState();return;
      }
      if(scanError)get('status').textContent='';scanError='';total=r.total;scanId=r.scanId;checked=r.checked;unreadable=r.unreadable;
      rows.push(...r.rows);if(r.nextOffset===null){complete=true;failures=0;get('status').textContent='已核实 '+checked+' 只自有成员'+(unreadable?'；'+unreadable+' 只暂不可核实':'');}else offset=r.nextOffset;
      stock();list();actionState();
    }
    return {pulse,tick(){if(visible()&&busy()){void session.pulse();if(requested){requested=false;pulse();}}else if(busy())session.stop();else if(visible()&&(requested||!selected&&!complete&&offset>0&&failures<3&&Date.now()-lastScan>=400))pulse();},canOpen:()=>!busy()};
  }
  root.PCG_CANDY_UI={markup,mount};
})(typeof window==='undefined'?globalThis:window);
