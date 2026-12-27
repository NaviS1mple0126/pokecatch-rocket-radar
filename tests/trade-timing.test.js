const test=require('node:test'),assert=require('node:assert/strict');
require('../trade-plan.js');
const {listingTime}=globalThis.PCG_TRADE_PLAN,M=60000,H=60*M,T=Date.UTC(2026,11,25,11);
const rule={life:180,jitter:.2,tick:[0,20,8,12],min:[3,3,3,12],slow:[3,3,3,12],first:[0,.06,.13,.8],floor:[0,.009,.009,.12],decay:.82,target:[180,180,90,120],after:.25};
function frame(levels=[0,3,3,3,0,0,0]){
 const rows=levels.map((level,i)=>({start:T+i*H,level,speed:[.6,1,1.6,2.5][level]}));
 return {policy:'smart',job:{kind:'post',demand:1,demandMinutes:20,want:1},now:T+55*M,resetAt:T+12*H,verified:true,market:{...rows[0],end:T+H,future:rows.slice(1),listing:rule}};
}
test('同一片即将火爆行情：整段有效期改善才等；本来就能享受后续匹配速率不额外等',()=>{
 const x=frame();assert.deepEqual([listingTime(x).wait,listingTime(x).at],[true,T+H]);
 assert.equal(listingTime({...x,job:{...x.job,demandMinutes:4},now:T+50*M}).wait,false);
 assert.equal(listingTime(frame([1,1,1,1,1,1,1])).wait,false);
});
test('保底、高需求、立即模式、即时交换、每日重置前和最长等待上限均不延迟',()=>{
 const x=frame();for(const patch of [{policy:'now'},{job:{...x.job,demand:3}},{job:{...x.job,matchSure:true}},{job:{kind:'instant'}},{resetAt:x.now+9*M},{firstWait:x.now-90*M}])assert.equal(listingTime({...x,...patch}).wait,false);
});
test('显式氛围门槛：预报未知时不猜，下一活跃时复核，允许重置前防浪费',()=>{
 const x=frame([0,1,2,3,0,0,0]);assert.equal(listingTime({...x,policy:'active'}).at,T+2*H);
 assert.equal(listingTime({...frame([2]),policy:'active'}).wait,false);
 assert.equal(listingTime({...x,policy:'active',market:null}).wait,true);
 assert.equal(listingTime({...x,policy:'active',market:null,resetAt:x.now+5*M}).wait,false);
});
test('未知机制、首轮抖动异常、市场时刻错位、断档或未来不足以覆盖完整寿命，不假造延迟收益',()=>{
 const x=frame();for(const patch of [{verified:false},{market:null},{market:{...x.market,listing:{...rule,jitter:2}}},{market:{...x.market,future:[null,...x.market.future]}},{market:{...x.market,future:x.market.future.slice(0,2)}},{market:{...x.market,start:T-H}},{job:{...x.job,demand:0}}])assert.equal(listingTime({...x,...patch}).wait,false);
});
