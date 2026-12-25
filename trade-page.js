// 只对真实原生“我的挂单”追加独立提示，不替换/点击游戏元素、不推算未来随机结果。
(function(root){
  'use strict';
  const own='.pcg-trade-notice,.pcg-trade-history';
  const time=at=>Number.isFinite(at)&&at>0?new Date(at).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})+'（北京时间）':'待核对';
  const name=id=>id?root.PC_DATA?.[id]?.n||('#'+id):'任意闪光';
  function notice(row){
    if(row?.verdict==='sending')return {kind:'waiting',title:'火箭队：交换正在发布',detail:''};
    if(row?.verdict==='accepted'&&Number.isFinite(row.ready)&&row.ready>0)return {kind:'predicted',title:'火箭队：本次交换预计成功，待原生结算',detail:'原生匹配时间 '+time(row.ready)};
    if(row?.verdict==='returning')return {kind:'returning',title:'火箭队：本次交换预计到期退回',detail:'原生到期时间 '+time(row.expires)};
    return {kind:'waiting',title:'火箭队：本次交换结果待确认',detail:(row?.ready?'已记录匹配时间 '+time(row.ready)+' · ':'')+(row?.expires?'到期 '+time(row.expires):'')};
  }
  function outcomeNotice(row){
    if(row?.outcome==='success')return {kind:'success',title:'火箭队：本次交换成功',detail:name(row.give)+' → '+name(row.want)};
    if(row?.outcome==='restored')return {kind:'returning',title:'火箭队：精灵已退回或撤回',detail:name(row.give)+' 已回到背包'};
    return {kind:'waiting',title:'火箭队：交换结果待确认',detail:name(row?.give)+' → '+name(row?.want)+' · 请查看原生结算'};
  }
  function bindings(screen,rows,legacyId){
    const targets=new Map(),counts=new Map();
    if(!screen?.querySelectorAll)return [];
    for(const button of screen.querySelectorAll('.ot-link [data-wd], .ot-link #ot-withdraw')){
      const id=button.id==='ot-withdraw'?legacyId:button.dataset?.wd;
      const card=button.closest?.('.ot-link');
      if(typeof id!=='string'||!rows.has(id)||!card)continue;
      if(!targets.has(card))targets.set(card,new Set());
      targets.get(card).add(id);
    }
    for(const ids of targets.values())for(const id of ids)counts.set(id,(counts.get(id)||0)+1);
    // 不根据顺序猜报价；同一卡片或多个卡片身份冲突都判为不明确。
    return [...targets].flatMap(([card,ids])=>ids.size===1&&counts.get([...ids][0])===1?[[card,[...ids][0]]]:[]);
  }
  function create(){
    const doc=root.document;let screen=null,observer=null,scheduled=false,scope=null,rows=new Map(),legacyId=null,recent=[];
    const clear=(target=screen)=>{for(const node of target?.querySelectorAll?.(own)||[])node.remove();};
    function text(node,value){if(node.textContent!==value)node.textContent=value;}
    function fill(node,message){
      if(node.dataset.result!==message.kind)node.dataset.result=message.kind;
      if(!node.firstElementChild){node.append(doc.createElement('strong'),doc.createElement('span'));node.setAttribute('role','note');}
      text(node.firstElementChild,message.title);
      text(node.lastElementChild,message.detail||'');
      node.lastElementChild.hidden=!message.detail;
    }
    function schedule(){
      if(scheduled)return;scheduled=true;const run=()=>{scheduled=false;render();};
      if(root.requestAnimationFrame)root.requestAnimationFrame(run);else Promise.resolve().then(run);
    }
    function attach(){
      const next=doc?.getElementById?.('screen-trade');
      if(next===screen)return;
      observer?.disconnect();observer=null;clear();screen=next||null;
      if(screen&&root.MutationObserver){
        observer=new root.MutationObserver(records=>{
          if(records.some(record=>{
            if(record.target.closest?.(own))return false;
            if(record.type!=='childList')return true;
            return [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType!==1||!node.matches?.(own));
          }))schedule();
        });
        observer.observe(screen,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-wd','id']});
      }
    }
    function render(){
      attach();
      if(!screen?.querySelectorAll)return;
      if(!scope||!screen.classList?.contains('active')){clear();return;}
      const live=new Set();
      for(const [card,id] of bindings(screen,rows,legacyId)){
        let node=card.nextElementSibling;
        if(!node?.classList?.contains('pcg-trade-notice')||node.closest?.('.pcg-trade-history')){
          node=doc.createElement('div');node.className='pcg-trade-notice';card.after(node);
        }
        if(node.dataset.offer!==id)node.dataset.offer=id;
        fill(node,notice(rows.get(id)));live.add(node);
      }
      for(const node of screen.querySelectorAll('.pcg-trade-notice'))if(!live.has(node)&&!node.closest?.('.pcg-trade-history'))node.remove();
      const box=screen.querySelector('.ot-linkbox');let history=screen.querySelector('.pcg-trade-history');
      if(!box||!recent.length){history?.remove();return;}
      if(!history){history=doc.createElement('section');history.className='pcg-trade-history';history.setAttribute('aria-label','火箭队最近交换结果');box.after(history);}
      else if(box.nextElementSibling!==history)box.after(history);
      const kept=new Set();
      for(const [i,row] of [...recent].reverse().entries()){
        let node=[...history.children].find(child=>child.dataset.offer===row.id);
        if(!node){node=doc.createElement('div');node.className='pcg-trade-notice';node.dataset.offer=row.id;history.append(node);}
        fill(node,outcomeNotice(row));kept.add(node);
        if(history.children[i]!==node)history.insertBefore(node,history.children[i]||null);
      }
      for(const node of [...history.children])if(!kept.has(node))node.remove();
    }
    function update(snapshot){
      const valid=snapshot?.active===true&&typeof snapshot.scope==='string'&&snapshot.scope.length>0;
      const account=valid?snapshot.scope:null;
      if(account!==scope){clear();scope=account;}
      rows=new Map();legacyId=null;recent=[];
      if(valid&&Array.isArray(snapshot.offers)){
        const seen=new Set(),conflicts=new Set();
        for(const row of snapshot.offers){
          if(typeof row?.id!=='string')continue;
          if(seen.has(row.id))conflicts.add(row.id);seen.add(row.id);rows.set(row.id,row);
        }
        for(const id of conflicts)rows.delete(id);
        legacyId=rows.has(snapshot.legacyId)?snapshot.legacyId:null;
        if(Array.isArray(snapshot.recent))recent=snapshot.recent.filter(row=>typeof row?.id==='string'&&!rows.has(row.id)).slice(-3);
      }
      render();
    }
    return {update};
  }
  root.PCG_TRADE_PAGE={create,bindings,notice,outcomeNotice};
})(typeof window==='undefined'?globalThis:window);
