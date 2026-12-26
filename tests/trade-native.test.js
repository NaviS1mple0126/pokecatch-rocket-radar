const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../trade-native.js'),'utf8');
function harness(){
  let time=Date.parse('2026-12-25T19:00:00Z'),modal=null,active=true,view='trade',clicks=[],money=200000;
  let save={mons:[{uid:'u1',id:1,shiny:true,level:20,reg:'kanto'},{uid:'u2',id:1,shiny:true,level:40,reg:'kanto'}],team:[],pension:{mons:[]},under:{slots:[]},stats:{trades:0},worldOuts:[],worldTaken:[],tradeLog:[],worldReset1912:1,worldDay:{d:'2026-12-25',ns:[0,0,0]}};
  const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
  const shiny=node(),species=(title)=>node({title,'.shiny-ico':[shiny]});
  const target=node({'.ot-box.get':[species('target')],click(){clicks.push('target');modal=individual;}});
  const monCell=node({'.ot-box.give':[species('source')],'.ot-cell-l':[node({textContent:'Lv. 20'})],click(){clicks.push('individual');modal=confirm;}});
  const final=node({textContent:'Proposer · 75 000 ₽',click(){clicks.push('confirm');modal=null;money-=75000;const mon=save.mons.shift();save.worldOuts=[{id:'world-123',mon,want:2,paid:75000,world:true,day:'2026-12-25',expires:time+3600000}];}});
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
  const g={DEX:{1:{name:'source'},2:{name:'target'}},groupOf:()=>0,walletMoney:n=>{assert.equal(n,0);return money;},tierIndex:()=>0,tradeFee:()=>150000,tradeBlock:()=>null,tradePreview:id=>({id,dup:false}),normalCaught:()=>true,regOf:m=>m.reg};
  const n={Game:g,CONFIG:{WORLD_TRADE:{ON:true,SHINY_ONLINE:true,OFFERS:3}},Clock:{sure:true},App:{get current(){return view;},show(value){view=value;}},WorldTrade:{caps:()=>[5,2,1],tier:()=>0,board(){throw Error('不得生成虚拟市场');}}};
  const ctx=()=>({save});const root={};vm.runInNewContext(source,{window:root});
  const api=root.PCG_TRADE_NATIVE.create({getNamespace:()=>n,context:ctx,scopeOf:()=> 'account',sourceReady:()=>true,idleReason:()=>active?'':'路闪优先',document:doc,now:()=>time});
  const status=()=>api.status(),grant=(steps,over={})=>{const s=status();return api.arm({scope:s.scope,day:s.day,resetAt:s.resetAt,steps,maxCost:75000,...over});};
  const step={kind:'post',uid:'u1',give:1,want:2,receive:2,tier:0,fee:75000,walletKey:'0'};
  return{status,grant,step,api,save,clicks,doc,n,g,selectors,time:()=>time,advance(n){time+=n;},setMoney(n){money=n;},block(){active=false;},setModal(x){modal=x;},individual,monCell,final};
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
 const h=harness();h.grant([h.step],{maxCost:150000,maxLoss:75000,allowCancel:true});
 h.api.act({...h.step,scope:'account',action:1});h.api.act({kind:'advance',scope:'account',action:2});h.api.act({kind:'advance',scope:'account',action:3});h.api.act({kind:'advance',scope:'account',action:4});h.advance(1000);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:5}).phase,'submitted');
 const o=h.save.worldOuts[0];h.status();o.no=true;
 const node=(props={})=>({isConnected:true,querySelectorAll:q=>props[q]||[],querySelector:q=>props[q]?.[0]||null,classList:{contains:()=>false},...props});
 const species=node({title:'source','.shiny-ico':[node()]});
 const confirm=node({'.ot-box.give':[species],'button.danger':[node({click(){h.clicks.push('withdraw-confirm');h.setModal(null);h.save.worldOuts=[];h.save.mons.push(o.mon);h.save.tradeLog.push({at:h.time(),tid:o.id,uid:'u1',id:1,shiny:true,step:'world-withdraw'});}})]});
 h.selectors['#screen-trade.active [data-wd]']=[node({dataset:{wd:o.id},click(){h.clicks.push('withdraw');h.setModal(confirm);}})];
 assert.equal(h.api.act({...h.step,kind:'withdraw',scope:'account',action:6,offerId:'world-manual'}).called,false);
 assert.equal(h.api.act({...h.step,kind:'withdraw',scope:'account',action:7,offerId:o.id}).called,true);h.advance(1000);
 assert.equal(h.api.act({kind:'advance',scope:'account',action:8}).phase,'submitted');
 const state=h.status();assert.equal(state.receipt.outcome,'restored');assert.equal(state.receipt.refunded,0);assert.equal(state.receipt.charged,75000);assert.equal(state.receipt.retryable,true);assert.equal(state.wallets['0'],125000);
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

test('自然交换成交与并行结算或接收转经验：按精确订单日志和真实交易计数结算，不要求唯一新增背包对象',()=>{
 const h=harness();h.grant([h.step]);h.api.act({...h.step,scope:'account',action:1});
 for(let action=2;action<=4;action++)h.api.act({kind:'advance',scope:'account',action});h.advance(1000);h.api.act({kind:'advance',scope:'account',action:5});h.status();
 const o=h.save.worldOuts.pop();h.advance(1000);h.save.stats.trades+=2;h.save.tradeLog.push({at:h.time(),tid:o.id,uid:o.mon.uid,id:1,shiny:true,step:'world-done'});
 assert.equal(h.status().receipt.outcome,'success');assert.equal(h.status().receipt.charged,75000);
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
