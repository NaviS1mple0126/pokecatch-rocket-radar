// ==UserScript==
// @name 火箭队 · 移动前台雷达
// @namespace pokecatch-rocket-radar/ios
// @version 4.10.4
// @description 游戏内只读前台面板，手动更新
// @match https://pokecatch-online.app/*
// @match https://pokecatch-online.netlify.app/*
// @match https://pokecatch-online.pages.dev/*
// @run-at document-start
// @inject-into page
// @grant none
// @noframes
// ==/UserScript==
(function(root){
"use strict";
if(root.top!==root || !["https://pokecatch-online.app","https://pokecatch-online.netlify.app","https://pokecatch-online.pages.dev"].includes(root.location.origin) || document.getElementById("rocket-ios-host")) return;
  const origins = ['https://pokecatch-online.app', 'https://pokecatch-online.netlify.app', 'https://pokecatch-online.pages.dev'];
  if (root.top !== root || !origins.includes(root.location.origin)) return;
  let namespace = null, usedCommit = 0;
  const OriginalProxy = root.Proxy;
  const restore = () => { if (root.Proxy === capture) root.Proxy = OriginalProxy; };
  const capture = new OriginalProxy(OriginalProxy, {
    construct(target, args) {
      const value = Reflect.construct(target, args);
      const [object, handler] = args;
      const source = root.document.currentScript?.src;
      if (!namespace && object && Object.getPrototypeOf(object) === null && handler && source &&
        origins.includes(new URL(source).origin) && /^\/bundle\/app\.[a-f0-9]+\.js$/.test(new URL(source).pathname) &&
        ['get', 'set', 'has', 'deleteProperty'].every(key => typeof handler[key] === 'function')) {
        namespace = value;
        restore();
      }
      return value;
    }
  });
  root.Proxy = capture;
  root.setTimeout(restore, 90000);
  root.addEventListener('pagehide', restore, { once: true });
  function context() {
    const game = namespace?.Game, save = game?.S, adv = save?.adv, screen = namespace?.Screens?.adventure;
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null || !adv ||
      !Number.isSafeInteger(save.wildN) || save.wildN < 0 ||
      typeof screen?.goChapter !== 'function' || typeof screen?.restartChapter !== 'function') return null;
    return { save, adv, screen };
  }
  function scope(save) {
    const link = save.link;
    return save.trainer.since + ':' + save.trainer.id + '|' +
      (link ? link.from + '>' + link.to + ':' + link.side : 'all');
  }
  function dailyStatus(c) {
    const { save, adv } = c, observedAt = Date.now(), game = namespace.Game;
    const natural = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
    const number = n => Number.isFinite(n) && n >= 0 ? n : null;
    const day = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
    const scalar = value => value === null || ['string', 'number', 'boolean'].includes(typeof value) ? value : null;
    const object = o => o && typeof o === 'object' && !Array.isArray(o);
    const fields = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, scalar(o[k])]));
    // 缺省是原生未初始化，非法形状单独标明（false）；仅传裁剪后的值。
    const pick = (o, keys) => o == null ? null : object(o) ? fields(o, keys) : false;
    const project = (o, keys, extra) => o == null ? null : object(o) ? { ...fields(o, keys), ...extra(o) } : false;
    const lost = !!namespace.TabLock?.lost;
    if (lost) return { available: true, daily: { scope: scope(save), lost, gameTime: null,
      time: null, clockSure: false, observedAt, stats: null, avatarSprite: null } };
    const sprite = save.trainer?.sprite;
    const avatarSprite = typeof sprite === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(sprite) ? sprite : null;
    const gameTime = typeof game.time === 'function' ? number(game.time()) : null;
    const clockSure = namespace.Clock?.sure === true;
    const cfg = namespace.CONFIG, badges = Array.isArray(adv.badges) ? adv.badges : null;
    const badge = key => badges && typeof key === 'string' ? badges.includes(key) : null;
    const regionDone = key => typeof game.regionDone === 'function' ? !!game.regionDone(key) : null;
    const kalosDone = regionDone('kalos'), unovaDone = regionDone('unova');
    const unlocked = (record, b) => record?.ignoreLock === true || record?.ignoreLock === 1 ? true : b;
    const regions = ['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos'];
    const eligible = Array.isArray(namespace.STORY?.REGIONS) && typeof game.regionDone === 'function'
      ? regions.filter(key => namespace.STORY.REGIONS.some(r => r.key === key && r.open && r.dex && !r.wip) && regionDone(key))
      : null;
    const parts = gameTime == null ? null : Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(gameTime).map(x => [x.type, x.value]));
    const currentDay = parts ? parts.year + '-' + parts.month + '-' + parts.day : null;
    const file = namespace.DayFile?.file;
    const todayKeys = object(file?.raids?.days?.[currentDay]) ? file.raids.days[currentDay] : null;
    const byRegion = (o, suffix = '') => object(o) ? Object.fromEntries(regions
      .filter(key => o[key + suffix] !== undefined).map(key => [key, scalar(o[key + suffix])])) : null;
    const byDay = o => currentDay ? byRegion(o, '|' + currentDay) : null;
    const extraLimit = Array.isArray(cfg?.UNDERGROUND?.PER_BOUGHT) && Array.isArray(cfg?.UNDERGROUND?.SLOT_BUY)
      ? cfg.UNDERGROUND.PER_BOUGHT.slice(0, cfg.UNDERGROUND.SLOT_BUY.length).map(natural) : null;
    const cap = key => Array.isArray(cfg?.[key]?.MORE) && typeof game.regionDone === 'function'
      ? 1 + cfg[key].MORE.filter(region => typeof region === 'string' && regionDone(region)).length : null;
    const tradeOn = typeof cfg?.WORLD_TRADE?.ON === 'boolean' ? cfg.WORLD_TRADE.ON : null;
    const tradeCaps = badges && tradeOn ? [2 + ['Maître Johto', 'Maître Sinnoh', 'Maître Kalos']
      .filter(b => badges.includes(b)).length, 2, 1] : null;
    const outs = save.worldOuts == null ? [] : Array.isArray(save.worldOuts) ? save.worldOuts.map(o => {
      if (!object(o) || !object(o.mon)) return false;
      if (!o.mon.shiny) return null;
      const tier = typeof game.tierIndex === 'function' && Number.isSafeInteger(o.mon.id) && o.mon.id > 0
        ? natural(game.tierIndex(o.mon.id)) : null;
      return { day: o.day == null ? null : day(o.day) || false, tier: tier == null ? null : Math.min(2, tier) };
    }).filter(o => o !== null) : false;
    return { available: true, daily: { scope: scope(save), lost, observedAt, gameTime, time: gameTime, clockSure, avatarSprite,
      stats: { shinyMet: natural(save.stats?.shinyMet), shinyGot: natural(save.stats?.shinyGot) },
      kalosDone,
      unlocked: { candy: unlocked(save.candy, badge(cfg?.CANDY_RUN?.UNLOCK)),
        bloc: unlocked(save.bloc, unovaDone), under: badge(cfg?.UNDERGROUND?.OPEN_BADGE),
        raid: unlocked(save.raids, badge(cfg?.RAID?.UNLOCK)) },
      limits: { candy: cap('CANDY_RUN'), bloc: cap('BLOC_BOSS'), underBase: natural(cfg?.UNDERGROUND?.PER_DAY), underGains: extraLimit },
      candy: project(save.candy, ['played', 'runs'], o => ({ run: pick(o.run, ['day', 'floor']),
        last: pick(o.last, ['day', 'at']) })),
      bloc: project(save.bloc, ['played', 'runs'], o => ({ last: pick(o.last, ['day', 'at', 'step']) })),
      under: project(save.under, ['day', 'sent', 'extra'], o => ({ slots: o.slots == null ? [] :
        Array.isArray(o.slots) ? o.slots.map(slot => pick(slot, ['start', 'end', 'recalled'])) : false })),
      raids: project(save.raids, [], o => ({ doneTodayByRegion: o.done == null ? {} : byDay(o.done),
        doneBossTodayByRegion: o.doneBoss == null ? {} : byDay(o.doneBoss),
        reroll: pick(o.reroll, ['day', 'from', 'to']) })),
      raidEligible: eligible, dayDraw: pick(save.dayDraw, ['day', 'reg', 'rerolled']),
      raidEvent: adv.event?.raid ? pick(adv.event, ['raid', 'reg', 'date', 'id']) : null,
      dayfile: project(file, ['v', 'day'], o => ({ candy: pick(o.candy, ['day', 'reset', 'type']),
        bloc: pick(o.bloc, ['day', 'boss', 'taste']),
        raids: project(o.raids, ['drawFrom'], () => ({ bossesToday: byRegion(todayKeys) })) })),
      trade: { on: tradeOn, caps: tradeCaps, reset1912: !!save.worldReset1912,
        day: project(save.worldDay, ['d'], o => ({ ns: Array.isArray(o.ns) ? o.ns.slice(0, 3).map(natural) : false })),
        outs }
    } };
  }

function daily(){const c=context(); return c ? dailyStatus(c).daily : null;}
(function(window){
window.PC_DATA = {
  1:{n:"妙蛙种子",r:45},2:{n:"妙蛙草",r:45},3:{n:"妙蛙花",r:45},4:{n:"小火龙",r:45},5:{n:"火恐龙",r:45},6:{n:"喷火龙",r:45},7:{n:"杰尼龟",r:45},8:{n:"卡咪龟",r:45},9:{n:"水箭龟",r:45},10:{n:"绿毛虫",r:255},11:{n:"铁甲蛹",r:120},12:{n:"巴大蝶",r:45},13:{n:"独角虫",r:255},14:{n:"铁壳蛹",r:120},15:{n:"大针蜂",r:45},16:{n:"波波",r:255},17:{n:"比比鸟",r:120},18:{n:"大比鸟",r:45},19:{n:"小拉达",r:255},20:{n:"拉达",r:127},21:{n:"烈雀",r:255},22:{n:"大嘴雀",r:90},23:{n:"阿柏蛇",r:255},24:{n:"阿柏怪",r:90},25:{n:"皮卡丘",r:190},26:{n:"雷丘",r:75},27:{n:"穿山鼠",r:255},28:{n:"穿山王",r:90},29:{n:"尼多兰",r:235},30:{n:"尼多娜",r:120},31:{n:"尼多后",r:45},32:{n:"尼多朗",r:235},33:{n:"尼多力诺",r:120},34:{n:"尼多王",r:45},35:{n:"皮皮",r:150},36:{n:"皮可西",r:25},37:{n:"六尾",r:190},38:{n:"九尾",r:75},39:{n:"胖丁",r:170},40:{n:"胖可丁",r:50},41:{n:"超音蝠",r:255},42:{n:"大嘴蝠",r:90},43:{n:"走路草",r:255},44:{n:"臭臭花",r:120},45:{n:"霸王花",r:45},46:{n:"派拉斯",r:190},47:{n:"派拉斯特",r:75},48:{n:"毛球",r:190},49:{n:"摩鲁蛾",r:75},50:{n:"地鼠",r:255},51:{n:"三地鼠",r:50},52:{n:"喵喵",r:255},53:{n:"猫老大",r:90},54:{n:"可达鸭",r:190},55:{n:"哥达鸭",r:75},56:{n:"猴怪",r:190},57:{n:"火暴猴",r:75},58:{n:"卡蒂狗",r:190},59:{n:"风速狗",r:75},60:{n:"蚊香蝌蚪",r:255},61:{n:"蚊香君",r:120},62:{n:"蚊香泳士",r:45},63:{n:"凯西",r:200},64:{n:"勇基拉",r:100},65:{n:"胡地",r:50},66:{n:"腕力",r:180},67:{n:"豪力",r:90},68:{n:"怪力",r:45},69:{n:"喇叭芽",r:255},70:{n:"口呆花",r:120},71:{n:"大食花",r:45},72:{n:"玛瑙水母",r:190},73:{n:"毒刺水母",r:60},74:{n:"小拳石",r:255},75:{n:"隆隆石",r:120},76:{n:"隆隆岩",r:45},77:{n:"小火马",r:190},78:{n:"烈焰马",r:60},79:{n:"呆呆兽",r:190},80:{n:"呆壳兽",r:75},81:{n:"小磁怪",r:190},82:{n:"三合一磁怪",r:60},83:{n:"大葱鸭",r:45},84:{n:"嘟嘟",r:190},85:{n:"嘟嘟利",r:45},86:{n:"小海狮",r:190},87:{n:"白海狮",r:75},88:{n:"臭泥",r:190},89:{n:"臭臭泥",r:75},90:{n:"大舌贝",r:190},91:{n:"刺甲贝",r:60},92:{n:"鬼斯",r:190},93:{n:"鬼斯通",r:90},94:{n:"耿鬼",r:45},95:{n:"大岩蛇",r:45},96:{n:"催眠貘",r:190},97:{n:"引梦貘人",r:75},98:{n:"大钳蟹",r:225},99:{n:"巨钳蟹",r:60},100:{n:"霹雳电球",r:190},101:{n:"顽皮雷弹",r:60},102:{n:"蛋蛋",r:90},103:{n:"椰蛋树",r:45},104:{n:"卡拉卡拉",r:190},105:{n:"嘎啦嘎啦",r:75},106:{n:"飞腿郎",r:45},107:{n:"快拳郎",r:45},108:{n:"大舌头",r:45},109:{n:"瓦斯弹",r:190},110:{n:"双弹瓦斯",r:60},111:{n:"独角犀牛",r:120},112:{n:"钻角犀兽",r:60},113:{n:"吉利蛋",r:30},114:{n:"蔓藤怪",r:45},115:{n:"袋兽",r:45},116:{n:"墨海马",r:225},117:{n:"海刺龙",r:75},118:{n:"角金鱼",r:225},119:{n:"金鱼王",r:60},120:{n:"海星星",r:225},121:{n:"宝石海星",r:60},122:{n:"魔墙人偶",r:45},123:{n:"飞天螳螂",r:45},124:{n:"迷唇姐",r:45},125:{n:"电击兽",r:45},126:{n:"鸭嘴火兽",r:45},127:{n:"凯罗斯",r:45},128:{n:"肯泰罗",r:45},129:{n:"鲤鱼王",r:255},130:{n:"暴鲤龙",r:45},131:{n:"拉普拉斯",r:45},132:{n:"百变怪",r:35},133:{n:"伊布",r:45},134:{n:"水伊布",r:45},135:{n:"雷伊布",r:45},136:{n:"火伊布",r:45},137:{n:"多边兽",r:45},138:{n:"菊石兽",r:45},139:{n:"多刺菊石兽",r:45},140:{n:"化石盔",r:45},141:{n:"镰刀盔",r:45},142:{n:"化石翼龙",r:45},143:{n:"卡比兽",r:25},144:{n:"急冻鸟",r:3},145:{n:"闪电鸟",r:3},146:{n:"火焰鸟",r:3},147:{n:"迷你龙",r:45},148:{n:"哈克龙",r:45},149:{n:"快龙",r:45},150:{n:"超梦",r:3},151:{n:"梦幻",r:45},
  152:{n:"菊草叶",r:45},153:{n:"月桂叶",r:45},154:{n:"大竺葵",r:45},155:{n:"火球鼠",r:45},156:{n:"火岩鼠",r:45},157:{n:"火暴兽",r:45},158:{n:"小锯鳄",r:45},159:{n:"蓝鳄",r:45},160:{n:"大力鳄",r:45},161:{n:"尾立",r:255},162:{n:"大尾立",r:90},163:{n:"咕咕",r:255},164:{n:"猫头夜鹰",r:90},165:{n:"芭瓢虫",r:255},166:{n:"安瓢虫",r:90},167:{n:"圆丝蛛",r:255},168:{n:"阿利多斯",r:90},169:{n:"叉字蝠",r:90},170:{n:"灯笼鱼",r:190},171:{n:"电灯怪",r:75},172:{n:"皮丘",r:190},173:{n:"皮宝宝",r:150},174:{n:"宝宝丁",r:170},175:{n:"波克比",r:190},176:{n:"波克基古",r:75},177:{n:"天然雀",r:190},178:{n:"天然鸟",r:75},179:{n:"咩利羊",r:235},180:{n:"茸茸羊",r:120},181:{n:"电龙",r:45},182:{n:"美丽花",r:45},183:{n:"玛力露",r:190},184:{n:"玛力露丽",r:60},185:{n:"树才怪",r:65},186:{n:"蚊香蛙皇",r:45},187:{n:"毽子草",r:255},188:{n:"毽子花",r:120},189:{n:"毽子棉",r:45},190:{n:"长尾怪手",r:45},191:{n:"向日种子",r:235},192:{n:"向日花怪",r:120},193:{n:"蜻蜻蜓",r:75},194:{n:"乌波",r:255},195:{n:"沼王",r:90},196:{n:"太阳伊布",r:45},197:{n:"月亮伊布",r:45},198:{n:"黑暗鸦",r:30},199:{n:"呆呆王",r:70},200:{n:"梦妖",r:45},201:{n:"未知图腾",r:225},202:{n:"果然翁",r:45},203:{n:"麒麟奇",r:45},204:{n:"榛果球",r:190},205:{n:"佛烈托斯",r:75},206:{n:"土龙弟弟",r:190},207:{n:"天蝎",r:60},208:{n:"大钢蛇",r:25},209:{n:"布鲁",r:190},210:{n:"布鲁皇",r:75},211:{n:"千针鱼",r:45},212:{n:"巨钳螳螂",r:25},213:{n:"壶壶",r:190},214:{n:"赫拉克罗斯",r:45},215:{n:"狃拉",r:60},216:{n:"熊宝宝",r:120},217:{n:"圈圈熊",r:60},218:{n:"熔岩虫",r:190},219:{n:"熔岩蜗牛",r:75},220:{n:"小山猪",r:225},221:{n:"长毛猪",r:75},222:{n:"太阳珊瑚",r:60},223:{n:"铁炮鱼",r:190},224:{n:"章鱼桶",r:75},225:{n:"信使鸟",r:45},226:{n:"巨翅飞鱼",r:25},227:{n:"盔甲鸟",r:25},228:{n:"戴鲁比",r:120},229:{n:"黑鲁加",r:45},230:{n:"刺龙王",r:45},231:{n:"小小象",r:120},232:{n:"顿甲",r:60},233:{n:"多边兽２型",r:45},234:{n:"惊角鹿",r:45},235:{n:"图图犬",r:45},236:{n:"无畏小子",r:180},237:{n:"战舞郎",r:45},238:{n:"迷唇娃",r:45},239:{n:"电击怪",r:45},240:{n:"鸭嘴宝宝",r:45},241:{n:"大奶罐",r:20},242:{n:"幸福蛋",r:30},243:{n:"雷公",r:3},244:{n:"炎帝",r:3},245:{n:"水君",r:3},246:{n:"幼基拉斯",r:45},247:{n:"沙基拉斯",r:45},248:{n:"班基拉斯",r:45},249:{n:"洛奇亚",r:3},250:{n:"凤王",r:3},251:{n:"时拉比",r:45},
  252:{n:"木守宫",r:45},253:{n:"森林蜥蜴",r:45},254:{n:"蜥蜴王",r:45},255:{n:"火稚鸡",r:45},256:{n:"力壮鸡",r:45},257:{n:"火焰鸡",r:45},258:{n:"水跃鱼",r:45},259:{n:"沼跃鱼",r:45},260:{n:"巨沼怪",r:45},261:{n:"土狼犬",r:255},262:{n:"大狼犬",r:127},263:{n:"蛇纹熊",r:255},264:{n:"直冲熊",r:90},265:{n:"刺尾虫",r:255},266:{n:"甲壳茧",r:120},267:{n:"狩猎凤蝶",r:45},268:{n:"盾甲茧",r:120},269:{n:"毒粉蛾",r:45},270:{n:"莲叶童子",r:255},271:{n:"莲帽小童",r:120},272:{n:"乐天河童",r:45},273:{n:"橡实果",r:255},274:{n:"长鼻叶",r:120},275:{n:"狡猾天狗",r:45},276:{n:"傲骨燕",r:200},277:{n:"大王燕",r:45},278:{n:"长翅鸥",r:190},279:{n:"大嘴鸥",r:45},280:{n:"拉鲁拉丝",r:235},281:{n:"奇鲁莉安",r:120},282:{n:"沙奈朵",r:45},283:{n:"溜溜糖球",r:200},284:{n:"雨翅蛾",r:75},285:{n:"蘑蘑菇",r:255},286:{n:"斗笠菇",r:90},287:{n:"懒人獭",r:255},288:{n:"过动猿",r:120},289:{n:"请假王",r:45},290:{n:"土居忍士",r:255},291:{n:"铁面忍者",r:120},292:{n:"脱壳忍者",r:45},293:{n:"咕妞妞",r:190},294:{n:"吼爆弹",r:120},295:{n:"爆音怪",r:45},296:{n:"幕下力士",r:180},297:{n:"铁掌力士",r:200},298:{n:"露力丽",r:150},299:{n:"朝北鼻",r:255},300:{n:"向尾喵",r:255},301:{n:"优雅猫",r:60},302:{n:"勾魂眼",r:45},303:{n:"大嘴娃",r:45},304:{n:"可可多拉",r:180},305:{n:"可多拉",r:90},306:{n:"波士可多拉",r:45},307:{n:"玛沙那",r:180},308:{n:"恰雷姆",r:90},309:{n:"落雷兽",r:200},310:{n:"雷电兽",r:45},311:{n:"正电拍拍",r:200},312:{n:"负电拍拍",r:200},313:{n:"电萤虫",r:150},314:{n:"甜甜萤",r:150},315:{n:"毒蔷薇",r:150},316:{n:"溶食兽",r:225},317:{n:"吞食兽",r:75},318:{n:"利牙鱼",r:225},319:{n:"巨牙鲨",r:60},320:{n:"吼吼鲸",r:125},321:{n:"吼鲸王",r:60},322:{n:"呆火驼",r:190},323:{n:"喷火驼",r:150},324:{n:"煤炭龟",r:90},325:{n:"跳跳猪",r:255},326:{n:"噗噗猪",r:60},327:{n:"晃晃斑",r:255},328:{n:"大颚蚁",r:200},329:{n:"超音波幼虫",r:120},330:{n:"沙漠蜻蜓",r:45},331:{n:"刺球仙人掌",r:190},332:{n:"梦歌仙人掌",r:60},333:{n:"青绵鸟",r:255},334:{n:"七夕青鸟",r:45},335:{n:"猫鼬斩",r:90},336:{n:"饭匙蛇",r:90},337:{n:"月石",r:45},338:{n:"太阳岩",r:45},339:{n:"泥泥鳅",r:190},340:{n:"鲶鱼王",r:75},341:{n:"龙虾小兵",r:205},342:{n:"铁螯龙虾",r:155},343:{n:"天秤偶",r:255},344:{n:"念力土偶",r:90},345:{n:"触手百合",r:45},346:{n:"摇篮百合",r:45},347:{n:"太古羽虫",r:45},348:{n:"太古盔甲",r:45},349:{n:"丑丑鱼",r:255},350:{n:"美纳斯",r:60},351:{n:"飘浮泡泡",r:45},352:{n:"变隐龙",r:200},353:{n:"怨影娃娃",r:225},354:{n:"诅咒娃娃",r:45},355:{n:"夜巡灵",r:190},356:{n:"彷徨夜灵",r:45},357:{n:"热带龙",r:200},358:{n:"风铃铃",r:45},359:{n:"阿勃梭鲁",r:30},360:{n:"小果然",r:125},361:{n:"雪童子",r:190},362:{n:"冰鬼护",r:75},363:{n:"海豹球",r:255},364:{n:"海魔狮",r:120},365:{n:"帝牙海狮",r:45},366:{n:"珍珠贝",r:255},367:{n:"猎斑鱼",r:60},368:{n:"樱花鱼",r:60},369:{n:"古空棘鱼",r:25},370:{n:"爱心鱼",r:255},371:{n:"宝贝龙",r:45},372:{n:"甲壳龙",r:45},373:{n:"暴飞龙",r:45},374:{n:"铁哑铃",r:3},375:{n:"金属怪",r:3},376:{n:"巨金怪",r:3},377:{n:"雷吉洛克",r:3},378:{n:"雷吉艾斯",r:3},379:{n:"雷吉斯奇鲁",r:3},380:{n:"拉帝亚斯",r:3},381:{n:"拉帝欧斯",r:3},382:{n:"盖欧卡",r:3},383:{n:"固拉多",r:3},384:{n:"烈空坐",r:3},385:{n:"基拉祈",r:3},386:{n:"代欧奇希斯",r:3},
  387:{n:"草苗龟",r:45},388:{n:"树林龟",r:45},389:{n:"土台龟",r:45},390:{n:"小火焰猴",r:45},391:{n:"猛火猴",r:45},392:{n:"烈焰猴",r:45},393:{n:"波加曼",r:45},394:{n:"波皇子",r:45},395:{n:"帝王拿波",r:45},396:{n:"姆克儿",r:255},397:{n:"姆克鸟",r:120},398:{n:"姆克鹰",r:45},399:{n:"大牙狸",r:255},400:{n:"大尾狸",r:127},401:{n:"圆法师",r:255},402:{n:"音箱蟀",r:45},403:{n:"小猫怪",r:235},404:{n:"勒克猫",r:120},405:{n:"伦琴猫",r:45},406:{n:"含羞苞",r:255},407:{n:"罗丝雷朵",r:75},408:{n:"头盖龙",r:45},409:{n:"战槌龙",r:45},410:{n:"盾甲龙",r:45},411:{n:"护城龙",r:45},412:{n:"结草儿",r:120},413:{n:"结草贵妇",r:45},414:{n:"绅士蛾",r:45},415:{n:"三蜜蜂",r:120},416:{n:"蜂女王",r:45},417:{n:"帕奇利兹",r:200},418:{n:"泳圈鼬",r:190},419:{n:"浮潜鼬",r:75},420:{n:"樱花宝",r:190},421:{n:"樱花儿",r:75},422:{n:"无壳海兔",r:190},423:{n:"海兔兽",r:75},424:{n:"双尾怪手",r:45},425:{n:"飘飘球",r:125},426:{n:"随风球",r:60},427:{n:"卷卷耳",r:190},428:{n:"长耳兔",r:60},429:{n:"梦妖魔",r:45},430:{n:"乌鸦头头",r:30},431:{n:"魅力喵",r:190},432:{n:"东施喵",r:75},433:{n:"铃铛响",r:120},434:{n:"臭鼬噗",r:225},435:{n:"坦克臭鼬",r:60},436:{n:"铜镜怪",r:255},437:{n:"青铜钟",r:90},438:{n:"盆才怪",r:255},439:{n:"魔尼尼",r:145},440:{n:"小福蛋",r:130},441:{n:"聒噪鸟",r:30},442:{n:"花岩怪",r:100},443:{n:"圆陆鲨",r:45},444:{n:"尖牙陆鲨",r:45},445:{n:"烈咬陆鲨",r:45},446:{n:"小卡比兽",r:50},447:{n:"利欧路",r:75},448:{n:"路卡利欧",r:45},449:{n:"沙河马",r:140},450:{n:"河马兽",r:60},451:{n:"钳尾蝎",r:120},452:{n:"龙王蝎",r:45},453:{n:"不良蛙",r:140},454:{n:"毒骷蛙",r:75},455:{n:"尖牙笼",r:200},456:{n:"荧光鱼",r:190},457:{n:"霓虹鱼",r:75},458:{n:"小球飞鱼",r:25},459:{n:"雪笠怪",r:120},460:{n:"暴雪王",r:60},461:{n:"玛狃拉",r:45},462:{n:"自爆磁怪",r:30},463:{n:"大舌舔",r:30},464:{n:"超甲狂犀",r:30},465:{n:"巨蔓藤",r:30},466:{n:"电击魔兽",r:30},467:{n:"鸭嘴炎兽",r:30},468:{n:"波克基斯",r:30},469:{n:"远古巨蜓",r:30},470:{n:"叶伊布",r:45},471:{n:"冰伊布",r:45},472:{n:"天蝎王",r:30},473:{n:"象牙猪",r:50},474:{n:"多边兽乙型",r:30},475:{n:"艾路雷朵",r:45},476:{n:"大朝北鼻",r:60},477:{n:"黑夜魔灵",r:45},478:{n:"雪妖女",r:75},479:{n:"洛托姆",r:45},480:{n:"由克希",r:3},481:{n:"艾姆利多",r:3},482:{n:"亚克诺姆",r:3},483:{n:"帝牙卢卡",r:3},484:{n:"帕路奇亚",r:3},485:{n:"席多蓝恩",r:3},486:{n:"雷吉奇卡斯",r:3},487:{n:"骑拉帝纳",r:3},488:{n:"克雷色利亚",r:3},489:{n:"霏欧纳",r:30},490:{n:"玛纳霏",r:3},491:{n:"达克莱伊",r:3},492:{n:"谢米",r:45},493:{n:"阿尔宙斯",r:3},
  494:{n:"比克提尼",r:3},495:{n:"藤藤蛇",r:45},496:{n:"青藤蛇",r:45},497:{n:"君主蛇",r:45},498:{n:"暖暖猪",r:45},499:{n:"炒炒猪",r:45},500:{n:"炎武王",r:45},501:{n:"水水獭",r:45},502:{n:"双刃丸",r:45},503:{n:"大剑鬼",r:45},504:{n:"探探鼠",r:255},505:{n:"步哨鼠",r:255},506:{n:"小约克",r:255},507:{n:"哈约克",r:120},508:{n:"长毛狗",r:45},509:{n:"扒手猫",r:255},510:{n:"酷豹",r:90},511:{n:"花椰猴",r:190},512:{n:"花椰猿",r:75},513:{n:"爆香猴",r:190},514:{n:"爆香猿",r:75},515:{n:"冷水猴",r:190},516:{n:"冷水猿",r:75},517:{n:"食梦梦",r:190},518:{n:"梦梦蚀",r:75},519:{n:"豆豆鸽",r:255},520:{n:"咕咕鸽",r:120},521:{n:"高傲雉鸡",r:45},522:{n:"斑斑马",r:190},523:{n:"雷电斑马",r:75},524:{n:"石丸子",r:255},525:{n:"地幔岩",r:120},526:{n:"庞岩怪",r:45},527:{n:"滚滚蝙蝠",r:190},528:{n:"心蝙蝠",r:45},529:{n:"螺钉地鼠",r:120},530:{n:"龙头地鼠",r:50},531:{n:"差不多娃娃",r:255},532:{n:"搬运小匠",r:180},533:{n:"铁骨土人",r:90},534:{n:"修建老匠",r:45},535:{n:"圆蝌蚪",r:255},536:{n:"蓝蟾蜍",r:120},537:{n:"蟾蜍王",r:45},538:{n:"投摔鬼",r:45},539:{n:"打击鬼",r:45},540:{n:"虫宝包",r:255},541:{n:"宝包茧",r:120},542:{n:"保姆虫",r:45},543:{n:"百足蜈蚣",r:255},544:{n:"车轮球",r:120},545:{n:"蜈蚣王",r:45},546:{n:"木棉球",r:190},547:{n:"风妖精",r:75},548:{n:"百合根娃娃",r:190},549:{n:"裙儿小姐",r:75},550:{n:"野蛮鲈鱼",r:25},551:{n:"黑眼鳄",r:180},552:{n:"混混鳄",r:90},553:{n:"流氓鳄",r:45},554:{n:"火红不倒翁",r:120},555:{n:"达摩狒狒",r:60},556:{n:"沙铃仙人掌",r:255},557:{n:"石居蟹",r:190},558:{n:"岩殿居蟹",r:75},559:{n:"滑滑小子",r:180},560:{n:"头巾混混",r:90},561:{n:"象征鸟",r:45},562:{n:"哭哭面具",r:190},563:{n:"迭失棺",r:90},564:{n:"原盖海龟",r:45},565:{n:"肋骨海龟",r:45},566:{n:"始祖小鸟",r:45},567:{n:"始祖大鸟",r:45},568:{n:"破破袋",r:190},569:{n:"灰尘山",r:60},570:{n:"索罗亚",r:75},571:{n:"索罗亚克",r:45},572:{n:"泡沫栗鼠",r:255},573:{n:"奇诺栗鼠",r:60},574:{n:"哥德宝宝",r:200},575:{n:"哥德小童",r:100},576:{n:"哥德小姐",r:50},577:{n:"单卵细胞球",r:200},578:{n:"双卵细胞球",r:100},579:{n:"人造细胞卵",r:50},580:{n:"鸭宝宝",r:190},581:{n:"舞天鹅",r:45},582:{n:"迷你冰",r:255},583:{n:"多多冰",r:120},584:{n:"双倍多多冰",r:45},585:{n:"四季鹿",r:190},586:{n:"萌芽鹿",r:75},587:{n:"电飞鼠",r:200},588:{n:"盖盖虫",r:200},589:{n:"骑士蜗牛",r:75},590:{n:"哎呀球菇",r:190},591:{n:"败露球菇",r:75},592:{n:"轻飘飘",r:190},593:{n:"胖嘟嘟",r:60},594:{n:"保姆曼波",r:75},595:{n:"电电虫",r:190},596:{n:"电蜘蛛",r:75},597:{n:"种子铁球",r:255},598:{n:"坚果哑铃",r:90},599:{n:"齿轮儿",r:130},600:{n:"齿轮组",r:60},601:{n:"齿轮怪",r:30},602:{n:"麻麻小鱼",r:190},603:{n:"麻麻鳗",r:60},604:{n:"麻麻鳗鱼王",r:30},605:{n:"小灰怪",r:255},606:{n:"大宇怪",r:90},607:{n:"烛光灵",r:190},608:{n:"灯火幽灵",r:90},609:{n:"水晶灯火灵",r:45},610:{n:"牙牙",r:75},611:{n:"斧牙龙",r:60},612:{n:"双斧战龙",r:45},613:{n:"喷嚏熊",r:120},614:{n:"冻原熊",r:60},615:{n:"几何雪花",r:25},616:{n:"小嘴蜗",r:200},617:{n:"敏捷虫",r:75},618:{n:"泥巴鱼",r:75},619:{n:"功夫鼬",r:180},620:{n:"师父鼬",r:45},621:{n:"赤面龙",r:45},622:{n:"泥偶小人",r:190},623:{n:"泥偶巨人",r:90},624:{n:"驹刀小兵",r:120},625:{n:"劈斩司令",r:45},626:{n:"爆炸头水牛",r:45},627:{n:"毛头小鹰",r:190},628:{n:"勇士雄鹰",r:60},629:{n:"秃鹰丫头",r:190},630:{n:"秃鹰娜",r:60},631:{n:"熔蚁兽",r:90},632:{n:"铁蚁",r:90},633:{n:"单首龙",r:45},634:{n:"双首暴龙",r:45},635:{n:"三首恶龙",r:45},636:{n:"燃烧虫",r:45},637:{n:"火神蛾",r:45},638:{n:"勾帕路翁",r:3},639:{n:"代拉基翁",r:3},640:{n:"毕力吉翁",r:3},641:{n:"龙卷云",r:3},642:{n:"雷电云",r:3},643:{n:"莱希拉姆",r:3},644:{n:"捷克罗姆",r:3},645:{n:"土地云",r:3},646:{n:"酋雷姆",r:3},647:{n:"凯路迪欧",r:3},648:{n:"美洛耶塔",r:3},649:{n:"盖诺赛克特",r:3},
  650:{n:"哈力栗",r:45},651:{n:"胖胖哈力",r:45},652:{n:"布里卡隆",r:45},653:{n:"火狐狸",r:45},654:{n:"长尾火狐",r:45},655:{n:"妖火红狐",r:45},656:{n:"呱呱泡蛙",r:45},657:{n:"呱头蛙",r:45},658:{n:"甲贺忍蛙",r:45},659:{n:"掘掘兔",r:255},660:{n:"掘地兔",r:127},661:{n:"小箭雀",r:255},662:{n:"火箭雀",r:120},663:{n:"烈箭鹰",r:45},664:{n:"粉蝶虫",r:255},665:{n:"粉蝶蛹",r:120},666:{n:"彩粉蝶",r:45},667:{n:"小狮狮",r:220},668:{n:"火炎狮",r:65},669:{n:"花蓓蓓",r:225},670:{n:"花叶蒂",r:120},671:{n:"花洁夫人",r:45},672:{n:"坐骑小羊",r:200},673:{n:"坐骑山羊",r:100},674:{n:"顽皮熊猫",r:220},675:{n:"流氓熊猫",r:65},676:{n:"多丽米亚",r:160},677:{n:"妙喵",r:190},678:{n:"超能妙喵",r:75},679:{n:"独剑鞘",r:180},680:{n:"双剑鞘",r:90},681:{n:"坚盾剑怪",r:45},682:{n:"粉香香",r:200},683:{n:"芳香精",r:60},684:{n:"绵绵泡芙",r:200},685:{n:"胖甜妮",r:60},686:{n:"好啦鱿",r:190},687:{n:"乌贼王",r:80},688:{n:"龟脚脚",r:190},689:{n:"龟足巨铠",r:60},690:{n:"垃垃藻",r:190},691:{n:"毒藻龙",r:55},692:{n:"铁臂枪虾",r:225},693:{n:"钢炮臂虾",r:55},694:{n:"伞电蜥",r:190},695:{n:"光电伞蜥",r:75},696:{n:"宝宝暴龙",r:45},697:{n:"怪颚龙",r:45},698:{n:"冰雪龙",r:45},699:{n:"冰雪巨龙",r:45},700:{n:"仙子伊布",r:45},701:{n:"摔角鹰人",r:100},702:{n:"咚咚鼠",r:180},703:{n:"小碎钻",r:60},704:{n:"黏黏宝",r:35},705:{n:"黏美儿",r:35},706:{n:"黏美龙",r:45},707:{n:"钥圈儿",r:75},708:{n:"小木灵",r:120},709:{n:"朽木妖",r:60},710:{n:"南瓜精",r:120},711:{n:"南瓜怪人",r:60},712:{n:"冰宝",r:190},713:{n:"冰岩怪",r:55},714:{n:"嗡蝠",r:190},715:{n:"音波龙",r:45},716:{n:"哲尔尼亚斯",r:45},717:{n:"伊裴尔塔尔",r:45},718:{n:"基格尔德",r:3},719:{n:"蒂安希",r:3},720:{n:"胡帕",r:3},721:{n:"波尔凯尼恩",r:3}
};

/* 游戏内部特殊形态使用独立 ID；展示数据继承基础形态的捕获率。 */
(function (root) {
  const forms = {};
  const add = (id, base, name, evolvesTo) => {
    forms[id] = { base: base, name: name, evolvesTo: evolvesTo || [] };
  };

  'BCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((letter, index) => {
    add(20101 + index, 201, `未知图腾（${letter}）`);
  });
  add(20126, 201, '未知图腾（！）');
  add(20127, 201, '未知图腾（？）');

  add(42101, 421, '樱花儿（晴天形态）');
  add(42201, 422, '无壳海兔（东海形态）', [42301]);
  add(42301, 423, '海兔兽（东海形态）');

  add(47901, 479, '加热洛托姆');
  add(47902, 479, '清洗洛托姆');
  add(47903, 479, '结冰洛托姆');
  add(47904, 479, '旋转洛托姆');
  add(47905, 479, '切割洛托姆');

  add(55001, 550, '野蛮鲈鱼（蓝条纹）');
  add(55501, 555, '达摩狒狒（达摩模式）');

  [
    [1, '夏天'],
    [2, '秋天'],
    [3, '冬天']
  ].forEach(([suffix, season]) => {
    add(58500 + suffix, 585, `四季鹿（${season}的样子）`, [58600 + suffix]);
    add(58600 + suffix, 586, `萌芽鹿（${season}的样子）`);
  });

  [
    [1, '黄花'],
    [2, '橙花'],
    [3, '蓝花'],
    [4, '白花']
  ].forEach(([suffix, color]) => {
    add(66900 + suffix, 669, `花蓓蓓（${color}）`, [67000 + suffix]);
    add(67000 + suffix, 670, `花叶蒂（${color}）`, [67100 + suffix]);
    add(67100 + suffix, 671, `花洁夫人（${color}）`);
  });

  [
    [1, '小尺寸'],
    [2, '大尺寸'],
    [3, '特大尺寸']
  ].forEach(([suffix, size]) => {
    add(71000 + suffix, 710, `南瓜精（${size}）`, [71100 + suffix]);
    add(71100 + suffix, 711, `南瓜怪人（${size}）`);
  });

  root.PC_FORM_DATA = forms;
  Object.keys(forms).forEach(id => {
    const form = forms[id];
    const base = root.PC_DATA[form.base];
    if (base) root.PC_DATA[id] = { n: form.name, r: base.r, b: form.base };
  });
})(window);

window.PC_CATCH={"ch":[{"n":"Badge Roche","g":"kanto","b":"","lv":null,"st":[["gift","Labo du Prof. Chen","town",0,[]],["route","Route 1","prairie",3,["kanto-route-1-area"]],["heal","Jadielle","town",0,[]],["route","Route 2","prairie",2,["kanto-route-2-south-towards-viridian-city"]],["route","Forêt de Jade","forest",4,["viridian-forest-area"]],["heal","Argenta","town",0,[]],["find","Musée d'Argenta","town",0,[]],["gym","Arène d'Argenta","gym-rock",0,[]]]},{"n":"Badge Cascade","g":"kanto","b":"","lv":null,"st":[["route","Route 3","mountain",2,["kanto-route-3-area"]],["gift","Centre Pokémon (Route 4)","town",0,[]],["route","Mont Sélénite","cave",4,["mt-moon-1f","mt-moon-b1f","mt-moon-b2f"]],["gift","Mont Sélénite","cave",0,[]],["route","Route 4","prairie",3,["kanto-route-4-area"]],["heal","Azuria","town",0,[]],["route","Pont Pépite","lake",4,["kanto-route-24-area","kanto-route-25-area"]],["heal","Azuria","town",0,[]],["gym","Arène d'Azuria","gym-water",0,[]]]},{"n":"Badge Foudre","g":"kanto","b":"","lv":null,"st":[["route","Route 5","prairie",3,["kanto-route-5-area"]],["route","Route 6","prairie",3,["kanto-route-6-area"]],["heal","Carmin sur Mer","pier",0,[]],["route","Océane","pier",0,["kanto-route-6-area"]],["route","Route 11","prairie",4,["kanto-route-11-area"]],["route","Grotte Taupiqueur","cave",4,["digletts-cave-area"]],["heal","Carmin sur Mer","pier",0,[]],["gym","Arène de Carmin","gym-electric",0,[]]]},{"n":"Badge Prisme","g":"kanto","b":"","lv":null,"st":[["route","Route 9","mountain",2,["kanto-route-9-area"]],["route","Route 10","mountain",2,["kanto-route-10-area"]],["route","Grotte","cave",4,["rock-tunnel-b1f","rock-tunnel-b2f"]],["heal","Lavanville","town",0,[]],["route","Route 8","prairie",3,["kanto-route-8-area"]],["route","Route 7","prairie",2,["kanto-route-7-area"]],["heal","Céladopole","town",0,[]],["gift","Manoir Céladon","town",0,[]],["gym","Arène de Céladopole","gym-grass",0,[]]]},{"n":"Badge Âme","g":"kanto","b":"","lv":null,"st":[["route","Tour Pokémon","cave",4,["pokemon-tower-3f","pokemon-tower-4f","pokemon-tower-5f","pokemon-tower-6f","pokemon-tower-7f"]],["static","Tour Pokémon","cave",0,[]],["heal","Lavanville","town",0,[]],["static","Route 12","lake",0,[]],["route","Route 12-13","lake",3,["kanto-route-12-area","kanto-route-13-area"]],["route","Route 14-15","prairie",3,["kanto-route-14-area","kanto-route-15-area"]],["heal","Parmanie","town",0,[]],["route","Parc Safari","forest",5,["kanto-safari-zone-middle","kanto-safari-zone-area-1-east","kanto-safari-zone-area-2-north","kanto-safari-zone-area-3-west"]],["heal","Parmanie","town",0,[]],["gym","Arène de Parmanie","gym-poison",0,[]]]},{"n":"Badge Marais","g":"kanto","b":"","lv":null,"st":[["route","Piste Cyclable","pier",4,["kanto-route-16-area","kanto-route-17-area","kanto-route-18-area"]],["heal","Céladopole","town",0,[]],["route","Repaire Rocket","cave",0,["kanto-route-7-area","kanto-route-8-area"]],["unlock","Repaire Rocket","cave",0,[]],["route","Routes 7-8","prairie",4,["kanto-route-7-area","kanto-route-8-area"]],["heal","Safrania","town",0,[]],["gift","Dojo de Safrania","town",0,[]],["route","Sylphe SARL","town",0,["saffron-city-silph-co-7f"]],["find","Sylphe SARL 7e","town",0,[]],["heal","Safrania","town",0,[]],["gym","Arène de Safrania","gym-psychic",0,[]]]},{"n":"Badge Volcan","g":"kanto","b":"","lv":null,"st":[["route","Routes 19-20","pier",2,["kanto-sea-route-19-area","kanto-sea-route-20-area"]],["route","Centrale","cave",2,["kanto-power-plant-area"]],["heal","Centrale","cave",0,[]],["route","Îles Écume","cave",3,["seafoam-islands-1f","seafoam-islands-b1f","seafoam-islands-b2f","seafoam-islands-b3f","seafoam-islands-b4f"]],["heal","Cramois'Île","beach",0,[]],["trade","Labo de Cramois'Île","beach",0,[]],["route","Manoir Pokémon","cave",3,["pokemon-mansion-1f","pokemon-mansion-2f","pokemon-mansion-3f","pokemon-mansion-b1f"]],["heal","Cramois'Île","beach",0,[]],["gym","Arène de Cramois'Île","gym-fire",0,[]]]},{"n":"Badge Terre","g":"kanto","b":"","lv":null,"st":[["route","Route 21","pier",3,["kanto-sea-route-21-area"]],["heal","Bourg Palette","town",0,[]],["route","Route 1","prairie",3,["kanto-route-1-area"]],["route","Forêt de Jade","forest",3,["viridian-forest-area"]],["heal","Jadielle","town",0,[]],["route","Route 22","prairie",3,["kanto-route-22-area"]],["heal","Jadielle","town",0,[]],["gym","Arène de Jadielle","gym-ground",0,[]]]},{"n":"Route Victoire","g":"kanto","b":"","lv":null,"st":[["route","Route 23","mountain",3,["kanto-route-23-area"]],["heal","Route Victoire","cave",0,[]],["route","Route Victoire","cave",3,["kanto-victory-road-2-1f","kanto-victory-road-2-2f","kanto-victory-road-2-3f"]],["heal","Route Victoire","cave",0,[]],["gym","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Olga","g":"kanto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-water",0,["seafoam-islands-1f","seafoam-islands-b1f","seafoam-islands-b2f","seafoam-islands-b3f","seafoam-islands-b4f"]],["gym","Salle 4","gym-water",0,[]]]},{"n":"Conseil 4 : Aldo","g":"kanto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-rock",0,["digletts-cave-area","kanto-victory-road-2-1f","kanto-victory-road-2-2f","kanto-victory-road-2-3f"]],["gym","Salle 4","gym-rock",0,[]]]},{"n":"Conseil 4 : Agatha","g":"kanto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-poison",0,["pokemon-tower-3f","pokemon-tower-4f","pokemon-tower-5f","pokemon-tower-6f","pokemon-tower-7f","pokemon-mansion-1f","pokemon-mansion-b1f"]],["gym","Salle 4","gym-poison",0,[]]]},{"n":"Conseil 4 : Peter","g":"kanto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-psychic",0,["kanto-safari-zone-middle","kanto-safari-zone-area-1-east","kanto-safari-zone-area-2-north","kanto-safari-zone-area-3-west","kanto-sea-route-19-area","kanto-sea-route-20-area"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Maître de la Ligue","g":"kanto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-psychic",0,["kanto-route-22-area","kanto-route-23-area","kanto-victory-road-2-3f"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Badge Zéphyr","g":"johto","b":"","lv":null,"st":[["gift","Labo du Prof. Orme","town",0,[]],["heal","Bourg Geon","town",0,[]],["route","Route 29","prairie",3,["gsc:johto-route-29-area"]],["heal","Ville Griotte","town",0,[]],["route","Routes 30-31","prairie",5,["gsc:johto-route-30-area","gsc:johto-route-31-area"]],["heal","Mauville","town",0,[]],["egg","Assistant du Prof. Orme","town",0,[]],["route","Tour Chétiflor","cave",3,["gsc:sprout-tower-2f","gsc:sprout-tower-3f"]],["heal","Mauville","town",0,[]],["gym","Arène de Mauville","gym-flying",0,[]]]},{"n":"Badge Essaim","g":"johto","b":"","lv":null,"st":[["route","Route 32","prairie",3,["gsc:johto-route-32-area"]],["route","Ruines d'Alpha","cave",4,[]],["route","Caves Jumelles","cave",4,["gsc:union-cave-1f","gsc:union-cave-b1f"]],["route","Route 33","prairie",2,["gsc:johto-route-33-area"]],["heal","Écorcia","town",0,[]],["route","Puits Ramoloss","cave",3,["gsc:slowpoke-well-1f","gsc:slowpoke-well-b1f"]],["find","Puits Ramoloss","cave",0,[]],["heal","Écorcia","town",0,[]],["gym","Arène d'Écorcia","gym-bug",0,[]]]},{"n":"Badge Plaine","g":"johto","b":"","lv":null,"st":[["route","Bois aux Chênes","forest",4,["gsc:ilex-forest-area"]],["route","Route 34","prairie",3,["gsc:johto-route-34-area"]],["egg","Pension de la Route 34","town",0,[]],["heal","Doublonville","town",0,[]],["gift","Maison de Léo","town",0,[]],["find","Doublonville","town",0,[]],["route","Route 35","prairie",4,["gsc:johto-route-35-area"]],["heal","Doublonville","town",0,[]],["gym","Arène de Doublonville","gym-normal",0,[]]]},{"n":"Badge Brume","g":"johto","b":"","lv":null,"st":[["route","Parc Naturel","forest",4,["gsc:national-park-area"]],["find","Parc Naturel","forest",0,[]],["static","Route 36","forest",0,[]],["route","Route 36","prairie",2,["gsc:johto-route-36-area"]],["route","Route 37","prairie",3,["gsc:johto-route-37-area"]],["heal","Rosalia","town",0,[]],["route","Tour Cendrée","cave",4,["gsc:burned-tower-1f","gsc:burned-tower-b1f"]],["trainer","Théâtre de Rosalia","town",0,[]],["trainer","Théâtre de Rosalia","town",0,[]],["trainer","Théâtre de Rosalia","town",0,[]],["trainer","Théâtre de Rosalia","town",0,[]],["trainer","Théâtre de Rosalia","town",0,[]],["heal","Rosalia","town",0,[]],["gym","Arène de Rosalia","gym-ghost",0,[]]]},{"n":"Badge Choc","g":"johto","b":"","lv":null,"st":[["route","Route 38","prairie",4,["gsc:johto-route-38-area"]],["route","Route 39","prairie",4,["gsc:johto-route-39-area"]],["heal","Oliville","pier",0,[]],["route","Routes 40-41","pier",4,["gsc:johto-sea-route-40-area","gsc:johto-sea-route-41-area"]],["heal","Irisia","beach",0,[]],["gift","Maison d'Irisia","beach",0,[]],["gym","Arène d'Irisia","gym-fighting",0,[]]]},{"n":"Badge Minéral","g":"johto","b":"","lv":null,"st":[["route","Îles Tourbillon","cave",4,["gsc:whirl-islands-1f","gsc:whirl-islands-b1f","gsc:whirl-islands-b2f","gsc:whirl-islands-b3f"]],["heal","Oliville","pier",0,[]],["route","Route 39","prairie",4,["gsc:johto-route-39-area"]],["route","Phare d'Oliville","town",3,[]],["find","Phare d'Oliville","town",0,[]],["heal","Oliville","pier",0,[]],["gym","Arène d'Oliville","gym-steel",0,[]]]},{"n":"Lac Colère","g":"johto","b":"","lv":null,"st":[["route","Route 42","mountain",3,["gsc:johto-route-42-area"]],["heal","Mont Creuset","cave",0,[]],["route","Mont Creuset","cave",4,["gsc:mt-mortar-1f","gsc:mt-mortar-b1f","gsc:mt-mortar-lower-cave","gsc:mt-mortar-upper-cave"]],["find","Mont Creuset","cave",0,[]],["gift","Mont Creuset","cave",0,[]],["heal","Acajou","town",0,[]],["route","Route 43","prairie",3,["gsc:johto-route-43-area"]],["heal","Lac Colère","lake",0,[]],["route","Lac Colère","lake",3,["gsc:lake-of-rage-area"]],["static","Lac Colère","lake",0,[]]]},{"n":"Badge Glacier","g":"johto","b":"","lv":null,"st":[["route","Route 43","prairie",4,["gsc:johto-route-43-area"]],["heal","Acajou","town",0,[]],["route","Repaire Rocket","cave",3,["gsc:team-rocket-hq-area"]],["route","Repaire Rocket B2","cave",3,["gsc:team-rocket-hq-area"]],["static","Repaire Rocket","cave",0,[]],["heal","Acajou","town",0,[]],["gym","Arène d'Acajou","gym-ice",0,[]]]},{"n":"Tour Radio","g":"johto","b":"","lv":null,"st":[["route","Doublonville","town",3,[]],["route","Sous-sol","cave",3,[]],["route","Tour Radio","town",3,[]],["heal","Doublonville","town",0,[]],["gym","Tour Radio 5F","town",0,[]]]},{"n":"Badge Lever","g":"johto","b":"","lv":null,"st":[["route","Route 44","mountain",3,["gsc:johto-route-44-area"]],["route","Route de Glace","cave",3,["gsc:ice-path-1f","gsc:ice-path-b1f","gsc:ice-path-b2f","gsc:ice-path-b3f"]],["heal","Ébènelle","town",0,[]],["route","Routes 45-46","mountain",3,["gsc:johto-route-45-area","gsc:johto-route-46-area"]],["route","Antre du Dragon","lake",3,["gsc:dragons-den-area"]],["gift","Antre du Dragon","lake",0,[]],["heal","Ébènelle","town",0,[]],["gym","Arène d'Ébènelle","gym-dragon",0,[]]]},{"n":"Route Victoire","g":"johto","b":"","lv":null,"st":[["route","Route 26","mountain",3,["gsc:kanto-route-26-area"]],["route","Route 27","mountain",3,["gsc:kanto-route-27-area"]],["heal","Route Victoire","cave",0,[]],["route","Route Victoire","cave",4,["gsc:kanto-victory-road-1-1f","gsc:kanto-victory-road-1-2f","gsc:kanto-victory-road-1-3f"]],["heal","Route Victoire","cave",0,[]],["gym","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Clément","g":"johto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-psychic",0,["gsc:ruins-of-alph-outside","gsc:johto-route-36-area","gsc:johto-route-37-area"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Conseil 4 : Koga","g":"johto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-poison",0,["gsc:johto-route-43-area","gsc:ilex-forest-area","gsc:johto-route-34-area"]],["gym","Salle 4","gym-poison",0,[]]]},{"n":"Conseil 4 : Aldo","g":"johto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-rock",0,["gsc:mt-mortar-1f","gsc:union-cave-1f","gsc:johto-route-42-area"]],["gym","Salle 4","gym-rock",0,[]]]},{"n":"Conseil 4 : Marion","g":"johto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-ghost",0,["gsc:burned-tower-1f","gsc:johto-route-37-area","gsc:ilex-forest-area"]],["gym","Salle 4","gym-ghost",0,[]]]},{"n":"Maître de la Ligue","g":"johto","b":"","lv":null,"st":[["heal","Plateau Indigo","mountain",0,[]],["route","Salle","gym-psychic",0,["gsc:dragons-den-area","gsc:ice-path-1f","gsc:kanto-victory-road-1-1f"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Mont Argenté","g":"johto","b":"","lv":[90,99],"st":[["gift","Labo du Prof. Chen","town",0,[]],["route","Route 22","prairie",3,["gsc:kanto-route-22-area"]],["route","Route 28","mountain",4,["gsc:kanto-route-28-area"]],["heal","Mont Argenté","cave",0,[]],["route","Mont Argenté","cave",5,["gsc:mt-silver-outside","gsc:mt-silver-1f","gsc:mt-silver-2f"]],["route","Sommet","mountain",3,["gsc:mt-silver-top"]],["gym","Sommet du Mont Argenté","mountain",0,[]]]},{"n":"Badge Roche (Hoenn)","g":"hoenn","b":"","lv":null,"st":[["gift","Labo du Prof. Seko","town",0,[]],["heal","Bourg-en-Vol","town",0,[]],["route","Route 101","prairie",3,["rse:hoenn-route-101-area"]],["heal","Rosyères","town",0,[]],["route","Routes 102-103","prairie",5,["rse:hoenn-route-102-area","rse:hoenn-route-103-area"]],["heal","Clémenti-Ville","town",0,[]],["route","Route 104","beach",3,["rse:hoenn-route-104-area"]],["route","Bois Clémenti","forest",4,["rse:petalburg-woods-area"]],["heal","Mérouville","town",0,[]],["gym","Arène de Mérouville","gym-rock",0,[]]]},{"n":"Badge Poing","g":"hoenn","b":"","lv":null,"st":[["route","Route 116","prairie",3,["rse:hoenn-route-116-area"]],["route","Tunnel Mérazon","cave",3,["rse:rusturf-tunnel-area"]],["route","Routes 105-106","pier",3,["rse:hoenn-route-105-area","rse:hoenn-route-106-area"]],["heal","Myokara","beach",0,[]],["route","Grotte Granite","cave",4,["rse:granite-cave-1f","rse:granite-cave-1fsmall-room","rse:granite-cave-b1f","rse:granite-cave-b2f"]],["heal","Myokara","beach",0,[]],["gym","Arène de Myokara","gym-fighting",0,[]]]},{"n":"Badge Dynamo","g":"hoenn","b":"","lv":null,"st":[["route","Routes 107-108","pier",3,["rse:hoenn-route-107-area","rse:hoenn-route-108-area"]],["route","Épave","cave",3,["rse:abandoned-ship-area"]],["route","Route 109","beach",3,["rse:hoenn-route-109-area"]],["heal","Poivressel","pier",0,[]],["trainer","Musée Océanographique","town",0,[]],["route","Route 110","prairie",4,["rse:hoenn-route-110-area"]],["heal","Lavandia","town",0,[]],["gym","Arène de Lavandia","gym-electric",0,[]]]},{"n":"Badge Chaleur","g":"hoenn","b":"","lv":null,"st":[["route","Route 117","prairie",3,["rse:hoenn-route-117-area"]],["heal","Vergazon","town",0,[]],["route","Route 112","mountain",3,["rse:hoenn-route-112-area"]],["route","Chemin Ardent","cave",4,["rse:fiery-path-area"]],["route","Route 113","mountain",3,["rse:hoenn-route-113-area"]],["heal","Autéquia","town",0,[]],["route","Sentier Sinuroc","mountain",3,["rse:jagged-pass-area"]],["heal","Vermilava","town",0,[]],["gym","Arène de Vermilava","gym-fire",0,[]]]},{"n":"Mont Chimnée","g":"hoenn","b":"","lv":null,"st":[["route","Route 114","mountain",3,["rse:hoenn-route-114-area"]],["route","Chutes Météore","cave",4,["rse:meteor-falls-area","rse:meteor-falls-b1f"]],["heal","Autéquia","town",0,[]],["route","Mont Chimnée","mountain",0,[]],["gym","Mont Chimnée","mountain",0,[]]]},{"n":"Badge Balance","g":"hoenn","b":"","lv":null,"st":[["route","Désert de la Route 111","mountain",4,["rse:hoenn-route-111-area"]],["route","Tour Mirage","mountain",3,["rse:mirage-tower-area"]],["gift","Tour Mirage","mountain",0,[]],["heal","Lavandia","town",0,[]],["route","New Lavandia","cave",3,["rse:new-mauville-entrance","rse:new-mauville-area"]],["route","Tunnel Mérazon","cave",3,["rse:rusturf-tunnel-area"]],["heal","Mérouville","town",0,[]],["trade","Devon SARL","town",0,[]],["route","Route 104","beach",3,["rse:hoenn-route-104-area"]],["heal","Clémenti-Ville","town",0,[]],["gym","Arène de Clémenti-Ville","gym-normal",0,[]]]},{"n":"Badge Plume","g":"hoenn","b":"","lv":null,"st":[["route","Route 118","lake",3,["rse:hoenn-route-118-area"]],["route","Route 123","prairie",3,["rse:hoenn-route-123-area"]],["route","Route 119","forest",4,["rse:hoenn-route-119-area"]],["route","Institut Météo","town",0,[]],["gift","Institut Météo","town",0,[]],["unlock","Route 120","forest",0,[]],["route","Route 120","forest",4,["rse:hoenn-route-120-area"]],["heal","Cimetronelle","forest",0,[]],["gym","Arène de Cimetronelle","gym-flying",0,[]]]},{"n":"Mont Mémoria","g":"hoenn","b":"","lv":null,"st":[["route","Route 121","prairie",3,["rse:hoenn-route-121-area"]],["route","Parc Safari","prairie",4,["rse:hoenn-safari-zone-se","rse:hoenn-safari-zone-sw","rse:hoenn-safari-zone-neacro-bike-area","rse:hoenn-safari-zone-nwmach-bike-area"]],["heal","Nénucrique","beach",0,[]],["route","Route 122","pier",3,["rse:hoenn-route-122-area"]],["route","Mont Mémoria","cave",4,["rse:mt-pyre-1f","rse:mt-pyre-2f","rse:mt-pyre-3f","rse:mt-pyre-4f","rse:mt-pyre-5f","rse:mt-pyre-6f"]],["route","Sommet du Mont Mémoria","mountain",3,["rse:mt-pyre-outside","rse:mt-pyre-summit"]],["route","Planque Aqua","cave",2,["rse:team-aqua-hideout-area"]],["heal","Nénucrique","beach",0,[]],["gym","Planque Aqua","cave",0,[]]]},{"n":"Badge Esprit","g":"hoenn","b":"","lv":null,"st":[["route","Route 124","pier",5,["rse:hoenn-route-124-area"]],["heal","Algatia","beach",0,[]],["gift","Maison de Pierre Rochard","town",0,[]],["route","Route 125","beach",4,["rse:hoenn-route-125-area"]],["route","Grotte Tréfonds","cave",5,["rse:shoal-cave-high-tide","rse:shoal-cave-low-tide"]],["route","Salle de glace","cave",4,["rse:shoal-cave-b1f","rse:shoal-cave-b2f","rse:shoal-cave-b3f"]],["route","Centre Spatial","town",0,[]],["heal","Algatia","beach",0,[]],["gym","Arène d'Algatia","gym-psychic",0,[]]]},{"n":"La crise","g":"hoenn","b":"","lv":null,"st":[["route","Planque Magma","cave",3,["rse:magma-hideout-area"]],["trainer","Planque Magma","cave",0,[]],["route","Route 128","pier",4,["rse:hoenn-route-128-area"]],["route","Fonds marins","cave",3,["rse:hoenn-route-124-underwater","rse:hoenn-route-126-underwater"]],["route","Caverne Fondmer","cave",3,["rse:seafloor-cavern-area"]],["heal","Algatia","beach",0,[]],["gym","Caverne Fondmer","cave",0,[]]]},{"n":"Badge Pluie","g":"hoenn","b":"","lv":null,"st":[["route","Route 126","pier",3,["rse:hoenn-route-126-area"]],["route","Grotte Origine","cave",3,["rse:cave-of-origin-entrance","rse:cave-of-origin-1f","rse:cave-of-origin-b1f","rse:cave-of-origin-b2f","rse:cave-of-origin-b3f","rse:cave-of-origin-b4f"]],["route","Route 127","pier",3,["rse:hoenn-route-127-area"]],["route","Routes 129-131","pier",4,["rse:hoenn-route-129-area","rse:hoenn-route-130-area","rse:hoenn-route-131-area"]],["heal","Pacifiville","pier",0,[]],["route","Routes 132-134","pier",4,["rse:hoenn-route-132-area","rse:hoenn-route-133-area","rse:hoenn-route-134-area"]],["heal","Atalanopolis","town",0,[]],["gym","Arène d'Atalanopolis","gym-water",0,[]]]},{"n":"Route Victoire","g":"hoenn","b":"","lv":null,"st":[["route","Éternara","beach",4,["rse:ever-grande-city-area"]],["heal","Éternara","town",0,[]],["route","Route Victoire","cave",6,["rse:hoenn-victory-road-1f","rse:hoenn-victory-road-b1f","rse:hoenn-victory-road-b2f"]],["heal","Route Victoire","cave",0,[]],["gym","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Damien","g":"hoenn","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-psychic",0,["rse:hoenn-route-120-area","rse:hoenn-route-119-area","rse:petalburg-woods-area"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Conseil 4 : Spectra","g":"hoenn","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-ghost",0,["rse:mt-pyre-1f","rse:mt-pyre-6f","rse:mt-pyre-summit"]],["gym","Salle 4","gym-ghost",0,[]]]},{"n":"Conseil 4 : Glacia","g":"hoenn","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-ice",0,["rse:shoal-cave-low-tide","rse:shoal-cave-b3f","rse:hoenn-route-125-area"]],["gym","Salle 4","gym-ice",0,[]]]},{"n":"Conseil 4 : Aragon","g":"hoenn","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-dragon",0,["rse:meteor-falls-back","rse:hoenn-victory-road-b2f","rse:hoenn-route-114-area"]],["gym","Salle 4","gym-dragon",0,[]]]},{"n":"Maître de la Ligue","g":"hoenn","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-steel",0,["rse:granite-cave-b2f","rse:hoenn-victory-road-1f","rse:desert-ruins-area"]],["gym","Salle 4","gym-steel",0,[]]]},{"n":"Badge Charbon","g":"sinnoh","b":"","lv":null,"st":[["gift","Lac Vérité","lake",0,[]],["heal","Bonaugure","town",0,[]],["route","Route 201","prairie",3,["dppt:sinnoh-route-201-area"]],["trainer","Route 201","prairie",0,[]],["route","Lac Vérité","lake",3,["dppt:lake-verity-before-galactic-intervention"]],["heal","Littorella","beach",0,[]],["route","Route 202","prairie",4,["dppt:sinnoh-route-202-area"]],["heal","Féli-Cité","town",0,[]],["route","Route 203","prairie",3,["dppt:sinnoh-route-203-area"]],["route","Entrée de Charbourg","cave",3,["dppt:oreburgh-gate-1f"]],["heal","Charbourg","town",0,[]],["route","Mine de Charbourg","cave",3,["dppt:oreburgh-mine-1f","dppt:oreburgh-mine-b1f"]],["gift","Musée Minier de Charbourg","town",0,[]],["trade","Musée Minier de Charbourg","town",0,[]],["gym","Arène de Charbourg","gym-rock",0,[]]]},{"n":"Badge Forêt","g":"sinnoh","b":"","lv":null,"st":[["route","Route 204","prairie",3,["dppt:sinnoh-route-204-south-towards-jubilife-city","dppt:sinnoh-route-204-north-towards-floaroma-town"]],["heal","Floraville","town",0,[]],["route","Pré de Floraville","prairie",3,["dppt:floaroma-meadow-area"]],["route","Route 205 (sud)","prairie",3,["dppt:sinnoh-route-205-south-towards-floaroma-town"]],["route","Les Éoliennes","prairie",3,["dppt:valley-windworks-area"]],["static","Les Éoliennes","prairie",0,[]],["trainer","Les Éoliennes","prairie",0,[]],["route","Forêt Vestigion","forest",4,["dppt:eterna-forest-area"]],["route","Vieux Château","cave",3,["dppt:old-chateau-entrance","dppt:old-chateau-dining-room","dppt:old-chateau-2f"]],["static","Télé du Vieux Château","cave",0,[]],["route","Route 205 (est)","lake",3,["dppt:sinnoh-route-205-east-towards-eterna-city"]],["heal","Vestigion","town",0,[]],["route","Bâtiment Galaxie de Vestigion","town",0,[]],["trainer","Bâtiment Galaxie de Vestigion","town",0,[]],["egg","Vestigion","town",0,[]],["gym","Arène de Vestigion","gym-grass",0,[]]]},{"n":"Badge Fantôme","g":"sinnoh","b":"","lv":null,"st":[["route","Route 206","mountain",3,["dppt:sinnoh-route-206-area"]],["route","Grotte Revêche","cave",3,["dppt:wayward-cave-1f","dppt:wayward-cave-b1f"]],["route","Route 207","mountain",3,["dppt:sinnoh-route-207-area"]],["route","Mont Couronné","cave",4,["dppt:mt-coronet-1f-route-207","dppt:mt-coronet-b1f"]],["route","Route 208","prairie",3,["dppt:sinnoh-route-208-area"]],["heal","Unionpolis","town",0,[]],["gift","Unionpolis","town",0,[]],["route","Square Paisible","town",2,[]],["trainer","Square Paisible","town",0,[]],["gym","Arène d'Unionpolis","gym-ghost",0,[]]]},{"n":"Badge Pavé","g":"sinnoh","b":"","lv":null,"st":[["route","Route 209","prairie",3,["dppt:sinnoh-route-209-area"]],["route","Tour Perdue","cave",3,["dppt:lost-tower-1f","dppt:lost-tower-2f","dppt:lost-tower-3f","dppt:lost-tower-4f","dppt:lost-tower-5f"]],["static","Tour Sacrée","prairie",0,[]],["heal","Bonville","town",0,[]],["route","Ruines de Bonville","cave",3,["dppt:solaceon-ruins-1f","dppt:solaceon-ruins-2f","dppt:solaceon-ruins-b1f-a","dppt:solaceon-ruins-b2f-a","dppt:solaceon-ruins-b3f-a","dppt:solaceon-ruins-b4f-a","dppt:solaceon-ruins-b5f"]],["route","Route 210 (sud)","prairie",3,["dppt:sinnoh-route-210-south-towards-solaceon-town"]],["route","Route 215","prairie",3,["dppt:sinnoh-route-215-area"]],["heal","Voilaroc","town",0,[]],["gift","Voilaroc","town",0,[]],["gym","Arène de Voilaroc","gym-fighting",0,[]]]},{"n":"Badge Palustre","g":"sinnoh","b":"","lv":null,"st":[["route","Hangar Galaxie","town",0,[]],["route","Route 214","prairie",3,["dppt:sinnoh-route-214-area"]],["route","Tunnel du Ruinemaniac","cave",3,["dppt:ruin-maniac-cave-0-9-different-unown-caught"]],["heal","Hôtel Grand Lac","beach",0,[]],["route","Rive du Lac Courage","lake",3,["dppt:valor-lakefront-area"]],["route","Route 213","beach",3,["dppt:sinnoh-route-213-area"]],["static","Route 213","beach",0,[]],["heal","Verchamps","town",0,[]],["route","Grand Marais","lake",4,["dppt:great-marsh-area-1","dppt:great-marsh-area-2","dppt:great-marsh-area-3","dppt:great-marsh-area-4","dppt:great-marsh-area-5","dppt:great-marsh-area-6"]],["route","Route 212 (sud)","lake",3,["dppt:sinnoh-route-212-east-towards-pastoria-city"]],["route","Jardin Trophée","prairie",3,["dppt:trophy-garden-area"]],["static","Jardin Trophée","prairie",0,[]],["route","Route 212 (nord)","prairie",3,["dppt:sinnoh-route-212-north-towards-hearthome-city"]],["heal","Verchamps","town",0,[]],["gym","Arène de Verchamps","gym-water",0,[]]]},{"n":"Badge Mine","g":"sinnoh","b":"","lv":null,"st":[["route","Route 210 (nord)","mountain",3,["dppt:sinnoh-route-210-west-towards-celestic-town"]],["heal","Célestia","town",0,[]],["route","Route 211","mountain",3,["dppt:sinnoh-route-211-east-towards-celestic-town","dppt:sinnoh-route-211-west-towards-eterna-city"]],["route","Mont Couronné (Route 211)","cave",3,["dppt:mt-coronet-1f-route-211"]],["route","Route 218","pier",3,["dppt:sinnoh-route-218-area"]],["heal","Joliberges","beach",0,[]],["trainer","Joliberges","beach",0,[]],["gym","Arène de Joliberges","gym-steel",0,[]]]},{"n":"Les Lacs","g":"sinnoh","b":"","lv":null,"st":[["heal","Joliberges","beach",0,[]],["route","Rivage de l'Île de Fer","beach",3,["dppt:iron-island-area"]],["route","Île de Fer","cave",4,["dppt:iron-island-1f","dppt:iron-island-b1f-left","dppt:iron-island-b2f-left","dppt:iron-island-b3f"]],["egg","Île de Fer","cave",0,[]],["heal","Hôtel Grand Lac","beach",0,[]],["route","Lac Courage asséché","lake",2,["dppt:lake-valor-area"]],["route","Lac Vérité","lake",3,["dppt:lake-verity-after-galactic-intervention"]],["heal","Bonaugure","town",0,[]],["gym","Lac Vérité","lake",0,[]]]},{"n":"Badge Glaçon","g":"sinnoh","b":"","lv":null,"st":[["route","Mont Couronné (Route 216)","cave",3,["dppt:mt-coronet-1f-route-216"]],["route","Route 216","mountain",3,["dppt:sinnoh-route-216-area"]],["route","Route 217","mountain",4,["dppt:sinnoh-route-217-area"]],["static","Route 217","mountain",0,[]],["heal","Frimapic","town",0,[]],["route","Rive du Lac Savoir","mountain",3,["dppt:acuity-lakefront-area"]],["route","Lac Savoir","mountain",3,["dppt:lake-acuity-area"]],["trainer","Lac Savoir","mountain",0,[]],["heal","Frimapic","town",0,[]],["gym","Arène de Frimapic","gym-ice",0,[]]]},{"n":"QG Galaxie","g":"sinnoh","b":"","lv":null,"st":[["heal","Voilaroc","town",0,[]],["route","QG Galaxie","town",0,[]],["trainer","QG Galaxie","town",0,[]],["gym","QG Galaxie","town",0,[]]]},{"n":"Monde Distorsion","g":"sinnoh","b":"","lv":null,"st":[["route","Mont Couronné","cave",4,["dppt:mt-coronet-2f","dppt:mt-coronet-3f","dppt:mt-coronet-4f","dppt:mt-coronet-5f","dppt:mt-coronet-6f"]],["route","Mont Couronné enneigé","mountain",3,["dppt:mt-coronet-exterior-snowfall","dppt:mt-coronet-exterior-blizzard"]],["heal","Célestia","town",0,[]],["trainer","Colonnes Lances","mountain",0,[]],["trainer","Colonnes Lances","mountain",0,[]],["route","Source Adieu","lake",4,["dppt:sendoff-spring-area"]],["heal","Célestia","town",0,[]],["gym","Monde Distorsion","cave",0,[]]]},{"n":"Badge Phare","g":"sinnoh","b":"","lv":null,"st":[["heal","Littorella","beach",0,[]],["route","Route 219","beach",3,["dppt:sinnoh-route-219-area"]],["route","Chenal 220","pier",3,["dppt:sinnoh-sea-route-220-area"]],["route","Route 221","beach",3,["dppt:sinnoh-route-221-area"]],["heal","Hôtel Grand Lac","beach",0,[]],["route","Route 222","beach",3,["dppt:sinnoh-route-222-area"]],["heal","Rivamar","beach",0,[]],["gym","Arène de Rivamar","gym-electric",0,[]]]},{"n":"Route Victoire","g":"sinnoh","b":"","lv":null,"st":[["route","Chenal 223","pier",4,["dppt:sinnoh-sea-route-223-area"]],["heal","Ligue Pokémon","mountain",0,[]],["route","Route Victoire","cave",6,["dppt:sinnoh-victory-road-1f","dppt:sinnoh-victory-road-2f","dppt:sinnoh-victory-road-b1f","dppt:sinnoh-victory-road-inside"]],["heal","Route Victoire","cave",0,[]],["gym","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Aaron","g":"sinnoh","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-bug",0,["dppt:eterna-forest-area","dppt:sinnoh-route-205-south-towards-floaroma-town","dppt:great-marsh-area-1"]],["gym","Salle 4","gym-bug",0,[]]]},{"n":"Conseil 4 : Terry","g":"sinnoh","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-ground",0,["dppt:sinnoh-route-228-area","dppt:wayward-cave-1f","dppt:iron-island-b1f-left"]],["gym","Salle 4","gym-ground",0,[]]]},{"n":"Conseil 4 : Adrien","g":"sinnoh","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-fire",0,["dppt:stark-mountain-area","dppt:fuego-ironworks-area","dppt:sinnoh-route-227-area"]],["gym","Salle 4","gym-fire",0,[]]]},{"n":"Conseil 4 : Lucio","g":"sinnoh","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-psychic",0,["dppt:sinnoh-route-210-west-towards-celestic-town","dppt:mt-coronet-4f","dppt:lost-tower-5f"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Maître de la Ligue","g":"sinnoh","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-dragon",0,["dppt:wayward-cave-b1f","dppt:sinnoh-victory-road-inside","dppt:sinnoh-route-217-area"]],["gym","Salle 4","gym-dragon",0,[]]]},{"n":"Mont Abrupt","g":"sinnoh","b":"","lv":[90,99],"st":[["heal","Aire de Combat","beach",0,[]],["route","Route 225","mountain",3,["dppt:sinnoh-route-225-area"]],["route","Chenal 226","pier",3,["dppt:sinnoh-sea-route-226-area"]],["route","Route 227","mountain",3,["dppt:sinnoh-route-227-area"]],["static","Route 227","mountain",0,[]],["heal","Aire de Survie","mountain",0,[]],["route","Route 228","mountain",4,["dppt:sinnoh-route-228-area"]],["route","Mont Abrupt","cave",4,["dppt:stark-mountain-entrance","dppt:stark-mountain-area","dppt:stark-mountain-inside"]],["heal","Aire de Combat","beach",0,[]],["gym","Mont Abrupt","cave",0,[]]]},{"n":"Badge Triple","g":"unova","b":"","lv":null,"st":[["gift","Renouet","town",0,[]],["route","Route 1","prairie",3,["bw:unova-route-1-area"]],["heal","Arabelle","town",0,[]],["find","Arabelle","town",0,[]],["trainer","Arabelle","town",0,[]],["route","Route 2","prairie",3,["bw:unova-route-2-area"]],["heal","Ogoesse","town",0,[]],["gift","Ogoesse","town",0,[]],["route","Ogoesse","town",0,[]],["route","Vestiges du Rêve","forest",3,["bw:dreamyard-area"]],["gym","Arène d'Ogoesse","gym-grass",0,[]]]},{"n":"Badge Basique","g":"unova","b":"","lv":null,"st":[["route","Route 3","prairie",3,["bw:unova-route-3-area"]],["route","Veine Souterraine","cave",4,["bw:wellspring-cave-area"]],["heal","Route 3","prairie",0,[]],["route","Route 3 (est)","prairie",3,["bw:unova-route-3-area"]],["heal","Maillard","town",0,[]],["route","Maillard","town",0,[]],["trade","Musée de Maillard","town",0,[]],["trainer","Maillard","town",0,[]],["gym","Arène de Maillard","gym-normal",0,[]]]},{"n":"Badge Élytre","g":"unova","b":"","lv":null,"st":[["route","Forêt d'Empoigne","forest",4,["bw:pinwheel-forest-outside","bw:pinwheel-forest-inside"]],["heal","Forêt d'Empoigne","forest",0,[]],["route","Forêt d'Empoigne (est)","forest",3,["bw:pinwheel-forest-outside","bw:pinwheel-forest-inside"]],["route","Pont Sagiciel","pier",0,[]],["heal","Volucité","town",0,[]],["route","Volucité","town",0,[]],["gym","Arène de Volucité","gym-bug",0,[]]]},{"n":"Château Enfoui","g":"unova","b":"","lv":null,"st":[["route","Route 4","prairie",3,["bw:unova-route-4-area"]],["gift","Désert Délassant","prairie",0,[]],["route","Désert Délassant","prairie",4,["bw:desert-resort-entrance","bw:desert-resort-area"]],["heal","Désert Délassant","prairie",0,[]],["route","Château Enfoui","cave",4,["bw:relic-castle-a","bw:relic-castle-b","bw:relic-castle-c","bw:relic-castle-d"]],["heal","Château Enfoui","cave",0,[]],["gym","Château Enfoui","cave",0,[]]]},{"n":"Badge Volt","g":"unova","b":"","lv":null,"st":[["route","Route 4 (nord)","prairie",3,["bw:unova-route-4-area"]],["heal","Méanville","town",0,[]],["find","Méanville","town",0,[]],["route","Méanville","town",0,[]],["trainer","Méanville","town",0,[]],["route","Route 16","prairie",3,["bw:unova-route-16-area"]],["heal","Méanville","town",0,[]],["route","Route 5","prairie",3,["bw:unova-route-5-area"]],["gym","Arène de Méanville","gym-electric",0,[]]]},{"n":"Badge Sismique","g":"unova","b":"","lv":null,"st":[["route","Pont Yoneuve","pier",4,["bw:driftveil-drawbridge-area"]],["heal","Port Yoneuve","beach",0,[]],["route","Port Yoneuve","town",0,[]],["route","Hangar Frigorifique","cave",4,["bw:cold-storage-area"]],["heal","Port Yoneuve","beach",0,[]],["gym","Arène de Port Yoneuve","gym-ground",0,[]]]},{"n":"Badge Jet","g":"unova","b":"","lv":null,"st":[["route","Route 6","prairie",3,["bw:unova-route-6-area"]],["route","Route 6 (nord)","prairie",3,["bw:unova-route-6-area"]],["heal","Route 6","prairie",0,[]],["route","Grotte Électrolithe","cave",4,["bw:chargestone-cave-1f","bw:chargestone-cave-b1f","bw:chargestone-cave-b2f"]],["trainer","Grotte Électrolithe","cave",0,[]],["route","Grotte Parsemille","cave",3,["bw:mistralton-cave-area"]],["static","Grotte Parsemille","cave",0,[]],["heal","Parsemille","town",0,[]],["gym","Arène de Parsemille","gym-flying",0,[]]]},{"n":"Badge Stalactite","g":"unova","b":"","lv":null,"st":[["route","Route 7","mountain",3,["bw:unova-route-7-area"]],["route","Tour des Cieux","cave",3,["bw:celestial-tower-2f","bw:celestial-tower-3f","bw:celestial-tower-4f","bw:celestial-tower-5f"]],["heal","Route 7","mountain",0,[]],["route","Route 7 (nord)","mountain",3,["bw:unova-route-7-area"]],["route","Mont Foré","cave",4,["bw:twist-mountain-b1f-3f"]],["heal","Flocombe","town",0,[]],["route","Flocombe","town",0,[]],["gym","Arène de Flocombe","gym-ice",0,[]]]},{"n":"Tour Dragospire","g":"unova","b":"","lv":null,"st":[["route","Tourbière Flocombe","lake",3,["bw:moor-of-icirrus-area"]],["route","Route 8","lake",3,["bw:unova-route-8-area"]],["heal","Flocombe","town",0,[]],["route","Tour Dragospire","mountain",4,["bw:dragonspiral-tower-outside","bw:dragonspiral-tower-entrance","bw:dragonspiral-tower-1f","bw:dragonspiral-tower-2f"]],["route","Tour Dragospire","mountain",0,[]],["heal","Tour Dragospire","mountain",0,[]],["gym","Tour Dragospire","mountain",0,[]]]},{"n":"Badge Mythe","g":"unova","b":"","lv":null,"st":[["route","Route 9","prairie",4,["bw:unova-route-9-area"]],["heal","Route 9","prairie",0,[]],["route","Route 9 (est)","prairie",3,["bw:unova-route-9-area"]],["heal","Janusia","town",0,[]],["find","Janusia","town",0,[]],["route","Janusia","town",0,[]],["gym","Arène de Janusia","gym-dragon",0,[]]]},{"n":"Route Victoire","g":"unova","b":"","lv":null,"st":[["route","Route 10","prairie",4,["bw:unova-route-10-area","bw:unova-route-10-victory-road-gate"]],["heal","Route Victoire","mountain",0,[]],["route","Route Victoire","cave",4,["bw:unova-victory-road-outside","bw:unova-victory-road-1f-unknown-room","bw:unova-victory-road-4f-middle-room","bw:unova-victory-road-unknown-area-53"]],["heal","Route Victoire","cave",0,[]],["route","Route Victoire","cave",3,["bw:unova-victory-road-outside","bw:unova-victory-road-1f-unknown-room","bw:unova-victory-road-4f-middle-room","bw:unova-victory-road-unknown-area-53"]],["gym","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Anis","g":"unova","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-ghost",0,["bw:celestial-tower-2f","bw:relic-castle-a","bw:dreamyard-area"]],["gym","Salle 4","gym-ghost",0,[]]]},{"n":"Conseil 4 : Pieris","g":"unova","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-dark",0,["bw:unova-route-4-area","bw:desert-resort-area","bw:unova-route-9-area"]],["gym","Salle 4","gym-dark",0,[]]]},{"n":"Conseil 4 : Percila","g":"unova","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-psychic",0,["bw:dreamyard-area","bw:unova-route-5-area","bw:desert-resort-area"]],["gym","Salle 4","gym-psychic",0,[]]]},{"n":"Conseil 4 : Kunz","g":"unova","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-fighting",0,["bw:pinwheel-forest-outside","bw:unova-route-10-area","bw:wellspring-cave-area"]],["gym","Salle 4","gym-fighting",0,[]]]},{"n":"Palais de N","g":"unova","b":"","lv":null,"st":[["heal","Palais de N","mountain",0,[]],["route","Palais de N","cave",0,["bw:relic-castle-c","bw:chargestone-cave-b1f","bw:twist-mountain-b1f-3f"]],["gym","Palais de N","cave",0,[]]]},{"n":"Ghetis","g":"unova","b":"","lv":null,"st":[["heal","Palais de N","mountain",0,[]],["route","Palais de N","cave",0,["bw:relic-castle-d","bw:dragonspiral-tower-2f","bw:giant-chasm-area"]],["gym","Palais de N","cave",0,[]]]},{"n":"Grotte Cyclopéenne","g":"unova","b":"","lv":[90,99],"st":[["heal","Janusia","town",0,[]],["route","Route 11","prairie",1,["bw:unova-route-11-area"]],["route","Pont du Hameau","pier",1,["bw:village-bridge-area"]],["heal","Pont du Hameau","pier",0,[]],["route","Route 12","prairie",1,["bw:unova-route-12-area"]],["route","Route 13","beach",1,["bw:unova-route-13-area"]],["heal","Vaguelone","beach",0,[]],["route","Baie Vaguelone","beach",1,["bw:undella-town-area","bw:undella-bay-area"]],["route","Route 14","beach",2,["bw:unova-route-14-area"]],["heal","Entrelasque","town",0,[]],["route","Route 15","prairie",1,["bw:unova-route-15-area"]],["route","Forêt Blanche","forest",2,[]],["route","Ville Noire","town",0,[]],["route","Route 16","prairie",1,["bw:unova-route-16-area"]],["route","Bois des Illusions","forest",2,["bw:lostlorn-forest-area"]],["heal","Grotte Cyclopéenne","mountain",0,[]],["route","Grotte Cyclopéenne","cave",2,["bw:giant-chasm-outside","bw:giant-chasm-area","bw:giant-chasm-forest","bw:giant-chasm-forest-cave"]],["gym","Grotte Cyclopéenne","cave",0,[]]]},{"n":"Badge Coléoptère","g":"kalos","b":"","lv":null,"st":[["gift","Bourg Croquis","town",0,[]],["trainer","Quarellis","town",0,[]],["route","Route 2","prairie",3,["xy:kalos-route-2-area"]],["route","Forêt de Neuvartault","forest",4,["xy:santalune-forest-area"]],["heal","Route 3","prairie",0,[]],["route","Route 3","prairie",3,["xy:kalos-route-3-area"]],["route","Route 22","prairie",3,["xy:kalos-route-22-area"]],["heal","Neuvartault","town",0,[]],["trainer","Neuvartault","town",0,[]],["gym","Arène de Neuvartault","gym-bug",0,[]]]},{"n":"Illumis","g":"kalos","b":"","lv":null,"st":[["route","Route 4","prairie",4,["xy:kalos-route-4-area"]],["heal","Illumis","town",0,[]],["route","Illumis","town",0,[]],["gift","Labo Platane","town",0,[]],["trainer","Illumis","town",0,[]],["route","Illumis (Avenue)","town",0,[]],["trainer","Illumis (Avenue)","town",0,[]],["route","Illumis (Tour Prismatique)","town",0,[]],["heal","Labo Platane","town",0,[]],["trainer","Labo Platane","town",0,[]],["gift","Labo Platane","town",0,[]]]},{"n":"Palais Chaydeuvre","g":"kalos","b":"","lv":null,"st":[["route","Route 5","prairie",3,["xy:kalos-route-5-area"]],["heal","Fort-Vanitas","town",0,[]],["route","Fort-Vanitas","town",0,[]],["route","Route 6","prairie",3,["xy:kalos-route-6-area"]],["route","Palais Chaydeuvre","lake",2,["xy:parfum-palace-area"]],["heal","Palais Chaydeuvre","lake",0,[]],["route","Route 7","prairie",4,["xy:kalos-route-7-area","xy:kalos-berry-fields-area"]],["static","Route 7","prairie",0,[]],["route","Cave Connecterre","cave",3,["xy:connecting-cave-area"]],["static","Cave Connecterre","cave",0,[]]]},{"n":"Badge Mur","g":"kalos","b":"","lv":null,"st":[["route","Route 8","beach",3,["xy:kalos-route-8-area"]],["heal","Roche-sur-Gliffe","town",0,[]],["route","Roche-sur-Gliffe","pier",2,["xy:ambrette-town-area"]],["route","Route 9","prairie",3,["xy:kalos-route-9-area"]],["route","Grotte Étincelante","cave",4,["xy:glittering-cave-unknown-area-303","xy:glittering-cave-unknown-area-304"]],["gift","Grotte Étincelante","cave",0,[]],["heal","Relifac-le-Haut","town",0,[]],["route","Relifac-le-Haut","pier",2,["xy:cyllage-city-area"]],["trainer","Relifac-le-Haut","town",0,[]],["gym","Arène de Relifac-le-Haut","gym-rock",0,[]]]},{"n":"Badge Lutte","g":"kalos","b":"","lv":null,"st":[["route","Route 10","prairie",3,["xy:kalos-route-10-area"]],["heal","Cromlac’h","town",0,[]],["route","Route 11","prairie",3,["xy:kalos-route-11-area"]],["route","Grotte Miroitante","cave",4,["xy:reflection-cave-unknown-area-305","xy:reflection-cave-unknown-area-306","xy:reflection-cave-unknown-area-307","xy:reflection-cave-unknown-area-308"]],["heal","Yantreizh","town",0,[]],["route","Yantreizh","pier",2,["xy:shalour-city-area"]],["gym","Arène de Yantreizh","gym-fighting",0,[]]]},{"n":"Badge Végétal","g":"kalos","b":"","lv":null,"st":[["gift","Tour Maîtrise","town",0,[]],["trainer","Tour Maîtrise","town",0,[]],["gift","Tour Maîtrise","town",0,[]],["heal","Yantreizh","town",0,[]],["route","Route 12","beach",3,["xy:kalos-route-12-area"]],["gift","Route 12","beach",0,[]],["route","Baie Azur","beach",3,["xy:azure-bay-area"]],["heal","Port Tempères","town",0,[]],["route","Port Tempères","town",0,[]],["trainer","Port Tempères","town",0,[]],["gym","Arène de Port Tempères","gym-grass",0,[]]]},{"n":"Badge Tension","g":"kalos","b":"","lv":null,"st":[["route","Route 13","prairie",4,["xy:kalos-route-13-area"]],["heal","Illumis","town",0,[]],["route","Illumis","town",0,[]],["route","Route 13 (nord)","prairie",3,["xy:kalos-route-13-area"]],["route","Centrale de Kalos","town",0,[]],["heal","Centrale de Kalos","town",0,[]],["route","Illumis (Tour Prismatique)","town",0,[]],["gym","Arène d'Illumis","gym-electric",0,[]]]},{"n":"Badge Nymphe","g":"kalos","b":"","lv":null,"st":[["route","Route 14","lake",4,["xy:kalos-route-14-area"]],["heal","Romant-sous-Bois","town",0,[]],["route","Romant-sous-Bois","pier",3,["xy:laverre-city-area"]],["route","Usine de Poké Balls","town",0,[]],["trainer","Usine de Poké Balls","town",0,[]],["heal","Romant-sous-Bois","town",0,[]],["gym","Arène de Romant-sous-Bois","gym-fairy",0,[]]]},{"n":"Badge Psychisme","g":"kalos","b":"","lv":null,"st":[["route","Route 15","forest",3,["xy:kalos-route-15-area"]],["route","Route 16","prairie",3,["xy:kalos-route-16-area"]],["route","Hôtel Désolation","town",3,["xy:lost-hotel-area"]],["heal","La Frescale","town",0,[]],["route","La Frescale","town",0,[]],["route","Caverne Gelée","cave",4,["xy:frost-cavern-unknown-area-313","xy:frost-cavern-unknown-area-314","xy:frost-cavern-unknown-area-315","xy:frost-cavern-unknown-area-316","xy:frost-cavern-unknown-area-317"]],["static","Caverne Gelée","cave",0,[]],["route","Route 17","mountain",3,["xy:kalos-route-17-area"]],["heal","Flusselles","town",0,[]],["route","Flusselles","town",0,[]],["gym","Arène de Flusselles","gym-psychic",0,[]]]},{"n":"Team Flare","g":"kalos","b":"","lv":null,"st":[["heal","Illumis","town",0,[]],["route","Illumis","town",0,[]],["route","Labos Lysandre","town",0,[]],["trainer","Labos Lysandre","town",0,[]],["route","Cromlac’h","town",0,[]],["heal","Cromlac’h","town",0,[]],["route","Repaire Team Flare","cave",0,[]],["route","Repaire Team Flare (fond)","cave",0,[]],["trainer","Repaire Team Flare (fond)","cave",0,[]]]},{"n":"Badge Iceberg","g":"kalos","b":"","lv":null,"st":[["route","Route 18","mountain",3,["xy:kalos-route-18-area"]],["heal","Mozheim","town",0,[]],["route","Mozheim","pier",2,["xy:couriway-town-area"]],["route","Route 19","lake",3,["xy:kalos-route-19-area"]],["trainer","Route 19","lake",0,[]],["route","Route 19 (ouest)","lake",3,["xy:kalos-route-19-area"]],["heal","Auffrac-les-Congères","town",0,[]],["route","Auffrac-les-Congères","town",0,[]],["gym","Arène d'Auffrac-les-Congères","gym-ice",0,[]]]},{"n":"Route Victoire","g":"kalos","b":"","lv":null,"st":[["route","Route 20","forest",3,["xy:kalos-route-20-area"]],["route","Village Pokémon","forest",3,["xy:pokemon-village-area"]],["heal","Village Pokémon","forest",0,[]],["route","Route 21","prairie",3,["xy:kalos-route-21-area"]],["heal","Route Victoire","cave",0,[]],["route","Route Victoire","cave",4,["xy:kalos-victory-road-outside","xy:kalos-victory-road-unknown-area-322","xy:kalos-victory-road-unknown-area-324","xy:kalos-victory-road-unknown-area-326","xy:kalos-victory-road-unknown-area-328"]],["heal","Route Victoire","cave",0,[]],["route","Route Victoire (sommet)","cave",3,["xy:kalos-victory-road-outside","xy:kalos-victory-road-unknown-area-322","xy:kalos-victory-road-unknown-area-324","xy:kalos-victory-road-unknown-area-326","xy:kalos-victory-road-unknown-area-328"]],["trainer","Route Victoire","cave",0,[]],["static","Route Victoire","cave",0,[]]]},{"n":"Conseil 4 : Malva","g":"kalos","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-fire",0,["xy:kalos-route-13-area","xy:glittering-cave-unknown-area-303","xy:kalos-route-18-area"]],["gym","Salle 4","gym-fire",0,[]]]},{"n":"Conseil 4 : Narcisse","g":"kalos","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-water",0,["xy:azure-bay-area","xy:kalos-route-8-area","xy:kalos-route-12-area"]],["gym","Salle 4","gym-water",0,[]]]},{"n":"Conseil 4 : Thyméo","g":"kalos","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-steel",0,["xy:kalos-route-18-area","xy:lost-hotel-area","xy:kalos-victory-road-unknown-area-322"]],["gym","Salle 4","gym-steel",0,[]]]},{"n":"Conseil 4 : Dracéna","g":"kalos","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-dragon",0,["xy:kalos-victory-road-outside","xy:kalos-route-14-area","xy:terminus-cave-1f"]],["gym","Salle 4","gym-dragon",0,[]]]},{"n":"Maître de la Ligue","g":"kalos","b":"","lv":null,"st":[["heal","Ligue Pokémon","mountain",0,[]],["route","Salle","gym-fairy",0,["xy:kalos-victory-road-unknown-area-322","xy:kalos-route-21-area","xy:pokemon-village-area"]],["gym","Salle du Maître","gym-fairy",0,[]]]},{"n":"Après la Ligue","g":"kalos","b":"","lv":[90,99],"st":[["route","Batisques","town",0,[]],["route","Maison de Combat","town",0,[]],["heal","Batisques","town",0,[]],["route","Safari des Amis","prairie",5,["xy:friend-safari-bug","xy:friend-safari-dark","xy:friend-safari-dragon","xy:friend-safari-electric","xy:friend-safari-fairy","xy:friend-safari-fighting","xy:friend-safari-fire","xy:friend-safari-flying","xy:friend-safari-ghost","xy:friend-safari-grass","xy:friend-safari-ground","xy:friend-safari-ice","xy:friend-safari-normal","xy:friend-safari-poison","xy:friend-safari-psychic","xy:friend-safari-rock","xy:friend-safari-steel","xy:friend-safari-water"]],["route","Grotte Coda","cave",3,["xy:terminus-cave-1f","xy:terminus-cave-b1f-left","xy:terminus-cave-b1f-right","xy:terminus-cave-b2f","xy:terminus-cave-zygardes-chamber"]],["heal","Grotte Coda","cave",0,[]],["route","Grotte Coda (fond)","cave",4,["xy:terminus-cave-1f","xy:terminus-cave-b1f-left","xy:terminus-cave-b1f-right","xy:terminus-cave-b2f","xy:terminus-cave-zygardes-chamber"]],["gym","Grotte Coda","cave",0,[]]]}],"enc":{"kanto-route-1-area":[[16,2,5,20,"walk"],[19,2,4,20,"walk"]],"kanto-route-2-south-towards-viridian-city":[[10,3,5,10,"walk"],[13,3,5,10,"walk"],[16,3,5,20,"walk"],[19,2,5,20,"walk"]],"viridian-forest-area":[[10,3,5,20,"walk"],[11,4,6,20,"walk"],[13,3,5,20,"walk"],[14,4,6,20,"walk"],[25,3,5,4,"walk"]],"kanto-route-3-area":[[16,6,8,20,"walk"],[21,5,8,20,"walk"],[39,3,7,5,"walk"]],"mt-moon-1f":[[35,8,8,1,"walk"],[41,6,11,20,"walk"],[46,8,8,5,"walk"],[74,8,10,10,"walk"]],"mt-moon-b1f":[[35,9,9,4,"walk"],[41,7,11,20,"walk"],[46,10,10,10,"walk"],[74,7,9,15,"walk"]],"mt-moon-b2f":[[35,10,12,5,"walk"],[41,9,12,20,"walk"],[46,10,12,10,"walk"],[74,9,10,20,"walk"]],"kanto-route-4-area":[[19,8,12,20,"walk"],[21,8,12,20,"walk"],[23,6,12,10,"walk"],[27,6,12,10,"walk"]],"kanto-route-24-area":[[10,7,7,20,"walk"],[11,8,8,20,"walk"],[13,7,7,20,"walk"],[14,8,8,20,"walk"],[16,12,13,15,"walk"],[43,12,14,10,"walk"],[54,15,15,25,"super-rod"],[60,10,10,50,"good-rod"],[63,8,12,10,"walk"],[69,12,14,10,"walk"],[98,15,15,25,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,5,100,"old-rod"]],"kanto-route-25-area":[[10,8,8,20,"walk"],[11,7,9,20,"walk"],[13,8,8,20,"walk"],[14,7,9,20,"walk"],[16,13,13,15,"walk"],[43,12,14,10,"walk"],[54,15,15,25,"super-rod"],[60,10,10,50,"good-rod"],[63,10,12,10,"walk"],[69,12,14,10,"walk"],[98,15,15,25,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,5,100,"old-rod"]],"kanto-route-5-area":[[16,13,16,20,"walk"],[43,13,16,20,"walk"],[52,10,16,10,"walk"],[56,10,16,10,"walk"],[69,13,16,20,"walk"]],"kanto-route-6-area":[[16,13,16,20,"walk"],[43,13,16,20,"walk"],[52,10,16,10,"walk"],[56,10,16,10,"walk"],[60,10,10,50,"good-rod"],[69,13,16,20,"walk"],[90,15,15,25,"super-rod"],[98,15,15,25,"super-rod"],[118,10,10,50,"good-rod"],[129,5,5,100,"old-rod"]],"kanto-route-11-area":[[21,13,17,20,"walk"],[23,12,15,20,"walk"],[27,12,15,20,"walk"],[30,16,100,100,"npc-trade"],[60,10,10,50,"good-rod"],[90,15,15,25,"super-rod"],[96,9,15,10,"walk"],[98,15,15,25,"super-rod"],[118,10,10,50,"good-rod"],[129,5,5,100,"old-rod"]],"digletts-cave-area":[[50,15,22,20,"walk"],[51,29,31,4,"walk"]],"kanto-route-9-area":[[19,14,17,20,"walk"],[21,13,17,20,"walk"],[23,11,17,10,"walk"],[27,11,17,10,"walk"]],"kanto-route-10-area":[[21,13,17,20,"walk"],[23,11,17,10,"walk"],[27,11,17,10,"walk"],[60,10,10,50,"good-rod"],[61,23,23,25,"super-rod"],[79,15,15,25,"super-rod"],[100,14,17,20,"walk"],[118,10,10,50,"good-rod"],[129,5,5,100,"old-rod"]],"rock-tunnel-b1f":[[41,15,18,20,"walk"],[66,15,17,10,"walk"],[74,16,17,15,"walk"],[95,13,15,4,"walk"]],"rock-tunnel-b2f":[[41,16,18,20,"walk"],[66,15,17,10,"walk"],[74,16,18,15,"walk"],[95,13,17,5,"walk"]],"kanto-route-8-area":[[16,18,20,20,"walk"],[23,17,19,15,"walk"],[27,17,19,15,"walk"],[37,15,18,10,"walk"],[52,18,20,20,"walk"],[56,18,20,20,"walk"],[58,15,18,10,"walk"]],"kanto-route-7-area":[[16,19,22,20,"walk"],[37,18,20,5,"walk"],[43,19,22,20,"walk"],[52,17,20,15,"walk"],[56,17,20,15,"walk"],[58,18,20,5,"walk"],[69,19,22,20,"walk"]],"pokemon-tower-3f":[[92,18,24,20,"walk"],[93,25,25,1,"walk"],[104,20,22,5,"walk"]],"pokemon-tower-4f":[[92,18,24,20,"walk"],[93,25,25,5,"walk"],[104,20,22,5,"walk"]],"pokemon-tower-5f":[[92,18,24,20,"walk"],[93,25,25,5,"walk"],[104,20,22,5,"walk"]],"pokemon-tower-6f":[[92,19,24,20,"walk"],[93,26,28,5,"walk"],[104,22,24,5,"walk"]],"pokemon-tower-7f":[[92,20,24,20,"walk"],[93,28,30,10,"walk"],[104,22,24,5,"walk"]],"kanto-route-12-area":[[16,23,27,20,"walk"],[43,22,26,20,"walk"],[44,28,30,4,"walk"],[48,24,26,10,"walk"],[60,10,10,50,"good-rod"],[69,22,26,20,"walk"],[70,28,30,4,"walk"],[72,5,5,25,"super-rod"],[98,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,15,100,"old-rod|super-rod"],[143,30,30,100,"pokeflute"]],"kanto-route-13-area":[[16,25,27,20,"walk"],[43,22,26,20,"walk"],[44,28,30,4,"walk"],[48,24,26,10,"walk"],[60,10,10,50,"good-rod"],[69,22,26,20,"walk"],[70,28,30,4,"walk"],[72,5,5,25,"super-rod"],[98,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,15,100,"old-rod|super-rod"],[132,25,25,5,"walk"]],"kanto-route-14-area":[[16,26,26,20,"walk"],[17,28,30,4,"walk"],[43,22,26,20,"walk"],[44,30,30,5,"walk"],[48,24,26,10,"walk"],[69,22,26,20,"walk"],[70,30,30,5,"walk"],[132,23,23,15,"walk"]],"kanto-route-15-area":[[16,23,23,15,"walk"],[17,28,30,4,"walk"],[43,22,26,20,"walk"],[44,30,30,5,"walk"],[48,26,28,10,"walk"],[69,22,26,20,"walk"],[70,30,30,5,"walk"],[132,26,26,20,"walk"]],"kanto-safari-zone-middle":[[29,22,22,20,"walk"],[30,31,31,10,"walk"],[32,22,22,20,"walk"],[33,31,31,10,"walk"],[47,30,30,5,"walk"],[48,22,22,15,"walk"],[54,15,15,17,"super-rod"],[60,10,10,50,"good-rod"],[79,15,15,25,"super-rod"],[98,15,15,17,"super-rod"],[102,24,25,10,"walk"],[111,25,25,20,"walk"],[113,23,23,1,"walk"],[118,10,10,50,"good-rod"],[123,23,23,4,"walk"],[127,23,23,4,"walk"],[129,5,5,100,"old-rod"],[147,15,15,25,"super-rod"]],"kanto-safari-zone-area-1-east":[[29,24,24,20,"walk"],[30,33,33,10,"walk"],[32,24,24,20,"walk"],[33,33,33,10,"walk"],[46,22,22,15,"walk"],[47,25,25,5,"walk"],[54,15,15,17,"super-rod"],[60,10,10,50,"good-rod"],[79,15,15,25,"super-rod"],[84,26,26,20,"walk"],[98,15,15,17,"super-rod"],[102,23,25,10,"walk"],[115,25,25,4,"walk"],[118,10,10,50,"good-rod"],[123,28,28,1,"walk"],[127,28,28,1,"walk"],[129,5,5,100,"old-rod"],[147,15,15,25,"super-rod"]],"kanto-safari-zone-area-2-north":[[29,22,22,20,"walk"],[30,30,30,10,"walk"],[32,22,22,20,"walk"],[33,30,30,10,"walk"],[46,23,23,15,"walk"],[49,32,32,5,"walk"],[54,15,15,17,"super-rod"],[60,10,10,50,"good-rod"],[79,15,15,25,"super-rod"],[98,15,15,17,"super-rod"],[102,25,27,10,"walk"],[111,26,26,20,"walk"],[113,26,26,4,"walk"],[118,10,10,50,"good-rod"],[128,28,28,1,"walk"],[129,5,5,100,"old-rod"],[147,15,15,25,"super-rod"]],"kanto-safari-zone-area-3-west":[[29,25,25,20,"walk"],[30,33,33,10,"walk"],[32,25,25,20,"walk"],[33,33,33,10,"walk"],[48,23,23,15,"walk"],[49,31,31,5,"walk"],[54,15,15,17,"super-rod"],[60,10,10,50,"good-rod"],[79,15,15,25,"super-rod"],[84,26,26,20,"walk"],[98,15,15,17,"super-rod"],[102,24,26,10,"walk"],[115,28,28,1,"walk"],[118,10,10,50,"good-rod"],[128,26,26,4,"walk"],[129,5,5,100,"old-rod"],[147,15,15,25,"super-rod"]],"kanto-route-16-area":[[19,18,22,15,"walk"],[20,23,25,4,"walk"],[21,20,22,20,"walk"],[84,18,22,10,"walk"],[143,30,30,100,"pokeflute"]],"kanto-route-17-area":[[20,25,29,15,"walk"],[21,20,22,20,"walk"],[22,25,27,4,"walk"],[60,10,10,50,"good-rod"],[72,5,5,25,"super-rod"],[84,24,28,10,"walk"],[98,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,15,100,"old-rod|super-rod"]],"kanto-route-18-area":[[20,25,29,15,"walk"],[21,20,22,20,"walk"],[22,25,29,10,"walk"],[60,10,10,50,"good-rod"],[72,5,5,25,"super-rod"],[84,24,28,10,"walk"],[98,15,15,17,"super-rod"],[108,23,100,100,"npc-trade"],[118,10,15,50,"good-rod|super-rod"],[129,5,15,100,"old-rod|super-rod"]],"saffron-city-silph-co-7f":[[131,15,15,100,"gift"]],"kanto-sea-route-19-area":[[60,10,10,50,"good-rod"],[72,5,40,20,"surf"],[90,15,15,17,"super-rod"],[116,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[120,15,15,25,"super-rod"],[129,5,5,100,"old-rod"]],"kanto-sea-route-20-area":[[60,10,10,50,"good-rod"],[72,5,40,20,"surf"],[90,15,15,17,"super-rod"],[116,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[120,15,15,25,"super-rod"],[129,5,5,100,"old-rod"]],"kanto-power-plant-area":[[25,20,24,15,"walk"],[26,33,36,4,"walk"],[81,21,23,20,"walk"],[82,32,35,5,"walk"],[100,21,40,100,"walk|static"],[101,43,43,100,"static"],[125,33,36,4,"walk"],[145,50,50,100,"static"]],"seafoam-islands-1f":[[41,21,21,10,"walk"],[42,29,29,5,"walk"],[54,28,30,20,"walk"],[55,38,38,1,"walk"],[79,28,30,20,"walk"],[80,38,38,1,"walk"],[86,30,30,20,"walk"],[90,28,30,15,"walk"],[98,28,30,10,"walk"],[116,28,30,10,"walk"],[120,28,30,15,"walk"]],"seafoam-islands-b1f":[[54,28,30,10,"walk"],[79,28,30,10,"walk"],[86,28,30,10,"walk"],[87,38,38,4,"walk"],[90,30,32,20,"walk"],[98,30,32,20,"walk"],[99,37,37,1,"walk"],[116,30,32,20,"walk"],[117,37,37,1,"walk"],[120,30,32,20,"walk"]],"seafoam-islands-b2f":[[42,30,30,4,"walk"],[54,30,32,20,"walk"],[55,37,37,1,"walk"],[79,30,32,20,"walk"],[80,37,37,1,"walk"],[86,30,32,20,"walk"],[90,28,30,10,"walk"],[98,28,30,10,"walk"],[116,28,30,10,"walk"],[120,28,30,10,"walk"]],"seafoam-islands-b3f":[[54,31,33,20,"walk"],[60,10,10,50,"good-rod"],[79,31,33,20,"walk"],[86,31,33,20,"walk"],[87,37,37,1,"walk"],[90,15,31,17,"walk|super-rod"],[98,29,31,10,"walk"],[99,39,39,4,"walk"],[116,15,31,17,"walk|super-rod"],[117,39,39,4,"walk"],[118,10,15,50,"good-rod|super-rod"],[120,15,31,25,"super-rod|walk"],[129,5,5,100,"old-rod"]],"seafoam-islands-b4f":[[42,32,32,1,"walk"],[54,29,31,10,"walk"],[55,39,39,4,"walk"],[60,10,10,50,"good-rod"],[79,29,31,10,"walk"],[80,39,39,4,"walk"],[86,29,31,10,"walk"],[90,15,33,20,"walk|super-rod"],[98,31,33,20,"walk"],[116,15,33,20,"walk|super-rod"],[118,10,15,50,"good-rod|super-rod"],[120,15,33,25,"super-rod|walk"],[129,5,5,100,"old-rod"],[144,50,50,100,"static"]],"pokemon-mansion-1f":[[37,34,34,10,"walk"],[58,34,34,10,"walk"],[77,28,34,15,"walk"],[88,30,32,20,"walk"],[89,37,39,4,"walk"],[109,30,32,20,"walk"],[110,37,39,4,"walk"]],"pokemon-mansion-2f":[[37,32,32,20,"walk"],[58,32,32,20,"walk"],[77,28,32,10,"walk"],[88,30,34,20,"walk"],[89,37,39,4,"walk"],[109,30,34,20,"walk"],[110,37,39,4,"walk"]],"pokemon-mansion-3f":[[37,33,33,20,"walk"],[58,33,33,20,"walk"],[77,32,36,10,"walk"],[88,31,35,20,"walk"],[89,38,42,10,"walk"],[109,31,35,20,"walk"],[110,38,42,10,"walk"],[126,34,34,10,"walk"]],"pokemon-mansion-b1f":[[37,35,35,15,"walk"],[58,35,35,15,"walk"],[77,32,34,10,"walk"],[88,31,35,20,"walk"],[89,40,42,10,"walk"],[109,31,35,20,"walk"],[110,40,42,10,"walk"],[126,38,38,4,"walk"]],"kanto-sea-route-21-area":[[16,21,23,20,"walk"],[17,30,32,10,"walk"],[19,21,23,20,"walk"],[20,30,30,15,"walk"],[60,10,10,50,"good-rod"],[72,5,40,20,"surf"],[90,15,15,17,"super-rod"],[114,28,32,5,"walk"],[116,15,15,17,"super-rod"],[118,10,15,50,"good-rod|super-rod"],[120,15,15,25,"super-rod"],[129,5,5,100,"old-rod"]],"kanto-route-22-area":[[19,2,4,20,"walk"],[21,3,5,5,"walk"],[29,2,4,20,"walk"],[32,2,4,20,"walk"],[60,10,15,50,"good-rod|super-rod"],[118,10,15,50,"good-rod|super-rod"],[129,5,5,100,"old-rod"]],"kanto-route-23-area":[[21,26,26,15,"walk"],[22,38,43,10,"walk"],[23,26,26,20,"walk"],[24,41,41,5,"walk"],[27,26,26,20,"walk"],[28,41,41,5,"walk"],[60,10,10,50,"good-rod"],[80,23,23,25,"super-rod"],[99,23,23,17,"super-rod"],[117,23,23,25,"super-rod"],[118,10,10,50,"good-rod"],[119,23,23,17,"super-rod"],[129,5,5,100,"old-rod"],[132,33,43,20,"walk"]],"kanto-victory-road-2-1f":[[41,22,22,15,"walk"],[42,41,41,5,"walk"],[66,24,24,20,"walk"],[67,42,42,4,"walk"],[74,26,26,20,"walk"],[75,41,41,5,"walk"],[95,36,42,10,"walk"],[105,43,43,1,"walk"]],"kanto-victory-road-2-2f":[[41,26,26,15,"walk"],[42,40,40,5,"walk"],[66,22,22,20,"walk"],[67,41,41,5,"walk"],[74,24,24,20,"walk"],[75,43,43,1,"walk"],[95,36,42,10,"walk"],[105,40,40,4,"walk"],[146,50,50,100,"static"]],"kanto-victory-road-2-3f":[[41,22,22,15,"walk"],[42,41,41,5,"walk"],[49,40,40,10,"walk"],[66,24,24,20,"walk"],[67,42,45,4,"walk"],[74,26,26,20,"walk"],[75,43,43,5,"walk"],[95,42,45,10,"walk"]],"gsc:johto-route-29-area":[[16,2,4,30,"walk",[30,30,0]],[19,2,4,30,"walk",[5,5,30]],[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[161,2,3,30,"walk",[30,30,0]],[163,2,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,10,10,15,"headbutt-low|headbutt-normal"],[167,10,10,15,"headbutt-low|headbutt-normal"],[187,3,3,4,"walk",[4,4,0]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[204,10,10,15,"headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:johto-route-30-area":[[10,3,4,30,"walk",[30,30,0]],[11,4,5,10,"walk",[10,10,0]],[13,3,4,30,"walk",[30,30,0]],[14,4,5,10,"walk",[10,10,0]],[16,2,4,30,"walk",[30,30,0]],[19,3,4,30,"walk",[0,0,30]],[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[41,3,3,5,"walk",[0,0,5]],[60,4,40,60,"old-rod|good-rod|super-rod|surf|walk"],[61,20,24,10,"surf"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod"],[163,2,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,3,10,30,"walk|headbutt-low|headbutt-normal",[30,15,15]],[167,3,10,30,"walk|headbutt-low|headbutt-normal",[15,15,30]],[187,4,4,4,"walk",[4,4,0]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[204,10,10,15,"headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:johto-route-31-area":[[10,4,5,30,"walk",[30,30,0]],[11,5,6,10,"walk",[10,10,0]],[13,4,5,30,"walk",[30,30,0]],[14,5,6,10,"walk",[10,10,0]],[16,3,5,30,"walk",[30,30,0]],[19,4,5,30,"walk",[0,0,30]],[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[41,4,4,5,"walk",[0,0,5]],[60,4,40,60,"old-rod|good-rod|super-rod|surf|walk"],[61,20,24,10,"surf"],[69,3,5,20,"walk"],[92,5,5,4,"walk",[0,0,4]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod"],[163,3,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,4,10,30,"walk|headbutt-low|headbutt-normal",[30,15,15]],[167,4,10,30,"walk|headbutt-low|headbutt-normal",[15,15,30]],[187,5,5,4,"walk",[4,4,0]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[204,10,10,15,"headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:sprout-tower-2f":[[19,3,6,30,"walk",[30,30,10]],[92,3,6,30,"walk",[0,0,30]]],"gsc:sprout-tower-3f":[[19,3,6,30,"walk",[30,30,10]],[92,3,6,30,"walk",[0,0,30]]],"gsc:johto-route-32-area":[[16,7,7,5,"walk",[5,5,0]],[19,4,8,30,"walk"],[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[23,4,10,30,"walk|headbutt-low|headbutt-normal"],[41,4,8,10,"walk",[1,0,10]],[69,6,7,30,"walk",[30,30,20]],[72,10,40,60,"old-rod|good-rod|super-rod|surf"],[73,20,24,10,"surf"],[92,7,7,4,"walk",[0,0,4]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,5,40,70,"old-rod|good-rod|super-rod"],[163,7,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[179,6,6,20,"walk",[20,20,10]],[187,6,7,10,"walk",[10,10,0]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[194,4,8,30,"walk",[4,0,30]],[195,20,24,30,"surf"],[204,10,10,15,"headbutt-high"],[211,5,40,40,"old-rod|good-rod|super-rod"],[214,10,10,15,"headbutt-high"]],"gsc:union-cave-1f":[[19,4,6,30,"walk"],[27,6,6,30,"walk"],[41,5,7,20,"walk"],[74,6,6,30,"walk"],[95,6,6,4,"walk"],[118,10,40,40,"old-rod|good-rod|super-rod"],[119,40,40,10,"super-rod"],[129,10,40,70,"old-rod|good-rod|super-rod"],[194,5,19,60,"surf|walk"],[195,15,24,30,"surf"]],"gsc:union-cave-b1f":[[19,6,8,30,"walk"],[27,8,8,30,"walk"],[41,6,9,30,"walk"],[74,8,8,30,"walk"],[95,8,8,10,"walk"],[118,10,40,40,"old-rod|good-rod|super-rod"],[119,40,40,10,"super-rod"],[129,10,40,70,"old-rod|good-rod|super-rod"],[194,8,19,60,"surf|walk"],[195,15,24,30,"surf"]],"gsc:johto-route-33-area":[[19,6,8,30,"walk"],[21,6,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[23,7,10,30,"walk|headbutt-low|headbutt-normal"],[41,4,8,30,"walk",[4,0,30]],[74,6,6,20,"walk"],[187,6,8,30,"walk",[30,30,0]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:slowpoke-well-1f":[[41,5,8,30,"walk"],[79,6,24,60,"walk|surf"],[118,10,40,40,"old-rod|good-rod|super-rod"],[119,40,40,10,"super-rod"],[129,10,40,70,"old-rod|good-rod|super-rod"]],"gsc:slowpoke-well-b1f":[[41,19,23,30,"walk"],[42,23,23,5,"walk"],[79,15,24,60,"walk|surf"],[80,20,24,10,"surf"],[118,10,40,40,"old-rod|good-rod|super-rod"],[119,40,40,10,"super-rod"],[129,10,40,70,"old-rod|good-rod|super-rod"]],"gsc:ilex-forest-area":[[10,5,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[11,5,10,30,"walk|headbutt-low|headbutt-normal|headbutt-high",[30,20,15]],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,5,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[14,5,10,30,"walk|headbutt-low|headbutt-normal|headbutt-high",[30,20,15]],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[16,7,7,5,"walk",[5,5,0]],[41,5,6,20,"walk",[5,5,20]],[43,5,7,30,"walk",[0,0,30]],[46,5,6,10,"walk",[10,4,10]],[48,5,5,30,"walk",[0,0,30]],[54,7,19,60,"surf|walk"],[55,15,19,10,"surf"],[60,10,40,40,"old-rod|good-rod|super-rod"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod"],[163,7,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[164,10,10,10,"headbutt-low|headbutt-normal"],[204,10,10,15,"headbutt-high|headbutt-low|headbutt-normal"],[251,30,30,100,"static"]],"gsc:johto-route-34-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[16,12,12,20,"walk",[20,20,0]],[19,11,13,30,"walk"],[39,12,12,5,"walk"],[63,10,10,10,"walk"],[72,15,24,60,"surf"],[73,20,24,10,"surf"],[96,10,12,30,"walk"],[98,10,40,40,"old-rod|good-rod|super-rod"],[99,40,40,10,"super-rod"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[120,20,40,30,"good-rod|super-rod"],[129,10,20,70,"old-rod|good-rod"],[132,10,10,4,"walk"],[163,10,12,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,10,10,15,"headbutt-low|headbutt-normal"],[167,10,10,15,"headbutt-low|headbutt-normal"],[172,5,5,100,"gift-egg"],[173,5,5,100,"gift-egg"],[174,5,5,100,"gift-egg"],[204,10,10,15,"headbutt-high"],[209,10,10,30,"walk",[30,30,0]],[222,20,40,30,"good-rod|super-rod"],[236,5,5,100,"gift-egg"],[238,5,5,100,"gift-egg"],[239,5,5,100,"gift-egg"],[240,5,5,100,"gift-egg"]],"gsc:johto-route-35-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[16,14,14,30,"walk",[30,30,5]],[29,12,12,30,"walk"],[32,12,12,30,"walk"],[39,12,12,5,"walk"],[52,13,13,20,"walk",[0,0,20]],[54,15,24,60,"surf"],[55,20,24,10,"surf"],[58,13,13,20,"walk",[20,20,0]],[60,10,40,40,"old-rod|good-rod|super-rod"],[63,10,10,10,"walk"],[96,12,14,30,"walk",[20,20,30]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod"],[132,10,10,4,"walk"],[163,10,14,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,10,10,15,"headbutt-low|headbutt-normal"],[167,10,10,15,"headbutt-low|headbutt-normal"],[193,12,14,20,"walk"],[204,10,10,15,"headbutt-high"],[209,12,12,30,"walk",[30,30,0]]],"gsc:national-park-area":[[10,10,12,30,"walk",[30,30,0]],[11,10,10,30,"walk",[30,30,0]],[13,10,12,30,"walk",[30,30,0]],[14,10,10,30,"walk",[30,30,0]],[16,10,14,10,"walk",[10,10,0]],[29,12,12,30,"walk",[30,30,0]],[32,12,12,30,"walk",[30,30,0]],[48,10,10,5,"walk",[0,0,5]],[54,12,12,30,"walk",[0,0,30]],[163,10,15,30,"walk",[0,0,30]],[165,14,14,20,"walk",[20,0,0]],[167,14,14,20,"walk",[0,0,20]],[191,12,14,20,"walk",[0,20,0]]],"gsc:johto-route-36-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[16,4,15,30,"walk",[30,30,0]],[29,12,12,30,"walk"],[32,12,12,30,"walk"],[37,13,15,10,"walk"],[58,5,15,10,"walk"],[69,5,5,20,"walk"],[92,5,5,4,"walk",[0,0,4]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[163,4,15,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[165,4,10,30,"walk|headbutt-low|headbutt-normal",[30,15,15]],[167,4,10,30,"walk|headbutt-low|headbutt-normal",[15,15,30]],[185,20,20,100,"squirt-bottle"],[204,10,10,15,"headbutt-high"],[234,13,13,5,"walk"]],"gsc:johto-route-37-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[16,13,15,30,"walk",[30,30,0]],[17,15,15,5,"walk",[5,5,0]],[37,14,16,10,"walk"],[58,14,16,30,"walk",[30,30,10]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[163,10,15,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[164,15,15,5,"walk",[4,0,5]],[165,10,15,30,"walk|headbutt-low|headbutt-normal",[30,15,15]],[167,10,15,30,"walk|headbutt-low|headbutt-normal",[15,15,30]],[168,15,15,4,"walk",[0,0,4]],[204,10,10,15,"headbutt-high"],[234,14,16,30,"walk"]],"gsc:burned-tower-1f":[[19,13,15,30,"walk"],[20,15,15,4,"walk"],[41,14,14,10,"walk"],[109,14,16,30,"walk"]],"gsc:burned-tower-b1f":[[19,14,16,30,"walk"],[41,15,15,10,"walk"],[109,12,16,30,"walk"],[110,16,16,1,"walk"],[126,14,16,10,"walk",[4,10,4]]],"gsc:johto-route-38-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[17,16,16,10,"walk",[10,10,0]],[19,16,16,30,"walk"],[20,16,16,30,"walk"],[52,16,16,30,"walk"],[81,16,16,20,"walk"],[83,16,16,10,"walk"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[128,13,13,5,"walk",[5,5,4]],[163,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[164,16,16,10,"walk",[0,0,10]],[165,10,10,15,"headbutt-low|headbutt-normal"],[167,10,10,15,"headbutt-low|headbutt-normal"],[204,10,10,15,"headbutt-high"],[209,13,16,30,"walk"],[241,13,13,5,"walk"]],"gsc:johto-route-39-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[17,16,16,10,"walk",[10,10,0]],[19,16,16,30,"walk"],[20,16,17,30,"walk"],[52,16,18,30,"walk"],[81,16,16,20,"walk"],[83,16,16,10,"walk",[10,10,0]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[128,15,15,5,"walk",[5,5,4]],[163,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[164,16,16,10,"walk",[0,0,10]],[165,10,10,15,"headbutt-low|headbutt-normal"],[167,10,10,15,"headbutt-low|headbutt-normal"],[204,10,10,15,"headbutt-high"],[241,15,15,5,"walk"]],"gsc:johto-sea-route-40-area":[[72,15,24,60,"surf"],[73,20,24,10,"surf"],[98,10,40,90,"old-rod|good-rod|super-rod|rock-smash"],[99,40,40,10,"super-rod"],[120,20,40,30,"good-rod|super-rod"],[129,10,20,70,"old-rod|good-rod"],[213,15,15,10,"rock-smash"],[222,20,40,30,"good-rod|super-rod"]],"gsc:johto-sea-route-41-area":[[72,10,24,60,"old-rod|good-rod|surf"],[73,20,40,30,"super-rod|surf"],[90,20,40,30,"good-rod|super-rod"],[129,10,20,70,"old-rod|good-rod"],[170,20,40,40,"good-rod|super-rod"],[171,40,40,10,"super-rod"],[226,20,24,10,"surf"]],"gsc:whirl-islands-1f":[[41,23,23,30,"walk"],[42,23,25,5,"walk"],[72,20,24,60,"surf"],[73,20,24,10,"surf"],[86,22,24,20,"walk",[20,20,10]],[98,10,40,40,"walk|old-rod|good-rod|super-rod"],[99,40,40,20,"super-rod"],[116,15,40,30,"good-rod|super-rod|surf"],[117,40,40,10,"super-rod"],[129,10,20,70,"old-rod|good-rod"]],"gsc:whirl-islands-b1f":[[41,24,24,30,"walk"],[42,24,26,5,"walk"],[86,23,25,20,"walk",[20,20,10]],[98,23,25,30,"walk"]],"gsc:whirl-islands-b2f":[[41,24,25,30,"walk"],[42,24,27,5,"walk"],[73,20,24,10,"surf"],[86,23,26,20,"walk",[20,20,10]],[98,10,40,40,"walk|old-rod|good-rod|super-rod"],[99,40,40,20,"super-rod"],[116,15,40,60,"good-rod|super-rod|surf"],[117,40,40,10,"super-rod"],[129,10,20,70,"old-rod|good-rod"],[249,40,70,100,"static"]],"gsc:whirl-islands-b3f":[[41,25,26,30,"walk"],[42,25,28,5,"walk"],[73,20,24,30,"surf"],[86,24,27,20,"walk",[20,20,10]],[98,10,40,40,"walk|old-rod|good-rod|super-rod"],[99,40,40,20,"super-rod"],[116,15,40,60,"good-rod|super-rod|surf"],[117,20,40,10,"super-rod|surf"],[129,10,20,70,"old-rod|good-rod"]],"gsc:johto-route-42-area":[[19,13,15,30,"walk",[20,20,30]],[20,15,16,20,"walk",[10,10,20]],[21,10,16,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[22,16,16,4,"walk",[4,4,0]],[23,10,13,30,"walk|headbutt-low|headbutt-normal",[30,30,15]],[24,15,15,5,"walk",[5,5,0]],[41,14,16,30,"walk",[0,0,30]],[42,16,16,10,"walk",[1,1,10]],[56,15,15,30,"walk"],[118,10,40,60,"old-rod|good-rod|super-rod|surf"],[119,20,40,10,"super-rod|surf"],[129,10,40,70,"old-rod|good-rod|super-rod"],[179,13,15,30,"walk"],[180,15,17,5,"walk"],[183,15,15,5,"walk",[0,0,5]],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:mt-mortar-1f":[[19,14,16,30,"walk"],[20,16,16,4,"walk"],[41,13,15,30,"walk"],[42,13,13,10,"walk"],[66,14,14,20,"walk"],[74,14,14,5,"walk"],[118,10,40,60,"old-rod|good-rod|super-rod|surf"],[119,20,40,10,"super-rod|surf"],[129,10,40,70,"old-rod|good-rod|super-rod"],[183,13,24,30,"walk|surf"]],"gsc:mt-mortar-b1f":[[19,16,16,10,"walk"],[20,16,18,4,"walk"],[41,15,17,30,"walk"],[42,17,17,20,"walk"],[66,16,16,20,"walk"],[74,16,16,5,"walk"],[118,10,40,60,"old-rod|good-rod|super-rod|surf"],[119,20,40,10,"super-rod|surf"],[129,10,40,70,"old-rod|good-rod|super-rod"],[183,16,24,30,"walk|surf"],[236,10,10,100,"gift"]],"gsc:mt-mortar-lower-cave":[[19,14,14,30,"walk"],[20,14,15,20,"walk",[10,10,20]],[41,14,15,10,"walk",[5,5,10]],[42,15,15,4,"walk"],[66,13,15,30,"walk"],[74,13,15,30,"walk"],[183,15,15,5,"walk",[0,0,5]]],"gsc:mt-mortar-upper-cave":[[20,30,30,20,"walk",[10,10,20]],[42,30,30,10,"walk",[4,4,10]],[66,28,28,5,"walk"],[67,32,32,30,"walk"],[74,31,31,30,"walk",[20,20,30]],[75,31,31,30,"walk"],[118,10,40,60,"old-rod|good-rod|super-rod|surf"],[119,25,40,10,"super-rod|surf"],[129,10,40,70,"old-rod|good-rod|super-rod"],[183,25,29,30,"walk|surf"]],"gsc:johto-route-43-area":[[17,16,17,30,"walk",[30,30,0]],[20,16,17,20,"walk",[5,5,20]],[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[48,10,17,30,"walk|headbutt-low|headbutt-normal",[15,15,30]],[49,17,17,4,"walk",[0,0,4]],[60,10,40,40,"old-rod|good-rod|super-rod"],[83,16,16,20,"walk",[20,20,0]],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod|surf"],[161,15,15,30,"walk",[30,30,0]],[162,15,17,10,"walk",[10,10,0]],[163,10,16,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[164,17,17,20,"walk",[0,0,20]],[179,15,15,10,"walk",[10,10,5]],[180,15,17,30,"walk"],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[203,15,15,30,"walk"],[204,10,10,15,"headbutt-high"],[214,10,10,15,"headbutt-high"]],"gsc:lake-of-rage-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[48,10,10,15,"headbutt-low|headbutt-normal"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,40,70,"old-rod|good-rod|super-rod|surf"],[130,15,40,100,"good-rod|super-rod|surf|static"],[163,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[204,10,10,15,"headbutt-high"]],"gsc:team-rocket-hq-area":[[74,21,21,100,"static"],[100,23,23,100,"static"],[101,23,23,100,"static"],[109,21,21,100,"static"]],"gsc:johto-route-44-area":[[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[60,10,40,60,"old-rod|good-rod|super-rod|surf|walk"],[61,24,29,10,"surf|walk"],[69,22,22,20,"walk"],[70,22,24,30,"walk"],[108,22,26,30,"walk",[30,30,10]],[114,23,23,30,"walk"],[129,10,40,70,"old-rod|good-rod|super-rod"],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[214,10,10,15,"headbutt-high"],[223,10,40,40,"old-rod|good-rod|super-rod"]],"gsc:ice-path-1f":[[41,22,22,20,"walk"],[42,22,25,30,"walk"],[124,20,22,5,"walk",[4,5,4]],[220,21,23,30,"walk"],[225,21,23,30,"walk",[20,20,30]]],"gsc:ice-path-b1f":[[41,22,22,20,"walk"],[42,22,25,30,"walk"],[124,20,22,5,"walk",[4,5,4]],[215,22,22,1,"walk",[0,0,1]],[220,21,24,30,"walk"],[225,22,24,30,"walk",[20,20,30]]],"gsc:ice-path-b2f":[[41,23,23,20,"walk"],[42,23,26,30,"walk"],[124,21,24,5,"walk",[4,5,4]],[215,22,24,4,"walk",[0,0,4]],[220,22,25,30,"walk"],[225,23,25,30,"walk",[20,20,30]]],"gsc:ice-path-b3f":[[41,24,24,20,"walk"],[42,24,25,30,"walk"],[124,22,26,5,"walk",[5,5,4]],[215,22,26,5,"walk",[0,0,5]],[220,23,26,30,"walk"],[225,24,26,30,"walk",[20,20,30]]],"gsc:johto-route-45-area":[[21,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[74,23,23,30,"walk"],[75,23,27,30,"walk"],[129,5,40,70,"old-rod|good-rod|super-rod|surf"],[147,20,40,30,"good-rod|super-rod"],[148,40,40,10,"super-rod"],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[207,24,24,20,"walk"],[214,10,10,15,"headbutt-high"],[216,20,20,10,"walk"],[227,27,27,4,"walk"],[231,20,20,10,"walk"],[232,25,30,10,"walk",[10,10,0]]],"gsc:johto-route-46-area":[[19,2,3,30,"walk",[20,20,30]],[21,2,10,50,"walk|headbutt-low|headbutt-normal|headbutt-high"],[39,3,5,4,"walk"],[74,2,4,30,"walk"],[190,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[214,10,10,15,"headbutt-high"],[231,2,2,5,"walk",[5,0,0]]],"gsc:dragons-den-area":[[129,10,40,70,"old-rod|good-rod|super-rod|surf"],[147,10,40,100,"good-rod|super-rod|surf|gift"],[148,40,40,10,"super-rod"]],"gsc:kanto-route-26-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[20,28,30,30,"walk"],[23,10,10,15,"headbutt-low|headbutt-normal"],[24,30,30,5,"walk",[5,4,4]],[28,28,28,30,"walk"],[72,10,34,60,"old-rod|good-rod|surf"],[73,30,40,20,"super-rod|surf"],[77,32,32,20,"walk"],[84,28,30,30,"walk",[30,30,0]],[85,30,30,5,"walk",[5,4,0]],[90,20,40,30,"good-rod|super-rod"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,20,70,"old-rod|good-rod"],[163,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[164,28,32,30,"walk",[0,0,30]],[170,20,40,40,"good-rod|super-rod"],[171,40,40,10,"super-rod"],[195,30,32,5,"walk",[1,0,5]],[204,10,10,15,"headbutt-high"]],"gsc:kanto-route-27-area":[[10,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[11,10,10,15,"headbutt-low|headbutt-normal"],[12,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[13,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[14,10,10,15,"headbutt-low|headbutt-normal"],[15,10,10,5,"headbutt-low|headbutt-normal|headbutt-high"],[20,28,30,30,"walk"],[23,10,10,15,"headbutt-low|headbutt-normal"],[24,28,28,30,"walk"],[28,30,30,4,"walk"],[72,10,24,60,"old-rod|good-rod|surf"],[73,20,40,20,"super-rod|surf"],[77,32,32,5,"walk"],[84,28,30,30,"walk",[30,30,0]],[85,30,30,4,"walk",[4,4,0]],[90,20,40,30,"good-rod|super-rod"],[102,10,10,10,"headbutt-low|headbutt-normal|headbutt-high"],[129,10,20,70,"old-rod|good-rod"],[163,10,10,50,"headbutt-low|headbutt-normal|headbutt-high"],[164,28,32,30,"walk",[0,0,30]],[170,20,40,40,"good-rod|super-rod"],[171,40,40,10,"super-rod"],[195,28,32,30,"walk",[10,0,30]],[204,10,10,15,"headbutt-high"]],"gsc:kanto-victory-road-1-1f":[[28,35,35,5,"walk",[5,5,0]],[42,32,34,30,"walk"],[75,32,40,30,"walk"],[95,32,36,20,"walk"],[111,32,35,30,"walk",[30,30,4]],[112,35,35,4,"walk",[4,4,0]],[217,33,33,20,"walk"],[232,33,33,20,"walk"]],"gsc:kanto-victory-road-1-2f":[[28,35,35,5,"walk",[5,5,0]],[42,32,34,30,"walk"],[75,32,40,30,"walk"],[95,32,36,20,"walk"],[111,32,35,30,"walk",[30,30,4]],[112,35,35,4,"walk",[4,4,0]],[217,33,33,20,"walk"],[232,33,33,20,"walk"]],"gsc:kanto-victory-road-1-3f":[[28,35,35,5,"walk",[5,5,0]],[42,32,34,30,"walk"],[75,32,40,30,"walk"],[95,32,36,20,"walk"],[111,32,35,30,"walk",[30,30,4]],[112,35,35,4,"walk",[4,4,0]],[217,33,33,20,"walk"],[232,33,33,20,"walk"]],"gsc:ruins-of-alph-outside":[[60,10,40,40,"old-rod|good-rod|super-rod"],[129,10,40,70,"old-rod|good-rod|super-rod"],[177,18,24,30,"walk"],[194,15,22,60,"surf|walk"],[195,14,24,30,"surf|walk"],[235,20,22,5,"walk"]],"gsc:kanto-route-22-area":[[19,3,7,30,"walk"],[21,3,5,30,"walk",[30,30,0]],[22,7,7,4,"walk",[4,4,0]],[60,3,40,60,"old-rod|good-rod|super-rod|surf|walk"],[61,10,14,10,"surf"],[77,6,6,5,"walk"],[84,4,4,10,"walk",[10,10,0]],[129,10,40,70,"old-rod|good-rod|super-rod"]],"gsc:kanto-route-28-area":[[24,42,42,10,"walk",[10,10,0]],[42,40,42,20,"walk",[0,0,20]],[60,10,44,60,"old-rod|good-rod|super-rod|surf"],[61,40,44,30,"surf|walk",[10,10,30]],[77,40,40,30,"walk"],[78,40,42,20,"walk",[20,20,5]],[84,41,41,5,"walk",[5,5,0]],[85,43,43,4,"walk",[4,4,0]],[114,39,39,30,"walk"],[129,10,40,70,"old-rod|good-rod|super-rod"],[215,40,40,10,"walk",[0,0,10]],[217,40,40,20,"walk"],[232,40,40,20,"walk"]],"gsc:mt-silver-outside":[[24,42,42,20,"walk",[20,20,0]],[42,40,44,20,"walk",[0,0,20]],[60,10,40,40,"old-rod|good-rod|super-rod|surf"],[61,35,44,60,"surf|walk"],[77,42,42,30,"walk"],[78,44,44,10,"walk"],[84,41,41,5,"walk",[5,5,0]],[85,43,43,4,"walk",[4,4,0]],[114,41,41,30,"walk"],[129,10,40,70,"old-rod|good-rod|super-rod"],[215,38,42,5,"walk",[0,0,5]],[217,42,42,20,"walk"],[232,42,42,20,"walk"]],"gsc:mt-silver-1f":[[42,45,46,5,"walk"],[75,43,43,30,"walk"],[95,42,42,30,"walk"],[126,45,45,10,"walk"],[217,44,44,30,"walk"],[232,44,44,30,"walk"],[246,15,20,4,"walk"]],"gsc:mt-silver-2f":[[42,46,48,30,"walk",[30,30,20]],[47,46,48,10,"walk"],[55,40,48,30,"walk|surf"],[67,48,48,30,"walk",[30,30,0]],[118,10,40,40,"old-rod|good-rod|super-rod|surf"],[119,35,44,60,"super-rod|surf"],[129,10,40,70,"old-rod|good-rod|super-rod"],[195,45,45,30,"walk"],[200,45,45,10,"walk",[0,0,10]],[217,47,47,20,"walk"],[232,47,47,20,"walk"],[246,15,20,4,"walk"]],"gsc:mt-silver-top":[[42,48,53,30,"walk"],[55,45,51,5,"walk"],[75,48,48,20,"walk"],[95,48,48,30,"walk"],[217,50,50,10,"walk"],[232,50,50,10,"walk"],[246,15,20,5,"walk",[5,5,4]],[247,20,20,1,"walk",[1,1,0]]],"rse:hoenn-route-101-area":[[252,5,5,100,"gift"],[255,5,5,100,"gift"],[258,5,5,100,"gift"],[261,2,3,20,"walk"],[263,2,3,20,"walk"],[265,2,3,20,"walk"]],"rse:hoenn-route-102-area":[[118,5,30,30,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[183,5,35,60,"surf"],[261,3,4,20,"walk"],[263,3,4,20,"walk"],[265,3,4,20,"walk"],[270,3,4,10,"walk"],[273,3,4,10,"walk"],[280,4,4,4,"walk"],[283,3,30,1,"surf|walk"],[341,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-103-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[261,2,4,20,"walk"],[263,2,4,20,"walk"],[278,2,30,30,"surf|walk"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-104-area":[[129,5,45,70,"good-rod|old-rod|super-rod"],[183,4,5,10,"walk"],[261,4,5,20,"walk"],[263,4,5,20,"walk"],[265,4,5,20,"walk"],[276,4,5,5,"walk"],[278,3,30,60,"surf|walk"],[279,25,30,4,"surf"]],"rse:petalburg-woods-area":[[261,5,6,20,"walk"],[263,5,6,20,"walk"],[265,5,6,20,"walk"],[266,5,5,10,"walk"],[268,5,5,10,"walk"],[276,5,6,4,"walk"],[285,5,6,10,"walk"],[287,5,6,4,"walk"]],"rse:hoenn-route-116-area":[[63,7,7,10,"walk"],[261,6,8,20,"walk"],[263,6,8,20,"walk"],[276,6,8,10,"walk"],[290,6,7,10,"walk"],[293,6,7,20,"walk"],[300,7,8,1,"walk"]],"rse:rusturf-tunnel-area":[[293,5,8,20,"walk"]],"rse:hoenn-route-105-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-106-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"]],"rse:granite-cave-1f":[[41,7,8,20,"walk"],[63,8,8,10,"walk"],[74,6,9,4,"walk"],[296,6,10,20,"walk"]],"rse:granite-cave-1fsmall-room":[[41,7,8,20,"walk"],[63,8,8,10,"walk"],[296,6,10,20,"walk"],[304,7,8,4,"walk"]],"rse:granite-cave-b1f":[[41,9,10,20,"walk"],[63,9,9,10,"walk"],[296,10,11,5,"walk"],[302,9,11,4,"walk"],[303,9,11,4,"walk"],[304,9,11,20,"walk"]],"rse:granite-cave-b2f":[[41,10,11,20,"walk"],[63,10,10,10,"walk"],[74,5,20,60,"rock-smash"],[299,10,20,30,"rock-smash"],[302,10,12,5,"walk"],[303,10,12,5,"walk"],[304,10,12,20,"walk"]],"rse:hoenn-route-107-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-108-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"]],"rse:abandoned-ship-area":[[72,5,35,60,"good-rod|old-rod|super-rod|surf"],[73,20,35,15,"super-rod|surf"],[129,5,30,70,"good-rod|old-rod"]],"rse:hoenn-route-109-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-110-area":[[43,13,13,10,"walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[261,12,12,20,"walk"],[263,12,12,20,"walk"],[278,10,30,30,"surf|walk"],[279,25,30,4,"surf"],[309,12,13,20,"walk"],[311,12,13,10,"walk"],[312,12,13,10,"walk"],[316,12,13,10,"walk"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-117-area":[[43,13,14,20,"walk"],[118,5,30,30,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[183,5,35,60,"surf|walk"],[261,13,14,20,"walk"],[263,13,14,20,"walk"],[273,13,13,1,"walk"],[283,13,30,1,"surf|walk"],[313,13,14,5,"walk"],[314,13,14,5,"walk"],[315,13,14,20,"walk"],[341,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-112-area":[[66,14,16,10,"walk"],[183,14,16,10,"walk"],[322,14,16,20,"walk"]],"rse:fiery-path-area":[[66,15,16,10,"walk"],[88,14,16,20,"walk"],[109,14,16,20,"walk"],[218,15,15,10,"walk"],[322,15,16,20,"walk"],[324,14,16,10,"walk"]],"rse:hoenn-route-113-area":[[27,14,16,10,"walk"],[218,14,16,10,"walk"],[227,16,16,4,"walk"],[327,14,16,20,"walk"]],"rse:jagged-pass-area":[[66,18,22,10,"walk"],[322,18,22,20,"walk"],[325,18,22,10,"walk"]],"rse:hoenn-route-114-area":[[74,5,20,60,"rock-smash"],[118,5,30,30,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[183,5,35,60,"surf"],[270,15,16,20,"walk"],[271,16,18,10,"walk"],[273,15,16,20,"walk"],[274,15,18,5,"walk"],[283,15,30,1,"surf|walk"],[333,15,17,20,"walk"],[335,15,17,10,"walk"],[336,15,17,10,"walk"],[339,10,45,40,"good-rod|super-rod"]],"rse:meteor-falls-area":[[41,5,35,60,"surf|walk"],[118,5,30,30,"good-rod|old-rod"],[129,5,30,70,"good-rod|old-rod"],[337,5,35,10,"surf|walk"],[338,5,35,10,"surf|walk"],[339,10,45,40,"good-rod|super-rod"]],"rse:meteor-falls-b1f":[[42,30,40,60,"surf|walk"],[118,5,30,30,"good-rod|old-rod"],[129,5,30,70,"good-rod|old-rod"],[337,5,39,10,"surf|walk"],[338,5,39,10,"surf|walk"],[339,10,35,40,"good-rod|super-rod"],[340,30,45,15,"super-rod"]],"rse:hoenn-route-111-area":[[27,19,21,20,"walk"],[74,5,20,60,"rock-smash"],[118,5,30,30,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[183,5,35,60,"surf"],[283,20,30,1,"surf"],[328,19,21,20,"walk"],[331,19,22,10,"walk"],[339,10,45,40,"good-rod|super-rod"],[343,19,22,10,"walk"]],"rse:mirage-tower-area":[[27,20,24,20,"walk"],[328,20,24,20,"walk"]],"rse:new-mauville-entrance":[[81,22,26,20,"walk"],[100,22,26,20,"walk"]],"rse:new-mauville-area":[[81,22,26,20,"walk"],[82,26,26,1,"walk"],[100,22,26,100,"walk|static"],[101,26,30,100,"walk|static"]],"rse:hoenn-route-118-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[263,24,26,20,"walk"],[264,26,26,10,"walk"],[278,10,30,30,"surf|walk"],[279,25,30,4,"surf"],[309,24,26,20,"walk"],[310,26,26,10,"walk"],[318,10,45,40,"good-rod|super-rod"],[319,30,35,40,"super-rod"],[352,25,25,1,"walk"]],"rse:hoenn-route-123-area":[[43,26,28,10,"walk"],[44,28,28,5,"walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[261,26,26,20,"walk"],[262,26,28,10,"walk"],[263,26,26,20,"walk"],[264,26,28,10,"walk"],[278,10,30,30,"surf|walk"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"],[352,25,25,1,"walk"],[353,26,28,20,"walk"],[355,26,28,20,"walk"]],"rse:hoenn-route-119-area":[[43,24,27,10,"walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[263,25,27,20,"walk"],[264,25,27,20,"walk"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[318,10,45,40,"good-rod|super-rod"],[349,20,25,50,"feebas-tile-fishing"],[352,25,30,100,"walk|devon-scope"],[357,25,27,4,"walk"]],"rse:hoenn-route-120-area":[[43,25,27,10,"walk"],[118,5,30,30,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[183,5,35,60,"surf|walk"],[261,25,25,20,"walk"],[262,25,27,20,"walk"],[263,25,25,20,"walk"],[264,25,27,20,"walk"],[273,25,25,1,"walk"],[283,20,30,1,"surf|walk"],[339,10,45,40,"good-rod|super-rod"],[352,25,30,100,"walk|devon-scope"],[359,25,27,4,"walk"]],"rse:hoenn-route-121-area":[[43,26,28,10,"walk"],[44,28,28,5,"walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[261,26,26,20,"walk"],[262,26,28,10,"walk"],[263,26,26,20,"walk"],[264,26,28,10,"walk"],[278,10,30,30,"surf|walk"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"],[352,25,25,1,"walk"],[353,26,28,20,"walk"],[355,26,28,20,"walk"]],"rse:hoenn-safari-zone-se":[[25,25,27,4,"walk"],[43,25,27,20,"walk"],[44,25,25,5,"walk"],[84,25,25,10,"walk"],[177,25,25,10,"walk"],[202,27,29,5,"walk"],[203,25,27,10,"walk"]],"rse:hoenn-safari-zone-sw":[[25,25,27,4,"walk"],[43,25,27,20,"walk"],[44,25,25,5,"walk"],[54,20,35,60,"surf"],[84,25,27,10,"walk"],[118,5,35,40,"good-rod|old-rod|super-rod"],[119,25,40,15,"super-rod"],[129,5,30,70,"good-rod|old-rod"],[177,25,25,10,"walk"],[202,27,29,5,"walk"],[203,25,27,10,"walk"]],"rse:hoenn-safari-zone-neacro-bike-area":[[43,27,29,20,"walk"],[44,29,31,10,"walk"],[74,5,30,60,"rock-smash"],[177,27,29,10,"walk"],[178,29,31,4,"walk"],[214,27,29,4,"walk"],[231,27,29,20,"walk"]],"rse:hoenn-safari-zone-nwmach-bike-area":[[43,27,29,20,"walk"],[44,29,31,10,"walk"],[54,20,35,60,"surf"],[55,25,40,4,"surf"],[84,27,29,10,"walk"],[85,29,31,4,"walk"],[111,27,29,20,"walk"],[118,5,35,40,"good-rod|old-rod|super-rod"],[119,25,40,15,"super-rod"],[127,27,29,4,"walk"],[129,5,30,70,"good-rod|old-rod"]],"rse:hoenn-route-122-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:mt-pyre-1f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-2f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-3f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-4f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-5f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-6f":[[353,22,29,20,"walk"],[355,22,29,20,"walk"]],"rse:mt-pyre-outside":[[37,25,29,10,"walk"],[278,26,28,4,"walk"],[307,27,29,20,"walk"],[353,27,29,20,"walk"],[355,27,29,20,"walk"]],"rse:mt-pyre-summit":[[353,24,30,20,"walk"],[355,24,30,20,"walk"],[358,28,28,1,"walk"]],"rse:team-aqua-hideout-area":[[101,30,30,100,"static"]],"rse:hoenn-route-124-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-125-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:shoal-cave-high-tide":[[41,5,35,30,"surf|walk"],[42,32,32,4,"walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[320,10,45,40,"good-rod|super-rod"],[363,25,35,20,"surf|walk"]],"rse:shoal-cave-low-tide":[[41,26,32,20,"walk"],[42,32,32,4,"walk"],[363,26,32,20,"walk"]],"rse:shoal-cave-b1f":[[41,26,32,20,"walk"],[42,32,32,4,"walk"],[363,26,32,20,"walk"]],"rse:shoal-cave-b2f":[[41,26,32,20,"walk"],[42,32,32,4,"walk"],[363,26,32,20,"walk"]],"rse:shoal-cave-b3f":[[41,26,30,20,"walk"],[42,30,32,4,"walk"],[361,26,30,5,"walk"],[363,26,32,20,"walk"]],"rse:magma-hideout-area":[[74,27,30,20,"walk"],[75,30,33,5,"walk"],[324,28,30,20,"walk"]],"rse:hoenn-route-128-area":[[72,5,35,60,"old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[222,30,35,15,"super-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"],[370,10,35,40,"good-rod|super-rod"]],"rse:hoenn-route-124-underwater":[[170,20,30,30,"seaweed"],[366,20,35,60,"seaweed"],[369,30,35,4,"seaweed"]],"rse:hoenn-route-126-underwater":[[170,20,30,30,"seaweed"],[366,20,35,60,"seaweed"],[369,30,35,4,"seaweed"]],"rse:seafloor-cavern-area":[[41,5,35,30,"surf|walk"],[42,30,36,4,"surf|walk"],[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-126-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:cave-of-origin-entrance":[[41,28,35,20,"walk"],[42,33,36,4,"walk"]],"rse:cave-of-origin-1f":[[41,30,34,20,"walk"],[42,33,36,4,"walk"],[302,30,34,10,"walk"],[303,30,34,10,"walk"]],"rse:cave-of-origin-b1f":[[41,30,34,20,"walk"],[42,33,36,4,"walk"],[302,30,34,10,"walk"],[303,30,34,10,"walk"]],"rse:cave-of-origin-b2f":[[41,30,34,20,"walk"],[42,33,36,4,"walk"],[302,30,34,10,"walk"],[303,30,34,10,"walk"]],"rse:cave-of-origin-b3f":[[41,30,34,20,"walk"],[42,33,36,4,"walk"],[302,30,34,10,"walk"],[303,30,34,10,"walk"]],"rse:cave-of-origin-b4f":[[382,45,45,100,"static"],[383,45,45,100,"static"]],"rse:hoenn-route-127-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-129-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"],[321,25,40,1,"surf"]],"rse:hoenn-route-130-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"],[360,5,50,20,"walk"]],"rse:hoenn-route-131-area":[[72,5,35,60,"good-rod|old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-132-area":[[72,5,35,60,"good-rod|old-rod|surf"],[116,25,30,15,"super-rod"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-133-area":[[72,5,35,60,"good-rod|old-rod|surf"],[116,25,30,15,"super-rod"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:hoenn-route-134-area":[[72,5,35,60,"good-rod|old-rod|surf"],[116,25,30,15,"super-rod"],[129,5,30,70,"good-rod|old-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[319,30,35,40,"super-rod"],[320,10,45,40,"good-rod|super-rod"]],"rse:ever-grande-city-area":[[72,5,35,60,"old-rod|surf"],[129,5,30,70,"good-rod|old-rod"],[222,30,35,15,"super-rod"],[278,10,30,30,"surf"],[279,25,30,4,"surf"],[320,10,45,40,"good-rod|super-rod"],[370,10,35,40,"good-rod|super-rod"]],"rse:hoenn-victory-road-1f":[[41,36,36,10,"walk"],[42,38,40,20,"walk"],[293,36,36,4,"walk"],[294,40,40,10,"walk"],[296,36,36,10,"walk"],[297,38,40,20,"walk"],[304,36,36,4,"walk"],[305,40,40,10,"walk"]],"rse:hoenn-victory-road-b1f":[[42,38,42,20,"walk"],[74,30,40,30,"rock-smash"],[75,30,40,60,"rock-smash"],[297,38,42,20,"walk"],[303,38,38,4,"walk"],[305,40,42,10,"walk"],[307,38,38,4,"walk"],[308,40,40,10,"walk"]],"rse:hoenn-victory-road-b2f":[[42,25,44,60,"surf|walk"],[118,5,30,30,"good-rod|old-rod"],[129,5,30,70,"good-rod|old-rod"],[302,40,44,20,"walk"],[303,40,44,20,"walk"],[305,40,44,10,"walk"],[308,40,44,10,"walk"],[339,10,35,40,"good-rod|super-rod"],[340,30,45,15,"super-rod"]],"rse:meteor-falls-back":[[42,30,40,60,"surf|walk"],[118,5,30,30,"good-rod|old-rod"],[129,5,30,70,"good-rod|old-rod"],[337,5,39,10,"surf|walk"],[338,5,39,10,"surf|walk"],[339,10,35,40,"good-rod|super-rod"],[340,30,45,15,"super-rod"]],"rse:desert-ruins-area":[[377,40,40,100,"static"]],"dppt:sinnoh-route-201-area":[[387,5,5,100,"gift"],[390,5,5,100,"gift"],[393,5,5,100,"gift"],[396,2,3,20,"walk"],[399,2,3,20,"walk"],[401,3,3,10,"walk",[10,0,10]]],"dppt:lake-verity-before-galactic-intervention":[[54,20,40,60,"surf"],[55,20,40,5,"surf"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod|good-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[387,5,5,100,"gift"],[390,5,5,100,"gift"],[393,5,5,100,"gift"],[396,2,4,20,"walk"],[399,2,4,20,"walk"]],"dppt:sinnoh-route-202-area":[[396,2,4,10,"walk"],[399,2,4,20,"walk"],[401,3,4,10,"walk",[10,0,10]],[403,3,4,20,"walk"]],"dppt:sinnoh-route-203-area":[[41,4,5,10,"walk",[0,0,10]],[54,20,40,60,"surf"],[55,20,40,5,"surf"],[63,4,5,10,"walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[396,4,7,20,"walk"],[399,4,7,10,"walk"],[401,4,5,10,"walk",[10,0,10]],[403,4,5,20,"walk"]],"dppt:oreburgh-gate-1f":[[41,5,8,20,"walk"],[54,5,7,20,"walk"],[74,4,8,20,"walk"]],"dppt:oreburgh-mine-1f":[[41,5,7,10,"walk"],[74,4,9,20,"walk"],[95,6,8,5,"walk"]],"dppt:oreburgh-mine-b1f":[[41,6,8,10,"walk"],[74,5,10,20,"walk"],[95,7,9,5,"walk"]],"dppt:sinnoh-route-204-south-towards-jubilife-city":[[41,3,4,10,"walk",[0,0,10]],[54,20,40,60,"surf"],[55,20,40,5,"surf"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[265,4,4,10,"walk",[10,10,0]],[396,4,6,20,"walk"],[399,4,6,20,"walk"],[401,3,4,10,"walk",[10,0,10]],[403,4,5,10,"walk"],[406,3,5,10,"walk"]],"dppt:sinnoh-route-204-north-towards-floaroma-town":[[41,6,8,10,"walk",[0,0,10]],[54,20,40,60,"surf"],[55,20,40,5,"surf"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[265,9,9,10,"walk",[10,10,0]],[396,6,11,20,"walk"],[399,6,11,20,"walk"],[401,6,9,10,"walk",[10,0,10]],[403,6,10,10,"walk"],[406,6,10,10,"walk"]],"dppt:floaroma-meadow-area":[[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-205-south-towards-floaroma-town":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[90,20,50,15,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"surf"],[279,20,40,4,"surf"],[399,9,10,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[417,9,11,5,"walk"],[418,8,11,20,"walk"],[420,5,15,20,"honey-tree"],[422,8,30,60,"walk|surf"],[423,20,40,5,"surf"],[446,5,15,100,"honey-tree"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod"]],"dppt:valley-windworks-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[90,20,50,15,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"surf"],[279,20,40,4,"surf"],[399,8,8,10,"walk"],[403,10,10,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[417,7,11,20,"walk"],[418,7,11,20,"walk"],[420,5,15,20,"honey-tree"],[422,7,30,60,"walk|surf"],[423,20,40,5,"surf"],[425,15,22,100,"static"],[446,5,15,100,"honey-tree"],[456,10,25,40,"good-rod"],[457,30,55,40,"super-rod"]],"dppt:eterna-forest-area":[[163,12,12,10,"walk",[0,0,10]],[190,5,15,10,"honey-tree"],[198,10,11,10,"walk",[0,0,10]],[200,10,11,10,"walk",[0,0,10]],[214,5,15,5,"honey-tree"],[265,5,15,40,"walk|honey-tree"],[266,5,15,20,"walk|honey-tree"],[267,12,14,1,"walk"],[268,5,15,20,"walk|honey-tree"],[269,12,14,1,"walk"],[399,12,12,10,"walk"],[401,10,12,10,"walk",[10,0,10]],[406,10,12,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[427,10,11,20,"walk"],[446,5,15,100,"honey-tree"]],"dppt:old-chateau-entrance":[[92,12,17,20,"walk"]],"dppt:old-chateau-dining-room":[[92,12,17,20,"walk"]],"dppt:old-chateau-2f":[[92,12,17,20,"walk"]],"dppt:sinnoh-route-205-east-towards-eterna-city":[[54,20,40,60,"surf"],[55,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[163,12,12,10,"walk",[0,0,10]],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree|walk",[10,10,0]],[266,5,15,20,"honey-tree|walk"],[267,15,15,1,"walk"],[268,5,15,20,"honey-tree|walk"],[269,15,15,1,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[399,10,14,20,"walk"],[401,12,13,10,"walk",[10,0,10]],[406,12,12,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[417,11,11,5,"walk"],[418,10,12,20,"walk"],[420,5,15,20,"honey-tree"],[422,11,11,10,"walk"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-206-area":[[41,15,17,10,"walk",[0,0,10]],[66,17,19,10,"walk"],[74,14,18,20,"walk"],[77,14,17,20,"walk"],[190,5,15,10,"honey-tree"],[207,16,18,10,"walk"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[401,14,14,10,"walk",[10,0,0]],[402,14,18,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[434,14,16,20,"walk"],[436,15,15,5,"walk"],[446,5,15,100,"honey-tree"]],"dppt:wayward-cave-1f":[[41,14,19,20,"walk"],[74,15,20,20,"walk"],[95,18,20,10,"walk"],[436,14,20,20,"walk"]],"dppt:wayward-cave-b1f":[[41,15,19,20,"walk"],[74,16,20,20,"walk"],[95,18,20,10,"walk"],[436,15,20,20,"walk"],[443,15,20,10,"walk"]],"dppt:sinnoh-route-207-area":[[41,5,6,10,"walk",[0,0,10]],[66,5,8,20,"walk"],[74,5,7,20,"walk"],[77,5,7,10,"walk"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[401,5,6,10,"walk",[10,0,10]],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:mt-coronet-1f-route-207":[[35,17,17,10,"walk",[10,0,10]],[41,14,40,60,"walk|surf"],[42,20,40,5,"surf"],[66,15,20,20,"walk"],[74,14,19,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,20,55,40,"super-rod"],[173,14,14,10,"walk",[10,4,4]],[299,18,18,5,"walk"],[307,15,20,10,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[433,15,19,5,"walk"],[436,18,18,20,"walk"]],"dppt:mt-coronet-b1f":[[35,30,32,10,"walk"],[41,20,40,60,"surf"],[42,20,40,10,"walk|surf"],[67,31,35,10,"walk"],[75,31,34,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[299,33,33,5,"walk"],[307,31,35,20,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[349,10,20,50,"feebas-tile-fishing"],[433,30,34,5,"walk"],[436,33,33,20,"walk"]],"dppt:sinnoh-route-208-area":[[41,16,19,10,"walk",[0,0,10]],[54,16,40,60,"walk|surf"],[55,20,40,5,"surf"],[66,16,17,10,"walk"],[118,10,25,40,"good-rod"],[119,30,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[280,17,18,10,"walk"],[307,16,17,10,"walk"],[315,19,20,10,"walk"],[339,10,25,40,"good-rod"],[340,20,50,40,"super-rod"],[399,16,18,20,"walk"],[400,17,20,10,"walk"],[406,18,19,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-209-area":[[41,16,19,10,"walk",[0,0,10]],[54,20,40,60,"surf"],[55,20,40,5,"surf"],[92,16,16,10,"walk",[0,0,10]],[113,16,19,1,"walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[280,17,19,10,"walk",[10,10,5]],[315,19,20,20,"walk"],[355,17,17,10,"walk",[0,0,10]],[396,16,16,20,"walk"],[397,16,19,10,"walk"],[400,16,19,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[438,16,16,10,"walk",[10,1,1]],[439,16,16,10,"walk",[10,1,1]],[442,25,25,100,"static"],[446,5,15,100,"honey-tree"]],"dppt:lost-tower-1f":[[41,16,19,20,"walk"],[92,16,20,20,"walk"],[198,17,17,10,"walk",[0,0,10]],[200,17,17,10,"walk",[0,0,10]],[355,17,19,10,"walk",[0,0,10]]],"dppt:lost-tower-2f":[[41,17,19,20,"walk"],[92,17,20,20,"walk"],[198,18,18,10,"walk",[0,0,10]],[200,18,18,10,"walk",[0,0,10]],[355,17,19,10,"walk",[0,0,10]]],"dppt:lost-tower-3f":[[41,18,20,20,"walk"],[42,19,21,1,"walk"],[92,18,21,20,"walk"],[198,19,19,10,"walk",[0,0,10]],[200,19,19,10,"walk",[0,0,10]],[355,18,20,10,"walk",[0,0,10]]],"dppt:lost-tower-4f":[[41,18,21,20,"walk"],[42,20,21,4,"walk"],[92,18,21,20,"walk"],[198,20,20,10,"walk",[0,0,10]],[200,20,20,10,"walk",[0,0,10]],[355,18,20,10,"walk",[0,0,10]]],"dppt:lost-tower-5f":[[41,19,21,20,"walk"],[42,21,23,5,"walk"],[92,19,22,20,"walk"],[198,21,21,10,"walk",[0,0,10]],[200,21,21,10,"walk",[0,0,10]],[355,19,21,10,"walk",[0,0,10]]],"dppt:solaceon-ruins-1f":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-2f":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-b1f-a":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-b2f-a":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-b3f-a":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-b4f-a":[[201,14,30,20,"walk"]],"dppt:solaceon-ruins-b5f":[[201,14,30,20,"walk"]],"dppt:sinnoh-route-210-south-towards-solaceon-town":[[74,18,19,20,"walk"],[77,18,21,20,"walk"],[113,20,21,1,"walk"],[123,19,21,10,"walk",[10,5,5]],[163,20,20,10,"walk",[0,0,10]],[164,21,21,10,"walk",[0,0,10]],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[315,20,21,10,"walk"],[397,19,19,20,"walk"],[402,18,19,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[438,18,20,10,"walk",[10,1,1]],[439,18,20,10,"walk",[10,1,1]],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-215-area":[[63,19,20,10,"walk"],[64,20,22,5,"walk"],[74,20,22,20,"walk"],[77,21,22,20,"walk"],[108,20,20,10,"walk"],[123,20,22,10,"walk",[10,5,5]],[183,20,22,20,"walk"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[397,19,22,20,"walk"],[402,20,22,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-214-area":[[41,22,22,10,"walk",[0,0,10]],[54,20,40,60,"surf"],[55,20,40,5,"surf"],[74,21,22,20,"walk"],[75,22,24,20,"walk"],[77,23,24,20,"walk"],[111,21,24,10,"walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[185,23,24,10,"walk"],[190,5,15,10,"honey-tree"],[203,24,24,10,"walk"],[214,5,15,5,"honey-tree"],[228,22,24,10,"walk"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[402,23,24,10,"walk",[5,5,10]],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[434,23,24,10,"walk"],[446,5,15,100,"honey-tree"]],"dppt:ruin-maniac-cave-0-9-different-unown-caught":[[74,21,23,20,"walk"],[449,22,24,4,"walk"]],"dppt:valor-lakefront-area":[[74,20,20,20,"walk"],[75,21,22,10,"walk",[10,10,4]],[203,21,28,20,"walk"],[228,27,28,10,"walk"],[397,21,28,10,"walk"],[400,21,27,20,"walk"],[402,21,27,10,"walk",[10,5,10]]],"dppt:sinnoh-route-213-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[223,10,25,40,"good-rod"],[224,20,55,40,"super-rod"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"walk|surf"],[279,20,40,4,"surf"],[319,40,55,15,"super-rod"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[418,20,25,20,"walk"],[419,22,22,5,"walk"],[420,5,15,20,"honey-tree"],[422,20,30,20,"walk|surf"],[423,20,40,1,"surf"],[441,23,25,10,"walk",[10,10,0]],[446,5,15,100,"honey-tree"]],"dppt:great-marsh-area-1":[[46,26,30,5,"walk"],[54,20,40,4,"surf"],[55,26,26,5,"walk"],[102,26,30,5,"walk"],[114,28,31,5,"walk"],[115,26,30,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,15,55,40,"good-rod|super-rod"],[163,24,24,10,"walk",[0,0,10]],[164,26,30,10,"walk",[0,0,10]],[183,20,30,30,"walk|surf"],[193,26,31,5,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,26,30,5,"walk"],[298,24,26,5,"walk"],[315,26,26,5,"walk"],[316,26,30,5,"walk"],[318,15,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[352,28,30,5,"walk"],[357,28,30,10,"walk",[10,10,5]],[396,26,26,10,"walk",[10,10,0]],[397,26,26,5,"walk"],[399,26,26,5,"walk"],[400,25,28,20,"walk"],[406,24,24,10,"walk",[10,10,0]],[451,26,30,5,"walk"],[452,26,30,5,"walk"],[453,26,30,5,"walk"],[454,26,30,5,"walk"],[455,26,30,5,"walk"]],"dppt:great-marsh-area-2":[[46,26,30,5,"walk"],[54,20,40,4,"surf"],[55,26,26,5,"walk"],[102,26,30,5,"walk"],[114,28,31,5,"walk"],[115,26,30,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,15,55,40,"good-rod|super-rod"],[163,24,24,10,"walk",[0,0,10]],[164,26,30,10,"walk",[0,0,10]],[183,20,30,30,"walk|surf"],[193,26,31,5,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,26,30,5,"walk"],[298,24,26,5,"walk"],[315,26,26,5,"walk"],[316,26,30,5,"walk"],[318,15,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[352,28,30,5,"walk"],[357,28,30,10,"walk",[10,10,5]],[396,26,26,10,"walk",[10,10,0]],[397,26,26,5,"walk"],[399,26,26,5,"walk"],[400,25,28,20,"walk"],[406,24,24,10,"walk",[10,10,0]],[451,26,30,5,"walk"],[452,26,30,5,"walk"],[453,26,30,5,"walk"],[454,26,30,5,"walk"],[455,26,30,5,"walk"]],"dppt:great-marsh-area-3":[[46,24,29,5,"walk"],[54,20,40,4,"surf"],[55,24,24,5,"walk"],[102,24,29,5,"walk"],[114,27,30,10,"walk"],[115,24,29,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,15,55,40,"good-rod|super-rod"],[163,22,27,10,"walk",[0,0,10]],[164,28,28,10,"walk",[0,0,10]],[183,20,30,30,"walk|surf"],[193,24,30,5,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,24,29,5,"walk"],[298,22,24,5,"walk"],[315,24,24,5,"walk"],[316,24,29,5,"walk"],[318,15,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[352,28,29,5,"walk"],[357,28,29,5,"walk"],[396,24,24,10,"walk",[10,10,0]],[397,24,24,5,"walk"],[399,24,24,5,"walk"],[400,23,28,20,"walk"],[406,22,22,10,"walk",[10,10,0]],[451,24,29,5,"walk"],[452,24,29,5,"walk"],[453,24,29,5,"walk"],[454,24,29,5,"walk"],[455,24,29,5,"walk"]],"dppt:great-marsh-area-4":[[46,24,29,5,"walk"],[54,20,40,4,"surf"],[55,24,24,5,"walk"],[102,24,29,5,"walk"],[114,27,30,10,"walk"],[115,24,29,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,15,55,40,"good-rod|super-rod"],[163,22,27,10,"walk",[0,0,10]],[164,28,28,10,"walk",[0,0,10]],[183,20,30,30,"walk|surf"],[193,24,30,5,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,24,29,5,"walk"],[298,22,24,5,"walk"],[315,24,24,5,"walk"],[316,24,29,5,"walk"],[318,15,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[352,28,29,5,"walk"],[357,28,29,5,"walk"],[396,24,24,10,"walk",[10,10,0]],[397,24,24,5,"walk"],[399,24,24,5,"walk"],[400,23,28,20,"walk"],[406,22,22,10,"walk",[10,10,0]],[451,24,29,5,"walk"],[452,24,29,5,"walk"],[453,24,29,5,"walk"],[454,24,29,5,"walk"],[455,24,29,5,"walk"]],"dppt:great-marsh-area-5":[[46,22,28,5,"walk"],[55,22,22,5,"walk"],[102,22,28,5,"walk"],[114,27,29,5,"walk"],[115,22,28,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[163,20,27,10,"walk",[0,0,10]],[183,21,22,10,"walk"],[193,22,29,10,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,22,28,5,"walk"],[298,20,22,5,"walk"],[315,22,22,5,"walk"],[316,22,28,5,"walk"],[318,30,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,50,15,"super-rod"],[352,27,28,5,"walk"],[357,27,28,5,"walk"],[396,22,22,10,"walk",[10,10,0]],[397,22,22,5,"walk"],[399,22,22,5,"walk"],[400,21,27,20,"walk"],[406,20,20,10,"walk",[10,10,0]],[451,22,28,5,"walk"],[452,22,28,5,"walk"],[453,22,28,5,"walk"],[454,22,28,5,"walk"],[455,22,28,5,"walk"]],"dppt:great-marsh-area-6":[[46,22,28,5,"walk"],[54,20,40,4,"surf"],[55,22,22,5,"walk"],[102,22,28,5,"walk"],[114,27,29,5,"walk"],[115,22,28,5,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,15,55,40,"good-rod|super-rod"],[163,20,27,10,"walk",[0,0,10]],[183,20,30,30,"walk|surf"],[193,22,29,10,"walk"],[194,20,30,60,"walk|surf"],[195,20,40,10,"walk|surf"],[285,22,28,5,"walk"],[298,20,22,5,"walk"],[315,22,22,5,"walk"],[316,22,28,5,"walk"],[318,15,55,40,"super-rod"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[352,27,28,5,"walk"],[357,27,28,5,"walk"],[396,22,22,10,"walk",[10,10,0]],[397,22,22,5,"walk"],[399,22,22,5,"walk"],[400,21,27,20,"walk"],[406,20,20,10,"walk",[10,10,0]],[451,22,28,5,"walk"],[452,22,28,5,"walk"],[453,22,28,5,"walk"],[454,22,28,5,"walk"],[455,22,28,5,"walk"]],"dppt:sinnoh-route-212-east-towards-pastoria-city":[[72,20,30,30,"surf"],[73,20,40,1,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[194,18,40,60,"walk|surf"],[195,20,40,20,"surf|walk"],[214,5,15,5,"honey-tree"],[223,10,25,40,"good-rod"],[224,30,55,40,"super-rod"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[315,18,20,10,"walk"],[339,10,25,40,"good-rod"],[340,20,50,40,"super-rod"],[400,18,20,20,"walk"],[402,18,19,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[418,23,25,10,"walk"],[420,5,15,20,"honey-tree"],[422,20,30,60,"walk|surf"],[423,20,40,5,"surf"],[446,5,15,100,"honey-tree"],[453,24,25,5,"walk"]],"dppt:trophy-garden-area":[[25,18,24,5,"walk"],[35,16,22,5,"walk"],[39,16,22,5,"walk"],[52,16,22,5,"walk"],[113,16,22,5,"walk"],[132,22,22,5,"walk"],[133,16,22,5,"walk"],[137,16,18,5,"walk"],[172,16,22,20,"walk"],[173,16,22,5,"walk"],[174,16,22,5,"walk"],[183,16,22,5,"walk"],[298,16,22,5,"walk"],[311,16,22,5,"walk"],[312,16,22,5,"walk"],[315,16,23,20,"walk"],[351,16,22,5,"walk"],[397,16,24,20,"walk"],[402,16,23,10,"walk"],[438,16,22,5,"walk"],[439,16,22,5,"walk"],[440,16,22,5,"walk"]],"dppt:sinnoh-route-212-north-towards-hearthome-city":[[54,20,40,60,"surf"],[55,20,40,5,"surf"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[183,21,23,20,"walk"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[280,22,22,10,"walk",[0,10,0]],[281,22,24,10,"walk",[10,5,5]],[315,16,24,20,"walk"],[396,16,16,20,"walk"],[397,17,23,10,"walk"],[402,17,18,10,"walk",[10,4,10]],[406,16,16,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-210-west-towards-celestic-town":[[54,20,40,60,"walk|surf"],[55,20,40,5,"surf"],[66,25,29,10,"walk"],[67,26,30,5,"walk"],[123,27,29,10,"walk",[10,5,5]],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[163,24,27,10,"walk",[0,0,10]],[164,25,27,10,"walk",[0,0,10]],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[307,24,29,10,"walk"],[333,27,27,20,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod|good-rod"],[400,24,28,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-211-east-towards-celestic-town":[[41,26,28,10,"walk",[0,0,10]],[67,27,30,10,"walk"],[75,27,28,20,"walk"],[77,26,28,10,"walk",[10,10,1]],[164,28,29,10,"walk",[0,0,10]],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[307,27,29,20,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[420,5,15,20,"honey-tree"],[433,27,30,10,"walk"],[436,29,29,5,"walk"],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-route-211-west-towards-eterna-city":[[41,12,14,10,"walk",[0,0,10]],[66,14,15,10,"walk"],[74,13,13,10,"walk"],[77,13,13,10,"walk"],[163,14,15,10,"walk",[0,0,10]],[307,12,15,20,"walk"],[399,12,14,20,"walk"],[433,13,16,10,"walk"],[436,14,16,5,"walk"]],"dppt:mt-coronet-1f-route-211":[[41,12,15,10,"walk"],[66,13,16,10,"walk"],[74,12,15,20,"walk"],[173,12,13,10,"walk",[10,4,10]],[299,14,14,5,"walk"],[307,13,16,20,"walk"],[433,13,15,5,"walk"],[436,14,14,20,"walk"]],"dppt:sinnoh-route-218-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[122,29,31,10,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"walk|surf"],[279,20,40,4,"surf"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[419,28,31,20,"walk"],[420,5,15,20,"honey-tree"],[422,20,30,30,"walk|surf"],[423,20,40,20,"walk|surf"],[431,29,30,10,"walk"],[441,28,30,10,"walk",[10,10,0]],[446,5,15,100,"honey-tree"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod"]],"dppt:iron-island-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[211,20,50,15,"super-rod"],[278,20,30,60,"surf"],[279,20,40,5,"surf"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod"]],"dppt:iron-island-1f":[[41,30,30,10,"walk"],[42,31,32,10,"walk"],[74,29,32,20,"walk"],[75,31,33,20,"walk"],[95,31,33,5,"walk"]],"dppt:iron-island-b1f-left":[[42,30,32,10,"walk"],[74,31,31,1,"walk"],[75,29,33,20,"walk"],[95,31,33,5,"walk"]],"dppt:iron-island-b2f-left":[[42,31,33,10,"walk"],[74,32,32,1,"walk"],[75,30,34,20,"walk"],[95,32,33,20,"walk"],[208,33,35,5,"walk"],[447,1,1,100,"gift-egg"]],"dppt:iron-island-b3f":[[42,31,33,10,"walk"],[74,32,32,1,"walk"],[75,30,34,20,"walk"],[95,32,33,20,"walk"],[208,32,35,20,"walk"]],"dppt:lake-valor-area":[[54,20,40,60,"walk|surf"],[55,20,41,10,"surf|walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod|good-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[164,34,36,10,"walk",[0,0,10]],[397,34,40,20,"walk"],[400,34,41,20,"walk"],[433,35,36,5,"walk"]],"dppt:lake-verity-after-galactic-intervention":[[54,20,40,60,"surf"],[55,20,40,5,"surf"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod|good-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[396,2,4,20,"walk"],[399,2,4,20,"walk"]],"dppt:mt-coronet-1f-route-216":[[35,30,32,10,"walk"],[42,31,34,10,"walk"],[67,31,35,10,"walk"],[75,31,34,20,"walk"],[299,33,33,5,"walk"],[307,31,35,20,"walk"],[433,30,34,5,"walk"],[436,33,33,20,"walk"]],"dppt:sinnoh-route-216-area":[[41,32,33,10,"walk",[0,0,10]],[67,33,34,10,"walk"],[75,33,35,1,"walk"],[164,33,33,10,"walk",[0,0,10]],[215,32,35,20,"walk"],[307,32,34,10,"walk"],[361,33,33,10,"walk",[0,0,10]],[459,32,35,20,"walk"]],"dppt:sinnoh-route-217-area":[[41,35,35,10,"walk",[0,0,10]],[67,35,36,10,"walk"],[164,35,35,10,"walk",[0,0,10]],[215,33,35,20,"walk"],[220,32,34,20,"walk"],[307,35,35,10,"walk",[10,10,0]],[308,35,36,10,"walk"],[361,33,33,10,"walk",[0,0,10]],[459,32,35,20,"walk"]],"dppt:acuity-lakefront-area":[[41,35,35,10,"walk",[0,0,10]],[67,35,36,10,"walk"],[164,35,35,10,"walk",[0,0,10]],[215,33,35,20,"walk"],[220,32,34,20,"walk"],[307,35,35,10,"walk",[10,10,0]],[308,35,36,10,"walk"],[361,32,33,10,"walk",[0,0,10]],[459,32,35,20,"walk"]],"dppt:lake-acuity-area":[[54,20,40,60,"walk|surf"],[55,20,40,10,"surf|walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod|good-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[164,34,36,10,"walk",[0,0,10]],[215,35,41,20,"walk"],[361,39,40,10,"walk",[0,0,10]],[400,34,40,20,"walk"],[433,34,36,5,"walk"],[459,38,41,20,"walk"]],"dppt:mt-coronet-2f":[[35,36,38,10,"walk"],[42,37,38,10,"walk"],[67,37,39,10,"walk"],[75,36,38,20,"walk"],[299,37,37,5,"walk"],[308,37,39,10,"walk"],[433,36,38,5,"walk"],[436,36,36,1,"walk"],[437,37,38,20,"walk"]],"dppt:mt-coronet-3f":[[35,36,38,10,"walk"],[42,37,37,10,"walk"],[67,37,39,10,"walk"],[75,36,38,20,"walk"],[299,37,37,5,"walk"],[308,37,39,10,"walk"],[433,36,38,5,"walk"],[436,36,36,1,"walk"],[437,37,38,20,"walk"]],"dppt:mt-coronet-4f":[[35,36,40,10,"walk"],[41,20,40,60,"surf"],[42,20,40,10,"walk|surf"],[67,39,39,10,"walk"],[75,36,38,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[147,15,25,40,"super-rod"],[148,15,55,4,"super-rod"],[299,37,37,5,"walk"],[308,37,39,10,"walk"],[339,10,25,40,"good-rod"],[340,20,50,15,"super-rod"],[433,36,40,5,"walk"],[437,37,40,20,"walk"]],"dppt:mt-coronet-5f":[[35,36,42,10,"walk"],[42,37,41,10,"walk"],[67,39,41,10,"walk"],[75,36,40,20,"walk"],[299,37,37,5,"walk"],[308,37,41,10,"walk"],[358,40,42,5,"walk"],[433,36,36,5,"walk"],[437,37,42,20,"walk"]],"dppt:mt-coronet-6f":[[35,36,42,10,"walk"],[42,37,41,10,"walk"],[67,39,41,10,"walk"],[75,36,40,20,"walk"],[299,37,37,5,"walk"],[308,37,41,10,"walk"],[358,39,42,5,"walk"],[437,37,42,20,"walk"]],"dppt:mt-coronet-exterior-snowfall":[[35,39,39,1,"walk"],[42,38,39,10,"walk",[0,0,10]],[67,39,40,10,"walk"],[164,39,39,10,"walk",[0,0,10]],[299,38,38,5,"walk"],[308,38,40,10,"walk"],[359,40,40,1,"walk"],[433,37,40,5,"walk"],[437,40,40,1,"walk"],[459,36,38,20,"walk"],[460,38,40,20,"walk"]],"dppt:mt-coronet-exterior-blizzard":[[35,39,39,1,"walk"],[42,38,39,10,"walk",[0,0,10]],[67,39,40,10,"walk"],[164,39,39,10,"walk",[0,0,10]],[299,38,38,5,"walk"],[308,38,40,10,"walk"],[359,40,40,1,"walk"],[433,37,40,5,"walk"],[437,40,40,1,"walk"],[459,36,38,20,"walk"],[460,38,40,20,"walk"]],"dppt:sendoff-spring-area":[[42,38,38,10,"walk",[0,0,10]],[55,20,55,60,"walk|surf"],[75,37,39,20,"walk"],[118,10,25,40,"good-rod"],[119,20,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[164,53,54,10,"walk",[0,0,10]],[356,39,40,10,"walk",[1,1,10]],[358,52,54,5,"walk"],[397,38,54,10,"walk"],[400,37,54,20,"walk"],[433,37,39,5,"walk"]],"dppt:sinnoh-route-219-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[278,20,30,30,"surf"],[279,20,40,4,"surf"],[366,20,30,15,"super-rod"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod|good-rod"]],"dppt:sinnoh-sea-route-220-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[170,15,50,40,"super-rod"],[171,20,45,4,"super-rod"],[278,20,30,30,"surf"],[279,20,40,4,"surf"],[456,10,25,40,"good-rod"],[457,25,55,40,"super-rod|good-rod"]],"dppt:sinnoh-route-221-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[185,29,31,10,"walk"],[190,5,15,10,"honey-tree"],[203,28,30,20,"walk"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"walk|surf"],[279,20,40,4,"surf"],[315,28,30,10,"walk"],[366,20,30,15,"super-rod"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[419,28,31,20,"walk"],[420,5,15,20,"honey-tree"],[422,28,28,10,"walk"],[423,28,30,20,"walk"],[434,28,28,20,"walk"],[435,29,30,10,"walk"],[446,5,15,100,"honey-tree"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod|good-rod"]],"dppt:sinnoh-route-222-area":[[72,20,40,60,"surf"],[73,20,50,5,"surf"],[81,39,39,10,"walk"],[82,41,41,4,"walk"],[122,41,42,10,"walk"],[125,39,41,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[223,10,25,40,"good-rod"],[224,20,55,40,"super-rod"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,41,30,"walk|surf"],[279,20,50,4,"surf|walk"],[319,40,55,15,"super-rod"],[404,38,40,5,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[419,38,42,20,"walk"],[420,5,15,20,"honey-tree"],[423,40,42,20,"walk"],[431,40,40,20,"walk"],[432,41,42,10,"walk"],[441,38,41,10,"walk",[10,10,0]],[446,5,15,100,"honey-tree"]],"dppt:sinnoh-sea-route-223-area":[[73,30,50,60,"surf"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[223,10,25,40,"good-rod"],[224,20,55,15,"super-rod|good-rod"],[279,30,50,30,"surf"],[320,30,40,40,"super-rod"],[321,35,55,4,"super-rod"],[458,30,45,5,"surf"]],"dppt:sinnoh-victory-road-1f":[[42,42,46,10,"walk"],[67,44,46,20,"walk"],[75,40,45,20,"walk"],[95,41,44,10,"walk"],[111,41,41,20,"walk"],[112,41,43,10,"walk"],[208,42,46,10,"walk"],[308,44,46,10,"walk"],[444,41,41,4,"walk"]],"dppt:sinnoh-victory-road-2f":[[42,41,47,10,"walk"],[64,45,47,20,"walk"],[75,41,46,20,"walk"],[82,41,43,20,"walk"],[95,42,45,10,"walk"],[208,42,47,20,"walk"],[308,45,47,10,"walk"],[444,43,43,4,"walk"]],"dppt:sinnoh-victory-road-b1f":[[42,30,50,60,"walk|surf"],[67,44,46,20,"walk"],[75,41,43,10,"walk",[10,10,5]],[95,42,42,10,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,20,55,40,"super-rod"],[184,41,43,20,"walk"],[208,44,46,10,"walk"],[308,44,46,10,"walk"],[419,30,50,60,"walk|surf"],[444,43,43,4,"walk"]],"dppt:sinnoh-victory-road-inside":[[42,49,52,10,"walk"],[67,50,52,20,"walk"],[75,47,51,20,"walk"],[95,48,50,10,"walk"],[208,50,52,10,"walk"],[308,50,52,10,"walk"],[419,47,49,20,"walk"],[444,50,50,4,"walk"]],"dppt:sinnoh-route-228-area":[[50,25,49,1,"walk"],[51,50,54,20,"walk"],[60,20,45,30,"surf"],[61,35,55,60,"surf"],[112,50,53,10,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[331,25,50,1,"walk"],[332,50,53,20,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod|good-rod"],[450,50,54,10,"walk"]],"dppt:stark-mountain-area":[[22,51,55,10,"walk"],[42,51,54,10,"walk",[0,0,10]],[75,51,56,10,"walk"],[110,52,55,10,"walk"],[111,24,52,4,"walk"],[112,54,55,20,"walk"],[227,53,56,5,"walk"],[322,24,51,4,"walk"],[323,53,55,20,"walk"],[354,54,54,10,"walk",[0,0,10]]],"dppt:fuego-ironworks-area":[[72,20,30,60,"surf"],[73,20,40,5,"surf"],[81,28,30,20,"walk"],[90,20,50,15,"super-rod"],[126,28,29,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[190,5,15,10,"honey-tree"],[214,5,15,5,"honey-tree"],[265,5,15,40,"honey-tree"],[266,5,15,20,"honey-tree"],[268,5,15,20,"honey-tree"],[278,20,30,30,"walk|surf"],[279,20,40,4,"surf"],[403,28,28,10,"walk"],[404,29,29,10,"walk"],[412,5,15,40,"honey-tree"],[415,5,15,40,"honey-tree"],[417,29,29,5,"walk"],[419,29,31,20,"walk"],[420,5,15,20,"honey-tree"],[422,20,30,30,"walk|surf"],[423,20,40,10,"walk|surf"],[446,5,15,100,"honey-tree"],[456,10,25,40,"good-rod"],[457,20,55,40,"super-rod"]],"dppt:sinnoh-route-227-area":[[22,51,55,10,"walk"],[42,51,54,10,"walk",[0,0,10]],[60,20,45,30,"surf"],[61,35,55,60,"surf"],[75,51,56,10,"walk"],[110,52,55,10,"walk"],[111,24,52,4,"walk"],[112,54,55,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[227,53,56,5,"walk"],[322,24,51,4,"walk"],[323,53,55,20,"walk"],[339,10,25,40,"good-rod"],[340,20,55,40,"super-rod"],[354,54,54,10,"walk",[0,0,10]]],"dppt:sinnoh-route-225-area":[[19,20,47,4,"walk"],[20,49,52,20,"walk"],[21,20,47,4,"walk"],[22,48,52,20,"walk"],[54,35,45,5,"surf"],[55,35,55,60,"surf"],[60,10,25,40,"good-rod"],[61,30,55,40,"super-rod|surf"],[67,48,51,20,"walk"],[75,49,49,20,"walk"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[315,51,51,10,"walk"],[339,10,25,40,"good-rod"],[340,30,55,40,"super-rod"],[354,48,52,10,"walk",[0,0,10]],[435,51,51,10,"walk"]],"dppt:sinnoh-sea-route-226-area":[[19,20,47,4,"walk"],[20,49,52,20,"walk"],[21,20,22,4,"walk"],[22,48,53,20,"walk"],[55,51,53,5,"walk"],[67,48,53,20,"walk"],[73,35,55,5,"surf"],[75,49,49,20,"walk"],[86,35,45,30,"surf"],[87,40,55,4,"surf"],[116,10,25,40,"good-rod"],[117,30,55,40,"super-rod"],[129,3,25,60,"old-rod|good-rod"],[130,30,55,40,"super-rod"],[278,35,49,60,"walk|surf"],[279,35,55,60,"surf"],[354,48,53,10,"walk",[0,0,10]],[363,35,45,30,"surf"],[364,40,55,4,"surf"],[369,20,50,15,"super-rod"]],"dppt:stark-mountain-entrance":[[42,52,54,10,"walk"],[67,56,56,10,"walk"],[74,27,27,1,"walk"],[75,51,55,20,"walk"],[95,54,54,5,"walk"],[110,51,56,10,"walk"],[111,52,52,4,"walk"],[112,54,54,20,"walk"],[218,27,52,4,"walk"],[219,54,56,20,"walk"],[323,56,56,5,"walk"]],"dppt:stark-mountain-inside":[[42,53,56,10,"walk"],[67,58,58,10,"walk"],[74,29,29,1,"walk"],[75,52,57,20,"walk"],[95,56,56,5,"walk"],[109,53,53,4,"walk"],[110,52,58,10,"walk"],[112,55,55,10,"walk"],[218,29,53,4,"walk"],[219,53,58,20,"walk"],[323,58,58,5,"walk"]],"bw:unova-route-1-area":[[349,35,60,40,"super-rod|super-rod-spots"],[350,45,70,4,"super-rod-spots"],[504,2,4,20,"walk"],[505,32,35,20,"dark-grass"],[506,2,4,20,"walk"],[507,32,34,20,"dark-grass"],[531,2,4,20,"grass-spots"],[550,5,70,60,"super-rod|surf|super-rod-spots|surf-spots"],[559,32,35,10,"dark-grass"]],"bw:unova-route-2-area":[[504,4,7,20,"walk"],[506,4,7,20,"walk"],[509,4,5,10,"walk"],[531,4,7,20,"grass-spots"]],"bw:dreamyard-area":[[20,48,48,10,"dark-grass"],[49,48,50,5,"dark-grass"],[166,49,49,10,"dark-grass"],[168,49,49,10,"dark-grass"],[402,48,50,5,"dark-grass"],[504,8,11,20,"walk"],[505,47,47,20,"dark-grass"],[509,8,11,20,"walk"],[510,47,47,20,"dark-grass"],[511,10,10,100,"gift"],[513,10,10,100,"gift"],[515,10,10,100,"gift"],[517,8,48,10,"walk|dark-grass"],[518,11,50,100,"grass-spots|static"],[531,8,11,20,"grass-spots"]],"bw:unova-route-3-area":[[118,35,60,40,"super-rod|super-rod-spots"],[119,35,70,15,"super-rod-spots"],[504,8,10,20,"walk|dark-grass"],[506,9,11,10,"walk|dark-grass"],[509,9,11,10,"walk|dark-grass"],[519,8,13,20,"walk|dark-grass"],[522,8,13,10,"walk|dark-grass"],[531,8,11,20,"grass-spots"],[550,5,60,60,"super-rod|surf|super-rod-spots|surf-spots"]],"bw:wellspring-cave-area":[[60,35,55,40,"super-rod"],[61,35,60,40,"super-rod|super-rod-spots"],[62,35,60,4,"super-rod-spots"],[524,10,13,20,"walk"],[527,10,13,20,"walk"],[529,10,13,20,"cave-spots"],[550,5,60,60,"super-rod|surf|super-rod-spots|surf-spots"]],"bw:pinwheel-forest-outside":[[519,12,15,20,"walk|dark-grass"],[531,12,15,20,"grass-spots"],[532,13,16,10,"walk|dark-grass"],[535,12,17,20,"walk|dark-grass"],[538,12,17,5,"grass-spots|walk|dark-grass"],[539,12,17,5,"walk|dark-grass|grass-spots"]],"bw:pinwheel-forest-inside":[[118,35,60,40,"super-rod|super-rod-spots"],[119,35,70,15,"super-rod-spots"],[511,15,15,10,"grass-spots"],[513,15,15,10,"grass-spots"],[515,15,15,10,"grass-spots"],[519,15,16,10,"walk"],[520,23,24,10,"dark-grass"],[531,14,17,20,"grass-spots"],[540,14,17,20,"walk"],[541,22,25,20,"dark-grass"],[543,15,16,10,"walk"],[544,23,24,10,"dark-grass"],[546,14,25,20,"walk|dark-grass"],[547,17,17,4,"grass-spots"],[548,14,25,20,"walk|dark-grass"],[549,17,17,4,"grass-spots"],[550,5,60,60,"super-rod|surf|super-rod-spots|surf-spots"]],"bw:unova-route-4-area":[[98,35,55,40,"super-rod"],[99,35,70,15,"super-rod-spots"],[366,35,55,40,"super-rod"],[367,45,70,4,"super-rod-spots"],[368,45,70,4,"super-rod-spots"],[369,35,60,40,"super-rod-spots"],[370,35,60,40,"super-rod|super-rod-spots"],[551,15,18,20,"walk"],[554,15,18,20,"walk"],[559,16,17,10,"walk"],[592,5,15,60,"surf"],[593,5,20,4,"surf-spots"],[594,5,20,60,"surf-spots"]],"bw:desert-resort-entrance":[[551,19,22,20,"walk"],[554,19,20,20,"walk"],[556,20,20,10,"walk"],[557,20,22,5,"walk"],[559,20,20,10,"walk"]],"bw:desert-resort-area":[[551,19,22,20,"walk"],[554,19,20,20,"walk"],[556,20,20,10,"walk"],[557,20,22,5,"walk"],[561,20,20,10,"walk"]],"bw:relic-castle-a":[[551,19,22,20,"walk"],[562,19,22,20,"walk"]],"bw:relic-castle-b":[[552,34,37,20,"walk"],[563,34,37,20,"walk"]],"bw:relic-castle-c":[[28,47,49,20,"walk"],[95,48,49,10,"walk"],[552,47,50,20,"walk"],[563,48,50,10,"walk"]],"bw:relic-castle-d":[[344,47,50,20,"walk"],[637,70,70,100,"static"]],"bw:unova-route-16-area":[[510,20,25,10,"walk|dark-grass"],[531,19,22,20,"grass-spots"],[568,19,24,10,"walk|dark-grass"],[572,19,25,20,"walk|dark-grass"],[573,22,22,4,"grass-spots"],[574,19,25,20,"walk|dark-grass"],[577,19,25,20,"walk|dark-grass"],[587,20,20,10,"grass-spots"]],"bw:unova-route-5-area":[[510,20,25,10,"walk|dark-grass"],[531,19,22,20,"grass-spots"],[568,19,24,10,"walk|dark-grass"],[572,19,25,20,"walk|dark-grass"],[573,22,22,4,"grass-spots"],[574,19,25,20,"walk|dark-grass"],[577,19,25,20,"walk|dark-grass"],[587,20,20,10,"grass-spots"]],"bw:driftveil-drawbridge-area":[[580,22,25,20,"bridge-spots"]],"bw:cold-storage-area":[[507,21,27,20,"walk|dark-grass"],[508,23,23,4,"grass-spots"],[531,20,23,20,"grass-spots"],[532,21,26,10,"walk|dark-grass"],[572,20,24,20,"walk|dark-grass"],[573,23,23,4,"grass-spots"],[582,20,27,10,"walk|dark-grass"]],"bw:unova-route-6-area":[[60,35,55,40,"super-rod"],[61,35,70,40,"super-rod|super-rod-spots"],[186,45,70,4,"super-rod-spots"],[520,23,29,10,"walk|dark-grass"],[521,25,25,4,"grass-spots"],[531,22,25,20,"grass-spots"],[541,23,27,10,"walk|dark-grass"],[542,25,25,4,"grass-spots"],[550,10,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[582,23,29,10,"walk|dark-grass"],[585,22,28,20,"walk|dark-grass"],[587,23,25,10,"grass-spots"],[588,22,28,20,"walk|dark-grass"],[590,20,29,100,"walk|dark-grass|static"]],"bw:chargestone-cave-1f":[[525,24,24,10,"walk"],[529,24,27,20,"cave-spots"],[595,24,27,20,"walk"],[597,24,25,10,"walk"],[599,25,27,20,"walk"],[602,27,27,1,"walk"]],"bw:chargestone-cave-b1f":[[525,24,24,10,"walk"],[529,24,27,20,"cave-spots"],[595,24,27,20,"walk"],[597,25,26,10,"walk"],[599,25,27,20,"walk"],[602,27,27,1,"walk"]],"bw:chargestone-cave-b2f":[[525,24,24,10,"walk"],[529,24,27,20,"cave-spots"],[595,24,27,20,"walk"],[597,26,27,10,"walk"],[599,25,27,20,"walk"],[602,27,27,4,"walk"]],"bw:mistralton-cave-area":[[525,28,31,20,"walk"],[527,28,30,20,"walk"],[529,28,31,20,"cave-spots"],[610,30,31,10,"walk"],[638,42,42,100,"static"]],"bw:unova-route-7-area":[[505,27,33,10,"walk|dark-grass"],[520,26,32,20,"walk|dark-grass"],[521,29,29,4,"grass-spots"],[523,27,33,10,"walk|dark-grass"],[531,26,29,20,"grass-spots"],[585,26,30,20,"walk|dark-grass"],[587,27,27,10,"grass-spots"],[590,27,33,5,"walk|dark-grass"],[613,26,32,20,"walk|dark-grass"]],"bw:celestial-tower-2f":[[607,26,29,20,"walk"]],"bw:celestial-tower-3f":[[605,26,28,10,"walk"],[607,26,29,20,"walk"]],"bw:celestial-tower-4f":[[605,26,29,10,"walk"],[607,26,29,20,"walk"]],"bw:celestial-tower-5f":[[605,26,29,20,"walk"],[607,26,29,20,"walk"]],"bw:twist-mountain-b1f-3f":[[525,28,31,20,"walk"],[527,28,31,10,"walk"],[529,28,31,20,"cave-spots"],[533,28,30,20,"walk"],[613,28,31,20,"walk"],[615,28,31,4,"walk"]],"bw:moor-of-icirrus-area":[[339,35,60,40,"super-rod|super-rod-spots"],[340,35,70,15,"super-rod-spots"],[536,30,33,20,"walk"],[537,15,40,4,"surf-spots"],[616,30,33,20,"walk"],[618,15,60,60,"super-rod|super-rod-spots|surf|surf-spots|walk"]],"bw:unova-route-8-area":[[339,35,60,40,"super-rod|super-rod-spots"],[340,35,70,15,"super-rod-spots"],[536,30,33,20,"walk"],[537,15,40,4,"surf-spots"],[616,30,33,20,"walk"],[618,15,60,60,"super-rod|super-rod-spots|surf|surf-spots|walk"]],"bw:dragonspiral-tower-outside":[[147,35,60,40,"super-rod|super-rod-spots"],[148,35,70,15,"super-rod|super-rod-spots"],[149,50,70,1,"super-rod-spots"],[520,31,36,20,"walk|dark-grass"],[521,33,33,4,"grass-spots"],[531,30,33,20,"grass-spots"],[550,15,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[582,31,33,20,"walk"],[583,35,37,20,"dark-grass"],[585,30,32,20,"walk"],[586,34,36,20,"dark-grass"],[587,31,31,10,"grass-spots"],[613,33,33,10,"walk"],[614,37,37,10,"dark-grass"],[619,30,37,10,"walk|dark-grass"],[621,31,37,5,"walk|dark-grass"]],"bw:dragonspiral-tower-entrance":[[520,30,32,20,"walk"],[521,33,33,4,"grass-spots"],[531,30,33,20,"grass-spots"],[582,31,33,20,"walk"],[583,35,37,20,"dark-grass"],[585,30,32,20,"walk"],[586,34,36,20,"dark-grass"],[587,31,31,10,"grass-spots"],[613,33,33,10,"walk"],[614,37,37,10,"dark-grass"],[619,30,37,10,"walk|dark-grass"],[621,31,33,5,"walk"]],"bw:dragonspiral-tower-1f":[[619,33,33,20,"walk"],[621,30,33,10,"walk"],[622,30,33,20,"walk"]],"bw:dragonspiral-tower-2f":[[622,30,33,20,"walk"]],"bw:unova-route-9-area":[[510,33,38,10,"walk|dark-grass"],[531,31,34,20,"grass-spots"],[569,31,38,10,"walk|dark-grass"],[572,32,37,20,"walk|dark-grass"],[573,34,34,4,"grass-spots"],[575,31,39,20,"walk|dark-grass"],[576,34,34,4,"grass-spots"],[578,31,39,20,"walk|dark-grass"],[579,34,34,4,"grass-spots"],[587,32,32,10,"grass-spots"],[624,31,39,10,"walk|dark-grass"]],"bw:unova-route-10-area":[[507,33,39,20,"walk|dark-grass"],[508,36,36,4,"grass-spots"],[531,33,36,20,"grass-spots"],[538,33,41,5,"grass-spots|walk|dark-grass"],[539,33,41,5,"walk|dark-grass|grass-spots"],[587,34,34,10,"grass-spots"],[590,30,35,100,"walk|static"],[591,39,40,100,"dark-grass|static"],[626,34,40,10,"walk|dark-grass"],[627,34,41,20,"walk|dark-grass"],[629,34,41,20,"walk|dark-grass"]],"bw:unova-route-10-victory-road-gate":[[507,33,39,20,"walk|dark-grass"],[508,36,36,4,"grass-spots"],[531,33,36,20,"grass-spots"],[538,33,41,5,"grass-spots|walk|dark-grass"],[539,33,41,5,"walk|dark-grass|grass-spots"],[587,34,34,10,"grass-spots"],[590,33,35,5,"walk"],[591,38,40,5,"dark-grass"],[626,34,40,10,"walk|dark-grass"],[627,34,41,20,"walk|dark-grass"],[629,34,41,20,"walk|dark-grass"]],"bw:unova-victory-road-outside":[[611,40,40,5,"walk"],[619,38,40,10,"walk"],[627,37,40,20,"walk"],[629,37,40,20,"walk"],[631,37,40,20,"walk"]],"bw:unova-victory-road-1f-unknown-room":[[60,35,55,40,"super-rod"],[61,35,70,40,"super-rod|super-rod-spots"],[62,45,70,4,"super-rod-spots"],[525,39,39,20,"walk"],[527,37,37,10,"walk"],[530,37,40,20,"cave-spots"],[550,20,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[619,39,39,10,"walk"],[632,37,40,20,"walk"],[633,38,40,10,"walk"]],"bw:unova-victory-road-4f-middle-room":[[525,39,41,20,"walk"],[527,39,42,10,"walk"],[530,39,42,20,"grass-spots"],[619,41,41,10,"walk"],[632,39,42,20,"walk"],[639,42,42,100,"static"]],"bw:unova-victory-road-unknown-area-53":[[60,35,55,40,"super-rod"],[61,35,70,40,"super-rod|super-rod-spots"],[62,45,70,4,"super-rod-spots"],[525,39,39,20,"walk"],[527,37,37,10,"walk"],[530,37,40,20,"cave-spots"],[550,20,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[619,39,39,10,"walk"],[632,37,40,20,"walk"],[633,38,40,10,"walk"]],"bw:giant-chasm-area":[[42,47,47,20,"walk"],[60,35,55,40,"super-rod"],[61,35,70,40,"super-rod|super-rod-spots"],[62,45,70,4,"super-rod-spots"],[86,25,60,60,"surf|surf-spots"],[87,35,70,5,"surf-spots"],[124,48,50,5,"walk"],[215,48,48,10,"walk"],[221,47,49,20,"walk"],[225,48,48,10,"walk"],[337,50,50,10,"walk"],[338,50,50,10,"walk"],[525,49,49,5,"walk"],[530,47,50,20,"cave-spots"],[550,25,60,60,"super-rod|surf|super-rod-spots|surf-spots"]],"bw:unova-route-11-area":[[55,47,57,20,"walk|dark-grass"],[118,35,60,40,"super-rod|super-rod-spots"],[119,35,70,15,"super-rod-spots"],[207,47,60,10,"walk|dark-grass"],[335,48,58,10,"walk|dark-grass"],[336,48,58,10,"walk|dark-grass"],[418,25,60,60,"surf|surf-spots"],[419,35,70,5,"surf-spots"],[472,50,50,4,"grass-spots"],[531,47,50,20,"grass-spots"],[550,25,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[587,48,48,10,"grass-spots"],[588,49,59,5,"walk|dark-grass"],[591,48,58,10,"walk|dark-grass"],[624,50,50,5,"walk"],[625,60,60,5,"dark-grass"],[627,48,50,20,"walk"],[628,58,60,20,"dark-grass"],[629,48,50,20,"walk"],[630,58,60,20,"dark-grass"]],"bw:village-bridge-area":[[55,47,59,20,"walk|dark-grass"],[131,35,70,4,"surf-spots"],[318,35,60,40,"super-rod|super-rod-spots"],[319,35,70,15,"super-rod-spots"],[335,48,60,10,"walk|dark-grass"],[336,48,60,10,"walk|dark-grass"],[400,47,59,20,"walk|dark-grass"],[531,47,50,20,"grass-spots"],[550,25,70,60,"super-rod|surf|super-rod-spots|surf-spots"],[587,48,48,10,"grass-spots"],[627,48,50,10,"walk"],[628,58,60,10,"dark-grass"],[629,48,50,10,"walk"],[630,58,60,10,"dark-grass"]],"bw:unova-route-12-area":[[11,48,59,10,"walk|dark-grass"],[12,50,50,5,"grass-spots"],[14,48,59,10,"walk|dark-grass"],[15,50,50,5,"grass-spots"],[78,49,59,10,"walk|dark-grass"],[127,50,60,5,"walk|dark-grass"],[191,47,57,20,"walk|dark-grass"],[192,50,50,4,"grass-spots"],[206,48,59,4,"walk|dark-grass"],[214,50,60,5,"walk|dark-grass"],[415,47,57,20,"walk|dark-grass"],[416,50,50,4,"grass-spots"],[421,48,58,10,"walk|dark-grass"],[520,48,60,10,"walk|dark-grass"],[521,50,50,5,"grass-spots"],[531,47,50,20,"grass-spots"],[587,48,48,10,"grass-spots"]],"bw:unova-route-13-area":[[42,48,60,10,"walk|dark-grass"],[90,35,60,40,"super-rod|super-rod-spots"],[91,45,70,4,"super-rod-spots"],[98,35,55,40,"super-rod"],[99,35,70,15,"super-rod-spots"],[114,47,59,20,"walk|dark-grass"],[120,25,60,60,"surf|surf-spots"],[121,35,70,5,"surf-spots"],[169,50,50,4,"grass-spots"],[222,25,60,30,"surf-spots"],[277,47,57,20,"walk|dark-grass"],[278,25,55,60,"surf"],[279,25,55,5,"surf"],[337,48,58,10,"walk|dark-grass"],[338,48,58,10,"walk|dark-grass"],[359,48,60,5,"walk|dark-grass"],[370,35,60,40,"super-rod|super-rod-spots"],[426,49,59,10,"walk|dark-grass"],[465,50,50,4,"grass-spots"],[531,47,50,20,"grass-spots"],[587,48,48,10,"grass-spots"]],"bw:undella-town-area":[[90,35,60,40,"super-rod|super-rod-spots"],[91,45,70,4,"super-rod-spots"],[222,25,60,30,"surf-spots"],[223,35,55,40,"super-rod"],[224,35,70,15,"super-rod-spots"],[226,35,70,5,"surf-spots"],[278,25,55,60,"surf"],[279,25,55,5,"surf"],[320,25,60,60,"surf-spots"],[370,35,60,40,"super-rod|super-rod-spots"],[458,25,55,30,"surf"]],"bw:undella-bay-area":[[90,35,60,40,"super-rod|super-rod-spots"],[91,45,70,4,"super-rod-spots"],[223,35,55,40,"super-rod"],[224,35,70,15,"super-rod-spots"],[226,35,70,5,"surf-spots"],[278,25,55,60,"surf"],[279,25,55,5,"surf"],[320,25,60,60,"surf-spots"],[321,35,70,5,"surf-spots"],[363,25,55,30,"surf"],[364,25,60,30,"surf-spots"],[365,35,70,4,"surf-spots"],[370,35,60,40,"super-rod|super-rod-spots"],[458,25,55,30,"surf"]],"bw:unova-route-14-area":[[39,48,58,20,"walk|dark-grass"],[40,50,50,4,"grass-spots"],[55,47,57,20,"walk|dark-grass"],[118,35,60,40,"super-rod|super-rod-spots"],[119,35,70,15,"super-rod-spots"],[213,49,59,5,"walk|dark-grass"],[334,49,59,10,"walk|dark-grass"],[357,48,60,10,"walk|dark-grass"],[418,25,60,60,"surf|surf-spots"],[419,35,70,5,"surf-spots"],[426,49,59,10,"walk|dark-grass"],[531,47,50,20,"grass-spots"],[550,25,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[587,48,48,10,"grass-spots"],[606,48,60,5,"walk|dark-grass"],[619,49,49,10,"walk"],[620,59,59,10,"dark-grass"]],"bw:unova-route-15-area":[[22,48,60,20,"walk|dark-grass"],[105,47,57,20,"walk|dark-grass"],[115,49,59,10,"walk|dark-grass"],[207,47,57,10,"walk|dark-grass"],[247,48,59,5,"walk|dark-grass"],[248,50,50,4,"grass-spots"],[472,50,50,4,"grass-spots"],[505,60,60,4,"dark-grass"],[531,47,50,20,"grass-spots"],[538,48,59,10,"grass-spots|walk|dark-grass"],[539,48,59,10,"walk|dark-grass|grass-spots"],[587,48,48,10,"grass-spots"]],"bw:lostlorn-forest-area":[[118,35,70,40,"super-rod|super-rod-spots"],[511,20,20,10,"grass-spots"],[513,20,20,10,"grass-spots"],[515,20,20,10,"grass-spots"],[520,21,25,10,"walk|dark-grass"],[521,22,22,5,"grass-spots"],[531,19,21,20,"grass-spots"],[541,20,25,20,"walk|dark-grass"],[542,22,22,4,"grass-spots"],[543,20,24,10,"walk|dark-grass"],[546,19,25,20,"walk|dark-grass"],[547,22,22,4,"grass-spots"],[548,19,25,20,"walk|dark-grass"],[549,22,22,4,"grass-spots"],[550,5,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[571,25,25,100,"static"],[587,20,20,10,"grass-spots"]],"bw:giant-chasm-outside":[[42,48,60,10,"walk|dark-grass"],[114,47,59,20,"walk|dark-grass"],[169,50,50,4,"grass-spots"],[277,47,57,20,"walk|dark-grass"],[337,48,58,10,"walk|dark-grass"],[338,48,58,10,"walk|dark-grass"],[359,48,60,5,"walk|dark-grass"],[426,49,59,10,"walk|dark-grass"],[465,50,50,4,"grass-spots"],[531,47,50,20,"grass-spots"],[587,48,48,10,"grass-spots"]],"bw:giant-chasm-forest":[[35,52,64,20,"walk|dark-grass"],[36,55,55,4,"grass-spots"],[132,53,65,10,"walk|dark-grass"],[221,52,64,20,"walk|dark-grass"],[337,55,65,10,"walk|dark-grass"],[338,55,65,10,"walk|dark-grass"],[375,53,65,5,"walk|dark-grass"],[376,55,55,4,"grass-spots"],[473,55,55,5,"grass-spots"],[531,52,55,20,"grass-spots"]],"bw:giant-chasm-forest-cave":[[42,57,57,20,"walk"],[60,35,55,40,"super-rod"],[61,35,70,40,"super-rod|super-rod-spots"],[62,45,70,4,"super-rod-spots"],[86,25,60,60,"surf|surf-spots"],[87,35,70,5,"surf-spots"],[124,58,60,5,"walk"],[215,58,58,10,"walk"],[221,57,59,20,"walk"],[225,58,58,10,"walk"],[337,60,60,10,"walk"],[338,60,60,10,"walk"],[525,59,59,5,"walk"],[530,57,60,20,"cave-spots"],[550,25,60,60,"super-rod|surf|super-rod-spots|surf-spots"],[646,75,75,100,"static"]],"xy:kalos-route-2-area":[[10,3,4,10,"walk"],[13,3,4,10,"walk"],[16,3,4,10,"walk"],[263,3,4,10,"walk"],[659,2,3,10,"walk"],[661,2,3,10,"walk"],[664,2,3,10,"walk"]],"xy:santalune-forest-area":[[10,2,3,10,"walk"],[11,4,4,4,"walk"],[13,2,3,10,"walk"],[14,4,4,4,"walk"],[25,3,4,5,"walk"],[511,4,4,10,"walk"],[513,4,4,10,"walk"],[515,4,4,10,"walk"],[661,4,4,10,"walk"],[664,2,3,10,"walk"]],"xy:kalos-route-3-area":[[16,4,4,10,"walk"],[25,4,5,4,"walk"],[118,25,25,60,"good-rod"],[119,35,35,35,"super-rod"],[129,15,15,60,"old-rod"],[130,35,35,60,"super-rod"],[183,25,27,30,"surf"],[206,5,5,5,"walk"],[284,25,27,50,"surf"],[298,5,5,10,"walk"],[341,25,25,35,"good-rod"],[342,35,35,5,"super-rod"],[399,3,4,10,"walk"],[412,5,5,10,"walk"],[659,3,4,10,"walk"],[661,3,5,10,"walk"]],"xy:kalos-route-22-area":[[54,6,27,50,"walk|yellow-flowers|surf"],[83,7,26,10,"walk|yellow-flowers"],[118,25,25,60,"good-rod"],[119,35,35,35,"super-rod"],[129,15,15,60,"old-rod"],[130,35,35,60,"super-rod"],[184,25,27,10,"yellow-flowers|surf"],[206,7,26,5,"walk|yellow-flowers"],[298,6,7,10,"walk"],[318,25,25,35,"good-rod"],[319,35,35,5,"super-rod"],[399,6,6,10,"walk"],[400,26,27,10,"yellow-flowers"],[447,6,26,4,"walk|yellow-flowers"],[659,5,6,10,"walk"],[660,27,27,10,"yellow-flowers"],[667,5,25,10,"walk|yellow-flowers"]],"xy:kalos-route-4-area":[[165,6,8,10,"yellow-flowers|red-flowers"],[280,8,8,5,"yellow-flowers|red-flowers"],[300,8,8,10,"yellow-flowers|red-flowers"],[406,8,8,10,"yellow-flowers|red-flowers"],[415,6,8,10,"yellow-flowers|red-flowers"],[669,6,8,10,"yellow-flowers|red-flowers"]],"xy:kalos-route-5-area":[[63,10,10,5,"walk|purple-flowers"],[84,10,10,10,"walk|purple-flowers"],[311,6,10,5,"walk|purple-flowers|horde"],[312,6,10,5,"horde|walk|purple-flowers"],[316,5,10,60,"walk|purple-flowers|horde"],[559,5,5,35,"horde"],[659,8,10,10,"walk|purple-flowers"],[672,8,10,10,"walk|purple-flowers"],[674,8,10,10,"walk|purple-flowers"],[676,8,10,10,"walk|purple-flowers"]],"xy:kalos-route-6-area":[[43,10,12,10,"rough-terrain"],[161,10,11,10,"rough-terrain"],[290,12,12,10,"rough-terrain"],[352,11,12,4,"rough-terrain"],[531,10,12,20,"rustling-bush-ambush"],[543,10,12,80,"rustling-bush-ambush"],[677,11,12,10,"rough-terrain"],[679,11,12,10,"rough-terrain"]],"xy:parfum-palace-area":[[118,25,25,60,"good-rod"],[119,35,35,35,"super-rod"],[129,15,15,60,"old-rod"],[130,35,35,60,"super-rod"],[341,25,25,35,"good-rod"],[342,35,35,5,"super-rod"]],"xy:kalos-route-7-area":[[54,7,7,35,"horde"],[143,15,15,100,"static"],[187,7,7,60,"horde"],[235,14,14,10,"walk|yellow-flowers|purple-flowers"],[313,13,13,10,"walk|yellow-flowers|purple-flowers"],[314,13,13,10,"walk|yellow-flowers|purple-flowers"],[315,8,14,10,"walk|yellow-flowers|purple-flowers|horde"],[453,12,14,10,"walk|yellow-flowers|purple-flowers"],[580,14,14,10,"walk|yellow-flowers|purple-flowers"],[669,12,14,10,"walk|yellow-flowers|purple-flowers"],[682,14,14,10,"walk|yellow-flowers|purple-flowers"],[684,14,14,10,"walk|yellow-flowers|purple-flowers"]],"xy:kalos-berry-fields-area":[[165,14,15,100,"berry-trees"],[313,14,15,100,"berry-trees"],[314,14,15,100,"berry-trees"],[412,14,15,100,"berry-trees"],[415,14,15,100,"berry-trees"],[665,14,15,100,"berry-trees"]],"xy:connecting-cave-area":[[41,8,15,35,"walk|horde"],[293,7,15,60,"walk|horde"],[307,13,15,10,"walk"],[610,8,15,5,"walk|horde"]],"xy:kalos-route-8-area":[[72,25,27,50,"surf"],[90,25,25,35,"good-rod"],[91,35,35,5,"super-rod"],[120,25,25,35,"good-rod"],[121,35,35,5,"super-rod"],[211,35,35,60,"super-rod"],[276,7,7,5,"horde"],[278,7,7,60,"horde"],[320,25,27,30,"surf"],[325,13,15,10,"walk|yellow-flowers"],[335,8,14,35,"walk|yellow-flowers|horde"],[336,8,14,35,"horde|walk|yellow-flowers"],[359,13,15,10,"walk|yellow-flowers"],[370,15,15,60,"old-rod"],[371,14,15,4,"walk|yellow-flowers"],[425,13,15,10,"walk|yellow-flowers"],[557,13,20,50,"rock-smash"],[619,13,15,10,"walk|yellow-flowers"],[686,14,15,10,"walk|yellow-flowers"],[688,13,20,30,"rock-smash"],[690,25,25,60,"good-rod"],[691,35,35,35,"super-rod"],[692,25,25,60,"good-rod"],[693,35,35,35,"super-rod"]],"xy:ambrette-town-area":[[72,25,27,50,"surf"],[116,25,25,35,"good-rod"],[117,35,35,5,"super-rod"],[320,25,27,30,"surf"],[369,35,35,60,"super-rod"],[370,15,15,60,"old-rod"],[557,13,20,50,"rock-smash"],[688,13,20,30,"rock-smash"],[690,25,25,60,"good-rod"],[691,35,35,35,"super-rod"],[692,25,25,60,"good-rod"],[693,35,35,35,"super-rod"]],"xy:kalos-route-9-area":[[449,15,17,10,"rough-terrain"],[551,15,17,10,"rough-terrain"],[694,15,17,10,"rough-terrain"]],"xy:glittering-cave-unknown-area-303":[[66,15,17,10,"walk"],[95,17,17,10,"walk"],[104,15,16,10,"walk"],[111,17,17,10,"walk"],[115,17,17,5,"walk"],[303,15,16,4,"walk"],[337,17,17,10,"walk"],[338,17,17,10,"walk"],[527,15,17,85,"ceiling-ambush"],[597,15,17,15,"ceiling-ambush"],[696,20,20,100,"gift"],[698,20,20,100,"gift"]],"xy:glittering-cave-unknown-area-304":[[95,15,17,30,"rock-smash"],[527,15,17,85,"ceiling-ambush"],[557,15,17,50,"rock-smash"],[597,15,17,15,"ceiling-ambush"]],"xy:cyllage-city-area":[[72,25,27,50,"surf"],[95,15,17,30,"rock-smash"],[116,25,25,35,"good-rod"],[117,35,35,5,"super-rod"],[320,25,27,30,"surf"],[369,35,35,60,"super-rod"],[370,15,15,60,"old-rod"],[557,13,17,50,"rock-smash"],[688,13,15,30,"rock-smash"],[690,25,25,60,"good-rod"],[691,35,35,35,"super-rod"],[692,25,25,60,"good-rod"],[693,35,35,35,"super-rod"]],"xy:kalos-route-10-area":[[133,19,21,10,"walk|yellow-flowers"],[193,10,10,35,"horde"],[209,19,21,10,"walk|yellow-flowers"],[228,11,21,10,"walk|yellow-flowers|horde"],[299,10,10,60,"horde"],[309,11,21,10,"walk|yellow-flowers|horde"],[561,19,21,10,"walk|yellow-flowers"],[587,19,20,4,"walk|yellow-flowers"],[622,19,21,10,"walk|yellow-flowers"],[701,19,21,10,"walk|yellow-flowers"]],"xy:kalos-route-11-area":[[29,11,11,60,"horde"],[30,21,21,5,"walk"],[32,11,11,60,"horde"],[33,21,21,10,"walk"],[297,22,23,10,"walk"],[396,12,12,5,"horde"],[397,22,23,10,"walk"],[433,21,21,10,"walk"],[434,11,21,35,"walk|horde"],[538,22,23,10,"walk"],[539,22,23,10,"walk"],[702,21,22,4,"walk"]],"xy:reflection-cave-unknown-area-305":[[122,22,23,10,"walk"],[202,22,22,10,"walk"],[302,22,23,4,"walk"],[433,21,22,10,"walk"],[439,11,11,60,"horde"],[524,11,22,35,"walk|horde"],[527,21,23,85,"ceiling-ambush"],[577,22,23,10,"walk"],[597,21,23,15,"ceiling-ambush"],[703,11,23,10,"walk|horde"]],"xy:reflection-cave-unknown-area-306":[[122,22,23,10,"walk"],[202,22,22,10,"walk"],[302,22,23,4,"walk"],[433,21,22,10,"walk"],[439,11,11,60,"horde"],[524,11,22,35,"walk|horde"],[577,22,23,10,"walk"],[703,11,23,10,"walk|horde"]],"xy:reflection-cave-unknown-area-307":[[122,22,23,10,"walk"],[202,22,22,10,"walk"],[302,22,23,4,"walk"],[433,21,22,10,"walk"],[439,11,11,60,"horde"],[524,11,22,35,"walk|horde"],[577,22,23,10,"walk"],[703,11,23,10,"walk|horde"]],"xy:reflection-cave-unknown-area-308":[[122,22,23,10,"walk"],[202,22,22,10,"walk"],[302,22,23,4,"walk"],[433,21,22,10,"walk"],[439,11,11,60,"horde"],[524,11,22,35,"walk|horde"],[577,22,23,10,"walk"],[703,11,23,10,"walk|horde"]],"xy:shalour-city-area":[[72,25,27,50,"surf"],[170,25,25,35,"good-rod"],[171,35,35,5,"super-rod"],[223,25,25,60,"good-rod"],[224,35,35,35,"super-rod"],[370,15,15,60,"old-rod"],[458,27,27,15,"surf"],[594,35,35,60,"super-rod"]],"xy:kalos-route-12-area":[[72,25,27,50,"surf"],[79,23,27,10,"walk|yellow-flowers"],[102,24,26,10,"walk|yellow-flowers"],[127,25,27,5,"walk|yellow-flowers"],[128,14,27,10,"walk|yellow-flowers|horde"],[131,27,30,100,"surf|gift"],[179,13,13,35,"horde"],[214,25,27,5,"walk|yellow-flowers"],[222,35,35,60,"super-rod"],[223,25,25,60,"good-rod"],[224,35,35,35,"super-rod"],[241,14,27,10,"walk|yellow-flowers|horde"],[278,13,13,60,"horde"],[366,25,25,35,"good-rod"],[367,35,35,5,"super-rod"],[368,35,35,5,"super-rod"],[370,15,15,60,"old-rod"],[417,23,26,4,"walk|yellow-flowers"],[441,23,27,10,"walk|yellow-flowers"],[458,27,27,15,"surf"],[557,23,25,50,"rock-smash"],[688,23,25,30,"rock-smash"]],"xy:azure-bay-area":[[72,25,27,50,"surf"],[79,13,27,35,"walk|horde"],[102,14,26,10,"walk|horde"],[131,27,27,1,"surf"],[170,25,25,35,"good-rod"],[171,35,35,5,"super-rod"],[223,25,25,60,"good-rod"],[224,35,35,35,"super-rod"],[278,13,13,60,"horde"],[370,15,15,60,"old-rod"],[441,25,27,10,"walk"],[458,27,27,15,"surf"],[557,23,25,50,"rock-smash"],[594,35,35,60,"super-rod"],[686,26,27,10,"walk"],[688,23,25,30,"rock-smash"]],"xy:kalos-route-13-area":[[51,26,28,40,"rough-terrain|ground-ambush"],[75,26,28,50,"rock-smash"],[218,26,28,30,"rock-smash"],[328,26,28,40,"rough-terrain|ground-ambush"],[443,26,28,20,"rough-terrain|ground-ambush"]],"xy:kalos-route-14-area":[[23,17,17,5,"horde"],[60,15,15,60,"old-rod"],[61,35,35,60,"good-rod|super-rod"],[69,16,16,60,"horde"],[70,31,32,10,"walk"],[93,31,31,5,"walk|rough-terrain"],[195,30,32,50,"walk|rough-terrain|surf"],[339,25,35,60,"good-rod"],[340,35,35,35,"super-rod"],[451,16,31,35,"walk|horde"],[455,30,32,10,"walk|rough-terrain"],[588,30,30,10,"walk|rough-terrain"],[616,30,30,10,"walk|rough-terrain"],[618,30,32,30,"rough-terrain|surf"],[704,30,32,15,"walk|rough-terrain|surf"]],"xy:laverre-city-area":[[60,15,15,60,"old-rod"],[61,25,35,60,"good-rod|super-rod"],[550,25,35,60,"super-rod|good-rod"]],"xy:kalos-route-15-area":[[60,15,15,60,"old-rod"],[61,25,35,60,"good-rod|super-rod"],[198,18,18,60,"horde"],[262,34,36,10,"walk|red-flowers"],[271,34,36,50,"surf"],[419,34,36,30,"surf"],[451,34,36,10,"walk|red-flowers"],[505,34,36,10,"walk|red-flowers"],[510,34,36,10,"walk|red-flowers"],[550,25,35,60,"super-rod|good-rod"],[590,18,35,35,"walk|red-flowers|horde"],[624,34,36,10,"walk|red-flowers"],[707,19,36,5,"walk|red-flowers|horde"]],"xy:kalos-route-16-area":[[60,15,15,60,"old-rod"],[61,25,35,60,"good-rod|super-rod"],[70,35,36,10,"yellow-flowers"],[198,18,18,60,"horde"],[271,34,36,50,"surf"],[419,34,36,30,"yellow-flowers|surf"],[451,34,35,10,"yellow-flowers"],[550,25,35,60,"super-rod|good-rod"],[590,18,36,35,"yellow-flowers|rough-terrain|horde"],[707,19,36,5,"yellow-flowers|rough-terrain|horde"],[708,35,35,10,"yellow-flowers|rough-terrain"],[710,34,35,10,"rough-terrain"]],"xy:lost-hotel-area":[[82,37,38,10,"walk"],[101,37,38,10,"walk"],[479,38,38,75,"trash-can-ambush"],[568,35,35,80,"trash-can-ambush"],[569,36,38,20,"trash-can-ambush"],[607,37,38,10,"walk"],[624,36,37,10,"walk"],[707,36,38,10,"walk"]],"xy:frost-cavern-unknown-area-313":[[60,20,20,60,"old-rod"],[61,30,40,60,"surf|good-rod|super-rod"],[238,21,21,5,"horde"],[419,38,40,30,"surf"],[550,30,40,60,"super-rod|good-rod"],[582,20,20,60,"horde"],[613,20,20,35,"horde"]],"xy:frost-cavern-unknown-area-314":[[93,38,40,10,"walk"],[124,39,40,10,"walk"],[221,38,39,10,"walk"],[238,21,21,5,"horde"],[582,20,20,60,"horde"],[613,20,20,35,"horde"],[614,39,40,10,"walk"],[615,40,40,4,"walk"],[712,39,40,10,"walk"]],"xy:frost-cavern-unknown-area-315":[[60,20,20,60,"old-rod"],[61,30,40,60,"surf|good-rod|super-rod"],[93,38,40,10,"walk"],[124,39,40,10,"walk"],[221,38,39,10,"walk"],[238,21,21,5,"horde"],[419,38,40,30,"surf"],[550,30,40,60,"super-rod|good-rod"],[582,20,20,60,"horde"],[613,20,20,35,"horde"],[614,39,40,10,"walk"],[615,40,40,4,"walk"],[712,39,40,10,"walk"]],"xy:frost-cavern-unknown-area-316":[[93,38,40,10,"walk"],[124,39,40,10,"walk"],[221,38,39,10,"walk"],[238,21,21,5,"horde"],[582,20,20,60,"horde"],[613,20,20,35,"horde"],[614,39,40,10,"walk"],[615,40,40,4,"walk"],[712,39,40,10,"walk"]],"xy:frost-cavern-unknown-area-317":[[93,38,40,10,"walk"],[124,39,40,10,"walk"],[221,38,39,10,"walk"],[238,21,21,5,"horde"],[582,20,20,60,"horde"],[613,20,20,35,"horde"],[614,39,40,10,"walk"],[615,40,40,4,"walk"],[712,39,40,10,"walk"]],"xy:kalos-route-17-area":[[215,38,40,10,"rough-terrain"],[225,38,40,10,"rough-terrain"],[459,38,39,10,"rough-terrain"],[460,40,40,1,"rough-terrain"]],"xy:kalos-route-18-area":[[28,44,46,10,"walk|red-flowers"],[74,23,23,60,"horde"],[75,44,46,50,"walk|red-flowers|rock-smash"],[213,44,46,4,"rock-smash"],[247,44,46,10,"walk|red-flowers"],[305,44,46,10,"walk|red-flowers"],[324,44,46,10,"walk|red-flowers"],[533,44,46,10,"walk|red-flowers"],[631,23,46,10,"walk|red-flowers|horde|rustling-bush-ambush"],[632,23,46,90,"walk|red-flowers|horde|rustling-bush-ambush"]],"xy:couriway-town-area":[[60,25,25,60,"old-rod"],[61,35,45,60,"good-rod|super-rod"],[271,44,46,50,"surf"],[419,44,46,30,"surf"],[550,35,45,60,"super-rod|good-rod"]],"xy:kalos-route-19-area":[[24,25,25,5,"horde"],[60,25,25,60,"old-rod"],[61,35,45,60,"good-rod|super-rod"],[70,24,48,60,"yellow-flowers|purple-flowers|horde"],[93,47,47,5,"yellow-flowers|purple-flowers|rough-terrain"],[186,50,50,5,"super-rod"],[195,46,48,50,"yellow-flowers|purple-flowers|rough-terrain|surf"],[207,24,24,35,"horde"],[339,35,35,60,"good-rod"],[340,45,45,35,"super-rod"],[452,46,48,10,"yellow-flowers|purple-flowers"],[455,46,48,4,"yellow-flowers|purple-flowers|rough-terrain"],[588,47,47,10,"yellow-flowers|purple-flowers|rough-terrain"],[616,47,47,10,"yellow-flowers|purple-flowers|rough-terrain"],[618,46,48,30,"rough-terrain|surf"],[705,46,48,15,"yellow-flowers|purple-flowers|rough-terrain|surf"]],"xy:kalos-route-20-area":[[39,48,50,10,"walk|red-flowers"],[164,48,50,10,"walk|red-flowers"],[185,25,25,5,"horde"],[571,48,50,4,"walk|red-flowers"],[575,48,50,10,"walk|red-flowers"],[590,25,25,60,"horde"],[591,48,50,10,"walk|red-flowers"],[709,25,50,35,"walk|red-flowers|horde"]],"xy:pokemon-village-area":[[39,48,50,10,"yellow-flowers|purple-flowers"],[60,25,30,60,"old-rod|horde"],[61,40,50,60,"surf|good-rod|super-rod"],[132,48,50,10,"yellow-flowers|purple-flowers"],[164,48,50,10,"yellow-flowers|purple-flowers"],[271,25,50,50,"surf|horde"],[354,46,50,100,"trash-can-ambush"],[550,40,50,60,"super-rod|good-rod"],[569,46,50,100,"trash-can-ambush"],[571,48,50,5,"yellow-flowers|purple-flowers"],[575,48,50,10,"yellow-flowers|purple-flowers"],[590,25,25,60,"horde"],[591,49,50,10,"yellow-flowers|purple-flowers"]],"xy:kalos-route-21-area":[[60,30,30,60,"old-rod"],[61,40,50,60,"good-rod|super-rod"],[123,27,52,5,"purple-flowers|red-flowers|horde"],[147,40,40,5,"good-rod"],[148,50,50,5,"super-rod"],[217,50,52,10,"purple-flowers|red-flowers"],[271,50,52,50,"surf"],[327,26,52,60,"purple-flowers|red-flowers|horde"],[333,26,26,35,"horde"],[334,50,51,10,"purple-flowers|red-flowers"],[419,50,52,30,"purple-flowers|red-flowers|surf"],[550,40,50,60,"good-rod|super-rod"]],"xy:kalos-victory-road-outside":[[22,57,59,77,"sky-ambush"],[60,35,35,60,"old-rod"],[61,45,55,60,"good-rod|super-rod"],[227,57,59,18,"sky-ambush"],[271,57,59,50,"surf"],[419,57,59,30,"surf"],[550,45,55,60,"super-rod|good-rod"],[635,59,59,5,"sky-ambush"]],"xy:kalos-victory-road-unknown-area-322":[[60,35,35,60,"old-rod"],[61,45,59,60,"surf|good-rod|super-rod"],[74,28,28,60,"horde"],[75,57,59,50,"walk|rock-smash|ceiling-ambush"],[93,58,58,10,"walk"],[108,30,59,10,"walk|horde"],[168,58,59,33,"ceiling-ambush"],[213,57,59,4,"rock-smash"],[419,29,59,35,"surf|horde"],[533,57,59,10,"walk"],[550,45,55,60,"super-rod|good-rod"],[621,58,59,10,"walk"],[634,59,59,4,"walk"],[714,57,59,22,"ceiling-ambush"]],"xy:kalos-victory-road-unknown-area-324":[[74,28,28,60,"horde"],[75,29,59,50,"walk|rock-smash|horde|ceiling-ambush"],[93,58,58,10,"walk"],[108,30,59,10,"walk|horde"],[168,58,59,33,"ceiling-ambush"],[213,57,59,4,"rock-smash"],[533,57,59,10,"walk"],[621,58,59,10,"walk"],[634,59,59,4,"walk"],[714,57,59,22,"ceiling-ambush"]],"xy:kalos-victory-road-unknown-area-326":[[74,28,28,60,"horde"],[75,29,58,45,"walk|horde|ceiling-ambush"],[93,58,58,10,"walk"],[108,30,59,10,"walk|horde"],[168,58,59,33,"ceiling-ambush"],[533,57,59,10,"walk"],[621,58,59,10,"walk"],[634,59,59,4,"walk"],[714,57,59,22,"ceiling-ambush"]],"xy:kalos-victory-road-unknown-area-328":[[60,35,35,60,"old-rod"],[61,45,59,60,"surf|good-rod|super-rod"],[62,60,60,5,"super-rod"],[74,28,28,60,"horde"],[75,57,58,45,"walk|ceiling-ambush"],[93,58,58,10,"walk"],[108,30,59,10,"walk|horde"],[168,58,59,33,"ceiling-ambush"],[419,29,59,35,"surf|horde"],[533,57,59,10,"walk"],[550,45,55,60,"super-rod|good-rod"],[621,58,59,10,"walk"],[634,59,59,4,"walk"],[714,57,59,22,"ceiling-ambush"]],"xy:terminus-cave-1f":[[28,45,46,10,"walk"],[74,23,23,35,"horde"],[75,44,46,50,"walk|rock-smash"],[168,44,46,80,"ceiling-ambush"],[213,44,46,4,"rock-smash"],[246,24,24,5,"horde"],[247,45,46,10,"walk"],[304,24,24,5,"horde"],[305,45,46,10,"walk"],[632,23,46,60,"walk|horde"],[714,44,46,20,"ceiling-ambush"]],"xy:friend-safari-bug":[[12,30,30,33,"walk"],[46,30,30,33,"walk"],[49,30,30,33,"walk"],[127,30,30,33,"walk"],[165,30,30,33,"walk"],[214,30,30,33,"walk"],[267,30,30,33,"walk"],[284,30,30,33,"walk"],[313,30,30,33,"walk"],[314,30,30,33,"walk"],[415,30,30,33,"walk"],[666,30,30,33,"walk"]],"xy:friend-safari-dark":[[215,30,30,33,"walk"],[262,30,30,33,"walk"],[274,30,30,33,"walk"],[302,30,30,33,"walk"],[332,30,30,33,"walk"],[342,30,30,33,"walk"],[359,30,30,33,"walk"],[510,30,30,33,"walk"],[551,30,30,33,"walk"],[624,30,30,33,"walk"],[629,30,30,33,"walk"],[686,30,30,33,"walk"]],"xy:friend-safari-dragon":[[148,30,30,33,"walk"],[372,30,30,33,"walk"],[444,30,30,33,"walk"],[611,30,30,33,"walk"],[621,30,30,33,"walk"],[705,30,30,33,"walk"],[714,30,30,33,"walk"]],"xy:friend-safari-electric":[[25,30,30,33,"walk"],[101,30,30,33,"walk"],[125,30,30,33,"walk"],[310,30,30,33,"walk"],[404,30,30,33,"walk"],[417,30,30,33,"walk"],[523,30,30,33,"walk"],[587,30,30,33,"walk"],[596,30,30,33,"walk"],[618,30,30,33,"walk"],[694,30,30,33,"walk"],[702,30,30,33,"walk"]],"xy:friend-safari-fairy":[[35,30,30,33,"walk"],[39,30,30,33,"walk"],[175,30,30,33,"walk"],[209,30,30,33,"walk"],[281,30,30,33,"walk"],[303,30,30,33,"walk"],[670,30,30,33,"walk"],[682,30,30,33,"walk"],[684,30,30,33,"walk"],[702,30,30,33,"walk"]],"xy:friend-safari-fighting":[[56,30,30,33,"walk"],[67,30,30,33,"walk"],[236,30,30,33,"walk"],[286,30,30,33,"walk"],[297,30,30,33,"walk"],[307,30,30,33,"walk"],[447,30,30,33,"walk"],[538,30,30,33,"walk"],[539,30,30,33,"walk"],[619,30,30,33,"walk"],[674,30,30,33,"walk"]],"xy:friend-safari-fire":[[5,30,30,33,"walk"],[38,30,30,33,"walk"],[58,30,30,33,"walk"],[77,30,30,33,"walk"],[126,30,30,33,"walk"],[218,30,30,33,"walk"],[513,30,30,33,"walk"],[636,30,30,33,"walk"],[654,30,30,33,"walk"],[662,30,30,33,"walk"],[668,30,30,33,"walk"]],"xy:friend-safari-flying":[[16,30,30,33,"walk"],[21,30,30,33,"walk"],[83,30,30,33,"walk"],[84,30,30,33,"walk"],[163,30,30,33,"walk"],[357,30,30,33,"walk"],[520,30,30,33,"walk"],[527,30,30,33,"walk"],[581,30,30,33,"walk"],[627,30,30,33,"walk"],[662,30,30,33,"walk"],[701,30,30,33,"walk"]],"xy:friend-safari-ghost":[[353,30,30,33,"walk"],[356,30,30,33,"walk"],[426,30,30,33,"walk"],[442,30,30,33,"walk"],[608,30,30,33,"walk"],[623,30,30,33,"walk"],[708,30,30,33,"walk"],[710,30,30,33,"walk"]],"xy:friend-safari-grass":[[2,30,30,33,"walk"],[43,30,30,33,"walk"],[114,30,30,33,"walk"],[191,30,30,33,"walk"],[511,30,30,33,"walk"],[541,30,30,33,"walk"],[548,30,30,33,"walk"],[556,30,30,33,"walk"],[586,30,30,33,"walk"],[651,30,30,33,"walk"],[673,30,30,33,"walk"]],"xy:friend-safari-ground":[[27,30,30,33,"walk"],[51,30,30,33,"walk"],[105,30,30,33,"walk"],[194,30,30,33,"walk"],[231,30,30,33,"walk"],[290,30,30,33,"walk"],[323,30,30,33,"walk"],[328,30,30,33,"walk"],[423,30,30,33,"walk"],[536,30,30,33,"walk"],[660,30,30,33,"walk"]],"xy:friend-safari-ice":[[87,30,30,33,"walk"],[91,30,30,33,"walk"],[131,30,30,33,"walk"],[215,30,30,33,"walk"],[221,30,30,33,"walk"],[225,30,30,33,"walk"],[361,30,30,33,"walk"],[363,30,30,33,"walk"],[459,30,30,33,"walk"],[614,30,30,33,"walk"],[712,30,30,33,"walk"]],"xy:friend-safari-normal":[[113,30,30,33,"walk"],[132,30,30,33,"walk"],[133,30,30,33,"walk"],[190,30,30,33,"walk"],[206,30,30,33,"walk"],[216,30,30,33,"walk"],[235,30,30,33,"walk"],[294,30,30,33,"walk"],[352,30,30,33,"walk"],[506,30,30,33,"walk"],[531,30,30,33,"walk"],[572,30,30,33,"walk"]],"xy:friend-safari-poison":[[14,30,30,33,"walk"],[44,30,30,33,"walk"],[49,30,30,33,"walk"],[89,30,30,33,"walk"],[168,30,30,33,"walk"],[268,30,30,33,"walk"],[317,30,30,33,"walk"],[336,30,30,33,"walk"],[452,30,30,33,"walk"],[454,30,30,33,"walk"],[544,30,30,33,"walk"],[569,30,30,33,"walk"]],"xy:friend-safari-psychic":[[63,30,30,33,"walk"],[96,30,30,33,"walk"],[178,30,30,33,"walk"],[202,30,30,33,"walk"],[203,30,30,33,"walk"],[326,30,30,33,"walk"],[517,30,30,33,"walk"],[561,30,30,33,"walk"],[575,30,30,33,"walk"],[578,30,30,33,"walk"],[677,30,30,33,"walk"]],"xy:friend-safari-rock":[[95,30,30,33,"walk"],[112,30,30,33,"walk"],[213,30,30,33,"walk"],[219,30,30,33,"walk"],[222,30,30,33,"walk"],[247,30,30,33,"walk"],[299,30,30,33,"walk"],[525,30,30,33,"walk"],[557,30,30,33,"walk"],[689,30,30,33,"walk"]],"xy:friend-safari-steel":[[82,30,30,33,"walk"],[205,30,30,33,"walk"],[227,30,30,33,"walk"],[303,30,30,33,"walk"],[375,30,30,33,"walk"],[437,30,30,33,"walk"],[530,30,30,33,"walk"],[597,30,30,33,"walk"],[600,30,30,33,"walk"],[707,30,30,33,"walk"]],"xy:friend-safari-water":[[8,30,30,33,"walk"],[61,30,30,33,"walk"],[98,30,30,33,"walk"],[130,30,30,33,"walk"],[184,30,30,33,"walk"],[195,30,30,33,"walk"],[224,30,30,33,"walk"],[400,30,30,33,"walk"],[419,30,30,33,"walk"],[515,30,30,33,"walk"],[657,30,30,33,"walk"]],"xy:terminus-cave-b1f-left":[[28,45,46,10,"walk"],[74,23,23,35,"horde"],[75,44,46,50,"walk|rock-smash"],[168,44,46,80,"ceiling-ambush"],[213,44,46,4,"rock-smash"],[246,24,24,5,"horde"],[247,45,46,10,"walk"],[304,24,24,5,"horde"],[305,45,46,10,"walk"],[632,23,46,60,"walk|horde"],[714,44,46,20,"ceiling-ambush"]],"xy:terminus-cave-b1f-right":[[28,45,46,10,"walk"],[74,23,23,35,"horde"],[75,44,46,50,"walk|rock-smash"],[168,44,46,80,"ceiling-ambush"],[213,44,46,4,"rock-smash"],[246,24,24,5,"horde"],[247,45,46,10,"walk"],[304,24,24,5,"horde"],[305,45,46,10,"walk"],[632,23,46,60,"walk|horde"],[714,44,46,20,"ceiling-ambush"]],"xy:terminus-cave-b2f":[[28,45,46,10,"walk"],[74,23,23,35,"horde"],[75,44,46,10,"walk"],[168,44,46,80,"ceiling-ambush"],[246,24,24,5,"horde"],[247,45,46,10,"walk"],[304,24,24,5,"horde"],[305,45,46,10,"walk"],[632,23,46,60,"walk|horde"],[714,44,46,20,"ceiling-ambush"]],"xy:terminus-cave-zygardes-chamber":[[28,45,46,10,"walk"],[74,23,23,35,"horde"],[75,44,46,10,"walk"],[168,44,46,80,"ceiling-ambush"],[246,24,24,5,"horde"],[247,45,46,10,"walk"],[304,24,24,5,"horde"],[305,45,46,10,"walk"],[632,23,46,60,"walk|horde"],[714,44,46,20,"ceiling-ambush"],[718,70,70,100,"static"]]},"tw":{"10":[1.5,1,0.3],"11":[1.5,1,0.3],"13":[1.5,1,0.3],"14":[1.5,1,0.3],"16":[1.5,1,0.2],"17":[1.5,1,0.2],"19":[0.6,0.6,1.8],"20":[0.6,0.6,1.8],"21":[1,1,0.2],"22":[1,1,0.2],"35":[0.5,0.5,2],"41":[0.7,0.7,1.5],"43":[0.3,0.3,2],"44":[0.3,0.3,2],"48":[0.3,0.3,2],"49":[0.3,0.3,2],"52":[0.5,0.5,2],"69":[1,1,0.3],"70":[1,1,0.3],"92":[0.5,0.5,2],"93":[0.5,0.5,2],"96":[0.5,0.5,1.8]},"rare":{"viridian-forest-area":[{"id":1,"share":0.005,"final":0.005}],"kanto-route-2-south-towards-viridian-city":[50],"kanto-route-3-area":[{"id":4,"share":0.005}],"kanto-route-9-area":[{"id":4,"share":0.005},100],"kanto-route-7-area":[88],"kanto-route-11-area":[104],"kanto-route-24-area":[{"id":7,"share":0.005}],"pokemon-mansion-3f":[{"id":6,"share":0.005}],"kanto-sea-route-20-area":[{"id":9,"share":0.005}],"gsc:johto-route-29-area":[{"id":155,"share":0.005,"final":0.005}],"gsc:johto-route-30-area":[{"id":158,"share":0.005,"final":0.005}],"gsc:johto-route-31-area":[{"id":152,"share":0.005,"final":0.005}],"gsc:ilex-forest-area":[{"id":152,"share":0.005,"final":0.005}],"gsc:johto-route-35-area":[{"id":158,"share":0.005,"final":0.005}],"gsc:burned-tower-1f":[{"id":155,"share":0.005,"final":0.005}],"gsc:johto-route-44-area":[{"id":152,"share":0.005,"final":0.005}],"gsc:whirl-islands-1f":[{"id":158,"share":0.005,"final":0.005}],"gsc:mt-mortar-1f":[{"id":155,"share":0.005,"final":0.005}],"gsc:team-rocket-hq-area":[202],"gsc:kanto-route-22-area":[{"id":154,"share":0.005}],"gsc:kanto-route-28-area":[{"id":157,"share":0.005}],"gsc:mt-silver-outside":[{"id":160,"share":0.005}]},"rs":0.03,"nm":{"1":"妙蛙种子","2":"妙蛙草","3":"妙蛙花","4":"小火龙","5":"火恐龙","6":"喷火龙","7":"杰尼龟","8":"卡咪龟","9":"水箭龟","10":"绿毛虫","11":"铁甲蛹","12":"巴大蝶","13":"独角虫","14":"铁壳蛹","15":"大针蜂","16":"波波","17":"比比鸟","18":"大比鸟","19":"小拉达","20":"拉达","21":"烈雀","22":"大嘴雀","23":"阿柏蛇","24":"阿柏怪","25":"皮卡丘","26":"雷丘","27":"穿山鼠","28":"穿山王","29":"尼多兰","30":"尼多娜","31":"尼多后","32":"尼多朗","33":"尼多力诺","34":"尼多王","35":"皮皮","36":"皮可西","37":"六尾","38":"九尾","39":"胖丁","40":"胖可丁","41":"超音蝠","42":"大嘴蝠","43":"走路草","44":"臭臭花","45":"霸王花","46":"派拉斯","47":"派拉斯特","48":"毛球","49":"摩鲁蛾","50":"地鼠","51":"三地鼠","52":"喵喵","53":"猫老大","54":"可达鸭","55":"哥达鸭","56":"猴怪","57":"火暴猴","58":"卡蒂狗","59":"风速狗","60":"蚊香蝌蚪","61":"蚊香君","62":"蚊香泳士","63":"凯西","64":"勇基拉","65":"胡地","66":"腕力","67":"豪力","68":"怪力","69":"喇叭芽","70":"口呆花","71":"大食花","72":"玛瑙水母","73":"毒刺水母","74":"小拳石","75":"隆隆石","76":"隆隆岩","77":"小火马","78":"烈焰马","79":"呆呆兽","80":"呆壳兽","81":"小磁怪","82":"三合一磁怪","83":"大葱鸭","84":"嘟嘟","85":"嘟嘟利","86":"小海狮","87":"白海狮","88":"臭泥","89":"臭臭泥","90":"大舌贝","91":"刺甲贝","92":"鬼斯","93":"鬼斯通","94":"耿鬼","95":"大岩蛇","96":"催眠貘","97":"引梦貘人","98":"大钳蟹","99":"巨钳蟹","100":"霹雳电球","101":"顽皮雷弹","102":"蛋蛋","103":"椰蛋树","104":"卡拉卡拉","105":"嘎啦嘎啦","106":"飞腿郎","107":"快拳郎","108":"大舌头","109":"瓦斯弹","110":"双弹瓦斯","111":"独角犀牛","112":"钻角犀兽","113":"吉利蛋","114":"蔓藤怪","115":"袋兽","116":"墨海马","117":"海刺龙","118":"角金鱼","119":"金鱼王","120":"海星星","121":"宝石海星","122":"魔墙人偶","123":"飞天螳螂","124":"迷唇姐","125":"电击兽","126":"鸭嘴火兽","127":"凯罗斯","128":"肯泰罗","129":"鲤鱼王","130":"暴鲤龙","131":"拉普拉斯","132":"百变怪","133":"伊布","134":"水伊布","135":"雷伊布","136":"火伊布","137":"多边兽","138":"菊石兽","139":"多刺菊石兽","140":"化石盔","141":"镰刀盔","142":"化石翼龙","143":"卡比兽","144":"急冻鸟","145":"闪电鸟","146":"火焰鸟","147":"迷你龙","148":"哈克龙","149":"快龙","150":"超梦","151":"梦幻","152":"菊草叶","153":"月桂叶","154":"大竺葵","155":"火球鼠","156":"火岩鼠","157":"火暴兽","158":"小锯鳄","159":"蓝鳄","160":"大力鳄","161":"尾立","162":"大尾立","163":"咕咕","164":"猫头夜鹰","165":"芭瓢虫","166":"安瓢虫","167":"圆丝蛛","168":"阿利多斯","169":"叉字蝠","170":"灯笼鱼","171":"电灯怪","172":"皮丘","173":"皮宝宝","174":"宝宝丁","175":"波克比","176":"波克基古","177":"天然雀","178":"天然鸟","179":"咩利羊","180":"茸茸羊","181":"电龙","182":"美丽花","183":"玛力露","184":"玛力露丽","185":"树才怪","186":"蚊香蛙皇","187":"毽子草","188":"毽子花","189":"毽子棉","190":"长尾怪手","191":"向日种子","192":"向日花怪","193":"蜻蜻蜓","194":"乌波","195":"沼王","196":"太阳伊布","197":"月亮伊布","198":"黑暗鸦","199":"呆呆王","200":"梦妖","201":"未知图腾","202":"果然翁","203":"麒麟奇","204":"榛果球","205":"佛烈托斯","206":"土龙弟弟","207":"天蝎","208":"大钢蛇","209":"布鲁","210":"布鲁皇","211":"千针鱼","212":"巨钳螳螂","213":"壶壶","214":"赫拉克罗斯","215":"狃拉","216":"熊宝宝","217":"圈圈熊","218":"熔岩虫","219":"熔岩蜗牛","220":"小山猪","221":"长毛猪","222":"太阳珊瑚","223":"铁炮鱼","224":"章鱼桶","225":"信使鸟","226":"巨翅飞鱼","227":"盔甲鸟","228":"戴鲁比","229":"黑鲁加","230":"刺龙王","231":"小小象","232":"顿甲","233":"多边兽２型","234":"惊角鹿","235":"图图犬","236":"无畏小子","237":"战舞郎","238":"迷唇娃","239":"电击怪","240":"鸭嘴宝宝","241":"大奶罐","242":"幸福蛋","243":"雷公","244":"炎帝","245":"水君","246":"幼基拉斯","247":"沙基拉斯","248":"班基拉斯","249":"洛奇亚","250":"凤王","251":"时拉比","252":"木守宫","253":"森林蜥蜴","254":"蜥蜴王","255":"火稚鸡","256":"力壮鸡","257":"火焰鸡","258":"水跃鱼","259":"沼跃鱼","260":"巨沼怪","261":"土狼犬","262":"大狼犬","263":"蛇纹熊","264":"直冲熊","265":"刺尾虫","266":"甲壳茧","267":"狩猎凤蝶","268":"盾甲茧","269":"毒粉蛾","270":"莲叶童子","271":"莲帽小童","272":"乐天河童","273":"橡实果","274":"长鼻叶","275":"狡猾天狗","276":"傲骨燕","277":"大王燕","278":"长翅鸥","279":"大嘴鸥","280":"拉鲁拉丝","281":"奇鲁莉安","282":"沙奈朵","283":"溜溜糖球","284":"雨翅蛾","285":"蘑蘑菇","286":"斗笠菇","287":"懒人獭","288":"过动猿","289":"请假王","290":"土居忍士","291":"铁面忍者","292":"脱壳忍者","293":"咕妞妞","294":"吼爆弹","295":"爆音怪","296":"幕下力士","297":"铁掌力士","298":"露力丽","299":"朝北鼻","300":"向尾喵","301":"优雅猫","302":"勾魂眼","303":"大嘴娃","304":"可可多拉","305":"可多拉","306":"波士可多拉","307":"玛沙那","308":"恰雷姆","309":"落雷兽","310":"雷电兽","311":"正电拍拍","312":"負电拍拍","313":"电萤虫","314":"甜甜萤","315":"毒蔷薇","316":"溶食兽","317":"吞食兽","318":"利牙鱼","319":"巨牙鲨","320":"吼吼鲸","321":"吼鲸王","322":"呆火驼","323":"喷火驼","324":"煤炭龟","325":"跳跳猪","326":"噗噗猪","327":"晃晃斑","328":"大颚蚁","329":"超音波幼虫","330":"沙漠蜻蜓","331":"刺球仙人掌","332":"梦歌仙人掌","333":"青绵鸟","334":"七夕青鸟","335":"猫鼬斩","336":"饭匙蛇","337":"月石","338":"太阳岩","339":"泥泥鳅","340":"鲶鱼王","341":"龙虾小兵","342":"铁螯龙虾","343":"天秤偶","344":"念力土偶","345":"触手百合","346":"摇篮百合","347":"太古羽虫","348":"太古盔甲","349":"丑丑鱼","350":"美纳斯","351":"飘浮泡泡","352":"变隐龙","353":"怨影娃娃","354":"诅咒娃娃","355":"夜巡灵","356":"彷徨夜灵","357":"热带龙","358":"风铃铃","359":"阿勃梭鲁","360":"小果然","361":"雪童子","362":"冰鬼护","363":"海豹球","364":"海魔狮","365":"帝牙海狮","366":"珍珠贝","367":"猎斑鱼","368":"樱花鱼","369":"古空棘鱼","370":"爱心鱼","371":"宝贝龙","372":"甲壳龙","373":"暴飞龙","374":"铁哑铃","375":"金属怪","376":"巨金怪","377":"雷吉洛克","378":"雷吉艾斯","379":"雷吉斯奇鲁","380":"拉帝亚斯","381":"拉帝欧斯","382":"盖欧卡","383":"固拉多","384":"烈空坐","385":"基拉祈","386":"代欧奇希斯","387":"草苗龟","388":"树林龟","389":"土台龟","390":"小火焰猴","391":"猛火猴","392":"烈焰猴","393":"波加曼","394":"波皇子","395":"帝王拿波","396":"姆克儿","397":"姆克鸟","398":"姆克鹰","399":"大牙狸","400":"大尾狸","401":"圆法师","402":"音箱蟀","403":"小猫怪","404":"勒克猫","405":"伦琴猫","406":"含羞苞","407":"罗丝雷朵","408":"头盖龙","409":"战槌龙","410":"盾甲龙","411":"护城龙","412":"结草儿","413":"结草贵妇","414":"绅士蛾","415":"三蜜蜂","416":"蜂女王","417":"帕奇利兹","418":"泳圈鼬","419":"浮潜鼬","420":"樱花宝","421":"樱花儿","422":"无壳海兔","423":"海兔兽","424":"双尾怪手","425":"飘飘球","426":"随风球","427":"卷卷耳","428":"长耳兔","429":"梦妖魔","430":"乌鸦头头","431":"魅力喵","432":"东施喵","433":"铃铛响","434":"臭鼬噗","435":"坦克臭鼬","436":"铜镜怪","437":"青铜钟","438":"盆才怪","439":"魔尼尼","440":"小福蛋","441":"聒噪鸟","442":"花岩怪","443":"圆陆鲨","444":"尖牙陆鲨","445":"烈咬陆鲨","446":"小卡比兽","447":"利欧路","448":"路卡利欧","449":"沙河马","450":"河马兽","451":"钳尾蝎","452":"龙王蝎","453":"不良蛙","454":"毒骷蛙","455":"尖牙笼","456":"荧光鱼","457":"霓虹鱼","458":"小球飞鱼","459":"雪笠怪","460":"暴雪王","461":"玛狃拉","462":"自爆磁怪","463":"大舌舔","464":"超甲狂犀","465":"巨蔓藤","466":"电击魔兽","467":"鸭嘴炎兽","468":"波克基斯","469":"远古巨蜓","470":"叶伊布","471":"冰伊布","472":"天蝎王","473":"象牙猪","474":"多边兽乙型","475":"艾路雷朵","476":"大朝北鼻","477":"黑夜魔灵","478":"雪妖女","479":"洛托姆","480":"由克希","481":"艾姆利多","482":"亚克诺姆","483":"帝牙卢卡","484":"帕路奇亚","485":"席多蓝恩","486":"雷吉奇卡斯","487":"骑拉帝纳","488":"克雷色利亚","489":"霏欧纳","490":"玛纳霏","491":"达克莱伊","492":"谢米","493":"阿尔宙斯","494":"比克提尼","495":"藤藤蛇","496":"青藤蛇","497":"君主蛇","498":"暖暖猪","499":"炒炒猪","500":"炎武王","501":"水水獭","502":"双刃丸","503":"大剑鬼","504":"探探鼠","505":"步哨鼠","506":"小约克","507":"哈约克","508":"长毛狗","509":"扒手猫","510":"酷豹","511":"花椰猴","512":"花椰猿","513":"爆香猴","514":"爆香猿","515":"冷水猴","516":"冷水猿","517":"食梦梦","518":"梦梦蚀","519":"豆豆鸽","520":"咕咕鸽","521":"高傲雉鸡","522":"斑斑马","523":"雷电斑马","524":"石丸子","525":"地幔岩","526":"庞岩怪","527":"滚滚蝙蝠","528":"心蝙蝠","529":"螺钉地鼠","530":"龙头地鼠","531":"差不多娃娃","532":"搬运小匠","533":"铁骨土人","534":"修建老匠","535":"圆蝌蚪","536":"蓝蟾蜍","537":"蟾蜍王","538":"投摔鬼","539":"打击鬼","540":"虫宝包","541":"宝包茧","542":"保姆虫","543":"百足蜈蚣","544":"车轮球","545":"蜈蚣王","546":"木棉球","547":"风妖精","548":"百合根娃娃","549":"裙儿小姐","550":"野蛮鲈鱼","551":"黑眼鳄","552":"混混鳄","553":"流氓鳄","554":"火红不倒翁","555":"达摩狒狒","556":"沙铃仙人掌","557":"石居蟹","558":"岩殿居蟹","559":"滑滑小子","560":"头巾混混","561":"象征鸟","562":"哭哭面具","563":"迭失棺","564":"原盖海龟","565":"肋骨海龟","566":"始祖小鸟","567":"始祖大鸟","568":"破破袋","569":"灰尘山","570":"索罗亚","571":"索罗亚克","572":"泡沫栗鼠","573":"奇诺栗鼠","574":"哥德宝宝","575":"哥德小童","576":"哥德小姐","577":"单卵细胞球","578":"双卵细胞球","579":"人造细胞卵","580":"鸭宝宝","581":"舞天鹅","582":"迷你冰","583":"多多冰","584":"双倍多多冰","585":"四季鹿","586":"萌芽鹿","587":"电飞鼠","588":"盖盖虫","589":"骑士蜗牛","590":"哎呀球菇","591":"败露球菇","592":"轻飘飘","593":"胖嘟嘟","594":"保姆曼波","595":"电电虫","596":"电蜘蛛","597":"种子铁球","598":"坚果哑铃","599":"齿轮儿","600":"齿轮组","601":"齿轮怪","602":"麻麻小鱼","603":"麻麻鳗","604":"麻麻鳗鱼王","605":"小灰怪","606":"大宇怪","607":"烛光灵","608":"灯火幽灵","609":"水晶灯火灵","610":"牙牙","611":"斧牙龙","612":"双斧战龙","613":"喷嚏熊","614":"冻原熊","615":"几何雪花","616":"小嘴蜗","617":"敏捷虫","618":"泥巴鱼","619":"功夫鼬","620":"师父鼬","621":"赤面龙","622":"泥偶小人","623":"泥偶巨人","624":"驹刀小兵","625":"劈斩司令","626":"爆炸头水牛","627":"毛头小鹰","628":"勇士雄鹰","629":"秃鹰丫头","630":"秃鹰娜","631":"熔蚁兽","632":"铁蚁","633":"单首龙","634":"双首暴龙","635":"三首恶龙","636":"燃烧虫","637":"火神蛾","638":"勾帕路翁","639":"代拉基翁","640":"毕力吉翁","641":"龙卷云","642":"雷电云","643":"莱希拉姆","644":"捷克罗姆","645":"土地云","646":"酋雷姆","647":"凯路迪欧","648":"美洛耶塔","649":"盖诺赛克特","650":"哈力栗","651":"胖胖哈力","652":"布里卡隆","653":"火狐狸","654":"长尾火狐","655":"妖火红狐","656":"呱呱泡蛙","657":"呱头蛙","658":"甲贺忍蛙","659":"掘掘兔","660":"掘地兔","661":"小箭雀","662":"火箭雀","663":"烈箭鹰","664":"粉蝶虫","665":"粉蝶蛹","666":"彩粉蝶","667":"小狮狮","668":"火炎狮","669":"花蓓蓓","670":"花叶蒂","671":"花洁夫人","672":"坐骑小羊","673":"坐骑山羊","674":"顽皮熊猫","675":"霸道熊猫","676":"多丽米亚","677":"妙喵","678":"超能妙喵","679":"独剑鞘","680":"双剑鞘","681":"坚盾剑怪","682":"粉香香","683":"芳香精","684":"绵绵泡芙","685":"胖甜妮","686":"好啦鱿","687":"乌贼王","688":"龟脚脚","689":"龟足巨铠","690":"垃垃藻","691":"毒藻龙","692":"铁臂枪虾","693":"钢炮臂虾","694":"伞电蜥","695":"光电伞蜥","696":"宝宝暴龙","697":"怪颚龙","698":"冰雪龙","699":"冰雪巨龙","700":"仙子伊布","701":"摔角鹰人","702":"咚咚鼠","703":"小碎钻","704":"黏黏宝","705":"黏美儿","706":"黏美龙","707":"钥圈儿","708":"小木灵","709":"朽木妖","710":"南瓜精","711":"南瓜怪人","712":"冰宝","713":"冰岩怪","714":"嗡蝠","715":"音波龙","716":"哲尔尼亚斯","717":"伊裴尔塔尔","718":"基格尔德","719":"蒂安希","720":"胡帕","721":"波尔凯尼恩"},"leg":[144,145,146,150,151,243,244,245,249,250,251,377,378,379,380,381,382,383,384,385,386,480,481,482,483,484,485,486,487,488,489,490,491,492,493,494,638,639,640,641,642,643,644,645,646,647,648,649,716,717,718,719,720,721],"baby":[172,173,174,175,236,238,239,240,298,360,406,433,438,439,440,446,447,458],"prevo":{"2":1,"3":2,"5":4,"6":5,"8":7,"9":8,"11":10,"12":11,"14":13,"15":14,"17":16,"18":17,"20":19,"22":21,"24":23,"25":172,"26":25,"28":27,"30":29,"31":30,"33":32,"34":33,"35":173,"36":35,"38":37,"39":174,"40":39,"42":41,"44":43,"45":44,"47":46,"49":48,"51":50,"53":52,"55":54,"57":56,"59":58,"61":60,"62":61,"64":63,"65":64,"67":66,"68":67,"70":69,"71":70,"73":72,"75":74,"76":75,"78":77,"80":79,"82":81,"85":84,"87":86,"89":88,"91":90,"93":92,"94":93,"97":96,"99":98,"101":100,"103":102,"105":104,"106":236,"107":236,"110":109,"112":111,"113":440,"117":116,"119":118,"121":120,"122":439,"124":238,"125":239,"126":240,"130":129,"134":133,"135":133,"136":133,"139":138,"141":140,"143":446,"148":147,"149":148,"153":152,"154":153,"156":155,"157":156,"159":158,"160":159,"162":161,"164":163,"166":165,"168":167,"169":42,"171":170,"176":175,"178":177,"180":179,"181":180,"182":44,"183":298,"184":183,"185":438,"186":61,"188":187,"189":188,"192":191,"195":194,"196":133,"197":133,"199":79,"202":360,"205":204,"208":95,"210":209,"212":123,"217":216,"219":218,"221":220,"224":223,"226":458,"229":228,"230":117,"232":231,"233":137,"237":236,"242":113,"247":246,"248":247,"253":252,"254":253,"256":255,"257":256,"259":258,"260":259,"262":261,"264":263,"266":265,"267":266,"268":265,"269":268,"271":270,"272":271,"274":273,"275":274,"277":276,"279":278,"281":280,"282":281,"284":283,"286":285,"288":287,"289":288,"291":290,"292":290,"294":293,"295":294,"297":296,"301":300,"305":304,"306":305,"308":307,"310":309,"315":406,"317":316,"319":318,"321":320,"323":322,"326":325,"329":328,"330":329,"332":331,"334":333,"340":339,"342":341,"344":343,"346":345,"348":347,"350":349,"354":353,"356":355,"358":433,"362":361,"364":363,"365":364,"367":366,"368":366,"372":371,"373":372,"375":374,"376":375,"388":387,"389":388,"391":390,"392":391,"394":393,"395":394,"397":396,"398":397,"400":399,"402":401,"404":403,"405":404,"407":315,"409":408,"411":410,"413":412,"414":412,"416":415,"419":418,"421":420,"423":422,"424":190,"426":425,"428":427,"429":200,"430":198,"432":431,"435":434,"437":436,"444":443,"445":444,"448":447,"450":449,"452":451,"454":453,"457":456,"460":459,"461":215,"462":82,"463":108,"464":112,"465":114,"466":125,"467":126,"468":176,"469":193,"470":133,"471":133,"472":207,"473":221,"475":281,"476":299,"477":356,"478":361,"496":495,"497":496,"499":498,"500":499,"502":501,"503":502,"505":504,"507":506,"508":507,"510":509,"512":511,"514":513,"516":515,"518":517,"520":519,"521":520,"523":522,"525":524,"526":525,"528":527,"530":529,"533":532,"534":533,"536":535,"537":536,"541":540,"542":541,"544":543,"545":544,"547":546,"549":548,"552":551,"553":552,"555":554,"558":557,"560":559,"563":562,"565":564,"567":566,"569":568,"571":570,"573":572,"575":574,"576":575,"578":577,"579":578,"581":580,"583":582,"584":583,"586":585,"589":588,"591":590,"593":592,"596":595,"598":597,"600":599,"601":600,"603":602,"604":603,"606":605,"608":607,"609":608,"611":610,"612":611,"614":613,"617":616,"620":619,"623":622,"625":624,"628":627,"630":629,"634":633,"635":634,"637":636,"651":650,"652":651,"654":653,"655":654,"657":656,"658":657,"660":659,"662":661,"663":662,"665":664,"666":665,"668":667,"670":669,"671":670,"673":672,"675":674,"678":677,"680":679,"681":680,"683":682,"685":684,"687":686,"689":688,"691":690,"693":692,"695":694,"697":696,"699":698,"700":133,"705":704,"706":705,"709":708,"711":710,"713":712,"715":714},"evo":{"1":[2],"2":[3],"4":[5],"5":[6],"7":[8],"8":[9],"10":[11],"11":[12],"13":[14],"14":[15],"16":[17],"17":[18],"19":[20],"21":[22],"23":[24],"25":[26],"27":[28],"29":[30],"30":[31],"32":[33],"33":[34],"35":[36],"37":[38],"39":[40],"41":[42],"42":[169],"43":[44],"44":[45,182],"46":[47],"48":[49],"50":[51],"52":[53],"54":[55],"56":[57],"58":[59],"60":[61],"61":[62,186],"63":[64],"64":[65],"66":[67],"67":[68],"69":[70],"70":[71],"72":[73],"74":[75],"75":[76],"77":[78],"79":[80,199],"81":[82],"82":[462],"84":[85],"86":[87],"88":[89],"90":[91],"92":[93],"93":[94],"95":[208],"96":[97],"98":[99],"100":[101],"102":[103],"104":[105],"108":[463],"109":[110],"111":[112],"112":[464],"113":[242],"114":[465],"116":[117],"117":[230],"118":[119],"120":[121],"123":[212],"125":[466],"126":[467],"129":[130],"133":[134,135,136,196,197,470,471,700],"137":[233],"138":[139],"140":[141],"147":[148],"148":[149],"152":[153],"153":[154],"155":[156],"156":[157],"158":[159],"159":[160],"161":[162],"163":[164],"165":[166],"167":[168],"170":[171],"172":[25],"173":[35],"174":[39],"175":[176],"176":[468],"177":[178],"179":[180],"180":[181],"183":[184],"187":[188],"188":[189],"190":[424],"191":[192],"193":[469],"194":[195],"198":[430],"200":[429],"204":[205],"207":[472],"209":[210],"215":[461],"216":[217],"218":[219],"220":[221],"221":[473],"223":[224],"228":[229],"231":[232],"236":[106,107,237],"238":[124],"239":[125],"240":[126],"246":[247],"247":[248],"252":[253],"253":[254],"255":[256],"256":[257],"258":[259],"259":[260],"261":[262],"263":[264],"265":[266,268],"266":[267],"268":[269],"270":[271],"271":[272],"273":[274],"274":[275],"276":[277],"278":[279],"280":[281],"281":[282,475],"283":[284],"285":[286],"287":[288],"288":[289],"290":[291,292],"293":[294],"294":[295],"296":[297],"298":[183],"299":[476],"300":[301],"304":[305],"305":[306],"307":[308],"309":[310],"315":[407],"316":[317],"318":[319],"320":[321],"322":[323],"325":[326],"328":[329],"329":[330],"331":[332],"333":[334],"339":[340],"341":[342],"343":[344],"345":[346],"347":[348],"349":[350],"353":[354],"355":[356],"356":[477],"360":[202],"361":[362,478],"363":[364],"364":[365],"366":[367,368],"371":[372],"372":[373],"374":[375],"375":[376],"387":[388],"388":[389],"390":[391],"391":[392],"393":[394],"394":[395],"396":[397],"397":[398],"399":[400],"401":[402],"403":[404],"404":[405],"406":[315],"408":[409],"410":[411],"412":[413,414],"415":[416],"418":[419],"420":[421],"422":[423],"425":[426],"427":[428],"431":[432],"433":[358],"434":[435],"436":[437],"438":[185],"439":[122],"440":[113],"443":[444],"444":[445],"446":[143],"447":[448],"449":[450],"451":[452],"453":[454],"456":[457],"458":[226],"459":[460],"495":[496],"496":[497],"498":[499],"499":[500],"501":[502],"502":[503],"504":[505],"506":[507],"507":[508],"509":[510],"511":[512],"513":[514],"515":[516],"517":[518],"519":[520],"520":[521],"522":[523],"524":[525],"525":[526],"527":[528],"529":[530],"532":[533],"533":[534],"535":[536],"536":[537],"540":[541],"541":[542],"543":[544],"544":[545],"546":[547],"548":[549],"551":[552],"552":[553],"554":[555],"557":[558],"559":[560],"562":[563],"564":[565],"566":[567],"568":[569],"570":[571],"572":[573],"574":[575],"575":[576],"577":[578],"578":[579],"580":[581],"582":[583],"583":[584],"585":[586],"588":[589],"590":[591],"592":[593],"595":[596],"597":[598],"599":[600],"600":[601],"602":[603],"603":[604],"605":[606],"607":[608],"608":[609],"610":[611],"611":[612],"613":[614],"616":[617],"619":[620],"622":[623],"624":[625],"627":[628],"629":[630],"633":[634],"634":[635],"636":[637],"650":[651],"651":[652],"653":[654],"654":[655],"656":[657],"657":[658],"659":[660],"661":[662],"662":[663],"664":[665],"665":[666],"667":[668],"669":[670],"670":[671],"672":[673],"674":[675],"677":[678],"679":[680],"680":[681],"682":[683],"684":[685],"686":[687],"688":[689],"690":[691],"692":[693],"694":[695],"696":[697],"698":[699],"704":[705],"705":[706],"708":[709],"710":[711],"712":[713],"714":[715]},"cw":[{"a":null,"p":null,"bg":"prairie","w":["morning"],"o":false,"ad":[[165,0.06],[187,0.06]],"dr":null},{"a":null,"p":null,"bg":"prairie","w":["day"],"o":false,"ad":[[128,0.03],[203,0.05]],"dr":null},{"a":null,"p":null,"bg":"prairie","w":["night"],"o":false,"ad":[[163,0.07],[43,0.06],[228,0.05]],"dr":[16,21,10]},{"a":null,"p":null,"bg":"forest","w":["morning"],"o":false,"ad":[[10,0.06],[13,0.06],[191,0.05]],"dr":null},{"a":null,"p":null,"bg":"forest","w":["day"],"o":false,"ad":[[123,0.03],[127,0.03]],"dr":null},{"a":null,"p":null,"bg":"forest","w":["night"],"o":false,"ad":[[92,0.08],[167,0.06],[164,0.04],[198,0.03]],"dr":[10,11,13,14,16,17]},{"a":null,"p":null,"bg":"town","w":["night"],"o":false,"ad":[[52,0.06],[198,0.05],[200,0.03]],"dr":null},{"a":null,"p":null,"bg":"lake","w":["night"],"o":false,"ad":[[170,0.06],[211,0.05]],"dr":null},{"a":null,"p":null,"bg":"pier","w":["night"],"o":false,"ad":[[170,0.06],[211,0.05]],"dr":null},{"a":null,"p":null,"bg":"beach","w":["day"],"o":false,"ad":[[90,0.06]],"dr":null},{"a":null,"p":null,"bg":"beach","w":["night"],"o":false,"ad":[[120,0.06],[170,0.05]],"dr":null},{"a":null,"p":null,"bg":"mountain","w":["day"],"o":false,"ad":[[74,0.06]],"dr":null},{"a":null,"p":null,"bg":"mountain","w":["night"],"o":false,"ad":[[35,0.05],[229,0.03],[200,0.03]],"dr":null},{"a":"gsc:celadon-city-area","p":null,"bg":null,"w":["day"],"o":true,"ad":[[133,0.005]],"dr":null},{"a":"kanto-route-1-area","p":null,"bg":null,"w":["rain"],"o":true,"ad":[[7,0.05]],"dr":null}],"wxwx":{"rain":{"water":1.6,"electric":1.2,"fire":0.6},"storm":{"electric":1.8,"water":1.4,"fire":0.5},"sun":{"fire":1.6,"grass":1.3,"water":0.7},"sand":{"ground":1.6,"rock":1.6,"steel":1.4,"grass":0.7},"snow":{"ice":2,"water":1.2,"fire":0.6,"grass":0.7},"ash":{"fire":1.4,"ground":1.2,"grass":0.6,"water":0.7},"fog":{"ghost":1.8,"psychic":1.3,"flying":0.6},"blizzard":{"ice":2.6,"water":1.1,"fire":0.25,"grass":0.5,"bug":0.5},"breeze":{"flying":1.5,"dragon":1.2},"gale":{"flying":1.8,"dragon":1.2,"bug":0.6}},"ty":{"1":["grass","poison"],"2":["grass","poison"],"3":["grass","poison"],"4":["fire"],"5":["fire"],"6":["fire","flying"],"7":["water"],"8":["water"],"9":["water"],"10":["bug"],"11":["bug"],"12":["bug","flying"],"13":["bug","poison"],"14":["bug","poison"],"15":["bug","poison"],"16":["normal","flying"],"17":["normal","flying"],"18":["normal","flying"],"19":["normal"],"20":["normal"],"21":["normal","flying"],"22":["normal","flying"],"23":["poison"],"24":["poison"],"25":["electric"],"26":["electric"],"27":["ground"],"28":["ground"],"29":["poison"],"30":["poison"],"31":["poison","ground"],"32":["poison"],"33":["poison"],"34":["poison","ground"],"35":["fairy"],"36":["fairy"],"37":["fire"],"38":["fire"],"39":["normal","fairy"],"40":["normal","fairy"],"41":["poison","flying"],"42":["poison","flying"],"43":["grass","poison"],"44":["grass","poison"],"45":["grass","poison"],"46":["bug","grass"],"47":["bug","grass"],"48":["bug","poison"],"49":["bug","poison"],"50":["ground"],"51":["ground"],"52":["normal"],"53":["normal"],"54":["water"],"55":["water"],"56":["fighting"],"57":["fighting"],"58":["fire"],"59":["fire"],"60":["water"],"61":["water"],"62":["water","fighting"],"63":["psychic"],"64":["psychic"],"65":["psychic"],"66":["fighting"],"67":["fighting"],"68":["fighting"],"69":["grass","poison"],"70":["grass","poison"],"71":["grass","poison"],"72":["water","poison"],"73":["water","poison"],"74":["rock","ground"],"75":["rock","ground"],"76":["rock","ground"],"77":["fire"],"78":["fire"],"79":["water","psychic"],"80":["water","psychic"],"81":["electric","steel"],"82":["electric","steel"],"83":["normal","flying"],"84":["normal","flying"],"85":["normal","flying"],"86":["water"],"87":["water","ice"],"88":["poison"],"89":["poison"],"90":["water"],"91":["water","ice"],"92":["ghost","poison"],"93":["ghost","poison"],"94":["ghost","poison"],"95":["rock","ground"],"96":["psychic"],"97":["psychic"],"98":["water"],"99":["water"],"100":["electric"],"101":["electric"],"102":["grass","psychic"],"103":["grass","psychic"],"104":["ground"],"105":["ground"],"106":["fighting"],"107":["fighting"],"108":["normal"],"109":["poison"],"110":["poison"],"111":["ground","rock"],"112":["ground","rock"],"113":["normal"],"114":["grass"],"115":["normal"],"116":["water"],"117":["water"],"118":["water"],"119":["water"],"120":["water"],"121":["water","psychic"],"122":["psychic","fairy"],"123":["bug","flying"],"124":["ice","psychic"],"125":["electric"],"126":["fire"],"127":["bug"],"128":["normal"],"129":["water"],"130":["water","flying"],"131":["water","ice"],"132":["normal"],"133":["normal"],"134":["water"],"135":["electric"],"136":["fire"],"137":["normal"],"138":["rock","water"],"139":["rock","water"],"140":["rock","water"],"141":["rock","water"],"142":["rock","flying"],"143":["normal"],"144":["ice","flying"],"145":["electric","flying"],"146":["fire","flying"],"147":["dragon"],"148":["dragon"],"149":["dragon","flying"],"150":["psychic"],"151":["psychic"],"152":["grass"],"153":["grass"],"154":["grass"],"155":["fire"],"156":["fire"],"157":["fire"],"158":["water"],"159":["water"],"160":["water"],"161":["normal"],"162":["normal"],"163":["normal","flying"],"164":["normal","flying"],"165":["bug","flying"],"166":["bug","flying"],"167":["bug","poison"],"168":["bug","poison"],"169":["poison","flying"],"170":["water","electric"],"171":["water","electric"],"172":["electric"],"173":["fairy"],"174":["normal","fairy"],"175":["fairy"],"176":["fairy","flying"],"177":["psychic","flying"],"178":["psychic","flying"],"179":["electric"],"180":["electric"],"181":["electric"],"182":["grass"],"183":["water","fairy"],"184":["water","fairy"],"185":["rock"],"186":["water"],"187":["grass","flying"],"188":["grass","flying"],"189":["grass","flying"],"190":["normal"],"191":["grass"],"192":["grass"],"193":["bug","flying"],"194":["water","ground"],"195":["water","ground"],"196":["psychic"],"197":["dark"],"198":["dark","flying"],"199":["water","psychic"],"200":["ghost"],"201":["psychic"],"202":["psychic"],"203":["normal","psychic"],"204":["bug"],"205":["bug","steel"],"206":["normal"],"207":["ground","flying"],"208":["steel","ground"],"209":["fairy"],"210":["fairy"],"211":["water","poison"],"212":["bug","steel"],"213":["bug","rock"],"214":["bug","fighting"],"215":["dark","ice"],"216":["normal"],"217":["normal"],"218":["fire"],"219":["fire","rock"],"220":["ice","ground"],"221":["ice","ground"],"222":["water","rock"],"223":["water"],"224":["water"],"225":["ice","flying"],"226":["water","flying"],"227":["steel","flying"],"228":["dark","fire"],"229":["dark","fire"],"230":["water","dragon"],"231":["ground"],"232":["ground"],"233":["normal"],"234":["normal"],"235":["normal"],"236":["fighting"],"237":["fighting"],"238":["ice","psychic"],"239":["electric"],"240":["fire"],"241":["normal"],"242":["normal"],"243":["electric"],"244":["fire"],"245":["water"],"246":["rock","ground"],"247":["rock","ground"],"248":["rock","dark"],"249":["psychic","flying"],"250":["fire","flying"],"251":["psychic","grass"],"252":["grass"],"253":["grass"],"254":["grass"],"255":["fire"],"256":["fire","fighting"],"257":["fire","fighting"],"258":["water"],"259":["water","ground"],"260":["water","ground"],"261":["dark"],"262":["dark"],"263":["normal"],"264":["normal"],"265":["bug"],"266":["bug"],"267":["bug","flying"],"268":["bug"],"269":["bug","poison"],"270":["water","grass"],"271":["water","grass"],"272":["water","grass"],"273":["grass"],"274":["grass","dark"],"275":["grass","dark"],"276":["normal","flying"],"277":["normal","flying"],"278":["water","flying"],"279":["water","flying"],"280":["psychic","fairy"],"281":["psychic","fairy"],"282":["psychic","fairy"],"283":["bug","water"],"284":["bug","flying"],"285":["grass"],"286":["grass","fighting"],"287":["normal"],"288":["normal"],"289":["normal"],"290":["bug","ground"],"291":["bug","flying"],"292":["bug","ghost"],"293":["normal"],"294":["normal"],"295":["normal"],"296":["fighting"],"297":["fighting"],"298":["normal","fairy"],"299":["rock"],"300":["normal"],"301":["normal"],"302":["dark","ghost"],"303":["steel","fairy"],"304":["steel","rock"],"305":["steel","rock"],"306":["steel","rock"],"307":["fighting","psychic"],"308":["fighting","psychic"],"309":["electric"],"310":["electric"],"311":["electric"],"312":["electric"],"313":["bug"],"314":["bug"],"315":["grass","poison"],"316":["poison"],"317":["poison"],"318":["water","dark"],"319":["water","dark"],"320":["water"],"321":["water"],"322":["fire","ground"],"323":["fire","ground"],"324":["fire"],"325":["psychic"],"326":["psychic"],"327":["normal"],"328":["ground"],"329":["ground","dragon"],"330":["ground","dragon"],"331":["grass"],"332":["grass","dark"],"333":["normal","flying"],"334":["dragon","flying"],"335":["normal"],"336":["poison"],"337":["rock","psychic"],"338":["rock","psychic"],"339":["water","ground"],"340":["water","ground"],"341":["water"],"342":["water","dark"],"343":["ground","psychic"],"344":["ground","psychic"],"345":["rock","grass"],"346":["rock","grass"],"347":["rock","bug"],"348":["rock","bug"],"349":["water"],"350":["water"],"351":["normal"],"352":["normal"],"353":["ghost"],"354":["ghost"],"355":["ghost"],"356":["ghost"],"357":["grass","flying"],"358":["psychic"],"359":["dark"],"360":["psychic"],"361":["ice"],"362":["ice"],"363":["ice","water"],"364":["ice","water"],"365":["ice","water"],"366":["water"],"367":["water"],"368":["water"],"369":["water","rock"],"370":["water"],"371":["dragon"],"372":["dragon"],"373":["dragon","flying"],"374":["steel","psychic"],"375":["steel","psychic"],"376":["steel","psychic"],"377":["rock"],"378":["ice"],"379":["steel"],"380":["dragon","psychic"],"381":["dragon","psychic"],"382":["water"],"383":["ground"],"384":["dragon","flying"],"385":["steel","psychic"],"386":["psychic"],"387":["grass"],"388":["grass"],"389":["grass","ground"],"390":["fire"],"391":["fire","fighting"],"392":["fire","fighting"],"393":["water"],"394":["water"],"395":["water","steel"],"396":["normal","flying"],"397":["normal","flying"],"398":["normal","flying"],"399":["normal"],"400":["normal","water"],"401":["bug"],"402":["bug"],"403":["electric"],"404":["electric"],"405":["electric"],"406":["grass","poison"],"407":["grass","poison"],"408":["rock"],"409":["rock"],"410":["rock","steel"],"411":["rock","steel"],"412":["bug"],"413":["bug","grass"],"414":["bug","flying"],"415":["bug","flying"],"416":["bug","flying"],"417":["electric"],"418":["water"],"419":["water"],"420":["grass"],"421":["grass"],"422":["water"],"423":["water","ground"],"424":["normal"],"425":["ghost","flying"],"426":["ghost","flying"],"427":["normal"],"428":["normal"],"429":["ghost"],"430":["dark","flying"],"431":["normal"],"432":["normal"],"433":["psychic"],"434":["poison","dark"],"435":["poison","dark"],"436":["steel","psychic"],"437":["steel","psychic"],"438":["rock"],"439":["psychic","fairy"],"440":["normal"],"441":["normal","flying"],"442":["ghost","dark"],"443":["dragon","ground"],"444":["dragon","ground"],"445":["dragon","ground"],"446":["normal"],"447":["fighting"],"448":["fighting","steel"],"449":["ground"],"450":["ground"],"451":["poison","bug"],"452":["poison","dark"],"453":["poison","fighting"],"454":["poison","fighting"],"455":["grass"],"456":["water"],"457":["water"],"458":["water","flying"],"459":["grass","ice"],"460":["grass","ice"],"461":["dark","ice"],"462":["electric","steel"],"463":["normal"],"464":["ground","rock"],"465":["grass"],"466":["electric"],"467":["fire"],"468":["fairy","flying"],"469":["bug","flying"],"470":["grass"],"471":["ice"],"472":["ground","flying"],"473":["ice","ground"],"474":["normal"],"475":["psychic","fighting"],"476":["rock","steel"],"477":["ghost"],"478":["ice","ghost"],"479":["electric","ghost"],"480":["psychic"],"481":["psychic"],"482":["psychic"],"483":["steel","dragon"],"484":["water","dragon"],"485":["fire","steel"],"486":["normal"],"487":["ghost","dragon"],"488":["psychic"],"489":["water"],"490":["water"],"491":["dark"],"492":["grass"],"493":["normal"],"494":["psychic","fire"],"495":["grass"],"496":["grass"],"497":["grass"],"498":["fire"],"499":["fire","fighting"],"500":["fire","fighting"],"501":["water"],"502":["water"],"503":["water"],"504":["normal"],"505":["normal"],"506":["normal"],"507":["normal"],"508":["normal"],"509":["dark"],"510":["dark"],"511":["grass"],"512":["grass"],"513":["fire"],"514":["fire"],"515":["water"],"516":["water"],"517":["psychic"],"518":["psychic"],"519":["normal","flying"],"520":["normal","flying"],"521":["normal","flying"],"522":["electric"],"523":["electric"],"524":["rock"],"525":["rock"],"526":["rock"],"527":["psychic","flying"],"528":["psychic","flying"],"529":["ground"],"530":["ground","steel"],"531":["normal"],"532":["fighting"],"533":["fighting"],"534":["fighting"],"535":["water"],"536":["water","ground"],"537":["water","ground"],"538":["fighting"],"539":["fighting"],"540":["bug","grass"],"541":["bug","grass"],"542":["bug","grass"],"543":["bug","poison"],"544":["bug","poison"],"545":["bug","poison"],"546":["grass","fairy"],"547":["grass","fairy"],"548":["grass"],"549":["grass"],"550":["water"],"551":["ground","dark"],"552":["ground","dark"],"553":["ground","dark"],"554":["fire"],"555":["fire"],"556":["grass"],"557":["bug","rock"],"558":["bug","rock"],"559":["dark","fighting"],"560":["dark","fighting"],"561":["psychic","flying"],"562":["ghost"],"563":["ghost"],"564":["water","rock"],"565":["water","rock"],"566":["rock","flying"],"567":["rock","flying"],"568":["poison"],"569":["poison"],"570":["dark"],"571":["dark"],"572":["normal"],"573":["normal"],"574":["psychic"],"575":["psychic"],"576":["psychic"],"577":["psychic"],"578":["psychic"],"579":["psychic"],"580":["water","flying"],"581":["water","flying"],"582":["ice"],"583":["ice"],"584":["ice"],"585":["normal","grass"],"586":["normal","grass"],"587":["electric","flying"],"588":["bug"],"589":["bug","steel"],"590":["grass","poison"],"591":["grass","poison"],"592":["water","ghost"],"593":["water","ghost"],"594":["water"],"595":["bug","electric"],"596":["bug","electric"],"597":["grass","steel"],"598":["grass","steel"],"599":["steel"],"600":["steel"],"601":["steel"],"602":["electric"],"603":["electric"],"604":["electric"],"605":["psychic"],"606":["psychic"],"607":["ghost","fire"],"608":["ghost","fire"],"609":["ghost","fire"],"610":["dragon"],"611":["dragon"],"612":["dragon"],"613":["ice"],"614":["ice"],"615":["ice"],"616":["bug"],"617":["bug"],"618":["ground","electric"],"619":["fighting"],"620":["fighting"],"621":["dragon"],"622":["ground","ghost"],"623":["ground","ghost"],"624":["dark","steel"],"625":["dark","steel"],"626":["normal"],"627":["normal","flying"],"628":["normal","flying"],"629":["dark","flying"],"630":["dark","flying"],"631":["fire"],"632":["bug","steel"],"633":["dark","dragon"],"634":["dark","dragon"],"635":["dark","dragon"],"636":["bug","fire"],"637":["bug","fire"],"638":["steel","fighting"],"639":["rock","fighting"],"640":["grass","fighting"],"641":["flying"],"642":["electric","flying"],"643":["dragon","fire"],"644":["dragon","electric"],"645":["ground","flying"],"646":["dragon","ice"],"647":["water","fighting"],"648":["normal","psychic"],"649":["bug","steel"],"650":["grass"],"651":["grass"],"652":["grass","fighting"],"653":["fire"],"654":["fire"],"655":["fire","psychic"],"656":["water"],"657":["water"],"658":["water","dark"],"659":["normal"],"660":["normal","ground"],"661":["normal","flying"],"662":["fire","flying"],"663":["fire","flying"],"664":["bug"],"665":["bug"],"666":["bug","flying"],"667":["fire","normal"],"668":["fire","normal"],"669":["fairy"],"670":["fairy"],"671":["fairy"],"672":["grass"],"673":["grass"],"674":["fighting"],"675":["fighting","dark"],"676":["normal"],"677":["psychic"],"678":["psychic"],"679":["steel","ghost"],"680":["steel","ghost"],"681":["steel","ghost"],"682":["fairy"],"683":["fairy"],"684":["fairy"],"685":["fairy"],"686":["dark","psychic"],"687":["dark","psychic"],"688":["rock","water"],"689":["rock","water"],"690":["poison","water"],"691":["poison","dragon"],"692":["water"],"693":["water"],"694":["electric","normal"],"695":["electric","normal"],"696":["rock","dragon"],"697":["rock","dragon"],"698":["rock","ice"],"699":["rock","ice"],"700":["fairy"],"701":["fighting","flying"],"702":["electric","fairy"],"703":["rock","fairy"],"704":["dragon"],"705":["dragon"],"706":["dragon"],"707":["steel","fairy"],"708":["ghost","grass"],"709":["ghost","grass"],"710":["ghost","grass"],"711":["ghost","grass"],"712":["ice"],"713":["ice"],"714":["flying","dragon"],"715":["flying","dragon"],"716":["fairy"],"717":["dark","flying"],"718":["dragon","ground"],"719":["rock","fairy"],"720":["psychic","ghost"],"721":["fire","water"]},"off":0,"drop":0.2};
window.PC_CATCH = window.PC_CATCH || {};
window.PC_CATCH.prevoLevel = {"2":16,"3":32,"5":16,"6":36,"8":16,"9":36,"11":7,"12":10,"14":7,"15":10,"17":18,"18":36,"20":20,"22":20,"24":22,"28":22,"30":16,"33":16,"42":22,"44":21,"47":24,"49":31,"51":26,"53":28,"55":33,"57":28,"61":25,"64":16,"67":28,"70":21,"73":30,"75":25,"78":40,"80":37,"82":30,"85":31,"87":34,"89":38,"93":25,"97":26,"99":28,"101":30,"105":28,"106":20,"107":20,"110":35,"112":42,"117":32,"119":33,"122":18,"124":30,"125":30,"126":30,"130":20,"139":40,"141":40,"148":30,"149":55,"153":16,"154":32,"156":14,"157":36,"159":18,"160":30,"162":15,"164":20,"166":18,"168":22,"171":27,"178":25,"180":15,"181":30,"184":18,"185":17,"188":18,"189":27,"195":20,"202":15,"205":31,"210":23,"217":30,"219":38,"221":33,"224":25,"226":1,"229":24,"232":25,"237":20,"247":30,"248":55,"253":16,"254":36,"256":16,"257":36,"259":16,"260":36,"262":18,"264":20,"266":7,"267":10,"268":7,"269":10,"271":14,"274":14,"277":22,"279":25,"281":20,"282":30,"284":22,"286":23,"288":18,"289":36,"291":20,"294":20,"295":40,"297":24,"305":32,"306":42,"308":37,"310":26,"317":26,"319":30,"321":40,"323":33,"326":32,"329":35,"330":45,"332":32,"334":35,"340":30,"342":30,"344":36,"346":40,"348":40,"354":37,"356":37,"362":42,"364":32,"365":44,"372":30,"373":50,"375":20,"376":45,"388":18,"389":32,"391":14,"392":36,"394":16,"395":36,"397":14,"398":34,"400":15,"402":10,"404":15,"405":30,"409":30,"411":30,"413":20,"414":20,"416":21,"419":26,"421":25,"423":30,"424":32,"426":28,"432":38,"435":34,"437":33,"444":24,"445":48,"450":34,"452":40,"454":37,"457":31,"460":40,"463":33,"465":33,"469":33,"473":40,"496":17,"497":36,"499":17,"500":36,"502":17,"503":36,"505":20,"507":16,"508":32,"510":20,"520":21,"521":32,"523":27,"525":25,"530":31,"533":25,"536":25,"537":36,"541":20,"544":22,"545":30,"552":29,"553":40,"555":35,"558":34,"560":39,"563":34,"565":37,"567":37,"569":36,"571":30,"575":32,"576":41,"578":32,"579":41,"581":35,"583":35,"584":47,"586":34,"589":1,"591":39,"593":40,"596":36,"598":40,"600":38,"601":49,"603":39,"606":42,"608":41,"611":38,"612":48,"614":37,"617":1,"620":50,"623":43,"625":52,"628":54,"630":54,"634":50,"635":64,"637":59,"651":16,"652":36,"654":16,"655":36,"657":16,"658":36,"660":20,"662":17,"663":35,"665":9,"666":12,"668":35,"670":19,"673":32,"675":32,"678":25,"680":35,"687":30,"689":39,"691":48,"693":37,"697":39,"699":39,"705":40,"706":50,"713":37,"715":48};

window.PC_CATCH = window.PC_CATCH || {};
window.PC_CATCH.habitats = {"Route 29|gsc:johto-route-29-area":{"base":{"16":30,"19":15,"102":3,"161":30,"165":8,"204":5},"night":{"16":0,"19":25,"155":4,"161":0,"163":30,"165":0,"167":8},"rain":{"60":6},"storm":{"60":10}},"Routes 30-31|gsc:johto-route-30-area+gsc:johto-route-31-area":{"base":{"10":20,"13":20,"16":20,"69":8,"129":4,"152":5,"204":5,"206":3},"night":{"10":0,"13":0,"16":0,"19":20,"69":0,"152":0,"163":20,"167":15},"rain":{"60":10,"129":8,"158":5},"storm":{"60":8,"129":7}},"Tour Chétiflor|gsc:sprout-tower-2f+gsc:sprout-tower-3f":{"base":{"19":50,"92":50}},"Route 32|gsc:johto-route-32-area":{"base":{"19":10,"23":20,"69":15,"72":12,"129":4,"179":15,"187":6,"211":2},"night":{"19":25,"41":4,"69":0,"163":18,"187":0,"194":12},"rain":{"72":20,"194":10,"211":3},"storm":{"25":5,"179":25,"194":8}},"Ruines d'Alpha|species":{"base":{"177":30,"201":4,"235":8,"20101":3,"20102":3,"20103":2.5,"20104":2,"20105":2,"20106":1.5,"20107":1.5,"20108":1,"20109":1,"20110":2,"20111":1.5,"20112":1.5,"20113":1,"20114":1},"night":{"20110":0,"20111":0,"20112":0,"20113":0,"20114":0,"20115":3,"20116":2,"20117":2,"20118":1.5,"20119":1},"rain":{"20120":3,"20121":2,"20122":1.5,"20123":1},"storm":{"20120":3,"20121":2,"20122":1.5,"20123":1,"20124":2,"20125":1.5,"20126":0.8,"20127":0.5}},"Caves Jumelles|gsc:union-cave-1f+gsc:union-cave-b1f":{"base":{"27":12,"41":18,"74":22,"95":4,"118":5,"131":1,"194":20,"195":6}},"Route 33|gsc:johto-route-33-area":{"base":{"19":15,"21":15,"23":25,"187":25,"190":5,"214":4},"night":{"19":35,"21":0,"41":20,"163":10,"187":0,"214":0},"rain":{"54":6,"60":8},"storm":{"60":6,"179":8}},"Puits Ramoloss|gsc:slowpoke-well-1f+gsc:slowpoke-well-b1f":{"base":{"41":22,"79":50,"80":1.5,"118":8,"129":6}},"Bois aux Chênes|gsc:ilex-forest-area":{"base":{"10":22,"13":22,"46":12,"54":15,"129":3,"152":5,"204":5},"night":{"10":0,"13":0,"41":6,"43":18,"92":4,"152":0,"163":12,"167":6},"rain":{"54":25,"55":2,"60":8,"129":6},"storm":{"54":20,"60":6}},"Route 34|gsc:johto-route-34-area":{"base":{"19":20,"63":8,"72":15,"98":6,"102":6,"132":6,"204":5},"night":{"19":30,"96":25,"120":4,"163":15},"rain":{"72":25,"98":10,"129":6,"222":5},"storm":{"72":22,"98":8,"222":5}},"Route 35|gsc:johto-route-35-area":{"base":{"29":20,"32":20,"54":15,"63":5,"132":4,"165":5,"193":3},"night":{"96":15,"163":12,"165":0,"167":4,"193":0},"rain":{"54":25,"60":8,"129":6,"158":3},"storm":{"54":20,"60":7}},"Parc Naturel|gsc:national-park-area":{"base":{"10":14,"11":4,"12":2,"13":14,"14":4,"15":2,"46":8,"123":5,"127":5,"165":12,"191":8,"193":3},"night":{"10":0,"11":0,"12":0,"13":0,"14":0,"15":0,"46":12,"48":14,"49":3,"163":8,"165":0,"167":14,"191":0},"rain":{"54":6,"193":6},"storm":{"25":4,"54":5}},"Route 36|gsc:johto-route-36-area":{"base":{"16":12,"29":22,"32":22,"58":6,"204":4,"234":5},"night":{"16":0,"37":6,"58":0,"163":18,"167":5},"rain":{"58":2,"60":5},"storm":{"58":0,"60":5}},"Route 37|gsc:johto-route-37-area":{"base":{"16":25,"17":4,"58":8,"204":5,"234":25},"night":{"16":0,"17":0,"37":8,"58":0,"163":30,"167":20,"168":4},"rain":{"54":5,"58":2},"storm":{"58":0,"179":6}},"Tour Cendrée|gsc:burned-tower-1f+gsc:burned-tower-b1f":{"base":{"19":35,"41":10,"109":35,"126":4,"218":8}},"Route 38|gsc:johto-route-38-area":{"base":{"19":22,"81":10,"83":5,"102":10,"128":6,"209":5,"241":8},"night":{"19":30,"20":12,"52":25,"83":0,"128":0,"163":18,"209":0},"rain":{"81":14},"storm":{"81":18,"100":10}},"Route 39|gsc:johto-route-39-area":{"base":{"19":22,"81":10,"83":5,"128":6,"241":10},"night":{"19":30,"20":12,"52":25,"83":0,"128":0,"163":18},"rain":{"81":14},"storm":{"81":20,"100":10}},"Routes 40-41|gsc:johto-sea-route-40-area+gsc:johto-sea-route-41-area":{"base":{"72":45,"73":5,"90":5,"98":6,"129":10,"170":5,"222":4,"226":3},"night":{"120":6,"170":12,"211":5,"222":0},"rain":{"90":8,"98":10,"226":4},"storm":{"170":12,"171":4}},"Îles Tourbillon|gsc:whirl-islands-1f+gsc:whirl-islands-b1f+gsc:whirl-islands-b2f+gsc:whirl-islands-b3f":{"base":{"41":20,"72":10,"86":6,"98":30,"99":2,"116":12,"117":2}},"Phare d'Oliville|species":{"base":{"72":15,"81":25,"82":5,"98":15,"164":8,"179":20}},"Route 42|gsc:johto-route-42-area":{"base":{"21":20,"22":3,"56":20,"74":10,"118":15,"179":12,"190":3,"214":3},"night":{"21":0,"22":0,"41":15,"214":0},"rain":{"60":8,"118":22},"storm":{"179":22,"180":4},"snow":{"215":5,"220":8}},"Mont Creuset|gsc:mt-mortar-1f+gsc:mt-mortar-b1f+gsc:mt-mortar-lower-cave+gsc:mt-mortar-upper-cave":{"base":{"19":8,"41":18,"66":20,"67":4,"74":20,"118":12,"119":3,"183":2}},"Route 43|gsc:johto-route-43-area":{"base":{"129":15,"162":10,"179":8,"180":15,"203":20},"night":{"48":6,"49":3,"162":0,"163":15,"164":6,"203":0},"rain":{"60":8,"129":25},"storm":{"179":15,"180":20}},"Lac Colère|gsc:lake-of-rage-area":{"base":{"102":4,"129":40,"130":15,"204":5},"night":{"48":6,"163":12},"rain":{"60":8,"129":55,"130":20},"storm":{"130":25}},"Repaire Rocket|gsc:team-rocket-hq-area":{"base":{"74":24.3,"100":24.3,"101":24.3,"109":24.3}},"Repaire Rocket B2|gsc:team-rocket-hq-area":{"base":{"74":24.3,"100":24.3,"101":24.3,"109":24.3}},"Doublonville|species":{"base":{"19":25,"20":5,"81":12,"88":12,"100":10,"109":12},"night":{"19":30,"52":15,"198":8},"rain":{"88":18}},"Sous-sol|species":{"base":{"19":20,"52":15,"53":3,"88":12,"100":10,"228":5}},"Tour Radio|species":{"base":{"19":20,"88":12,"89":3,"109":15,"110":3,"198":6,"228":6}},"Route 44|gsc:johto-route-44-area":{"base":{"21":12,"69":12,"70":15,"108":4,"114":18,"152":0.5,"223":3},"night":{"21":0,"43":15,"44":4,"69":0,"70":0,"152":0,"164":8},"rain":{"60":15,"61":3,"223":6},"storm":{"60":12,"179":6},"snow":{"215":5,"220":8}},"Route de Glace|gsc:ice-path-1f+gsc:ice-path-b1f+gsc:ice-path-b2f+gsc:ice-path-b3f":{"base":{"41":15.6,"42":31.3,"124":3.5,"220":31.3,"225":15.6}},"Routes 45-46|gsc:johto-route-45-area+gsc:johto-route-46-area":{"base":{"21":15,"74":25,"75":4,"207":6,"216":5,"227":3,"231":6},"night":{"19":12,"21":0,"39":8},"rain":{"60":6,"129":15},"storm":{"60":5,"179":5},"snow":{"215":5,"220":8}},"Antre du Dragon|gsc:dragons-den-area":{"base":{"129":36.8,"148":1.8}},"Route 26|gsc:kanto-route-26-area":{"base":{"27":12,"28":4,"72":15,"74":8,"77":10,"84":15,"85":3},"night":{"19":15,"20":6,"77":0,"84":0,"85":0,"163":8},"rain":{"72":25,"77":3,"90":6,"170":6},"storm":{"170":8,"171":3},"snow":{"215":5,"220":8}},"Route 27|gsc:kanto-route-27-area":{"base":{"23":15,"24":5,"72":15,"74":6,"77":5,"84":15,"90":4},"night":{"77":0,"84":0,"163":8,"194":8,"195":6},"rain":{"72":25,"90":8,"170":6},"storm":{"170":8,"171":3},"snow":{"215":5,"220":8}},"Route Victoire|gsc:kanto-victory-road-1-1f+gsc:kanto-victory-road-1-2f+gsc:kanto-victory-road-1-3f":{"base":{"42":18,"74":8,"75":22,"95":6,"111":5,"217":10,"232":10}},"Route 1|kanto-route-1-area":{"base":{"16":55,"19":45},"night":{"16":0,"19":70},"rain":{"7":6}},"Route 2|kanto-route-2-south-towards-viridian-city":{"base":{"10":15,"13":15,"16":35,"19":30,"50":5},"night":{"10":0,"13":0,"16":0,"19":45,"43":8},"storm":{"25":4}},"Forêt de Jade|viridian-forest-area":{"base":{"1":5,"10":25,"11":15,"13":25,"14":15,"25":5},"night":{"1":0,"10":0,"11":0,"13":0,"14":0,"43":8,"48":8},"storm":{"25":14}},"Route 3|kanto-route-3-area":{"base":{"16":25,"21":35,"27":10,"39":15,"74":10},"night":{"4":4,"16":0,"21":0,"35":8,"39":30}},"Mont Sélénite|mt-moon-1f+mt-moon-b1f+mt-moon-b2f":{"base":{"35":7.1,"41":42.9,"46":17.9,"74":32.1}},"Route 4|kanto-route-4-area":{"base":{"19":25,"21":35,"23":20,"27":20},"night":{"19":40,"21":0,"43":8},"rain":{"60":6}},"Pont Pépite|kanto-route-24-area+kanto-route-25-area":{"base":{"10":10,"11":6,"13":10,"14":6,"16":12,"54":4,"63":8,"69":12,"118":6,"129":8},"night":{"10":0,"11":0,"13":0,"14":0,"16":0,"43":22,"48":6,"63":12,"69":0},"rain":{"7":5,"54":10,"60":14},"storm":{"54":8,"60":12}},"Route 5|kanto-route-5-area":{"base":{"16":30,"56":15,"63":5,"69":25},"night":{"16":0,"43":30,"52":25,"63":8,"69":0},"rain":{"60":6}},"Route 6|kanto-route-6-area":{"base":{"16":30,"56":12,"69":25,"129":10},"night":{"16":0,"43":25,"52":20,"69":0},"rain":{"54":8,"60":12,"90":4,"98":5},"storm":{"54":6,"60":10}},"Océane|kanto-route-6-area":{"base":{"54":10,"72":30,"90":10,"98":15,"118":10,"129":25}},"Route 11|kanto-route-11-area":{"base":{"21":25,"23":20,"27":20,"118":6,"129":10},"night":{"21":0,"96":25,"104":5},"rain":{"60":12,"90":5,"98":8},"storm":{"60":10,"98":6}},"Grotte Taupiqueur|digletts-cave-area":{"base":{"50":83.3,"51":16.7}},"Route 9|kanto-route-9-area":{"base":{"19":25,"21":30,"23":15,"27":15,"74":10},"night":{"4":4,"19":40,"21":0,"35":6},"storm":{"25":4,"100":10},"rain":{"100":4}},"Route 10|kanto-route-10-area":{"base":{"21":25,"23":12,"27":12,"74":8,"100":20,"118":6,"129":10},"night":{"21":0,"35":6,"92":6},"storm":{"81":8,"100":35},"rain":{"60":12,"61":4,"79":6},"snow":{"23":4,"27":4}},"Grotte|rock-tunnel-b1f+rock-tunnel-b2f":{"base":{"41":40.4,"66":20.2,"74":30.3,"95":9.1}},"Route 8|kanto-route-8-area":{"base":{"16":20,"23":12,"27":12,"56":16,"58":10,"69":16},"night":{"16":0,"37":5,"43":22,"52":28,"58":0,"69":0,"88":5,"92":6},"rain":{"58":1,"88":5}},"Route 7|kanto-route-7-area":{"base":{"16":22,"23":8,"27":8,"56":16,"58":10,"69":16},"night":{"16":0,"37":4,"43":22,"52":28,"58":0,"69":0,"88":5,"92":3},"rain":{"58":1,"88":5}},"Tour Pokémon|pokemon-tower-3f+pokemon-tower-4f+pokemon-tower-5f+pokemon-tower-6f+pokemon-tower-7f":{"base":{"92":66.2,"93":17.2,"104":16.6,"105":3},"lv":{"105":3}},"Route 12-13|kanto-route-12-area+kanto-route-13-area":{"base":{"16":20,"69":18,"70":4,"72":6,"98":4,"118":6,"129":10,"132":4},"night":{"16":0,"43":25,"44":6,"48":20,"69":0,"70":0,"92":6},"rain":{"54":8,"60":12,"72":10,"98":8},"storm":{"60":10,"72":12}},"Route 14-15|kanto-route-14-area+kanto-route-15-area":{"base":{"16":22,"17":6,"69":22,"70":6,"128":3,"132":15},"night":{"16":0,"17":0,"43":30,"44":8,"48":20,"49":4,"69":0,"70":0,"92":3,"128":0},"rain":{"60":6}},"Parc Safari|kanto-safari-zone-middle+kanto-safari-zone-area-1-east+kanto-safari-zone-area-2-north+kanto-safari-zone-area-3-west":{"base":{"29":12,"30":6,"32":12,"33":6,"46":5,"47":2,"84":8,"102":8,"111":8,"113":1,"115":1,"118":5,"123":4,"127":4,"128":2,"129":8,"147":1},"night":{"48":10,"49":4,"84":0,"92":5,"123":1,"127":1,"128":0},"rain":{"54":6,"60":10,"79":6,"98":4,"147":3},"storm":{"60":8,"147":4}},"Piste Cyclable|kanto-route-16-area+kanto-route-17-area+kanto-route-18-area":{"base":{"19":8,"20":10,"21":25,"22":6,"72":6,"84":15,"98":3,"118":6,"129":12},"night":{"19":15,"20":25,"21":0,"22":0,"84":0},"rain":{"60":10,"72":12,"90":5,"98":8},"storm":{"72":12}},"Repaire Rocket|kanto-route-7-area+kanto-route-8-area":{"base":{"19":25,"20":8,"23":20,"52":15,"88":12,"109":20}},"Routes 7-8|kanto-route-7-area+kanto-route-8-area":{"base":{"16":22,"23":8,"27":8,"56":16,"58":10,"69":16,"128":3},"night":{"16":0,"37":4,"43":22,"52":28,"58":0,"69":0,"88":5,"92":4,"128":0},"rain":{"58":1,"88":5}},"Sylphe SARL|saffron-city-silph-co-7f":{"base":{"16":13.4,"19":1.5,"20":3.4,"21":10.1,"22":2.3,"23":5,"27":5,"37":5,"43":2,"52":5.9,"56":11.7,"58":5,"69":6.7,"72":1.3,"84":5,"88":1.4,"89":4.2,"98":0.9,"118":2.5,"129":5}},"Routes 19-20|kanto-sea-route-19-area+kanto-sea-route-20-area":{"base":{"72":25,"118":12,"129":25},"night":{"120":15},"rain":{"9":0.3,"90":12,"116":12,"117":1},"storm":{"72":35,"73":3}},"Centrale|kanto-power-plant-area":{"base":{"25":10.1,"26":2.7,"81":13.4,"82":3.4,"100":67.2,"125":2.7}},"Îles Écume|seafoam-islands-1f+seafoam-islands-b1f+seafoam-islands-b2f+seafoam-islands-b3f+seafoam-islands-b4f":{"base":{"41":8,"42":2,"54":16,"55":1.5,"79":16,"80":1.5,"86":18,"87":3,"98":14,"99":1.5,"131":2}},"Manoir Pokémon|pokemon-mansion-1f+pokemon-mansion-2f+pokemon-mansion-3f+pokemon-mansion-b1f":{"base":{"4":0.2,"6":0.2,"37":16,"58":16,"77":11.1,"88":19.7,"89":6.9,"109":19.7,"110":6.9,"126":3.4}},"Route 21|kanto-sea-route-21-area":{"base":{"16":18,"17":8,"19":10,"20":6,"72":15,"90":5,"114":6,"116":5,"118":8,"129":15},"night":{"16":0,"17":0,"19":25,"20":15,"120":10},"rain":{"72":20,"90":8},"storm":{"72":22}},"Route 22|kanto-route-22-area":{"base":{"19":30,"21":15,"29":20,"32":20,"128":3,"129":8},"night":{"19":45,"21":0,"43":6,"128":0},"rain":{"54":6,"60":14}},"Route 23|kanto-route-23-area":{"base":{"21":12,"22":10,"23":10,"24":6,"27":10,"28":6,"74":8,"118":6,"129":10,"132":10},"night":{"21":0,"22":0,"35":6},"rain":{"60":12,"79":6,"80":3,"98":4,"99":3,"116":4,"117":2,"119":4},"storm":{"60":10,"79":4},"snow":{"74":4}},"Route Victoire|kanto-victory-road-2-1f+kanto-victory-road-2-2f+kanto-victory-road-2-3f":{"base":{"41":18.1,"42":6,"48":2,"49":2,"66":24.1,"67":5.2,"74":24.1,"75":4.4,"95":12,"104":0.2,"105":1.8}},"Salle 1|seafoam-islands-1f+seafoam-islands-b1f+seafoam-islands-b2f+seafoam-islands-b3f+seafoam-islands-b4f":{"base":{"41":1.5,"42":1.5,"54":11.9,"55":0.9,"60":2.2,"79":11.9,"80":0.9,"86":11.9,"87":0.7,"90":12.2,"98":10.4,"99":0.7,"116":11.5,"117":0.7,"118":2.2,"120":14.2,"129":4.5}},"Salle 2|seafoam-islands-1f+seafoam-islands-b1f+seafoam-islands-b2f+seafoam-islands-b3f+seafoam-islands-b4f":{"base":{"41":1.5,"42":1.5,"54":11.9,"55":0.9,"60":2.2,"79":11.9,"80":0.9,"86":11.9,"87":0.7,"90":12.2,"98":10.4,"99":0.7,"116":11.5,"117":0.7,"118":2.2,"120":14.2,"129":4.5}},"Salle 3|seafoam-islands-1f+seafoam-islands-b1f+seafoam-islands-b2f+seafoam-islands-b3f+seafoam-islands-b4f":{"base":{"41":1.5,"42":1.5,"54":11.9,"55":0.9,"60":2.2,"79":11.9,"80":0.9,"86":11.9,"87":0.7,"90":12.2,"98":10.4,"99":0.7,"116":11.5,"117":0.7,"118":2.2,"120":14.2,"129":4.5}},"Salle 1|digletts-cave-area+kanto-victory-road-2-1f+kanto-victory-road-2-2f+kanto-victory-road-2-3f":{"base":{"41":16.5,"42":5.5,"48":1.8,"49":1.8,"50":7.3,"51":1.5,"66":22,"67":4.8,"74":22,"75":4,"95":11,"104":0.2,"105":1.6}},"Salle 2|digletts-cave-area+kanto-victory-road-2-1f+kanto-victory-road-2-2f+kanto-victory-road-2-3f":{"base":{"41":16.5,"42":5.5,"48":1.8,"49":1.8,"50":7.3,"51":1.5,"66":22,"67":4.8,"74":22,"75":4,"95":11,"104":0.2,"105":1.6}},"Salle 3|digletts-cave-area+kanto-victory-road-2-1f+kanto-victory-road-2-2f+kanto-victory-road-2-3f":{"base":{"41":16.5,"42":5.5,"48":1.8,"49":1.8,"50":7.3,"51":1.5,"66":22,"67":4.8,"74":22,"75":4,"95":11,"104":0.2,"105":1.6}},"Salle 1|pokemon-tower-3f+pokemon-tower-4f+pokemon-tower-5f+pokemon-tower-6f+pokemon-tower-7f+pokemon-mansion-1f+pokemon-mansion-b1f":{"base":{"37":7.4,"58":7.4,"77":7.4,"88":11.8,"89":4.1,"92":29.6,"93":7.7,"104":7.4,"109":11.8,"110":4.1,"126":1.2}},"Salle 2|pokemon-tower-3f+pokemon-tower-4f+pokemon-tower-5f+pokemon-tower-6f+pokemon-tower-7f+pokemon-mansion-1f+pokemon-mansion-b1f":{"base":{"37":7.4,"58":7.4,"77":7.4,"88":11.8,"89":4.1,"92":29.6,"93":7.7,"104":7.4,"109":11.8,"110":4.1,"126":1.2}},"Salle 3|pokemon-tower-3f+pokemon-tower-4f+pokemon-tower-5f+pokemon-tower-6f+pokemon-tower-7f+pokemon-mansion-1f+pokemon-mansion-b1f":{"base":{"37":7.4,"58":7.4,"77":7.4,"88":11.8,"89":4.1,"92":29.6,"93":7.7,"104":7.4,"109":11.8,"110":4.1,"126":1.2}},"Salle 1|kanto-safari-zone-middle+kanto-safari-zone-area-1-east+kanto-safari-zone-area-2-north+kanto-safari-zone-area-3-west+kanto-sea-route-19-area+kanto-sea-route-20-area":{"base":{"7":0.2,"9":0.2,"29":11.3,"30":5.6,"32":11.3,"33":5.6,"46":4.2,"47":1.4,"48":1.3,"49":0.4,"54":1.4,"60":6.4,"72":2.8,"79":2.1,"84":5.6,"90":0.7,"98":1.4,"102":5.6,"111":5.6,"113":0.7,"115":0.7,"116":0.7,"118":6.4,"120":1.1,"123":0.7,"127":0.7,"128":0.7,"129":12.7,"147":2.1}},"Salle 2|kanto-safari-zone-middle+kanto-safari-zone-area-1-east+kanto-safari-zone-area-2-north+kanto-safari-zone-area-3-west+kanto-sea-route-19-area+kanto-sea-route-20-area":{"base":{"7":0.2,"9":0.2,"29":11.3,"30":5.6,"32":11.3,"33":5.6,"46":4.2,"47":1.4,"48":1.3,"49":0.4,"54":1.4,"60":6.4,"72":2.8,"79":2.1,"84":5.6,"90":0.7,"98":1.4,"102":5.6,"111":5.6,"113":0.7,"115":0.7,"116":0.7,"118":6.4,"120":1.1,"123":0.7,"127":0.7,"128":0.7,"129":12.7,"147":2.1}},"Salle 3|kanto-safari-zone-middle+kanto-safari-zone-area-1-east+kanto-safari-zone-area-2-north+kanto-safari-zone-area-3-west+kanto-sea-route-19-area+kanto-sea-route-20-area":{"base":{"7":0.2,"9":0.2,"29":11.3,"30":5.6,"32":11.3,"33":5.6,"46":4.2,"47":1.4,"48":1.3,"49":0.4,"54":1.4,"60":6.4,"72":2.8,"79":2.1,"84":5.6,"90":0.7,"98":1.4,"102":5.6,"111":5.6,"113":0.7,"115":0.7,"116":0.7,"118":6.4,"120":1.1,"123":0.7,"127":0.7,"128":0.7,"129":12.7,"147":2.1}},"Salle 1|kanto-route-22-area+kanto-route-23-area+kanto-victory-road-2-3f":{"base":{"19":3.8,"21":6.4,"22":3.2,"23":6.4,"24":1.6,"27":6.4,"28":1.6,"29":6.4,"32":6.4,"41":4.8,"42":1.6,"48":1.6,"49":1.6,"60":4.8,"66":6.4,"67":1.3,"74":6.4,"75":1.6,"79":0.6,"80":0.6,"95":3.2,"98":0.4,"99":0.4,"116":0.6,"117":0.6,"118":4.8,"119":0.8,"129":9.6,"132":6.4}},"Salle 2|kanto-route-22-area+kanto-route-23-area+kanto-victory-road-2-3f":{"base":{"19":3.8,"21":6.4,"22":3.2,"23":6.4,"24":1.6,"27":6.4,"28":1.6,"29":6.4,"32":6.4,"41":4.8,"42":1.6,"48":1.6,"49":1.6,"60":4.8,"66":6.4,"67":1.3,"74":6.4,"75":1.6,"79":0.6,"80":0.6,"95":3.2,"98":0.4,"99":0.4,"116":0.6,"117":0.6,"118":4.8,"119":0.8,"129":9.6,"132":6.4}},"Salle 3|kanto-route-22-area+kanto-route-23-area+kanto-victory-road-2-3f":{"base":{"19":3.8,"21":6.4,"22":3.2,"23":6.4,"24":1.6,"27":6.4,"28":1.6,"29":6.4,"32":6.4,"41":4.8,"42":1.6,"48":1.6,"49":1.6,"60":4.8,"66":6.4,"67":1.3,"74":6.4,"75":1.6,"79":0.6,"80":0.6,"95":3.2,"98":0.4,"99":0.4,"116":0.6,"117":0.6,"118":4.8,"119":0.8,"129":9.6,"132":6.4}},"k2:Route 22":{"base":{"19":25,"21":18,"29":15,"32":15,"77":4,"84":5,"129":8,"154":0.5,"182":3},"night":{"19":40,"21":0,"43":8,"84":0,"154":0,"182":0},"rain":{"54":6,"60":14}},"k2:Route 28":{"base":{"77":22,"78":5,"84":6,"114":20,"216":15,"231":10},"night":{"77":12,"84":0,"215":10,"216":0,"217":15},"rain":{"60":12,"61":3},"snow":{"77":0,"78":0,"215":15}},"k2:Mont Argenté":{"base":{"42":6,"55":8,"75":10,"95":15,"195":10,"215":6,"246":1.5}},"k2:Sommet":{"base":{"55":10,"75":10,"95":8,"195":8,"215":20,"246":1},"night":{"200":12},"snow":{"55":0,"215":35}},"Route 101|rse:hoenn-route-101-area":{"base":{"252":5,"261":25,"263":35,"265":30},"night":{"252":0,"261":45,"265":0}},"Routes 102-103|rse:hoenn-route-102-area+rse:hoenn-route-103-area":{"base":{"129":4,"183":6,"261":18,"263":25,"265":15,"270":10,"273":10,"278":10,"280":1.5},"night":{"255":4,"261":30,"265":0,"273":0,"278":0},"rain":{"183":10,"270":16,"283":6},"storm":{"183":9,"283":5},"sun":{"273":16}},"Route 104|rse:hoenn-route-104-area":{"base":{"129":6,"183":8,"261":10,"263":15,"265":10,"276":8,"278":30,"279":2},"night":{"261":25,"265":0,"276":0,"278":0,"279":0},"rain":{"183":14,"258":5,"279":6},"storm":{"183":12,"258":4}},"Bois Clémenti|rse:petalburg-woods-area":{"base":{"261":20,"263":20,"265":25,"276":8,"285":15,"287":6},"night":{"261":30,"265":0,"276":0,"285":22},"rain":{"285":25}},"Route 116|rse:hoenn-route-116-area":{"base":{"39":5,"63":6,"261":20,"263":25,"276":12,"290":10,"293":15,"300":5},"night":{"63":10,"261":30,"276":0,"300":0}},"Tunnel Mérazon|rse:rusturf-tunnel-area":{"base":{"74":20,"293":80}},"Routes 105-106|rse:hoenn-route-105-area+rse:hoenn-route-106-area":{"base":{"72":35,"129":12,"278":25,"279":4,"320":12},"night":{"72":45,"278":0,"279":0},"rain":{"279":8,"320":20},"storm":{"320":18}},"Grotte Granite|rse:granite-cave-1f+rse:granite-cave-1fsmall-room+rse:granite-cave-b1f+rse:granite-cave-b2f":{"base":{"41":30,"63":14,"74":8,"296":18,"299":4,"302":4,"303":4,"304":18}},"Routes 107-108|rse:hoenn-route-107-area+rse:hoenn-route-108-area":{"base":{"72":35,"129":12,"278":25,"279":4,"320":12},"night":{"72":45,"278":0,"279":0},"rain":{"279":8,"320":20},"storm":{"320":18}},"Épave|rse:abandoned-ship-area":{"base":{"72":70,"129":30}},"Route 109|rse:hoenn-route-109-area":{"base":{"72":20,"129":10,"278":30,"279":5,"320":10,"341":15},"night":{"278":0,"279":0,"341":25},"rain":{"279":9,"320":18},"storm":{"320":15},"sun":{"341":22}},"Route 110|rse:hoenn-route-110-area":{"base":{"72":8,"129":5,"261":12,"263":15,"278":12,"309":15,"311":6,"312":6,"316":10},"night":{"43":15,"261":20,"278":0},"rain":{"72":14},"storm":{"309":25,"311":15,"312":15}},"Route 117|rse:hoenn-route-117-area":{"base":{"118":8,"129":5,"183":15,"261":12,"263":15,"315":12,"341":6},"night":{"43":15,"313":10,"314":10,"315":0},"rain":{"183":24,"283":6},"storm":{"283":5},"sun":{"315":20}},"Route 112|rse:hoenn-route-112-area":{"base":{"66":20,"74":10,"183":15,"322":40},"rain":{"183":25},"sun":{"322":55}},"Chemin Ardent|rse:fiery-path-area":{"base":{"37":10,"66":10,"88":15,"109":15,"255":3,"322":25,"324":20}},"Route 113|rse:hoenn-route-113-area":{"base":{"27":20,"74":10,"227":8,"327":35},"night":{"37":8},"sun":{"27":26,"37":6},"ash":{"324":6,"327":45}},"Sentier Sinuroc|rse:jagged-pass-area":{"base":{"66":20,"74":10,"322":35,"325":20},"sun":{"322":50}},"Route 114|rse:hoenn-route-114-area":{"base":{"74":8,"129":5,"183":10,"270":12,"273":12,"333":15,"335":8,"336":8,"339":6},"night":{"333":0,"335":0},"day":{"336":0},"rain":{"270":18,"283":5,"339":9},"storm":{"283":4},"sun":{"273":18}},"Chutes Météore|rse:meteor-falls-area+rse:meteor-falls-b1f":{"base":{"41":30,"118":6,"129":8,"337":8,"338":8,"339":6,"371":1.5},"night":{"338":0},"day":{"337":0},"rain":{"339":10}},"Désert de la Route 111|rse:hoenn-route-111-area":{"base":{"27":20,"74":10,"328":18,"331":12,"343":15},"night":{"331":0,"343":22},"sand":{"74":16,"328":28,"343":22},"sun":{"331":20}},"Route 118|rse:hoenn-route-118-area":{"base":{"72":10,"129":8,"263":15,"278":20,"309":15,"318":8},"night":{"261":15,"278":0},"rain":{"318":14},"storm":{"309":25}},"Route 119|rse:hoenn-route-119-area":{"base":{"72":8,"129":6,"252":3,"263":20,"278":8,"318":6,"352":3,"357":4},"night":{"43":15,"252":0,"278":0,"357":0},"rain":{"72":12,"283":6},"storm":{"283":5},"sun":{"357":8}},"Route 120|rse:hoenn-route-120-area":{"base":{"118":6,"129":5,"183":15,"254":0.5,"261":15,"263":15,"339":5,"352":3},"night":{"43":12,"254":0,"261":22},"rain":{"183":22,"258":3},"storm":{"258":3,"359":6}},"Route 121|rse:hoenn-route-121-area":{"base":{"72":8,"129":5,"203":6,"261":15,"263":15,"278":12,"320":4},"night":{"43":12,"44":6,"203":0,"278":0,"353":10,"355":10},"rain":{"320":8}},"Parc Safari|rse:hoenn-safari-zone-se+rse:hoenn-safari-zone-sw+rse:hoenn-safari-zone-neacro-bike-area+rse:hoenn-safari-zone-nwmach-bike-area":{"base":{"25":4,"54":12,"74":5,"84":18,"111":10,"127":3,"177":15,"202":3,"203":12,"214":3},"night":{"43":15,"44":8,"84":0,"127":0,"214":0},"rain":{"54":20},"storm":{"25":10},"sun":{"214":6}},"Mont Mémoria|rse:mt-pyre-1f+rse:mt-pyre-2f+rse:mt-pyre-3f+rse:mt-pyre-4f+rse:mt-pyre-5f+rse:mt-pyre-6f":{"base":{"37":15,"307":15,"353":35,"355":35}},"Sommet du Mont Mémoria|rse:mt-pyre-outside+rse:mt-pyre-summit":{"base":{"37":15,"74":10,"278":15,"307":30,"358":1},"night":{"278":0,"353":20,"355":20},"snow":{"361":6},"fog":{"278":0,"353":15,"355":15,"358":3}},"Planque Aqua|rse:team-aqua-hideout-area":{"base":{"81":40,"100":60}},"Route 124|rse:hoenn-route-124-area":{"base":{"72":35,"129":12,"278":25,"279":4,"318":8,"320":12},"night":{"72":45,"170":8,"278":0,"279":0},"rain":{"279":8,"320":20},"storm":{"320":18}},"Route 125|rse:hoenn-route-125-area":{"base":{"72":30,"129":10,"278":25,"279":4,"318":6,"320":10,"341":10},"night":{"120":6,"170":8,"278":0,"279":0},"rain":{"279":8,"320":18},"storm":{"320":15}},"Grotte Tréfonds|rse:shoal-cave-high-tide+rse:shoal-cave-low-tide":{"base":{"41":40,"72":12,"129":6,"320":7,"363":35}},"Salle de glace|rse:shoal-cave-b1f+rse:shoal-cave-b2f+rse:shoal-cave-b3f":{"base":{"41":25,"361":35,"363":40}},"Planque Magma|rse:magma-hideout-area":{"base":{"74":50,"322":10,"324":40}},"Route 128|rse:hoenn-route-128-area":{"base":{"72":30,"116":5,"129":10,"278":20,"279":3,"320":10,"370":15},"night":{"170":8,"278":0,"279":0},"rain":{"320":18,"370":20},"storm":{"320":15}},"Fonds marins|rse:hoenn-route-124-underwater+rse:hoenn-route-126-underwater":{"base":{"170":30,"366":60,"369":4}},"Caverne Fondmer|rse:seafloor-cavern-area":{"base":{"41":40,"72":35,"129":13,"320":8}},"Route 126|rse:hoenn-route-126-area":{"base":{"72":35,"129":12,"278":25,"279":4,"318":8,"320":12},"night":{"72":45,"170":8,"278":0,"279":0},"rain":{"279":8,"320":20},"storm":{"320":18}},"Grotte Origine|rse:cave-of-origin-entrance+rse:cave-of-origin-1f+rse:cave-of-origin-b1f+rse:cave-of-origin-b2f+rse:cave-of-origin-b3f+rse:cave-of-origin-b4f":{"base":{"41":50,"302":20,"303":20}},"Route 127|rse:hoenn-route-127-area":{"base":{"72":35,"129":12,"278":25,"279":4,"318":8,"320":12},"night":{"72":45,"170":8,"278":0,"279":0},"rain":{"258":2,"260":0.5,"279":8,"320":20},"storm":{"320":18}},"Éternara|rse:ever-grande-city-area":{"base":{"72":30,"116":5,"129":10,"278":20,"279":3,"320":10,"370":15},"night":{"170":6,"278":0,"279":0},"rain":{"320":18},"storm":{"320":15}},"Route Victoire|rse:hoenn-victory-road-1f+rse:hoenn-victory-road-b1f+rse:hoenn-victory-road-b2f":{"base":{"41":25,"74":8,"118":3,"257":0.5,"293":8,"296":12,"302":8,"303":8,"304":10,"307":8,"339":5}},"Route 123|rse:hoenn-route-123-area":{"base":{"72":5,"129":5,"203":8,"261":15,"263":20,"278":10,"352":3},"night":{"43":12,"44":6,"203":0,"278":0,"353":10,"355":10},"sun":{"315":10}},"Route 122|rse:hoenn-route-122-area":{"base":{"72":35,"129":12,"278":25,"279":4,"318":8,"320":12},"night":{"72":45,"278":0,"279":0},"rain":{"279":8,"320":20},"storm":{"320":18}},"Routes 129-131|rse:hoenn-route-129-area+rse:hoenn-route-130-area+rse:hoenn-route-131-area":{"base":{"72":30,"129":10,"278":20,"279":4,"318":8,"320":15},"night":{"170":8,"278":0,"279":0},"rain":{"279":8,"320":24},"storm":{"320":20}},"Routes 132-134|rse:hoenn-route-132-area+rse:hoenn-route-133-area+rse:hoenn-route-134-area":{"base":{"72":30,"116":10,"129":8,"278":20,"279":4,"318":6,"320":10},"night":{"170":8,"278":0,"279":0},"rain":{"116":15,"320":16},"storm":{"320":14}},"Tour Mirage|rse:mirage-tower-area":{"base":{"27":50,"328":50},"sand":{"328":60}},"New Lavandia|rse:new-mauville-entrance+rse:new-mauville-area":{"base":{"81":45,"100":55}},"Route 201|dppt:sinnoh-route-201-area":{"base":{"387":5,"396":40,"399":40},"night":{"387":0,"390":5,"396":0,"401":30}},"Lac Vérité|dppt:lake-verity-before-galactic-intervention":{"base":{"54":25,"118":8,"129":12,"396":25,"399":25},"night":{"396":0,"401":15},"rain":{"54":35,"393":6},"storm":{"54":30,"393":5}},"Route 202|dppt:sinnoh-route-202-area":{"base":{"387":4,"396":20,"399":35,"403":30},"night":{"387":0,"396":0,"401":25},"rain":{"393":5},"storm":{"393":4,"403":45}},"Route 203|dppt:sinnoh-route-203-area":{"base":{"54":10,"63":8,"118":5,"129":5,"396":25,"399":15,"403":20},"night":{"41":12,"390":4,"396":0,"401":12},"rain":{"54":18,"393":4},"storm":{"54":15,"403":30}},"Entrée de Charbourg|dppt:oreburgh-gate-1f":{"base":{"41":35,"54":30,"74":35}},"Mine de Charbourg|dppt:oreburgh-mine-1f+dppt:oreburgh-mine-b1f":{"base":{"41":30,"74":55,"95":12}},"Route 204|dppt:sinnoh-route-204-south-towards-jubilife-city+dppt:sinnoh-route-204-north-towards-floaroma-town":{"base":{"54":8,"118":4,"129":5,"265":12,"315":12,"387":3,"396":22,"399":20,"403":10},"night":{"41":15,"265":0,"387":0,"390":3,"396":0,"401":15},"rain":{"54":16},"storm":{"403":20}},"Pré de Floraville|dppt:floaroma-meadow-area":{"base":{"265":18,"267":2,"315":22,"396":15,"399":10,"417":12,"427":12},"night":{"265":0,"267":0,"268":10,"269":3,"396":0,"401":15},"storm":{"403":8,"417":22}},"Route 205 (sud)|dppt:sinnoh-route-205-south-towards-floaroma-town":{"base":{"72":8,"278":12,"399":15,"417":8,"418":20,"422":28},"night":{"278":0,"401":12},"rain":{"129":8,"279":5,"422":38,"423":4,"456":10},"storm":{"417":16}},"Les Éoliennes|dppt:valley-windworks-area":{"base":{"72":6,"278":6,"399":12,"403":18,"417":18,"418":15,"422":25},"night":{"278":0,"425":6},"rain":{"129":6,"418":22,"422":35,"423":4,"456":8},"storm":{"403":30,"417":30,"425":10,"47904":5},"quest:rotom-fan":{"47904":1}},"Forêt Vestigion|dppt:eterna-forest-area":{"base":{"265":28,"266":8,"267":1.5,"268":12,"315":14,"399":10,"427":15},"night":{"92":6,"163":10,"198":8,"200":8,"265":0,"267":0,"269":3,"401":10},"rain":{"315":18}},"Vieux Château|dppt:old-chateau-entrance+dppt:old-chateau-dining-room+dppt:old-chateau-2f":{"base":{"92":80,"93":8},"night":{"92":60,"93":10,"200":20,"355":15,"479":5},"quest:rotom-tv":{"479":1}},"Route 205 (est)|dppt:sinnoh-route-205-east-towards-eterna-city":{"base":{"54":15,"129":4,"265":10,"268":6,"315":12,"339":5,"399":15,"417":5,"418":15,"422":10},"night":{"163":10,"265":0,"401":10},"rain":{"54":22,"339":9,"418":20,"422":16},"storm":{"417":12}},"Route 206|dppt:sinnoh-route-206-area":{"base":{"66":12,"74":25,"77":18,"207":12,"402":10,"436":6},"night":{"41":15,"77":10,"434":22},"rain":{"77":6},"storm":{"77":5},"sun":{"77":28},"snow":{"77":6}},"Grotte Revêche|dppt:wayward-cave-1f+dppt:wayward-cave-b1f":{"base":{"41":28,"74":28,"95":12,"436":25,"443":1.5}},"Route 207|dppt:sinnoh-route-207-area":{"base":{"66":35,"74":40,"77":18},"night":{"41":20,"401":15},"rain":{"77":7},"storm":{"77":6},"sun":{"77":28},"snow":{"77":7}},"Mont Couronné|dppt:mt-coronet-1f-route-207+dppt:mt-coronet-b1f":{"base":{"35":8,"41":25,"66":10,"74":10,"75":6,"129":4,"299":4,"307":12,"339":4,"358":2,"436":12}},"Route 208|dppt:sinnoh-route-208-area":{"base":{"54":20,"66":8,"129":4,"280":8,"307":8,"315":15,"339":4,"399":12,"400":10},"night":{"41":12},"rain":{"54":30,"118":6,"339":8,"400":16},"sun":{"315":20}},"Square Paisible|species":{"base":{"25":15,"35":15,"54":20,"417":20,"427":25},"night":{"35":25,"425":8}},"Route 209|dppt:sinnoh-route-209-area":{"base":{"54":12,"113":1.5,"118":4,"129":4,"185":4,"280":8,"315":15,"396":15,"397":6,"400":12},"night":{"41":12,"92":12,"280":4,"355":12,"396":0,"397":0,"442":1},"rain":{"54":20,"118":8,"400":18},"sun":{"315":20},"quest:spiritomb":{"442":1}},"Tour Perdue|dppt:lost-tower-1f+dppt:lost-tower-2f+dppt:lost-tower-3f+dppt:lost-tower-4f+dppt:lost-tower-5f":{"base":{"41":25,"42":4,"92":30,"198":10,"200":12,"355":18}},"Ruines de Bonville|dppt:solaceon-ruins-1f+dppt:solaceon-ruins-2f+dppt:solaceon-ruins-b1f-a+dppt:solaceon-ruins-b2f-a+dppt:solaceon-ruins-b3f-a+dppt:solaceon-ruins-b4f-a+dppt:solaceon-ruins-b5f":{"base":{"41":15,"63":6,"201":4,"436":30,"20101":3,"20102":3,"20103":2.5,"20104":2,"20105":2,"20106":1.5,"20107":1.5,"20108":1,"20109":1,"20110":2,"20111":1.5,"20112":1.5,"20113":1,"20114":1},"night":{"41":25,"20110":0,"20111":0,"20112":0,"20113":0,"20114":0,"20115":3,"20116":2,"20117":2,"20118":1.5,"20119":1},"day":{"20126":0,"20127":0},"rain":{"20120":3,"20121":2,"20122":1.5,"20123":1},"storm":{"20124":2,"20125":1.5,"20126":0.5,"20127":0.5}},"Route 210 (sud)|dppt:sinnoh-route-210-south-towards-solaceon-town":{"base":{"74":18,"77":18,"113":1.5,"122":3,"123":5,"315":12,"397":15,"402":10},"night":{"163":15,"164":6,"397":0},"rain":{"77":6},"storm":{"77":5},"sun":{"77":28,"315":16}},"Route 215|dppt:sinnoh-route-215-area":{"base":{"63":8,"74":18,"77":15,"108":8,"123":6,"183":15,"397":15,"402":8},"night":{"41":12,"397":0},"rain":{"54":10,"77":4,"183":28,"194":8,"397":8},"fog":{"63":12,"64":5,"397":6}},"Route 214|dppt:sinnoh-route-214-area":{"base":{"54":10,"74":15,"75":10,"77":12,"111":8,"118":4,"129":4,"185":8,"203":12,"402":6},"night":{"41":10,"203":6,"228":15,"434":15},"rain":{"54":18,"77":4},"sun":{"77":20,"111":12}},"Tunnel du Ruinemaniac|dppt:ruin-maniac-cave-0-9-different-unown-caught":{"base":{"41":20,"74":60,"449":15}},"Rive du Lac Courage|dppt:valor-lakefront-area":{"base":{"74":15,"75":6,"203":20,"228":8,"397":12,"400":18,"402":8},"night":{"228":16,"397":0,"402":12},"rain":{"54":10,"400":26},"storm":{"400":22},"sun":{"228":12}},"Route 213|dppt:sinnoh-route-213-area":{"base":{"72":12,"223":4,"278":20,"279":4,"418":15,"419":5,"441":8,"42201":15},"night":{"72":18,"278":0,"279":0,"441":0},"rain":{"129":6,"223":10,"279":8,"42301":4,"47902":5},"storm":{"72":16,"47902":5},"sun":{"441":12},"quest:rotom-wash":{"47902":1}},"Grand Marais|dppt:great-marsh-area-1+dppt:great-marsh-area-2+dppt:great-marsh-area-3+dppt:great-marsh-area-4+dppt:great-marsh-area-5+dppt:great-marsh-area-6":{"base":{"54":7,"79":3,"114":4,"183":12,"193":5,"194":20,"195":5,"400":8,"453":10,"454":2,"455":6,"42301":2.5},"night":{"163":10,"164":5,"193":0,"451":12,"452":3},"rain":{"129":6,"183":16,"194":30,"339":6,"453":14,"42301":4},"fog":{"54":10,"79":6}},"Route 212 (sud)|dppt:sinnoh-route-212-east-towards-pastoria-city":{"base":{"72":4,"194":22,"195":8,"223":3,"315":8,"339":3,"400":10,"402":6,"418":8,"453":5,"42201":20},"night":{"163":8,"402":12},"rain":{"129":5,"194":30,"453":10,"42201":28,"42301":4},"fog":{"54":6}},"Jardin Trophée|dppt:trophy-garden-area":{"base":{"315":28,"396":10,"397":18,"402":14,"417":10,"427":12},"night":{"163":10,"396":0,"397":0,"402":22},"storm":{"417":18},"day":{"47905":5},"quest:rotom-mow":{"47905":1}},"Route 212 (nord)|dppt:sinnoh-route-212-north-towards-hearthome-city":{"base":{"54":12,"118":4,"129":4,"183":14,"280":8,"281":4,"315":18,"396":14,"397":8,"402":6},"night":{"280":0,"396":0,"397":0,"402":14},"rain":{"54":20,"118":8,"183":22,"194":8},"sun":{"315":22}},"Route 210 (nord)|dppt:sinnoh-route-210-west-towards-celestic-town":{"base":{"54":15,"66":10,"67":4,"123":6,"129":3,"307":12,"333":20,"339":3,"400":12},"night":{"92":8,"163":12,"164":6,"200":10,"355":10},"rain":{"54":22,"339":6,"400":16},"fog":{"54":20,"92":6,"200":8,"307":16,"333":12,"355":8}},"Route 211|dppt:sinnoh-route-211-east-towards-celestic-town+dppt:sinnoh-route-211-west-towards-eterna-city":{"base":{"66":10,"67":5,"74":10,"75":12,"77":10,"307":22,"358":2,"399":10,"436":6},"night":{"41":15,"77":0,"163":10,"164":6},"rain":{"77":6},"storm":{"77":5},"sun":{"77":20},"snow":{"77":4}},"Mont Couronné (Route 211)|dppt:mt-coronet-1f-route-211":{"base":{"41":11.8,"66":11.8,"74":23.5,"299":5.9,"307":23.5,"436":23.5}},"Route 218|dppt:sinnoh-route-218-area":{"base":{"72":8,"122":8,"129":4,"278":18,"419":12,"422":18,"423":10,"431":10,"441":6,"456":4},"night":{"72":16,"278":0,"431":0,"441":0},"rain":{"129":6,"279":6,"423":14,"456":10,"457":4},"storm":{"72":14}},"Rivage de l'Île de Fer|dppt:iron-island-area":{"base":{"72":30,"73":2.5,"90":5.7,"129":9,"130":6,"211":2.3,"278":30,"279":2.5,"456":6,"457":6},"night":{"90":0},"rain":{"72":48,"73":4,"90":9.1,"129":14.4,"130":9.6,"211":3.6,"278":48,"279":4,"456":9.6,"457":9.6},"storm":{"72":42,"73":3.5,"90":7.9,"129":12.6,"130":8.4,"211":3.2,"278":42,"279":3.5,"456":8.4,"457":8.4},"sun":{"72":21,"73":1.8,"90":4,"129":6.3,"130":4.2,"211":1.6,"278":21,"279":1.8,"456":4.2,"457":4.2}},"Île de Fer|dppt:iron-island-1f+dppt:iron-island-b1f-left+dppt:iron-island-b2f-left+dppt:iron-island-b3f":{"base":{"41":5,"42":15,"74":12,"75":30,"95":20,"208":10}},"Lac Courage asséché|dppt:lake-valor-area":{"base":{"54":22,"55":8,"118":6,"129":20,"358":3,"397":12,"400":15},"night":{"164":12,"397":0},"rain":{"54":30,"55":12,"400":20},"storm":{"54":26,"55":10}},"Lac Vérité|dppt:lake-verity-after-galactic-intervention":{"base":{"54":22,"118":8,"129":12,"396":25,"399":22},"night":{"164":8,"396":0,"401":14},"rain":{"54":32,"55":5,"118":12},"storm":{"54":28}},"Mont Couronné (Route 216)|dppt:mt-coronet-1f-route-216":{"base":{"35":10.5,"41":5.3,"42":5.3,"66":5.3,"67":5.3,"74":10.5,"75":10.5,"299":5.3,"307":21.1,"436":21.1}},"Route 216|dppt:sinnoh-route-216-area":{"base":{"67":10,"75":4,"215":28,"307":15,"459":28},"night":{"41":12,"164":10,"361":15},"snow":{"67":6,"215":35,"307":8,"459":40},"blizzard":{"215":30,"361":15,"459":40,"460":6}},"Route 217|dppt:sinnoh-route-217-area":{"base":{"67":6,"215":22,"220":22,"307":8,"308":10,"459":22},"night":{"41":10,"164":8,"307":0,"361":15},"snow":{"67":3,"215":28,"220":28,"307":4,"361":10,"459":30,"478":1.5},"blizzard":{"215":26,"220":22,"361":18,"459":30,"460":8,"478":2.5,"47903":5},"day":{"47903":0},"quest:rotom-frost":{"47903":1}},"Rive du Lac Savoir|dppt:acuity-lakefront-area":{"base":{"66":5.2,"67":5.2,"74":5.7,"215":21,"220":21,"307":10.5,"308":10.5,"459":21},"night":{"35":5.8,"41":10.5,"74":0,"163":5.2,"164":5.2,"200":3.5,"307":5.2,"308":5.2,"361":10.5},"snow":{"74":8.7,"215":41.9,"220":41.9,"459":29.4},"blizzard":{"74":10.1,"215":54.5,"220":54.5,"459":27.3}},"Lac Savoir|dppt:lake-acuity-area":{"base":{"54":22,"55":5,"118":5,"129":6,"215":15,"358":2,"400":10,"459":15},"night":{"164":10,"361":12},"snow":{"54":15,"215":20,"361":10,"459":22,"478":1.5},"blizzard":{"215":22,"361":18,"459":26,"460":6,"478":2.5}},"Mont Couronné|dppt:mt-coronet-2f+dppt:mt-coronet-3f+dppt:mt-coronet-4f+dppt:mt-coronet-5f+dppt:mt-coronet-6f":{"base":{"35":10,"41":5,"42":12,"67":10,"75":16,"299":6,"308":10,"358":4,"436":3,"437":18}},"Mont Couronné enneigé|dppt:mt-coronet-exterior-snowfall+dppt:mt-coronet-exterior-blizzard":{"base":{"67":12,"299":8,"308":12,"358":4,"437":3,"459":25,"460":12},"night":{"35":8,"42":12,"164":10,"359":2},"snow":{"459":35,"460":20},"blizzard":{"361":12,"459":35,"460":22},"fog":{"308":16,"359":4}},"Source Adieu|dppt:sendoff-spring-area":{"base":{"54":21,"55":21,"74":7,"75":7,"118":4.2,"119":4.2,"129":6.3,"130":4.2,"355":0.3,"356":0.3,"358":3.5,"396":3.5,"397":3.5,"399":7,"400":7},"night":{"41":3.5,"42":3.5,"163":3.5,"164":3.5,"211":6,"355":3.5,"356":3.5},"rain":{"54":33.6,"55":33.6,"118":6.7,"119":6.7,"129":10.1,"130":6.7,"400":11.2},"storm":{"54":29.4,"55":29.4,"118":5.9,"119":5.9,"129":8.8,"130":5.9,"400":9.8},"sun":{"54":14.7,"55":14.7,"118":2.9,"119":2.9,"129":4.4,"130":2.9,"400":4.9}},"Route 219|dppt:sinnoh-route-219-area":{"base":{"72":35.9,"73":3,"90":5.7,"129":10.8,"130":7.2,"278":18,"279":2.4,"366":2.7,"456":7.2,"457":7.2},"night":{"90":0,"170":4.7},"rain":{"72":57.5,"73":4.8,"90":9.1,"129":17.3,"130":11.5,"278":28.8,"279":3.8,"366":4.3,"456":11.5,"457":11.5},"storm":{"72":50.3,"73":4.2,"90":7.9,"129":15.1,"130":10.1,"278":25.2,"279":3.4,"366":3.8,"456":10.1,"457":10.1},"sun":{"72":25.2,"73":2.1,"90":4,"129":7.5,"130":5,"278":12.6,"279":1.7,"366":1.9,"456":5,"457":5}},"Chenal 220|dppt:sinnoh-sea-route-220-area":{"base":{"72":36.1,"73":3,"129":10.8,"130":7.2,"170":7.2,"171":0.7,"278":18.1,"279":2.4,"456":7.2,"457":7.2},"night":{"170":13.2,"211":5},"rain":{"72":57.8,"73":4.8,"129":17.3,"130":11.6,"170":13.9,"171":1.4,"278":28.9,"279":3.9,"456":11.6,"457":11.6},"storm":{"72":50.5,"73":4.2,"129":15.2,"130":10.1,"170":18.2,"171":1.8,"278":25.3,"279":3.4,"456":10.1,"457":10.1},"sun":{"72":25.3,"73":2.1,"129":7.6,"130":5.1,"170":5.1,"278":12.6,"279":1.7,"456":5.1,"457":5.1}},"Route 221|dppt:sinnoh-route-221-area":{"base":{"72":13.2,"73":1.1,"90":5.7,"129":4,"130":2.6,"185":4.4,"203":8.8,"278":13.2,"279":0.9,"315":4.4,"366":1,"389":0.4,"418":4.4,"419":4.4,"422":4.4,"423":8.8,"434":8.8,"435":4.4,"456":2.6,"457":2.6},"night":{"90":0,"170":4.7,"389":0},"rain":{"72":21.2,"73":1.8,"90":7.9,"129":6.4,"130":4.2,"278":21.2,"279":1.4,"366":1.6,"418":7.1,"419":7.1,"422":7.1,"423":14.1,"456":4.2,"457":4.2},"storm":{"72":18.5,"73":1.5,"90":7.2,"129":5.6,"130":3.7,"278":18.5,"366":1.4,"418":6.2,"419":6.2,"422":6.2,"423":12.4,"456":3.7,"457":3.7},"sun":{"72":9.3,"73":0.8,"90":4.6,"129":2.8,"130":1.9,"278":9.3,"279":0.6,"315":5.7,"366":0.7,"418":3.1,"419":3.1,"422":3.1,"423":6.2,"456":1.9,"457":1.9}},"Route 222|dppt:sinnoh-route-222-area":{"base":{"72":8,"81":6,"122":6,"125":3,"223":4,"278":14,"419":10,"431":10,"441":5,"42201":4,"42301":10},"night":{"72":14,"278":0,"392":0.4,"431":0,"434":12,"441":0},"rain":{"129":5,"223":10,"42301":14},"storm":{"81":14,"82":4,"125":4,"404":8},"sun":{"441":10}},"Chenal 223|dppt:sinnoh-sea-route-223-area":{"base":{"73":25,"129":8,"130":4,"223":12,"224":6,"226":3,"279":20,"456":6,"457":4},"night":{"73":30,"279":0},"rain":{"223":16,"226":4,"395":0.4},"storm":{"73":28}},"Route Victoire|dppt:sinnoh-victory-road-1f+dppt:sinnoh-victory-road-2f+dppt:sinnoh-victory-road-b1f+dppt:sinnoh-victory-road-inside":{"base":{"42":15,"64":8,"67":12,"75":12,"82":8,"95":6,"111":5,"112":4,"184":8,"208":10,"308":6,"419":8}},"Route 225|dppt:sinnoh-route-225-area":{"base":{"20":14,"22":14,"55":10,"61":8,"67":12,"75":12,"129":4,"315":8,"339":4},"night":{"20":22,"22":0,"354":14,"435":12},"rain":{"55":16,"60":16,"61":12},"storm":{"60":10}},"Chenal 226|dppt:sinnoh-sea-route-226-area":{"base":{"20":6,"22":8,"67":6,"73":5,"75":6,"86":10,"116":6,"278":15,"279":12,"363":10,"369":2},"night":{"20":14,"22":0,"278":0,"279":0,"354":10},"rain":{"86":14,"116":10,"363":14,"369":4},"storm":{"73":10}},"Route 227|dppt:sinnoh-route-227-area":{"base":{"22":10,"61":6,"75":12,"110":8,"111":6,"112":15,"227":8,"322":6,"323":14},"night":{"22":0,"42":12,"354":12},"sun":{"126":3,"323":20,"47901":5},"ash":{"126":4,"322":12,"323":24,"47901":5},"quest:rotom-heat":{"47901":1}},"Route 228|dppt:sinnoh-route-228-area":{"base":{"50":6,"51":15,"111":6,"112":10,"331":6,"332":14,"449":8,"450":8},"night":{"331":0,"332":20},"sun":{"331":12},"sand":{"51":22,"449":14,"450":12,"451":8,"452":3}},"Mont Abrupt|dppt:stark-mountain-entrance+dppt:stark-mountain-area+dppt:stark-mountain-inside":{"base":{"42":6,"67":6,"75":16,"95":4,"110":8,"112":15,"126":4,"218":5,"219":12,"227":5,"322":4,"323":12}},"Route 1|bw:unova-route-1-area":{"base":{"504":31.3,"506":31.3,"550":37.5,"55001":37.5},"day":{"550":0},"night":{"55001":0}},"Route 2|bw:unova-route-2-area":{"base":{"504":40,"506":40,"509":20,"535":0},"rain":{"535":8}},"Vestiges du Rêve|bw:dreamyard-area":{"base":{"504":40,"509":40,"517":20},"fog":{"517":14},"spring":{"517":30}},"Route 3|bw:unova-route-3-area":{"base":{"501":0,"504":21.3,"506":10.6,"509":10.6,"519":21.3,"522":10.6,"535":0,"550":25.5,"55001":25.5},"rain":{"501":3.9,"535":10},"storm":{"522":12},"summer":{"522":15.9},"day":{"550":0},"night":{"55001":0}},"Veine Souterraine|bw:wellspring-cave-area":{"base":{"524":31.3,"527":31.3,"550":37.5,"55001":37.5},"day":{"550":0},"night":{"55001":0}},"Forêt d'Empoigne|bw:pinwheel-forest-outside+bw:pinwheel-forest-inside":{"base":{"495":0,"519":10.3,"520":5.2,"532":5.2,"535":10.3,"538":2.6,"539":2.6,"540":10.3,"541":10.3,"543":5.2,"544":5.2,"546":10.3,"548":10.3,"550":12.4,"570":0,"55001":12.4},"day":{"495":3.4,"546":0,"550":0},"night":{"548":0,"570":3,"55001":0},"spring":{"540":15.5,"541":15.5,"543":7.8,"544":7.8}},"Route 4|bw:unova-route-4-area":{"base":{"551":27,"554":27,"559":13.5,"592":32.4},"sand":{"551":25},"sun":{"554":20},"summer":{"559":20.3}},"Désert Délassant|bw:desert-resort-entrance+bw:desert-resort-area":{"base":{"498":0,"551":30.8,"554":30.8,"557":7.7,"559":15.4,"561":15.4},"sun":{"498":3.6,"636":1},"sand":{"557":12,"55501":1.5},"summer":{"557":11.6,"559":23.1,"561":23.1},"quest:egg:636":{"636":1}},"Château Enfoui|bw:relic-castle-a+bw:relic-castle-b+bw:relic-castle-c+bw:relic-castle-d":{"base":{"551":25,"552":25,"562":25,"563":25}},"Route 5|bw:unova-route-5-area":{"base":{"510":12.5,"568":12.5,"572":25,"574":25,"577":25,"595":0},"day":{"574":0},"night":{"577":0},"storm":{"595":8},"winter":{"572":37.5}},"Hangar Frigorifique|bw:cold-storage-area":{"base":{"507":33.3,"532":16.7,"572":33.3,"582":16.7}},"Route 6|bw:unova-route-6-area":{"base":{"520":5.2,"535":0,"541":5.2,"550":12.4,"582":5.2,"588":10.3,"590":51.5,"602":0,"55001":12.4},"storm":{"602":4},"rain":{"535":6},"spring":{"541":7.8,"585":10.3},"summer":{"58501":10.3},"autumn":{"588":15.5,"590":77.3,"58502":10.3},"winter":{"582":7.8,"58503":10.3},"day":{"550":0},"night":{"55001":0}},"Grotte Électrolithe|bw:chargestone-cave-1f+bw:chargestone-cave-b1f+bw:chargestone-cave-b2f":{"base":{"525":15.6,"595":31.3,"597":15.6,"599":31.3,"602":6.3}},"Grotte Parsemille|bw:mistralton-cave-area":{"base":{"525":50,"527":50,"610":1},"quest:axew-nest":{"610":1}},"Route 7|bw:unova-route-7-area":{"base":{"505":11.8,"520":23.5,"523":11.8,"582":0,"590":5.9,"613":23.5},"snow":{"582":10,"613":12},"spring":{"585":23.5},"summer":{"523":17.7,"58501":23.5},"autumn":{"590":8.9,"58502":23.5},"winter":{"582":15,"613":35.3,"58503":23.5}},"Tour des Cieux|bw:celestial-tower-2f+bw:celestial-tower-3f+bw:celestial-tower-4f+bw:celestial-tower-5f":{"base":{"605":50,"607":30}},"Mont Foré|bw:twist-mountain-b1f-3f":{"base":{"525":27,"527":13.5,"533":27,"613":8,"615":5.4}},"Tourbière Flocombe|bw:moor-of-icirrus-area":{"base":{"536":20,"616":20,"618":60},"rain":{"618":12},"autumn":{"616":30}},"Route 8|bw:unova-route-8-area":{"base":{"536":20,"616":20,"618":60},"rain":{"536":10},"autumn":{"616":30}},"Tour Dragospire|bw:dragonspiral-tower-outside+bw:dragonspiral-tower-entrance+bw:dragonspiral-tower-1f+bw:dragonspiral-tower-2f":{"base":{"520":10.3,"550":12.4,"582":10.3,"583":10.3,"613":5.2,"614":5.2,"619":10.3,"621":5.2,"622":10.3,"55001":12.4},"spring":{"585":10.3,"586":10.3},"summer":{"58501":10.3,"58601":10.3},"autumn":{"58502":10.3,"58602":10.3},"winter":{"58503":10.3,"58603":10.3},"day":{"550":0},"night":{"55001":0}},"Route 9|bw:unova-route-9-area":{"base":{"510":11.1,"569":11.1,"572":22.2,"574":0,"575":22.2,"577":0,"578":22.2,"624":11.1},"day":{"575":0,"577":6},"night":{"574":6,"578":0},"winter":{"572":33.3}},"Route 10|bw:unova-route-10-area+bw:unova-route-10-victory-road-gate":{"base":{"507":7.1,"538":1.8,"539":1.8,"590":35.7,"591":35.7,"626":3.6,"627":7.1,"629":7.1},"night":{"627":0},"day":{"629":0},"autumn":{"590":53.6,"591":53.6}},"Route Victoire|bw:unova-victory-road-outside+bw:unova-victory-road-1f-unknown-room+bw:unova-victory-road-4f-middle-room+bw:unova-victory-road-unknown-area-53":{"base":{"497":0.3,"500":0.3,"503":0.3,"525":13.9,"527":6.9,"550":16.7,"619":6.9,"627":13.9,"629":13.9,"631":13.9,"632":13.9,"633":1.5,"55001":16.7},"day":{"550":0},"night":{"55001":0}},"Route 11|bw:unova-route-11-area":{"base":{"55":9.6,"118":2.9,"207":4.8,"335":4.8,"336":4.8,"418":11.5,"550":11.5,"588":2.4,"591":4.8,"624":2.4,"625":2.4,"627":9.6,"628":9.6,"629":9.6,"630":9.6,"55001":11.5},"night":{"627":0,"628":0,"55001":0},"day":{"550":0,"629":0,"630":0},"autumn":{"588":3.6,"591":7.2}},"Pont du Hameau|bw:village-bridge-area":{"base":{"55":15.4,"318":4.6,"335":7.7,"336":7.7,"400":15.4,"550":18.5,"627":7.7,"628":7.7,"629":7.7,"630":7.7,"55001":18.5},"night":{"627":0,"628":0,"55001":0},"day":{"550":0,"629":0,"630":0}},"Route 12|bw:unova-route-12-area":{"base":{"11":9.6,"14":9.6,"78":9.6,"127":4.8,"191":19.2,"206":3.8,"214":4.8,"415":19.2,"421":9.6,"520":9.6},"night":{"11":0},"day":{"14":0},"sun":{"421":0,"42101":9.6}},"Route 13|bw:unova-route-13-area":{"base":{"42":6.5,"90":3.9,"98":3.9,"114":13.1,"120":15.7,"277":13.1,"278":15.7,"279":1.3,"337":6.5,"338":6.5,"359":3.3,"370":3.9,"426":6.5}},"Baie Vaguelone|bw:undella-town-area+bw:undella-bay-area":{"base":{"90":8.8,"223":8.8,"278":35.3,"279":2.9,"363":17.6,"370":8.8,"458":4}},"Route 14|bw:unova-route-14-area":{"base":{"39":13,"55":13,"118":3.9,"213":3.2,"334":6.5,"357":6.5,"418":15.6,"426":6.5,"550":15.6,"606":3.2,"619":6.5,"620":6.5,"55001":15.6},"day":{"550":0},"night":{"55001":0}},"Route 15|bw:unova-route-15-area":{"base":{"22":22.5,"105":22.5,"115":11.2,"207":11.2,"247":5.6,"505":4.5,"538":11.2,"539":11.2}},"Route 16|bw:unova-route-16-area":{"base":{"510":12.5,"568":12.5,"572":25,"574":25,"577":25},"day":{"574":0},"night":{"577":0},"winter":{"572":37.5}},"Bois des Illusions|bw:lostlorn-forest-area":{"base":{"118":5.5,"520":9.1,"541":18.2,"543":9.1,"546":18.2,"548":18.2,"550":21.8,"571":2,"55001":21.8},"day":{"546":0,"550":0},"night":{"548":0,"55001":0},"spring":{"541":27.3,"543":13.7}},"Grotte Cyclopéenne|bw:giant-chasm-outside+bw:giant-chasm-area+bw:giant-chasm-forest+bw:giant-chasm-forest-cave":{"base":{"35":8.3,"42":8.3,"60":2.5,"61":2.5,"86":10,"114":8.3,"124":2.1,"132":4.2,"215":4.2,"221":8.3,"225":4.2,"277":8.3,"337":4.2,"338":4.2,"359":2.1,"375":2.1,"426":4.2,"525":2.1,"550":10,"55001":10},"day":{"550":0},"night":{"55001":0}},"Route 2|xy:kalos-route-2-area":{"base":{"10":14.3,"16":14.3,"263":14.3,"650":0,"659":14.3,"661":14.3,"664":14.3},"day":{"650":2.4},"night":{"10":0,"13":14.3,"16":0,"163":14,"353":3,"661":0},"rain":{"183":6},"storm":{"172":4},"sun":{"187":5}},"Forêt de Neuvartault|xy:santalune-forest-area":{"base":{"10":12,"11":4.8,"25":6,"511":2,"661":17,"664":17},"night":{"10":0,"11":0,"13":12,"14":4.8,"353":4,"513":2,"661":0},"rain":{"25":7.2,"515":3},"storm":{"25":10.8,"515":3},"sun":{"511":2.5,"513":3,"653":1.8}},"Route 3|xy:kalos-route-3-area":{"base":{"16":7.3,"118":6.6,"129":6.6,"130":6.6,"183":10.9,"283":9.1,"284":9.1,"399":7.3,"412":7.3,"659":7.3,"661":7.3},"night":{"16":0,"163":12,"167":10,"284":0,"425":3,"661":0},"rain":{"118":10.5,"129":10.5,"130":10.5,"183":17.5,"283":14.6,"342":5,"656":3.2},"storm":{"118":9.2,"129":9.2,"130":9.2,"183":15.3,"283":12.8},"sun":{"118":4.6,"129":4.6,"130":4.6,"183":7.7,"283":6.4}},"Route 22|xy:kalos-route-22-area":{"base":{"54":31.6,"83":6.3,"118":5.7,"129":5.7,"130":5.7,"206":3.2,"318":3.3,"399":6.3,"400":6.3,"659":6.3,"660":6.3,"667":6.3},"night":{"83":0,"353":3},"rain":{"54":50.6,"118":9.1,"129":9.1,"130":9.1,"183":6.4,"184":6.4,"318":5.3,"319":5,"400":10.1,"667":3.8},"storm":{"54":44.2,"118":8,"129":8,"130":8,"318":4.6,"400":8.8,"667":3.2},"sun":{"54":22.1,"118":4,"129":4,"130":4,"318":2.3,"400":4.4,"667":10.1}},"Route 4|xy:kalos-route-4-area":{"base":{"165":22.2,"280":11.1,"300":22.2,"415":22.2,"669":11.1,"66901":11.1},"night":{"43":22,"165":0,"167":12,"353":3,"415":0},"rain":{"54":8},"storm":{"172":3},"sun":{"69":8,"415":30}},"Route 5|xy:kalos-route-5-area":{"base":{"63":3.1,"84":6.3,"311":3.1,"312":3.1,"316":37.5,"559":21.9,"659":6.3,"672":6.3,"674":6.3,"676":6.3},"night":{"84":0,"353":3},"rain":{"311":3.8,"312":3.8},"storm":{"311":5.6,"312":5.6},"sun":{"672":8.1}},"Route 6|xy:kalos-route-6-area":{"base":{"43":2,"161":6.8,"290":6.8,"352":2.7,"531":1.7,"543":66.3},"night":{"43":20.3,"677":6.8,"679":6.8},"rain":{"54":6},"storm":{"25":3},"sun":{"43":2.7}},"Palais Chaydeuvre|xy:parfum-palace-area":{"base":{"118":23.5,"119":13.7,"129":23.5,"130":23.5,"341":13.7},"night":{"342":8,"353":4},"rain":{"118":37.6,"119":22,"129":37.6,"130":37.6,"341":22},"storm":{"118":32.9,"119":19.2,"129":32.9,"130":32.9,"341":19.2},"sun":{"118":16.5,"119":9.6,"129":16.5,"130":16.5,"341":9.6}},"Route 7|xy:kalos-route-7-area+xy:kalos-berry-fields-area":{"base":{"165":12.7,"187":7.6,"235":1.3,"313":14,"314":14,"315":1.3,"412":12.7,"415":12.7,"453":1.3,"664":6.4,"665":6.4,"682":1.3,"684":1.3,"66902":0.7,"66904":0.7},"night":{"43":6,"163":15,"165":0,"167":15,"187":0,"315":0,"353":3,"415":0,"682":0,"684":0},"rain":{"580":5.2,"66903":0.4},"storm":{"25":3},"sun":{"187":9.9,"315":1.7}},"Cave Connecterre|xy:connecting-cave-area":{"base":{"41":31.8,"293":54.5,"307":9.1,"610":1},"quest:axew-nest":{"610":1}},"Route 8|xy:kalos-route-8-area":{"base":{"72":7.7,"276":1.5,"278":18.4,"320":4.6,"325":3.1,"335":10.7,"336":10.7,"359":3.1,"371":1.2,"557":3.8,"619":3.1,"688":2.3},"night":{"90":1.6,"120":7.3,"425":3.1,"686":3.1},"rain":{"72":12.3,"90":14.6,"91":0.4,"120":3.2,"121":0.4,"278":29.5,"320":7.4,"688":3.7,"690":5.6,"691":3.2,"692":5.6,"693":3.2},"storm":{"72":10.7,"90":14.6,"91":0.4,"120":3.2,"121":0.4,"278":25.8,"320":6.4,"688":3.2,"690":5.6,"691":3.2,"692":5.6,"693":3.2},"sun":{"72":5.4,"90":5.9,"120":1.1,"278":12.9,"320":3.2,"688":1.6,"690":1.9,"692":1.9,"693":1.1}},"Roche-sur-Gliffe|xy:ambrette-town-area":{"base":{"72":22.2,"116":4.7,"117":0.7,"320":13.3,"369":8,"370":8,"557":11.1,"688":6.7},"night":{"211":5},"rain":{"72":35.6,"116":7.5,"117":1.1,"320":21.3,"369":12.8,"370":12.8,"688":10.7,"690":16,"691":9.4,"692":16,"693":9.4},"storm":{"72":31.1,"116":6.5,"320":18.7,"369":11.2,"370":11.2,"688":9.3,"690":16,"691":9.4,"692":16,"693":9.4},"sun":{"72":15.6,"116":3.3,"320":9.3,"369":5.6,"370":5.6,"688":4.7,"690":5.6,"692":5.6,"693":3.3}},"Route 9|xy:kalos-route-9-area":{"base":{"449":33.3,"551":33.3,"694":33.3},"night":{"43":6,"425":4},"sun":{"694":50},"sand":{"449":53.3,"551":53.3}},"Grotte Étincelante|xy:glittering-cave-unknown-area-303+xy:glittering-cave-unknown-area-304":{"base":{"66":3.5,"95":6.1,"104":3.5,"111":3.5,"115":1.7,"303":1.4,"337":3.5,"338":3.5,"527":58.8,"597":10.4}},"Relifac-le-Haut|xy:cyllage-city-area":{"base":{"72":20.8,"95":6.3,"116":4.4,"117":0.6,"320":12.5,"369":7.5,"370":7.5,"557":10.4,"688":6.3},"night":{"211":5},"rain":{"72":33.3,"116":7,"117":1,"320":20,"369":12,"370":12,"688":10,"690":15,"691":8.8,"692":15,"693":8.8},"storm":{"72":29.2,"116":6.1,"117":0.9,"320":17.5,"369":10.5,"370":10.5,"688":8.8,"690":15,"691":8.8,"692":15,"693":8.8},"sun":{"72":14.6,"116":3.1,"320":8.8,"369":5.3,"370":5.3,"688":4.4,"690":5.3,"692":5.3,"693":3.1}},"Route 10|xy:kalos-route-10-area":{"base":{"133":5.9,"193":20.7,"209":5.9,"299":35.5,"561":5.9,"587":2.4,"622":5.9,"701":5.9},"night":{"43":6,"193":0,"228":10.9},"rain":{"228":3.6,"309":7.1,"587":2.8},"storm":{"228":3,"309":17.7,"587":4.3},"sun":{"228":9.5}},"Route 11|xy:kalos-route-11-area":{"base":{"29":27.4,"30":2.3,"32":27.4,"33":4.6,"296":2.3,"297":2.3,"396":2.3,"397":4.6,"434":16,"539":4.6,"702":1.8},"night":{"43":6,"228":5,"353":3,"396":0,"397":0,"538":4.6,"539":0},"rain":{"702":2.2},"storm":{"702":3.3},"sun":{"667":4}},"Grotte Miroitante|xy:reflection-cave-unknown-area-305+xy:reflection-cave-unknown-area-306+xy:reflection-cave-unknown-area-307+xy:reflection-cave-unknown-area-308":{"base":{"122":10.5,"202":10.5,"302":4.2,"524":36.9,"527":22.3,"577":10.5,"597":3.9,"703":1}},"Yantreizh|xy:shalour-city-area":{"base":{"72":39.5,"170":8.3,"171":1.2,"223":20.3,"224":8.3,"370":20.3,"594":2},"night":{"170":14.3,"211":5},"rain":{"72":63.2,"170":15.9,"171":2.3,"223":32.6,"224":13.3,"370":32.6,"594":3.2},"storm":{"72":55.3,"170":20.9,"171":3,"223":28.4,"224":11.6,"370":28.4,"594":2.9},"sun":{"72":27.7,"170":5.8,"171":0.8,"223":14.3,"224":5.8,"370":14.3,"594":1.4}},"Route 12|xy:kalos-route-12-area":{"base":{"72":15,"131":1.7,"179":11.3,"222":2.9,"241":3.2,"278":26.7,"417":1.3,"557":4,"688":2.4},"night":{"90":0,"120":5.7,"170":4.7,"214":1.6,"425":4},"rain":{"72":12.9,"90":11.4,"131":3,"179":13.5,"222":4.6,"278":30.9,"366":3.4,"367":0.4,"368":0.4,"688":3.9},"storm":{"72":11.3,"90":11.4,"131":3,"179":20.3,"222":4.1,"278":27,"366":3.4,"367":0.4,"368":0.4,"417":2.3,"688":3.4},"sun":{"72":5.6,"90":4.6,"131":1.5,"222":2,"278":13.5,"366":1.2,"688":1.7}},"Baie Azur|xy:azure-bay-area":{"base":{"72":11.3,"79":15.8,"102":4.5,"223":4.1,"278":29.6,"441":4.5,"557":5.6,"594":1.6,"688":3.4},"night":{"90":0,"120":5.7,"425":4,"686":4.5},"rain":{"72":18.1,"79":25.3,"90":11.4,"223":6.5,"278":47.3,"594":2.6,"688":5.4},"storm":{"72":15.8,"79":22.1,"90":11.4,"223":5.7,"278":41.3,"594":2.4,"688":4.7},"sun":{"72":7.9,"79":11.1,"90":4.4,"102":5.9,"223":2.8,"278":20.5,"594":1.3,"688":2.4}},"Route 13|xy:kalos-route-13-area":{"base":{"50":16.2,"51":16.2,"74":5.1,"75":5.1,"128":2.9,"218":6.1,"328":46.6,"443":2},"night":{"43":5.8,"128":0,"228":4.9,"425":3},"sun":{"218":9.7},"sand":{"50":25.9,"51":25.9,"74":12.9,"75":12.9,"128":4.8,"328":72.7,"443":5}},"Route 14|xy:kalos-route-14-area":{"base":{"23":2,"69":27.3,"194":9.8,"195":9.8,"340":2.1,"451":13.7,"455":3.9,"618":5.9,"704":2.2},"night":{"69":7.1,"92":5,"93":5,"170":5,"211":4.2},"rain":{"194":15.7,"195":15.7,"340":3.3,"618":7.1,"704":4.6},"storm":{"194":13.7,"195":13.7,"340":2.9,"618":10.6,"704":4.4},"fog":{"92":5,"93":3,"455":5,"704":4.4}},"Romant-sous-Bois|xy:laverre-city-area":{"base":{"60":33.3,"61":33.3,"550":33.3,"55001":33.3},"night":{"170":6,"211":5,"55001":0},"rain":{"60":53.3,"61":53.3,"550":53.3,"55001":53.3},"storm":{"60":46.7,"61":46.7,"550":46.7,"55001":46.7},"sun":{"60":23.3,"61":23.3,"550":23.3,"55001":23.3},"day":{"550":0}},"Route 15|xy:kalos-route-15-area":{"base":{"60":4,"198":26.8,"270":5.6,"271":5.6,"451":4.5,"504":2.2,"505":2.2,"550":4,"590":15.7,"624":4.5,"55001":4},"night":{"92":7.8,"198":29.8,"261":8.8,"262":8.8,"509":8.8,"510":8.8,"55001":0},"rain":{"60":6.4,"270":8.9,"271":8.9,"550":6.4,"55001":6.4},"storm":{"60":5.6,"270":7.8,"271":7.8,"550":5.6,"55001":5.6},"sun":{"60":2.8,"550":2.8,"590":20.4,"55001":2.8},"day":{"550":0}},"Route 16|xy:kalos-route-16-area":{"base":{"60":4.2,"61":4.2,"198":28.1,"270":5.9,"271":5.9,"451":4.7,"550":4.2,"590":16.4,"55001":4.2},"night":{"43":5.6,"228":4.7,"708":4.7,"710":2.6,"55001":0,"71001":1,"71002":0.9,"71003":0.2},"rain":{"60":6.8,"61":6.8,"270":9.4,"271":9.4,"550":6.8,"55001":6.8},"storm":{"60":5.9,"61":5.9,"270":8.2,"271":8.2,"550":5.9,"55001":5.9},"sun":{"60":3,"61":3,"270":5.3,"271":5.3,"550":3,"590":21.3,"55001":3},"day":{"550":0}},"Hôtel Désolation|xy:lost-hotel-area":{"base":{"81":2.2,"82":2.2,"100":2.2,"101":2.2,"479":1,"568":35.6,"569":8.9,"607":4.4},"quest:rotom-tv":{"479":1},"night":{"92":8,"607":8.8},"rain":{"60":4,"568":45},"sun":{"607":8.8}},"Caverne Gelée|xy:frost-cavern-unknown-area-313+xy:frost-cavern-unknown-area-314+xy:frost-cavern-unknown-area-315+xy:frost-cavern-unknown-area-316+xy:frost-cavern-unknown-area-317":{"base":{"61":7.3,"93":4.3,"124":3.5,"220":0.6,"221":4.3,"582":36.7,"613":21.4,"614":4.9,"615":2,"712":4.9}},"Route 17|xy:kalos-route-17-area":{"base":{"74":5.7,"215":30.4,"225":30.4,"459":30.4,"460":3},"night":{"74":0,"361":10,"478":1.5},"snow":{"74":10.1,"215":60.9,"225":60.9,"459":42.6,"460":4.3},"blizzard":{"74":12.1,"215":79.1,"225":79.1,"459":39.6,"460":4}},"Route 18|xy:kalos-route-18-area":{"base":{"74":27.3,"75":18.1,"305":1.8,"324":3.6,"532":1.8,"533":1.8,"631":3.6,"632":32.5},"night":{"74":21.7,"246":1.8,"247":1.8,"305":0,"425":3},"rain":{"324":2.2,"631":2.2},"storm":{"324":1.8,"631":1.8},"sun":{"324":5.8,"631":5.8},"snow":{"324":2.2,"631":2.2}},"Mozheim|xy:couriway-town-area":{"base":{"60":13.4,"61":13.4,"270":18.7,"271":18.7,"418":11.2,"419":11.2,"550":13.4,"55001":13.4},"night":{"170":6,"211":5,"55001":0},"rain":{"60":21.5,"61":21.5,"270":29.9,"271":29.9,"418":17.9,"419":17.9,"550":21.5,"55001":21.5},"storm":{"60":18.8,"61":18.8,"270":26.1,"271":26.1,"418":15.7,"419":15.7,"550":18.8,"55001":18.8},"sun":{"60":9.4,"61":9.4,"418":7.8,"419":7.8,"550":9.4,"55001":9.4},"day":{"550":0}},"Route 19|xy:kalos-route-19-area":{"base":{"24":1.2,"69":13.8,"70":13.8,"186":0.3,"194":5.8,"195":5.8,"207":16.1,"339":4.1,"588":4.6,"616":4.6,"618":6.9,"704":1.7,"705":1.7},"night":{"69":4.1,"70":4.1,"92":5,"93":5,"170":5,"211":4.2,"452":9.2},"rain":{"186":0.6,"194":9.2,"195":9.2,"339":6.6,"618":8.3},"snow":{"69":9.7,"70":9.7,"194":6.9,"195":6.9,"339":5},"fog":{"207":9.7}},"Route 20|xy:kalos-route-20-area":{"base":{"39":6.6,"123":2.8,"127":2.8,"164":3.3,"185":3.3,"574":3.3,"575":3.3,"590":39.3,"591":6.6},"night":{"92":7.5,"123":0,"127":0,"164":7,"167":5.7,"570":5.2,"571":5.2,"708":11.5,"709":11.5},"rain":{"60":5,"590":50},"fog":{"123":3.4,"127":3.4,"164":2,"574":4.3,"575":4.3,"708":20.6,"709":20.6}},"Village Pokémon|xy:pokemon-village-area":{"base":{"61":7.3,"132":2.4,"270":3,"271":3,"568":12.2,"569":12.2,"590":14.6},"night":{"92":7.5,"167":5.7,"353":12.2,"354":12.2,"570":5,"571":5,"55001":0},"rain":{"60":8.8,"61":11.7,"270":4.9,"271":4.9,"550":8.8,"55001":8.8},"storm":{"61":10.2,"270":4.3,"271":4.3},"sun":{"61":5.1,"590":19},"day":{"550":0}},"Route 21|xy:kalos-route-21-area":{"base":{"60":4.6,"61":4.6,"147":0.4,"148":0.4,"216":2.6,"217":2.6,"270":6.4,"271":6.4,"327":30.9,"333":18,"334":5.2,"550":4.6,"55001":4.6},"night":{"43":5.8,"163":6,"228":4.9,"333":0,"334":0,"425":3,"55001":0},"rain":{"60":7.4,"61":7.4,"270":10.3,"271":10.3,"550":7.4,"55001":7.4},"storm":{"60":6.5,"61":6.5,"270":9,"271":9,"550":6.5,"55001":6.5},"sun":{"60":3.2,"61":3.2,"550":3.2,"55001":3.2},"day":{"550":0}},"Route Victoire|xy:kalos-victory-road-outside+xy:kalos-victory-road-unknown-area-322+xy:kalos-victory-road-unknown-area-324+xy:kalos-victory-road-unknown-area-326+xy:kalos-victory-road-unknown-area-328":{"base":{"21":3.4,"22":3.4,"61":6.1,"62":0.1,"74":21.3,"75":16.9,"108":3.6,"168":10.3,"227":1.6,"621":3.6,"633":0.2,"634":1.4,"635":0.2,"714":7.8},"night":{"22":0}},"Safari des Amis|xy:friend-safari-bug+xy:friend-safari-dark+xy:friend-safari-dragon+xy:friend-safari-electric+xy:friend-safari-fairy+xy:friend-safari-fighting+xy:friend-safari-fire+xy:friend-safari-flying+xy:friend-safari-ghost+xy:friend-safari-grass+xy:friend-safari-ground+xy:friend-safari-ice+xy:friend-safari-normal+xy:friend-safari-poison+xy:friend-safari-psychic+xy:friend-safari-rock+xy:friend-safari-steel+xy:friend-safari-water":{"base":{"5":0.2,"7":5,"8":5,"12":0.2,"16":0.5,"21":0.5,"25":0.9,"27":0.5,"35":1,"37":0.2,"38":0.2,"39":0.5,"44":1,"46":0.5,"48":0.5,"49":1.5,"56":0.5,"58":0.8,"60":5,"63":0.5,"66":0.2,"67":0.2,"81":0.2,"82":0.2,"83":0.5,"87":5,"89":0.2,"91":5,"95":0.5,"96":0.9,"98":5,"101":0.2,"105":0.2,"111":0.2,"112":0.2,"114":0.5,"125":0.9,"126":0.8,"127":0.5,"128":2.8,"131":5,"133":0.5,"147":0.2,"148":0.2,"178":0.2,"202":0.5,"205":0.2,"209":0.5,"213":0.5,"216":0.5,"220":0.2,"227":0.5,"228":4.8,"261":5,"262":5,"273":0.2,"274":5,"286":0.2,"317":0.2,"325":0.2,"328":0.5,"331":0.2,"352":0.5,"355":5,"356":5,"363":5,"372":0.2,"415":0.5,"418":5,"426":5,"437":0.2,"442":5,"444":0.2,"452":5,"453":0.2,"522":0.2,"524":0.2,"539":0.5,"556":0.5,"561":0.5,"600":0.2,"621":0.5,"622":5,"636":0.8,"656":5,"657":5,"661":0.2,"666":0.2,"668":0.2,"673":0.2,"682":0.5,"684":0.5,"689":5,"694":0.9},"day":{"2":0,"51":0,"90":0,"113":0,"167":0,"190":0,"195":0,"222":0,"225":0,"280":0,"284":0,"293":0,"297":0,"313":0,"323":0,"336":0,"341":0,"342":0,"404":0,"506":0,"510":0,"515":0,"529":0,"544":0,"548":0,"557":0,"577":0,"580":0,"595":0,"597":0,"607":0,"610":0,"614":0,"618":0,"627":0,"650":0,"659":0,"662":0,"664":0,"670":0,"674":0,"677":0,"686":0,"708":0,"714":0},"night":{"1":0,"4":0.2,"7":0,"8":0,"10":0,"12":0,"13":0.2,"14":0.2,"16":0,"21":0,"37":0,"46":0,"48":0,"50":0.2,"60":0,"61":5,"66":0,"77":0.8,"81":0,"84":0.5,"86":0,"88":0,"98":0,"100":0.2,"105":0,"111":0,"114":0,"125":0,"126":0,"128":0,"129":5,"133":0,"147":0,"163":7.2,"165":0,"177":0.2,"183":5,"184":0,"191":0.5,"194":5,"202":0,"203":5.1,"204":0.2,"214":0.5,"215":5,"216":0,"218":0.8,"219":0,"220":0,"221":0,"223":0,"224":0,"228":0,"235":0,"246":0.2,"247":0.2,"261":0,"265":0,"268":0.5,"273":0,"283":0,"285":0.2,"290":0,"296":0,"302":5,"303":1,"309":0,"310":0.6,"316":0,"317":0,"322":0,"325":0,"326":0.2,"328":0,"331":0,"332":0,"352":0,"353":5,"355":0,"357":0.5,"363":0,"371":0.2,"374":0,"375":0,"399":0.2,"400":0,"403":0,"415":0,"418":0,"419":5,"422":0,"423":5,"425":0,"437":0,"443":0,"451":0.2,"452":0,"453":0,"454":0.2,"459":0.5,"509":0,"511":0,"517":0,"519":0.2,"520":0,"522":0,"523":0.2,"524":0,"525":0,"527":0,"530":0,"538":0.5,"539":0,"541":0,"543":0,"556":0,"561":0,"569":0,"572":0,"574":0.2,"575":0,"578":0,"585":0.2,"586":0,"587":0,"613":0,"619":0,"621":0,"622":0,"623":0,"624":5,"629":0,"636":0,"653":0.2,"654":0,"657":0,"660":0,"666":0,"669":0,"672":0,"682":0,"684":0,"704":0.2,"705":0},"rain":{"1":0.2,"2":0.2,"10":0.2,"51":0.2,"88":0.2,"113":0.5,"165":0.5,"167":0.2,"184":5,"190":0.5,"195":5,"219":0.8,"221":0.2,"223":5,"225":0.5,"235":0.5,"265":0.2,"283":5,"293":0.2,"313":0.5,"323":0.2,"332":5,"342":5,"374":0.2,"400":5,"403":0.2,"404":0.2,"422":5,"443":0.2,"506":0.5,"509":5,"510":5,"511":0.5,"515":5,"517":0.5,"520":0.2,"529":0.2,"530":0.2,"543":0.2,"544":0.2,"557":0.5,"575":0.2,"577":0.2,"580":5,"586":0.2,"587":0.9,"595":0.2,"610":0.2,"619":0.5,"623":5,"650":0.2,"654":0.2,"662":1.2,"670":0.2,"674":0.5,"708":5},"sun":{"43":6.8,"104":0.2,"130":5,"132":0.5,"168":0.2,"206":0.5,"231":0.5,"267":0.2,"281":0.2,"294":0.2,"299":0.5,"307":0.5,"314":0.5,"359":5,"361":0.5,"417":0.9,"436":0.2,"513":0.8,"531":0.5,"535":5,"536":5,"540":0.2,"551":5,"568":0.2,"581":5,"596":0.2,"599":0.2,"608":5,"611":0.2,"651":0.2,"667":0.2,"688":5,"701":0.5,"702":1.8,"710":5,"712":0.5},"storm":{"86":5,"90":5,"222":5,"224":5,"280":0.2,"284":0.2,"290":0.5,"296":0.2,"297":0.2,"309":0.6,"316":0.2,"322":0.2,"336":0.5,"341":5,"375":0.2,"425":5,"525":0.2,"527":0.5,"541":0.2,"548":0.5,"569":0.2,"572":0.5,"578":0.2,"597":0.5,"607":5,"613":0.2,"614":0.2,"618":0.9,"627":0.5,"629":5,"659":0.2,"660":0.2,"664":0.2,"669":0.2,"672":0.2,"677":0.5,"686":5,"705":0.2,"714":0.5},"quest:axew-nest":{"610":1,"611":1},"quest:egg:636":{"636":1},"quest:spiritomb":{"442":1}},"Grotte Coda|xy:terminus-cave-1f+xy:terminus-cave-b1f-left+xy:terminus-cave-b1f-right+xy:terminus-cave-b2f+xy:terminus-cave-zygardes-chamber":{"base":{"27":0.4,"28":3.3,"74":13,"75":12.6,"168":26.7,"213":0.2,"304":1.9,"305":3.7,"632":22.3,"714":7.4}}};

// v0.6.26 线上只读预测快照；章节保留室内、天气、别名和等级信息。
window.PC_ENCOUNTER_DATA = {
  "build": "app.c278bcb03f.js",
  "regions": [{"key":"kanto","dex":[1,151],"mythical":{"id":151,"level":30},"offset":0,"league":[9,10,11,12,13]},{"key":"johto","dex":[152,251],"mythical":{"id":251,"level":40},"offset":0,"league":[25,26,27,28,29]},{"key":"hoenn","dex":[252,386],"mythical":{"id":385,"level":50},"offset":0,"league":[43,44,45,46,47]},{"key":"sinnoh","dex":[387,493],"mythical":{"id":492,"level":50},"offset":0,"league":[60,61,62,63,64]},{"key":"unova","dex":[494,649],"mythical":{"id":494,"level":50},"offset":0,"league":[77,78,79,80,81,82]},{"key":"kalos","dex":[650,721],"offset":0,"league":[96,97,98,99,100]}],
  "weather": {"SLOT_MS":3600000,"CHANCE":0.54,"CLIMATES":{"prairie":{"rain":2,"sun":2,"storm":0.5},"town":{"rain":2,"sun":1},"forest":{"rain":3,"sun":1,"storm":0.5},"lake":{"rain":3,"sun":1,"storm":1},"pier":{"rain":3,"sun":1,"storm":1},"beach":{"sun":3,"rain":1,"storm":0.5},"mountain":{"rain":2,"sun":1,"snow":1,"storm":0.5}},"REGION_OFF":{"kanto":["sun"],"johto":["sun"]},"REGION_WEIGHTS":{"sinnoh":{"all":{"sun":0.5},"mountain":{"snow":2}}},"TRANSLATE":{"rain":["snow"],"storm":["rain","snow"],"snow":["rain","blizzard"],"sun":[],"sand":[],"ash":[],"fog":[],"blizzard":["snow","rain"],"breeze":[],"gale":[]},"TYPES":{"rain":{"name":"Pluie","icon":"🌧️","encounters":{"water":1.6,"electric":1.2,"fire":0.6},"damage":{"water":1.1,"fire":0.9}},"storm":{"name":"Orage","icon":"⛈️","encounters":{"electric":1.8,"water":1.4,"fire":0.5},"damage":{"water":1.1,"electric":1.1,"fire":0.9}},"sun":{"name":"Soleil ardent","icon":"🔆","daylight":true,"encounters":{"fire":1.6,"grass":1.3,"water":0.7},"damage":{"fire":1.1,"water":0.9}},"sand":{"name":"Tempête de sable","icon":"🌪️","encounters":{"ground":1.6,"rock":1.6,"steel":1.4,"grass":0.7}},"snow":{"name":"Neige","icon":"❄️","encounters":{"ice":2,"water":1.2,"fire":0.6,"grass":0.7}},"ash":{"name":"Cendres","icon":"🌋","encounters":{"fire":1.4,"ground":1.2,"grass":0.6,"water":0.7}},"fog":{"name":"Brouillard","icon":"🌫️","encounters":{"ghost":1.8,"psychic":1.3,"flying":0.6},"damage":{"ghost":1.1}},"blizzard":{"name":"Blizzard","icon":"🌨️","encounters":{"ice":2.6,"water":1.1,"fire":0.25,"grass":0.5,"bug":0.5},"damage":{"ice":1.1,"fire":0.9}},"breeze":{"name":"Vent léger","icon":"🍃","encounters":{"flying":1.5,"dragon":1.2}},"gale":{"name":"Bourrasque","icon":"🌬️","encounters":{"flying":1.8,"dragon":1.2,"bug":0.6},"damage":{"flying":1.1}}}},
  "stageOdds": [70,25,5],
  "dailySpots": [{"id":349,"share":0.01,"zones":["Route 119|rse:hoenn-route-119-area","Route 120|rse:hoenn-route-120-area","Route 118|rse:hoenn-route-118-area","Route 117|rse:hoenn-route-117-area","Route 114|rse:hoenn-route-114-area"]},{"id":349,"share":0.01,"zones":["Mont Couronné|dppt:mt-coronet-1f-route-207+dppt:mt-coronet-b1f"]},{"pool":{"190":8,"214":5,"265":10,"412":30,"415":25,"420":20,"446":2},"when":{"sun":{"42101":10}},"share":0.15,"babies":true,"honey":true,"zones":["Route 205 (sud)","Route 206","Route 208","Route 209","Route 210 (sud)","Route 211","Route 212 (nord)","Route 214","Route 215","Route 218","Pré de Floraville","Les Éoliennes","Forêt Vestigion","Square Paisible"],"rare":[["Square Paisible"],["Route 206","Route 211"]],"gap":[7,14],"from":"2026-11-02"}],
  "zoneExtras": {"Jardin Trophée":{"share":0.1,"pool":{"25":1,"35":1,"39":1,"52":1,"77":1,"113":0.5,"183":1,"311":1,"312":1,"352":1}}},
  "safariDays": {"zone":"Safari des Amis","types":["grass","fire","water","bug","electric","rock","fairy","ground","ghost","flying","ice","fighting","psychic","poison","dragon","normal","steel","dark"]},
  "buffBerries": {"razz-berry":{"name":"Baie Framby","family":"capture","mult":1.25,"rank":1},"golden-razz-berry":{"name":"Baie Framby dorée","family":"capture","mult":1.5,"rank":2},"cheri-berry":{"name":"Baie Ceriz","family":"rare","mult":1,"only":"common"},"bluk-berry":{"name":"Baie Remu","family":"rare","mult":2,"tier":"uncommon"},"nanab-berry":{"name":"Baie Nanab","family":"rare","mult":2,"tier":"rare"},"enigma-berry":{"name":"Baie Enigma","family":"dex","mult":3},"pinap-berry":{"name":"Baie Nanana","family":"xp","mult":1.25},"lansat-berry":{"name":"Baie Lansat","family":"money","mult":1.25},"starf-berry":{"name":"Baie Frista","family":"shiny","mult":2},"rowap-berry":{"name":"Baie Pommo","family":"roam","mult":2},"pomeg-berry":{"name":"Baie Grena","family":"horde","mult":2}},
  "roaming": {"GROUPS":[{"ids":[243,244,245],"unlock":"Maître Johto","regions":["johto"]},{"ids":[380,381],"unlock":"Maître Hoenn","regions":["hoenn"]},{"ids":[481],"unlock":"Maître Sinnoh","regions":["sinnoh"]},{"ids":[641,642],"unlock":"Maître Unys","regions":["unova"]}],"STAY_MIN":15,"CATCH":0.04,"MIN_LEVEL":100,"WEATHER":{"243":"storm","244":"sun","245":"rain","380":"breeze","381":"breeze","641":"gale","642":"storm"}},
  "forms": [{"id":35101,"base":351,"types":["fire"]},{"id":35102,"base":351,"types":["water"]},{"id":35103,"base":351,"types":["ice"]},{"id":38601,"base":386,"types":["psychic"]},{"id":38602,"base":386,"types":["psychic"]},{"id":38603,"base":386,"types":["psychic"]},{"id":41201,"base":412,"types":["bug"]},{"id":41202,"base":412,"types":["bug"]},{"id":41301,"base":413,"types":["bug","ground"]},{"id":41302,"base":413,"types":["bug","steel"]},{"id":42201,"base":422,"types":["water"]},{"id":42301,"base":423,"types":["water","ground"]},{"id":47901,"base":479,"types":["electric","fire"]},{"id":47902,"base":479,"types":["electric","water"]},{"id":47903,"base":479,"types":["electric","ice"]},{"id":47904,"base":479,"types":["electric","flying"]},{"id":47905,"base":479,"types":["electric","grass"]},{"id":48701,"base":487,"types":["ghost","dragon"]},{"id":49201,"base":492,"types":["grass","flying"]},{"id":49301,"base":493,"types":["fire"]},{"id":49302,"base":493,"types":["water"]},{"id":49303,"base":493,"types":["grass"]},{"id":49304,"base":493,"types":["electric"]},{"id":49305,"base":493,"types":["ice"]},{"id":49306,"base":493,"types":["fighting"]},{"id":49307,"base":493,"types":["poison"]},{"id":49308,"base":493,"types":["ground"]},{"id":49309,"base":493,"types":["flying"]},{"id":49310,"base":493,"types":["psychic"]},{"id":49311,"base":493,"types":["bug"]},{"id":49312,"base":493,"types":["rock"]},{"id":49313,"base":493,"types":["ghost"]},{"id":49314,"base":493,"types":["dragon"]},{"id":49315,"base":493,"types":["dark"]},{"id":49316,"base":493,"types":["steel"]},{"id":49317,"base":493,"types":["fairy"]},{"id":64601,"base":646,"types":["dragon","ice"]},{"id":64602,"base":646,"types":["dragon","ice"]},{"id":64101,"base":641,"types":["flying"]},{"id":64201,"base":642,"types":["electric","flying"]},{"id":64501,"base":645,"types":["ground","flying"]},{"id":64801,"base":648,"types":["normal","fighting"]},{"id":58501,"base":585,"types":["normal","grass"],"season":"summer"},{"id":58601,"base":586,"types":["normal","grass"],"season":"summer"},{"id":58502,"base":585,"types":["normal","grass"],"season":"autumn"},{"id":58602,"base":586,"types":["normal","grass"],"season":"autumn"},{"id":58503,"base":585,"types":["normal","grass"],"season":"winter"},{"id":58603,"base":586,"types":["normal","grass"],"season":"winter"},{"id":64901,"base":649,"types":["bug","steel"]},{"id":64902,"base":649,"types":["bug","steel"]},{"id":64903,"base":649,"types":["bug","steel"]},{"id":64904,"base":649,"types":["bug","steel"]},{"id":72001,"base":720,"types":["psychic","dark"]},{"id":52101,"base":521,"types":["normal","flying"],"female":true},{"id":59201,"base":592,"types":["water","ghost"],"female":true},{"id":59301,"base":593,"types":["water","ghost"],"female":true},{"id":66801,"base":668,"types":["fire","normal"],"female":true},{"id":67801,"base":678,"types":["psychic"]},{"id":66901,"base":669,"types":["fairy"]},{"id":67001,"base":670,"types":["fairy"]},{"id":67101,"base":671,"types":["fairy"]},{"id":66902,"base":669,"types":["fairy"]},{"id":67002,"base":670,"types":["fairy"]},{"id":67102,"base":671,"types":["fairy"]},{"id":66903,"base":669,"types":["fairy"]},{"id":67003,"base":670,"types":["fairy"]},{"id":67103,"base":671,"types":["fairy"]},{"id":66904,"base":669,"types":["fairy"]},{"id":67004,"base":670,"types":["fairy"]},{"id":67104,"base":671,"types":["fairy"]},{"id":71001,"base":710,"types":["ghost","grass"]},{"id":71101,"base":711,"types":["ghost","grass"]},{"id":71002,"base":710,"types":["ghost","grass"]},{"id":71102,"base":711,"types":["ghost","grass"]},{"id":71003,"base":710,"types":["ghost","grass"]},{"id":71103,"base":711,"types":["ghost","grass"]},{"id":66601,"base":666,"types":["bug","flying"]},{"id":66602,"base":666,"types":["bug","flying"]},{"id":66603,"base":666,"types":["bug","flying"]},{"id":66604,"base":666,"types":["bug","flying"]},{"id":66605,"base":666,"types":["bug","flying"]},{"id":66606,"base":666,"types":["bug","flying"]},{"id":66607,"base":666,"types":["bug","flying"]},{"id":66608,"base":666,"types":["bug","flying"]},{"id":66609,"base":666,"types":["bug","flying"]},{"id":66610,"base":666,"types":["bug","flying"]},{"id":66611,"base":666,"types":["bug","flying"]},{"id":66612,"base":666,"types":["bug","flying"]},{"id":66613,"base":666,"types":["bug","flying"]},{"id":66614,"base":666,"types":["bug","flying"]},{"id":66615,"base":666,"types":["bug","flying"]},{"id":66616,"base":666,"types":["bug","flying"]},{"id":66617,"base":666,"types":["bug","flying"]},{"id":66618,"base":666,"types":["bug","flying"]},{"id":66619,"base":666,"types":["bug","flying"]},{"id":67601,"base":676,"types":["normal"]},{"id":67602,"base":676,"types":["normal"]},{"id":67603,"base":676,"types":["normal"]},{"id":67604,"base":676,"types":["normal"]},{"id":67605,"base":676,"types":["normal"]},{"id":67606,"base":676,"types":["normal"]},{"id":67607,"base":676,"types":["normal"]},{"id":67608,"base":676,"types":["normal"]},{"id":67609,"base":676,"types":["normal"]},{"id":17201,"base":172,"types":["electric"]},{"id":42101,"base":421,"types":["grass"]},{"id":55001,"base":550,"types":["water"]},{"id":55501,"base":555,"types":["fire","psychic"]},{"id":68101,"base":681,"types":["steel","ghost"]}],
  "evolutions": {"1":[{"to":2,"level":16}],"2":[{"to":3,"level":32}],"4":[{"to":5,"level":16}],"5":[{"to":6,"level":36}],"7":[{"to":8,"level":16}],"8":[{"to":9,"level":36}],"10":[{"to":11,"level":7}],"11":[{"to":12,"level":10}],"13":[{"to":14,"level":7}],"14":[{"to":15,"level":10}],"16":[{"to":17,"level":18}],"17":[{"to":18,"level":36}],"19":[{"to":20,"level":20}],"21":[{"to":22,"level":20}],"23":[{"to":24,"level":22}],"25":[{"to":26,"item":"thunder-stone"}],"27":[{"to":28,"level":22}],"29":[{"to":30,"level":16}],"30":[{"to":31,"item":"moon-stone"}],"32":[{"to":33,"level":16}],"33":[{"to":34,"item":"moon-stone"}],"35":[{"to":36,"item":"moon-stone"}],"37":[{"to":38,"item":"fire-stone"}],"39":[{"to":40,"item":"moon-stone"}],"41":[{"to":42,"level":22}],"42":[{"to":169,"item":"soothe-bell"}],"43":[{"to":44,"level":21}],"44":[{"to":45,"item":"leaf-stone"},{"to":182,"item":"sun-stone"}],"46":[{"to":47,"level":24}],"48":[{"to":49,"level":31}],"50":[{"to":51,"level":26}],"52":[{"to":53,"level":28}],"54":[{"to":55,"level":33}],"56":[{"to":57,"level":28}],"58":[{"to":59,"item":"fire-stone"}],"60":[{"to":61,"level":25}],"61":[{"to":62,"item":"water-stone"},{"to":186,"item":"kings-rock"}],"63":[{"to":64,"level":16}],"64":[{"to":65,"item":"link-cable"}],"66":[{"to":67,"level":28}],"67":[{"to":68,"item":"link-cable"}],"69":[{"to":70,"level":21}],"70":[{"to":71,"item":"leaf-stone"}],"72":[{"to":73,"level":30}],"74":[{"to":75,"level":25}],"75":[{"to":76,"item":"link-cable"}],"77":[{"to":78,"level":40}],"79":[{"to":80,"level":37},{"to":199,"item":"kings-rock"}],"81":[{"to":82,"level":30}],"82":[{"to":462,"item":"thunder-stone"}],"84":[{"to":85,"level":31}],"86":[{"to":87,"level":34}],"88":[{"to":89,"level":38}],"90":[{"to":91,"item":"water-stone"}],"92":[{"to":93,"level":25}],"93":[{"to":94,"item":"link-cable"}],"95":[{"to":208,"item":"metal-coat"}],"96":[{"to":97,"level":26}],"98":[{"to":99,"level":28}],"100":[{"to":101,"level":30}],"102":[{"to":103,"item":"leaf-stone"}],"104":[{"to":105,"level":28}],"108":[{"to":463,"level":33}],"109":[{"to":110,"level":35}],"111":[{"to":112,"level":42}],"112":[{"to":464,"item":"protector"}],"113":[{"to":242,"item":"soothe-bell"}],"114":[{"to":465,"level":33}],"116":[{"to":117,"level":32}],"117":[{"to":230,"item":"dragon-scale"}],"118":[{"to":119,"level":33}],"120":[{"to":121,"item":"water-stone"}],"123":[{"to":212,"item":"metal-coat"}],"125":[{"to":466,"item":"electirizer"}],"126":[{"to":467,"item":"magmarizer"}],"129":[{"to":130,"level":20}],"133":[{"to":134,"item":"water-stone"},{"to":135,"item":"thunder-stone"},{"to":136,"item":"fire-stone"},{"to":196,"item":"soothe-bell"},{"to":197,"item":"soothe-bell"},{"to":470,"item":"leaf-stone"},{"to":471,"item":"ice-stone"},{"to":700,"item":"shiny-stone"}],"137":[{"to":233,"item":"up-grade"}],"138":[{"to":139,"level":40}],"140":[{"to":141,"level":40}],"147":[{"to":148,"level":30}],"148":[{"to":149,"level":55}],"152":[{"to":153,"level":16}],"153":[{"to":154,"level":32}],"155":[{"to":156,"level":14}],"156":[{"to":157,"level":36}],"158":[{"to":159,"level":18}],"159":[{"to":160,"level":30}],"161":[{"to":162,"level":15}],"163":[{"to":164,"level":20}],"165":[{"to":166,"level":18}],"167":[{"to":168,"level":22}],"170":[{"to":171,"level":27}],"172":[{"to":25,"item":"soothe-bell"}],"173":[{"to":35,"item":"soothe-bell"}],"174":[{"to":39,"item":"soothe-bell"}],"175":[{"to":176,"item":"soothe-bell"}],"176":[{"to":468,"item":"shiny-stone"}],"177":[{"to":178,"level":25}],"179":[{"to":180,"level":15}],"180":[{"to":181,"level":30}],"183":[{"to":184,"level":18}],"187":[{"to":188,"level":18}],"188":[{"to":189,"level":27}],"190":[{"to":424,"level":32}],"191":[{"to":192,"item":"sun-stone"}],"193":[{"to":469,"level":33}],"194":[{"to":195,"level":20}],"198":[{"to":430,"item":"dusk-stone"}],"200":[{"to":429,"item":"dusk-stone"}],"204":[{"to":205,"level":31}],"207":[{"to":472,"item":"razor-fang"}],"209":[{"to":210,"level":23}],"215":[{"to":461,"item":"razor-claw"}],"216":[{"to":217,"level":30}],"218":[{"to":219,"level":38}],"220":[{"to":221,"level":33}],"221":[{"to":473,"level":40}],"223":[{"to":224,"level":25}],"228":[{"to":229,"level":24}],"231":[{"to":232,"level":25}],"236":[{"to":106,"level":20},{"to":107,"level":20},{"to":237,"level":20}],"238":[{"to":124,"level":30}],"239":[{"to":125,"level":30}],"240":[{"to":126,"level":30}],"246":[{"to":247,"level":30}],"247":[{"to":248,"level":55}],"252":[{"to":253,"level":16}],"253":[{"to":254,"level":36}],"255":[{"to":256,"level":16}],"256":[{"to":257,"level":36}],"258":[{"to":259,"level":16}],"259":[{"to":260,"level":36}],"261":[{"to":262,"level":18}],"263":[{"to":264,"level":20}],"265":[{"to":266,"level":7},{"to":268,"level":7}],"266":[{"to":267,"level":10}],"268":[{"to":269,"level":10}],"270":[{"to":271,"level":14}],"271":[{"to":272,"item":"water-stone"}],"273":[{"to":274,"level":14}],"274":[{"to":275,"item":"leaf-stone"}],"276":[{"to":277,"level":22}],"278":[{"to":279,"level":25}],"280":[{"to":281,"level":20}],"281":[{"to":282,"level":30},{"to":475,"item":"dawn-stone"}],"283":[{"to":284,"level":22}],"285":[{"to":286,"level":23}],"287":[{"to":288,"level":18}],"288":[{"to":289,"level":36}],"290":[{"to":291,"level":20},{"to":292,"item":"shed-shell"}],"293":[{"to":294,"level":20}],"294":[{"to":295,"level":40}],"296":[{"to":297,"level":24}],"298":[{"to":183,"item":"soothe-bell"}],"299":[{"to":476,"item":"thunder-stone"}],"300":[{"to":301,"item":"moon-stone"}],"304":[{"to":305,"level":32}],"305":[{"to":306,"level":42}],"307":[{"to":308,"level":37}],"309":[{"to":310,"level":26}],"315":[{"to":407,"item":"shiny-stone"}],"316":[{"to":317,"level":26}],"318":[{"to":319,"level":30}],"320":[{"to":321,"level":40}],"322":[{"to":323,"level":33}],"325":[{"to":326,"level":32}],"328":[{"to":329,"level":35}],"329":[{"to":330,"level":45}],"331":[{"to":332,"level":32}],"333":[{"to":334,"level":35}],"339":[{"to":340,"level":30}],"341":[{"to":342,"level":30}],"343":[{"to":344,"level":36}],"345":[{"to":346,"level":40}],"347":[{"to":348,"level":40}],"349":[{"to":350,"item":"prism-scale"}],"353":[{"to":354,"level":37}],"355":[{"to":356,"level":37}],"356":[{"to":477,"item":"reaper-cloth"}],"360":[{"to":202,"level":15}],"361":[{"to":362,"level":42},{"to":478,"item":"dawn-stone"}],"363":[{"to":364,"level":32}],"364":[{"to":365,"level":44}],"366":[{"to":367,"item":"deep-sea-tooth"},{"to":368,"item":"deep-sea-scale"}],"371":[{"to":372,"level":30}],"372":[{"to":373,"level":50}],"374":[{"to":375,"level":20}],"375":[{"to":376,"level":45}],"387":[{"to":388,"level":18}],"388":[{"to":389,"level":32}],"390":[{"to":391,"level":14}],"391":[{"to":392,"level":36}],"393":[{"to":394,"level":16}],"394":[{"to":395,"level":36}],"396":[{"to":397,"level":14}],"397":[{"to":398,"level":34}],"399":[{"to":400,"level":15}],"401":[{"to":402,"level":10}],"403":[{"to":404,"level":15}],"404":[{"to":405,"level":30}],"406":[{"to":315,"item":"soothe-bell"}],"408":[{"to":409,"level":30}],"410":[{"to":411,"level":30}],"412":[{"to":413,"level":20},{"to":414,"level":20}],"415":[{"to":416,"level":21}],"418":[{"to":419,"level":26}],"420":[{"to":421,"level":25}],"422":[{"to":423,"level":30}],"425":[{"to":426,"level":28}],"427":[{"to":428,"item":"soothe-bell"}],"431":[{"to":432,"level":38}],"433":[{"to":358,"item":"soothe-bell"}],"434":[{"to":435,"level":34}],"436":[{"to":437,"level":33}],"438":[{"to":185,"level":17}],"439":[{"to":122,"level":18}],"440":[{"to":113,"item":"oval-stone"}],"443":[{"to":444,"level":24}],"444":[{"to":445,"level":48}],"446":[{"to":143,"item":"soothe-bell"}],"447":[{"to":448,"item":"soothe-bell"}],"449":[{"to":450,"level":34}],"451":[{"to":452,"level":40}],"453":[{"to":454,"level":37}],"456":[{"to":457,"level":31}],"458":[{"to":226,"level":1,"party":223}],"459":[{"to":460,"level":40}],"495":[{"to":496,"level":17}],"496":[{"to":497,"level":36}],"498":[{"to":499,"level":17}],"499":[{"to":500,"level":36}],"501":[{"to":502,"level":17}],"502":[{"to":503,"level":36}],"504":[{"to":505,"level":20}],"506":[{"to":507,"level":16}],"507":[{"to":508,"level":32}],"509":[{"to":510,"level":20}],"511":[{"to":512,"item":"leaf-stone"}],"513":[{"to":514,"item":"fire-stone"}],"515":[{"to":516,"item":"water-stone"}],"517":[{"to":518,"item":"moon-stone"}],"519":[{"to":520,"level":21}],"520":[{"to":521,"level":32}],"522":[{"to":523,"level":27}],"524":[{"to":525,"level":25}],"525":[{"to":526,"item":"link-cable"}],"527":[{"to":528,"item":"soothe-bell"}],"529":[{"to":530,"level":31}],"532":[{"to":533,"level":25}],"533":[{"to":534,"item":"link-cable"}],"535":[{"to":536,"level":25}],"536":[{"to":537,"level":36}],"540":[{"to":541,"level":20}],"541":[{"to":542,"item":"soothe-bell"}],"543":[{"to":544,"level":22}],"544":[{"to":545,"level":30}],"546":[{"to":547,"item":"sun-stone"}],"548":[{"to":549,"item":"sun-stone"}],"551":[{"to":552,"level":29}],"552":[{"to":553,"level":40}],"554":[{"to":555,"level":35}],"557":[{"to":558,"level":34}],"559":[{"to":560,"level":39}],"562":[{"to":563,"level":34}],"564":[{"to":565,"level":37}],"566":[{"to":567,"level":37}],"568":[{"to":569,"level":36}],"570":[{"to":571,"level":30}],"572":[{"to":573,"item":"shiny-stone"}],"574":[{"to":575,"level":32}],"575":[{"to":576,"level":41}],"577":[{"to":578,"level":32}],"578":[{"to":579,"level":41}],"580":[{"to":581,"level":35}],"582":[{"to":583,"level":35}],"583":[{"to":584,"level":47}],"585":[{"to":586,"level":34}],"588":[{"to":589,"level":1,"party":616}],"590":[{"to":591,"level":39}],"592":[{"to":593,"level":40}],"595":[{"to":596,"level":36}],"597":[{"to":598,"level":40}],"599":[{"to":600,"level":38}],"600":[{"to":601,"level":49}],"602":[{"to":603,"level":39}],"603":[{"to":604,"item":"thunder-stone"}],"605":[{"to":606,"level":42}],"607":[{"to":608,"level":41}],"608":[{"to":609,"item":"dusk-stone"}],"610":[{"to":611,"level":38}],"611":[{"to":612,"level":48}],"613":[{"to":614,"level":37}],"616":[{"to":617,"level":1,"party":588}],"619":[{"to":620,"level":50}],"622":[{"to":623,"level":43}],"624":[{"to":625,"level":52}],"627":[{"to":628,"level":54}],"629":[{"to":630,"level":54}],"633":[{"to":634,"level":50}],"634":[{"to":635,"level":64}],"636":[{"to":637,"level":59}],"650":[{"to":651,"level":16}],"651":[{"to":652,"level":36}],"653":[{"to":654,"level":16}],"654":[{"to":655,"level":36}],"656":[{"to":657,"level":16}],"657":[{"to":658,"level":36}],"659":[{"to":660,"level":20}],"661":[{"to":662,"level":17}],"662":[{"to":663,"level":35}],"664":[{"to":665,"level":9}],"665":[{"to":666,"level":12}],"667":[{"to":668,"level":35}],"669":[{"to":670,"level":19}],"670":[{"to":671,"item":"shiny-stone"}],"672":[{"to":673,"level":32}],"674":[{"to":675,"level":32}],"677":[{"to":678,"level":25},{"to":67801,"level":25}],"679":[{"to":680,"level":35}],"680":[{"to":681,"item":"dusk-stone"},{"to":68101,"item":"dawn-stone"}],"682":[{"to":683,"item":"sachet"}],"684":[{"to":685,"item":"whipped-dream"}],"686":[{"to":687,"level":30}],"688":[{"to":689,"level":39}],"690":[{"to":691,"level":48}],"692":[{"to":693,"level":37}],"694":[{"to":695,"item":"sun-stone"}],"696":[{"to":697,"level":39}],"698":[{"to":699,"level":39}],"704":[{"to":705,"level":40}],"705":[{"to":706,"level":50,"weather":["rain","storm","fog"]}],"708":[{"to":709,"item":"link-cable"}],"710":[{"to":711,"item":"link-cable"}],"712":[{"to":713,"level":37}],"714":[{"to":715,"level":48}],"41201":[{"to":41301,"level":20},{"to":414,"level":20}],"41202":[{"to":41302,"level":20},{"to":414,"level":20}],"42201":[{"to":42301,"level":30}],"58501":[{"to":58601,"level":34}],"58502":[{"to":58602,"level":34}],"58503":[{"to":58603,"level":34}],"59201":[{"to":59301,"level":40}],"66901":[{"to":67001,"level":19}],"66902":[{"to":67002,"level":19}],"66903":[{"to":67003,"level":19}],"66904":[{"to":67004,"level":19}],"67001":[{"to":67101,"item":"shiny-stone"}],"67002":[{"to":67102,"item":"shiny-stone"}],"67003":[{"to":67103,"item":"shiny-stone"}],"67004":[{"to":67104,"item":"shiny-stone"}],"71001":[{"to":71101,"item":"link-cable"}],"71002":[{"to":71102,"item":"link-cable"}],"71003":[{"to":71103,"item":"link-cable"}]},
  "prevo": {"2":{"from":1,"to":2,"level":16},"3":{"from":2,"to":3,"level":32},"5":{"from":4,"to":5,"level":16},"6":{"from":5,"to":6,"level":36},"8":{"from":7,"to":8,"level":16},"9":{"from":8,"to":9,"level":36},"11":{"from":10,"to":11,"level":7},"12":{"from":11,"to":12,"level":10},"14":{"from":13,"to":14,"level":7},"15":{"from":14,"to":15,"level":10},"17":{"from":16,"to":17,"level":18},"18":{"from":17,"to":18,"level":36},"20":{"from":19,"to":20,"level":20},"22":{"from":21,"to":22,"level":20},"24":{"from":23,"to":24,"level":22},"25":{"from":172,"to":25,"item":"soothe-bell"},"26":{"from":25,"to":26,"item":"thunder-stone"},"28":{"from":27,"to":28,"level":22},"30":{"from":29,"to":30,"level":16},"31":{"from":30,"to":31,"item":"moon-stone"},"33":{"from":32,"to":33,"level":16},"34":{"from":33,"to":34,"item":"moon-stone"},"35":{"from":173,"to":35,"item":"soothe-bell"},"36":{"from":35,"to":36,"item":"moon-stone"},"38":{"from":37,"to":38,"item":"fire-stone"},"39":{"from":174,"to":39,"item":"soothe-bell"},"40":{"from":39,"to":40,"item":"moon-stone"},"42":{"from":41,"to":42,"level":22},"44":{"from":43,"to":44,"level":21},"45":{"from":44,"to":45,"item":"leaf-stone"},"47":{"from":46,"to":47,"level":24},"49":{"from":48,"to":49,"level":31},"51":{"from":50,"to":51,"level":26},"53":{"from":52,"to":53,"level":28},"55":{"from":54,"to":55,"level":33},"57":{"from":56,"to":57,"level":28},"59":{"from":58,"to":59,"item":"fire-stone"},"61":{"from":60,"to":61,"level":25},"62":{"from":61,"to":62,"item":"water-stone"},"64":{"from":63,"to":64,"level":16},"65":{"from":64,"to":65,"item":"link-cable"},"67":{"from":66,"to":67,"level":28},"68":{"from":67,"to":68,"item":"link-cable"},"70":{"from":69,"to":70,"level":21},"71":{"from":70,"to":71,"item":"leaf-stone"},"73":{"from":72,"to":73,"level":30},"75":{"from":74,"to":75,"level":25},"76":{"from":75,"to":76,"item":"link-cable"},"78":{"from":77,"to":78,"level":40},"80":{"from":79,"to":80,"level":37},"82":{"from":81,"to":82,"level":30},"85":{"from":84,"to":85,"level":31},"87":{"from":86,"to":87,"level":34},"89":{"from":88,"to":89,"level":38},"91":{"from":90,"to":91,"item":"water-stone"},"93":{"from":92,"to":93,"level":25},"94":{"from":93,"to":94,"item":"link-cable"},"97":{"from":96,"to":97,"level":26},"99":{"from":98,"to":99,"level":28},"101":{"from":100,"to":101,"level":30},"103":{"from":102,"to":103,"item":"leaf-stone"},"105":{"from":104,"to":105,"level":28},"106":{"from":236,"to":106,"level":20},"107":{"from":236,"to":107,"level":20},"110":{"from":109,"to":110,"level":35},"112":{"from":111,"to":112,"level":42},"113":{"from":440,"to":113,"item":"oval-stone"},"117":{"from":116,"to":117,"level":32},"119":{"from":118,"to":119,"level":33},"121":{"from":120,"to":121,"item":"water-stone"},"122":{"from":439,"to":122,"level":18},"124":{"from":238,"to":124,"level":30},"125":{"from":239,"to":125,"level":30},"126":{"from":240,"to":126,"level":30},"130":{"from":129,"to":130,"level":20},"134":{"from":133,"to":134,"item":"water-stone"},"135":{"from":133,"to":135,"item":"thunder-stone"},"136":{"from":133,"to":136,"item":"fire-stone"},"139":{"from":138,"to":139,"level":40},"141":{"from":140,"to":141,"level":40},"143":{"from":446,"to":143,"item":"soothe-bell"},"148":{"from":147,"to":148,"level":30},"149":{"from":148,"to":149,"level":55},"153":{"from":152,"to":153,"level":16},"154":{"from":153,"to":154,"level":32},"156":{"from":155,"to":156,"level":14},"157":{"from":156,"to":157,"level":36},"159":{"from":158,"to":159,"level":18},"160":{"from":159,"to":160,"level":30},"162":{"from":161,"to":162,"level":15},"164":{"from":163,"to":164,"level":20},"166":{"from":165,"to":166,"level":18},"168":{"from":167,"to":168,"level":22},"169":{"from":42,"to":169,"item":"soothe-bell"},"171":{"from":170,"to":171,"level":27},"176":{"from":175,"to":176,"item":"soothe-bell"},"178":{"from":177,"to":178,"level":25},"180":{"from":179,"to":180,"level":15},"181":{"from":180,"to":181,"level":30},"182":{"from":44,"to":182,"item":"sun-stone"},"183":{"from":298,"to":183,"item":"soothe-bell"},"184":{"from":183,"to":184,"level":18},"185":{"from":438,"to":185,"level":17},"186":{"from":61,"to":186,"item":"kings-rock"},"188":{"from":187,"to":188,"level":18},"189":{"from":188,"to":189,"level":27},"192":{"from":191,"to":192,"item":"sun-stone"},"195":{"from":194,"to":195,"level":20},"196":{"from":133,"to":196,"item":"soothe-bell"},"197":{"from":133,"to":197,"item":"soothe-bell"},"199":{"from":79,"to":199,"item":"kings-rock"},"202":{"from":360,"to":202,"level":15},"205":{"from":204,"to":205,"level":31},"208":{"from":95,"to":208,"item":"metal-coat"},"210":{"from":209,"to":210,"level":23},"212":{"from":123,"to":212,"item":"metal-coat"},"217":{"from":216,"to":217,"level":30},"219":{"from":218,"to":219,"level":38},"221":{"from":220,"to":221,"level":33},"224":{"from":223,"to":224,"level":25},"226":{"from":458,"to":226,"level":1,"party":223},"229":{"from":228,"to":229,"level":24},"230":{"from":117,"to":230,"item":"dragon-scale"},"232":{"from":231,"to":232,"level":25},"233":{"from":137,"to":233,"item":"up-grade"},"237":{"from":236,"to":237,"level":20},"242":{"from":113,"to":242,"item":"soothe-bell"},"247":{"from":246,"to":247,"level":30},"248":{"from":247,"to":248,"level":55},"253":{"from":252,"to":253,"level":16},"254":{"from":253,"to":254,"level":36},"256":{"from":255,"to":256,"level":16},"257":{"from":256,"to":257,"level":36},"259":{"from":258,"to":259,"level":16},"260":{"from":259,"to":260,"level":36},"262":{"from":261,"to":262,"level":18},"264":{"from":263,"to":264,"level":20},"266":{"from":265,"to":266,"level":7},"267":{"from":266,"to":267,"level":10},"268":{"from":265,"to":268,"level":7},"269":{"from":268,"to":269,"level":10},"271":{"from":270,"to":271,"level":14},"272":{"from":271,"to":272,"item":"water-stone"},"274":{"from":273,"to":274,"level":14},"275":{"from":274,"to":275,"item":"leaf-stone"},"277":{"from":276,"to":277,"level":22},"279":{"from":278,"to":279,"level":25},"281":{"from":280,"to":281,"level":20},"282":{"from":281,"to":282,"level":30},"284":{"from":283,"to":284,"level":22},"286":{"from":285,"to":286,"level":23},"288":{"from":287,"to":288,"level":18},"289":{"from":288,"to":289,"level":36},"291":{"from":290,"to":291,"level":20},"292":{"from":290,"to":292,"item":"shed-shell"},"294":{"from":293,"to":294,"level":20},"295":{"from":294,"to":295,"level":40},"297":{"from":296,"to":297,"level":24},"301":{"from":300,"to":301,"item":"moon-stone"},"305":{"from":304,"to":305,"level":32},"306":{"from":305,"to":306,"level":42},"308":{"from":307,"to":308,"level":37},"310":{"from":309,"to":310,"level":26},"315":{"from":406,"to":315,"item":"soothe-bell"},"317":{"from":316,"to":317,"level":26},"319":{"from":318,"to":319,"level":30},"321":{"from":320,"to":321,"level":40},"323":{"from":322,"to":323,"level":33},"326":{"from":325,"to":326,"level":32},"329":{"from":328,"to":329,"level":35},"330":{"from":329,"to":330,"level":45},"332":{"from":331,"to":332,"level":32},"334":{"from":333,"to":334,"level":35},"340":{"from":339,"to":340,"level":30},"342":{"from":341,"to":342,"level":30},"344":{"from":343,"to":344,"level":36},"346":{"from":345,"to":346,"level":40},"348":{"from":347,"to":348,"level":40},"350":{"from":349,"to":350,"item":"prism-scale"},"354":{"from":353,"to":354,"level":37},"356":{"from":355,"to":356,"level":37},"358":{"from":433,"to":358,"item":"soothe-bell"},"362":{"from":361,"to":362,"level":42},"364":{"from":363,"to":364,"level":32},"365":{"from":364,"to":365,"level":44},"367":{"from":366,"to":367,"item":"deep-sea-tooth"},"368":{"from":366,"to":368,"item":"deep-sea-scale"},"372":{"from":371,"to":372,"level":30},"373":{"from":372,"to":373,"level":50},"375":{"from":374,"to":375,"level":20},"376":{"from":375,"to":376,"level":45},"388":{"from":387,"to":388,"level":18},"389":{"from":388,"to":389,"level":32},"391":{"from":390,"to":391,"level":14},"392":{"from":391,"to":392,"level":36},"394":{"from":393,"to":394,"level":16},"395":{"from":394,"to":395,"level":36},"397":{"from":396,"to":397,"level":14},"398":{"from":397,"to":398,"level":34},"400":{"from":399,"to":400,"level":15},"402":{"from":401,"to":402,"level":10},"404":{"from":403,"to":404,"level":15},"405":{"from":404,"to":405,"level":30},"407":{"from":315,"to":407,"item":"shiny-stone"},"409":{"from":408,"to":409,"level":30},"411":{"from":410,"to":411,"level":30},"413":{"from":412,"to":413,"level":20},"414":{"from":412,"to":414,"level":20},"416":{"from":415,"to":416,"level":21},"419":{"from":418,"to":419,"level":26},"421":{"from":420,"to":421,"level":25},"423":{"from":422,"to":423,"level":30},"424":{"from":190,"to":424,"level":32},"426":{"from":425,"to":426,"level":28},"428":{"from":427,"to":428,"item":"soothe-bell"},"429":{"from":200,"to":429,"item":"dusk-stone"},"430":{"from":198,"to":430,"item":"dusk-stone"},"432":{"from":431,"to":432,"level":38},"435":{"from":434,"to":435,"level":34},"437":{"from":436,"to":437,"level":33},"444":{"from":443,"to":444,"level":24},"445":{"from":444,"to":445,"level":48},"448":{"from":447,"to":448,"item":"soothe-bell"},"450":{"from":449,"to":450,"level":34},"452":{"from":451,"to":452,"level":40},"454":{"from":453,"to":454,"level":37},"457":{"from":456,"to":457,"level":31},"460":{"from":459,"to":460,"level":40},"461":{"from":215,"to":461,"item":"razor-claw"},"462":{"from":82,"to":462,"item":"thunder-stone"},"463":{"from":108,"to":463,"level":33},"464":{"from":112,"to":464,"item":"protector"},"465":{"from":114,"to":465,"level":33},"466":{"from":125,"to":466,"item":"electirizer"},"467":{"from":126,"to":467,"item":"magmarizer"},"468":{"from":176,"to":468,"item":"shiny-stone"},"469":{"from":193,"to":469,"level":33},"470":{"from":133,"to":470,"item":"leaf-stone"},"471":{"from":133,"to":471,"item":"ice-stone"},"472":{"from":207,"to":472,"item":"razor-fang"},"473":{"from":221,"to":473,"level":40},"475":{"from":281,"to":475,"item":"dawn-stone"},"476":{"from":299,"to":476,"item":"thunder-stone"},"477":{"from":356,"to":477,"item":"reaper-cloth"},"478":{"from":361,"to":478,"item":"dawn-stone"},"496":{"from":495,"to":496,"level":17},"497":{"from":496,"to":497,"level":36},"499":{"from":498,"to":499,"level":17},"500":{"from":499,"to":500,"level":36},"502":{"from":501,"to":502,"level":17},"503":{"from":502,"to":503,"level":36},"505":{"from":504,"to":505,"level":20},"507":{"from":506,"to":507,"level":16},"508":{"from":507,"to":508,"level":32},"510":{"from":509,"to":510,"level":20},"512":{"from":511,"to":512,"item":"leaf-stone"},"514":{"from":513,"to":514,"item":"fire-stone"},"516":{"from":515,"to":516,"item":"water-stone"},"518":{"from":517,"to":518,"item":"moon-stone"},"520":{"from":519,"to":520,"level":21},"521":{"from":520,"to":521,"level":32},"523":{"from":522,"to":523,"level":27},"525":{"from":524,"to":525,"level":25},"526":{"from":525,"to":526,"item":"link-cable"},"528":{"from":527,"to":528,"item":"soothe-bell"},"530":{"from":529,"to":530,"level":31},"533":{"from":532,"to":533,"level":25},"534":{"from":533,"to":534,"item":"link-cable"},"536":{"from":535,"to":536,"level":25},"537":{"from":536,"to":537,"level":36},"541":{"from":540,"to":541,"level":20},"542":{"from":541,"to":542,"item":"soothe-bell"},"544":{"from":543,"to":544,"level":22},"545":{"from":544,"to":545,"level":30},"547":{"from":546,"to":547,"item":"sun-stone"},"549":{"from":548,"to":549,"item":"sun-stone"},"552":{"from":551,"to":552,"level":29},"553":{"from":552,"to":553,"level":40},"555":{"from":554,"to":555,"level":35},"558":{"from":557,"to":558,"level":34},"560":{"from":559,"to":560,"level":39},"563":{"from":562,"to":563,"level":34},"565":{"from":564,"to":565,"level":37},"567":{"from":566,"to":567,"level":37},"569":{"from":568,"to":569,"level":36},"571":{"from":570,"to":571,"level":30},"573":{"from":572,"to":573,"item":"shiny-stone"},"575":{"from":574,"to":575,"level":32},"576":{"from":575,"to":576,"level":41},"578":{"from":577,"to":578,"level":32},"579":{"from":578,"to":579,"level":41},"581":{"from":580,"to":581,"level":35},"583":{"from":582,"to":583,"level":35},"584":{"from":583,"to":584,"level":47},"586":{"from":585,"to":586,"level":34},"589":{"from":588,"to":589,"level":1,"party":616},"591":{"from":590,"to":591,"level":39},"593":{"from":592,"to":593,"level":40},"596":{"from":595,"to":596,"level":36},"598":{"from":597,"to":598,"level":40},"600":{"from":599,"to":600,"level":38},"601":{"from":600,"to":601,"level":49},"603":{"from":602,"to":603,"level":39},"604":{"from":603,"to":604,"item":"thunder-stone"},"606":{"from":605,"to":606,"level":42},"608":{"from":607,"to":608,"level":41},"609":{"from":608,"to":609,"item":"dusk-stone"},"611":{"from":610,"to":611,"level":38},"612":{"from":611,"to":612,"level":48},"614":{"from":613,"to":614,"level":37},"617":{"from":616,"to":617,"level":1,"party":588},"620":{"from":619,"to":620,"level":50},"623":{"from":622,"to":623,"level":43},"625":{"from":624,"to":625,"level":52},"628":{"from":627,"to":628,"level":54},"630":{"from":629,"to":630,"level":54},"634":{"from":633,"to":634,"level":50},"635":{"from":634,"to":635,"level":64},"637":{"from":636,"to":637,"level":59},"651":{"from":650,"to":651,"level":16},"652":{"from":651,"to":652,"level":36},"654":{"from":653,"to":654,"level":16},"655":{"from":654,"to":655,"level":36},"657":{"from":656,"to":657,"level":16},"658":{"from":657,"to":658,"level":36},"660":{"from":659,"to":660,"level":20},"662":{"from":661,"to":662,"level":17},"663":{"from":662,"to":663,"level":35},"665":{"from":664,"to":665,"level":9},"666":{"from":665,"to":666,"level":12},"668":{"from":667,"to":668,"level":35},"670":{"from":669,"to":670,"level":19},"671":{"from":670,"to":671,"item":"shiny-stone"},"673":{"from":672,"to":673,"level":32},"675":{"from":674,"to":675,"level":32},"678":{"from":677,"to":678,"level":25},"680":{"from":679,"to":680,"level":35},"681":{"from":680,"to":681,"item":"dusk-stone"},"683":{"from":682,"to":683,"item":"sachet"},"685":{"from":684,"to":685,"item":"whipped-dream"},"687":{"from":686,"to":687,"level":30},"689":{"from":688,"to":689,"level":39},"691":{"from":690,"to":691,"level":48},"693":{"from":692,"to":693,"level":37},"695":{"from":694,"to":695,"item":"sun-stone"},"697":{"from":696,"to":697,"level":39},"699":{"from":698,"to":699,"level":39},"700":{"from":133,"to":700,"item":"shiny-stone"},"705":{"from":704,"to":705,"level":40},"706":{"from":705,"to":706,"level":50,"weather":["rain","storm","fog"]},"709":{"from":708,"to":709,"item":"link-cable"},"711":{"from":710,"to":711,"item":"link-cable"},"713":{"from":712,"to":713,"level":37},"715":{"from":714,"to":715,"level":48},"41301":{"from":41201,"to":41301,"level":20},"41302":{"from":41202,"to":41302,"level":20},"42301":{"from":42201,"to":42301,"level":30},"58601":{"from":58501,"to":58601,"level":34},"58602":{"from":58502,"to":58602,"level":34},"58603":{"from":58503,"to":58603,"level":34},"59301":{"from":59201,"to":59301,"level":40},"67001":{"from":66901,"to":67001,"level":19},"67002":{"from":66902,"to":67002,"level":19},"67003":{"from":66903,"to":67003,"level":19},"67004":{"from":66904,"to":67004,"level":19},"67101":{"from":67001,"to":67101,"item":"shiny-stone"},"67102":{"from":67002,"to":67102,"item":"shiny-stone"},"67103":{"from":67003,"to":67103,"item":"shiny-stone"},"67104":{"from":67004,"to":67104,"item":"shiny-stone"},"67801":{"from":677,"to":67801,"level":25},"68101":{"from":680,"to":68101,"item":"dawn-stone"},"71101":{"from":71001,"to":71101,"item":"link-cable"},"71102":{"from":71002,"to":71102,"item":"link-cable"},"71103":{"from":71003,"to":71103,"item":"link-cable"}},
  "tiers": {"1":"rare","2":"rare","3":"rare","4":"rare","5":"rare","6":"rare","7":"rare","8":"rare","9":"rare","10":"common","11":"uncommon","12":"uncommon","13":"common","14":"uncommon","15":"uncommon","16":"common","17":"uncommon","18":"uncommon","19":"common","20":"uncommon","21":"common","22":"uncommon","23":"common","24":"uncommon","25":"common","26":"uncommon","27":"common","28":"uncommon","29":"common","30":"uncommon","31":"uncommon","32":"common","33":"uncommon","34":"uncommon","35":"common","36":"uncommon","37":"common","38":"uncommon","39":"common","40":"uncommon","41":"common","42":"uncommon","43":"common","44":"uncommon","45":"uncommon","46":"common","47":"uncommon","48":"common","49":"uncommon","50":"common","51":"uncommon","52":"common","53":"uncommon","54":"common","55":"uncommon","56":"common","57":"uncommon","58":"common","59":"uncommon","60":"common","61":"uncommon","62":"uncommon","63":"common","64":"uncommon","65":"rare","66":"common","67":"uncommon","68":"uncommon","69":"common","70":"uncommon","71":"uncommon","72":"common","73":"uncommon","74":"common","75":"uncommon","76":"uncommon","77":"common","78":"uncommon","79":"common","80":"uncommon","81":"common","82":"uncommon","83":"common","84":"common","85":"uncommon","86":"common","87":"uncommon","88":"common","89":"uncommon","90":"uncommon","91":"rare","92":"common","93":"uncommon","94":"rare","95":"common","96":"common","97":"uncommon","98":"common","99":"uncommon","100":"common","101":"uncommon","102":"common","103":"uncommon","104":"common","105":"uncommon","106":"rare","107":"rare","108":"uncommon","109":"common","110":"uncommon","111":"uncommon","112":"uncommon","113":"rare","114":"common","115":"uncommon","116":"common","117":"uncommon","118":"common","119":"uncommon","120":"common","121":"uncommon","122":"uncommon","123":"rare","124":"rare","125":"rare","126":"rare","127":"rare","128":"uncommon","129":"common","130":"rare","131":"rare","132":"rare","133":"uncommon","134":"rare","135":"rare","136":"rare","137":"rare","138":"rare","139":"rare","140":"rare","141":"rare","142":"rare","143":"rare","144":"legendary","145":"legendary","146":"legendary","147":"rare","148":"rare","149":"rare","150":"legendary","151":"legendary","152":"rare","153":"rare","154":"rare","155":"rare","156":"rare","157":"rare","158":"rare","159":"rare","160":"rare","161":"common","162":"uncommon","163":"common","164":"uncommon","165":"common","166":"uncommon","167":"common","168":"uncommon","169":"uncommon","170":"common","171":"uncommon","172":"common","173":"common","174":"common","175":"common","176":"rare","177":"common","178":"uncommon","179":"common","180":"uncommon","181":"rare","182":"uncommon","183":"common","184":"uncommon","185":"uncommon","186":"uncommon","187":"common","188":"uncommon","189":"uncommon","190":"common","191":"common","192":"uncommon","193":"common","194":"common","195":"uncommon","196":"rare","197":"rare","198":"common","199":"uncommon","200":"common","201":"common","202":"uncommon","203":"common","204":"common","205":"uncommon","206":"rare","207":"common","208":"rare","209":"common","210":"uncommon","211":"uncommon","212":"rare","213":"rare","214":"rare","215":"common","216":"common","217":"uncommon","218":"common","219":"uncommon","220":"common","221":"uncommon","222":"uncommon","223":"common","224":"uncommon","225":"common","226":"rare","227":"uncommon","228":"common","229":"rare","230":"uncommon","231":"common","232":"uncommon","233":"rare","234":"common","235":"common","236":"uncommon","237":"rare","238":"rare","239":"rare","240":"rare","241":"common","242":"rare","243":"legendary","244":"legendary","245":"legendary","246":"rare","247":"rare","248":"rare","249":"legendary","250":"legendary","251":"legendary","252":"rare","253":"rare","254":"rare","255":"rare","256":"rare","257":"rare","258":"rare","259":"rare","260":"rare","261":"common","262":"uncommon","263":"common","264":"uncommon","265":"common","266":"uncommon","267":"uncommon","268":"uncommon","269":"uncommon","270":"common","271":"uncommon","272":"uncommon","273":"common","274":"uncommon","275":"uncommon","276":"common","277":"uncommon","278":"common","279":"uncommon","280":"uncommon","281":"uncommon","282":"rare","283":"uncommon","284":"uncommon","285":"common","286":"uncommon","287":"rare","288":"rare","289":"rare","290":"common","291":"uncommon","292":"uncommon","293":"common","294":"uncommon","295":"uncommon","296":"common","297":"uncommon","298":"common","299":"common","300":"common","301":"uncommon","302":"uncommon","303":"uncommon","304":"common","305":"uncommon","306":"rare","307":"common","308":"uncommon","309":"common","310":"uncommon","311":"uncommon","312":"uncommon","313":"uncommon","314":"uncommon","315":"common","316":"common","317":"uncommon","318":"common","319":"uncommon","320":"common","321":"uncommon","322":"common","323":"uncommon","324":"common","325":"common","326":"uncommon","327":"common","328":"common","329":"uncommon","330":"uncommon","331":"common","332":"uncommon","333":"common","334":"uncommon","335":"common","336":"common","337":"uncommon","338":"uncommon","339":"common","340":"uncommon","341":"common","342":"uncommon","343":"common","344":"uncommon","345":"rare","346":"rare","347":"rare","348":"rare","349":"rare","350":"rare","351":"rare","352":"uncommon","353":"common","354":"uncommon","355":"common","356":"uncommon","357":"uncommon","358":"uncommon","359":"uncommon","360":"common","361":"common","362":"uncommon","363":"common","364":"uncommon","365":"uncommon","366":"common","367":"uncommon","368":"uncommon","369":"uncommon","370":"common","371":"rare","372":"rare","373":"rare","374":"rare","375":"rare","376":"rare","377":"legendary","378":"legendary","379":"legendary","380":"legendary","381":"legendary","382":"legendary","383":"legendary","384":"legendary","385":"legendary","386":"legendary","387":"rare","388":"rare","389":"rare","390":"rare","391":"rare","392":"rare","393":"rare","394":"rare","395":"rare","396":"common","397":"uncommon","398":"uncommon","399":"common","400":"uncommon","401":"common","402":"uncommon","403":"common","404":"uncommon","405":"uncommon","406":"common","407":"uncommon","408":"rare","409":"rare","410":"rare","411":"rare","412":"common","413":"uncommon","414":"uncommon","415":"common","416":"uncommon","417":"common","418":"common","419":"uncommon","420":"uncommon","421":"uncommon","422":"common","423":"uncommon","424":"uncommon","425":"common","426":"uncommon","427":"common","428":"uncommon","429":"uncommon","430":"uncommon","431":"common","432":"uncommon","433":"uncommon","434":"common","435":"uncommon","436":"common","437":"uncommon","438":"common","439":"common","440":"common","441":"uncommon","442":"rare","443":"rare","444":"rare","445":"rare","446":"uncommon","447":"uncommon","448":"rare","449":"common","450":"uncommon","451":"common","452":"uncommon","453":"common","454":"uncommon","455":"uncommon","456":"common","457":"uncommon","458":"rare","459":"common","460":"uncommon","461":"uncommon","462":"uncommon","463":"rare","464":"uncommon","465":"uncommon","466":"rare","467":"rare","468":"rare","469":"uncommon","470":"rare","471":"rare","472":"uncommon","473":"uncommon","474":"rare","475":"rare","476":"uncommon","477":"uncommon","478":"uncommon","479":"rare","480":"legendary","481":"legendary","482":"legendary","483":"legendary","484":"legendary","485":"legendary","486":"legendary","487":"legendary","488":"legendary","489":"legendary","490":"legendary","491":"legendary","492":"legendary","493":"legendary","494":"legendary","495":"rare","496":"rare","497":"rare","498":"rare","499":"rare","500":"rare","501":"rare","502":"rare","503":"rare","504":"common","505":"uncommon","506":"common","507":"uncommon","508":"uncommon","509":"common","510":"uncommon","511":"uncommon","512":"rare","513":"uncommon","514":"rare","515":"uncommon","516":"rare","517":"common","518":"uncommon","519":"common","520":"uncommon","521":"uncommon","522":"common","523":"uncommon","524":"common","525":"uncommon","526":"uncommon","527":"common","528":"uncommon","529":"rare","530":"rare","531":"rare","532":"common","533":"uncommon","534":"uncommon","535":"uncommon","536":"uncommon","537":"uncommon","538":"uncommon","539":"uncommon","540":"uncommon","541":"uncommon","542":"uncommon","543":"common","544":"uncommon","545":"uncommon","546":"common","547":"uncommon","548":"common","549":"uncommon","550":"common","551":"common","552":"uncommon","553":"uncommon","554":"common","555":"uncommon","556":"rare","557":"common","558":"uncommon","559":"common","560":"uncommon","561":"common","562":"common","563":"uncommon","564":"rare","565":"rare","566":"rare","567":"rare","568":"common","569":"uncommon","570":"rare","571":"rare","572":"common","573":"uncommon","574":"common","575":"uncommon","576":"uncommon","577":"common","578":"uncommon","579":"uncommon","580":"rare","581":"rare","582":"common","583":"uncommon","584":"uncommon","585":"common","586":"uncommon","587":"rare","588":"common","589":"uncommon","590":"common","591":"uncommon","592":"common","593":"uncommon","594":"rare","595":"common","596":"uncommon","597":"common","598":"uncommon","599":"common","600":"uncommon","601":"uncommon","602":"uncommon","603":"uncommon","604":"rare","605":"common","606":"uncommon","607":"common","608":"uncommon","609":"uncommon","610":"rare","611":"rare","612":"rare","613":"common","614":"uncommon","615":"rare","616":"common","617":"uncommon","618":"common","619":"uncommon","620":"rare","621":"uncommon","622":"common","623":"uncommon","624":"common","625":"uncommon","626":"rare","627":"uncommon","628":"rare","629":"uncommon","630":"rare","631":"uncommon","632":"common","633":"rare","634":"rare","635":"rare","636":"rare","637":"rare","638":"legendary","639":"legendary","640":"legendary","641":"legendary","642":"legendary","643":"legendary","644":"legendary","645":"legendary","646":"legendary","647":"legendary","648":"legendary","649":"legendary","650":"rare","651":"rare","652":"rare","653":"rare","654":"rare","655":"rare","656":"rare","657":"rare","658":"rare","659":"common","660":"uncommon","661":"common","662":"uncommon","663":"uncommon","664":"common","665":"uncommon","666":"uncommon","667":"uncommon","668":"rare","669":"uncommon","670":"uncommon","671":"rare","672":"uncommon","673":"rare","674":"common","675":"uncommon","676":"uncommon","677":"common","678":"uncommon","679":"uncommon","680":"uncommon","681":"rare","682":"rare","683":"rare","684":"rare","685":"rare","686":"uncommon","687":"rare","688":"uncommon","689":"rare","690":"common","691":"uncommon","692":"uncommon","693":"rare","694":"common","695":"uncommon","696":"rare","697":"rare","698":"rare","699":"rare","700":"rare","701":"rare","702":"rare","703":"rare","704":"rare","705":"rare","706":"rare","707":"rare","708":"common","709":"uncommon","710":"uncommon","711":"rare","712":"uncommon","713":"rare","714":"uncommon","715":"rare","716":"legendary","717":"legendary","718":"legendary","719":"legendary","720":"legendary","721":"legendary","17201":"common","35101":"rare","35102":"rare","35103":"rare","38601":"legendary","38602":"legendary","38603":"legendary","41201":"common","41202":"common","41301":"uncommon","41302":"uncommon","42101":"uncommon","42201":"common","42301":"uncommon","47901":"rare","47902":"rare","47903":"rare","47904":"rare","47905":"rare","48701":"legendary","49201":"legendary","49301":"legendary","49302":"legendary","49303":"legendary","49304":"legendary","49305":"legendary","49306":"legendary","49307":"legendary","49308":"legendary","49309":"legendary","49310":"legendary","49311":"legendary","49312":"legendary","49313":"legendary","49314":"legendary","49315":"legendary","49316":"legendary","49317":"legendary","52101":"uncommon","55001":"common","55501":"uncommon","58501":"common","58502":"common","58503":"common","58601":"uncommon","58602":"uncommon","58603":"uncommon","59201":"common","59301":"uncommon","64101":"legendary","64201":"legendary","64501":"legendary","64601":"legendary","64602":"legendary","64801":"legendary","64901":"legendary","64902":"legendary","64903":"legendary","64904":"legendary","66601":"uncommon","66602":"uncommon","66603":"uncommon","66604":"uncommon","66605":"uncommon","66606":"uncommon","66607":"uncommon","66608":"uncommon","66609":"uncommon","66610":"uncommon","66611":"uncommon","66612":"uncommon","66613":"uncommon","66614":"uncommon","66615":"uncommon","66616":"uncommon","66617":"uncommon","66618":"uncommon","66619":"uncommon","66801":"rare","66901":"uncommon","66902":"uncommon","66903":"uncommon","66904":"uncommon","67001":"uncommon","67002":"uncommon","67003":"uncommon","67004":"uncommon","67101":"rare","67102":"rare","67103":"rare","67104":"rare","67601":"uncommon","67602":"uncommon","67603":"uncommon","67604":"uncommon","67605":"uncommon","67606":"uncommon","67607":"uncommon","67608":"uncommon","67609":"uncommon","67801":"uncommon","68101":"rare","70031":"rare","70061":"rare","70062":"rare","70091":"rare","70151":"uncommon","70181":"uncommon","70651":"rare","70801":"uncommon","70941":"rare","71001":"uncommon","71002":"uncommon","71003":"uncommon","71101":"rare","71102":"rare","71103":"rare","71151":"uncommon","71271":"rare","71301":"rare","71421":"rare","71501":"mega","71502":"mega","71811":"rare","72001":"legendary","72081":"rare","72121":"rare","72141":"rare","72291":"rare","72481":"rare","72541":"rare","72571":"rare","72601":"rare","72821":"rare","73021":"uncommon","73031":"uncommon","73061":"rare","73081":"uncommon","73101":"uncommon","73191":"uncommon","73231":"uncommon","73341":"uncommon","73541":"uncommon","73591":"uncommon","73621":"uncommon","73731":"rare","73761":"rare","73801":"mega","73811":"mega","73821":"mega","73831":"mega","73841":"mega","74281":"uncommon","74451":"rare","74481":"rare","74601":"uncommon","74751":"rare","75311":"rare","77191":"mega"},
  "megaRules": [{"key":"slowbronite","at":["Route 12-13"],"when":"rain","ch":4},{"key":"gyaradosite","at":["Lac Colère"],"when":"storm","ch":20},{"key":"absolite","at":["Route 120"],"when":"storm","ch":37},{"key":"abomasite","at":["Route 216","Route 217"],"when":"blizzard","ch":55},{"key":"pidgeotite","at":["Route 1","Route 2"],"when":"gale","ch":0},{"key":"manectite","at":["Route 110"],"when":"storm","ch":33},{"key":"altarianite","at":["Route 114"],"when":"gale","ch":35},{"key":"glalitite","at":["Sommet du Mont Mémoria"],"when":"snow","ch":38},{"key":"sharpedonite","at":["Route 124"],"when":"rain","ch":39},{"key":"lucarionite","at":["Tour Maîtrise"],"ch":89}],
  "mythicalChance": 0.0003,
  "kalosDone": {"kind":"gym","name":"Salle du Maître","bg":"gym-fairy","fallback":"mountain","leader":"Dianthéa","target":0.45,"sprite":"diantha","type":"fairy","badge":"Maître Kalos","champion":true,"color":"#d685ad","reward":10000,"power":1,"team":[[701,93],[697,93],[699,93],[711,93],[706,93],[72821,95]]},
  "chapters": [
    {"name":"Badge Roche","region":"kanto","day":true,"band":[2,15],"routes":[{"name":"Route 1","bg":"prairie","areas":["kanto-route-1-area"],"indoor":false,"explicitIndoor":false,"lv":[2,3],"wild":3},{"name":"Route 2","bg":"prairie","areas":["kanto-route-2-south-towards-viridian-city"],"indoor":false,"explicitIndoor":false,"lv":[4,7],"wild":2},{"name":"Forêt de Jade","bg":"forest","areas":["viridian-forest-area"],"indoor":false,"explicitIndoor":false,"lv":[11,15],"wild":4}]},
    {"name":"Badge Cascade","region":"kanto","day":false,"band":[16,23],"routes":[{"name":"Route 3","bg":"mountain","areas":["kanto-route-3-area"],"indoor":false,"explicitIndoor":false,"lv":[16,18],"wild":2},{"name":"Mont Sélénite","bg":"cave","areas":["mt-moon-1f","mt-moon-b1f","mt-moon-b2f"],"indoor":true,"explicitIndoor":false,"lv":[18,20],"wild":4},{"name":"Route 4","bg":"prairie","areas":["kanto-route-4-area"],"indoor":false,"explicitIndoor":false,"lv":[20,21],"wild":3},{"name":"Pont Pépite","bg":"lake","areas":["kanto-route-24-area","kanto-route-25-area"],"indoor":false,"explicitIndoor":false,"lv":[21,23],"wild":4}]},
    {"name":"Badge Foudre","region":"kanto","day":false,"band":[24,29],"routes":[{"name":"Route 5","bg":"prairie","areas":["kanto-route-5-area"],"indoor":false,"explicitIndoor":false,"lv":[24,25],"wild":3},{"name":"Route 6","bg":"prairie","areas":["kanto-route-6-area"],"indoor":false,"explicitIndoor":false,"lv":[25,26],"wild":3},{"name":"Océane","bg":"pier","areas":["kanto-route-6-area"],"indoor":true,"explicitIndoor":false,"lv":[26,27],"wild":0},{"name":"Route 11","bg":"prairie","areas":["kanto-route-11-area"],"indoor":false,"explicitIndoor":false,"lv":[27,28],"wild":4},{"name":"Grotte Taupiqueur","bg":"cave","areas":["digletts-cave-area"],"indoor":true,"explicitIndoor":false,"lv":[28,29],"wild":4}]},
    {"name":"Badge Prisme","region":"kanto","day":false,"band":[30,37],"routes":[{"name":"Route 9","bg":"mountain","areas":["kanto-route-9-area"],"indoor":false,"explicitIndoor":false,"lv":[30,31],"wild":2},{"name":"Route 10","bg":"mountain","areas":["kanto-route-10-area"],"indoor":false,"explicitIndoor":false,"lv":[31,33],"wild":2},{"name":"Grotte","bg":"cave","areas":["rock-tunnel-b1f","rock-tunnel-b2f"],"indoor":true,"explicitIndoor":false,"lv":[33,34],"wild":4},{"name":"Route 8","bg":"prairie","areas":["kanto-route-8-area"],"indoor":false,"explicitIndoor":false,"lv":[34,36],"wild":3},{"name":"Route 7","bg":"prairie","areas":["kanto-route-7-area"],"indoor":false,"explicitIndoor":false,"lv":[36,37],"wild":2}]},
    {"name":"Badge Âme","region":"kanto","day":false,"band":[38,45],"routes":[{"name":"Tour Pokémon","bg":"cave","areas":["pokemon-tower-3f","pokemon-tower-4f","pokemon-tower-5f","pokemon-tower-6f","pokemon-tower-7f"],"indoor":true,"explicitIndoor":false,"lv":[38,40],"wild":4,"veil":{"after":"silph-scope","types":["ghost"]}},{"name":"Route 12-13","bg":"lake","areas":["kanto-route-12-area","kanto-route-13-area"],"indoor":false,"explicitIndoor":false,"lv":[40,42],"wild":3},{"name":"Route 14-15","bg":"prairie","areas":["kanto-route-14-area","kanto-route-15-area"],"indoor":false,"explicitIndoor":false,"lv":[42,43],"wild":3},{"name":"Parc Safari","bg":"forest","areas":["kanto-safari-zone-middle","kanto-safari-zone-area-1-east","kanto-safari-zone-area-2-north","kanto-safari-zone-area-3-west"],"indoor":false,"explicitIndoor":false,"lv":[43,45],"wild":5}]},
    {"name":"Badge Marais","region":"kanto","day":false,"band":[46,53],"routes":[{"name":"Piste Cyclable","bg":"pier","areas":["kanto-route-16-area","kanto-route-17-area","kanto-route-18-area"],"indoor":false,"explicitIndoor":false,"lv":[46,48],"wild":4},{"name":"Repaire Rocket","bg":"cave","areas":["kanto-route-7-area","kanto-route-8-area"],"indoor":true,"explicitIndoor":false,"lv":[48,50],"wild":0},{"name":"Routes 7-8","bg":"prairie","areas":["kanto-route-7-area","kanto-route-8-area"],"indoor":false,"explicitIndoor":false,"lv":[50,51],"wild":4},{"name":"Sylphe SARL","bg":"town","areas":["saffron-city-silph-co-7f"],"indoor":true,"explicitIndoor":false,"lv":[51,53],"wild":0}]},
    {"name":"Badge Volcan","region":"kanto","day":false,"band":[54,61],"routes":[{"name":"Routes 19-20","bg":"pier","areas":["kanto-sea-route-19-area","kanto-sea-route-20-area"],"indoor":false,"explicitIndoor":false,"lv":[54,56],"wild":2},{"name":"Centrale","bg":"cave","areas":["kanto-power-plant-area"],"indoor":true,"explicitIndoor":false,"lv":[56,58],"wild":2},{"name":"Îles Écume","bg":"cave","areas":["seafoam-islands-1f","seafoam-islands-b1f","seafoam-islands-b2f","seafoam-islands-b3f","seafoam-islands-b4f"],"indoor":true,"climate":{"rain":3,"storm":1},"explicitIndoor":false,"lv":[58,59],"wild":3},{"name":"Manoir Pokémon","bg":"cave","areas":["pokemon-mansion-1f","pokemon-mansion-2f","pokemon-mansion-3f","pokemon-mansion-b1f"],"indoor":true,"explicitIndoor":false,"lv":[59,61],"wild":3}]},
    {"name":"Badge Terre","region":"kanto","day":false,"band":[62,69],"routes":[{"name":"Route 21","bg":"pier","areas":["kanto-sea-route-21-area"],"indoor":false,"explicitIndoor":false,"lv":[62,64],"wild":3},{"name":"Route 1","bg":"prairie","areas":["kanto-route-1-area"],"indoor":false,"explicitIndoor":false,"lv":[64,66],"wild":3},{"name":"Forêt de Jade","bg":"forest","areas":["viridian-forest-area"],"indoor":false,"explicitIndoor":false,"lv":[66,67],"wild":3},{"name":"Route 22","bg":"prairie","areas":["kanto-route-22-area"],"indoor":false,"explicitIndoor":false,"lv":[67,69],"wild":3}]},
    {"name":"Route Victoire","region":"kanto","day":false,"band":[70,74],"routes":[{"name":"Route 23","bg":"mountain","areas":["kanto-route-23-area"],"indoor":false,"explicitIndoor":false,"lv":[70,72],"wild":3},{"name":"Route Victoire","bg":"cave","areas":["kanto-victory-road-2-1f","kanto-victory-road-2-2f","kanto-victory-road-2-3f"],"indoor":true,"explicitIndoor":false,"lv":[72,74],"wild":3}]},
    {"name":"Conseil 4 : Olga","region":"kanto","day":false,"band":[75,79],"routes":[{"name":"Salle","bg":"gym-water","areas":["seafoam-islands-1f","seafoam-islands-b1f","seafoam-islands-b2f","seafoam-islands-b3f","seafoam-islands-b4f"],"explicitIndoor":false,"lv":[75,79],"wild":0}]},
    {"name":"Conseil 4 : Aldo","region":"kanto","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-rock","areas":["digletts-cave-area","kanto-victory-road-2-1f","kanto-victory-road-2-2f","kanto-victory-road-2-3f"],"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Agatha","region":"kanto","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-poison","areas":["pokemon-tower-3f","pokemon-tower-4f","pokemon-tower-5f","pokemon-tower-6f","pokemon-tower-7f","pokemon-mansion-1f","pokemon-mansion-b1f"],"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Peter","region":"kanto","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["kanto-safari-zone-middle","kanto-safari-zone-area-1-east","kanto-safari-zone-area-2-north","kanto-safari-zone-area-3-west","kanto-sea-route-19-area","kanto-sea-route-20-area"],"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Maître de la Ligue","region":"kanto","day":false,"band":[95,94],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["kanto-route-22-area","kanto-route-23-area","kanto-victory-road-2-3f"],"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Badge Zéphyr","region":"johto","day":false,"band":[2,15],"routes":[{"name":"Route 29","bg":"prairie","areas":["gsc:johto-route-29-area"],"indoor":false,"explicitIndoor":false,"lv":[2,3],"wild":3},{"name":"Routes 30-31","bg":"prairie","areas":["gsc:johto-route-30-area","gsc:johto-route-31-area"],"indoor":false,"explicitIndoor":false,"lv":[4,7],"wild":5},{"name":"Tour Chétiflor","bg":"cave","areas":["gsc:sprout-tower-2f","gsc:sprout-tower-3f"],"indoor":true,"explicitIndoor":false,"lv":[11,15],"wild":3}]},
    {"name":"Badge Essaim","region":"johto","day":false,"band":[16,23],"routes":[{"name":"Route 32","bg":"prairie","areas":["gsc:johto-route-32-area"],"indoor":false,"explicitIndoor":false,"lv":[16,17],"wild":3},{"name":"Ruines d'Alpha","bg":"cave","areas":[],"species":[177,235],"indoor":false,"climate":"prairie","explicitIndoor":false,"lv":[17,19],"wild":4},{"name":"Caves Jumelles","bg":"cave","areas":["gsc:union-cave-1f","gsc:union-cave-b1f"],"indoor":true,"explicitIndoor":false,"lv":[19,20],"wild":4},{"name":"Route 33","bg":"prairie","areas":["gsc:johto-route-33-area"],"indoor":false,"explicitIndoor":false,"lv":[20,22],"wild":2},{"name":"Puits Ramoloss","bg":"cave","areas":["gsc:slowpoke-well-1f","gsc:slowpoke-well-b1f"],"indoor":true,"explicitIndoor":false,"lv":[22,23],"wild":3}]},
    {"name":"Badge Plaine","region":"johto","day":false,"band":[24,29],"routes":[{"name":"Bois aux Chênes","bg":"forest","areas":["gsc:ilex-forest-area"],"indoor":false,"explicitIndoor":false,"lv":[24,26],"wild":4},{"name":"Route 34","bg":"prairie","areas":["gsc:johto-route-34-area"],"indoor":false,"explicitIndoor":false,"lv":[26,27],"wild":3},{"name":"Route 35","bg":"prairie","areas":["gsc:johto-route-35-area"],"indoor":false,"explicitIndoor":false,"lv":[27,29],"wild":4}]},
    {"name":"Badge Brume","region":"johto","day":false,"band":[30,37],"routes":[{"name":"Parc Naturel","bg":"forest","areas":["gsc:national-park-area"],"indoor":false,"explicitIndoor":false,"lv":[30,32],"wild":4},{"name":"Route 36","bg":"prairie","areas":["gsc:johto-route-36-area"],"indoor":false,"explicitIndoor":false,"lv":[32,34],"wild":2},{"name":"Route 37","bg":"prairie","areas":["gsc:johto-route-37-area"],"indoor":false,"explicitIndoor":false,"lv":[34,35],"wild":3},{"name":"Tour Cendrée","bg":"cave","areas":["gsc:burned-tower-1f","gsc:burned-tower-b1f"],"indoor":true,"explicitIndoor":false,"lv":[35,37],"wild":4}]},
    {"name":"Badge Choc","region":"johto","day":false,"band":[38,45],"routes":[{"name":"Route 38","bg":"prairie","areas":["gsc:johto-route-38-area"],"indoor":false,"explicitIndoor":false,"lv":[38,40],"wild":4},{"name":"Route 39","bg":"prairie","areas":["gsc:johto-route-39-area"],"indoor":false,"explicitIndoor":false,"lv":[40,43],"wild":4},{"name":"Routes 40-41","bg":"pier","areas":["gsc:johto-sea-route-40-area","gsc:johto-sea-route-41-area"],"indoor":false,"explicitIndoor":false,"lv":[43,45],"wild":4}]},
    {"name":"Badge Minéral","region":"johto","day":false,"band":[46,53],"routes":[{"name":"Îles Tourbillon","bg":"cave","areas":["gsc:whirl-islands-1f","gsc:whirl-islands-b1f","gsc:whirl-islands-b2f","gsc:whirl-islands-b3f"],"indoor":true,"explicitIndoor":false,"lv":[46,48],"wild":4},{"name":"Route 39","bg":"prairie","areas":["gsc:johto-route-39-area"],"indoor":false,"explicitIndoor":false,"lv":[48,51],"wild":4},{"name":"Phare d'Oliville","bg":"town","areas":[],"species":[81,82,179,180,72,98,17,164],"indoor":true,"explicitIndoor":true,"lv":[51,53],"wild":3}]},
    {"name":"Lac Colère","region":"johto","day":false,"band":[54,57],"routes":[{"name":"Route 42","bg":"mountain","areas":["gsc:johto-route-42-area"],"indoor":false,"explicitIndoor":false,"lv":[54,55],"wild":3},{"name":"Mont Creuset","bg":"cave","areas":["gsc:mt-mortar-1f","gsc:mt-mortar-b1f","gsc:mt-mortar-lower-cave","gsc:mt-mortar-upper-cave"],"indoor":true,"explicitIndoor":false,"lv":[55,56],"wild":4},{"name":"Route 43","bg":"prairie","areas":["gsc:johto-route-43-area"],"indoor":false,"explicitIndoor":false,"lv":[56,57],"wild":3},{"name":"Lac Colère","bg":"lake","areas":["gsc:lake-of-rage-area"],"indoor":false,"explicitIndoor":false,"lv":[56,57],"wild":3}]},
    {"name":"Badge Glacier","region":"johto","day":false,"band":[58,61],"routes":[{"name":"Route 43","bg":"prairie","areas":["gsc:johto-route-43-area"],"indoor":false,"explicitIndoor":false,"lv":[58,59],"wild":4},{"name":"Repaire Rocket","bg":"cave","areas":["gsc:team-rocket-hq-area"],"indoor":true,"explicitIndoor":false,"lv":[59,60],"wild":3},{"name":"Repaire Rocket B2","bg":"cave","areas":["gsc:team-rocket-hq-area"],"indoor":true,"explicitIndoor":false,"lv":[60,61],"wild":3}]},
    {"name":"Tour Radio","region":"johto","day":false,"band":[62,65],"routes":[{"name":"Doublonville","bg":"town","areas":[],"species":[19,20,52,53,88,89,109,110,81,82,100,101,198],"indoor":false,"explicitIndoor":false,"lv":[62,63],"wild":3},{"name":"Sous-sol","bg":"cave","areas":[],"species":[19,20,52,53,88,89,109,110,81,82,100,101,198,228],"indoor":true,"explicitIndoor":false,"lv":[63,64],"wild":3},{"name":"Tour Radio","bg":"town","areas":[],"species":[19,20,52,53,88,89,109,110,81,82,100,101,198,228],"indoor":true,"explicitIndoor":true,"lv":[64,65],"wild":3}]},
    {"name":"Badge Lever","region":"johto","day":false,"band":[66,69],"routes":[{"name":"Route 44","bg":"mountain","areas":["gsc:johto-route-44-area"],"indoor":false,"explicitIndoor":false,"lv":[66,67],"wild":3},{"name":"Route de Glace","bg":"cave","areas":["gsc:ice-path-1f","gsc:ice-path-b1f","gsc:ice-path-b2f","gsc:ice-path-b3f"],"indoor":true,"explicitIndoor":false,"lv":[67,68],"wild":3},{"name":"Routes 45-46","bg":"mountain","areas":["gsc:johto-route-45-area","gsc:johto-route-46-area"],"indoor":false,"explicitIndoor":false,"lv":[68,69],"wild":3},{"name":"Antre du Dragon","bg":"lake","areas":["gsc:dragons-den-area"],"indoor":true,"explicitIndoor":false,"lv":[68,69],"wild":3}]},
    {"name":"Route Victoire","region":"johto","day":false,"band":[70,74],"routes":[{"name":"Route 26","bg":"mountain","areas":["gsc:kanto-route-26-area"],"indoor":false,"explicitIndoor":false,"lv":[70,71],"wild":3},{"name":"Route 27","bg":"mountain","areas":["gsc:kanto-route-27-area"],"indoor":false,"explicitIndoor":false,"lv":[71,73],"wild":3},{"name":"Route Victoire","bg":"cave","areas":["gsc:kanto-victory-road-1-1f","gsc:kanto-victory-road-1-2f","gsc:kanto-victory-road-1-3f"],"indoor":true,"explicitIndoor":false,"lv":[73,74],"wild":4}]},
    {"name":"Conseil 4 : Clément","region":"johto","day":false,"band":[75,79],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["gsc:ruins-of-alph-outside","gsc:johto-route-36-area","gsc:johto-route-37-area"],"indoor":true,"explicitIndoor":false,"lv":[75,79],"wild":0}]},
    {"name":"Conseil 4 : Koga","region":"johto","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-poison","areas":["gsc:johto-route-43-area","gsc:ilex-forest-area","gsc:johto-route-34-area"],"indoor":true,"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Aldo","region":"johto","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-rock","areas":["gsc:mt-mortar-1f","gsc:union-cave-1f","gsc:johto-route-42-area"],"indoor":true,"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Marion","region":"johto","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-ghost","areas":["gsc:burned-tower-1f","gsc:johto-route-37-area","gsc:ilex-forest-area"],"indoor":true,"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Maître de la Ligue","region":"johto","day":false,"band":[95,94],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["gsc:dragons-den-area","gsc:ice-path-1f","gsc:kanto-victory-road-1-1f"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Mont Argenté","region":"johto","day":false,"band":[90,99],"routes":[{"name":"Route 22","bg":"prairie","areas":["gsc:kanto-route-22-area"],"habitat":"k2:Route 22","indoor":false,"explicitIndoor":false,"lv":[90,92],"wild":3},{"name":"Route 28","bg":"mountain","areas":["gsc:kanto-route-28-area"],"habitat":"k2:Route 28","indoor":false,"explicitIndoor":false,"lv":[92,95],"wild":4},{"name":"Mont Argenté","bg":"cave","areas":["gsc:mt-silver-outside","gsc:mt-silver-1f","gsc:mt-silver-2f"],"habitat":"k2:Mont Argenté","indoor":true,"explicitIndoor":false,"lv":[95,97],"wild":5},{"name":"Sommet","bg":"mountain","areas":["gsc:mt-silver-top"],"habitat":"k2:Sommet","indoor":false,"climate":{"snow":3,"storm":0.5},"explicitIndoor":false,"lv":[97,99],"wild":3}]},
    {"name":"Badge Roche (Hoenn)","region":"hoenn","day":false,"band":[2,15],"routes":[{"name":"Route 101","bg":"prairie","areas":["rse:hoenn-route-101-area"],"indoor":false,"explicitIndoor":false,"lv":[2,3],"wild":3},{"name":"Routes 102-103","bg":"prairie","areas":["rse:hoenn-route-102-area","rse:hoenn-route-103-area"],"indoor":false,"explicitIndoor":false,"lv":[4,7],"wild":5},{"name":"Route 104","bg":"beach","areas":["rse:hoenn-route-104-area"],"indoor":false,"explicitIndoor":false,"lv":[9,12],"wild":3},{"name":"Bois Clémenti","bg":"forest","areas":["rse:petalburg-woods-area"],"indoor":false,"explicitIndoor":false,"lv":[12,15],"wild":4}]},
    {"name":"Badge Poing","region":"hoenn","day":false,"band":[16,21],"routes":[{"name":"Route 116","bg":"prairie","areas":["rse:hoenn-route-116-area"],"indoor":false,"explicitIndoor":false,"lv":[16,17],"wild":3},{"name":"Tunnel Mérazon","bg":"cave","areas":["rse:rusturf-tunnel-area"],"indoor":true,"explicitIndoor":false,"lv":[17,19],"wild":3},{"name":"Routes 105-106","bg":"pier","areas":["rse:hoenn-route-105-area","rse:hoenn-route-106-area"],"indoor":false,"explicitIndoor":false,"lv":[19,20],"wild":3},{"name":"Grotte Granite","bg":"cave","areas":["rse:granite-cave-1f","rse:granite-cave-1fsmall-room","rse:granite-cave-b1f","rse:granite-cave-b2f"],"indoor":true,"explicitIndoor":false,"lv":[20,21],"wild":4}]},
    {"name":"Badge Dynamo","region":"hoenn","day":false,"band":[22,26],"routes":[{"name":"Routes 107-108","bg":"pier","areas":["rse:hoenn-route-107-area","rse:hoenn-route-108-area"],"indoor":false,"explicitIndoor":false,"lv":[22,23],"wild":3},{"name":"Épave","bg":"cave","areas":["rse:abandoned-ship-area"],"indoor":true,"explicitIndoor":false,"lv":[23,24],"wild":3},{"name":"Route 109","bg":"beach","areas":["rse:hoenn-route-109-area"],"indoor":false,"explicitIndoor":false,"lv":[24,25],"wild":3},{"name":"Route 110","bg":"prairie","areas":["rse:hoenn-route-110-area"],"indoor":false,"explicitIndoor":false,"lv":[25,26],"wild":4}]},
    {"name":"Badge Chaleur","region":"hoenn","day":false,"band":[27,31],"routes":[{"name":"Route 117","bg":"prairie","areas":["rse:hoenn-route-117-area"],"indoor":false,"explicitIndoor":false,"lv":[27,28],"wild":3},{"name":"Route 112","bg":"mountain","areas":["rse:hoenn-route-112-area"],"indoor":false,"climate":{"sun":2,"rain":1,"storm":0.5},"explicitIndoor":false,"lv":[28,29],"wild":3},{"name":"Chemin Ardent","bg":"cave","areas":["rse:fiery-path-area"],"indoor":true,"explicitIndoor":false,"lv":[29,30],"wild":4},{"name":"Route 113","bg":"mountain","areas":["rse:hoenn-route-113-area"],"indoor":false,"climate":{"ash":4,"sun":1},"explicitIndoor":false,"lv":[29,30],"wild":3},{"name":"Sentier Sinuroc","bg":"mountain","areas":["rse:jagged-pass-area"],"indoor":false,"climate":{"sun":2,"rain":1,"storm":0.5},"explicitIndoor":false,"lv":[30,31],"wild":3}]},
    {"name":"Mont Chimnée","region":"hoenn","day":false,"band":[32,36],"routes":[{"name":"Route 114","bg":"mountain","areas":["rse:hoenn-route-114-area"],"indoor":false,"climate":{"sun":1,"rain":2,"storm":0.5},"explicitIndoor":false,"lv":[32,33],"wild":3},{"name":"Chutes Météore","bg":"cave","areas":["rse:meteor-falls-area","rse:meteor-falls-b1f"],"indoor":false,"climate":{"rain":3,"storm":0.5},"explicitIndoor":false,"lv":[33,35],"wild":4},{"name":"Mont Chimnée","bg":"mountain","areas":[],"species":[261,262,41,42,322,323],"indoor":false,"climate":{"sun":2,"storm":0.5},"explicitIndoor":false,"lv":[35,36],"wild":0}]},
    {"name":"Badge Balance","region":"hoenn","day":false,"band":[37,41],"routes":[{"name":"Désert de la Route 111","bg":"mountain","areas":["rse:hoenn-route-111-area"],"indoor":false,"climate":{"sand":3,"sun":2},"explicitIndoor":false,"lv":[37,38],"wild":4},{"name":"Tour Mirage","bg":"mountain","areas":["rse:mirage-tower-area"],"indoor":false,"climate":{"sand":3,"sun":2},"explicitIndoor":false,"lv":[38,39],"wild":3},{"name":"New Lavandia","bg":"cave","areas":["rse:new-mauville-entrance","rse:new-mauville-area"],"indoor":true,"explicitIndoor":false,"lv":[39,40],"wild":3},{"name":"Tunnel Mérazon","bg":"cave","areas":["rse:rusturf-tunnel-area"],"indoor":true,"explicitIndoor":false,"lv":[39,40],"wild":3},{"name":"Route 104","bg":"beach","areas":["rse:hoenn-route-104-area"],"indoor":false,"explicitIndoor":false,"lv":[40,41],"wild":3}]},
    {"name":"Badge Plume","region":"hoenn","day":false,"band":[42,46],"routes":[{"name":"Route 118","bg":"lake","areas":["rse:hoenn-route-118-area"],"indoor":false,"explicitIndoor":false,"lv":[42,43],"wild":3},{"name":"Route 123","bg":"prairie","areas":["rse:hoenn-route-123-area"],"indoor":false,"explicitIndoor":false,"lv":[43,44],"wild":3,"veil":{"after":"devon-scope","ids":[352]}},{"name":"Route 119","bg":"forest","areas":["rse:hoenn-route-119-area"],"indoor":false,"climate":{"rain":4,"storm":1.5,"sun":0.5},"explicitIndoor":false,"lv":[44,45],"wild":4,"veil":{"after":"devon-scope","ids":[352]}},{"name":"Institut Météo","bg":"town","areas":[],"species":[41,42,261,262,318,319],"indoor":true,"explicitIndoor":false,"lv":[44,45],"wild":0},{"name":"Route 120","bg":"forest","areas":["rse:hoenn-route-120-area"],"indoor":false,"climate":{"rain":4,"storm":1.5,"sun":0.5},"explicitIndoor":false,"lv":[45,46],"wild":4,"veil":{"after":"devon-scope","ids":[352]}}]},
    {"name":"Mont Mémoria","region":"hoenn","day":false,"band":[47,51],"routes":[{"name":"Route 121","bg":"prairie","areas":["rse:hoenn-route-121-area"],"indoor":false,"explicitIndoor":false,"lv":[47,48],"wild":3},{"name":"Parc Safari","bg":"prairie","areas":["rse:hoenn-safari-zone-se","rse:hoenn-safari-zone-sw","rse:hoenn-safari-zone-neacro-bike-area","rse:hoenn-safari-zone-nwmach-bike-area"],"indoor":false,"explicitIndoor":false,"lv":[48,49],"wild":4},{"name":"Route 122","bg":"pier","areas":["rse:hoenn-route-122-area"],"indoor":false,"explicitIndoor":false,"lv":[48,49],"wild":3},{"name":"Mont Mémoria","bg":"cave","areas":["rse:mt-pyre-1f","rse:mt-pyre-2f","rse:mt-pyre-3f","rse:mt-pyre-4f","rse:mt-pyre-5f","rse:mt-pyre-6f"],"indoor":true,"explicitIndoor":false,"lv":[49,50],"wild":4},{"name":"Sommet du Mont Mémoria","bg":"mountain","areas":["rse:mt-pyre-outside","rse:mt-pyre-summit"],"indoor":false,"climate":{"fog":3,"rain":1,"snow":1},"explicitIndoor":false,"lv":[50,51],"wild":3},{"name":"Planque Aqua","bg":"cave","areas":["rse:team-aqua-hideout-area"],"indoor":true,"explicitIndoor":false,"lv":[50,51],"wild":2}]},
    {"name":"Badge Esprit","region":"hoenn","day":false,"band":[52,56],"routes":[{"name":"Route 124","bg":"pier","areas":["rse:hoenn-route-124-area"],"indoor":false,"explicitIndoor":false,"lv":[52,53],"wild":5},{"name":"Route 125","bg":"beach","areas":["rse:hoenn-route-125-area"],"indoor":false,"explicitIndoor":false,"lv":[53,54],"wild":4},{"name":"Grotte Tréfonds","bg":"cave","areas":["rse:shoal-cave-high-tide","rse:shoal-cave-low-tide"],"indoor":true,"explicitIndoor":false,"lv":[54,55],"wild":5},{"name":"Salle de glace","bg":"cave","areas":["rse:shoal-cave-b1f","rse:shoal-cave-b2f","rse:shoal-cave-b3f"],"indoor":true,"explicitIndoor":false,"lv":[54,55],"wild":4,"tide":"low"},{"name":"Centre Spatial","bg":"town","areas":[],"species":[261,262,41,42,322,323],"indoor":true,"explicitIndoor":false,"lv":[55,56],"wild":0}]},
    {"name":"La crise","region":"hoenn","day":false,"weather":["storm","sun"],"band":[57,61],"routes":[{"name":"Planque Magma","bg":"cave","areas":["rse:magma-hideout-area"],"indoor":true,"explicitIndoor":false,"lv":[57,58],"wild":3},{"name":"Route 128","bg":"pier","areas":["rse:hoenn-route-128-area"],"indoor":false,"explicitIndoor":false,"lv":[58,59],"wild":4},{"name":"Fonds marins","bg":"cave","areas":["rse:hoenn-route-124-underwater","rse:hoenn-route-126-underwater"],"indoor":true,"explicitIndoor":false,"lv":[59,60],"wild":3},{"name":"Caverne Fondmer","bg":"cave","areas":["rse:seafloor-cavern-area"],"indoor":true,"explicitIndoor":false,"lv":[60,61],"wild":3}]},
    {"name":"Badge Pluie","region":"hoenn","day":false,"band":[62,66],"routes":[{"name":"Route 126","bg":"pier","areas":["rse:hoenn-route-126-area"],"indoor":false,"explicitIndoor":false,"lv":[62,63],"wild":3},{"name":"Grotte Origine","bg":"cave","areas":["rse:cave-of-origin-entrance","rse:cave-of-origin-1f","rse:cave-of-origin-b1f","rse:cave-of-origin-b2f","rse:cave-of-origin-b3f","rse:cave-of-origin-b4f"],"indoor":true,"explicitIndoor":false,"lv":[63,64],"wild":3},{"name":"Route 127","bg":"pier","areas":["rse:hoenn-route-127-area"],"indoor":false,"explicitIndoor":false,"lv":[64,65],"wild":3},{"name":"Routes 129-131","bg":"pier","areas":["rse:hoenn-route-129-area","rse:hoenn-route-130-area","rse:hoenn-route-131-area"],"indoor":false,"explicitIndoor":false,"lv":[64,65],"wild":4},{"name":"Routes 132-134","bg":"pier","areas":["rse:hoenn-route-132-area","rse:hoenn-route-133-area","rse:hoenn-route-134-area"],"indoor":false,"explicitIndoor":false,"lv":[65,66],"wild":4}]},
    {"name":"Route Victoire","region":"hoenn","day":false,"band":[67,71],"routes":[{"name":"Éternara","bg":"beach","areas":["rse:ever-grande-city-area"],"indoor":false,"explicitIndoor":false,"lv":[67,69],"wild":4},{"name":"Route Victoire","bg":"cave","areas":["rse:hoenn-victory-road-1f","rse:hoenn-victory-road-b1f","rse:hoenn-victory-road-b2f"],"indoor":true,"explicitIndoor":false,"lv":[69,71],"wild":6}]},
    {"name":"Conseil 4 : Damien","region":"hoenn","day":false,"band":[72,79],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["rse:hoenn-route-120-area","rse:hoenn-route-119-area","rse:petalburg-woods-area"],"indoor":true,"explicitIndoor":false,"lv":[72,79],"wild":0}]},
    {"name":"Conseil 4 : Spectra","region":"hoenn","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-ghost","areas":["rse:mt-pyre-1f","rse:mt-pyre-6f","rse:mt-pyre-summit"],"indoor":true,"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Glacia","region":"hoenn","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-ice","areas":["rse:shoal-cave-low-tide","rse:shoal-cave-b3f","rse:hoenn-route-125-area"],"indoor":true,"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Aragon","region":"hoenn","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-dragon","areas":["rse:meteor-falls-back","rse:hoenn-victory-road-b2f","rse:hoenn-route-114-area"],"indoor":true,"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Maître de la Ligue","region":"hoenn","day":false,"band":[95,94],"routes":[{"name":"Salle","bg":"gym-steel","areas":["rse:granite-cave-b2f","rse:hoenn-victory-road-1f","rse:desert-ruins-area"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Badge Charbon","region":"sinnoh","day":false,"band":[2,15],"routes":[{"name":"Route 201","bg":"prairie","areas":["dppt:sinnoh-route-201-area"],"indoor":false,"explicitIndoor":false,"lv":[2,3],"wild":3},{"name":"Lac Vérité","bg":"lake","areas":["dppt:lake-verity-before-galactic-intervention"],"indoor":false,"explicitIndoor":false,"lv":[4,6],"wild":3},{"name":"Route 202","bg":"prairie","areas":["dppt:sinnoh-route-202-area"],"indoor":false,"explicitIndoor":false,"lv":[3,5],"wild":4},{"name":"Route 203","bg":"prairie","areas":["dppt:sinnoh-route-203-area"],"indoor":false,"explicitIndoor":false,"lv":[9,11],"wild":3},{"name":"Entrée de Charbourg","bg":"cave","areas":["dppt:oreburgh-gate-1f"],"indoor":true,"explicitIndoor":false,"lv":[11,13],"wild":3},{"name":"Mine de Charbourg","bg":"cave","areas":["dppt:oreburgh-mine-1f","dppt:oreburgh-mine-b1f"],"indoor":true,"explicitIndoor":false,"lv":[13,15],"wild":3}]},
    {"name":"Badge Forêt","region":"sinnoh","day":false,"band":[16,21],"routes":[{"name":"Route 204","bg":"prairie","areas":["dppt:sinnoh-route-204-south-towards-jubilife-city","dppt:sinnoh-route-204-north-towards-floaroma-town"],"indoor":false,"explicitIndoor":false,"lv":[16,17],"wild":3},{"name":"Pré de Floraville","bg":"prairie","areas":["dppt:floaroma-meadow-area"],"indoor":false,"explicitIndoor":false,"lv":[17,18],"wild":3},{"name":"Route 205 (sud)","bg":"prairie","areas":["dppt:sinnoh-route-205-south-towards-floaroma-town"],"indoor":false,"explicitIndoor":false,"lv":[17,18],"wild":3},{"name":"Les Éoliennes","bg":"prairie","areas":["dppt:valley-windworks-area"],"indoor":false,"climate":{"storm":2,"rain":2,"sun":0.5},"explicitIndoor":false,"lv":[18,19],"wild":3},{"name":"Forêt Vestigion","bg":"forest","areas":["dppt:eterna-forest-area"],"indoor":false,"explicitIndoor":false,"lv":[19,20],"wild":4},{"name":"Vieux Château","bg":"cave","areas":["dppt:old-chateau-entrance","dppt:old-chateau-dining-room","dppt:old-chateau-2f"],"indoor":false,"explicitIndoor":false,"lv":[19,20],"wild":3},{"name":"Route 205 (est)","bg":"lake","areas":["dppt:sinnoh-route-205-east-towards-eterna-city"],"indoor":false,"explicitIndoor":false,"lv":[20,21],"wild":3},{"name":"Bâtiment Galaxie de Vestigion","bg":"town","areas":[],"species":[41,42,434,435,431],"indoor":true,"explicitIndoor":false,"lv":[20,21],"wild":0}]},
    {"name":"Badge Fantôme","region":"sinnoh","day":false,"band":[22,26],"routes":[{"name":"Route 206","bg":"mountain","areas":["dppt:sinnoh-route-206-area"],"indoor":false,"explicitIndoor":false,"lv":[22,23],"wild":3},{"name":"Grotte Revêche","bg":"cave","areas":["dppt:wayward-cave-1f","dppt:wayward-cave-b1f"],"indoor":true,"explicitIndoor":false,"lv":[23,24],"wild":3},{"name":"Route 207","bg":"mountain","areas":["dppt:sinnoh-route-207-area"],"indoor":false,"explicitIndoor":false,"lv":[23,24],"wild":3},{"name":"Mont Couronné","bg":"cave","areas":["dppt:mt-coronet-1f-route-207","dppt:mt-coronet-b1f"],"indoor":true,"explicitIndoor":false,"lv":[24,25],"wild":4},{"name":"Route 208","bg":"prairie","areas":["dppt:sinnoh-route-208-area"],"indoor":false,"explicitIndoor":false,"lv":[25,26],"wild":3},{"name":"Square Paisible","bg":"town","areas":[],"species":[25,35,54,417,425,427],"indoor":false,"explicitIndoor":false,"lv":[25,26],"wild":2}]},
    {"name":"Badge Pavé","region":"sinnoh","day":false,"band":[27,31],"routes":[{"name":"Route 209","bg":"prairie","areas":["dppt:sinnoh-route-209-area"],"indoor":false,"explicitIndoor":false,"lv":[27,28],"wild":3},{"name":"Tour Perdue","bg":"cave","areas":["dppt:lost-tower-1f","dppt:lost-tower-2f","dppt:lost-tower-3f","dppt:lost-tower-4f","dppt:lost-tower-5f"],"indoor":true,"explicitIndoor":false,"lv":[28,29],"wild":3},{"name":"Ruines de Bonville","bg":"cave","areas":["dppt:solaceon-ruins-1f","dppt:solaceon-ruins-2f","dppt:solaceon-ruins-b1f-a","dppt:solaceon-ruins-b2f-a","dppt:solaceon-ruins-b3f-a","dppt:solaceon-ruins-b4f-a","dppt:solaceon-ruins-b5f"],"species":[436,41,63],"indoor":false,"climate":"prairie","explicitIndoor":false,"lv":[29,30],"wild":3},{"name":"Route 210 (sud)","bg":"prairie","areas":["dppt:sinnoh-route-210-south-towards-solaceon-town"],"indoor":false,"explicitIndoor":false,"lv":[29,30],"wild":3},{"name":"Route 215","bg":"prairie","areas":["dppt:sinnoh-route-215-area"],"indoor":false,"climate":{"rain":6,"fog":1},"explicitIndoor":false,"lv":[30,31],"wild":3}]},
    {"name":"Badge Palustre","region":"sinnoh","day":false,"band":[32,36],"routes":[{"name":"Hangar Galaxie","bg":"town","areas":[],"species":[41,42,434,435,431,436],"indoor":true,"explicitIndoor":false,"lv":[32,33],"wild":0},{"name":"Route 214","bg":"prairie","areas":["dppt:sinnoh-route-214-area"],"indoor":false,"explicitIndoor":false,"lv":[32,33],"wild":3},{"name":"Tunnel du Ruinemaniac","bg":"cave","areas":["dppt:ruin-maniac-cave-0-9-different-unown-caught"],"indoor":true,"explicitIndoor":false,"lv":[33,34],"wild":3},{"name":"Rive du Lac Courage","bg":"lake","areas":["dppt:valor-lakefront-area"],"indoor":false,"explicitIndoor":false,"lv":[33,34],"wild":3},{"name":"Route 213","bg":"beach","areas":["dppt:sinnoh-route-213-area"],"indoor":false,"explicitIndoor":false,"lv":[34,35],"wild":3},{"name":"Grand Marais","bg":"lake","areas":["dppt:great-marsh-area-1","dppt:great-marsh-area-2","dppt:great-marsh-area-3","dppt:great-marsh-area-4","dppt:great-marsh-area-5","dppt:great-marsh-area-6"],"indoor":false,"climate":{"rain":4,"fog":1},"explicitIndoor":false,"lv":[34,35],"wild":4},{"name":"Route 212 (sud)","bg":"lake","areas":["dppt:sinnoh-route-212-east-towards-pastoria-city"],"indoor":false,"climate":{"rain":4,"fog":1},"explicitIndoor":false,"lv":[35,36],"wild":3},{"name":"Jardin Trophée","bg":"prairie","areas":["dppt:trophy-garden-area"],"indoor":false,"explicitIndoor":false,"lv":[35,36],"wild":3},{"name":"Route 212 (nord)","bg":"prairie","areas":["dppt:sinnoh-route-212-north-towards-hearthome-city"],"indoor":false,"explicitIndoor":false,"lv":[36,37],"wild":3}]},
    {"name":"Badge Mine","region":"sinnoh","day":false,"band":[37,41],"routes":[{"name":"Route 210 (nord)","bg":"mountain","areas":["dppt:sinnoh-route-210-west-towards-celestic-town"],"indoor":false,"climate":{"fog":6,"rain":1},"explicitIndoor":false,"lv":[37,38],"wild":3},{"name":"Route 211","bg":"mountain","areas":["dppt:sinnoh-route-211-east-towards-celestic-town","dppt:sinnoh-route-211-west-towards-eterna-city"],"indoor":false,"explicitIndoor":false,"lv":[38,39],"wild":3},{"name":"Mont Couronné (Route 211)","bg":"cave","areas":["dppt:mt-coronet-1f-route-211"],"indoor":true,"explicitIndoor":false,"lv":[39,40],"wild":3},{"name":"Route 218","bg":"pier","areas":["dppt:sinnoh-route-218-area"],"indoor":false,"explicitIndoor":false,"lv":[40,41],"wild":3}]},
    {"name":"Les Lacs","region":"sinnoh","day":false,"band":[42,46],"routes":[{"name":"Rivage de l'Île de Fer","bg":"beach","areas":["dppt:iron-island-area"],"indoor":false,"explicitIndoor":false,"lv":[42,43],"wild":3},{"name":"Île de Fer","bg":"cave","areas":["dppt:iron-island-1f","dppt:iron-island-b1f-left","dppt:iron-island-b2f-left","dppt:iron-island-b3f"],"indoor":true,"explicitIndoor":false,"lv":[43,44],"wild":4},{"name":"Lac Courage asséché","bg":"lake","areas":["dppt:lake-valor-area"],"indoor":false,"explicitIndoor":false,"lv":[44,45],"wild":2},{"name":"Lac Vérité","bg":"lake","areas":["dppt:lake-verity-after-galactic-intervention"],"indoor":false,"explicitIndoor":false,"lv":[45,46],"wild":3}]},
    {"name":"Badge Glaçon","region":"sinnoh","day":false,"band":[47,51],"routes":[{"name":"Mont Couronné (Route 216)","bg":"cave","areas":["dppt:mt-coronet-1f-route-216"],"indoor":true,"explicitIndoor":false,"lv":[47,48],"wild":3},{"name":"Route 216","bg":"mountain","areas":["dppt:sinnoh-route-216-area"],"indoor":false,"climate":{"snow":4,"blizzard":1},"explicitIndoor":false,"lv":[48,49],"wild":3},{"name":"Route 217","bg":"mountain","areas":["dppt:sinnoh-route-217-area"],"indoor":false,"climate":{"blizzard":6,"snow":1},"explicitIndoor":false,"lv":[49,50],"wild":4},{"name":"Rive du Lac Savoir","bg":"mountain","areas":["dppt:acuity-lakefront-area"],"indoor":false,"climate":{"blizzard":4,"snow":2},"explicitIndoor":false,"lv":[49,50],"wild":3},{"name":"Lac Savoir","bg":"mountain","areas":["dppt:lake-acuity-area"],"indoor":false,"climate":{"blizzard":6,"snow":1},"explicitIndoor":false,"lv":[50,51],"wild":3}]},
    {"name":"QG Galaxie","region":"sinnoh","day":false,"band":[52,56],"routes":[{"name":"QG Galaxie","bg":"town","areas":[],"species":[41,42,169,434,435,431,432,436,437,453,454],"indoor":true,"explicitIndoor":false,"lv":[52,56],"wild":0}]},
    {"name":"Monde Distorsion","region":"sinnoh","day":false,"band":[57,61],"routes":[{"name":"Mont Couronné","bg":"cave","areas":["dppt:mt-coronet-2f","dppt:mt-coronet-3f","dppt:mt-coronet-4f","dppt:mt-coronet-5f","dppt:mt-coronet-6f"],"indoor":true,"explicitIndoor":false,"lv":[57,58],"wild":4},{"name":"Mont Couronné enneigé","bg":"mountain","areas":["dppt:mt-coronet-exterior-snowfall","dppt:mt-coronet-exterior-blizzard"],"indoor":false,"climate":{"snow":4,"blizzard":1,"fog":1},"explicitIndoor":false,"lv":[58,60],"wild":3},{"name":"Source Adieu","bg":"lake","areas":["dppt:sendoff-spring-area"],"indoor":false,"explicitIndoor":false,"lv":[60,61],"wild":4}]},
    {"name":"Badge Phare","region":"sinnoh","day":false,"band":[62,66],"routes":[{"name":"Route 219","bg":"beach","areas":["dppt:sinnoh-route-219-area"],"indoor":false,"explicitIndoor":false,"lv":[62,63],"wild":3},{"name":"Chenal 220","bg":"pier","areas":["dppt:sinnoh-sea-route-220-area"],"indoor":false,"explicitIndoor":false,"lv":[63,64],"wild":3},{"name":"Route 221","bg":"beach","areas":["dppt:sinnoh-route-221-area"],"indoor":false,"explicitIndoor":false,"lv":[64,65],"wild":3},{"name":"Route 222","bg":"beach","areas":["dppt:sinnoh-route-222-area"],"indoor":false,"explicitIndoor":false,"lv":[65,66],"wild":3}]},
    {"name":"Route Victoire","region":"sinnoh","day":false,"band":[67,71],"routes":[{"name":"Chenal 223","bg":"pier","areas":["dppt:sinnoh-sea-route-223-area"],"indoor":false,"explicitIndoor":false,"lv":[67,69],"wild":4},{"name":"Route Victoire","bg":"cave","areas":["dppt:sinnoh-victory-road-1f","dppt:sinnoh-victory-road-2f","dppt:sinnoh-victory-road-b1f","dppt:sinnoh-victory-road-inside"],"indoor":true,"explicitIndoor":false,"lv":[69,71],"wild":6}]},
    {"name":"Conseil 4 : Aaron","region":"sinnoh","day":false,"band":[72,79],"routes":[{"name":"Salle","bg":"gym-bug","areas":["dppt:eterna-forest-area","dppt:sinnoh-route-205-south-towards-floaroma-town","dppt:great-marsh-area-1"],"indoor":true,"explicitIndoor":false,"lv":[72,79],"wild":0}]},
    {"name":"Conseil 4 : Terry","region":"sinnoh","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-ground","areas":["dppt:sinnoh-route-228-area","dppt:wayward-cave-1f","dppt:iron-island-b1f-left"],"indoor":true,"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Adrien","region":"sinnoh","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-fire","areas":["dppt:stark-mountain-area","dppt:fuego-ironworks-area","dppt:sinnoh-route-227-area"],"indoor":true,"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Lucio","region":"sinnoh","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["dppt:sinnoh-route-210-west-towards-celestic-town","dppt:mt-coronet-4f","dppt:lost-tower-5f"],"indoor":true,"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Maître de la Ligue","region":"sinnoh","day":false,"band":[95,94],"routes":[{"name":"Salle","bg":"gym-dragon","areas":["dppt:wayward-cave-b1f","dppt:sinnoh-victory-road-inside","dppt:sinnoh-route-217-area"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Mont Abrupt","region":"sinnoh","day":false,"band":[90,99],"routes":[{"name":"Route 225","bg":"mountain","areas":["dppt:sinnoh-route-225-area"],"indoor":false,"explicitIndoor":false,"lv":[90,92],"wild":3},{"name":"Chenal 226","bg":"pier","areas":["dppt:sinnoh-sea-route-226-area"],"indoor":false,"explicitIndoor":false,"lv":[92,94],"wild":3},{"name":"Route 227","bg":"mountain","areas":["dppt:sinnoh-route-227-area"],"indoor":false,"climate":{"ash":3,"sun":1},"explicitIndoor":false,"lv":[94,95],"wild":3},{"name":"Route 228","bg":"mountain","areas":["dppt:sinnoh-route-228-area"],"indoor":false,"climate":{"sand":4,"sun":2},"explicitIndoor":false,"lv":[95,97],"wild":4},{"name":"Mont Abrupt","bg":"cave","areas":["dppt:stark-mountain-entrance","dppt:stark-mountain-area","dppt:stark-mountain-inside"],"indoor":true,"explicitIndoor":false,"lv":[97,99],"wild":4}]},
    {"name":"Badge Triple","region":"unova","day":false,"band":[2,15],"routes":[{"name":"Route 1","bg":"prairie","areas":["bw:unova-route-1-area"],"indoor":false,"explicitIndoor":false,"lv":[2,4],"wild":3},{"name":"Route 2","bg":"prairie","areas":["bw:unova-route-2-area"],"indoor":false,"explicitIndoor":false,"lv":[4,7],"wild":3},{"name":"Ogoesse","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[7,10],"wild":0},{"name":"Vestiges du Rêve","bg":"forest","areas":["bw:dreamyard-area"],"indoor":false,"climate":{"fog":4,"rain":1,"sun":1},"explicitIndoor":false,"lv":[12,15],"wild":3}]},
    {"name":"Badge Basique","region":"unova","day":false,"band":[16,21],"routes":[{"name":"Route 3","bg":"prairie","areas":["bw:unova-route-3-area"],"indoor":false,"explicitIndoor":false,"lv":[16,17],"wild":3},{"name":"Veine Souterraine","bg":"cave","areas":["bw:wellspring-cave-area"],"indoor":true,"explicitIndoor":false,"lv":[17,19],"wild":4},{"name":"Route 3 (est)","bg":"prairie","areas":["bw:unova-route-3-area"],"habitat":"Route 3|bw:unova-route-3-area","indoor":false,"explicitIndoor":false,"lv":[19,20],"wild":3},{"name":"Maillard","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[18,20],"wild":0}]},
    {"name":"Badge Élytre","region":"unova","day":false,"band":[22,26],"routes":[{"name":"Forêt d'Empoigne","bg":"forest","areas":["bw:pinwheel-forest-outside","bw:pinwheel-forest-inside"],"indoor":false,"explicitIndoor":false,"lv":[22,23],"wild":4},{"name":"Forêt d'Empoigne (est)","bg":"forest","areas":["bw:pinwheel-forest-outside","bw:pinwheel-forest-inside"],"habitat":"Forêt d'Empoigne|bw:pinwheel-forest-outside+bw:pinwheel-forest-inside","indoor":false,"explicitIndoor":false,"lv":[23,24],"wild":3},{"name":"Pont Sagiciel","bg":"pier","areas":[],"species":[519,520,580],"indoor":false,"climate":{"rain":2,"storm":1},"explicitIndoor":false,"lv":[24,25],"wild":0},{"name":"Volucité","bg":"town","areas":[],"explicitIndoor":false,"lv":[25,26],"wild":0}]},
    {"name":"Château Enfoui","region":"unova","day":false,"band":[27,31],"routes":[{"name":"Route 4","bg":"prairie","areas":["bw:unova-route-4-area"],"indoor":false,"climate":{"sand":4,"sun":1},"explicitIndoor":false,"lv":[27,28],"wild":3},{"name":"Désert Délassant","bg":"prairie","areas":["bw:desert-resort-entrance","bw:desert-resort-area"],"indoor":false,"climate":{"sand":5,"sun":1},"explicitIndoor":false,"lv":[28,30],"wild":4},{"name":"Château Enfoui","bg":"cave","areas":["bw:relic-castle-a","bw:relic-castle-b","bw:relic-castle-c","bw:relic-castle-d"],"indoor":true,"explicitIndoor":false,"lv":[30,31],"wild":4}]},
    {"name":"Badge Volt","region":"unova","day":false,"band":[32,37],"routes":[{"name":"Route 4 (nord)","bg":"prairie","areas":["bw:unova-route-4-area"],"habitat":"Route 4|bw:unova-route-4-area","indoor":false,"climate":{"sand":4,"sun":1},"explicitIndoor":false,"lv":[32,33],"wild":3},{"name":"Méanville","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[33,35],"wild":0},{"name":"Route 16","bg":"prairie","areas":["bw:unova-route-16-area"],"indoor":false,"explicitIndoor":false,"lv":[35,36],"wild":3},{"name":"Route 5","bg":"prairie","areas":["bw:unova-route-5-area"],"indoor":false,"explicitIndoor":false,"lv":[36,37],"wild":3}]},
    {"name":"Badge Sismique","region":"unova","day":false,"band":[38,42],"routes":[{"name":"Pont Yoneuve","bg":"pier","areas":["bw:driftveil-drawbridge-area"],"indoor":false,"climate":{"rain":2,"storm":1},"explicitIndoor":false,"lv":[38,39],"wild":4},{"name":"Port Yoneuve","bg":"town","areas":[],"explicitIndoor":false,"lv":[39,41],"wild":0},{"name":"Hangar Frigorifique","bg":"cave","areas":["bw:cold-storage-area"],"indoor":true,"explicitIndoor":false,"lv":[41,42],"wild":4}]},
    {"name":"Badge Jet","region":"unova","day":false,"band":[43,47],"routes":[{"name":"Route 6","bg":"prairie","areas":["bw:unova-route-6-area"],"indoor":false,"explicitIndoor":false,"lv":[43,44],"wild":3},{"name":"Route 6 (nord)","bg":"prairie","areas":["bw:unova-route-6-area"],"habitat":"Route 6|bw:unova-route-6-area","indoor":false,"explicitIndoor":false,"lv":[44,45],"wild":3},{"name":"Grotte Électrolithe","bg":"cave","areas":["bw:chargestone-cave-1f","bw:chargestone-cave-b1f","bw:chargestone-cave-b2f"],"indoor":true,"explicitIndoor":false,"lv":[45,46],"wild":4},{"name":"Grotte Parsemille","bg":"cave","areas":["bw:mistralton-cave-area"],"indoor":true,"explicitIndoor":false,"lv":[46,47],"wild":3}]},
    {"name":"Badge Stalactite","region":"unova","day":false,"band":[48,52],"routes":[{"name":"Route 7","bg":"mountain","areas":["bw:unova-route-7-area"],"indoor":false,"climate":{"snow":3,"rain":2,"blizzard":0.3},"explicitIndoor":false,"lv":[48,49],"wild":3},{"name":"Tour des Cieux","bg":"cave","areas":["bw:celestial-tower-2f","bw:celestial-tower-3f","bw:celestial-tower-4f","bw:celestial-tower-5f"],"indoor":true,"explicitIndoor":false,"lv":[49,50],"wild":3},{"name":"Route 7 (nord)","bg":"mountain","areas":["bw:unova-route-7-area"],"habitat":"Route 7|bw:unova-route-7-area","indoor":false,"climate":{"snow":3,"rain":2,"blizzard":0.3},"explicitIndoor":false,"lv":[50,51],"wild":3},{"name":"Mont Foré","bg":"cave","areas":["bw:twist-mountain-b1f-3f"],"indoor":true,"explicitIndoor":false,"lv":[50,51],"wild":4},{"name":"Flocombe","bg":"town","areas":[],"explicitIndoor":false,"lv":[51,52],"wild":0}]},
    {"name":"Tour Dragospire","region":"unova","day":false,"band":[53,57],"routes":[{"name":"Tourbière Flocombe","bg":"lake","areas":["bw:moor-of-icirrus-area"],"indoor":false,"climate":{"rain":5,"fog":1},"explicitIndoor":false,"lv":[53,54],"wild":3},{"name":"Route 8","bg":"lake","areas":["bw:unova-route-8-area"],"indoor":false,"climate":{"rain":5,"fog":1},"explicitIndoor":false,"lv":[54,55],"wild":3},{"name":"Tour Dragospire","bg":"mountain","areas":["bw:dragonspiral-tower-outside","bw:dragonspiral-tower-entrance","bw:dragonspiral-tower-1f","bw:dragonspiral-tower-2f"],"indoor":false,"climate":{"snow":3,"rain":2,"blizzard":0.3},"explicitIndoor":false,"lv":[55,56],"wild":4},{"name":"Tour Dragospire","bg":"mountain","areas":[],"indoor":false,"explicitIndoor":false,"lv":[56,57],"wild":0}]},
    {"name":"Badge Mythe","region":"unova","day":false,"band":[58,62],"routes":[{"name":"Route 9","bg":"prairie","areas":["bw:unova-route-9-area"],"indoor":false,"explicitIndoor":false,"lv":[58,59],"wild":4},{"name":"Route 9 (est)","bg":"prairie","areas":["bw:unova-route-9-area"],"habitat":"Route 9|bw:unova-route-9-area","indoor":false,"explicitIndoor":false,"lv":[59,61],"wild":3},{"name":"Janusia","bg":"town","areas":[],"explicitIndoor":false,"lv":[61,62],"wild":0}]},
    {"name":"Route Victoire","region":"unova","day":false,"band":[63,69],"routes":[{"name":"Route 10","bg":"prairie","areas":["bw:unova-route-10-area","bw:unova-route-10-victory-road-gate"],"indoor":false,"explicitIndoor":false,"lv":[63,65],"wild":4},{"name":"Route Victoire","bg":"cave","areas":["bw:unova-victory-road-outside","bw:unova-victory-road-1f-unknown-room","bw:unova-victory-road-4f-middle-room","bw:unova-victory-road-unknown-area-53"],"indoor":true,"explicitIndoor":false,"lv":[65,67],"wild":4},{"name":"Route Victoire","bg":"cave","areas":["bw:unova-victory-road-outside","bw:unova-victory-road-1f-unknown-room","bw:unova-victory-road-4f-middle-room","bw:unova-victory-road-unknown-area-53"],"indoor":true,"explicitIndoor":false,"lv":[67,69],"wild":3}]},
    {"name":"Conseil 4 : Anis","region":"unova","day":false,"band":[70,79],"routes":[{"name":"Salle","bg":"gym-ghost","areas":["bw:celestial-tower-2f","bw:relic-castle-a","bw:dreamyard-area"],"indoor":true,"explicitIndoor":false,"lv":[70,79],"wild":0}]},
    {"name":"Conseil 4 : Pieris","region":"unova","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-dark","areas":["bw:unova-route-4-area","bw:desert-resort-area","bw:unova-route-9-area"],"indoor":true,"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Percila","region":"unova","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-psychic","areas":["bw:dreamyard-area","bw:unova-route-5-area","bw:desert-resort-area"],"indoor":true,"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Kunz","region":"unova","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-fighting","areas":["bw:pinwheel-forest-outside","bw:unova-route-10-area","bw:wellspring-cave-area"],"indoor":true,"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Palais de N","region":"unova","day":false,"band":[95,94],"routes":[{"name":"Palais de N","bg":"cave","areas":["bw:relic-castle-c","bw:chargestone-cave-b1f","bw:twist-mountain-b1f-3f"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Ghetis","region":"unova","day":false,"band":[95,94],"routes":[{"name":"Palais de N","bg":"cave","areas":["bw:relic-castle-d","bw:dragonspiral-tower-2f","bw:giant-chasm-area"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Grotte Cyclopéenne","region":"unova","day":false,"band":[90,99],"routes":[{"name":"Route 11","bg":"prairie","areas":["bw:unova-route-11-area"],"indoor":false,"explicitIndoor":false,"lv":[90,91],"wild":1},{"name":"Pont du Hameau","bg":"pier","areas":["bw:village-bridge-area"],"indoor":false,"climate":{"rain":2,"storm":1},"explicitIndoor":false,"lv":[91,92],"wild":1},{"name":"Route 12","bg":"prairie","areas":["bw:unova-route-12-area"],"indoor":false,"explicitIndoor":false,"lv":[92,93],"wild":1},{"name":"Route 13","bg":"beach","areas":["bw:unova-route-13-area"],"indoor":false,"explicitIndoor":false,"lv":[92,93],"wild":1},{"name":"Baie Vaguelone","bg":"beach","areas":["bw:undella-town-area","bw:undella-bay-area"],"indoor":false,"explicitIndoor":false,"lv":[93,94],"wild":1},{"name":"Route 14","bg":"beach","areas":["bw:unova-route-14-area"],"indoor":false,"explicitIndoor":false,"lv":[94,95],"wild":2},{"name":"Route 15","bg":"prairie","areas":["bw:unova-route-15-area"],"indoor":false,"explicitIndoor":false,"lv":[95,96],"wild":1},{"name":"Forêt Blanche","bg":"forest","areas":[],"species":[187,191,270,285,315,43,427,114,39,183,300,333],"indoor":false,"explicitIndoor":false,"lv":[95,96],"wild":2,"day":true},{"name":"Ville Noire","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[96,97],"wild":0,"night":true},{"name":"Route 16","bg":"prairie","areas":["bw:unova-route-16-area"],"indoor":false,"explicitIndoor":false,"lv":[97,98],"wild":1},{"name":"Bois des Illusions","bg":"forest","areas":["bw:lostlorn-forest-area"],"indoor":false,"climate":{"fog":4,"rain":1},"explicitIndoor":false,"lv":[98,99],"wild":2},{"name":"Grotte Cyclopéenne","bg":"cave","areas":["bw:giant-chasm-outside","bw:giant-chasm-area","bw:giant-chasm-forest","bw:giant-chasm-forest-cave"],"indoor":true,"explicitIndoor":false,"lv":[98,99],"wild":2}]},
    {"name":"Badge Coléoptère","region":"kalos","day":false,"band":[2,15],"routes":[{"name":"Route 2","bg":"prairie","areas":["xy:kalos-route-2-area"],"indoor":false,"explicitIndoor":false,"lv":[2,3],"wild":3},{"name":"Forêt de Neuvartault","bg":"forest","areas":["xy:santalune-forest-area"],"indoor":false,"explicitIndoor":false,"lv":[3,5],"wild":4},{"name":"Route 3","bg":"prairie","areas":["xy:kalos-route-3-area"],"indoor":false,"explicitIndoor":false,"lv":[6,9],"wild":3},{"name":"Route 22","bg":"prairie","areas":["xy:kalos-route-22-area"],"indoor":false,"explicitIndoor":false,"lv":[9,13],"wild":3}]},
    {"name":"Illumis","region":"kalos","day":false,"band":[16,21],"routes":[{"name":"Route 4","bg":"prairie","areas":["xy:kalos-route-4-area"],"indoor":false,"explicitIndoor":false,"lv":[16,17],"wild":4},{"name":"Illumis","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[17,19],"wild":0},{"name":"Illumis (Avenue)","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[19,20],"wild":0},{"name":"Illumis (Tour Prismatique)","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[20,21],"wild":0}]},
    {"name":"Palais Chaydeuvre","region":"kalos","day":false,"band":[22,26],"routes":[{"name":"Route 5","bg":"prairie","areas":["xy:kalos-route-5-area"],"indoor":false,"explicitIndoor":false,"lv":[22,23],"wild":3},{"name":"Fort-Vanitas","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[23,24],"wild":0},{"name":"Route 6","bg":"prairie","areas":["xy:kalos-route-6-area"],"indoor":false,"explicitIndoor":false,"lv":[23,24],"wild":3},{"name":"Palais Chaydeuvre","bg":"lake","areas":["xy:parfum-palace-area"],"indoor":false,"explicitIndoor":false,"lv":[24,25],"wild":2},{"name":"Route 7","bg":"prairie","areas":["xy:kalos-route-7-area","xy:kalos-berry-fields-area"],"indoor":false,"explicitIndoor":false,"lv":[25,26],"wild":4},{"name":"Cave Connecterre","bg":"cave","areas":["xy:connecting-cave-area"],"indoor":true,"explicitIndoor":false,"lv":[25,26],"wild":3}]},
    {"name":"Badge Mur","region":"kalos","day":false,"band":[27,31],"routes":[{"name":"Route 8","bg":"beach","areas":["xy:kalos-route-8-area"],"indoor":false,"explicitIndoor":false,"lv":[27,28],"wild":3},{"name":"Roche-sur-Gliffe","bg":"pier","areas":["xy:ambrette-town-area"],"indoor":false,"explicitIndoor":false,"lv":[28,29],"wild":2},{"name":"Route 9","bg":"prairie","areas":["xy:kalos-route-9-area"],"indoor":false,"climate":{"sand":4,"sun":1},"explicitIndoor":false,"lv":[29,30],"wild":3},{"name":"Grotte Étincelante","bg":"cave","areas":["xy:glittering-cave-unknown-area-303","xy:glittering-cave-unknown-area-304"],"indoor":true,"explicitIndoor":false,"lv":[29,30],"wild":4},{"name":"Relifac-le-Haut","bg":"pier","areas":["xy:cyllage-city-area"],"indoor":false,"explicitIndoor":false,"lv":[30,31],"wild":2}]},
    {"name":"Badge Lutte","region":"kalos","day":false,"band":[32,36],"routes":[{"name":"Route 10","bg":"prairie","areas":["xy:kalos-route-10-area"],"indoor":false,"explicitIndoor":false,"lv":[32,33],"wild":3},{"name":"Route 11","bg":"prairie","areas":["xy:kalos-route-11-area"],"indoor":false,"explicitIndoor":false,"lv":[33,34],"wild":3},{"name":"Grotte Miroitante","bg":"cave","areas":["xy:reflection-cave-unknown-area-305","xy:reflection-cave-unknown-area-306","xy:reflection-cave-unknown-area-307","xy:reflection-cave-unknown-area-308"],"indoor":true,"explicitIndoor":false,"lv":[34,35],"wild":4},{"name":"Yantreizh","bg":"pier","areas":["xy:shalour-city-area"],"explicitIndoor":false,"lv":[35,36],"wild":2}]},
    {"name":"Badge Végétal","region":"kalos","day":false,"band":[37,41],"routes":[{"name":"Route 12","bg":"beach","areas":["xy:kalos-route-12-area"],"indoor":false,"explicitIndoor":false,"lv":[37,38],"wild":3},{"name":"Baie Azur","bg":"beach","areas":["xy:azure-bay-area"],"indoor":false,"explicitIndoor":false,"lv":[38,40],"wild":3},{"name":"Port Tempères","bg":"town","areas":[],"explicitIndoor":false,"lv":[40,41],"wild":0}]},
    {"name":"Badge Tension","region":"kalos","day":false,"band":[42,46],"routes":[{"name":"Route 13","bg":"prairie","areas":["xy:kalos-route-13-area"],"indoor":false,"climate":{"sand":5,"sun":1},"explicitIndoor":false,"lv":[42,43],"wild":4},{"name":"Illumis","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[43,44],"wild":0},{"name":"Route 13 (nord)","bg":"prairie","areas":["xy:kalos-route-13-area"],"habitat":"Route 13|xy:kalos-route-13-area","indoor":false,"climate":{"sand":5,"sun":1},"explicitIndoor":false,"lv":[44,45],"wild":3},{"name":"Centrale de Kalos","bg":"town","areas":[],"indoor":true,"explicitIndoor":true,"lv":[44,45],"wild":0},{"name":"Illumis (Tour Prismatique)","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[45,46],"wild":0}]},
    {"name":"Badge Nymphe","region":"kalos","day":false,"band":[47,51],"routes":[{"name":"Route 14","bg":"lake","areas":["xy:kalos-route-14-area"],"indoor":false,"climate":{"rain":4,"fog":2,"storm":1},"explicitIndoor":false,"lv":[47,48],"wild":4},{"name":"Romant-sous-Bois","bg":"pier","areas":["xy:laverre-city-area"],"explicitIndoor":false,"lv":[48,50],"wild":3},{"name":"Usine de Poké Balls","bg":"town","areas":[],"indoor":true,"explicitIndoor":true,"lv":[50,51],"wild":0}]},
    {"name":"Badge Psychisme","region":"kalos","day":false,"band":[52,56],"routes":[{"name":"Route 15","bg":"forest","areas":["xy:kalos-route-15-area"],"indoor":false,"explicitIndoor":false,"lv":[52,53],"wild":3},{"name":"Route 16","bg":"prairie","areas":["xy:kalos-route-16-area"],"indoor":false,"explicitIndoor":false,"lv":[53,54],"wild":3},{"name":"Hôtel Désolation","bg":"town","areas":["xy:lost-hotel-area"],"indoor":true,"explicitIndoor":true,"lv":[53,54],"wild":3},{"name":"La Frescale","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[54,55],"wild":0},{"name":"Caverne Gelée","bg":"cave","areas":["xy:frost-cavern-unknown-area-313","xy:frost-cavern-unknown-area-314","xy:frost-cavern-unknown-area-315","xy:frost-cavern-unknown-area-316","xy:frost-cavern-unknown-area-317"],"indoor":true,"explicitIndoor":false,"lv":[54,55],"wild":4},{"name":"Route 17","bg":"mountain","areas":["xy:kalos-route-17-area"],"indoor":false,"climate":{"snow":4,"blizzard":1},"explicitIndoor":false,"lv":[55,56],"wild":3},{"name":"Flusselles","bg":"town","areas":[],"explicitIndoor":false,"lv":[55,56],"wild":0}]},
    {"name":"Team Flare","region":"kalos","day":false,"band":[57,61],"routes":[{"name":"Illumis","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[57,58],"wild":0},{"name":"Labos Lysandre","bg":"town","areas":[],"indoor":true,"explicitIndoor":true,"lv":[58,59],"wild":0},{"name":"Cromlac’h","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[59,60],"wild":0},{"name":"Repaire Team Flare","bg":"cave","areas":[],"indoor":true,"explicitIndoor":true,"lv":[59,60],"wild":0},{"name":"Repaire Team Flare (fond)","bg":"cave","areas":[],"indoor":true,"explicitIndoor":true,"lv":[60,61],"wild":0}]},
    {"name":"Badge Iceberg","region":"kalos","day":false,"band":[62,66],"routes":[{"name":"Route 18","bg":"mountain","areas":["xy:kalos-route-18-area"],"indoor":false,"explicitIndoor":false,"lv":[62,63],"wild":3},{"name":"Mozheim","bg":"pier","areas":["xy:couriway-town-area"],"indoor":false,"explicitIndoor":false,"lv":[63,64],"wild":2},{"name":"Route 19","bg":"lake","areas":["xy:kalos-route-19-area"],"indoor":false,"climate":{"rain":3,"fog":2,"snow":1},"explicitIndoor":false,"lv":[64,65],"wild":3},{"name":"Route 19 (ouest)","bg":"lake","areas":["xy:kalos-route-19-area"],"habitat":"Route 19|xy:kalos-route-19-area","indoor":false,"climate":{"rain":3,"fog":2,"snow":1},"explicitIndoor":false,"lv":[64,65],"wild":3},{"name":"Auffrac-les-Congères","bg":"town","areas":[],"explicitIndoor":false,"lv":[65,66],"wild":0}]},
    {"name":"Route Victoire","region":"kalos","day":false,"band":[67,71],"routes":[{"name":"Route 20","bg":"forest","areas":["xy:kalos-route-20-area"],"indoor":false,"climate":{"fog":3,"rain":1},"explicitIndoor":false,"lv":[67,68],"wild":3},{"name":"Village Pokémon","bg":"forest","areas":["xy:pokemon-village-area"],"indoor":false,"explicitIndoor":false,"lv":[68,69],"wild":3},{"name":"Route 21","bg":"prairie","areas":["xy:kalos-route-21-area"],"indoor":false,"explicitIndoor":false,"lv":[69,70],"wild":3},{"name":"Route Victoire","bg":"cave","areas":["xy:kalos-victory-road-outside","xy:kalos-victory-road-unknown-area-322","xy:kalos-victory-road-unknown-area-324","xy:kalos-victory-road-unknown-area-326","xy:kalos-victory-road-unknown-area-328"],"indoor":false,"explicitIndoor":false,"lv":[69,70],"wild":4},{"name":"Route Victoire (sommet)","bg":"cave","areas":["xy:kalos-victory-road-outside","xy:kalos-victory-road-unknown-area-322","xy:kalos-victory-road-unknown-area-324","xy:kalos-victory-road-unknown-area-326","xy:kalos-victory-road-unknown-area-328"],"habitat":"Route Victoire|xy:kalos-victory-road-outside+xy:kalos-victory-road-unknown-area-322+xy:kalos-victory-road-unknown-area-324+xy:kalos-victory-road-unknown-area-326+xy:kalos-victory-road-unknown-area-328","indoor":false,"explicitIndoor":false,"lv":[70,71],"wild":3}]},
    {"name":"Conseil 4 : Malva","region":"kalos","day":false,"band":[72,79],"routes":[{"name":"Salle","bg":"gym-fire","areas":["xy:kalos-route-13-area","xy:glittering-cave-unknown-area-303","xy:kalos-route-18-area"],"indoor":true,"explicitIndoor":false,"lv":[72,79],"wild":0}]},
    {"name":"Conseil 4 : Narcisse","region":"kalos","day":false,"band":[80,84],"routes":[{"name":"Salle","bg":"gym-water","areas":["xy:azure-bay-area","xy:kalos-route-8-area","xy:kalos-route-12-area"],"indoor":true,"explicitIndoor":false,"lv":[80,84],"wild":0}]},
    {"name":"Conseil 4 : Thyméo","region":"kalos","day":false,"band":[85,89],"routes":[{"name":"Salle","bg":"gym-steel","areas":["xy:kalos-route-18-area","xy:lost-hotel-area","xy:kalos-victory-road-unknown-area-322"],"indoor":true,"explicitIndoor":false,"lv":[85,89],"wild":0}]},
    {"name":"Conseil 4 : Dracéna","region":"kalos","day":false,"band":[90,94],"routes":[{"name":"Salle","bg":"gym-dragon","areas":["xy:kalos-victory-road-outside","xy:kalos-route-14-area","xy:terminus-cave-1f"],"indoor":true,"explicitIndoor":false,"lv":[90,94],"wild":0}]},
    {"name":"Maître de la Ligue","region":"kalos","day":false,"band":[95,94],"routes":[{"name":"Salle","bg":"gym-fairy","areas":["xy:kalos-victory-road-unknown-area-322","xy:kalos-route-21-area","xy:pokemon-village-area"],"indoor":true,"explicitIndoor":false,"lv":[95,96],"wild":0}]},
    {"name":"Après la Ligue","region":"kalos","day":false,"band":[90,99],"routes":[{"name":"Batisques","bg":"town","areas":[],"indoor":false,"explicitIndoor":false,"lv":[90,92],"wild":0},{"name":"Maison de Combat","bg":"town","areas":[],"indoor":true,"explicitIndoor":true,"lv":[92,94],"wild":0},{"name":"Safari des Amis","bg":"prairie","areas":["xy:friend-safari-bug","xy:friend-safari-dark","xy:friend-safari-dragon","xy:friend-safari-electric","xy:friend-safari-fairy","xy:friend-safari-fighting","xy:friend-safari-fire","xy:friend-safari-flying","xy:friend-safari-ghost","xy:friend-safari-grass","xy:friend-safari-ground","xy:friend-safari-ice","xy:friend-safari-normal","xy:friend-safari-poison","xy:friend-safari-psychic","xy:friend-safari-rock","xy:friend-safari-steel","xy:friend-safari-water"],"indoor":false,"explicitIndoor":false,"lv":[94,95],"wild":5},{"name":"Grotte Coda","bg":"cave","areas":["xy:terminus-cave-1f","xy:terminus-cave-b1f-left","xy:terminus-cave-b1f-right","xy:terminus-cave-b2f","xy:terminus-cave-zygardes-chamber"],"indoor":true,"explicitIndoor":false,"lv":[95,97],"wild":3},{"name":"Grotte Coda (fond)","bg":"cave","areas":["xy:terminus-cave-1f","xy:terminus-cave-b1f-left","xy:terminus-cave-b1f-right","xy:terminus-cave-b2f","xy:terminus-cave-zygardes-chamber"],"habitat":"Grotte Coda|xy:terminus-cave-1f+xy:terminus-cave-b1f-left+xy:terminus-cave-b1f-right+xy:terminus-cave-b2f+xy:terminus-cave-zygardes-chamber","indoor":true,"explicitIndoor":false,"lv":[97,99],"wild":4}]}
  ]
};

// 统一补充预测新增形态的中文展示，保留形态 ID 和各自进化关系。
(function (root) {
  'use strict';
  const labels = {
    35101: '太阳的样子', 35102: '雨水的样子', 35103: '雪云的样子',
    38601: '攻击形态', 38602: '防御形态', 38603: '速度形态',
    41201: '砂土蓑衣', 41202: '垃圾蓑衣', 41301: '砂土蓑衣', 41302: '垃圾蓑衣',
    48701: '起源形态', 49201: '天空形态',
    64601: '暗黑酋雷姆', 64602: '焰白酋雷姆',
    64101: '灵兽形态', 64201: '灵兽形态', 64501: '灵兽形态', 64801: '舞步形态',
    64901: '水流卡带', 64902: '闪电卡带', 64903: '火焰卡带', 64904: '冰冻卡带',
    72001: '解放形态', 52101: '雌性', 59201: '雌性', 59301: '雌性', 66801: '雌性', 67801: '雌性',
    66601: '群岛花纹', 66602: '大陆花纹', 66603: '高雅花纹', 66604: '幻彩花纹',
    66605: '庭园花纹', 66606: '荒野花纹', 66607: '冰雪花纹', 66608: '热带雨林花纹',
    66609: '大海花纹', 66610: '摩登花纹', 66611: '骤雨花纹', 66612: '大洋花纹',
    66613: '球球花纹', 66614: '雪国花纹', 66615: '大河花纹', 66616: '沙尘花纹',
    66617: '热带草原花纹', 66618: '太阳花纹', 66619: '雪原花纹',
    67601: '心形造型', 67602: '星形造型', 67603: '菱形造型', 67604: '淑女造型',
    67605: '贵妇造型', 67606: '绅士造型', 67607: '女王造型', 67608: '歌舞伎造型', 67609: '国王造型',
    17201: '刺刺耳', 68101: '刀剑形态'
  };
  const types = ['火', '水', '草', '电', '冰', '格斗', '毒', '地面', '飞行', '超能力', '虫', '岩石', '幽灵', '龙', '恶', '钢', '妖精'];
  types.forEach((type, i) => { labels[49301 + i] = type + '属性'; });
  for (const form of root.PC_ENCOUNTER_DATA.forms) {
    if (root.PC_DATA[form.id]) continue;
    const base = root.PC_DATA[form.base], label = labels[form.id];
    if (!base || !label) continue;
    const name = form.id === 64601 || form.id === 64602 ? label : base.n + '（' + label + '）';
    root.PC_DATA[form.id] = { ...base, n: name, b: form.base };
    root.PC_FORM_DATA[form.id] = {
      base: form.base, name,
      evolvesTo: (root.PC_ENCOUNTER_DATA.evolutions[form.id] || []).map(e => e.to)
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);

/* Poke'Catch 防掉线助手 —— 统一存档读取层（隔离世界 / document_start）
 *
 * 各功能（图鉴 / 培育屋 / 黑市 / 刷取 / 神兽追踪 / 联盟刷钱）都从这里取存档。
 *
 * 线上游戏把存档存在 localStorage["gachamon-save-v1"]。直接读、容错解析即可：
 * 兼容「双重 JSON」「{data:...} 包裹」「尾部多出日志/分隔符」这几种常见情况。
 * 不做任何「形状打分 / 字段白名单」——游戏改版增删字段也要照样能读，
 * 解析成功即采用，避免误判成「读不到存档」。
 *
 * 边界：全程只读，绝不写游戏域名下任何 localStorage / sessionStorage。
 * 配置、统计、日志照旧只写扩展自己的 chrome.storage。
 */
(function (root) {
  'use strict';

  if (root.PCG_SAVE) return;

  var CFG = root.PCG_CONFIG || {};
  var PRIMARY = CFG.SAVE_KEY || 'gachamon-save-v1';
  var CACHE_MS = 240;

  var S = { at: 0, obj: null, raw: '', src: '', err: '' };

  /* 一层容错 JSON 解析：裸 JSON、双重 JSON、尾部多余字符都能兜住。 */
  function jsonParse(s) {
    if (typeof s !== 'string') return null;
    var t = s.replace(/^\uFEFF/, '').replace(/^\s+|\s+$/g, '');
    if (!t) return null;
    try {
      return JSON.parse(t);
    } catch (e) {
      /* 继续尝试 */
    }
    // 双重 JSON 由 parse() 下一层解码；失败后不重复解析同一个输入。
    // 尾部多出日志 / 分隔符时，截到最后一个完整括号
    var end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (end > 0 && end < t.length - 1) {
      try {
        return JSON.parse(t.slice(0, end + 1));
      } catch (e3) {
        /* ignore */
      }
    }
    return null;
  }

  /* 容忍一层 {data:...} / {save:...} / {state:...} 包裹。 */
  function unwrap(v) {
    if (!v || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v;
    var names = ['data', 'save', 'state', 'value', 'payload', 'S', 'game', 'result', 'record'];
    for (var i = 0; i < names.length; i++) {
      var c = v[names[i]];
      if (!c) continue;
      if (c && typeof c === 'object') return c;
      if (typeof c === 'string' && c.length > 20) {
        var p = jsonParse(c);
        if (p && typeof p === 'object') return p;
      }
    }
    return v;
  }

  /* ------------------------------------------------------------------ *
   * SaveWire 解包(v1.180)
   * ------------------------------------------------------------------ *
   * 游戏 v0.5.18x 起把存档压成自家格式再落盘:
   *
   *   { ...顶层的普通字段..., fmt:2, mz:{ m:[...], r:[...], w:[...], dx:1, s:[...], o:[...] } }
   *
   *   mons      → 整段搬进 mz.m,每只压成定长数组
   *               [uid, id, level, xp, 地区下标, 地点下标, caughtAt 相对 uid 的差值, 其余字段对象]
   *   dex       → 值从对象压成数组 [caught, firstAt, 地区位图, shiny, n],且 mz.dx=1
   *   seen      → 只留「dex 里没有的那些 id」,放进 mz.s
   *   pcOrder   → 压成「mons 的下标」,放进 mz.o
   *
   * 所以直接 JSON.parse 出来的对象是**有壳没肉**的:能解析(兼容性检测因此照样
   * 全绿),但 mons / seen 根本不存在 —— 各功能就会报「还没读到存档」。
   * 这里按游戏 SaveWire.unpack 的原始逻辑原样还原,只做只读解包,不回写。
   *
   * 判据(与游戏一致):fmt===2 且 mz 是对象才解包;其余形状原样返回,
   * 老存档 / 云端裸 JSON 照旧能用。 */
  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }
  function isInt(v) {
    return typeof v === 'number' && Number.isSafeInteger(v);
  }
  /* uid 前 8 位是 36 进制的「捕获时刻」秒数,caughtAt 存的是相对它的差值 */
  function uidClock(uid) {
    if (typeof uid !== 'string' || !/^[0-9a-z]{8}/.test(uid)) return NaN;
    return parseInt(uid.slice(0, 8), 36);
  }
  /* 单只宝可梦:定长数组 → 对象 */
  function unpackMon(row, regs, wheres) {
    if (!Array.isArray(row)) return row;
    var m = { shiny: false };
    if (row[0] != null) m.uid = row[0];
    if (row[1] != null) m.id = row[1];
    if (row[2] != null) m.level = row[2];
    if (row[3] != null) m.xp = row[3];
    if (row[4] != null) m.reg = regs[row[4]];
    if (row[5] != null) m.where = wheres[row[5]];
    var clock = uidClock(row[0]);
    if (isInt(row[6]) && Math.abs(row[6]) < 1e15 && isInt(clock)) m.caughtAt = clock + row[6];
    if (isObj(row[7])) {
      for (var k in row[7]) {
        if (Object.prototype.hasOwnProperty.call(row[7], k)) m[k] = row[7][k];
      }
    }
    return m;
  }
  /* 单条图鉴:数组 → 对象(地区用位图还原) */
  function unpackDex(row, regs) {
    if (!Array.isArray(row)) return row;
    var d = {};
    if (isInt(row[2]) && row[2] >= 0) {
      d.regs = {};
      for (var i = 0; i < regs.length; i++) if (row[2] & (1 << i)) d.regs[regs[i]] = 1;
    }
    if (row[0] != null) d.caught = row[0];
    if (row[1] != null) d.firstAt = row[1];
    if (row.length > 3 && row[3] !== null) d.shiny = row[3];
    if (row.length > 4 && row[4] !== null) d.n = row[4];
    return d;
  }
  function unpackWire(k) {
    if (!isObj(k) || k.fmt !== 2 || !isObj(k.mz)) return k;
    var mz = k.mz,
      out = {},
      key;
    for (key in k) if (Object.prototype.hasOwnProperty.call(k, key)) out[key] = k[key];
    delete out.mz;
    delete out.fmt;
    var regs = Array.isArray(mz.r) ? mz.r : [];
    var wheres = Array.isArray(mz.w) ? mz.w : [];
    out.mons = Array.isArray(mz.m)
      ? mz.m.map(function (row) {
          return unpackMon(row, regs, wheres);
        })
      : [];
    if (mz.dx === 1 && isObj(k.dex)) {
      out.dex = {};
      for (key in k.dex) {
        if (Object.prototype.hasOwnProperty.call(k.dex, key))
          out.dex[key] = unpackDex(k.dex[key], regs);
      }
    }
    /* seen 只存了「dex 里没有的」,解包时要与 dex 的键合并回去 */
    if (Array.isArray(mz.s)) {
      out.seen = {};
      var ids = Object.keys(isObj(out.dex) ? out.dex : {}).concat(mz.s);
      for (var i = 0; i < ids.length; i++) out.seen[ids[i]] = true;
    }
    /* pcOrder 存的是 mons 下标,还原成 uid */
    if (Array.isArray(mz.o)) {
      out.pcOrder = mz.o.map(function (v) {
        return isInt(v) ? out.mons[v] && out.mons[v].uid : v;
      });
    }
    return out;
  }

  function parse(raw, onWire) {
    var v = jsonParse(raw);
    if (!v) return null;
    if (typeof v === 'string') {
      v = jsonParse(v);
      if (!v || typeof v !== 'object') return null;
    }
    v = unwrap(v);
    /* 解包要放在 unwrap 之后:云端那条路径可能把打包结果再套一层 {data:...} */
    if (!isObj(v)) return v;
    /* 解包失败(游戏又改结构 / 存档残缺)时绝不能把整次读取拖死 ——
     * 退回原始对象,让上层按「字段缺失」处理,至少兼容性面板还看得见。 */
    try {
      var decoded = unpackWire(v);
      if (decoded !== v && onWire) onWire();
      return decoded;
    } catch (e) {
      return v;
    }
  }

  /* force=true 绕过时间缓存,用于「此刻」就要最新数据的地方(收藏 / 战斗结算)。 */
  function read(force) {
    var now = Date.now();
    if (!force && S.obj && now - S.at < CACHE_MS) return S.obj;
    var raw = '';
    try {
      raw = root.localStorage.getItem(PRIMARY) || '';
    } catch (e) {
      raw = '';
    }
    if (S.obj && raw === S.raw) {
      S.at = now;
      return S.obj;
    }
    S.wired = false;
    var obj = raw
      ? parse(raw, function () {
          S.wired = true;
        })
      : null;
    S.at = now;
    S.obj = obj;
    S.raw = obj ? raw : '';
    S.src = obj ? 'localStorage' : '';
    S.err = obj ? '' : 'localStorage 里没有 ' + PRIMARY;
    return obj;
  }

  function rawOf(force) {
    read(force);
    return S.raw;
  }

  function diag() {
    read();
    var o = S.obj || {};
    var mons = Array.isArray(o.mons) ? o.mons.length : 0;
    var dex = o.dex && typeof o.dex === 'object' ? Object.keys(o.dex).length : 0;
    return {
      ok: !!S.obj,
      src: S.src,
      key: PRIMARY,
      err: S.err,
      bytes: S.raw.length,
      mons: mons,
      dex: dex,
      wired: !!S.wired,
      brief: S.obj
        ? '存档 OK · ' +
          S.src +
          ':' +
          PRIMARY +
          (S.wired ? '(已解包)' : '') +
          ' · ' +
          mons +
          ' 只' +
          (dex ? ' · 图鉴 ' + dex + ' 条' : '')
        : '读不到存档 · ' + (S.err || '未知原因')
    };
  }

  /* 返回已收录闪光图鉴的精灵 ID，供列表展示与筛选共用。 */
  function shinyDexIds(save) {
    var out = new Set();
    var dex = save && isObj(save.dex) ? save.dex : {};
    for (var id in dex) {
      if (!Object.prototype.hasOwnProperty.call(dex, id)) continue;
      if (!dex[id] || !dex[id].shiny) continue;
      var numericId = Number(id);
      if (Number.isFinite(numericId)) out.add(numericId);
    }
    return out;
  }

  root.PCG_SAVE = {
    read: read,
    raw: rawOf,
    publicDayRaw: function () {
      try {
        var raw = root.localStorage.getItem('pokecatch.dayfile') || '';
        return raw.length <= 1048576 ? raw : '';
      } catch { return ''; }
    },
    diag: diag,
    parse: function (raw) {
      return parse(raw);
    },
    unpackWire: unpackWire,
    shinyDexIds: shinyDexIds,
    PRIMARY: PRIMARY
  };
})(typeof window !== 'undefined' ? window : this);

/* Poke'Catch 伊布助手 —— 路闪(野外闪光)预测
 *
 * 游戏 v0.5.184 起把野外闪光也改成「按账号序号 k 定死」,和化石闪光是同一套内核:
 *
 *   // 游戏本体(生成野生遭遇时)
 *   const Ya = d.nextWild();                      // 取出当前 wildN 并 +1
 *   const vt = d.fixedRoll("wild", Ya) < Math.min(1, d.shinyRate(region) * d.buffMult("shiny"));
 *
 *   // nextWild():wildN 不存在时先用 stats.battles 初始化,之后每次调用 +1
 *   // fixedRoll(上下文, k) = 本文件 hash(`${since}:${id}|wild|${k}|0`)
 *   // shinyRate(region)    = 1/2048 (基础)  × (该地区图鉴集齐 ? 2 : 1)
 *   // buffMult("shiny")    = 树果加成(Frista/Myrte 系,×2 起)
 *
 * 所以「第 k 次野外遭遇会不会闪光」是完全可以提前算出来的,只跟 k 有关,
 * 跟地区、跟遇到的是哪只都无关 —— 只有「闪不闪」看 k,「闪的是谁」看当时刷出什么。
 *
 * 本模块只读存档,不碰游戏、不改存档、不自动操作,纯预测。
 *
 * 输出三条线(按所需加成档位):
 *   plain —— 1/2048 无加成;
 *   dex   —— 1/1024 一种加成(异色果 Frista 或 图鉴集齐,任一生效);
 *   both  —— 1/512  两种加成同时生效(异色果 ×2 × 图鉴集齐 ×2)。
 * 三条线逐层包含:plain ⊆ dex ⊆ both。面板把三条线按「还差多少场」
 * 合并成一条清单,每行标出至少需要哪一档加成。
 */
(function (root) {
  'use strict';

  if (root.PCG_ROAD_SHINY) return;

  /* ------------------------------------------------------------------ *
   * 0. 与游戏逐位一致的哈希(和 underground-forecast.js / content.js 同一份)
   * ------------------------------------------------------------------ */
  function hash(text) {
    var i = 1779033703 ^ (24348 << 16 | 41597);
    var k = 3144134277 ^ (15337 << 16 | 49222);
    for (var p = 0; p < text.length; p++) {
      var ch = text.charCodeAt(p);
      i = Math.imul(i ^ ch, 2654435761); k = Math.imul(k ^ ch, 1597334677);
    }
    i = Math.imul(i ^ i >>> 16, 2246822507) ^ Math.imul(k ^ k >>> 13, 3266489909);
    k = Math.imul(k ^ k >>> 16, 2246822507) ^ Math.imul(i ^ i >>> 13, 3266489909);
    return (4294967296 * (2097151 & k) + (i >>> 0)) / 9007199254740992;
  }
  /* 与游戏 fixedRoll("wild", k) 等价:sub 固定 0 */
  function wildRoll(s, k) {
    var t = (s && s.trainer) || {};
    return hash(String(t.since == null ? '' : t.since) + ':' +
      String(t.id == null ? '' : t.id) + '|wild|' + k + '|0');
  }
  /* 与游戏 fixedRoll(ctx, k, sub) 完全一致:hash(`${since}:${id}|${ctx}|${k}|${sub}`)
   * 游戏里野外「闪不闪」用 ctx="wild"、sub=0;
   * 野外「刷出哪只」用的是 ctx="wildsp" —— 和闪光是两套独立 hash,不能混用。 */
  function fixedRoll(s, ctx, k, sub) {
    var t = (s && s.trainer) || {};
    return hash(String(t.since == null ? '' : t.since) + ':' +
      String(t.id == null ? '' : t.id) + '|' + ctx + '|' + k + '|' +
      (sub == null ? 0 : sub));
  }
  /* 野外「刷出哪只」的取值源。
   * 游戏代码:me(xt) 默认上下文 h="wildsp",返回 () => fixedRoll("wildsp", xt, i++)。
   * 命中顺序(oe):第 1 次调用 = 决定精灵(sub),第 2 次 = 决定等级(sub+1)。
   * 注意:有幻兽的地区(kanto/johto/hoenn/sinnoh/unova)会先花掉一次 sub=0 做梦幻判定,
   * 所以那些地区的精灵 roll 在 sub=1;kalos 无幻兽,精灵 roll 在 sub=0。 */
  function speciesRoll(s, k, sub) {
    return fixedRoll(s, 'wildsp', k, sub == null ? 0 : sub);
  }
  function accountKey(s) {
    var t = s && s.trainer;
    return t && t.since != null && t.id != null ? String(hash(String(t.since) + ':' + String(t.id))) : '';
  }
  function num(v, d) {
    v = Number(v);
    return isFinite(v) ? v : (d == null ? 0 : d);
  }

  /* 游戏普通野外、无捕获树果加成时的基础捕获概率。 */
  function captureChance(captureRate, multiplier) {
    var base = Math.min(0.6, Math.max(0, num(captureRate)) * 0.6 / 255);
    return Math.min(1, base * Math.max(0, num(multiplier, 1)));
  }

  var EVOLUTION_CACHE = null;
  function evolutionCache() {
    var data = root.PC_CATCH || {};
    var prevo = data.prevo || {};
    var forms = root.PC_FORM_DATA || {};
    if (EVOLUTION_CACHE && EVOLUTION_CACHE.prevo === prevo && EVOLUTION_CACHE.forms === forms) return EVOLUTION_CACHE;
    var children = new Map();
    function addChild(parent, child) {
      if (!Number.isFinite(child) || !Number.isFinite(parent)) return;
      if (!children.has(parent)) children.set(parent, []);
      if (children.get(parent).indexOf(child) < 0) children.get(parent).push(child);
    }
    Object.keys(prevo).forEach(function (childKey) {
      addChild(Number(prevo[childKey]), Number(childKey));
    });
    Object.keys(forms).forEach(function (formKey) {
      var form = forms[formKey];
      for (var i = 0; i < form.evolvesTo.length; i++) addChild(Number(formKey), Number(form.evolvesTo[i]));
    });
    EVOLUTION_CACHE = {
      prevo: prevo,
      forms: forms,
      children: children
    };
    return EVOLUTION_CACHE;
  }

  /* 当前形态沿一条最佳进化路径最多可新增多少项闪光图鉴。 */
  function shinyDexGain(speciesId, shinyDex) {
    var id = Number(speciesId);
    if (!Number.isFinite(id)) return 0;
    var cache = evolutionCache();
    var known = shinyDex && typeof shinyDex.has === 'function' ? shinyDex : new Set();
    var memo = new Map();

    function gain(current, visiting) {
      if (memo.has(current)) return memo.get(current);
      if (visiting.has(current)) return 0;
      visiting.add(current);
      var bestNext = 0;
      var next = cache.children.get(current) || [];
      for (var i = 0; i < next.length; i++) bestNext = Math.max(bestNext, gain(next[i], visiting));
      visiting.delete(current);
      var total = (known.has(current) ? 0 : 1) + bestNext;
      memo.set(current, total);
      return total;
    }

    return gain(id, new Set());
  }

  /* ------------------------------------------------------------------ *
   * 1. 当前野外序号 k
   * ------------------------------------------------------------------ *
   * 游戏侧:
   *   nextWild():Number.isFinite(wildN) || (wildN = max(0, floor(stats.battles)))
   *              return wildN++
   * 所以「下一次遭遇」用的 k == 存档里的 wildN;
   * 老存档还没有 wildN 字段时,游戏会用 stats.battles 兜底 —— 这里照样模拟,
   * 只是要标一句「按战斗数推算」,让玩家知道口径。 */
  function wildBase(s) {
    if (!s || typeof s !== 'object') return { ready: false, why: '还没读到游戏存档' };
    if (!accountKey(s)) return { ready: false, why: '未读到训练师标识' };
    var st = s.stats || {};
    var raw = s.wildN;
    if (Number.isFinite(Number(raw)) && raw != null) {
      return { ready: true, base: Math.max(0, Math.floor(Number(raw))), from: 'wildN', live: true };
    }
    var battles = Number(st.battles);
    if (Number.isFinite(battles)) {
      return { ready: true, base: Math.max(0, Math.floor(battles)), from: 'battles', live: false,
        why: '存档里还没有野外序号(游戏会在下一次遭遇时用「战斗数」初始化),这里是按战斗数推算的起点' };
    }
    return { ready: false, why: '存档里既没有野外序号,也没有战斗计数 —— 先在野外遇一场再看' };
  }

  /* ------------------------------------------------------------------ *
   * 2. 各地区的当前闪率
   * ------------------------------------------------------------------ *
   * 游戏 shinyRate(region) = min(1, SHINY_RATE * (该地区图鉴集齐 ? 2 : 1))
   * SHINY_RATE = 1/2048。图鉴是否集齐看 STORY.REGIONS 里该地区的 dex 区间
   * 是否每一号都在 save.dex 里点亮。 */
  var BASE = 1 / 2048;
  var ONE = BASE * 2;      // 一种加成:1/1024
  var BOTH = BASE * 4;     // 两种加成同时:1/512
  var TIERS = [
    { key: 'none', label: '无加成', short: '无加成' },
    { key: 'one', label: '一种加成(异色果 或 图鉴集齐)', short: '一种加成' },
    { key: 'both', label: '两种加成(异色果 + 图鉴集齐同时)', short: '两种加成' }
  ];

  /* v1.188 修复:PCG_DEX_DATA.regions 是**对象**({kanto:[1,151,'关都'], ...}),
   * 不是数组。老代码 `Array.isArray(d.regions)` 恒假 → 地区表恒空 →
   * 每个地区都算不出 complete → 加成档数恒为 1 → 「下一颗闪光」永远只落在
   * tier<=1 的行上,清单里看着就像「只识别到无加成」,图鉴状态也永远「未知」。
   * 这里同时兼容对象 / 数组两种形状(dex-data.js 以后若改成数组也不会再断)。 */
  function regionEntries(d) {
    var src = (d && d.regions) || null;
    var out = [];
    if (!src) return out;
    if (Array.isArray(src)) {
      for (var i = 0; i < src.length; i++) {
        var r = src[i];
        if (r && r.key) out.push({ key: r.key, ids: regionDexIds(d, r.key) });
      }
      return out;
    }
    for (var key in src) {
      if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
      out.push({ key: key, ids: regionDexIds(d, key) });
    }
    return out;
  }
  function regionDexIds(d, regKey) {
    var src = (d && d.regions) || null;
    if (!src) return [];
    /* 对象形状:{key: [firstId, lastId, '中文名']} */
    if (!Array.isArray(src)) {
      var row = src[regKey];
      if (!row) return [];
      if (Array.isArray(row.ids) && row.ids.length) return row.ids;
      if (Array.isArray(row) && row.length >= 2) return rangeIds(row[0], row[1]);
      if (Array.isArray(row.dex) && row.dex.length === 2) return rangeIds(row.dex[0], row.dex[1]);
      return [];
    }
    /* 数组形状(老 / 未来):[{key, ids}] 或 [{key, dex:[a,b]}] */
    for (var i = 0; i < src.length; i++) {
      var r = src[i];
      if (!r || r.key !== regKey) continue;
      if (Array.isArray(r.ids) && r.ids.length) return r.ids;
      if (Array.isArray(r.dex) && r.dex.length === 2) return rangeIds(r.dex[0], r.dex[1]);
      return [];
    }
    return [];
  }
  function rangeIds(a, b) {
    var out = [];
    for (var id = num(a, 0); id <= num(b, 0); id++) out.push(id);
    return out;
  }

  /* 读 dex-data.js 的地区表(插件唯一权威地区定义) */
  function dexData() {
    return root.PCG_DEX_DATA || (root.PC_ENCOUNTER_DATA ? { regions: root.PC_ENCOUNTER_DATA.regions } : null);
  }

  function regions(s) {
    var d = dexData();
    var out = [];
    var list = regionEntries(d);
    if (list.length) {
      list.forEach(function (r) {
        if (!r || !r.key) return;
        var ids = r.ids;
        var have = 0;
        for (var i = 0; i < ids.length; i++) if ((s.dex || {})[ids[i]] || (root.PC_ENCOUNTER_DATA?.forms || []).some(f => f.base === ids[i] && s.dex?.[f.id]) || (ids[i] === 201 && Object.keys(s.dex || {}).some(id => +id > 20100 && +id <= 20127))) have++;
        out.push({
          key: r.key,
          label: (d.regionLabel && d.regionLabel(r.key)) || r.label || r.key,
          total: ids.length,
          have: have,
          /* v1.188:只有真的算出「该地区一共几只」时才敢说集齐与否;
             地区表读不出来时 complete 保持 null(未知),不再谎报 false。 */
          complete: ids.length > 0 ? (have >= ids.length) : null,
          left: ids.length > 0 ? Math.max(0, ids.length - have) : null,
          rate: ids.length > 0 ? Math.min(1, BASE * (have >= ids.length ? 2 : 1)) : BASE
        });
      });
    }
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 2.5 单个地区的图鉴加成(给「是否异色×2」用)
   * ------------------------------------------------------------------
   * 游戏:shinyRate(region) = min(1, SHINY_RATE * (该地区图鉴集齐 ? 2 : 1))
   * 图鉴页把这条加成画成地区名旁边的「异色 ×2」小标 —— 有它就是 ×2 生效。
   * 这里给一个统一入口,面板 / 悬浮窗 / 路闪捕捉都用同一份判定,
   * 避免三处各写一套后算出来的档位不一致(以前就是这样只识别到「无加成」)。 */
  function regionBonus(s, regKey) {
    if (!s || !regKey) return null;
    var list = regions(s), i;
    for (i = 0; i < list.length; i++) {
      if (list[i] && list[i].key === regKey) {
        return {
          key: list[i].key, label: list[i].label,
          complete: list[i].complete,        // true / false / null(未知)
          total: list[i].total, have: list[i].have, left: list[i].left,
          mult: list[i].complete === true ? 2 : 1
        };
      }
    }
    return null;
  }

  /* ------------------------------------------------------------------ *
   * 3. 扫描接下来的命中位置
   * ------------------------------------------------------------------ *
   * 三条线:
   *   plain —— 1/2048 无加成
   *   dex   —— 1/1024 异色果或图鉴集齐,任一
   *   both  —— 1/512  两种加成同时生效
   * 判据逐层放宽,完整名单上 plain ⊆ dex ⊆ both。
   * merged 是 both 按「还差多少场」升序、逐条标出所需档位后的清单;
   * 同一个 k 只出现一次,按**最低**所需档位归类。
   *
   * 输出的数字一律是「还差多少场」= k - base,和游戏界面一致:
   * 存档里 base 是下一次遭遇要用的 k,所以 0 表示下一场就是。 */
  var HORIZON = 65536;            // 单次最多往后扫多少次遭遇
  var KEEP = 120;                 // 缓存里保留多少条命中(够 100 格显示)
  var CACHE = new Map();

  function scan(s, limit) {
    var b = wildBase(s);
    if (!b.ready) return { ready: false, why: b.why };
    limit = Math.max(1, Math.min(100, Math.floor(num(limit, 20))));
    var regs = regions(s);
    var acct = accountKey(s);
    var cached = CACHE.get(acct);

    /* v1.175:增量推进。每遇一场 base 就 +1,整段重扫 6.5 万次太浪费。
     * 旧缓存还够用(base 落在缓存区间内、且剩余命中够多)就只丢掉已过去的部分;
     * 其余情况(回档、命中快用完)重扫一次。 */
    if (cached) {
      var shift = b.base - cached.base;
      var enough = 0;
      /* 用最宽的那条线判缓存是否够用(它条数最多),plain 只有它的一半左右。 */
      for (var i = 0; i < cached.both.length; i++) if (cached.both[i] >= shift) enough++;
      if (shift === 0) { /* 原样可用 */ }
      else if (shift > 0 && shift <= cached.hi - b.base && enough > 40) cached = trimFrom(cached, b.base, acct);
      else cached = null;
    }
    if (!cached) cached = freshScan(s, b.base, acct);

    var merged = mergeHits(s, cached, b.base, Math.max(20, limit));
    var first = merged.length ? merged[0] : null;
    return {
      base: b.base, cached: cached,
      ready: true, from: b.from, note: b.why || '',
      regions: regs,
      completeRegions: regs.filter(function (r) { return r.complete === true; }),
      emptyRegions: regs.filter(function (r) { return r.complete === false && r.total > 0; }),
      knownRegions: regs.filter(function (r) { return r.total > 0; }),
      plain: cached.plain.slice(0, limit),
      dex: cached.dex.slice(0, limit),
      both: cached.both.slice(0, limit),
      next: {
        plain: cached.plain.length ? cached.plain[0] : null,
        dex: cached.dex.length ? cached.dex[0] : null,
        both: cached.both.length ? cached.both[0] : null,
        merged: first
      },
      /* 合并清单:20 行,一行一个 k,带 tier(0=无加成 1=一种 2=两种) */
      merged: merged.slice(0, limit),
      /* 完整名单(截断前),给档位判定与测试用 */
      plainAll: cached.plain,
      dexAll: cached.dex,
      bothAll: cached.both,
      plainTotal: cached.plain.length,
      dexTotal: cached.dex.length,
      bothTotal: cached.both.length
    };
  }

  /* 把 both(最宽档位)的命中按档位归类。
   * 因为 plain ⊆ dex ⊆ both,遍历 both 就覆盖了三档全部命中;
   * 同一个 k 只出一行,tier 取它**最低**需要的加成档。 */
  function tierOf(v) {
    return v < BASE ? 0 : (v < ONE ? 1 : (v < BOTH ? 2 : -1));
  }
  function mergeHits(s, c, base, limit) {
    var out = [], i, gap, t;
    for (i = 0; i < c.both.length && out.length < limit; i++) {
      gap = c.both[i];
      t = tierOf(wildRoll(s, base + gap));
      if (t < 0) continue;                 // 理论上不会发生
      out.push({ gap: gap, k: base + gap, tier: t, label: TIERS[t].label });
    }
    return out;
  }

  /* 全量扫一次:存的是 gap(base 之后的偏移量),base 变了只做平移。 */
  function freshScan(s, base, acct) {
    var plain = [], dex = [], both = [], hi = 0;
    for (var k = 0; k < HORIZON; k++) {
      var v = wildRoll(s, base + k);
      if (v < BASE) plain.push(k);
      if (v < ONE) dex.push(k);
      if (v < BOTH) both.push(k);
      hi = k;
      if (plain.length >= KEEP && both.length >= KEEP) break;
    }
    var out = { base: base, hi: base + hi, plain: plain, dex: dex, both: both };
    CACHE.set(acct, out);
    if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
    return out;
  }

  /* 丢掉「已经过去」(gap < shift)的命中,剩下的 gap 统一减 shift。 */
  function trimFrom(c, newBase, acct) {
    var shift = newBase - c.base;
    function cut(list) {
      var out = [], i;
      for (i = 0; i < list.length; i++) if (list[i] >= shift) out.push(list[i] - shift);
      return out;
    }
    var out = { base: newBase, hi: c.hi, plain: cut(c.plain), dex: cut(c.dex), both: cut(c.both) };
    CACHE.set(acct, out);
    return out;
  }

  /* ------------------------------------------------------------------ *
   * 4. state():给面板用的完整快照
   * ------------------------------------------------------------------ *
   * content.js 的 moduleState('PCG_ROAD_SHINY') 会调这个。
   * 只读 PCG_SAVE,不改任何东西。limit 从面板传进来(默认 20 行)。 */
  var LAST_LIMIT = 20;

  function state(limit) {
    if (limit != null) LAST_LIMIT = Math.max(1, Math.min(100, Math.floor(num(limit, 10))));
    var save = null;
    try { save = root.PCG_SAVE && root.PCG_SAVE.read(); } catch (e) { save = null; }
    if (!save) return { ready: false, why: '还没读到游戏存档,刷新一次游戏页' };
    var r;
    try { r = scan(save, LAST_LIMIT); } catch (e) { return { ready: false, why: '预测失败:' + ((e && e.message) || e) }; }
    if (!r.ready) return r;
    r.at = Date.now();
    r.limit = LAST_LIMIT;
    /* v1.188:补上「玩家当前所在地区」的图鉴加成状态,面板直接写「合众 异色×2」 */
    try {
      var curKey = '';
      var MC = root.PCG_MAP_CYCLE;
      if (MC && typeof MC.regionNow === 'function') curKey = MC.regionNow(save) || '';
      var cb = curKey ? regionBonus(save, curKey) : null;
      r.curRegion = curKey || '';
      r.curRegionLabel = cb ? cb.label : '';
      r.curRegionMult = cb ? cb.mult : null;
      r.curRegionComplete = cb ? cb.complete : null;
      r.curRegionLeft = cb ? cb.left : null;
    } catch (e2) { /* 位置未知不影响预测 */ }
    return r;
  }

  /* ------------------------------------------------------------------ *
   * 5. 对外接口
   * ------------------------------------------------------------------ */
  root.PCG_ROAD_SHINY = {
    BASE: BASE, ONE: ONE, BOTH: BOTH, TIERS: TIERS,
    hash: hash, wildRoll: wildRoll, fixedRoll: fixedRoll, speciesRoll: speciesRoll, accountKey: accountKey,
    wildBase: wildBase, regions: regions, scan: scan, state: state,
    captureChance: captureChance, shinyDexGain: shinyDexGain,
    regionBonus: regionBonus,
    regionDexIds: regionDexIds, regionEntries: regionEntries,
    HORIZON: HORIZON, tierOf: tierOf,
    /* 给冒烟测试用:清缓存 */
    _clear: function () { CACHE.clear(); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.PCG_ROAD_SHINY;
})(typeof window !== 'undefined' ? window : globalThis);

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

  function create(save, now = Date.now()) {
    const date = new Date(now), hour = date.getHours();
    const adv = save.adv || {};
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
    function nodes(ch) {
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
        const evo = (data.evolutions[id] || []).find(e => e.level && e.level <= level && valid(e.to, ch));
        if (!evo) break;
        chain.push(id = evo.to);
      }
      return chain;
    }
    function rawPool(areas, ch, band) {
      const pool = [];
      for (const area of areas || []) {
        const entries = raw.enc[area] || [], allStatic = entries.every(e => /static/.test(e[4]));
        for (const [id, min, max, weight, method, times] of entries) {
          if (/gift|static|npc-trade|pokeflute|squirt-bottle|roaming|honey-tree|pokemon-ranger|feebas-tile/.test(method) && !/walk|surf|rod/.test(method) && !(allStatic && /static/.test(method)) || max >= 100 || isLegend(id) || babies.has(id)) continue;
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
        while (prevo[id] != null && !babies.has(prevo[id])) id = prevo[id];
        if (id === p.id || seen.has(id) || isLegend(id)) continue;
        seen.add(id); p.w /= 2; extra.push({ ...p, id });
      }
      return pool.concat(extra);
    }
    function habitat(node) {
      const key = habitatKey(node), original = raw.habitats[key];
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
      if (poolCache.get(node)?.has(ch)) return poolCache.get(node).get(ch);
      const h = habitat(node);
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
      const weights = data.stageOdds.slice(0, chain.length), sum = weights.reduce((s, w) => s + w, 0);
      const weighted = chain.map((id, i) => ({ id, w: weights[i] / sum * multiplier(id, ch) }));
      return weighted.some(p => p.w > 0) ? weighted : chain.map((id, i) => ({ id, w: weights[i] / sum }));
    }
    function femaleAndPattern(id, k) {
      const roll = (key, sub) => root.PCG_ROAD_SHINY.fixedRoll(save, key, k, sub);
      if (id === 666) {
        const zones = { cn: [[66603,66616],[66605,66619],[66615,66608]], east: [[66610],[66612],[66614]], am: [[66606],[66618],[66607]], sea: [[66601],[66611],[66617]], eu: [[666],[66602],[66609]] };
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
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
    function predict(node, ch, k) {
      const rs = root.PCG_ROAD_SHINY;
      let sub = 0;
      const roll = () => rs.speciesRoll(save, k, sub++);
      const myth = region(ch).mythical;
      if (myth && roll() < data.mythicalChance) return { id: myth.id, level: Math.min(100, myth.level + region(ch).offset), mythical: true };
      const original = pool(node, ch);
      if (!original.length) return null;
      const weighted = original.map(p => {
        const chain = evolveChain(p.id, p.max, ch), baseOdds = data.stageOdds.slice(0, chain.length), sum = baseOdds.reduce((s, w) => s + w, 0);
        return { ...p, w: p.w * chain.reduce((s, id, i) => s + baseOdds[i] / sum * multiplier(id, ch), 0) };
      });
      const selected = pick(weighted.some(p => p.w > 0) ? weighted : original, roll());
      const level = selected.min + Math.floor(roll() * (selected.max - selected.min + 1));
      const chain = evolveChain(selected.id, level, ch), options = odds(chain, ch);
      // 游戏进化阶段用独立 Math.random；多阶段时只能报告候选概率，不能声称唯一命中。
      const total = options.reduce((s, p) => s + p.w, 0) || 1;
      return { id: femaleAndPattern(chain[0], k), level, candidates: options.filter(p => p.w > 0).map(p => {
        const id = femaleAndPattern(p.id, k), veil = node.veil;
        const veiled = veil && !adv.gifts?.[veil.after] && (veil.types?.some(t => typesOf(id).includes(t)) || veil.ids?.includes(id));
        return { id, probability: p.w / total, veiled: !!veiled };
      }) };
    }
    function cacheKey() {
      const activeBuffs = Object.fromEntries(Object.keys(save.buffs || {}).map(k => [k, buff(k)]));
      const roam = Object.entries(save.roam?.at || {}).filter(([, r]) => r.until > now);
      // 重复捕获只增加计数时不应取消追踪，真正改变图鉴或地区收录才失效。
      const dex = Object.keys(save.dex || {}).sort((a, b) => +a - +b).map(id => [id,
        !!save.dex[id]?.shiny, Object.keys(save.dex[id]?.regs || {}).filter(r => save.dex[id].regs[r]).sort()]);
      return JSON.stringify([root.PCG_ROAD_SHINY.accountKey(save), phase, season, day, slot, Math.floor(now / 10800000), adv.unlocked, adv.gifts, adv.badges, adv.paidLeaders, dex, activeBuffs, save.link, roam, save.vivz, save.mega?.s]);
    }
    return { phase, season, day, slot, indoor, weather, nodes, pool, predict, habitat, habitatPool, rawPool, evolveChain, cacheKey };
  }
  root.PCG_ENCOUNTERS = { create, indoor, habitatKey, spotOn, parisDay, baseOf, typesOf };
})(typeof window !== 'undefined' ? window : globalThis);

// 普通路线候选路由；随机进化阶段以概率表示，不改动存档。
(function (root) {
  'use strict';
  function build(save, base, targetK, engine = root.PCG_ENCOUNTERS.create(save), eligible = () => true) {
    const species = new Map(), chapters = root.PC_ENCOUNTER_DATA.chapters;
    const unlocked = Math.min(chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
    for (let ch = 0; ch <= unlocked; ch++) {
      if (!eligible(ch)) continue;
      const nodes = engine.nodes(ch);
      for (let j = 0; j < nodes.length && j <= targetK - base; j++) {
        const prediction = engine.predict(nodes[j], ch, targetK);
        if (!prediction) continue;
        for (const candidate of prediction.candidates || [{ id: prediction.id, probability: 1 }]) {
          if (candidate.veiled) continue;
          const prev = species.get(candidate.id);
          const info = root.PC_DATA[candidate.id] || root.PC_DATA[root.PCG_ENCOUNTERS.baseOf(candidate.id)];
          const route = {
            id: candidate.id, name: info?.n || '#' + candidate.id, rate: info?.r || 0,
            probability: candidate.probability, level: prediction.level,
            chId: ch, j, entryK: targetK - j
          };
          if (prev) prev.routes.push(route);
          else species.set(candidate.id, { ...route, routes: [route] });
        }
      }
    }
    return [...species.values()].map(row => ({ ...row, ...(selectRoute(row, base, true) || selectRoute(row, base)), routes: row.routes }));
  }
  // 窗口只包含逐点预测通过的落点；绝不把中间空洞当成合法序号。
  function selectRoute(row, base, safeOnly = false) {
    const routes = row.routes || [row];
    const plans = routes.filter(r => r.entryK >= base).map(r => {
      const entries = routes.filter(x => x.chId === r.chId && x.probability >= r.probability && x.entryK >= base && (!safeOnly || x.j >= 2))
        .map(x => x.entryK).sort((a, b) => a - b);
      const unique = [...new Set(entries)];
      const windows = [];
      for (const k of unique) {
        const last = windows[windows.length - 1];
        if (last && k === last.end + 1) last.end = k;
        else windows.push({ start: k, end: k });
      }
      const window = windows.find(w => r.entryK >= w.start && r.entryK <= w.end);
      return { ...r, entries: unique, window, safe: r.j >= 2 && !!window && window.end > window.start };
    }).filter(r => !safeOnly || r.safe);
    plans.sort((a, b) => b.probability - a.probability || Number(b.safe) - Number(a.safe) ||
      a.entryK - b.entryK || (b.window.end - b.window.start) - (a.window.end - a.window.start));
    return plans[0] || null;
  }
  function trackState(track, base, contextKey) {
    if (!track || base > track.K || track.contextKey !== contextKey) return 'invalid';
    if (track.restarted) return 'waiting';
    const entries = track.entries || [track.entryK];
    if (base > Math.max(...entries)) return 'missed';
    return entries.includes(base) ? 'ready' : 'pending';
  }
  root.PCG_ROUTING = { build, trackState, selectRoute };
})(typeof window !== 'undefined' ? window : globalThis);

// 树果规则对照 app.2c1dc664ea.js；本模块只读背包和生效快照。
(function (root) {
  'use strict';
  const names = {
    'razz-berry': '蔓莓果', 'golden-razz-berry': '金色蔓莓果', 'cheri-berry': '樱子果', 'bluk-berry': '墨莓果',
    'nanab-berry': '蕉香果', 'enigma-berry': '谜芝果', 'pinap-berry': '凰梨果', 'lansat-berry': '兰萨果',
    'starf-berry': '星桃果', 'rowap-berry': '雾莲果', 'pomeg-berry': '榴石果',
    'belue-berry': '靛莓果', 'berry-oran': '橙橙果', 'berry-pecha': '桃桃果', 'berry-sitrus': '文柚果'
  };
  const effects = {
    'razz-berry': '捕获概率 ×1.25', 'golden-razz-berry': '捕获概率 ×1.5', 'cheri-berry': '野外只遇见常见稀有度精灵',
    'bluk-berry': '较稀有精灵遭遇权重 ×2', 'nanab-berry': '稀有精灵遭遇权重 ×2',
    'enigma-berry': '当前地区未收录普通图鉴精灵的遭遇权重 ×3', 'pinap-berry': '经验获取 ×1.25',
    'lansat-berry': '金钱获取 ×1.25', 'starf-berry': '闪光概率 ×2', 'rowap-berry': '游走精灵在区域停留时间 ×2',
    'pomeg-berry': '群体遭遇概率 ×2', 'belue-berry': '培育屋百变怪下一枚蛋闪光概率 ×2（每枚最多叠加 4 颗）',
    'berry-oran': '培育屋下一枚蛋产出等待减少 5 分钟', 'berry-pecha': '培育屋下一枚蛋产出等待减少 15 分钟',
    'berry-sitrus': '培育屋下一枚蛋产出等待减少 30 分钟'
  };
  const buffs = root.PC_ENCOUNTER_DATA.buffBerries;
  const nursery = new Set(['belue-berry', 'berry-oran', 'berry-pecha', 'berry-sitrus']);
  const catalog = Object.fromEntries(Object.keys(names).map(key => [key, Object.freeze({ key, name: names[key], effect: effects[key],
    family: buffs[key]?.family || null, minutes: buffs[key] ? 60 : null, automatic: !!buffs[key], nursery: nursery.has(key) })]));
  function scope(save) {
    const account = root.PCG_ROAD_SHINY.accountKey(save);
    if (!account) return '';
    const link = save?.link;
    return account + '|' + (link ? link.from + '>' + link.to + ':' + link.side : 'all');
  }
  function active(save, family, now = Date.now()) {
    const b = save?.buffs?.[family];
    return b && b.until > now && buffs[b.key] && !(b.side === 'from' && save.link?.side === 'to') ? b : null;
  }
  const count = (save, key) => Math.max(0, Number(save?.items?.[key]) || 0);
  function normalize(keys) {
    const families = new Map();
    for (const key of Array.isArray(keys) ? keys : []) if (catalog[key]?.automatic) families.set(catalog[key].family, key);
    return [...families.values()];
  }
  function inventory(save, selected = [], now = Date.now()) {
    const picked = new Set(normalize(selected));
    const keys = new Set([...Object.keys(save?.items || {}), ...Object.keys(save?.link?.stash?.items || {}),
      ...picked, ...Object.values(save?.buffs || {}).map(b => b?.key)]);
    return [...keys].filter(key => typeof key === 'string' && !catalog[key]?.nursery && (catalog[key] || /berry|^berry-/.test(key))).map(key => {
      const row = catalog[key] || { key, name: key, effect: '本版本尚未核对效果，不自动使用', automatic: false, family: null };
      const amount = count(save, key), other = Math.max(0, Number(save?.link?.stash?.items?.[key]) || 0);
      const current = row.family ? active(save, row.family, now) : null;
      if (!amount && !other && !picked.has(key) && current?.key !== key) return null;
      let status = row.automatic ? '未开启自动续吃' : '效果未核对，请手动确认';
      if (picked.has(key)) status = !amount ? '当前背包缺货，等待补货' : current ? current.key === key ? '生效中，到期续吃' : '等待同类效果结束' : '等待自动使用 1 颗';
      else if (current?.key === key) status = '生效中，未开启续吃';
      return { ...row, amount, other, selected: picked.has(key), status,
        until: current?.key === key ? current.until : null, remaining: current?.key === key ? Math.max(0, current.until - now) : 0 };
    }).filter(Boolean).sort((a, b) => Number(b.selected) - Number(a.selected) || Number(b.automatic) - Number(a.automatic) || a.name.localeCompare(b.name, 'zh-CN'));
  }
  function due(save, keys, now = Date.now()) {
    return normalize(keys).filter(key => count(save, key) > 0 && !active(save, catalog[key].family, now))
      .sort((a, b) => Number(catalog[b].family === 'shiny') - Number(catalog[a].family === 'shiny'));
  }
  function targetKey(track, save, mode = 'rarity') {
    if (!track || !Number.isSafeInteger(track.id)) return null;
    const tiers = root.PC_ENCOUNTER_DATA?.tiers || {};
    const baseOf = root.PCG_ENCOUNTERS?.baseOf;
    const tier = tiers[track.id] || (baseOf ? tiers[baseOf(track.id)] : null);
    const rarityBerry = { rare: 'nanab-berry', uncommon: 'bluk-berry', common: 'cheri-berry' }[tier];
    if (mode === 'rarity' || !rarityBerry) return rarityBerry || null;
    const chapter = root.PC_ENCOUNTER_DATA?.chapters?.[track.chId];
    const home = chapter?.region;
    const caught = home ? !!save?.dex?.[track.id]?.regs?.[home] : true;
    return caught ? rarityBerry : 'enigma-berry';
  }
  function targetPlan(track, save, options = {}) {
    const state = (reason, key = null, ready = false) => ({ key, ready, reason });
    if (!options.enabled) return state('目标吃果未开启');
    if (!options.autoTrack) return state('等待开启自动追踪');
    if (options.offlineHold) return state('离线预测期间暂停目标吃果');
    if (!track) return state('等待选择追踪目标');
    if (!save) return state('等待实时进度恢复');
    if (track.scope !== scope(save) || track.failure) return state('追踪来源已停止，目标吃果暂停');
    const base = root.PCG_ROAD_SHINY.wildBase(save).base;
    if (!Number.isFinite(base) || base < track.lastBase) return state('等待有效追踪进度');
    if (!track.restarted && track.origin && !root.PCG_TRACKING_CONTROLLER.source(track, save, base)) return state('追踪来源变化，目标吃果暂停');
    if (track.restarted && save.adv?.chapter !== track.chId) return state('已离开目标章节，目标吃果暂停');
    const remaining = track.K - base;
    if (!(remaining > 0)) return state('目标已出现，不再为本轮吃果');
    const entry = (track.entries || [track.entryK]).find(k => Number.isFinite(k) && k >= base);
    const lead = Math.max(10, (options.lead || 5) + 2);
    if (remaining > 10 && (track.restarted || !Number.isFinite(entry) || entry - base > lead)) return state('等待临近进图后比较目标树果');
    if (options.eta?.[1] > 50 * 60000) return state('距目标过久，暂缓使用目标树果');
    if (track.special || track.roam || track.override || track.veiled) return state('特殊目标不自动使用遭遇果');
    const now = options.now ?? Date.now();
    const plan = (options.planner || root.PCG_TARGET_BERRIES).choose(track, save, options);
    if (!plan.key) return state(plan.reason);
    if ((typeof options.retryAt === 'object' ? options.retryAt?.[plan.key] || 0 : options.retryAt || 0) > now) return state('等待' + catalog[plan.key].name + '操作冷却，不阻塞进图', plan.key);
    return { ...plan, ready: true };

  }
  root.PCG_BERRIES = { catalog, scope, active, count, normalize, inventory, due, targetKey, targetPlan };
})(typeof window !== 'undefined' ? window : globalThis);

// 概率仅取真实生效树果和地区图鉴；不改变游戏状态或底层扫描算法。
(function (root) {
  'use strict';
  function create(save, now = Date.now()) {
    const rules = root.PCG_BERRIES, data = root.PC_ENCOUNTER_DATA, regions = new Map();
    const labels = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
    const capture = rules.active(save, 'capture', now), shiny = rules.active(save, 'shiny', now);
    const captureMult = data.buffBerries[capture?.key]?.mult || 1;
    const shinyMult = data.buffBerries[shiny?.key]?.mult || 1;
    const captureLabel = capture ? rules.catalog[capture.key].name + ' ×' + captureMult + '（生效中）' : '未使用捕获树果';
    function at(ch) {
      const key = data.chapters[ch]?.region;
      if (!regions.has(key)) regions.set(key, root.PCG_ROAD_SHINY.regionBonus(save, key));
      const dex = regions.get(key), dexMult = dex?.mult || 1;
      return { captureMult, captureLabel, shinyMult, dexMult, mult: shinyMult * dexMult,
        denominator: 2048 / (shinyMult * dexMult), region: key,
        regionLabel: labels[key] || dex?.label || key || '当前地区',
        shinyLabel: shiny ? rules.catalog[shiny.key].name + ' ×' + shinyMult : '未使用闪率树果' };
    }
    function eligible(ch, tier) { return at(ch).mult >= 2 ** (tier || 0); }
    function captureChance(id, rate, mult = captureMult) {
      // 普通路线的传说/幻兽使用游戏独立基础率，不能套普通物种的图鉴捕获值。
      const base = root.PCG_ENCOUNTERS.baseOf(id);
      return root.PC_CATCH.leg.includes(base) ? Math.min(1, 3 / 255 * mult)
        : root.PCG_ROAD_SHINY.captureChance(rate, mult);
    }
    function next(scan) {
      const unlocked = Math.min(data.chapters.length - 1, save.adv?.unlocked ?? save.adv?.chapter ?? 0);
      const keys = new Set(data.chapters.slice(0, unlocked + 1).map(c => c.region));
      const max = Math.max(1, ...[...keys].map(key => at(data.chapters.findIndex(c => c.region === key)).mult));
      return scan.merged?.find(hit => hit.gap >= 0 && 2 ** (hit.tier || 0) <= max) || null;
    }
    return { at, eligible, next, captureChance };
  }
  root.PCG_ACTUAL_ODDS = { create };
})(typeof window !== 'undefined' ? window : globalThis);

// 闪光属性加成进度（非路闪概率）；区域编号与形态映射来自仓库内 sandbox/elite-data.js 原生导出。
// 0.6.251 导出与公开 0.6.313 app.d2ae51c7ab.js 对比完全一致。
// 使用时只读快照，不修改游戏、库存/追踪。若游戏数据改版请同步导出。
(function (root) {
  'use strict';
  const data = {"version":"0.6.251","regions":{"kanto":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,147,148,149],"johto":[152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,246,247,248],"hoenn":[252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,333,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,363,364,365,366,367,368,369,370,371,372,373,374,375,376],"sinnoh":[387,388,389,390,391,392,393,394,395,396,397,398,399,400,401,402,403,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,426,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,443,444,445,446,447,448,449,450,451,452,453,454,455,456,457,458,459,460,461,462,463,464,465,466,467,468,469,470,471,472,473,474,475,476,477,478],"unova":[495,496,497,498,499,500,501,502,503,504,505,506,507,508,509,510,511,512,513,514,515,516,517,518,519,520,521,522,523,524,525,526,527,528,529,530,531,532,533,534,535,536,537,538,539,540,541,542,543,544,545,546,547,548,549,550,551,552,553,554,555,556,557,558,559,560,561,562,563,564,565,566,567,568,569,570,571,572,573,574,575,576,577,578,579,580,581,582,583,584,585,586,587,588,589,590,591,592,593,594,595,596,597,598,599,600,601,602,603,604,605,606,607,608,609,613,614,615,616,617,618,619,620,621,622,623,624,625,626,627,628,629,630,631,632,633,634,635],"kalos":[650,651,652,653,654,655,656,657,658,659,660,661,662,663,664,665,666,667,668,669,670,671,672,673,674,675,676,677,678,679,680,681,682,683,684,685,686,687,688,689,690,691,692,693,694,695,696,697,698,699,700,701,702,703,704,705,706,707,708,709,710,711,712,713,714,715]},"forms":{"201":201,"17201":172,"20101":201,"20102":201,"20103":201,"20104":201,"20105":201,"20106":201,"20107":201,"20108":201,"20109":201,"20110":201,"20111":201,"20112":201,"20113":201,"20114":201,"20115":201,"20116":201,"20117":201,"20118":201,"20119":201,"20120":201,"20121":201,"20122":201,"20123":201,"20124":201,"20125":201,"20126":201,"20127":201,"35101":351,"35102":351,"35103":351,"38601":386,"38602":386,"38603":386,"41201":412,"41202":412,"41301":413,"41302":413,"42101":421,"42201":422,"42301":423,"47901":479,"47902":479,"47903":479,"47904":479,"47905":479,"48701":487,"49201":492,"49301":493,"49302":493,"49303":493,"49304":493,"49305":493,"49306":493,"49307":493,"49308":493,"49309":493,"49310":493,"49311":493,"49312":493,"49313":493,"49314":493,"49315":493,"49316":493,"49317":493,"52101":521,"55001":550,"55501":555,"58501":585,"58502":585,"58503":585,"58601":586,"58602":586,"58603":586,"59201":592,"59301":593,"64101":641,"64201":642,"64501":645,"64601":646,"64602":646,"64801":648,"64901":649,"64902":649,"64903":649,"64904":649,"66601":666,"66602":666,"66603":666,"66604":666,"66605":666,"66606":666,"66607":666,"66608":666,"66609":666,"66610":666,"66611":666,"66612":666,"66613":666,"66614":666,"66615":666,"66616":666,"66617":666,"66618":666,"66619":666,"66801":668,"66901":669,"66902":669,"66903":669,"66904":669,"67001":670,"67002":670,"67003":670,"67004":670,"67101":671,"67102":671,"67103":671,"67104":671,"67601":676,"67602":676,"67603":676,"67604":676,"67605":676,"67606":676,"67607":676,"67608":676,"67609":676,"67801":678,"68101":681,"70031":3,"70061":6,"70062":6,"70091":9,"70151":15,"70181":18,"70651":65,"70801":80,"70941":94,"71001":710,"71002":710,"71003":710,"71101":711,"71102":711,"71103":711,"71151":115,"71271":127,"71301":130,"71421":142,"71501":150,"71502":150,"71811":181,"72001":720,"72081":208,"72121":212,"72141":214,"72291":229,"72481":248,"72541":254,"72571":257,"72601":260,"72821":282,"73021":302,"73031":303,"73061":306,"73081":308,"73101":310,"73191":319,"73231":323,"73341":334,"73541":354,"73591":359,"73621":362,"73731":373,"73761":376,"73801":380,"73811":381,"73821":382,"73831":383,"73841":384,"74281":428,"74451":445,"74481":448,"74601":460,"74751":475,"75311":531,"77191":719},"steps":10,"per":0.02};
  const otherKnown = new Set([90025,90225]);
  const known = id => keys.has(Number(id)) || (Number.isInteger(Number(id)) && Number(id) >= 1 && Number(id) <= 721) || Object.hasOwn(data.forms, id) || otherKnown.has(Number(id));
  const keys = new Map();
  for (const [region, ids] of Object.entries(data.regions)) {
    for (const id of ids) keys.set(id, region);
  }
  function baseOf(id) { return data.forms[id] ?? Number(id); }
  function contribution(id) {
    const base = baseOf(id);
    return keys.has(base) ? base : null;
  }
  function counted(ids) {
    const result = new Set();
    for (const id of ids || []) {
      const base = contribution(id);
      if (base !== null) result.add(base);
    }
    return result;
  }
  function fromSave(save) {
    return Object.keys(save?.dex || {}).filter(id => save.dex[id]?.shiny).map(Number);
  }
  function create(save) {
    const registered = new Set(fromSave(save));
    const existing = counted(registered);
    function summarize(covered) {
      return Object.fromEntries(Object.entries(data.regions).map(([region, ids]) => {
        const n = ids.filter(id => covered.has(id)).length;
        const all = ids.length, steps = data.steps;
        const step = Math.min(steps, Math.floor(n * steps / all));
        return [region, { n, all, step, steps, bonus: step * data.per,
          need: step < steps ? Math.ceil((step + 1) * all / steps) - n : 0 }];
      }));
    }
    // pathIds 为实际预期补齐的图鉴 ID（可含已登记祖形与演化路径）
    // coveredByInventoryIds 为已有闪光库存所能补齐的 ID；它们只在边际收益计算中扣除，
    // 不参与当前实际图鉴进度，不能把尚未进化的库存当成已登记。
    function evaluate(pathIds, coveredByInventoryIds = []) {
      const before = new Set([...existing, ...counted(coveredByInventoryIds)]);
      const added = [...counted(pathIds)].filter(id => !before.has(id));
      const regions = {};
      for (const id of added) regions[keys.get(id)] = (regions[keys.get(id)] || 0) + 1;
      const unknown = [...new Set([...registered, ...(pathIds || []), ...(coveredByInventoryIds || [])].map(Number).filter(id => !known(id)))];
      return { gain: unknown.length ? null : added.length, knownGain: added.length, ids: added, regions, unknown };
    }
    // 属性目标单独最大化：每只库存仅选择一条实际可达进化路径。
    // 先优化已有库存，再加一只新捕获个体求两次最大可补基础图鉴数之差。
    // 仅计算与候选的可补编号直接/间接重叠的库存组。
    // 状态过多或出现未知编号则返回 null，不给出猜测的零收益。
    function stockPlan(stockGroups = []) {
      const stockUnknown = new Set([...registered].filter(id => !known(id)));
      function toOptions(paths, unknown) {
        const normalized = (paths || []).map(path => {
          for (const id of path || []) if (!known(id)) unknown.add(Number(id));
          return [...counted(path)].filter(id => !existing.has(id)).sort((a, b) => a - b);
        });
        return [...new Map(normalized.map(path => [path.join(','), path])).values()];
      }
      // 同一库存形态多只重复：不会需要超过该形态可补编号数量的个体参与最优覆盖。
      const grouped = new Map();
      for (const paths of stockGroups) {
        const options = toOptions(paths, stockUnknown);
        const all = new Set(options.flat());
        if (!all.size) continue;
        const key = options.map(path => path.join(',')).sort().join('|');
        const row = grouped.get(key) || { options, all, count: 0 };
        row.count = Math.min(row.count + 1, all.size);
        grouped.set(key, row);
      }
      const groups = [...grouped.values()];
      const byId = new Map(), memo = new Map();
      for (const [index, { all }] of groups.entries()) for (const id of all) {
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(index);
      }
      function marginal(candidatePaths = []) {
        const unknown = new Set(stockUnknown);
        const candidates = toOptions(candidatePaths, unknown);
        if (unknown.size) return { gain: null, reason: 'unknown-ids', unknown: [...unknown] };
        const key = candidates.map(path => path.join(',')).sort().join('|');
        if (memo.has(key)) return memo.get(key);
        const result = compute(candidates);
        if (memo.size >= 256) memo.delete(memo.keys().next().value);
        memo.set(key, result);
        return result;
      }
      function compute(candidates) {
        const relevant = new Set(candidates.flat()), connected = new Set(), queue = [...relevant];
        for (let pos = 0; pos < queue.length; pos++) {
          for (const index of byId.get(queue[pos]) || []) {
            if (connected.has(index)) continue;
            connected.add(index);
            for (const id of groups[index].all) if (!relevant.has(id)) { relevant.add(id); queue.push(id); }
          }
        }
        if (!relevant.size) return { gain: 0, before: 0, after: 0 };
        const bits = new Map([...relevant].map((id, k) => [id, 1n << BigInt(k)]));
        const encoded = paths => [...new Set(paths.map(path => path.reduce((mask, id) => mask | (bits.get(id) || 0n), 0n)))];
        const limit = 8192;
        function step(states, choices) {
          if (!choices.length) return states;
          const next = new Set();
          for (const mask of states) for (const choice of choices) {
            next.add(mask | choice);
            if (next.size > limit) return null;
          }
          return next;
        }
        function max(states) {
          let largest = 0;
          for (let mask of states) {
            let count = 0;
            while (mask) { mask &= mask - 1n; count++; }
            largest = Math.max(largest, count);
          }
          return largest;
        }
        let states = new Set([0n]);
        for (const index of connected) {
          const { options, count } = groups[index], choices = encoded(options);
          for (let i = 0; i < count; i++) {
            states = step(states, choices);
            if (!states) return { gain: null, reason: 'state-limit' };
          }
        }
        const before = max(states);
        const afterStates = step(states, encoded(candidates));
        if (!afterStates) return { gain: null, reason: 'state-limit' };
        const after = max(afterStates);
        return { gain: after - before, before, after };
      }
      return { marginal };
    }
    return { registered: id => registered.has(Number(id)), progress: () => summarize(existing), stockPlan,
      evaluate, gain: (pathIds, coveredByInventoryIds) => evaluate(pathIds, coveredByInventoryIds).gain };
  }
  const exported = { create, contribution, baseOf };
  root.PCG_SHINY_BONUS = exported;
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
})(typeof window !== 'undefined' ? window : globalThis);

// 图鉴与实持库存分开；已有闪光只作为可进化资源，不写图鉴或执行进化。
(function (root) {
  'use strict';
  function individuals(save, includeStash = false) {
    const out = new Map();
    const visit = entry => {
      const mon = entry?.mon || entry;
      if (!mon || typeof mon !== 'object' || Array.isArray(mon) || !mon.uid || !Number.isSafeInteger(mon.id)) return;
      const old = out.get(String(mon.uid));
      if (!old || !old.shiny && mon.shiny) out.set(String(mon.uid), mon);
    };
    for (const list of [save?.mons, save?.team, save?.pension?.mons]) if (Array.isArray(list)) list.forEach(visit);
    for (const slot of save?.under?.slots || []) if (Array.isArray(slot?.mons)) slot.mons.forEach(visit);
    if (includeStash && Array.isArray(save?.link?.stash?.mons)) save.link.stash.mons.forEach(visit);
    return [...out.values()];
  }
  function graph() {
    const children = new Map(), parent = new Map();
    const add = (from, to) => {
      from = Number(from); to = Number(to);
      if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from === to) return;
      if (!children.has(from)) children.set(from, []);
      if (!children.get(from).includes(to)) children.get(from).push(to);
      if (!parent.has(to)) parent.set(to, from);
    };
    for (const [id, from] of Object.entries(root.PC_CATCH.prevo || {})) add(from, id);
    for (const [id, form] of Object.entries(root.PC_FORM_DATA || {})) {
      // 形态专属进化边覆盖基础物种的默认边，不能把不同形态折成一只。
      for (const to of form.evolvesTo || []) {
        const old = parent.get(Number(to));
        if (old !== undefined && old !== Number(id)) children.set(old, (children.get(old) || []).filter(n => n !== Number(to)));
        parent.delete(Number(to)); add(id, to);
      }
    }
    return { children, parent };
  }
  // 属性收益缓存只看已登记闪光与当前背包库存/进化图，真实 K 推进无需重算。
  let bonusCache = null;
  function create(save) {
    const { children, parent } = graph(), lit = root.PCG_SAVE.shinyDexIds(save);
    const held = new Map(), other = new Map();
    for (const m of individuals(save)) if (m.shiny) held.set(m.id, (held.get(m.id) || 0) + 1);
    const currentIds = new Set(individuals(save).map(m => String(m.uid)));
    for (const m of save?.link?.stash?.mons || []) {
      const mon = m?.mon || m;
      if (mon?.uid && mon.shiny && !currentIds.has(String(mon.uid))) other.set(mon.id, (other.get(mon.id) || 0) + 1);
    }
    const families = new Map(), memo = new Map();
    function familyRoot(id) {
      const seen = new Set();
      while (parent.has(id) && !seen.has(id)) { seen.add(id); id = parent.get(id); }
      return id;
    }
    function family(id) {
      const key = familyRoot(id);
      if (families.has(key)) return families.get(key);
      const nodes = [], depth = new Map();
      function walk(n, d) {
        if (depth.has(n)) return;
        depth.set(n, d); nodes.push(n);
        for (const child of children.get(n) || []) walk(child, d + 1);
      }
      walk(key, 0);
      const covered = new Set(lit);
      function bestPath(n, seen = new Set()) {
        if (seen.has(n)) return [];
        const next = new Set(seen); next.add(n);
        let best = [];
        const score = path => path.reduce((sum, v) => sum + Number(!covered.has(v)), 0);
        for (const child of children.get(n) || []) {
          const path = bestPath(child, next);
          if (score(path) > score(best)) best = path;
        }
        return [n, ...best];
      }
      // 下游个体先分配，避免祖先库存抢占其唯一可补的分支。
      for (const n of [...nodes].sort((a, b) => depth.get(b) - depth.get(a) || a - b)) {
        for (let count = 0; count < Math.min(held.get(n) || 0, nodes.length); count++) {
          for (const v of bestPath(n)) covered.add(v);
        }
      }
      function demand(n, seen = new Set()) {
        if (seen.has(n)) return 0;
        const next = new Set(seen); next.add(n);
        return Math.max(Number(!covered.has(n)), (children.get(n) || []).reduce((sum, child) => sum + demand(child, next), 0));
      }
      const result = { key, nodes, covered, need: demand(key), bestPath };
      families.set(key, result); return result;
    }
    function inspect(id) {
      if (memo.has(id)) return memo.get(id);
      const f = family(id), registered = lit.has(id), count = held.get(id) || 0;
      const gain = f.bestPath(id).reduce((sum, n) => sum + Number(!f.covered.has(n)), 0);
      const childrenHere = children.get(id) || [];
      const hasFamily = f.nodes.some(n => lit.has(n) || held.has(n));
      const missingLower = !registered && (childrenHere.length > 0 || !parent.has(id)) && hasFamily;
      const label = !registered ? missingLower ? '缺初阶／前置闪' : hasFamily ? '缺分支闪' : '缺家族闪'
        : !count ? '已点亮·未持有' : '已持有 ' + count + ' 只';
      const result = { id, registered, held: count, otherHeld: other.get(id) || 0, familyNeed: f.need,
        gain, label, coveredByStock: !registered && f.covered.has(id),
        note: label + ' · 本背包家族需抓 ' + f.need + ' 只（数量已扣除可进化的已有闪光，图鉴项数不等于抓取只数）' +
          (!registered && f.covered.has(id) ? '（该项可用已有个体进化补齐）' : '') +
          (other.has(id) ? ' · 另一背包持有 ' + other.get(id) + ' 只，未抵扣本背包' : '') };
      memo.set(id, result); return result;
    }
    const pathMemo = new Map();
    function evolutionPaths(id) {
      if (pathMemo.has(id)) return pathMemo.get(id);
      function paths(n, visited = new Set()) {
        if (visited.has(n)) return [];
        const seen = new Set(visited); seen.add(n);
        const next = (children.get(n) || []).flatMap(child => paths(child, seen));
        return next.length ? next.map(path => [n, ...path]) : [[n]];
      }
      const result = paths(id);
      pathMemo.set(id, result); return result;
    }
    let plan;
    function bonusGain(id) {
      const module = root.PCG_SHINY_BONUS;
      if (!module) return null;
      if (!plan) {
        const key = JSON.stringify([[...lit].sort((a, b) => a - b), [...held].sort((a, b) => a[0] - b[0])]);
        if (!bonusCache || bonusCache.key !== key || bonusCache.module !== module ||
            bonusCache.prevo !== root.PC_CATCH.prevo || bonusCache.forms !== root.PC_FORM_DATA) {
          const groups = [];
          for (const [mon, count] of held) {
            const paths = evolutionPaths(mon);
            // 超过可达图鉴总数的重复个体不可能新增基础编号，避免无意义组合。
            const cap = new Set(paths.flat()).size;
            for (let i = 0; i < Math.min(count, cap); i++) groups.push(paths);
          }
          bonusCache = { key, module, prevo: root.PC_CATCH.prevo, forms: root.PC_FORM_DATA,
            plan: module.create(save).stockPlan(groups) };
        }
        plan = bonusCache.plan;
      }
      return plan.marginal(evolutionPaths(id)).gain;
    }
    // 新的显示收益异常时退为待核实，不能中断旧的补图鉴追踪链。
    const safeBonusGain = id => { try { return bonusGain(id); } catch { return null; } };
    return { inspect, gain: id => inspect(id).gain, individuals: () => individuals(save), held, evolutionPaths, bonusGain: safeBonusGain };
  }
  root.PCG_SHINY_INVENTORY = { create, individuals, graph };
})(typeof window !== 'undefined' ? window : globalThis);

// 普通路闪的单次投球判定；不预测战斗胜负，不操作库存或捕获偏好。
(function (root) {
  'use strict';
  function evaluate(save, row, K, odds = root.PCG_ACTUAL_ODDS.create(save)) {
    const unknown = reason => ({ state: 'unknown', label: '待核对', reason, weight: 0 });
    if (!save?.trainer || save.trainer.id == null || save.trainer.since == null ||
      !Number.isSafeInteger(K) || K < 0 || !Number.isSafeInteger(row?.id) || !(row.rate > 0) || row.veiled) {
      return unknown('未读到完整账号、遭遇序号或物种规则');
    }
    if (row.special || row.roam || row.override) return unknown('特殊捕获流程，不能套用普通路闪判定');
    const battle = save.adv?.battle;
    const enemy = battle?.enemies?.find(mon => mon?.id === row.id && (mon.wk === K || battle.wk === K));
    const liveRate = enemy && battle.rate != null ? battle.rate : null;
    if (liveRate != null && (!Number.isFinite(liveRate) || liveRate < 0)) return unknown('实际战斗捕获规则无法核对');
    const actualProbability = mult => liveRate == null ? odds.captureChance(row.id, row.rate, mult)
      : Math.min(0.6 * mult, liveRate / 255 * mult);
    const mult = odds.at?.(row.chId)?.captureMult ?? (root.PCG_BERRIES.active(save, 'capture')
      ? root.PC_ENCOUNTER_DATA.buffBerries[root.PCG_BERRIES.active(save, 'capture').key]?.mult || 1 : 1);
    const probability = actualProbability(mult);
    if (!(probability >= 0 && probability <= 1)) return unknown('当前捕获加成无法核对');
    const threshold = Math.pow(probability, 0.25);
    const plainProbability = actualProbability(1);
    let caught = true, withoutBerry = true;
    for (let sub = 0; sub < 4; sub++) {
      const roll = root.PCG_ROAD_SHINY.fixedRoll(save, 'wildcatch', K, sub);
      if (!Number.isFinite(roll) || roll < 0 || roll >= 1) return unknown('捕获判定无法核对');
      if (roll >= threshold) caught = false;
      if (roll >= Math.pow(plainProbability, 0.25)) withoutBerry = false;
    }
    const conditional = row.probability < 1 ? '仅在刷出本阶段时适用；' : '';
    const berry = root.PCG_BERRIES.active(save, 'capture');
    const dependency = caught && !withoutBerry;
    const berryName = berry ? root.PCG_BERRIES.catalog[berry.key]?.name || '捕获果' : '';
    const enabled = save.adv?.capture?.on !== false;
    let note = !enabled ? '游戏捕获开关已关闭' : dependency ? '依赖' + berryName : caught ? '无需捕获果' : '按当前加成';
    if (enabled && save.adv?.capture?.shiny === false) note += ' · 未开启异色优先，请核对捕获偏好';
    return { state: !enabled ? 'unknown' : caught ? 'catch' : 'flee',
      label: !enabled ? '捕获已关闭' : caught ? '预计投球通过' : '预计会脱球', weight: enabled && caught ? 1 : 0,
      probability, liveRate, dependency, withoutBerry, berryUntil: dependency ? berry?.until : null, note,
      reason: (odds.at?.(row.chId)?.captureLabel || '当前实际生效加成') + '。' + conditional +
        note + '。按本 K 核对标准投球，不代表已入包；须开启相应捕获偏好且有容量，转糖与特殊捕获另算。' };
  }
  function priority(row) {
    return row.shinyGain * (row.captureOutcome ? row.captureOutcome.weight : row.captureChance) * row.probability;
  }
  function snapshot(save, row) {
    return { id: row.id, K: row.K, scope: root.PCG_BERRIES.scope(save), uids: (root.PCG_SHINY_INVENTORY?.individuals(save) || save.mons || []).map(m => m.uid) };
  }
  function settlement(before, save, evidence) {
    if (!before) return '结果待确认';
    const caught = confirmed(before, save, evidence);
    return caught ? '已核实异色入包' : '结果待确认：未发现对应新精灵，可能脱球、未投球或已转糖';
  }
  function confirmed(before, save, evidence) {
    if (!before || !Array.isArray(before.uids)) return null;
    const proven = evidence?.scope === before.scope && evidence.id === before.id && evidence.K === before.K
      ? evidence.caught || [] : [];
    return [...(root.PCG_SHINY_INVENTORY?.individuals(save) || save.mons || []), ...proven].find(m => m.uid &&
      m.id === before.id && m.shiny && m.wk === before.K && !before.uids.includes(m.uid)) || null;
  }
  root.PCG_CAPTURE_OUTCOME = { evaluate, priority, snapshot, settlement, confirmed };
})(typeof window !== 'undefined' ? window : globalThis);

// 展示函数只接收实际计算结果，不访问或修改游戏状态。
(function (root) {
  'use strict';
  const defaults = Object.freeze({ autoTrack: true, filterDex: true, includeNonBonusForms: false });
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const number = value => Number(value).toLocaleString('en-US');
  const rarityLabels = { common: '常见', uncommon: '少见', rare: '稀有', legendary: '传说／幻兽', unknown: '未分类' };
  const rarityRank = Object.freeze({ legendary: 4, rare: 3, uncommon: 2, common: 1 });
  function rarity(id) {
    const tiers = root.PC_ENCOUNTER_DATA?.tiers || {};
    const key = tiers[id] || tiers[root.PCG_ENCOUNTERS?.baseOf(id)];
    return rarityLabels[key] ? key : 'unknown';
  }
  function filterCandidates(rows, { name = '', tier = 'all', capturableOnly = false } = {}) {
    const query = String(name).normalize('NFKC').trim().toLocaleLowerCase();
    return rows.filter(row => (!capturableOnly || row.captureOutcome?.state === 'catch') && (tier === 'all' || rarity(row.id) === tier) &&
      (!query || String(row.name || '').normalize('NFKC').toLocaleLowerCase().includes(query)));
  }
  function displayDexPass(row, includeNonBonusForms = false) {
    // 已登记祖形仍可能通过捕获后进化，补上尚不能由库存补齐的图鉴。
    const c = row.collection;
    if (c?.registered === false) return includeNonBonusForms || row.shinyBonusGain > 0;
    return c?.registered === true && c.gain > 0 && (includeNonBonusForms || row.shinyBonusGain > 0);
  }
  function displayDexCandidates(rows, includeNonBonusForms = false) {
    const priority = row => row.shinyBonusGain > 0 ? 2 : row.shinyBonusGain === null ? 1 : 0;
    return rows.filter(row => displayDexPass(row, includeNonBonusForms)).sort((a, b) => priority(b) - priority(a));
  }
  // 属性图鉴基础编号沿用已核实的原生映射；真实遭遇行 ID、路线、收益均保持原值。
  const displayBaseId = row => root.PCG_SHINY_BONUS.baseOf(row.id);
  function displayGroupCount(rows, includeNonBonusForms = false) {
    return includeNonBonusForms ? rows.length : new Set(rows.map(displayBaseId)).size;
  }
  function groupCandidates(rows, includeNonBonusForms, base, sameTarget = () => false) {
    if (includeNonBonusForms) return rows.map(row => ({ id: row.id, rows: [row] }));
    const groups = new Map();
    for (const row of rows) {
      const id = displayBaseId(row);
      if (!groups.has(id)) groups.set(id, { id, rows: [] });
      groups.get(id).rows.push(row);
    }
    // 同一基础编号中优先当前真实锁定形态，否则按可执行性、原排序顺序挑代表。
    // 排序只影响显示；自动推荐仍消费原来的实际形态列表。
    const score = row => {
      if (row.captureOutcome?.state === 'catch') {
        if (root.PCG_ROUTING.selectRoute(row, base + 2, true)) return 4;
        return root.PCG_ROUTING.selectRoute(row, base, true) ? 3 : 2;
      }
      return root.PCG_ROUTING.selectRoute(row, base, true) ? 1 : 0;
    };
    return [...groups.values()].map(group => {
      const ranked = group.rows.length < 2 ? group.rows : group.rows.map(row => ({ row, priority: score(row) }))
        .sort((a, b) => Number(sameTarget(b.row)) - Number(sameTarget(a.row)) || b.priority - a.priority).map(item => item.row);
      return { id: group.id, rows: ranked };
    });
  }
  function renderCandidateGroups(list, groups, { sameTarget, selectedHtml, enrich, rowOptions, focusedId, focusedGroup, viewKey }) {
    // 每次重绘前记住展开状态；暂时因过滤消失的组也保留其展开状态。
    const opened = list.formGroupsOpen ||= new Set();
    for (const details of list.querySelectorAll('details[data-form-group]')) {
      const key = details.dataset?.formGroup;
      if (key == null) continue;
      if (details.open) opened.add(key); else opened.delete(key);
    }
    const rowHtml = row => {
      const selected = sameTarget(row);
      if (selected && selectedHtml) return selectedHtml;
      const actual = selected ? enrich(row) : row;
      return candidate(actual, rowOptions(actual));
    };
    const selectedGrouped = groups.some(group => group.rows.some(sameTarget));
    const html = (selectedGrouped ? '' : selectedHtml) + groups.map(group => {
      const [first, ...others] = group.rows;
      const primary = rowHtml(first);
      if (!others.length) return primary;
      const key = String(group.id);
      return `<div class="pc-candidate-group">${primary}<details class="pc-other-forms" data-form-group="${escape(key)}">
        <summary>同基础图鉴 #${escape(key)} · 查看其他 ${others.length} 个实际形态</summary>
        <div class="pc-other-form-rows">${others.map(rowHtml).join('')}</div></details></div>`;
    }).join('') || '<div class="pc-empty">暂无符合当前显示条件的候选，可在设置中调整特殊形态或捕获判定</div>';
    // 缓存只比较实际内容，不比较浏览器对布尔属性的序列化或用户原生展开动作。
    const sameView = list.formGroupsViewKey === viewKey;
    if (!sameView || list.formGroupsMarkup !== html) {
      const scrollTop = list.scrollTop;
      list.innerHTML = html; list.formGroupsMarkup = html; list.formGroupsViewKey = viewKey;
      for (const details of list.querySelectorAll('details[data-form-group]')) {
        const key = details.dataset?.formGroup;
        if (key == null) continue;
        details.open = opened.has(key);
        if (sameView && key === focusedGroup) details.querySelector('summary')?.focus({ preventScroll: true });
      }
      list.scrollTop = scrollTop;
      if (sameView && focusedId) list.querySelector(`.pc-row[data-id="${Number(focusedId)}"]`)?.focus({ preventScroll: true });
    }
  }
  function bonusLabel(gain) {
    return gain === null ? '属性加成进度待核实' : gain > 0 ? '属性加成进度 +' + gain + ' 项' : '无新增属性加成进度';
  }
  function sortCandidates(rows, mode = 'dex') {
    const byDex = (a, b) =>
      b.shinyPriority - a.shinyPriority ||
      b.shinyGain - a.shinyGain ||
      b.captureChance - a.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    const rank = row => rarityRank[rarity(row.id)] || 0;
    const byRarity = (a, b) =>
      rank(b) - rank(a) ||
      (b.captureOutcome?.weight || 0) - (a.captureOutcome?.weight || 0) ||
      a.captureChance - b.captureChance ||
      a.entryK - b.entryK ||
      a.id - b.id;
    return [...rows].sort(mode === 'rarity' ? byRarity : byDex);
  }
  const emblem = suffix => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="pc-badge-bg-${suffix}" cx=".75" cy=".15" r="1"><stop stop-color="#8e1520"/><stop offset=".52" stop-color="#230a10"/><stop offset="1" stop-color="#0d0b0d"/></radialGradient>
      <linearGradient id="pc-badge-gold-${suffix}" x1="20" y1="12" x2="105" y2="118" gradientUnits="userSpaceOnUse"><stop stop-color="#fff0c5"/><stop offset=".24" stop-color="#d39b59"/><stop offset=".48" stop-color="#fff1c9"/><stop offset=".72" stop-color="#8f4925"/><stop offset="1" stop-color="#e0b476"/></linearGradient>
      <linearGradient id="pc-badge-red-${suffix}" x1="28" y1="20" x2="95" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#ff6643"/><stop offset=".3" stop-color="#f72a1f"/><stop offset=".52" stop-color="#d60018"/><stop offset=".55" stop-color="#fa3827"/><stop offset="1" stop-color="#a90019"/></linearGradient>
    </defs>
    <rect x="3" y="3" width="122" height="122" rx="29" fill="url(#pc-badge-bg-${suffix})" stroke="url(#pc-badge-gold-${suffix})" stroke-width="2"/>
    <path d="M9 91 91 9h21L9 112Z" fill="#fc3440" opacity=".07"/>
    <path d="M35 24h35c22 0 34 11 34 29 0 13-7 22-19 26l22 31H81L61 82h-4v28H35V24Zm22 20v20h12c9 0 13-3 13-10s-4-10-13-10H57Z" fill="#080608" transform="translate(0 4)" stroke="#080608" stroke-width="7" stroke-linejoin="round"/>
    <path d="M32 20h35c22 0 34 11 34 29 0 13-7 22-19 26l22 31H78L58 78h-4v28H32V20Zm22 20v20h12c9 0 13-3 13-10s-4-10-13-10H54Z" fill="url(#pc-badge-red-${suffix})" fill-rule="evenodd" stroke="url(#pc-badge-gold-${suffix})" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M35 23h30c13 0 21 3 26 10M35 25v77" stroke="#ffddd0" stroke-opacity=".7" stroke-width="1.5" stroke-linecap="round"/>
    <path d="m30 12 2 8 8 2-8 2-2 8-2-8-8-2 8-2Z" fill="#fff3d6"/>
  </svg>`;
  const navIcons = {
    today: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="4" width="14" height="13" rx="2"/><path d="M6 2v4m8-4v4M3 8h14m-11 4 2 2 4-4"/></svg>',
    road: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="M10 1v4m0 10v4M1 10h4m10 0h4"/><circle cx="10" cy="10" r="1.5"/></svg>',
    berry: '<svg class="pc-nav-icon" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 7c-6-4-9 6-4 9 3 2 4 1 4 1s1 1 4-1c5-3 2-13-4-9Z"/><path d="M10 8c-1-4 1-6 5-6-1 4-3 5-5 5Z"/></svg>',
  };
  const markup = `
    <button type="button" id="pc-launcher" class="pc-launcher" aria-label="打开火箭队" aria-expanded="false" aria-controls="pc-panel" title="火箭队｜点击展开，拖动贴边">${emblem('launcher')}<span class="pc-launcher-dot" id="pc-launcher-dot"></span></button>
    <section class="pc-widget" id="pc-panel" aria-label="火箭队" hidden>
      <header class="pc-header" id="pc-header">
        <svg class="pc-city" viewBox="0 0 260 68" aria-hidden="true" focusable="false">
          <defs>
            <pattern id="pc-city-dot" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#ffded6" opacity=".3"/></pattern>
            <pattern id="pc-city-light" width="8" height="9" patternUnits="userSpaceOnUse"><path d="M2 1h3v4H2z" fill="#ff7967"/></pattern>
          </defs>
          <path fill="#7f192c" d="M0 68 130 0h99l-73 68z"/>
          <path fill="url(#pc-city-dot)" d="M0 68 104 0h156l-70 68z"/>
          <circle cx="131" cy="49" r="39" fill="#e73338"/>
          <path fill="#ffe1b8" d="M102 27h58l4 6H98zM95 38h72v3H95zM94 45h74v2H94z"/>
          <path class="pc-sweep" d="M109 66 187 3l12 14z" fill="#fff3ce" opacity=".38"/>
          <path fill="#442030" d="M8 68V49h27V33h12v7h14V28h10v23h32V36h10v20h32V29h14v22h26V19h16v24h23v25z"/>
          <path fill="#15151b" d="M0 68V57h31V45h17v13h17V37h8v-7h3V12h2v18h5v7h6v23h25V46h11v-6h3v6h10v12h24V31h5V18h5v-8h2v8h6v13h4v21h13V40h10v16h34v12z"/>
          <path fill="url(#pc-city-light)" d="M34 48h9v11h-9zM70 39h13v17H70zM116 48h12v10h-12zM168 31h12v19h-12zM199 43h7v10h-7z"/>
          <circle class="pc-beacon" cx="77" cy="12" r="2" fill="#ff6356"/>
        </svg>
        <span class="pc-brand-icon">${emblem('header')}</span>
        <div class="pc-brand"><strong>火箭队</strong><span class="pc-brand-caption">作者 清明上河笑</span></div>
        <span class="pc-version">${escape(root.chrome?.runtime?.getManifest?.().version || '')}</span>
        <button type="button" id="pc-panel-move" class="pc-panel-lock" title="按住拖动面板，双击恢复贴边" aria-label="移动面板，方向键微调，双击或按 Home 恢复贴边">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/></svg>
        </button>
        <button type="button" class="pc-panel-lock" id="pc-panel-lock" aria-pressed="true" aria-label="锁定面板" title="已锁定：点击外部保持展开，点击解锁">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="pc-lock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 9 0v3"/><path class="pc-unlock-shackle" d="M7.5 10V7a4.5 4.5 0 0 1 8.7-1.6"/><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M12 14.5v2.5"/></svg>
        </button>
        <button type="button" id="pc-update-open" aria-controls="pc-release" aria-expanded="false" aria-label="插件更新" title="插件更新">
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5"/>
          </svg>
        </button>
        <button type="button" class="pc-close" id="pc-close" aria-label="收起到侧边" title="收起到侧边">×</button>
      </header>
      <nav class="pc-nav" id="pc-nav" role="tablist" aria-label="助手功能">
        <button type="button" id="pc-tab-today" role="tab" aria-selected="true" aria-controls="pc-today-panel" aria-label="今日行动">${navIcons.today}<span>今日行动</span></button>
        <button type="button" id="pc-tab-road" role="tab" aria-selected="false" aria-controls="pc-road-panel" aria-label="路闪追踪">${navIcons.road}<span class="pc-nav-long">路闪追踪</span><span class="pc-nav-short" aria-hidden="true">路闪</span></button>
        <button type="button" id="pc-tab-berry" role="tab" aria-selected="false" aria-controls="pc-berry-panel" aria-label="果子管理">${navIcons.berry}<span class="pc-nav-long">果子管理</span><span class="pc-nav-short" aria-hidden="true">果子</span></button>
        <button type="button" id="pc-tab-offline" role="tab" aria-selected="false" aria-controls="pc-offline-panel" aria-label="离线神兽">${navIcons.road}<span class="pc-nav-long">离线神兽</span><span class="pc-nav-short" aria-hidden="true">离线</span></button>
      </nav>
      <button type="button" id="pc-panel-scale" aria-label="缩放面板，方向键微调，双击或按 Home 恢复原大小" title="按住拖动缩放，双击恢复原大小">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6l14 14M4 12l8 8M5 19l1 1"/></svg>
      </button>
      <span id="pc-scale-value" hidden></span>
      <div id="pc-release" hidden>
        <section class="pc-update-card" role="dialog" aria-labelledby="pc-release-title">
          <div class="pc-update-head">
            <strong id="pc-release-title">插件更新</strong>
            <button type="button" id="pc-release-close" aria-label="关闭更新窗口">×</button>
          </div>
          <div class="pc-free-notice"><strong>本插件完全免费 · 请勿花钱购买</strong><span>作者声明：本插件由 清明上河笑 制作并免费发布。</span></div>
          <div id="pc-update-controls" class="pc-update-actions" hidden>
            <button id="pc-update-check" type="button">检查更新</button>
            <button id="pc-release-go" type="button" class="pc-primary" disabled>一键安装</button>
          </div>
          <div class="pc-update-scroll">
            <div id="pc-update-info">
              <div class="pc-update-versions">
                <div>当前版本<strong id="pc-update-current"></strong></div><span aria-hidden="true">→</span>
                <div>最新版本<strong id="pc-update-latest">待检查</strong></div>
              </div>
              <div id="pc-update-status" role="status"></div>
              <div id="pc-update-time"></div>
              <p id="pc-update-tip" hidden>请先结束离线预测。首次需选择插件目录，授权有效时直接安装。成功后会自动重载扩展并刷新本页。</p>
            </div>
            <div id="pc-update-reminder" hidden></div>
            <div id="pc-update-notes">
              <strong id="pc-notes-heading">本版更新内容</strong>
              <div id="pc-release-text"></div>
            </div>
          </div>
          <div class="pc-update-actions pc-update-foot">
            <a id="pc-update-download" target="_blank" rel="noopener noreferrer">发布页下载</a>
            <button type="button" id="pc-update-log">本版日志</button>
            <button type="button" id="pc-update-later" hidden>稍后提醒</button>
            <button type="button" id="pc-update-next" class="pc-primary">知道了</button>
          </div>
        </section>
      </div>
      <div id="pc-offline-guide" class="pc-guide-overlay" hidden>
        <section class="pc-guide-card" role="dialog" aria-labelledby="pc-offline-guide-title" aria-describedby="pc-offline-guide-summary">
          <header class="pc-guide-head"><div><span>火箭队 · 操作手册</span><h2 id="pc-offline-guide-title">离线神兽怎么用</h2></div><button type="button" id="pc-offline-guide-close" aria-label="关闭使用手册">×</button></header>
          <div class="pc-guide-scroll" id="pc-offline-guide-scroll">
            <p class="pc-guide-summary" id="pc-offline-guide-summary">先进入神兽捕获战、准备好队伍和捕获设置，再选择一种方式。</p>
            <ol class="pc-guide-steps">
              <li><strong>自动抓取：抓当前这一只</strong><p>进入“自动抓取”，设置重抽阈值和上限，开启“启用自动抓取”。保持这个游戏标签打开，插件会自动刷新、预测、重抽并继续游戏。到达上限或报错会停止。</p></li>
              <li><strong>批量扫荡：按列表依次抓</strong><p>点击“刷新列表” → 勾选目标 → 设置最低配队胜率 → 点击扫荡。只列当前可抓的目标，第一只确认捕获后自动继续下一只，刷新后保留队列。无需重复点击开始。</p></li>
              <li><strong>手动预测：自己决定重进时间</strong><p>打开独立预测窗，等提示“规则已准备”，再手动关闭游戏标签、保留预测窗。快照稳定 15 秒后计算，到建议时间后手动重进游戏结算。不需要禁用网络，也不要在其他设备玩同一存档。</p></li>
            </ol>
            <section class="pc-guide-details" aria-label="停止与常见问题">
              <h3>停止与排错</h3>
              <details><summary>怎么停止、恢复正常挂机？</summary><p>“停止扫荡”取消后续队列；关闭“启用自动抓取”同时停止队列和当前自动任务。已经点击的游戏按钮无法撤回。手动模式可关闭预测窗，或点击“恢复在线操作”；仍需保留预测窗时不要恢复真实游戏推进。“停止预测”只停止副本，“重新计算”会重新核对规则。</p></details>
              <details><summary>报错、白屏或没有捕获怎么办？</summary><p>按提示手动继续游戏，先检查队伍、捕获开关、容量、奖励弹窗与网络。异色挑战与异色捕获不同，须进入捕获阶段。白屏时允许弹窗，重新加载扩展、刷新游戏后重试；未提示“规则已准备”前不要关闭游戏。</p></details>
              <details><summary>预测时间和“2/2”是什么意思？</summary><p>时间是建议离线等待的时长，不是计算耗时。2/2 是样本记录，不代表 100% 成功；以游戏实际结算为准。预测最多 8 小时，受活动结束和已缓存的巴黎日期限制，跨日或存档变化后需重新计算。</p></details>
            </section>
          </div>
          <footer class="pc-guide-foot"><span>以游戏实际结算为准</span><button type="button" id="pc-offline-guide-done">我知道了</button></footer>
        </section>
      </div>
      <div class="pc-body" id="pc-body">
        <section id="pc-today-panel" role="tabpanel" aria-labelledby="pc-tab-today"><p role="status">正在读取今日数据…</p></section>
        <div id="pc-road-panel" role="tabpanel" aria-labelledby="pc-tab-road" hidden>
          <div id="pc-track" aria-live="polite"></div>
          <details id="pc-outside-filter-target" class="pc-outside-filter-target" hidden><summary>当前追踪目标（不计入候选）</summary><div id="pc-pinned-target"></div></details>
          <p id="pc-selection-note" class="pc-capture-last" role="status"></p>
          <details class="pc-metrics-details">
            <summary title="进度与实际加成" aria-label="最近闪点，展开或收起进度与实际加成"><span class="pc-status-box" id="pc-status">正在读取预测…</span><span class="pc-more">明细</span></summary>
            <div id="pc-status-details"></div>
          </details>
          <details id="pc-nearest-diagnostic" class="pc-nearest-diagnostic">
            <summary><span id="pc-nearest-summary">最近闪点诊断 · 正在计算…</span></summary>
            <div id="pc-nearest-details"></div>
          </details>
          <div class="pc-road-toolbar">
            <div class="pc-road-switches">
            <label class="pc-label" title="自动进图追踪，结算后继续追踪下一轮"><input type="checkbox" id="pc-auto-track"${defaults.autoTrack ? ' checked' : ''}><span class="pc-control-name">自动追踪</span></label>
              <label class="pc-pad-mode" title="按所选策略垫步，速度优先按历史或路线选图，临近目标交回精准追踪">垫步
                <select id="pc-padding-mode" aria-label="自动垫步"><option value="off">关闭</option><option value="speed">速度优先</option><option value="giant">巨人优先</option><option value="custom">指定地图</option></select>
              </label>
            </div>
            <details id="pc-road-settings" class="pc-road-settings"><summary>设置</summary>
              <div class="pc-settings-body" role="region" aria-label="路闪设置">
                <div class="pc-road-popover-head"><strong>路闪设置</strong><button type="button" id="pc-road-settings-close" aria-label="关闭路闪设置">×</button></div>
                <div class="pc-settings-common">
                <strong>追踪</strong>
                <label class="pc-label"><input type="checkbox" id="pc-auto-reselect"><span class="pc-control-name">中断后自动重新选目标</span></label>
                <label class="pc-reselect-delay">中断等待 <input type="number" id="pc-reselect-seconds" min="5" max="300" step="1" value="30"> 秒</label>
                <strong>候选显示</strong>
                <label class="pc-label" title="关闭时只列可新增闪光属性图鉴进度的候选，包括抓到后可进化补图鉴的已登记精灵；开启后额外显示全部未登记闪光和仅补进化图鉴的候选。仅改变列表，不改变已选追踪目标。"><input type="checkbox" id="pc-filter-include-nonbonus"${defaults.includeNonBonusForms ? ' checked' : ''}><span class="pc-control-name">包含不增加闪光加成的特殊形态</span></label>
                <label class="pc-label"><input type="checkbox" id="pc-show-all"><span class="pc-control-name">显示全部捕获判定</span></label>
                <label class="pc-label"><input type="checkbox" id="pc-show-details"><span class="pc-control-name">显示详细候选信息</span></label>
                </div>
                <div class="pc-settings-links">
                <details class="pc-help"><summary><span class="pc-settings-back">‹ 返回设置</span><span>捕获与追踪说明</span></summary><div class="pc-help-body"><p>普通野怪 K 全地图共用。“最近闪点”按当前地区图鉴和实际树果加成计算；候选目标可能更远，途中仍可出现其他闪光。单次捕获结论按账号、目标 K、物种和实际加成核对，须先战胜、开启相应捕获偏好且有容量；转糖与特殊捕获另算。随机进化阶段单独展示。自动垫步默认关闭，巨人优先固定巨人洞窟；速度优先使用历史实测或路线估算，指定地图可保留道具房，临近目标提前交接。</p><p>等待自动恢复：战斗、奖励、弹窗、续果、实时数据暂缺；回前台后重新复核。天气、时段、加成或路线失效时优先重规划同物种，再按补图鉴收益选择安全目标；无安全路线继续等待，错过本轮则结算后续追。默认遇到外部换图或节点重置需重新选择目标；设置中开启“中断后自动重新选目标”后，可在等待与来源核对通过后按当前筛选重选。换号、真实回退、进图结果不明仍需手动核实。手动关闭自动追踪或保持离线预测期间不自动启用；关闭自动垫步仍继续精确追踪。收起面板不停止已授权操作。</p><p>智能树果的“仅预演”只显示新增候选。“自动吃果”需开启自动追踪，会在方案有收益时使用遭遇果。捕获果和星桃果需额外授权，退出自动吃果时清除授权。果子管理中的独立续吃设置不受影响。</p></div></details>
                <details id="pc-road-journal" class="pc-road-journal"><summary><span class="pc-settings-back">‹ 返回设置</span><span>追踪记录与排查</span></summary><div class="pc-journal-body"><p role="status"></p><p id="pc-capture-last" class="pc-capture-last" role="status"></p><div><button type="button" data-journal="export">导出脱敏记录</button><button type="button" data-journal="clear">清空记录</button></div><ol></ol></div></details>
                </div>
              </div>
            </details>
          </div>
          <div class="pc-padding-fields" id="pc-padding-fields" hidden>
            <label id="pc-padding-chapter-field" hidden>地图<select id="pc-padding-chapter"><option value="-1">请选择已解锁地图</option></select></label>
            <label id="pc-padding-cutoff-field" hidden>刷法<select id="pc-padding-cutoff"><option value="opening">前段草</option><option value="grass">全部草</option><option value="items">含道具</option></select></label>
          </div>
          <div class="pc-fruit-mode" role="group" aria-label="智能树果">
            <strong>智能树果</strong>
            <div class="pc-mode-buttons">
              <button type="button" id="pc-berry-off" aria-pressed="true">关闭</button>
              <button type="button" id="pc-preview-berry" aria-pressed="false" title="只试算新增候选，不消耗树果">仅预演</button>
              <button type="button" id="pc-track-berry" aria-pressed="false" title="预演并自动使用有收益的遭遇果">自动吃果</button>
            </div>
          </div>
          <div id="pc-extra-fruit" hidden>
            <span>额外授权</span>
            <label class="pc-label" title="允许使用蔓莓果和金色蔓莓果"><input type="checkbox" id="pc-target-capture">捕获果</label>
            <label class="pc-label"><input type="checkbox" id="pc-target-shiny">星桃果</label>
          </div>
          <div class="pc-road-progress"><span id="pc-pace">正在采样实际遭遇速度</span>
            <details class="pc-padding-options" id="pc-padding-options" hidden><summary>运行详情</summary>
              <div class="pc-run-info" role="region" aria-label="垫步运行详情">
                <div class="pc-road-popover-head"><strong>垫步运行详情</strong><button type="button" id="pc-road-run-close" aria-label="关闭运行详情">×</button></div>
                <div id="pc-speed-tools"><button type="button" id="pc-speed-test">智能测速</button> <button type="button" id="pc-speed-clear">清除测速记录</button></div>
                <div class="pc-run-section"><strong>运行状态</strong><p id="pc-padding-status" role="status"></p><p id="pc-padding-brief"></p></div>
                <div class="pc-run-section"><strong>实际速度</strong><p id="pc-padding-measure"></p><p id="pc-padding-compare"></p></div>
                <details class="pc-run-diagnostic"><summary>详细诊断</summary><p id="pc-padding-tip"></p><p id="pc-padding-diagnostic"></p></details>
              </div>
            </details>
          </div>
          <p id="pc-arrival-risk" class="pc-capture-last" role="status"></p>
          <div class="pc-road-overview">
            <div class="pc-candidate-filters" aria-label="候选列表筛选">
              <select id="pc-road-sort" aria-label="候选排序方式" title="高稀有度且可捕获的候选排前面"><option value="dex">补图鉴收益优先</option><option value="rarity">高稀有度可捕获优先</option></select>
              <select id="pc-road-rarity" aria-label="按稀有度筛选"><option value="all">全部</option><option value="common">常见</option><option value="uncommon">少见</option><option value="rare">稀有</option></select>
              <input id="pc-road-search" type="search" maxlength="80" placeholder="搜索精灵名称" aria-label="按精灵名称筛选" autocomplete="off">
              <button type="button" id="pc-road-filter-clear" title="清空名称和稀有度筛选" aria-label="清空候选筛选">重置</button>
            </div>
          </div>
          <section class="pc-candidates" aria-label="下次闪光候选">
            <div class="pc-list-title"><div><strong>可捕获候选</strong><span id="pc-road-sort-label">属性加成优先 · 同类补图鉴收益优先</span></div><span class="pc-count" id="pc-count">—</span><button type="button" id="pc-road-top" aria-label="返回路闪状态顶部">↑ 顶部</button></div>
            <p id="pc-target-berry-status" class="pc-capture-last" role="status"></p>
            <div class="pc-preview" id="pc-preview"></div>
            <div class="pc-list" id="pc-list">正在计算…</div>
          </section>

        </div>
        <section id="pc-berry-panel" role="tabpanel" aria-labelledby="pc-tab-berry" hidden>
          <div class="pc-page-heading"><div><strong>果子与自动续吃</strong><p>当前背包库存与生效状态</p></div><span class="pc-count" id="pc-berry-count">未选择</span></div>
          <p class="pc-berry-note">无同类效果时使用 1 颗，到期后再续；同类只选一种，缺货等待补货。</p>
          <div class="pc-berry-footer"><span id="pc-berry-message">读取背包中…</span><button type="button" id="pc-berry-stop">全部暂停</button></div>
          <div class="pc-berry-list" id="pc-berry-list"></div>
        </section>
        <section id="pc-offline-panel" role="tabpanel" aria-labelledby="pc-tab-offline" hidden>
          <div class="pc-page-heading"><div><strong>离线神兽</strong><p>独立预测 · 自动抓取</p></div><button type="button" id="pc-offline-guide-open" aria-haspopup="dialog" aria-controls="pc-offline-guide" aria-expanded="false">使用手册</button></div>
          <div class="pc-offline-tabs" role="tablist" aria-label="离线模式">
            <button type="button" id="pc-offline-tab-manual" class="pc-offline-tab on" role="tab" aria-selected="true">手动预测</button>
            <button type="button" id="pc-offline-tab-auto" class="pc-offline-tab" role="tab" aria-selected="false">自动抓取</button>
          </div>
          <p id="pc-offline-message" class="pc-offline-note" role="status">打开预测窗或全自动后暂停本页进图和续吃；关闭预测窗或刷新游戏页后恢复。</p>
          <div id="pc-offline-manual-view">
            <p class="pc-offline-note">手动预测：打开独立预测窗，等规则准备好后关闭游戏标签、保留预测窗，到点后手动重进结算。</p>
            <div class="pc-offline-actions"><button type="button" id="pc-offline-open">打开独立预测窗</button><button type="button" id="pc-offline-resume">恢复在线操作</button></div>
          </div>
          <div id="pc-offline-auto-view" hidden>
            <div class="pc-offline-risk" role="note" aria-label="自动抓取风险提示"><span class="pc-risk-icon" aria-hidden="true">⚠</span><div><strong>自动抓取风险提示</strong><p>自动抓取会模拟点击游戏按钮、频繁刷新与结算，可能被游戏判定为异常操作，风险请自行承担。</p></div></div>
            <section class="pc-auto-card pc-offline-mode" aria-label="自动抓取控制">
              <div class="pc-auto-heading"><strong>当前神兽自动抓取</strong><span id="pc-auto-state" class="pc-auto-state">未启用</span></div>
              <p class="pc-auto-copy">先进入神兽捕获战，再开启自动抓取。自动预测、重抽并继续结算。</p>
              <label class="pc-label" title="自动版使用 Worker 引擎，检测到神兽捕获战后自动离开、离线模拟、到点自动点击原生“继续”结算；预测过慢自动重抽"><input type="checkbox" id="pc-offline-auto-v2"><span class="pc-control-name">启用自动抓取</span></label>
              <div class="pc-offline-auto-fields">
                <label><span>重抽阈值</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-cut" min="1" max="120" step="1" value="8"> 分钟</span></label>
                <label><span>重抽上限</span><span class="pc-auto-input"><input type="number" id="pc-offline-auto-limit" min="0" max="500" step="1" value="100"> 次</span></label>
              </div>
              <p class="pc-auto-help">预计耗时超过阈值时重抽；达到次数上限后停止。</p>
            </section>
            <section class="pc-auto-card pc-offline-catchable" aria-label="批量扫荡">
              <div class="pc-auto-heading"><strong>批量扫荡</strong><span id="pc-sweep-count" class="pc-auto-state">未选择目标</span></div>
              <p class="pc-auto-copy">先用自有队伍复测 300 场，达到最低胜率再进图。</p>
              <div class="pc-offline-winrate-row" id="pc-offline-winrate-group" role="radiogroup" aria-label="最低胜率阈值">
                <span class="pc-offline-winrate-label">配队最低胜率</span>
                <button type="button" class="pc-winrate-btn" data-winrate="50" aria-pressed="false">≥ 50%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="75" aria-pressed="true">≥ 75%</button>
                <button type="button" class="pc-winrate-btn" data-winrate="90" aria-pressed="false">≥ 90%</button>
              </div>
              <label class="pc-label"><input type="checkbox" id="pc-sweep-ban" checked><span class="pc-control-name">胜率提高时临时禁用变化技</span></label>
              <label class="pc-label"><input type="checkbox" id="pc-sweep-borrow" checked><span class="pc-control-name">胜率不足时借用 1 只好友精灵</span></label>
              <p class="pc-auto-help">结算或停止后恢复临时禁招。助战获得友情点后，当天不能再借。</p>
              <div class="pc-offline-catchable-head">
                <strong>扫荡目标</strong>
                <button type="button" id="pc-offline-sweep-all">全选</button>
                <button type="button" id="pc-offline-sweep-clear">清空</button>
                <button type="button" id="pc-offline-list-refresh">刷新列表</button>
              </div>
              <div class="pc-auto-action"><button type="button" id="pc-offline-sweep" class="primary" disabled>请先勾选扫荡目标</button></div>
              <div id="pc-offline-catchable-list" class="pc-offline-catchable-list">先刷新列表，再选择当前可抓的目标。</div>
              <details id="pc-sweep-skips" class="pc-auto-help" hidden><summary>跳过记录</summary><ol></ol></details>
            </section>
          </div>
        </section>
      </div>
    </section>`;
  function status({ base, gap, targetK, phase, tier, actual, nearestGap = gap }) {
    const phaseLabel = { morning: '早晨', day: '白天', night: '夜晚' }[phase] || '';
    const nearest = Number.isFinite(nearestGap) ? `<strong>+${number(nearestGap)}</strong><span>场</span>` : '<span>暂无可核对闪点</span>';
    return `<span class="pc-summary-top"><span class="pc-next" title="普通野怪K全地图共用；此处按当前地区图鉴和实际树果加成显示最近普通野外闪点，与候选目标分别计算"><span>最近闪点（当前加成）</span>${nearest}</span><span class="pc-phase"><i></i>${phaseLabel}</span></span>`;
  }
  function statusDetails({ base, gap, targetK, actual }) {
    const bonus = actual ? `<span>${escape(actual.regionLabel)} · 当前闪率 1/${number(actual.denominator)}</span><span>${escape(actual.shinyLabel)} · 地区图鉴 ×${actual.dexMult}</span><span>捕获：${escape(actual.captureLabel)}</span>` : '';
    return `      <div class="pc-k-values"><span>当前 k <b>${number(base)}</b></span><span title="下方候选列表对应的目标，可能跳过途中其他闪光">候选目标 k <b>${number(targetK)}</b>（+${number(gap)} 场）</span></div>
      <div class="pc-tier" aria-label="当前实际加成">${bonus}</div>`;
  }
  function renderNearestDiagnostic(get, result) {
    const summary = get('pc-nearest-summary'), body = get('pc-nearest-details');
    const title = result ? `最近闪点诊断 +${number(result.gap)} · ${result.short}` : '最近闪点诊断 · 暂不可用';
    if (summary.textContent !== title) summary.textContent = title;
    const html = !result ? '<p>等待当前地区实时闪点数据。</p>' :
      `<p><strong>${escape(result.reason)}</strong></p><p>预测实际形态 ${result.items.length} 个 · 有效遭遇路线 ${result.routes} 条<br>预计可捕获 ${result.catches} 种 · 会脱球 ${result.flee} 种 · 待核对 ${result.unknown} 种</p>
        <p>未登记闪光 ${result.unregistered} 种 · 可补图鉴 ${result.gain} 种（已登记可进化补图鉴 ${result.evolutionGain} 种）<br>属性加成进度收益 ${result.bonusGain} 种 · 无新增属性加成 ${result.nonBonus} 种（其中仅补图鉴 ${result.dexOnly} 种） · 加成待核实 ${result.bonusUnknown} 种<br>符合当前安全候选条件 ${result.eligible} 种 · 当前筛选可展示 ${result.includeNonBonusForms ? result.visible + ' 个实际形态' : result.visibleGroups + ' 个基础图鉴组（' + result.visible + ' 个实际形态）'}（不含保留目标）。</p>
        <ul>${result.items.map(row => `<li><b>${escape(row.name)} · ${rarityLabels[rarity(row.id)]}</b><br>${escape(row.captureOutcome.label)} · ${row.safe ? '有安全路线' : '无安全路线'}（${row.validRoutes} 条有效路线） · ${row.collection.registered ? '闪光已登记' : '闪光未登记'}${row.collection.coveredByStock ? '（库存可补）' : ''} · 可补图鉴 ${row.collection.gain} 项 · ${bonusLabel(row.shinyBonusGain)}<br>${row.dexPass ? '' : row.collection.registered && !(row.collection.gain > 0) ? '已登记且无新增进化图鉴收益，列表排除 · ' : row.shinyBonusGain === null ? '加成待核实，默认列表排除 · ' : '无新增属性加成，默认列表排除 · '}${row.listPass ? '' : '名称、稀有度或捕获筛选排除 · '}${row.visible ? '符合当前列表条件' : '未列入当前候选条件'}</li>`).join('')}</ul>`;
    if (body.innerHTML !== html) body.innerHTML = html;
  }
  function bindBerryMode(get, changed) {
    const modes = ['pc-berry-off', 'pc-preview-berry', 'pc-track-berry'];
    for (const id of modes) get(id).onclick = () => {
      const auto = id === 'pc-track-berry';
      for (const option of modes) get(option).setAttribute('aria-pressed', String(option === id));
      get('pc-extra-fruit').hidden = !auto;
      if (!auto) get('pc-target-capture').checked = get('pc-target-shiny').checked = false;
      changed(auto, id === 'pc-preview-berry');
    };
  }
  function renderPreview(box, proposals, enabled, choose) {
    const details = box.querySelector?.('details');
    const html = proposals ? berryPreview(proposals, enabled) : '';
    if (box.previewMarkup !== html) {
      const scroll = box.scrollTop;
      box.innerHTML = html;
      if (details?.open && proposals?.length) box.querySelector('details').open = true;
      box.previewMarkup = html;
      box.scrollTop = scroll;
    }
    box.querySelectorAll('[data-preview]').forEach(button => {
      button.onclick = () => choose(proposals[Number(button.dataset.preview)]);
    });
  }
  function berryPreview(proposals, enabled) {
    if (!proposals.length) return '<div class="pc-preview-empty">树果预演 · 暂无新增安全候选，下方列表已计入当前果效</div>';
    const labels = { 'cheri-berry': '只遇常见', 'nanab-berry': '稀有 ×2', 'bluk-berry': '少见 ×2', 'enigma-berry': '未收录 ×3' };
    const rows = proposals.map(({ track, keys }, i) => {
      const berries = keys.map(key => root.PCG_BERRIES.catalog[key].name + ' · ' + labels[key]).join(' ＋ ');
      const chance = track.probability < 1 ? ' · 阶段 ' + +(track.probability * 100).toFixed(1) + '%' : '';
      return `<button type="button" data-preview="${i}" ${enabled ? '' : 'disabled'}>
        <strong>${escape(track.name)} · ${rarityLabels[rarity(track.id)]}</strong><span>${enabled ? '吃果并追踪' : '仅预演'}</span>
        <small>需${escape(berries)}</small><small>预计投球通过 · 可补图鉴 ${track.shinyGain} 项${chance}</small></button>`;
    }).join('');
    return `<details><summary>树果预演 · 可新增 ${proposals.length} 种</summary>
      <p>${enabled ? '展开时暂停自动选果。点击使用所列树果，生效后复核目标。' : '仅试算。开启自动追踪并选择自动吃果后可用。'}</p>${rows}</details>`;
  }
  function candidate(s, { hasShiny, chapter, need, active, pinned = false, state }) {
    const outcome = s.captureOutcome || { state: 'unknown', label: '待核对', reason: '单次捕获条件尚未核对' };
    const provisional = pinned && state === 'deferred';
    const rateClass = provisional ? 'mid' : outcome.state === 'catch' ? 'hi' : outcome.state === 'flee' ? 'lo' : 'mid';
    const dexLabel = hasShiny ? '闪光图鉴已收录' : '闪光图鉴未收录';
    const gain = s.shinyGain > 0 ? `<span class="pc-shiny-gain" title="抓到此精灵后，沿最佳进化路径可新增 ${s.shinyGain} 项闪光图鉴；不是需要捕获的只数">${s.collection?.registered ? '进化补图鉴' : '可补图鉴'} ${s.shinyGain} 项</span>` : '';
    const bonus = s.shinyBonusGain === undefined ? '' : `<span class="pc-probability" title="沿进化路径可新增的闪光属性图鉴进度，已扣可进化库存；并非立即提高路闪概率">${bonusLabel(s.shinyBonusGain)}</span>`;
    const probability = s.probability < 1 ? `<span class="pc-probability" title="游戏随机决定进化阶段，此处为该阶段概率">候选 ${(s.probability * 100).toFixed(1)}%</span>` : '';
    const stages = (s.stageCandidates || []).filter(p => p.probability > 0);
    const familyText = stages.length > 1 ? stages.map(p => `${root.PC_DATA[p.id]?.n || '#' + p.id} ${(p.probability * 100).toFixed(1)}%${p.veiled ? '（暂不可捕获）' : ''}`).join(' / ') : '';
    const family = familyText ? `<span class="pc-row-family" title="当前路线家族候选：${escape(familyText)}。进化阶段随机，捕获结论仅对实际出现的阶段适用。">${s.deferred ? '当前家族候选（临近复核）' : '家族候选'}：${escape(familyText)}</span>` : '';
    const shiny = s.denominator ? `<span class="pc-shiny-odds" title="根据此路线实际生效的树果与地区图鉴">闪率 1/${number(s.denominator)}</span>` : '';
    const rarityBadge = `<span class="pc-probability">${rarityLabels[rarity(s.id)]}</span>`;
    const windowLabel = pinned && state === 'deferred' ? '<span class="pc-probability" title="接近目标时根据届时的时段与天气重新计算">临近核对路线</span>'
      : s.safe ? `<span class="pc-probability" title="已逐点验证入图序号并保留遭遇余量，仍需点击后复核">多落点 ${s.entries?.length || 0} 场</span>`
      : '<span class="pc-probability" title="单点或遭遇余量不足，自动换图会暂停">窄窗口</span>';
    const time = pinned ? ({ paused: '追踪已暂停', holding: '等待自动恢复', completed: '本次已结束', missed: '已错过进图', waiting: '已进图等待', settling: '等待战斗结算' }[state] || (state === 'deferred' ? '再遇 ' + number(need) + ' 场后复核' : '本次已选')) : need === 0 ? '现在进图' : '再遇 ' + number(need) + ' 场';
    return `<button type="button" class="pc-row${active ? ' active' : ''}" data-id="${s.id}" aria-pressed="${!!active}" data-pinned="${pinned}" data-outcome="${escape(provisional ? 'unknown' : outcome.state)}" aria-label="${escape(s.name)}，预计${escape(outcome.label)}，${dexLabel}${familyText ? '，家族候选：' + escape(familyText) + '，进化阶段随机' : ''}">
      <span class="pc-row-main"><span class="pc-rate pc-capture-result ${rateClass}" title="${escape(outcome.reason)}"><strong>${escape(outcome.label)}</strong><span>${provisional ? '临近复核' : '本次预计'}</span></span><span class="pc-row-name" title="${escape(s.name)}">${escape(s.name)}</span>
      <span class="pc-row-badges">${gain}${bonus}${pinned ? '<span class="pc-probability">已选目标保留</span>' : ''}${probability}${rarityBadge}${shiny}${windowLabel}</span>${family}
      ${s.collection ? `<span class="pc-row-collection" title="${escape(s.collection.note)}">${escape(s.collection.label)}${s.collection.coveredByStock ? ' · 库存可补此形态' : ''} · ${s.collection.familyNeed ? '家族需抓 ' + s.collection.familyNeed + ' 只' : '已有库存可补齐'}</span>` : ''}
      ${outcome.note && !outcome.note.startsWith('无需捕获果') ? `<span class="pc-row-capture-note">${escape(outcome.note)}${provisional ? ' · 按当前加成' : ''}</span>` : ''}
      <span class="pc-row-meta"><span class="pc-row-place" title="${escape(chapter)}">${escape(chapter)}</span><span class="pc-row-time">${time}</span></span></span>
      <span class="pc-row-indicators"><span class="pc-choice" title="${active ? '当前追踪目标' : '点击选择追踪'}" aria-hidden="true">${active ? '✓' : ''}</span><span class="pc-dex-icon ${hasShiny ? 'have' : 'missing'}" title="${dexLabel}" aria-hidden="true">${hasShiny ? '✓' : '◇'}</span></span></button>`;
  }
  function tracking(target) {
    if (!target) return '<div class="pc-track-idle"><span class="pc-track-symbol" aria-hidden="true">◎</span><div><strong>选择一只精灵，开始追踪</strong><span>点击下方候选，规划本次闪光</span></div></div>';
    const states = { pending: '追踪中', ready: '准备进图', deferred: '目标暂存', holding: '等待恢复', waiting: '已进图', settling: '等待结算', missed: '已错过', paused: '已暂停', completed: '已结束' };
    return `<div class="pc-track-card" data-state="${escape(target.state)}"><div class="pc-track-heading"><span class="pc-mission-insignia" aria-hidden="true">R</span><strong title="${escape(target.name)}">${escape(target.name)}</strong><span>${states[target.state] || '追踪中'}</span></div>${Number.isFinite(target.remaining) ? `<div class="pc-mission-distance"><span>距目标 <strong>${number(Math.max(0, target.remaining))}</strong> 场</span><small>目标 K ${number(target.K)}</small></div>` : ''}<p>${escape(target.message)}</p></div>`;
  }
  root.PCG_HUD_UI = { displayGroupCount, groupCandidates, renderCandidateGroups, displayDexPass, displayDexCandidates, renderNearestDiagnostic, statusDetails, defaults, emblem, markup, status, candidate, bindBerryMode, renderPreview, berryPreview, tracking, rarity, rarityRank, filterCandidates, sortCandidates };
})(typeof window !== 'undefined' ? window : globalThis);

// 每日待办纯计算；只消费已投影的游戏快照，不调用任何游戏动作或联网入口。
(function (root) {
  'use strict';
  const zone = 'Europe/Paris';
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  const timestamp = n => Number.isFinite(n) && n >= 0 && n <= 8640000000000000;
  const validDate = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const labels = { candy: '糖果工厂', bloc: '口味方块', under: '地下通道', raid: '每日异色团体战', trade: '每日闪光交换' };
  const tiers = ['常见', '少见', '稀有'];
  const regionLabels = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const dayKey = time => {
    if (!timestamp(time)) return null;
    const p = Object.fromEntries(fmt.formatToParts(time).map(x => [x.type, x.value]));
    return p.year + '-' + p.month + '-' + p.day;
  };
  // 不假设每天24小时，按当地民用日期二分找到下一个零点。
  function nextDay(time) {
    const day = dayKey(time);
    if (!validDate(day)) return null;
    let low = Math.floor(time), high = low + 26 * 3600000;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (dayKey(middle) === day) low = middle; else high = middle;
    }
    return high;
  }
  function count(record, field, day, legacy = false) {
    if (record === null) return 0; // 原生未初始化的完整快照
    if (!object(record)) return null;
    const d = record[field];
    if (d == null) return (legacy ? record.runs : record.sent) == null || (legacy ? record.runs : record.sent) === 0 ? 0 : null;
    if (!validDate(d) || d > day) return null;
    if (d !== day) return 0;
    if (legacy) return record.runs == null ? 1 : natural(record.runs) ? record.runs : null;
    return natural(record.sent) ? record.sent : null;
  }
  function compute(snapshot, generatedAt = Date.now()) {
    const trusted = object(snapshot) && typeof snapshot.scope === 'string' && !!snapshot.scope &&
      !snapshot.lost && snapshot.clockSure === true && validDate(dayKey(snapshot.gameTime ?? snapshot.time)) &&
      timestamp(snapshot.observedAt) && timestamp(generatedAt) && generatedAt >= snapshot.observedAt - 1000 &&
      generatedAt - snapshot.observedAt <= 5000;
    const time = trusted ? snapshot.gameTime ?? snapshot.time : null;
    const day = dayKey(time), resetAt = nextDay(time), observedAt = trusted ? snapshot.observedAt : null;
    const source = trusted ? 'live' : 'none', freshness = trusted ? 'live' : 'unknown';
    const row = (id, state, progress, hint, extra = {}) => ({ id, label: labels[id], progress, state,
      source, sourceDay: day, observedAt, freshness, resetAt, hint, ...extra });
    const progress = (value, limit, meaning) => ({ value, limit, meaning });
    const unknown = (id, hint) => row(id, 'unknown', null, hint);
    const unavailable = (id, hint) => row(id, 'await-page', null, hint);
    const guard = id => snapshot.unlocked?.[id] === true ? null : snapshot.unlocked?.[id] === false
      ? row(id, 'locked', null, '尚未解锁，不计入待完成任务')
      : unknown(id, '无法确认当前解锁条件');
    const dayfile = snapshot?.dayfile;
    const fileReady = object(dayfile) && dayfile.v === 1 && dayfile.day === day;
    function dailyRun(id, label) {
      const stopped = guard(id); if (stopped) return stopped;
      const data = snapshot[id], limit = snapshot.limits?.[id];
      const used = count(data, 'played', day, true), meaning = id === 'candy' ? 'used' : 'completed';
      if (!natural(limit) || !limit || used === null) return unknown(id, '次数或每日额度数据不完整');
      const p = progress(used, limit, meaning);
      const today = fileReady && object(dayfile[id]) && dayfile[id].day === day &&
        (id === 'candy' ? typeof dayfile.candy.type === 'string' && !!dayfile.candy.type :
          natural(dayfile.bloc.boss) && dayfile.bloc.boss > 0 && typeof dayfile.bloc.taste === 'string' && !!dayfile.bloc.taste);
      if (id === 'candy' && data?.run != null && !object(data.run)) return unknown(id, '无法读取当前工厂轮次');
      const running = id === 'candy' && !!data?.run;
      const details = id === 'candy' ? { running } : undefined;
      if (running) {
        if (!validDate(data.run.day) || data.run.day > day) return unknown(id, '工厂当前轮次日期不可信');
        return row(id, 'in-progress', p, data.run.day === day
          ? '已开始 ' + used + ' 次，当前轮次尚未结算' : '上一日轮次仍在运行，本日额度按日期单独统计', { details });
      }
      if (!today) return row(id, 'await-page', p, '已记录次数；今日原生计划待加载，请进入对应游戏页面', { details });
      if (id === 'candy' && dayfile.candy.reset != null && dayfile.candy.reset !== 0) {
        const reset = dayfile.candy.reset;
        if (!timestamp(reset)) return unknown(id, '今日工厂重置时间不可信');
        if (data?.last?.day === day && !timestamp(data.last.at)) return unknown(id, '上次工厂结算时间不完整');
        if (data?.last?.day === day && data.last.at < reset) return row(id, 'todo', p, '今日任务已重置，可按原生规则补跑', { details });
      }
      return row(id, used >= limit ? 'done' : 'todo', p,
        used >= limit ? '今日' + label + '已完成' : '还可进行 ' + (limit - used) + ' 次', { details });
    }
    function under() {
      const stopped = guard('under'); if (stopped) return stopped;
      const data = snapshot.under, base = snapshot.limits?.underBase, gains = snapshot.limits?.underGains;
      const extra = data === null || data?.extra == null ? 0 : data.extra;
      if (!natural(base) || base < 1 || !Array.isArray(gains) || gains.some(x => !natural(x)) || !natural(extra)) return unknown('under', '无法确认地下派队额度');
      const limit = base + gains.slice(0, extra).reduce((sum, value) => sum + value, 0);
      const used = count(data, 'day', day);
      if (used === null || used > limit) return unknown('under', '地下今日派队记录不可信');
      const slots = data === null ? [] : data.slots;
      if (!Array.isArray(slots)) return unknown('under', '无法确认地下队伍或领奖状态');
      const details = { running: 0, waitingRewards: 0, previousRunning: 0, previousRewards: 0, unknownSlots: 0 };
      for (const slot of slots) {
        if (!object(slot) || !timestamp(slot.start) || slot.start > time ||
          (slot.recalled != null && !timestamp(slot.recalled)) ||
          (slot.recalled == null && (!timestamp(slot.end) || slot.end < slot.start))) { details.unknownSlots++; continue; }
        const ready = slot.recalled != null || time >= slot.end;
        const current = dayKey(slot.start) === day;
        if (current) details[ready ? 'waitingRewards' : 'running']++;
        else details[ready ? 'previousRewards' : 'previousRunning']++;
      }
      const outstanding = details.running + details.waitingRewards + details.previousRunning + details.previousRewards;
      const hint = '已派出 ' + used + '/' + limit + '；今日进行中 ' + details.running + '，待领取 ' + details.waitingRewards +
        (details.previousRunning + details.previousRewards ? '；跨日进行中 ' + details.previousRunning + '，待领取 ' + details.previousRewards : '') +
        (details.unknownSlots ? '；' + details.unknownSlots + ' 个槽位状态未知' : '');
      return row('under', details.unknownSlots ? 'unknown' : outstanding ? 'in-progress' : used >= limit ? 'done' : 'todo',
        progress(used, limit, 'used'), hint, { details });
    }
    function raid() {
      const stopped = guard('raid'); if (stopped) return stopped;
      if (!Array.isArray(snapshot.raidEligible)) return unknown('raid', '无法确认原生开放且已通关地区');
      const eligible = [...new Set(snapshot.raidEligible)].filter(reg => Object.hasOwn(regionLabels, reg));
      if (!eligible.length) return row('raid', 'locked', null, '暂无已开放且已通关的可参加地区');
      const plan = fileReady && dayfile.raids;
      if (!object(plan) || !object(plan.bossesToday)) return unavailable('raid', '今日团体战规则未同步，请进入原生团体战页面查看');
      if (plan.drawFrom != null && !validDate(plan.drawFrom)) return unknown('raid', '日抽签规则日期不可信');
      const drawing = validDate(plan.drawFrom) && day >= plan.drawFrom;
      let regions = eligible;
      if (drawing) {
        const draw = snapshot.dayDraw;
        if (!object(draw) || draw.day !== day || !eligible.includes(draw.reg)) return unavailable('raid', '今日抽签地区尚未加载');
        regions = [draw.reg];
      }
      if (!regions.length || regions.some(reg => !natural(plan.bossesToday[reg]) || plan.bossesToday[reg] < 1))
        return unavailable('raid', '当日首领数据未完整加载');
      const data = snapshot.raids;
      const done = data === null ? {} : data?.doneTodayByRegion;
      const bosses = data === null ? {} : data?.doneBossTodayByRegion;
      if (!object(done) || !object(bosses)) return unknown('raid', '无法确认今日捕获记录');
      const details = { regions: regions.map(region => {
        const boss = plan.bossesToday[region], mark = done[region], id = bosses[region];
        const known = mark == null || mark === 0 ? false : !timestamp(mark) || mark <= 0 ? null
          : id == null ? null : natural(id) ? id === boss : null;
        const active = !!snapshot.raidEvent?.raid && snapshot.raidEvent.reg === region &&
          snapshot.raidEvent.date === day && snapshot.raidEvent.id === boss;
        return { region, regionLabel: regionLabels[region], boss, done: known, active };
      }) };
      const uncertain = details.regions.some(r => r.done === null);
      const n = details.regions.filter(r => r.done).length, active = details.regions.some(r => !r.done && r.active);
      const state = uncertain ? 'unknown' : n === regions.length ? 'done' : active ? 'in-progress' : 'todo';
      const names = regions.map(reg => regionLabels[reg]).join('、');
      return row('raid', state, uncertain ? null : progress(n, regions.length, 'completed'),
        names + ' · ' + (uncertain ? '旧捕获记录或首领无法核对' : active ? '正在进行，捕获成功才算完成'
          : n === regions.length ? '今日捕获已完成' : '等待今日捕获成功'), { details });
    }
    function trade() {
      const data = snapshot.trade;
      if (!object(data)) return unknown('trade', '交换数据未就绪');
      if (data.on === false) return unknown('trade', '在线交换额度需由游戏页面被动加载，尚无可靠记录');
      if (data.on !== true) return unknown('trade', '交换模式未确认');
      // 原生 WorldTrade 按本机 Date 的巴黎日期清零，而其他项目用 Game.time。
      if (dayKey(snapshot.observedAt) !== day) return unknown('trade', '交易日期与游戏日期不同，等待时钟校准');
      const caps = data.caps;
      if (!Array.isArray(caps) || caps.length !== 3 || caps.some(c => !natural(c) || c < 1)) return unknown('trade', '交换等级额度数据不完整');
      const current = data.day;
      let uses = [0, 0, 0];
      if (data.reset1912 && current != null) {
        if (!object(current) || !validDate(current.d) || current.d > day) return unknown('trade', '交换日期记录不可信');
        if (current.d === day) {
          if (!Array.isArray(current.ns) || current.ns.length !== 3 || current.ns.some(n => !natural(n))) return unknown('trade', '当日交换计数不完整');
          uses = current.ns;
        }
      }
      if (!Array.isArray(data.outs)) return unknown('trade', '无法确认当日挂单预留');
      const reserved = [0, 0, 0];
      for (const out of data.outs) {
        if (!object(out) || (out.day != null && (!validDate(out.day) || out.day > day))) return unknown('trade', '挂单日期不可信');
        if (out.day != null && out.day !== day) continue;
        if (!natural(out.tier) || out.tier >= 3) return unknown('trade', '挂单等级未识别');
        reserved[out.tier]++;
      }
      const breakdown = tiers.map((label, i) => ({ label, value: uses[i], limit: caps[i], reserved: reserved[i],
        remaining: Math.max(0, caps[i] - uses[i] - reserved[i]) }));
      const total = uses.reduce((a, b) => a + b, 0), limit = caps.reduce((a, b) => a + b, 0);
      const pending = reserved.reduce((a, b) => a + b, 0), finished = breakdown.every(b => b.value >= b.limit);
      return row('trade', finished && !pending ? 'done' : pending ? 'in-progress' : 'todo',
        progress(total, limit, 'completed'), pending ? '已完成 ' + total + ' 次，另有 ' + pending + ' 个挂单预留额度（尚未成交）'
          : finished ? '今日交换额度已用完' : '按三个稀有度额度分别计算，成交才算完成', { breakdown });
    }
    const tasks = trusted ? [dailyRun('candy', '糖果工厂'), dailyRun('bloc', '口味方块'), under(), raid(), trade()]
      : Object.keys(labels).map(id => unknown(id, snapshot?.lost ? '游戏活动权已丢失，等待实时来源' : '游戏时钟或实时数据待核对'));
    return { dayKey: day, resetAt, resetZone: zone, generatedAt, gameTime: trusted ? time : null, tasks };
  }
  function read() {
    // 调用方可见时每秒一次；独立实时来源，失联不回退未经验证的落盘记录。
    return compute(root.document?.hidden ? null : root.PCG_NATIVE_NAVIGATION?.dailyStatus?.() ?? null);
  }
  root.PCG_TODAY_TASKS = { compute, read, dayKey, nextDay };
})(typeof window !== 'undefined' ? window : globalThis);

// 普通路闪真实累计值的本地日账本。输入仅限匿名账号、背包、北京时间与两个计数器。
(function (root) {
  'use strict';
  const RETENTION = 7, MAX_ACCOUNTS = 8, MAX_GAPS = 16, CONTINUITY = 5000, OWNER_LEASE = 10000;
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' });
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  function dateKey(at) {
    if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime())) return null;
    const p = Object.fromEntries(formatter.formatToParts(at).map(({ type, value }) => [type, value]));
    return p.year + '-' + p.month + '-' + p.day;
  }
  function earliestDay(day) {
    return new Date(Date.parse(day + 'T00:00:00Z') - (RETENTION - 1) * 86400000).toISOString().slice(0, 10);
  }
  // 从实际时刻反向查找北京时间当日零点，与设备所在时区无关。
  function dayStart(at) {
    const key = dateKey(at);
    let lo = at - 26 * 3600000, hi = at;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (dateKey(mid) === key) hi = mid; else lo = mid;
    }
    return hi;
  }
  function nextDayStart(at) {
    const key = dateKey(at);
    let lo = at, hi = at + 26 * 3600000;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (dateKey(mid) === key) lo = mid; else hi = mid;
    }
    return hi;
  }
  function empty() { return { version: 2, accounts: {} }; }
  function unknown(day = null) {
    return { dayKey: day, encounters: null, caught: null, coverageStart: null, coverageEnd: null,
      gaps: [], confidence: 'unknown', missedTargets: null };
  }
  function summary(day, d) {
    return !d ? unknown(day) : { dayKey: day, encounters: d.encounters, caught: d.caught,
      coverageStart: d.coverageStart, coverageEnd: d.coverageEnd, gaps: d.gaps.map(x => ({ ...x })),
      confidence: d.gaps.length ? 'partial' : 'observed', missedTargets: null };
  }
  function newDay(at) {
    return { encounters: 0, caught: 0, coverageStart: at, coverageEnd: at, gaps: [] };
  }
  function gap(d, reason, from, to, excluded) {
    if (!d) return;
    const previous = d.gaps.at(-1);
    if (previous && previous.reason === reason && previous.excluded === excluded && previous.to >= from) {
      previous.to = Math.max(previous.to, to); return;
    }
    if (d.gaps.length >= MAX_GAPS) {
      const last = d.gaps[MAX_GAPS - 1];
      d.gaps[MAX_GAPS - 1] = { reason: 'more-gaps', from: Math.min(last.from, from),
        to: Math.max(last.to, to), excluded: last.excluded || excluded };
      return;
    }
    d.gaps.push({ reason, from, to, excluded });
  }
  function copyAccount(a) {
    return a ? { water: a.water && { ...a.water }, touchedAt: a.touchedAt,
      days: Object.fromEntries(Object.entries(a.days).map(([k, d]) => [k, { ...d, gaps: d.gaps.map(x => ({ ...x })) }])) }
      : { water: null, touchedAt: 0, days: {} };
  }
  function cloneState(state) { return { version: 2, accounts: { ...state?.accounts } }; }
  // v1 按巴黎日汇总，无法从总数反推每次发生时刻。仅迁移观察区间完整落在同一北京日的总数；
  // 跨北京零点的旧汇总只保留缺口，不把其数值错误分配到任何一天。保留匿名账号及累计水位。
  function migrate(prior) {
    if (prior?.version === 2) return prior;
    const state = empty();
    if (prior?.version !== 1) return state;
    for (const [key, old] of Object.entries(prior.accounts || {})) {
      const a = { water: old.water && { ...old.water }, touchedAt: old.touchedAt, days: {} };
      const slice = (from, to, each) => {
        if (!natural(from) || !natural(to) || to < from || !dateKey(from) || !dateKey(to) ||
          to - from > 3 * 86400000) return;
        for (let at = from; at <= to;) {
          const k = dateKey(at), end = Math.min(to, nextDayStart(at) - 1);
          each(k, at, end);
          at = end + 1;
        }
      };
      const ensure = (k, from, to) => {
        const d = a.days[k] || (a.days[k] = newDay(from));
        d.coverageStart = Math.min(d.coverageStart, from);
        d.coverageEnd = Math.max(d.coverageEnd, to);
        return d;
      };
      for (const oldDay of Object.values(old.days || {})) {
        const from = oldDay.coverageStart, to = oldDay.coverageEnd;
        const exact = natural(oldDay.encounters) && natural(oldDay.caught) && dateKey(from) === dateKey(to);
        slice(from, to, (k, start, end) => {
          const d = ensure(k, start, end);
          if (exact && Number.isSafeInteger(d.encounters + oldDay.encounters) && Number.isSafeInteger(d.caught + oldDay.caught)) {
            d.encounters += oldDay.encounters;
            d.caught += oldDay.caught;
          } else gap(d, 'timezone-changed', start, end, true);
        });
        for (const g of oldDay.gaps || []) {
          slice(g.from, g.to, (k, start, end) => gap(ensure(k, start, end), g.reason, start, end, g.excluded));
        }
      }
      const last = dateKey(a.water?.gameTime);
      if (last) {
        const earliest = earliestDay(last);
        for (const k of Object.keys(a.days)) if (k < earliest || k > last) delete a.days[k];
      }
      if (a.water || Object.keys(a.days).length) state.accounts[key] = a;
    }
    return state;
  }
  function breakAccount(state, key, reason, tab) {
    const a = state.accounts[key];
    if (!a?.water || a.water.tab !== tab || a.water.broken && (a.water.broken !== 'unavailable' || reason === 'unavailable')) return false;
    const copy = copyAccount(a);
    copy.water.broken = reason;
    state.accounts[key] = copy;
    return true;
  }
  // 只有已通过真实同账号连续性、TabLock 和时区验证的样本才走累计路径。
  // 同账号全背包共用原生计数；切换背包不新增一套累计值。
  function observe(prior, sample) {
    const state = cloneState(prior), s = sample || {}, tab = s.tab;
    if (!natural(tab) || !Number.isFinite(s.observedAt)) return { state: prior, road: unknown(), changed: false };
    let changed = false;
    // 同标签切离账号、桥未就绪等不能继续旧账号的有效水位。
    for (const [key, a] of Object.entries(state.accounts)) {
      if (a.water?.tab === tab && key !== s.account && s.observedAt >= a.water.observedAt) {
        changed = breakAccount(state, key, s.account ? 'account-changed' : 'unavailable', tab) || changed;
      }
    }
    const old = s.account ? state.accounts[s.account] : null;
    const w = old?.water;
    if (w && s.observedAt < w.observedAt) return { state, road: unknown(), changed };
    if (!s.account || !s.scope || s.lost || !s.clockSure || !natural(s.gameTime) || !natural(s.met) || !natural(s.got)) {
      if (old) changed = breakAccount(state, s.account, s.lost ? 'tab-lost' : 'unavailable', tab) || changed;
      return { state, road: unknown(s.clockSure ? dateKey(s.gameTime) : null), changed };
    }
    const day = dateKey(s.gameTime);
    if (!day) return { state, road: unknown(), changed };
    if (w && w.tab !== tab && !w.broken && s.observedAt - w.observedAt < OWNER_LEASE) {
      // 第二个标签只读当前摘要。不争夺水位，也不把重叠数据叠加。
      return { state, road: unknown(day), changed };
    }
    const a = copyAccount(old), now = s.gameTime, since = w?.gameTime;
    const priorDay = w && dateKey(since);
    const rollback = w && (now < since || s.met < w.met || s.got < w.got);
    const reason = !w ? null : w.broken && w.broken !== 'unavailable' ? w.broken
      : w.tab !== tab ? 'owner-changed' : w.scope !== s.scope ? 'backpack-changed' : rollback ? 'watermark-rollback' : null;
    // 不把设备时间逆跳的记录归入更早的一天；先断开水位，恢复后再重建基线。
    if (w && now < since && day !== priorDay) {
      changed = breakAccount(state, s.account, 'watermark-rollback', tab) || changed;
      return { state, road: unknown(day), changed };
    }
    const d = a.days[day] || (a.days[day] = newDay(now));
    const next = { tab, scope: s.scope, gameTime: now, observedAt: s.observedAt, met: s.met, got: s.got,
      highMet: Math.max(w?.highMet ?? 0, s.met), highGot: Math.max(w?.highGot ?? 0, s.got), broken: null };
    if (w && day !== priorDay) {
      const midnight = dayStart(now);
      if (reason || w.broken || s.met !== w.met || s.got !== w.got || now - since > CONTINUITY) {
        if (a.days[priorDay]) gap(a.days[priorDay], 'day-boundary', since,
          Math.min(now, nextDayStart(since)), true);
        gap(d, 'day-boundary', midnight, now, true);
      } else {
        // 原生计数未变且真正连续跨零点，没有跨日归属歧义。
        d.coverageStart = Math.min(d.coverageStart, midnight);
      }
      changed = true;
    } else if (w && reason) {
      gap(d, reason, Math.min(since, now), Math.max(since, now), true);
      changed = true;
    } else if (w) {
      const met = s.met - Math.max(w.highMet ?? w.met, w.met), got = s.got - Math.max(w.highGot ?? w.got, w.got);
      // 回滚或换页后仍低于此前看到的高水位，无法判断“新遇见”还是重放，保守不累加。
      if (met < 0 || got < 0) { gap(d, 'below-watermark', since, now, true); changed = true; }
      const em = Math.max(0, met), cg = Math.max(0, got);
      if (Number.isSafeInteger(d.encounters + em) && Number.isSafeInteger(d.caught + cg)) {
        d.encounters += em; d.caught += cg;
      } else { gap(d, 'counter-overflow', since, now, true); changed = true; }
      if (w.broken === 'unavailable' || now - since > CONTINUITY) { gap(d, 'observation-gap', since, now, false); changed = true; }
      if (em || cg) changed = true;
    } else changed = true;
    d.coverageEnd = Math.max(d.coverageEnd, now);
    a.water = next; a.touchedAt = s.observedAt;
    const earliest = earliestDay(day);
    for (const k of Object.keys(a.days)) if (k < earliest) delete a.days[k];
    state.accounts[s.account] = a;
    // 当前可信游戏日用于统一裁剪其他账号，避免长期不用的账号过期明细仍留在物理存储。
    for (const [key, other] of Object.entries(state.accounts)) {
      if (key === s.account || !Object.keys(other.days).some(k => k < earliest)) continue;
      const clean = copyAccount(other);
      for (const k of Object.keys(clean.days)) if (k < earliest) delete clean.days[k];
      if (Object.keys(clean.days).length) state.accounts[key] = clean;
      else delete state.accounts[key];
      changed = true;
    }
    // 只保留有限账号的近7个自然日；从不持久化原始账号标识、昵称、个体 UID。
    const keys = Object.keys(state.accounts).sort((x, y) => state.accounts[y].touchedAt - state.accounts[x].touchedAt);
    for (const key of keys.slice(MAX_ACCOUNTS)) delete state.accounts[key];
    return { state, road: summary(day, d), changed };
  }
  function history(state, account, gameTime) {
    const day = dateKey(gameTime);
    if (!account || !day) return [];
    const days = state?.accounts?.[account]?.days || {}, earliest = earliestDay(day);
    return Object.keys(days).filter(k => k >= earliest && k <= day).sort().reverse().map(k => summary(k, days[k]));
  }
  function clear(state, sample) {
    const next = cloneState(state), key = sample?.account;
    if (!key || sample.lost || !sample.clockSure || !natural(sample.gameTime) || !natural(sample.met) || !natural(sample.got)) {
      return { state, road: unknown(), changed: false };
    }
    const w = next.accounts[key]?.water;
    if (w && (sample.observedAt < w.observedAt || sample.gameTime < w.gameTime)) return { state, road: unknown(), changed: false };
    if (w && w.tab !== sample.tab && !w.broken && sample.observedAt - w.observedAt < OWNER_LEASE) return { state, road: unknown(), changed: false };
    delete next.accounts[key];
    return observe(next, sample);
  }
  const api = { empty, migrate, dateKey, dayStart, unknown, observe, history, clear, RETENTION };
  root.PCG_TODAY_ROAD_LEDGER = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

// Bundled inside private module scope. No persistent storage, page actions, network or GM APIs.
const L = window.PCG_TODAY_ROAD_LEDGER;
let ledger=L.empty(), host, shadow, toggle, panel, title, tasks, road, prediction, list, timer;
let open=false, showRoad=false, lastSave=null, lastCalc=0, lastSample=null;
const doc=root.document;
function node(tag,text,parent) {
  const e=doc.createElement(tag); if(text!=null)e.textContent=text;
  if(parent)parent.appendChild(e);return e;
}
function button(label,parent,fn){const b=node('button',label,parent);b.type='button';b.addEventListener('click',fn);return b;}
const scopeOfSave=s=>s.trainer.since+':'+s.trainer.id+'|'+(s.link?s.link.from+'>'+s.link.to+':'+s.link.side:'all');
function candidates(s) {
  const scan=window.PCG_ROAD_SHINY.scan(s,100);
  if(!scan.ready)return {label:'预测数据未就绪',rows:[]};
  const odds=window.PCG_ACTUAL_ODDS.create(s), hit=odds.next(scan);
  if(!hit)return {label:'当前扫描范围内无适用闪点',rows:[]};
  const base=scan.base,K=base+hit.gap,engine=window.PCG_ENCOUNTERS.create(s), inv=window.PCG_SHINY_INVENTORY.create(s);
  const rows=window.PCG_ROUTING.build(s,base,K,engine,ch=>odds.eligible(ch,hit.tier))
    .filter(r=>r.j<=hit.gap && odds.eligible(r.chId,hit.tier))
    .map(r=>({...r,collection:inv.inspect(r.id),shinyBonusGain:inv.bonusGain(r.id),captureOutcome:window.PCG_CAPTURE_OUTCOME.evaluate(s,r,K,odds)}))
    .filter(r=>r.captureOutcome.state==='catch' && window.PCG_ROUTING.selectRoute(r,base,true));
  const groups=window.PCG_HUD_UI.groupCandidates(window.PCG_HUD_UI.displayDexCandidates(rows,false),false,base);
  return {label:'最近闪点 +'+hit.gap+' · '+groups.length+' 组可捕获加成候选',rows:groups.map(g=>g.rows[0])};
}
// 页面后台、来源丢失和浏览器冻结均断开水位。不沿用桌面账本允许的同日离线累计补算。
function interruptObservation() {
  if(lastSample)ledger=L.observe(ledger,{account:lastSample.account,scope:lastSample.scope,tab:0,
    observedAt:Date.now(),lost:true}).state;
  lastSample=null;
}
function refresh(force=false) {
  if(doc.hidden)return;
  let snap=null;try{snap=daily();}catch{}
  const scope=snap?.scope || '',sample={account:scope.split('|')[0],scope,tab:0,observedAt:Date.now(),
    lost:snap?.lost,clockSure:snap?.clockSure===true,gameTime:snap?.gameTime,met:snap?.stats?.shinyMet,got:snap?.stats?.shinyGot};
  const valid=!!scope && !sample.lost && sample.clockSure && [sample.gameTime,sample.met,sample.got].every(n=>Number.isSafeInteger(n)&&n>=0);
  if(!valid || (lastSample && (lastSample.scope!==scope || sample.observedAt-lastSample.observedAt>5000 ||
    sample.observedAt<lastSample.observedAt || sample.gameTime-lastSample.gameTime>5000)))interruptObservation();
  // 禁止将暂失来源或冻结间隔的差值计入前台统计。
  const update=valid?L.observe(ledger,sample):{state:ledger,road:L.unknown()};
  ledger=update.state;
  if(valid)lastSample=sample;
  if(!open)return;
  const day=window.PCG_TODAY_TASKS.compute(snap);
  tasks.textContent=day.tasks.map(t=>t.label+'　'+(t.progress ? t.progress.value+'/'+t.progress.limit : ({locked:'未解锁','await-page':'待游戏同步'}[t.state]||'待核对'))).join('\n');
  const r=update.road;
  road.textContent='今日路闪（北京时间）　'+(r.encounters==null?'待核对':'遇见 '+r.encounters+' · 捕获 '+r.caught)+'\n仅本页前台观察，刷新清零';
  if(!showRoad)return;
  try{
    const s=window.PCG_SAVE.read();
    if(!s?.trainer || snap?.lost || (snap?.scope && scopeOfSave(s)!==snap.scope)){lastSave=null;prediction.textContent='等待有效游戏存档';list.textContent='';return;}
    if(!force && s===lastSave && Date.now()-lastCalc<15000)return;
    lastSave=s;lastCalc=Date.now();
    const result=candidates(s);
    prediction.textContent=result.label;list.textContent='';
    for(const row of result.rows)node('li',(row.name||window.PC_DATA[row.id]?.n||'#'+row.id)+' · '+(row.collection.registered?'进化可补':'可补图鉴')+' · 加成 +'+row.shinyBonusGain,list);
  }catch{lastSave=null;prediction.textContent='当前版本数据无法核对';list.textContent='';}
}
function mount(){
  if(host || !doc.body || doc.getElementById('rocket-ios-host'))return;
  host=node('div');host.id='rocket-ios-host';doc.body.appendChild(host);shadow=host.attachShadow({mode:'closed'});
  node('style',':host{all:initial;position:fixed;right:max(10px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483000;color:#f9f3f5;font:15px/1.6 system-ui,sans-serif}button{font:inherit;color:#fff;background:#921c39;border:1px solid #ef738e;border-radius:9px;min-height:44px;padding:4px 13px;cursor:pointer}section{box-sizing:border-box;background:#171821;border:1px solid #924258;border-radius:12px;padding:12px;width:min(330px,90vw);max-height:70vh;overflow:auto;overscroll-behavior:contain;margin-bottom:6px}header{font-weight:bold}p{white-space:pre-line;margin:8px 0}ol{margin:2px 0;padding-left:24px}button:focus-visible{outline:2px solid white}',shadow);
  panel=node('section',null,shadow);panel.hidden=true;title=node('header','今日行动 · 前台只读',panel);
  tasks=node('p',null,panel);road=node('p',null,panel);
  const show=button('查看路闪候选',panel,()=>{showRoad=!showRoad;show.textContent=showRoad?'收起路闪候选':'查看路闪候选';prediction.hidden=list.hidden=!showRoad;refresh(true);});
  prediction=node('p',null,panel);list=node('ol',null,panel);prediction.hidden=list.hidden=true;
  toggle=button('火箭队',shadow,()=>{open=!open;panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));refresh(true);});toggle.setAttribute('aria-expanded','false');
  const resume=()=>{clearInterval(timer);if(!doc.hidden){refresh(true);timer=setInterval(refresh,2000);}else{interruptObservation();}};
  doc.addEventListener('visibilitychange',resume);root.addEventListener('pagehide',()=>{clearInterval(timer);interruptObservation();});
  root.addEventListener('pageshow',resume);resume();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();

})({get localStorage(){return root.localStorage;}});
})(window);
