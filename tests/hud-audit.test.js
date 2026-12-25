const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { load } = require('./helpers.cjs');
const { boot } = require('./hud-selection-fixture.cjs');
const read = name => fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('关键操作在实际长列表前且旧DOM ID保持唯一',()=>{
  const html=load().PCG_HUD_UI.markup;
  for(const id of ['pc-update-controls','pc-update-check','pc-release-go','pc-berry-stop','pc-berry-list','pc-offline-sweep','pc-offline-catchable-list','pc-offline-message'])
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  const at=id=>html.indexOf('id="'+id+'"');
  assert.ok(at('pc-update-controls')<at('pc-update-check')&&at('pc-release-go')<html.indexOf('class="pc-update-scroll"'));
  assert.ok(at('pc-berry-stop')<at('pc-berry-list'));
  assert.ok(at('pc-offline-sweep')<at('pc-offline-catchable-list'));
  assert.ok(at('pc-offline-message')<at('pc-offline-manual-view'));
  assert.match(html,/id="pc-release-go"[^>]*disabled/);
  assert.match(html,/id="pc-offline-sweep"[^>]*disabled/);
});
test('果子暂停及批量扫荡停止仍调用原安全路径，没有触发游戏操作',async()=>{
  let clears=0, stops=0;
  const h=boot({setup(ctx){
    const create=ctx.PCG_BERRY_AUTO.create;
    ctx.PCG_BERRY_AUTO.create=options=>{
      const api=create(options),clear=api.clear;
      api.clear=()=>{clears++;return clear()};
      return api;
    };
  }});
  await new Promise(resolve=>setImmediate(resolve));
  h.elements.get('pc-berry-stop').onclick();
  assert.equal(clears,1);
  h.ctx.PCG_LEGEND_SWEEP_API={sweeping:true,stop:async()=>{stops++;}};
  await h.elements.get('pc-offline-sweep').onclick();
  assert.equal(stops,1);
  assert.match(h.elements.get('pc-offline-message').textContent,/已请求停止扫荡/);
  assert.deepEqual(h.actions,[]);
});
test('桌面长列表保留独立滚动，短视口及手机安全回退；短控件和今日读数不溢出',()=>{
  const hud=read('hud.css'),berry=read('berry.css');
  assert.match(hud,/#pc-road-rarity \{ flex: 0 1 84px; width: 84px/);
  assert.match(hud,/\.pc-offline-auto-fields input \{ flex: 0 1 80px; width: 80px/);
  assert.match(hud,/#pc-pinned-target \{ max-height: none; overflow: visible; \}/);
  assert.match(hud,/\.pc-today-road-metrics strong \{ min-width: 0; overflow-wrap: anywhere; \}/);
  assert.match(hud,/\.pc-offline-catchable-list \{[^{}]*overflow-y: auto/);
  assert.match(hud,/data-road-panels-inline="true"\] #pc-offline-panel \.pc-offline-catchable-list \{[^{}]*overflow: visible/);
  assert.match(hud,/\.pc-widget:has\(:is\(#pc-release,#pc-offline-guide\):not\(\[hidden\]\)\) \{\s*height:/);
  assert.match(hud,/data-road-panels-inline="true"\] :is\(\.pc-update-scroll,\.pc-guide-scroll\) \{[^{}]*overflow: visible/);
  assert.match(berry,/\.pc-berry-list \{[^{}]*overflow-y: auto/);
  assert.match(berry,/data-road-panels-inline="true"\] #pc-berry-panel \.pc-berry-list \{[^{}]*overflow: visible/);
  assert.match(berry,/\.pc-berry-footer \{ position: sticky; top: var\(--pc-subtab-height, 0px\)/);
});
