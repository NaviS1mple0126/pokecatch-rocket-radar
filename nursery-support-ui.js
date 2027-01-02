// 培育屋内嵌只读预览：仅展开时取一次快照，不运行后台模拟或改变玩家的托管方案。
(function(root){
'use strict';
const mark='<details id="pc-support-preview" class="pc-nursery-future"><summary>辅助位 · 放入前预览</summary><p id="pc-support-current" class="pc-support-live" role="status"></p><div class="pc-nursery-tabs pc-support-subtabs" role="tablist" aria-label="辅助位功能"><button type="button" id="pc-support-strategy-tab" role="tab" aria-selected="true">智能策略</button><button type="button" id="pc-support-forecast-tab" role="tab" aria-selected="false">效果预测</button></div><section id="pc-support-auto-box" class="pc-support-auto" hidden><div class="pc-support-auto-head"><button type="button" id="pc-support-auto-toggle" role="switch" aria-checked="false" aria-label="自动辅助轮换">自动辅助 · 关</button><strong id="pc-support-auto-mode">随托管模式</strong></div><p id="pc-support-auto-state" role="status">等待培育屋配置</p><button type="button" id="pc-support-egg-aware" role="switch" aria-checked="false" aria-label="定向蛋序协同">定向蛋序协同 · 关</button><div class="pc-nursery-bar"><select id="pc-support-temp-home" aria-label="归还的原辅助"></select><select id="pc-support-temp-borrow" aria-label="指定临时强化辅助"></select><button type="button" id="pc-support-temp-toggle">临时辅助 · 关</button><button id="pc-support-temp-auto" type="button">自动选择电脑辅助 · 关</button><button type="button" id="pc-support-temp-clear">清除配对</button></div><p id="pc-support-temp-status"></p><div id="pc-support-auto-locks" class="pc-support-auto-locks"></div><details><summary>自动辅助规则</summary><small>仅在培育屋托管运行时，自动选择已核实且严格更优的非消费辅助。锁定、定向亲代、原生留置及基拉祈祈愿组合保持；不会自动许愿或喂果。每次只核实一个位置。开关和锁定修改不需要刷新。</small></details></section><div class="pc-support-controls"><label class="pc-support-filter"><span>搜索</span><input id="pc-support-search" type="search" placeholder="名称 / 编号 / 闪光" aria-label="查找辅助"></label><label class="pc-support-filter"><span>预览对象</span><select id="pc-support-candidate" aria-label="预览辅助"></select></label><div class="pc-support-actions"><label class="pc-support-horizon">预测 <input id="pc-support-horizon" type="number" min="1" max="100" step="1" value="20" aria-label="预测祈愿次数"> 次</label><button type="button" id="pc-support-refresh">查询所选辅助</button></div></div><div id="pc-support-recovery" aria-live="polite"></div><div id="pc-support-result" aria-live="polite"></div></details>';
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
 return '<section class="pc-support-calendar"><b>祈愿日历 · 未来 '+horizon+' 次</b><div class="pc-support-calendar-summary"><p><strong>最近升级</strong> '+(upgrade?esc(when(upgrade))+'<br>'+esc(prizeText(upgrade.prize)+gain(upgrade)):'未来'+horizon+'次内没有升级奖励')+'</p>'+
 '<p><strong>当前训练位全100</strong> '+(full?esc(when(full))+'<br>'+esc(prizeText(full.prize)+gain(full)):v.gainUnknown?'训练位收益待核对':'未来'+horizon+'次内无此有效升级机会')+'</p>'+
 '<p><strong>最近闪蛋</strong> '+(egg?esc(when(egg))+eggVisual(egg.prize):'未来'+horizon+'次内没有闪蛋奖励')+'</p></div>'+
 '<details><summary>查看全部 '+horizon+' 次奖励</summary>'+list(rows)+'</details>'+
 '<details class="pc-support-notes"><summary>预测口径与领取条件</summary><small>序号只随实际手动祈愿推进，每次冷却24小时，等待不能跳过。按目前成员、等级、有效阶和可用奖池逐次独立预测，不累计前序奖励；图鉴、库存或区域解锁变化后需重新核对。闪蛋直接孵出入库，无需空孵化位；重复蛋可能转经验。</small></details></section>';
}
function render(model) {
 if(!model.variants.length)return '<p>目前没有可预览的辅助位。请核对辅助位是否开放、电脑内是否有辅助成员。</p>';
 const cards=model.variants.map(v=>{
  const d=model.current.find(x=>x.uid===v.label), title=v.daily?'基拉祈 · 每日祈愿':v.label==='current'?'当前辅助位':d?'若替换'+name(d.id):'若放入空位';
  if(v.blocked)return '<p><b>'+esc(title)+'</b> · '+esc(v.blocked)+'</p>';
  let detail=(v.replaceWait>0?'<p class="pc-support-verdict">暂不能实际替换 · 最早 '+esc(duration(v.replaceWait))+' 后（原生留置；仅假设预览）</p>':'')+(v.prerequisite?'<p>入驻前：'+esc(v.prerequisite)+'。这里只预览，不调队。</p>':'')+'<p>'+esc(describe(v))+' · '+(v.boost?'比克提尼强化：阶 '+esc(v.rank-v.boost)+' → '+esc(v.rank):'有效阶 '+esc(v.rank))+' · '+(v.hold===0?'可取回':'留置 '+esc(duration(v.hold)))+'</p>';
  if(v.daily)detail='<p>独立祈愿 · 巴黎时间每日零点重置 · 原生选定阶 '+esc(v.rank)+'</p>';
  if(v.key==='lift')detail+='<p>'+esc(v.boosts.length?v.boosts.map(b=>name(b.id)+' → 有效阶 '+b.rank).join('、'):'当前没有受到强化的另一只辅助')+'</p>';
  if(!v.prize)return '<article><b>'+esc(title)+'</b>'+detail+'<small>按当前组合；不预报下一次随机产物。</small></article>';
  const reward=v.prize,items=v.members||[],delta=items.reduce((n,m)=>n+m.after-m.level,0);
  const title2=reward.key!=='levels'?'下次不是升级：'+prizeText(reward):
    v.gainUnknown?'下次是升级：当前训练位收益待核对':!delta?'下次是升级，但当前训练位无等级收益':
    items.every(x=>x.after>=100)?'下次祈愿后，当前训练位全部达到 Lv.100':'下次是升级，但不会全部到 Lv.100';
  detail='<p class="pc-support-verdict"><strong>'+esc(title2)+'</strong></p>'+(reward.key==='egg'?eggVisual(reward):'')+detail+'<small>第 '+v.k+' 次 · 祈愿'+(v.cooldown?'还需 '+esc(duration(v.cooldown)):'已就绪')+(v.daily?'。请在游戏内许愿。':'。放入不会自动许愿。')+'</small>';
  if(v.recommendPending)detail+='<small>训练名单已变化，新增候补需重新核对推荐。</small>';
  if(v.members){detail+='<p>每只最多 +'+reward.n+' 级 · 当前共 +'+delta+' 级</p><div class="pc-support-rows">'+items.map(m=>'<div>'+esc(name(m.id))+'　Lv.'+m.level+' → <b>'+m.after+'</b></div>').join('')+'</div>';
   if(v.recommend?.length)detail+='<p>训练名单候补（需先手动入驻）：'+v.recommend.map(m=>esc(name(m.id))+' '+m.level+'→'+m.after).join('、')+'</p>';
  }
  return '<article><b>'+esc(title)+'</b>'+detail+calendar(v)+'</article>';
 });
 return cards[0]+(cards.length>1?'<details><summary>其他换位方案（'+(cards.length-1)+'）</summary>'+cards.slice(1).join('')+'</details>':'');
}
// 策略与效果预测共用原生快照，计划只针对下一次祈愿；真实安排另经独立授权执行。
const monArt=(id,shiny)=>Number.isSafeInteger(id)?root.PCG_MON_VISUALS?.thumb?.(id,shiny===true,false)||'':'';
const variantTitle=(model,v)=>v.daily?'独立祈愿（不占辅助位）':v.label==='current'?'当前辅助位':v.label==='free'?'放入空辅助位':'替换 '+name(model.current.find(m=>m.uid===v.label)?.id);
const strategyMethod=method=>method==='gain'?'最大等级收益':'优先毕业';
const variantFor=(model,label)=>model.variants.find(v=>v.label===label)||model.variants.find(v=>!v.blocked&&!v.prerequisite&&!v.replaceWait)||model.variants.find(v=>!v.blocked)||model.variants[0];
const uidList=list=>Array.isArray(list)?list.filter(m=>m&&typeof m.uid==='string').map(m=>m.uid):[];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sameMembers=(a,b)=>a.length===b.length&&a.every(uid=>b.includes(uid));
const membershipStamp=b=>{
 const ctx=b.ctx,ids=new Set([...(ctx?.trainingTargets||[]).map(q=>q.uid),...(ctx?.parentUids||[]),...(b.s.pension?.mons||[]).map(r=>r.mon?.uid)]);
 const f=m=>[m.uid,m.id,m.reg,m.rank,!!m.shiny,!!m.lent,b.s.team?.includes(m.uid),b.s.road?.includes(m.uid)];
 return JSON.stringify([ctx?.trainingTargets,ctx?.parentUids,(b.s.pension?.mons||[]).map(r=>[!!r.sup,r.mon&&f(r.mon)]),(b.s.mons||[]).filter(m=>ids.has(m.uid)||m.id===494).map(f)]);
};
function refreshStrategy(strategy,frame){
 if(!strategy?.available)return strategy;
 const shared=root.PCG_NURSERY_STRATEGY_PLAN;
 if(!shared?.refreshBasis||!shared?.recommend)throw Error('策略计算模块尚未加载');
 const levels=new Map([...(frame.s.mons||[]),...(frame.s.pension?.mons||[]).map(r=>r.mon)].filter(Boolean).map(m=>[m.uid,m.level]));
 for(const m of frame.live.residents||[])if(m?.uid&&Number.isSafeInteger(m.level))levels.set(m.uid,m.level);
 const basis=shared.refreshBasis(strategy.basis,levels,strategy.amount);
 if(!basis)throw Error('训练等级待核实');
 const graduate=shared.recommend(basis,strategy.slots,strategy.parentKnown,strategy.dittoActive,'graduate',strategy.amount);
 const gain=shared.recommend(basis,strategy.slots,strategy.parentKnown,strategy.dittoActive,'gain',strategy.amount);
 if(!graduate||!gain)throw Error('策略组合待核实');
 return {...strategy,basis,graduate,gain};
}
function arrangement(model,v,method,frame){
 const ctx=frame.ctx,raw=frame.s;
 if(!ctx?.ready)return {reason:'等待训练及繁育名单核实'};
 if(!ctx.idle)return {reason:'请先停止培育屋托管并核对未完成操作'};
 if(!v||v.blocked||v.prerequisite||v.replaceWait)return {reason:v?.blocked||v?.prerequisite||(v?.replaceWait?'需等待原生留置结束':'没有可执行方案')};
 if(v.key!=='wish'||!v.prize)return {reason:'本阶段仅支持基拉祈智能安排；其他效果仍可预测'};
 if(v.strategyStale)return {reason:'训练名单或入驻条件变化，请重新查询策略'};
 const beforeGuests=(raw.pension?.mons||[]).filter(r=>!r.sup).map(r=>r.mon.uid),beforeSupports=(raw.pension?.mons||[]).filter(r=>r.sup&&!r.lay).map(r=>r.mon.uid);
 if(!sameMembers(beforeSupports,uidList(model.current)))return {reason:'实际辅助位已经变化，请重新查询'};
 const training=(ctx.trainingTargets||[]).map(q=>q.uid),parents=ctx.parentUids||[];
 let supports=[...beforeSupports],guests=[...beforeGuests],replaceSupports=[],breedingRisk=[];
 if(v.label==='free'){if(supports.includes(model.uid)||supports.length>=model.slots)return {reason:'辅助空位已经变化'};supports.push(model.uid);}
 else if(!v.daily&&v.label!=='current'){
  const i=supports.indexOf(v.label);if(i<0||supports.includes(model.uid))return {reason:'替换目标已经变化'};
  const old=model.current.find(m=>m.uid===v.label);
  if(parents.includes(v.label)||old?.key==='eggs'&&parents.length)return {reason:'需保留繁育辅助，请选择另一辅助位或先调整繁育名单'};
  supports[i]=model.uid;replaceSupports=[v.label];
 }
 if(v.prize.key==='levels'){
  const selected=v.strategy?.[method];
  if(!selected||selected.blocked||!Array.isArray(selected.members))return {reason:selected?.blocked||'当前训练位安排尚未核实'};
  guests=uidList(selected.members);
  if(guests.length>4||new Set(guests).size!==guests.length)return {reason:'目标训练位异常'};
  if(beforeGuests.some(uid=>!guests.includes(uid)&&(!training.includes(uid)||parents.includes(uid))))return {reason:'保留非名单成员及繁育亲代'};
  if(guests.some(uid=>!beforeGuests.includes(uid)&&!training.includes(uid)))return {reason:'候补不在授权训练名单'};
  const risk=selected.breedingRisk;if(guests.some(uid=>!beforeGuests.includes(uid))&&risk?.unknown&&risk.dittoActive!==false)return {reason:'新增成员的原生产蛋条件待核实'};breedingRisk=risk?.added||[];
 }
 const ids=new Set([...beforeGuests,...beforeSupports,...guests,...supports]),all=[...(raw.mons||[]),...(raw.pension?.mons||[]).map(r=>r.mon)];
 const members=all.filter(m=>ids.has(m.uid)).map(m=>({uid:m.uid,id:m.id,shiny:!!m.shiny,rank:m.rank||0}));
 if(members.length!==ids.size)return {reason:'目标个体缺失，请重新查询'};
 if(equal(beforeGuests,guests)&&equal(beforeSupports,supports))return {reason:'已经按方案就位，无需安排',ready:true};
 return {payload:{scope:frame.live.scope,beforeGuests,beforeSupports,guests,supports,training,parents:[...parents],replaceSupports,members,wishProof:{wishes:raw.wish?.n??raw.pension?.prep?.wishes??0,wishAt:raw.wish?.at??raw.pension?.prep?.wishAt??0},...(breedingRisk.length?{allowBreedingRisk:true}: {})},target:v.label,breedingRisk};
}
function currentCards(model){
 if(!model.current?.length)return '<p class="pc-support-empty">辅助位空闲 '+model.slots+' 个</p>';
 return '<div class="pc-support-helper-grid">'+model.current.map(m=>'<div data-pcg-key="helper:'+esc(m.uid)+'" class="pc-support-helper">'+monArt(m.id,model.candidates?.find(c=>c.uid===m.uid)?.shiny??m.shiny)+'<div><b>'+esc(name(m.id))+'</b><small>'+esc(describe(m))+'</small><small>阶 '+esc(m.rank)+' · '+(m.hold?'留置 '+esc(duration(m.hold)):'可取回')+(m.key==='wish'?' · 祈愿'+esc(duration(m.cooldown)):'')+'</small></div></div>').join('')+'</div>';
}
function planRows(plan){
 if(!plan||!Array.isArray(plan.members))return '';
 return '<div class="pc-support-plan-rows">'+plan.members.map(m=>'<div data-pcg-key="trainee:'+esc(m.uid)+'">'+monArt(m.id,m.shiny)+'<div><b>'+esc(name(m.id))+'</b><small>'+esc(m.current?'当前在位':'安排入驻')+(m.protected?' · 保留':'')+(m.target===null||m.target===undefined?' · 上限 Lv.'+esc(m.cap??100):' · 目标 Lv.'+esc(m.target))+'</small></div><strong>Lv.'+esc(m.level)+' → '+esc(m.after)+'</strong></div>').join('')+'</div>';
}
function renderStrategy(model,frame,{label='',method='graduate',confirmed=false,executing=false,available=false,recovery=false}={}){
 const v=variantFor(model,label);
 let html='<section class="pc-support-strategy"><h4>当前辅助 '+model.current.length+' / '+model.slots+'</h4>'+currentCards(model);
 if(!v)return html+'<p>没有可行组合；请核对辅助位和电脑成员。</p></section>';
 html+='<section class="pc-support-strategy-recommend"><div class="pc-support-strategy-title"><b>拟定方案</b><label>位置 <select id="pc-support-variant" aria-label="辅助位方案">'+model.variants.map(x=>'<option value="'+esc(x.label)+'"'+(x===v?' selected':'')+'>'+esc(variantTitle(model,x))+(x.replaceWait?' · 留置':'')+(x.blocked?' · 不相容':'')+'</option>').join('')+'</select></label></div>';
 if(v.blocked)return html+'<p>'+esc(v.blocked)+'</p></section></section>';
 const chosen=model.candidates?.find(m=>m.uid===model.uid),p=v.prize,plan=v.strategy?.[method];
 html+='<div class="pc-support-next">'+monArt(chosen?.id,chosen?.shiny)+'<div><b>'+esc(name(chosen?.id))+' · 有效阶 '+esc(v.rank)+'</b><small>'+esc(describe(v))+(v.boost?' · 比克提尼强化':'')+(v.replaceWait?' · 留置 '+esc(duration(v.replaceWait)):'')+'</small></div></div>';
 if(v.prerequisite)html+='<p class="pc-support-verdict">'+esc(v.prerequisite)+'</p>';
 if(v.daily)html+='<p>巴黎时间每日零点重置，按游戏选中的基拉祈预测。</p>';
 if(p){
  html+='<div class="pc-support-next-prize"><small>下一次 · 第 '+esc(v.k)+' 次 · '+(v.cooldown?'冷却 '+esc(duration(v.cooldown)):'祈愿就绪')+'</small><b>'+esc(prizeText(p))+'</b>'+(p.key==='egg'?eggVisual(p):p.key==='hatch'&&Number.isSafeInteger(p.hatchCount)?'<small>当前 '+p.hatchCount+' 枚未就绪蛋可立即孵化</small>':'')+'</div>';
  const lift=!v.strategyStale&&v.strategy?.victini;
  if(lift?.requiresSeparateArrangement===true)html+='<div class="pc-support-lift-note">'+monArt(lift.id,lift.shiny)+'<div><b>可另行安排 '+esc(name(lift.id))+'</b><small>基拉祈有效阶 '+esc(v.rank)+' → '+esc(lift.effectiveRank)+' · 新奖励：'+esc(prizeText(lift.prize||{}))+'</small><small>保留为独立建议，不包含在本次安排。</small></div></div>';
  if(p.key==='levels'){
   html+='<div class="pc-support-plan-method" role="group" aria-label="训练安排策略"><button type="button" data-plan-method="graduate" aria-pressed="'+(method==='graduate')+'">优先毕业</button><button type="button" data-plan-method="gain" aria-pressed="'+(method==='gain')+'">最大等级收益</button></div>';
   if(v.strategyStale)html+='<small>名单或资格已变化，请重新查询策略。效果预测仍保留。</small>';
   else if(plan){html+='<p><strong>'+esc(strategyMethod(method))+'</strong> · 达标 '+esc(plan.graduates)+' 只 · 共 +'+esc(plan.gain)+' 级</p>'+planRows(plan);}
   else html+='<p>等待训练名单及原生上限核对。</p>';
   if(v.strategy?.excluded?.length)html+='<details><summary>不可安排候补（'+v.strategy.excluded.length+'）</summary>'+v.strategy.excluded.map(m=>'<p>'+esc(name(m.id))+' · '+esc(m.reason||'原生条件待核实')+'</p>').join('')+'</details>';
  }
 }else html+='<small>其他辅助效果仅预览；自动策略会在下一阶段逐步开放。</small>';
 const action=arrangement(model,v,method,frame);
 if(action.breedingRisk?.length){const names=action.breedingRisk.map(uid=>name(action.payload.members.find(m=>m.uid===uid)?.id));html+='<p class="pc-support-verdict">注意：百变怪在位，'+esc(names.join('、'))+' 可能进入产蛋池。仅明确确认本次安排时才允许。</p>';}
 if(recovery)html+='<p class="pc-support-verdict">执行通道待核实，请先处理上方提示。</p>';
 else if(action.payload&&available){
  if(confirmed){const a=action.payload,removed=a.beforeGuests.filter(x=>!a.guests.includes(x)),added=a.guests.filter(x=>!a.beforeGuests.includes(x)),mon=uid=>name(a.members.find(m=>m.uid===uid)?.id);
   html+='<div class="pc-support-confirm"><b>确认本次安排</b><p>辅助：'+esc(variantTitle(model,v))+'；训练取回 '+(removed.length?esc(removed.map(mon).join('、')):'无')+'；入驻 '+(added.length?esc(added.map(mon).join('、')):'无')+'。</p><small>按原生留置和资格执行，可能重置被换出成员的本轮培养进度，不自动许愿。</small><div><button type="button" data-support-action="cancel">取消</button><button type="button" data-support-action="confirm">确认安排</button></div></div>';
  }else html+='<button class="pc-support-primary" type="button" data-support-action="prepare"'+(executing?' disabled':'')+'>核对并安排</button>';
 }else html+='<p class="pc-support-action-note">'+esc(action.reason||'原生执行通道尚未就绪')+'</p>';
 html+='<small>实际许愿请在游戏原生培育屋确认，不自动推进未来序号。预测日历仍可切换查看。</small></section></section>';
 return html;
}
// 仅固定祈愿的原生依据参与硬失效；训练等级与候补名单是独立的展示状态。
const defaultWish=items=>items.filter(m=>m?.id===385).sort((a,b)=>Number(!!b.shiny)-Number(!!a.shiny)||(b.rank||0)-(a.rank||0)||String(a.uid).localeCompare(String(b.uid)))[0];
// 当前已审查构建的原生 SUPPORTS.mons；这里只列待核对的候选，不据此确认生效。
const supportIds=new Set([132,113,440,242,241,115,517,765,357,420,669,213,263,446,399,163,417,504,216,43,19,272,167,276,190,177,161,120,278,396,531,682,307,36,226,322,200,325,366,52,198,509,707,108,316,684,582,415,50,74,299,659,95,524,302,151,251,385,492,494,719]);
const rawCandidates=s=>[...(s.pension?.mons||[]).filter(x=>x.sup&&!x.lay).map(x=>x.mon),...(s.mons||[]).filter(m=>supportIds.has(m.id)||supportIds.has(root.PC_FORM_DATA?.[m.id]?.base))].filter(Boolean);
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
 const helpers=s.pension?.mons?.filter(r=>r.sup&&!r.lay)||[];
 const all=[...(s.mons||[]),...helpers.map(r=>r.mon)];
 const selected=all.find(m=>m.uid===uid)||defaultWish(all);
 const day=Number.isFinite(live.gameTime)
  ? new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris'}).format(live.gameTime):null;
 return JSON.stringify([scope(s),day,s.wish?.n,s.wish?.at,all.filter(m=>m.id===385).map(f),live.supportSlots,s.pension?.open,s.pension?.prep?.wishes??0,s.pension?.prep?.wishAt??0,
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
// 同页配置保存：仅执行用户明确点选的授权，当前操作结果未决时不伪称已生效。
// 仅把上一帧已落地的目标余量作为辅助计划条件；MAIN 仍需核对本次原生蛋序和完整名单。
function supportProgressProof(view,scope,feed,now=Date.now()){
 const goals=feed?.breeding?.targets,rows=view?.breeding?.progress;
 if(feed?.supportAuto?.enabled!==true||!Array.isArray(goals)||!goals.length||view?.scope!==scope||view.snapshotComplete!==true||
  !Number.isSafeInteger(view.observedAt)||now<view.observedAt||now-view.observedAt>1500||!Number.isSafeInteger(view.breeding?.eggIndex)||
  !root.PCG_NURSERY_TARGETS?.validProgress?.(rows,feed.breeding)||rows.some(r=>r.unknown||r.mismatch)||
  !Array.isArray(view.residents)||!Array.isArray(view.supportUids)||!Array.isArray(view.eggs))return undefined;
 return {scope,observedAt:view.observedAt,eggIndex:view.breeding.eggIndex,residentUids:view.residents.map(m=>m.uid),supportUids:[...view.supportUids],eggUids:view.eggs.map(e=>e.uid),rows:rows.map(r=>({...r}))};
}
function cleanSupportAuto(value){
 return {enabled:value?.enabled===true,locked:[...new Set((Array.isArray(value?.locked)?value.locked:[]).filter(x=>typeof x==='string'&&x.length>0&&x.length<=128))].slice(0,8).sort(),...(value?.eggAware===true?{eggAware:true}:{}),...(value?.autoPair===true?{autoPair:true}:{}),...(Number.isSafeInteger(value?.autoLastK)&&value.autoLastK>=0?{autoLastK:value.autoLastK}:{}),...(value?.temporary?{temporary:value.temporary}:{})};
}
async function configureAuto({next,current,ready,active,executor,feed,persist,edit,waitSaved}){
 if(!current()||!ready())return {ok:false,reason:'等待当前账号和培育屋名单核实'};
 const cfg=cleanSupportAuto(next);
 if(active()){
  if(!executor?.updateSupportAuto)return {ok:false,reason:'当前执行通道不支持自动辅助'};
  return await executor.updateSupportAuto(cfg,persist);
 }
 const nextFeed=root.PCG_NURSERY_FEED?.normalize?.({...feed(),supportAuto:cfg})??{...feed(),supportAuto:cfg};
 if(!edit(nextFeed))return {ok:false,reason:'正在核对本次原生回执，待完成后再调整，无需刷新'};
 try{await waitSaved();return current()?{ok:true,reason:'辅助策略已保存'}:{ok:false,reason:'账号已切换'};}
 catch(e){return {ok:false,reason:String(e.message||e)};}
}
function autoPairChange(policy,view,scope){
 if(policy?.autoPair!==true||policy.enabled!==true||policy.eggAware!==true||!view?.sourceReady||!view.snapshotComplete||view.scope!==scope||!view.activeTab||!view.online)return null;
 const a=view.supportAuto,t=policy.temporary,supports=view.supportUids;
 if(!a?.ok||!Array.isArray(supports)||!Array.isArray(a.stockUids)||JSON.stringify(a.before?.supports)!==JSON.stringify(supports))return null;
 if(a.kind==='pair-proposal'&&!t&&Number.isSafeInteger(a.eggIndex)&&a.eggIndex===view.breeding?.eggIndex&&Number.isSafeInteger(a.homeIndex)&&(a.replaceUid===null?a.homeIndex===supports.length&&supports.length<view.supportSlots:supports[a.homeIndex]===a.replaceUid)&&a.stockUids.includes(a.candidateUid)&&!supports.includes(a.candidateUid)&&!policy.locked.includes(a.candidateUid)&&!policy.locked.includes(a.replaceUid)&&a.benefit?.event?.before?.count===0&&a.benefit?.event?.after?.count>0){
  return {...policy,temporary:{enabled:true,auto:true,home:a.replaceUid,borrow:a.candidateUid,k:a.eggIndex,homeIndex:a.homeIndex,phase:'planned',...(a.replaceUid===null?{baselineSupports:[...supports]}:{})}};
 }
 if(a.kind==='pair-status'&&t?.auto===true&&t.enabled&&a.home===t.home&&a.borrow===t.borrow&&a.homeIndex===t.homeIndex){
  if(a.phase==='borrowed'&&t.phase==='planned'&&supports[t.homeIndex]===t.borrow&&(t.home===null?JSON.stringify(supports)===JSON.stringify([...t.baselineSupports,t.borrow]):a.stockUids.includes(t.home)))return {...policy,temporary:{...t,phase:'borrowed'}};
  if(a.phase==='complete'&&(t.home===null?JSON.stringify(supports)===JSON.stringify(t.baselineSupports):supports[t.homeIndex]===t.home)&&a.stockUids.includes(t.borrow)&&(t.phase==='borrowed'||a.eggIndex!==t.k)){const next={...policy,autoLastK:t.k};delete next.temporary;return next;}
 }
 return null;
}
function bind($,training,options={}) {
 const box=$('pc-support-preview'),select=$('pc-support-candidate'),status=$('pc-support-current'),out=$('pc-support-result'),refresh=$('pc-support-refresh'),horizon=$('pc-support-horizon'),search=$('pc-support-search');
 if(!box||!select||!out||!status||!refresh||!horizon||!search)return;
 const strategyTab=$('pc-support-strategy-tab'),forecastTab=$('pc-support-forecast-tab'),recoveryBox=$('pc-support-recovery'),executor=options.executor;
 const autoBox=$('pc-support-auto-box'),autoToggle=$('pc-support-auto-toggle'),autoMode=$('pc-support-auto-mode'),autoState=$('pc-support-auto-state'),autoLocks=$('pc-support-auto-locks'),eggAware=$('pc-support-egg-aware'),tempHome=$('pc-support-temp-home'),tempBorrow=$('pc-support-temp-borrow'),tempToggle=$('pc-support-temp-toggle'),tempStatus=$('pc-support-temp-status'),tempClear=$('pc-support-temp-clear'),tempAuto=$('pc-support-temp-auto');
 let generation=0,reader,pendingRead=null,model=null,currentScope='',identity='',stamp='',lastHtml='',lastPulse=0,available=[],strategyStamp='';
 let mode=options.context?'strategy':'forecast',label='',method='graduate',confirmation=null,executing=false,recovering=false,recovery=null,recoveryScope='',lastFrame=null;
 let autoSeq=0,autoPending=null,autoNotice='',autoNoticeUntil=0,autoFrame=null,autoLockHtml='',tempKey='';
 function autoRefresh(frame){
  if(!autoBox||!autoToggle||!autoMode||!autoState||!autoLocks||!options.setAuto)return;
  autoFrame=frame;const ctx=frame?.ctx,ready=ctx?.ready===true,actual=cleanSupportAuto(ctx?.supportAuto),cfg=autoPending?.scope===frame?.live?.scope?autoPending.cfg:actual;
  const raw=frame?.s?.pension?.mons||[],helpers=raw.filter(r=>r.sup&&!r.lay&&r.mon).map(r=>r.mon),hasWish=helpers.some(m=>m.id===385);
  autoToggle.disabled=!ready;autoToggle.textContent='自动辅助 · '+(cfg.enabled?'开':'关')+(autoPending?'（应用中）':'');autoToggle.setAttribute?.('aria-checked',String(cfg.enabled));
  if(eggAware){eggAware.disabled=!ready||!cfg.enabled;eggAware.textContent='定向蛋序协同 · '+(cfg.eggAware?'开':'关');eggAware.setAttribute?.('aria-checked',String(cfg.eggAware===true));}
  if(tempToggle&&tempHome&&tempBorrow&&tempStatus){
   const t=cfg.temporary,homes=helpers.filter(m=>m.id!==132&&m.id!==385),loans=(frame?.s?.mons||[]).filter(m=>m.id===494&&!m.lent&&!frame.s.team?.includes(m.uid)),key=JSON.stringify([t?.home,t?.borrow,homes.map(m=>m.uid),loans.map(m=>m.uid)]);
   if(key!==tempKey){tempKey=key;const fill=(el,list,saved)=>{const old=el.value;el.innerHTML='<option value="">选择个体</option>'+list.map(m=>'<option value="'+esc(m.uid)+'">'+esc(name(m.id))+(m.shiny?' ✦':'')+' · 阶 '+esc(m.rank||0)+' / '+esc(m.uid.slice(-4))+'</option>').join('')+(saved&&!list.some(m=>m.uid===saved)?'<option value="'+esc(saved)+'">已锁定 '+esc(saved)+'</option>':'');el.value=saved||old;};fill(tempHome,homes,t?.home);fill(tempBorrow,loans,t?.borrow);}
   tempHome.disabled=tempBorrow.disabled=!ready||cfg.autoPair===true||!!t?.enabled||!!(t&&helpers.some(m=>m.uid===t.borrow));
   tempToggle.disabled=!ready||cfg.autoPair===true||!t?.enabled&&(!cfg.enabled||!cfg.eggAware);if(tempClear){tempClear.hidden=!t;tempClear.disabled=!ready||!!(t&&helpers.some(m=>m.uid===t.borrow));}
   tempToggle.textContent='临时辅助 · '+(t?.enabled?'开':'关');tempToggle.setAttribute?.('aria-pressed',String(t?.enabled===true));
   if(tempAuto){tempAuto.disabled=!ready||!cfg.autoPair&&(!cfg.enabled||!cfg.eggAware||!!t&&!t.auto);tempAuto.textContent='自动选择电脑辅助 · '+(cfg.autoPair?'开':'关');tempAuto.setAttribute?.('aria-pressed',String(cfg.autoPair===true));}
   tempStatus.textContent=t&&helpers.some(m=>m.uid===t.borrow)?(t.enabled?'借用中，原生留置结束且不影响下一闪蛋后换回':'已停止新增交换；请原生换回，或重新开启原配对归还'):(cfg.autoPair?'自动模式仅核对电脑可用强化辅助与原位，排除队伍、远征、外借、锁定及其它已授权任务个体；先保存配对，后原生交换和归还。':'选定确切原辅助及强化辅助后，只有同K无果增闪才临时交换；原生留置过长时先暂退已授权亲代保留K。');
  }
  autoMode.textContent=({auto:'随托管轮换',train:'仅训练',breed:'仅繁育'}[ctx?.mode]||'随托管模式');
  const evidence=ctx?.autoStatus,reason=typeof evidence==='string'?evidence:evidence?.reason||'';
  autoState.textContent=!ready?'等待当前账号配置':autoPending?'正在应用新配置；已发操作只核对，不再发旧动作。':(autoNotice&&Date.now()<autoNoticeUntil?autoNotice:'')||(!actual.enabled?'已关闭 · 保留手动辅助安排':!ctx.active?'已开启 · 主托管开启后运行':reason||'运行中 · 等待安全的更优辅助');
  const html=helpers.map(m=>{
   const protect=m.id===385||hasWish&&m.id===494,locked=cfg.locked.includes(m.uid);
   return '<button type="button" data-auto-lock="'+esc(m.uid)+'" aria-pressed="'+locked+'"'+(!ready||protect?' disabled':'')+'>'+esc(name(m.id))+' · '+(protect?'祈愿保留':locked?'已锁定':'可轮换')+'</button>';
  }).join('')+(cfg.locked.filter(u=>!helpers.some(m=>m.uid===u)).length?'<small>另有 '+cfg.locked.filter(u=>!helpers.some(m=>m.uid===u)).length+' 个锁定个体当前不在位。</small>':'');
  if(html!==autoLockHtml){autoLockHtml=html;autoLocks.innerHTML=html;}
 }
 async function changeAuto(next){
  let b;try{b=rawState(false,true);}catch{autoNotice='原生账号待核对，当前设置未改变';autoNoticeUntil=Infinity;if(autoFrame)autoRefresh(autoFrame);return;}const account=b?.live?.scope;if(!account||!b.ctx?.ready||!options.setAuto)return;if(account!==autoFrame?.live?.scope){prepare(b);autoNotice='账号已切换，请核对当前设置后操作';autoNoticeUntil=Infinity;autoRefresh(b);return;}
  const cfg=cleanSupportAuto(next),seq=++autoSeq;autoPending={scope:account,cfg};autoNotice='';autoNoticeUntil=0;confirmation=null;autoRefresh(b);
  let result;try{result=await options.setAuto(account,cfg);}catch(e){result={ok:false,reason:String(e.message||e)};}
  if(seq!==autoSeq||currentScope!==account)return;
  autoPending=null;autoNoticeUntil=result?.ok===true?Date.now()+3500:Infinity;autoNotice=result?.ok===true?(result.reason||'配置已生效'):(result?.reason||'配置未确认，请重新点击核对；无需刷新');
  try{const latest=rawState(false,true);autoRefresh(latest);if(model)display(latest);}catch{autoRefresh(b);}
 }
 if(autoToggle)autoToggle.onclick=()=>{const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto);void changeAuto({...cfg,enabled:!cfg.enabled});};
 if(eggAware)eggAware.onclick=()=>{const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto);if(cfg.enabled)void changeAuto({...cfg,eggAware:!cfg.eggAware});};
 if(tempToggle)tempToggle.onclick=()=>{const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto),old=cfg.temporary;
  if(old?.enabled){void changeAuto({...cfg,temporary:{...old,enabled:false}});return;}
  const home=tempHome.value,borrow=tempBorrow.value;if(!home||!borrow||home===borrow)return;
  void changeAuto({...cfg,temporary:{enabled:true,home,borrow}});};
 if(tempAuto)tempAuto.onclick=()=>{const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto),on=!cfg.autoPair;const next={...cfg,autoPair:on};if(cfg.temporary?.auto)next.temporary={...cfg.temporary,enabled:on};if(on&&!cfg.temporary)delete next.autoLastK;void changeAuto(next);};
 if(tempClear)tempClear.onclick=()=>{const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto),t=cfg.temporary;if(!t||autoFrame?.s?.pension?.mons?.some(r=>r.mon?.uid===t.borrow))return;delete cfg.temporary;void changeAuto(cfg);};
 if(autoLocks)autoLocks.onclick=e=>{const uid=e.target?.closest?.('[data-auto-lock]')?.dataset?.autoLock;if(!uid)return;const cfg=cleanSupportAuto(autoPending?.cfg??autoFrame?.ctx?.supportAuto);void changeAuto({...cfg,locked:cfg.locked.includes(uid)?cfg.locked.filter(u=>u!==uid):[...cfg.locked,uid]});};

 function setTab(which){mode=which;confirmation=null;for(const [tab,active] of [[strategyTab,which==='strategy'],[forecastTab,which==='forecast']])if(tab){tab.setAttribute?.('aria-selected',String(active));tab.tabIndex=active?0:-1;}if(horizon.parentElement)horizon.parentElement.hidden=which==='strategy';if(autoBox)autoBox.hidden=which!=='strategy'||!options.setAuto;lastHtml='';if(model&&lastFrame)display(lastFrame);}
 if(strategyTab)strategyTab.onclick=()=>setTab('strategy');
 if(forecastTab)forecastTab.onclick=()=>setTab('forecast');
 for(const tab of [strategyTab,forecastTab])if(tab)tab.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault?.();const which=e.key==='Home'?'strategy':e.key==='End'?'forecast':mode==='strategy'?'forecast':'strategy';setTab(which);(which==='strategy'?strategyTab:forecastTab)?.focus?.();}};
 setTab(mode);
 function showRecovery(){
  if(!recoveryBox)return;
  if(recovering){recoveryBox.textContent='正在核对上次安排…';return;}
  if(!recovery){recoveryBox.textContent='';return;}
  const changed=recovery.kind==='changed';
  recoveryBox.innerHTML='<p class="pc-support-verdict">'+esc(recovery.reason||'上次辅助安排结果待核实，不会自动重发。')+'</p><button type="button" data-support-recovery="reconcile">'+(recovery.pending===false?'重新核对执行通道':'仅核对上次安排')+'</button>'+(changed?'<label class="pc-support-ack"><input type="checkbox" id="pc-support-recovery-ack">我已在原生培育屋核对当前名单，确认不重发</label><button type="button" data-support-recovery="ack">确认解除未决记录</button>':'');
 }
 function unsettled(record){return !!(record?.pending||record?.unknown||record?.kind==='pending'||record?.kind==='unknown'||record?.kind==='corrupt'||record?.ok===false);}
 async function checkRecovery(scope,kind='inspect'){
  if(!executor||!scope||recovering)return;
  recovering=true;showRecovery();try{const record=await (kind==='ack'?executor.acknowledge(scope,true):kind==='reconcile'?executor.reconcile(scope):executor.inspect(scope));if(currentScope===scope){recoveryScope=scope;recovery=unsettled(record)?{...record,...(kind==='inspect'&&record?.pending!==true?{pending:false}:{})}:null;if(kind!=='inspect'&&!recovery){model=null;confirmation=null;statusOnly(record?.reason||'记录已核对，请重新查询策略。');}}}
  catch(e){if(currentScope===scope){recoveryScope=scope;recovery={reason:'上次安排无法核对：'+String(e.message||e)};}}
  finally{recovering=false;showRecovery();if(model&&lastFrame)display(lastFrame);}
 }
 if(recoveryBox)recoveryBox.onclick=e=>{const kind=e.target?.closest?.('[data-support-recovery]')?.dataset?.supportRecovery;if(kind==='ack'&&!$('pc-support-recovery-ack')?.checked)return;if(kind==='ack'||kind==='reconcile')void checkRecovery(currentScope,kind);};

 const cancel=()=>{generation++;pendingRead=null;reader?.close();reader=null;refresh.disabled=false;};
 function statusOnly(message){lastHtml='';out.textContent=message;}
 function reset(message){cancel();model=null;currentScope='';identity='';stamp='';strategyStamp='';confirmation=null;label='';recovery=null;recoveryScope='';autoSeq++;autoPending=null;autoNotice='';autoNoticeUntil=0;autoFrame=null;autoLockHtml='';showRecovery();available=[];search.value='';select.replaceChildren();status.textContent='';statusOnly(message);}
 function populate(candidates,uid){
  available=candidates;select.replaceChildren();
  const rows=filterCandidates(candidates,search.value,uid);
  for(const m of rows){const o=select.ownerDocument.createElement('option');o.value=m.uid;o.textContent=name(m.id)+(m.shiny?' ✦ 闪光':'')+' · 阶 '+(m.rank||0)+' · #'+m.id;select.appendChild(o);}
  if(uid&&rows.some(m=>m.uid===uid))select.value=uid;
 }
 function rawState(force=true,light=false,supportQuery=force){
  const raw=force?root.PCG_SAVE?.raw?.(true):null,s=force?(raw&&root.PCG_SAVE.parse(raw)):root.PCG_SAVE?.read?.(),live=root.PCG_NATIVE_NAVIGATION?.nurseryStatus?.({summary:true,supportQuery});
  if(!s||!live||live.lost!==false||scope(s)!==live.scope||(!light&&(!live.complete||!live.clockSure||!Number.isSafeInteger(live.gameTime))))throw Error('等待原生存档、账号和时钟就绪');
  return {raw,s,live,q:training?.(live.scope)||[],ctx:options.context?.(live.scope)||null};
 }
 function prepare(b=rawState(false,true)){
  if(currentScope!==b.live.scope){reset('账号已变化，请选择辅助并查询。');currentScope=b.live.scope;if(!options.context||b.ctx?.idle===true)void checkRecovery(currentScope);}autoRefresh(b);
  const quick=rawCandidates(b.s),old=select.value;
  const uid=quick.some(m=>m.uid===old)?old:defaultWish(quick)?.uid||quick.slice().sort(rankSort)[0]?.uid;
  populate(quick,uid);
  status.textContent='辅助位 '+(b.s.pension?.mons||[]).filter(r=>r.sup&&!r.lay).length+'/'+(b.live.supportSlots??'—')+' · '+((b.s.pension?.mons||[]).filter(r=>r.sup&&!r.lay).map(r=>name(r.mon?.id)).join('、')||'暂无辅助')+' · 实际效果待核对';
  if(!model)statusOnly(quick.length?'尚未查询。筛选或选择辅助、设置预测次数后，点击查询。':'未读到辅助候选，核对库存后再查询。');
 }
 function display(b){
  lastFrame=b;
  const view=trainingView(model,b),changed=membershipStamp(b)!==strategyStamp;
  for(const v of view.variants)if(v.strategy){v.strategyStale=changed;if(!changed){try{v.strategy=refreshStrategy(v.strategy,b);}catch{v.strategyStale=true;}}}
  const active=variantFor(view,label);if(active)label=active.label;
  const planned=active&&arrangement(view,active,method,b);
  if(confirmation&&(!planned?.payload||!equal(confirmation.payload,planned.payload)||confirmation.identity!==identity||confirmation.stamp!==stamp))confirmation=null;
  const html=(mode==='strategy'&&options.context?renderStrategy(view,b,{label,method,confirmed:!!confirmation,executing,available:!!executor&&!recovering,recovery:!!recovery}):render(view))+'<small>按当前原生快照；实际入驻和许愿由玩家决定。</small>';
  if(html===lastHtml)return;
  // 训练位升级时保留已展开的日历和滚动位置。
  const opened=Array.from(out.querySelectorAll?.('details')||[],e=>e.open),scrolls=Array.from(out.querySelectorAll?.('.pc-support-calendar-list')||[],e=>e.scrollTop);
  if(!root.PCG_MON_VISUALS?.patchHTML?.(out,html))out.innerHTML=html;lastHtml=html;
  Array.from(out.querySelectorAll?.('details')||[]).forEach((e,i)=>{if(opened[i]!==undefined)e.open=opened[i];});
  Array.from(out.querySelectorAll?.('.pc-support-calendar-list')||[]).forEach((e,i)=>{if(scrolls[i]!==undefined)e.scrollTop=scrolls[i];});
 }
 async function run(uid=select.value){
  if(!box.open||reader||executing)return;cancel();model=null;confirmation=null;label='';statusOnly('正在核对祈愿，仅读取游戏副本…');let seq=generation;
  let r,timer;
  const wait=promise=>typeof root.setTimeout==='function'?Promise.race([promise,new Promise((_,reject)=>{timer=root.setTimeout(()=>reject(Error('读取超时，请稍后重试')),20000);})]).finally(()=>root.clearTimeout(timer)):promise;
  try{
   const n=Number(horizon.value);if(!Number.isSafeInteger(n)||n<1||n>100){statusOnly('请输入1至100之间的整数');return;}
   const a=rawState(),p=root.PCG_RAID_POOL;if(!p?.openReader)throw Error('当前只读预测通道不可用');
   if(currentScope!==a.live.scope){
    const switched=!!currentScope;prepare(a);if(switched){statusOnly('账号已切换，请确认新账号后查询。');return;}
    uid=select.value;seq=generation;
   }
   if(!uid){prepare(a);uid=select.value;}
   if(String(search.value||'').trim()){
    const matches=filterCandidates(available,search.value,null);
    if(!matches.length){statusOnly('没有匹配的辅助，请修改查找内容。');return;}
    if(!matches.some(m=>m.uid===uid)){uid=matches[0].uid;populate(available,uid);}
   }
   if(!uid){statusOnly('请选择辅助后再查询。');return;}
   const before=rewardStamp(a.s,a.live,uid),beforeStrategy=membershipStamp(a);
   refresh.disabled=true;r=p.openReader(a.raw);reader=r;const [lane]=await wait(r.ready),build=p.identity();
   if(seq!==generation)return;
   const digest=build?.split('|').pop();
   {
    if(!/^[0-9a-f]{64}$/.test(digest||'')){statusOnly('等待当前游戏原生规则');return;}
    // 同一次显式查询等待冷启动核验；收起、改选、切号或换构建就结束，不在后台跑预测。
    let current=rawState(false,true,true);
    for(const delay of [100,250,500,1000,2000,4000]){
     if(seq!==generation)return;
     if(current.live.scope!==a.live.scope||p.identity()!==build){statusOnly('账号或游戏构建已变化，请重新查询。');return;}
     if(current.live.nurseryRuleBuild===digest||typeof root.setTimeout!=='function')break;
     await new Promise(resolve=>root.setTimeout(resolve,delay));
     if(seq!==generation)return;current=rawState(false,true,true);
    }
    if(current.live.scope!==a.live.scope||p.identity()!==build){statusOnly('账号或游戏构建已变化，请重新查询。');return;}
    if(current.live.nurseryRuleBuild!==digest){
     pendingRead={seq,uid,build,digest,scope:a.live.scope,n,until:Date.now()+120000};
     statusOnly('本页正在核对祈愿规则，就绪后继续这次查询；不会执行许愿。');return;
    }
   }
   const result=await wait(lane.task('nurserySupport',{uid,training:a.q,now:a.live.gameTime,horizon:n,...(options.context?{strategy:true,trainingTargets:a.ctx?.trainingTargets||[],...(a.ctx?.ready?{parentUids:a.ctx.parentUids}: {})}: {})},a.raw)),b=rawState();
   if(seq!==generation)return;
   if(result.variants?.some(v=>v.prize&&v.calendar?.length!==n))throw Error('祈愿预测数量核对失败');
   if(b.live.scope!==currentScope){prepare(b);return;}
   if(b.live.nurseryRuleBuild!==digest||Number(horizon.value)!==n||before!==rewardStamp(b.s,b.live,uid)||build!==p.identity()){
    statusOnly('祈愿依据已变化，请重新查询。');return;
   }
   model=result;identity=build;stamp=rewardStamp(b.s,b.live,model.uid);strategyStamp=beforeStrategy;populate(model.candidates,model.uid);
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
 const invalidate=message=>{cancel();model=null;confirmation=null;statusOnly(message);};
 const enter=e=>{if(e.key==='Enter'){e.preventDefault();run();}};
 search.onkeydown=enter;horizon.onkeydown=enter;
 horizon.oninput=()=>invalidate('预测次数已改变，点击查询后查看新日历。');
 select.onchange=()=>invalidate('辅助已切换，点击查询后核对新组合。');
 box.ontoggle=()=>{if(!box.open){cancel();model=null;confirmation=null;statusOnly('尚未查询');return;}try{prepare();}catch(e){statusOnly(String(e.message||e));}};
 refresh.onclick=()=>run();
 function freshPlan(){
  if(!model||!box.open||mode!=='strategy'||!executor||recovery||recovering||executing)return null;
  const b=rawState(),p=root.PCG_RAID_POOL;
  if(b.live.scope!==currentScope||p?.identity()!==identity||b.live.nurseryRuleBuild!==identity?.split('|').pop()||rewardStamp(b.s,b.live,model.uid)!==stamp||membershipStamp(b)!==strategyStamp)return null;
  const view=trainingView(model,b),v=variantFor(view,label);
  if(v?.strategy)v.strategy=refreshStrategy(v.strategy,b);
  const plan=arrangement(view,v,method,b);
  return plan.payload?{...plan,identity,stamp}:null;
 }
 out.onchange=e=>{if(e.target?.id==='pc-support-variant'){label=e.target.value;confirmation=null;if(model&&lastFrame)display(lastFrame);}};
 out.onclick=async e=>{
  const button=e.target?.closest?.('button');if(!button||executing)return;
  if(['graduate','gain'].includes(button.dataset?.planMethod)){method=button.dataset.planMethod;confirmation=null;if(model&&lastFrame)display(lastFrame);return;}
  const action=button.dataset?.supportAction;if(!action)return;
  if(action==='cancel'){confirmation=null;if(model&&lastFrame)display(lastFrame);return;}
  let next;try{next=freshPlan();}catch{}
  if(!next){invalidate('原生安排条件已变化，请重新查询；未执行任何操作。');return;}
  if(action==='prepare'){confirmation=next;if(model&&lastFrame)display(lastFrame);return;}
  if(action!=='confirm'||!confirmation||!equal(confirmation,next)){invalidate('安排对象已变化，请重新查询；未执行任何操作。');return;}
  executing=true;confirmation=null;refresh.disabled=true;const account=currentScope;statusOnly('正在按名单安排辅助与训练位，等待原生回执…');
  try{
   const result=await executor.arrange(next.payload);
   if(currentScope!==account)return;
   if(result?.unknown)recovery=result;
   statusOnly(result?.ok===true?'安排已核实完成。重新查询当前奖励，再在原生培育屋确认许愿。':(result?.reason||'未完成安排，请核对原生页面。')+(result?.unknown?' 不会重发。':''));
  }catch(e){if(currentScope===account){recovery={reason:'安排结果待核实：'+String(e.message||e)};statusOnly(recovery.reason);}}
  finally{executing=false;model=null;confirmation=null;refresh.disabled=false;showRecovery();}
 };

 return {pulse(){
  if(!box.open||executing||Date.now()-lastPulse<1000)return;lastPulse=Date.now();
  try{
   const b=rawState(false,true,!!pendingRead),p=root.PCG_RAID_POOL;
   if(currentScope!==b.live.scope){prepare(b);return;}
   if(pendingRead){
    const q=pendingRead;
    if(Date.now()>q.until||q.seq!==generation||q.uid!==select.value||q.n!==Number(horizon.value)||q.scope!==b.live.scope||q.build!==p?.identity()){
     pendingRead=null;statusOnly('未能核实当前祈愿规则，本次查询已结束；未执行许愿。');
    }else if(b.live.nurseryRuleBuild===q.digest&&!reader){pendingRead=null;void run(q.uid);return;}
   }
   autoRefresh(b);if(executor&&recoveryScope!==currentScope&&!recovering&&(!options.context||b.ctx?.idle===true))void checkRecovery(currentScope);
   if(model&&(!identity||p?.identity()!==identity||b.live.nurseryRuleBuild!==identity.split('|').pop()||rewardStamp(b.s,b.live,model.uid)!==stamp||!b.live.complete||!b.live.clockSure)){
    invalidate('祈愿依据已变化，请重新查询。');
   }
   if(model)display(b);
  }catch{if(currentScope&&model)invalidate('原生状态待核实，请恢复后重新查询。');}
 }};
}
root.PCG_NURSERY_SUPPORT_UI={markup:()=>mark,bind,render,renderStrategy,arrangement,membershipStamp,refreshStrategy,cleanSupportAuto,configureAuto,autoPairChange,supportProgressProof,scope,trainingView,rewardStamp,defaultWish,filterCandidates};
if(typeof module!=='undefined'&&module.exports)module.exports=root.PCG_NURSERY_SUPPORT_UI;
})(typeof window!=='undefined'?window:globalThis);
