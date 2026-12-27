const test=require('node:test'),assert=require('node:assert/strict'),R=require('../nature-recommendation.js'),U=require('../nature-ui.js');
function fixture(){
 const mon={uid:'test-mon',id:373,level:80,rank:3,shiny:true,taste:{h:'def',up:{atk:4},n:2},moves:['old']};
 const DEX={373:{types:['dragon','flying'],stats:{atk:135,spa:110,def:80,spd:80}}};
 const MOVES={claw:{cat:'phys',type:'dragon',power:90,acc:100},beam:{cat:'spec',type:'dragon',power:90,acc:95},sleep:{cat:'status',type:'normal'},bad:{cat:'spec',type:'dragon',power:999,acc:100},future:{cat:'spec',type:'dragon',power:999,acc:100}};
 const calls=[],stats={atk:300,spa:250,def:180,spd:190};
 const game={DEX,statsOf(m,ignoreCaps){assert.notEqual(m,mon);assert.equal(m.level,100);assert.equal(ignoreCaps,true);assert.equal(m.taste,null);m.moves.push('mutated clone');return stats;},learnAllOf(m){assert.equal(m.taste,null);return [[1,'claw'],[30,'beam'],[40,'sleep'],[50,'bad'],[101,'future']];},
 movePower(key,m){assert.equal(m.taste,null);calls.push(key);return MOVES[key].power;},moveAcc(key){return MOVES[key].acc;},
 save(){throw Error('read-only recommendation attempted save');},useMystery(){throw Error('no feeding');},feedTaste(){throw Error('no feeding');}};
 return {mon,env:{game,config:{MAX_LEVEL:100,MOVE_BLACKLIST:['bad']},namespace:{MOVES}},stats,calls};
}
test('参考实际游戏满级招式、命中和本系，按双攻种族值修正并提供较弱防御辅助；不修改精灵',()=>{
 const {mon,env,calls}=fixture(),before=JSON.stringify(mon);
 const r=R.recommend(env,mon);assert.deepEqual(r.output,{kind:'single',up:'atk',dn:'spa'});assert.deepEqual(r.support,{up:'def',dn:'spe'});assert.equal(r.detail.move.key,'claw');
 assert.deepEqual(calls,['claw','beam']);assert.equal(JSON.stringify(mon),before);
 assert.match(U.recommendationMarkup(R.recommend(env,mon),'output'),/输出.*固执/);
 assert.match(U.recommendationMarkup(R.recommend(env,mon),'support'),/辅助.*悠闲/);
});
test('物特攻接近给双刀建议；只有变化招式提供辅助；黑名单、缺失接口和不可核实数据不猜',()=>{
 const {mon,env,stats}=fixture();stats.spa=300;stats.def=200;stats.spd=180;env.game.DEX[373].stats.spa=135;
 const mixed=R.recommend(env,mon);assert.deepEqual(mixed.output,{kind:'mixed'});assert.deepEqual([mixed.detail.moves.atk.key,mixed.detail.moves.spa.key],['claw','beam']);assert.deepEqual(mixed.support,{up:'spd',dn:'spe'});
 assert.match(U.recommendationMarkup(mixed,'output'),/双攻接近/);assert.match(U.recommendationMarkup(mixed,'support'),/自大/);
 env.game.learnAllOf=()=>[[1,'sleep']];assert.deepEqual(R.recommend(env,mon),{output:null,support:{up:'spd',dn:'spe'}});
 env.game.learnAllOf=()=>[[1,'absent']];assert.equal(R.recommend(env,mon),null);
 assert.equal(U.recommendationMarkup(null),'');
});

test('真实源缺少培育屋容器时不触发原生异色统计的懒初始化',()=>{
 const {mon,env}=fixture();let calls=0;const native=env.game.statsOf;
 env.game.statsOf=(m,ignoreCaps)=>{calls++;return native(m,ignoreCaps);};env.save={mons:[mon]};
 assert.equal(R.recommend(env,mon),null);assert.equal(calls,0);assert.equal(env.save.pension,undefined);
 env.save.pension={mons:[]};assert.equal(R.recommend(env,mon).output.up,'atk');assert.equal(calls,1);
});

test('当前能力值保持真实面板；满级主力招式忽略当前等级、禁用招式和活动等级限制',()=>{
 const {mon,env}=fixture(),before=JSON.stringify(mon);
 env.game.cardStats=m=>{assert.equal(m.taste.h,'def');assert.equal(m.rank,3);m.moves.push('clone only');return {hp:999,atk:310,def:180,spa:250,spd:190,spe:177};};
 env.game.mainMove=()=>{throw Error('不能读取当前主力招式');};
 env.namespace.MOVES.frost={cat:'phys',type:'dragon',power:140,acc:82};
 env.game.learnAllOf=m=>{assert.equal(m.level,100);assert.deepEqual(m.ban,[]);return [[1,'claw'],[94,'frost'],[101,'future']];};
 let r=R.recommend(env,mon);
 assert.deepEqual(r.detail.stats,{hp:999,atk:310,def:180,spa:250,spd:190,spe:177});assert.deepEqual(r.detail.move,{key:'frost',category:'phys',power:140,accuracy:82,stab:true,level:94,maxLevel:100});assert.deepEqual(r.detail.stabMoves,[{type:'dragon',move:r.detail.move},{type:'flying',move:null}]);
 assert.match(U.recommendationMarkup(r),/满级主力招式.*Lv\.94 学会.*物攻.*本系.*威力 140/);
 env.namespace.MOVES.frost.type='water';
 r=R.recommend(env,mon);assert.equal(r.detail.move.key,'claw','不因面板威力大而忽略本系与命中');
 env.game.learnAllOf=()=>[[1,'absent']];r=R.recommend(env,mon);assert.equal(r.output,null);assert.equal(r.detail.stats.spe,177);assert.equal(r.detail.move,null);
 assert.equal(JSON.stringify(mon),before);
});

test('暗黑酋雷姆 Lv.52：未来冰冻伏特是满级主力，交错闪电不再误导性格预览',()=>{
 const mon={uid:'black-kyurem',id:64601,level:52,ban:['freeze-shock'],taste:{h:'def',up:{atk:4},n:2}},before=JSON.stringify(mon);
 const moves={
  'fusion-bolt':{cat:'phys',type:'electric',power:100,acc:89.0909090909091},
  'freeze-shock':{cat:'phys',type:'ice',power:140,acc:81.81818181818181},
  'draco-meteor':{cat:'spec',type:'dragon',power:130,acc:83.63636363636364},
  'outrage':{cat:'phys',type:'dragon',power:120,acc:85.45454545454545},
  'icicle-spear':{cat:'phys',type:'ice',power:77.5,acc:93.18181818181819}
 };
 const species={types:['dragon','ice'],stats:{atk:170,spa:120},learnAll:[[50,'fusion-bolt'],[65,'icicle-spear'],[85,'draco-meteor'],[90,'outrage'],[94,'freeze-shock']]};
 const env={config:{MAX_LEVEL:100,MOVE_BLACKLIST:[]},moves,game:{DEX:{64601:species},statsOf:(m,ignoreCaps)=>{assert.equal(m.level,100);assert.equal(ignoreCaps,true);assert.equal(m.taste,null);assert.deepEqual(m.ban,[]);return {atk:345,spa:245,def:205,spd:185};},cardStats:()=>({hp:761,atk:367,def:221,spa:261,spd:198,spe:208}),movePower:k=>moves[k].power,moveAcc:k=>moves[k].acc,learnOf:()=>{throw Error('当前配招不是完整技能表');}}};
 const r=R.recommend(env,mon);assert.equal(r.output.up,'atk');assert.equal(r.detail.move.key,'freeze-shock');assert.equal(r.detail.move.level,94);assert.equal(r.detail.stats.atk,367);
 assert.match(U.recommendationMarkup(r),/满级主力招式.*Lv\.94 学会.*物攻.*本系.*威力 140.*命中 81.8%/);
 assert.equal(JSON.stringify(mon),before);
 delete species.learnAll;assert.equal(R.recommend(env,mon).detail.move,null,'缺少完整表时不可将当前招式伪装成满级主力');
});


test('超级大钢蛇两个本系独立选满级最佳招式，统一物攻推荐，不遗漏较早学会的铁尾',()=>{
 const mon={uid:'mega-steelix',id:72081,level:60},moves={
  'earthquake':{cat:'phys',type:'ground',power:100,acc:89.090909},
  'iron-tail':{cat:'phys',type:'steel',power:100,acc:89.090909},
  'iron-head':{cat:'phys',type:'steel',power:80,acc:92.72727},
  'mud-slap':{cat:'spec',type:'ground',power:20,acc:100}
 };
 const species={types:['steel','ground'],stats:{atk:125,spa:55},learnAll:[[69,'earthquake'],[88,'iron-tail'],[20,'iron-head'],[1,'mud-slap']]};
 const env={config:{MAX_LEVEL:100,MOVE_BLACKLIST:[]},moves,game:{DEX:{72081:species},statsOf:()=>({atk:255,spa:115,def:465,spd:195}),cardStats:()=>({hp:715,atk:255,def:465,spa:115,spd:195,spe:65}),movePower:key=>moves[key].power,moveAcc:key=>moves[key].acc}};
 const before=JSON.stringify(mon),r=R.recommend(env,mon);assert.deepEqual(r.output,{kind:'single',up:'atk',dn:'spa'});assert.deepEqual(r.detail.stabMoves.map(x=>[x.type,x.move.key,x.move.category]),[['steel','iron-tail','phys'],['ground','earthquake','phys']]);
 const html=U.recommendationMarkup(r,'output',mon.level);assert.match(html,/钢系.*iron-tail.*尚未达到学习等级.*地面系.*earthquake.*尚未达到学习等级/);assert.equal((html.match(/尚未达到学习等级/g)||[]).length,2);assert.match(html,/固执/);assert.equal(JSON.stringify(mon),before);
});
test('双本系分类不同还需能力值与有效输出接近；明显物攻优势只推荐固执，两系仍展示',()=>{
 const {mon,env,stats}=fixture();env.namespace.MOVES.air={cat:'spec',type:'flying',power:120,acc:100};env.game.learnAllOf=()=>[[1,'claw'],[45,'air']];
 env.game.DEX[373].stats.spa=135;stats.spa=300;env.namespace.MOVES.air.power=90;
 const r=R.recommend(env,mon);assert.deepEqual(r.output,{kind:'mixed'});assert.equal(r.detail.splitStab,true);assert.deepEqual([r.detail.moves.atk.key,r.detail.moves.spa.key],['claw','air']);
 assert.match(U.recommendationMarkup(r),/双本系物特分歧.*龙系.*claw.*物攻.*飞行系.*air.*特攻/);
 // Even a powerful special move that compensates for weak special attack
 // does not qualify as two equal directions when the stat itself is far lower.
 stats.spa=150;env.namespace.MOVES.air.power=180;const strong=R.recommend(env,mon);assert.deepEqual(strong.output,{kind:'single',up:'atk',dn:'spa'});assert.equal(strong.detail.splitStab,undefined);assert.equal(strong.detail.stabMoves.length,2);assert.match(U.recommendationMarkup(strong),/固执.*龙系.*claw.*飞行系.*air/);
 stats.spa=300;env.namespace.MOVES.air.power=45;assert.equal(R.recommend(env,mon).output.up,'atk','能力接近但另一系输出差距大，仍只给优势方向');
 env.game.learnAllOf=()=>[[1,'claw'],[45,'absent']];assert.equal(R.recommend(env,mon),null);
});
