// 核对结构、导航优先级与设置组；布局尺寸另由真实 Chrome 脚本验证。
'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const ctx=require('./helpers.cjs').load(),{markup}=ctx.PCG_HUD_UI,today=ctx.PCG_TODAY_UI.markup;
test('五入口始终使用同一条主导航、宽屏保留侧栏、窄屏压缩为单行且所有设置原ID唯一',()=>{
 const nav=markup.match(/<nav class="pc-nav"[^>]*>[\s\S]*?<\/nav>/)[0];
 assert.deepEqual([...nav.matchAll(/id="pc-tab-([a-z]+)"/g)].map(x=>x[1]),['today','road','offline','growth','more']);
 for(const mode of ['pc-title-continue','pc-page-mode','pc-compat-details','pc-compat-refresh','pc-compat-copy']){
  assert.equal([...markup.matchAll(new RegExp('id="'+mode+'"','g'))].length,1,mode);
 }
 assert.ok(markup.indexOf('id="pc-general-run"')<markup.indexOf('id="pc-general-help"'));
 assert.doesNotMatch(markup,/pc-online-|pc-general-presence|匿名在线统计/);
 assert.match(markup,/<details id="pc-compat-details"><summary>能力诊断/);
 const css=fs.readFileSync(require.resolve('../dashboard.css'),'utf8');
 assert.match(css,/#pc-panel:not\(\[data-layout=wide\]\)>\.pc-nav \{grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
 assert.match(css,/#pc-panel #pc-general-settings \{[^}]+max-height:calc\(100% - 64px\);overflow-y:auto/);
});
test('今日待办上移，提醒、快捷、活动、收益记录及所有跳转依然可访问',()=>{
 const order=['pc-today-alerts','pc-today-title','pc-today-check-title','pc-today-evolution','pc-today-quick-road','pc-today-legend-card','pc-today-tool-candy','pc-today-harvest-details'];
 assert.ok(order.every((id,i)=>today.includes('id="'+id+'"')&&(!i||today.indexOf('id="'+order[i-1]+'"')<today.indexOf('id="'+id+'"'))));
 assert.match(today,/id="pc-today-legend-card" aria-label="查看神兽抓捕"/);
 assert.doesNotMatch(today,/<(?:summary|button)[^>]*>[^<>]*(?:离线|扫荡)/);
});

test('取消在线人数后正式入口和发行清单不加载统计组件或后端',()=>{
 const manifest=require('../manifest.json'),files=require('../scripts/package.cjs').files();
 assert.ok(!manifest.content_scripts.flatMap(x=>x.js||[]).some(x=>x==='online-presence.js'));
 assert.ok(!files.some(x=>x==='online-presence.js'||x.startsWith('server/')));
 for(const file of ['../update-background.js','../content.js'])assert.doesNotMatch(fs.readFileSync(require.resolve(file),'utf8'),/PCG_ONLINE_PRESENCE|online-presence\.js|pcg-online-/);
});
