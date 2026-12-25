const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('游戏原生同源缩略图和实际 Mega 中文名称，无外域或非法输入',()=>{
  const ctx={PC_DATA:{373:{n:'暴飞龙'},25:{n:'皮卡丘'}},PC_ENCOUNTER_DATA:{forms:[]}};
  vm.createContext(ctx);vm.runInContext(source('form-display.js'),ctx);
  assert.equal(ctx.PCG_MON_VISUALS.name(73731),'#73731');
  vm.runInContext(source('ranking-data.js'),ctx);
  assert.equal(ctx.PCG_MON_VISUALS.name(73731),'超级暴飞龙');
  assert.equal(ctx.PCG_MON_VISUALS.name(25),'皮卡丘');
  assert.match(ctx.PCG_MON_VISUALS.thumb(73731,true),/\/assets\/pokemon\/shiny\/73731\.png\?i=2012/);
  assert.match(ctx.PCG_MON_VISUALS.thumb(25,false),/\/assets\/pokemon\/25\.png\?i=2012/);
  assert.doesNotMatch(ctx.PCG_MON_VISUALS.thumb('evil" onerror="x'),/<img|evil/);
});
