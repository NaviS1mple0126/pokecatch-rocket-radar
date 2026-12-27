const test = require('node:test');
const assert = require('node:assert/strict');
const {legacyBoot:boot} = require('./hud-selection-fixture.cjs');
const wait = () => new Promise(resolve => setImmediate(resolve));

test('预约变隐龙还有325场、14.1遇/分钟：速度区间按预约K而非远期推荐；抵达路线冲突仍不吃果',async()=>{
  const K=157932,FAR=K+1030,base=K-329,data={},eats=[];
  const storage={get:async()=>data,set:async changes=>Object.assign(data,changes)};
  let preview,monitor,initial;
  const h=boot({clock:true,storage,setup(c){
    initial=c.Date.now();
    const create=c.PCG_ENCOUNTERS.create,render=c.PCG_HUD_UI.renderPreview,makePace=c.PCG_TRACKING_PACE.create;
    c.PCG_TRACKING_PACE.create=()=>monitor=makePace();
    c.PCG_ROAD_SHINY.scan=s=>({ready:true,base:s.wildN,merged:[K,FAR].filter(k=>k>=s.wildN).map(k=>({k,gap:k-s.wildN,tier:0}))});
    c.PCG_ROAD_SHINY.wildRoll=()=>0;
    c.PCG_ENCOUNTERS.create=(s,at)=>({...create(s,at),at:at??c.Date.now(),nodes:()=>Array(8).fill({}),
      predict:(_node,_ch,k)=>({candidates:[{id:k===K?(s.buffs?.dex?.key==='enigma-berry'?352:132):10,probability:1}]})});
    c.PCG_ROUTING.build=(s,_b,k,engine)=>{
      const id=k===K?(s.buffs?.dex?.key==='enigma-berry'?352:132):10;
      const entries=k===K&&id===352&&engine?.at>initial+600000?[k-1,k]:[k-4,k-3];
      const routes=entries.map(entryK=>({id,chId:0,j:k-entryK,entryK,probability:1}));
      return [{...routes[0],name:c.PC_DATA[id].n,rate:255,routes}];
    };
    c.PCG_HUD_UI.renderPreview=(box,proposals,enabled,choose)=>{preview={proposals,enabled,choose};render(box,proposals,enabled,choose);};
    c.PCG_BERRY_ACTIONS.eat=async key=>{eats.push(key);throw Error('路线冲突不得吃果');};
  }});
  h.setSave({...h.snapshot(),wildN:base,dex:{132:{shiny:true}},items:{'enigma-berry':2}});
  await wait();h.tick();
  const get=id=>h.elements.get('pc-'+id);
  get('panel').hidden=false;get('tab-road').onclick();h.tick();
  for(let i=1;i<=4;i++){h.advance(4255);h.setSave({...h.snapshot(),wildN:base+i});h.tick();}
  assert.equal(monitor.state().perMinute.toFixed(1),'14.1');
  assert.match(monitor.describe(FAR-h.snapshot().wildN),/77分钟～135分钟/);
  get('track-berry').onclick();get('road-prev').onclick();h.tick();
  const p=preview.proposals.find(p=>p.track.id===352);
  assert.ok(p&&preview.enabled);preview.choose(p);h.tick();
  assert.match(get('track').innerHTML,/变隐龙/);assert.match(get('track').innerHTML,/325/);
  assert.match(get('track').innerHTML,/当前与预计抵达的安全路线不一致，暂不吃果/);
  assert.match(get('pace').textContent,/实测 14.1 遭遇\/分钟 · 预计 19分钟～33分钟/);
  assert.match(get('pace').title,/预约闪点 K 157932/);
  assert.equal(get('pace').textContent,monitor.describe(K-h.snapshot().wildN));
  assert.deepEqual(eats,[]);assert.deepEqual(h.actions,[]);
});
