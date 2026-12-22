// Chrome合成继续页验证实际自动版脚本；不操作真实游戏。
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
module.exports=async controls=>{
  const source=fs.readFileSync(path.join(__dirname,"../offline-auto-v2.js"),"utf8");
  const scenario="async function(source){var observations=[];for(var mode of ['raid','error','noJob']){var now=100000,title=true,clicks=0,reloads=0,calls=[];var save={trainer:{id:42,since:17},lastTick:99000,adv:{event:{raid:true,id:132,reg:'kanto',date:'2026-12-22'}}};var task={id:132,name:'异色百变怪',owner:'[42,17]',at:now,phase:'away',target:{kind:'raid',id:132,reg:'kanto',date:'2026-12-22'},cutMs:600000,limit:5};var data={'pcg.offlineAutoCfg.v1':{on:true},'pcg.offlineAutoJob.v2':mode==='noJob'?null:task};var nativeTimer=window.setTimeout.bind(window);var fastTimer=(fn,ms)=>nativeTimer(()=>{now+=ms;fn();},0);class Clock extends Date{static now(){return now;}}var go=document.createElement('button');go.className='ti-go';go.textContent='继续';go.onclick=()=>{clicks++;title=false;save.lastTick=now;};document.body.append(go);var __raidTestRoot={Date:Clock,setInterval(){},setTimeout:fastTimer,clearTimeout,addEventListener(){},location:{href:location.href,reload(){reloads++;},replace(){reloads++;}},localStorage:{getItem:()=>JSON.stringify(save)},chrome:{storage:{local:{get:async key=>({[key]:data[key]}),set:async x=>Object.assign(data,x)}}},navigator:{locks:{request:async(n,o,run)=>run({})}},document:{documentElement:document.documentElement,createElement:tag=>document.createElement(tag),querySelectorAll:sel=>sel==='button.ti-go'&&title?[go]:[],querySelector:sel=>!title&&sel.includes('button[data-screen]')?{}:null},dispatchEvent(){},PCG_RAID_POOL:{pool:async()=>[{task:async(name,args)=>{calls.push({name,args});if(mode==='error')throw Error('模拟失败');if(name==='away')return {ms:1000,span:3600000};save.adv.event=null;return 3;}}],disposePool(){}}};await (async function(setTimeout,Date){__AUTOCODE__;await __raidTestRoot.PCG_OFFLINE_AUTO_V2_API.tick();for(let n=0;n<4;n++)await __raidTestRoot.PCG_OFFLINE_AUTO_V2_API.tick();})(fastTimer,Clock);var overlay=document.getElementById('pc-offline-auto-v2-overlay');observations.push({mode,clicks,reloads,calls,phase:data['pcg.offlineAutoJob.v2']?.phase,status:overlay?.shadowRoot?.getElementById('status')?.textContent,error:overlay?.shadowRoot?.getElementById('error')?.textContent});overlay?.remove();go.remove();}return observations;}";
  const actual=source.replace("})(typeof window !== 'undefined' ? window : globalThis);","})(__raidTestRoot);");
  const result=await controls("("+scenario.replace("__AUTOCODE__",()=>actual)+")(null)");
  const [success,failed,idle]=result;
  assert.equal(success.clicks,1);assert.equal(success.reloads,0);
  assert.equal(success.calls[1].args.target.kind,"raid");
  assert.equal(failed.phase,"failed");assert.equal(failed.clicks,0);assert.equal(failed.reloads,0);assert.match(failed.error,/模拟失败/);
  assert.equal(idle.clicks,0);assert.equal(idle.reloads,0);
  console.log("每日异色团战继续页：真实自动版脚本单次继续、失败持久停止、无任务不刷新Chrome回归通过。");
};
