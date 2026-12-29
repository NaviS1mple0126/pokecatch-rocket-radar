// 实际历史原包原生详情糖果UI静态审查；不调用游戏、不产生生产权限。
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict'),acorn=require('internal/deps/acorn/acorn/dist/acorn');
const fixed=['a1d85fb417e219a91033558c1585adf8fa86c87c79a43aa329e50549142d033f','ce02d6d06a5f00ee9448560c5ab1ab36f78f4e8bd06507600a5c25d2d88a8171'];
const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function audit(source){
 const exported=[...source.matchAll(/\bmonDetail:([\w$]+)/g)];assert.equal(exported.length,1);const name=exported[0][1],anchor='function '+name+'(',i=source.lastIndexOf(anchor,exported[0].index),ast=acorn.parseExpressionAt(source,i,{ecmaVersion:'latest'}),fn=source.slice(ast.start,ast.end);
 assert.equal(ast.type,'FunctionExpression');const bound=fn.match(/^function [\w$]+\(([\w$]+),[\w$]+,[\w$]+=!1\)\{const ([\w$]+)=([\w$]+)\.getMon\(\1\);if\(!\2\|\|\2\.lent\)return;/);assert(bound,'原生详情精确 UID');
 const [,uid,mon,game]=bound,find=re=>{const m=fn.match(re);assert(m,re.source);return m;};
 const [,item,btn,title,icon,one]=find(/\[\.\.\.Object\.keys\([\w$]+\.EXP_CANDIES\),"rare-candy"\]\.map\(([\w$]+)=>\{const ([\w$]+)=[\w$]+\(`<button class="dc-candy" title="\$\{[\w$]+\(([\w$]+)\(\1\)\)\}"><img src="\$\{([\w$]+)\(\1\)\}" alt=""><i><\/i><span><\/span><\/button>`\),([\w$]+)=\(\)=>\{/);
 assert(fn.includes(mon+'.level')&&fn.includes(game+'.useItem('+uid+','+item+')'));
 find(new RegExp(esc(btn)+'\\.onclick=([\\w$]+)=>\\{\\1\\.detail===0&&'+esc(one)+'\\(\\)\\}'));
 find(new RegExp(esc(btn)+'\\.onpointerdown=([\\w$]+)=>\\{\\1\\.button>0\\|\\|'+esc(btn)+'\\.disabled\\|\\|\\(\\1\\.preventDefault\\(\\),[\\w$]+\\('+esc(btn)+','+esc(one)+',\\1,\\$\\)\\)\\}'));
 find(/\.disabled=\$<=0\|\|[\w$]+\|\|!![\w$]+/);
 find(/let [\w$]+=380,[\w$]+=1,[\w$]+=0;const [\w$]+=\(\)=>\{[\w$]+=[\w$]+\(\(\)=>\{for\(let [\w$]+=0;[\w$]+<[\w$]+;[\w$]+\+\+\)\{/);
 assert(source.match(new RegExp(esc(icon)+'=([\\w$]+)=>[\\w$]+\\.PENSION\\.BERRIES\\[\\1\\]\\?\\.src\\|\\|\\(\\1==="link-cable"\\?[\\w$]+:\\1==="coin"\\?"assets/ui/coin-case\\.png":`assets/items/\\$\\{\\1\\}\\.png`\\)')),'实际图标语义');
 assert(source.match(new RegExp(esc(title)+'=([\\w$]+)=>[\\w$]+\\.ITEM_NAMES\\[\\1\\]\\|\\|\\1')),'真实标题语义');
 find(/=>[\w$]+>=1e9\?`\$\{\+\([\w$]+\/1e9\)\.toFixed\(1\)\}Md`:[\w$]+>=1e6\?`\$\{\+\([\w$]+\/1e6\)\.toFixed\(1\)\}M`:[\w$]+>=1e3\?`\$\{\+\([\w$]+\/1e3\)\.toFixed\(1\)\}k`:/);
 const [,max]=find(/([\w$]+)=[\w$]+\(`<button class="dc-candy dc-candy-max"/);
 const [,,plan,big,rare,available]=find(/const ([\w$]+)=([\w$]+)\(([\w$]+),([\w$]+)&&([\w$]+)\);let [\w$]+=null;/);
 find(new RegExp('const ([\\w$]+)='+esc(plan)+'\\('+esc(big)+','+esc(rare)+'&&'+esc(available)+'\\),[\\w$]+=\\1\\.to>'+esc(mon)+'\\.level'));
 // 原生多颗确认后才重新计算、用原 native useItem 执行并解除暂存保持，最终原生 save 一次。
 const after=fn.slice(fn.indexOf(max+'.onclick=async()=>'));
 find(/\.innerHTML=\([\w$]+\?\[\.\.\.[\w$]+,[\w$]+\]:[\w$]+\)\.map\([\w$]+=>`<div class="dc-candy\$\{[\s\S]*?<span>\$\{[\w$]+\.use\[[\w$]+\]\?"−"\+[\w$]+\([\w$]+\.use\[[\w$]+\]\):"—"\}<\/span><\/div>`\)\.join\(""\)/);
 assert(after.includes(game+'.S.candyBig=')&&after.includes(game+'.S.candyRare='));
 assert(after.includes(game+'.holdSave(!0);try{for(const[')&&after.includes('finally{'+game+'.holdSave(!1)}'+game+'.save()')&&after.includes(game+'.useItem('+uid+','));
 assert(after.includes('className:"dexcard-modal cmax-modal"')&&after.includes('label:e("Donner les bonbons")'));
 // 精确量必须来自完整原生配方行；这些舍入值的碰撞不可据此还原实际用量。
 return {detailSourceHash:sha(fn),nativeUidBinding:true,singleClickDetailZero:true,pointerDownRepeats:true,assetAndTitle:true,disabledGate:true,maxPreviewUsesActualNativePlan:true,maxRecompute:true,maxNativeHoldAndSingleSave:true,preferenceLiveUpdates:true,rounding: {a:1001,b:1049,display:'1k'},scope:'原生函数源码结构证据，非真实浏览器或未知写许可'};
}
const files=process.argv.slice(2);assert.equal(files.length,2);for(const [i,file] of files.entries()){const data=fs.readFileSync(file),digest=sha(data);assert.equal(digest,fixed[i]);console.log(JSON.stringify({sha:digest,...audit(new TextDecoder('utf-8',{fatal:true}).decode(data)),grants:[]}));}
