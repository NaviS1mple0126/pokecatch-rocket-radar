const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');
const drain = async () => { await new Promise(resolve => setImmediate(resolve)); await new Promise(resolve => setImmediate(resolve)); };

function modal(visible = false) {
  return { hidden: false, isConnected: true, visible,
    getClientRects() { return this.visible ? [{}] : []; } };
}

function boot({ selected = true, background = false, hiddenModal = false, visibleModal = false } = {}) {
  let time = new Date(2026, 11, 19, 12).getTime(), ctx;
  let snapshot = freeze(save({ items: { 'starf-berry': 2 }, buffs: { shiny: { key: 'starf-berry', until: time + 100 } } }));
  const elements = new Map(), timers = [], listeners = new Map(), clicks = [];
  const listen=(name,fn)=>{const prior=listeners.get(name);listeners.set(name,prior?(...args)=>{prior(...args);fn(...args);}:fn);};
  const modals = [...hiddenModal ? [modal(false)] : [], ...visibleModal ? [modal(true)] : []];
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return time; }
  }
  function element(id) {
    const el = { id, style: {}, dataset: {}, scrollTop: 0, classList: { contains: () => false, toggle() {} },
      setAttribute() {}, querySelectorAll: () => [],
      get innerHTML() { return el.html || ''; },
      set innerHTML(html) {
        el.html = html;
        if (id !== 'pc-list') for (const m of html.matchAll(/id="([^"]+)"/g)) if (!elements.has(m[1])) elements.set(m[1], element(m[1]));
      } };
    return el;
  }
  const cell = { disabled: false, getClientRects: () => [{}], click() {
    clicks.push('berry');
    snapshot = freeze({ ...snapshot, items: { 'starf-berry': snapshot.items['starf-berry'] - 1 },
      buffs: { shiny: { key: 'starf-berry', until: time + 3600000 } } });
  } };
  const document = { hidden: background, createElement: () => element('host'), getElementById: id => elements.get(id),
    body: { appendChild: el => elements.set(el.id, el) },
    addEventListener: listen,
    querySelectorAll: () => modals,
    querySelector: selector => {
      if (selector === '.modal') return modals[0] || null;
      if (selector === '#modal-root.open') return modals.find(m => m.visible) || null;
      if (selector === '#screen-adventure.active') return {};
      if (selector === '#bag-panel .bag-cell.berry[data-k="starf-berry"]') return cell;
      return null;
    } };
  const blocked = () => { throw new Error('不得直接写游戏数据或请求网络'); };
  const popup = { closed: false, focus() {} };
  const memory={},storage={async get(k){return {[k]:structuredClone(memory[k])};},async set(o){Object.assign(memory,structuredClone(o));}};
  ctx = load({ document, Date: Clock, open: () => popup, addEventListener: listen, setInterval: fn => {const id=timers.length;timers.push(fn);return id;}, clearInterval: id=>{timers[id]=()=>{};}, setTimeout: (fn,ms)=>ms>=5000?setTimeout(fn,ms):fn(),clearTimeout,
    localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked }, fetch: blocked,
    chrome: { runtime:require('./operation-port-fixture.cjs').runtime(storage),storage:{local:storage} } });
  memory['pcg.autoBerries.v1']={[ctx.PCG_BERRIES.scope(snapshot)]:selected?['starf-berry']:[]};
  ctx.PCG_SAVE.read = () => snapshot;ctx.PCG_NATIVE_NAVIGATION.read=()=>snapshot;
  ctx.PCG_NATIVE_NAVIGATION.liveScope=()=>ctx.PCG_TODAY_OVERVIEW.account(snapshot);
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: false });
  vm.runInContext(fs.readFileSync(path.join(root, 'content.js'), 'utf8'), ctx);
  return { ctx, document, modals, elements, clicks, popup, listeners, read: () => snapshot,
    ready: async () => { await drain(); timers[0](); await drain(); },
    advance: ms => { time += ms; }, expire: () => { time += 101; }, tick: async () => { timers[0](); await drain(); },
    visible: async () => { document.hidden = false; listeners.get('visibilitychange')?.(); await drain(); } };
}

test('隐藏旧弹窗不拦截，真正可见弹窗仍拦截自动进图', () => {
  const nodes = [modal(false)], doc = { hidden: false, querySelectorAll: () => nodes, querySelector: () => nodes[0] };
  const ctx = load({ document: doc });
  assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), false);
  nodes.push(modal(true)); assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  nodes[1].visible = false; doc.hidden = true;
  assert.equal(ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), false);
});

test('隐藏弹窗节点存在时，已选树果到期后仍自动使用且只吃一颗', async () => {
  const h = boot({ hiddenModal: true }); await h.ready();
  assert.deepEqual(h.clicks, []);
  h.expire(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']); assert.equal(h.read().items['starf-berry'], 1);
  await h.tick(); assert.deepEqual(h.clicks, ['berry']);
});

test('透明且不接收点击的关闭层不阻塞，仍可见的弹窗继续等待', () => {
  const node = modal(true), style = { display: 'block', visibility: 'visible', opacity: '0', pointerEvents: 'none' };
  const ctx = load({ document: { hidden: false, querySelectorAll: () => [node] }, getComputedStyle: () => style });
  assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), false);
  style.opacity = '1'; assert.equal(ctx.PCG_MAP_ACTIONS.hasModal(), true);
});

test('后台不沿用临界换图的暂停条件拦住续吃，自动进图仍保持暂停', async () => {
  const h = boot({ background: true }); await h.ready(); h.expire(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(h.ctx.PCG_MAP_ACTIONS.isBlocked(), true);
  await h.tick(); assert.equal(h.read().items['starf-berry'], 1);
});

test('真弹窗期间显示等待原因，关闭后无需重新勾选便会补续', async () => {
  const h = boot({ visibleModal: true }); await h.ready(); h.expire(); await h.tick();
  assert.deepEqual(h.clicks, []); assert.match(h.elements.get('pc-berry-message').textContent, /弹窗/);
  h.modals[0].visible = false; await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
});

test('神兽垫刀仍暂停续吃，并在果子页显示恢复方式', async () => {
  const h = boot(); await h.ready(); h.listeners.get('pcg-boss-pad-hold')({detail:true});
  h.expire(); await h.tick();
  assert.deepEqual(h.clicks, []); assert.match(h.elements.get('pc-berry-message').textContent, /垫刀/);
  h.listeners.get('pcg-boss-pad-hold')({detail:false}); await drain();
  assert.deepEqual(h.clicks, ['berry']);
});

test('垫刀结束后解除暂停，等待真实弹窗消失，连续触发也只补吃一次', async () => {
  const h = boot({ visibleModal: true }); await h.ready();
  h.listeners.get('pcg-boss-pad-hold')({detail:true}); h.expire();
  h.listeners.get('pageshow')({ persisted: false });
  await h.visible(); await h.tick();
  assert.match(h.elements.get('pc-berry-message').textContent, /垫刀/);
  h.listeners.get('pcg-boss-pad-hold')({detail:false}); await h.tick();
  assert.deepEqual(h.clicks, []);
  assert.match(h.elements.get('pc-berry-message').textContent, /弹窗/);
  h.modals[0].visible = false; await h.tick(); await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
});

test('恢复浏览器缓存页时保留手动关闭的追踪与树果授权', async () => {
  for (const selected of [false, true]) {
    const h = boot({ selected }); await h.ready();
    const track = h.elements.get('pc-auto-track');
    track.checked = false; track.onchange({ target: track });
    h.listeners.get('pcg-boss-pad-hold')({detail:true}); h.expire();
    h.listeners.get('pagehide')({ persisted: true });
    h.listeners.get('pageshow')({ persisted: true }); h.listeners.get('pcg-boss-pad-hold')({detail:false}); await drain();
    assert.equal(track.checked, false);
    assert.deepEqual(h.clicks, selected ? ['berry'] : []);
  }
});

test('刷新后读取已保存授权完成就检查到期，无需再次操作界面', async () => {
  const h = boot(); h.expire(); await drain();
  assert.deepEqual(h.clicks, ['berry']);
  await h.tick(); assert.deepEqual(h.clicks, ['berry']);
});

test('重新回到前台时立即检查到期，不必等下一次后台定时器', async () => {
  const h = boot({ background: true }); await h.ready(); h.expire();
  await h.visible(); assert.deepEqual(h.clicks, ['berry']);
  await h.tick(); assert.equal(h.read().items['starf-berry'], 1);
});

test('离线返回时已过期，结算关闭后背包迟到，按钮就绪后无需重勾即可续一颗', async () => {
  const h = boot({ visibleModal: true });
  const lookup = h.document.querySelector;
  let mounted = false;
  h.document.querySelector = selector => !mounted && selector.includes('.bag-cell') ? null : lookup(selector);
  h.expire();
  await h.ready();
  assert.deepEqual(h.clicks, []);
  h.modals[0].visible = false;
  await h.tick();
  assert.deepEqual(h.clicks, []);
  mounted = true;
  h.advance(1200);
  await h.tick();
  await h.tick();
  assert.deepEqual(h.clicks, ['berry']);
  assert.equal(h.read().items['starf-berry'], 1);
});

test('果子管理迁回养成：旧续吃配置随账号保留，往返路闪及糖果培养不会重置或提前消耗', async () => {
  const h=boot({selected:true});await h.ready();
  const get=id=>h.elements.get('pc-'+id);
  get('tab-road').onclick();get('body').scrollTop=99;
  get('tab-growth').onclick();get('growth-berry').onclick();assert.equal(get('berry-panel').hidden,false);assert.equal(get('road-panel').hidden,true);
  assert.match(get('berry-list').innerHTML,/data-berry="starf-berry" checked/);
  get('tab-road').onclick();assert.equal(get('road-panel').hidden,false);assert.equal(get('body').scrollTop,99);
  get('tab-growth').onclick();get('growth-candy').onclick();assert.equal(get('growth-candy-body').hidden,false);assert.equal(get('berry-panel').hidden,true);
  assert.deepEqual(h.clicks,[]);h.expire();await h.tick();assert.deepEqual(h.clicks,['berry']);
  get('tab-road').onclick();get('tab-growth').onclick();get('growth-berry').onclick();assert.match(get('berry-list').innerHTML,/data-berry="starf-berry" checked/);
  await h.tick();assert.equal(h.read().items['starf-berry'],1);
});

test('普通续果：队伍页背包格尚未挂载时，不得去冒险页或展开背包', async () => {
  const h=boot();await h.ready();
  const query=h.document.querySelector, visited=[];
  h.document.querySelector=s=>s.includes('.bag-cell')||s==='#screen-adventure.active'?null:
    s.includes('[data-screen="adventure"]')?{getClientRects:()=>[{}],click(){visited.push('adventure');}}:query(s);
  h.expire();await h.tick();
  assert.deepEqual(visited,[]);assert.equal(h.read().items['starf-berry'],2);
});

test('普通续果在队伍、图鉴、地图、冒险页：已挂载或折叠时只点果子，未挂载时只等待，主动前往才借页',async()=>{
 for(const screen of ['team','pokedex','map','adventure'])for(const mode of ['mounted','folded','absent']){
  const h=boot();await h.ready();const query=h.document.querySelector,events=[];let page=screen,folded=mode==='folded';
  h.document.querySelector=s=>s.includes('.bag-cell')?(mode==='absent'?null:query(s)):
   s==='#screen-adventure.active'?(page==='adventure'?{}:null):s.includes('[data-screen="adventure"]')?{getClientRects:()=>[{}],click(){events.push('adventure');page='adventure';}}:
   s==='#bag-panel.folded .zone-head'&&folded?{getClientRects:()=>[{}],click(){events.push('unfold');folded=false;}}:query(s);
  h.expire();await h.tick();assert.deepEqual(events,[],screen+' '+mode);
  assert.equal(h.read().items['starf-berry'],mode==='absent'?2:1);assert.equal(page,screen);assert.equal(folded,mode==='folded');
  if(mode==='absent'&&screen==='team'){
   const go=h.elements.get('pc-berry-go-bag');go.hidden=false;
   go.onclick({isTrusted:false});assert.deepEqual(events,[]);
   go.onclick({isTrusted:true});assert.deepEqual(events,['adventure']);assert.equal(h.read().items['starf-berry'],2);
  }
 }
});
test('原地消费必须有绑定方案的一次意图；换果、原生弹窗、切换账号、时间或存档拒写不得重放',()=>{
 const ctx=vm.createContext({localStorage:{getItem:()=>disk}});vm.runInContext(fs.readFileSync(path.join(root,'native-execution-compat.js'),'utf8'),ctx);vm.runInContext(fs.readFileSync(path.join(root,'berry-native.js'),'utf8'),ctx);
 let now=Date.now(),store={buffs:{},items:{'enigma-berry':2}},amount=2,uses=0,saves=0,busy=false,valid=true,revision=1,quota=false,owned=true,sandbox=false,hold=false,disk=JSON.stringify(store);
 const ns={TabLock:{lost:false,mine:()=>owned},Game:{get S(){return store},inSandbox:()=>sandbox,get saveFailed(){return quota},time:()=>now,itemCount:()=>amount,buff:()=>store.buffs.dex,buffFull:()=>false,useBuffBerry(key){uses++;amount--;store.items[key]=amount;store.buffs.dex={key,until:now+3600000};return {...store.buffs.dex,stacked:false,replaced:null}},save(){saves++;if(quota)throw Error('拒写');if(!hold)disk=JSON.stringify(store);}},CONFIG:{SAVE_KEY:'synthetic',BUFF_MIN:60,BUFF_STACK:8,BUFF_TOPUP:5,BUFF_BERRIES:{'enigma-berry':{family:'dex',mult:3}}}};
 const apply=ctx.PCG_BERRY_NATIVE.create({namespace:()=>ns,scopeOf:()=>'acct',revision:()=>revision,verified:()=>valid,sourceReady:()=>true,busy:()=>busy});
 let id=0;const args={key:'enigma-berry',scope:'acct',revision:1,until:0,amount:2,reserve:1,duration:60,stack:false};
 const act=(verb,more={})=>apply({...args,...more,command:verb,action:++id,deadline:Date.now()+480},{save:store});
 assert.equal(act('berryRenew').called,false);valid=false;const paused=act('berryCheck');assert.equal(paused.unavailable,false);assert.equal(paused.called,false);assert.equal(paused.ready,false);valid=true;
 let p=act('berryCheck');busy=true;assert.equal(act('berryRenew',{grant:p.grant}).called,false);busy=false;
 assert.equal(act('berryRenew',{grant:p.grant,reserve:0}).called,false);revision++;assert.equal(act('berryRenew',{grant:p.grant}).called,false);revision--;
 const saveBefore=store;store={buffs:{}};assert.equal(act('berryRenew',{grant:p.grant}).called,false);store=saveBefore;
 store.buffs.dex={key:'other',until:now+3600000};assert.match(act('berryCheck').reason,/确认同类/);store.buffs={};
 assert.equal(uses,0);assert.equal(saves,0);quota=true;assert.equal(act('berryCheck').ready,false);quota=false;
 p=act('berryCheck');owned=false;assert.equal(act('berryRenew',{grant:p.grant}).called,false);assert.equal(uses,0);owned=true;
 sandbox=true;assert.equal(act('berryCheck').ready,false);sandbox=false;
 p=act('berryCheck');disk=JSON.stringify({...store,items:{'enigma-berry':1}});assert.equal(act('berryRenew',{grant:p.grant}).called,false);assert.equal(uses,0);disk=JSON.stringify(store);
 p=act('berryCheck');const r=act('berryRenew',{grant:p.grant});assert.equal(r.ok,true);assert.equal(uses,1);assert.equal(saves,1);
 assert.equal(act('berryRenew',{grant:p.grant}).called,false);assert.equal(amount,1);
 // 保存函数未报错但拒绝落盘：调用后 MAIN 必须拒绝确认，且旧 grant 不重放。
 amount=2;store={items:{'enigma-berry':2},buffs:{}};disk=JSON.stringify(store);
 p=act('berryCheck');hold=true;const unknown=act('berryRenew',{grant:p.grant});assert.equal(unknown.called,true);assert.equal(unknown.ok,false);
 assert.equal(JSON.parse(disk).items['enigma-berry'],2);assert.equal(uses,2);assert.equal(saves,2);assert.equal(act('berryRenew',{grant:p.grant}).called,false);assert.equal(uses,2);
});

test('原生目标果凭证绑定精确 K、物种、档位、单颗及用途，和普通续果不可互换',()=>{
 const ctx=vm.createContext({localStorage:{getItem:()=>disk}});vm.runInContext(fs.readFileSync(path.join(root,'native-execution-compat.js'),'utf8'),ctx);vm.runInContext(fs.readFileSync(path.join(root,'berry-native.js'),'utf8'),ctx);
 const now=Date.now(),store={wildN:100,adv:{},buffs:{},items:{'enigma-berry':2}};let disk=JSON.stringify(store),uses=0,strict=false;
 ctx.PCG_PAGE_POLICY={strict:()=>strict};
 const ns={App:{current:'pokedex'},TabLock:{lost:false,mine:()=>true},Game:{DEX:{19:{}},get S(){return store},inSandbox:()=>false,saveFailed:false,time:()=>now,itemCount:()=>store.items['enigma-berry'],fixedRoll:(_domain,k)=>k===120?.0001:.9,buff:()=>store.buffs.dex,buffFull:()=>false,useBuffBerry(key){uses++;store.items[key]--;store.buffs.dex={key,until:now+3600000};return {...store.buffs.dex,stacked:false,replaced:null}},save(){disk=JSON.stringify(store)}},CONFIG:{SAVE_KEY:'synthetic',BUFF_MIN:60,BUFF_STACK:8,BUFF_TOPUP:5,BUFF_BERRIES:{'enigma-berry':{family:'dex',mult:3}}}};
 const apply=ctx.PCG_BERRY_NATIVE.create({namespace:()=>ns,scopeOf:()=>'acct',revision:()=>1,verified:()=>true,sourceReady:()=>true,busy:()=>false,targetRate:()=>({base:1/2048})});
 const target={id:19,K:120,tier:0,key:'enigma-berry',count:1,round:'R1'},args={key:'enigma-berry',scope:'acct',revision:1,until:0,amount:2,reserve:1,duration:60,stack:false,purpose:'target',target};let id=0;
 const act=(command,more={})=>apply({...args,...more,command,action:++id,deadline:Date.now()+480},{save:store,adv:store.adv});
 for(const changed of [{K:100},{K:121},{id:999},{tier:1},{count:2},{key:'starf-berry'}])assert.equal(act('berryCheck',{target:{...target,...changed}}).ready,false);
 let p=act('berryCheck');assert.equal(p.ready,true);
 for(const fields of [{target:{...target,round:'other'}},{purpose:'renewal',target:null},{target:{...target,K:121}},{reserve:0}])assert.equal(act('berryRenew',{...fields,grant:p.grant}).called,false);
 strict=true;assert.equal(act('berryRenew',{grant:p.grant}).called,false);assert.equal(uses,0);
 p=act('berryCheck',{strict:true});assert.equal(p.ready,true);assert.equal(act('berryRenew',{strict:true,grant:p.grant}).ok,true);
 assert.equal(act('berryRenew',{strict:true,grant:p.grant}).called,false);assert.equal(uses,1);assert.equal(JSON.parse(disk).items['enigma-berry'],1);
});

test('目标用果旧UI：玩家已聚焦原生输入框时不借页不消费，离开输入后按同一授权执行',async()=>{
 const h=boot({selected:false});await h.ready();h.expire();
 const query=h.document.querySelector,visited=[];let page='team',mounted=false;
 h.document.querySelector=s=>s.includes('.bag-cell')?(mounted?query(s):null):s==='#screen-adventure.active'?(page==='adventure'?{}:null):s.includes('[data-screen="adventure"]')?{getClientRects:()=>[{}],click(){visited.push('adventure');page='adventure';mounted=true;}}:query(s);
 const field={tagName:'INPUT',type:'text',value:'正在喂糖',selectionStart:1,selectionEnd:3};
 h.document.activeElement=field;
 const paused=await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true);
 assert.equal(paused.clicked,false);assert.deepEqual(visited,[]);assert.equal(h.read().items['starf-berry'],2);assert.equal(field.selectionStart,1);
 h.document.activeElement=null;
 const result=await h.ctx.PCG_BERRY_ACTIONS.eat('starf-berry',()=>true);
 assert.equal(result.ok,true);assert.deepEqual(visited,['adventure']);assert.equal(h.read().items['starf-berry'],1);
});
