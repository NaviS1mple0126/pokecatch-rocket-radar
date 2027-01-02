'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const generator=require('../scripts/build-ranking-data.cjs');
const repo=path.resolve(__dirname,'..');
function fixture(){
  const ctx={PCG_BERRIES:{scope:s=>s?.owner||''},PCG_SHINY_INVENTORY:{individuals:s=>s.mons},window:null};ctx.window=ctx;
  vm.createContext(ctx);
  for(const f of ['ranking-data.js','ranking.js'])vm.runInContext(fs.readFileSync(path.join(repo,f),'utf8'),ctx,{filename:f});
  return ctx;
}
test('ranking data is reproducible and covers source types, moves, all source species and forms',()=>{
  const generated=generator.build(),source=generator.source().data;
  assert.equal(fs.readFileSync(path.join(repo,'ranking-data.js'),'utf8'),generator.generate());
  assert.equal(generated.types.length,18);assert.equal(generated.mons.length,910);
  assert.ok(generated.mons.some(r=>r[0]===150));assert.ok(generated.mons.some(r=>r[0]===35101));
  assert.equal(generated.version,'0.6.40');assert.equal(source.meta.version,'0.6.251'); // offline engine snapshot stays isolated
  for(const [id,,types,,,,,,moves] of generated.mons){
    assert.ok(Number.isSafeInteger(id));for(const i of moves)assert.ok(types.includes(generated.moves[i][2]));
  }
});
test('level-100 best matching STAB move uses relevant attack, accuracy and effective move power',()=>{
 const {PCG_RANKING:R}=fixture(),types=[['fire','火'],['water','水']];
 const moves=[['x','甲','fire','phys',50,100],['y','乙','fire','spec',100,80],['z','丙','water','spec',200,100]];
 const mons=[[1,'一',['fire'],50,30,40,80,40,[0,1,2]],[2,'二',['fire'],100,70,80,40,80,[0]]];
 const all=R.calculate({types,moves,mons}),rows=all.get('fire');
 const one=rows.power.find(x=>x.id===1),two=rows.power.find(x=>x.id===2);
 assert.equal(one.power,100*0.8*1.5*(80*2+5));
 assert.equal(one.skills[0].key,'y');assert.equal(one.skills.length,2);
 assert.equal(one.combined,one.power*(50*2+110)*(40*2+5+40*2+5));
 assert.equal(two.power,50*1.5*(70*2+5));assert.equal(one.powerScore,100);assert.equal(rows.combined[0].combinedScore,100);
});
test('all 18 types sorted independently with separate rankings and scores, and filters never rerank',()=>{
 const {PCG_RANKING:R}=fixture(),all=R.rankings();assert.equal(all.size,18);
 for(const [type,rows] of all){
   assert.ok(rows.power.length>0);assert.ok(rows.combined.length>0);
   for(const mode of ['power','combined']){
     const ranks=rows[mode];assert.equal(ranks[0][mode+'Score'],100);
     for(let i=0;i<ranks.length;i++){const r=ranks[i];assert.equal(r.type,type);assert.ok(r.types.includes(type));assert.equal(r[mode+'Rank'],i+1);if(i)assert.ok(ranks[i-1][mode]>=r[mode]||Math.abs(ranks[i-1][mode+'Score']-r[mode+'Score'])<=1e-9);}
     const chosen=ranks[Math.min(6,ranks.length-1)];const filtered=R.filterRows(ranks,{ownedOnly:true,owned:new Set([chosen.id])});
     assert.equal(filtered.length,1);assert.equal(filtered[0][mode+'Rank'],chosen[mode+'Rank']);
   }
 }
});
test('owned-only filter uses actual current account inventory, reset on account change and unknown data',()=>{
 const ctx=fixture(),R=ctx.PCG_RANKING,ids=['type','mode','search','owned','prev','next','rows','status','page'];
 const el=Object.fromEntries(ids.map(k=>['pc-rank-'+k,{value:'',checked:false,innerHTML:'',textContent:''}]));
 let save={owner:'a',mons:[{id:6}]};const get=k=>el['pc-rank-'+k],bound=R.bind(k=>el[k],()=>save);
 get('type').value='fire';get('mode').value='power';bound.pulse();assert.ok(!get('owned').disabled);
 get('owned').checked=true;get('owned').onchange();assert.match(get('rows').innerHTML,/喷火龙/);assert.match(get('status').textContent,/共 1 /);
 get('search').value='喷火龙';save={owner:'b',mons:[]};bound.pulse();assert.equal(get('owned').checked,false);assert.equal(get('search').value,'');
 save=null;bound.pulse();assert.ok(get('owned').disabled);assert.match(get('status').textContent,/库存待核实/);
});
test('ranking UI includes filter and pagination controls, and static estimates clearly disclosed',()=>{
 const {PCG_RANKING:R}=fixture();const html=R.markup();for(const id of ['type','mode','search','owned','prev','next','rows','status','page'])assert.match(html,new RegExp('id="pc-rank-'+id+'"'));
 assert.match(html,/游戏 0\.6\.40 版数据/);assert.match(html,/理论比较，不等于实际胜率/);
 const escaped=R.rowsMarkup([{id:1,name:'<bad>',types:['fire'],type:'fire',skills:[{label:'<badmove>',category:'phys',power:1,accuracy:1,attack:1,value:1}],panel:{hp:1,def:1,spd:1},powerRank:1,combinedRank:1,powerScore:100,combinedScore:100}],new Set(),'power');
 assert.doesNotMatch(escaped,/<bad>/);assert.match(escaped,/&lt;bad&gt;/);assert.match(escaped,/pc-rank-number" data-podium="1">第1名</);assert.doesNotMatch(escaped,/data-medal/);
});


test('榜单前三名仅按当前威力/综合原始排名显示金银铜徽标，筛选不重新编号',()=>{
 const {PCG_RANKING:R}=fixture(),all=R.rankings().get('fire');
 for(const mode of ['power','combined']){
  const rows=all[mode].slice(0,4),html=R.rowsMarkup(rows,new Set(),mode);
  for(let medal=1;medal<=3;medal++)assert.match(html,new RegExp('data-podium="'+medal+'">第'+medal+'名'));
  assert.match(html,/pc-rank-number">第4名/);
  assert.doesNotMatch(R.rowsMarkup([rows[3]],new Set(),mode),/data-podium/);
  assert.match(R.rowsMarkup([rows[1]],new Set(),mode,rows[1].id),/data-podium="2">第2名/);
 }
 const css=fs.readFileSync(path.join(repo,'ranking.css'),'utf8');
 for(let medal=1;medal<=3;medal++)assert.ok(css.includes('#pc-hud #pc-rank-rows .pc-rank-number[data-podium="'+medal+'"]'));
 assert.doesNotMatch(css,/#modal-root[^\n]*data-podium/);
});

test('幽灵综合完全同分时本系输出优先，起源骑拉帝纳排在普通形态之前',()=>{
 const {PCG_RANKING:R}=fixture(),ghost=R.rankings().get('ghost'),origin=ghost.combined[0],altered=ghost.combined[1];
 assert.equal(origin.id,48701);assert.equal(altered.id,487);assert.equal(origin.combined,altered.combined);
 assert.equal(origin.combinedScore,100);assert.equal(altered.combinedScore,100);assert.ok(origin.power>altered.power);
 assert.equal(R.speciesRanks(48701).types.find(t=>t.type==='ghost').combinedRank,1);
 assert.equal(R.speciesRanks(487).types.find(t=>t.type==='ghost').combinedRank,2);
 assert.equal(origin.powerRank,3);assert.equal(altered.powerRank,11);
 assert.match(R.markup(),/综合同分时优先本系威力/);
});

test('0.6.40 retains reviewed Mega attack and signature moves in the leaderboard and species lookup',()=>{
 const c=fixture(),r=c.PCG_RANKING,data=c.PCG_RANKING_DATA,n=new Map(data.mons.map(p=>[p[0],p]));
 assert.equal(n.get(73031)[4],147);assert.equal(n.get(73081)[4],140);assert.equal(n.get(90125)[1],'圣诞皮卡丘');
 const cases=[['fairy',716,1,'geomancy',130],['fairy',73031,4,'play-rough',90],['fighting',73081,5,'high-jump-kick',130],
   ['flying',717,3,'oblivion-wing',150],['dark',72001,1,'hyperspace-fury',105]];
 for(const [t,id,place,key,power] of cases){const row=r.rankings().get(t).power[place-1];
   assert.equal(row.id,id);assert.equal(row.skills[0].key,key);assert.equal(row.skills[0].power,power);
   assert.ok(r.rowsMarkup([row],new Set(),'power').includes('第'+place+'名'));}
 assert.equal(new Set(data.mons.map(p=>p[0])).size,910);
});

test('实力榜快照在 Windows 签出后保留用于摘要校验的 LF 行尾',()=>{
 for(const version of ['0.6.331','0.6.40']){
   const bytes=fs.readFileSync(path.join(repo,'scripts','ranking-source-'+version+'.json'));
   assert.equal(bytes.includes(13),false,version);
   assert.equal(bytes.at(-1),10,version);
 }
});

test('0.6.40 native balance changes refresh the ranking and leave the old source immutable',()=>{
 const data=generator.build(),old=generator.build(undefined,'0.6.331'),m=new Map(data.mons.map(p=>[p[0],p])),moves=new Map(data.moves.map(p=>[p[0],p]));
 assert.equal(data.build,'95b6422fe0');assert.equal(old.version,'0.6.331');assert.equal(old.mons.find(p=>p[0]===289)[4],160);
 for(const [id,atk] of [[184,90],[289,100],[308,100],[660,95]])assert.equal(m.get(id)[4],atk);
 assert.equal(m.get(289)[6],60);assert.equal(moves.get('geomancy')[3],'spec');assert.equal(moves.get('geomancy')[4],130);
 assert.equal(moves.get('heat-crash')[4],80);assert.equal(moves.get('crush-grip')[4],120);
});

test('搜索和持有条件与属性/口径依次展示，当前口径高亮而两种理论名次都保留',()=>{
 const {PCG_RANKING:R}=fixture(),html=R.markup(),pos=k=>html.indexOf('id="pc-rank-'+k+'"');
 assert.ok(pos('search')<pos('owned')&&pos('owned')<pos('type')&&pos('type')<pos('mode'));
 assert.match(html,/非实际胜率/);
 const row=R.rankings().get('fire').combined[0],power=R.rowsMarkup([row],new Set([row.id]),'power'),combined=R.rowsMarkup([row],new Set([row.id]),'combined');
 assert.match(power,/data-rank-metric="power" data-current="true"/);assert.match(power,/data-rank-metric="combined" data-current="false"/);
 assert.match(combined,/data-rank-metric="power" data-current="false"/);assert.match(combined,/data-rank-metric="combined" data-current="true"/);
 assert.match(combined,new RegExp('威力第 '+row.powerRank+' 名 · 综合第 '+row.combinedRank+' 名'));
});
