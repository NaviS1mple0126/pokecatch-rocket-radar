// 回合边界与取消编号只属于插件，不修改真实战斗或计数。
(function (root) {
  'use strict';
  function round(track, save, base) {
    if (!track || base <= track.K) return 'active';
    const adv = save.adv || {}, battle = adv.battle;
    // capture 是长期捕获偏好，不是捕获中标记，不能阻塞下一轮。
    if (adv.event || adv.zone || adv.league || adv.pending || adv.reward) return 'settling';
    if (battle && (!Number.isInteger(battle.wk) || battle.wk <= track.K)) return 'settling';
    return 'ended';
  }
  function source(track, save, base) {
    if (!track || !save || !Number.isSafeInteger(base) || root.PCG_BERRIES.scope(save) !== track.scope || base < track.lastBase) return false;
    const origin = track.origin, adv = save.adv || {};
    if (!origin) return true;
    if (base < origin.base || Number.isSafeInteger(origin.accountRevision) &&
      Number.isSafeInteger(save.accountRevision) && origin.accountRevision !== save.accountRevision) return false;
    if (Number.isInteger(origin.runs) && Number.isInteger(adv.runs) && adv.runs < origin.runs) return false;
    // 原生 Bs 从已解锁的循环章节按索引升序环绕。轮询漏掉多个完整循环时，
    // 只在已验证的同区普通循环序列、真实 runs 与 K 共同吻合时接受。
    const delta=adv.runs-origin.runs;
    if(Number.isSafeInteger(origin.runs)&&Number.isSafeInteger(adv.runs)&&delta>1){
      const data=root.PC_ENCOUNTER_DATA.chapters,old=data[origin.chapter];
      const loops=Array.isArray(origin.loops)?[...origin.loops].sort((x,y)=>x-y):[];
      const current=Array.isArray(adv.loops)?[...adv.loops].sort((x,y)=>x-y):[];
      if(!old||old.league||origin.special||adv.event||adv.zone||adv.league||adv.tower||
        origin.loopsKnown===false||adv.loopKindsKnown===false||!loops.length||new Set(loops).size!==loops.length||
        loops.some(ch=>!Number.isSafeInteger(ch)||ch<0||ch>(adv.unlocked??-1)||!data[ch]||data[ch].league||data[ch].region!==old.region)||
        JSON.stringify(loops)!==JSON.stringify(current)||!Number.isInteger(origin.length)||origin.length<1||
        !Number.isInteger(origin.node)||origin.node<0||origin.node>=origin.length||
        !Number.isInteger(adv.node)||adv.node<0||adv.node>=(adv.nodes?.length||0)||base<=origin.base)return false;
      const first=loops.findIndex(ch=>ch>origin.chapter),at=first<0?0:first;
      return adv.chapter===loops[(at+(delta-1)%loops.length)%loops.length];
    }
    if (adv.chapter === origin.chapter) {
      if (!Number.isInteger(origin.runs) || !Number.isInteger(adv.runs) || adv.runs === origin.runs)
        return (adv.node ?? 0) >= origin.node;
      return adv.runs === origin.runs + 1&&!origin.special&&!adv.event&&!adv.zone&&!adv.league&&!adv.tower;
    }
    // 原生完成章会增加 runs，手动 setChapter 不增加；不能要求轮询恰好命中最后节点。
    if (!Number.isInteger(origin.runs) || adv.runs !== origin.runs + 1 ||
      !Number.isInteger(origin.length) || origin.length < 1 || origin.special ||
      !Number.isInteger(origin.node) || origin.node < 0 || origin.node >= origin.length ||
      !Array.isArray(adv.nodes) || !Number.isInteger(adv.node) || adv.node < 0 || adv.node >= adv.nodes.length ||
      adv.event || adv.zone || adv.league || adv.tower) return false;
    const data = root.PC_ENCOUNTER_DATA, old = data.chapters[origin.chapter];
    if (!old || old.league) return false;
    const loops = (origin.loops || []).filter(ch => Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1)).sort((a, b) => a - b);
    const currentLoops = (adv.loops || []).filter(ch => Number.isInteger(ch) && ch >= 0 && ch <= (adv.unlocked ?? -1)).sort((a, b) => a - b);
    if (JSON.stringify(loops) !== JSON.stringify(currentLoops)) return false;
    const next = loops.length ? loops.find(ch => ch > origin.chapter) ?? loops[0]
      : origin.chapter + 1 <= (adv.unlocked ?? -1) ? origin.chapter + 1 : origin.chapter;
    return adv.chapter === next && data.chapters[next]?.region === old.region;
  }
  function anchor(save, base = save.wildN) {
    const a = save.adv || {};
    return { chapter: a.chapter, node: a.node ?? 0, runs: a.runs, base,
      accountRevision:save.accountRevision, loopsKnown:a.loopKindsKnown!==false, length: a.nodes?.length, loops: Array.isArray(a.loops) ? [...a.loops] : [],
      special: !!(a.event || a.zone || a.league || a.tower) };
  }
  function observe(track,save,base){
    if(!track||track.failure||track.restarted||!Number.isSafeInteger(base)||!source(track,save,base))return false;
    track.origin=anchor(save,base);track.lastBase=base;return true;
  }
  // 旧锚点不再匹配时，先用两次强制实时快照排除缓存错位；只授权重新规划，
  // 并不宣称旧路线或已经发送的动作成功，也不会把回档或切号自动恢复。
  function recheck(track,readFresh) {
    if(!track?.origin||!Number.isSafeInteger(track.id)||track.id<=0||!Number.isSafeInteger(track.K)||!Number.isSafeInteger(track.origin.accountRevision)||track.failure||track.restarted||track.landingRecoveryUsed||typeof readFresh!=='function')return {kind:'unsafe'};
    let a,b;try{a=readFresh();b=readFresh();}catch{return {kind:'wait'};}
    if(!a||!b)return {kind:'wait'};
    const o=track.origin,data=root.PC_ENCOUNTER_DATA.chapters;
    // 真实回退/换号优先于原生执行能力的暂缺。绝不能用规则待核实掩盖回档。
    if([a,b].some(s=>root.PCG_BERRIES.scope(s)!==track.scope||
      Number.isSafeInteger(s.accountRevision)&&s.accountRevision!==o.accountRevision||
      Number.isSafeInteger(s.wildN)&&(s.wildN<track.lastBase||s.wildN<o.base)||
      Number.isSafeInteger(s.adv?.runs)&&Number.isSafeInteger(o.runs)&&s.adv.runs<o.runs))return {kind:'unsafe',save:b};
    const liveRule=s=>s.adv?.paddingRuleVerified===true||typeof s.adv?.roadRate?.base==='number'&&s.adv.roadRate.base>0;
    if([a,b].some(s=>!Number.isSafeInteger(s.accountRevision)||!liveRule(s)||
      !Number.isSafeInteger(s.wildN)||!Number.isSafeInteger(s.adv?.runs)||!Array.isArray(s.adv?.nodes)||
      !Number.isInteger(s.adv?.node)||s.adv.node<0||s.adv.node>=s.adv.nodes.length))return {kind:'wait'};
    // 原生活动/奖励可暂时夺走路线，当前账号与 K 未变时等回普通路线，不能写永久失败。
    if([a,b].some(s=>s.adv.event||s.adv.zone||s.adv.league||s.adv.tower||s.adv.pending||s.adv.reward))return {kind:'wait'};
    const actual=s=>{
      const x=s.adv;
      return Number.isSafeInteger(s.accountRevision)&&Number.isSafeInteger(o.accountRevision)&&s.accountRevision===o.accountRevision&&
        root.PCG_BERRIES.scope(s)===track.scope&&Number.isSafeInteger(s.wildN)&&s.wildN>=track.lastBase&&s.wildN>=o.base&&
        liveRule(s)&&Number.isSafeInteger(o.runs)&&Number.isSafeInteger(x.runs)&&x.runs>=o.runs&&
        Number.isSafeInteger(x.chapter)&&x.chapter>=0&&Number.isSafeInteger(x.unlocked)&&x.chapter<=x.unlocked&&data[x.chapter]&&!data[x.chapter].league&&
        Array.isArray(x.nodes)&&Number.isInteger(x.node)&&x.node>=0&&x.node<x.nodes.length&&!x.event&&!x.zone&&!x.league&&!x.tower;
    };
    // 同一实时账号及背包的野遇序号是原目标依据；上一地图不是权限边界。
    // 玩家换普通地图、跨地区（同背包）或活动结束，只允许重新规划，不继承旧路线。
    if(!actual(a)||!actual(b))return {kind:'unsafe',save:b};
    if(!source({...track,lastBase:a.wildN,origin:anchor(a)},b,b.wildN))return {kind:'wait'};
    if(!o.special&&source(track,b,b.wildN))return {kind:'continue',save:b};
    if(b.wildN>track.K)return {kind:'unsafe',save:b};
    if(a.adv.pending||a.adv.reward||b.adv.pending||b.adv.reward)return {kind:'wait'};
    return {kind:'replan',save:b};
  }
  function replan(track,save){
    track.origin=anchor(save);track.lastBase=save.wildN;
    if(!track.queueTarget){track.sourceReplanPending=true;track.natural=false;track.riskPaused=true;track.handoffPending=true;track.paddingHandedOff=true;track.recoveryNote='实时来源变化，按同一闪点重新规划';}
  }
  root.PCG_TRACKING_CONTROLLER = { round, source, anchor, observe, recheck, replan };
})(typeof window !== 'undefined' ? window : globalThis);
