// 仅比较文本，不执行任何变体；真实原包执行由固定摘要的历史回放单独覆盖。
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
require('../native-nursery-guest.js');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const source=fs.readFileSync(process.argv[2],'utf8'),check=s=>PCG_NATIVE_NURSERY_GUEST.compatibleSource(s,hash(s),hash);
(async()=>{
 const build=hash(source),base=await check(source);
 assert.ok(base?.guest&&base.collect&&base.read===build,'先提供受审查的正式原包');
 const change=(needle,replacement)=>{
  const i=source.indexOf(needle,source.indexOf('.Screens='));
  assert(i>=0&&i<source.indexOf('.FriendLend='));
  return source.slice(0,i)+replacement+source.slice(i+needle.length);
 };
 const caption=change('.textContent="OK"','.textContent="确认"'),cosmetic=await check(caption);
 assert.notEqual(hash(caption),build);assert.ok(cosmetic?.guest&&cosmetic.collect);assert.equal(cosmetic.read,hash(caption));
 const screen=change('.textContent="OK"','.textContent=someNewValue()'),readonly=await check(screen);
 assert.equal(readonly?.read,null);assert.equal(readonly?.guest,null);assert.equal(readonly?.collect,false);
 const rule=source.replace('EGG_MIN:240','EGG_MIN:300');assert.notEqual(rule,source);assert.equal(await check(rule),null);
 const account=source.replace('.FriendLend=function(){','.FriendLend=function(){/*审查变更*/');assert.equal(await check(account),null);
 console.log(JSON.stringify({origin:build,cosmetic:'read+native recheck',screenLogic:'no forecast',pensionChange:'denied',friendChange:'denied'}));
})().catch(e=>{console.error(e);process.exitCode=1;});
