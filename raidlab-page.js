// Privileged extension page only relays messages; all game code is evaluated in the opaque sandbox.
(function(){
  'use strict';
  const own=chrome.runtime.getURL('raidlab-page.html'), href=location.href;
  const offscreen=href===chrome.runtime.getURL('raidlab-offscreen.html');
  const validToken=t=>/^(?:raid|elite):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(t||'');
  const managed=href.startsWith(own+'#')&&validToken(location.hash.slice(1));
  let leaving=false;
  window.addEventListener('pagehide',()=>{leaving=true;},{once:true});
  async function closeSelf(){
    if(leaving||location.href!==href)return;
    if(offscreen){
      try{await chrome.runtime.sendMessage({type:'pcg-raid-offscreen-disconnected'});}catch{}
      return;
    }
    if(!managed)return;
    try{
      const tab=await chrome.tabs.getCurrent();
      if(!Number.isInteger(tab?.id)||leaving||location.href!==href||
        (tab.url&&tab.url!==href)||(tab.pendingUrl&&tab.pendingUrl!==href))return;
      await chrome.tabs.remove(tab.id);
    }catch{/* 后台会复核并清理；绝不关闭未验证的其他标签。 */}
  }
  if(!managed&&!offscreen)return;
  let port;
  try{port=chrome.runtime.connect({name:offscreen?'pcg-raid-offscreen':'pcg-raid-host'});}catch{closeSelf();return;}
  port.onDisconnect.addListener(closeSelf);
  let initialized=false;
  function setup(hostToken){
    if(initialized||!validToken(hostToken))return;
    initialized=true;
    const token=crypto.randomUUID();
    const announce=()=>{if(offscreen)port.postMessage({hostReady:hostToken});};
    if(hostToken.startsWith('elite:')){
    const frame=document.createElement('iframe'), waiting=[];let ready=false, closed=false, active=null;
    frame.src=chrome.runtime.getURL('elite-engine.html');frame.hidden=true;
    function send(d){active=d;frame.contentWindow.postMessage({__pcg_engine:true,id:d.id,type:'call',op:d.op,options:d.options},location.origin);}
    port.onMessage.addListener(d=>{if(closed||active||d?.name!=='elite'||!['list','run'].includes(d.op))return;if(ready)send(d);else if(!waiting.length)waiting.push(d);});
    port.onDisconnect.addListener(()=>{closed=true;frame.remove();});
    window.addEventListener('message',ev=>{if(closed||ev.source!==frame.contentWindow||ev.origin!==location.origin||ev.data?.__pcg_engine!==true)return;
      const d=ev.data;if(d.type==='ready'){if(ready)return;ready=true;announce();if(waiting.length)send(waiting.shift());return;}
      if(!active||d.id!==active.id||!['result','progress','error'].includes(d.type))return;
      port.postMessage({...d,token:active.token});if(d.type!=='progress')active=null;
    });
    document.body.appendChild(frame);return;
  }
  const frame=document.createElement('iframe'), ch=new MessageChannel();
  frame.setAttribute('sandbox','allow-scripts');frame.src=chrome.runtime.getURL('sandbox/raidlab.html');frame.hidden=true;
  const pending=[];let ready=false,closed=false;
  port.onDisconnect.addListener(()=>{closed=true;ch.port1.close();frame.remove();});
  port.onMessage.addListener(data=>{if(closed||data?.hostSetup!==undefined)return;if(ready)send(data);else if(pending.length<1)pending.push(data);});
  const tokens=new Map();
  // Keep client tokens outside sandbox messages except the exact current in-flight ID.
  function send(data){tokens.set(data.id,data.token);ch.port1.postMessage({...data,token});}
  ch.port1.onmessage=({data})=>{
    if(closed||data?.token!==token)return;
    if(data.ready){if(ready)return;ready=true;announce();pending.splice(0).forEach(send);return;}
    const clientToken=tokens.get(data.id);if(!clientToken)return;
    tokens.delete(data.id);port.postMessage({...data,token:clientToken});
  };
  // The first frame load owns the only allowed connection.
  frame.addEventListener('load',()=>{if(!closed)frame.contentWindow.postMessage({type:'pcg-raid-connect',token},'*',[ch.port2]);},{once:true});
  document.body.appendChild(frame);
  }
  if(offscreen){
    port.onMessage.addListener(data=>{
      if(initialized||!validToken(data?.hostSetup))return;
      setup(data.hostSetup);
    });
  }else setup(location.hash.slice(1));
})();
