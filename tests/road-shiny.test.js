const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadScripts() {
  const context = {};
  context.window = context;
  context.PC_CATCH = {
    baby: [172],
    prevo: {
      2: 1,
      3: 2,
      25: 172,
      26: 25,
      134: 133,
      135: 133,
      136: 133
    }
  };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8'),
    context,
    { filename: 'data.js' }
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'road-shiny.js'), 'utf8'),
    context,
    { filename: 'road-shiny.js' }
  );
  return context;
}

test('低余量推进补齐窗口与冷扫描一致，回退和切号不串用命中', () => {
  const { PCG_ROAD_SHINY: road } = loadScripts();
  const { PCG_ROAD_SHINY: oracle } = loadScripts();
  const save = { trainer: { since: 1700000000, id: 42 }, wildN: 100, dex: {} };
  const first = road.scan(save, 100).cached;
  const before = JSON.stringify(first);
  const edge = first.hi - 10;
  for (const [id, wildN] of [[42, edge], [42, edge + 1], [42, edge + 3], [43, edge], [42, 10], [42, 100000]]) {
    const current = { ...save, trainer: { ...save.trainer, id }, wildN };
    oracle._clear();
    const actual = road.scan(current, 100), expected = oracle.scan(current, 100);
    if (actual.cached.hi === expected.cached.hi) assert.equal(JSON.stringify(actual.cached), JSON.stringify(expected.cached));
    else for (const tier of ['plain', 'dex', 'both']) {
      assert.deepEqual([...actual.cached[tier]], [...expected.cached[tier]].filter(gap => gap + wildN <= actual.cached.hi));
    }
    if (wildN === edge) assert.equal(actual.cached.hi, expected.cached.hi);
  }
  assert.equal(JSON.stringify(first), before);
});

test('基础捕获率按游戏公式转换为百分比', () => {
  const { PCG_ROAD_SHINY: road } = loadScripts();

  assert.equal(Math.round(road.captureChance(255) * 100), 60);
  assert.equal(Math.round(road.captureChance(235) * 100), 55);
  assert.equal(Math.round(road.captureChance(200) * 100), 47);
  assert.equal(Math.round(road.captureChance(45) * 100), 11);
  assert.equal(Math.round(road.captureChance(3) * 100), 1);
});

test('金色蔓莓果使捕获概率乘以 1.5', () => {
  const { PCG_ROAD_SHINY: road } = loadScripts();

  assert.equal(Math.round(road.captureChance(255, 1.5) * 100), 90);
  assert.equal(Math.round(road.captureChance(235, 1.5) * 100), 83);
  assert.equal(Math.round(road.captureChance(200, 1.5) * 100), 71);
  assert.equal(Math.round(road.captureChance(45, 1.5) * 100), 16);
});

test('特殊形态显示正确名称并继承基础捕获率', () => {
  const { PC_DATA: data } = loadScripts();

  assert.deepEqual(
    { name: data[55001].n, rate: data[55001].r, base: data[55001].b },
    { name: '野蛮鲈鱼（蓝条纹）', rate: 25, base: 550 }
  );
  assert.equal(data[20101].n, '未知图腾（B）');
  assert.equal(data[47905].n, '切割洛托姆');
  assert.equal(data[66903].n, '花蓓蓓（蓝花）');
  assert.equal(data[71003].n, '南瓜精（特大尺寸）');
});

test('当前遭遇池中的特殊形态都有展示数据', () => {
  const context = {};
  context.window = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8'),
    context,
    { filename: 'data.js' }
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'habitats.js'), 'utf8'),
    context,
    { filename: 'habitats.js' }
  );

  const ids = new Set();
  for (const habitat of Object.values(context.PC_CATCH.habitats)) {
    for (const entries of Object.values(habitat)) {
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;
      for (const id of Object.keys(entries).map(Number)) if (id > 721) ids.add(id);
    }
  }

  assert.equal(ids.size, 50);
  for (const id of ids) {
    assert.ok(context.PC_DATA[id], `缺少特殊形态 ${id} 的展示数据`);
    assert.ok(context.PC_DATA[id].r > 0, `特殊形态 ${id} 的捕获率无效`);
  }
});

test('按最佳进化路径计算可新增闪光图鉴数', () => {
  const { PCG_ROAD_SHINY: road } = loadScripts();

  assert.equal(road.shinyDexGain(1, new Set()), 3);
  assert.equal(road.shinyDexGain(2, new Set()), 2);
  assert.equal(road.shinyDexGain(3, new Set()), 1);
  assert.equal(road.shinyDexGain(1, new Set([1, 2])), 1);
  assert.equal(road.shinyDexGain(1, new Set([1, 2, 3])), 0);
  assert.equal(road.shinyDexGain(133, new Set([133, 134, 135])), 1);
  assert.equal(road.shinyDexGain(42201, new Set()), 2);
  assert.equal(road.shinyDexGain(66901, new Set()), 3);
  assert.equal(road.shinyDexGain(71001, new Set()), 2);
});

test('项目真实进化数据可计算补图鉴收益', () => {
  const context = {};
  context.window = context;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'catch-data.js'), 'utf8'),
    context,
    { filename: 'catch-data.js' }
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'data.js'), 'utf8'),
    context,
    { filename: 'data.js' }
  );
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, '..', 'road-shiny.js'), 'utf8'),
    context,
    { filename: 'road-shiny.js' }
  );

  assert.equal(context.PCG_ROAD_SHINY.shinyDexGain(1, new Set()), 3);
  assert.equal(context.PCG_ROAD_SHINY.shinyDexGain(2, new Set()), 2);
  assert.equal(context.PCG_ROAD_SHINY.shinyDexGain(133, new Set()), 2);
});

test('项目真实精灵数据可直接生成列表捕获概率', () => {
  const { PC_DATA: data, PCG_ROAD_SHINY: road } = loadScripts();

  assert.equal(Math.round(road.captureChance(data[10].r) * 100), 60);
  assert.equal(Math.round(road.captureChance(data[25].r) * 100), 45);
  assert.equal(Math.round(road.captureChance(data[4].r) * 100), 11);
  assert.equal(Math.round(road.captureChance(data[374].r) * 100), 1);
});
