// Exact read-only dex projection for frequent live frames. The comparison is
// local to the game's JS world; only the original whitelisted fields cross the
// bridge. Full snapshots remain the action proof.
(function(root){
  'use strict';
  function create(){
    let account=null,revision=0,dex=null,rawText=null,projectionText=null;
    function project(raw,scope,known){
      raw=raw||{};
      // Native saves are JSON data. Using the engine's serializer avoids a
      // JS-level traversal/allocation of hundreds of projected dex rows on
      // every encounter. Never send the raw text across the bridge.
      let signature=null;try{signature=JSON.stringify(raw);}catch{}
      if(scope!==account||signature===null||signature!==rawText||!dex){
        const next=Object.fromEntries(Object.entries(raw).map(([id,row])=>[id,{n:row.n,shiny:!!row.shiny,regs:row.regs}]));
        const serialized=JSON.stringify(next);
        if(scope!==account||serialized!==projectionText||!dex){
          // Detach the projected fields from mutable native data once per
          // real change; reuse only the exact same serialized projection.
          dex=JSON.parse(serialized);projectionText=serialized;revision++;
        }
        account=scope;rawText=signature;
      }
      return known===revision?{revision}:{revision,dex};
    }
    return {project};
  }
  root.PCG_NATIVE_DEX_CACHE={create};
  if(typeof module==='object'&&module.exports)module.exports={create};
})(typeof window!=='undefined'?window:globalThis);
