const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js'),U=require('../nature-ui.js');
const dispatch=(key,value)=>({target:{closest:()=>({dataset:{[key]:value}})}});
const mk=(i,taste={h:'atk',up:{spa:23},n:8,sw:{}})=>({uid:'m'+i,id:25,baseId:25,location:'pc',level:52,rank:3,shiny:true,td:2,taste,eligible:true,needsTopUp:!!taste});
function fixture(ms=[mk(1)],rec={output:{kind:'single',up:'spa',dn:'atk'},support:{up:'def',dn:'spe'}},review=null,stamped=false){
 let time=4000,scope='1:2|all',phase='off',working=false,blocked=null,cfg=null,spentFlavor=0,bp=500;
 const sc={scrollTop:0},el=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,dataset:{},closest:()=>sc,innerHTML:'',textContent:''}]));
 const get=id=>el.get('pc-nature-'+id),starts=[],scans=[],status=[],stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 const sess={state:()=>({phase,working,blocked,cfg,spentRainbow:0,spentFlavor,spentBP:0}),pulse(){},stop(){phase='off';},async start(c){starts.push(c);cfg=c;phase='running';},async acknowledge(_,yes){if(yes)blocked=null;return !!yes;}};
 if(review)sess.review=review;
 const snap=req=>{status.push(req);const m=ms.find(m=>m.uid===req.uid);if(!m)return {reason:'个体已离开'};
   return {scope,sourceReady:true,safe:true,observedAt:time,mon:m,stock,forecast:P.forecast(m,(k,n)=>((k*3+n*5)%10)/10,req.horizon),recommendation:rec,shop:{bp,prices:P.prices}};};
 const bound=U.bind(id=>el.get(id),{session:sess,planner:P,clock:()=>time,scopeRead:()=>scope,visible:()=>true,
   inventoryRead:req=>{scans.push(req);const stamp=stamped?ms.map(m=>m.uid).join(','):undefined;if(req.signalOnly)return {scope,stamp};const r=ms.filter(m=>(req.filter!=='topup'||m.needsTopUp)&&(!req.shinyOnly||m.shiny));return {scope,stamp,filter:req.filter,shinyOnly:req.shinyOnly,complete:true,rows:r,total:r.length,offset:0,nextOffset:null};},
   statusRead:req=>{const s=snap(req);return s.mon?.eligible?s:{...s,mon:null};},previewRead:req=>({...snap(req),complete:true,readOnly:true,reason:'培育屋中，仅可查看'})});
 get('filter').value='topup';get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 return {get,bound,stock,starts,scans,status,session:sess,sc,open:id=>get('list').onclick(dispatch('natureUid',id)),
   role:r=>get('recommendation').onclick(dispatch('natureRole',r)),pick:v=>{get('name').value=v;get('name').onchange();},
   state:x=>{if(x.phase)phase=x.phase;if(x.scope)scope=x.scope;if(x.spentFlavor)spentFlavor=x.spentFlavor;if('blocked'in x)blocked=x.blocked;if('bp'in x)bp=x.bp;},pulse:()=>{time+=100;bound.pulse(true);}};
}
test('首页和详情原位切换；跨分类搜索保留异色，返回恢复查询、页码和滚动',()=>{
 const ms=Array.from({length:23},(_,i)=>mk(i));ms.push({...mk(99,null),id:151,shiny:false},{...mk(100,null),id:151});
 const f=fixture(ms),{get}=f;assert.match(U.markup(),/查看不会消耗方块/);assert.equal(get('picker').hidden,false);get('next').onclick();get('next').onclick();assert.equal(get('page').textContent,'3 / 3');
 get('shiny').checked=true;get('search').value='151';get('search').oninput();assert.equal(f.scans.at(-1).filter,'search');assert.equal(f.scans.at(-1).shinyOnly,true);
 assert.match(get('list').innerHTML,/data-nature-uid="m100"/);assert.doesNotMatch(get('list').innerHTML,/data-nature-uid="m99"/);f.sc.scrollTop=53;f.open('m100');assert.equal(get('picker').hidden,true);assert.equal(get('selected').hidden,false);
 get('back').onclick();assert.equal(f.sc.scrollTop,53);assert.equal(get('search').value,'151');get('search').value='';get('search').oninput();assert.equal(f.scans.at(-1).filter,'topup');assert.equal(get('page').textContent,'3 / 3');assert.equal(f.starts.length,0);
});
test('无损补满：自动匹配蓝色和现有减项，点个体后只确认一次，执行中锁定所有更改',async()=>{
 const ms=[mk(1),mk(2)],f=fixture(ms),{get}=f;f.open('m2');assert.match(get('target-label').textContent,/内敛/);assert.match(get('start').textContent,/确认补满特攻 · 蓝色 ×2/);assert.match(get('plan').innerHTML,/彩虹 ×0.*可用.*蓝色.*不花费对战点/);assert.equal(f.starts.length,0);
 await get('start').onclick({isTrusted:false});assert.equal(f.starts.length,0);await get('start').onclick();assert.equal(f.starts.length,1);assert.equal(f.starts[0].uid,'m2');assert.equal(f.starts[0].maxRainbow,0);assert.equal(f.starts[0].maxFlavor,2);assert.equal(get('stop').hidden,false);assert.match(get('plan').textContent,/彩虹已核实/);assert.equal(get('recommendation').inert,true);
 f.open('m1');f.role('support');get('back').onclick();assert.equal(get('selected').hidden,false);await get('start').onclick();assert.equal(f.starts.length,1);
 get('stop').onclick();f.pulse();assert.equal(get('recommendation').inert,false);f.open('m1');assert.equal(f.starts.length,1);
});
test('自选名称和增减双向联动、替代目标真名、清空损失与购买同时展示；预览均零消耗',async()=>{
 const m=mk(1,{h:'spe',up:{def:15},n:5,sw:{}}),f=fixture([m]),{get}=f;f.stock[P.RAINBOW]=0;f.stock[P.ITEM.spa]=0;f.state({bp:4000});f.open('m1');
 f.role('custom');f.pick('spa:atk');assert.equal(get('flavor').value,'spa');assert.equal(get('down').value,'atk');
 assert.match(get('choices').innerHTML,/保留当前减项.*冷静/);get('choices').onclick(dispatch('natureTd','2'));assert.match(get('target-label').textContent,/已选替代：冷静/);assert.match(get('recipient').innerHTML,/防御.*→/);
 const td=get('choices').innerHTML.match(/data-nature-td="(\d+)"[^>]*><span class="pc-nature-choice-head"><b>改为目标性格/)?.[1];assert.ok(td,get('choices').innerHTML);
 get('choices').onclick(dispatch('natureTd',td));assert.match(get('recipient').innerHTML,/内敛.*购买.*清空原有培养.*防御/);assert.match(get('plan').innerHTML,/购买共.*余额/);assert.match(get('start').textContent,/花 .+ 点购买并重抽/);
 get('sequence').checked=true;get('sequence').onchange();assert.ok((get('forecast').innerHTML.match(/data-nature-td=/g)||[]).length===11);
 get('down').value='spd';get('down').onchange();assert.equal(get('name').value,'spa:spd');assert.equal(f.starts.length,0);
 f.pick('spa:atk');get('choices').onclick(dispatch('natureTd',td));await get('start').onclick();assert.equal(f.starts.length,1);assert.equal(f.starts[0].target.allowTradeoff,true);assert.ok(f.starts[0].purchaseCaps);
});
test('旧报价点击、账户切换及未知结果都不消费；变更后的新报价须再次确认',async()=>{
 const f=fixture(),{get}=f;f.open('m1');get('start').onpointerdown({button:0});f.stock[P.ITEM.spa]--;f.pulse();await get('start').onclick();assert.equal(f.starts.length,0);assert.match(get('status').textContent,/方案有变化/);
 f.state({blocked:{uid:'m1',kind:'pending',record:{intent:{kind:'flavor'}}}});f.pulse();assert.equal(get('start').disabled,true);assert.match(get('recovery-label').textContent,/m1.*口味方块/);get('ack').checked=true;await get('clear').onclick();assert.equal(f.starts.length,0);
 f.state({scope:'other'});f.pulse();assert.equal(get('picker').hidden,false);assert.equal(get('start').disabled,true);
});
test('双攻不假定唯一方向；只读或无结果没有消费入口，完整表区分其他减项',()=>{
 const m=mk(1),f=fixture([m],{output:{kind:'mixed'},support:{up:'spd',dn:'spe'},detail:{moves:{spa:{name:'精神强念'},atk:{name:'地震'}}}}),{get}=f;
 f.open('m1');assert.match(get('mixed').innerHTML,/地震.*精神强念/);assert.equal(get('start').disabled,true);get('mixed').onclick(dispatch('natureAttack','spa'));assert.equal(get('start').disabled,false);
 get('sequence').checked=true;get('sequence').onchange();assert.match(get('forecast').innerHTML,/其他结果/);assert.match(get('forecast').innerHTML,/符合目标/);
 f.role('support');assert.match(get('target-label').textContent,/降低速度/);m.location='nursery';m.eligible=false;f.pulse();assert.equal(get('start').hidden,true);assert.match(get('current').innerHTML,/培育屋/);assert.match(get('list').innerHTML,/仅查看/);
});
test('从其他页面按精确种类导航；同种不同 UID 保持可选，不预选也不转移目标',()=>{
 const f=fixture([mk(1),{...mk(2),id:250},mk(3)]),{get}=f;assert.equal(f.bound.openSpecies({scope:'wrong',id:25}),false);assert.equal(f.bound.openSpecies({scope:'1:2|all',id:25}),true);
 assert.match(get('list').innerHTML,/m1/);assert.match(get('list').innerHTML,/m3/);assert.doesNotMatch(get('list').innerHTML,/m2/);assert.equal(get('picker').hidden,false);assert.equal(f.starts.length,0);
});
test('实际结果保留在详情，下一只仅预览；已达目标不再消耗',async()=>{
 const ms=[mk(1),mk(2)],f=fixture(ms),{get}=f;f.open('m1');await get('start').onclick();ms[0].taste.up.spa=25;f.state({phase:'done',spentFlavor:2});f.pulse();assert.match(get('plan').innerHTML,/喂食完成.*蓝色 2 颗/);assert.equal(get('start').hidden,true);
 get('next-mon').onclick();assert.equal(get('start').hidden,false);assert.equal(f.starts.length,1);f.open('m1');assert.match(get('plan').innerHTML,/已达目标/);assert.equal(get('start').disabled,true);
});

test('已发生消费后暂停不继承授权：原位重新预览只支持同 UID 的剩余用量',async()=>{
 const m=mk(1),f=fixture([m]),{get}=f;f.open('m1');await get('start').onclick();
 m.taste.up.spa=24;f.state({phase:'off',spentFlavor:1});f.pulse();
 assert.match(get('plan').innerHTML,/本次已停止/);assert.equal(get('requote').hidden,false);
 get('requote').onclick();assert.equal(f.starts.length,1);assert.match(get('start').textContent,/蓝色 ×1/);
 await get('start').onclick();assert.equal(f.starts[1].uid,'m1');assert.equal(f.starts[1].maxFlavor,1);
});

test('自选方向立即展开名称和增减项；属性冲突取消另一项且不承接旧授权，确认区早于高级预测',()=>{
 const f=fixture(),{get}=f,html=U.markup();assert.ok(html.indexOf('id="pc-nature-plan"')<html.indexOf('id="pc-nature-more"'));
 assert.match(html,/直接选性格名称/);assert.match(html,/内敛（＋特攻／－攻击）/);
 f.open('m1');f.role('custom');assert.equal(get('custom').hidden,false);assert.equal(get('name').value,'spa:atk');assert.match(get('custom-note').textContent,/使用蓝色/);
 get('down').value='spa';get('down').onchange({currentTarget:get('down')});assert.equal(get('flavor').value,'');assert.equal(get('name').value,'');assert.equal(get('start').disabled,true);
 get('flavor').value='atk';get('flavor').onchange({currentTarget:get('flavor')});assert.equal(get('name').value,'atk:spa');assert.match(get('target-label').textContent,/固执/);assert.match(get('custom-note').textContent,/红色/);assert.equal(f.starts.length,0);
});

test('按钮旁的对象、颜色与报价绑定到当前 UID；切换同种个体不能沿用上次按下的授权',async()=>{
 const ms=[mk(1),{...mk(2),level:76,shiny:false}],f=fixture(ms),{get}=f;
 f.open('m1');assert.match(get('recipient').innerHTML,/#25 ✦ · Lv.52 → 内敛.*个体 m1.*不花费对战点/);
 assert.equal(get('target-label').hidden,true);assert.equal(get('recipient').hidden,false);
 get('start').onpointerdown({button:0});f.open('m2');assert.match(get('recipient').innerHTML,/#25 · Lv.76 → 内敛.*个体 m2/);assert.doesNotMatch(get('recipient').innerHTML,/m1|✦/);
 await get('start').onclick();assert.equal(f.starts.length,0);get('start').onpointerdown({button:0});await get('start').onclick();assert.equal(f.starts[0].uid,'m2');
});

test('两条方案先显示不同减项、价差、损失；无可执行方案仍可对比，禁止误购买',async()=>{
 const m=mk(1,{h:'spe',up:{def:15},n:5,sw:{}}),f=fixture([m]),{get}=f;
 f.stock[P.RAINBOW]=0;f.stock[P.ITEM.spa]=0;f.state({bp:4000});f.open('m1');
 const target={up:'spa',dn:'atk'},snap={scope:'1:2|all',sourceReady:true,safe:true,observedAt:4000,mon:m,stock:f.stock,
   forecast:P.forecast(m,(k,n)=>((k*3+n*5)%10)/10,10),shop:{bp:4000,prices:P.prices}};
 const quote=P.proposals(snap,target,{horizon:10,reserveRainbow:0,reserveFlavor:0,now:4000});
 const diff=quote.best.resources.cost-quote.keep.resources.cost,html=()=>get('choices').innerHTML;
 assert.ok(diff>0);assert.match(html(),/冷静 · ＋特攻／－速度.*内敛 · ＋特攻／－攻击/);
 assert.ok(html().includes('比保留多花 '+diff+' 点'));
 assert.match(html(),/重抽会清空原培养 · 防御 \+.*→ \+0%/);
 const td=String(quote.best.td);assert.equal(get('start').disabled,true);assert.equal(f.starts.length,0);
 get('choices').onclick(dispatch('natureTd',td));assert.equal(get('start').disabled,false);
 assert.match(get('recipient').innerHTML,/个体 m1.*购买.*防御/);
 f.state({bp:0});f.pulse();
 assert.match(html(),/保留当前减项.*暂不可培养：对战点不足.*改为目标性格.*暂不可培养：对战点不足/);
 assert.equal(get('start').disabled,true);await get('start').onclick();assert.equal(f.starts.length,0);
 f.state({bp:null});f.pulse();assert.match(html(),/价差待核实/);assert.equal(get('start').disabled,true);
 f.stock[P.RAINBOW]=100;f.stock[P.ITEM.spa]=100;f.state({bp:4000});f.pulse();
 assert.match(html(),/购买费用相同/);assert.match(html(),/重抽会清空原培养/);assert.equal(f.starts.length,0);
});

test('满足双本系双攻条件时，优先展示减速保留双攻的勇敢、冷静，同时保留单攻专精；确认绑定所选减项',async()=>{
 const m=mk(1,{h:'spe',up:{atk:23},n:8,sw:{}}),rec={output:{kind:'mixed'},detail:{splitStab:true,moves:{atk:{name:'地震',category:'phys'},spa:{name:'流星群',category:'spec'}},stabMoves:[{type:'ground',move:{name:'地震',category:'phys'}},{type:'dragon',move:{name:'流星群',category:'spec'}}]}};
 const f=fixture([m],rec),{get}=f;f.open('m1');assert.match(get('mixed').innerHTML,/保留双攻.*勇敢.*冷静.*单攻专精.*固执.*内敛/);assert.equal(get('start').disabled,true);
 get('mixed').onclick(dispatch('natureAttack','spa:spe'));assert.match(get('target-label').textContent,/冷静.*特攻.*速度/);assert.equal(f.starts.length,0);
 get('mixed').onclick(dispatch('natureAttack','atk:spe'));assert.match(get('target-label').textContent,/勇敢.*攻击.*速度/);assert.match(get('start').textContent,/确认补满攻击/);assert.equal(f.starts.length,0);
 await get('start').onclick();assert.equal(f.starts.length,1);assert.equal(f.starts[0].target.up,'atk');assert.equal(f.starts[0].target.dn,'spe');
});

test('性格操作记录首次读取失败后自动核实，不自动提交方块',async()=>{
 let reads=0;const f=fixture([mk(1)],undefined,async()=>++reads>1);
 const flush=()=>new Promise(r=>setImmediate(r));await flush();f.open('m1');assert.equal(f.get('start').disabled,true);
 for(let i=0;i<16;i++){f.pulse();await flush();}
 assert.equal(reads,2);assert.equal(f.get('start').disabled,false);assert.equal(f.starts.length,0);
});

test('已完整名册只轻量核对；同页换存档后自动重读，不授权也不强刷',()=>{
 const mons=[mk(1)],f=fixture(mons,undefined,null,true),full=()=>f.scans.filter(x=>!x.signalOnly).length;
 assert.match(f.get('list').innerHTML,/m1/);const count=full();
 f.pulse();assert.equal(full(),count);mons.splice(0,1,mk(2));f.pulse();
 assert.match(f.get('list').innerHTML,/m2/);assert.doesNotMatch(f.get('list').innerHTML,/m1/);
 assert.equal(full(),count+1);assert.equal(f.starts.length,0);
});

test('共用返回栏和可见报价：选中个体后先报价、再高级设置；费用不被计算折叠遮住',()=>{
 const f=fixture(),{get}=f,html=U.markup(),at=k=>html.indexOf('id="pc-nature-'+k+'"');
 assert.equal((html.match(/id="pc-nature-back"/g)||[]).length,1);
 assert.ok(at('back')<at('picker')&&at('plan')<at('start')&&at('start')<at('settings')&&at('settings')<at('more'));
 f.open('m1');assert.equal(get('back').hidden,false);assert.equal(get('heading').textContent,'性格培养');
 assert.match(get('plan').innerHTML,/<\/details><div class="pc-nature-cost"><strong>不花费对战点/);
 assert.equal(get('settings').open,false);assert.equal(get('more').open,false);
 get('back').onclick();assert.equal(get('back').hidden,true);assert.equal(get('heading').textContent,'性格预测');
 assert.equal(f.starts.length,0);
});
