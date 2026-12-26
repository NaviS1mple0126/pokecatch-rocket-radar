// One extension-owned simulation host per game tab. Queue only while the previous host is closing.
(function(){
  'use strict';
  const hosts=new Map(), owners=new Map(), game=/^https:\/\/(?:pokecatch-online\.app|pokecatch-online\.netlify\.app|pokecatch-online\.pages\.dev)(?:\/|$)/;
  const own=chrome.runtime.getURL('raidlab-page.html');
  const commands=new Set(['init','away','sweepBox','catchableList','catchStage','verifyAway']);
  function disconnect(port){try{port.disconnect();}catch{}}
  async function remove(tabId,token){
    if(!Number.isInteger(tabId))return;
    try{const tab=await chrome.tabs.get(tabId);if(tab.url===own+'#'+token)await chrome.tabs.remove(tabId);}catch{}
  }
  function enqueue(port,owner){
    let entry=owners.get(owner);
    if(!entry){entry={active:null,waiting:null};owners.set(owner,entry);}
    if(entry.waiting){disconnect(port);return;}
    const waiting={port,timer:null,dead:false};
    waiting.timer=setTimeout(()=>{
      if(entry.waiting!==waiting)return;
      entry.waiting=null;waiting.dead=true;disconnect(port);
      if(!entry.active&&owners.get(owner)===entry)owners.delete(owner);
    },15000);
    port.onDisconnect.addListener(()=>{
      waiting.dead=true;
      if(entry.waiting===waiting){entry.waiting=null;clearTimeout(waiting.timer);}
      if(!entry.active&&!entry.waiting&&owners.get(owner)===entry)owners.delete(owner);
    });
    entry.waiting=waiting;
    startNext(owner,entry);
  }
  function startNext(owner,entry){
    if(entry.active)return;
    const waiting=entry.waiting;
    if(!waiting||waiting.dead){if(owners.get(owner)===entry)owners.delete(owner);return;}
    entry.waiting=null;clearTimeout(waiting.timer);
    const port=waiting.port,token=(port.name==='pcg-elite-client'?'elite:':'raid:')+crypto.randomUUID();
    const session={client:port,host:null,tab:null,closed:false,create:null,close:null};
    entry.active=session;hosts.set(token,session);
    function close(){
      if(session.closed)return;session.closed=true;hosts.delete(token);
      disconnect(session.host);disconnect(port);
      // Finish tab creation/removal before allowing the next session to create its tab.
      Promise.resolve(session.create).catch(()=>{}).then(()=>remove(session.tab,token)).finally(()=>{
        if(entry.active===session)entry.active=null;
        if(owners.get(owner)===entry)startNext(owner,entry);
      });
    }
    session.close=close;
    port.onDisconnect.addListener(close);
    port.onMessage.addListener(data=>{
      if(data?.ping===true)return;
      if(session.closed||!session.host||!(token.startsWith('elite:')?data?.name==='elite'&&['list','run'].includes(data.op):commands.has(data?.name))||!Number.isSafeInteger(data.id)||typeof data.token!=='string')return;
      session.host.postMessage(data);
    });
    session.create=Promise.resolve().then(()=>chrome.tabs.create({url:own+'#'+token,active:false})).then(tab=>{
      if(session.tab!==null&&session.tab!==tab.id){remove(tab.id,token);throw Error('宿主标签不匹配');}
      session.tab=tab.id;
    });
    session.create.catch(close);
  }
  chrome.runtime.onConnect.addListener(port=>{
    const sender=port.sender;
    if(sender?.id!==chrome.runtime.id||sender.frameId!==0)return;
    if(['pcg-raid-client','pcg-elite-client'].includes(port.name)&&game.test(sender.url||'')&&Number.isInteger(sender.tab?.id)){
      enqueue(port,sender.tab.id);return;
    }
    if(port.name==='pcg-raid-host'&&sender.url?.startsWith(own+'#')&&Number.isInteger(sender.tab?.id)){
      const token=sender.url.slice(own.length+1),session=hosts.get(token);
      if(!session||session.closed||session.host||(session.tab!==null&&session.tab!==sender.tab.id)){disconnect(port);return;}
      session.tab=sender.tab.id;session.host=port;
      port.onDisconnect.addListener(session.close);
      port.onMessage.addListener(data=>{if(!session.closed)session.client.postMessage(data);});
      session.client.postMessage({ready:true});
    }
  });
})();
