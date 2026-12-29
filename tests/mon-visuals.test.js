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
  const attrs=new Map([['src','/assets/pokemon/art/shiny/still/74.png?i=2012'],['data-pcg-mon-art',''],['data-pcg-image-key','/assets/pokemon/art/shiny/still/74.png?i=2012'],['data-pcg-mon-fallback','/assets/pokemon/shiny/74.png?i=2012']]);
  const img={hidden:false,matches:()=>true,getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
  handlers.error({target:img});assert.equal(img.src,'/assets/pokemon/shiny/74.png?i=2012');assert.equal(img.hidden,false);assert.equal(attrs.has('data-pcg-mon-art'),false);assert.equal(attrs.get('data-pcg-image-key'),'/assets/pokemon/art/shiny/still/74.png?i=2012','立绘降级后仍保留原请求身份');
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
 assert.equal((markup.match(/data-pc-pixel-brand="r16"/g)||[]).length,2);
 const html=ctx.PCG_BERRY_UI.render({loaded:true,scope:'x',rows:[{key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',status:'等待',amount:3}]});
 assert.match(html,/assets\/items\/golden-razz-berry.png/);assert.match(html,/金色蔓莓果/);
 // Game-icon load marks mutate innerHTML; a stable data update must not recreate loaded images.
 let writes=0,raw='';const el={scrollTop:0,get innerHTML(){return raw;},set innerHTML(v){writes++;raw=v;}};
 const state={loaded:true,scope:'x',rows:[{key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',status:'等待',amount:3}]};
 ctx.PCG_BERRY_UI.update(el,state);raw=raw.replace(' hidden>',' data-pcg-game-ready="">');ctx.PCG_BERRY_UI.update(el,state);assert.equal(writes,1);
});

test('导航使用实际游戏交换线、红色图鉴机、超梦、队伍PC及团战原生图标，图鉴总览独立精灵球',()=>{
 const c=require('./helpers.cjs').load(),v=c.PCG_MON_VISUALS,h=c.PCG_HUD_UI.markup;
 for(const [key,path] of Object.entries({trade:'/assets/ui/link-cable.svg',dex:'/assets/ui/pokedex-red.png','dex-overview':'/assets/items/poke-ball.png',offline:'/assets/pokemon/150.png',growth:'/assets/ui/box-link.png',raid:'/assets/ui/nav-event.png'})){
  assert.ok(v.gameIcon(key,'?').includes('src="'+path+'"'),key);
 }
 const nav=id=>h.match(new RegExp('id="'+id+'"[^>]*>[\\s\\S]*?<\\/button>'))?.[0]||'';
 assert.match(nav('pc-tab-dex'),/pokedex-red\.png/);assert.match(nav('pc-subtab-dex'),/poke-ball\.png/);
 assert.match(nav('pc-subtab-trade'),/link-cable\.svg/);assert.match(nav('pc-tab-offline'),/pokemon\/150\.png/);
 assert.match(nav('pc-tab-growth'),/box-link\.png/);assert.match(c.PCG_TODAY_UI.markup,/data-pcg-game-icon="raid"/);
});
test('透明边缘实际像素居中缩放，适配瘦长和异形图标，拒绝空图/超限采样',()=>{
 const c=require('./helpers.cjs').load(),f=c.PCG_MON_VISUALS.fitAlpha;
 const a=new Uint8ClampedArray(32*32*4);
 for(let y=9;y<25;y++)for(let x=9;x<23;x++)a[(y*32+x)*4+3]=255;
 const fitted=f(32,32,a);assert.equal(fitted.zoom,1.8);assert.equal(fitted.x,0);assert.ok(fitted.y<0);
 // 只有右上角实际图形，缩放后必须朝左下回到中心，而非直接裁切。
 const b=new Uint8ClampedArray(20*40*4);for(let y=0;y<20;y++)for(let x=10;x<20;x++)b[(y*20+x)*4+3]=255;
 const r=f(20,40,b);assert.equal(r.zoom,1.8);assert.ok(r.x<0&&r.y>0);
 assert.equal(f(32,32,new Uint8ClampedArray(4096)),null);assert.equal(f(100,100,new Uint8ClampedArray(40000)),null);
});
test('已加载同源素材只采样一次，真实 load/error 标记与缓存后的缩放不丢失',()=>{
 const handlers={},rgba=new Uint8ClampedArray(32*32*4);for(let y=9;y<25;y++)for(let x=9;x<23;x++)rgba[(y*32+x)*4+3]=255;
 let samples=0;const c={PC_DATA:{},PC_ENCOUNTER_DATA:{forms:[]},document:{addEventListener(k,f){handlers[k]=f;},createElement(tag){assert.equal(tag,'canvas');return {getContext:()=>({drawImage(){},getImageData(){samples++;return {data:rgba};}})};}}};
 vm.createContext(c);vm.runInContext(source('form-display.js'),c);
 const img=()=>{const attrs=new Map([['src','/assets/ui/pokedex-red.png'],['data-pcg-game-icon','dex']]),style=new Map();return {naturalWidth:32,naturalHeight:32,hidden:true,matches:q=>q.includes('pc-game-icon'),getAttribute:k=>attrs.get(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)},values:style};};
 const a=img(),b=img();handlers.load({target:a});handlers.load({target:b});assert.equal(samples,1);assert.equal(a.values.get('--pc-icon-fit'),'1.8');assert.equal(b.values.get('--pc-icon-fit'),'1.8');
 handlers.error({target:a});assert.equal(a.hidden,true);assert.equal(a.values.has('--pc-icon-fit'),false);
 const css=source('hud.css');assert.match(css,/#pc-hud #pc-today-raid-icon\{width:48px;height:48px/);
 assert.match(css,/\.pc-nav button>\.pc-game-icon\{display:inline-grid;width:30px;height:30px/);
 assert.match(css,/scale\(var\(--pc-icon-fit,var\(--pc-icon-zoom,1\.35\)\)\)/);
});

test('养成基地培育屋入口：原生分级按精灵查询、缓存；异色独立，未知不猜',()=>{
 const h=require('./native-navigation-harness.cjs').harness(),g=h.namespace.Game,ctx=h.isolated;
 for(const file of ['form-display.js','nursery-monitor.js'])vm.runInContext(source(file),ctx);
 const queried=[];
 g.DEX={132:{},25:{mega:true}};
 g.tierOf=id=>{queried.push(id);return id===132?{key:'uncommon',color:'#3b82f6'}:{key:'rare',color:'#a855f7'};};
 const rows=[{id:25,shiny:true,level:40},{id:132,shiny:false,level:50},{id:133,level:20}];
 const render=()=>ctx.PCG_NURSERY_MONITOR.render({kind:'ready',residents:rows,slots:4,incubator:0,eggs:[],clock:true});
 const html=render();
 assert.match(html,/tglow t-rare.*?--tc:#a855f7.*?tglow t-mtr.*?art\/shiny\/still\/25/);
 assert.match(html,/tglow t-uncommon.*?--tc:#3b82f6.*?art\/still\/132/);
 assert.doesNotMatch(ctx.PCG_MON_VISUALS.thumb(133,true),/tglow/);
 render();assert.deepEqual(queried,[25,132]);assert.equal(h.calls.length,0);
});

test('批量原生图鉴中文名称与进化条件只读同步，不查询存档，稳定缓存并保留旧中文后备',()=>{
 const h=require('./native-navigation-harness.cjs').harness({clock:true}),ns=h.namespace,c=h.isolated;
 h.document.documentElement={lang:'zh'};
 ns.Game.DEX={674:{name:'顽皮熊猫'},675:{name:'霸道熊猫'},25:{name:'皮卡丘原生'},1:{name:'Bulbizarre'}};
 ns.EVOLUTIONS={674:[{to:675,level:32}]};ns.CONFIG={TIME_EVOLUTIONS:{675:'night'}};
 vm.runInContext(source('form-display.js'),c);
 assert.equal(c.PCG_MON_VISUALS.name(675),'霸道熊猫');assert.equal(c.PCG_MON_VISUALS.name(25),'皮卡丘原生');
 assert.equal(c.PCG_MON_VISUALS.name(1),'妙蛙种子');
 const r=c.PCG_MON_VISUALS.evolutionCondition(674,675);assert.equal(r.level,32);assert.equal(r.time,'night');
 const first=c.PCG_MON_VISUALS.catalog();h.advance(5000);assert.equal(c.PCG_MON_VISUALS.catalog(),first);
 assert.equal(h.calls.length,0);
});

test('隐藏果子管理不生成逐秒卡片 DOM，重新打开即绘制最新真实库存及剩余时间',()=>{
 const ctx=require('./helpers.cjs').load();let hidden=true,writes=0,raw='';
 const el={scrollTop:0,closest:s=>s==='[hidden]'&&hidden?{}:null,get innerHTML(){return raw},set innerHTML(v){writes++;raw=v}};
 const state={loaded:true,scope:'fixture',rows:[{key:'golden-razz-berry',name:'金色蔓莓果',effect:'捕获',status:'等待',amount:3,remaining:4000}]};
 for(let i=0;i<3;i++)ctx.PCG_BERRY_UI.update(el,state);assert.equal(writes,0);
 hidden=false;ctx.PCG_BERRY_UI.update(el,{...state,rows:[{...state.rows[0],amount:2,remaining:1000}]});assert.equal(writes,1);assert.match(raw,/×2/);assert.match(raw,/0:00:01/);
});

test('图片加载期间只显示原有占位，成功标记后显示原生图片，失败仍保留降级逻辑',()=>{
 assert.match(source('nursery.css'),/\.pc-mon-thumb>img:not\(\[data-pcg-mon-ready\]\)\{visibility:hidden\}/);
});

test('实际图像等待自身 decode 后才显示，旧解码不覆盖换源、错误后备或已移除的条目',async()=>{
 const handlers={},c={PC_DATA:{},PC_ENCOUNTER_DATA:{forms:[]},document:{addEventListener(k,fn){handlers[k]=fn;}}};
 vm.createContext(c);vm.runInContext(source('form-display.js'),c);
 const a='/assets/pokemon/art/shiny/still/74.png?i=2012',b='/assets/pokemon/shiny/74.png?i=2012';
 const attrs=new Map([['src',a],['data-pcg-mon-fallback',b]]),queue=[];
 const img={hidden:true,isConnected:true,matches:q=>q.includes('pc-mon-thumb'),getAttribute:k=>attrs.get(k),hasAttribute:k=>attrs.has(k),setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),
   set src(s){attrs.set('src',s);},decode:()=>new Promise((ok,no)=>queue.push({ok,no}))};
 const flush=()=>new Promise(r=>setImmediate(r));
 handlers.load({target:img});handlers.load({target:img});assert.equal(queue.length,1);assert.equal(attrs.has('data-pcg-mon-ready'),false);
 handlers.error({target:img});assert.equal(attrs.get('src'),b);
 handlers.load({target:img});queue[0].ok();await flush();assert.equal(attrs.has('data-pcg-mon-ready'),false);
 queue[1].ok();await flush();assert.equal(attrs.has('data-pcg-mon-ready'),true);
 handlers.error({target:img});assert.equal(img.hidden,true);
 handlers.load({target:img});img.isConnected=false;queue[2].ok();await flush();assert.equal(attrs.has('data-pcg-mon-ready'),false);
 img.isConnected=true;attrs.set('src',a);attrs.set('data-pcg-mon-fallback',b);
 handlers.load({target:img});queue[3].no(new Error('decode'));await flush();assert.equal(attrs.get('src'),b);
 handlers.load({target:img});queue[4].no(new Error('decode'));await flush();assert.ok(img.hidden);assert.equal(attrs.has('data-pcg-mon-ready'),false);
});
