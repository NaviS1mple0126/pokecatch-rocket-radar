'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const u=require('../nursery-support-ui.js'),pkg=require('../scripts/package.cjs'),manifest=require('../manifest.json');
const variants=(a)=>({current:[],variants:[{label:'free',rank:4,key:'wish',hold:0,cooldown:0,k:28,prize:{key:'levels',n:70},...a}]});
test('上线入口与打包：预测不导致真实游戏执行',()=>{
 const m=require('../nursery-monitor.js').markup();assert.match(m,/pc-support-preview/);
 for(const k of ['nursery-support-ui.js','sandbox/nursery-support.js'])assert.ok(pkg.files().includes(k));
 assert.ok(manifest.content_scripts.find(x=>x.js?.includes('nursery-monitor.js')).js.includes('nursery-support-ui.js'));
 assert.match(fs.readFileSync('sandbox/raidlab.html','utf8'),/src="nursery-support.js"/);
 const s=fs.readFileSync('sandbox/nursery-support.js','utf8');assert.doesNotMatch(s,/\.(makeWish|toPension|swapPension|save|fromPension|giveGeode|useItem)\s*\(/);
});
test('不把升级、全满和零收益混为一谈',()=>{
 assert.match(u.render(variants({prize:{key:'money',n:1200}})),/下次不是升级：金币/);
 assert.match(u.render(variants({members:[{id:1,level:10,after:80}]})),/不会全部到 Lv.100/);
 assert.match(u.render(variants({members:[{id:1,level:55,after:100}]})),/全部达到 Lv.100/);
 assert.match(u.render(variants({members:[{id:1,level:100,after:100}]})),/无等级收益/);
 assert.match(u.render(variants({members:[]})),/无等级收益/);
 assert.doesNotMatch(u.render(variants({blocked:'<script>拒绝'})),/<script>/);
});
function harness(){
 const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,{open:true,value:'',textContent:'',innerHTML:'',options:[],replaceChildren(){this.options=[];this.value='';},appendChild(o){this.options.push(o);},ownerDocument:{createElement(){return {};}}});return elements.get(id);};
 const trainer={id:42,since:100},s={trainer,mons:[{uid:'j',id:385,rank:4},{uid:'q',id:1,level:10}],team:[],pension:{mons:[]},adv:{badges:[]}};
 const live={complete:true,clockSure:true,lost:false,scope:'100:42|all',gameTime:3000000};
 let release,closed=0,count=0,hash='95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336';
 const w={PCG_SAVE:{raw:()=>JSON.stringify(s),parse:JSON.parse,read:()=>s},PCG_NATIVE_NAVIGATION:{nurseryStatus:()=>live},
 PCG_RAID_POOL:{identity:()=>'/bundle/app.js|'+hash,openReader:()=>({close(){closed++;},ready:Promise.resolve([{task:async(name,a)=>{assert.equal(name,'nurserySupport');assert.deepEqual([...a.training],['q']);count++;await new Promise(r=>release=r);return {...variants({prize:{key:'money',n:9}}),uid:'j',slots:2,candidates:[{uid:'j',id:385}]};}}])})}};
 vm.runInNewContext(fs.readFileSync('nursery-support-ui.js','utf8'),{window:w});
 const h=w.PCG_NURSERY_SUPPORT_UI.bind(el,()=>['q']);return {el,h,s,live,release:()=>release?.(),unknown:()=>hash='unknown',count:()=>count,closed:()=>closed};
}
const flush=()=>new Promise(setImmediate);
test('实际绑定入口：展开加载，等级/阶变更失效，只读结果不用于执行',async()=>{
 const a=harness(),run=a.el('pc-support-preview').ontoggle();await flush();a.release();await run;await flush();
 assert.match(a.el('pc-support-result').innerHTML,/金币/);assert.equal(a.count(),1);
 a.s.mons[1].level++;a.h.pulse();assert.match(a.el('pc-support-result').textContent,/状态已变化/);
});
test('账号切换、关闭、未知构建均不显示过期的成功',async()=>{
 for(const mode of ['account','close','build']){
  const a=harness();if(mode==='build')a.unknown();
  const box=a.el('pc-support-preview');box.ontoggle();await flush();
  if(mode==='account')a.live.scope='100:99|all';if(mode==='close'){box.open=false;box.ontoggle();}
  a.release();await flush();assert.doesNotMatch(a.el('pc-support-result').innerHTML,/金币/);
  if(mode==='build')assert.equal(a.count(),0);assert.ok(a.closed()>0);
 }
});
