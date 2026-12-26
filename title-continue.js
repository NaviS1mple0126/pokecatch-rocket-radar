// 同一存档的标题页自动继续：只点击游戏原生入口，不登录、不选档。
(function (root) {
  'use strict';
  const PREF = 'pcg.titleContinue.v1.', JOB = 'pcg.offlineAutoJob.v2', QUEUE = 'pcg.legendSweepQueue.v1', CFG = 'pcg.offlineAutoCfg.v1';
  const selector = '.title-fx .ti-go';
  const labels = /^(?:继续(?:游戏)?|繼續(?:遊戲)?|continue|continuer|continuar|fortsetzen|weiter|계속(?:하기)?|つづきから|続きから|つづける|続ける|続き)$/iu;
  const visible = node => {
    if (!node?.getClientRects?.().length || node.closest?.('[hidden],[inert]')) return false;
    const style=root.getComputedStyle?.(node);
    return !style || style.visibility!=='hidden'&&style.visibility!=='collapse'&&style.display!=='none'&&style.opacity!=='0';
  };
  function bind($, offlineHeld) {
    const box = $('pc-title-continue'), note = $('pc-title-continue-note'), doc = root.document;
    const panel = $('pc-general-settings'), open = $('pc-general-open'), close = $('pc-general-close');
    const storage = root.chrome?.storage?.local, rt = root.chrome?.runtime;
    if (!box || !panel || !storage?.get || !rt?.sendMessage || !doc.querySelectorAll || root.top !== root || root.name?.startsWith('pcg_offline_rocket_')) return;
    const status = msg => { if(note.textContent!==msg)note.textContent=msg; };
    const read = () => root.PCG_SAVE.read(true);
    function account(s=read()) {
      const t=s?.trainer;
      return !t?.id || !t.since ? '' : PREF+JSON.stringify([root.location.origin,t.id,t.since,s.link?.from??null,s.link?.to??null,s.link?.side??null]);
    }
    let key='', writes=false, renderId=0, lastButton=null, issued=false, cancelled=false, pending=false, left=false, enabled=false;
    async function refresh() {
      if (writes) return;
      const id=++renderId,k=account();
      if(k!==key){key='';box.checked=false;box.disabled=true;}
      try {
        if(k) {
          const prefs=await storage.get(k);
          if(id!==renderId||k!==account())return;
          key=k;enabled=prefs[k]===true;box.checked=enabled;box.disabled=false;
        } else { enabled=false;status('等待读取当前存档'); }
      } catch { status('读取设置失败，稍后重试'); }
    }
    function show(value) {
      panel.hidden=!value;open.setAttribute('aria-expanded',String(value));
      if(value)refresh();
    }
    open.onclick=()=>show(panel.hidden);close.onclick=()=>show(false);
    box.onchange=async()=>{
      const k=key,on=box.checked===true;
      if(!k||k!==account()||writes){await refresh();return;}
      writes=true;box.disabled=true;
      let failed=false;
      try{await storage.set({[k]:on});enabled=on;cancelled=false;lastButton=null;}catch{failed=true;}
      writes=false;await refresh();if(failed)status('保存失败，请重试');else if(on)tick();else status('已关闭');
    };
    root.addEventListener('pagehide',()=>{left=true;},{once:true});
    root.addEventListener('pageshow',()=>{left=false;});
    function button(report=false) {
      const no = message => { if(report)status(message); return null; };
      const buttons=[...doc.querySelectorAll(selector)];
      if(!buttons.length)return no('未找到标题页继续按钮');
      const shown=buttons.filter(visible);
      if(!shown.length)return no('继续按钮尚未显示');
      if(shown.length!==1)return no('标题页有多个按钮，请手动继续');
      const b=shown[0];
      if(b.tagName&&b.tagName!=='BUTTON')return no('不是原生继续按钮');
      const label=(b.textContent||'').normalize('NFKC').replace(/[\s\u200b\u200c\u200d\ufeff]/gu,'');
      if(!labels.test(label))return no('不是继续按钮，请手动操作');
      if(b.disabled||b.getAttribute?.('aria-disabled')==='true')return no('继续按钮暂不可用');
      // 只让位给游戏真实阻塞层，不能被留在标题后面的普通角色对话框误拦。
      // 云存档冲突的 .cl-modal 属于明确需要玩家选择的原生页面，始终不触碰。
      // 游戏启动时先挂 cu-launch(z=940)，再显示标题页(z=950)，直到继续后才移除。
      // 它和标题下面的非模态详情都不是阻塞；普通 cu-veil 则仍按实际前台遮挡检查。
      const overlays=[...doc.querySelectorAll('.cl-modal,.cu-veil:not(.cu-launch),.sleep-fx,#modal-root.open')].filter(visible);
      if(overlays.some(n=>n.matches?.('.cl-modal')))
        return no('游戏正在选档或加载，请手动核对');
      const rect=b.getBoundingClientRect?.();
      const stack=rect&&doc.elementsFromPoint?.(rect.left+rect.width/2,rect.top+rect.height/2);
      if(stack){
        for(const node of stack){
          if(node===b||b.contains(node))break;
          if(node.closest?.('#pc-hud'))continue;
          if(overlays.some(n=>n===node||n.contains?.(node))||node.closest?.('[aria-modal="true"]'))
            return no('游戏弹窗未关闭，请先处理');
        }
      }else if(overlays.length)return no('游戏弹窗未关闭，请先处理');
      return b;
    }
    const ownJob=(j,s)=>!j?.owner||j.owner===JSON.stringify([s?.trainer?.id,s?.trainer?.since]);
    const ownQueue=(q,s)=>!q?.owner||q.owner===root.PCG_BERRIES?.scope(s);
    function blocked(v,s){
      const j=v[JOB],q=v[QUEUE],cfg=v[CFG];
      // 已停止/失败的旧任务不再拥有标题；仍在执行或待确认的离线任务必须让位。
      return (j&&ownJob(j,s)&&j.phase!=='failed'&&cfg?.on!==false) ||
        (q&&ownQueue(q,s)&&((!['completed','stopped'].includes(q.phase)&&cfg?.on!==false)||q.bans?.length));
    }
    async function tick(){
      if(left||writes||pending)return;
      pending=true;
      try {
        if(!doc.querySelectorAll('.title-fx').length){
          lastButton=null;issued=false;cancelled=false;
          if(panel.hidden)return;
        }
        const s=read(),k=account(s);
        if(k!==key||!panel.hidden)await refresh();
        if(!k){status('等待读取当前存档');return;}
        const v=await storage.get([k,JOB,QUEUE,CFG]);
        enabled=v[k]===true;
        if(!enabled){status('已关闭');return;}
        if(!doc.querySelectorAll('.title-fx').length){status('已开启，标题页自动继续');return;}
        if(issued){status('已点击继续');return;}
        if(cancelled){status('已交给手动操作');return;}
        if(root.PCG_UPDATE_UI?.riskAccepted?.()!==true){status('请先确认版本风险提示');return;}
        if(blocked(v,s)||offlineHeld()||root.PCG_OFFLINE_AUTO_V2_API?.busy||root.PCG_LEGEND_SWEEP_API?.sweeping){status('离线神兽操作中，暂停');return;}
        const b=button(true);
        if(!b){lastButton=null;return;}
        if(lastButton!==b){lastButton=b;status('正在准备继续');return;}
        if(await rt.sendMessage({type:'pcg-title-continue-idle'})!==true){status('等待离线预测结束');return;}
        // Web Locks 是辅助核验；旧浏览器没有此 API 时原有任务记录和后台互斥仍生效。
        const locks=await root.navigator?.locks?.query?.();
        if(locks&&[...locks.held,...locks.pending].some(l=>['pcg.offline.catch','pcg.legend.sweep'].includes(l.name))){status('等待离线神兽操作结束');return;}
        const latest=await storage.get([k,JOB,QUEUE,CFG]);
        if(latest[k]!==true||blocked(latest,s)||left||cancelled||writes||account()!==k||button()!==b||offlineHeld()||
          root.PCG_OFFLINE_AUTO_V2_API?.busy||root.PCG_LEGEND_SWEEP_API?.sweeping||root.PCG_UPDATE_UI?.riskAccepted?.()!==true)return;
        issued=true;status('已点击继续');b.click();
      }catch{status('暂未确认可继续，稍后重试');}
      finally{pending=false;}
    }
    // 不依据 navigation.type，也不在超时后永久失效。标题页出现/用户刚开启均可接续。
    const userAction=e=>{if(e.isTrusted&&e.target?.closest?.('.title-fx button,.title-fx a,.title-fx input,.title-fx select'))cancelled=true;};
    doc.addEventListener('pointerdown',userAction,true);doc.addEventListener('keydown',userAction,true);
    root.setInterval(tick,1500);
  }
  root.PCG_TITLE_CONTINUE={bind};
})(typeof window!=='undefined'?window:globalThis);
