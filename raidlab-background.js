// 全扩展只有一个运行中的模拟宿主；旧宿主确认退出后才能开新标签。
(function(){
  'use strict';
  const game=/^https:\/\/(?:pokecatch-online\.app|pokecatch-online\.netlify\.app|pokecatch-online\.pages\.dev)(?:\/|$)/;
  const own=chrome.runtime.getURL('raidlab-page.html'), offscreenUrl=chrome.runtime.getURL('raidlab-offscreen.html'), key='pcg.raidHost.lease.v1';
  const commands=new Set(['init','away','sweepBox','sweepVerify','catchableList','catchStage','verifyAway','bossForecast','nurserySupport']);
  const tokenValid=t=>/^(?:elite|raid):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(t||'');
  const fromUrl=url=>typeof url==='string'&&url.startsWith(own+'#')&&tokenValid(url.slice(own.length+1))?url.slice(own.length+1):null;
  const sessionStore=chrome.storage?.session;
  // getContexts 提供 documentId 的严格来源证明；不具备此能力的浏览器沿用安全单标签。
  const contextApi=typeof chrome.runtime.getContexts==='function';
  const canOffscreen=typeof chrome.offscreen?.createDocument==='function'&&typeof chrome.offscreen?.closeDocument==='function'&&contextApi;
  let offscreenUnavailable=false;
  const unsupported=e=>/not supported|not implemented|unavailable|unsupported|not available|not a function/i.test(String(e?.message||e));
  let active=null,waiting=null,starting=false,cleanupTimer=null;
  let lease=null, cleanupFlight=null, offscreenClosing=null;
  const gone=e=>/no tab with id|invalid tab id|tab not found|invalid tab ID/i.test(String(e?.message||e));
  const disconnect=port=>{try{port?.disconnect();}catch{}};
  const tell=(port,message)=>{try{port?.postMessage(message);}catch{}};
  const issue=(port,reason)=>{if(port?.name==='pcg-raid-client')tell(port,{hostError:reason});};
  async function persist(value){
    lease=value;
    if(value)await sessionStore?.set({[key]:value});
    else await sessionStore?.remove(key);
  }
  async function contexts(){
    if(!chrome.runtime.getContexts)return [];
    try{return await chrome.runtime.getContexts({contextTypes:['TAB']})||[];}catch{return [];}
  }
  function bounded(p,label,ms=8000){
    let timer;
    return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+'超时')),ms);})]).finally(()=>clearTimeout(timer));
  }
  async function offscreenContexts(){
    if(!contextApi)throw Error('离屏上下文核验不可用');
    const all=await bounded(chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']}),'离屏核验');
    if(!Array.isArray(all))throw Error('无法核实离屏文档');
    return all;
  }
  function ownOffscreen(c){
    return c?.contextType==='OFFSCREEN_DOCUMENT'&&c.documentUrl===offscreenUrl;
  }
  async function closeOffscreen(expected,s){
    if(!canOffscreen)return false;
    try{
      const all=await offscreenContexts();
      const ownsCurrent=s&&active===s&&s.kind==='offscreen'&&s.nativeCreate?.succeeded===true&&lease?.token===s.token;
      // Some compatible browsers omit optional documentUrl/documentId. Only a
      // successful current creation after an empty inventory, with its lease
      // still active and the sole current offscreen context, can close that case.
      const missingUrl=ownsCurrent&&all.length===1&&all[0]?.contextType==='OFFSCREEN_DOCUMENT'&&(!all[0].documentUrl||all[0].documentUrl===offscreenUrl)&&(!expected||!all[0].documentId||expected===all[0].documentId);
      const owned=missingUrl?all:all.filter(ownOffscreen);
      const absent=list=>ownsCurrent?list.length===0:!list.some(c=>c.documentUrl===offscreenUrl);
      if(offscreenClosing){
        // 关闭调用超时不代表底层操作结束，不能再次发关闭请求或新建文档。
        if(!offscreenClosing.settled)return false;
        offscreenClosing=null;
      }
      if(!owned.length)return absent(all);
      if(owned.length!==1||(expected&&owned[0].documentId!==expected&&!missingUrl))return false;
      const state={settled:false};offscreenClosing=state;
      const operation=Promise.resolve().then(()=>chrome.offscreen.closeDocument()).finally(()=>{state.settled=true;});
      try{await bounded(operation,'离屏关闭');}
      catch{
        if(!state.settled)return false;
        offscreenClosing=null;
        return absent(await offscreenContexts());
      }
      offscreenClosing=null;
      return absent(await offscreenContexts());
    }catch{return false;}
  }
  function validOffscreenSender(sender){
    return sender?.id===chrome.runtime.id&&sender.url===offscreenUrl&&
      (sender.frameId===undefined||sender.frameId===0||sender.frameId===-1)&&(!sender.tab||sender.tab.id===-1)&&typeof sender.documentId==='string'&&!!sender.documentId;
  }
  async function verifiedOffscreen(sender){
    if(!validOffscreenSender(sender)||!canOffscreen)return false;
    return (await offscreenContexts()).some(c=>c.contextType==='OFFSCREEN_DOCUMENT'&&c.documentId===sender.documentId&&(!c.documentUrl||c.documentUrl===offscreenUrl));
  }
  async function inventory(){
    const found=new Map();
    let listed=[];try{listed=await chrome.tabs.query?.({})||[];}catch{/* 移动端可能不提供枚举权限。 */}
    for(const t of listed){
      const token=fromUrl(t.pendingUrl||t.url);
      if(Number.isInteger(t.id)&&token)found.set(t.id,token);
    }
    for(const c of await contexts()){
      const token=fromUrl(c.documentUrl);
      if(Number.isInteger(c.tabId)&&token)found.set(c.tabId,token);
    }
    return found;
  }
  async function remove(tabId,token){
    if(!Number.isInteger(tabId)||!tokenValid(token))return true;
    try{
      const t=await chrome.tabs.get(tabId),url=own+'#'+token;
      // 页已被用户跳转到普通页面：无论旧 lease 如何，绝不能关闭它。
      if(t.pendingUrl&&t.pendingUrl!==url)return true;
      if(t.url&&t.url!==url&&!t.pendingUrl&&t.url!=='about:blank'&&t.status!=='loading')return true;
      const exact=t.pendingUrl===url||t.url===url||
        (await contexts()).some(c=>c.tabId===tabId&&c.documentUrl===url);
      if(!exact)return false; // URL 权限缺失或尚未加载，不猜 ID，不放行下一次创建。
      await chrome.tabs.remove(tabId);
      return true;
    }catch(e){
      if(gone(e))return true;
      // 某些浏览器错误文案本地化；tab ID 不需要 URL 权限，可据完整列表证明已消失。
      try{const all=await chrome.tabs.query?.({});if(Array.isArray(all)&&!all.some(t=>t.id===tabId))return true;}catch{}
      return false;
    }
  }
  // MV3 每次启动先清理本扩展精确的、没有活跃绑定的旧宿主。
  // URL/token 必须匹配；扩展页面、普通游戏、用户标签都不会误关。
  async function clearOrphans(){
    try{
      if(offscreenClosing&&!offscreenClosing.settled)return false;
      if(sessionStore?.get)lease=(await sessionStore.get(key))?.[key]||lease;
      const tabs=await inventory();
      let offscreen=[];
      if(contextApi&&(!offscreenUnavailable||lease?.kind==='offscreen')){
        try{offscreen=await offscreenContexts();}
        catch(e){if((canOffscreen&&!unsupported(e))||lease?.kind==='offscreen')return false;offscreenUnavailable=true;}
      }
      if(offscreen.some(c=>c.documentUrl===offscreenUrl)&&!await closeOffscreen())return false;
      if(lease?.kind==='offscreen'&&!contextApi)return false;
      if(lease&&Number.isInteger(lease.tab)&&tokenValid(lease.token)&&!tabs.has(lease.tab))tabs.set(lease.tab,lease.token);
      // 若上一次工作进程死在 tabs.create 中途，留出短暂的发现窗口；迟到的页面亦会自行关闭。
      if(lease?.tab===null&&tokenValid(lease.token)&&Date.now()-Number(lease.createdAt)<5000&&
        !Array.from(tabs.values()).includes(lease.token)&&!offscreen.some(c=>c.documentUrl===offscreenUrl))return false;
      for(const [id,token] of tabs)if(!await remove(id,token))return false;
      await persist(null);return true;
    }catch{return false;}
  }
  // 启动/空闲清理/新任务共用一次清理航班；新文档绝不会与旧清理并发。
  function cleanupOrphans(){
    if(active)return Promise.resolve(false);
    if(!cleanupFlight)cleanupFlight=clearOrphans().finally(()=>{cleanupFlight=null;});
    return cleanupFlight;
  }
  const boot=cleanupOrphans();
  let idleRetries=0;
  boot.then(ok=>{if(!ok)later(reapIdle);});
  function reapIdle(){
    if(active||starting)return;
    if(waiting){startNext();return;}
    cleanupOrphans().then(ok=>{if(!ok&&++idleRetries<15)later(reapIdle);});
  }
  function later(fn){if(cleanupTimer!==null)return;cleanupTimer=setTimeout(()=>{cleanupTimer=null;fn();},1000);}
  function enqueue(port,owner){
    if(waiting){issue(port,'已有模拟任务在排队，请稍后重试');disconnect(port);return;}
    const w={port,owner,dead:false,timer:null};
    waiting=w;
    w.timer=setTimeout(()=>{if(waiting===w){waiting=null;w.dead=true;issue(port,'等待旧模拟宿主退出超时，未开始本次模拟');disconnect(port);}},15000);
    port.onDisconnect.addListener(()=>{w.dead=true;if(waiting===w){waiting=null;clearTimeout(w.timer);}});
    startNext();
  }
  async function startNext(){
    if(active||starting||!waiting)return;
    starting=true;
    try{
      await boot;
      if(!await cleanupOrphans()){later(startNext);return;}
      const w=waiting;
      if(!w||w.dead)return;
      waiting=null;clearTimeout(w.timer);
      const {port}=w,token=(port.name==='pcg-elite-client'?'elite:':'raid:')+crypto.randomUUID();
      const s={client:port,host:null,owner:w.owner,token,tab:null,kind:null,documentId:null,ready:false,closed:false,create:null,switching:null,sent:false,close:null,readyTimer:null,handshakeTimer:null};
      active=s;
      function close(reason){
        if(s.closed)return;
        s.closed=true;
        if(typeof reason==='string')issue(port,reason);
        clearTimeout(s.readyTimer);clearTimeout(s.handshakeTimer);disconnect(s.host);disconnect(port);
        Promise.allSettled([s.create,s.switching]).then(()=>finish(s));
      }
      s.close=close;
      s.readyTimer=setTimeout(()=>{if(!s.ready)close('模拟宿主启动或握手超时，未发送模拟请求');},20000);
      port.onDisconnect.addListener(close);
      port.onMessage.addListener(d=>{
        if(d?.ping===true)return;
        if(s.closed||!s.ready||!s.host||!(token.startsWith('elite:')?d?.name==='elite'&&['list','run'].includes(d.op):commands.has(d?.name))||!Number.isSafeInteger(d.id)||typeof d.token!=='string')return;
        s.sent=true;try{s.host.postMessage(d);}catch{close('模拟请求传输中断，禁止自动重发');}
      });
      // 先落租约再创建，MV3 重启可找回已创建/正在创建的宿主。
      s.create=createHost(s);
      s.create.catch(e=>close('模拟宿主创建失败：'+String(e?.message||e).slice(0,200)));
    }finally{starting=false;}
  }
  async function createHost(s){
    if(canOffscreen&&!offscreenUnavailable){
      // 持久化离屏租约后再创建；即使 MV3 中途重启，也先清理旧离屏文档。
      const prior=await offscreenContexts();
      if(prior.length)throw Error('扩展已有其他离屏文档，暂不启动模拟');
      s.kind='offscreen';
      await persist({kind:s.kind,token:s.token,tab:null,createdAt:Date.now()});
      if(s.closed)return;
      try{
        const native={settled:false};s.nativeCreate=native;
        const operation=Promise.resolve().then(()=>chrome.offscreen.createDocument({
          url:'raidlab-offscreen.html',reasons:['IFRAME_SCRIPTING','WORKERS'],
          justification:'在扩展自己的隔离 iframe 中运行离线神兽模拟，不打开游戏标签页。'
        })).then(()=>{native.succeeded=true;}).finally(()=>{native.settled=true;});
        await bounded(operation,'离屏创建');
        // API success only proves the outer document loaded, not its engine/port handshake.
        if(!s.ready&&!s.closed)s.handshakeTimer=setTimeout(()=>fallback(s),6000);
        return;
      }catch(e){
        // 创建调用已明确结束且原生上下文证明不存在离屏文档，才允许一次安全回退。
        // 无论是平台不支持还是暂时创建失败，只要仍有文档或底层创建未结束，就绝不另开宿主。
        if(!s.nativeCreate?.settled|| (await offscreenContexts()).length)throw e;
        offscreenUnavailable=unsupported(e);
        // 如创建过程中端口已经关闭，finish 仍会清理租约。
      }
    }
    await createTab(s);
  }
  async function createTab(s){
    s.kind='tab';
    await persist({kind:s.kind,token:s.token,tab:null,createdAt:Date.now()});
    if(s.closed)return;
    const tab=await chrome.tabs.create({url:own+'#'+s.token,active:false});
    if(s.tab!==null&&s.tab!==tab.id){await remove(tab.id,s.token);throw Error('宿主标签不匹配');}
    s.tab=tab.id;
    await persist({kind:s.kind,token:s.token,tab:s.tab,createdAt:Date.now()});
  }
  // No payload has been released until the actual engine confirms readiness.
  // Keep the same client and lease while closing the failed hidden host. Never
  // reissue a simulation after a payload was dispatched, or create a tab while
  // the old document or create/close completion is still uncertain.
  function fallback(s){
    if(active!==s||s.closed||s.ready||s.sent||s.kind!=='offscreen'||s.switching)return;
    clearTimeout(s.handshakeTimer);clearTimeout(s.readyTimer);
    s.readyTimer=setTimeout(()=>{if(!s.ready)s.close('回退模拟宿主启动超时，未发送模拟请求');},28000);
    const host=s.host;s.host=null;
    s.switching=Promise.resolve().then(async()=>{
      disconnect(host);
      await s.create;
      if(s.closed||active!==s||s.kind!=='offscreen'||!s.nativeCreate?.settled)return;
      if(!await closeOffscreen(s.documentId,s))throw Error('旧离屏宿主尚未确认关闭');
      if(s.closed||active!==s)return;
      // Other extension functions may have opened an offscreen document meanwhile.
      // Do not interfere with an unknown document.
      if((await offscreenContexts()).length)throw Error('尚有离屏文档未退出');
      if(s.closed||active!==s)return;
      offscreenUnavailable=true;s.documentId=null;
      await createTab(s);
    });
    s.switching.catch(e=>s.close('模拟宿主回退失败：'+String(e?.message||e).slice(0,200)));
  }
  function bindPort(s,port,offscreen){
    s.host=port;
    port.onDisconnect.addListener(()=>{if(s.host!==port)return;if(offscreen&&!s.ready&&!s.sent){fallback(s);return;}s.close(s.sent?'模拟宿主计算连接中断，未自动重发':'模拟宿主握手连接中断');});
    let ready=!offscreen;
    function announce(){s.ready=true;clearTimeout(s.readyTimer);clearTimeout(s.handshakeTimer);s.client.postMessage({ready:true});}
    port.onMessage.addListener(d=>{
      if(s.closed||s.host!==port)return;
      try{
        if(!ready){if(d?.hostReady===s.token){ready=true;announce();}return;}
        // 不转发内部握手；模拟协议保持原样。
        if(d?.hostReady===undefined)s.client.postMessage(d);
      }catch{s.close();}
    });
    try{if(offscreen)port.postMessage({hostSetup:s.token});else announce();}
    catch{if(offscreen&&!s.sent&&!s.ready)fallback(s);else s.close();}
  }
  async function acceptOffscreen(port){
    const sender=port.sender,s=active;
    try{
      let verified=await verifiedOffscreen(sender);
      // connect 可能早于 createDocument 的初次页面装载完成，允许等这一轮创建后再核验一次。
      if(!verified&&s?.kind==='offscreen'&&!s.closed&&s.create){
        await s.create;
        verified=await verifiedOffscreen(sender);
      }
      if(!verified){disconnect(port);return;}
      if(active!==s||!s||s.kind!=='offscreen'||s.closed||s.host||s.switching){disconnect(port);return;}
      s.documentId=sender.documentId;
      bindPort(s,port,true);
    }catch{disconnect(port);}
  }
  async function finish(s){
    if(active!==s)return;
    if(s.kind==='offscreen'){
      if(s.nativeCreate&&!s.nativeCreate.settled){later(()=>finish(s));return;}
      if(!await closeOffscreen(s.documentId,s)){later(()=>finish(s));return;}
    }else if(!s.removed&&!await remove(s.tab,s.token)){later(()=>finish(s));return;}
    try{await persist(null);}catch{later(()=>finish(s));return;}
    active=null;startNext();
  }
  chrome.runtime.onConnect.addListener(port=>{
    const sender=port.sender;
    if(port.name==='pcg-raid-offscreen'){if(validOffscreenSender(sender))acceptOffscreen(port);else disconnect(port);return;}
    if(sender?.id!==chrome.runtime.id||sender.frameId!==0)return;
    if(['pcg-raid-client','pcg-elite-client'].includes(port.name)&&game.test(sender.url||'')&&Number.isInteger(sender.tab?.id)){
      enqueue(port,sender.tab.id);return;
    }
    if(port.name==='pcg-raid-host'&&fromUrl(sender.url)&&Number.isInteger(sender.tab?.id)){
      const token=fromUrl(sender.url),s=active;
      if(!s||s.kind!=='tab'||s.token!==token||s.closed||s.host||(s.tab!==null&&s.tab!==sender.tab.id)){
        // 已无绑定的旧宿主在自身断开时也会关闭。后台仅关闭已证明的自身 URL。
        disconnect(port);remove(sender.tab.id,token);return;
      }
      s.tab=sender.tab.id;
      bindPort(s,port,false);
    }
  });
  chrome.runtime.onMessage?.addListener((message,sender,reply)=>{
    if(message?.type!=='pcg-raid-offscreen-disconnected'||!validOffscreenSender(sender))return;
    // 断开消息可唤醒因休眠丢失租约的后台；不允许网页指定任意关闭目标。
    Promise.resolve().then(async()=>{
      if(!await verifiedOffscreen(sender))return false;
      if(active)return false; // 正常结束已由 finish 串行关闭；不要与新任务争用。
      await boot;return !active&&await cleanupOrphans();
    }).then(reply,()=>reply(false));
    return true;
  });
  chrome.tabs.onUpdated?.addListener((id,change)=>{
    if(active?.tab===id&&change.url&&change.url!==own+'#'+active.token&&change.url!=='about:blank')active.close();
  });
  chrome.tabs.onRemoved?.addListener(id=>{
    if(active&&(active.tab===id||active.owner===id)){if(active.tab===id)active.removed=true;active.close();}
    if(waiting?.owner===id)disconnect(waiting.port);
  });
})();
