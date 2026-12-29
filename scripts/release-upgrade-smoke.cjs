// 在真实临时 Chrome 的同一扩展安装路径做升级与回退，不操作用户安装目录。
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
module.exports=async({controls,call,game,session,temp,root,extension,origin,attach,evaluate})=>{
  const candidate=path.resolve(__dirname,'..'),core=require('../updater/core.cjs');
  assert(path.resolve(extension).startsWith(path.resolve(temp)+path.sep));
  const oldVersion=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'))).version,newVersion=require('../manifest.json').version;
  assert.notEqual(oldVersion,newVersion,'请用 --root=6.5.9基线目录启动升级验收');
  // 历史打包器保持原字节，在真实规范临时目录重打包（历史发布CI也是独立目录）；不从候选HEAD恢复旧清单。
  const priorTemp={TEMP:process.env.TEMP,TMP:process.env.TMP};
  let oldPack,newPack;
  try {
    process.env.TEMP=process.env.TMP=fs.realpathSync(temp);
    oldPack=require(path.join(root,'scripts/package.cjs')).pack(root,path.join(temp,'old-package'));
    newPack=require('./package.cjs').pack(candidate,path.join(temp,'new-package'));
  } finally {
    for(const [k,v] of Object.entries(priorTemp))if(v===undefined)delete process.env[k];else process.env[k]=v;
  }
  const oldStage=path.join(temp,'old-stage'),newStage=path.join(temp,'new-stage');
  try {core.extract(oldPack.zip,oldStage);}catch(e){throw Error('旧版包解压：'+e.message);}
  try {core.extract(newPack.zip,newStage);}catch(e){throw Error('候选包解压：'+e.message);}
  const id=await controls('chrome.runtime.id'),save=await game('localStorage.getItem("gachamon-save-v1")');
  const seed=await controls(`(()=>{const s=PCG_SAVE.read(),scope=s.trainer.since+':'+s.trainer.id+'|all',hash=PCG_BERRIES.scope(s);
    const job={kind:'post',uid:'upgrade-fixture',give:10,want:1,receive:1,tier:0,walletKey:'all',fee:75},plan={scope,day:'date',resetAt:100000,maxCost:75,maxLoss:0,maxAttempts:1,allowCancel:false,jobs:[job]},
      record={v:1,id:'upgrade-sent',plan,jobs:[{...job,index:0,tries:[],state:'queued'}],seq:1,active:false,pending:{phase:'sent',id:'upgrade-sent:1',index:0,kind:'post',action:1,at:1000,beforeIds:[],walletBefore:900}};
    return {['pcg.roadPreferences.v1.'+hash]:{autoTrack:false,candidateName:'皮',padding:{enabled:false}},['pcg.reselect.'+hash]:{enabled:false,seconds:45},['pcg.trade.instant.v1:'+encodeURIComponent(scope)]:record};})()`);
  await controls('chrome.storage.local.set('+JSON.stringify(seed)+').then(()=>true)');
  const fingerprint=()=>Object.fromEntries(fs.readdirSync(extension,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>{const f=path.join(x.parentPath||x.path,x.name);return [path.relative(extension,f),crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')];}));
  const before=fingerprint();
  assert.throws(()=>core.apply(newStage,extension,newVersion,{beforeCopy:file=>{if(file==='content.js')throw Error('模拟磁盘写入失败');}}),/已恢复原文件/);
  assert.deepEqual(fingerprint(),before,'失败恢复必须逐字节一致');
  const installed=core.apply(newStage,extension,newVersion);core.validate(extension,newVersion);
  function localTestOrigin(){
    const f=path.join(extension,'manifest.json'),m=JSON.parse(fs.readFileSync(f));
    for(const g of m.content_scripts)if(!g.matches.includes(origin+'/*'))g.matches.push(origin+'/*');
    m.host_permissions.push(origin+'/*');m.web_accessible_resources[0].matches.push(origin+'/*');m.background={service_worker:'smoke-background.js'};fs.writeFileSync(f,JSON.stringify(m));
    const op=path.join(extension,'operation-coordinator.js'),modern=fs.existsSync(op);
    if(modern)fs.writeFileSync(op,fs.readFileSync(op,'utf8').replace('const origins=new Set([','const origins=new Set(['+JSON.stringify(origin)+','));
    const imports=modern?['offline-window-background.js','raidlab-background.js','trade-session.js','candy-planner.js','candy-session.js','nature-session.js','road-shiny.js','nursery-targets.js','nursery-feed.js','nursery-resume.js','berry-actions.js','map-actions.js','title-continue.js','operation-coordinator.js']:['offline-window-background.js','raidlab-background.js'];
    fs.writeFileSync(path.join(extension,'smoke-background.js'),'importScripts('+imports.map(x=>JSON.stringify(x)).join(',')+');');
  }
  async function reload(version){
    const page=(await call('Target.createTarget',{url:'chrome-extension://'+id+'/raidlab-offscreen.html'})).targetId,own=await attach(page);
    await new Promise(r=>setTimeout(r,200));
    let ready=false;for(let i=0;i<40;i++){try{ready=await evaluate(own,'typeof chrome?.runtime?.reload==="function"');if(ready)break;}catch{}await new Promise(r=>setTimeout(r,50));}assert(ready,'扩展自有页重载API未就绪');
    try{await evaluate(own,'chrome.runtime.reload();true');}catch{/* 重载销毁发起页上下文，随后核对真实版本。 */}
    await new Promise(r=>setTimeout(r,300));
    await call('Page.reload',{},session);
    let found,lastError;for(let i=0;i<100;i++){
      await new Promise(r=>setTimeout(r,50));try{found=await controls('chrome.runtime.getManifest().version');if(found===version)break;}catch(e){lastError=e.message;}
    }
    if(found!==version){
      const manager=await attach((await call('Target.createTarget',{url:'chrome://extensions/'})).targetId);await new Promise(r=>setTimeout(r,300));
      let info;try{info=await evaluate(manager,'new Promise(r=>chrome.developerPrivate.getExtensionsInfo({includeDisabled:true,includeTerminated:true},a=>r(a.filter(x=>x.id==='+JSON.stringify(id)+'))))');}catch(e){info=e.message;}
      console.log('UPGRADE_DIAGNOSTIC',JSON.stringify({id,lastError,info,targets:(await call('Target.getTargets')).targetInfos.map(t=>({type:t.type,url:t.url})),page:await game('document.body.innerHTML.slice(0,300)')}));
    }
    assert.equal(found,version,'必须读取重新加载后的真实扩展版本');
    const values=await controls('chrome.storage.local.get('+JSON.stringify(Object.keys(seed))+')');
    for(const [key,value] of Object.entries(seed)){
      if(key.startsWith('pcg.trade.'))assert.equal(values[key]?.pending?.id,value.pending.id,'未知已发订单不能在升级时清除');
      else assert.deepEqual(values[key],value,'用户明确关闭和设置必须保持');
    }
    assert.equal(await game('localStorage.getItem("gachamon-save-v1")'),save);
  }
  localTestOrigin();await reload(newVersion);
  assert.throws(()=>core.apply(oldStage,extension,oldVersion),/不需要升级/,'普通升级器必须拒绝意外降级');
  // 显式回退仅处理本测试创建的安装路径，并清除新清单中独有的受管理文件。
  const oldFiles=core.validate(oldStage,oldVersion),newFiles=core.validate(newStage,newVersion);
  for(const file of newFiles)if(!oldFiles.includes(file)){const f=core.localFile(extension,file);if(fs.existsSync(f))fs.unlinkSync(f);}
  for(const file of oldFiles){const to=core.localFile(extension,file);fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(core.localFile(oldStage,file),to);}
  core.validate(extension,oldVersion);localTestOrigin();await reload(oldVersion);
  const result={oldVersion,newVersion,failedUpdateRollback:true,upgradeSameId:true,manualRollbackSameId:true,settingsPreserved:true,sentPreserved:true,saveUnchanged:true,backup:installed.backup};
  fs.writeFileSync(path.join(temp,'upgrade-result.json'),JSON.stringify(result,null,2));console.log('UPGRADE',JSON.stringify(result));
};
