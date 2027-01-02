// 当前 manifest 和 HUD 不再注册地区扫荡，不能通过旧配置启动。
const test=require('node:test'),assert=require('node:assert/strict');
const {load}=require('./helpers.cjs');
test('旧扫荡目录、地区切换和全选不再是玩家执行入口',()=>{
 const html=load().PCG_HUD_UI.markup,scripts=require('../manifest.json').content_scripts.flatMap(x=>x.js||[]);
 assert.doesNotMatch(html,/id="pc-offline-(?:sweep|list-refresh|catchable-list)"/);
 assert.ok(!scripts.includes('legend-sweep.js'));
 assert.match(html,/id="pc-boss-k-target"/);
});
