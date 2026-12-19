const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'save-store.js'), 'utf8');

function loadSaveStore(raw = '') {
  const context = {
    localStorage: {
      getItem(key) {
        return key === 'gachamon-save-v1' ? raw : null;
      }
    }
  };
  vm.runInNewContext(source, context, { filename: 'save-store.js' });
  return context.PCG_SAVE;
}

test('shinyDexIds 只返回已收录闪光图鉴的数字 ID', () => {
  const store = loadSaveStore();
  const ids = store.shinyDexIds({
    dex: {
      1: { shiny: 1 },
      2: { shiny: 0 },
      3: { caught: 1 },
      4: { shiny: true }
    }
  });

  assert.deepEqual([...ids], [1, 4]);
});

test('压缩存档解包后可直接用于闪光图鉴筛选', () => {
  const raw = JSON.stringify({
    fmt: 2,
    dex: {
      25: [1, 100, 1, 1],
      26: [1, 101, 1, null]
    },
    mz: {
      m: [],
      r: ['kanto'],
      w: [],
      dx: 1,
      s: [],
      o: []
    }
  });
  const store = loadSaveStore(raw);
  const save = store.read(true);

  assert.equal(save.dex[25].shiny, 1);
  assert.equal(save.dex[26].shiny, undefined);
  assert.deepEqual([...store.shinyDexIds(save)], [25]);
});
