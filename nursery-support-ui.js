// 培育屋内嵌只读预览：仅展开时取一次快照，不运行后台模拟或改变玩家的托管方案。
(function(root){
'use strict';
const sha='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';
const mark='<details id="pc-support-preview" class="pc-nursery-future"><summary>辅助位 · 放入前预览</summary><p id="pc-support-current"></p><label>预览辅助 <select id="pc-support-candidate" aria-label="预览辅助"></select></label> <button type="button" id="pc-support-refresh">重新核对</button><div id="pc-support-result" aria-live="polite"></div></details>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const typeNames={normal:'一般',fire:'火',water:'水',electric:'电',grass:'草',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'};
const describe=({key:k,value:v,twin,types,berry,inactive})=>inactive||({eggs:'亲代蛋闪光倍率 ×'+v,hatch:'孵化 '+v+' 分钟 · 双胞胎 '+twin+'%',level:'新产蛋孵化等级最高 '+v+'（按地区上限）',juice:'果汁额外加成 +'+Math.round(v*100)+'%',find:'每 '+v+' 分钟寻找树果',seek:'每 '+v+' 分钟寻找 '+(prizes[berry]||berry||'指定树果'),xp:'训练经验 +'+Math.round(v*100)+'%',typexp:(types?.map(t=>typeNames[t]||t).join('、')||'指定属性')+'训练经验 +'+Math.round(v*100)+'%',money:'每小时 '+v+' 金币',sweet:'每 '+v+' 小时收集神奇糖果',candy:'每 '+v+' 分钟收集经验糖果',geode:'每 '+v+' 小时寻找晶洞',copy:'复制相容辅助效果',away:'离线培育辅助',wish:'祈愿',spare:'与百变怪配合',lift:'强化相容辅助',polish:'与晶洞辅助配合'}[k]||'效果待核实');
const prizes={levels:'训练位升级',hatch:'孵化在槽蛋',egg:'闪光蛋',geode:'晶洞',money:'金币','rare-candy':'神奇糖果','exp-candy-big':'大经验糖果','berry-sitrus':'文柚果','golden-razz-berry':'金色蔓莓果','belue-berry':'靛莓果','starf-berry':'星桃果'};
const duration=ms=>{if(ms===0)return '就绪';if(!Number.isFinite(ms)||ms<0)return '待核实';const n=Math.ceil(ms/60000);return n<60?n+' 分钟':Math.floor(n/60)+' 小时'+(n%60?' '+n%60+' 分钟':'');};
const name=id=>root.PCG_MON_VISUALS?.name?.(id)||'#'+id;
const scope=s=>s?.trainer?.id!=null&&s.trainer.since!=null?s.trainer.since+':'+s.trainer.id+'|'+(s.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all'):'';
function render(model) {
 if(!model.variants.length)return '<p>目前没有可预览的辅助位。请核对辅助位是否开放、电脑内是否有辅助成员。</p>';
 const cards=model.variants.map(v=>{
  const d=model.current.find(x=>x.uid===v.label), title=v.label==='current'?'当前辅助位':d?'若替换'+name(d.id):'若放入空位';
  if(v.blocked)return '<p><b>'+esc(title)+'</b> · '+esc(v.blocked)+'</p>';
  let detail=(v.prerequisite?'<p>入驻前：'+esc(v.prerequisite)+'。这里只预览，不调队。</p>':'')+'<p>'+esc(describe(v))+' · '+(v.boost?'比克提尼强化：阶 '+esc(v.rank-v.boost)+' → '+esc(v.rank):'有效阶 '+esc(v.rank))+' · '+(v.hold===0?'可取回':'留置 '+esc(duration(v.hold)))+'</p>';
  if(v.key==='lift')detail+='<p>'+esc(v.boosts.length?v.boosts.map(b=>name(b.id)+' → 有效阶 '+b.rank).join('、'):'当前没有受到强化的另一只辅助')+'</p>';
  if(!v.prize)return '<article><b>'+esc(title)+'</b>'+detail+'<small>按当前组合；不预报下一次随机产物。</small></article>';
  const reward=v.prize,items=v.members||[],delta=items.reduce((n,m)=>n+m.after-m.level,0);
  const title2=reward.key!=='levels'?'下次不是升级：'+(prizes[reward.key]||reward.key)+(reward.n?' ×'+reward.n:''):
    !delta?'下次是升级，但当前训练位无等级收益':
    items.every(x=>x.after>=100)?'下次祈愿后，当前训练位全部达到 Lv.100':'下次是升级，但不会全部到 Lv.100';
  detail='<p class="pc-support-verdict"><strong>'+esc(title2)+'</strong></p>'+detail+'<small>第 '+v.k+' 次 · 祈愿'+(v.cooldown?'还需 '+esc(duration(v.cooldown)):'已就绪')+'。放入不会自动许愿。</small>';
  if(v.members){detail+='<p>每只最多 +'+reward.n+' 级 · 当前共 +'+delta+' 级</p><div class="pc-support-rows">'+items.map(m=>'<div>'+esc(name(m.id))+'　Lv.'+m.level+' → <b>'+m.after+'</b></div>').join('')+'</div>';
   if(v.recommend?.length)detail+='<p>训练名单候补（需先手动入驻）：'+v.recommend.map(m=>esc(name(m.id))+' '+m.level+'→'+m.after).join('、')+'</p>';
  }
  return '<article><b>'+esc(title)+'</b>'+detail+'</article>';
 });
 return cards[0]+(cards.length>1?'<details><summary>其他换位方案（'+(cards.length-1)+'）</summary>'+cards.slice(1).join('')+'</details>':'');
}
function bind($,training) {
 const box=$('pc-support-preview'),select=$('pc-support-candidate'),status=$('pc-support-current'),out=$('pc-support-result'),refresh=$('pc-support-refresh');
 if(!box||!select||!out||!status||!refresh)return;
 let generation=0,reader,currentScope='',identity='',stamp='',stampQueue='',loaded=false;
 const clear=message=>{generation++;reader?.close();reader=null;out.textContent=message;refresh.disabled=false;select.replaceChildren();status.textContent='';currentScope='';identity='';loaded=false;};
 function signature(s,q,uid){const watch=new Set([uid,...q]);const f=m=>[m.uid,m.id,m.reg,m.rank,m.level,m.shiny,m.lent];return JSON.stringify([scope(s),s.pension?.pts,s.pension?.open,s.pension?.prep?.wishes,s.pension?.prep?.wishAt,s.pension?.mons?.map(e=>[e.mon?.uid,e.mon?.level,e.mon?.rank,e.mon?.lent,e.sup,e.at,e.hold]),s.mons?.length,s.mons?.filter(m=>watch.has(m.uid)||m.id===385||m.id===494).map(f),s.pension?.mons?.map(r=>f(r.mon)),s.team,s.road,s.adv?.badges,s.adv?.unlocked,s.boxSize,s.storage,s.mega?.open,s.link,s.adv?.regions]);}
 function state(uid,force=true){
  const raw=force?root.PCG_SAVE?.raw?.(true):null,s=force?(raw&&root.PCG_SAVE.parse(raw)):root.PCG_SAVE?.read?.(),n=root.PCG_NATIVE_NAVIGATION,live=n?.nurseryStatus?.();
  if(!s||!live?.complete||!live.clockSure||live.lost!==false||scope(s)!==live.scope||!Number.isSafeInteger(live.gameTime))throw Error('等待原生存档、账号和时钟就绪');
  const ordinary=s.pension?.mons?.filter(r=>!r.sup)||[];
  if(Array.isArray(live.residents)&&(live.residents.length!==ordinary.length||live.residents.some((m,i)=>m.uid!==ordinary[i].mon?.uid||m.level!==ordinary[i].mon?.level)))throw Error('训练位与最新存档尚未同步');
  const q=training?.(live.scope)||[];return {raw,s,live,key:signature(s,q,uid),q};
 }
 async function run(uid=select.value) {
  clear('正在核对当前辅助与祈愿…');const seq=generation;if(!box.open)return;
  let r;
  try{
   const a=state(uid),p=root.PCG_RAID_POOL;if(!p?.openReader)throw Error('当前只读预测通道不可用');
   refresh.disabled=true;r=p.openReader(a.raw);reader=r;const [lane]=await r.ready,build=p.identity();
   if(seq!==generation)return;
   if(build?.split('|').pop()!==sha)throw Error('当前游戏构建的祈愿规则尚未核实');
   const model=await lane.task('nurserySupport',{uid,training:a.q,now:a.live.gameTime},a.raw),b=state(uid);
   if(seq!==generation)return;
   if(a.key!==b.key||JSON.stringify(a.q)!==JSON.stringify(b.q)||build!==p.identity())throw Error('预测期间存档或名单变化，请重新核对');
   currentScope=a.live.scope;identity=build;stamp=signature(a.s,a.q,model.uid);stampQueue=JSON.stringify(a.q);loaded=true;
   for(const m of model.candidates){const o=select.ownerDocument.createElement('option');o.value=m.uid;o.textContent=name(m.id)+(m.shiny?' ✦':'')+' · 阶 '+m.rank;select.appendChild(o);}
   if(model.uid)select.value=model.uid;
   status.textContent='辅助位 '+model.current.length+'/'+model.slots+' · '+(model.current.map(m=>name(m.id)+'：'+describe(m)+'（有效阶 '+m.rank+'，'+(m.hold?'留置 '+duration(m.hold):'可取回')+(m.key==='wish'?'，祈愿'+duration(m.cooldown):'')+'）').join('、')||'暂无辅助');
   out.innerHTML=render(model)+'<small>按此次存档快照预览；更换阵容或解锁内容后请重新核对。</small>';
  }catch(e){if(seq===generation)out.textContent='未能预览：'+String(e.message||e);}
  finally{r?.close();if(seq===generation){reader=null;refresh.disabled=false;}}
 }
 box.ontoggle=()=>{if(box.open)run();else clear('');};select.onchange=()=>run();refresh.onclick=()=>run();
 let lastPulse=0;return {pulse(){if(!box.open||!loaded||Date.now()-lastPulse<1200)return;lastPulse=Date.now();try{const p=root.PCG_RAID_POOL,b=state(select.value,false);if(b.live.scope!==currentScope||p?.identity()!==identity||b.key!==stamp||JSON.stringify(b.q)!==stampQueue)clear('名单、账号或游戏状态已变化，请重新核对。');}catch{clear('原生状态待核实，请重新核对。');}}};
}
root.PCG_NURSERY_SUPPORT_UI={markup:()=>mark,bind,render,scope};
if(typeof module!=='undefined'&&module.exports)module.exports=root.PCG_NURSERY_SUPPORT_UI;
})(typeof window!=='undefined'?window:globalThis);
