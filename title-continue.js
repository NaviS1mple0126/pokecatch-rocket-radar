// 同一存档的标题页自动继续：只点击游戏原生入口，不登录、不选档。
(function (root) {
  'use strict';
  const PREF = 'pcg.titleContinue.v1.', JOB = 'pcg.offlineAutoJob.v2', QUEUE = 'pcg.legendSweepQueue.v1', CFG = 'pcg.offlineAutoCfg.v1';
  const selector = '.title-fx > .ti-main > .ti-menu > button.ti-go';
  const labels = new Set(['继续','繼續','继续游戏','繼續遊戲','Continuer','Continue','Continuar','Fortsetzen','계속하기','つづきから','続きから']);
  const visible = node => !!node?.getClientRects?.().length;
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
    function button() {
      if(!doc.body?.classList.contains('titled'))return null;
      const buttons=doc.querySelectorAll(selector),b=buttons[0];
      if(buttons.length!==1||!visible(b)||b.disabled||!labels.has(b.textContent.trim()))return null;
      if([...doc.querySelectorAll('#modal-root.open,.cl-modal,.cu-veil,.sleep-fx,[role="dialog"],[aria-modal="true"]')].some(n=>visible(n)&&!n.closest?.('#pc-hud')))return null;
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
        if(!doc.body?.classList.contains('titled')){
          lastButton=null;issued=false;cancelled=false;
          if(panel.hidden)return;
        }
        const s=read(),k=account(s);
        if(k!==key||!panel.hidden)await refresh();
        if(!k){status('等待读取当前存档');return;}
        const v=await storage.get([k,JOB,QUEUE,CFG]);
        enabled=v[k]===true;
        if(!enabled){status('已关闭');return;}
        if(!doc.body?.classList.contains('titled')){status('已开启，标题页自动继续');return;}
        if(issued){status('已点击继续');return;}
        if(cancelled){status('已交给手动操作');return;}
        if(root.PCG_UPDATE_UI?.riskAccepted?.()!==true){status('请先确认版本风险提示');return;}
        if(blocked(v,s)||offlineHeld()||root.PCG_OFFLINE_AUTO_V2_API?.busy||root.PCG_LEGEND_SWEEP_API?.sweeping){status('离线神兽操作中，暂停');return;}
        const b=button();
        if(!b){lastButton=null;status('等待标题页继续按钮');return;}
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
