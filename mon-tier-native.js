// Resolve visual tiers via the game's own species data, never through player inventory.
(function(root){
  'use strict';
  root.PCG_BIND_MON_TIERS=(game,namespace=()=>null)=>{
  // Read only the game's species-level visual presentation. No account or inventory data.
  root.document.addEventListener('pcg-mon-tier-read', event => {
    const id=event.detail, g=game();
    if(!Number.isSafeInteger(id)||id<1||id>999999||!g?.DEX?.[id]||typeof g.tierOf!=='function')return;
    const t=g.tierOf(id);
    if(!t||!['common','uncommon','rare','legendary','unique','mega'].includes(t.key)||!/^#[a-f0-9]{6}$/i.test(t.color))return;
    root.document.dispatchEvent(new root.CustomEvent('pcg-mon-tier-result',{detail:JSON.stringify([id,t.key,t.color,!!g.DEX[id].mega])}));
  });
  // Static game catalogue only: localized labels and evolution conditions, never player data.
  root.document.addEventListener('pcg-mon-catalog-read',()=>{
    const g=game(),ns=namespace(),dex=g?.DEX;
    if(!dex||!ns?.EVOLUTIONS||!ns.CONFIG)return;
    const ids=Object.keys(dex).map(Number).filter(id=>Number.isSafeInteger(id)&&id>0&&id<=999999);
    if(!ids.length||ids.length>3000)return;
    const names=ids.map(id=>[id,dex[id]?.name]).filter(([,n])=>typeof n==='string'&&n.length>0&&n.length<=100);
    const conditions=[];
    for(const from of ids)for(const edge of ns.EVOLUTIONS[from]||[]){
      if(!Number.isSafeInteger(edge?.to)||!dex[edge.to])continue;
      const time=ns.CONFIG.TIME_EVOLUTIONS?.[edge.to];
      conditions.push([from,edge.to,Number.isSafeInteger(edge.level)&&edge.level>0?edge.level:null,['day','night'].includes(time)?time:null,typeof edge.item==='string',!!(edge.party||edge.weather||ns.CONFIG.FLIP_EVOLUTIONS?.[edge.to])]);
    }
    root.document.dispatchEvent(new root.CustomEvent('pcg-mon-catalog-result',{detail:JSON.stringify({names,conditions})}));
  });
  };
})(window);
