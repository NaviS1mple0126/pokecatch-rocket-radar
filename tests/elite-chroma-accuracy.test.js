const test = require('node:test');
const assert = require('node:assert/strict');

test('使用实际打包的 WASM 回放：异色精英仅敌方从 10% 提高至 15%，共享模板及我方不变', async () => {
  const {applyChromaFoeBonus} = await import('../sandbox/elite-modes.js');
  const {default:raw} = await import('../sandbox/elite-data.js');
  const {default:reach} = await import('../sandbox/elite-reach.js');
  const {default:load} = await import('../sandbox/elite-wasm.js');
  const {default:create} = await import('../sandbox/elite-engine-glue.js');
  const module = await WebAssembly.compile(await load());
  const wasm = await create({instantiateWasm(imports, done) {
    const instance = new WebAssembly.Instance(module, imports);
    done(instance, module); return instance.exports;
  }});
  function call(name, value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value)), ptr = wasm._malloc(bytes.length);
    try {
      wasm.HEAPU8.set(bytes, ptr);
      assert.equal(wasm[name](ptr, bytes.length), 0);
      const start=wasm._wasm_result_ptr(), end=start+wasm._wasm_result_len();
      return JSON.parse(new TextDecoder().decode(wasm.HEAPU8.subarray(start,end)) || 'null');
    } finally { wasm._free(ptr); }
  }
  call('_wasm_init_game_data', raw);
  const battle={...reach.legend_fights.find(f=>f.foe_id===145&&f.elite_template).elite_template, elite:6};
  const snapshot=JSON.stringify(battle);
  function replay(bonus) {
    const ctx={eliteTier:6,battles:[battle]};
    if(bonus!==undefined) applyChromaFoeBonus(ctx,145,bonus);
    const sim=call('_wasm_call_json',{mode:'simulate',battle:ctx.battles[0],team:[{id:150,level:100,rank:5,shiny:true}],runs:1,seed:42,capture_replay:true});
    return (sim.loss_replay||sim.win_replay)[0];
  }
  const base=replay(),old=replay(.10),now=replay(.15);
  assert.deepEqual(base,old,'旧模板有效值确实为10%');
  assert.equal(old.enemies[0].max_hp,35046);
  assert.equal(now.enemies[0].max_hp,36632);
  assert.equal(old.allies[0].max_hp,1780);assert.deepEqual(old.allies,now.allies);
  assert.equal(JSON.stringify(battle),snapshot);
  for(const [tier,id,bonus] of [[5,145,.15],[6,145,undefined],[6,144,.15],[6,145,Infinity],[6,145,2]])
    assert.throws(()=>applyChromaFoeBonus({eliteTier:tier,battles:[battle]},id,bonus),/未核实/);
});
