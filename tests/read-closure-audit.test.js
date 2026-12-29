'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
test('只读闭包审查：局部改名可比较；遮蔽、简写键、外部依赖、规则常数、重复锚点不能混为相同逻辑',()=>{
 const code=`
 const {analyze}=require('./scripts/audit-read-closures.cjs'),assert=require('node:assert/strict');
 const spec={fixture:['get']};
 const make=body=>'!function(){'+body+';ns.Game={get:read}}()';
 const b=make('const calc=k=>k*2,read=k=>{let a=k;{let k=4;a+=calc(k)}return {rate:a}}');
 const inspect=s=>analyze(s,spec).fixture;
 const base=inspect(b),same=b.replaceAll('calc','weight').replaceAll(/\\bk\\b/g,'value').replaceAll(/\\ba\\b/g,'answer');
 assert.equal(inspect(same).shapeDigest,base.shapeDigest);
 for(const s of [b.replace('let k=4','let j=4'),b.replace('rate:a','a'),b.replace('k*2','k*3'),b.replace('calc(k)','other(k)'),b.replace('rate:a','rate:a,other:k')])assert.notEqual(inspect(s).shapeDigest,base.shapeDigest);
 assert.ok(inspect(b.replace('calc(k)','game[k]')).unresolved.includes('动态索引待核'));
 assert.throws(()=>inspect(b+';'+b),/锚点/);assert.throws(()=>inspect(b.replace('ns.Game','ns.Other')),/锚点/);
 assert.deepEqual(base.grants,[]);assert.deepEqual(inspect(make('const read=k=>ns.Game.save(k)')).grants,[]);
 `;
 const r=spawnSync(process.execPath,['--expose-internals','-e',code],{cwd:require('node:path').resolve(__dirname,'..'),encoding:'utf8'});assert.equal(r.status,0,r.stderr);
});
