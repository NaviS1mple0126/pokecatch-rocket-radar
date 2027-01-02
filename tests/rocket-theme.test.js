const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const hud=read('hud.css'), installer=read('installer.css'), overlay=read('offline-auto-v2.js'), offline=read('offline.css');
const tokens=s=>Object.fromEntries([...s.matchAll(/(--pc-[\w-]+):\s*(#[\da-f]{6})[;}]/gi)].map(m=>[m[1],m[2].toLowerCase()]));
const contrast=(a,b)=>{
  const l=hex=>hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
  const vals=[l(a),l(b)].sort((x,y)=>y-x);return (vals[0]+.05)/(vals[1]+.05);
};
test('更新安装与自动抓取浮层使用火箭队 HUD 炭黑/红色共同令牌，正文和主要操作高对比',()=>{
  const h=tokens(hud),i=tokens(installer),o=tokens(overlay),p=tokens(offline);
  for(const key of ['--pc-bg','--pc-surface','--pc-border','--pc-text','--pc-muted','--pc-warning','--pc-focus']) {
    assert.equal(i[key],h[key],key+' installer');
    assert.equal(o[key],h[key],key+' overlay');
    assert.equal(p[key],h[key],key+' offline');
  }
  assert.equal(i['--pc-red'],h['--pc-red']);
  assert.match(installer,/color-scheme:\s*dark/);
  assert.match(overlay,/:host\{all:initial;color-scheme:dark/);
  assert.doesNotMatch(installer+overlay,/color-scheme:\s*light|#fffdf7|#f5f2eb|#c8c1b5/i);
  for(const [fg,bg] of [[i['--pc-text'],i['--pc-surface']],[i['--pc-muted'],i['--pc-surface']],
    [i['--pc-muted'],i['--pc-warning-bg']],[i['--pc-warning'],i['--pc-warning-bg']],
    [i['--pc-warning'],i['--pc-surface']],[i['--pc-success'],i['--pc-success-bg']],
    [i['--pc-focus'],i['--pc-surface']],['#ffffff','#cf243f'],['#ffffff','#c31e39'],['#ffffff','#a81530'],['#ff9aab',o['--pc-surface']]]) {
    assert.ok(contrast(fg,bg)>=4.5,fg+' / '+bg+' contrast '+contrast(fg,bg));
  }
  assert.ok(contrast('#ef526c',i['--pc-bg'])>=3,'progress contrast');
  assert.match(installer,/button:focus-visible, a:focus-visible/);
  assert.match(overlay,/\.stop-btn:focus-visible/);
});
test('更新入口、安装授权、进度和自动停止/继续原控件仍唯一存在；成功和回退进度语义保留',()=>{
  const html=read('installer.html');
  for(const id of ['download-zip','extensions','choose','apply','reload','fallback','notes','stage','progress','status'])
    assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(html,/href="installer.css"/);
  for(const id of ['resume','stop','bar','time','error','status'])
    assert.equal((overlay.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
  assert.match(overlay,/showStop: \(visible, handler\)/);
  assert.match(overlay,/showResume: \(handler,label='重新核对并继续'\)/);
  assert.match(overlay,/setText\('#resume',label\)/);
  assert.match(overlay,/保留旧记录，继续当前目标/);
  assert.match(installer,/data-phase="done"\] progress::-webkit-progress-value \{ background: var\(--pc-success\)/);
  assert.match(installer,/data-phase="rollback"\] progress::-webkit-progress-value \{ background: var\(--pc-warning\)/);
});
test('独立预测启动及失败占位与正式主题一致，未引用网络样式',()=>{
  for(const file of ['offline-launcher.js','offline-observer.js']) {
    const s=read(file);
    assert.ok(s.includes('background:'+tokens(hud)['--pc-bg']));
    assert.ok(s.includes('color:'+tokens(hud)['--pc-text']));
    assert.match(s,/color-scheme:dark/);
  }
});

test('统一红色硬件按钮渐变各端与焦点满足对比度，未重新定义游戏外部样式',()=>{
  const h=tokens(hud);
  assert.match(hud,/--pc-primary-fill:\s*linear-gradient\(155deg, #cf243f 0%, #c31e39 42%, #a81530 100%\)/);
  const gradientColors=['#cf243f','#c31e39','#a81530'];
  for(const end of gradientColors){
    assert.ok(contrast(h['--pc-paper'],end)>=4.5,'主要按钮文本 '+end);
    assert.ok(contrast(h['--pc-focus'],end)>=3,'主要按钮焦点 '+end);
    assert.ok(installer.includes(end)&&offline.includes(end)&&overlay.includes(end),'统一红色按钮渐变 '+end);
  }
  assert.match(hud,/\.pc-header::after\s*\{[\s\S]*?pointer-events:\s*none;[\s\S]*?repeating-linear-gradient/);
});

// The SVG emblem is a precise 16×16 grid, while Chrome loads separately packaged PNG files.
function nativePng(file){
  const png=fs.readFileSync(path.join(__dirname,'..',file)),parts=[];
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  let width,height;
  for(let off=8;off<png.length;){
    const size=png.readUInt32BE(off),kind=png.toString('ascii',off+4,off+8),data=png.subarray(off+8,off+8+size);
    if(kind==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);assert.deepEqual([...data.subarray(8,13)],[8,6,0,0,0]);}
    if(kind==='IDAT')parts.push(data);off+=12+size;
  }
  const raw=require('node:zlib').inflateSync(Buffer.concat(parts)),stride=width*4,pixels=Buffer.alloc(height*stride);
  assert.equal(raw.length,height*(stride+1));
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  for(let y=0;y<height;y++){
    const filter=raw[y*(stride+1)];
    assert.ok(filter<=4);
    for(let x=0;x<stride;x++){
      const off=y*stride+x,a=x>=4?pixels[off-4]:0,b=y?pixels[off-stride]:0,c=y&&x>=4?pixels[off-stride-4]:0;
      const delta=[0,a,b,Math.floor((a+b)/2),paeth(a,b,c)][filter];
      pixels[off]=(raw[y*(stride+1)+1+x]+delta)&255;
    }
  }
  return {width,height,pixel:(x,y)=>[...pixels.subarray(y*stride+x*4,y*stride+x*4+4)]};
}
test('原创火箭队像素 R 在浏览器16/32/48/128图标与HUD两个徽章中完全一致，透明轮廓和小尺寸对比清晰',()=>{
  const ui=require('./helpers.cjs').load().PCG_HUD_UI,svg=ui.emblem();
  assert.equal(ui.emblem('launcher'),ui.emblem('header'));
  assert.match(svg,/viewBox="0 0 16 16" shape-rendering="crispEdges" data-pc-pixel-brand="r16"/);
  assert.doesNotMatch(svg,/gradient|<image|https?:[^/]/i);
  const grid=Array.from({length:16},()=>Array.from({length:16},()=>[0,0,0,0]));
  for(const m of svg.matchAll(/<path fill="#([\da-f]{6})" d="([^"]+)"\/>/gi)){
    const rgb=[...Buffer.from(m[1],'hex'),255],runs=[...m[2].matchAll(/M(\d+) (\d+)h(\d+)v1H(\d+)z/g)];
    assert.ok(runs.length);
    assert.equal(runs.map(r=>r[0]).join(''),m[2]);
    for(const r of runs){const x=+r[1],y=+r[2],len=+r[3];assert.equal(x,+r[4]);assert.ok(x+len<=16&&y<16);
      for(let i=0;i<len;i++){assert.equal(grid[y][x+i][3],0,'pixel drawn once');grid[y][x+i]=rgb;}}
  }
  const manifest=JSON.parse(read('manifest.json')),pack=require('../scripts/package.cjs').files();
  for(const size of [16,32,48,128]){
    const file=manifest.icons[size],image=nativePng(file),scale=size/16;
    assert.ok(pack.includes(file));assert.equal(image.width,size);assert.equal(image.height,size);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++)assert.deepEqual(image.pixel(x,y),grid[Math.floor(y/scale)][Math.floor(x/scale)],size+' '+x+','+y);
  }
  for(const size of [16,32])assert.equal(manifest.action.default_icon[size],manifest.icons[size]);
  const mark=[];for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(['ff4b64'].includes(Buffer.from(grid[y][x].slice(0,3)).toString('hex')))mark.push([x,y]);
  assert.equal(Math.min(...mark.map(([x])=>x)),3);assert.equal(Math.max(...mark.map(([x])=>x)),12);
  assert.equal(Math.min(...mark.map(([,y])=>y)),3);assert.equal(Math.max(...mark.map(([,y])=>y)),12);
  assert.deepEqual(grid[0][0],[0,0,0,0]);assert.deepEqual(grid[15][15],[0,0,0,0]);
  const hex=(x,y)=>'#'+Buffer.from(grid[y][x].slice(0,3)).toString('hex');
  assert.ok(contrast(hex(3,7),hex(7,6))>=4.5,'R stem/hole readable');
  assert.ok(contrast(hex(11,12),hex(7,12))>=4.5,'diagonal leg readable');
  assert.match(manifest.description,/PokéCatch 游戏插件：.*路闪追踪.*神兽固定 K 垫刀.*图鉴交换.*培育屋托管.*性格培养.*今日行动/);
  assert.ok([...manifest.description].length<=132);
});
test('真实 content 入口应用原版像素城市剪影与同款 R，展开/收起、拖动辅助按钮仍存在且无游戏动作',()=>{
  const h=require('./hud-selection-fixture.cjs').boot(),host=h.elements.get('pc-hud');
  const brand=[...host.html.matchAll(/<svg[^>]*data-pc-pixel-brand="r16"[^>]*>/g)];
  assert.equal(brand.length,2);
  const banner=host.html.match(/<svg class="pc-city"[^>]*data-pc-pixel-banner="hq"[\s\S]*?<\/svg>/)?.[0];
  assert.ok(banner);assert.match(banner,/viewBox="0 0 96 28"/);assert.match(banner,/shape-rendering="crispEdges"/);
  assert.match(host.html, /<span class="pc-brand-caption">作者 清明上河笑<\/span>/);
  assert.doesNotMatch(host.html, /全自动|pc-brand-tagline/);
  assert.match(banner,/<rect class="pc-beacon"/);assert.match(banner,/<path class="pc-sweep"/);
  assert.doesNotMatch(banner,/gradient|<image|<circle|#e96b7b|fill-rule="evenodd"/);
  // 恢复旧城市两层楼群与总部高塔，避免第二个 R。
  assert.match(banner,/M0 28V17h7v-5/);assert.match(banner,/M0 28V22h6v-3/);
  assert.match(banner,/M36 28V17h5V9h4V5/);
  assert.match(hud,/\.pc-city \{ mask-image: none; opacity: \.84; shape-rendering: crispEdges/);
  const launcher=h.elements.get('pc-launcher'),panel=h.elements.get('pc-panel');
  assert.equal(panel.hidden,true);launcher.onclick();assert.equal(panel.hidden,false);
  assert.ok(h.elements.get('pc-panel-move'));assert.ok(h.elements.get('pc-panel-lock'));assert.ok(h.elements.get('pc-update-open'));
  h.elements.get('pc-close').onclick();assert.equal(panel.hidden,true);assert.deepEqual(h.actions,[]);
  assert.match(hud,/\.pc-launcher svg\s*\{[^}]*width: 48px; height: 48px;[^}]*shape-rendering: crispEdges/);
  assert.match(hud,/\.pc-brand-icon svg\s*\{[^}]*width: 32px; height: 32px;[^}]*shape-rendering: crispEdges/);
});
