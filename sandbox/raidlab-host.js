// Extension-owned opaque-origin sandbox. No game-page Worker or browser privileges.
(function () {
  'use strict';
  const ownOrigin = location.protocol+'//'+location.host;
  const commands = new Set(['init','away','sweepBox','sweepVerify','catchableList','catchStage','verifyAway','bossForecast','nurserySupport']);
  let used = false;
  self.onmessage = null;
  self.addEventListener('message', function connect(event) {
    if (used || event.source !== parent || event.origin !== ownOrigin || event.data?.type !== 'pcg-raid-connect' ||
        typeof event.data.token !== 'string' || event.data.token.length !== 36 || event.ports.length !== 1) return;
    used = true;
    const token = event.data.token, port = event.ports[0];
    let busy = false, loaded = false, scope = null;
    function owner(save) {
      if (typeof save !== 'string' || save.length > 12000000) throw Error('存档格式不兼容');
      const s = JSON.parse(save);
      if (!s?.trainer || s.trainer.id == null || s.trainer.since == null) throw Error('账号尚未就绪');
      return JSON.stringify([s.trainer.id,s.trainer.since,s.link?.from,s.link?.to,s.link?.side]);
    }
    port.onmessage = async ({data:d}) => {
      if (d?.token !== token || !Number.isSafeInteger(d.id) || !commands.has(d.name) || busy) return;
      busy = true;
      try {
        if (d.name === 'init') {
          if (loaded || typeof d.source !== 'string' || d.source.length > 12000000 || !d.source.includes('new Proxy(Object.create(null)')) throw Error('模拟规则不兼容');
          scope = owner(d.save);
        } else if (!loaded || (d.save !== undefined && owner(d.save) !== scope)) throw Error('模拟账号已变化');
        const result = await dispatch({name:d.name, args:d.args,source:d.source,save:d.save,dayfile:d.dayfile});
        loaded = true;
        port.postMessage({token,id:d.id,result});
      } catch (e) { port.postMessage({token,id:d.id,error:String(e?.message || e).slice(0,250)}); }
      finally { busy = false; }
    };
    port.postMessage({token,ready:true});
  });
})();
