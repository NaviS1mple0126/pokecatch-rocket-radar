// 仅执行本仓库核验器；游戏文件只作为 UTF-8 数据。完整 SHA 不符立即失败。
// node scripts/verify-capability-holdout.cjs <443 原版> <a01 原版> <a8d 原版> [a1d 原版]；不传历史包不会下载。
// 需要含 v7.1.0 的交接 Git 历史；也可仅复跑新检查（环境变量 PCG_NO_HISTORY=1）。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const repo=path.join(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const expected=['443c0fff1a1908f1772dc05aaa6326f829a222e74a880a937e21078b7fc48682','a01ad7ce1a7f443b350689f72798802ebdee72b76c618d8e12c45731b1923ee4'];
const files=['native-capabilities.js','native-execution-compat-data.js','native-execution-compat.js','native-prediction-contract.js','native-padding-contract.js','native-trade-contract.js','nursery-target-prediction.js'];
// 正式分支首次登记各目标的前一个提交。额外重放当时的核验器，防止把后续提炼的规则称为事前预测。
const beforeRegistration=['b816b99667c855775c9e73d7d364035d99790447','f27e9576ebd7cfbb67348c6ec44205bee7957e87','a457590ad590a9c9feea47eef28631740afd1021','2f54e3c7ec8ec389ca6a4082a0dc8dd5d65ffb8b'];
const chronology=[['443c0fff1a','latestPins'],['a01ad7ce1a','updatePins'],['a8d6877e98','pins353'],['a1d85fb417','reviewed354']];
function realm(mode,index=1){
 const e=vm.createContext({crypto:crypto.webcrypto,URL,TextEncoder,TextDecoder,atob,setTimeout});
 for(const f of files){
  const rev=mode==='historicalPrior'?beforeRegistration[index]:mode==='old'?'v7.1.0':mode==='baselineHoldout'?'a457590ad590a9c9feea47eef28631740afd1021':null;
  if(rev&&f==='native-capabilities.js'&&!(mode==='historicalPrior'&&index===3))continue;
  let s=rev?cp.execFileSync('git',['show',rev+':'+f],{cwd:repo,encoding:'utf8',maxBuffer:20*1024*1024}):fs.readFileSync(path.join(repo,f),'utf8');
  if(mode==='historicalPrior')assert.ok(!chronology.slice(index).some(([id])=>s.includes(id)),'当时的核验器已经包含留出记录 '+f);
  if(mode==='holdout'||mode==='baselineHoldout'){
   // 全部目标版本专用入口和产物在隔离的插件夹具中去除，包括实际执行合同的逐片与整包签名。
   for(const [id,pins] of chronology.slice(index)){
    if(f==='nursery-target-prediction.js'){
     // 去掉实际规则体，不只是删分派入口。443 通过计算键登记，须单独处理。
     if(id==='a1d85fb417'){
      // 新记录是完整摘要继承以及素材摘要，不是旧版的 pins 表。
      s=s.replace(/const reviewed354='[a-f0-9]{64}';/,'const reviewed354=null;')
       .replace('const build354=reviewed354.slice(0,10);','const build354="disabled-for-holdout";');
     }else s=s.replace(new RegExp('const '+pins+'=\\{[\\s\\S]*?\\n\\};'),'');
     if(id==='443c0fff1a')s=s.replace(",[latestBuild]:{pins:latestPins,needs:currentNeeds}",'').replace("const latestBuild='443c0fff1a';",'');
     s=s.replace("'"+id+"':{pins:"+pins+",needs:currentNeeds},",'').replaceAll(",'"+id+"'",'');
     if(id!=='a1d85fb417')assert.ok(!s.includes('const '+pins+'='),'仍存在专用模板 '+id);
    }else if(['native-execution-compat-data.js','native-padding-contract.js','native-trade-contract.js'].includes(f)){
     s=s.split('\n').filter(line=>!line.includes('"'+id+'"')).join('\n');
    }
    assert.ok(!s.includes(id),'留出仍含目标专用记录：'+f);
   }
  }
  vm.runInContext(s,e,{filename:f});
 }
 return e;
}
const tests=[['局部变量改名','symmetric'],['无关文案','ui'],['素材','asset'],['无关统计','stats'],['好友模拟查找变化','borrow'],['自有 UID 比对','uid'],['经验道具倍率','xp'],['等级经验系数','scale'],['阶级经验系数','rank'],['商店价格','price'],['锁闪','lock'],['撮合','match'],['撤单费标记','fee'],['在线交换费','feeRate'],['章节回退','padding']];
function vary(s,k){
 const change=(a,b)=>{assert.ok(s.includes(a),'变异锚点缺失 '+k);const out=s.replace(a,b);assert.notEqual(out,s);return out;};
 switch(k){
  case 'ui':return change('Ton offre a été acceptée !','Ton offre a été acceptée.');
  case 'stats':return change('moneySeen=','moneySeenV2=');
  case 'borrow':return change('qt&&Ur(u)||t.FriendLend?.mon(u)','t.FriendLend?.mon(u)');
  case 'uid':return change('Ze!==void 0&&Ze.uid===u','Ze!==void 0&&Ze.id===u');
  case 'xp':return change('EXP_CANDY_MULT:.6','EXP_CANDY_MULT:.7');
  case 'scale':return change('XP_SCALE:3','XP_SCALE:4');
  case 'rank':return change('RANK_MAX:5,RANK_STAT:1.15,RANK_XP:1.5','RANK_MAX:5,RANK_STAT:1.15,RANK_XP:2');
  case 'price':return change('id:"mystery-candy",price:150,region:"unova"','id:"mystery-candy",price:151,region:"unova"');
  case 'lock':return change('SHINY_LOCK:[490]','SHINY_LOCK:[490,1]');
  case 'match':return change('.tf??','.tAltered??');
  case 'feeRate':return change('SHINY_FEE:5,SHINY_BASE:!1','SHINY_FEE:6,SHINY_BASE:!1');
  case 'fee':return change('"world-withdraw"','"world-withdraw-altered"');
  case 'padding':return change('wk+1','wk+2');
 }
}
function mutate(s,k){
 if(k==='asset'){const m=s.match(/\.ICON_REV="\?i=(\d{1,12})"/);assert.ok(m);return s.replace(m[0],'.ICON_REV="?i='+String(+m[1]+1)+'"');}
 if(k==='symmetric'){const from='const oe=Ar.get(u),Ze=oe===void 0?void 0:i.mons[oe]';assert.equal(s.split(from).length,2);return s.replace(from,from.replaceAll('oe','ownedCacheIndex'));}
 return vary(s,k);
}
(async()=>{
 const samples=process.argv.slice(2).map(f=>fs.readFileSync(f));if(samples.length>=3)expected.push('a8d6877e98abb0276c9a0520c0fdcd29f847709432fad74938eeda8596b06623');
 if(samples.length===4)expected.push('a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f');
 assert.deepEqual(samples.map(sha),expected);
 const caps='ownedRoster xpRead roadRngRead eggOutcome nurseryExecute eggRead egg trade tradeRead timing withdraw tradeExecute candy growth nature naturePurchase evolution padding'.split(' ');
 const print=(mode,name,b,p,start)=>{console.log(JSON.stringify({mode,name,sha256:sha(b),ms:Math.round(performance.now()-start),
  basis:'静态规则核验；未执行游戏，无提交与回读',capabilities:Object.fromEntries(caps.map(k=>[k,typeof p[k]==='object'&&p[k]?'scoped-read':p[k]||null]))}));};
 for(const mode of process.env.PCG_HOLDOUT_ONLY==='1'?['holdout']:[...(process.env.PCG_NO_HISTORY==='1'?[]:['old','baselineHoldout','historicalPrior']),'known','holdout']){
  for(const [i,b] of samples.entries()){const e=realm(mode,i);
   const start=performance.now(),p=await e.PCG_GAME_COMPAT.inspect(b,sha(b).slice(0,10));print(mode,'original',b,p,start);
   // 已完整核实 trade 时不再生成只读降级证据 tradeRead。
   if(i>=1&&mode==='known')assert.ok(caps.every(k=>k==='tradeRead'?p.trade:p[k]));
   if(mode==='holdout'){assert.ok(p.ownedRoster&&p.xpRead&&p.roadRngRead&&p.eggOutcome&&p.eggRead&&p.tradeRead);assert.ok(!p.growth&&!p.tradeExecute&&!p.naturePurchase&&!p.nurseryExecute&&!p.padding&&!p.evolution);}
   if(i>=1&&['old','baselineHoldout'].includes(mode))assert.ok(!p.ownedRoster&&!p.xpRead&&!p.growth&&!p.evolution&&p.eggRead&&p.tradeRead);
  }
 }
 if(process.env.PCG_HOLDOUT_ONLY==='1')return;
 const e=realm('holdout'),source=samples[1].toString();
 const full=realm('known'); // 不删任何生产记录，新内容按自己的完整摘要进入实际 inspect。
 for(const [label,k] of [['经验证无关文案','ui'],['经验系数变化','scale'],['实际物价变化','price'],['撮合字段变化','match'],['实际在线交换费变化','feeRate']]){
  const b=Buffer.from(mutate(source,k)),h=sha(b);assert.ok(!expected.includes(h));
  const start=performance.now(),p=await full.PCG_GAME_COMPAT.inspect(b,h.slice(0,10));print('unregistered-inspect',label,b,p,start);
  assert.ok(p.ownedRoster);if(k==='scale'){assert.ok(!p.xpRead);assert.ok(!p.candy&&!p.growth);}else assert.ok(p.xpRead);
  if(k==='price')assert.ok(!p.naturePurchase);
  if(k==='match')assert.ok(!p.trade&&!p.tradeRead&&!p.tradeExecute);
  if(k==='feeRate')assert.ok(!p.tradeExecute);
 }
 // 变异只测局部合同本身；与上面的真实整包入口证据、下方单测的运行桥零提交证据区分。
 for(const [title,k] of tests){
  const s=mutate(source,k);assert.notEqual(s,source);const start=performance.now(),owned=e.PCG_NATIVE_CAPABILITIES.ownedProof(s),
    xp=e.PCG_NATIVE_CAPABILITIES.xpProof(s),egg=e.PCG_NATIVE_PREDICTION_CONTRACT.egg(s),trade=e.PCG_NATIVE_TRADE_CONTRACT.forecast(s);
  assert.equal(!!owned,k!=='uid');assert.equal(!!xp,!['scale','rank'].includes(k));if(k==='match')assert.equal(trade,null);else assert.ok(trade);
  console.log(JSON.stringify({mode:'scoped-mutation',name:title,sha256:sha(s),ms:Math.round(performance.now()-start),ownedRoster:!!owned,xpRead:!!xp,eggRead:!!egg,tradeRead:!!trade,basis:'局部静态核验，未执行游戏'}));
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
