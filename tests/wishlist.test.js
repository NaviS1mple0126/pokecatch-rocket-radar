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
