// 更新器只处理插件自身运行文件；原始游戏数据始终位于浏览器，不能由此读写。
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const policy = require('../update-policy.js');
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function localFile(root, name) {
  if (typeof name !== 'string' || !name || name.includes('\\') || name.includes(':') || name.startsWith('/') || name.length > 200) throw new Error('压缩路径不合法');
  const segments = name.split('/');
  if (segments.some(s => !s || s === '.' || s === '..' || /[. ]$|^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s))) throw new Error('压缩路径不合法');
  if (!/^(?:[a-zA-Z0-9_-]+\.(?:js|css|html|json|wasm)|manifest\.json|README\.md|RELEASE_NOTES\.md|update\.cmd|install-auto-update\.cmd|runtime-files\.json|(?:icons|sandbox|updater|elite-engine)\/[a-zA-Z0-9_./-]+)$/.test(name)) throw new Error('不允许更新该文件：' + name);
  const absolute = path.resolve(root, name), prefix = path.resolve(root) + path.sep;
  if (!absolute.startsWith(prefix)) throw new Error('文件超出更新目录');
  let current = path.resolve(root);
  for (const segment of segments) {
    current = path.join(current, segment);
    try { if (fs.lstatSync(current).isSymbolicLink()) throw new Error('更新路径不允许链接'); } catch (e) { if (e.message === '更新路径不允许链接') throw e; }
  }
  return absolute;
}
function validate(stage, version) {
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));
  if (manifest.name !== '火箭队' || manifest.manifest_version !== 3 || manifest.version !== version) throw new Error('安装包版本或身份不匹配');
  const index = JSON.parse(fs.readFileSync(path.join(stage, 'runtime-files.json'), 'utf8'));
  if (index.version !== version || !Array.isArray(index.files) || index.files.length > 500) throw new Error('运行文件清单异常');
  const names = new Set(); let total = 0;
  for (const file of index.files) {
    const lower = String(file.path).toLowerCase();
    if (names.has(lower) || !/^[a-f0-9]{64}$/.test(file.sha256 || '')) throw new Error('运行文件重复或校验异常');
    names.add(lower);
    const bytes = fs.readFileSync(localFile(stage, file.path)); total += bytes.length;
    if (total > 80 * 1024 * 1024 || sha256(bytes) !== file.sha256) throw new Error('运行文件校验失败：' + file.path);
  }
  const required = ['manifest.json', manifest.background?.service_worker, 'update-policy.js', 'update.cmd', 'updater/update.cjs', 'updater/core.cjs',
    ...Object.values(manifest.icons || {}), ...(manifest.content_scripts || []).flatMap(s => [...s.js, ...(s.css || [])]),
    ...(manifest.sandbox?.pages || []), ...(manifest.web_accessible_resources || []).flatMap(r => r.resources).filter(r => !String(r).includes('*'))].filter(Boolean);
  for (const file of required) if (!names.has(file.toLowerCase())) throw new Error('发布包缺少运行资源：' + file);
  return [...index.files.map(f => f.path), 'runtime-files.json'];
}
function apply(stage, root, version, options = {}) {
  if (fs.realpathSync(root) !== path.resolve(root)) throw new Error('安装目录不能是链接或非规范路径');
  const files = validate(stage, version);
  const original = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  if (original.name !== '火箭队' || policy.compare(version, original.version) <= 0) throw new Error('目标不是火箭队安装目录或不需要升级');
  for (const file of files) localFile(root, file);
  const backupRoot = path.join(path.dirname(root), '.rocket-radar-backups');
  if (fs.existsSync(backupRoot) && fs.lstatSync(backupRoot).isSymbolicLink()) throw new Error('备份目录不能是链接');
  fs.mkdirSync(backupRoot, { recursive: true });
  const backup = fs.mkdtempSync(path.join(backupRoot, original.version + '-'));
  const changed = [];
  try {
    // 先完整备份，再替换；清单外的用户文件不删除。
    for (const file of files) {
      const target = localFile(root, file), present = fs.existsSync(target);
      if (present) {
        const dest = localFile(backup, file); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(target, dest);
      }
      changed.push({ file, present });
    }
    const order = files.filter(f => f !== 'manifest.json').concat('manifest.json');
    for (const file of order) {
      const target = localFile(root, file); fs.mkdirSync(path.dirname(target), { recursive: true });
      options.beforeCopy?.(file); fs.copyFileSync(localFile(stage, file), target);
    }
    validate(root, version);
    return { backup, version };
  } catch (error) {
    for (const { file, present } of changed) {
      const target = localFile(root, file), previous = localFile(backup, file);
      if (present && fs.existsSync(previous)) fs.copyFileSync(previous, target);
      else if (!present && fs.existsSync(target)) fs.unlinkSync(target);
    }
    throw new Error('更新失败，已恢复原文件；备份：' + backup + '。原因：' + error.message);
  }
}
function extract(zip, stage) {
  // Windows 默认 TEMP 可能使用 8.3 短路径；先解析真实空目录，避免 .NET 展开别名后误判越界。
  fs.mkdirSync(stage, { recursive: true });
  if (fs.lstatSync(stage).isSymbolicLink() || fs.readdirSync(stage).length) throw new Error('解压校验失败：暂存目录必须是空的真实目录');
  const stageRoot = fs.realpathSync(stage);
  // 调用系统.NET ZIP库。路径通过环境变量传递，不拼接进PowerShell代码。
  const code = '$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.IO.Compression; Add-Type -AssemblyName System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead($env:PCG_UPDATE_ZIP); try {' +
    '$base=[IO.Path]::GetFullPath($env:PCG_UPDATE_STAGE).TrimEnd([char[]]@([char]92,[char]47)); $prefix=$base+[IO.Path]::DirectorySeparatorChar; $total=0L; $seen=New-Object "System.Collections.Generic.HashSet[string]" ([StringComparer]::OrdinalIgnoreCase); ' +
    'if($z.Entries.Count -gt 500){throw "Too many entries"}; ' +
    'foreach($e in $z.Entries){$n=$e.FullName; if($n.Contains([string][char]92) -or $n.StartsWith("/") -or $n.Contains(":") -or ($n.Split("/") -contains "..") -or ((($e.ExternalAttributes -shr 16) -band 61440) -eq 40960)){throw "Unsafe ZIP path"}; ' +
    'if($n.EndsWith("/")){continue}; if(!$seen.Add($n)){throw "Duplicate ZIP path"}; $total+=$e.Length; if($total -gt 83886080 -or $e.Length -gt 41943040){throw "ZIP too large"}; ' +
    '$p=[IO.Path]::GetFullPath([IO.Path]::Combine($base,$n)); if(!$p.StartsWith($prefix,[StringComparison]::OrdinalIgnoreCase)){throw ("Path escaped entry={0}; base={1}; actual={2}" -f $n,$base,$p)}; ' +
    '[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($p)) | Out-Null; [IO.Compression.ZipFileExtensions]::ExtractToFile($e,$p,$false) }} finally {$z.Dispose()}';
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', code], {
    env: { ...process.env, PCG_UPDATE_ZIP: path.resolve(zip), PCG_UPDATE_STAGE: stageRoot }, windowsHide: true, encoding: 'utf8', timeout: 60000
  });
  if (result.status !== 0) throw new Error('解压校验失败：' + (result.stderr || 'ZIP格式错误').slice(0, 300));
}
// 只有从正式版本号推导出的资源地址可作为初始请求；资产存储地址不能作为独立入口。
function isSource(url) {
  if (policy.SOURCES.includes(url)) return true;
  if (typeof url !== 'string') return false;
  const match = url.match(/\/rocket-team-(\d+\.\d+\.\d+)\.(zip|json)$/);
  if (!match) return false;
  try { return policy.assetSources(match[1], match[2]).includes(url); } catch { return false; }
}
async function download(url, limit, fetcher = fetch, timeoutMs = 30000, outerSignal) {
  if (!isSource(url)) throw new Error('拒绝未知更新下载地址');
  if (!Number.isSafeInteger(limit) || limit <= 0 || limit > 40 * 1024 * 1024) throw new Error('更新资源大小限制异常');
  let current = url;
  const metadata = policy.SOURCES.includes(url);
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000) throw new Error('下载超时设置异常');
  // Node 20.0 also works; AbortSignal.any was introduced later in Node 20.
  const controller = new AbortController(), signal = controller.signal;
  const timer = setTimeout(() => controller.abort(new Error('下载超时')), timeoutMs);
  const abortOuter = () => controller.abort(outerSignal.reason);
  if (outerSignal?.aborted) abortOuter();
  else outerSignal?.addEventListener('abort', abortOuter, { once: true });
  const destination = value => metadata ? value === url : policy.assetDestination(url, value);
  try {
  for (let redirects = 0; redirects <= 5; redirects++) {
    signal.throwIfAborted();
    if (!destination(current)) throw new Error('拒绝未知更新重定向');
    const response = await fetcher(current, { credentials: 'omit', redirect: 'manual', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal, headers: { Accept: metadata ? 'application/json' : 'application/octet-stream' } });
    if (signal.aborted) { await response.body?.cancel(); signal.throwIfAborted(); }
    if (response.url && (!destination(response.url) || response.url !== current)) {
      await response.body?.cancel(); throw new Error('拒绝未知更新重定向');
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (metadata || !location) throw new Error('拒绝版本文件或未知地址重定向');
      const next = new URL(location, current).href;
      if (!destination(next) || next === url) throw new Error('拒绝未知更新重定向');
      current = next; continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel(); throw new Error('下载失败：HTTP ' + response.status);
    }
    const reader = response.body.getReader(), chunks = []; let bytes = 0;
    while (true) {
      const part = await reader.read();
      if (signal.aborted) { await reader.cancel(); signal.throwIfAborted(); }
      if (part.done) break;
      bytes += part.value.length;
      if (bytes > limit) { await reader.cancel(); throw new Error('更新资源超过大小限制'); }
      chunks.push(Buffer.from(part.value));
    }
    return Buffer.concat(chunks);
  }
  throw new Error('更新资源重定向次数过多');
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', abortOuter);
  }
}
module.exports = { sha256, localFile, validate, apply, extract, download };
