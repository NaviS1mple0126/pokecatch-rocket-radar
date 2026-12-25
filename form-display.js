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
  // 已打包实力榜含完整 Mega 中文名；只读显示，不覆盖捕捉图鉴的进化数据。
  let namedSource, named = new Map();
  function name(id) {
    const current = root.PCG_RANKING_DATA?.mons;
    if (current && current !== namedSource) {
      namedSource = current;
      named = new Map(current.filter(row => Number.isSafeInteger(row[0]) && typeof row[1] === 'string').map(row => [row[0], row[1]]));
    }
    return root.PC_DATA?.[id]?.n || named.get(id) || (Number.isSafeInteger(id) ? '#' + id : '待核实');
  }
  const ball = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M4 12h5m6 0h5"/><circle cx="12" cy="12" r="3"/></svg>';
  function thumb(id, shiny, art = false) {
    const valid = Number.isSafeInteger(id) && id > 0 && id <= 999999;
    const path = valid ? '/assets/pokemon/' + (shiny === true ? 'shiny/' : '') + id + '.png?i=2012' : '';
    // 原生像素战斗图有大量透明边缘，所有小卡片可优先使用同形态、同闪光状态的静态立绘。
    const image = valid && art === true ? '/assets/pokemon/art/' + (shiny === true ? 'shiny/' : '') + 'still/' + id + '.png?i=2012' : path;
    const fallback = image !== path ? ' data-pcg-mon-art data-pcg-mon-fallback="'+path+'"' : '';
    return '<span class="pc-mon-thumb" aria-hidden="true">' + ball + (image ?
      '<img src="' + image + '" alt="" loading="'+(art===true?'eager':'lazy')+'" decoding="async" data-pcg-mon-sprite'+fallback+'>' : '') + '</span>';
  }
  // 只访问游戏原生资源；立绘缺失时降级同一形态的像素图，再缺失才显示精灵球。
  if (typeof root.document?.addEventListener === 'function') {
    const ours=img=>img?.matches?.('#pc-hud .pc-mon-thumb img[data-pcg-mon-sprite]');
    root.document.addEventListener('load', event => {
      const img=event.target;
      if(ours(img)){img.hidden=false;img.setAttribute('data-pcg-mon-ready','');}
    },true);
    root.document.addEventListener('error', event => {
      const img = event.target;
      if(!ours(img))return;
      img.removeAttribute('data-pcg-mon-ready');
      const fallback=img.getAttribute('data-pcg-mon-fallback');
      const art=/^\/assets\/pokemon\/art\/(shiny\/)?still\/([1-9]\d{0,5})\.png\?i=2012$/.exec(img.getAttribute('src')||'');
      img.removeAttribute('data-pcg-mon-art');
      img.removeAttribute('data-pcg-mon-fallback');
      if(art&&fallback==='/assets/pokemon/'+(art[1]||'')+art[2]+'.png?i=2012'){
        img.hidden=false;img.src=fallback;return;
      }
      img.hidden=true;
    },true);
  }
  root.PCG_MON_VISUALS = { name, thumb };

})(typeof window !== 'undefined' ? window : globalThis);
