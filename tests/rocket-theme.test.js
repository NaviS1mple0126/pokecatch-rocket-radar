const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const hud=read('hud.css'), installer=read('installer.css'), overlay=read('offline-auto-v2.js');
const tokens=s=>Object.fromEntries([...s.matchAll(/(--pc-[\w-]+):\s*(#[\da-f]{6})[;}]/gi)].map(m=>[m[1],m[2].toLowerCase()]));
const contrast=(a,b)=>{
  const l=hex=>hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
  const vals=[l(a),l(b)].sort((x,y)=>y-x);return (vals[0]+.05)/(vals[1]+.05);
};
test('更新安装与自动抓取浮层使用火箭队 HUD 炭黑/红色共同令牌，正文和主要操作高对比',()=>{
  const h=tokens(hud),i=tokens(installer),o=tokens(overlay);
  for(const key of ['--pc-bg','--pc-surface','--pc-border','--pc-text','--pc-muted','--pc-warning','--pc-focus']) {
    assert.equal(i[key],h[key],key+' installer');
    assert.equal(o[key],h[key],key+' overlay');
  }
  assert.equal(i['--pc-red'],h['--pc-red']);
  assert.match(installer,/color-scheme:\s*dark/);
  assert.match(overlay,/:host\{all:initial;color-scheme:dark/);
  assert.doesNotMatch(installer+overlay,/color-scheme:\s*light|#fffdf7|#f5f2eb|#c8c1b5/i);
  for(const [fg,bg] of [[i['--pc-text'],i['--pc-surface']],[i['--pc-muted'],i['--pc-surface']],
    [i['--pc-muted'],i['--pc-warning-bg']],[i['--pc-warning'],i['--pc-warning-bg']],
    [i['--pc-warning'],i['--pc-surface']],[i['--pc-success'],i['--pc-success-bg']],
    [i['--pc-focus'],i['--pc-surface']],['#ffffff','#c4233e'],['#ffffff','#a91832'],['#ff9aab',o['--pc-surface']]]) {
    assert.ok(contrast(fg,bg)>=4.5,fg+' / '+bg+' contrast '+contrast(fg,bg));
  }
  assert.ok(contrast('#ef526c',i['--pc-bg'])>=3,'progress contrast');
  assert.match(installer,/button:focus-visible, a:focus-visible/);
  assert.match(overlay,/\.stop-btn:focus-visible/);
});
test('更新入口、安装授权、进度和自动停止/继续原控件仍唯一存在；成功和回退进度语义保留',()=>{
  const html=read('installer.html');
  for(const id of ['download-zip','extensions','choose','apply','reload','fallback','notes','stage','progress','status'])
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(html,/href="installer.css"/);
  for(const id of ['resume','stop','bar','time','error','status'])
    assert.equal((overlay.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(overlay,/showStop: \(visible, handler\)/);
  assert.match(overlay,/showResume: handler/);
  assert.match(installer,/data-phase="done"\] progress::-webkit-progress-value \{ background: var\(--pc-success\)/);
  assert.match(installer,/data-phase="rollback"\] progress::-webkit-progress-value \{ background: var\(--pc-warning\)/);
});
test('独立预测启动及失败占位与正式主题一致，未引用网络样式',()=>{
  for(const file of ['offline-launcher.js','offline-observer.js']) {
    const s=read(file);
    assert.match(s,/background:#12131b/);
    assert.match(s,/color:#f5f6fc/);
    assert.match(s,/color-scheme:dark/);
  }
});
