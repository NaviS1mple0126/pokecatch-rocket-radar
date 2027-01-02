const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { load, save, freeze, root } = require('./helpers.cjs');

function boot({ empty = false, realCapture = false, clock = false, storage, setup, legacyAuto=false, paddingVerified=false } = {}) {
  let now = Date.now();
  const elements = new Map(), timers = [], actions = [], lifecycle=new Map();
  const listen=(name,fn)=>{if(!lifecycle.has(name))lifecycle.set(name,new Set());lifecycle.get(name).add(fn);};
  const unlisten=(name,fn)=>lifecycle.get(name)?.delete(fn);
  // 只有明确要求模拟已核实原生构建的测试才投影加速许可；未知和撤销证据保留。
  const scopedSave=s=>freeze(paddingVerified&&!Object.hasOwn(s.adv||{},'paddingRuleVerified')?{...s,adv:{...s.adv,paddingRuleVerified:true}}:s);
  let current = scopedSave(save({mons:[]})), ready = !empty, targetPresent = true;
  function element(id) {
    const el = { id, append(...children){el.children=(el.children||[]).concat(children);}, style: {}, dataset: {}, scrollTop: 0, rows: [], classList: { contains: () => false, toggle() {} },
      attributes: {}, setAttribute(name, value) { el.attributes[name] = String(value); },
      getAttribute(name) { return el.attributes[name] ?? null; }, querySelectorAll: selector => selector === 'details[data-form-group]' ? el.groups || [] : el.rows,
      get innerHTML() {
        // 模拟实际浏览器序列化用户打开的 details 布尔属性。
        if ((id === 'pc-list'||id==='pc-road-target-results') && el.groups?.length) return (el.html || '').replace(/(data-form-group="([^"]+)")(?: open="")?>/g,
          (_m, attr, key) => attr + (el.groups.find(g => g.dataset.formGroup === key)?.open ? ' open=""' : '') + '>');
        return el.html || '';
      },
      set innerHTML(html) {
        el.html = html; el.writes = (el.writes || 0) + 1;
        if (id === 'pc-list' || id === 'pc-pinned-target' || id==='pc-road-target-results') {
          el.rows = Array.from(html.matchAll(/<button[^>]*?data-id="(\d+)" aria-pressed="(true|false)"[^>]*>/g), m => ({ dataset: { id: m[1], ...(/data-fruit-plan="1"/.test(m[0])?{fruitPlan:'1'}:{}) }, pressed: m[2] === 'true',disabled:/\sdisabled(?:\s|=)/.test(m[0]) }));
          el.groups = Array.from(html.matchAll(/<details class="pc-other-forms" data-form-group="([^"]+)"( open="")?>/g), m => {
            const details = { dataset: { formGroup: m[1] }, open: !!m[2], querySelector: () => summary };
            const summary = { parentElement: details, closest: selector => selector.includes('summary') ? summary : null,
              focus() { document.activeElement = summary; } };
            return details;
          });
        }
        else {
          for (const m of html.matchAll(/id="([^"]+)"/g)) if (!elements.has(m[1])) elements.set(m[1], element(m[1]));
          for (const m of html.matchAll(/<[^<>]+ id="(pc-tab-(?:today|road|dex|berry|offline|growth|trade|more)|pc-subtab-(?:dex|trade)|pc-growth-(?:nursery|candy|berry|ranking|nature)(?:-body)?|pc-(?:today-|road-|more-|dex-|trade-|collection-|berry-|offline-|growth-)?panel)"[^<>]*>/g)) {
            const child = elements.get(m[1]), selected = m[0].match(/aria-selected="([^"]+)"/);
            if (selected) child.setAttribute('aria-selected', selected[1]);
            else child.hidden = /\shidden(?:\s|>)/.test(m[0]);
          }
        }
      }
    };
    return el;
  }
  const document = { getElementById: id => elements.get(id), createElement: () => element('host'), body: { appendChild: el => elements.set(el.id, el) } };
  const blocked = () => { throw new Error('禁止写游戏数据'); };
  const ctx = load({ setTimeout, clearTimeout, document, Date: clock ? class extends Date { static now() { return now; } } : Date, addEventListener:listen,removeEventListener:unlisten,setInterval: fn => {const id=timers.length;timers.push(fn);return id;}, clearInterval: id=>{timers[id]=()=>{};}, localStorage: { setItem: blocked }, sessionStorage: { setItem: blocked } });
  document.defaultView=ctx;
  if (storage) ctx.chrome = { runtime: require('./operation-port-fixture.cjs').runtime(storage), storage: { local: legacyAuto ? {...storage,get:async key=>{
    const result=await storage.get(key);
    return typeof key==='string'&&key.startsWith('pcg.roadPreferences.v1.')&&!result?.[key]?{...result,[key]:{autoTrack:true,roadMode:'automatic'}}:result;
  }} : storage } };
  else{const data={},memory={get:async key=>Object.fromEntries((Array.isArray(key)?key:[key]).map(k=>[k,data[k]])),set:async values=>Object.assign(data,structuredClone(values))};for(const method of ['bind','reselect']){const original=ctx.PCG_ROAD_PREFERENCES[method];ctx.PCG_ROAD_PREFERENCES[method]=opts=>original({...opts,storage:memory});}}
  // Chrome fixture is attached after manifest scripts initialize; mirror real extension client initialization.
  if(ctx.PCG_WISHLIST){const w=ctx.PCG_WISHLIST;ctx.PCG_WISHLIST={...w,...(ctx.chrome?w.createClient(ctx.chrome):{get:()=>({ready:true,items:[]})})};}
  ctx.PCG_SAVE.read = () => current;
  if (!realCapture) ctx.PCG_CAPTURE_OUTCOME.evaluate = () => ({ state: 'catch', label: '可捕获', reason: '合成可捕获候选', weight: 1 });
  const nextK = () => current.wildN > 200 ? 400 : 200;
  ctx.PCG_ROAD_SHINY.scan = () => ({ ready: true, base: current.wildN, merged: [{ gap: nextK() - current.wildN, k: nextK(), tier: 0 }] });
  ctx.PCG_ROUTING.build = () => ready ? [1, 10, 25].map(id => ({ id, name: ctx.PC_DATA[id].n, rate: ctx.PC_DATA[id].r, probability: 1, chId: 0, j: 2, entryK: nextK() - 2,
    routes: [nextK() - 3, nextK() - 2].map(entryK => ({ id, probability: 1, chId: 0, j: nextK() - entryK, entryK })) })) : [];
  const engineCreate = ctx.PCG_ENCOUNTERS.create;
  ctx.PCG_ENCOUNTERS.create = snapshot => ({ ...engineCreate(snapshot), nodes: () => [{}, {}, {}, {}],
    predict: () => ({ candidates: (targetPresent ? [1, 10, 25] : [99]).map(id => ({ id, probability: 1 })) }) });
  ctx.PCG_MAP_ACTIONS.prepare = async ch => ({ chId: ch });
  ctx.PCG_MAP_ACTIONS.commit = (prepared, valid, confirm) => {
    if (!valid(current)) return { clicked: false };
    actions.push(prepared.chId); current = freeze({ ...current, adv: { ...current.adv, chapter: prepared.chId, node: 0 } });
    const plan = confirm(current); return { clicked: true, ok: !!plan, plan };
  };
  setup?.(ctx, elements, document);
  // Functional UI assertions inspect the explicitly requested render; periodic() exercises the real hidden-page heartbeat.
  const code=fs.readFileSync(path.join(root, 'content.js'), 'utf8').replace(/\}\)\(\);\s*$/, 'window.__fixtureRender=updateUI;})();');
  vm.runInContext(code, ctx, { filename: 'content.js' });
  if(legacyAuto&&!storage){const action=elements.get('pc-road-auto-recommend');if(action)action.onclick();}
  return { ctx, document, elements, actions, lifecycle:(name,event={})=>{for(const fn of lifecycle.get(name)||[])fn(event);}, snapshot: () => current, pulse: () => timers[1](), periodic: () => timers[0](), tick: () => { ctx.__fixtureRender(); timers[1](); },
    advance: ms => { now += ms; }, ready: () => { ready = true; }, unavailable: () => { targetPresent = false; ready = false; }, setSave: s => { current = scopedSave(s); },
    selected: () => [...elements.get('pc-list').rows, ...elements.get('pc-pinned-target').rows,...(elements.get('pc-road-target-results')?.rows||[])].filter(r => r.pressed).map(r => r.dataset.id) };
}

module.exports = { boot, legacyBoot:opts=>boot({legacyAuto:true,...opts}) };
