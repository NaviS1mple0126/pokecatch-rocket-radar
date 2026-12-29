// One serial writer across game tabs. Per-install salted IDs; no player names, raw UIDs, locations or save snapshots on disk.
(function(root){
  'use strict';
  const KEY='pcg.todayHarvest.v1', TYPE='pcg-today-harvest-observe', ledger=root.PCG_TODAY_HARVEST_LEDGER;
  const origins=new Set(['https://pokecatch-online.app','https://pokecatch-online.netlify.app','https://pokecatch-online.pages.dev']);
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  function senderOK(s,id){
    try{return s?.id===id&&s.frameId===0&&natural(s.tab?.id)&&origins.has(new URL(s.url).origin);}catch{return false;}
  }
  function create({storage,crypto=root.crypto,now=Date.now}){
    let tail=Promise.resolve(),state=null,salt,flush=-Infinity;
    const hex=buf=>Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
    const hash=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+'|'+value)));
    async function load(){
      if(state)return;
      const raw=(await storage.get(KEY))[KEY];
      const clean=raw&&/^[a-f0-9]{32}$/.test(raw.salt)&&raw.state?.version===1&&typeof raw.state.accounts==='object'&&raw.state.accounts!==null;
      salt=clean?raw.salt:hex(crypto.getRandomValues(new Uint8Array(16)));
      state=clean?raw.state:ledger.empty();
    }
    const hasUid=x=>x&&typeof x.uid==='string'&&/^[\w:-]{1,128}$/.test(x.uid)&&!/^(?:f|c|t):/.test(x.uid);
    async function input(e,tab,origin,at){
      if(!e||typeof e.scope!=='string'||e.scope.length>200||!/^[^:|]+:[^:|]+\|[^|]+$/.test(e.scope)||
          !natural(e.observedAt)||e.observedAt>at+1000||e.observedAt<at-5000||!natural(e.gameTime)||
          !Array.isArray(e.recent)||e.recent.length>256||!Array.isArray(e.dexIds)||e.dexIds.length>4096||
          !e.recent.every(hasUid)||e.repairs!=null&&(!Array.isArray(e.repairs)||e.repairs.length>32||!e.repairs.every(hasUid)))return null;
      const account=await hash('account:'+e.scope.split('|')[0]),scope=await hash('backpack:'+origin+':'+e.scope);
      const recent=await Promise.all(e.recent.map(async x=>({key:await hash('individual:'+account+':'+x.uid),speciesId:x.speciesId,caughtAt:x.caughtAt,source:x.source,...x.source==='legend'&&natural(x.settledAt)?{settledAt:x.settledAt}:{}})));
      const repairs=await Promise.all((e.repairs||[]).map(async x=>({key:await hash('individual:'+account+':'+x.uid),speciesId:x.speciesId,caughtAt:x.caughtAt,source:x.source??'trade'})));
      return {account,scope,tab,observedAt:e.observedAt,gameTime:e.gameTime,dexIds:[...e.dexIds],recent,repairs};
    }
    async function perform(e,tab,origin,received){
      await load();
      const s=await input(e,tab,origin,received);
      const cut=ledger.interrupt(state,tab,s?.account,s?.observedAt??received);
      const r=s?ledger.apply(cut,s):{state:cut,harvest:ledger.blank(null)};
      const prior=s&&state.accounts[s.account],curr=s&&r.state.accounts[s.account],d=s&&ledger.day(s.gameTime);
      const changed=r.state!==state;
      const marked=changed&&(cut!==state||!prior||!curr||prior.water.scope!==curr.water.scope||prior.water.tab!==curr.water.tab||
        prior.days[d]?.rows.length!==curr.days[d]?.rows.length||prior.days[d]?.dex.length!==curr.days[d]?.dex.length||
        prior.days[d]?.partial!==curr.days[d]?.partial||prior.days[d]?.dexKnown!==curr.days[d]?.dexKnown||
        Object.keys(curr.days).some(k=>curr.days[k].rows.length!==prior.days[k]?.rows.length||
          curr.days[k].rows.some((x,i)=>x.source!==prior.days[k]?.rows[i]?.source)));
      // Baseline / real gains / discontinuities are durable immediately. Unchanged status has a 60s checkpoint.
      if(changed&&(marked||received-flush>=60000)){await storage.set({[KEY]:{salt,state:r.state}});flush=received;}
      state=r.state;return r.harvest;
    }
    function request(e,tab,origin='https://pokecatch-online.app'){
      const at=now(),run=tail.then(()=>perform(e,tab,origin,at));tail=run.catch(()=>{});return run;
    }
    return {request};
  }
  if(typeof module!=='undefined')module.exports={create,senderOK,KEY,TYPE};
  if(!ledger||!root.chrome?.runtime?.onMessage||!root.chrome?.storage?.local)return;
  const service=create({storage:root.chrome.storage.local});
  root.chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m?.type!==TYPE||!senderOK(s,root.chrome.runtime.id))return;
    service.request(m.evidence,s.tab.id,new URL(s.url).origin).then(reply,()=>reply(ledger.blank(null)));return true;
  });
})(globalThis);
