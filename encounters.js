// 所有计算只使用传入的存档快照，不访问游戏对象或写入游戏状态。
(function (root) {
  'use strict';
  const data = root.PC_ENCOUNTER_DATA;
  const raw = root.PC_CATCH;
  const forms = new Map(data.forms.map(f => [f.id, f]));
  const babies = new Set(raw.baby);
  const legends = new Set(raw.leg);
  const seasons = ['spring', 'summer', 'autumn', 'winter'];
  const indoorRE = /cave|tunnel|tower|mansion|silph|power-plant|well|ruins-of-alph-interior|ice-path|whirl|mortar|falls|dragons-den|seafoam|mt-moon|victory-road|-b?\d+f\b|underground|dojo|rocket-hq|house|lab|department|game-corner|pokemon-center|mt-silver-(?!outside)/;
  const prevo = Object.fromEntries(Object.entries(data.prevo).map(([id, p]) => [id, p.from]));
  const prevoLevel = Object.fromEntries(Object.entries(data.prevo).map(([id, p]) => [id, p.level]));
  const baseOf = id => forms.get(id)?.base ?? (id > 20100 && id <= 20127 ? 201 : id);
  const typesOf = id => forms.get(id)?.types || raw.ty[id] || raw.ty[baseOf(id)] || [];
  const isLegend = id => legends.has(baseOf(id));
  const hourOf = id => id === 550 ? 'night' : id === 55001 ? 'day' : null;
  const seasonOf = id => forms.get(id)?.season || (id === 585 || id === 586 ? 'spring' : null);
  function indoor(node) {
    if (typeof node.indoor === 'boolean') return node.indoor;
    return /^(cave|gym|pokecenter)/.test(node.bg || '') || !!node.areas?.length && node.areas.every(a => indoorRE.test(a));
  }
  function stage(id) {
    let n = 0;
    for (; prevo[id] != null && !babies.has(prevo[id]); id = prevo[id]) n++;
    return n;
  }
  function hash(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    h = Math.imul(h ^ h >>> 16, 2246822507);
    h = Math.imul(h ^ h >>> 13, 3266489909);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  function dayHash(n) {
    n = Math.imul(n ^ n >>> 16, 2146121005);
    n = Math.imul(n ^ n >>> 15, 2221713035);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
  }
  const paris = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  function parisDay(now) {
    const p = Object.fromEntries(paris.formatToParts(now).map(p => [p.type, p.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day) / 86400000;
  }
  const dailyCache = new Map();
  function spotOn(spot, day) {
    const start = spot.rare && Math.floor(Date.parse(spot.from) / 86400000);
    if (!spot.rare || day < start) return spot.zones[(Math.imul(day, 2654435761) >>> 0) % spot.zones.length];
    let state = dailyCache.get(spot);
    if (!state) {
      state = { days: [], common: spot.zones.filter(z => !spot.rare.some(r => r.includes(z))), round: [], seen: 0, at: spot.rare.map(() => 0), next: spot.rare.map((_, i) => start + 2 + i * 3) };
      dailyCache.set(spot, state);
    }
    while (state.days.length <= day - start) {
      const today = start + state.days.length, i = state.next.indexOf(today);
      if (i >= 0) {
        const group = spot.rare[i], n = state.at[i]++;
        state.days.push(group[n % group.length]);
        let next = today + spot.gap[0] + Math.floor(dayHash(i * 7919 + n * 104729 + 1) * (spot.gap[1] - spot.gap[0] + 1));
        if (state.next.includes(next)) next += next - today < spot.gap[1] ? 1 : -1;
        state.next[i] = next;
      } else {
        if (!state.round.length) {
          const round = Math.floor(state.seen / state.common.length), shuffled = [...state.common];
          for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(dayHash(round * 31337 + i * 7 + 2) * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
          }
          if (shuffled[0] === state.days.at(-1)) [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
          state.round = shuffled;
        }
        state.seen++;
        state.days.push(state.round.shift());
      }
    }
    return state.days[day - start];
  }
  function habitatKey(node) {
    return node.habitat || (node.areas?.length ? node.name + '|' + node.areas.join('+') : node.species?.length ? node.name + '|species' : null);
  }
  const zoneMatches = (zone, key) => zone === key || !!key?.startsWith(zone + '|');

  // Static encounter sources across all chapters, not the Pokédex or today's unlocked routes.
  // This is a search filter; the live predictor still decides exact K, weather, level and eligibility.
  const excludedMethod = (method, allStatic) => /gift|static|npc-trade|pokeflute|squirt-bottle|roaming|honey-tree|pokemon-ranger|feebas-tile/.test(method) && !/walk|surf|rod/.test(method) && !(allStatic && /static/.test(method));
  let searchable;
  function hasRoadSource(id) {
    if (!Number.isSafeInteger(id) || id <= 0 || isLegend(id)) return false;
    if (!searchable) {
      const ids = new Set(), add = n => { if (Number.isSafeInteger(n) && n > 0 && !isLegend(n)) ids.add(n); };
      const weights = table => { for (const [k,w] of Object.entries(table || {})) if (+w > 0) add(+k); };
      for (const chapter of data.chapters) for (const route of chapter.routes) {
        if (!route.wild) continue;
        const h = raw.habitats[habitatKey(route)];
        for (const [k,v] of Object.entries(h || {})) if (k !== 'lv' && k !== 'allow' && !k.startsWith('quest:')) weights(v);
        (route.species || []).filter(i=>!babies.has(i)).forEach(add);
        for (const area of route.areas || []) {
          const entries = raw.enc[area] || [], allStatic = entries.every(e=>/static/.test(e[4]));
          for (const [n,,max,w,method,times] of entries) {
            if (max >= 100 || babies.has(n) || !(w > 0 || times?.some(v=>v>0))) continue;
            if (excludedMethod(method, allStatic)) continue;
            add(n);
          }
          for (const e of raw.rare[area] || []) add(e.id ?? e);
        }
      }
      for (const e of [...data.dailySpots,...Object.values(data.zoneExtras)]) {
        add(e.id); weights(e.pool); Object.values(e.when || {}).forEach(weights);
      }
      if ([...data.dailySpots,...Object.values(data.zoneExtras)].some(e=>e.id===412||e.pool?.[412]>0)) { add(41201); add(41202); }
      for (const r of raw.cw) for (const [n,w] of r.ad || []) if (w > 0) add(n);
      // Native pool also emits level-evolution stages, female forms and regional Vivillon patterns.
      for (const n of [...ids]) { let p=n; while (prevo[p] && !babies.has(prevo[p])) { p=prevo[p]; add(p); } }
      for (const n of ids) for (const e of data.evolutions[n] || []) if (e.level > 0 && e.level <= 100) add(e.to);
      for (const f of data.forms) if (f.female && ids.has(f.base)) add(f.id);
      if (ids.has(666)) for (let i=1;i<=19;i++) if (i!==4&&i!==13) add(66600+i);
      searchable=ids;
    }
    return searchable.has(id);
  }

  const familyDiffs=new WeakMap();
  function changedFamilies(rows){
    if(familyDiffs.has(rows))return familyDiffs.get(rows);
    const blocked=new Set();
    for(const id of new Set([...Object.keys(data.evolutions),...Object.keys(rows)])){
      const old=(data.evolutions[id]||[]).map(r=>r.to),entry=rows[id],next=Array.isArray(entry)?entry.map(r=>r[0]):[];
      if(entry===false||old.length!==next.length||old.some((v,i)=>v!==next[i])){
        blocked.add(+id);for(const v of [...old,...next])blocked.add(v);
      }
    }
    familyDiffs.set(rows,blocked);return blocked;
  }
  function create(save, now = Date.now()) {
    const date = new Date(now), hour = date.getHours();
    const adv = save.adv || {};
    // 离线旧快照沿用随包基线；实时桥明确给出 null 表示规则/输入待核实。
    const w=adv.stageOdds,stageOdds=w===undefined||w==='baseline'?data.stageOdds:Array.isArray(w)&&w.length===3&&w[0]>0&&w.every(n=>Number.isFinite(n)&&n>=0&&n<=1000000)?w:null;
    const shapeWeights=n=>n===1?[1]:stageOdds?.slice(0,n);
    const forcedDay = !!data.chapters[adv.chapter]?.day && !(adv.unlocked > adv.chapter);
    const phase = forcedDay ? 'day' : hour >= 20 || hour < 8 ? 'night' : hour >= 10 ? 'day' : 'morning';
    const phaseIndex = { morning: 0, day: 1, night: 2 }[phase];
    const season = seasons[Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000 / 3) % 4];
    const day = parisDay(now), slot = Math.floor(now / data.weather.SLOT_MS);
    const climateCache = new Map(), poolCache = new Map(), unlockedCache = new Map();
    const region = ch => data.regions.find(r => r.key === data.chapters[ch]?.region) || data.regions[0];
    const valid = (id, ch) => baseOf(id) <= region(ch).dex[1] && !isLegend(id);
    function megaWeather(node, ch, ordinary) {
      const rule = data.megaRules.find(r => r.ch === ch && r.at.includes(node.name));
      if (!rule?.when || !megaOpen() || ch > (adv.unlocked ?? -1)) return ordinary;
      let run = 0;
      while (run < 16 && hash('mraid:' + rule.key + '|' + (slot - run)) < 0.075) run++;
      if (run % 2) return rule.when;
      const found = save.mega?.s?.[rule.key];
      const ownsShinyStone = Array.isArray(found) && found.some(n => n > 0);
      return ordinary === rule.when && !ownsShinyStone ? ({ storm: 'rain', blizzard: 'snow' }[ordinary] || ordinary) : ordinary;
    }
    function megaOpen() {
      const leagues = data.regions.find(r => r.key === 'kalos')?.league || [];
      const end = Math.max(...leagues);
      return leagues.length > 0 && ((adv.unlocked || 0) > end || adv.badges?.includes(data.kalosDone.badge) || !!adv.paidLeaders?.[end + ':' + data.kalosDone.leader]);
    }
    function climate(node, ch) {
      const source = (typeof node.climate === 'string' ? data.weather.CLIMATES[node.climate] : node.climate) || data.weather.CLIMATES[node.bg];
      if (!source) return null;
      const c = { ...source }, key = region(ch).key;
      for (const w of data.weather.REGION_OFF[key] || []) delete c[w];
      const rw = data.weather.REGION_WEIGHTS[key];
      for (const weights of [rw?.all, rw?.[node.bg]]) for (const [w, mult] of Object.entries(weights || {})) if (c[w]) c[w] *= mult;
      return c;
    }
    function weather(node, ch) {
      if (node.weather !== undefined) return node.weather;
      if (indoor(node)) return null;
      const fixed = data.chapters[ch]?.weather;
      if (fixed) return Array.isArray(fixed) ? fixed[slot % fixed.length] : fixed;
      for (const [id, roam] of Object.entries(save.roam?.at || {})) if (roam.ch === ch && roam.until > now && data.roaming.WEATHER[id]) return data.roaming.WEATHER[id];
      const override = megaWeather(node, ch, null);
      if (override) return override;
      const c = climate(node, ch);
      if (!c || !Object.keys(c).length) return null;
      if (!climateCache.has(ch)) {
        const agg = {};
        for (const step of data.chapters[ch]?.routes || []) {
          // 线上章节气候聚合只排除显式 indoor，不按区域名重新猜测。
          if (step.explicitIndoor) continue;
          for (const [w, weight] of Object.entries(climate(step, ch) || {})) agg[w] = (agg[w] || 0) + weight;
        }
        climateCache.set(ch, agg);
      }
      const agg = climateCache.get(ch), weights = Object.keys(agg).length ? agg : c;
      let run = 0;
      while (run < 64 && hash('ch' + ch + '|' + (slot - run)) < data.weather.CHANCE) run++;
      if (run % 2 === 0) return null;
      const choices = Object.entries(weights).filter(([w]) => !(phase === 'night' && data.weather.TYPES[w]?.daylight));
      let roll = hash(slot + '|ch' + ch) * choices.reduce((s, [, w]) => s + w, 0);
      let selected = choices[0]?.[0];
      for (const [w, weight] of choices) if ((roll -= weight) <= 0) { selected = w; break; }
      const matches = w => c[w] && !(phase === 'night' && data.weather.TYPES[w]?.daylight);
      const selectedWeather = matches(selected) ? selected : (data.weather.TRANSLATE[selected] || []).find(matches) || null;
      return megaWeather(node, ch, selectedWeather);
    }
    const chapterOK=ch=>!adv.habitatStamp?.encounterRevision||save.nativeEncounterData?.chapters?.[ch]===true;
    const world=save.nativeEncounterData?.world,ruleMismatch=Symbol('本路线原生规则待核');
    const areasOK=new Map(),familyRules=new Map();
    function verifiedArea(area){
      if(!world)return true;
      if(!areasOK.has(area))areasOK.set(area,!!world.areas&&world.areas[area]===JSON.stringify(raw.enc[area]||[]));
      return areasOK.get(area);
    }
    function familyAt(id){
      const old=data.evolutions[id]||[];if(!world)return old;
      if(!world.family||changedFamilies(world.family).has(id))throw ruleMismatch;
      if(!familyRules.has(id)){
        const found=world.family?.[id]??[],prior=old.filter(x=>x.level),live=Array.isArray(found)&&found.filter(([,lv])=>lv>0);
        // 原生阶段合同已证明只在普通野遇使用 level。未知去向不能沿用随包前置/家族关系。
        const ok=!!world.family&&live&&live.length===prior.length&&live.every(([to],i)=>to===prior[i].to);
        familyRules.set(id,ok?live.map(([to,level])=>({to,level})):null);
      }
      const edges=familyRules.get(id);if(!edges)throw ruleMismatch;
      if(!Array.isArray(w)&&edges.some((r,i)=>r.level!==old.filter(x=>x.level)[i]?.level))throw ruleMismatch;
      return edges;
    }
    function guard(fn,onUnknown){return (...args)=>{try{return fn(...args);}catch(e){if(e===ruleMismatch)return onUnknown;throw e;}};}
    function nodes(ch) {
      if(!chapterOK(ch))return [];
      const out = [];
      for (const route of data.chapters[ch]?.routes || []) {
        if (route.tide && (route.tide === 'low') !== (Math.floor(now / 10800000) % 2 === 0)) continue;
        if ((route.day || route.night) && (phase === 'night') !== !!route.night) continue;
        for (let j = 0; j < route.wild; j++) out.push(route);
      }
      return out;
    }
    function evolveChain(id, level, ch) {
      const chain = [id];
      for (let n = 0; n < 2; n++) {
        const evo = familyAt(id).find(e => e.level && e.level <= level && valid(e.to, ch));
        if (!evo) break;
        chain.push(id = evo.to);
      }
      return chain;
    }
    function rawPool(areas, ch, band) {
      const pool = [];
      for (const area of areas || []) {
        if(!verifiedArea(area)||world&&world.time!==true&&!indoorRE.test(area))throw ruleMismatch;
        const entries = raw.enc[area] || [], allStatic = entries.every(e => /static/.test(e[4]));
        for (const [id, min, max, weight, method, times] of entries) {
          if (excludedMethod(method, allStatic) || max >= 100 || isLegend(id) || babies.has(id)) continue;
          let w = indoorRE.test(area) ? times ? Math.max(...times) : weight : times ? times[phaseIndex] : weight * (raw.tw[id]?.[phaseIndex] ?? 1);
          if (!w) continue;
          let hi = max;
          if (/rod/.test(method) && !/walk|surf/.test(method)) { w *= 0.15; hi = Math.min(max, min + 10); }
          else if (/surf/.test(method) && !/walk/.test(method)) w *= 0.5;
          else if (/headbutt|rock-smash/.test(method) && !/walk/.test(method)) w *= 0.25;
          pool.push({ id, min: band?.[0] ?? Math.min(100, min + region(ch).offset), max: band?.[1] ?? Math.min(100, hi + region(ch).offset), w });
        }
      }
      const total = pool.reduce((s, p) => s + p.w, 0);
      if (total) for (const entry of (areas || []).flatMap(a => raw.rare[a] || [])) {
        const spec = typeof entry === 'number' ? { id: entry } : entry;
        const id = band ? evolveChain(spec.id, (band[0] + band[1]) / 2, ch).at(-1) : spec.id;
        const final = spec.final != null && id !== spec.id && !(data.evolutions[id] || []).length;
        pool.push({ id, min: Math.min(...pool.map(p => p.min)), max: Math.max(...pool.map(p => p.max)), w: total * (final ? spec.final : spec.share ?? raw.rs) });
      }
      const seen = new Set(pool.map(p => p.id)), extra = [];
      for (const p of pool) {
        let id = p.id;
        if(world&&(!world.family||changedFamilies(world.family).has(id)))throw ruleMismatch;
        while (prevo[id] != null && !babies.has(prevo[id])) id = prevo[id];
        if (id === p.id || seen.has(id) || isLegend(id)) continue;
        seen.add(id); p.w /= 2; extra.push({ ...p, id });
      }
      return pool.concat(extra);
    }
    // 仅采用受核实的同栖息地、同物种键基础权重变化；其余动态表和新物种待单独适配。
    const stamp=adv.habitatStamp,live=save.nativeHabitats,habitatRows=new Map();
    function nativeHabitat(key){if(!habitatRows.has(key))habitatRows.set(key,resolveHabitat(key));return habitatRows.get(key);}
    function resolveHabitat(key){
      const original=raw.habitats[key],row=live?.[key];if(!stamp)return original;
      if(!original&&row===undefined)return undefined;
      if(!stamp.available||!live||stamp.rejected)return false;
      if(JSON.stringify(original)===JSON.stringify(row))return original;
      if(!original||!row)return false;
      const order=o=>JSON.stringify(Object.keys(o||{}).sort().map(k=>[k,o[k]&&typeof o[k]==='object'&&!Array.isArray(o[k])?order(o[k]):o[k]]));
      if(order(original)===order(row))return original;
      const {base:old,...rest}=original,{base:next,...newRest}=row;
      if(!stamp.verified||order(rest)!==order(newRest)||JSON.stringify(Object.keys(old).sort())!==JSON.stringify(Object.keys(next).sort()))return false;
      if(!Object.values(next).some(n=>n>0))return false;
      return {...original,base:next};
    }
    function habitat(node) {
      const key = habitatKey(node), original = nativeHabitat(key);
      if(original===false)return false;
      if (!original) return null;
      let h = original;
      if (zoneMatches(data.safariDays.zone, key)) {
        const type = data.safariDays.types[(day % data.safariDays.types.length + data.safariDays.types.length) % data.safariDays.types.length];
        h = Object.fromEntries(Object.entries(h).map(([cond, entries]) => [cond, entries && typeof entries === 'object' && !Array.isArray(entries) && cond !== 'lv' ? Object.fromEntries(Object.entries(entries).filter(([id]) => typesOf(Number(id)).includes(type))) : entries]));
      }
      const extras = [...data.dailySpots.filter(s => zoneMatches(spotOn(s, day), key)), ...Object.entries(data.zoneExtras).filter(([z]) => zoneMatches(z, key)).map(([, s]) => s)];
      if (!extras.length) return h;
      const base = { ...h.base }, total = Object.values(h.base || {}).reduce((s, w) => s + w, 0), allow = [], conditions = {};
      for (const extra of extras) {
        const p = extra.pool || { [extra.id]: 1 }, sum = Object.values(p).reduce((s, w) => s + w, 0), added = total * extra.share / (1 - extra.share);
        for (const [key, weight] of Object.entries(p)) {
          const id = +key === 412 ? { cave: 41201, mountain: 41201, town: 41202 }[node.bg] ?? 412 : +key;
          base[id] = Math.round(((base[id] || 0) + added * weight / sum) * 100) / 100;
          if (extra.babies) allow.push(id);
        }
        for (const [cond, entries] of Object.entries(extra.when || {})) {
          const map = conditions[cond] ||= { ...h[cond] };
          for (const [id, w] of Object.entries(entries)) map[id] = Math.round(((map[id] || 0) + added * w / sum) * 100) / 100;
        }
      }
      return { ...h, ...conditions, base, allow };
    }
    function habitatPool(h, node, ch) {
      const active = new Set();
      if (!indoor(node)) { active.add(phase); if (phase === 'morning') active.add('day'); active.add(weather(node, ch)); active.add(season); }
      const original = h.base || {}, weights = { ...original }, zero = new Set(), locked = new Set();
      for (const [cond, entries] of Object.entries(h)) {
        if (cond.startsWith('quest:')) { if (!adv.gifts?.[cond.slice(6)]) for (const id of Object.keys(entries)) locked.add(+id); continue; }
        if (['base', 'lv', 'allow'].includes(cond)) continue;
        for (const [id, w] of Object.entries(entries)) {
          const matches = active.has(cond) || seasons.includes(cond) && cond === (seasonOf(+id) ? season : null) || cond === (phase === 'night' ? 'night' : 'day') && !!hourOf(+id);
          if (!matches) continue;
          if (w === 0) zero.add(id);
          weights[id] = original[id] > 0 ? weights[id] * w / original[id] : w;
        }
      }
      // 季节形态只能出现在本季；普通室内物种不会因季节被屏蔽。
      const seasonal = new Map();
      for (const cond of seasons) for (const [id, w] of Object.entries(h[cond] || {})) if (w > 0) {
        if (!seasonal.has(id)) seasonal.set(id, []);
        seasonal.get(id).push(cond);
      }
      for (const [id, list] of seasonal) if ((!indoor(node) || seasonOf(+id)) && !list.includes(season)) zero.add(id);
      for (const id of zero) weights[id] = 0;
      const reference = rawPool(node.areas, ch, node.lv), baseRows = reference.filter(p => !stage(p.id));
      const referenceBand = baseRows.length ? baseRows : reference;
      const lo = referenceBand.length ? Math.min(...referenceBand.map(p => p.min)) : node.lv?.[0] ?? 2;
      const hi = referenceBand.length ? Math.max(...referenceBand.map(p => p.max)) : node.lv?.[1] ?? 5;
      function levels(id) {
        const entries = reference.filter(p => p.id === id), offset = h.lv?.[id] ?? stage(id) * 2;
        return { min: Math.min(100, (entries.length ? Math.min(...entries.map(p => p.min)) : lo) + offset), max: Math.min(100, (entries.length ? Math.max(...entries.map(p => p.max)) : hi) + offset) };
      }
      const merged = new Map();
      for (const [key, w] of Object.entries(weights)) {
        let id = +key;
        if (!(w > 0) || !valid(id, ch) || babies.has(id) && !h.allow?.includes(id) || locked.has(id)) continue;
        let lv = levels(id);
        while (prevoLevel[id] > 1 && prevo[id] != null && !babies.has(prevo[id]) && lv.max < prevoLevel[id]) { id = prevo[id]; lv = levels(id); }
        const prev = merged.get(id);
        if (prev) { prev.w += w; prev.min = Math.min(prev.min, lv.min); prev.max = Math.max(prev.max, lv.max); }
        else merged.set(id, { id, ...lv, w });
      }
      return [...merged.values()];
    }
    function unlocked(ch) {
      if (unlockedCache.has(ch)) return unlockedCache.get(ch);
      const ids = new Set();
      for (let i = 0; i <= ch; i++) if (data.chapters[i].region === data.chapters[ch].region) for (const node of data.chapters[i].routes) {
        const pool = node.species?.length ? node.species.map(id => ({ id })) : rawPool(node.areas, i, node.lv);
        for (const p of pool) ids.add(p.id);
      }
      unlockedCache.set(ch, ids);
      return ids;
    }
    function pool(node, ch) {
      if(!chapterOK(ch))return [];
      if(world&&world.weather!==true&&!indoor(node))throw ruleMismatch;
      if(node.areas?.some(a=>!verifiedArea(a)))throw ruleMismatch;
      if (poolCache.get(node)?.has(ch)) return poolCache.get(node).get(ch);
      const h = habitat(node);
      if(h===false)return [];
      let result = h ? habitatPool(h, node, ch) : [];
      if (!result.length) {
        result = node.species?.length ? node.species.filter(id => !babies.has(id)).map(id => ({ id, min: node.lv[0], max: node.lv[1], w: 1 })) : rawPool(node.areas, ch, node.lv);
        if (!result.length) return rawPool(data.chapters[ch].routes.flatMap(n => n.areas), ch, data.chapters[ch].band);
        const wx = weather(node, ch);
        for (const p of result) for (const type of typesOf(p.id)) p.w *= data.weather.TYPES[wx]?.encounters?.[type] ?? 1;
        const total = result.reduce((s, p) => s + p.w, 0), conditions = new Set([phase, wx]);
        const lo = Math.min(...result.map(p => p.min)), hi = Math.max(...result.map(p => p.max));
        for (const rule of raw.cw) {
          if (rule.a ? !node.areas?.includes(rule.a) : rule.p ? node.name !== rule.p : indoor(node) || rule.bg && rule.bg !== node.bg) continue;
          if (!(rule.w || []).every(c => conditions.has(c))) continue;
          if (rule.dr) for (const p of result) if (rule.dr.includes(p.id)) p.w *= raw.drop;
          for (const [originalId, share] of rule.ad || []) {
            const id = rule.e ? evolveChain(originalId, (lo + hi) / 2, ch).at(-1) : originalId;
            if (valid(id, ch) && !babies.has(id) && (rule.o || unlocked(ch).has(id))) result.push({ id, min: lo, max: hi, w: total * share });
          }
        }
      }
      if (!poolCache.has(node)) poolCache.set(node, new Map());
      poolCache.get(node).set(ch, result);
      return result;
    }
    function pick(rows, roll) {
      let rest = roll * rows.reduce((s, p) => s + p.w, 0);
      for (const p of rows) if ((rest -= p.w) <= 0) return p;
      return rows[0] || null;
    }
    function buff(family) {
      const b = save.buffs?.[family];
      return b && b.until > now && !(b.side === 'from' && save.link?.side === 'to') ? data.buffBerries[b.key] : null;
    }
    function multiplier(id, ch) {
      // 稀有果按游戏物种稀有度分档；图鉴果只提升当前家乡未收录物种。
      const rare = buff('rare'), dex = buff('dex');
      const tier = data.tiers[id] || data.tiers[baseOf(id)];
      const r = rare ? rare.only ? +(tier === rare.only) : tier === rare.tier ? rare.mult : 1 : 1;
      const entry = save.dex?.[id];
      const home = region(ch).key;
      const caught = !!entry?.regs?.[home];
      return r * (dex && !caught ? dex.mult : 1);
    }
    function odds(chain, ch) {
      const weights = shapeWeights(chain.length), sum = weights.reduce((s, w) => s + w, 0);
      const weighted = chain.map((id, i) => ({ id, w: weights[i] / sum * multiplier(id, ch) }));
      return weighted.some(p => p.w > 0) ? weighted : chain.map((id, i) => ({ id, w: weights[i] / sum }));
    }
    let localZone;
    const zoneName = () => localZone ??= Intl.DateTimeFormat().resolvedOptions().timeZone;
    function femaleAndPattern(id, k) {
      const roll = (key, sub) => root.PCG_ROAD_SHINY.fixedRoll(save, key, k, sub);
      if (id === 666) {
        const zones = { cn: [[66603,66616],[66605,66619],[66615,66608]], east: [[66610],[66612],[66614]], am: [[66606],[66618],[66607]], sea: [[66601],[66611],[66617]], eu: [[666],[66602],[66609]] };
        const tz = zoneName();
        const current = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar)|PRC)$/.test(tz) ? 'cn' : /^(Asia\/(Hong_Kong|Macau|Macao|Tokyo|Seoul|Pyongyang)|Hongkong|Japan|ROK)$/.test(tz) ? 'east' : /^(America\/|US\/|Canada\/|Brazil\/|Chile\/|Mexico\/|Cuba|Jamaica|Navajo|Pacific\/(Honolulu|Johnston)|Atlantic\/(Bermuda|South_Georgia|Stanley)|EST5EDT|CST6CDT|MST7MDT|PST8PDT|EST|MST|HST)/.test(tz) ? 'am' : /^(Asia\/(Ho_Chi_Minh|Saigon|Bangkok|Phnom_Penh|Vientiane|Taipei|Singapore|Kuala_Lumpur|Kuching|Jakarta|Makassar|Jayapura|Pontianak|Manila|Brunei|Dili)|ROC|Singapore|Australia\/|Pacific\/|NZ)/.test(tz) ? 'sea' : 'eu';
        const saved = save.vivz, old = zones[saved?.z] ? saved.z : null;
        const zone = old == null || old !== current && now - (saved.at || 0) >= 30 * 86400000 ? current : old;
        let value = roll('vivillon', 0), tier = 0;
        for (const w of [0.6, 0.3]) { if (value < w) break; value -= w; tier++; }
        const choices = zones[zone][tier];
        id = choices[Math.min(choices.length - 1, Math.floor(roll('vivillon', 1) * choices.length))];
      }
      const female = data.forms.find(f => f.female && f.base === id);
      return female && roll('female', 0) < 0.5 ? female.id : id;
    }
    function predict(node, ch, k, mode={}) {
      if(!chapterOK(ch)||world&&(world.weather!==true&&!indoor(node)||node.areas?.some(a=>!verifiedArea(a))))return null;
      const rs = root.PCG_ROAD_SHINY;
      let sub = mode.startSub||0;
      const roll = () => rs.speciesRoll(save, k, sub++);
      const myth = region(ch).mythical;
      if (!mode.skipMyth && myth && roll() < data.mythicalChance) return { id: myth.id, level: Math.min(100, myth.level + region(ch).offset), mythical: true };
      const original = pool(node, ch).filter(p=>!mode.dex||p.id>=mode.dex[0]&&p.id<=mode.dex[1]);
      if (!original.length) return null;
      // 没有稀有/图鉴果时，阶段分布不会改变基础物种的抽取；还能给出单阶段结果。
      // 若同链各阶段的加成相同，也无需阶段权重就能算该基础行的总权重。
      let unknownPool=false;
      const weighted = original.map(p => {
        const chain = evolveChain(p.id, p.max, ch), baseOdds = shapeWeights(chain.length);
        if(!baseOdds){const m=multiplier(chain[0],ch);if(chain.some(id=>multiplier(id,ch)!==m))unknownPool=true;return {...p,w:p.w*m};}
        const sum = baseOdds.reduce((s, w) => s + w, 0);
        return { ...p, w: p.w * chain.reduce((s, id, i) => s + baseOdds[i] / sum * multiplier(id, ch), 0) };
      });
      if(unknownPool)return null;
      const selected = pick(weighted.some(p => p.w > 0) ? weighted : original, roll());
      const level = selected.min + Math.floor(roll() * (selected.max - selected.min + 1));
      const chain = evolveChain(selected.id, level, ch);if(!shapeWeights(chain.length))return null;
      const options = odds(chain, ch);
      // 游戏进化阶段用独立 Math.random；多阶段时只能报告候选概率，不能声称唯一命中。
      const total = options.reduce((s, p) => s + p.w, 0) || 1;
      return { id: femaleAndPattern(chain[0], k), level, candidates: options.filter(p => p.w > 0).map(p => {
        let target=p.id;if(mode.dex)while((target<mode.dex[0]||target>mode.dex[1])&&prevo[target])target=prevo[target];const id = femaleAndPattern(target, k), veil = node.veil;
        const veiled = veil && !adv.gifts?.[veil.after] && (veil.types?.some(t => typesOf(id).includes(t)) || veil.ids?.includes(id));
        return { id, probability: p.w / total, veiled: !!veiled };
      }) };
    }
    function predictPhenomenon(node,ch,k,proof){
      if(!proof||!Array.isArray(proof.branches)||!chapterOK(ch)||proof.wx!==weather(node,ch)&&proof.wx!==null)return null;
      const dex=proof.dex,roll=sub=>root.PCG_ROAD_SHINY.speciesRoll(save,k,sub);
      const rows=pool(node,ch).filter(p=>!dex||p.id>=dex[0]&&p.id<=dex[1]);
      if(!rows.length)return null;
      const picked=pick(rows,roll(0)),level=picked.min+Math.floor(roll(1)*(picked.max-picked.min+1));
      const branch=pick(proof.branches.map(([id,w])=>({id,w})),roll(2))?.id;
      if(branch==='local')return predict(node,ch,k,{startSub:3,skipMyth:true,dex});
      let target=Number(branch),lv=level;
      if(branch==='evolved'){
        const possible=rows.map(p=>{
          if(world&&changedFamilies(world.family||{}).has(p.id))throw ruleMismatch;
          return (data.evolutions[p.id]||[]).find(e=>valid(e.to,ch))?.to;
        }).filter(Boolean);
        target=possible.length?possible[Math.floor(roll(3)*possible.length)]:Number(proof.branches[0][0]);
        lv=possible.length?Math.min(100,level+proof.evolvedLevels):level;
      }
      if(!Number.isSafeInteger(target)||target<=0||!valid(target,ch))return null;
      if(dex)while((target<dex[0]||target>dex[1])&&prevo[target])target=prevo[target];
      const id=femaleAndPattern(target,k);return {id,level:lv,candidates:[{id,probability:1,veiled:false}]};
    }
    let contextKey;
    function cacheKey() {
      if (contextKey !== undefined) return contextKey;
      const activeBuffs = Object.fromEntries(Object.keys(save.buffs || {}).map(k => [k, buff(k)]));
      const roam = Object.entries(save.roam?.at || {}).filter(([, r]) => r.until > now);
      // 重复捕获只增加计数时不应取消追踪，真正改变图鉴或地区收录才失效。
      const dex = Object.keys(save.dex || {}).sort((a, b) => +a - +b).map(id => [id,
        !!save.dex[id]?.shiny, Object.keys(save.dex[id]?.regs || {}).filter(r => save.dex[id].regs[r]).sort()]);
      return contextKey = JSON.stringify([root.PCG_ROAD_SHINY.accountKey(save), save.adv?.roadRate,stageOdds,adv.habitatStamp, phase, season, day, slot, Math.floor(now / 10800000), adv.unlocked, adv.gifts, adv.badges, adv.paidLeaders, dex, activeBuffs, save.link, roam, save.vivz, now - (save.vivz?.at || 0) >= 30*86400000, zoneName(), save.mega?.s]);
    }
    return { phase, season, day, slot, indoor, weather, nodes, pool:guard(pool,[]), predict:guard(predict,null), predictPhenomenon:guard(predictPhenomenon,null), habitat, habitatPool:guard(habitatPool,[]), rawPool:guard(rawPool,[]), evolveChain:guard(evolveChain,[]), cacheKey };
  }
  root.PCG_ENCOUNTERS = { create, hasRoadSource, indoor, habitatKey, spotOn, parisDay, baseOf, typesOf };
})(typeof window !== 'undefined' ? window : globalThis);
