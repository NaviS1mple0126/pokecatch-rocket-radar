const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../wishlist.js');
function memory(){const data={};return {data,async get(k){return {[k]:data[k]};},async set(values){Object.assign(data,structuredClone(values));}};}
const entry=(id,mode='mon')=>({id,mode,name:'目标'+id}),s='123:trainer|all',other='123:other|all';
test('愿望分类、账号与跨区背包隔离，重复添加不改变顺序',async()=>{
 const db=memory(),edit=W.createService(db);
 await Promise.all([edit('road',s,'add',entry(1)),edit('road',s,'add',entry(2)),edit('road',s,'add',entry(1,'fam'))]);
 assert.deepEqual((await edit('road',s,'add',entry(1))).record.items,[entry(1),entry(2),entry(1,'fam')]);
 assert.deepEqual((await edit('egg',s,'add',entry(3))).record.items,[entry(3)]);
 assert.deepEqual((await edit('road',other,'add',entry(9))).record.items,[entry(9)]);
 assert.equal(W.scope({trainer:{since:123,id:'trainer'},link:{from:'kanto',to:'johto',side:'from'}}),'123:trainer|kanto>johto:from');
 assert.equal(W.scope({trainer:{id:'trainer'}}),null);
 assert.deepEqual((await edit('road',s,'move',entry(2),-1)).record.items,[entry(2),entry(1),entry(1,'fam')]);
 assert.deepEqual((await edit('road',s,'remove',entry(1))).record.items,[entry(2),entry(1,'fam')]);
});
test('无效数据拒绝覆盖；60项上限，精确形态不折叠到家族',async()=>{
 const db=memory(),edit=W.createService(db);
 for(let i=1;i<=W.LIMIT;i++)assert.equal((await edit('road',s,'add',entry(i))).ok,true);
 assert.equal((await edit('road',s,'add',entry(61))).ok,false);
 assert.equal((await edit('road',s,'add',{mode:'x',id:1})).ok,false);
 assert.equal((await edit('bad',s,'add',entry(1))).ok,false);
 assert.equal((await edit('egg','not account','add',entry(1))).ok,false);
 const key=Object.keys(db.data)[0];db.data[key]={v:1,scope:s,kind:'road',items:[entry(1),entry(1)]};
 assert.equal((await edit('road',s,'remove',entry(1))).ok,false);
 assert.equal(db.data[key].items.length,2);
 const wishes=[entry(25),entry(1,'fam')];
 assert.equal(W.priority(wishes,25,25),0);assert.equal(W.priority(wishes,2,1),1);assert.equal(W.priority(wishes,26,25),Infinity);
});
test('实时图鉴完成标记不改存档；未知映射不猜测',()=>{
 global.PC_DATA={1:{},2:{},25:{}};global.PCG_SAVE={shinyDexIds:save=>new Set(Object.keys(save.dex).filter(k=>save.dex[k].shiny).map(Number))};
 const save={adv:{roadFamily:{roots:{1:1,2:1,25:25}}},dex:{1:{shiny:true}}},before=JSON.stringify(save);
 assert.equal(W.familyRoot(save,2),1);assert.equal(W.familyRoot(save,3),null);
 assert.equal(W.completion(save,entry(1)),'complete');assert.equal(W.completion(save,entry(2)),'pending');
 assert.equal(W.completion(save,entry(1,'fam')),'pending');assert.equal(W.completion({dex:save.dex},entry(1,'fam')),'unknown');
 assert.equal(JSON.stringify(save),before);save.dex[2]={shiny:true};assert.equal(W.completion(save,entry(1,'fam')),'complete');
 delete global.PC_DATA;delete global.PCG_SAVE;
});
test('真实客户端读写缓存与跨标签通知，迟到确认不覆盖较新版本',async()=>{
 const db=memory(),edit=W.createService(db),listeners=[],messages=[],replies=[];
 const chrome={storage:{local:db,onChanged:{addListener:fn=>listeners.push(fn)}},runtime:{sendMessage:m=>new Promise(resolve=>{messages.push(m);replies.push(resolve);})}};
 const c=W.createClient(chrome),fire=async m=>{const r=await edit(m.kind,m.scope,m.action,m.entry,m.delta);listeners.forEach(fn=>fn({[Object.keys(db.data)[0]]:{newValue:r.record}},'local'));return r;};
 assert.equal(c.get('road',s).ready,false);await new Promise(setImmediate);assert.equal(c.get('road',s).ready,true);
 const p=c.add('road',s,entry(1)),q=c.add('road',s,entry(2));const a=await fire(messages[0]),b=await fire(messages[1]);
 replies[1](b);await q;replies[0](a);await p;assert.deepEqual(c.get('road',s).items,[entry(1),entry(2)]);
 const copies=c.get('road',s);copies.items[0].name='坏';assert.equal(c.get('road',s).items[0].name,'目标1');
});
test('后台消息验证扩展、游戏页面和顶级frame',async()=>{
 const db=memory();let listener;
 const chrome={storage:{local:db},runtime:{id:'ext',onMessage:{addListener:f=>listener=f}}};W.bindBackground(chrome);
 const msg={type:'pcg-wishlist-edit',kind:'road',scope:s,action:'add',entry:entry(1)},sender={id:'ext',frameId:0,url:'https://pokecatch-online.app/',tab:{url:'https://pokecatch-online.app/'}};
 for(const fake of [{...sender,id:'other'},{...sender,frameId:1},{...sender,url:'https://example.com/'},{...sender,tab:{url:'https://example.com/'}}])assert.equal(listener(msg,fake,()=>assert.fail('不授权')),undefined);
 const result=await new Promise(resolve=>assert.equal(listener(msg,sender,resolve),true));assert.equal(result.ok,true);
});
test('路闪规则按当前库存排序，仅限路闪，不猜测未读库存',async()=>{
 const s='123:trainer|all',edit=W.createService(memory());
 const a=await edit('road',s,'add',{mode:'rule',need:'entry'}), b=await edit('road',s,'add',{mode:'rule',need:'box'});
 assert.equal(a.ok,true); assert.equal(b.record.items.length,2);
 const order=b.record.items;
 assert.equal(W.priority(order,25,25,{registered:false,held:0,otherHeld:0}),0);
 assert.equal(W.priority(order,25,25,{registered:true,held:0,otherHeld:0}),1);
 assert.equal(W.priority(order,25,25,{registered:true,held:0,otherHeld:1}),Infinity);
 assert.equal(W.priority(order,25,25,null),Infinity);
 assert.equal((await edit('egg',s,'add',order[0])).ok,true);
 const egg=await edit('egg',s,'add',{mode:'rule',need:'familyBox'});
 assert.equal(egg.ok,true);assert.deepEqual(egg.record.items.map(w=>w.need),['entry','familyBox']);
 for(const need of ['box','fam','dex'])assert.equal((await edit('egg',s,'add',{mode:'rule',need})).ok,false);
 assert.equal(W.priority(egg.record.items,25,25,{registered:true,boxGain:1}),1);
 assert.equal(W.priority(egg.record.items,25,25,{registered:true,boxGain:0}),Infinity);
 assert.equal((await edit('road',s,'remove',order[0])).record.items[0].need,'box');
});
test('规则组合同时限制地区/稀有度/属性；存储键包含组合，未知字段不降级为不限',async()=>{
 const edit=W.createService(memory()),w={mode:'rule',need:'entry',reg:'kanto',tier:'rare',type:'grass'};
 const a=await edit('road',s,'add',w);
 assert.equal(a.ok,true);assert.equal((await edit('road',s,'add',{...w,reg:'johto'})).record.items.length,2);
 const scope={registered:false};
 assert.equal(W.priority(a.record.items,1,1,scope,{reg:'kanto',tier:'rare',types:['grass']}),0);
 assert.equal(W.priority(a.record.items,1,1,scope,{reg:'johto',tier:'rare',types:['grass']}),Infinity);
 assert.equal(W.priority(a.record.items,1,1,scope,{reg:'kanto',tier:'rare',types:['water']}),Infinity);
 assert.equal((await edit('road',s,'add',{...w,type:'unknown'})).ok,false);
});
test('图鉴归属与地图地区分开匹配并独立存储',async()=>{
 const edit=W.createService(memory()),wish={mode:'rule',need:'entry',reg:'unova',home:true};
 const a=await edit('road',s,'add',wish);assert.equal(a.ok,true);
 const b=await edit('road',s,'add',{...wish,home:false});assert.equal(b.record.items.length,2);
 const stock={registered:false},meta={reg:'kanto',dexReg:'unova'};
 assert.equal(W.priority(a.record.items,500,498,stock,meta),0);
 assert.equal(W.priority([b.record.items[1]],500,498,stock,meta),Infinity);
 assert.match(a.record.items[0].name,/合众图鉴/);
});
