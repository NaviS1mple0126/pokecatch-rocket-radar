// Static audit of selected historical tables against a caller-supplied public bundle.
// Deliberately does not execute the game or infer current LearnAll/form inheritance.
'use strict';
const fs=require('node:fs'), crypto=require('node:crypto'), assert=require('node:assert/strict');
const {source}=require('./build-ranking-data.cjs');
function literal(s,marker){
  const pos=s.indexOf(marker);
  if(pos<0)throw Error('Missing marker '+marker);
  const from=pos+marker.length, start=s[from];
  if(!['{','['].includes(start))throw Error('Unexpected literal '+marker);
  let stack=[],inString=false,escaped=false;
  for(let i=from;i<s.length;i++){
    const c=s[i];
    if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')inString=false;continue;}
    if(c==='"'){inString=true;continue;}
    if(c==='['||c==='{')stack.push(c);
    if(c===']'||c==='}'){
      if(stack.pop()!==(c===']'?'[':'{'))throw Error('Invalid bracket '+marker);
      if(!stack.length)return s.slice(from,i+1);
    }
  }
  throw Error('Incomplete literal '+marker);
}
function jsonish(text){
  // Only known static config and property arrays with strings, identifiers and numbers.
  const json=text.replace(/"(?:[^"\\]|\\.)*"|([A-Za-z_$][\w$]*)(?=\s*:)|1\/0/g,(match,key)=>key?JSON.stringify(key):match==='1/0'?'null':match);
  return JSON.parse(json);
}
function verify(file){
  const js=fs.readFileSync(file,'utf8'),{data}=source();
  const dex=literal(js,'a.POKEDEX='), moves=literal(js,'a.MOVES=');
  const monRe=/\{id:(\d+),name:"(?:[^"\\]|\\.)*",key:"(?:[^"\\]|\\.)*",types:(\[[^\]]*\]),stats:(\{[^{}]*\})/g;
  const byId=new Map(data.pokemon.filter(p=>!p.is_form&&p.id<=721).map(p=>[p.id,p]));
  const seen=new Set();
  for(const [,id,type,stats] of dex.matchAll(monRe)){
    const n=Number(id);if(n>721)continue;
    const p=byId.get(n);assert.ok(p,'Unexpected species '+n);assert.ok(!seen.has(n),'Duplicate species '+n);seen.add(n);
    assert.deepEqual(JSON.parse(type),p.types,'Types '+n);assert.deepEqual(jsonish(stats),p.stats,'Stats '+n);
  }
  assert.equal(seen.size,721,'Base species count');
  const moveRe=/(?:"((?:[^"\\]|\\.)*)"|([\w$]+)):\{name:"(?:[^"\\]|\\.)*",type:"([^"]+)",power:(\d+),acc:(\d+),cat:"([^"]+)"\}/g;
  const checked=new Set();
  for(const [,quoted,bare,type,power,acc,cat] of moves.matchAll(moveRe)){
    const key=quoted??bare,m=data.moves[key];if(!m)throw Error('Unknown current move '+key);
    assert.ok(!checked.has(key),'Duplicate move '+key);checked.add(key);assert.deepEqual([type,Number(power),Number(acc),cat],[m.type,m.power_raw,m.acc_raw,m.cat],key);
  }
  assert.equal(checked.size,663,'Current raw moves count');
  for(const key of ['ACC_CURVE','MOVE_POWER_OVERRIDES','SIGNATURE_POWER','MULTI_HIT','MOVE_BLACKLIST','MOVE_LEVELS'])
    assert.deepEqual(jsonish(literal(js,key+':')),data.config[key],key);
  return {sha256:crypto.createHash('sha256').update(js).digest('hex'),baseSpecies:seen.size,rawMoves:checked.size,configTables:6,historicalVersion:data.meta.version,limitation:'LearnAll inheritance and forms not independently verified'};
}
if(require.main===module){if(!process.argv[2])throw Error('Pass public bundle path');console.log(JSON.stringify(verify(process.argv[2]),null,2));}
module.exports={literal,jsonish,verify};
