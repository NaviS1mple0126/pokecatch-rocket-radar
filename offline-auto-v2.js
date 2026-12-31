// 离线神兽自动版 v2：Worker 引擎 + 缓存游戏脚本，
// 重抽可靠。只点原生「继续」按钮，不写存档、不调游戏接口。
(function (root) {
  'use strict';
  if (root.__PCG_OFFLINE_AUTO_V2__) return;
  root.__PCG_OFFLINE_AUTO_V2__ = true;
  const SAVE_KEY='gachamon-save-v1', CFG_KEY='pcg.offlineAutoCfg.v1', JOB_KEY='pcg.offlineAutoJob.v2';
  const DONE_KEY='pcg.offlineAutoReceipt.v1', BLOCK_KEY='pcg.offlineAutoUncertain.v1';
  const DEFAULTS = Object.freeze({ on: false, cutMs: 8 * 60000, limit: 100, winRate: 75 });
  const LOCK = 'pcg.offline.catch', PREDICTION_CLOCK_MODEL = 2, RETURN_MARGIN = 30000;
  const storage = root.chrome?.storage?.local;
  let coordinate=root.PCG_OPERATION_CLIENT?.create(undefined,{module:'offline'});
  const coordRequired=!!root.PCG_OPERATION_CLIENT||!!root.chrome?.runtime?.connect;
  function coordinator(){
    // 两组 document_idle 脚本可能先后就绪，暂缺的客户端不能固化为永久不可用。
    if(!coordinate&&root.PCG_OPERATION_CLIENT?.create)coordinate=root.PCG_OPERATION_CLIENT.create(undefined,{module:'offline'});
    return coordinate;
  }
  let executionScope=null;
  const rules=root.PCG_OFFLINE_PREFS;
  let cfg = { ...DEFAULTS },savedPrefs=null,prefsScope=null,mayClean=false;
  let job = null, receipt = null, uncertain = null;
  let busy = false, stopped = false, view = null;
  let stateLoaded=false,stateDirty=true,stateReadAt=-Infinity,stateRevision=0,idleAt=-Infinity,fastTimer=null,fastActive=false;
  const hasStorageEvents=typeof root.chrome?.storage?.onChanged?.addListener==='function';
  let cancelCurrent = null, ticking = false, pageLeaving = false, holdValue = null, settledWake = false;
  let contention=null,monitorEpoch=0;
  function cancelContention(){monitorEpoch++;contention?.();}
  function awaitHandoff(scope,client,listen){
    return new Promise(resolve=>{
      let closed=false,unwatch,timer;
      const finish=()=>{if(closed)return;closed=true;root.clearTimeout(timer);unwatch?.();contention=null;resolve();};
      contention=finish;timer=root.setTimeout(finish,350);
      if(listen){unwatch=client.watchRelease?.(scope,finish);if(closed)unwatch?.();}
    });
  }
  root.addEventListener?.('pagehide', () => { pageLeaving = true;cancelContention();if(coordRequired){cancelCurrent?.();void coordinate?.cancel();} });
  root.addEventListener?.('pageshow', e=>{if(e.persisted===true){pageLeaving=false;stateDirty=true;stopped=false;}});
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const read = () => { try { return root.localStorage.getItem(SAVE_KEY); } catch { return null; } };
  let parsedRaw, parsedSnapshot;
  const parse = t => {
    if (typeof t !== 'string' || !t) return null;
    if (t === parsedRaw) return parsedSnapshot;
    try { parsedSnapshot = root.PCG_SAVE?.parse ? root.PCG_SAVE.parse(t) : JSON.parse(t); }
    catch { parsedSnapshot = null; }
    parsedRaw = t; return parsedSnapshot;
  };
  const owner = s => JSON.stringify([s?.trainer?.id, s?.trainer?.since]);
  const side = s => s?.link ? JSON.stringify([s.link.from??null,s.link.to??null,s.link.side??null]) : null;
  function rawScope(s){
    const t=s?.trainer,l=s?.link;if(t?.since==null||t?.id==null||l&&[l.from,l.to,l.side].some(x=>x==null||String(x)===''))return null;
    const scope=t.since+':'+t.id+'|'+(l?l.from+'>'+l.to+':'+l.side:'all');
    return rules?.key(scope)?scope:null;
  }
  function scopeOf(s){const scope=rawScope(s);if(!scope)return null;const n=nativeStatus();return n?.scope&&n.scope!==scope?null:scope;
  }
  const executionAlive=()=>!coordRequired||!!executionScope&&!pageLeaving&&coordinate?.alive(executionScope)===true&&scopeOf(parse(read()))===executionScope;
  const ownsExecution=scope=>coordRequired&&executionAlive()&&scope===executionScope;
  function samePage(j){try{return !j?.url||new URL(j.url).origin===root.location.origin;}catch{return false;}}
  async function withExecution(s,fn,recheckBusy=false){
    if(!coordRequired)return fn();
    const scope=scopeOf(s);
    if(!scope){ensureView().setStatus(s?.trainer?.since==null||s?.trainer?.id==null?'等待当前账号恢复，任务已保留':'当前账号与实时游戏不一致，等待同步');return;}
    const client=coordinator();if(!client){ensureView().setStatus('后台离线协调正在恢复，任务已保留并自动重试');return;}
    const epoch=monitorEpoch,r=await client.longRun(scope,async()=>{if(recheckBusy&&epoch!==monitorEpoch)return;executionScope=scope;try{return await fn();}finally{executionScope=null;}});
    if(!r.acquired){
      if(epoch!==monitorEpoch||pageLeaving)return;
      // 只对尚未取得凭证的监测轮次重查一次。交接后重新读取账号、目标和持久任务。
      if(r.busy&&recheckBusy){
        await awaitHandoff(scope,client,r.holderBusy);
        if(epoch!==monitorEpoch||pageLeaving||busy||scopeOf(parse(read()))!==scope)return;
        return tick(false,false);
      }
      const reason=r.reason||'等待后台操作协调，任务已保留';
      if(r.busy&&ticking&&!job&&!view)return; // 无任务进度时不因后台争用弹出空面板。
      ensureView().setStatus(r.busy&&!recheckBusy&&ticking?reason+'。将自动重试':reason);
      return;
    }
    return r.value;
  }
  const sameAccount = (j, s) => !!s?.trainer?.id && owner(s) === j.owner &&
    (!Object.hasOwn(j, 'side') || j.side === side(s));
  const visible = el => !!el?.getClientRects?.().length && !['hidden','collapse'].includes(root.getComputedStyle?.(el)?.visibility);
  const visibleAny = selector => [...root.document.querySelectorAll(selector)].some(visible);
  const nativeStatus=()=>{try{return root.PCG_NATIVE_NAVIGATION?.captureStatus?.()||null;}catch{return null;}};
  const conflict=(status=undefined)=>visibleAny('.cl-modal')||(status===undefined?nativeStatus():status)?.lost===true;
  const syncBusy=(status=undefined)=>{const n=status===undefined?nativeStatus():status;return !!(n&&(n.cloud||n.catchup||n.simulating));};
  const ownOverlay=n=>n===view?.host||!!n?.closest?.('#pc-hud')||!!n?.closest?.('#pc-offline-auto-v2-overlay');
  const transitionAllowed=()=>{try{return !keepPage()&&root.PCG_OFFLINE_TRANSITION_ALLOWED?.()!==false;}catch{return false;}};
  // 直接核对游戏实际保存的捕获记录，不依赖弹窗、模拟器当前活动开关或预测结果。
  // 目标专属的新捕获时间就是落盘证据，不必等待无关的 lastTick 再次推进。世界Boss只有届数、仍要求新 lastTick。
  const captureProof=(j,s)=>!!rules?.captureProof(j,s,sameAccount);
  function stableGame() {
    if(root.document.hidden||button()||visibleAny('.title-fx,.sleep-fx,.cu-veil,.modal,.cl-modal')||!root.document.querySelector('button[data-screen].active,#screen-adventure.active'))return false;
    const status=nativeStatus();return status?.lost!==true&&!syncBusy(status);
  }
  function recapButton() {
    // 原生离线小结唯一 “Bon retour !” 标题及布局。不能点其它同样使用 oc-modal 的
    // 地下通道、糖果工厂、进化、市场或任意确认弹窗。
    const modal = root.document.querySelector('#modal-root.open > .modal.dexcard-modal.oc-modal');
    if (!visible(modal)) return null;
    const title = modal.querySelector('.dc-head > h2')?.textContent?.trim();
    if (!/^(?:Bon retour !|Welcome back[!！]?|欢迎回来[!！]?|歡迎回來[!！]?)$/i.test(title || '')
        || !modal.querySelector('.dc-facts.oc-facts') || !modal.querySelector('.dc-head > .dc-sum > .dc-x')) return null;
    const ok = modal.querySelector('.modal-actions > button:only-child');
    if(!visible(ok)||ok.disabled)return null;
    const rect=ok.getBoundingClientRect?.(),stack=rect&&root.document.elementsFromPoint?.(rect.left+rect.width/2,rect.top+rect.height/2);
    if(stack){const front=stack.find(n=>!ownOverlay(n));if(front!==ok&&!ok.contains?.(front))return null;}
    return ok;
  }
  const nm = id => {
    const d = root.PC_DATA?.[id];
    if (d && d.n) return d.n;
    // 超级团体战形态（7xxxx = 70000 + base*10 + form）回退到基础形态名
    const nid = Number(id);
    if (nid >= 70000 && nid < 80000) {
      const base = Math.floor((nid - 70000) / 10);
      const bd = root.PC_DATA?.[base];
      if (bd && bd.n) return bd.n;
    }
    return '#' + id;
  };
  const targetLabel = (t, foe) => {
    const base = nm(foe || t.id);
    const nid = Number(foe || t.id);
    // Mega 团体战形态 ID（7xxxx）需区分前缀
    const megaPrefix = nid >= 70000 && nid < 80000
      ? (nid === 73821 || nid === 73831 ? '原始' : '超级') : '';
    if (t.chroma) return megaPrefix ? megaPrefix + base + '·异色' : '异色' + base;
    if (t.kind === 'raid') return '异色' + base;
    if (t.mega) return (megaPrefix || (Number(foe) === 73821 || Number(foe) === 73831 ? '原始' : '超级')) + base;
    if (t.kind === 'world') return base + '·世界Boss';
    return base;
  };
  function fmtClock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  const minutes = n => ((n || 0) / 60000).toFixed(1) + ' 分钟';
  // 9cd 原生 LegendZones.state：普通神兽须图鉴已登记且仍实际持有才结束；Game.owns 不包含市场/交易挂单，地下借用也不算。
  const ownsNormal=(...args)=>rules?.ownsNormal(...args);
  // 目标识别（按游戏真实字段区分可捕获战斗）
  const target=(...args)=>rules?.target(...args);
  function same(j, s) {
    if (!sameAccount(j, s)) return false;
    const t = j.target;
    if (t?.kind === 'raid') {
      const r = s.adv?.event;
      return !!(r?.raid && !r.fete && +r.id === +t.id && r.reg === t.reg && r.date === t.date);
    }
    const z = s.adv?.zone;
    if (!z || +z.id !== +j.id) return false;
    if (t?.foe && +(z.foe || z.id) !== +t.foe) return false;
    if (t?.kind === 'world') {
      const f = s.wb?.fight;
      return !!(f && f.n === t.edition && f.fallAt === t.fall && s.wb.caught !== t.edition);
    }
    if(t?.id===493&&t.chroma)return rules?.sameWorldChroma(t,s)===true;
    if ([t?.normal,t?.mega,t?.chroma].filter(Boolean).length>1 || z.won) return false;
    if (j.normal) return !z.elite && !z.chroma && !z.mcap && !z.mega && !z.mch && !z.riddle;
    if (j.mega) return !!z.mcap && !z.chroma;
    return +z.chroma === 2;
  }
  // 标题探测和提交前复核使用相同的文本规范化，提交仍需完整匹配。
  const titleLabel = b => (b.textContent||'').normalize('NFKC').replace(/[\s\u200b\u200c\u200d\ufeff]/gu,'');
  function button() {
    const text = /继续|繼續|Continuer|Continue/i;
    const pools = [
      [...root.document.querySelectorAll('button.ti-go')],
      [...root.document.querySelectorAll('.ti-go')]
    ];
    for (const list of pools) {
      const hit = list.find(b => b && !b.disabled && b.getClientRects().length && text.test(titleLabel(b)));
      if (hit) return hit;
    }
    return null;
  }
  // Detect the real frontmost native title button; the game's cu-launch sits behind the title.
  function actionButton(){
    const b=button();
    if(!b||root.document.hidden||conflict()||b.getAttribute?.('aria-disabled')==='true'||b.tagName&&b.tagName!=='BUTTON')return null;
    const label=titleLabel(b);
    if(!/^(?:继续(?:游戏)?|繼續(?:遊戲)?|continue|continuer)$/iu.test(label))return null;
    const overlays=[...root.document.querySelectorAll('.cl-modal,.cu-veil:not(.cu-launch),.sleep-fx,#modal-root.open')].filter(visible);
    const rect=b.getBoundingClientRect?.(),stack=rect&&root.document.elementsFromPoint?.(rect.left+rect.width/2,rect.top+rect.height/2);
    if(stack){let found=false;for(const node of stack){if(node===b||b.contains?.(node)){found=true;break;}if(ownOverlay(node))continue;if(overlays.some(n=>n===node||n.contains?.(node)))return null;}if(!found)return null;}
    else if(overlays.length)return null;
    return b;
  }
  function ensureView() {
    if (view && view.host.isConnected) return view;
    const host = root.document.createElement('div');
    host.id = 'pc-offline-auto-v2-overlay';
    const normalStyle='position:fixed;z-index:2147483647;top:50%;right:18px;transform:translateY(-50%);width:min(360px,calc(100vw - 36px))';
    host.style.cssText=normalStyle;
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' +
      ':host{all:initial;color-scheme:dark;--pc-bg:#111116;--pc-surface:#1b2534;--pc-border:#526474;--pc-text:#f8f8fc;--pc-muted:#b7c4d4;--pc-warning:#ffda89;--pc-focus:#ffb0bc}' +
      'article{width:100%;box-sizing:border-box;border:1px solid #d25165;border-radius:12px;background:var(--pc-surface);box-shadow:0 12px 40px #000b,0 2px 6px #0006,inset 0 0 0 1px #ff536914;color:var(--pc-text);font:500 14px/1.6 "Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC","PingFang SC",system-ui,sans-serif;padding:0;display:flex;flex-direction:column;gap:0;overflow:hidden}' +
      'header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 14px;border-bottom:1px solid #f44f64;background:linear-gradient(125deg,transparent 0 78%,#ffffff0b 78% 82%,transparent 82% 87%,#ffffff08 87%),linear-gradient(135deg,#351e29,#14151b);min-width:0}' +
      'header strong{color:#fff;font-size:15px;font-weight:700;min-width:0;overflow-wrap:anywhere}' +
      'header span{color:#ffe275;font-size:13px;font-weight:600;min-width:0;overflow-wrap:anywhere;text-align:right}' +
      'section{padding:12px 14px;display:flex;flex-direction:column;gap:7px;min-width:0;overflow-wrap:anywhere}' +
      '.error{color:#ff9aab;margin:0;font-size:13px}' +
      '.info{color:var(--pc-warning);margin:0;font-size:13px}' +
      '.status{color:var(--pc-muted);margin:0;font-size:13.5px;white-space:pre-line}' +
      'time{display:block;font:bold 28px/1.25 "Microsoft YaHei UI",system-ui;font-variant-numeric:tabular-nums;color:var(--pc-text);letter-spacing:.5px}' +
      'progress{appearance:none;display:block;width:100%;height:6px;border:0;border-radius:3px;overflow:hidden;background:var(--pc-bg);accent-color:#ef526c}' +
      'progress::-webkit-progress-bar{background:var(--pc-bg);border-radius:3px}progress::-webkit-progress-value{background:#ef526c;border-radius:3px}progress::-moz-progress-bar{background:#ef526c;border-radius:3px}' +
      'dl{display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);gap:4px 12px;margin:0}' +
      'dt{color:var(--pc-muted);font-size:12.5px;overflow-wrap:anywhere;min-width:0}' +
      'dd{color:var(--pc-text);font-size:13px;font-weight:600;margin:0;text-align:right;overflow-wrap:anywhere;min-width:0}' +
      '.stop-btn{display:block;width:100%;margin-top:4px;padding:9px 0;border:1px solid #e45a70;border-radius:8px;background:linear-gradient(155deg,#cf243f 0%,#c31e39 42%,#a81530 100%);box-shadow:inset 0 1px #ffffff42,inset 0 -2px #750d25,0 2px 6px #0007;color:#fff;font:inherit;font-weight:700;font-size:13.5px;cursor:pointer;text-align:center}' +
      '.stop-btn:hover{border-color:var(--pc-focus)}.stop-btn:focus-visible{outline:2px solid var(--pc-focus);outline-offset:-3px}#phase{align-self:flex-start;border:1px solid #526474;border-radius:4px;padding:1px 7px;color:#ffe275;font-size:12px}#resume:not([hidden])+#stop{background:#111116;border-color:#526474;color:var(--pc-muted);box-shadow:none}' +
      '[hidden]{display:none!important}' +
      '</style>' +
      '<article><header><strong>离线神兽自动版</strong><span id="sub"></span></header>' +
      '<section><span id="phase">等待准备</span><p class="error" id="error" hidden></p><p class="info" id="info" hidden></p><time id="time" hidden></time><progress id="bar" max="1" value="0" hidden></progress>' +
      '<p class="status" id="status" role="status">等待中…</p>' +
      '<dl id="detail" hidden></dl>' +
      '<button class="stop-btn" id="resume" hidden>重新核对并继续</button>' +
      '<button class="stop-btn" id="stop" hidden>停止全自动</button></section></article>';
    root.document.documentElement.appendChild(host);
    const q = sel => shadow.querySelector(sel);
    const setText = (sel, text) => { const el=q(sel); if(el.textContent!==text)el.textContent=text; };
    view = {
      host,
      setConflictMode(on){host.style.cssText=on?'position:fixed;z-index:2147483647;top:8px;right:8px;width:min(280px,calc(100vw - 16px));pointer-events:none':normalStyle;
        if(on){for(const sel of ['#time','#bar','#detail','#info'])q(sel).hidden=true;}
        for(const sel of ['#resume','#stop']){const b=q(sel);if(b.style)b.style.pointerEvents='auto';}},
      setSub: t => setText('#sub', t), setPhase:t=>setText('#phase',t),
      setInfo: t => { const e = q('#info'); e.hidden = !t; setText('#info', t || ''); },
      setError: t => { const e = q('#error'); e.hidden = !t; setText('#error', t || ''); },
      setStatus: t => { q('#time').hidden=true; q('#bar').hidden=true; setText('#status',t); },
      setDetail: pairs => {
        const dl = q('#detail');
        if (!pairs || !pairs.length) { dl.hidden = true; return; }
        dl.hidden = false;
        const html = pairs.map(([dt, dd]) => '<dt>' + dt + '</dt><dd>' + dd + '</dd>').join('');
        if (dl.innerHTML !== html) dl.innerHTML = html;
      },
      countdown: (left, total, text) => {
        if(root.document.hidden)return; // 后台不重绘；再次可见按绝对截止时间校正，不改变业务等待。
        const time=q('#time'),bar=q('#bar'),max=Math.max(1,total),value=Math.max(0,total-left);
        if(time.hidden)time.hidden=false;if(bar.hidden)bar.hidden=false;
        setText('#time',fmtClock(left));if(bar.max!==max)bar.max=max;if(bar.value!==value)bar.value=value;
        setText('#status',text);
      },
      showStop: (visible, handler) => {
        const btn = q('#stop');
        btn.hidden = !visible;
        btn.onclick = handler || null;
      },
      showResume: (handler,label='重新核对并继续') => { q('#resume').hidden = !handler; q('#resume').onclick = handler || null;setText('#resume',label); },
      close: () => { try { host.remove(); } catch {} view = null; }
    };
    return view;
  }

  function storageTimed(promise, message) {
    let timer; const timeout = new Promise((_, reject) => { timer = root.setTimeout(() => reject(Error(message)), 8000); });
    return Promise.race([promise, timeout]).finally(() => root.clearTimeout(timer));
  }
  const storageGet = key => {
    if (!storage?.get) return Promise.reject(Error('扩展任务存储不可用'));
    return storageTimed(storage.get(key), '扩展任务读取超时');
  };
  const storageSet = obj => {
    if (!storage?.set) return Promise.reject(Error('扩展任务存储不可用'));
    if(Object.keys(obj).some(k=>k!==CFG_KEY)&&!executionAlive())return Promise.reject(Error('后台离线凭证失效，未修改任务记录'));
    return storageTimed(storage.set(obj), '扩展任务保存超时');
  };
  const currentScope=()=>scopeOf(parse(read()));
  const ownsOldJob=j=>!!j&&sameAccount(j,parse(read()))&&samePage(j)&&(Object.hasOwn(j,'side')||!parse(read())?.link);
  const ownsOldQueue=q=>!!q?.owner&&q.url===root.location?.origin+root.location?.pathname&&q.owner===root.PCG_BERRIES?.scope(parse(read()));
  function applyCfg(v,j=job,q=null,s=rawScope(parse(read()))){
    const proof=rules?.activeJob(j)&&ownsOldJob(j)||rules?.activeQueue(q)&&ownsOldQueue(q);
    mayClean=!!s&&v?.on===false&&(v.v===2?v.authScope===s:v.v==null&&v.authScope===undefined&&!!proof);
    cfg=rules?.project(v,s,proof,prefsScope===s?savedPrefs:null)||{...DEFAULTS};
  }
  const preferences=rules?.create({current:currentScope,get:storageGet,set:obj=>storageTimed(storage.set(obj),'账号设置保存超时'),
    ownsJob:ownsOldJob,ownsQueue:ownsOldQueue,exclusive:fn=>{
      if(!root.navigator?.locks?.request)throw Error('浏览器不支持设置互斥，未更改授权');
      return root.navigator.locks.request('pcg.offline.authorization.v2',{},lock=>{if(!lock)throw Error('账号授权未取得互斥权');return fn();});
    }});
  function applyJob(data) {
    job = data[JOB_KEY] || null; receipt = data[DONE_KEY] || null; uncertain=data[BLOCK_KEY]||null;
    // 兼容旧每日团战任务曾误从残留zone取id，真实身份以原raid目标为准。
    if (job?.target?.kind === 'raid') job.id = +job.target.id;
  }
  async function loadJob() {
    try { applyJob(await storageGet([JOB_KEY, DONE_KEY,BLOCK_KEY])); }
    catch (error) { throw Error('自动抓取任务读取失败：' + error.message); }
  }
  async function loadState() {
    // 一个原子读取获取本轮配置、任务、回执，不需要三次串行跨扩展进程等待。
    const revision=stateRevision,k=rules?.key(prefsScope),q='pcg.legendSweepQueue.v1',data=await storageGet([CFG_KEY,JOB_KEY,DONE_KEY,BLOCK_KEY,q,...(k?[k]:[])]);
    applyJob(data);const raw=data[CFG_KEY],s=raw?.on||job?rawScope(parse(read())):null,next=rules?.key(s);
    savedPrefs=!next?null:k===next?data[k]:(await storageGet(next))[next];prefsScope=s;
    applyCfg(raw,job,data[q],s);stateLoaded=true;stateReadAt=Date.now();stateDirty=stateRevision!==revision;
  }
  async function saveJob() { await storageSet({ [JOB_KEY]: job || null }); }
  // 扩展存储不保证对象键序，递归归一化后核对全部JSON字段和值。
  const storageJSON = value => JSON.stringify(value, (key, item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]]));
  });
  // Save only a compact snapshot identity, never the player's full save in the task journal.
  function fingerprintKey(text) {
    let h=2166136261, g=0x9e3779b9;
    for(let i=0;i<text.length;i++){h=Math.imul(h^text.charCodeAt(i),16777619);g=Math.imul(g+text.charCodeAt(i),1597334677);}
    return text.length+':'+(h>>>0)+':'+(g>>>0);
  }
  // Parsed snapshots are immutable copies and parse() returns the same object for identical raw bytes.
  // Canonicalise only on a genuinely new save, not every countdown second.
  let fingerprinted=null,fingerprintText='',fingerprintDigest='';
  function snapshotFingerprint(s){
    if(s!==fingerprinted||!fingerprintText){fingerprinted=s;fingerprintText=storageJSON(s);fingerprintDigest='';}
    return fingerprintText;
  }
  function snapshotKey(s){const text=snapshotFingerprint(s);return fingerprintDigest||(fingerprintDigest=fingerprintKey(text));}
  async function persistBeforeAction() {
    if (!storage?.set || !storage?.get) throw Error('扩展任务存储不可用，未刷新或点击继续');
    const value = job, expected = storageJSON(value);
    await storageSet({ [JOB_KEY]: value });
    const saved = await storageGet(JOB_KEY);
    if (storageJSON(saved?.[JOB_KEY]) !== expected) throw Error('任务保存未确认，未刷新或点击继续');
  }
  async function stillCurrent(expected) {
    const data=await storageGet([CFG_KEY,JOB_KEY,BLOCK_KEY]);applyCfg(data[CFG_KEY],data[JOB_KEY]);
    const saved=data[JOB_KEY];if(saved?.target?.kind==='raid')saved.id=+saved.target.id;
    return cfg.on&&!stopped&&!data[BLOCK_KEY]&&!!saved&&storageJSON(saved)===storageJSON(expected);
  }
  async function clearJob() { await storageSet({ [JOB_KEY]: null }); job = null;stateDirty=true; }
  // 原生继续按钮已经发出，或旧结算记录无法证明未发出：停用只撤授权，不丢查账依据。
  const sentOrUnknown=j=>!!j&&j.terminalMiss!==true&&(j.stoppedPending||j.continueIssued===true||j.phase==='return'||j.phase==='confirmed'||j.phase==='settle'&&j.continueIssued!==false);
  async function stopJournal(){
    if(!sentOrUnknown(job)){if(job)await clearJob();return;}
    if(!job.stoppedPending){job={...job,phase:'recheck',stoppedPending:true,error:'已停止；上次继续的结果待核实，只核对入包，不会重发'};await saveJob();}
  }
  function receiptMatches(t, s) {
    return !!receipt && sameAccount(receipt, s) && storageJSON(receipt.target) === storageJSON(t);
  }
  function alreadyFinished(t,s) {
    const matched=receiptMatches(t,s),proven=captureProof({id:t.id,owner:owner(s),side:side(s),target:t,tick:-1},s);
    if(!matched&&!proven)return false;
    // 已登记但确实失去个体的新一轮普通神兽，不能被历史捕获记录永久锁死。
    // 如有插件回执，必须能证明当前存档已越过此前任务的真实捕获记录，而非回退到未捕获旧存档。
    if(t.kind==='zone'&&t.normal&&s.dex?.[t.foe]&&ownsNormal(s,t.foe)===false&&
       (!matched||Number.isFinite(receipt.normalCapturedAt)&&s.lastTick>receipt.normalCapturedAt||Number.isFinite(s.zoneWins?.[t.id]?.at)&&s.zoneWins[t.id].at>receipt.tick&&s.lastTick>receipt.tick))return false;
    return true;
  }
  async function persistReceipt(j) {
    const s=parse(read()),proof=rules?.normalCaptureReceipt(j,s),value={owner:j.owner,side:j.side??side(s),target:j.target,tick:j.tick,...(proof?{normalCapturedAt:proof.caughtAt,normalUid:proof.uid}:{})};
    await storageSet({ [DONE_KEY]: value });
    if (storageJSON((await storageGet(DONE_KEY))[DONE_KEY]) !== storageJSON(value))
      throw Error('捕获回执保存未确认，保留当前任务');
    receipt = value;
  }
  function stopHandler(){
    const expected=cfg.scope;return ()=>root.PCG_OFFLINE_AUTO_V2_API.setOn(false,undefined,expected)
      .catch(error=>view?.setError(error.message||'停止未确认，请核对当前账号'));
  }
  async function failJob(j, reason, terminalMiss=false) {
    stopped = true;
    job = { ...j, phase: 'failed', terminalMiss, error: String(reason).slice(0, 300), at: Date.now() };
    await saveJob();
    setHold(false);
    await root.PCG_LEGEND_SWEEP_API?.stop();
    const v = ensureView();
    v.setSub(j.name); v.setPhase('已停止'); v.setStatus('全自动已停止，请手动继续游戏。重新启用前请核对提示。');
    v.setError(job.error);
    v.showStop(true, stopHandler());
  }

  const online = () => !button() && !root.document.querySelector('.title-fx,.sleep-fx') &&
    !!root.document.querySelector('button[data-screen].active,#screen-adventure.active');
  function switchTarget(old,s){
    if(!old?.stoppedPending||!cfg.on||stopped||pageLeaving||!sameAccount(old,s)||!samePage(old)||!online()||
       !stableGame()||conflict()||!transitionAllowed()||root.PCG_UPDATE_UI?.riskAccepted?.()===false)return null;
    const t=target(s);
    return t&&!alreadyFinished(t,s)&&rules?.switchedCapture(old,t,s,nativeStatus(),rawScope(s))?t:null;
  }
  async function guardedResume(v, conflictOnly=false,expected=null,requested=null) {
    if(busy||!cfg.on||!root.navigator?.locks?.request)return;
    busy=true;
    try{await withExecution(parse(read()),()=>root.navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
      if(!lock){v.setStatus('另一页面正在抓取，请稍后重新核对');return;}
      await loadState();if(!cfg.on||!job||uncertain)return;
      if(expected&&storageJSON(expected)!==storageJSON(job)){v.setStatus('任务已变化，请核对当前任务');return;}
      if(conflict()){v.setStatus('请先在游戏中手动解决存档冲突，再重新核对');return;}
      const current=parse(read());
      if(!sameAccount(job,current)||!samePage(job)){v.setError('账号或地区已改变，任务已保留');return;}
      if(job.conflict||conflictOnly){
        const resume={...job,conflict:false};job=resume;await persistBeforeAction();
        v.setConflictMode(false);v.showResume(null);return;
      }
      if(requested){
        const old=job,ready=()=>executionAlive()&&storageJSON(switchTarget(old,parse(read())))===storageJSON(requested);
        if(!ready()){v.setStatus('当前捕获场或保存尚未核实，旧任务保留；请核对后再切换');return;}
        v.setStatus('正在核对当前捕获场；旧继续不会重发…');
        for(let i=0;i<3;i++){await sleep(1000);if(!ready()){v.setStatus('场次或存档状态已变化，未切换');return;}}
        if(!await stillCurrent(old)||!ready())return;
        await root.PCG_LEGEND_SWEEP_API?.stop();
        if(!await rules.archiveAbandoned({old,target:requested,scope:cfg.scope,ready,stillCurrent,get:storageGet,set:storageSet,clear:clearJob,now:()=>Date.now()}))return;
        setHold(false);
        v.close();settledWake=true;return;
      }
      if(online()&&captureProof(job,current)){
        await enterSettlement(job,job.plan?.tick??job.tick??job.at,false,true);v.setConflictMode(false);v.showResume(null);return;
      }
      if(job.stoppedPending){
        const old=job,ready=()=>{const s=parse(read());return cfg.on&&!stopped&&!pageLeaving&&root.PCG_UPDATE_UI?.riskAccepted?.()!==false&&executionAlive()&&online()&&stableGame()&&!conflict()&&transitionAllowed()&&same(old,s)&&!receiptMatches(old.target,s)&&(rules?.restartableMega(old,s,nativeStatus(),rawScope(s))||rules?.restartableChroma(old,s,nativeStatus(),rawScope(s)));};
        if(!ready()){v.setStatus('请返回原账号的捕获战并等游戏保存；未核实同一场或已达重抽上限，不重发继续');return;}
        v.setStatus('正在核对同一捕获战和新存档，不会重发上次继续…');
        for(let i=0;i<3;i++){await sleep(1000);if(!ready()){v.setStatus('捕获或同步状态已变化，任务保留，请重新核对');return;}}
        if(await stillCurrent(old)&&ready())await leave({...old,stoppedPending:false,continueIssued:false,returnPhase:null,error:null,roll:(old.roll||0)+1},ready);return;
      }
      if(online()&&same(job,current)&&stableGame()&&!captureProof(job,current)){
        if((job.roll||0)>=job.limit){await failJob(job,'已达到重抽上限 '+job.limit+' 次');return;}
        await leave({...job,roll:(job.roll||0)+1});return;
      }
      job={...job,phase:'away',rechecks:0,error:null};
      if(job.plan&&button()&&job.plan.key!==snapshotKey(current))job.plan=null;
      await persistBeforeAction();v.showResume(null);
    }));}catch(error){v.setError(error?.message||String(error));v.setStatus('重新核对未完成，任务已保留');}finally{busy=false;}
  }
  async function pauseConflict(j,persist=true) {
    const v=ensureView();v.setConflictMode(true);v.setPhase('存档冲突');if(j)setHold(true);
    if(j){if(persist&&!j.conflict){job={...j,conflict:true};await persistBeforeAction();}v.setSub(j.name);}
    v.setError('检测到游戏存档冲突；不会选择或覆盖任一存档');
    v.setStatus('请在游戏中手动处理冲突，然后重新核对；任务与扫荡已保留');
    const expected=job;v.showResume(j&&!conflict()?()=>guardedResume(v,true,expected):null);
    v.showStop(true,stopHandler());
  }
  async function observeConflict() {
    if(!job||job.conflict||!root.navigator?.locks?.request){await pauseConflict(job,false);return;}
    await root.navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
      if(!lock){await pauseConflict(job,false);return;}
      await loadState();if(cfg.on&&(conflict()||job?.conflict))await pauseConflict(job);
    });
  }
  async function pauseJob(j,reason) {
    if(j.phase!=='recheck'||j.error!==reason){job={...j,phase:'recheck',error:reason};await saveJob();}
    setHold(true);
    const v=ensureView();v.setConflictMode(false);v.setSub(j.name);v.setPhase('待重新核对');v.setError(reason);
    v.setStatus('任务与扫荡进度已保留，核对页面后可继续；不会自动重复刷新。');
    const expected=job,next=switchTarget(expected,parse(read()));
    if(next){v.setStatus('已切换到新的原生捕获场。可保留旧任务核对记录，开始当前目标；不会重发旧继续。');
      v.showResume(()=>guardedResume(v,false,expected,next),'保留旧记录，继续当前目标');}
    else v.showResume(()=>guardedResume(v,false,expected));
    v.showStop(true,stopHandler());
  }
  async function enterSettlement(j, tick, retry, manual = false) {
    job = { ...j, phase: 'settle', returnPhase: retry ? 'retry' : 'return', continueIssued: manual,
      enteredEarly:!!(manual&&(!j.plan||Date.now()<j.plan.due)), finalMiss:false,
      roll: (j.roll || 0) + Number(retry), tick, at: Date.now() };
    await persistBeforeAction();
    return job;
  }
  function setHold(value) {
    if (holdValue === value) return;
    holdValue = value;
    // HUD 的 hold 监听会取消垫步并重算候选；仅当状态真的变化时通知。
    try { root.dispatchEvent(new CustomEvent('pcg-offline-auto-hold', { detail: value })); } catch {}
  }

  const keepPage = () => root.PCG_PAGE_POLICY?.strict?.() === true;
  const waitOffline = '保持当前页面：离线抓取需要离开游戏，切换兼容模式后继续';
  function reloadPage(){if(!executionAlive())throw Error('后台离线凭证失效，未刷新');try{root.location.reload();}catch{}}
  // Failure writes only under the caller's WebLock, after checking that the job is still ours.
  async function recoverLocked(j,error){
    if(!executionAlive())return;
    const data=await storageGet([JOB_KEY,CFG_KEY,BLOCK_KEY]);applyCfg(data[CFG_KEY],data[JOB_KEY]);
    const saved=data[JOB_KEY];if(saved?.target?.kind==='raid')saved.id=+saved.target.id;
    if(!cfg.on)return;
    if(saved&&(storageJSON(saved)===storageJSON(job)||storageJSON(saved)===storageJSON(j))){
      job=saved;if(conflict())await pauseConflict(saved);else await failJob(saved,error?.message||error);return;
    }
    // Do not overwrite an unrecognised task. Persist a separate fail-closed marker while locked.
    uncertain={at:Date.now(),scope:executionScope||cfg.scope||null,reason:String(error?.message||error).slice(0,300)};await storageSet({[BLOCK_KEY]:uncertain});
    const v=ensureView();v.setError(uncertain.reason);v.setStatus('当前任务未能确认，已暂停；关闭自动抓取后再重新启用');
  }
  async function leave(j,recheck=null) {
    const old=recheck&&job;let next=null,issued=false;
    if(keepPage()){if(job)await pauseJob(job,waitOffline);return;}
    if(conflict()){await pauseConflict(job||null);return;}
    if(syncBusy()){ensureView().setStatus('等待原生存档同步完成');return;}
    setHold(true);
    if (!j.sweepToken) j.sweepToken = await root.PCG_LEGEND_SWEEP_API?.bindJob(j) || null;
    if(conflict()){await pauseConflict(job||null);if(!job)setHold(false);return;}
    if(recheck&&!recheck())return;
    const before = parse(read());if(j.preciseK!==undefined&&j.preciseThrows===undefined)j.preciseThrows=before?.stats?.throws;
    job = { ...j, phase: 'away', plan: null, attemptKey:null,attemptBuild:null,sequenceAttempt:null, continueIssued:false,returnPhase:null,stoppedPending:false,terminalMiss:false, finalMiss:false, enteredEarly:false, at: Date.now(), unchangedAt: null,
      ...(same(j, before) && Number.isFinite(before.lastTick) ? {tick:before.lastTick} : {}),
      ...(j.normal?{normalBaseline:Object.hasOwn(j,'normalBaseline')?j.normalBaseline:Number.isFinite(before?.zoneWins?.[j.id]?.at)?before.zoneWins[j.id].at:null,normalEvidence:rules?.normalCaptureBaseline(j,before)}:{}) };
    next=job;try{await persistBeforeAction();if(job.preciseK!==undefined&&!rules?.preciseStart?.(job,before)){await pauseJob(job,'指定捕获 K 或投球计数已变化，不自动离线');return;}
    if(!cfg.on||stopped)return;
    const waitUntil=Date.now()+15000;
    while(!keepPage()&&!transitionAllowed()&&Date.now()<waitUntil&&cfg.on&&!stopped&&!conflict()){ensureView().setStatus('等待当前游戏操作完成后离线');await sleep(250);}
    if(recheck&&!recheck())return;
    if(conflict()){await pauseConflict(job);return;}
    if(!cfg.on||stopped)return;
    if(!transitionAllowed()){await pauseJob(job,'当前游戏操作尚未完成，已保留离线任务，请重新核对');return;}
    if(!await stillCurrent(job)||recheck&&!recheck())return;
    if(conflict()){await pauseConflict(job);return;}
    if(j.preciseK!==undefined&&!rules?.preciseStart?.(job,parse(read()))||!same(j,parse(read()))||j.normal&&!target(parse(read()))||syncBusy()||!stableGame()||!transitionAllowed()){await pauseJob(job,'游戏状态变化，已保留任务；请核对后再离线');return;}
    if(keepPage()){await pauseJob(job,waitOffline);return;}
    setHold(true);
    ensureView().setPhase('正在离开');ensureView().setStatus('已自动离开游戏，准备离线模拟…');
    reloadPage();issued=true;
    }finally{if(old&&!issued&&storageJSON((await storageGet(JOB_KEY))[JOB_KEY])===storageJSON(next)){job=old;await persistBeforeAction();}}
    // 不留永不完成的 Promise；刷新未发生时 watchdog 能释放 tick 并保留任务。
    await sleep(8500);
    if(cfg.on&&!stopped&&!pageLeaving&&job?.phase==='away')await pauseJob(job,'离开游戏后页面未完成刷新，请手动核对');
  }

  async function wait(j) {
    const v = ensureView();v.setConflictMode(false);
    let cancelled = false,stopSimulation=null;
    // 页面内使用真实单调经过时间，校准设备时钟不会令已锁定倒计时提前结束。
    const wallStart=Date.now(), monoStart=root.performance?.now?.(), countdownNow=()=>{const mono=root.performance?.now?.();return Number.isFinite(monoStart)&&Number.isFinite(mono)&&mono>=monoStart?wallStart+mono-monoStart:Date.now();};
    const cancel = () => { cancelled = true; stopped = true; try { stopSimulation?.(); } catch {} };
    cancelCurrent = cancel;
    v.setSub(j.name);v.setPhase('等待标题页');v.setInfo(null);v.setError(null);v.showResume(null);v.showStop(true,stopHandler());
    try {
      const run = async lock => {
        if(!lock){v.setStatus('另一页面正在抓取，等待任务交接');return null;}
        const fresh=await storageGet([JOB_KEY,CFG_KEY,BLOCK_KEY]);applyCfg(fresh[CFG_KEY],fresh[JOB_KEY]);
        const saved=fresh[JOB_KEY];if(saved?.target?.kind==='raid')saved.id=+saved.target.id;
        if(!cfg.on||fresh[BLOCK_KEY]||storageJSON(saved)!==storageJSON(j))return null;
        if(conflict()){await pauseConflict(j);return null;}
        for (let i = 0; i < 200 && !cancelled && executionAlive() && !button(); i++) {
          if (online()) {
            const loaded = parse(read());
            if (!sameAccount(j, loaded) || !Number.isFinite(loaded?.lastTick)) throw Error('存档账号变化或时间无法核对');
            return enterSettlement(j, j.plan?.tick ?? j.tick ?? j.at, false, true);
          }
          await sleep(200);
        }
        if (cancelled||!executionAlive()) return null;
        const go = button();
        if (!go) { await pauseJob(j, '未找到可见的标题继续按钮，请核对页面后重试'); return null; }
        await sleep(750);
        if (cancelled || !cfg.on||!executionAlive()) return null;
        let raw=read(),s=parse(raw),tick=s?.lastTick;
        // 标题先就绪不等于离开存档已落盘。只等原账号、同场、同一旧时间；不刷新、不重抽。
        for(let i=0;i<12&&same(j,s)&&Number.isFinite(tick)&&tick===j.tick;i++){
          if(conflict()){await pauseConflict(j);return null;}
          v.setPhase('等待游戏保存');v.setStatus('等待游戏保存离开时刻，不会再次刷新');await sleep(500);
          if(cancelled||stopped||pageLeaving||!cfg.on||!executionAlive())return null;
          if(conflict()){await pauseConflict(j);return null;}
          raw=read();s=parse(raw);tick=s?.lastTick;
          if(online()&&sameAccount(j,s))return await stillCurrent(j)?enterSettlement(j,j.plan?.tick??j.tick,false,true):null;
        }
        if(conflict()){await pauseConflict(j);return null;}
        if(!same(j,s)||!Number.isFinite(tick)||j.tick!=null&&tick<j.tick)throw Error('关卡、账号或存档时间已变化');
        if(tick===j.tick){await pauseJob(j,'离开后的存档时间仍未更新，可重新核对；不会重复刷新');return null;}
        if(j.normal&&!j.normalEvidence&&!sentOrUnknown(j)){const proof=rules?.normalCaptureBaseline(j,s);if(proof){job=j={...j,normalEvidence:proof};await persistBeforeAction();if(!await stillCurrent(j))return null;}}
        let start = Math.min(countdownNow(), Math.max(tick, j.at || tick));
        const fingerprint=snapshotFingerprint(s),key=snapshotKey(s);
        let ms,retry,due,label,sequenceAttempt=null,fixedSequence=false;const pool=root.PCG_RAID_POOL,abort=root.AbortController?new root.AbortController():null;stopSimulation=()=>abort?.abort();const build=await pool.verify(abort?.signal);stopSimulation=null;if(cancelled||!executionAlive())return null;
        if(j.preciseK!==undefined&&(!rules?.preciseStart?.(j,s)||j.plan&&j.plan.preciseK!==j.preciseK)){await pauseJob(j,'指定捕获 K 已变化或旧预测未核实，不自动继续');return null;}if(j.plan&&j.plan.tick!==tick){await pauseJob(j,'锁定预测的离线基准时间已改变，请重新核对');return null;}
        if(j.plan&&j.plan.key===key&&j.plan.clockModel===PREDICTION_CLOCK_MODEL&&j.plan.build===build){
          if(!Number.isFinite(j.plan.due)||!Number.isFinite(j.plan.ms)||j.plan.ms<0||j.plan.ms>j.cutMs){
            await pauseJob(j,'已锁定预测，但存档或规则已变化；请重新核对，不自动重抽');return null;
          }
          ({ms,due,start,label}=j.plan);retry=false;fixedSequence=j.plan.fixedSequence===true;
        }else{
          v.setPhase('隔离预测中');v.setStatus('正在用离线存档模拟，请保留此标签页');
          v.setDetail([['追踪目标',j.name],['重抽进度',(j.roll||0)+'/'+j.limit],['重抽阈值',minutes(j.cutMs)]]);
          let r,interrupted=false,buildChanged=false,lastNativeCheck=-Infinity;
          const monitor=root.setInterval(()=>{
            if(interrupted||buildChanged)return;if(pool.identity()!==build){buildChanged=true;stopSimulation?.();return;}if(!executionAlive()){interrupted=true;stopSimulation?.();return;}const now=Date.now(),domConflict=visibleAny('.cl-modal');
            let nativeLost=false;if(!domConflict&&now-lastNativeCheck>=1000){lastNativeCheck=now;nativeLost=nativeStatus()?.lost===true;}
            if(domConflict||nativeLost){interrupted=true;stopSimulation?.();}
          },250);
          try{v.setStatus('正在读取当前游戏脚本并启动隔离模拟，请保留此标签页');
            const reader=pool.openReader?.(raw);
            stopSimulation=reader?()=>reader.close():()=>pool.disposePool();
            const [lane]=await (reader?reader.ready:pool.pool(raw,true));
            if(cancelled||interrupted||!executionAlive())return null;if(buildChanged)throw Error('当前游戏构建已变化');
            v.setStatus('模拟宿主已就绪，正在计算本次离线捕获');
            r=await lane.task('away',{id:j.id,target:j.target,cut:j.cutMs},raw);}
          catch(error){if(cancelled||!executionAlive())return null;if(buildChanged){await pauseJob(j,'当前游戏构建已变化，请重新核对');return null;}if(interrupted||conflict()){await pauseConflict(job||j);return null;}throw error;}
          finally{root.clearInterval?.(monitor);stopSimulation?.();stopSimulation=null;}
          if(cancelled||!executionAlive())return null;
          if(interrupted||conflict()){await pauseConflict(job||j);return null;}
          if(buildChanged||pool.identity()!==build){await pauseJob(j,'当前游戏构建已变化，请重新核对');return null;}
          ms=r?.ms;label=r?.label;
          if(!Number.isFinite(j.cutMs)||j.cutMs<=0||(!(Number.isFinite(ms)&&ms>=0)&&!(ms===null&&Number.isFinite(r?.checkedMs)&&r.checkedMs>=j.cutMs))){
            await pauseJob(j,'本次预测未能确认重抽阈值内的捕获结果，请重新核对');return null;
          }
          retry=ms===null||ms>j.cutMs;if(j.preciseK!==undefined&&!rules?.precisePlan?.(j,s,r,retry)){await pauseJob(j,'无法确认在指定 K 首次捕获，不自动继续或重抽');return null;}
          if(j.plan&&retry){await pauseJob(j,'同一标题存档已更新，复算未能确认原时间线，请重新核对');return null;}
          // 游戏时钟与设备时间可能有差异；不给临近活动/日界的预测自动返回授权。
          if(!retry&&Number.isFinite(r?.span)&&ms+RETURN_MARGIN>r.span){await pauseJob(j,'预计捕获临近活动或预测时段截止，无法留足结算余量；请手动核对');return null;}
          if(r?.sequence){fixedSequence=true;const q=rules?.sequencePlan(r,s,retry,RETURN_MARGIN);
            if(!q||q.error){await pauseJob(j,q?.error||'新版神兽投球序号待核实');return null;}sequenceAttempt=q.attempt;}
          due=retry?(sequenceAttempt?start+Math.max(20000,r.sequence.lastThrowMs+RETURN_MARGIN):countdownNow()+2500):start+Math.max(20000,ms+RETURN_MARGIN);
          if(!retry){
            job=j={...j,plan:{tick,key,ms,due,start,build,clockModel:PREDICTION_CLOCK_MODEL,...j.preciseK!==undefined?{preciseK:j.preciseK}:{},...fixedSequence?{fixedSequence:true}: {},throws:Number.isFinite(s.stats?.throws)?s.stats.throws:null,label:typeof label==='string'?label:null}};
            await persistBeforeAction();
          }
        }
        v.setPhase(retry?'等待下一轮':'预测倒计时');if(label)v.setInfo(label);
        const result=retry?(sequenceAttempt?'固定投球序列 · 等待实际投球结算':'超过重抽线，自动重抽'):'预计捕获 '+minutes(ms)+' · 已锁定时间线（预留30秒）';
        v.setDetail([
          ['追踪目标', j.name],
          [fixedSequence?'推进轮次':'重抽进度', (j.roll || 0) + '/' + j.limit],
          ['本次预测', ms!==null ? minutes(ms) : '未捕获'],
          [fixedSequence?'单轮等待':'重抽阈值', minutes(j.cutMs)],
        ]);
        const countdownLabel=result+' · '+new Date(due).toLocaleTimeString()+(retry&&!sequenceAttempt?' 自动重抽':' 自动继续');
        let missingAt = null,transitionAt=null;
        while (!cancelled && cfg.on&&executionAlive()) {
          if(keepPage()){v.setStatus(waitOffline);return null;}
          if(conflict()){await pauseConflict(j);return null;}
          const current = parse(read());
          if (!sameAccount(j, current)) throw Error('存档账号变化或无法读取');
          if (online()) return enterSettlement({...j,sequenceAttempt}, tick, retry&&pool.identity()===build, true);
          if(pool.identity()!==build){await pauseJob(j,'当前游戏构建已变化，请重新核对');return null;}
          if (!same(j, current)) throw Error('目标关卡或活动日期已变化，未点击继续');
          if (snapshotFingerprint(current)!==fingerprint) {
            if(j.plan&&current.lastTick!==tick){await pauseJob(j,'锁定预测的离线基准时间已改变，请重新核对');return null;}
            const rechecks = (j.rechecks || 0) + 1;
            if (rechecks > 3) await pauseJob(j, '存档持续变化，已保留扫荡；请稳定页面后重新核对');
            else {
              job = { ...j, phase: 'away', rechecks }; await saveJob();
              v.setPhase('等待重新预测');v.setStatus('存档内容已更新，正在重新预测；保留当前扫荡目标');
            }
            return null;
          }
          // Frontmost hit-testing is only needed when the countdown can actually click.
          const left=Math.max(0,due-countdownNow());
          const currentGo=left>0?button():actionButton();
          if (!currentGo) {
            missingAt ??= Date.now();
            if (Date.now() - missingAt >= 40000) {
              await pauseJob(j, '标题继续按钮暂不可用，扫荡已保留，请重新核对'); return null;
            }
            v.setPhase('等待继续按钮');v.setStatus('等待标题继续按钮恢复，保留当前预测与扫荡');
            await sleep(250); continue;
          }
          missingAt = null;
          if (left <= 0) {
            if(!transitionAllowed()){transitionAt??=Date.now();if(Date.now()-transitionAt>=15000){await pauseJob(j,'其他操作尚未完成，已保留预测，请重新核对');return null;}v.setPhase('等待游戏操作');v.setStatus('等待当前游戏操作完成后继续');await sleep(250);continue;}
            if(!await stillCurrent(j))return null;
            if(conflict()){await pauseConflict(j);return null;}
            await enterSettlement({...j,attemptKey:key,attemptBuild:build,sequenceAttempt},tick,retry);
            if (cancelled || !cfg.on||!executionAlive()) return null;
            if(conflict()){await pauseConflict(job);return null;}
            if (pool.identity()!==build||snapshotFingerprint(parse(read()))!==fingerprint || !actionButton()||!transitionAllowed()) {
              job = { ...j, phase: 'away' }; await saveJob(); return null;
            }
            job = { ...job, continueIssued: true };
            await persistBeforeAction();
            if(conflict()){await pauseConflict(job);return null;}
            if(!await stillCurrent(job))return null;
            if(conflict()){await pauseConflict(job);return null;}
            if (!cfg.on || stopped || !executionAlive()||pool.identity()!==build||snapshotFingerprint(parse(read()))!==fingerprint || !actionButton()||!transitionAllowed()) return job;
            v.setPhase('核对实际捕获');v.setStatus('已请求继续，正在核对入包');
            actionButton()?.click();
            return job;
          }
          v.setPhase(retry?'等待下一轮':'预测倒计时');v.countdown(left,Math.max(1,due-start),countdownLabel);
          await sleep(1000);
        }
        return null;
      };
      return await root.navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
        try{return await run(lock);}catch(e){if(!cancelled&&lock)await recoverLocked(j,e);return null;}
      });
    } catch(e){
      if(!cancelled){v.setError(e?.message||String(e));v.setStatus('任务读取/互斥未确认，未执行操作');}return null;
    } finally {
      if (cancelCurrent === cancel) cancelCurrent = null;
    }
  }
  async function settle(j) {
    if (!root.navigator?.locks?.request) {
      ensureView().setStatus('浏览器暂不支持任务互斥，保留结算任务等待手动核对'); return;
    }
    // 跨标签页同时恢复时，只有持有原生互斥且仍是同一持久任务的页面可执行交接。
    await root.navigator.locks.request(LOCK, { ifAvailable: true }, async lock => {
      if (!lock) { ensureView().setStatus('另一页面正在核对捕获，等待任务交接'); return; }
      const live=await storageGet([JOB_KEY,CFG_KEY,BLOCK_KEY]);applyCfg(live[CFG_KEY],live[JOB_KEY]);if(!cfg.on||live[BLOCK_KEY])return;
      const saved=live[JOB_KEY];
      if(saved?.target?.kind==='raid')saved.id=+saved.target.id;
      if(storageJSON(saved)!==storageJSON(j))return;
      if(conflict()||j.conflict){await pauseConflict(j);return;}
      const current = parse(read());if(j.preciseK!==undefined&&j.phase==='settle'&&j.continueIssued===false&&actionButton()&&(!rules?.preciseStart?.(j,current)||j.plan?.preciseK!==j.preciseK)){await pauseJob(j,'指定 K 的待结算记录已变化，不重发继续');return;}
      if (j.phase === 'settle' && j.continueIssued === false && actionButton() &&
          (j.preciseK===undefined||rules?.preciseStart?.(j,current)&&j.plan?.preciseK===j.preciseK) && same(j, current) && !captureProof(j, current) && !visibleAny('.cl-modal')) {
        if(!transitionAllowed()){ensureView().setStatus('等待当前游戏操作完成后继续');return;}
        const expected=j.attemptKey||j.plan?.key,pool=root.PCG_RAID_POOL;
        if(!expected||!j.attemptBuild||j.attemptBuild!==await pool.verify()){if(await stillCurrent(j))await pauseJob(j,'待结算游戏构建无法核实，请重新核对');return;}
        if(!await stillCurrent(j)||conflict()||!executionAlive()||snapshotKey(parse(read()))!==snapshotKey(current)||pool.identity()!==j.attemptBuild)return;
        if(expected&&expected!==snapshotKey(current)){await pauseJob(j,'待结算存档已改变，请重新核对');return;}
        job = j = { ...j, continueIssued: true };
        await persistBeforeAction();
        if(conflict()){await pauseConflict(j);return;}
        if(!await stillCurrent(j))return;
        if(conflict()){await pauseConflict(j);return;}
        const latest=parse(read());
        if(cfg.on&&!stopped&&executionAlive()&&pool.identity()===j.attemptBuild&&transitionAllowed()&&same(j,latest)&&(!expected||expected===snapshotKey(latest)))actionButton()?.click();
      }
      await settleCore(j);
    });
  }
  async function settleCore(j) {
    const v = ensureView();v.setConflictMode(false);
    v.setSub(j.name);v.setPhase('核对实际捕获');v.setError(null);v.setInfo(null);v.setDetail(null);v.showResume(null);
    v.showStop(true, stopHandler());
    setHold(true);
    const update = async (phase, reason) => {
      if (j.phase !== phase || j.error !== (reason || null)) {
        job = { ...j, phase, error: reason || null }; await saveJob();
      }
      v.setStatus(reason || '等待游戏完成原生结算…');
      v.showResume(() => root.PCG_OFFLINE_AUTO_V2_API.tick());
    };
    if(!cfg.on||stopped)return;
    if(conflict()||j.conflict){await pauseConflict(j);return;}
    const s = parse(read());
    if (!sameAccount(j, s)) { await update(j.phase === 'confirmed' ? 'confirmed' : 'settle', '存档账号或地区变化，已保留任务；等待原账号返回'); return; }
    if (!Number.isFinite(j.tick)) { await update('settle', '缺少离线前存档时间，任务已保留，请核对游戏'); return; }
    const proof = captureProof(j, s);
    if (proof) {
      // 先保存确认阶段，不因手机后台挂起/页面刷新重复推进队列。
      if (j.phase !== 'confirmed') {
        job = j = { ...j, phase: 'confirmed', error: null };
        await persistBeforeAction();
      }
      if(conflict()){await pauseConflict(j);return;}
      if(!receiptMatches(j.target,s))await persistReceipt(j);
      v.setPhase('实际捕获已确认');v.setStatus(j.name + ' · 已核实捕获，等待游戏页面就绪…');
      v.setDetail([['追踪目标', j.name], [j.sequenceAttempt||j.plan?.fixedSequence?'推进轮次':'重抽次数', String(j.roll || 0)], ['结果', '已捕获']]);
      if (!stableGame()) {
        const ok = !root.document.hidden && !conflict()&&!visibleAny('.cu-veil:not(.cu-launch)')&&recapButton();
        if (ok) {
          if(!keepPage()&&executionAlive())ok.click();
          // 原生信息卡同步关闭；让它的 Promise 回调/下一张弹窗先运行。
          await Promise.resolve();
        }
        if (!stableGame()) {
          v.setStatus(syncBusy()?'已捕获 · 游戏正在同步存档，完成后继续':'已捕获 · 等待游戏结算页面就绪'); return;
        }
      }
      if(conflict()){await pauseConflict(j);return;}
      if (!cfg.on || stopped || !captureProof(j, parse(read()))) return;
      // 顺序：持久成功回执 -> 幂等队列交接 -> 清除原任务。中间刷新只会重核交接，
      // 不再次点击继续、不重新抓捕已成功的目标。
      if(conflict()){await pauseConflict(j);return;}
      if (!cfg.on || stopped || pageLeaving) return;
      if (j.sweepToken) {
        const api = root.PCG_LEGEND_SWEEP_API;
        const committed = await api?.captured(j);
        if (!committed && !await api?.captureCommitted?.(j)) {
          v.setStatus('已捕获 · 等待本次扫荡进度确认，保留当前任务'); return;
        }
      } else if (root.PCG_LEGEND_SWEEP_API?.captured) await root.PCG_LEGEND_SWEEP_API.captured(j);
      if (!cfg.on || stopped || pageLeaving) return;
      await clearJob(); setHold(false); v.close(); settledWake = true; return;
    }
    if (j.phase === 'confirmed' || receiptMatches(j.target, s)) {
      await update('confirmed', '原捕获记录暂不可核对，保留扫荡进度，等待原账号存档'); return;
    }
    if (!stableGame() || !(s.lastTick > j.tick)) {
      const ok = !root.document.hidden && !conflict()&&!visibleAny('.cu-veil:not(.cu-launch)')&&s.lastTick > j.tick && recapButton();
      if (ok) {
        // 在线欢迎小结只证明离线过程已返回；总投球增加并非目标捕获失败的证据。
        // 原生仍处于同一场神兽战时必须保留锁定的预计捕获，不自动重新离线。
        if(!keepPage()&&executionAlive())ok.click();
      }
      if (j.unchangedAt) { job = { ...j, unchangedAt: null }; await saveJob(); }
      const elapsed = Date.now() - (j.at || j.tick);
      v.setStatus(j.enteredEarly?'检测到提前进入游戏；请关闭其他自动继续脚本，正在核对捕获结果':root.document.hidden ? '等待返回游戏，恢复后自动核对捕获结果' :
        button() && j.continueIssued !== false ? '请手动点击游戏继续；旧结算任务已保留，不自动重复点击' :
        elapsed >= 90000 ? '尚未收到新的原生结算存档，任务已保留，请返回游戏或关闭结算弹窗' :
          syncBusy()?'游戏正在同步存档，完成后自动核对':'等待游戏保存捕获结果…');
      if (elapsed >= 90000) v.showResume(() => root.PCG_OFFLINE_AUTO_V2_API.tick());
      return;
    }
    // 新存档仍处于同一确切战斗且没有赢/结束标记，才可按原授权重抽。
    if (same(j, s) && (j.target?.kind !== 'zone' || !s.adv?.zone?.won)) {
      // 原生结算存档可能先保存战斗再保存捕获；连续稳定至少 3 秒才判为未捕获。
      if (!j.unchangedAt) {
        job = { ...j, unchangedAt: Date.now() }; await saveJob();
        v.setPhase('仍在原捕获战');v.setStatus('目标仍在战斗中，等待游戏确认本次捕获结果…'); return;
      }
      if (Date.now() - j.unchangedAt < 3000) return;if(j.preciseK!==undefined){await pauseJob(j,'未核实指定 K 的首次捕获，保留原任务，不自动推进');return;}
      // 旧版本可能留下 finalMiss:true；它不是原生失败凭据，不能把锁定返回升级为重抽。
      // 仅预测阶段已经决定重抽的任务才拥有自动离开授权；锁定返回保持原战斗并继续核对。
      if (j.returnPhase !== 'retry') {
        await pauseJob(j,j.enteredEarly?'检测到提前进入游戏；请关闭其他自动继续脚本，再重新核对并继续':'目标仍在战斗，尚未核实捕获；保留当前战斗并等待游戏完成'+((j.roll||0)>=j.limit?'；重抽上限 '+j.limit+' 次已用完':'，确认失败后可手动重新核对'));return;
      }
      if(j.sequenceAttempt&&!rules?.sequenceAdvanced(j.sequenceAttempt,s)){await pauseJob(j,'新版固定投球序号未确认推进，保留当前目标；不会重复刷新');return;}
      if ((j.roll || 0) >= j.limit) {
        const n=nativeStatus(),scope=rawScope(s),proofJob={...j,roll:0,limit:1};
        const terminal=!!(rules?.restartableMega(proofJob,s,n,scope)||rules?.restartableChroma(proofJob,s,n,scope)||rules?.terminalNormal(proofJob,s,n,scope));
        await failJob(j, (j.sequenceAttempt?'已达到推进轮次上限 ':'已达到重抽上限 ') + j.limit + ' 次仍未捕获，已停止',terminal); return;
      }
      if (!cfg.on || stopped || !same(j, parse(read())) || !stableGame()) return;
      v.setPhase('仍在原捕获战');v.setStatus(j.name + (j.sequenceAttempt?' · 已确认投球进度，继续推进 ':' · 上线未捕获，重抽 ') + (j.roll || 0) + '/' + j.limit + '…');
      await leave(j); return;
    }
    await update('settle', '目标战斗已退出，但未核实确切捕获记录；任务与扫荡进度已保留，不会重复操作');
  }
  const refreshNeeded=()=>!stateLoaded||stateDirty||Date.now()-stateReadAt>=(cfg.on?15000:hasStorageEvents?60000:15000);
  async function tick(background=false,recheckBusy=true) {
    if(busy||root.PCG_BOSS_PAD_ACTIVE===true)return;
    if(!background||refreshNeeded()){
      await loadState();
      // 本轮读配置时刚看到无目标，只跳过空闲轮次；有目标的执行仍须重新读取存档。
      if(background&&cfg.on&&!job&&!view&&holdValue!==true&&parsedSnapshot&&!target(parsedSnapshot))return;
    }
    if(job&&!ownsOldJob(job)){if(holdValue===true)setHold(false);ensureView().setStatus('账号或地区变化，原任务已保留；请回到原账号核对');return;}
    if(job&&!cfg.on&&!mayClean){ensureView().setStatus('原任务已保留，当前授权需重新核对');return;}
    if(!cfg.on&&job?.stoppedPending&&!view)return;
    // 严格模式未发的离开/继续不能抢主游戏；已经发出的只交给结算回读。
    if(cfg.on && keepPage() && !uncertain && (!job || (job.phase==='away' || job.phase==='settle' && job.continueIssued===false))){
      if(holdValue===true)setHold(false);
      if(job)ensureView().setStatus(waitOffline);
      return;
    }
    if(!coordRequired)return tickCore();
    const s=parse(read());
    if(job&&(!sameAccount(job,s)||!samePage(job))){
      if(cfg.on){const v=ensureView();v.setStatus('其他账号或游戏入口有未决离线任务，保留原记录');}else view?.close();
      setHold(false);return;
    }
    if(!job&&(!cfg.on||!s?.trainer||button()||!online()||!target(s)||alreadyFinished(target(s),s)))return tickCore();
    return withExecution(s,async()=>{
      await loadState();const fresh=parse(read());
      if(!executionAlive()||job&&(!sameAccount(job,fresh)||!samePage(job)))return;
      // 跨镜像也不能在扫荡尚未进入确切目标时从旧存档抢先离线。
      if(!job&&cfg.on){const q=(await storageGet('pcg.legendSweepQueue.v1'))['pcg.legendSweepQueue.v1'];
        if(q?.v===1&&['ready','preparing','entering','waiting'].includes(q.phase)){
          const item=q.list?.[q.index],t=target(fresh),belongs=q.owner===root.PCG_BERRIES?.scope(fresh)&&q.url===root.location.origin+root.location.pathname;
          if(!belongs||!['entering','waiting'].includes(q.phase)||!item||t?.kind!=='zone'||+item.id!==+t.id||+item.foe!==+(t.foe||t.id)||!!item.chroma!==!!t.chroma||!!(item.megaZone&&!item.chroma)!==!!t.mega)return;
        }
      }
      await tickCore();
    },recheckBusy);
  }
  async function tickCore(){
    if (!cfg.on) {
      const owned = !!job || !!view;
      if (job) await stopJournal();
      if (view) view.close();
      if (owned) setHold(false);
      return;
    }
    if (root.PCG_UPDATE_UI?.riskAccepted?.()===false) return;
    if(job&&job.phase!=='failed')setHold(true);
    if(uncertain){const v=ensureView();v.setError(uncertain.reason);v.setStatus('任务存储未能确认，已暂停；关闭后重新启用');v.showStop(true,stopHandler());return;}
    if(job&&(conflict()||job.conflict)){await observeConflict();return;}
    if (job?.phase === 'recheck') {
      const loaded = parse(read());
      if (online() && sameAccount(job, loaded) && captureProof(job, loaded)) {
        busy = true;
        try {
          let next;const expected=job;
          await root.navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
            if(!lock)return;await loadState();const s=parse(read());
            if(cfg.on&&job&&!uncertain&&storageJSON(job)===storageJSON(expected)&&!conflict()&&captureProof(job,s))next=await enterSettlement(job,job.plan?.tick??job.tick??job.at,false,true);
          });
          if(next)await settle(next);
        }
        finally { busy = false; }
      } else await pauseJob(job, job.error);
      return;
    }
    if (job?.phase === 'failed' && sentOrUnknown(job)) {
      await stopJournal();await pauseJob(job,job.error);return;
    }
    if (job?.phase === 'failed') {
      stopped = true;setHold(false);
      const v = ensureView(); v.setSub(job.name);v.setPhase('已停止');v.setError(job.error);
      v.setStatus('全自动已停止，请手动继续游戏；关闭后重新开启可重试。');
      v.showStop(true, stopHandler());
      return;
    }
    if (stopped) return;
    if (root.PCG_LEGEND_SWEEP_API?.preparing) return;
    if (job) {
      busy = true;
      stopped = false;
      try {
        if (job.phase === 'settle' || job.phase === 'return' || job.phase === 'confirmed') {
          await settle(job);
        } else {
          const r = await wait(job);
          if (r) await settle(r);
        }
      } finally { busy = false; }
      return;
    }

    if (!job) {
      if(keepPage())return;
      const s=parse(read());if(!s||!s.trainer||cfg.scope!==rawScope(s)){stateDirty=true;return;}
      // 标题存档仍保留战斗，只能恢复已有任务，不能据它再次离开刷新。
      if (button() || root.document.querySelector('.title-fx,.sleep-fx') ||
        !root.document.querySelector('button[data-screen].active,#screen-adventure.active')) return;
      const t = target(s);
      if (!t || alreadyFinished(t,s)) {
        if(view)view.close();if(holdValue===true)setHold(false);return;
      }
      const z = s.adv?.zone;
      const capId = t.kind === 'raid' ? +t.id : +(z && z.id);
      const foe = +(t.foe || (z && z.foe) || t.id);
      const j = { id: capId, name: targetLabel(t, foe), owner: owner(s), side: side(s), url: root.location.href, cutMs: cfg.cutMs, limit: cfg.limit, roll: 0, target: t, normal: !!t.normal, mega: !!t.mega, foe: foe };
      busy = true;
      try {
        if(!root.navigator?.locks?.request){ensureView().setStatus('浏览器暂不支持任务互斥，请手动操作');return;}
        await root.navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
          if(!lock)return;await loadState();
          const current=parse(read());
          if(!cfg.on||job||uncertain||!same(j,current)||j.normal&&!target(current)||alreadyFinished(j.target,current))return;
          if(conflict()){await pauseConflict(null,false);return;}
          if(!stableGame())return;
          try{await leave(j);}catch(e){await recoverLocked(j,e);}
        });
      }
      finally { busy = false; }
    }
  }

  root.PCG_OFFLINE_AUTO_V2_API = {
    tick: async (background=false) => {
      if (ticking || pageLeaving) return;
      ticking = true;
      try { await tick(background); }
      catch (error) {
        stateDirty=true;const panel = ensureView();
        panel.setStatus('本轮自动抓取待核实，保留原任务，稍后检查；未确认动作不会重复');
        panel.setError(error.message || String(error));
      } finally {
        ticking = false;refreshFastTimer();
        if (settledWake) {
          settledWake = false;
          // 持久队列交接和任务清理已完成、锁已释放，立即唤醒下一只。
          try { root.dispatchEvent(new CustomEvent('pcg-offline-capture-settled')); } catch {}
        }
      }
    },
    ownsExecution,get busy() { return busy || !!(cfg.on && job && ['settle','return','confirmed','recheck'].includes(job.phase)); },
    get cfg() { return cfg; },
    todaySummary(save){if(!cfg.on||!job||job.owner!==owner(save)||job.side!==side(save))return null;const needsReview=job.conflict===true||['recheck','failed'].includes(job.phase)&&typeof job.error==='string'&&!!job.error;return {active:true,phase:job.phase,name:String(job.name||'').slice(0,60),id:Number.isSafeInteger(job.foe)?job.foe:null,attempt:Number.isSafeInteger(job.roll)&&job.roll>=0?job.roll:null,limit:Number.isSafeInteger(job.limit)&&job.limit>=0?job.limit:null,cutMs:Number.isFinite(job.cutMs)&&job.cutMs>0?job.cutMs:null,returnAt:job.phase==='away'&&job.plan?.clockModel===PREDICTION_CLOCK_MODEL&&job.plan?.build&&job.plan.build===root.PCG_RAID_POOL?.identity?.()&&Number.isFinite(job.plan.due)?job.plan.due:null,needsReview,reason:needsReview?String(job.conflict?'游戏存档冲突，等待手动处理':job.error||'离线任务待核实').slice(0,120):''};},
    readPreferences:s=>preferences.readPreferences(s),
    configure:(p,s)=>preferences.configure(p,s),
    async setOn(value,p,expected=currentScope()) {
      if(!expected||expected!==currentScope())throw Error('账号或地区背包已变化，请重新读取当前设置');
      if(!value){stopped=true;cancelContention();cancelCurrent?.();view?.setStatus('正在停止自动抓取…');}
      cfg=await preferences.change(value,p,expected);stateDirty=true;stateRevision++;
      if(!value){
        try{await root.PCG_LEGEND_SWEEP_API?.stop();}catch{/* 全局停止配置已确认；保留无法安全清理的旧扫荡授权。 */}
        const clear=async()=>{await loadJob();if(!currentScope()||currentScope()!==expected||job&&!ownsOldJob(job))return;await stopJournal();if(job?.stoppedPending||uncertain&&uncertain.scope!==expected)return;uncertain=null;await storageSet({[BLOCK_KEY]:null});};
        if(!coordRequired)await clear();else if(!coordinate?.busy)await withExecution(parse(read()),clear);
        setHold(false);view?.close();refreshFastTimer();return cfg;
      }
      stopped=false;await loadJob();if(job?.phase==='failed'&&ownsOldJob(job)&&!sentOrUnknown(job)){if(!coordRequired)await clearJob();else if(sameAccount(job,parse(read()))&&samePage(job))await withExecution(parse(read()),async()=>{await loadJob();if(job?.phase==='failed'&&sameAccount(job,parse(read()))&&!sentOrUnknown(job))await clearJob();});}
      return cfg;
    }
  };
  function refreshFastTimer(){
    const needed=!!(cfg.on&&job&&!job.conflict&&!uncertain&&!root.document.hidden&&['settle','return','confirmed'].includes(job.phase));
    if(needed&&!fastActive){fastActive=true;fastTimer=root.setInterval(()=>{
      if(fastActive&&!ticking&&!busy&&!root.document.hidden&&job&&!job.conflict&&!uncertain&&['settle','return','confirmed'].includes(job.phase)&&read()!==parsedRaw)root.PCG_OFFLINE_AUTO_V2_API.tick(true);
    },250);}
    else if(!needed&&fastActive){fastActive=false;root.clearInterval?.(fastTimer);fastTimer=null;}
  }
  const wake = () => { refreshFastTimer();if (!root.document.hidden&&(!stateLoaded||stateDirty||cfg.on||job)) root.PCG_OFFLINE_AUTO_V2_API.tick(true); };
  root.document?.addEventListener?.('visibilitychange', wake);
  root.addEventListener?.('focus', wake);
  root.addEventListener?.('pageshow', () => { pageLeaving = false; wake(); });
  root.addEventListener?.('storage', e => { if (e.key === SAVE_KEY) wake(); });
  root.chrome?.storage?.onChanged?.addListener?.((changes,area)=>{
    if(area!=='local')return;
    if(![CFG_KEY,JOB_KEY,DONE_KEY,BLOCK_KEY,'pcg.legendSweepQueue.v1',rules?.key(prefsScope)].some(k=>k&&Object.hasOwn(changes,k)))return;
    stateDirty=true;stateRevision++;
    if(changes[CFG_KEY])applyCfg(changes[CFG_KEY].newValue,changes[JOB_KEY]?.newValue??job);
    if(changes[CFG_KEY]&&!cfg.on||changes[JOB_KEY]&&changes[JOB_KEY].newValue==null){
      if(changes[CFG_KEY]&&!cfg.on)cancelContention();
      cancelCurrent?.();
    }
    wake();
  });
  // 普通监测仍为 1 秒；只有正在确认捕获时用短周期，后台不额外轮询。
  root.setInterval(()=>{
    if(ticking||busy||pageLeaving)return;
    if(stateLoaded&&!stateDirty&&!cfg.on&&!job&&!view&&!refreshNeeded())return;
    if(stateLoaded&&!stateDirty&&cfg.on&&!job){if(root.document.hidden||Date.now()-idleAt<2000)return;idleAt=Date.now();}
    root.PCG_OFFLINE_AUTO_V2_API.tick(true);
  },1000);
})(typeof window !== 'undefined' ? window : globalThis);
