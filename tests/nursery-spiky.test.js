const test=require('node:test'),assert=require('node:assert/strict');
const {page,wait,queueKey}=require('./nursery-task-ui-fixture.cjs');
const T=require('../nursery-targets.js');
test('刺耳配置必须绑定明确授权亲代，独立普通过渡蛋权限',()=>{
 const base={trainingParents:false,targets:[],spiky:{enabled:true,uid:'p',shiny:true,bridge:false}},n=T.normalize(base);
 assert.deepEqual(n,base);assert.equal(T.validConfig(n,[{uid:'p'}]),true);
 assert.equal(T.validConfig(n,[{uid:'other'}]),false);assert.equal(T.validConfig(n,[{uid:'p',retireOnly:true}]),false);
});
test('生产入口明确配置刺耳授权、预测不写，提交不自动开启全局收蛋',async()=>{
 const mem={},a=page(mem);const get=k=>a.get('pc-nursery-task-'+k);
 const native=a.h.ctx.PCG_NATIVE_NAVIGATION,read=native.nurseryCycle;let previews=0;
 native.nurseryCycle=(...args)=>{const s=read(...args);if(args[3]?.spikyUid==='second'){previews++;s.breeding.spiky=[{uid:'second',eggIndex:10,timeline:{normal:84,shiny:84,berry:336},pending:[],normalOwned:false,shinyOwned:false}];}return s;};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('wishes').open=true;get('wishes').ontoggle();get('spiky').open=true;get('spiky').ontoggle();
 get('spiky-parent').value='second';get('spiky-preview').onclick();assert.equal(previews,1);assert.equal(a.arms.length,0);
 const previous=JSON.stringify(mem);get('spiky-type').value='shiny';get('spiky-bridge').checked=true;get('spiky-toggle').onclick();await wait();
 const saved=mem[queueKey(mem)];assert.notEqual(JSON.stringify(mem),previous);assert.deepEqual(saved.feed.breeding.spiky,{enabled:true,uid:'second',shiny:true,bridge:true});
 assert.equal(saved.parents.some(x=>x.uid==='second'),true);assert.deepEqual(saved.feed.breeding.targets,[]);assert.equal(saved.collectEggs,false);
 assert.equal(a.arms.length,0);get('spiky-toggle').onclick();await wait();assert.equal(mem[queueKey(mem)].feed.breeding.spiky.enabled,false);
});
test('已明确刺耳目标在全局收蛋关闭时只允许指定蛋回执，重新读取不重复收取',async()=>{
 const mem={},a=page(mem,'42:123|all',true,[],{autoDitto:true}),get=k=>a.get('pc-nursery-task-'+k),native=a.h.ctx.PCG_NATIVE_NAVIGATION,read=native.nurseryCycle;
 let wanted=false;
 native.nurseryCycle=(...args)=>{const s=read(...args);s.breeding.spiky=[{uid:'second',eggIndex:10,known:true,form:17201,normalOwned:false,shinyOwned:false,pending:wanted?[{uid:'ready-egg',shiny:true}]:[],bridgeUids:[],timeline:{normal:84,shiny:84,berry:336}}];return s;};
 await wait();a.h.advance(1500);a.h.tick();await wait();
 get('wishes').open=true;get('wishes').ontoggle();get('spiky').open=true;get('spiky').ontoggle();
 get('spiky-parent').value='second';get('spiky-type').value='shiny';get('spiky-toggle').onclick();await wait();
 const aut=a.get('pc-auto-track');aut.checked=false;aut.onchange({target:aut});await get('start').onclick();await wait();
 assert.equal(a.arms[0].eggs,false);assert.equal(a.arms[0].feed.breeding.spiky.shiny,true);
 a.readyEgg();a.h.advance(1500);a.h.tick();await wait();assert.deepEqual(a.eggCalls,[]);
 wanted=true;
 for(let i=0;i<8;i++){a.h.advance(1500);a.h.tick();await wait();}
 assert.deepEqual(a.eggCalls,['ready-egg']);
});
