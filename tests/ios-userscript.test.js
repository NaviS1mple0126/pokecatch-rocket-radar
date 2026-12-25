const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { build } = require('../scripts/build-ios-userscript.cjs');
const { save } = require('./helpers.cjs');
const code=build();
function fixture(origin='https://pokecatch-online.app') {
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.events={};this.textContent='';}
    appendChild(e){this.children.push(e);return e;}
    attachShadow(){return this.shadow=new Element('#shadow');}
    addEventListener(t,f){this.events[t]=f;}
    setAttribute(k,v){this[k]=v;}
  }
  const doc=new Element('document');doc.body=new Element('body');doc.readyState='loading';
  doc.getElementById=id=>doc.body.children.find(c=>c.id===id);doc.createElement=t=>new Element(t);
  doc.currentScript={src:origin+'/bundle/app.abc123.js'};doc.hidden=false;
  const account=save({stats:{shinyMet:0,shinyGot:0},mons:[],adv:{chapter:0,unlocked:3,badges:[]}});
  const events={}, intervals=new Set(), calls=[];let raw=JSON.stringify(account);
  const deny=()=>{calls.push('write/action/network');throw Error('denied');};
  const env={location:{origin},document:doc,URL,Date,Intl,
    setTimeout(){},setInterval(f){intervals.add(f);return f;},clearInterval(f){intervals.delete(f);},
    addEventListener:(t,f)=>events[t]=f,fetch:deny,localStorage:{getItem(k){assert.equal(k,'gachamon-save-v1');return raw;},setItem:deny,removeItem:deny,clear:deny}};
  env.window=env;env.top=env;
  env.fixture={Game:{S:account,time:Date.now,regionDone:()=>true,save:deny},Screens:{adventure:{goChapter:deny,restartChapter:deny}},
    Clock:{sure:true},TabLock:{lost:false},CONFIG:{WORLD_TRADE:{ON:true}},STORY:{REGIONS:[]}};
  vm.createContext(env);vm.runInContext(code,env);
  vm.runInContext('new Proxy(Object.create(null),{get:(_,k)=>fixture[k],set:()=>true,has:()=>true,deleteProperty:()=>true})',env);
  doc.events.DOMContentLoaded?.();
  return {doc,env,account,intervals,calls,setRaw:v=>raw=v};
}
test('iOS 单文件安装入口：仅目标站、无 GM/外部脚本，无游戏动作或后台入口',()=>{
  assert.match(code,/^\/\/ ==UserScript==/);assert.match(code,/\/\/ @inject-into page/);assert.match(code,/\/\/ @grant none/);
  assert.doesNotMatch(code,/^\/\/ @(require|resource|connect|updateURL|downloadURL)\b/m);
  assert.doesNotMatch(code,/\.goChapter\s*\(|\.restartChapter\s*\(|\.dispatchEvent\s*\(|\b(?:fetch|XMLHttpRequest|WebSocket|eval)\s*\(|localStorage\s*\.\s*(?:clear|removeItem|setItem)\(/);
  assert.equal(fixture('https://example.org').doc.body.children.length,0);
});
test('实际打包入口：展开今日、显示交换次数、候选、无存档降级；后台不采样',async()=>{
  const f=fixture(),[host]=f.doc.body.children,[,panel,button]=host.shadow.children;
  assert.equal(panel.hidden,true);button.events.click();assert.equal(panel.hidden,false);
  const [,tasks,stats,show,prediction]=panel.children;
  assert.match(tasks.textContent,/每日闪光交换　0\/5/);assert.match(stats.textContent,/北京时间.*遇见 0/);
  f.account.stats.shinyMet++;f.account.stats.shinyGot++;
  for(const fn of f.intervals)fn();assert.match(stats.textContent,/遇见 1 · 捕获 1/);
  show.events.click();assert.match(prediction.textContent,/最近闪点|扫描范围内无/);
  f.setRaw('');await new Promise(resolve=>setTimeout(resolve,260));show.events.click();show.events.click();
  assert.match(prediction.textContent,/等待有效游戏存档/);
  assert.equal(f.env.PCG_SAVE,undefined);assert.deepEqual(f.calls,[]);
  f.doc.hidden=true;f.doc.events.visibilitychange();assert.equal(f.intervals.size,0);
  f.account.stats.shinyMet+=10;f.account.stats.shinyGot+=8;
  f.doc.hidden=false;f.doc.events.visibilitychange();assert.equal(f.intervals.size,1);
  assert.match(stats.textContent,/遇见 1 · 捕获 1/,'后台遭遇不补计');
  f.account.stats.shinyMet++;f.account.stats.shinyGot++;
  for(const fn of f.intervals)fn();assert.match(stats.textContent,/遇见 2 · 捕获 2/);
  f.env.fixture.Clock.sure=false;for(const fn of f.intervals)fn();assert.match(stats.textContent,/待核对/);
  f.account.stats.shinyMet+=4;f.account.stats.shinyGot+=3;
  f.env.fixture.Clock.sure=true;for(const fn of f.intervals)fn();assert.match(stats.textContent,/遇见 2 · 捕获 2/,'不可信期间差值不补计');
});
