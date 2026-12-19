const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const upstream = require('./fixtures/encounter-oracle.cjs');
const root = path.join(__dirname, '..');
function load(extra = {}) {
  const context = { Intl, Date, ...extra };
  context.window = context;
  vm.createContext(context);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  for (const file of manifest.content_scripts[0].js.filter(f => f !== 'content.js')) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file });
  }
  return context;
}
function save(overrides = {}) {
  return { trainer: { since: 1700000000, id: 42 }, wildN: 100, dex: {}, buffs: {},
    adv: { chapter: 65, unlocked: 101, gifts: {}, badges: [] }, ...overrides };
}
function freeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  for (const value of Object.values(obj)) freeze(value);
  return Object.freeze(obj);
}
function oracle(ctx, snapshot, now, ch = 0, mega = null) {
  const d = ctx.PC_ENCOUNTER_DATA, raw = ctx.PC_CATCH;
  const form = new Map(d.forms.map(f => [f.id, f]));
  const baseOf = id => form.get(id)?.base ?? (id > 20100 && id <= 20127 ? 201 : id);
  const types = id => form.get(id)?.types || raw.ty[id] || raw.ty[baseOf(id)] || [];
  const legends = new Set(raw.leg), babies = new Set(raw.baby);
  const dex = Object.fromEntries([...new Set([...Object.keys(raw.ty).map(Number), ...d.forms.map(f => f.id), ...Array.from({ length: 28 }, (_, i) => i ? 20100 + i : 201)])]
    .map(id => [id, { id, baby: babies.has(id), types: types(id) }]));
  const a = {
    CONFIG: { WEATHER: d.weather, TIME_WEIGHTS: raw.tw, MAX_LEVEL: 100, WILD_EVOLVED_LEVELS: 2,
      STAGE_ODDS: d.stageOdds, DAILY_SPOTS: d.dailySpots, ZONE_EXTRAS: d.zoneExtras,
      SAFARI_DAYS: d.safariDays, BUFF_BERRIES: d.buffBerries,
      MEGA_CHAPTER: { EVENT: 0.075 },
      CONDITIONAL_WILD: { DROP: raw.drop, OFF: 0, RULES: raw.cw.map(r => ({
        bg: r.bg, area: r.a, place: r.p, when: r.w, drop: r.dr, add: r.ad, only: r.o, evolve: r.e
      })) }
    },
    STORY: { CHAPTERS: d.chapters.map(c => ({ ...c, reg: c.region, steps: c.routes.map(n => ({ ...n, indoor: n.explicitIndoor, kind: 'route' })) })),
      REGIONS: d.regions, RARE_WILD: raw.rare, RARE_SHARE: raw.rs,
      firstChapterOf: key => d.chapters.findIndex(c => c.region === key),
      regionOf: i => d.regions.find(r => r.key === d.chapters[i].region),
      bandOf: i => d.chapters[i].band,
      levelAt: (i, lv) => Math.min(100, lv + d.regions.find(r => r.key === d.chapters[i].region).offset)
    },
    ENCOUNTERS: raw.enc, HABITATS: raw.habitats, EVOLUTIONS: d.evolutions,
    FORMS: { baseOf, isForm: id => form.has(id), seasonOf: id => form.get(id)?.season || ([585, 586].includes(id) ? 'spring' : null), hourOf: id => id === 550 ? 'night' : id === 55001 ? 'day' : null },
    UNOWN: { isUnown: id => id === 201 || id > 20100 && id <= 20127 },
    SCENES: { resolve: node => ({ indoor: ctx.PCG_ENCOUNTERS.indoor(node) }) },
    Clock: { now: () => now }, dispatchEvent() {},
    Adventure: { state: snapshot.adv },
    Roaming: { update: () => [], weatherAt: () => null },
    MegaChapters: mega,
    Mega: { open: () => true, found: (key, shiny) => (shiny ? snapshot.mega?.s : snapshot.mega?.g)?.[key]?.some(n => n > 0) || false },
    Game: {
      S: snapshot, DEX: dex, PREVO: d.prevo, time: () => now, now: () => now,
      isLegend: id => legends.has(baseOf(id)),
      buff: family => {
        const b = snapshot.buffs?.[family];
        return b && b.until > now && !(b.side === 'from' && snapshot.link?.side === 'to') ? b : null;
      },
      buffMult: family => d.buffBerries[a.Game.buff(family)?.key]?.mult ?? 1,
      caughtHere: id => !!snapshot.dex?.[id]?.regs?.[d.chapters[ch].region],
      tierOf: id => ({ key: d.tiers[id] || d.tiers[baseOf(id)] })
    }
  };
  a.DAYTIME = upstream.createDaytime(a);
  a.Game.regionDone = key => {
    const r = d.regions.find(r => r.key === key), end = Math.max(...r.league);
    return snapshot.adv.unlocked > end || snapshot.adv.badges?.includes(d.kalosDone.badge) || !!snapshot.adv.paidLeaders?.[end + ':' + d.kalosDone.leader];
  };
  a.MegaChapters = mega || upstream.createMega(a);
  a.WEATHER = upstream.createWeather(a);
  a.Roaming.weatherAt = i => {
    const row = Object.entries(snapshot.roam?.at || {}).find(([id, r]) => r.ch === i && r.until > now && d.roaming.WEATHER[id]);
    return row ? d.roaming.WEATHER[row[0]] : null;
  };
  return { a, ...upstream.createPools(a) };
}
module.exports = { load, save, freeze, oracle, root };
