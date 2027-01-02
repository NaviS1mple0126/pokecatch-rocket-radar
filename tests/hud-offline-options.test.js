// 已退役的离线开关、扫荡和手动预测不得通过旧设置或后台心跳启动。
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {load}=require('./helpers.cjs'),P=require('../offline-preferences.js'),read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('发布清单和实际接线均已切断旧离线抓取和扫荡，仍加载可独立使用的 K 池',()=>{
 const m=JSON.parse(read('manifest.json')),active=m.content_scripts.flatMap(c=>c.js),out=m.web_accessible_resources.flatMap(c=>c.resources);
 for(const f of ['offline-auto-v2.js','offline-launcher.js','offline-engine.js','offline-observer.js','legend-sweep.js'])assert.ok(!active.includes(f),f);
 assert.ok(!out.includes('offline.html'));assert.doesNotMatch(read('offline.html'),/<script|<iframe|onclick=/i);
 for(const f of ['raid-pool.js','boss-k-ui.js','offline-preferences.js'])assert.ok(active.includes(f),f);
 assert.doesNotMatch(read('content.js')+read('boss-k-ui.js'),/PCG_OFFLINE_AUTO_V2_API|PCG_LEGEND_SWEEP_API|PCG_OFFLINE_LAUNCHER/);
 const ui=load().PCG_HUD_UI.markup;for(const id of ['pc-offline-sweep','pc-offline-open','pc-offline-auto-v2','pc-boss-k-tab-offline'])assert.ok(!ui.includes('id="'+id+'"'),id);
});
test('旧授权、未知回执、跨号与已核实捕获分别处理，核对不改变任何记录',()=>{
 const s={trainer:{id:1,since:2},lastTick:40,raids:{done:{'kanto|today':30},doneBoss:{'kanto|today':132}}};
 const j={owner:'[1,2]',side:null,tick:20,phase:'return',continueIssued:true,target:{kind:'raid',reg:'kanto',date:'today',id:132}},d={[P.JOB]:j,[P.CFG]:{on:true}};
 const raw=JSON.stringify([s,d]);assert.match(P.legacyReceipt(d,s),/已核实/);assert.equal(JSON.stringify([s,d]),raw);
 assert.match(P.legacyReceipt(d,{...s,raids:{}}),/待核对/);assert.equal(P.legacyReceipt(d,{...s,trainer:{id:3,since:4}}),'');
 assert.equal(P.legacyReceipt({[P.CFG]:{on:true}},s),'');assert.match(P.legacyReceipt({[P.JOB]:{...j,phase:'away',continueIssued:false,target:null}},s),/未继承/);
});
