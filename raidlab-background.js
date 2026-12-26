// 全扩展只有一个运行中的模拟宿主；旧宿主确认退出后才能开新标签。
(function(){
  'use strict';
  const game=/^https:\/\/(?:pokecatch-online\.app|pokecatch-online\.netlify\.app|pokecatch-online\.pages\.dev)(?:\/|$)/;
  const own=chrome.runtime.getURL('raidlab-page.html'), key='pcg.raidHost.lease.v1';
  const commands=new Set(['init','away','sweepBox','catchableList','catchStage','verifyAway']);
  const tokenValid=t=>/^(?:elite|raid):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(t||'');
  const fromUrl=url=>typeof url==='string'&&url.startsWith(own+'#')&&tokenValid(url.slice(own.length+1))?url.slice(own.length+1):null;
  const sessionStore=chrome.storage?.session;
  let active=null,waiting=null,starting=false,cleanupTimer=null;
  let lease=null;
  const gone=e=>/no tab with id|invalid tab id|tab not found|invalid tab ID/i.test(String(e?.message||e));
  const disconnect=port=>{try{port?.disconnect();}catch{}};
  async function persist(value){
    lease=value;
    if(value)await sessionStore?.set({[key]:value});
    else await sessionStore?.remove(key);
  }
  async function contexts(){
    if(!chrome.runtime.getContexts)return [];
    try{return await chrome.runtime.getContexts({contextTypes:['TAB']})||[];}catch{return [];}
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
      if(sessionStore?.get)lease=(await sessionStore.get(key))?.[key]||lease;
      const tabs=await inventory();
      if(lease&&Number.isInteger(lease.tab)&&tokenValid(lease.token)&&!tabs.has(lease.tab))tabs.set(lease.tab,lease.token);
      // 若上一次工作进程死在 tabs.create 中途，留出短暂的发现窗口；迟到的页面亦会自行关闭。
      if(lease?.tab===null&&tokenValid(lease.token)&&Date.now()-Number(lease.createdAt)<5000&&!Array.from(tabs.values()).includes(lease.token))return false;
      for(const [id,token] of tabs)if(!await remove(id,token))return false;
      await persist(null);return true;
    }catch{return false;}
  }
  const boot=clearOrphans();
  let idleRetries=0;
  boot.then(ok=>{if(!ok)later(reapIdle);});
  function reapIdle(){
    if(active||starting)return;
    if(waiting){startNext();return;}
    clearOrphans().then(ok=>{if(!ok&&++idleRetries<15)later(reapIdle);});
  }
  function later(fn){if(cleanupTimer!==null)return;cleanupTimer=setTimeout(()=>{cleanupTimer=null;fn();},1000);}
  function enqueue(port,owner){
    if(waiting){disconnect(port);return;}
    const w={port,owner,dead:false,timer:null};
    waiting=w;
    w.timer=setTimeout(()=>{if(waiting===w){waiting=null;w.dead=true;disconnect(port);}},15000);
    port.onDisconnect.addListener(()=>{w.dead=true;if(waiting===w){waiting=null;clearTimeout(w.timer);}});
    startNext();
  }
  async function startNext(){
    if(active||starting||!waiting)return;
    starting=true;
    try{
      await boot;
      if(!await clearOrphans()){later(startNext);return;}
      const w=waiting;
      if(!w||w.dead)return;
      waiting=null;clearTimeout(w.timer);
      const {port}=w,token=(port.name==='pcg-elite-client'?'elite:':'raid:')+crypto.randomUUID();
      const s={client:port,host:null,owner:w.owner,token,tab:null,closed:false,create:null,close:null};
      active=s;
      function close(){
        if(s.closed)return;
        s.closed=true;disconnect(s.host);disconnect(port);
        Promise.resolve(s.create).catch(()=>{}).then(()=>finish(s));
      }
      s.close=close;
      port.onDisconnect.addListener(close);
      port.onMessage.addListener(d=>{
        if(d?.ping===true)return;
        if(s.closed||!s.host||!(token.startsWith('elite:')?d?.name==='elite'&&['list','run'].includes(d.op):commands.has(d?.name))||!Number.isSafeInteger(d.id)||typeof d.token!=='string')return;
        try{s.host.postMessage(d);}catch{close();}
      });
      // 先落租约再创建，MV3 重启可找回已创建/正在创建的宿主。
      s.create=Promise.resolve().then(()=>persist({token,tab:null,createdAt:Date.now()})).then(()=>{
        if(s.closed)return null;
        return chrome.tabs.create({url:own+'#'+token,active:false});
      }).then(async tab=>{
        if(!tab)return;
        if(s.tab!==null&&s.tab!==tab.id){await remove(tab.id,token);throw Error('宿主标签不匹配');}
        s.tab=tab.id;await persist({token,tab:s.tab,createdAt:Date.now()});
      });
      s.create.catch(close);
    }finally{starting=false;}
  }
  async function finish(s){
    if(active!==s)return;
    if(!s.removed&&!await remove(s.tab,s.token)){later(()=>finish(s));return;}
    try{await persist(null);}catch{later(()=>finish(s));return;}
    active=null;startNext();
  }
  chrome.runtime.onConnect.addListener(port=>{
    const sender=port.sender;
    if(sender?.id!==chrome.runtime.id||sender.frameId!==0)return;
    if(['pcg-raid-client','pcg-elite-client'].includes(port.name)&&game.test(sender.url||'')&&Number.isInteger(sender.tab?.id)){
      enqueue(port,sender.tab.id);return;
    }
    if(port.name==='pcg-raid-host'&&fromUrl(sender.url)&&Number.isInteger(sender.tab?.id)){
      const token=fromUrl(sender.url),s=active;
      if(!s||s.token!==token||s.closed||s.host||(s.tab!==null&&s.tab!==sender.tab.id)){
        // 已无绑定的旧宿主在自身断开时也会关闭。后台仅关闭已证明的自身 URL。
        disconnect(port);remove(sender.tab.id,token);return;
      }
      s.tab=sender.tab.id;s.host=port;
      port.onDisconnect.addListener(s.close);
      port.onMessage.addListener(d=>{if(!s.closed)try{s.client.postMessage(d);}catch{s.close();}});
      try{s.client.postMessage({ready:true});}catch{s.close();}
    }
  });
  chrome.tabs.onUpdated?.addListener((id,change)=>{
    if(active?.tab===id&&change.url&&change.url!==own+'#'+active.token&&change.url!=='about:blank')active.close();
  });
  chrome.tabs.onRemoved?.addListener(id=>{
    if(active&&(active.tab===id||active.owner===id)){if(active.tab===id)active.removed=true;active.close();}
    if(waiting?.owner===id)disconnect(waiting.port);
  });
})();
