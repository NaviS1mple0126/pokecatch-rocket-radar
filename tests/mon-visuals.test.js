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
  assert.match(ctx.PCG_MON_VISUALS.thumb(74,true,true),/src="\/assets\/pokemon\/art\/shiny\/still\/74\.png\?i=2012"/);
  assert.match(ctx.PCG_MON_VISUALS.thumb(74,true,true),/data-pcg-mon-fallback="\/assets\/pokemon\/shiny\/74\.png\?i=2012"/);
  assert.doesNotMatch(ctx.PCG_MON_VISUALS.thumb('evil" onerror="x'),/<img|evil/);
});

test('exchange art error falls back to exact same-species game sprite and then shows placeholder',()=>{
  const handlers={},ctx={PC_DATA:{74:{n:'小拳石'}},PC_ENCOUNTER_DATA:{forms:[]},document:{addEventListener(type,fn){handlers[type]=fn;}}};
  vm.createContext(ctx);vm.runInContext(source('form-display.js'),ctx);
  const attrs=new Map([['src','/assets/pokemon/art/shiny/still/74.png?i=2012'],['data-pcg-mon-art',''],['data-pcg-mon-fallback','/assets/pokemon/shiny/74.png?i=2012']]);
  const img={hidden:false,matches:()=>true,getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
  handlers.error({target:img});assert.equal(img.src,'/assets/pokemon/shiny/74.png?i=2012');assert.equal(img.hidden,false);assert.equal(attrs.has('data-pcg-mon-art'),false);
  handlers.load({target:img});assert.ok(attrs.has('data-pcg-mon-ready'));
  handlers.error({target:img});assert.equal(img.hidden,true);assert.equal(attrs.has('data-pcg-mon-ready'),false);
  for(const bad of ['https://untrusted.example/p.png','/assets/pokemon/74.png?i=2012','/assets/pokemon/shiny/75.png?i=2012']){
    attrs.set('data-pcg-mon-fallback',bad);img.src='';handlers.error({target:img});assert.equal(img.src,'');
  }
});

test('实力榜及培育屋居民使用正常/异色精确静态立绘；共用成功隐藏精灵球',()=>{
  const ctx={PC_DATA:{25:{n:'皮卡丘'},132:{n:'百变怪'}},PC_ENCOUNTER_DATA:{forms:[]}};
  vm.createContext(ctx);for(const f of ['form-display.js','ranking-data.js','ranking.js','nursery-monitor.js'])vm.runInContext(source(f),ctx);
  const row={id:73731,name:'超级暴飞龙',skills:[{label:'招式',category:'phys',power:1,accuracy:1,attack:1,value:1}],panel:{hp:1,def:1,spd:1},powerRank:1,combinedRank:1,powerScore:100,combinedScore:100};
  const rank=ctx.PCG_RANKING.rowsMarkup([row],new Set(),'power');
  assert.match(rank,/src="\/assets\/pokemon\/art\/still\/73731\.png\?i=2012"/);
  assert.doesNotMatch(rank,/art\/shiny/);
  const nursery=ctx.PCG_NURSERY_MONITOR.render({kind:'ready',residents:[{id:25,shiny:true,level:40},{id:132,ditto:true,shiny:false,level:50}],slots:2,incubator:0,eggs:[],clock:true});
  assert.match(nursery,/src="\/assets\/pokemon\/art\/shiny\/still\/25\.png\?i=2012"/);
  assert.match(nursery,/src="\/assets\/pokemon\/art\/still\/132\.png\?i=2012"/);
  assert.match(source('nursery.css'),/\.pc-mon-thumb:has\(img\[data-pcg-mon-ready\]\)>svg\{display:none\}/);
});
