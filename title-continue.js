// 同一存档的标题页自动继续：只点击游戏原生入口，不登录、不选档。
(function (root) {
  'use strict';
  const PREF = 'pcg.titleContinue.v1.', JOB = 'pcg.offlineAutoJob.v2', UNCERTAIN = 'pcg.offlineAutoUncertain.v1';
  // 退役任务只保留历史已提交/结果未知的回执边界，不恢复排队、离线或继续旧任务。
  const pendingRetiredJob=j=>!!j&&j.terminalMiss!==true&&(j.stoppedPending===true||j.continueIssued===true||j.phase==='return'||j.phase==='confirmed'||(['settle','recheck'].includes(j.phase)||j.conflict===true)&&j.continueIssued!==false);
  const selector = '.title-fx .ti-go';
  const validRecord=(r,s)=>r?.v===1&&r.scope===s&&Number.isFinite(r.tick)&&r.tick>0&&Number.isSafeInteger(r.at)&&r.at>0;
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
    const coordinate=root.PCG_OPERATION_CLIENT?.create(undefined,{module:'title'});
    const coordRequired=!!root.PCG_OPERATION_CLIENT||!!rt?.connect;
    const nativeScope=s=>{const t=s?.trainer,l=s?.link;return t?.id!=null&&t?.since!=null?t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all'):null;};
    const status = msg => { if(note.textContent!==msg)note.textContent=msg; };
    const read = () => root.PCG_SAVE.read(true);
    function account(s=read()) {
      const t=s?.trainer;
      return !t?.id || !t.since ? '' : PREF+JSON.stringify([root.location.origin,t.id,t.since,s.link?.from??null,s.link?.to??null,s.link?.side??null]);
    }
    let key='', writes=false, renderId=0, issued=false, cancelled=false, pending=false, left=false, enabled=false, scheduled=null, watchedTitle=null, fastUntil=0;
    let titleObserver=null, bodyObserver=null;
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
    let returnFocus=null;
    function show(value) {
      panel.hidden=!value;open.setAttribute('aria-expanded',String(value));
      if(value){returnFocus=doc.activeElement;refresh();close.focus?.({preventScroll:true});}
      else{const target=returnFocus?.isConnected&&!returnFocus.closest?.('[hidden]')?returnFocus:open;returnFocus=null;target.focus?.({preventScroll:true});}
    }
    open.onclick=()=>show(panel.hidden);close.onclick=()=>show(false);
    panel.addEventListener?.('keydown',e=>{if(e.key==='Escape'){e.preventDefault?.();e.stopPropagation?.();show(false);}});
    box.onchange=async()=>{
      const k=key,on=box.checked===true;
      if(!k||k!==account()||writes){await refresh();return;}
      writes=true;box.disabled=true;
      let failed=false;
      try{await storage.set({[k]:on});enabled=on;cancelled=false;}catch{failed=true;}
      writes=false;await refresh();if(failed)status('保存失败，请重试');else if(on){fastUntil=Date.now()+2000;tick();}else status('已关闭');
    };
    root.addEventListener('pagehide',()=>{left=true;if(scheduled!=null){root.clearTimeout?.(scheduled);scheduled=null;}});
    root.addEventListener('pageshow',()=>{left=false;schedule();});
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
    const ownJob=(j,s)=>{
      const l=s?.link,side=l?JSON.stringify([l.from??null,l.to??null,l.side??null]):null;
      return (!j?.owner||j.owner===JSON.stringify([s?.trainer?.id,s?.trainer?.since]))&&
        (Object.hasOwn(j,'side')?j.side===side:side===null);
    };
    const blocked=(v,s)=>(nativeScope(s)&&v[UNCERTAIN]?.scope===nativeScope(s))||
      pendingRetiredJob(v[JOB])&&ownJob(v[JOB],s)&&!root.PCG_OFFLINE_PREFS?.captureProof?.(v[JOB],s,ownJob);
    // 首帧可用即检查，在游戏正文不做快速轮询。DOM 变化只监听 body
    // 的直接子节点/标题标记以及当前标题自身，不扫描战斗区的动画子树。
    function schedule(delay=0){
      if(left||scheduled!=null)return;
      scheduled=root.setTimeout(function wakeTitle(){scheduled=null;void tick();},delay);
    }
    function syncTitle(){
      const next=doc.querySelectorAll('.title-fx')[0]||null;
      if(next!==watchedTitle){
        titleObserver?.disconnect();watchedTitle=next;fastUntil=next?Date.now()+2000:0;
        if(next)titleObserver?.observe(next,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['class','hidden','disabled','aria-disabled','inert']});
      }
      return !!next;
    }
    async function tick(){
      if(left||writes||pending)return;
      pending=true;let retrySoon=false;
      try {
        const title=syncTitle();
        if(!title){
          issued=false;cancelled=false;
          if(panel.hidden)return;
        }else if(issued&&panel.hidden){status('已点击继续');return;}
        const s=read(),k=account(s);
        if(!k){key='';enabled=false;box.checked=false;box.disabled=true;status('等待读取当前存档');retrySoon=title;return;}
        // One account/preference/job read instead of a separate settings refresh.
        const v=await storage.get([k,JOB,UNCERTAIN]);
        if(left||writes||account()!==k){retrySoon=title;return;}
        key=k;enabled=v[k]===true;box.checked=enabled;box.disabled=false;
        if(!enabled){status('已关闭');return;}
        if(!syncTitle()){status('已开启，标题页自动继续');return;}
        if(issued){status('已点击继续');return;}
        if(cancelled){status('已交给手动操作');return;}
        if(root.PCG_UPDATE_UI?.riskAccepted?.()!==true){status('请先确认版本风险提示');retrySoon=true;return;}
        if(blocked(v,s)){status('历史离线结果待核实，请手动继续');return;}
        if(offlineHeld()){status('垫刀操作中，暂停');return;}
        const b=button(true);
        if(!b){
          const options=[...doc.querySelectorAll(selector)];
          retrySoon=options.length===0||options.length===1&&(!visible(options[0])||options[0].disabled||options[0].getAttribute?.('aria-disabled')==='true');
          return;
        }
        // 和伊布一样首次发现可用按钮就准备继续；不再额外等 1.5 秒。
        // 后台预测窗口检查后，再核对当前 Web Locks，保持原先的互斥顺序。
        if(await rt.sendMessage({type:'pcg-title-continue-idle'})!==true){status('等待后台就绪');return;}
        const locks=await root.navigator?.locks?.query?.();
        if(locks&&locks.held.some(l=>['pcg.offline.catch','pcg.legend.sweep'].includes(l.name))){status('等待离线神兽操作结束');return;}
        const stillValid=latest=>latest[k]===true&&!blocked(latest,s)&&!left&&!cancelled&&!writes&&account()===k&&button()===b&&!offlineHeld()&&root.PCG_UPDATE_UI?.riskAccepted?.()===true;
        if(!coordRequired){const latest=await storage.get([k,JOB,UNCERTAIN]);if(stillValid(latest)){issued=true;status('已点击继续');b.click();}return;}
        const scope=nativeScope(s),stamp=s?.lastTick;
        if(!scope||!Number.isFinite(stamp)||stamp<=0||!coordinate){status('存档时间或后台继续凭证未核实，请手动继续');return;}
        const result=await coordinate.run(scope,async()=>{
          const previous=await coordinate.load(scope);
          if(previous!==null&&(!validRecord(previous,scope)||previous.tick>=stamp)){issued=true;status('本次标题已发出继续或待核实，请手动继续');return;}
          const latest=await storage.get([k,JOB,UNCERTAIN]);
          if(!stillValid(latest)||read()?.lastTick!==stamp)return;
          // 同一账号同一次落盘只允许一份自动继续，跨刷新/镜像/标签也不重发。
          await coordinate.save(scope,{v:1,scope,tick:stamp,at:Date.now()});
          const after=await storage.get([k,JOB,UNCERTAIN]),idleNow=await rt.sendMessage({type:'pcg-title-continue-idle'});
          if(!coordinate.alive(scope))return;
          if(!stillValid(after)||idleNow!==true||read()?.lastTick!==stamp){await coordinate.save(scope,previous);return;}
          issued=true;status('已点击继续');b.click();
        });
        if(!result.acquired)status(result.reason||'等待后台继续协调');
      }catch{status('暂未确认可继续，稍后重试');}
      finally{pending=false;if(retrySoon&&!issued&&!cancelled&&syncTitle()&&Date.now()<fastUntil)schedule(150);}
    }
    // 不依据 navigation.type，也不在超时后永久失效。标题页出现/用户刚开启均可接续。
    const userAction=e=>{if(e.isTrusted&&e.target?.closest?.('.title-fx button,.title-fx a,.title-fx input,.title-fx select'))cancelled=true;};
    doc.addEventListener('pointerdown',userAction,true);doc.addEventListener('keydown',userAction,true);
    if(typeof root.MutationObserver==='function'&&doc.body){
      titleObserver=new root.MutationObserver(function titleChanged(){if(!issued&&!cancelled){fastUntil=Date.now()+2000;schedule();}});
      bodyObserver=new root.MutationObserver(function bodyChanged(){const had=!!watchedTitle,has=syncTitle();if(had!==has||has&&!issued&&!cancelled)schedule();});
      bodyObserver.observe(doc.body,{childList:true,attributes:true,attributeFilter:['class']});
    }
    root.chrome?.storage?.onChanged?.addListener?.((changes,area)=>{
      if(area==='local'&&syncTitle()&&(Object.hasOwn(changes,key)||[JOB,UNCERTAIN].some(k=>Object.hasOwn(changes,k))||Object.keys(changes).some(k=>k.startsWith('pcg.risk.accepted.')))){fastUntil=Date.now()+2000;schedule();}
    });
    root.setInterval(tick,1500);schedule();
  }
  root.PCG_TITLE_CONTINUE={bind,validRecord,pendingRetiredJob};
  if(typeof module==='object'&&module.exports)module.exports=root.PCG_TITLE_CONTINUE;
})(typeof window!=='undefined'?window:globalThis);
