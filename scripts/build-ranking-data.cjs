// Extract only the read-only ranking tables from the bundled historical offline data.
'use strict';
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib'), crypto = require('node:crypto');
const ROOT = path.resolve(__dirname, '..');
function source(file = path.join(ROOT, 'sandbox/elite-data.js')) {
  const encoded = fs.readFileSync(file,'utf8').match(/unpackJson\('([A-Za-z0-9+/=]+)'\)/)?.[1];
  if (!encoded) throw Error('Unexpected offline source');
  const compressed = Buffer.from(encoded,'base64');
  return {data:JSON.parse(zlib.gunzipSync(compressed)),sha256:crypto.createHash('sha256').update(compressed).digest('hex')};
}
const oldSnapshot=path.join(__dirname,'ranking-source-0.6.331.json'),modernSnapshot=path.join(__dirname,'ranking-source-0.6.40.json');
function catalog(file,version='0.6.40') {
  const {data,sha256}=source(file), oldBytes=fs.readFileSync(oldSnapshot), patch=JSON.parse(oldBytes);
  if(patch.baseHash!==sha256)throw Error('Ranking delta does not match the bundled baseline');
  const apply=delta=>{const byId=new Map(data.pokemon.map(p=>[p.id,p]));
    for(const row of delta.mons){const old=byId.get(row.id);if(old)Object.assign(old,row);else data.pokemon.push(row);}
    for(const [key,row] of Object.entries(delta.moves))data.moves[key]=Object.assign(data.moves[key]||{},row);};
  apply(patch);if(version==='0.6.331')return {data,patch};
  if(version!=='0.6.40')throw Error('Unknown ranking version');
  const modern=JSON.parse(fs.readFileSync(modernSnapshot,'utf8'));
  if(modern.baseHash!==crypto.createHash('sha256').update(oldBytes).digest('hex'))throw Error('Modern ranking delta does not match verified source');
  apply(modern);return {data,patch:modern};
}
function build(file,version) {
  const {data,patch}=catalog(file,version);
  const types=Object.entries(data.types).map(([key, row])=>[key,row.name_zh]);
  const validTypes=new Set(types.map(x=>x[0])), used=new Set();
  const validMove=m=>m&&!m.blacklisted&&['phys','spec'].includes(m.cat)&&validTypes.has(m.type)&&Number.isFinite(m.power)&&m.power>0&&Number.isFinite(m.acc)&&m.acc>0&&m.acc<=100;
  const mons=data.pokemon.filter(p=>Number.isSafeInteger(p.id)&&p.id>0&&typeof p.name_zh==='string'&&Array.isArray(p.types)&&p.types.length&&p.types.every(t=>validTypes.has(t))&&['hp','atk','def','spa','spd'].every(k=>Number.isFinite(p.stats?.[k])&&p.stats[k]>0)).map(p=>{
    // Native mainMove accepts level-zero evolution/morph moves as already learned.
    const learn=[...new Set((p.learnAll||[]).filter(([lv,key])=>Number.isFinite(lv)&&lv>=0&&lv<=100&&validMove(data.moves[key])&&p.types.includes(data.moves[key].type)).map(([,key])=>key))].sort();
    learn.forEach(key=>used.add(key));return {p,learn};
  }).sort((a,b)=>a.p.id-b.p.id);
  const keys=[...used].sort(), ids=new Map(keys.map((key,i)=>[key,i]));
  const moves=keys.map(key=>{const m=data.moves[key];return [key,m.name_zh||m.name_fr||key,m.type,m.cat,m.power,m.acc];});
  return {version:patch.version,build:patch.build,sourceHash:patch.appHash,types,moves,mons:mons.map(({p,learn})=>[p.id,p.name_zh,p.types,p.stats.hp,p.stats.atk,p.stats.def,p.stats.spa,p.stats.spd,learn.map(key=>ids.get(key))])};
}
function generate(file){return '// Generated from verified native game data by scripts/build-ranking-data.cjs; do not edit.\n(function(root){root.PCG_RANKING_DATA='+JSON.stringify(build(file))+';})(typeof window!=="undefined"?window:globalThis);\n';}
if(require.main===module){const output=path.join(ROOT,'ranking-data.js'), text=generate();if(process.argv.includes('--check')){if(fs.readFileSync(output,'utf8')!==text)throw Error('Ranking data does not match its bundled source');console.log('Ranking data matches bundled source');}else fs.writeFileSync(output,text,'utf8');}
module.exports={source,catalog,build,generate};
