const test=require('node:test'),assert=require('node:assert/strict'),R=require('../nature-recommendation.js'),U=require('../nature-ui.js');
function fixture(){
 const mon={uid:'test-mon',id:373,level:80,rank:3,shiny:true,taste:{h:'def',up:{atk:4},n:2},moves:['old']};
 const DEX={373:{types:['dragon','flying'],stats:{atk:135,spa:110,def:80,spd:80}}};
 const MOVES={claw:{cat:'phys',type:'dragon',power:90,acc:100},beam:{cat:'spec',type:'dragon',power:90,acc:95},sleep:{cat:'status',type:'normal'},bad:{cat:'spec',type:'dragon',power:999,acc:100},future:{cat:'spec',type:'dragon',power:999,acc:100}};
 const calls=[],stats={atk:300,spa:250,def:180,spd:190};
 const game={DEX,statsOf(m){assert.notEqual(m,mon);assert.equal(m.taste,null);m.moves.push('mutated clone');return stats;},learnAllOf(m){assert.equal(m.taste,null);return [[1,'claw'],[30,'beam'],[40,'sleep'],[50,'bad'],[101,'future']];},
 movePower(key,m){assert.equal(m.taste,null);calls.push(key);return MOVES[key].power;},moveAcc(key){return MOVES[key].acc;},
 save(){throw Error('read-only recommendation attempted save');},useMystery(){throw Error('no feeding');},feedTaste(){throw Error('no feeding');}};
 return {mon,env:{game,config:{MAX_LEVEL:100,MOVE_BLACKLIST:['bad']},namespace:{MOVES}},stats,calls};
}
test('参考实际游戏满级招式、命中和本系，按双攻种族值修正并提供较弱防御辅助；不修改精灵',()=>{
 const {mon,env,calls}=fixture(),before=JSON.stringify(mon);
 assert.deepEqual(R.recommend(env,mon),{output:{kind:'single',up:'atk',dn:'spa'},support:{up:'def',dn:'spe'}});
 assert.deepEqual(calls,['claw','beam']);assert.equal(JSON.stringify(mon),before);
 assert.match(U.recommendationMarkup(R.recommend(env,mon),'output'),/输出.*固执/);
 assert.match(U.recommendationMarkup(R.recommend(env,mon),'support'),/辅助.*悠闲/);
});
test('物特攻接近给双刀建议；只有变化招式提供辅助；黑名单、缺失接口和不可核实数据不猜',()=>{
 const {mon,env,stats}=fixture();stats.spa=300;stats.def=200;stats.spd=180;env.game.DEX[373].stats.spa=135;
 const mixed=R.recommend(env,mon);assert.deepEqual(mixed,{output:{kind:'mixed'},support:{up:'spd',dn:'spe'}});
 assert.match(U.recommendationMarkup(mixed,'output'),/双攻接近/);assert.match(U.recommendationMarkup(mixed,'support'),/自大/);
 env.game.learnAllOf=()=>[[1,'sleep']];assert.deepEqual(R.recommend(env,mon),{output:null,support:{up:'spd',dn:'spe'}});
 env.game.learnAllOf=()=>[[1,'absent']];assert.equal(R.recommend(env,mon),null);
 assert.equal(U.recommendationMarkup(null),'');
});

test('真实源缺少培育屋容器时不触发原生异色统计的懒初始化',()=>{
 const {mon,env}=fixture();let calls=0;const native=env.game.statsOf;
 env.game.statsOf=m=>{calls++;return native(m);};env.save={mons:[mon]};
 assert.equal(R.recommend(env,mon),null);assert.equal(calls,0);assert.equal(env.save.pension,undefined);
 env.save.pension={mons:[]};assert.equal(R.recommend(env,mon).output.up,'atk');assert.equal(calls,1);
});

test('当前个体能力值来自电脑原生卡片，主力招式按原生含本系、命中及配招选择',()=>{
 const {mon,env}=fixture(),before=JSON.stringify(mon);
 env.game.cardStats=m=>{assert.equal(m.taste.h,'def');assert.equal(m.rank,3);m.moves.push('clone only');return {hp:999,atk:310,def:180,spa:250,spd:190,spe:177};};
 env.game.mainMove=m=>{assert.equal(m.taste.h,'def');assert.equal(m.moves.length,1);return {key:'dragon-claw',cat:'phys',type:'dragon',power:90,acc:100};};
 let r=R.recommend(env,mon);
 assert.deepEqual(r.detail,{stats:{hp:999,atk:310,def:180,spa:250,spd:190,spe:177},move:{key:'dragon-claw',category:'phys',power:90,accuracy:100,stab:true}});
 env.game.mainMove=()=>({key:'beam',cat:'spec',type:'water',power:120,acc:90});
 r=R.recommend(env,mon);assert.deepEqual(r.detail.move,{key:'beam',category:'spec',power:120,accuracy:90,stab:false});
 env.game.learnAllOf=()=>[[1,'absent']];r=R.recommend(env,mon);assert.equal(r.output,null);assert.equal(r.detail.stats.spe,177);
 assert.equal(JSON.stringify(mon),before);
});
