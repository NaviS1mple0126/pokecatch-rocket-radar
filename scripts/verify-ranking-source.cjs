// Read-only build-time audit. Only the reviewed, content-addressed public game assets below
// are accepted. No browser, account, network or game save is provided to the data initializers.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict');
const {source,build}=require('./build-ranking-data.cjs');
const version='0.6.331',buildId='3590dc75ba',appHash='b8edcb91214f91a62c02ff50515eb1cf3e59629691310c64c46f9fdcbf5aab4e',langHash='029542bfc1b8d33665e563958667f6264cbd34ef32fbde967d6368c85c5e1689';
const snapshot=path.join(__dirname,'ranking-source-0.6.331.json');
function reviewed(file,sha){const data=fs.readFileSync(file);assert.equal(crypto.createHash('sha256').update(data).digest('hex'),sha,'Unreviewed game asset: '+path.basename(file));return data.toString('utf8');}
function between(js,first,last){const i=js.indexOf(first),end=js.indexOf(last,i+first.length);assert.ok(i>=0&&end>i,'Missing native initializer: '+first);return js.slice(i,end);}
function extract(app,lang){
  const s=reviewed(app,appHash),locale=reviewed(lang,langHash),ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}});
  assert.ok(s.includes('v'+version+' ·'));const run=code=>vm.runInContext(code,ctx,{timeout:5000});
  run('const t={}; const e=x=>x; const window={};');run(locale);
  // Solely catalogue tables, expanded forms, their learnsets and pure battle move functions.
  run(between(s,',t.POKEDEX=',',t.CONFIG=').slice(1));run(between(s,',t.CONFIG=',',t.ITEM_NAMES=').slice(1));
  run(between(s,',t.TYPES=',',t.TYPE_CHART=').slice(1));
  run(between(s,',t.STATUS=','();const Vd').slice(1)+'()');
  run(between(s,'const a=t.CONFIG,r={};for(const h of t.POKEDEX)',';let i=null;const ot=new WeakSet')+';'+
    between(s,'function Tt(h,$e){if(a.SIGNATURE_POWER','function Ht(h)')+
    between(s,'function xs(h,$e){const gt=Tt(h,$e)','const ws=h=>'));
  const native=JSON.parse(run(`JSON.stringify({mons:t.POKEDEX.map(p=>({id:p.id,name:p.name,types:p.types,stats:p.stats,learnAll:p.learnAll.map(([lv,k])=>[lv,k])})),
    moves:Object.fromEntries(Object.entries(t.MOVES).map(([k,m])=>[k,{type:m.type,cat:m.cat,power:Tt(k),acc:xs(k),blacklisted:a.MOVE_BLACKLIST.includes(k)}])),lang:window.I18N_DATA['zh-Hans'],labels:window.I18N['zh-Hans']})`));
  assert.equal(native.mons.length,910);assert.equal(new Set(native.mons.map(p=>p.id)).size,910);assert.equal(Object.keys(native.moves).length,686);
  return native;
}
function makeSnapshot(native){
  const {data,sha256}=source(),mons=[],moves={};const lang=native.lang;
  const catalog=new Map(data.pokemon.map(p=>[p.id,p]));
  for(const p of native.mons){
    const old=catalog.get(p.id),row={id:p.id};
    if(!old){const name=lang.pokemon?.[p.id]?.[0]??native.labels[p.name];assert.ok(name,'Missing native translated species '+p.id);row.name_zh=name;}
    for(const k of ['types','stats','learnAll'])if(JSON.stringify(old?.[k])!==JSON.stringify(p[k]))row[k]=p[k];
    if(Object.keys(row).length>1)mons.push(row);catalog.delete(p.id);
  }
  assert.equal(catalog.size,0,'Removed species require explicit migration');
  for(const [key,m] of Object.entries(native.moves)){
    const old=data.moves[key],row={};
    if(!old){assert.ok(typeof lang.moves?.[key]==='string','Missing native move '+key);row.name_zh=lang.moves[key];}
    for(const k of ['type','cat','power','acc','blacklisted'])if(old?.[k]!==m[k])row[k]=m[k];
    if(Object.keys(row).length)moves[key]=row;
  }
  assert.ok(Object.keys(data.moves).every(k=>k in native.moves),'Removed move requires explicit migration');
  return {version,build:buildId,baseHash:sha256,appHash,langHash,mons,moves};
}
function verify(app,lang,write=false){
  const native=extract(app,lang),patch=makeSnapshot(native),serialized=JSON.stringify(patch)+'\n';
  if(write)fs.writeFileSync(snapshot,serialized);
  assert.equal(fs.readFileSync(snapshot,'utf8'),serialized,'Ranking snapshot does not match native game');
  const data=build(undefined,'0.6.331'),rows=new Map(data.mons.map(p=>[p[0],p]));
  for(const p of native.mons){const row=rows.get(p.id);assert.ok(row);assert.deepEqual(row[2],p.types);
    assert.deepEqual(row.slice(3,8),['hp','atk','def','spa','spd'].map(k=>p.stats[k]));
    const expected=[...new Set(p.learnAll.filter(([lv,k])=>lv>=0&&lv<=100&&native.moves[k]&&!native.moves[k].blacklisted&&['phys','spec'].includes(native.moves[k].cat)&&native.moves[k].power>0&&p.types.includes(native.moves[k].type)).map(([,k])=>k))].sort();
    assert.deepEqual(row[8].map(i=>data.moves[i][0]),expected,'Level-100 matching STAB moves for '+p.id);}
  for(const [key,,type,cat,power,acc] of data.moves){const x=native.moves[key];assert.deepEqual([type,cat,power,acc],[x.type,x.cat,x.power,x.acc],key);}
  return {version,build:buildId,speciesAndForms:rows.size,nativeMoves:Object.keys(native.moves).length,rankedMoves:data.moves.length};
}
if(require.main===module){const [app,lang,mode]=process.argv.slice(2);if(!app||!lang)throw Error('Pass the reviewed app and zh-Hans bundle paths [--write]');console.log(verify(app,lang,mode==='--write'));}
module.exports={verify};
