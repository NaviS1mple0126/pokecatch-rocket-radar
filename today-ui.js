// 今日首页只读展示：接收当天原生任务与本地观察结果，不访问游戏、网络或存储。
(function (root) {
  'use strict';
  const patch=(node,html,keep)=>root.PCG_MON_VISUALS?.patchHTML?.(node,html,keep)??(node.innerHTML=html);
  const TASKS = Object.freeze([
    ['candy', '糖果工厂'], ['bloc', '口味方块'], ['under', '地下通道'],
    ['raid', '每日异色团体战'], ['trade', '每日闪光交换'], ['gifts', '好友礼物']
  ]);
  const FOLDS = [['done','已完成'],['sync','待同步'],['locked','未解锁']];
  const TASK_LINKS = { candy:'去工厂', bloc:'去方块', under:'去通道', raid:'去团战', trade:'去交换', gifts:'去好友' };
  const TOOLS = [['candy','糖果培养','◆'],['nature','性格培养','✦'],['ranking','精灵排行','★'],['dex','图鉴总览','▤']];
  const QUICK = [['road','路闪追踪','✦','road'],['nursery','培育屋','▣','egg'],['berry','果子管理','▥','berry']];
  const gameIcon=(key,fallback)=>root.PCG_MON_VISUALS?.gameIcon?.(key,fallback,'pc-today-symbol')||fallback;
  const TASK_ICONS={candy:['candy','▣'],bloc:['taste-sweet','◇'],under:['underground','⌑'],raid:['raid','✦'],trade:['trade','⇄'],gifts:['gift','✉']};
  const states = { done: '已完成', todo: '待做', 'in-progress': '进行中', unknown: '待核实',
    locked: '未解锁', 'await-page': '待同步', loading: '读取中', stale: '需更新' };
  const meanings = { used: '已用次数', completed: '已完成', claimed: '已领取' };
  const sources = { live: '实时游戏数据', 'live-save': '实时存档', saved: '缓存存档',
    'page-observed': '原生页面读取', 'local-observed': '本地观察', none: '来源待核实' };
  const gapReasons = { 'day-boundary': '跨日归属待核实', 'timezone-changed': '旧巴黎日统计跨北京零点，无法准确拆分', 'more-gaps': '更多合并缺口',
    'owner-changed': '观察标签切换', 'backpack-changed': '背包切换', 'watermark-rollback': '累计计数回退',
    'account-changed': '账号切换', 'tab-lost': '游戏活动权丢失', unavailable: '实时来源不可用',
    'below-watermark': '累计计数低于历史水位', 'counter-overflow': '计数异常', 'observation-gap': '观察中断' };
  const regions = { kanto: '关都', johto: '城都', hoenn: '丰缘', sinnoh: '神奥', unova: '合众', kalos: '卡洛斯' };
  const count = n => Number.isSafeInteger(n) && n >= 0;
  const epoch = n => Number.isFinite(n) && n > 0 && n < 8.64e15;
  const day = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
  const text = s => typeof s === 'string' ? s.trim().slice(0, 240) : '';
  const number = n => count(n) ? n.toLocaleString('en-US') : '—';
  const timeFormats=new Map();
  function localTime(value, withDate = false, timeZone = 'Europe/Paris') {
    if (!epoch(value)) return '';
    try {
      const key=timeZone+(withDate?':date':'');
      if(!timeFormats.has(key))timeFormats.set(key,new Intl.DateTimeFormat('zh-CN', { timeZone, hour: '2-digit',
        minute: '2-digit', hourCycle: 'h23', ...(withDate ? { month: '2-digit', day: '2-digit' } : {}) }));
      return timeFormats.get(key).format(value);
    } catch { return ''; }
  }
  const paris = (value, withDate = false) => localTime(value, withDate);
  const beijing = value => localTime(value, false, 'Asia/Shanghai');
  function progress(raw) {
    if (!count(raw?.value) || !count(raw?.limit) || !raw.limit || !Object.hasOwn(meanings, raw.meaning)) return null;
    return { value: raw.value, limit: raw.limit, meaning: raw.meaning };
  }
  function taskDetails(id, task) {
    const out = [], d = task.details || {};
    const parts = (obj, labels) => labels.flatMap(([key, label]) => count(obj[key]) ? [label + ' ' + number(obj[key])] : []);
    if (id === 'candy' && d.running === true) out.push('本日工厂任务进行中'+(count(d.floor)&&d.floor>0?' · 第 '+d.floor+' 层':''));
    if (id === 'under') {
      const row = parts(d, [['running','本日探索中'],['waitingRewards','本日待收奖励'],
        ['previousRunning','跨日探索中'],['previousRewards','跨日待收奖励'],['unknownSlots','待核实槽位']]);
      if (row.length) out.push(row.join(' · '));
    }
    if (id === 'trade' && Array.isArray(task.breakdown)) {
      for (const raw of task.breakdown.slice(0, 8)) {
        const label = text(raw?.label);
        if (!label) continue;
        const value = count(raw.value) && count(raw.limit) ? number(raw.value) + '/' + number(raw.limit) : '待核实';
        const extra = parts(raw, [['reserved','占用'],['remaining','剩余']]);
        out.push(label + ' ' + value + (extra.length ? ' · ' + extra.join(' · ') : ''));
      }
    }
    if (id === 'raid' && Array.isArray(d.regions)) {
      for (const raw of d.regions.slice(0, 12)) {
        const region = text(raw?.region);
        const label = text(raw?.regionLabel) || regions[region.toLowerCase()] || region || '地区待核实';
        const boss = count(raw?.boss) ? root.PC_DATA?.[raw.boss]?.n || '#' + raw.boss : text(raw?.boss);
        out.push([label, boss, raw?.done === true ? '已完成' : raw?.active === true ? '进行中' :
          raw?.done === false ? '待完成' : '待核实'].filter(Boolean).join(' · '));
      }
    }
    // 不展示原始 JSON、账号/个体标识或未经约定的详情字段。
    return out.join('\n');
  }
  // 默认页只保留能立即决定下一步的短提示，原始长说明留在同一详情面板。
  function compactHint(id, data, state, sameDay) {
    if (!sameDay) return state === 'stale' ? '等待今日同步' : '';
    if (state === 'await-page') return id === 'gifts' ? text(data.hint) : '进入游戏对应页面同步';
    const d = data.details || {};
    const hints = [];
    if (id === 'under') {
      for (const [field, label] of [['running','探索中'],['waitingRewards','待领'],['previousRunning','跨日探索中'],
        ['previousRewards','跨日待领'],['unknownSlots','槽位待核实']]) {
        if (count(d[field]) && d[field] > 0) hints.push(label + ' ' + number(d[field]));
      }
    }
    if (id === 'trade' && Array.isArray(data.breakdown)) {
      for (const item of data.breakdown.slice(0, 3)) {
        const name = text(item?.label);
        if (name && count(item.value) && count(item.limit)) hints.push(name + ' ' + number(item.value) + '/' + number(item.limit));
      }
    }
    if (id === 'raid' && Array.isArray(d.regions) && d.regions.length) {
      const names = d.regions.map(item => text(item?.regionLabel) || regions[text(item?.region).toLowerCase()] || text(item?.region)).filter(Boolean);
      if (names.length) hints.push(names.length > 2 ? names[0] + '等' + names.length + '区' : names.join('、'));
      if (d.regions.length === 1 && count(d.regions[0]?.boss)) hints.push(root.PC_DATA?.[d.regions[0].boss]?.n || '#' + d.regions[0].boss);
    }
    return hints.join(' · ');
  }
  function shortReset(resetAt, data, road, key) {
    if (!resetAt) return '重置待核实';
    // 设备生成时间不是游戏时间。只有可信同日游戏时钟或当前路闪观察水位才能用于倒计时。
    const r = road?.road || road || {};
    const gameTime = epoch(data.gameTime) && root.PCG_TODAY_TASKS.dayKey(data.gameTime)===key ? data.gameTime : epoch(r.coverageEnd) &&
      day(r.dayKey) === root.PCG_TODAY_ROAD_LEDGER.dateKey(r.coverageEnd) && root.PCG_TODAY_TASKS.dayKey(r.coverageEnd) === key &&
      ['observed','partial'].includes(r.confidence) ? r.coverageEnd : null;
    const remaining = gameTime === null ? null : resetAt - gameTime;
    if (remaining === null || remaining <= 0 || remaining > 26 * 3600000) return '重置待同步';
    const minutes = Math.ceil(remaining / 60000), h = Math.floor(minutes / 60), m = minutes % 60;
    return '重置 ' + (h ? h + '时' : '') + (m ? m + '分' : h ? '' : '1分');
  }
  function taskView(id, label, raw, key, resetAt, isLoading) {
    const data = raw || {};
    const sourceDay = day(data.sourceDay);
    const priorDay = !!sourceDay && !!key && sourceDay !== key;
    let state = Object.hasOwn(states, data.state) ? data.state : isLoading && !raw ? 'loading' : 'unknown';
    const sameDay = !!key && sourceDay === key;
    const sourceKnown = sameDay && ['live', 'cached', 'stale'].includes(data.freshness);
    if (priorDay && state !== 'locked') state = 'stale';
    else if (!sourceKnown && ['done','todo','in-progress','locked'].includes(state)) state = 'unknown';
    else if (data.freshness === 'stale' && ['done','todo','in-progress'].includes(state)) state = 'stale';
    const p = sourceKnown && !['locked','loading'].includes(state) ? progress(data.progress) : null;
    const giftCounts = id === 'gifts' && sameDay && data.freshness === 'live' && ['done','todo'].includes(state) &&
      count(data.details?.incoming) && count(data.details?.sendable) ? data.details : null;
    const usedUp = state === 'done' && p?.meaning === 'used';
    const status = usedUp ? '次数用完' : states[state];
    const observed = paris(data.observedAt);
    const source = sources[data.source] || '来源待核实';
    const meta = [source];
    if (data.freshness === 'cached' || data.freshness === 'stale') meta.push(observed ? '截至 ' + observed + '（巴黎）' : '缓存时间待核实');
    else if (observed) meta.push('同步 ' + observed + '（巴黎）');
    if (priorDay) meta.push('非今日数据，不计入进度');
    if (epoch(data.resetAt) && data.resetAt !== resetAt) meta.push('重置 ' + paris(data.resetAt, true) + '（巴黎）');
    const hint = priorDay ? '等待今日数据' : text(data.hint);
    const detail = sameDay && state !== 'locked' ? taskDetails(id, data) : '';
    const remaining = id === 'trade' && sameDay && data.freshness==='live' && Array.isArray(data.breakdown) && data.breakdown.length === 3 &&
      data.breakdown.every(r=>count(r?.remaining)) ? data.breakdown.reduce((n,r)=>n+r.remaining,0) : null;
    const realtime=sameDay&&data.freshness==='live';
    const action = (sameDay && sourceKnown && ['todo','in-progress'].includes(state) || state === 'await-page' || (id === 'gifts' && realtime && state === 'done')) ? TASK_LINKS[id] : null;
    const boss = id === 'raid' && sameDay && data.freshness==='live' && data.details?.regions?.length === 1 ? data.details.regions[0].boss : null;
    const d=data.details||{};
    const priority=realtime?text(data.priority):'';
    const nextStep=realtime?text(data.nextStep):'';
    const reward=priority==='claim'||realtime && (id==='under' && (count(d.waitingRewards)&&d.waitingRewards>0 || count(d.previousRewards)&&d.previousRewards>0) || id==='gifts' && count(d.incoming)&&d.incoming>0);
    // Live actionable counts only. For trades the exact tier reservations matter; never infer availability from total completions.
    let value=giftCounts?'待收 '+number(giftCounts.incoming):p?number(p.value)+' / '+number(p.limit):'—';
    let meaning=giftCounts?'可送 '+number(giftCounts.sendable):p?meanings[p.meaning]:'';
    const compact=compactHint(id,data,state,sameDay);
    let cardHint=nextStep||compact;
    if(realtime&&['todo','in-progress'].includes(state)) {
      if(giftCounts) {cardHint='可送 '+number(giftCounts.sendable);meaning='';}
      else if(id==='trade'&&remaining!==null) {
        value='余 '+number(remaining)+' 次额度';meaning='';
        cardHint=(d.postSlots===0?'挂单已满 · ':remaining===0&&d.occupied?'等待结算 · ':'')+(count(d.occupied)&&d.occupied>0?'挂单占用 '+number(d.occupied):'');cardHint=cardHint.replace(/ · $/,'');
      } else if(p&&p.value<=p.limit&&['candy','bloc','under','raid'].includes(id)){
        if(id==='candy'&&nextStep==='可补跑') {value='可补跑';meaning='';cardHint='';}
        else {
          const left=p.limit-p.value;
          value=(id==='under'?'可派 ':id==='raid'?'待捕获 ':'剩余 ')+number(left)+(id==='raid'?' 区':' 次');meaning='';
          if(id==='candy')cardHint=d.running===true?(count(d.floor)&&d.floor>0?'进行中 · 第 '+number(d.floor)+' 层':'本轮进行中'):'';
          else if(id==='bloc')cardHint='';
          else if(id==='under'){
            const rewards=(count(d.waitingRewards)?d.waitingRewards:0)+(count(d.previousRewards)?d.previousRewards:0);
            if(rewards){const exploring=[d.running,d.previousRunning].filter(count).reduce((a,b)=>a+b,0);cardHint=value+(exploring?' · 探索中 '+number(exploring):'');value='待领 '+number(rewards)+' 份';}
            else cardHint=nextStep&&!nextStep.startsWith('剩余 ')?nextStep:compact;
          }
          else cardHint=compact;
        }
      }
    }
    return { id, label, state, realtime, action, priority,nextStep,reward, remaining, value, meaning, cardHint, bossId: count(boss)&&boss>0&&boss<=999999?boss:null, status: id === 'raid' && state === 'todo' ? '待捕获' : status,
      progress: p, hint, compactHint: compact, meta: meta.join(' · '), detail };
  }
  function roadView(raw, key) {
    const r = raw?.road || raw || {};
    const valid = !!key && day(r.dayKey) === key && ['observed', 'partial'].includes(r.confidence);
    const started = valid ? beijing(r.coverageStart) : '';
    const ended = valid ? beijing(r.coverageEnd) : '';
    const gapRows = valid && Array.isArray(r.gaps) ? r.gaps : [];
    const gapDetails = gapRows.slice(0, 8).map(g => {
      const from = beijing(g?.from), to = beijing(g?.to);
      return [from && to ? from + '–' + to : '时间待核实', gapReasons[g?.reason] || text(g?.reason) || '观察缺口', g?.excluded === true ? '未计入' : ''].filter(Boolean).join(' · ');
    });
    if (gapRows.length > 8) gapDetails.push('另有 ' + (gapRows.length - 8) + ' 段');
    const coverage = valid ? [
      started ? '自 ' + started + ' 开始观察' : '开始时间待核实',
      ended ? '截至 ' + ended + '（北京时间）' : '',
      r.confidence === 'partial' || gapRows.length ? '覆盖不完整，可能漏记' : '仅统计有效观察范围，并非全天完整数据'
    ].filter(Boolean).join(' · ') : '尚未建立可信观察基线，暂不显示数值。';
    const missed = valid && count(r.missedTargets) ? number(r.missedTargets) : '—';
    const partial=valid&&(r.confidence==='partial'||gapRows.length>0);
    const quality=!valid?'unknown':partial?'partial':'observed';
    const compactCoverage=!valid?'暂未记录到有效数据（北京时间）':partial?'有部分时间未记录，实际数量可能更多。':'仅计入本机实际记录的路闪（北京时间）。';
    return { encounters: valid ? number(r.encounters) : '—', caught: valid ? number(r.caught) : '—',
      missed, missedKnown: missed !== '—', status: !valid?'等待记录':partial?'记录不完整':'记录中',quality,
      coverage, compactCoverage, gapCount: gapRows.length, gapDetails: gapDetails.join('\n') };
  }
  function quickView(value) {
    const v=value||{},r=v.road||{},b=v.berry||{},n=v.nursery||{},l=v.legends||{},o=v.offline||{};
    const metric=(value,unknown)=>!count(value)||unknown!==false&&value===0?'—':unknown===false?number(value):'≥'+number(value);
    const pending=[l.normalUnknown!==false||!count(l.normal)?'普通':'',l.chromaUnknown!==false||!count(l.chroma)?'异色':''].filter(Boolean);
    const legend={normal:metric(l.normal,l.normalUnknown),chroma:metric(l.chroma,l.chromaUnknown),
      status:pending.length?pending.join('、')+'待同步':'',quality:pending.length?'partial':'confirmed'};
    const eta=Array.isArray(r.eta)&&r.eta.length===2&&r.eta.every(x=>Number.isFinite(x)&&x>=0)&&r.eta[1]>=r.eta[0]?r.eta.map(x=>Math.ceil(x/60000)):null;
    const etaHint=eta?(eta[1]<1?'即将到达':'约 '+(eta[0]===eta[1]?eta[1]:eta[0]+'–'+eta[1])+' 分钟'):'';
    const scarce=Array.isArray(b.rows)?b.rows.find(x=>x?.shortage===true&&text(x.name)&&count(x.amount)):null;
    const blocked=Array.isArray(b.rows)?b.rows.find(x=>x?.blocked===true&&text(x.name)):null;
    const offlineLine=text(o.reason)||(o.active===true&&text(o.name)?'垫刀中 · '+text(o.name):'');
    const nursery=count(n.residents)&&count(n.capacity)&&n.capacity>0&&n.residents<=n.capacity ? n.residents+' / '+n.capacity+' 培养中' : '查看进度';
    const nurseryState=[text(n.reason)||(text(n.berryShortage?.name)&&count(n.berryShortage?.amount)?n.berryShortage.name+'已到保留量，暂停用果':''),count(n.readyEggs)&&n.readyEggs>0?'待收蛋 '+n.readyEggs:'',
      validMon(n.target?.id)&&count(n.target.obtained)&&count(n.target.quantity)?monName(n.target.id)+' '+n.target.obtained+'/'+n.target.quantity:'',
      nursery==='查看进度'?'':nursery,count(n.eggUsed)&&count(n.eggCap)&&n.eggCap>0&&n.eggUsed<=n.eggCap?'蛋位 '+n.eggUsed+'/'+n.eggCap:''].filter(Boolean);
    const titles={road:r.auto===true?'路闪追踪 · 自动':'路闪追踪',nursery:n.enabled===true?'培育屋 · 托管中':'培育屋',berry:b.enabled>0?'果子管理 · 自动续吃':'果子管理'};
    return {titles,offlineLine,
      road:text(r.reason)|| (count(r.remaining) ? r.remaining.toLocaleString('en-US')+' 场 · '+(text(r.name)||'当前目标')+(etaHint?' · '+etaHint:'') : '查看候选'),
      legend,
      nursery:nurseryState.slice(0,2).join(' · ')||nursery,
      berry:text(b.reason)||(blocked?text(blocked.name)+'使用结果待核实，已暂停':'')||(scarce?text(scarce.name)+'库存 '+number(scarce.amount)+' · 无法续吃':'')||(count(b.enabled)&&count(b.active)?'生效 '+b.active+' · 自动 '+b.enabled:'查看库存'),
      routeIcon:count(r.remaining)&&count(r.id)&&r.id>0&&r.id<=999999?r.id:null
    };
  }
  function eventView(raw,now){
    if(!Array.isArray(raw)||!epoch(now))return [];
    const phases={'shield-sync':'护盾待同步',shield:'挑战护盾',spent:'等待全服破盾',capture:'可捕获阿尔宙斯',caught:'本期已捕获',secondWait:'等待后续护盾同步',secondSpent:'第二护盾今日次数已用完',secondShield:'后续护盾进行中',worldElite:'后续异色挑战',worldChroma:'可捕获后续异色',held:'暂不可挑战','sign-in':'登录后可挑战',
      sync:'首领待同步',choose:'选择本周对手',base:'需持有原形态',done:'本期已完成',challenge:'可挑战捕获',chroma:'可挑战异色',elite:'精英挑战'};
    const validPhases={fete200:['sync','eligible','done','locked'],arceus:['shield-sync','shield','spent','capture','caught','held','sign-in','secondWait','secondSpent','secondShield','worldElite','worldChroma'],mega:['sync','choose','base','done','challenge','chroma','elite']};
    const shown=new Set();
    return raw.slice(0,3).flatMap(e=>{
      if(!e||!Object.hasOwn(validPhases,e.kind)||!validPhases[e.kind].includes(e.phase)||shown.has(e.kind)||!epoch(e.until)||e.until<=now)return [];
      shown.add(e.kind);
      if(e.kind==='fete200'){
        const valid=count(e.ready)&&count(e.claimed)&&count(e.total)&&e.total>0&&e.ready+e.claimed<=e.total;
        const state=!valid?'unknown':e.ready?'todo':e.claimed===e.total?'done':'locked';
        const status=state==='todo'?e.ready+' 个地区可领奖':state==='done'?'全部地区已领取':state==='locked'?'通关更多地区后可领':'奖励资格待同步';
        return [{kind:e.kind,label:'20 万训练家庆典',boss:null,state,status,detail:[valid?'已领 '+e.claimed+'/'+e.total+' 个地区':'',localTime(e.until,true,'Asia/Shanghai')+' 结束（北京时间）'].filter(Boolean).join(' · ')}];
      }
      const label=e.kind==='arceus'?'阿尔宙斯':'传说超级团体战';
      const boss=count(e.boss)&&e.boss>0&&e.boss<=999999?e.boss:null;
      const typeLabels={normal:'一般',fire:'火',water:'水',electric:'电',grass:'草',ice:'冰',fighting:'格斗',poison:'毒',ground:'地面',flying:'飞行',psychic:'超能力',bug:'虫',rock:'岩石',ghost:'幽灵',dragon:'龙',dark:'恶',steel:'钢',fairy:'妖精'};
      const revealed=Array.isArray(e.types)?e.types.filter(t=>Object.hasOwn(typeLabels,t)).slice(0,3).map(t=>typeLabels[t]).join('/'):'';
      const name=e.kind==='mega'&&boss?root.PC_DATA?.[boss]?.n:'';
      const phase=e.kind==='arceus'&&(e.phase==='spent'&&e.remaining!==0||e.phase==='shield'&&(!count(e.remaining)||e.remaining===0))?'shield-sync':
        e.kind==='mega'&&(e.phase!=='choose'&&!boss||e.phase==='elite'&&!(count(e.step)&&e.step>=1&&e.step<=5))?'sync':e.phase;
      const status=phases[phase]+((phase==='shield'||phase==='secondShield'&&count(e.remaining))?' · 剩 '+number(e.remaining)+' 次':phase==='elite'?' '+e.step:'');
      const stage=e.kind==='arceus'?phase==='spent'?'今日护盾次数已用完':phase==='shield'||phase==='shield-sync'?'护盾阶段':phase==='capture'||phase==='caught'?'捕获阶段':'':'';
      // 一项限时活动计为一个待办，按当前原生阶段判定，而不是累计阶段数。
      // 护盾次数今日用尽不代表本期捕获完成；进入捕获阶段重新成为待办。
      const state=['caught','spent','secondSpent','done'].includes(phase)?'done':phase==='base'?'locked':
        ['capture','shield','challenge','chroma','elite','choose','secondShield','worldElite','worldChroma'].includes(phase)?'todo':'unknown';
      return [{kind:e.kind,label,boss,state,status,detail:[name,stage,revealed,localTime(e.until,true,'Asia/Shanghai')+(e.reset===true||e.kind==='arceus'&&!['capture','caught','held','secondWait','secondSpent','secondShield','worldElite','worldChroma'].includes(e.phase)?' 重置':' 结束')+'（北京时间）'].filter(Boolean).join(' · '),shiny:e.phase==='chroma'||e.phase==='worldChroma'}];
    });
  }
  const validMon=n=>count(n)&&n>=1&&n<=999999;
  const monName=id=>text(root.PCG_MON_VISUALS?.name?.(id))||text(root.PC_DATA?.[id]?.n)||(validMon(id)?'#'+id:'精灵待核实');
  const sourceNames=Object.freeze({road:'路闪',raid:'团体战',legend:'神兽',nursery:'孵化',trade:'交换',tower:'对战塔异色蛋',unknown:'来源待核实'});
  const sourceOf=key=>Object.hasOwn(sourceNames,key)?key:'unknown';
  // 始终采用北京时间日键；没有记录、没有图鉴基线时，均不猜零。
  const harvestCache=new WeakMap();
  function harvestView(raw,key) {
    const cached=raw&&typeof raw==='object'&&harvestCache.get(raw);if(cached?.key===key)return cached.value;
    const ok=!!key&&raw?.day===key&&raw.recorded===true&&count(raw.total);
    const safeEntry=e=>({speciesId:validMon(e?.speciesId)?e.speciesId:null,at:epoch(e?.at)?e.at:null,source:sourceOf(e?.source),newDex:typeof e?.newDex==='boolean'?e.newDex:null});
    const ordered=rows=>Array.isArray(rows)?rows.filter(e=>e&&typeof e==='object').map(safeEntry).sort((a,b)=>(b.at||0)-(a.at||0)):[];
    const formatSource=counts=>Object.entries(sourceNames).filter(([k])=>count(counts?.[k])&&counts[k]>0).map(([k,v])=>v+' '+counts[k]).join(' · ');
    const startKey=key?new Date(Date.parse(key+'T12:00:00Z')-6*86400000).toISOString().slice(0,10):null;
    const history=key&&raw?.day===key&&Array.isArray(raw.history)?raw.history.filter(h=>day(h?.day)&&h.day>=startKey&&h.day<=key&&count(h.total))
      .slice().sort((a,b)=>b.day.localeCompare(a.day)).slice(0,7).map(h=>({day:h.day,total:h.total,partial:h.partial===true,dex:h.dexKnown===true&&count(h.dexNew)?h.dexNew:null,sources:formatSource(h.bySource)})):[];
    const candidates=ok?ordered(raw.entries):[];
    const todayEntry=e=>validMon(e?.speciesId)&&e.at&&root.PCG_TODAY_ROAD_LEDGER.dateKey(e.at)===key;
    const entries=candidates.filter(todayEntry);
    const recent=ok&&raw.total>0?entries.slice(0,5):[];
    // Ledger entries are received individuals, unlike encounters, predictions or dex-only changes.
    const first=entries[0],latest=ok&&raw.total>0&&todayEntry(first)&&
      !candidates.some(e=>!todayEntry(e)||(e.at===first.at&&e.speciesId!==first.speciesId))?first:null;
    const value={latest,recorded:ok,partial:ok&&raw.partial===true,total:ok?raw.total:null,dex:ok&&raw.dexKnown===true&&count(raw.dexNew)?raw.dexNew:null,
      sources:ok?formatSource(raw.bySource):'',recent,entries,history};
    if(raw&&typeof raw==='object')harvestCache.set(raw,{key,value});return value;
  }
  const evolutionItems={'sachet':'香囊','whipped-dream':'泡沫奶油','link-cable':'连接绳','fire-stone':'火之石','water-stone':'水之石','thunder-stone':'雷之石','leaf-stone':'叶之石','moon-stone':'月之石','sun-stone':'日之石','shiny-stone':'光之石','dusk-stone':'暗之石','dawn-stone':'觉醒之石','ice-stone':'冰之石','metal-coat':'金属膜','king-rock':'王者之证','kings-rock':'王者之证','deep-sea-tooth':'深海之牙','deep-sea-scale':'深海鳞片','razor-claw':'锐利之爪','razor-fang':'锐利之牙','reaper-cloth':'灵界之布','up-grade':'升级数据','upgrade':'升级数据','dragon-scale':'龙之鳞片','prism-scale':'美丽鳞片','shed-shell':'美丽空壳','soothe-bell':'安抚之铃','dubious-disc':'可疑补丁','electirizer':'电力增幅器','magmarizer':'熔岩增幅器','protector':'护具','oval-stone':'浑圆之石'};
  function evolutionView(raw){
    const entries=Array.isArray(raw?.entries)?raw.entries.slice(0,3).filter(x=>x&&typeof x.uid==='string'&&/^[\w:-]{1,128}$/.test(x.uid)&&
      validMon(x.id)&&validMon(x.to)&&typeof x.bonus==='boolean'&&typeof x.ready==='boolean'&&['level','item','training'].includes(x.kind)&&(x.kind!=='training'&&x.ready||x.kind==='training'&&!x.ready&&x.bonus===true&&count(x.level)&&x.level>0&&count(x.required)&&x.required>x.level&&x.required<=100&&(x.when===null||['day','night'].includes(x.when))||x.kind==='item'&&/^[\w-]{1,64}$/.test(x.item)&&typeof x.buyable==='boolean')).map(x=>({...x,scope:raw.scope})): [];
    return {entries,partial:raw?.partial===true,verified:!!raw&&count(raw.count)&&count(raw.readyCount)&&raw.readyCount<=raw.count,count:count(raw?.count)&&raw.count>=entries.length?raw.count:null,readyCount:raw?.readyCount??null,trainingCount:count(raw?.trainingCount)?raw.trainingCount:0};
  }
  const alertTargets=new Set([...TASKS.map(([id])=>id),'eventhub','quick-road','quick-offline','quick-nursery','quick-berry']);
  function alertView(raw) {
    if(!Array.isArray(raw))return [];
    const seen=new Set();
    return raw.slice(0,50).filter(a=>a&&alertTargets.has(a.target)&&text(a.text)&&count(a.priority))
      .sort((a,b)=>a.priority-b.priority||(epoch(a.deadline)?a.deadline:Infinity)-(epoch(b.deadline)?b.deadline:Infinity))
      .filter(a=>{const key=JSON.stringify([a.target,text(a.id)||text(a.text)]);if(seen.has(key))return false;seen.add(key);return true;})
      .map(a=>({id:text(a.id),target:a.target,text:text(a.text),priority:a.priority,speciesId:validMon(a.speciesId)?a.speciesId:null}));
  }
  function groupRows(tasks,events) {
    const groups={active:[],sync:[],done:[],locked:[]};
    for(const r of [...events,...tasks]){
      const g=['todo','in-progress'].includes(r.state)?'active':r.state==='done'?'done':r.state==='locked'?'locked':'sync';
      groups[g].push(r.kind?'event-'+r.kind:r.id);
    }
    return groups;
  }
  function model(taskSnapshot, roadSnapshot, overview) {
    const data = taskSnapshot || {};
    const key = day(data.dayKey);
    // 游戏任务按巴黎游戏日，路闪按北京时间。不可用一个日期键过滤另一类数据。
    const reference = data.gameTime ?? data.generatedAt ?? (roadSnapshot?.road || roadSnapshot)?.coverageEnd;
    const roadKey = epoch(reference) ? root.PCG_TODAY_ROAD_LEDGER.dateKey(reference) : null;
    const rows = Array.isArray(data.tasks) ? data.tasks : [];
    const resetAt = epoch(data.resetAt) && data.resetZone === 'Europe/Paris' ? data.resetAt : null;
    const tasks = TASKS.map(([id, label]) => taskView(id, label, rows.find(r => r?.id === id), key, resetAt, !taskSnapshot));
    const events = key && root.PCG_TODAY_TASKS.dayKey(data.gameTime)===key ? eventView(overview?.legends?.events,data.gameTime) : [];
    const checklist = [...tasks,...events], total = checklist.length;
    const done = checklist.filter(t => t.state === 'done').length;
    const todo = checklist.filter(t => ['todo','in-progress'].includes(t.state)).length;
    const locked = checklist.filter(t => t.state === 'locked').length;
    const pending = total - done - todo - locked;
    const confirmed = total - pending;
    return {
      harvestDay:roadKey, day: key ? '巴黎游戏日 · ' + key : '巴黎游戏日 · 待同步',
      reset: resetAt ? '下次重置 ' + paris(resetAt, true) + '（巴黎）' : '重置时间待核实',
      resetShort: shortReset(resetAt, data, roadSnapshot, key),
      total, done, todo, locked, pending, confirmed,
      headline: done || pending === 0 ? done + ' / ' + total : '— / ' + total,
      summary: [...(confirmed ? ['待做 ' + todo] : []), '待同步 ' + pending, ...(locked ? ['未解锁 ' + locked] : [])].join(' · '),
      compactSummary: [todo ? '待做 ' + todo : '', pending ? '待同步 ' + pending : '', locked ? '未解锁 ' + locked : ''].filter(Boolean).join(' · ') || '今日全部完成',
      tasks, events, groups: groupRows(tasks,events), evolution:evolutionView(overview?.evolution), alerts: alertView(overview?.alerts), harvest: harvestView(overview?.harvest,roadKey), road: roadView(roadSnapshot, roadKey), quick: quickView(overview)
    };
  }
  const meterMarkup = (id, aria) => `<div class="pc-today-meter" id="pc-today-${id}-meter" hidden>
    <progress hidden id="pc-today-${id}-progress" ${aria}></progress><span id="pc-today-${id}-fill" aria-hidden="true"></span></div>`;
  // A single native button covers each navigable card. Other rows stay plain list items.
  const cardJump = (id, label) => `<button type="button" class="pc-today-card-jump" id="pc-today-${id}-jump" aria-label="打开${label}页面" aria-describedby="pc-today-${id}-status" hidden><span aria-hidden="true">›</span></button>`;
  const cardHead = (id, label, icon, event=false) => `<span class="pc-today-task-icon" id="pc-today-${id}-icon" aria-hidden="true">${icon}</span>
    <strong class="pc-today-card-title" id="pc-today-${id}-label">${label}</strong>
    <span class="pc-today-state" id="pc-today-${id}-${event?'badge':'status'}">读取中</span>`;
  const rowMarkup = ([id, label]) => `<li class="pc-today-task pc-today-card" id="pc-today-${id}" data-state="loading">
    ${cardHead(id,label,gameIcon(...TASK_ICONS[id]))}
    <div class="pc-today-task-value"><strong id="pc-today-${id}-value">—</strong><small id="pc-today-${id}-meaning"></small></div>
    <p class="pc-today-task-hint" id="pc-today-${id}-hint" hidden></p>
    ${cardJump(id,label)}
  </li>`;
  const eventMarkup = (kind, label) => {
    const id='event-'+kind;
    return `<li class="pc-today-task pc-today-card" id="pc-today-${id}" hidden>
      ${cardHead(id,'','',true)}
      <strong class="pc-today-phase" id="pc-today-${id}-status"></strong>
      <p class="pc-today-task-hint" id="pc-today-${id}-detail"></p>${cardJump(id,label)}
    </li>`;
  };
  // 不请求头像文件；复用当前账号侧栏已加载的静态像素图，使用本地画布显示。
  const leader = `<div id="pc-today-leader" class="pc-today-leader" role="img" aria-label="当前游戏账号头像">
    <span id="pc-today-avatar-placeholder" aria-hidden="true">R</span><canvas id="pc-today-avatar-canvas" width="80" height="80" hidden aria-hidden="true"></canvas>
  </div>`;
  const spriteName = /^[A-Za-z0-9_-]{1,80}$/;
  function bindAvatar(get) {
    const canvas = get('avatar-canvas'), placeholder = get('avatar-placeholder');
    let shown = null;
    function clear() {
      if (canvas) {
        if (shown) { try { canvas.getContext('2d')?.clearRect(0, 0, 80, 80); } catch {} }
        canvas.hidden = true;
      }
      if (placeholder) placeholder.hidden = false;
      shown = null;
    }
    function update(value) {
      try {
        if (!canvas || !placeholder || typeof value?.scope !== 'string' || !value.scope ||
          typeof value.sprite !== 'string' || !spriteName.test(value.sprite)) { clear(); return; }
        if (shown && (shown.scope !== value.scope || shown.sprite !== value.sprite)) clear();
        const img = root.document?.querySelector?.('#trainer-btn .side-av .tr-win img');
        const raw = img?.currentSrc || img?.src;
        // 原生侧栏可能重绘同一账号头像。暂未加载不代表头像改变，保留已核实的画布。
        if(!root.location?.origin){clear();return;}
        if(!img||typeof raw!=='string'||!raw){if(!shown)clear();return;}
        const url = new URL(raw, root.location.href || root.location.origin + '/');
        const match = /^\/assets\/trainers\/still\/([A-Za-z0-9_-]{1,80})\.png$/.exec(url.pathname);
        if (url.origin !== root.location.origin || url.username || url.password || url.hash ||
          (url.search && !/^\?v=\d{1,12}$/.test(url.search)) || match?.[1] !== value.sprite) { clear(); return; }
        if(!img.complete||!Number.isSafeInteger(img.naturalWidth)||img.naturalWidth<1||
          !Number.isSafeInteger(img.naturalHeight)||img.naturalHeight<1){if(!shown)clear();return;}
        if (shown && shown.url === url.href && shown.width === img.naturalWidth && shown.height === img.naturalHeight) return;
        clear();
        const ctx = canvas.getContext?.('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, 80, 80);
        ctx.imageSmoothingEnabled = false;
        const scale = 80 / Math.max(img.naturalWidth, img.naturalHeight);
        const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
        ctx.drawImage(img, Math.floor((80 - w) / 2), Math.floor((80 - h) / 2), w, h);
        shown = { scope: value.scope, sprite: value.sprite, img, url: url.href, width: img.naturalWidth, height: img.naturalHeight };
        canvas.hidden = false; placeholder.hidden = true;
      } catch { clear(); }
    }
    return update;
  }
  const markup = `  <aside id="pc-today-alerts" class="pc-today-alerts" aria-label="优先提醒" hidden>
    <button id="pc-today-alert-first" type="button" class="pc-today-alert-link"><span id="pc-today-alert-icon" class="pc-today-alert-icon" aria-hidden="true" hidden></span><span id="pc-today-alert-text"></span></button>

  </aside>
<section class="pc-today-summary" aria-labelledby="pc-today-title">
    ${leader}
    <div class="pc-today-brief">
      <div class="pc-today-heading"><h2 id="pc-today-title">今日行动</h2><span id="pc-today-reset-short">重置待核实</span></div>
      <div class="pc-today-overview"><strong id="pc-today-headline" aria-live="polite">— / 6</strong><small>已完成</small><span id="pc-today-summary">等待读取任务</span></div>
      ${meterMarkup('total', 'max="6" aria-label="今日已完成任务数"')}
    </div>
  </section>
  <p class="pc-today-nav-note" id="pc-today-nav-note" role="status" hidden></p>
  <section class="pc-today-checklist" aria-labelledby="pc-today-check-title">
    <h2 id="pc-today-check-title" class="pc-today-subhead">今日待办</h2>
    <aside id="pc-today-evolution" class="pc-today-alerts" aria-label="可进化补图鉴" hidden>
      <button id="pc-today-evolution-first" type="button" class="pc-today-alert-link"><span id="pc-today-evolution-icon" class="pc-today-alert-icon" aria-hidden="true"></span><span id="pc-today-evolution-text"></span></button>
      <div id="pc-today-evolution-extra" hidden><button id="pc-today-evolution-next" type="button" class="pc-today-chip">下一种</button></div>
    </aside>
    <p id="pc-today-idle" class="pc-today-quiet" hidden></p>
    <ul class="pc-today-tasks" id="pc-today-group-active" aria-label="待处理任务">${eventMarkup('arceus','阿尔宙斯活动')}${eventMarkup('mega','传说超级团体战活动')}${eventMarkup('fete200','20 万训练家庆典')}${TASKS.map(rowMarkup).join('')}</ul>
    <div class="pc-today-chips" role="group" aria-label="其他任务分组">${FOLDS.map(([id,label])=>`<button type="button" class="pc-today-chip" id="pc-today-summary-${id}" aria-expanded="false" aria-controls="pc-today-fold-${id}" hidden>${label}</button>`).join('')}</div>
    ${FOLDS.map(([id,label])=>`<section class="pc-today-expanded-group" id="pc-today-fold-${id}" aria-labelledby="pc-today-summary-${id}" hidden><h3>${label}</h3><ul class="pc-today-tasks" id="pc-today-group-${id}"></ul></section>`).join('')}
  </section>
  <h2 class="pc-today-subhead">常用功能</h2>
  <section class="pc-today-quick-grid" aria-label="火箭队快捷与神兽状态">${QUICK.map(([id,label,icon,key],i)=>`
    <button type="button" class="pc-today-quick" id="pc-today-quick-${id}" aria-label="打开${label}">
      <span class="pc-today-quick-icon" ${id==='road'?'id="pc-today-quick-road-icon"':''} aria-hidden="true">${gameIcon(key,icon)}</span><span><strong id="pc-today-quick-${id}-label">${label}</strong><small id="pc-today-quick-${id}-status">查看</small></span><span class="pc-today-arrow" aria-hidden="true">›</span>
    </button>${i===0?`<button type="button" class="pc-today-quick pc-today-legend-card" id="pc-today-legend-card" aria-label="查看神兽抓捕">
      <span class="pc-today-quick-icon" aria-hidden="true">${gameIcon('offline','◇')}</span>
      <span><strong>当前可抓神兽</strong><span class="pc-today-legend-metrics" id="pc-today-legend-metrics"><span>普通 <b id="pc-today-legend-normal">—</b></span><span>异色 <b id="pc-today-legend-chroma">—</b></span></span><small id="pc-today-legend-status">普通、异色待同步</small></span><span class="pc-today-arrow" aria-hidden="true">›</span>
    </button>`:''}`).join('')}</section>
  <div class="pc-launch" role="group" aria-label="养成、排行与图鉴快捷入口">
    ${TOOLS.map(([id,label,fallback])=>`<button type="button" id="pc-today-tool-${id}"><span aria-hidden="true">${gameIcon(id,fallback)}</span>${label}</button>`).join('')}
  </div>
  <section class="pc-today-harvest" aria-label="今日闪光收获">
    <details id="pc-today-harvest-details"><summary><strong>✦ 今日闪光收获</strong><b id="pc-today-harvest-total">等待记录</b></summary>
      <div class="pc-harvest-nav"><button type="button" data-report="today" aria-pressed="true">今天</button><button type="button" data-report="history">近七天</button><button type="button" data-report="road-log">路闪分析</button></div>
      <div id="pc-today-report-today">
      <div class="pc-today-filters"><label>来源 <select id="pc-today-harvest-source"><option value="">全部</option>${Object.entries(sourceNames).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select></label>
        <label>图鉴 <select id="pc-today-harvest-dex-filter"><option value="">全部</option><option value="new">仅新增图鉴</option></select></label></div>
      <ol class="pc-today-entries" id="pc-today-harvest-entries"></ol>
      <p id="pc-today-harvest-empty">等待记录</p>
      <div id="pc-today-harvest-pager" class="pc-today-filters" hidden><button type="button" id="pc-today-harvest-prev">上一页</button><span id="pc-today-harvest-page"></span><button type="button" id="pc-today-harvest-next">下一页</button></div>
    <p id="pc-today-harvest-sources" hidden></p>
    </div><div id="pc-today-history" hidden><ul id="pc-today-history-list"></ul></div>
  <div hidden id="pc-today-road-log" class="pc-today-road">
    <div class="pc-today-heading"><span class="pc-today-state" id="pc-today-road-status" data-quality="unknown">等待记录</span></div>
    <div class="pc-today-road-metrics"><div data-kind="met"><small>遇到闪光</small><span class="pc-road-stat-value"><strong id="pc-today-road-met">—</strong><span class="pc-road-stat-unit">只</span></span></div><div data-kind="caught"><small>成功捕获</small><span class="pc-road-stat-value"><strong id="pc-today-road-caught">—</strong><span class="pc-road-stat-unit">只</span></span></div></div>
    <p id="pc-today-road-coverage">暂未记录到有效数据（北京时间）</p>
    <p id="pc-today-road-missed">错过已选目标：待核实</p>
    <strong>路闪观察范围</strong><p id="pc-today-road-coverage-full">尚未建立可信观察基线，暂不显示数值。</p>
    <p id="pc-today-road-note">脱球、转糖及错过暂未独立统计，不能以遇闪减捕获推算脱球。</p>
    <div id="pc-today-road-gaps" hidden><strong id="pc-today-road-gap-summary">观察缺口</strong><p id="pc-today-road-gap-details"></p></div>
    <p>路闪观察按北京时间计算，收获按实际获得的个体去重。两种统计口径不同，差额不代表漏捕或逃跑。</p>
  </div>
    </details>
    <div id="pc-today-harvest-recent" class="pc-today-recent" hidden>${Array.from({length:5},(_,i)=>`<span role="img" id="pc-today-gain-${i}" hidden></span>`).join('')}<small id="pc-today-harvest-extra" hidden></small></div>
    <p id="pc-today-harvest-dex" title="新登记图鉴含进化，仅统计已核实的新增登记，不等于新获得个体数"></p>
  </section>
  <details id="pc-today-sources" class="pc-today-more"><summary>详情 · 数据来源与统计口径</summary>
    <p><span id="pc-today-day">巴黎游戏日 · 待同步</span> · <span id="pc-today-reset">重置时间待核实</span></p>
    <ul>${TASKS.map(([id,label]) => `<li><strong>${label}</strong><p id="pc-today-${id}-meta">来源待核实</p><p id="pc-today-${id}-detail" hidden></p></li>`).join('')}</ul>
    <p>待同步并非零次。神兽每15秒核实当前原生开放且未完成的普通/异色入口，不是理论捕获数或胜率；≥ 表示已核实的最低数量。限时活动按当前阶段计入今日待办；护盾次数用尽计为完成，进入捕获阶段重新待办。日常任务仅显示已读到的游戏数据，不会自动开始、领奖或交换。</p>
    <p id="pc-today-evolution-proof">进化资格待核实</p>
    <p id="pc-today-harvest-coverage">闪光收获按北京时间统计，等待有效记录。</p>
    <p class="pc-today-footnote">任务仅展示实时游戏证据；路闪计数仅保存于本机当前账号观察记录。</p>
  </details>
  `;
  const bound = new WeakMap();
  function bind(host, options={}) {
    const panel = host?.querySelector?.('#pc-today-panel') || root.document?.getElementById?.('pc-today-panel');
    if (!panel) return { render() {}, avatar() {}, setNavigation(){} };
    if (bound.has(panel)) {const existing=bound.get(panel);if(options&&typeof options.navigate==='function')existing.setNavigation(options);return existing;}
    panel.innerHTML = markup;
    // Static controls survive grouping; do not rerun dozens of DOM selectors on each pulse.
    const staticNodes=new Map();
    const get=id=>{if(!staticNodes.has(id))staticNodes.set(id,panel.querySelector?.('#pc-today-'+id)||root.document?.getElementById?.('pc-today-'+id));return staticNodes.get(id);};
    const avatar = bindAvatar(get), meters=new Map(), previousTasks=new Map(), icons=new Map([['raid-icon',null],['quick-road-icon',null]]);
    let lastContext=null, lastModel=null, navigator=options;
    function canNavigate(action) {
      try {return typeof navigator.navigate==='function'&&navigator.canNavigate?.(action)!==false;}catch{return false;}
    }
    function setNavigation(options) { navigator=options||{}; }
    function jump(action, allowed) {
      if (!allowed()||!canNavigate(action)){set('nav-note','当前数据或页面还未就绪，请同步后再试');visible('nav-note',true);return;}
      let result=false;
      try {result=navigator.navigate(action)===true;}catch{}
      set('nav-note',result?'':'当前操作尚未完成或页面未就绪，请稍后再试');visible('nav-note',!result);
    }
    for(const [id] of TASKS){const button=get(id+'-jump');if(button)button.onclick=()=>jump(id,()=>!!lastModel?.tasks.find(t=>t.id===id)?.action);}
    for(const [id] of TOOLS){const button=get('tool-'+id);if(button)button.onclick=()=>jump('quick-'+id,()=>true);}
    for(const [id] of QUICK){const button=get('quick-'+id);if(button)button.onclick=()=>jump('quick-'+id,()=>true);}
    const legendButton=get('legend-card');if(legendButton)legendButton.onclick=()=>jump('quick-offline',()=>true);
    for(const kind of ['arceus','mega','fete200']){const button=get('event-'+kind+'-jump');if(button)button.onclick=()=>jump('eventhub',()=>!!lastModel?.events.some(e=>e.kind===kind));}
    function icon(id,species,fallback='',shiny=true) {
      const el=get(id),key=species?species+':'+shiny:species;if(!el||icons.get(id)===key)return;
      icons.set(id,key);
      patch(el,species?root.PCG_MON_VISUALS?.thumb?.(species,shiny,true)||fallback:fallback);

    }
    const set = (id, value) => { const el = get(id); if (el && el.textContent !== value) el.textContent = value; };
    const visible = (id, show) => { const el = get(id); if (el && el.hidden !== !show) el.hidden = !show; };
    const meter = (id, data, context) => {
      const el = get(id);
      if (!el) return;
      const row=id.replace(/-progress$/,''),wrap=get(row+'-meter'),fill=get(row+'-fill');
      visible(id, !!data);visible(row+'-meter',!!data);
      if (!data) { el.removeAttribute?.('value');meters.delete(id);if(wrap?.dataset)wrap.dataset.motion='none';if(fill?.style)fill.style.width='0%';return; }
      if (el.max !== data.limit) el.max = data.limit;
      const amount = Math.min(data.value, data.limit), prior=meters.get(id);
      if (el.value !== amount) el.value = amount;
      if(!prior||prior.amount!==amount||prior.limit!==data.limit||prior.context!==context){
        const advance=!!context&&prior?.context===context&&prior.limit===data.limit&&amount>prior.amount;
        if(wrap?.dataset)wrap.dataset.motion=advance?'advance':'none';
        if(fill?.style)fill.style.width=(amount/data.limit*100)+'%';
        meters.set(id,{amount,limit:data.limit,context});
      }
    };
    const doc=panel.ownerDocument||root.document;
    let alertSig=null,heldFocus=false;
    function renderAlerts(rows){
      const first=rows.find(row=>row.priority===2)||rows[0],sig=JSON.stringify([first?.target,first?.text,first?.speciesId,first&&canNavigate(first.target)]);
      if(sig===alertSig)return;
      alertSig=sig;visible('alerts',!!first);
      const primary=get('alert-first');
      if(primary){icon('alert-icon',first?.speciesId);visible('alert-icon',!!first?.speciesId);set('alert-text',first?first.text+'　›':'');primary.disabled=!first||!canNavigate(first.target);
        primary.onclick=()=>first&&jump(first.target,()=>lastModel?.alerts.some(row=>row.target===first.target&&row.text===first.text));}
    }
    let evoIndex=0,evoSignature=null;
    function renderEvolution(value){
      const rows=value?.entries||[],sig=JSON.stringify(rows);
      if(sig!==evoSignature){evoIndex=0;evoSignature=sig;}
      const e=rows[evoIndex];set('evolution-proof',value?.partial?'已核实的普通等级/自有进化石进化 '+value.readyCount+' 种'+(value.trainingCount?' · 待培养 '+value.trainingCount+' 种':'')+' · 其他条件待核实':value?.verified?'可立即进化 '+value.readyCount+' 种 · 缺道具 '+(Math.max(0,value.count-value.readyCount-value.trainingCount))+' 种'+(value.trainingCount?' · 待培养 '+value.trainingCount+' 种':'')+'（未确认的特殊条件不计入）':'进化资格待核实 · 未显示未经核实的即时进化机会');visible('evolution',!!e);visible('evolution-extra',rows.length>1);
      if(!e)return;
      icon('evolution-icon',e.to);

      const item=evolutionItems[e.item]||'所需道具';
      const hint=e.kind==='training'?'去培养 · ':e.ready?(e.bonus?'查看进化 · 可补加成 · ':'查看进化 · 可补图鉴 · '):(e.buyable?'可购买'+item+'后进化 · ':'缺少'+item+' · 获取后进化 · ');
      set('evolution-text',hint+monName(e.id)+(e.kind==='training'?' Lv.'+e.level+'→'+e.required+(e.when?' · '+(e.when==='night'?'夜间':'白天'):''):'')+' → '+monName(e.to)+(value.count>1?' · '+(evoIndex+1)+'/'+rows.length+(value.count>rows.length?'（共'+value.count+'种，图鉴查看全部）':''):'')+'　›');
      const primary=get('evolution-first');if(primary){primary.disabled=typeof navigator.openEvolution!=='function';primary.onclick=()=>{
        const fresh=lastModel?.evolution?.entries?.find(x=>x.uid===e.uid&&x.to===e.to&&x.scope===e.scope);
        let result=null;if(fresh)try{result=navigator.openEvolution?.(fresh);}catch{}
        set('nav-note',result?.ok?'':text(result?.reason)||'进化条件或个体已变化，请稍后重试');visible('nav-note',result?.ok!==true);
      };}
      const next=get('evolution-next');if(next)next.onclick=()=>{evoIndex=(evoIndex+1)%rows.length;renderEvolution(value);};
    }
    let harvestPage=0,gainsKey=null,harvestContext=null;
    const gainSource=get('harvest-source'),dexFilter=get('harvest-dex-filter'),gainDetails=get('harvest-details');
    function plainList(id,rows){
      const el=get(id);if(!el?.replaceChildren||!doc?.createElement)return;
      const frag=doc.createDocumentFragment();
      for(const row of rows){const li=doc.createElement('li');li.textContent=row;frag.appendChild(li);}
      el.replaceChildren(frag);
    }
    let report='today';
    const tabs=gainDetails?.querySelectorAll?.('[data-report]')||[];
    function selectReport(key){
      report=key;
      for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.report===key));
      visible('report-today',key==='today');
      for(const id of ['history','road-log']){
        const el=get(id);if(!el)continue;
        el.hidden=key!==id;
      }
      if(lastModel)renderGains(lastModel.harvest);
    }
    for(const tab of tabs)tab.onclick=()=>selectReport(tab.dataset.report);
    function renderGains(v) {
      set('harvest-total',!v.recorded||v.partial&&v.total===0&&v.dex===null?'等待记录':v.partial?'已记录 '+number(v.total)+' 只':'共 '+number(v.total)+' 只');
      set('harvest-sources',v.sources);visible('harvest-sources',!!v.sources);
      set('harvest-dex','新增异色图鉴 '+(v.dex===null?'待核实':'+'+number(v.dex)));
      set('harvest-coverage',!v.recorded?'闪光收获按北京时间统计，等待有效记录。':v.partial?'闪光收获按北京时间统计；记录不完整，已记录数量可能低于实际收获。':'闪光收获按北京时间统计，仅计入本机已确认取得的异色个体。');
      const recent=v.recent;
      visible('harvest-recent',recent.length>0);
      for(let i=0;i<5;i++){const e=recent[i],id='gain-'+i,node=get(id);
        visible(id,!!e);if(!e)continue;
        icon(id,e.speciesId, '✦');if(node){node.title=monName(e.speciesId)+' · '+sourceNames[e.source];node.setAttribute?.('aria-label',node.title);if(node.dataset)node.dataset.latest=String(i===0&&!!v.latest);}
      }
      set('harvest-extra','+'+Math.max(0,(v.total||0)-v.recent.length));visible('harvest-extra',v.recent.length>0&&v.total>v.recent.length);

      const open=gainDetails?.open,historyOpen=!!open&&report==='history';
      const source=gainSource?.value||'',onlyNew=dexFilter?.value==='new';
      const filtered=open&&report==='today'?v.entries.filter(e=>(!source||source===e.source)&&(!onlyNew||e.newDex===true)):[];
      const pageCount=Math.ceil(filtered.length/12);harvestPage=Math.min(harvestPage,Math.max(0,pageCount-1));
      const slice=filtered.slice(harvestPage*12,harvestPage*12+12);
      const key=JSON.stringify([slice,historyOpen?v.history:[],source,onlyNew,harvestPage,open,historyOpen]);
      if(gainsKey!==key){
        gainsKey=key;
        plainList('harvest-entries',slice.map(e=>[beijing(e.at)||'时间待核实',monName(e.speciesId),sourceNames[e.source],e.newDex===true?'新图鉴':e.newDex===null?'图鉴待核实':'已收录'].join(' · ')));
        plainList('history-list',historyOpen&&!v.history.length?['暂无可信记录']:historyOpen?v.history.map(h=>h.day.slice(5)+'　'+(h.partial?'已记录 ':'')+h.total+' 只 · '+(h.dex===null?'图鉴待核实':'新图鉴 +'+h.dex)+(h.sources?' · '+h.sources:'')):[]);
      }
      set('harvest-empty',!v.recorded?'等待记录':v.total===0?'观察期间暂无确认收获':'没有符合条件的记录');visible('harvest-empty',!filtered.length);
      visible('harvest-pager',pageCount>1);set('harvest-page',(harvestPage+1)+' / '+pageCount);
      const prev=get('harvest-prev'),next=get('harvest-next');if(prev)prev.disabled=harvestPage<=0;if(next)next.disabled=harvestPage+1>=pageCount;
    }
    for(const el of [gainSource,dexFilter])if(el)el.onchange=()=>{harvestPage=0;if(lastModel)renderGains(lastModel.harvest);};
    for(const [name,step] of [['prev',-1],['next',1]]){const btn=get('harvest-'+name);if(btn)btn.onclick=()=>{if(btn.disabled||!lastModel)return;harvestPage+=step;renderGains(lastModel.harvest);};}
    for(const d of [gainDetails])if(d)d.ontoggle=()=>{if(lastModel)renderGains(lastModel.harvest);};
    const expanded=new Set();
    function showGroup(key,show) {
      visible('fold-'+key,show);
      const btn=get('summary-'+key),flag=String(show);
      if(btn?.getAttribute?.('aria-expanded')!==flag)btn?.setAttribute?.('aria-expanded',flag);
    }
    for(const [key] of FOLDS){
      const btn=get('summary-'+key);
      if(btn)btn.onclick=()=>{
        if(!lastModel?.groups[key]?.length)return;
        if(expanded.has(key))expanded.delete(key);else expanded.add(key);
        showGroup(key,expanded.has(key));
      };
    }
    function arrange(groups){
      const active=doc?.activeElement;
      for(const [key,ids] of Object.entries(groups)){
        const list=get('group-'+key);
        if(list?.insertBefore){
          ids.forEach((id,i)=>{const row=get(id);if(!row||list.children[i]===row)return;
            if(row.contains(active)){heldFocus=true;return;} // finish this keyboard interaction before moving its row
            list.insertBefore(row,list.children[i]||null);
          });
        }
        if(key==='active')continue;
        const fold=get('fold-'+key),btn=get('summary-'+key);
        const focused=!!active&&(fold?.contains?.(active)||active===btn);
        if(!ids.length&&!focused)expanded.delete(key);
        if(!ids.length&&focused)heldFocus=true;
        visible('summary-'+key,ids.length>0||focused);
        showGroup(key,expanded.has(key)&&(ids.length>0||focused));
        set('summary-'+key,({done:'已完成',locked:'未解锁',sync:'待同步'}[key])+' '+ids.length);
      }
    }
    function render(taskSnapshot, roadSnapshot, overview=null, scope=null, prepared=null) {
      const v = prepared||model(taskSnapshot, roadSnapshot, overview), key=day(taskSnapshot?.dayKey), context=key?JSON.stringify([scope,key]):null;
      if(context!==lastContext){lastContext=context;harvestPage=0;expanded.clear();previousTasks.clear();meters.clear();}
      const gainContext=JSON.stringify([scope,v.harvestDay]);
      const gainChanged=gainContext!==harvestContext;if(gainChanged){harvestContext=gainContext;harvestPage=0;gainsKey=null;}
      lastModel=v;
      if(gainChanged){if(gainSource)gainSource.value='';if(dexFilter)dexFilter.value='';selectReport('today');}
      set('day', v.day); set('reset', v.reset); set('reset-short', v.resetShort);
      set('headline', v.headline); set('summary', v.compactSummary);
      meter('total-progress', v.confirmed > 0 ? { value: v.done, limit: v.total } : null,v.tasks.every(t=>t.realtime)?context:null);
      for (const t of v.tasks) {
        const el = get(t.id);
        if (el?.dataset && el.dataset.state !== t.state) el.dataset.state = t.state;
        if(el?.dataset){
          const prior=previousTasks.get(t.id);
          if(context&&prior?.realtime&&t.realtime&&['todo','in-progress'].includes(prior.state)&&t.state==='done')el.dataset.completePulse='true';
          else if((!prior||t.state!=='done')&&el.dataset.completePulse!=='false')el.dataset.completePulse='false';
          previousTasks.set(t.id,{state:t.state,realtime:t.realtime});
        }
        const go=!!t.action&&canNavigate(t.id);
        const jumpEl=get(t.id+'-jump'),retain=!!jumpEl&&jumpEl===doc?.activeElement&&!go;
        if(jumpEl)jumpEl.title=[t.label,t.value,t.cardHint,t.meaning].filter(Boolean).join(' · ');
        if(retain)heldFocus=true;visible(t.id+'-jump',go||retain);
        if(t.id==='raid')icon('raid-icon',t.bossId,gameIcon(...TASK_ICONS.raid));
        const title=get(t.id+'-label');if(title)title.title=t.label;
        set(t.id + '-status', t.id === 'gifts' && t.state === 'done' ? '暂无待办' : states[t.state]); set(t.id + '-value', t.value); set(t.id + '-meaning', t.meaning);
        visible(t.id + '-meaning', !!t.meaning);

        const tip=get(t.id+'-hint');
        if(tip)tip.title=t.cardHint||t.hint||'';
        set(t.id + '-hint',t.cardHint||t.hint); visible(t.id + '-hint',!!t.cardHint);
        set(t.id + '-meta', [t.meta, t.hint, count(t.remaining)?'可交换余量 '+t.remaining+' 次':''].filter(Boolean).join(' · '));
        set(t.id + '-detail', t.detail); visible(t.id + '-detail', !!t.detail);
      }

      for(const kind of ['arceus','mega','fete200']){
        const row=v.events.find(e=>e.kind===kind),id='event-'+kind;visible(id,!!row);
        const el=get(id);if(el?.dataset && el.dataset.state!==(row?.state||'unknown'))el.dataset.state=row?.state||'unknown';
        const eventJump=get(id+'-jump');if(eventJump)eventJump.title=row?[row.label,row.status,row.detail].filter(Boolean).join(' · '):'';
        visible(id+'-jump',!!row&&canNavigate('eventhub'));set(id+'-badge',row?states[row.state]:'');
        set(id+'-label',row?.label||'');set(id+'-status',row?.status||'');set(id+'-detail',row?.detail||'');
        icon(id+'-icon',row?.boss||null,gameIcon('raid','✦'),row?.shiny===true);
      }
      arrange(v.groups); renderAlerts(v.alerts);renderEvolution(v.evolution);renderGains(v.harvest);
      const noActions=!v.todo&&v.done!==v.total;
      set('idle',noActions?'暂无可操作任务':'');visible('idle',noActions);
      set('road-status', v.road.status); const roadStatus=get('road-status');if(roadStatus?.dataset)roadStatus.dataset.quality=v.road.quality; set('road-met', v.road.encounters); set('road-caught', v.road.caught);
      set('road-coverage', v.road.compactCoverage); set('road-coverage-full', v.road.coverage);
      set('road-gap-summary', '观察缺口 · ' + v.road.gapCount + ' 段');
      set('road-gap-details', v.road.gapDetails); visible('road-gaps', !!v.road.gapCount);
      set('road-missed', '错过已选目标 '+(v.road.missedKnown?v.road.missed+' 只':'待核实')+'（不计入实际遇闪）'); visible('road-missed', true);
      for(const [id] of QUICK){set('quick-'+id+'-label',v.quick.titles[id]);set('quick-'+id+'-status',v.quick[id]);const button=get('quick-'+id);if(button)button.disabled=!canNavigate('quick-'+id);}
      set('legend-normal',v.quick.legend.normal);set('legend-chroma',v.quick.legend.chroma);set('legend-status',v.quick.offlineLine||v.quick.legend.status);
      visible('legend-metrics',!v.quick.offlineLine);visible('legend-status',!!(v.quick.offlineLine||v.quick.legend.status));const legendCard=get('legend-card');if(legendCard){legendCard.disabled=!canNavigate('quick-offline');if(legendCard.dataset)legendCard.dataset.quality=v.quick.legend.quality;}
      icon('quick-road-icon',v.quick.routeIcon,gameIcon('road','✦'));
      set('road-note', '脱球、转糖' + (v.road.missedKnown ? '' : '及错过') + '暂未独立统计，不能以遇闪减捕获推算脱球。');
      return v;
    }
    panel.addEventListener?.('focusout',()=>{
      if(!heldFocus||!lastModel)return;
      queueMicrotask(()=>{heldFocus=false;if(!lastModel)return;
        for(const t of lastModel.tasks){const btn=get(t.id+'-jump');if(btn!==doc?.activeElement)visible(t.id+'-jump',!!t.action&&canNavigate(t.id));}
        arrange(lastModel.groups);
      });
    });
    const api = { render, avatar, setNavigation };
    bound.set(panel, api);
    render(null, null);
    return api;
  }
  root.PCG_TODAY_UI = { bind, model, markup };
})(typeof window !== 'undefined' ? window : globalThis);
