'use strict';
// 当前真实原包及生产桥，隔离合成账号；绝不连接实际玩家。
const assert=require('node:assert/strict'),fs=require('node:fs'),{attach}=require('./historical-bridge-harness.cjs'),{openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs');
const file=process.argv[2],raw=fs.readFileSync(file),now=Date.parse('2026-12-31T01:00:00Z'),mon=(id,uid,level=20,rank=0)=>({id,uid,level,rank,xp:0,shiny:true,reg:'kanto'});
const model=()=>{const s=fixture();s.lastTick=now;s.adv.unlocked=100;s.adv.badges=['Maître'];s.pension={pts:50000,tick:now,laid:0,bx:0,egg:0,eggGoal:240*60000,prep:{wishes:27},mons:[{mon:mon(1,'train-old'),candy:0},{mon:mon(4,'manual'),candy:0},{mon:mon(531,'support-old'),sup:1,at:now-7*3600000,candy:0}],eggs:[]};s.mons.push(mon(385,'j',100,4),mon(7,'train-new',10),mon(25,'train-add',15),mon(494,'v',100,3),mon(132,'ditto'));return s;};
function open(s){const l=openHistoricalGame(file,s,{originalBusiness:true,fullModules:true,clockFixture:true});attach(l,raw,{holdout:false,modules:['nursery-eta.js','native-nursery-guest.js','cloud-account-epoch.js','nursery-strategy-session.js','native-nursery-strategy.js'],probeExpression:'PCG_NATIVE_NAVIGATION.nurseryCycle([])',ready:x=>x?.guestReady===true});return l;}
const l=open(model());
const result=l.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,M=PCG_NURSERY_STRATEGY_SESSION,scope=N.liveScope();
 g.S.pension.tick=g.time();g.save();try{T.App.show('pokedex')}catch{}
 const plan={scope,beforeGuests:['train-old','manual'],beforeSupports:['support-old'],guests:['train-new','manual','train-add'],supports:['j'],training:['train-old','train-new','train-add'],parents:[],replaceSupports:['support-old']};
 const st=N.nurseryStrategyStatus(),arm=N.nurseryStrategyArm(plan);
 if(!st.ok||!arm.ok||arm.steps.length!==3)throw Error('原生安排授权失败 '+JSON.stringify({st,arm,save:g.S.pension,layout:PCG_NURSERY_ETA.supportLayout(g.S.pension,T.CONFIG.PENSION),func:String(g.swapPension),left:String(g.supportLeft)}));
 const done=[];
 for(let i=0;i<arm.steps.length;i++){
  const record={v:1,scope,token:'step-'+i,at:Date.now(),step:arm.steps[i]};if(!M.validRecord(record,scope)||N.nurseryStrategyReceipt(record).kind!=='before')throw Error('原生操作前日志核对失败');
  const r=N.nurseryStrategyAct(arm.grant,i,arm.steps[i]);
  if(!r.ok||N.nurseryStrategyReceipt(record).kind!=='after')throw Error('第'+i+'步原生安排回执失败 '+JSON.stringify({r,record,status:N.nurseryStrategyStatus(),disk:runtime.savedCopy().pension,actual:g.S.pension}));
  done.push(r.step);
 }
 const replay=N.nurseryStrategyAct(arm.grant,0,arm.steps[0]);if(replay.called!==false)throw Error('旧凭证重放');
 const disk=runtime.savedCopy();if(disk.pension.prep.wishes!==27||disk.pension.mons.map(r=>r.mon.uid).join(',')!=='train-new,manual,train-add,j'||disk.pension.eggs.length||T.App.current!=='pokedex')throw Error('实际落盘或原生页变化 '+JSON.stringify({disk:disk.pension,page:T.App.current}));
 return {done,page:T.App.current,replay,recovered:N.nurseryStrategyReceipt({v:1,scope,token:'last',at:Date.now(),step:arm.steps.at(-1)}).kind};
})()`);
console.log(JSON.stringify({sha:l.sha,result}));

const n=open(model());
const cases=n.runJSON(`(()=>{const N=PCG_NATIVE_NAVIGATION,g=T.Game,initial=${JSON.stringify(JSON.stringify(model()))},out=[];
 const reset=(change)=>{runtime.restore(initial);const s=g.S;change?.(s);s.pension.tick=g.time();g.save();try{T.App.show('pokedex')}catch{}return s;};
 const plan=(patch={})=>({scope:N.liveScope(),beforeGuests:['train-old','manual'],beforeSupports:['support-old'],guests:['train-new','manual'],supports:['j'],training:['train-old','train-new'],parents:[],replaceSupports:['support-old'],...patch});
 const roster=()=>g.S.pension.mons.map(x=>x.mon.uid),assertDeny=(name,p)=>{const old=JSON.stringify(g.S),r=N.nurseryStrategyArm(p);if(r?.ok||JSON.stringify(g.S)!==old)throw Error(name+' 应拒绝且不修改 '+JSON.stringify(r));out.push({name,reason:r?.reason});};
 reset(s=>{s.pension.mons.find(r=>r.sup).at=g.time()-2*3600000;});assertDeny('仍在原生留置',plan());
 reset();assertDeny('手工成员不在授权名单',plan({guests:['train-new']}));
 reset();assertDeny('原亲代受保护',plan({parents:['train-old']}));
 reset();assertDeny('错账号',plan({scope:'99:88|all'}));
 reset(s=>{s.team.push('train-new')});assertDeny('原队成员不退队',plan());
 reset(s=>{s.mons.find(m=>m.uid==='train-new').lent=true});assertDeny('外借成员不操作',plan());
 reset();assertDeny('旧名单身份阶变化',plan({members:[{uid:'j',id:385,rank:2,shiny:true}]}));
 reset();assertDeny('祈愿序号已变化的旧方案',plan({wishProof:{wishes:26,wishAt:0}}));
 reset();const oldWish=N.nurseryStrategyArm(plan({wishProof:{wishes:27,wishAt:0}}));if(!oldWish.ok)throw Error('当前真实序号授权失败');g.S.pension.prep.wishes=28;g.save();const staleWish=N.nurseryStrategyAct(oldWish.grant,0,oldWish.steps[0]);if(staleWish.called!==false)throw Error('祈愿实际序号变化后旧方案仍有效');out.push({name:'祈愿序号变化不继续旧安排',stale:staleWish.called});
 reset(s=>{s.mons.push({...s.mons.find(m=>m.uid==='j'),uid:'j-other',rank:3});});
 const a=N.nurseryStrategyArm(plan({members:[{uid:'j',id:385,rank:4,shiny:true}]})),old=roster();
 const tamper=N.nurseryStrategyAct(a.grant,0,{...a.steps[0],uid:'j-other'});if(!a.ok||tamper.called!==false||JSON.stringify(roster())!==JSON.stringify(old))throw Error('同名不同UID错误执行');
 const correct=N.nurseryStrategyArm(plan()),placed=N.nurseryStrategyAct(correct.grant,0,correct.steps[0]);if(!placed.ok||!runtime.savedCopy().pension.mons.some(x=>x.mon.uid==='j'&&x.sup)||!runtime.savedCopy().mons.some(m=>m.uid==='j-other'))throw Error('同名指定UID未正确安排');N.nurseryStrategyDisarm(correct.grant);out.push({name:'精确同名UID',wrong:tamper.called,right:placed.ok});
 reset();const auto=N.nurseryArm(N.liveScope(),[{uid:'train-old',target:100}],false,[],'train');if(!auto?.ok)throw Error('原托管授权夹具失败 '+JSON.stringify(auto));assertDeny('原托管未暂停',plan());N.nurseryDisarm(auto.grant);
 reset();const pre=N.nurseryStrategyArm(plan());if(!pre.ok)throw Error('刷新前准备失败');const snapshot=JSON.stringify(g.S);runtime.restore(snapshot);
 const stale=N.nurseryStrategyAct(pre.grant,0,pre.steps[0]);if(stale.called!==false)throw Error('同账号变更存档引用后旧原生凭证有效');out.push({name:'同账号刷新/引用变更',stale:stale.called});
 reset();const swap=g.swapPension;g.swapPension=()=>{throw Error('替换实现不应调用')};assertDeny('未知同名原生入口',plan());g.swapPension=swap;
 const breeding=(s,full)=>{s.pension.mons.push({mon:s.mons.find(m=>m.uid==='ditto'),sup:1,at:g.time()-7*3600000,candy:0});s.mons=s.mons.filter(m=>m.uid!=='ditto');if(full){s.pension.eggs=Array.from({length:4},(_,i)=>({uid:'e'+i,id:25,k:i,laidAt:g.time()-60000,hatchAt:g.time()+1800000,shiny:true,reg:'kanto'}));s.pension.laid=4;}};
 const bp=(patch={})=>plan({beforeSupports:['support-old','ditto'],supports:['j','ditto'],...patch});
 reset(s=>breeding(s,false));assertDeny('空蛋位新增非授权亲代',bp());
 reset(s=>breeding(s,false));const risk=N.nurseryStrategyArm(bp({allowBreedingRisk:true}));if(!risk.ok)throw Error('已明确允许且原生资格已核实的风险方案被挡 '+JSON.stringify(risk));for(let i=0;i<risk.steps.length;i++)if(!N.nurseryStrategyAct(risk.grant,i,risk.steps[i]).ok)throw Error('明确风险安排失败');out.push({name:'明确风险安排不增加蛋槽',eggs:g.S.pension.eggs.length});
 reset(s=>breeding(s,true));const full=N.nurseryStrategyArm(bp());if(!full.ok)throw Error('满蛋位不应阻塞合法安排 '+JSON.stringify({full,disk:runtime.savedCopy().pension,actual:g.S.pension,status:N.nurseryStrategyStatus()}));for(let i=0;i<full.steps.length;i++){const r=N.nurseryStrategyAct(full.grant,i,full.steps[i]);if(!r.ok)throw Error('满蛋位安排失败 '+JSON.stringify({r,full,disk:runtime.savedCopy().pension,actual:g.S.pension}));}if(g.S.pension.eggs.length!==4)throw Error('满蛋位不应改变');out.push({name:'满四蛋位安排成功',eggs:g.S.pension.eggs.length});
 reset(s=>breeding(s,false));assertDeny('定向繁育的百变怪不挪走',plan({beforeSupports:['support-old','ditto'],supports:['support-old','j'],replaceSupports:['ditto'],parents:['manual']}));
 reset();const failure=N.nurseryStrategyArm(plan());if(!failure.ok)throw Error('保存故障准备失败');const rec={v:1,scope:N.liveScope(),token:'save-denied',at:Date.now(),step:failure.steps[0]};runtime.clock.saveDenied=true;
 const lost=N.nurseryStrategyAct(failure.grant,0,failure.steps[0]),replay=N.nurseryStrategyAct(failure.grant,0,failure.steps[0]),unsettled=N.nurseryStrategyReceipt(rec);if(lost?.ok||lost.called!==true||replay.called!==false||unsettled?.ok)throw Error('保存故障误确认或重发 '+JSON.stringify({lost,replay,unsettled}));
 runtime.clock.saveDenied=false;g.save();const recovered=N.nurseryStrategyReceipt(rec);if(recovered.kind!=='after')throw Error('下一次真实原生保存后回执待核实 '+JSON.stringify(recovered));out.push({name:'保存故障不重发',lost:lost.unknown,replay:replay.called,recovered:recovered.kind});
 return out;
})()`);
console.log(JSON.stringify({sha:n.sha,cases}));
