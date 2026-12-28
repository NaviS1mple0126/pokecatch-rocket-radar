'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../legend-team.js'),'utf8');

async function run(change){
  const uid='f:friend:a',copy={uid,id:25,lent:{from:'friend',u:'a'}};
  const save={mons:[],fl:{copies:{[uid]:copy}},eventTeams:{'zone:3':[uid]}};
  let open=true,clicks=0,reads=0;
  const el={isConnected:true,closest:()=>null,getBoundingClientRect:()=>({left:0,top:0,width:40,height:40}),
    getAttribute:()=>uid,dispatchEvent:e=>{if(e.type==='click')open=false;},querySelector:()=>el,
    click(){clicks++;save.adv={zone:{id:3,mcap:true}};}};
  const ctx={setTimeout:fn=>fn(),MouseEvent:class{constructor(type){this.type=type;}},
    PCG_SAVE:{read(){if(++reads===2)change?.(save,copy);return save;}},
    document:{querySelector:s=>s==='#screen-raid.active'||s==='#evt-pick.open'&&open?el:null,
      querySelectorAll:s=>s==='.cl-modal'?[]:s.startsWith('[data-mr-team')?[{...el,dispatchEvent(){}}]:[el]}};
  vm.runInNewContext(source,ctx);
  const result=await ctx.PCG_LEGEND_TEAM_API.applyAndEnter(3,[{uid,id:25,borrowed:true}],[uid],{megaZone:true});
  return [result.ok,clicks];
}
test('扫荡可见性检查与编队关窗后出发一次',async()=>assert.deepEqual(await run(),[true,1]));
test('出发前借用来源改变或模拟队伍同 UID 遮蔽时停止',async()=>{
  assert.deepEqual(await run((s,m)=>{m.lent.from='other';}),[false,0]);
  assert.deepEqual(await run((s,m)=>s.mons.push({...m,id:26})),[false,0]);
});
