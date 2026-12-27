const assert = require('node:assert/strict');
module.exports = async ({ controls }) => {
  // 真实 DOM：同一目标的新状态、距离、诊断及已降级图片必须原位更新。
  const stableThumb=await controls(`(()=>{
    const ui=window.PCG_HUD_UI,box=document.createElement('div'),host=document.getElementById('pc-hud');
    host.appendChild(box);const initial={id:25,name:'皮卡丘',remaining:651,K:143340,state:'deferred',message:'等待复核'};
    ui.renderTracking(box,initial);const card=box.firstElementChild,img=box.querySelector('img');
    img.setAttribute('src','/assets/pokemon/shiny/25.png?i=2012');img.setAttribute('data-pcg-mon-ready','');
    img.removeAttribute('data-pcg-mon-art');img.removeAttribute('data-pcg-mon-fallback');
    const mo=new MutationObserver(()=>{});mo.observe(box,{subtree:true,childList:true,attributes:true,characterData:true});
    for(let i=0;i<6;i++)ui.renderTracking(box,initial);
    const quiet=mo.takeRecords().length===0;
    ui.renderTracking(box,{...initial,remaining:650,state:'pending',message:'正在赶路'});
    const updated=card.dataset.state==='pending'&&card.querySelector('.pc-mission-count strong').textContent==='650'&&card.querySelector('p').textContent==='正在赶路';
    const warning={...initial,state:'paused',message:'垫步来源核对未通过：合成测试'};
    ui.renderTracking(box,warning);const diagnostic=card.querySelector('details');diagnostic.open=true;
    ui.renderTracking(box,{...warning,message:'垫步来源核对未通过：再次核实',remaining:649});
    const warningStable=card.querySelector('details')===diagnostic&&diagnostic.open&&diagnostic.textContent.includes('再次核实');
    ui.renderTracking(box,{...initial,name:'皮卡丘 · 1/2',remaining:undefined,state:'reserved'});
    const noDistance=!card.querySelector('.pc-mission-distance')&&!card.querySelector('details');
    ui.renderTracking(box,{...initial,remaining:648});
    const inPlace=box.firstElementChild===card&&box.querySelector('img')===img&&img.getAttribute('src')==='/assets/pokemon/shiny/25.png?i=2012'&&img.hasAttribute('data-pcg-mon-ready');
    const imageTouched=mo.takeRecords().some(r=>r.target===img||[...r.removedNodes,...r.addedNodes].some(n=>n===img||n.contains?.(img)));
    ui.renderTracking(box,{...initial,id:10,name:'绿毛虫'});const changed=box.querySelector('img')!==img&&box.querySelector('img').getAttribute('src').includes('/10.png');
    ui.renderTracking(box,null);const idle=!box.querySelector('img')&&!!box.querySelector('.pc-track-idle');mo.disconnect();box.remove();
    return {quiet,updated,warningStable,noDistance,inPlace,imageTouched,changed,idle};
  })()`);
  assert.deepEqual(stableThumb,{quiet:true,updated:true,warningStable:true,noDistance:true,inPlace:true,imageTouched:false,changed:true,idle:true},'同一追踪目标保留实际缩略图节点及降级 src');

};
