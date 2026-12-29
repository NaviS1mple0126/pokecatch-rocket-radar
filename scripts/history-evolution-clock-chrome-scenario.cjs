// 真实 Chrome 原生正常校时与自然昼夜；正式 MAIN + 今日提示真实原生时间，合成账号，不联网、不消费。
'use strict';
async function historicalEvolutionClockScenario({data,T,game,N,expect,sleep,advance,clockTrace,inits,initErrors}){
 const m=game.getMon('timed-night'),d=game.getMon('timed-day');expect(m&&d&&T.Clock.sure===true&&T.Adventure.simulating===false,'实际原生自然时钟夹具未就绪');
 T.App.__historyFreeze();for(const r of T.STORY.REGIONS)if(r.dex)r.open=true;game.S.adv.unlocked=T.STORY.CHAPTERS.length;game.S.adv.chapter=0;game.S.adv.paused=true;
 let ready;for(let i=0;i<300;i++){ready=N.evolutionSummary();if(ready?.partial===true)break;await sleep(100);}expect(ready?.partial===true,'未知读基准未加载 '+JSON.stringify(N.compatStatus()));
 const snapshot=()=>JSON.stringify(game.S),eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),scope=N.liveScope();
 const expected=()=>[game.levelEvolution(m)?.to??null,game.levelEvolution(d)?.to??null].filter(x=>x!=null).sort((a,b)=>a-b);
 const read=()=>{const b=snapshot(),counter=clockTrace(),r=N.evolutionSummary();expect(r?.partial===true&&snapshot()===b&&eq(counter,clockTrace()),'真实原生自然时段触及存档或额外校时 '+JSON.stringify({counter,after:clockTrace(),r}));return r;};
 const base=new Date(Date.now());base.setDate(base.getDate()+1);base.setHours(7,0,0,0);
 const at=(h,min=0,ss=0,ms=0,days=0)=>{const x=new Date(+base);x.setDate(x.getDate()+days);x.setHours(h,min,ss,ms);return +x;};
 const checks=[];let oldNight;
 for(const [h,min,ss,ms,days] of [[7,59,59,999,0],[8,0,0,0,0],[9,59,59,999,0],[10,0,0,0,0],[12,0,0,0,0],[19,59,59,999,0],[20,0,0,0,0],[23,59,59,999,0],[0,0,0,0,1],[8,0,0,0,1]]){
  advance(at(h,min,ss,ms,days));const r=read(),rows=r.entries.filter(x=>['timed-night','timed-day'].includes(x.uid)),actual=rows.map(x=>x.to).sort((a,b)=>a-b),oracle=expected();expect(oracle.length===1&&eq(oracle,actual),'真实Chrome自然昼夜差分 '+JSON.stringify({h,min,ss,ms,days,actual,oracle,gameNow:game.now(),clock:T.Clock.steady()}));
  if(actual[0]===675)oldNight={...rows[0],scope};checks.push({h,min,ss,ms,days,actual,oracle});
 }
 expect(oldNight&&N.openEvolution(oldNight)?.ok===false&&!document.querySelector('#modal-root.open'),'跨昼夜旧提示仍打开错误目标');
 advance(at(12,0,0,0,1));game.setClock(Date.now()+200);try{expect(read().entries.some(x=>x.to===697),'真实同相位200ms误阻');}finally{game.setClock(null);}
 game.setClock(Date.now()+251);try{expect(!read().entries.some(x=>x.uid==='timed-day'||x.uid==='timed-night'),'真实超过250ms临时时间误放');}finally{game.setClock(null);}
 advance(at(19,59,59,950,1));game.setClock(Date.now()+100);try{expect(!read().entries.some(x=>x.uid==='timed-day'||x.uid==='timed-night'),'真实100ms跨边界误放');}finally{game.setClock(null);}
 expect(read().entries.some(x=>x.to===697),'恢复自然时钟未恢复实际日间提示');
 return {build:data.name,strict:true,productionNaturalClock:true,actualOriginalClock:true,checks,normalNoExtraHeadsOrWrites:true,staleNightDenied:true,nearAccepted:true,overRejected:true,crossBoundaryRejected:true,clockTrace:clockTrace(),initializedScreens:inits,initErrors,
  limits:'真实 Chrome 原生实际校时算法使用受控合成 HEAD；不登录、不联网；临时clock只由测试构造负例，不是生产操作。'};
}
module.exports={historicalEvolutionClockScenario};
