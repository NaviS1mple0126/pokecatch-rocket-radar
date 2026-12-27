// 在隔离浏览器现有内容脚本上验证替代计划，不调用真实游戏进章。
module.exports = async function verify(inspect) {
  return inspect(`(async () => {
    const originals = { scan:PCG_ROAD_SHINY.scan, build:PCG_ROUTING.build,
      create:PCG_ENCOUNTERS.create, read:PCG_SAVE.read, nativeRead:PCG_NATIVE_NAVIGATION.read,
      prepare:PCG_MAP_ACTIONS.prepare, commit:PCG_MAP_ACTIONS.commit, capture:PCG_CAPTURE_OUTCOME.evaluate };
    let mode='initial', snapshot=JSON.parse(localStorage.getItem('gachamon-save-v1')), clicks=[];
    snapshot.adv={...snapshot.adv,chapter:0,unlocked:2,node:0};snapshot.wildN=190;
    const update=enabled=>{const box=document.getElementById('pc-auto-track');box.checked=enabled;box.dispatchEvent(new Event('change'));};
    // Independent synthetic rounds finish with explicit matching capture evidence before rewinding the fixture.
    // Unknown results must now stay paused, so do not reset the live counter behind an uncleared task.
    const originalMons=snapshot.mons||[];let receipt=0;const finish=()=>{const id=Number(document.querySelector('.pc-row.active')?.dataset.id);snapshot={...snapshot,wildN:201,adv:{...snapshot.adv,battle:null},mons:Number.isSafeInteger(id)&&id>0?[...originalMons,{uid:'smoke-recovery-'+(++receipt),id,shiny:true,wk:200}]:originalMons};update(true);};
    // 6.5+: 自动补图鉴与指定精灵是独立授权。此处验收自动模式的换图及跨物种回退。
    const startAutomatic=()=>{document.getElementById('pc-road-auto-recommend').click();
      if(document.getElementById('pc-road-task-actions').dataset.mode!=='automatic')throw Error('未进入自动补图鉴模式');};
    const specs=()=>['initial','risk-initial'].includes(mode)?[{id:572,chId:0,probability:1}]
      :mode==='same'?[{id:572,chId:1,probability:0.3},{id:10,chId:2,probability:1}]
        :['none','single'].includes(mode)?[{id:25,chId:1,probability:1}]
          :[{id:25,chId:1,probability:1},{id:10,chId:2,probability:1}];
    try {
      update(false);
      PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',label:'可捕获',weight:1});
      PCG_SAVE.read=PCG_NATIVE_NAVIGATION.read=()=>snapshot;
      PCG_ROAD_SHINY.scan=()=>({ready:true,base:snapshot.wildN,merged:[{gap:200-snapshot.wildN,k:200,tier:0}]});
      PCG_ROUTING.build=()=>specs().map(s=>{
        const entries=mode==='initial'?[197,198]:mode==='risk-initial'?[197]:mode==='none'?[195]:mode==='single'?[196]:[196,197];
        const routes=entries.map(entryK=>({...s,entryK,j:200-entryK}));
        return {...routes[0],name:PC_DATA[s.id].n,rate:PC_DATA[s.id].r,routes};
      });
      PCG_ENCOUNTERS.create=()=>({cacheKey:()=>mode,phase:'day',nodes:()=>Array(12).fill({}),
        predict:(node,ch)=>({candidates:specs().filter(s=>s.chId===ch)})});
      PCG_MAP_ACTIONS.prepare=async ch=>({chId:ch});
      PCG_MAP_ACTIONS.commit=(prepared,valid,confirm)=>{
        if(!valid(snapshot))return {clicked:false};
        clicks.push(prepared.chId);snapshot={...snapshot,adv:{...snapshot.adv,chapter:prepared.chId,node:0}};
        const plan=confirm(snapshot);return {clicked:true,ok:!!plan,plan};
      };
      const results=[];
      for(const scenario of ['same','fallback','none','single','off']) {
        finish();
        update(false);mode='initial';snapshot={...snapshot,wildN:190,adv:{...snapshot.adv,chapter:0,node:0},mons:originalMons};clicks=[];
        startAutomatic();document.querySelector('.pc-row[data-id="572"]').click();
        if(scenario==='off')document.getElementById('pc-road-task-pause').click();mode=scenario==='off'?'fallback':scenario;snapshot={...snapshot,wildN:196};
        update(scenario!=='off');await new Promise(r=>setTimeout(r,30));update(scenario!=='off');
        results.push({scenario,selected:document.querySelector('.pc-row.active')?.dataset.id,
          text:document.getElementById('pc-track').textContent,clicks:[...clicks],list:document.getElementById('pc-list').textContent});
      }
      finish();
      update(false);mode='risk-initial';snapshot={...snapshot,wildN:190,adv:{...snapshot.adv,chapter:0,node:0},mons:originalMons};clicks=[];
      startAutomatic();document.querySelector('.pc-row[data-id="572"]').click();update(true);
      if(document.querySelector('.pc-row.active')?.dataset.id!=='572'||clicks.length)
        throw Error('单点窗口到达前应保留目标，不提前进图');
      mode='same';snapshot={...snapshot,wildN:196};update(true);
      await new Promise(r=>setTimeout(r,30));update(true);
      if(document.querySelector('.pc-row.active')?.dataset.id!=='572'||JSON.stringify(clicks)!=='[1]')
        throw Error('窄窗口转为安全路线后未自动恢复同物种进图：'+JSON.stringify({selected:document.querySelector('.pc-row.active')?.dataset.id,clicks,text:document.getElementById('pc-track').textContent,mode:document.getElementById('pc-road-task-actions').dataset.mode}));
      return results;
    } finally {
      update(false);PCG_ROAD_SHINY.scan=originals.scan;PCG_ROUTING.build=originals.build;
      PCG_ENCOUNTERS.create=originals.create;PCG_SAVE.read=originals.read;PCG_NATIVE_NAVIGATION.read=originals.nativeRead;
      PCG_MAP_ACTIONS.prepare=originals.prepare;PCG_MAP_ACTIONS.commit=originals.commit;
      PCG_CAPTURE_OUTCOME.evaluate=originals.capture;
    }
  })()`);
};
