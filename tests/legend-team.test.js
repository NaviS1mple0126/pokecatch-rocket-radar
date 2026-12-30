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

test('严格模式下从出发入口不查找按钮、打开编队或借用',async()=>{
  const ctx={PCG_PAGE_POLICY:{strict:()=>true},document:{querySelector(){throw Error('unexpected UI');}}};
  vm.runInNewContext(source,ctx);
  await assert.rejects(ctx.PCG_LEGEND_TEAM_API.applyAndEnter(3,[],[],{}),e=>e.code==='PAGE_WAIT');
});

test('普通场完全匹配直接走可见原生按钮；发出前末次核对招式',async()=>{
  async function fixture(change){
    const member={uid:'own',id:25,level:60,rank:0,shiny:false,ban:[]};
    const saved={adv:{},eventTeams:{'zone:3':['own']},mons:[{...member}]};
    let clicks=0,reads=0,editors=0;
    const el={isConnected:true,closest:()=>null,getBoundingClientRect:()=>({width:12,height:12}),click(){clicks++;saved.adv.zone={id:3,foe:25};}};
    const ctx={setTimeout:fn=>fn(),PCG_SAVE:{read(){if(++reads===3&&change)saved.mons[0].ban=['new'];return saved;}},
      document:{querySelector:s=>s==='#screen-map.active'?el:(editors++,null),querySelectorAll:s=>s.includes('.mp-go')?[el]:[]}};
    vm.runInNewContext(source,ctx);
    const res=await ctx.PCG_LEGEND_TEAM_API.applyAndEnter(3,[member],['own'],{foe:25});
    return [res.ok,clicks,editors];
  }
  assert.deepEqual(await fixture(false),[true,1,0]);
  assert.deepEqual(await fixture(true),[false,0,0]);
});

test('普通神兽可从非地图页直接走经核实的原生入口，未确认结果绝不点击旧按钮',async()=>{
  const mon={uid:'own',id:25,level:60,rank:0,shiny:false,ban:[]},save={eventTeams:{'zone:3':['own']},mons:[mon]};
  let native=0,ui=0,mode='ok';
  const ctx={PCG_SAVE:{read:()=>save},PCG_NATIVE_NAVIGATION:{legendDepart(id,foe,team,valid){native++;assert.equal(id,3);assert.equal(foe,25);assert.equal(team[0].uid,'own');assert.ok(valid());
    return mode==='ok'?{called:true,ok:true}:mode==='wait'?{called:false,wait:true,reason:'等待'}:{called:true,ok:false};}},
    document:{querySelector(s){if(s==='#screen-map.active')return null;ui++;throw Error('unexpected UI');},querySelectorAll(){ui++;throw Error('unexpected UI');}}};
  vm.runInNewContext(source,ctx);
  const go=()=>ctx.PCG_LEGEND_TEAM_API.applyAndEnter(3,[mon],['own'],{foe:25});
  assert.equal((await go()).native,true);mode='wait';assert.equal((await go()).waiting,true);mode='unknown';await assert.rejects(go(),/结果待核实/);assert.equal(native,3);assert.equal(ui,0);
});

test('原生出发凭证一次有效：模式、身份、队伍、原生锁与失败回执保护',()=>{
  const text=fs.readFileSync(require.resolve('../native-legend-depart.js'),'utf8');
  const member={uid:'own',id:25,level:60,rank:0,ban:[]},adv={chapter:0,node:0,nodes:[]},save={wildN:100,adv,mons:[member],eventTeams:{'zone:3':['own']}};
  let calls=0,strict=false,busy=false,revision=1,ready=true,verified=true,state='open',receipt=true,scope='s';
  const ns={Game:{S:save,inSandbox:()=>false,saveFailed:false,owns:()=>false,getMon:()=>member,can:()=>null},
    Adventure:{state:adv},App:{current:'pokedex'},TabLock:{mine:()=>true},STORY:{regionOf:()=>({key:'kanto'})},LegendZones:{get:()=>({id:3,region:'kanto'}),foe:()=>7,state:()=>state},Screens:{adventure:{goZone(){calls++;adv.zone={id:3,foe:7,back:0};adv.nodes=[{type:'static',id:7,zone:3}];ns.App.current='adventure';}}}};
  const ctx={PCG_NATIVE_EXECUTION_COMPAT:{localReceipt:()=>receipt}};
  vm.runInNewContext(text,ctx);const api=ctx.PCG_NATIVE_LEGEND_DEPART.create({namespace:()=>ns,scope:()=>scope,revision:()=>revision,strict:()=>strict,busy:()=>busy,ready:()=>ready,verified:()=>verified});
  const c={save,adv},fields={zone:3,foe:7,team:[{...member}],scope:'s',revision:1},check=()=>api.handle({...fields,command:'legendDepartCheck'},c),
    enter=grant=>api.handle({...fields,command:'legendDepartEnter',grant},c);
  let pre=check();assert.ok(pre.ok);strict=true;assert.equal(enter(pre.grant).called,false);strict=false;assert.equal(enter(pre.grant).called,false);
  pre=check();revision++;assert.equal(enter(pre.grant).called,false);revision=1;
  pre=check();member.level++;assert.equal(enter(pre.grant).called,false);member.level--;
  pre=check();busy=true;assert.equal(enter(pre.grant).called,false);busy=false;
  pre=check();verified=false;assert.equal(enter(pre.grant).called,false);verified=true;
  pre=check();state='closed';assert.equal(enter(pre.grant).called,false);state='open';
  assert.equal(calls,0);
  pre=check();receipt=false;const r=enter(pre.grant);assert.equal(r.called,true);assert.equal(r.ok,false);assert.equal(calls,1);assert.equal(enter(pre.grant).called,false);assert.equal(check().called,false);assert.equal(calls,1);
});
