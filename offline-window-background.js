// 旧独立预测窗已退役。清除仅属扩展的会话标记，不浏览、关闭、移动或前置任何游戏标签。
(function () {
  'use strict';
  const retired=k=>k.startsWith('pcg.offlineWindow.v1.')||k.startsWith('pcg.predictionOpening.v1.');
  const gameUrl=url=>typeof url==='string'&&chrome.runtime.getManifest().content_scripts[0].matches
    .some(pattern=>pattern.endsWith('/*')&&url.startsWith(pattern.slice(0,-1)));
  let tail=Promise.resolve();
  function clearMarkers(){
    const next=tail.then(async()=>{
      const store=chrome.storage.session;
      if(store){const data=await store.get(null);for(const k of Object.keys(data))if(retired(k))await store.remove(k);}
      return true;
    });
    tail=next.catch(()=>{});return next;
  }
  // 旧脚本即使尚未刷新也不能重新登记或抢焦点。
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(message?.type==='pcg-offline-window-register'){reply(false);return true;}
    if(!['pcg-offline-window-starting','pcg-title-continue-idle'].includes(message?.type)||
      sender.frameId!==0||!gameUrl(sender.url)||!Number.isInteger(sender.tab?.id))return;
    if(message.type==='pcg-offline-window-starting'){reply(false);return true;}
    clearMarkers().then(reply,()=>reply(false));return true;
  });
  void clearMarkers().catch(()=>{});
})();
