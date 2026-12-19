const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { prepare, names } = require('../scripts/prepare-upload.cjs');
const { git, upload } = require('../scripts/publish.cjs');

test('白名单不包含凭据、个人文档、旧安装包或临时脚本', () => {
  assert.ok(names.includes('.github/workflows/release.yml'));
  assert.ok(names.includes('tests/fixtures/trade-basis.json'));
  assert.equal(new Set(names).size, names.length);
  assert.equal(names.some(name => /^(dist|\.agentdocs|\.env|\.rocket-main|\.git\/)|\.log$/.test(name)), false);
});

test('向临时仓库上传，保留未管理文件，拒绝重复版本及远端分叉', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rocket-git-test-'));
  try {
    const remote = path.join(tmp, 'remote.git'), base = path.join(tmp, 'base');
    git(tmp, 'init', '-q', '--bare', remote);
    git(tmp, 'init', '-q', base);
    git(base, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    fs.writeFileSync(path.join(base, 'manifest.json'), JSON.stringify({ name: '火箭队 · 闪光雷达', version: '1.0.0' }));
    fs.writeFileSync(path.join(base, 'keep.txt'), 'keep');
    git(base, 'add', 'manifest.json', 'keep.txt');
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
    assert.equal(git(remote, 'ls-tree', '-r', '--name-only', 'main').split('\n').length, names.length + 1);
    assert.throws(() => upload(snapshot('repeat'), remote, head, false), /提高/);
  } finally {
    if (path.dirname(tmp) === path.resolve(os.tmpdir()) && path.basename(tmp).startsWith('rocket-git-test-')) {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});
