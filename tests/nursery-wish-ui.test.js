const test=require('node:test'),assert=require('node:assert/strict');
const {page,start,wait,choose,queueKey}=require('./nursery-task-ui-fixture.cjs');
test('蛋闪愿望从实际培育页面读取，优先可产出蛋种、不选满家族、不自动扩展名单',async()=>{
 const mem={},a=page(mem,'42:123|all',true,[{uid:'full',location:'pc',id:6,eggSpecies:4,level:20,familyState:'full',eligible:true,breedingEligible:true},{uid:'other-face',location:'pc',id:26,eggSpecies:25,level:20,eligible:true,breedingEligible:true}]);
 const get=k=>a.get('pc-nursery-task-'+k),items=[{mode:'mon',id:25,name:'皮卡丘'},{mode:'fam',id:4,name:'小火龙'}];
 let owner='42:123|all',changes=0;
 a.h.ctx.PCG_WISHLIST={scope:()=>owner,get:()=>({ready:true,items}),familyRoot:(_,id)=>id,priority:(list,id,fam)=>{const n=list.findIndex(w=>w.mode==='mon'?id===w.id:fam===w.id);return n<0?Infinity:n;},move:()=>{changes++;return true},remove:()=>{changes++;return true},add:()=>{changes++;return true}};
 await wait();a.h.advance(1500);a.h.tick();
 get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/皮卡丘/);
 const before=JSON.stringify(mem);get('wish-browse').onclick();
 assert.match(get('parent-target').innerHTML,/second/);assert.match(get('parent-target').innerHTML,/other-face/);assert.match(get('parent-target').innerHTML,/chosen/);
 assert.doesNotMatch(get('parent-target').innerHTML,/value="(?:parent|full)"/);
 assert.ok(get('parent-target').innerHTML.indexOf('value="second"')<get('parent-target').innerHTML.indexOf('value="chosen"'));
 assert.deepEqual(a.arms,[]);assert.equal(JSON.stringify(mem),before);
 get('cancel').onclick();get('back').onclick();get('wishes').open=true;get('wishes').ontoggle();
 owner='43:123|all';get('wish-rows').onclick({target:{closest:()=>({dataset:{op:'remove',mode:'mon',id:'25'}})}});await wait();assert.equal(changes,0);
});

test('蛋闪愿望整理仅调整已选择实际亲代顺序，不添加新亲代及重排非定向成员',()=>{
 const w=require('../nursery-wishlist-ui.js'),parents=[{uid:'ditto'},{uid:'a'},{uid:'untouched'},{uid:'b'}],targets=[{id:4,parents:['a']},{id:25,parents:['b']}];
 assert.deepEqual(w.reorder(parents,targets,id=>id===25?0:id===4?1:Infinity).map(x=>x.uid),['ditto','b','untouched','a']);
 assert.deepEqual(w.reorder(parents,targets,()=>Infinity),parents);
 assert.deepEqual(w.rankRows([{uid:'evolved',id:6,eggSpecies:4},{uid:'base',id:25,eggSpecies:25},{uid:'ditto',ditto:true}], 'wish-only',id=>id===25?0:Infinity).map(x=>x.uid),['base','ditto']);
});

test('只有玩家点击整理才写入既有定向优先级；未来蛋闪只标注实际确定的匹配机会',async()=>{
 const mem={},a=page(mem),get=k=>a.get('pc-nursery-task-'+k),w=[{mode:'mon',id:25,name:'皮卡丘'}],scope='42:123|all';
 a.h.ctx.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:w}),familyRoot:()=>null,priority:(list,id)=>list.some(x=>x.id===id)?0:Infinity};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 for(const u of ['parent','second']){choose(get('parent-target'),u);get('parent-add').onclick();await wait();}
 const key=queueKey(mem);assert.deepEqual(mem[key].feed.breeding.targets.map(t=>t.id),[1,25]);const original=JSON.stringify(mem);
 a.h.ctx.PCG_NATIVE_NAVIGATION.nurseryFuture=()=>({scope,eggIndex:10,boostQueued:0,horizon:12,known:true,conditional:true,rows:Array.from({length:12},(_,offset)=>({offset,eggIndex:10+offset,boostQueued:0,opportunities:[{uid:'second',eggId:25,deterministic:true,classification:'natural'},{uid:'parent',eggId:1,deterministic:true,classification:'natural'}]}))});
 a.get('pc-panel').hidden=false;get('future').open=true;get('future').ontoggle();a.h.advance(1500);a.h.tick();await wait();
 assert.match(get('future-list').innerHTML,/皮卡丘 · 自然闪 · 愿望/);assert.doesNotMatch(get('future-list').innerHTML,/妙蛙种子 · 自然闪 · 愿望/);
 assert.equal(JSON.stringify(mem),original);get('wishes').open=true;get('wishes').ontoggle();get('wish-sort').onclick();await wait();
 assert.deepEqual(mem[key].feed.breeding.targets.map(t=>t.id),[25,1]);assert.deepEqual(mem[key].feed.breeding.targets.map(({id,quantity,parents})=>[id,quantity,parents]),[[25,3,['second']],[1,3,['parent']]]);
 assert.equal(a.arms.length,0);assert.deepEqual(a.eggCalls,[]);
});

test('图鉴愿望完成时保留登记状态但不再推荐；手动收藏愿望仍可筛选，状态更新不需要刷新',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),scope='42:123|all',rows=[{mode:'mon',id:25,name:'皮卡丘',origin:'dex'},{mode:'fam',id:4,name:'小火龙家族',origin:'dex'},{mode:'mon',id:1,name:'妙蛙种子'}];
 let statuses={25:'pending',4:'unknown',1:'complete'},snapshot={};
 a.h.ctx.PCG_SAVE.read=()=>snapshot;
 a.h.ctx.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:rows}),completion:(_,w)=>statuses[w.id],familyRoot:(_,id)=>id,priority:(items,id,fam)=>{const n=items.findIndex(x=>x.mode==='fam'?x.id===fam:x.id===id);return n<0?Infinity:n;},remove:async()=>({ok:false,reason:'测试拒绝'})};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/妙蛙种子[\s\S]*?图鉴已登记 · 仍可补收藏/);
 assert.match(get('wish-rows').innerHTML,/小火龙家族[\s\S]*?图鉴待核实/);
 get('wish-browse').onclick();assert.match(get('parent-target').innerHTML,/value="second"/);assert.match(get('parent-target').innerHTML,/value="parent"/);assert.doesNotMatch(get('parent-target').innerHTML,/value="chosen"/);
 // 新存档快照仅图鉴变化，清单原条目不变，仍在同一页面即可更新筛选与标签。
 statuses={25:'complete',4:'complete',1:'complete'};snapshot={};a.h.advance(1500);a.h.tick();await wait();
 assert.doesNotMatch(get('parent-target').innerHTML,/value="second"/);assert.match(get('parent-target').innerHTML,/value="parent"/);
 get('cancel').onclick();get('back').onclick();get('wishes').open=true;get('wishes').ontoggle();assert.match(get('wish-rows').innerHTML,/小火龙家族[\s\S]*?家族已完成/);
 get('wish-rows').onclick({target:{closest:()=>({dataset:{op:'remove',mode:'mon',id:'25'}})}});await wait();assert.equal(get('wish-msg').textContent,'测试拒绝');assert.deepEqual(a.arms,[]);
});

test('未来蛋闪短时布局抖动、跨账号/错果队列/异常实际蛋序拒绝并自动重查，折叠不查询',async()=>{
 const a=page({}),get=k=>a.get('pc-nursery-task-'+k),scope='42:123|all';let calls=0,fault='',layout='A',boost=1;await wait();a.h.advance(1500);a.h.tick();await wait();a.seatOther();
 a.h.ctx.PCG_NATIVE_NAVIGATION.nurseryFuture=()=>{calls++;return {scope:fault==='scope'?'40:123|all':scope,eggIndex:10,layoutKey:fault==='layout'?'wrong':layout,boostQueued:fault==='boost'?undefined:boost,horizon:40,conditional:true,known:fault!=='unknown',reason:'原生暂不可用',rows:fault==='empty'?[]:Array.from({length:fault==='oversized'?41:40},(_,offset)=>({offset:fault==='duplicate'&&offset===1?0:offset,eggIndex:10+offset+(fault==='egg'?1:0),boostQueued:fault==='queue'?99:Math.max(0,boost-offset),opportunities:[{uid:fault==='parent'?'foreign':'parent',eggId:1,deterministic:true,classification:'natural'}]}))};};
 const step=async(ms,key)=>{layout=key;a.projection({known:true,eggs:[],eggIndex:10,modernForecast:true,modernKey:key,boostQueued:boost});a.h.advance(ms);a.h.tick();await wait();};
 await step(1500,'A');a.get('pc-panel').hidden=false;get('future').open=true;get('future').ontoggle();assert.equal(calls,1);assert.match(get('future-list').innerHTML,/自然闪/);
 await step(500,'B');assert.match(get('future-list').textContent,/等待更新预测/);await step(500,'A');assert.equal(calls,2,'回到原键必须恢复列表');
 for(const bad of ['unknown','scope','layout','boost','empty','oversized','duplicate','egg','queue','parent']){fault=bad;const key='fault-'+bad,prior=calls;await step(1200,key);assert.equal(calls,prior+1,bad);assert.match(get('future-list').textContent,/待核实|暂不可用/,bad);fault='';await step(1200,key);assert.equal(calls,prior+2,bad+' 必须重查');assert.equal((get('future-list').innerHTML.match(/pc-nursery-future-row/g)||[]).length,40,bad);}
 const prior=calls;await step(1200,null);assert.equal(calls,prior,'无辅助布局不查询');boost=null;await step(1200,'C');assert.equal(calls,prior,'无果队列不查询');boost=0;await step(1200,'C');assert.equal(calls,prior+1);assert.match(get('future-list').innerHTML,/自然闪/);await step(1500,'C');assert.equal(calls,prior+1,'同一现场不重复预测');
 const beforeFilter=calls;get('future-filter').value='wish';get('future-filter').onchange();assert.match(get('future-list').innerHTML,/没有符合筛选/);get('future-filter').value='shiny';get('future-filter').onchange();assert.equal((get('future-list').innerHTML.match(/pc-nursery-future-row/g)||[]).length,40);assert.equal(calls,beforeFilter,'切换筛选不能重算');
 get('future').open=false;get('future').ontoggle();await step(1500,'D');assert.equal(calls,prior+1);assert.deepEqual(a.eggCalls,[]);assert.equal(a.arms.length,0);
});

test('愿望自动优先仅同步派生排序，未开启时不修改；更换愿望不改手工目标和数量',async()=>{
 const mem={},a=page(mem),get=k=>a.get('pc-nursery-task-'+k),scope='42:123|all',w=[{mode:'mon',id:25,name:'皮卡丘'}];
 a.h.ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>scope;
 a.h.ctx.PCG_WISHLIST={scope:()=>scope,get:()=>({ready:true,items:w}),familyRoot:()=>null,priority:(list,id)=>list.findIndex(x=>x.id===id)<0?Infinity:list.findIndex(x=>x.id===id)};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 for(const u of ['parent','second']){choose(get('parent-target'),u);get('parent-add').onclick();await wait();}
 const key=queueKey(mem),before=JSON.stringify(mem[key].feed.breeding.targets);
 get('wishes').open=true;get('wishes').ontoggle();get('wish-auto').checked=true;get('wish-auto').onchange();await wait();
 assert.equal(mem[key].feed.breeding.wishAuto,true);assert.deepEqual(mem[key].feed.breeding.wishOrder,[25]);
 w[0]={mode:'mon',id:1,name:'妙蛙种子'};a.h.advance(2000);a.h.tick();await wait();
 assert.deepEqual(mem[key].feed.breeding.wishOrder,[1]);assert.equal(JSON.stringify(mem[key].feed.breeding.targets),before);
 assert.equal(a.arms.length,0);assert.deepEqual(a.eggCalls,[]);
});
