// Resolve visual tiers via the game's own species data, never through player inventory.
(function(root){
  'use strict';
  root.PCG_BIND_MON_TIERS=game=>{
  // Read only the game's species-level visual presentation. No account or inventory data.
  root.document.addEventListener('pcg-mon-tier-read', event => {
    const id=event.detail, g=game();
    if(!Number.isSafeInteger(id)||id<1||id>999999||!g?.DEX?.[id]||typeof g.tierOf!=='function')return;
    const t=g.tierOf(id);
    if(!t||!['common','uncommon','rare','legendary','unique','mega'].includes(t.key)||!/^#[a-f0-9]{6}$/i.test(t.color))return;
    root.document.dispatchEvent(new root.CustomEvent('pcg-mon-tier-result',{detail:JSON.stringify([id,t.key,t.color,!!g.DEX[id].mega])}));
  });
  };
})(window);
