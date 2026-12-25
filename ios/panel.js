// Bundled inside private module scope. No persistent storage, page actions, network or GM APIs.
const L = window.PCG_TODAY_ROAD_LEDGER;
let ledger=L.empty(), host, shadow, toggle, panel, title, tasks, road, prediction, list, timer;
let open=false, showRoad=false, lastSave=null, lastCalc=0, lastSample=null;
const doc=root.document;
function node(tag,text,parent) {
  const e=doc.createElement(tag); if(text!=null)e.textContent=text;
  if(parent)parent.appendChild(e);return e;
}
function button(label,parent,fn){const b=node('button',label,parent);b.type='button';b.addEventListener('click',fn);return b;}
const scopeOfSave=s=>s.trainer.since+':'+s.trainer.id+'|'+(s.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
function candidates(s) {
  const scan=window.PCG_ROAD_SHINY.scan(s,100);
  if(!scan.ready)return {label:'预测数据未就绪',rows:[]};
  const odds=window.PCG_ACTUAL_ODDS.create(s), hit=odds.next(scan);
  if(!hit)return {label:'当前扫描范围内无适用闪点',rows:[]};
  const base=scan.base,K=base+hit.gap,engine=window.PCG_ENCOUNTERS.create(s), inv=window.PCG_SHINY_INVENTORY.create(s);
  const rows=window.PCG_ROUTING.build(s,base,K,engine,ch=>odds.eligible(ch,hit.tier))
    .filter(r=>r.j<=hit.gap && odds.eligible(r.chId,hit.tier))
    .map(r=>({...r,collection:inv.inspect(r.id),shinyBonusGain:inv.bonusGain(r.id),captureOutcome:window.PCG_CAPTURE_OUTCOME.evaluate(s,r,K,odds)}))
    .filter(r=>r.captureOutcome.state==='catch' && window.PCG_ROUTING.selectRoute(r,base,true));
  const groups=window.PCG_HUD_UI.groupCandidates(window.PCG_HUD_UI.displayDexCandidates(rows,false),false,base);
  return {label:'最近闪点 +'+hit.gap+' · '+groups.length+' 组可捕获加成候选',rows:groups.map(g=>g.rows[0])};
}
// 页面后台、来源丢失和浏览器冻结均断开水位。不沿用桌面账本允许的同日离线累计补算。
function interruptObservation() {
  if(lastSample)ledger=L.observe(ledger,{account:lastSample.account,scope:lastSample.scope,tab:0,
    observedAt:Date.now(),lost:true}).state;
  lastSample=null;
}
function refresh(force=false) {
  if(doc.hidden)return;
  let snap=null;try{snap=daily();}catch{}
  const scope=snap?.scope || '',sample={account:scope.split('|')[0],scope,tab:0,observedAt:Date.now(),
    lost:snap?.lost,clockSure:snap?.clockSure===true,gameTime:snap?.gameTime,met:snap?.stats?.shinyMet,got:snap?.stats?.shinyGot};
  const valid=!!scope && !sample.lost && sample.clockSure && [sample.gameTime,sample.met,sample.got].every(n=>Number.isSafeInteger(n)&&n>=0);
  if(!valid || (lastSample && (lastSample.scope!==scope || sample.observedAt-lastSample.observedAt>5000 ||
    sample.observedAt<lastSample.observedAt || sample.gameTime-lastSample.gameTime>5000)))interruptObservation();
  // 禁止将暂失来源或冻结间隔的差值计入前台统计。
  const update=valid?L.observe(ledger,sample):{state:ledger,road:L.unknown()};
  ledger=update.state;
  if(valid)lastSample=sample;
  if(!open)return;
  const day=window.PCG_TODAY_TASKS.compute(snap);
  tasks.textContent=day.tasks.map(t=>t.label+'　'+(t.progress ? t.progress.value+'/'+t.progress.limit : ({locked:'未解锁','await-page':'待游戏同步'}[t.state]||'待核对'))).join('\n');
  const r=update.road;
  road.textContent='今日路闪（北京时间）　'+(r.encounters==null?'待核对':'遇见 '+r.encounters+' · 捕获 '+r.caught)+'\n仅本页前台观察，刷新清零';
  if(!showRoad)return;
  try{
    const s=window.PCG_SAVE.read();
    if(!s?.trainer || snap?.lost || (snap?.scope && scopeOfSave(s)!==snap.scope)){lastSave=null;prediction.textContent='等待有效游戏存档';list.textContent='';return;}
    if(!force && s===lastSave && Date.now()-lastCalc<15000)return;
    lastSave=s;lastCalc=Date.now();
    const result=candidates(s);
    prediction.textContent=result.label;list.textContent='';
    for(const row of result.rows)node('li',(row.name||window.PC_DATA[row.id]?.n||'#'+row.id)+' · '+(row.collection.registered?'进化可补':'可补图鉴')+' · 加成 +'+row.shinyBonusGain,list);
  }catch{lastSave=null;prediction.textContent='当前版本数据无法核对';list.textContent='';}
}
function mount(){
  if(host || !doc.body || doc.getElementById('rocket-ios-host'))return;
  host=node('div');host.id='rocket-ios-host';doc.body.appendChild(host);shadow=host.attachShadow({mode:'closed'});
  node('style',':host{all:initial;position:fixed;right:max(10px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483000;color:#f9f3f5;font:15px/1.6 system-ui,sans-serif}button{font:inherit;color:#fff;background:#921c39;border:1px solid #ef738e;border-radius:9px;min-height:44px;padding:4px 13px;cursor:pointer}section{box-sizing:border-box;background:#171821;border:1px solid #924258;border-radius:12px;padding:12px;width:min(330px,90vw);max-height:70vh;overflow:auto;overscroll-behavior:contain;margin-bottom:6px}header{font-weight:bold}p{white-space:pre-line;margin:8px 0}ol{margin:2px 0;padding-left:24px}button:focus-visible{outline:2px solid white}',shadow);
  panel=node('section',null,shadow);panel.hidden=true;title=node('header','今日行动 · 前台只读',panel);
  tasks=node('p',null,panel);road=node('p',null,panel);
  const show=button('查看路闪候选',panel,()=>{showRoad=!showRoad;show.textContent=showRoad?'收起路闪候选':'查看路闪候选';prediction.hidden=list.hidden=!showRoad;refresh(true);});
  prediction=node('p',null,panel);list=node('ol',null,panel);prediction.hidden=list.hidden=true;
  toggle=button('火箭队',shadow,()=>{open=!open;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));refresh(true);});toggle.setAttribute('aria-expanded','false');
  const resume=()=>{clearInterval(timer);if(!doc.hidden){refresh(true);timer=setInterval(refresh,2000);}else{interruptObservation();}};
  doc.addEventListener('visibilitychange',resume);root.addEventListener('pagehide',()=>{clearInterval(timer);interruptObservation();});
  root.addEventListener('pageshow',resume);resume();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
