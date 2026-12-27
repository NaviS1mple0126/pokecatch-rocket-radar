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
  let namedSource, named = new Map(), nativeCatalog=null, catalogLanguage='', catalogAt=-Infinity, readingCatalog=false;
  const zhNameFallback={675:'霸道熊猫'}; // Native Chinese label; preserve the older name as a search alias.
  root.document?.addEventListener?.('pcg-mon-catalog-result',event=>{
    if(!readingCatalog||typeof event.detail!=='string'||event.detail.length>400000)return;
    try{
      const value=JSON.parse(event.detail);
      if(!Array.isArray(value.names)||!Array.isArray(value.conditions)||value.names.length>3000||value.conditions.length>4000)return;
      const names=new Map(value.names.filter(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&typeof r[1]==='string'&&r[1].length<=100&&/[\u3400-\u9fff]/.test(r[1])));
      const conditions=new Map(value.conditions.filter(r=>Array.isArray(r)&&Number.isSafeInteger(r[0])&&Number.isSafeInteger(r[1])&&(r[2]===null||Number.isSafeInteger(r[2])&&r[2]>0)&&[null,'day','night'].includes(r[3])&&typeof r[4]==='boolean'&&typeof r[5]==='boolean').map(r=>[r[0]+':'+r[1],{level:r[2],time:r[3],item:r[4],extra:r[5]}]));
      // Before the game localizes its dex names, retry instead of caching French labels.
      if(names.size||conditions.size)nativeCatalog={names,conditions,localized:names.size>0};
    }catch{}
  });
  function catalog(){
    const lang=root.document?.documentElement?.lang||'';
    if(lang!==catalogLanguage){catalogLanguage=lang;nativeCatalog=null;catalogAt=-Infinity;}
    if((!nativeCatalog||!nativeCatalog.localized&&/^zh/i.test(lang))&&Date.now()-catalogAt>=1000&&root.document?.dispatchEvent&&typeof root.CustomEvent==='function'){
      catalogAt=Date.now();readingCatalog=true;try{root.document.dispatchEvent(new root.CustomEvent('pcg-mon-catalog-read'));}finally{readingCatalog=false;}
    }
    return nativeCatalog;
  }
  function evolutionCondition(from,to){
    const known=catalog()?.conditions.get(from+':'+to);if(known)return known;
    const edge=root.PC_ENCOUNTER_DATA?.evolutions?.[from]?.find(e=>e.to===to);
    const levels=root.PC_CATCH?.prevoLevel||{},level=edge?.level??levels[to]??null;
    return {level,time:to===675?'night':null,item:!!edge?.item,extra:!!(edge?.party||edge?.weather)};
  }
  function name(id) {
    const current = root.PCG_RANKING_DATA?.mons;
    if (current && current !== namedSource) {
      namedSource = current;
      named = new Map(current.filter(row => Number.isSafeInteger(row[0]) && typeof row[1] === 'string').map(row => [row[0], row[1]]));
    }
    return catalog()?.names.get(id) || zhNameFallback[id] || root.PC_DATA?.[id]?.n || named.get(id) || (Number.isSafeInteger(id) ? '#' + id : '待核实');
  }
  const ball = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M4 12h5m6 0h5"/><circle cx="12" cy="12" r="3"/></svg>';
  const tierVisuals=new Map();
  let readingTier=null;
  root.document?.addEventListener?.('pcg-mon-tier-result',event=>{
    if(readingTier===null||typeof event.detail!=='string'||event.detail.length>100)return;
    try{
      const [id,key,color,mega]=JSON.parse(event.detail);
      if(id!==readingTier||!['common','uncommon','rare','legendary','unique','mega'].includes(key)||!/^#[0-9a-f]{6}$/i.test(color)||typeof mega!=='boolean')return;
      tierVisuals.set(id,'<i aria-hidden="true" class="tglow t-'+key+'" style="--tc:'+color+'"></i>'+(mega?'<i aria-hidden="true" class="tglow t-mtr"></i>':''));
    }catch{}
  });
  function glow(id){
    if(!tierVisuals.has(id)&&root.document?.dispatchEvent&&typeof root.CustomEvent==='function'){
      readingTier=id;
      try{root.document.dispatchEvent(new root.CustomEvent('pcg-mon-tier-read',{detail:id}));}finally{readingTier=null;}
    }
    return tierVisuals.get(id)||'';
  }
  function thumb(id, shiny, art = false) {
    const valid = Number.isSafeInteger(id) && id > 0 && id <= 999999;
    const path = valid ? '/assets/pokemon/' + (shiny === true ? 'shiny/' : '') + id + '.png?i=2012' : '';
    // 原生像素战斗图有大量透明边缘，所有小卡片可优先使用同形态、同闪光状态的静态立绘。
    const image = valid && art === true ? '/assets/pokemon/art/' + (shiny === true ? 'shiny/' : '') + 'still/' + id + '.png?i=2012' : path;
    const fallback = image !== path ? ' data-pcg-mon-art data-pcg-mon-fallback="'+path+'"' : '';
    return '<span class="pc-mon-thumb" aria-hidden="true">' + (valid?glow(id):'') + ball + (image ?
      '<img src="' + image + '" alt="" loading="'+(art===true?'eager':'lazy')+'" decoding="async" data-pcg-mon-sprite'+fallback+'>' : '') + '</span>';
  }
  // Explicit original game item/UI sprite paths (native bundle references and verified PNG files).
  // Only a bundled key can create an image. Never accept URLs or save-derived image paths.
  const gameIcons=Object.freeze({
    today:'/assets/items/adventure-guide.png',road:'/assets/ui/shiny-charm.png',grass:'/assets/ui/tallgrass-icon.png',
    offline:'/assets/pokemon/150.png',dex:'/assets/ui/pokedex-red.png','dex-overview':'/assets/items/poke-ball.png',trade:'/assets/ui/link-cable.svg',gift:'/assets/items/heart-mail.png',raid:'/assets/ui/nav-event.png',
    growth:'/assets/ui/box-link.png',berry:'/assets/ui/berry-oran.png',egg:'/assets/items/mystery-egg.png',
    ranking:'/assets/ui/medal-gold.png',nature:'/assets/items/mystery-candy.png',recorder:'/assets/ui/vs-recorder.png',
    calcium:'/assets/ui/calcium.png',underground:'/assets/ui/explorer-kit.png',coin:'/assets/ui/coin-case.png',
    moonStone:'/assets/items/moon-stone.png',bell:'/assets/items/soothe-bell.png',candy:'/assets/items/rare-candy.png',
    'exp-candy-s':'/assets/items/exp-candy-s.png','exp-candy-m':'/assets/items/exp-candy-m.png','exp-candy-xl':'/assets/items/exp-candy-xl.png','exp-candy-big':'/assets/items/exp-candy-big.png',
    'rare-candy':'/assets/items/rare-candy.png','mystery-candy':'/assets/items/mystery-candy.png',
    'razz-berry':'/assets/items/razz-berry.png','golden-razz-berry':'/assets/items/golden-razz-berry.png',
    'cheri-berry':'/assets/items/cheri-berry.png','bluk-berry':'/assets/items/bluk-berry.png','nanab-berry':'/assets/items/nanab-berry.png',
    'enigma-berry':'/assets/items/enigma-berry.png','pinap-berry':'/assets/items/pinap-berry.png','lansat-berry':'/assets/items/lansat-berry.png',
    'starf-berry':'/assets/items/starf-berry.png','rowap-berry':'/assets/items/rowap-berry.png','pomeg-berry':'/assets/items/pomeg-berry.png',
    'belue-berry':'/assets/items/belue-berry.png','berry-oran':'/assets/ui/berry-oran.png',
    'berry-pecha':'/assets/ui/berry-pecha.png','berry-sitrus':'/assets/ui/berry-sitrus.png',
    'taste-spicy':'/assets/items/taste-spicy.png','taste-sour':'/assets/items/taste-sour.png','taste-dry':'/assets/items/taste-dry.png',
    'taste-bitter':'/assets/items/taste-bitter.png','taste-sweet':'/assets/items/taste-sweet.png'
  });
  function gameIcon(key,fallback='',className='pc-nav-icon'){
    if(typeof fallback!=='string')fallback='';
    if(typeof key!=='string'||!Object.prototype.hasOwnProperty.call(gameIcons,key)||typeof className!=='string'||!/^[-\w ]{1,96}$/.test(className))return fallback;
    return '<span class="'+className+' pc-game-icon" aria-hidden="true"><span class="pc-game-icon-fallback">'+fallback+
      '</span><img src="'+gameIcons[key]+'" alt="" decoding="async" data-pcg-game-icon="'+key+'" hidden></span>';
  }
  // 原生素材往往包含大块透明留白。只测已经加载的同源图片，按实际不透明像素居中适配，
  // 不修改图片或发起额外请求；采样与缓存受限，读取失败时保留 CSS 的尺寸后备。
  const fitCache=new Map();
  function fitAlpha(width,height,rgba){
    if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>96||height>96||rgba?.length!==width*height*4)return null;
    let left=width,top=height,right=-1,bottom=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){if(rgba[(y*width+x)*4+3]<16)continue;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    if(right<left||bottom<top)return null;
    const side=Math.max(width,height),visible=Math.max(right-left+1,bottom-top+1)/side;
    const zoom=Math.min(3.2,Math.max(1,.90/visible));
    return {zoom,x:-(left+right+1-width)/2/side*zoom*100||0,y:-(top+bottom+1-height)/2/side*zoom*100||0};
  }
  function clearFit(img){
    for(const key of ['--pc-icon-fit','--pc-icon-x','--pc-icon-y'])img.style?.removeProperty?.(key);
  }
  function fitLoaded(img,src){
    if(!img?.style?.setProperty||!Number.isFinite(img.naturalWidth)||!Number.isFinite(img.naturalHeight)||img.naturalWidth<=0||img.naturalHeight<=0)return;
    let fit=fitCache.get(src);
    if(!fit){
      try{
        const canvas=root.document.createElement('canvas'),scale=Math.min(1,96/Math.max(img.naturalWidth,img.naturalHeight));
        canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        if(!ctx)return;ctx.imageSmoothingEnabled=false;ctx.drawImage(img,0,0,canvas.width,canvas.height);
        fit=fitAlpha(canvas.width,canvas.height,ctx.getImageData(0,0,canvas.width,canvas.height).data);
        if(!fit)return;
        if(fitCache.size>=768)fitCache.delete(fitCache.keys().next().value);
        fitCache.set(src,fit);
      }catch{return;}
    }
    img.style.setProperty('--pc-icon-fit',String(fit.zoom));img.style.setProperty('--pc-icon-x',fit.x.toFixed(3)+'%');img.style.setProperty('--pc-icon-y',fit.y.toFixed(3)+'%');
  }
  // 只访问游戏原生资源；立绘缺失时降级同一形态的像素图，再缺失才显示精灵球。
  if (typeof root.document?.addEventListener === 'function') {
    const ours=img=>img?.matches?.('#pc-hud .pc-mon-thumb img[data-pcg-mon-sprite]');
    const gameKey=img=>{
      const key=img?.getAttribute?.('data-pcg-game-icon');
      return typeof key==='string'&&Object.prototype.hasOwnProperty.call(gameIcons,key)&&img.matches?.('#pc-hud .pc-game-icon img[data-pcg-game-icon]')?key:null;
    };
    root.document.addEventListener('load', event => {
      const img=event.target;
      const key=gameKey(img);
      if(key){
        if(img.getAttribute('src')===gameIcons[key]){fitLoaded(img,gameIcons[key]);img.hidden=false;img.setAttribute('data-pcg-game-ready','');}
        else {img.hidden=true;img.removeAttribute('data-pcg-game-ready');}
        return;
      }
      if(ours(img)){const src=img.getAttribute('src');if(/^\/assets\/pokemon\/(?:art\/(?:shiny\/)?still\/|shiny\/)?[1-9]\d{0,5}\.png\?i=2012$/.test(src||''))fitLoaded(img,src);img.hidden=false;img.setAttribute('data-pcg-mon-ready','');}
    },true);
    root.document.addEventListener('error', event => {
      const img = event.target;
      if(gameKey(img)){clearFit(img);img.hidden=true;img.removeAttribute('data-pcg-game-ready');return;}
      if(!ours(img))return;
      clearFit(img);img.removeAttribute('data-pcg-mon-ready');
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
  root.PCG_MON_VISUALS = { name, catalog, evolutionCondition, thumb, gameIcon, fitAlpha };

})(typeof window !== 'undefined' ? window : globalThis);
