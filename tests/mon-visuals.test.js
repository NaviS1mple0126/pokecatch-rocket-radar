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

test('原生游戏图标只允许已核实的同源资源键，加载失败确实显示旧图标，无动态外域或内联事件',()=>{
 const handlers={},ctx={PC_DATA:{},PC_ENCOUNTER_DATA:{forms:[]},document:{addEventListener(type,fn){handlers[type]=fn;}}};
 vm.createContext(ctx);vm.runInContext(source('form-display.js'),ctx);
 const V=ctx.PCG_MON_VISUALS,svg='<svg aria-hidden="true"><path d="M1 2"/></svg>';
 const icons=V.gameIcon('nature',svg,'pc-nav-icon');
 assert.match(icons,/pc-game-icon-fallback.*<svg/);assert.match(icons,/src="\/assets\/items\/mystery-candy\.png"[^>]*data-pcg-game-icon="nature" hidden/);
 assert.equal(V.gameIcon('https://untrusted.example/icon.png',svg),svg);
 assert.equal(V.gameIcon('__proto__',svg),svg);assert.equal(V.gameIcon('nature',svg,'" onerror="evil'),svg);
 assert.doesNotMatch(icons,/onerror=|https?:\/\//);
 const attrs=new Map([['data-pcg-game-icon','nature'],['src','/assets/items/mystery-candy.png']]);
 const img={hidden:true,matches:sel=>sel.includes('pc-game-icon'),getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
 handlers.load({target:img});assert.equal(img.hidden,false);assert.ok(attrs.has('data-pcg-game-ready'));
 handlers.error({target:img});assert.equal(img.hidden,true);assert.equal(attrs.has('data-pcg-game-ready'),false);
 attrs.set('src','https://untrusted.example/icon.png');handlers.load({target:img});assert.equal(img.hidden,true);assert.equal(attrs.has('data-pcg-game-ready'),false);
 assert.match(V.gameIcon('berry-sitrus',svg),/\/assets\/ui\/berry-sitrus\.png/);
 assert.match(V.gameIcon('taste-dry',svg),/\/assets\/items\/taste-dry\.png/);
 assert.match(source('hud.css'),/\.pc-game-icon:has\(>img\[data-pcg-game-ready\]\)>\.pc-game-icon-fallback\{visibility:hidden\}/);
});

test('主导航、子导航、果子和蛋位直接复用原生游戏图标，火箭队品牌及功能图标不替换',()=>{
 const ctx=require('./helpers.cjs').load(),markup=ctx.PCG_HUD_UI.markup;
 for(const key of ['today','road','offline','dex','growth','trade','berry','egg','nature','ranking'])assert.match(markup,new RegExp('data-pcg-game-icon="'+key+'"'));
 assert.match(markup,/pc-badge-bg-/);
 const html=ctx.PCG_BERRY_UI.render({loaded:true,scope:'x',rows:[{key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',status:'等待',amount:3}]});
 assert.match(html,/assets\/items\/golden-razz-berry.png/);assert.match(html,/金色蔓莓果/);
 // Game-icon load marks mutate innerHTML; a stable data update must not recreate loaded images.
 let writes=0,raw='';const el={scrollTop:0,get innerHTML(){return raw;},set innerHTML(v){writes++;raw=v;}};
 const state={loaded:true,scope:'x',rows:[{key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',status:'等待',amount:3}]};
 ctx.PCG_BERRY_UI.update(el,state);raw=raw.replace(' hidden>',' data-pcg-game-ready="">');ctx.PCG_BERRY_UI.update(el,state);assert.equal(writes,1);
});
