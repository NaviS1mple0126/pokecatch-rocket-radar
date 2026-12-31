// 培育屋内嵌只读预览：仅展开时取一次快照，不运行后台模拟或改变玩家的托管方案。
(function(root){
'use strict';
const sha='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';
const mark='<details id="pc-support-preview" class="pc-nursery-future"><summary>辅助位 · 放入前预览</summary><p id="pc-support-current"></p><div class="pc-support-controls"><label class="pc-support-filter"><span>查找辅助</span><input id="pc-support-search" type="search" placeholder="名称 / 编号 / 闪光" aria-label="查找辅助"></label><label class="pc-support-filter"><span>预览辅助</span><select id="pc-support-candidate" aria-label="预览辅助"></select></label><div class="pc-support-actions"><label class="pc-support-horizon">预测 <input id="pc-support-horizon" type="number" min="1" max="100" step="1" value="20" aria-label="预测祈愿次数"> 次</label><button type="button" id="pc-support-refresh">查询所选辅助</button></div></div><div id="pc-support-result" aria-live="polite"></div></details>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeNames={normal:'一般',fire:'火',water:'水',electric:'电',grass:'草',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'};
const describe=({key:k,value:v,twin,types,berry,inactive})=>inactive||({eggs:'亲代蛋闪光倍率 ×'+v,hatch:'孵化 '+v+' 分钟 · 双胞胎 '+twin+'%',level:'新产蛋孵化等级最高 '+v+'（按地区上限）',juice:'果汁额外加成 +'+Math.round(v*100)+'%',find:'每 '+v+' 分钟寻找树果',seek:'每 '+v+' 分钟寻找 '+(prizes[berry]||berry||'指定树果'),xp:'训练经验 +'+Math.round(v*100)+'%',typexp:(types?.map(t=>typeNames[t]||t).join('、')||'指定属性')+'训练经验 +'+Math.round(v*100)+'%',money:'每小时 '+v+' 金币',sweet:'每 '+v+' 小时收集神奇糖果',candy:'每 '+v+' 分钟收集经验糖果',geode:'每 '+v+' 小时寻找晶洞',copy:'复制相容辅助效果',away:'离线培育辅助',wish:'祈愿',spare:'与百变怪配合',lift:'强化相容辅助',polish:'与晶洞辅助配合'}[k]||'效果待核实');
const prizes={levels:'训练位升级',hatch:'孵化在槽蛋',egg:'闪光蛋',geode:'晶洞',money:'金币','rare-candy':'神奇糖果','exp-candy-big':'大经验糖果','berry-sitrus':'文柚果','golden-razz-berry':'金色蔓莓果','belue-berry':'靛莓果','starf-berry':'星桃果'};
const duration=ms=>{if(ms===0)return '就绪';if(!Number.isFinite(ms)||ms<0)return '待核实';const n=Math.ceil(ms/60000);return n<60?n+' 分钟':Math.floor(n/60)+' 小时'+(n%60?' '+n%60+' 分钟':'');};
const name=id=>root.PCG_MON_VISUALS?.name?.(id)||'#'+id;
const scope=s=>s?.trainer?.id!=null&&s.trainer.since!=null?s.trainer.since+':'+s.trainer.id+'|'+(s.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all'):'';
const eggName=p=>Number.isSafeInteger(p.eggId)&&p.eggId>0?name(p.eggId):'蛋种待核实';
const eggTag=p=>p.eggDuplicate===true?'重复转经验':p.eggShiny===false?'原生不出闪':p.eggNew===true?'新异色图鉴':p.eggRegistered===true?'异色已登记':'图鉴待核实';
function eggVisual(p){
 const art=Number.isSafeInteger(p.eggId)&&p.eggId>0?root.PCG_MON_VISUALS?.thumb?.(p.eggId,p.eggShiny===true,false)||'':'';
 return '<span class="pc-support-egg">'+art+'<span><b>'+esc(eggName(p))+'</b> <small class="pc-support-egg-tag">'+esc(eggTag(p))+'</small></span></span>';
}
function prizeText(p){
 if(p.key==='egg')return (p.eggShiny===false?'蛋奖励':'闪光蛋')+' · '+eggName(p)+' · '+eggTag(p);
 if(p.key==='levels')return '每只最多 +' +p.n+' 级';
 if(p.key==='geode')return (['普通','少见','稀有','传说','至尊'][p.t]||'等级 '+p.t)+'晶洞 ×'+p.n;
 if(p.key==='hatch')return '立即孵化当前在槽蛋（全部未就绪蛋）';
 return (prizes[p.key]||p.key)+(p.n!=null?' ×'+p.n:'');
}
function calendar(v){
 const rows=v.calendar;
 if(!Array.isArray(rows)||rows.length<1||rows.length>100)return '';
 const horizon=rows.length;
 const upgrade=rows.find(r=>r.prize.key==='levels'),full=rows.find(r=>r.all100===true),egg=rows.find(r=>r.prize.key==='egg');
 const when=r=>'第 '+r.k+' 次 · 还需祈愿 '+(r.k-v.k+1)+' 次（含该次）';
 const gain=r=>r.delta===0?' · 当前训练位无等级收益':r.delta>0?' · 共 +'+r.delta+' 级':'';
 const rowText=r=>r.prize.key==='levels'?'每只最多+'+r.prize.n+'级'+(r.all100?' · 全100':r.delta===0?' · 无收益':''):prizeText(r.prize);
 const list=rs=>'<div class="pc-support-calendar-list">'+rs.map(r=>'<div data-pcg-key="wish:'+r.k+'"'+(r.prize.key==='levels'?' class="pc-support-calendar-hit"':r.prize.key==='egg'?' class="pc-support-calendar-egg"':'')+'><small>第'+r.k+'次 · 余'+(r.k-v.k+1)+'</small>'+(r.prize.key==='egg'?eggVisual(r.prize):'<span>'+esc(rowText(r))+'</span>')+'</div>').join('')+'</div>';
 return '<section class="pc-support-calendar"><b>祈愿日历 · 未来 '+horizon+' 次</b><p><strong>最近升级</strong> '+(upgrade?esc(when(upgrade))+'<br>'+esc(prizeText(upgrade.prize)+gain(upgrade)):'未来'+horizon+'次内没有升级奖励')+'</p>'+
 '<p><strong>当前训练位全100</strong> '+(full?esc(when(full))+'<br>'+esc(prizeText(full.prize)+gain(full)):v.gainUnknown?'训练位收益待核对':'未来'+horizon+'次内无此有效升级机会')+'</p>'+
 '<p><strong>最近闪蛋</strong> '+(egg?esc(when(egg))+eggVisual(egg.prize):'未来'+horizon+'次内没有闪蛋奖励')+'</p>'+
 '<details><summary>查看全部 '+horizon+' 次奖励</summary>'+list(rows)+'</details>'+
 '<details class="pc-support-notes"><summary>预测口径与领取条件</summary><small>序号只随实际手动祈愿推进，每次冷却24小时，等待不能跳过。按目前成员、等级、有效阶和可用奖池逐次独立预测，不累计前序奖励；图鉴、库存或区域解锁变化后需重新核对。闪蛋直接孵出入库，无需空孵化位；重复蛋可能转经验。</small></details></section>';
}
function render(model) {
 if(!model.variants.length)return '<p>目前没有可预览的辅助位。请核对辅助位是否开放、电脑内是否有辅助成员。</p>';
 const cards=model.variants.map(v=>{
  const d=model.current.find(x=>x.uid===v.label), title=v.label==='current'?'当前辅助位':d?'若替换'+name(d.id):'若放入空位';
  if(v.blocked)return '<p><b>'+esc(title)+'</b> · '+esc(v.blocked)+'</p>';
  let detail=(v.replaceWait>0?'<p class="pc-support-verdict">暂不能实际替换 · 最早 '+esc(duration(v.replaceWait))+' 后（原生留置；仅假设预览）</p>':'')+(v.prerequisite?'<p>入驻前：'+esc(v.prerequisite)+'。这里只预览，不调队。</p>':'')+'<p>'+esc(describe(v))+' · '+(v.boost?'比克提尼强化：阶 '+esc(v.rank-v.boost)+' → '+esc(v.rank):'有效阶 '+esc(v.rank))+' · '+(v.hold===0?'可取回':'留置 '+esc(duration(v.hold)))+'</p>';
  if(v.key==='lift')detail+='<p>'+esc(v.boosts.length?v.boosts.map(b=>name(b.id)+' → 有效阶 '+b.rank).join('、'):'当前没有受到强化的另一只辅助')+'</p>';
  if(!v.prize)return '<article><b>'+esc(title)+'</b>'+detail+'<small>按当前组合；不预报下一次随机产物。</small></article>';
  const reward=v.prize,items=v.members||[],delta=items.reduce((n,m)=>n+m.after-m.level,0);
  const title2=reward.key!=='levels'?'下次不是升级：'+prizeText(reward):
    v.gainUnknown?'下次是升级：当前训练位收益待核对':!delta?'下次是升级，但当前训练位无等级收益':
    items.every(x=>x.after>=100)?'下次祈愿后，当前训练位全部达到 Lv.100':'下次是升级，但不会全部到 Lv.100';
  detail='<p class="pc-support-verdict"><strong>'+esc(title2)+'</strong></p>'+(reward.key==='egg'?eggVisual(reward):'')+detail+'<small>第 '+v.k+' 次 · 祈愿'+(v.cooldown?'还需 '+esc(duration(v.cooldown)):'已就绪')+'。放入不会自动许愿。</small>';
  if(v.recommendPending)detail+='<small>训练名单已变化，新增候补需重新核对推荐。</small>';
  if(v.members){detail+='<p>每只最多 +'+reward.n+' 级 · 当前共 +'+delta+' 级</p><div class="pc-support-rows">'+items.map(m=>'<div>'+esc(name(m.id))+'　Lv.'+m.level+' → <b>'+m.after+'</b></div>').join('')+'</div>';
   if(v.recommend?.length)detail+='<p>训练名单候补（需先手动入驻）：'+v.recommend.map(m=>esc(name(m.id))+' '+m.level+'→'+m.after).join('、')+'</p>';
  }
  return '<article><b>'+esc(title)+'</b>'+detail+calendar(v)+'</article>';
 });
 return cards[0]+(cards.length>1?'<details><summary>其他换位方案（'+(cards.length-1)+'）</summary>'+cards.slice(1).join('')+'</details>':'');
}
// 仅固定祈愿的原生依据参与硬失效；训练等级与候补名单是独立的展示状态。
const defaultWish=items=>items.filter(m=>m?.id===385).sort((a,b)=>Number(!!b.shiny)-Number(!!a.shiny)||(b.rank||0)-(a.rank||0)||String(a.uid).localeCompare(String(b.uid)))[0];
// 当前已审查构建的原生 SUPPORTS.mons；这里只列待核对的候选，不据此确认生效。
const supportIds=new Set([132,113,440,242,241,115,517,765,357,420,669,213,263,446,399,163,417,504,216,43,19,272,167,276,190,177,161,120,278,396,531,682,307,36,226,322,200,325,366,52,198,509,707,108,316,684,582,415,50,74,299,659,95,524,302,151,251,385,492,494,719]);
const rawCandidates=s=>[...(s.pension?.mons||[]).filter(x=>x.sup).map(x=>x.mon),...(s.mons||[]).filter(m=>supportIds.has(m.id)||supportIds.has(root.PC_FORM_DATA?.[m.id]?.base))].filter(Boolean);
const rankSort=(a,b)=>Number(b.id===385)-Number(a.id===385)||Number(!!b.shiny)-Number(!!a.shiny)||(b.rank||0)-(a.rank||0)||a.id-b.id||String(a.uid).localeCompare(String(b.uid));
function filterCandidates(items,query,selected){
 const tokens=String(query||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
 return items.slice().sort(rankSort).filter(m=>m.uid===selected||tokens.every(t=>(name(m.id)+' #'+m.id+(m.shiny?' 闪光'+name(m.id)+' 异色'+name(m.id)+' ✦ shiny':'' )).toLowerCase().includes(t)));
}
function eggPoolStamp(s){
 const mons=[...(s.mons||[]),...(s.pension?.mons||[]).map(r=>r.mon),
  ...(s.under?.slots||[]).flatMap(r=>(r?.mons||[]).filter(m=>!m?.lent)),
  s.tradeOut?.mon,...(s.worldOuts||[]).map(r=>r?.mon),s.tradeIn?.mon,...(s.mktOut||[]).map(r=>r?.mon)];
 return [Object.keys(s.dex||{}).filter(id=>s.dex[id]?.shiny).sort(),
  mons.filter(m=>m?.shiny).map(m=>m.id+':'+(m.reg||'')).sort(),
  s.link?.stash?.dex?Object.keys(s.link.stash.dex).filter(id=>s.link.stash.dex[id]?.shiny).sort():null,
  s.adv?.paidLeaders,s.keepDup];
}
function rewardStamp(s,live,uid){
 const f=m=>m&&[m.uid,m.id,m.reg,m.rank,m.shiny,!!m.lent];
 const helpers=s.pension?.mons?.filter(r=>r.sup)||[];
 const all=[...(s.mons||[]),...helpers.map(r=>r.mon)];
 const selected=all.find(m=>m.uid===uid)||defaultWish(all);
 return JSON.stringify([scope(s),live.supportSlots,s.pension?.open,s.pension?.prep?.wishes??0,s.pension?.prep?.wishAt??0,
  helpers.map(r=>[f(r.mon),r.at,r.hold]),f(selected),s.team?.includes(selected?.uid),s.road?.includes(selected?.uid),
  s.adv?.badges,s.adv?.unlocked,s.adv?.regions,s.boxSize,s.storage,s.mega?.open,s.link,selected?.id===385?eggPoolStamp(s):null]);
}
function trainingView(model,frame){
 const view=JSON.parse(JSON.stringify(model)),s=frame.s,q=new Set(frame.q);
 const saved=(s.pension?.mons||[]).filter(r=>!r.sup).map(r=>r.mon),live=frame.live.residents||saved;
 const savedByUid=new Map(saved.map(m=>[m.uid,m])),stock=new Map((s.mons||[]).map(m=>[m.uid,m]));
 const known=(base,m)=>base&&m&&base.uid===m.uid&&base.id===m.id&&base.reg===m.reg&&base.lent===!!m.lent&&Number.isSafeInteger(base.cap)&&base.cap>=1&&base.cap<=100;
 const project=(base,level,n)=>({...base,level,after:base.lent?level:Math.max(level,Math.min(base.cap,level+n))});
 for(const v of view.variants){
  if(!v.prize||!Array.isArray(v.basis))continue;
  const basis=new Map(v.basis.map(m=>[m.uid,m]));
  // 使用实时等级；落盘名单与实时名单不一致时不把旧收益当成当前值。
  const guests=live.map(m=>{
   const old=basis.get(m.uid),raw=savedByUid.get(m.uid);
   return known(old,raw)&&m.id===old.id&&Number.isSafeInteger(m.level)&&m.level>=1&&m.level<=100?{...old,level:m.level}:null;
  });
  const unknown=guests.some(m=>!m)||saved.length!==live.length;
  v.gainUnknown=unknown;
  for(const row of v.calendar||[]){
   if(row.prize.key!=='levels')continue;
   if(unknown){delete row.delta;delete row.all100;continue;}
   const ms=guests.map(m=>project(m,m.level,row.prize.n));
   row.delta=ms.reduce((sum,m)=>sum+m.after-m.level,0);row.all100=row.delta>0&&ms.every(m=>m.after===100);
  }
  if(v.prize.key==='levels'){
   v.members=unknown?undefined:guests.map(m=>project(m,m.level,v.prize.n));
   const opts=v.recommendBasis||[],available=opts.filter(m=>q.has(m.uid)&&known(m,stock.get(m.uid))&&!s.team?.includes(m.uid)&&!s.road?.includes(m.uid));
   v.recommendPending=[...q].some(uid=>stock.has(uid)&&!opts.some(m=>m.uid===uid));
   v.recommend=available.map(m=>project(m,stock.get(m.uid).level,v.prize.n)).filter(m=>m.after>m.level).sort((a,b)=>b.after-b.level-(a.after-a.level)).slice(0,4);
  }
 }
 return view;
}
function bind($,training) {
 const box=$('pc-support-preview'),select=$('pc-support-candidate'),status=$('pc-support-current'),out=$('pc-support-result'),refresh=$('pc-support-refresh'),horizon=$('pc-support-horizon'),search=$('pc-support-search');
 if(!box||!select||!out||!status||!refresh||!horizon||!search)return;
 let generation=0,reader,model=null,currentScope='',identity='',stamp='',lastHtml='',lastPulse=0,available=[];
 const cancel=()=>{generation++;reader?.close();reader=null;refresh.disabled=false;};
 function statusOnly(message){lastHtml='';out.textContent=message;}
 function reset(message){cancel();model=null;currentScope='';identity='';stamp='';available=[];search.value='';select.replaceChildren();status.textContent='';statusOnly(message);}
 function populate(candidates,uid){
  available=candidates;select.replaceChildren();
  const rows=filterCandidates(candidates,search.value,uid);
  for(const m of rows){const o=select.ownerDocument.createElement('option');o.value=m.uid;o.textContent=name(m.id)+(m.shiny?' ✦ 闪光':'')+' · 阶 '+(m.rank||0)+' · #'+m.id;select.appendChild(o);}
  if(uid&&rows.some(m=>m.uid===uid))select.value=uid;
 }
 function rawState(force=true,light=false){
  const raw=force?root.PCG_SAVE?.raw?.(true):null,s=force?(raw&&root.PCG_SAVE.parse(raw)):root.PCG_SAVE?.read?.(),live=root.PCG_NATIVE_NAVIGATION?.nurseryStatus?.({summary:true});
  if(!s||!live||live.lost!==false||scope(s)!==live.scope||(!light&&(!live.complete||!live.clockSure||!Number.isSafeInteger(live.gameTime))))throw Error('等待原生存档、账号和时钟就绪');
  return {raw,s,live,q:training?.(live.scope)||[]};
 }
 function prepare(b=rawState(false,true)){
  if(currentScope!==b.live.scope){reset('账号已变化，请选择辅助并查询。');currentScope=b.live.scope;}
  const quick=rawCandidates(b.s),old=select.value;
  const uid=quick.some(m=>m.uid===old)?old:defaultWish(quick)?.uid||quick.slice().sort(rankSort)[0]?.uid;
  populate(quick,uid);
  status.textContent='本地候选 · 实际效果未核对';
  if(!model)statusOnly(quick.length?'尚未查询。筛选或选择辅助、设置预测次数后，点击查询。':'未读到辅助候选，核对库存后再查询。');
 }
 function display(b){
  const view=trainingView(model,b),html=render(view)+'<small>按当前原生快照；实际入驻和许愿由玩家决定。</small>';
  if(html===lastHtml)return;
  // 训练位升级时保留已展开的日历和滚动位置。
  const opened=Array.from(out.querySelectorAll?.('details')||[],e=>e.open),scrolls=Array.from(out.querySelectorAll?.('.pc-support-calendar-list')||[],e=>e.scrollTop);
  if(!root.PCG_MON_VISUALS?.patchHTML?.(out,html))out.innerHTML=html;lastHtml=html;
  Array.from(out.querySelectorAll?.('details')||[]).forEach((e,i)=>{if(opened[i]!==undefined)e.open=opened[i];});
  Array.from(out.querySelectorAll?.('.pc-support-calendar-list')||[]).forEach((e,i)=>{if(scrolls[i]!==undefined)e.scrollTop=scrolls[i];});
 }
 async function run(uid=select.value){
  if(!box.open||reader)return;cancel();model=null;statusOnly('正在核对祈愿，仅读取游戏副本…');const seq=generation;
  let r,timer;
  const wait=promise=>typeof root.setTimeout==='function'?Promise.race([promise,new Promise((_,reject)=>{timer=root.setTimeout(()=>reject(Error('读取超时，请稍后重试')),20000);})]).finally(()=>root.clearTimeout(timer)):promise;
  try{
   const n=Number(horizon.value);if(!Number.isSafeInteger(n)||n<1||n>100){statusOnly('请输入1至100之间的整数');return;}
   const a=rawState(),p=root.PCG_RAID_POOL;if(!p?.openReader)throw Error('当前只读预测通道不可用');
   if(currentScope!==a.live.scope){prepare(a);uid=select.value;}
   if(!uid){prepare(a);uid=select.value;}
   if(String(search.value||'').trim()){
    const matches=filterCandidates(available,search.value,null);
    if(!matches.length){statusOnly('没有匹配的辅助，请修改查找内容。');return;}
    if(!matches.some(m=>m.uid===uid)){uid=matches[0].uid;populate(available,uid);}
   }
   if(!uid){statusOnly('请选择辅助后再查询。');return;}
   const before=rewardStamp(a.s,a.live,uid);
   refresh.disabled=true;r=p.openReader(a.raw);reader=r;const [lane]=await wait(r.ready),build=p.identity();
   if(seq!==generation)return;
   if(build?.split('|').pop()!==sha){statusOnly('当前游戏构建的祈愿规则尚未核实');return;}
   const result=await wait(lane.task('nurserySupport',{uid,training:a.q,now:a.live.gameTime,horizon:n},a.raw)),b=rawState();
   if(seq!==generation)return;
   if(result.variants?.some(v=>v.prize&&v.calendar?.length!==n))throw Error('祈愿预测数量核对失败');
   if(b.live.scope!==currentScope){prepare(b);return;}
   if(Number(horizon.value)!==n||before!==rewardStamp(b.s,b.live,uid)||build!==p.identity()){
    statusOnly('祈愿依据已变化，请重新查询。');return;
   }
   model=result;identity=build;stamp=rewardStamp(b.s,b.live,model.uid);populate(model.candidates,model.uid);
   status.textContent='辅助位 '+model.current.length+'/'+model.slots+' · '+(model.current.map(m=>name(m.id)+'：'+describe(m)+'（有效阶 '+m.rank+'，'+(m.hold?'留置 '+duration(m.hold):'可取回')+(m.key==='wish'?'，祈愿'+duration(m.cooldown):'')+'）').join('、')||'暂无辅助');
   display(b);
  }catch(e){if(seq===generation){statusOnly('未能预览：'+String(e.message||e));}}
  finally{r?.close();if(seq===generation){reader=null;refresh.disabled=false;}}
 }
 search.oninput=()=>{
  populate(available,select.value);
  const matches=filterCandidates(available,search.value,null);
  if(String(search.value||'').trim()){
   status.textContent=matches.length?'匹配 '+matches.length+' 只；查询时使用所选匹配项或第一个匹配项。':'没有匹配辅助，请修改查找内容。';
  }else status.textContent='候选已列出，请选择后查询实际效果。';
 };
 const invalidate=message=>{cancel();model=null;statusOnly(message);};
 const enter=e=>{if(e.key==='Enter'){e.preventDefault();run();}};
 search.onkeydown=enter;horizon.onkeydown=enter;
 horizon.oninput=()=>invalidate('预测次数已改变，点击查询后查看新日历。');
 select.onchange=()=>invalidate('辅助已切换，点击查询后核对新组合。');
 box.ontoggle=()=>{if(!box.open){cancel();model=null;statusOnly('尚未查询');return;}try{prepare();}catch(e){statusOnly(String(e.message||e));}};
 refresh.onclick=()=>run();
 return {pulse(){
  if(!box.open||Date.now()-lastPulse<1000)return;lastPulse=Date.now();
  try{
   const b=rawState(false,true),p=root.PCG_RAID_POOL;
   if(currentScope!==b.live.scope){prepare(b);return;}
   if(model&&(!identity||p?.identity()!==identity||rewardStamp(b.s,b.live,model.uid)!==stamp||!b.live.complete||!b.live.clockSure)){
    invalidate('祈愿依据已变化，请重新查询。');
   }
   if(model)display(b);
  }catch{if(currentScope&&model)invalidate('原生状态待核实，请恢复后重新查询。');}
 }};
}
root.PCG_NURSERY_SUPPORT_UI={markup:()=>mark,bind,render,scope,trainingView,rewardStamp,defaultWish,filterCandidates};
if(typeof module!=='undefined'&&module.exports)module.exports=root.PCG_NURSERY_SUPPORT_UI;
})(typeof window!=='undefined'?window:globalThis);
