'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const W=require('../wishlist.js');require('../shiny-inventory.js');const UI=require('../nursery-wishlist-ui.js');
test('动态蛋愿望使用共享库存规则；待孵闪蛋、训练/异地库存、进化分配不可重复标为盒藏缺口',()=>{
 const scope='42:123|all',save={trainer:{since:42,id:123},mons:[{id:1,uid:'a',shiny:true}],team:[],pension:{mons:[{mon:{id:2,uid:'b',shiny:true}}]},under:{slots:[{mons:[{id:3,uid:'c',shiny:true}]}]},dex:{1:{shiny:true}},adv:{roadFamily:{roots:{1:1,2:1,3:1,25:25}}}};
 const old={...globalThis};globalThis.PC_CATCH={prevo:{2:1,3:2}};globalThis.PC_FORM_DATA={};globalThis.PC_DATA={1:{},2:{},3:{},25:{}};globalThis.PCG_SAVE={read:()=>save,shinyDexIds:s=>new Set(Object.keys(s.dex).filter(k=>s.dex[k].shiny).map(Number))};
 let items=[{mode:'rule',need:'familyBox'}];globalThis.PCG_WISHLIST={...W,get:()=>({ready:true,items})};
 try{
 const projection={eggs:[],opportunities:[{eggId:1,capacity:{known:true,ownedUids:['a','b','c']}},{eggId:25,capacity:{known:true,ownedUids:[]}}]};
 assert.equal(UI.project(scope,false,projection).score(1),Infinity);
 assert.equal(UI.project(scope,false,projection).score(25),0);
 projection.eggs=[{uid:'egg',id:25,exactForm:true,shinyState:'predicted-shiny'}];assert.equal(UI.project(scope,false,projection).score(25),Infinity);
 items=[{mode:'rule',need:'entry'}];assert.equal(UI.project(scope,false,projection).score(1),Infinity);assert.equal(UI.project(scope,false,projection).score(25),Infinity);
 projection.eggs=[];assert.equal(UI.project(scope,false,projection).score(25),0);
 items=[{mode:'rule',need:'familyBox'}];projection.opportunities[1].capacity.ownedUids=['unknown-live'];assert.equal(UI.project(scope,false,projection).score(25),Infinity);
 }finally{for(const k of ['PC_CATCH','PC_FORM_DATA','PC_DATA','PCG_SAVE','PCG_WISHLIST'])if(old[k]===undefined)delete globalThis[k];else globalThis[k]=old[k];}
});
