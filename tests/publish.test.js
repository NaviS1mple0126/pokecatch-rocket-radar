const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepare, names, retired } = require('../scripts/prepare-upload.cjs');
const { git, upload, checkedParent } = require('../scripts/publish.cjs');
const { restore } = require('../scripts/restore-source-bytes.cjs');

test('白名单不包含凭据、个人文档、旧安装包或临时脚本', () => {
  assert.ok(names.includes('.github/workflows/release.yml'));
  assert.ok(['trade-plan.js','trade-plan-ui.js','trade-plan.css','trade-page.js','trade-page.css'].every(n => names.includes(n)));
  assert.ok(retired.every(n => !names.includes(n)));
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.some(name => /^(dist|\.agentdocs|\.env|\.rocket-main|\.git\/)|\.log$/.test(name)), false);
});

test('开发导出覆盖所有现有测试、冒烟、生成器与测试夹具（不自动收录新文件）', () => {
  const root = path.resolve(__dirname, '..');
  for (const folder of ['scripts', 'tests', 'tests/fixtures']) {
    const paths = fs.readdirSync(path.join(root, folder), { withFileTypes: true })
      .filter(entry => entry.isFile() && /\.(?:c?js|json)$/.test(entry.name))
      .map(entry => folder + '/' + entry.name);
    assert.deepEqual(paths.filter(name => !names.includes(name)), [], '请先审查缺少的开发文件，然后显式更新白名单');
  }
});

test('源工作区出现未审查测试时，在创建导出目录前停止', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-export-guard-'));
  try {
    fs.mkdirSync(path.join(dir, 'tests'));
    fs.writeFileSync(path.join(dir, 'tests', 'unreviewed.test.js'), '');
    const out = path.join(dir, 'export');
    assert.throws(() => prepare(out, dir), /不会自动收录/);
    assert.equal(fs.existsSync(out), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('发布基准不存在或不完整时停止，不能回退到历史提交', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-base-test-'));
  try {
    const marker = path.join(dir, '.rocket-main');
    assert.throws(() => checkedParent(marker), /缺少/);
    fs.writeFileSync(marker, 'main\n'); assert.throws(() => checkedParent(marker), /完整提交/);
    const sha = 'a1'.repeat(20);
    fs.writeFileSync(marker, sha + '\r\n'); assert.equal(checkedParent(marker), sha);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('向临时仓库上传，保留未管理文件，拒绝重复版本及远端分叉', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-git-test-'));
  try {
    const remote = path.join(tmp, 'remote.git'), base = path.join(tmp, 'base');
    git(tmp, 'init', '-q', '--bare', remote);
    git(tmp, 'init', '-q', base);
    git(base, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    fs.writeFileSync(path.join(base, 'manifest.json'), JSON.stringify({ name: '火箭队', version: '1.0.0' }));
    fs.writeFileSync(path.join(base, 'keep.txt'), 'keep');
    for (const name of retired) { const file = path.join(base, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, 'retired'); }
    git(base, 'add', 'manifest.json', 'keep.txt', ...retired);
    git(base, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-qm', 'initial');
    git(base, 'push', '-q', remote, 'main');
    const parent = git(base, 'rev-parse', 'HEAD');
    const snapshot = name => prepare(path.join(tmp, name));
    assert.throws(() => upload(snapshot('drift'), remote, 'other', false), /其他提交/);
    upload(snapshot('preview'), remote, parent, true);
    assert.equal(git(remote, 'rev-parse', 'main'), parent);
    const head = upload(snapshot('publish'), remote, parent, false);
    assert.equal(git(remote, 'rev-parse', 'main'), head);
    assert.equal(git(remote, 'show', 'main:keep.txt'), 'keep');
    const tree = git(remote, 'ls-tree', '-r', '--name-only', 'main').split('\n');
    assert.ok(retired.every(name => !tree.includes(name)), '明确退役的运行模块与旧测试不能留在远端');
    assert.equal(git(remote, 'ls-tree', '-r', '--name-only', 'main').split('\n').length, names.length + 1);
    assert.throws(() => upload(snapshot('repeat'), remote, head, false), /提高/);
  } finally {
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('rocket-git-test-')) {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test('Windows 打包前恢复 Git blob 原始字节，LF 不受检出行尾转换影响', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-blob-bytes-'));
  try {
    git(tmp, 'init', '-q');
    git(tmp, 'config', 'user.name', 'Test'); git(tmp, 'config', 'user.email', 'test@example.com');
    fs.writeFileSync(path.join(tmp, 'asset.js'), 'const value = 1;\n');
    git(tmp, 'add', 'asset.js'); git(tmp, 'commit', '-qm', 'LF source');
    fs.writeFileSync(path.join(tmp, 'asset.js'), 'const value = 1;\r\n');
    assert.equal(restore(tmp, 'HEAD', ['asset.js']), 1);
    assert.equal(fs.readFileSync(path.join(tmp, 'asset.js'), 'utf8'), 'const value = 1;\n');
  } finally {
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('rocket-blob-bytes-')) {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});
