// 自动进图仅使用页面已有按钮，不读写游戏内部对象或存档。
(function (root) {
  'use strict';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  // DOM 借页与消费账本独立：只记录当前真实用户操作代次，不新增锁或接管权限。
  let pageGeneration=0,playerAt=-Infinity,settledSelect=null;
  const pressed=new Map();
  for(const kind of ['pointerdown','keydown','wheel','touchstart','input'])root.document?.addEventListener?.(kind,event=>{
    if(event.isTrusted){settledSelect=null;pageGeneration++;playerAt=Date.now();if(kind==='pointerdown'&&Number.isSafeInteger(event.pointerId))pressed.set(event.pointerId,event.pointerType);}
  },true);
  for(const kind of ['pointermove','pointerup','pointercancel','lostpointercapture'])root.document?.addEventListener?.(kind,event=>{
    if(event.isTrusted&&(kind!=='pointermove'||event.buttons===0&&['mouse','pen'].includes(event.pointerType)&&pressed.get(event.pointerId)===event.pointerType)&&pressed.delete(event.pointerId))playerAt=Date.now();
  },true);
  // 焦点可能因原生重绘自动移开，不将其当成玩家主动输入。
  root.document?.addEventListener?.('focusout',event=>{if(event.isTrusted&&event.target===settledSelect)settledSelect=null;},true);
  root.document?.addEventListener?.('change',event=>{if(event.isTrusted&&event.target?.tagName==='SELECT'&&event.target.closest?.('#pc-hud')){settledSelect=event.target;playerAt=Date.now();}},true);
  root.addEventListener?.('blur',()=>{pressed.clear();settledSelect=null;pageGeneration++;composing=false;});
  const editing=()=>{const el=root.document?.activeElement;return !!(el&&(el.matches?.('input,textarea,select,[contenteditable="true"]')||el.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(el.tagName))&&!(el.tagName==='INPUT'&&['button','submit','reset','checkbox','radio'].includes(el.type))&&el!==settledSelect);};
  // 一个持久偏好供所有自动化读取。未完成首次读取时不借页；不改变旧用户默认值。
  let pageMode='compatible',policyRevision=0,modeReady=true,composing=false;
  const modeKey='pcg.pagePolicy.v1',strict=()=>!modeReady||pageMode==='strict';
  const policyTicket=({allowHidden=false}={})=>{const rev=policyRevision,generation=pageGeneration;return {alive:()=>rev===policyRevision&&generation===pageGeneration&&(allowHidden||!root.document?.hidden)&&!composing};};
  root.document?.addEventListener?.('compositionstart',e=>{if(e.isTrusted){composing=true;pageGeneration++;}},true);
  root.document?.addEventListener?.('compositionend',e=>{if(e.isTrusted){composing=false;pageGeneration++;}},true);
  root.addEventListener?.('pagehide',()=>{pageGeneration++;composing=false;pressed.clear();settledSelect=null;});
  function bindPolicy(control,note,changed=()=>{}){
    if(!control)return;const storage=root.chrome?.storage?.local;if(!storage?.get||!storage?.set){control.value=pageMode;return;}
    const render=()=>{control.value=strict()?'strict':'compatible';control.disabled=!modeReady;if(note)note.textContent=!modeReady?'正在核对页面保护设置':strict()?'自动任务仅在原页执行；缺少原生入口时等待。':'优先原地，未提交且安全时可使用旧界面路径。';};
    const apply=value=>{pageMode=value==='strict'?'strict':'compatible';policyRevision++;modeReady=true;render();changed();};
    let load=0;const read=()=>{modeReady=false;policyRevision++;render();const id=++load;Promise.resolve(storage.get(modeKey)).then(r=>{if(id===load)apply(r?.[modeKey]);},()=>{if(id===load){modeReady=false;render();if(note)note.textContent='设置读取失败；等待刷新或重新核对';}});};
    control.onchange=()=>{const v=control.value==='strict'?'strict':'compatible';const id=++load;modeReady=false;policyRevision++;render();changed();Promise.resolve(storage.set({[modeKey]:v})).then(()=>storage.get(modeKey)).then(r=>{if(id!==load)return;if(r?.[modeKey]===v)apply(v);else read();},()=>{if(id===load)read();});};
    root.chrome?.storage?.onChanged?.addListener?.((changes,area)=>{if(area==='local'&&Object.hasOwn(changes,modeKey)){load++;apply(changes[modeKey]?.newValue);}});read();
  }
  const canUseLegacyUI=()=>!pressed.size&&!composing&&!editing()&&Date.now()-playerAt>=3000;
  root.PCG_PAGE_POLICY=Object.freeze({strict,bind:bindPolicy,ticket:policyTicket,composing:()=>composing,canUseLegacyUI});
  const pageLease=()=>{
    const generation=pageGeneration,expires=Date.now()+12000,origin=root.document?.querySelector?.('.screen.active')?.id??null;
    return Object.freeze({origin,expires,alive:()=>pageGeneration===generation&&Date.now()<=expires&&!root.document?.hidden});
  };
  const journalKey=s=>'pcg.road.pending.v1:'+encodeURIComponent(s),nat=n=>Number.isSafeInteger(n)&&n>=0;
  function validRecord(r,scope,hash=root.PCG_ROAD_SHINY?.hash){
    if(!r||r.v!==1||r.scope!==scope||typeof r.id!=='string'||!r.id||r.id.length>128||!nat(r.at)||typeof hash!=='function')return false;
    const i=scope.indexOf('|');
    return i>0&&r.legacyScope===String(hash(scope.slice(0,i)))+scope.slice(i)&&['road','padding','return'].includes(r.kind)&&nat(r.K)&&nat(r.chId)&&nat(r.base)&&nat(r.chapter)&&nat(r.node);
  }
  function createCoordinator({coordinate,storage=root.chrome?.storage?.local,read=()=>root.PCG_BERRIES.read(),nativeScope=()=>root.PCG_NATIVE_NAVIGATION?.liveScope?.(),clock=Date.now,id=()=>root.crypto?.randomUUID?.()||'map-'+Date.now()+'-'+Math.random().toString(36).slice(2)}={}){
    const scopeOf=save=>root.PCG_OPERATION_CLIENT?.verifiedScope(save,nativeScope(),root.PCG_ROAD_SHINY?.hash,root.PCG_BERRIES.scope(save));
    const refuse=reason=>({ok:false,reason});
    async function peek(save=read()){
      if(coordinate?.busy)return undefined;
      if(!storage?.get)return null;const scope=scopeOf(save);if(!scope)return null;
      try{const r=(await storage.get(journalKey(scope)))?.[journalKey(scope)]??null;if(coordinate?.busy)return undefined;return r===null?null:validRecord(r,scope)?r:{invalid:true};}catch{return {invalid:true};}
    }
    const sameRecord=(r,expected,scope)=>validRecord(r,scope)&&r.id===expected.id&&!['kind','K','chId','base','chapter','node','at','legacyScope'].some(k=>r[k]!==expected[k]);
    async function reset(expected){
      const scope=scopeOf(read());if(!scope||!coordinate||!validRecord(expected,scope))return false;
      const result=await coordinate.run(scope,async()=>{
        const r=await coordinate.load(scope);if(!sameRecord(r,expected,scope)||scopeOf(read())!==scope)return false;
        await coordinate.save(scope,null);return true;
      });return result.acquired===true&&result.value===true;
    }
    // 捕获已经另有入包证据；仅对原控制器明确确认的捕获后返回做延迟核销。
    async function reconcileReturn(expected,entryBase){
      const scope=scopeOf(read());
      if(!scope||!coordinate||!validRecord(expected,scope)||expected.kind!=='return'||!nat(entryBase)||entryBase<expected.base)return false;
      const confirmed=()=>{const live=read();return scopeOf(live)===scope&&live.adv?.chapter===expected.chId&&nat(live.wildN)&&live.wildN>=entryBase;};
      if(!confirmed())return false;
      const result=await coordinate.run(scope,async()=>{const r=await coordinate.load(scope);if(!sameRecord(r,expected,scope)||!confirmed())return false;await coordinate.save(scope,null);return true;});
      return result.acquired===true&&result.value===true;
    }
    async function begin(kind,track,chId,valid){
      const first=read(),scope=scopeOf(first);
      if(!scope||!coordinate||track?.scope!==root.PCG_BERRIES.scope(first))return refuse('实时账号或后台进图协调暂不可用');
      const lease=await coordinate.hold(scope);
      if(!lease.acquired)return refuse(lease.reason||'等待同账号其他操作');
      let rec=null,closing=null,uncertain=false;
      const close=()=>{
        if(closing)return closing;
        closing=(async()=>{
          try{if(rec&&!uncertain&&lease.alive())await coordinate.save(scope,null);}catch{/* 持久结果仍不明确时保留，禁止重放。 */}
          finally{await lease.release();}
        })();return closing;
      };
      try{
        const old=await coordinate.load(scope),fresh=read();
        if(old!==null){await close();return refuse('上次进图待核实，请核对后解除保护');}
        if(!lease.alive()||scopeOf(fresh)!==scope||!valid()){await close();return refuse('现场条件已变化，未准备进图');}
        rec={v:1,id:id(),scope,legacyScope:track.scope,kind,K:track.K,chId,base:fresh.wildN,chapter:fresh.adv?.chapter,node:fresh.adv?.node,at:clock()};
        if(!validRecord(rec,scope)){rec=null;await close();return refuse('进图操作记录无法核实');}
        await coordinate.save(scope,rec);
        if(!lease.alive()||scopeOf(read())!==scope||!valid()){await close();return refuse('已取消进图准备');}
        const alive=()=>!closing&&lease.alive()&&clock()-rec.at<=12000;
        return {ok:true,record:Object.freeze({...rec}),alive,valid:fresh=>alive()&&scopeOf(fresh)===scope,close,commit(invoke){
          if(!alive()||scopeOf(read())!==scope){void close();return {clicked:false,reprepare:true,reason:'进图凭证失效，重新核对'};}
          // 此同步栈内不引入任何异步等待，原生首次遭遇的验证仍由原提交入口负责。
          uncertain=true;
          let result;try{result=invoke();}catch{result={clicked:true,ok:false,reason:'进图结果待核实'};}
          if(result?.clicked===false){uncertain=false;return result;}
          if(result?.clicked===true&&result.ok===true)uncertain=false;
          void close();return result??{clicked:true,ok:false,reason:'进图结果待核实'};
        }};
      }catch{await close();return refuse('进图操作记录暂不可核实');}
    }
    return {begin,peek,reset,reconcileReturn};
  }
  function visibleModal(element) {
    if (!element || element.hidden || element.isConnected === false) return false;
    const style = root.getComputedStyle?.(element);
    if (style && (style.display === 'none' || ['hidden', 'collapse'].includes(style.visibility))) return false;
    if (style && Number(style.opacity) === 0 && style.pointerEvents === 'none') return false;
    if (element.getClientRects && !element.getClientRects().length) return false;
    const rect = element.getBoundingClientRect?.();
    if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
    if (rect && root.innerWidth > 0 && root.innerHeight > 0 &&
      (rect.right <= 0 || rect.bottom <= 0 || rect.left >= root.innerWidth || rect.top >= root.innerHeight)) return false;
    return true;
  }
  function hasModal(forMap = false) {
    const doc = root.document;
    if (!doc) return false;
    // 原生弹窗由根节点的 open 标识。地图另有按钮命中检查，普通浮窗不必全局拦截。
    // 没有原生容器时保留旧版判断，树果按钮始终按原规则保护。
    const selectors = ['#modal-root.open', ':is(dialog:modal)', '[aria-modal="true"]'];
    if (!forMap || !doc.getElementById?.('modal-root')) selectors.push('.modal');
    const elements = doc.querySelectorAll ? Array.from(doc.querySelectorAll(selectors.join(', ')))
      : selectors.map(selector => doc.querySelector?.(selector));
    return elements.some(visibleModal);
  }
  // 后台限制只用于临界换图；续吃单独使用可见弹窗判断。
  const isBlocked = () => !!root.document?.hidden || hasModal(true);
  function obstruction(button, collapse) {
    if (!button || button.disabled || button.hidden || button.isConnected === false) return '按钮尚未就绪';
    if (!button.getBoundingClientRect || !root.document.elementFromPoint) return '';
    let rect = button.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return '按钮尚未显示';
    let hit = root.document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (hit !== button && !button.contains(hit) && button.scrollIntoView) {
      button.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      rect = button.getBoundingClientRect();
      hit = root.document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
    if (hit === button || button.contains(hit)) return '';
    if (collapse && hit?.closest?.('#pc-hud #pc-panel')) {
      collapse();
      return obstruction(button);
    }
    return hit ? '按钮被遮挡，请移开浮窗' : '按钮在屏幕外，请滚动到目标位置';
  }
  async function prepare(chId, valid = () => true, collapse, report = () => {}, useNative = true, execution=null) {
    const policy=policyTicket(),baseValid=valid;valid=()=>policy.alive()&&baseValid();
    async function ready(prepared){
      if(!execution?.coordinator)return {...prepared,policy};
      const op=await execution.coordinator.begin(execution.kind,execution.track,chId,valid);
      if(!op.ok){report(op.reason);return null;}if(!valid()){void op.close();return null;}return {...prepared,operation:op,policy};
    }
    const padding=execution?.kind==='padding',mapOrBattle=()=>!!(root.document.querySelector('#screen-map.active')||root.document.querySelector('#screen-adventure.active'));
    // 玩家正在养成/做任务，垫步没有权限借地图。原生桥恢复后从当前页重试。
    if ((useNative||strict()||padding&&!mapOrBattle()) && valid() && !isBlocked() && root.PCG_NATIVE_NAVIGATION?.available()) {
      if(execution?.kind==='road'||execution?.kind==='return')root.PCG_NATIVE_NAVIGATION.roadRuleStatus?.(true);
      return ready({ chId, native: true });
    }
    if(strict()){report('保持当前页面：等待可核实的原生进图入口');return null;}
    if(padding&&!mapOrBattle()){report('原生垫步暂不可用，保留当前页面等待恢复');return null;}
    if(!canUseLegacyUI()){report('玩家正在操作，稍后重新核对地图');return null;}
    const borrowed=pageLease(),find = selector => root.document.querySelector(selector);
    const active = () => find('#screen-map.active');
    const row = () => find('.mp-row[data-ch="' + chId + '"]');
    const tab = () => find('#screen-map [data-ch-tab="chapter"]');
    const allowed = () => borrowed.alive() && valid() && !isBlocked();
    // 同步渲染时直接继续。异步渲染只等到下一步可用，等待期间随时取消。
    async function step(label, element, ready, limit) {
      if (!allowed()) return false;
      const reason = obstruction(element, collapse);
      if (reason) { report(label + ' · ' + reason); return false; }
      if (!allowed()) return false;
      report('正在' + label);
      element.click();
      for (let elapsed = 0; allowed(); elapsed += 40) {
        if (ready()) return true;
        if (elapsed >= limit) break;
        await wait(40);
      }
      if (allowed()) report(label + '超时，等待页面就绪');
      return false;
    }
    if (!allowed()) return null;
    if (!active() && !await step('打开地图', find('#side [data-screen="map"]'), active, 1000)) return null;
    if (!row()) {
      const region = root.PC_ENCOUNTER_DATA.chapters[chId]?.region;
      if (!region || !await step('切换地区', find('.rg[data-rg="' + region + '"]'), row, 1000)) return null;
    }
    if (!row() || row().classList.contains('locked')) { report('目标章节尚未开放'); return null; }
    if (!row().classList.contains('sel') && !await step('选择章节', row(),
      () => row()?.classList.contains('sel'), 600)) return null;
    if (tab() && !tab().classList.contains('on') && !await step('切回章节', tab(),
      () => !tab() || tab().classList.contains('on') || find('#screen-map .mp-go[data-go="' + chId + '"]:not([disabled])'), 320)) return null;
    return allowed() ? ready({ chId, pageLease:borrowed }) : null;
  }
  // 最后重读、校验、点击和确认在同一同步任务中完成，中途不让出执行权。
  function commit(prepared, validate, confirm, collapse, paddingPolicy = null) {
    if(prepared.operation)return prepared.operation.commit(()=>commit({...prepared,operation:null},fresh=>prepared.operation.valid(fresh)&&validate(fresh),confirm,collapse,paddingPolicy));
    const blocked = reason => ({ clicked: false, reason });
    const doc = root.document, chId = prepared.chId;
    if(prepared.policy&&!prepared.policy.alive()||composing)return {...blocked('页面策略或玩家操作已变化，重新核对'),reprepare:true};
    if(strict()&&!prepared.native)return {...blocked('保持当前页面：等待原生进图入口'),wait:true,reprepare:true};
    if (isBlocked()) return {...blocked('游戏在后台或有弹窗，等待恢复'),...(paddingPolicy?{wait:true}:{})};
    if (prepared.native) {
      const native = root.PCG_NATIVE_NAVIGATION?.commit(chId, validate, confirm, paddingPolicy);
      if (native && !native.unavailable) return native;
      return strict()?{...blocked('保持当前页面：等待原生进图入口'),wait:true,reprepare:true}:{ ...blocked('原生通道未就绪，改用地图按钮'), unavailable: true };
    }
    if(prepared.pageLease&&!prepared.pageLease.alive())return {...blocked('玩家已接管或页面凭证到期，重新核对'),reprepare:true};
    if (!doc.querySelector('#screen-map.active')) return { ...blocked('地图页已变化，重新准备进图'), reprepare: true };
    const save = root.PCG_SAVE.read(true);
    if (chId > (save?.adv?.unlocked ?? save?.adv?.chapter ?? -1)) return blocked('目标章节尚未解锁');
    if (!save || save.adv?.battle || settling(save.adv)) {
      return blocked('等待战斗、事件或奖励结算');
    }
    if (!validate(save)) return blocked('当前落点未通过路线复核，等待下一个合法落点');
    const row = doc.querySelector(`.mp-row[data-ch="${chId}"]`);
    if (!row || !row.classList.contains('sel')) return { ...blocked('目标章节已重绘，重新准备进图'), reprepare: true };
    if (row.classList.contains('locked')) return blocked('目标章节尚未开放');
    const button = (save.adv?.chapter === chId && doc.querySelector(`#screen-map .mp-restart[data-restart="${chId}"]`)) ||
      doc.querySelector(`#screen-map .mp-go[data-go="${chId}"]:not([disabled])`);
    const reason = obstruction(button, collapse);
    if (reason) return blocked('进图' + reason);
    button.click();
    const current = root.PCG_SAVE.read(true), adv = current?.adv;
    if (!adv || adv.chapter !== chId || adv.node !== 0 || settling(adv)) return { clicked: true, ok: false };
    // 点击前必须无战斗。点击后首格可能已开战，只认本次入图序号对应的普通野怪。
    const battle = adv.battle;
    if (battle && (battle.kind !== 'wild' || !Number.isInteger(battle.wk) ||
      battle.wk !== save.wildN || current.wildN !== battle.wk + 1)) return { clicked: true, ok: false };
    const plan = confirm(current, battle?.wk);
    return { clicked: true, ok: !!plan, plan };
  }
  function settling(adv) {
    return adv?.event || adv?.pending || adv?.zone || adv?.league || adv?.tower || adv?.reward;
  }
  function showProgress(collapse) {
    if (isBlocked()) return false;
    if (root.document?.querySelector?.('#screen-map.active')) return true;
    const button = root.document?.querySelector?.('#side [data-screen="map"]');
    if (obstruction(button, collapse)) return false;
    button.click();
    return !!root.document?.querySelector?.('#screen-map.active');
  }
  async function restart(chId, stillValid = () => true) {
    try {
      const prepared = await prepare(chId, stillValid);
      return !!prepared && commit(prepared, () => stillValid(), () => true).ok === true;
    } catch {
      return false;
    }
  }
  root.PCG_MAP_ACTIONS = { restart, prepare, commit, hasModal, isBlocked, settling, showProgress, createCoordinator, validRecord, journalKey };
  if(typeof module==='object'&&module.exports)module.exports=root.PCG_MAP_ACTIONS;
})(typeof window !== 'undefined' ? window : globalThis);
