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
 assert.match(el['pc-rank-rows'].innerHTML,new RegExp('data-rank-id="'+chosen.id+'" data-rank-focus="true"[\\s\\S]*?#'+chosen.combinedRank+'<'));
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
 assert.match(el['pc-rank-rows'].innerHTML,new RegExp('data-rank-id="73731" data-rank-focus="true"[\\s\\S]*?#'+row.combinedRank+'<'));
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
 const css=fs.readFileSync(path.join(repo,'ranking.css'),'utf8'),native=css.split('/* Compact native-style rank pills')[1].split('#pc-hud .pc-rank-row')[0];
 assert.match(native,/> \.dc-top > \.dc-id > \.pcg-rank-detail-link/);
 assert.match(native,/flex-wrap:wrap/);assert.match(native,/border-radius:6px/);assert.match(native,/font-size:13px/);assert.match(native,/background:var\(--pcg-rank-accent/);assert.doesNotMatch(native,/padding:5px 7px/);
});

test('computer rank chips use gold, silver and bronze only at ranks one through three',()=>{
 const D=runtime().PCG_RANK_DETAIL,types=[1,2,3,4].map((n,i)=>({type:'water',label:'水',powerRank:n,powerScore:100-i,combinedRank:n,combinedScore:100-i}));
 const m=D.markup({types});for(const n of [1,2,3])assert.match(m,new RegExp('data-medal="'+n+'">#'+n));assert.match(m,/<b>#4<\/b>/);assert.doesNotMatch(m,/data-medal="4"/);
});
