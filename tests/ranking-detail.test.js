'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const repo=path.resolve(__dirname,'..'),origin='https://pokecatch-online.app';
function runtime(extra={}){
  const ctx={URL,location:{origin},PCG_BERRIES:{scope:s=>s?.owner||''},PCG_SHINY_INVENTORY:{individuals:s=>s.mons},...extra};
  ctx.window=ctx;vm.createContext(ctx);
  for(const file of ['ranking-data.js','ranking.js','ranking-detail.js'])vm.runInContext(fs.readFileSync(path.join(repo,file),'utf8'),ctx,{filename:file});
  return ctx;
}
function detail(id,{shiny=false,variant='image',family=id}={}){
  const f={id,family,open:true,connected:true,section:null,choice:null,hasBadges:true};
  const hero={getAttribute:k=>k==='src'?(variant==='anim'?'assets/pokemon/anim/'+f.id+'.gif':variant==='box'?'assets/pokemon/'+(shiny?'shiny/':'')+f.id+'.png?i=2012':'assets/pokemon/art/'+(shiny?'shiny/':'')+f.id+'.gif?r=2'):null,currentSrc:''};
  const card={get isConnected(){return f.connected;},hidden:false,getClientRects:()=>f.connected?[{}]:[],
    querySelector:s=>s===':scope > .dc-top'?top:null,
    querySelectorAll:s=>s===':scope > .dc-top > .dc-hero > .w > img.art'?[hero]:
      s===':scope > .fam-sec .evo.cur[data-evo]'?f.family!=null?[{getAttribute:k=>k==='data-evo'?String(f.family):null}]:[]:
      s===':scope > .dc-top > .dc-id > .badges'?f.hasBadges?[f.badges]:[]:
      s===':scope > .dc-top > .dc-id > .pcg-rank-detail-link'?f.section?.isConnected?[f.section]:[]:[]};
  const top={after(){throw new Error('ranking must not be a standalone card below dc-top');}};
  f.makeBadges=()=>({after(section){f.section=section;section.isConnected=true;section.parent=f;},
    querySelectorAll:s=>s===':scope > .type[data-type]'?[{getAttribute:k=>k==='data-type'?'flying':null,style:{getPropertyValue:()=> '#123abc'}}]:[]});
  f.badges=f.makeBadges();
  f.card=card;return f;
}
function modalMock(onOpen=null,extra={}){
  let selected=null,scope='a',modal={};
  const doc={hidden:false,baseURI:origin+'/',getElementById:id=>id==='modal-root'?modal:null,
    querySelectorAll:s=>s==='#modal-root.open > .modal.dexcard-modal.mon-modal > .modal-body > .dexcard.v2.mon-card'&&selected?.open?[selected.card]:[],
    createElement(){
      const node={className:'',innerHTML:'',isConnected:false,attrs:{},
        setAttribute(k,v){this.attrs[k]=v;},contains(el){return el?.panel===node;},
        remove(){this.isConnected=false;if(this.parent?.section===this)this.parent.section=null;}};
      return node;
    }};
  const ctx=runtime({document:doc,...extra}),calls=[];
  const D=ctx.PCG_RANK_DETAIL,controller=D.bind(t=>{calls.push(JSON.parse(JSON.stringify(t)));onOpen?.(t);},{doc,scopeReader:()=>scope,origin});
  function click(panel,type,mode){
    const e={stopped:false,prevented:false,stopPropagation(){this.stopped=true;},preventDefault(){this.prevented=true;}};
    const button={panel,dataset:{rankType:type,rankMode:mode},closest:s=>s==='.pcg-rank-detail-chip'?button:null};
    e.target=button;panel.onclick(e);return e;
  }
  return {ctx,D,controller,calls,doc,select:f=>{selected=f;},scope:s=>{scope=s;},click};
}
test('native hero path verifies exact Mega/form and shiny art, never base dex number; rejects foreign or ambiguous assets',()=>{
 const {PCG_RANK_DETAIL:D}=runtime();
 for(const [src,id] of [['assets/pokemon/art/73731.gif',73731],['/assets/pokemon/art/shiny/73731.gif?r=2',73731],
   ['assets/pokemon/art/shiny/still/10003.png',10003],['assets/pokemon/anim/150.gif',150],['assets/pokemon/shiny/73731.png?i=2012',73731]])
    assert.equal(D.artId(src,origin+'/',origin),id);
 for(const src of ['https://evil.test/assets/pokemon/art/73731.gif','/assets/pokemon/art/73731.gif?redirect=150','/assets/pokemon/art/073731.gif','/assets/pokemon/art/73731.gif/extra','javascript:alert(1)'])
    assert.equal(D.artId(src,origin+'/',origin),null);
 assert.equal(D.artId('assets/pokemon/art/73731.gif',origin+'/','https://pokecatch-online.pages.dev'),73731,'canonical CDN on approved mirror');
 assert.equal(D.artId('assets/pokemon/art/73731.gif',origin+'/','https://evil.test'),null);
});
test('exact Mega dual-type rankings use each original type rank, no fallback to base species',()=>{
 const {PCG_RANKING:R,PCG_RANK_DETAIL:D}=runtime(),mon=R.speciesRanks(73731);
 assert.equal(mon.id,73731);assert.equal(mon.types.length,2);
 for(const r of mon.types){
   const ranked=R.rankings().get(r.type).power.find(x=>x.id===73731);
   assert.equal(r.powerRank,ranked.powerRank);assert.equal(r.combinedRank,ranked.combinedRank);
 }
 assert.equal(R.speciesRanks(999999),null);
 const fly=R.rankings().get('flying').power.find(x=>x.id===73731);assert.equal(fly.skills[0].key,'fly','native level-zero Mega move is retained');
 const html=D.markup(mon);assert.equal((html.match(/data-rank-mode="power"/g)||[]).length,2);
 assert.equal((html.match(/data-rank-mode="combined"/g)||[]).length,2);
});
test('native detail lifecycle: open, next form on same card, stale-click guard, replacement and close; no duplicates',()=>{
 const h=modalMock(),a=detail(73731),b=detail(6,{shiny:true});
 h.select(a);h.controller.pulse();const panel=a.section;assert.ok(panel?.isConnected);assert.doesNotMatch(panel.innerHTML,/理论 Lv.100|pcg-rank-detail-title/);assert.match(panel.innerHTML,/--pcg-rank-accent:#123abc/);assert.match(panel.innerHTML,/理论分 [\d.]+ · 点击打开实力榜/);
 h.controller.pulse();assert.equal(a.section,panel);
 const mode=h.ctx.PCG_RANKING.speciesRanks(73731).types[0].type;
 const e=h.click(panel,mode,'combined');assert.ok(e.stopped&&e.prevented);
 assert.deepEqual(h.calls,[{id:73731,type:mode,mode:'combined',scope:'a'}]);
 a.id=6;a.family=6;h.click(panel,mode,'power');assert.equal(h.calls.length,1,'card species changed before click');
 assert.equal(a.section,panel);
 h.click(panel,'fire','power');assert.equal(h.calls[1].id,6);
 h.select(b);h.controller.pulse();assert.equal(panel.isConnected,false);assert.ok(b.section);
 h.scope('b');h.click(b.section,'fire','power');assert.equal(h.calls.length,2,'stale scope blocked');
 h.click(b.section,'fire','power');assert.equal(h.calls[2].scope,'b');
 h.scope('');h.controller.pulse();assert.match(b.section.innerHTML,/实时账号待核实/);assert.doesNotMatch(b.section.innerHTML,/data-rank-mode/);
 b.open=false;h.controller.pulse();assert.equal(b.section,null);
 h.controller.dispose();
});
test('native card inconsistent exact form, unknown historical form, and non-current card never offer guessed ranks',()=>{
 const h=modalMock(),a=detail(73731,{family:373});h.select(a);h.controller.pulse();
 assert.match(a.section.innerHTML,/当前形态待核实/);assert.doesNotMatch(a.section.innerHTML,/data-rank-mode/);
 a.id=999999;a.family=null;h.controller.pulse();assert.match(a.section.innerHTML,/该形态暂无可核实榜单/);assert.doesNotMatch(a.section.innerHTML,/data-rank-mode/);
 h.doc.hidden=true;h.controller.pulse();assert.equal(a.section,null);
});
test('rank click-through chooses original global rank page, exact row, clears user filters and scrolls only Rocket body',()=>{
 const {PCG_RANKING:R}=runtime(),keys=['type','mode','search','owned','prev','next','rows','status','page'];
 const el=Object.fromEntries(keys.map(k=>['pc-rank-'+k,{value:'',checked:false,innerHTML:'',textContent:''}]));
 let save={owner:'a',mons:[]},highlightSelector='';
 const body={clientHeight:240,scrollTop:0,getBoundingClientRect:()=>({top:100,height:240})};
 el['pc-body']=body;el['pc-rank-rows'].querySelector=s=>{highlightSelector=s;return {getBoundingClientRect:()=>({top:500,height:40})};};
 const bound=R.bind(k=>el[k],()=>save),type='fire',mode='combined',global=R.rankings().get(type)[mode],chosen=global[30];
 assert.ok(chosen);el['pc-rank-search'].value='not-match';el['pc-rank-owned'].checked=true;
 assert.equal(bound.locate({id:chosen.id,type,mode,scope:'a'}),true);
 assert.equal(el['pc-rank-type'].value,type);assert.equal(el['pc-rank-mode'].value,mode);
 assert.equal(el['pc-rank-search'].value,'');assert.equal(el['pc-rank-owned'].checked,false);
 assert.match(el['pc-rank-page'].textContent,/^2 \/ /);
 assert.match(el['pc-rank-rows'].innerHTML,new RegExp('data-rank-id="'+chosen.id+'" data-rank-focus="true"[\\s\\S]*?第'+chosen.combinedRank+'名<'));
 assert.equal(highlightSelector,'[data-rank-id="'+chosen.id+'"][data-rank-focus="true"]');assert.ok(body.scrollTop>0);
 assert.equal(bound.locate({id:chosen.id,type,mode,scope:'other'}),false);
 save={owner:'b',mons:[]};bound.pulse();assert.doesNotMatch(el['pc-rank-rows'].innerHTML,/data-rank-focus="true"/);
});

test('one exact native chip callback drives the same global leaderboard row and type without a separate rank modal',()=>{
 let bound=null;
 const h=modalMock(target=>assert.equal(bound.locate(target),true)), R=h.ctx.PCG_RANKING;
 const keys=['type','mode','search','owned','prev','next','rows','status','page'];
 const el=Object.fromEntries(keys.map(k=>['pc-rank-'+k,{value:'',checked:false,innerHTML:'',textContent:''}]));
 bound=R.bind(k=>el[k],()=>({owner:'a',mons:[]}));
 const a=detail(73731);h.select(a);h.controller.pulse();
 h.click(a.section,'flying','combined');
 const row=R.rankings().get('flying').combined.find(r=>r.id===73731);
 assert.equal(el['pc-rank-type'].value,'flying');assert.equal(el['pc-rank-mode'].value,'combined');
 assert.match(el['pc-rank-rows'].innerHTML,new RegExp('data-rank-id="73731" data-rank-focus="true"[\\s\\S]*?第'+row.combinedRank+'名<'));
});
test('native modal observer notices exact art replacement without needing direct native callback hooks',async()=>{
 let notify=null,observations=0;
 class Observer{constructor(cb){notify=cb;}observe(){observations++;}disconnect(){}}
 const h=modalMock(null,{MutationObserver:Observer,setTimeout,clearTimeout}),a=detail(73731);
 h.select(a);h.controller.pulse();assert.equal(observations,1);
 a.id=6;a.family=6;notify([{type:'attributes',attributeName:'src',target:{matches:s=>s==='img.art'}}]);
 await new Promise(r=>setTimeout(r,50));
 assert.match(a.section.innerHTML,/data-rank-type="fire"/);assert.doesNotMatch(a.section.innerHTML,/data-rank-type="dragon"/);
 h.controller.dispose();
});

test('native rank pill insertion is immediately after exact type/rarity badge row; replacement and missing anchors fail closed',()=>{
 const h=modalMock(),a=detail(73731);h.select(a);h.controller.pulse();
 const first=a.section,found=h.D.current(h.doc,origin);
 assert.equal(found.badges,a.badges);assert.ok(first.isConnected);
 a.badges=a.makeBadges();h.controller.pulse();assert.equal(first.isConnected,false);assert.ok(a.section.isConnected);
 const second=a.section;a.hasBadges=false;h.controller.pulse();assert.equal(second.isConnected,false);assert.equal(a.section,null);
 const html=h.D.markup(h.ctx.PCG_RANKING.speciesRanks(73731),'',new Map([['flying','red; background:url(abc)']]));
 assert.doesNotMatch(html,/background:url/);assert.match(html,/飞行系威力/);
 const css=fs.readFileSync(path.join(repo,'ranking.css'),'utf8'),native=css.split('/* 原生个体详情：按属性分行')[1].split('#pc-hud .pc-rank-row')[0];
 assert.match(native,/> \.dc-top > \.dc-id > \.pcg-rank-detail-link/);
 assert.match(native,/grid-template-columns:var\(--pcg-rank-type-width,3\.8em\) repeat\(2,minmax\(0,1fr\)\)/);assert.match(native,/width:fit-content/);assert.match(native,/max-width:min\(100%,18\.5em\)/);assert.match(native,/border-radius:5px/);assert.match(native,/min-height:22px/);assert.match(native,/font-size:13px/);assert.match(native,/color:var\(--pcg-rank-highlight/);assert.match(native,/background:var\(--pcg-rank-accent,#aab5c9\)/);assert.match(native,/background:transparent;border:0/);
});

test('computer rank chips use Chinese labels and uniform native attribute colors',()=>{
 const D=runtime().PCG_RANK_DETAIL,types=[1,2,3,4].map((n,i)=>({type:'water',label:'水',powerRank:n,powerScore:100-i,combinedRank:n,combinedScore:100-i}));
 const m=D.markup({types});for(const n of [1,2,3,4])assert.match(m,new RegExp('<b>第'+n+'名</b>'));assert.doesNotMatch(m,/data-medal|<b>#/);
});


test('原生属性色齐全时按徽章次序紧凑两行，名次按钮保留完整无障碍名称和原跳转参数',()=>{
 const D=runtime().PCG_RANK_DETAIL,types=[{type:'psychic',label:'超能力',powerRank:17,powerScore:150,combinedRank:31,combinedScore:180},{type:'fairy',label:'妖精',powerRank:8,powerScore:170,combinedRank:16,combinedScore:190}];
 const html=D.markup({types},'',new Map([['psychic','#ff0066'],['fairy','#ffaacc']]));
 assert.doesNotMatch(html,/pcg-rank-detail-head|<span>属性<\/span>/);assert.equal((html.match(/class="pcg-rank-detail-row"/g)||[]).length,2);
 assert.match(html,/data-compact="true"/);assert.doesNotMatch(html,/class="pcg-rank-detail-type"/);assert.match(html,/aria-label="超能力属性排名"/);
 for(const [type,label,mode,rank] of [['psychic','超能力','power',17],['psychic','超能力','combined',31],['fairy','妖精','power',8],['fairy','妖精','combined',16]]){
 const key=mode==='power'?'威力':'综合';assert.match(html,new RegExp('data-rank-mode="'+mode+'" data-rank-type="'+type+'"[^>]*aria-label="'+label+'系'+key+'第'+rank+'名，打开理论实力榜"><span class="pcg-rank-detail-metric">'+key+'</span><b>第'+rank+'名</b>'));}
 const one=D.markup({types:[{type:'ice',label:'冰',powerRank:2,powerScore:10,combinedRank:null,combinedScore:null}]});assert.match(one,/data-compact="false"/);assert.match(one,/<span class="pcg-rank-detail-type">冰<\/span>/);assert.match(one,/冰系综合暂无/);assert.equal((one.match(/data-rank-mode=/g)||[]).length,1);
});


test('排名行使用真实原生底色，不压暗；亮色与暗色均选择4.5:1可读文字及名次色',()=>{
 const D=runtime().PCG_RANK_DETAIL;const light=D.rankPalette('#98d8d8'),dark=D.rankPalette('#7038f8');
 assert.equal(light.accent,'#98d8d8');assert.equal(dark.accent,'#7038f8');assert.notEqual(light.highlight,dark.highlight);
 const lum=h=>{let x=h.slice(1);if(x.length===3)x=[...x].map(v=>v+v).join('');return x.match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);};
 for(const color of ['#98d8d8','#efb0d1','#ef5b88','#7038f8','#765','#000','#fff','#777','#f5d031','#161824','#85c554','invalid']){
   const p=D.rankPalette(color);for(const fg of [p.ink,p.highlight]){const a=lum(p.accent),b=lum(fg);assert.ok((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,color+' / '+fg);}
 }
 assert.equal(D.rankPalette('background:url(bad)').accent,'#aab5c9');
});

test('双色顺序与真正的原生徽章一致；颜色缺失或同色则保留属性名',()=>{
 const D=runtime().PCG_RANK_DETAIL,types=[{type:'psychic',label:'超能力',powerRank:17,powerScore:150,combinedRank:31,combinedScore:180},{type:'fairy',label:'妖精',powerRank:8,powerScore:170,combinedRank:16,combinedScore:190}];
 const ordered=D.markup({types},'',new Map([['fairy','#da83ae'],['psychic','#f34a87']]));
 assert.ok(ordered.indexOf('妖精属性排名')<ordered.indexOf('超能力属性排名'));assert.match(ordered,/data-compact="true"/);
 const fallback=D.markup({types},'',new Map([['psychic','#abc'],['fairy','#aabbcc']]));
 assert.match(fallback,/data-compact="false"/);assert.match(fallback,/<span class="pcg-rank-detail-type">超能力<\/span>/);
});
