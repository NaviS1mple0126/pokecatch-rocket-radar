const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js'),U=require('../nature-ui.js');
test('性格中文名称与加减属性，预测展示减项和所选颜色，不显示糖果入口',()=>{
 assert.equal(U.label('atk','spa'),'固执 · ＋攻击／－特攻');
 assert.match(U.markup(),/口味待补全/);assert.match(U.markup(),/蓝色 · 特攻/);
 assert.match(U.markup(),/补全口味（不吃彩虹）/);assert.doesNotMatch(U.markup(),/升级糖|神奇糖果/);
});
test('口味待补全列表、任意非讨厌色的确认与无彩虹预算',async()=>{
 const scope='1:2|all',uid='own-25',mon={uid,id:25,baseId:25,level:100,shiny:true,td:3,taste:{h:'atk',up:{spd:15},n:7,sw:{}},eligible:true};
 const stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 const snapshot={scope,sourceReady:true,safe:true,observedAt:4000,mon,stock,forecast:[]};
 const rows=[{...mon,nature:{up:'spd',dn:'atk',boostTotal:.15},boostTotal:.15,needsTopUp:true},{uid:'full',id:6,level:100,nature:{up:'atk',dn:'spa',boostTotal:.2},boostTotal:.2,needsTopUp:false}];
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),started=[];
 const session={state:()=>({phase:'off',working:false,blocked:null}),pulse(){},stop(){},async start(c){started.push(c);return true;}};
 const bound=U.bind(id=>elements.get(id),{session,planner:P,clock:()=>4000,scopeRead:()=>scope,visible:()=>true,inventoryRead:()=>({scope,filter:'topup',shinyOnly:false,complete:true,rows,total:2,offset:0,nextOffset:null}),statusRead:()=>snapshot});
 get('filter').value='topup';get('horizon').value='15';get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 assert.match(get('list').innerHTML,/own-25/);assert.doesNotMatch(get('list').innerHTML,/data-nature-uid="full"/);
 get('list').onclick({target:{closest:()=>({dataset:{natureUid:uid}})}});
 assert.equal(get('mode').value,'topup');
 get('flavor').value='spa';get('flavor').onchange();
 assert.match(get('target-label').textContent,/内敛.*特攻/);
 assert.match(get('plan').innerHTML,/蓝色|蓝色口味/);
 assert.equal(get('start').disabled,true);get('tradeoff').checked=true;get('tradeoff').onchange();get('confirm').checked=true;get('confirm').onchange();
 await get('start').onclick();assert.equal(started.length,1);assert.equal(started[0].allowRainbow,false);assert.equal(started[0].maxRainbow,0);assert.equal(started[0].target.up,'spa');assert.equal(started[0].target.dn,'atk');
});
