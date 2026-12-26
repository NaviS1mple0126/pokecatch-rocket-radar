const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { harness } = require('./native-navigation-harness.cjs');
require('../today-tasks.js');
const today = globalThis.PCG_TODAY_TASKS;
function native() {
  const h = harness(), ns = h.namespace;
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../today-friend-gifts.js'), 'utf8'), h.native);
  const users = [{ status:'accepted', gin:true, gn:2, uid:'private-one' },
    { status:'accepted', gday:true, gsoon:true, uid:'private-two' },{status:'pending', gin:true}];
  ns.Cloud = { user:{id:'private-account'}, friends:{loaded:true,list:users} };
  ns.Clock = {sure:true}; ns.Game.time = () => Date.now(); let sentToday=false;
  ns.FriendGifts = { ready:()=>ns.Cloud.friends.list.filter(x=>x.status==='accepted'&&x.gin).reduce((n,x)=>n+(x.gn||1),0),
    sendable:()=>sentToday?[]:ns.Cloud.friends.list.filter(x=>x.status==='accepted'&&!x.gday) };
  for (const k of ['send','openAll','refresh','gift','openGifts']) {
    ns.FriendGifts[k]=ns.Cloud.friends[k]=()=>assert.fail('gift action: '+k);
  }
  const read=()=>h.bridge.dailyStatus();
  return {h,ns,users,read,sent:value=>{sentToday=value;}};
}
test('每日待办原生桥只传原生按钮计数；同一好友的两份礼物算两份，明日到账与申请不算',()=>{
  const {ns,users,read,sent}=native(), plain=x=>JSON.parse(JSON.stringify(x));
  const gifts=()=>plain(read().gifts);
  assert.deepEqual(gifts(),{state:'ready',incoming:2,sendable:1});
  assert.doesNotMatch(JSON.stringify(gifts()),/private/);
  sent(true);assert.deepEqual(gifts(),{state:'ready',incoming:2,sendable:0});
  users[0].gin=false;const status=read(),task=today.compute(status).tasks.find(x=>x.id==='gifts');
  assert.equal(task.state,'done');assert.deepEqual(task.details,{incoming:0,sendable:0});
  ns.Cloud.friends.list=[];assert.deepEqual(gifts(),{state:'ready',incoming:0,sendable:0});
});
test('旧列表跨账号或跨巴黎日、未加载、掉线与原生不确定时不显示假零',()=>{
  const {ns,read,h}=native(), project=h.native.PCG_TODAY_FRIEND_GIFTS.snapshot;
  assert.equal(project(ns,'2026-12-26').state,'ready');assert.equal(project(ns,'2026-12-27').state,'sync');
  ns.Cloud.friends.list=[];assert.equal(project(ns,'2026-12-27').state,'ready');
  ns.Cloud.user.id='other';assert.equal(project(ns,'2026-12-27').state,'sync');
  ns.Cloud.friends.list=[];ns.Cloud.friends.loaded=false;assert.equal(read().gifts.state,'sync');
  ns.Cloud.friends.loaded=true;ns.Cloud.waiting=true;assert.equal(read().gifts.state,'sync');
  ns.Cloud.waiting=false;ns.FriendGifts.ready=()=>NaN;assert.equal(read().gifts.state,'sync');
  ns.FriendGifts.ready=()=>{throw new Error('unavailable');};assert.equal(read().gifts.state,'sync');
  ns.Cloud.user=null;const s=read();assert.equal(s.gifts.state,'sign-in');
  const t=today.compute(s).tasks.find(x=>x.id==='gifts');assert.equal(t.state,'await-page');assert.equal(t.progress,null);
});
