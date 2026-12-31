// 只读实力榜：两份已审查的原生 0.6.40 原包，以无网络合成账号运行原生图鉴和招式函数。
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {openHistoricalGame}=require('./historical-game-harness.cjs'),{fixture}=require('./verify-historical-road-runtime.cjs'),{catalog,build}=require('./build-ranking-data.cjs');
const hashes=['279cf4daccc126b521cc522d9eab0b46a28fc6f61db3fe986e8ccc383f02138b','95b6422fe049dd5f13948a18e9efe90ca6c09f76d7edf0008c0235b67ff78336'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),oldPath=path.join(__dirname,'ranking-source-0.6.331.json'),outPath=path.join(__dirname,'ranking-source-0.6.40.json');
function extract(file,expected){
 const raw=fs.readFileSync(file);assert.equal(hash(raw),expected,'原包摘要未审查');
 const h=openHistoricalGame(file,fixture(),{fullModules:true,originalBusiness:true,clockFixture:true});
 const result=h.runJSON(`(()=>{const before=JSON.stringify(T.Game.S),mons=T.POKEDEX.map(p=>({id:p.id,types:p.types,stats:p.stats,learnAll:p.learnAll.map(([lv,k])=>[lv,k])})),moves=Object.fromEntries(Object.entries(T.MOVES).map(([k,m])=>[k,{type:m.type,cat:m.cat,power:T.Game.movePower(k),acc:T.Game.moveAcc(k),blacklisted:T.CONFIG.MOVE_BLACKLIST.includes(k)}]));if(before!==JSON.stringify(T.Game.S))throw Error('只读检查改动存档');return {mons,moves}})()`);
 assert.equal(result.mons.length,910);assert.equal(new Set(result.mons.map(p=>p.id)).size,910);assert.equal(Object.keys(result.moves).length,686);return result;
}
function verify(first,second,write=false){
 const native=extract(second,hashes[1]);assert.deepEqual(extract(first,hashes[0]),native,'两份新版原包数值不同');
 const {data}=catalog(undefined,'0.6.331'),known=new Map(data.pokemon.map(p=>[p.id,p])),mons=[],moves={};
 for(const p of native.mons){const prev=known.get(p.id);assert.ok(prev,'新物种须核实中文译名');known.delete(p.id);const row={id:p.id};for(const k of ['types','stats','learnAll'])if(JSON.stringify(prev[k])!==JSON.stringify(p[k]))row[k]=p[k];if(Object.keys(row).length>1)mons.push(row);}
 assert.equal(known.size,0);assert.deepEqual(Object.keys(data.moves).sort(),Object.keys(native.moves).sort());
 for(const [k,p] of Object.entries(native.moves)){const row={};for(const f of ['type','cat','power','acc','blacklisted'])if(data.moves[k][f]!==p[f])row[f]=p[f];if(Object.keys(row).length)moves[k]=row;}
 const patch={version:'0.6.40',build:hashes[1].slice(0,10),baseHash:hash(fs.readFileSync(oldPath)),appHash:hashes[1],reviewedHashes:hashes,mons,moves},serialized=JSON.stringify(patch)+'\n';
 if(write)fs.writeFileSync(outPath,serialized);assert.equal(fs.readFileSync(outPath,'utf8'),serialized);
 const rank=build(),rows=new Map(rank.mons.map(p=>[p[0],p]));for(const p of native.mons){const row=rows.get(p.id);assert.ok(row);assert.deepEqual(row[2],p.types);assert.deepEqual(row.slice(3,8),['hp','atk','def','spa','spd'].map(k=>p.stats[k]));
  const keys=[...new Set(p.learnAll.filter(([lv,k])=>lv>=0&&lv<=100&&native.moves[k]&&!native.moves[k].blacklisted&&['phys','spec'].includes(native.moves[k].cat)&&native.moves[k].power>0&&p.types.includes(native.moves[k].type)).map(([,k])=>k))].sort();assert.deepEqual(row[8].map(i=>rank.moves[i][0]),keys);}
 for(const [key,,type,cat,power,acc] of rank.moves){const p=native.moves[key];assert.deepEqual([type,cat,power,acc],[p.type,p.cat,p.power,p.acc]);}
 return {version:patch.version,build:patch.build,reviewedHashes:hashes,changedMons:mons.length,changedMoves:Object.keys(moves),verifiedMons:rows.size,nativeMoves:Object.keys(native.moves).length,rankedMoves:rank.moves.length};
}
if(require.main===module){const [first,second,mode]=process.argv.slice(2);console.log(JSON.stringify(verify(first,second,mode==='--write')));}
module.exports={verify};
