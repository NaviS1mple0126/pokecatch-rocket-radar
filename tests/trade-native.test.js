const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../trade-native.js'),'utf8');
function harness(build="c66a5bfb29",tier=0,fee=75000,execution=build){
  let time=Date.parse('2026-12-25T19:00:00Z'),modal=null,active=true,view='trade',clicks=[],money=tier===0?200000:500000;
  let save={mons:[{uid:'u1',id:1,shiny:true,level:20,reg:'kanto'},{uid:'u2',id:1,shiny:true,level:40,reg:'kanto'}],team:[],pension:{mons:[]},under:{slots:[]},stats:{trades:0},dex:{1:{caught:2,n:1},2:{caught:1,n:1}},worldOuts:[],worldTaken:[],tradeLog:[],worldReset1912:1,worldDay:{d:'2026-12-25',ns:[0,0,0]}};
  const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
  const shiny=node(),species=(title)=>node({title,'.shiny-ico':[shiny]});
  const target=node({'.ot-box.get':[species('target')],click(){clicks.push('target');modal=individual;}});
  const monCell=node({'.ot-box.give':[species('source')],'.ot-cell-l':[node({textContent:'Lv. 20'})],click(){clicks.push('individual');modal=confirm;}});
  const final=node({textContent:'Proposer · '+fee.toLocaleString('fr-FR')+' ₽',click(){clicks.push('confirm');modal=null;money-=fee;const mon=save.mons.shift();save.worldOuts=[{id:'world-'+time,mon,want:2,paid:fee,world:true,day:'2026-12-25',at:time,expires:time+180*60000,dem:1,sure:false,ready:0,tx:20,tp:0,tf:0,tr:.82,tt:180,ta:.25,t0:10}];}});
  const individual=node({classList:{contains:k=>k==='ot-pickdlg'},'.ot-cell:not(.ot-wait):not(.ot-fav)':[monCell]});
  const targetModal=node({classList:{contains:k=>k==='ot-pickdlg'},'.ot-cell:not(.ot-wait):not(.ot-fav)':[target]});
  const confirm=node({'.ot-box.get':[species('target')],'.ot-box.give':[species('source')],'button.primary':[final]});
  const entry=node({click(){clicks.push('entry');modal=targetModal;}});
  const tile=node({dataset:{oid:'world-1-2'},'.ot-box.give':[species('source')],'.ot-box.get':[species('target')],click(){clicks.push('tile');modal=individual;}});
  const selectors={
    '#screen-trade.active [data-ot-tab="1"].on':[entry],'#screen-trade.active #ot-offers':[entry],
    '#screen-trade.active .ot-box.get.add':[entry],
    '#screen-trade.active .ot-tile[data-oid]':[tile],
    '#screen-trade.active .ot-tile[data-oid]:not(.off):not(.wait):not(.ot-gone)':[tile]};
  const doc={querySelectorAll(q){if(q==='#modal-root.open > .modal.ot-dlg'||q==='#modal-root.open')return modal?[modal]:[];return selectors[q]||[];},querySelector(q){return this.querySelectorAll(q)[0]||null;}};
  const g={DEX:{1:{name:'source'},2:{name:'target'}},groupOf:()=>0,walletMoney:n=>{assert.equal(n,0);return money;},tierIndex:()=>tier,tradeFee:()=>fee*2,tradeBlock:()=>null,tradePreview:id=>({id,dup:false}),reached:()=>true,questTrade:()=>true,shinyTradeOk:()=>true,onSideWild:()=>true,regOf:m=>m.reg};
  const n={Game:g,CONFIG:{WORLD_TRADE:{ON:true,SHINY_ONLINE:true,OFFERS:3}},Clock:{sure:true},App:{get current(){return view;},show(value){view=value;}},WorldTrade:{speed:()=>1,mood:()=>1,caps:()=>[5,2,1],tier:()=>tier,board(){throw Error('不得生成虚拟市场');}}};
  const ctx=()=>({save});const root={};vm.runInNewContext(source,{window:root});vm.runInNewContext(fs.readFileSync(require.resolve("../trade-forecast.js"),"utf8"),{window:root});
  const api=root.PCG_TRADE_NATIVE.create({getNamespace:()=>n,getBuild:()=>build,getExecutionBuild:()=>execution,context:ctx,scopeOf:()=> 'account',sourceReady:()=>true,idleReason:()=>active?'':'路闪优先',document:doc,now:()=>time});
  const status=()=>api.status(),grant=(steps,over={})=>{const s=status();return api.arm({scope:s.scope,day:s.day,resetAt:s.resetAt,steps,maxCost:75000,...over});};
  const step={kind:'post',uid:'u1',give:1,want:2,receive:2,tier,fee,walletKey:'0'};
  return{status,grant,step,api,save,clicks,doc,n,g,selectors,time:()=>time,advance(n){time+=n;},setMoney(n){money=n;},setExecution(n){execution=n;},block(){active=false;},setModal(x){modal=x;},individual,monCell,final};
}
test('NPC native board metadata only; exact quota, regional wallet, deterministic Paris reset',()=>{
 const h=harness(),s=h.status();assert.equal(s.boardReady,true);assert.equal(s.board.length,2);assert.equal(s.wallets['0'],200000);assert.equal(s.resetAt,Date.parse('2026-12-25T23:00:00Z'));
 h.advance(700);assert.equal(h.status().resetAt,s.resetAt);assert.equal(s.quotas[0].available,5);assert.deepEqual(h.clicks,[]);
});
test('原生授权逐步填单，状态检查不点击；暂停后 advance 禁止继续',()=>{
 const h=harness();assert.equal(h.grant([h.step]).called,true);
 assert.equal(h.api.act({...h.step,scope:'account',action:1}).called,true);assert.deepEqual(h.clicks,['entry']);h.status();assert.deepEqual(h.clicks,['entry']);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:2}).phase,'individual');h.api.disarm();assert.equal(h.api.act({kind:'advance',scope:'account',action:3}).called,false);assert.deepEqual(h.clicks,['entry','target']);
});
test('真实原生确认、挂单与自然过期全额退款；仅明确未提交可以中止',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 assert.equal(h.api.act({kind:'advance',scope:'account',action:2}).phase,'individual');
 assert.equal(h.api.act({kind:'advance',scope:'account',action:3}).phase,'confirm');assert.equal(h.api.act({kind:'advance',scope:'account',action:4}).phase,'confirm');h.advance(1000);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:5}).phase,'submitted');assert.deepEqual(h.clicks,['entry','target','individual','confirm']);
 let s=h.status();assert.equal(s.offers[0].uid,'u1');assert.equal(s.quotas[0].reserved,1);assert.equal(s.wallets['0'],125000);
 const o=h.save.worldOuts.pop();h.advance(1000);h.save.mons.push(o.mon);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-back'});h.setMoney(200000);
 s=h.status();assert.equal(s.receipt.outcome,'restored');assert.equal(s.receipt.refunded,75000);assert.equal(s.receipt.charged,75000);assert.equal(s.receipt.retryable,true);
});
test('重复同物种同等级不可猜 UID，不点击候选或确认',()=>{
 const h=harness();h.save.mons[1].level=20;h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});h.api.act({kind:'advance',scope:'account',action:2});
 const r=h.api.act({kind:'advance',scope:'account',action:3});assert.equal(r.notSubmitted,true);assert.deepEqual(h.clicks,['entry','target']);
});

test('原生全市场元数据不读取随机 give_mon；恢复只读同一订单的真实成交',()=>{
 const h=harness(),spec={id:'world-777-3',fake:true,world:true,give_shiny:true,give_id:2,want_id:1,expires_at:new Date(h.time()+1000).toISOString()};
 Object.defineProperty(spec,'give_mon',{get(){throw Error('禁止触发随机个体生成');}});
 h.n.STORY={REGIONS:[{open:true,dex:[1]}]};h.g.regionOfDex=()=> 'kanto';h.g.questTrade=()=>true;h.g.shinyTradeOk=()=>true;
 h.n.WorldTrade.board=arg=>{assert.equal(arg.view,'all');assert.ok(arg.mineShiny.includes(1));return [spec];};
 h.selectors['#screen-trade.active .ot-tile[data-oid]:not(.off):not(.wait):not(.ot-gone)']=[];
 assert.equal(h.status().boardReady,true);assert.equal(h.status().board[0].offerId,spec.id);assert.deepEqual(h.clicks,[]);
 const before=h.status();h.save.mons.shift();h.save.mons.push({uid:'new',id:2,shiny:true,level:20,ot:'NPC',caughtAt:h.time()+1000,reg:'kanto'});
 h.save.stats.trades++;h.save.worldTaken.push({id:spec.id});h.advance(1000);
 const r={...h.step,kind:'accept',scope:before.scope,offerId:spec.id,receive:2,level:20,started:before.now,beforeOwned:before.owned.map(m=>m.uid),beforeTrades:before.trades,beforeTaken:before.taken,beforeIds:[]};
 const s=h.api.status(undefined,{recover:[r]});assert.equal(s.receipt.outcome,'success');assert.equal(s.receipt.charged,75000);assert.equal(s.receipt.refunded,0);assert.deepEqual(h.clicks,[]);
});

test('授权损失预算足够才撤回本作业已失败订单，原生扣费不退款',()=>{
 const h=harness();h.grant([h.step],{maxCost:150000,maxLoss:75000,allowCancel:true,speedMode:true});
 h.api.act({...h.step,scope:'account',action:1});h.api.act({kind:'advance',scope:'account',action:2});h.api.act({kind:'advance',scope:'account',action:3});h.api.act({kind:'advance',scope:'account',action:4});h.advance(1000);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:5}).phase,'submitted');
 const o=h.save.worldOuts[0];assert.equal(h.status().offers[0].speedReturn,true);assert.equal(o.no,undefined);
 const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
 const species=node({title:'source','.shiny-ico':[node()]});
 const confirm=node({'.ot-box.give':[species],'button.danger':[node({click(){h.clicks.push('withdraw-confirm');h.setModal(null);h.save.worldOuts=[];h.save.mons.push(o.mon);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:'u1',id:1,shiny:true,step:'world-withdraw'});}})]});
 h.selectors['#screen-trade.active [data-wd]']=[node({dataset:{wd:o.id},click(){h.clicks.push('withdraw');h.setModal(confirm);}})];
 assert.equal(h.api.act({...h.step,kind:'withdraw',scope:'account',action:6,offerId:'world-manual'}).called,false);
 assert.equal(h.api.act({...h.step,kind:'withdraw',scope:'account',action:7,offerId:o.id}).called,true);h.advance(1000);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:8}).phase,'submitted');
 const state=h.status();assert.equal(state.receipt.outcome,'withdrawn');assert.equal(state.receipt.refunded,0);assert.equal(state.receipt.charged,75000);assert.equal(state.receipt.retryable,true);assert.equal(state.wallets['0'],125000);
});

test('自然交易失败原生 world-fail 足额退款，原个体仍在时允许重试',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});
 h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});h.status();
 const o=h.save.worldOuts.pop();h.save.mons.push(o.mon);h.setMoney(200000);
 h.advance(1000);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-fail'});
 const s=h.status();assert.equal(s.receipt.refunded,75000);assert.equal(s.receipt.retryable,true);
 assert.equal(h.api.act({...h.step,scope:'account',action:6}).called,true);
});

test('已确认到期退费，即使玩家随后移走原精灵仍记录退款但不重挂',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});
 h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});h.status();
 const o=h.save.worldOuts.pop();h.setMoney(200000);h.advance(1000);
 h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-back'});
 const s=h.status();assert.equal(s.receipt.nativeSettlement,true);assert.equal(s.receipt.refunded,75000);assert.equal(s.receipt.retryable,false);
});

test('收藏中的同种同级副本不在原生候选，仍可换出唯一可辨认的未收藏个体',()=>{
 const h=harness();h.save.mons[1].level=20;h.save.mons[1].fav=true;
 assert.equal(h.status().board[0].autoEligible,true);h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 h.api.act({kind:'advance',scope:'account',action:2});assert.equal(h.api.act({kind:'advance',scope:'account',action:3}).phase,'confirm');
 assert.deepEqual(h.clicks,['entry','target','individual']);
});

test('NPC 即时单确认后原生拒绝且无任何净扣款：登记未成交并释放本次预算，不重放',()=>{
 const h=harness();
 const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
 h.n.UI={artSrc:id=>'image-'+id};const shiny=node(),side=id=>node({'.shiny-ico':[shiny],'.ot-bn-mon img.art':[node({getAttribute:()=> 'image-'+id})]});
 const confirm=node({'.ot-bn-side.give':[side(1)],'.ot-bn-side.get':[side(2)],'button.primary':[node({textContent:'交换 · 75 000 ₽',click(){h.clicks.push('instant-confirm');h.setModal(null);}})]});
 h.monCell.click=()=>{h.clicks.push('individual');h.setModal(confirm);};
 const step={...h.step,kind:'accept',offerId:'world-1-2'};h.grant([step]);h.api.act({...step,scope:'account',action:1,token:'a'});
 h.api.act({kind:'advance',scope:'account',action:2});h.api.act({kind:'advance',scope:'account',action:3});
 h.advance(1000);assert.equal(h.api.act({kind:'advance',scope:'account',action:4}).phase,'submitted');
 assert.equal(h.status().receipt,null);h.advance(3000);const result=h.status().receipt;
 assert.equal(result.outcome,'failed');assert.equal(result.charged,0);assert.equal(result.refunded,0);assert.equal(result.retryable,false);assert.equal(h.status().wallets['0'],200000);
});

test('自然交换成交转经验：只靠无关全局交易计数不能判成功，要求对应接收精灵的图鉴账本变化',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});h.status();
 const o=h.save.worldOuts.pop();h.advance(1000);h.save.stats.trades+=2;h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-done'});
 assert.equal(h.status().receipt,null);h.save.dex[2].caught++;assert.equal(h.status().receipt.outcome,'success');assert.equal(h.status().receipt.charged,75000);
});

test('闪光挂单取总空位与异色空位较小者，瞬时接单不占挂单位',()=>{
 const h=harness(),cfg=h.n.CONFIG.WORLD_TRADE,order=(id,shiny)=>({id:'world-'+id,world:true,mon:{uid:'posted-'+id,id:1,reg:'kanto',level:5,shiny},want:2,paid:75000});
 cfg.SHINY_OFFERS=1;h.save.tradeOut=order(1,true);assert.equal(h.status().slots,0);
 assert.ok(h.status().board.length,'已满时仍显示可接的即时订单');h.grant([h.step]);
 assert.match(h.api.act({...h.step,scope:'account',action:1}).reason,/挂单已满/);assert.deepEqual(h.clicks,[]);
 cfg.SHINY_OFFERS=3;assert.equal(h.status().slots,2);h.save.worldOuts=[order(2,false)];assert.equal(h.status().slots,1);
 h.save.worldOuts.push(order(3,true));assert.equal(h.status().slots,0);assert.equal(h.status().quotas[0].reserved,1);
 cfg.SHINY_OFFERS=0;h.save.worldOuts=[];assert.equal(h.status().slots,2,'与原生一样 0 表示仅受总上限限制');
});

test('选好精灵后游戏异色空位耗尽，不点确认不付费',()=>{
 const h=harness();h.n.CONFIG.WORLD_TRADE.SHINY_OFFERS=1;h.grant([h.step]);
 h.api.act({...h.step,scope:'account',action:1});for(const action of [2,3,4])h.api.act({kind:'advance',scope:'account',action});
 h.save.tradeOut={id:'world-else',world:true,mon:{uid:'another',id:1,reg:'kanto',level:9,shiny:true},want:2,paid:75000};
 h.advance(1000);const r=h.api.act({kind:'advance',scope:'account',action:5});assert.notEqual(r.phase,'submitted');
 assert.deepEqual(h.clicks,['entry','target','individual']);assert.equal(h.status().wallets['0'],200000);
});

test('重载遗漏订单号：唯一原生单号、时间、UID及新收到的目标个体/原训练家同时匹配才恢复；其他情况只读不重放',()=>{
 const h=harness(),s=h.status(),stamp=h.time()+50,id='world-'+stamp,t=stamp+1000;h.n.WorldTrade.trainerFor=(seed,want)=>{assert.equal(seed,'u1:2:'+stamp);assert.equal(want,2);return {name:'Trader'};};
 const query={...h.step,scope:'account',started:s.now,beforeTrades:0,level:20,beforeOwned:s.owned.map(m=>m.uid),beforeIds:[],beforeTaken:[]};
 h.advance(1100);h.save.mons.shift();h.save.mons.push({id:2,uid:'received',level:20,shiny:true,caughtAt:t,ot:'Other'});
 h.save.stats.trades=1;const done={at:t,tid:id,uid:'u1',id:1,shiny:true,level:20,step:'world-done'};
 h.save.tradeLog=[done];const read=()=>h.api.status(undefined,{recover:[query]});
 assert.equal(read().receipt,null);h.save.mons.at(-1).ot='Trader';
 h.save.tradeLog.push({...done,tid:'world-'+(stamp+10)});assert.equal(read().receipt,null);
 h.save.tradeLog.pop();const r=read().receipt;assert.equal(r.outcome,'success');assert.equal(r.id,id);assert.equal(r.charged,75000);assert.deepEqual(h.clicks,[]);
});
test('NPC 精确 worldTaken 在原生成功后才追加，计数稍晚同步仍可取结果；旧 taken 不重复结算',()=>{
 const h=harness(),q={...h.step,kind:'accept',offerId:'world-s99-1-0',scope:'account',started:h.time(),beforeTrades:0,level:20,beforeOwned:['u1','u2'],beforeIds:[],beforeTaken:[]};
 h.save.worldTaken.push({id:q.offerId,until:h.time()+60000});h.save.mons.shift();h.advance(1000);
 assert.equal(h.api.status(undefined,{recover:[{...q,beforeTaken:[q.offerId]}]}).receipt,null);
 assert.equal(h.api.status(undefined,{recover:[q]}).receipt.outcome,'success');assert.deepEqual(h.clicks,[]);
});

test('原生世界订单真实目标入包独立于全局统计；存档失败或原生失败尾日志不确认成功',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});
 const o=h.save.worldOuts[0];o.npc={name:'Expected NPC'};h.n.EVOLUTIONS={2:[{to:3,item:'link-cable'}]};h.status();h.save.worldOuts=[];h.advance(1000);
 h.save.mons.push({uid:'new',id:3,level:20,ot:'Wrong NPC',caughtAt:h.time(),shiny:true});
 const done={at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-done'};h.save.tradeLog.push(done);h.save.stats.trades=3;
 assert.equal(h.status().receipt,null);h.save.mons.at(-1).ot='Expected NPC';h.g.saveFailed=true;assert.equal(h.status().receipt,null);
 h.g.saveFailed=false;assert.equal(h.status().receipt.outcome,'success');
});

test('目标早已由其他方式捕获：活跃挂单时刷新目标计数，不能把早先的捕获误当作订单结果',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});h.status();
 h.save.dex[2].caught++;h.advance(500);h.status();
 const o=h.save.worldOuts.pop();h.advance(1000);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:o.mon.id,shiny:true,step:'world-done'});
 h.save.stats.trades+=3;assert.equal(h.status().receipt,null);h.save.dex[2].caught++;assert.equal(h.status().receipt.outcome,'success');
});

test('追踪已挂单只读取本单证据，不扫描市场；钱包每地区每轮只读一次，日界跨日刷新',()=>{
 const h=harness(),wallet=h.g.walletMoney;let wallets=0,boards=0;
 h.g.walletMoney=n=>{wallets++;return wallet(n);};
 h.n.STORY={REGIONS:[{open:true,dex:[1]}]};h.g.regionOfDex=()=> 'kanto';h.g.questTrade=()=>true;h.g.shinyTradeOk=()=>true;
 h.n.WorldTrade.board=()=>{boards++;return [];};
 for(let i=0;i<1000;i++)h.save.mons.push({uid:'bulk'+i,id:1,shiny:false,level:20,reg:'kanto'});
 const a=h.api.status(undefined,{settlementOnly:true});assert.equal(a.owned.length,1002);assert.equal(boards,0);assert.equal(wallets,1);
 assert.deepEqual(Array.from(a.board),[]);assert.equal(a.quotas[0].available,5);assert.equal(a.resetAt,Date.parse('2026-12-25T23:00:00Z'));
 h.advance(5*3600000);const b=h.api.status(undefined,{settlementOnly:true});assert.equal(b.day,'2026-12-26');assert.equal(b.resetAt,Date.parse('2026-12-26T23:00:00Z'));assert.equal(wallets,2);
 h.status();assert.equal(boards,1);assert.equal(wallets,3);assert.deepEqual(h.clicks,[]);
});
test('省时撤单确认前原生状态变成交：不确认、不扣钱；旧授权没有新开关时不能撤',()=>{
 for(const mode of ['matched','legacy','unknown','budget']){
  const h=harness(mode==='unknown'?'unknown':'c66a5bfb29',0,75000,'c66a5bfb29');
  assert.equal(h.grant([h.step],{maxCost:mode==='budget'?75000:150000,maxLoss:75000,allowCancel:true,...(mode==='legacy'?{}:{speedMode:true})}).called,true);
  h.api.act({...h.step,scope:'account',action:1});for(let i=2;i<=4;i++)h.api.act({kind:'advance',scope:'account',action:i});h.advance(1000);
  h.api.act({kind:'advance',scope:'account',action:5});h.status();const o=h.save.worldOuts[0];
  const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
  const confirm=node({'.ot-box.give':[node({title:'source','.shiny-ico':[node()]})],'button.danger':[node({click(){h.clicks.push('unexpected-withdraw');}})]});
  h.selectors['#screen-trade.active [data-wd]']=[node({dataset:{wd:o.id},click(){h.setModal(confirm);}})];
  const r=h.api.act({...h.step,kind:'withdraw',scope:'account',action:6,offerId:o.id});
  if(mode==='matched'){assert.equal(r.called,true);o.no=false;o.ready=h.time()+1000;h.advance(1000);assert.equal(h.api.act({kind:'advance',scope:'account',action:7}).notSubmitted,true);}
  else assert.equal(r.called,false,mode);
  assert.ok(!h.clicks.includes('unexpected-withdraw'));assert.equal(h.save.worldOuts.length,1);assert.equal(h.status().wallets['0'],125000);
 }
});

test('少见自定义损失上限允许提前撤单；稀有即使授权更高额度也不允许',()=>{
 for(const tier of [1,2]){
  const h=harness('c66a5bfb29',tier,150000);
  assert.equal(h.grant([h.step],{maxCost:450000,maxLoss:300000,allowCancel:true,speedMode:true}).called,true);
  h.api.act({...h.step,scope:'account',action:1});for(let i=2;i<=4;i++)h.api.act({kind:'advance',scope:'account',action:i});h.advance(1000);
  assert.equal(h.api.act({kind:'advance',scope:'account',action:5}).phase,'submitted');
  const s=h.status(),o=h.save.worldOuts[0];assert.equal(s.offers[0].speedReturn,tier===1);
  const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
  const confirm=node({'.ot-box.give':[node({title:'source','.shiny-ico':[node()]})],'button.danger':[node({click(){h.clicks.push('withdraw-confirm');h.setModal(null);h.save.worldOuts=[];h.save.mons.push(o.mon);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:'u1',id:1,shiny:true,step:'world-withdraw'});}})]});
  h.selectors['#screen-trade.active [data-wd]']=[node({dataset:{wd:o.id},click(){h.setModal(confirm);}})];
  const r=h.api.act({...h.step,kind:'withdraw',scope:'account',action:6,offerId:o.id});assert.equal(r.called,tier===1);
  if(tier===1){h.advance(1000);assert.equal(h.api.act({kind:'advance',scope:'account',action:7}).phase,'submitted');assert.equal(h.status().receipt.charged,150000);assert.equal(h.status().receipt.refunded,0);}
  else assert.equal(h.save.worldOuts.length,1);
 }
});

test('新版未绑定订单恢复：ID 用游戏时钟、日志和收取时间用本机时钟；另一笔或缺基准不认成功',()=>{
 function tryIt(shift,baseline=true,stampDelay=50){
  const h=harness('9cd34683c1');h.n.Clock.steady=()=>h.time()+shift;const s=h.status(),stamp=s.marketNow+stampDelay,id='world-'+stamp;
  h.n.WorldTrade.trainerFor=()=>({name:'Trader'});const t=h.time()+1000,q={...h.step,scope:'account',started:h.time(),...(baseline?{startedMarket:s.marketNow}:{}),beforeTrades:0,level:20,beforeOwned:s.owned.map(m=>m.uid),beforeIds:[],beforeTaken:[]};
  h.advance(1500);h.save.mons.shift();h.save.mons.push({id:2,uid:'received',level:20,shiny:true,caughtAt:t,ot:'Trader'});
  h.save.tradeLog=[{at:t,tid:id,uid:'u1',id:1,shiny:true,level:20,step:'world-done'}];const r=h.api.status(undefined,{recover:[q]});assert.deepEqual(h.clicks,[]);return r.receipt?.outcome;
 }
 assert.equal(tryIt(90000),'success');assert.equal(tryIt(-90000),'success');
 assert.equal(tryIt(90000,false),undefined);assert.equal(tryIt(90000,true,120000),undefined);
});

test('只读扫描入口不依赖完整库存、报价或游戏校时，仍保护账号、弹窗和路闪',()=>{
 const h=harness('9cd34683c1');h.n.Clock.sure=false;h.save.pension=null;h.n.App.show('adventure');
 assert.equal(h.status().ready,false);assert.equal(h.api.act({kind:'open',scope:'account',action:1}).called,true);
 assert.equal(h.n.App.current,'trade');assert.deepEqual(h.clicks,[]);assert.equal(h.status().ready,false);
 assert.equal(h.api.act({kind:'open',scope:'other',action:2}).called,false);
 h.setModal({});assert.equal(h.api.act({kind:'open',scope:'account',action:3}).called,false);
 h.setModal(null);h.block();assert.equal(h.api.act({kind:'open',scope:'account',action:4}).called,false);
});

test('NPC 市场选择和过期核实同用游戏原生时钟，不因电脑时钟偏差漏掉新订单',()=>{
 const h=harness('9cd34683c1'),shift=-120000,market=h.time()+shift;
 h.n.Clock.steady=()=>h.time()+shift;h.n.STORY={REGIONS:[{open:true,dex:[1]}]};h.g.regionOfDex=()=> 'kanto';h.g.questTrade=()=>true;h.g.shinyTradeOk=()=>true;
 const spec={id:'world-888-3',fake:true,world:true,give_shiny:true,give_id:2,want_id:1,expires_at:new Date(market+1000).toISOString()};
 let stamp=null;h.n.WorldTrade.board=arg=>{stamp=arg.now;return [spec];};
 const status=h.status();assert.equal(stamp,market);assert.ok(status.board.some(r=>r.offerId===spec.id));assert.equal(status.ready,true);assert.deepEqual(h.clicks,[]);
 h.advance(2000);assert.ok(!h.status().board.some(r=>r.offerId===spec.id));
});

test('某原生候选预演异常不吞掉全部状态，保留挂单和额度、禁止即时执行',()=>{
 const h=harness();h.g.tradePreview=()=>{throw Error('原生预演异常');};
 const s=h.status();assert.equal(s.boardReady,false);assert.match(s.boardReason,/订单.*读取异常/);assert.equal(s.ready,true);assert.equal(s.quotas[0].available,5);assert.equal(s.board.length,0);
});
test('大库存和 NPC 订单跨世界桥避免重复字段，超出上限仍返回明确原因而非空响应',()=>{
 const root={};vm.runInNewContext(source,{window:root});
 const board=Array.from({length:18000},(_,i)=>({offerId:'world-'+i,uid:'u'+i,give:123,want:234,level:99,walletKey:'0',region:'kanto',fee:75000}));
 const s={scope:'account',day:'2026-12-26',ready:true,boardReady:true,board,immediate:board,offers:[],orders:[],owned:[{uid:'u1'}],quotas:[{tier:0,available:5}]};
 const request={command:'tradeStatus',id:1,scanView:true};
 const good=JSON.parse(root.PCG_TRADE_NATIVE.bridgeReply(request,{available:true,status:{...s,board:board.slice(0,5000)}})).result.status;
 assert.equal(good.boardReady,true);assert.equal(good.board.length,5000);assert.equal(good.immediate,undefined);assert.equal(good.owned,undefined);
 const out=root.PCG_TRADE_NATIVE.bridgeReply(request,{available:true,status:s});assert.ok(out.length<=2097152);
 const bad=JSON.parse(out).result.status;assert.equal(bad.boardReady,false);assert.match(bad.boardReason,/安全上限/);assert.equal(bad.quotas[0].available,5);
 const full=JSON.parse(root.PCG_TRADE_NATIVE.bridgeReply({...request,scanView:false},{available:true,status:{...s,board:board.slice(0,5000)}})).result.status;assert.equal(full.owned[0].uid,'u1');
});

test('某个 NPC 报价异常时其余精灵仍可匹配，不冒充完整空市场',()=>{
 const h=harness();h.g.tradePreview=(id,shiny,reg,opt,level)=>{if(level===20)throw Error('单个预演异常');return {id,dup:false};};
 const s=h.status();assert.equal(s.boardReady,true);assert.equal(s.board.length,1);assert.equal(s.board[0].uid,'u2');assert.match(s.boardReason,/部分/);
});

test('普通登记三态与跨区实际形态：不借用近缘图鉴或库存证明资格',()=>{
 const h=harness();h.g.DEX[10002]={name:'alternate form'};h.save.dex[10002]={n:0,shiny:1};
 h.save.dex[2]={n:1};h.save.mons.push({uid:'form',id:10002,shiny:true,level:1,reg:'kanto'});h.save.link={side:'from'};h.g.groupOf=()=> 'from';h.g.walletMoney=()=>200000;
 const root={};vm.runInNewContext(source,{window:root});const {normalCaught,targetQualified}=root.PCG_TRADE_NATIVE;
 assert.equal(normalCaught(h.g,h.save,2),true);assert.equal(normalCaught(h.g,h.save,10002),false);
 h.save.dex[10002]={n:'1'};assert.equal(normalCaught(h.g,h.save,10002),null);
 h.save.dex[10002]={n:1};h.g.onSideWild=id=>id!==10002;
 assert.equal(targetQualified(h.g,h.save,10002),false);assert.equal(targetQualified(h.g,h.save,2),true);
 h.g.onSideWild=()=>undefined;assert.equal(targetQualified(h.g,h.save,2),null);
});
test('付费确认前普通捕获证据失效，立即终止，不扣费、不提交',()=>{
 const h=harness();assert.equal(h.grant([h.step]).called,true);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});
 h.save.dex[2]={n:0,shiny:1};h.advance(1000);
 const r=h.api.act({kind:'advance',scope:'account',action:5});assert.equal(r.notSubmitted,true);assert.deepEqual(h.clicks,['entry','target','individual']);assert.equal(h.status().wallets['0'],200000);assert.equal(h.save.worldOuts.length,0);
});
test('授权锁定最终接收形态而非仅目标名，原生进化预演变更不能扩大交易授权',()=>{
 const h=harness();assert.equal(h.grant([h.step]).called,true);h.g.tradePreview=()=>({id:1,dup:false});
 assert.equal(h.api.act({...h.step,receive:1,scope:'account',action:1}).called,false);
 assert.deepEqual(h.clicks,[]);assert.equal(h.status().wallets['0'],200000);
});
test('全局必要资格接口失效：不再授权新单，既有订单及原生退款仍继续核对',()=>{
 const h=harness();assert.equal(h.grant([h.step]).called,true);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});
 h.advance(1000);assert.equal(h.api.act({kind:'advance',scope:'account',action:5}).phase,'submitted');
 const o=h.save.worldOuts[0];h.status();delete h.g.questTrade;
 let s=h.status();assert.equal(s.ready,false);assert.ok(s.interfaceIssue.includes('Game.questTrade'));assert.equal(s.offers[0].id,o.id);
 assert.equal(h.grant([h.step]).called,false);h.save.worldOuts=[];h.save.mons.push(o.mon);h.setMoney(200000);h.advance(1000);
 h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:o.mon.id,shiny:true,step:'world-back'});
 s=h.status();assert.equal(s.receipt.outcome,'restored');assert.equal(s.receipt.refunded,75000);assert.equal(s.ready,false);
 assert.deepEqual(h.clicks,['entry','target','individual','confirm']);
});

test('新交换执行证明单独控制即时/挂单，丢失证明不继续点击，读取与核对旧单不受影响',()=>{
 const h=harness('unknown',0,75000,null);
 assert.equal(h.status().executionReady,false);assert.equal(h.status().ready,true);assert.equal(h.grant([h.step]).called,false);
 for(const kind of ['post','accept'])assert.equal(h.api.act({...h.step,kind,scope:'account',action:1}).called,false);
 assert.deepEqual(h.clicks,[]);
 h.setExecution('c66a5bfb29');assert.equal(h.status().executionReady,true);assert.equal(h.grant([h.step]).called,true);
 assert.equal(h.api.act({...h.step,scope:'account',action:1}).called,true);assert.deepEqual(h.clicks,['entry']);
 h.setExecution(null);const stopped=h.api.act({kind:'advance',scope:'account',action:2});assert.equal(stopped.called,false);
 assert.deepEqual(h.clicks,['entry']);assert.equal(h.status().wallets['0'],200000);
 const old=harness();old.grant([old.step]);old.api.act({...old.step,scope:'account',action:1});
 for(let i=2;i<=4;i++)old.api.act({kind:'advance',scope:'account',action:i});old.advance(1000);
 old.api.act({kind:'advance',scope:'account',action:5});old.status();old.setExecution(null);
 const posted=old.save.worldOuts.pop();old.save.mons.push(posted.mon);old.save.tradeLog.push({at:old.time(),tid:posted.id,uid:posted.mon.uid,id:1,shiny:true,step:'world-back'});old.setMoney(200000);
 assert.equal(old.status().receipts[0].outcome,'restored');assert.equal(old.status().wallets['0'],200000);
});

test('新交易证明暂停时，独立已核实的原始挂单撤单仍走费用/匹配保护',()=>{
 const h=harness();assert.equal(h.grant([h.step],{maxCost:150000,maxLoss:75000,allowCancel:true,speedMode:true}).called,true);
 h.api.act({...h.step,scope:'account',action:1});for(let i=2;i<=4;i++)h.api.act({kind:'advance',scope:'account',action:i});h.advance(1000);
 h.api.act({kind:'advance',scope:'account',action:5});h.status();const order=h.save.worldOuts[0];
 h.setExecution(null);
 const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
 const confirm=node({'.ot-box.give':[node({title:'source','.shiny-ico':[node()]})],'button.danger':[node({click(){h.clicks.push('unexpected-withdraw');}})]});
 h.selectors['#screen-trade.active [data-wd]']=[node({dataset:{wd:order.id},click(){h.setModal(confirm);}})];
 const r=h.api.act({...h.step,kind:'withdraw',scope:'account',action:6,offerId:order.id});assert.equal(r.called,true);
 order.no=false;order.ready=h.time()+1000;h.advance(1000);assert.equal(h.api.act({kind:'advance',scope:'account',action:7}).notSubmitted,true);
 assert.ok(!h.clicks.includes('unexpected-withdraw'));assert.equal(h.save.worldOuts.length,1);
});
