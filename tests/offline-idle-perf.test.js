// Synthetic entry point: count actual browser/storage calls by scheduled callbacks, not benchmark wall clock.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(require.resolve('../offline-auto-v2.js'),'utf8');
const CFG='pcg.offlineAutoCfg.v1',JOB='pcg.offlineAutoJob.v2';
const flush=()=>new Promise(r=>setImmediate(r));
function fixture(on=false,{capture=false,source=script}={}){
  let now=100000,timerId=0,listener,locked=false;
  const counts={storage:0,save:0,probe:0,canonical:0},intervals=new Map(),timers=new Map(),els=new Map();
  const save={trainer:{id:42,since:17},lastTick:99000,adv:capture?{event:{raid:true,id:132,reg:'kanto',date:'2026-12-22'}}:{chapter:0},mons:Array.from({length:1200},(_,i)=>({uid:String(i),rank:5,level:100,id:i%500+1,taste:{red:0,blue:0}}))};
  const raw=JSON.stringify(save),data={[CFG]:{on,v:2,authScope:'17:42|all'},[JOB]:capture?{id:132,name:'目标',owner:'[42,17]',at:now,phase:'away',target:{kind:'raid',id:132,reg:'kanto',date:'2026-12-22'},cutMs:600000,limit:5}:null};
  class Clock extends Date{static now(){return now;}}
  const el=id=>{if(!els.has(id))els.set(id,{textContent:'',innerHTML:'',hidden:true});return els.get(id);};
  const button={textContent:'继续',getClientRects:()=>[1],click(){throw Error('不应提前点击继续');}};
  const context={Date:Clock,JSON:{parse:JSON.parse,stringify(v,...args){if(typeof args[0]==='function'&&v?.trainer)counts.canonical++;return JSON.stringify(v,...args);}},
    setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,due:now+ms});return id;},clearTimeout:id=>timers.delete(id),
    setInterval(fn,ms){const id=++timerId;intervals.set(id,{fn,ms});return id;},clearInterval:id=>intervals.delete(id),
    localStorage:{getItem(){counts.save++;return raw;}},
    chrome:{storage:{local:{get:async keys=>{counts.storage++;return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,data[k]]));},set:async v=>Object.assign(data,v)},onChanged:{addListener:fn=>{listener=fn;}}}},
    PCG_NATIVE_NAVIGATION:{captureStatus(){counts.probe++;return {lost:false};}},
    PCG_RAID_POOL:{verify:async()=> 'fixture-build',identity:()=> 'fixture-build',pool:async()=>[{task:async()=>({ms:120000,span:3600000})}],disposePool(){}},
    navigator:{locks:{request:async(name,opts,fn)=>{if(name==='pcg.offline.authorization.v2')return fn({});if(locked)return fn(null);locked=true;try{return await fn({});}finally{locked=false;}}}},
    document:{hidden:false,documentElement:{appendChild(){}},createElement:()=>({style:{},isConnected:true,remove(){},attachShadow:()=>({querySelector:el})}),
      querySelectorAll:s=>capture&&s==='button.ti-go'?[button]:[],querySelector:s=>capture?(s==='.title-fx,.sleep-fx'?{}:null):s.includes('button[data-screen]')?{}:null},location:{href:'https://pokecatch-online.app/'},CustomEvent:class{},dispatchEvent(){},addEventListener(){}
  };
  context.PCG_OFFLINE_PREFS=require('../offline-preferences.js');context.window=context;vm.createContext(context);vm.runInContext(source,context);
  return {context,data,counts,intervals,timers,async seconds(n){for(let i=0;i<n;i++){now+=1000;for(const t of [...intervals.values()])if(t.ms===1000)t.fn();await flush();}},async advance(n){for(let i=0;i<n;i++){await flush();const t=[...timers].sort((a,b)=>a[1].due-b[1].due)[0];if(t){timers.delete(t[0]);now=t[1].due;t[1].fn();}}},change(key,value){const old=data[key];data[key]=value;listener?.({[key]:{oldValue:old,newValue:value}},'local');}};
}
test('关闭自动功能时60秒仅启动读取一次；不会读大存档、触发原生探针或启动快速轮询',async()=>{
 const h=fixture(false);await h.seconds(60);
 assert.equal(h.counts.storage,1);assert.equal(h.counts.save,0);assert.equal(h.counts.probe,0);
 assert.ok(![...h.intervals.values()].some(t=>t.ms===250));
});
test('开启但无捕获目标时常规轮询低频，避免重复扩展读和原生探针；跨页启用及时唤醒',async()=>{
 const h=fixture(false);await h.seconds(1);h.change(CFG,{on:true,v:2,authScope:'17:42|all'});await flush();assert.ok(h.counts.save>0);
 await h.seconds(60);assert.ok(h.counts.storage<=6);assert.ok(h.counts.save<=32);assert.equal(h.counts.probe,0);
});
test('锁定预测倒计时同一1200只精灵存档不重复规范化排序',async()=>{
 const h=fixture(true,{capture:true});const running=h.context.PCG_OFFLINE_AUTO_V2_API.tick();await h.advance(35);
 assert.equal(h.counts.canonical,1);assert.ok(h.counts.save>10);
 await h.context.PCG_OFFLINE_AUTO_V2_API.setOn(false);await h.advance(10);await running;
});
