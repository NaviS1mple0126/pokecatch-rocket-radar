const test=require('node:test'),assert=require('node:assert/strict'),P=require('../nature-planner.js'),U=require('../nature-ui.js');
test('性格中文名称与加减属性，预测展示减项和所选颜色，不显示糖果入口',()=>{
 assert.equal(U.label('atk','spa'),'固执 · ＋攻击／－特攻');
 assert.match(U.markup(),/口味待补全/);assert.match(U.markup(),/蓝色 · 特攻/);
 assert.match(U.markup(),/补全口味（不吃彩虹）/);assert.doesNotMatch(U.markup(),/升级糖|神奇糖果|id="pc-nature-tradeoff"|id="pc-nature-confirm"/);
});
test('口味待补全列表、任意非讨厌色的确认与无彩虹预算',async()=>{
 const scope='1:2|all',uid='own-25',mon={uid,id:25,baseId:25,level:100,shiny:true,td:3,taste:{h:'atk',up:{spd:15},n:7,sw:{}},eligible:true};
 const stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 const snapshot={scope,sourceReady:true,safe:true,observedAt:4000,mon,stock,forecast:[],recommendation:{output:{kind:"single",up:"atk",dn:"spa"},support:{up:"spd",dn:"spe"},detail:{stats:{hp:200,atk:130,def:100,spa:150,spd:120,spe:90},move:{key:"unknown-key",category:"spec",power:95,accuracy:80,stab:true}}}};
 const rows=[{...mon,nature:{up:'spd',dn:'atk',boostTotal:.15},boostTotal:.15,needsTopUp:true},{uid:'full',id:6,level:100,nature:{up:'atk',dn:'spa',boostTotal:.2},boostTotal:.2,needsTopUp:false}];
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),started=[];
 const session={state:()=>({phase:'off',working:false,blocked:null}),pulse(){},stop(){},async start(c){started.push(c);return true;}};
 const bound=U.bind(id=>elements.get(id),{session,planner:P,clock:()=>4000,scopeRead:()=>scope,visible:()=>true,inventoryRead:()=>({scope,filter:'topup',shinyOnly:false,complete:true,rows,total:2,offset:0,nextOffset:null}),statusRead:()=>snapshot});
 get('filter').value='topup';get('horizon').value='15';get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 assert.match(get('list').innerHTML,/own-25/);assert.doesNotMatch(get('list').innerHTML,/data-nature-uid="full"/);
 get('list').onclick({target:{closest:()=>({dataset:{natureUid:uid}})}});
 assert.equal(get('mode').value,'topup');
 assert.match(get('recommendation').innerHTML,/输出.*固执/);assert.doesNotMatch(get('recommendation').innerHTML,/自大/);
 assert.match(get('recommendation').innerHTML,/HP.*200.*攻击.*130.*防御.*100.*特攻.*150.*特防.*120.*速度.*90/);
 assert.match(get('recommendation').innerHTML,/主力招式.*特攻.*本系.*威力 95.*命中 80%/);assert.doesNotMatch(get('recommendation').innerHTML,/unknown-key/);assert.equal(get('flavor').value,'');assert.equal(get('start').textContent,'开始喂食');
 get('flavor').value='spa';get('flavor').onchange();
 assert.match(get('target-label').textContent,/内敛.*特攻/);
 assert.match(get('plan').innerHTML,/蓝色|蓝色口味/);
 assert.equal(get('start').disabled,false);assert.equal(get('start').textContent,'开始喂食');assert.match(get('plan').innerHTML,/预计消耗.*原有口味变化/);
 const priorPlan=get('plan').innerHTML,priorTarget=get('target-label').textContent;
 get('recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'support'}})}});
 assert.match(get('recommendation').innerHTML,/辅助.*自大/);assert.doesNotMatch(get('recommendation').innerHTML,/固执/);
 assert.equal(get('plan').innerHTML,priorPlan);assert.equal(get('target-label').textContent,priorTarget);assert.equal(get('flavor').value,'spa');
 // Pressing an older plan must not consent to a newly displayed plan.
 get('start').onpointerdown({button:0});snapshot.stock[P.ITEM.spa]--;bound.pulse(true);
 await get('start').onclick();assert.equal(started.length,0);assert.match(get('status').textContent,/方案有变化/);
 await get('start').onclick({isTrusted:false});assert.equal(started.length,0);
 // The explicit overwrite warning and preview are visible before the single click.
 assert.equal(get('start').textContent,'开始喂食');get('start').onpointerdown({button:0});await get('start').onclick();
 assert.equal(started.length,1);assert.equal(started[0].allowRainbow,false);assert.equal(started[0].maxRainbow,0);assert.equal(started[0].target.up,'spa');assert.equal(started[0].target.dn,'atk');assert.equal(started[0].target.allowTradeoff,true);
});


test('无损补全与会清空已培养口味的彩虹重抽都只需要明确一次点击',async()=>{
 const scope='1:2|all',uid='x',mon={uid,id:25,baseId:25,level:100,td:3,taste:{h:'atk',up:{spa:15},n:7,sw:{}},eligible:true};
 const stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 const snapshot={scope,sourceReady:true,safe:true,observedAt:4000,mon,stock,forecast:P.forecast({uid,td:3,taste:mon.taste},()=>.1,15)};
 const rows=[{...mon,nature:{up:'spa',dn:'atk',boostTotal:.15},boostTotal:.15,needsTopUp:true}];
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),started=[];
 const session={state:()=>({phase:'off',working:false,blocked:null}),pulse(){},stop(){},async start(c){started.push(c);return true;}};
 const bound=U.bind(id=>elements.get(id),{session,planner:P,clock:()=>4000,scopeRead:()=>scope,visible:()=>true,
   inventoryRead:()=>({scope,filter:'topup',shinyOnly:false,complete:true,rows,total:1,offset:0,nextOffset:null}),statusRead:()=>snapshot});
 get('filter').value='topup';get('horizon').value='15';get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 get('list').onclick({target:{closest:()=>({dataset:{natureUid:uid}})}});get('flavor').value='spa';get('flavor').onchange();
 assert.equal(get('start').disabled,false);assert.equal(get('start').textContent,'开始喂食');await get('start').onclick();assert.equal(started.length,1);assert.equal(started[0].target.allowTradeoff,false);
 get('mode').value='predict';get('mode').onchange();
 const step=snapshot.forecast.find(r=>r.taste.h!=='spa');assert.ok(step);
 get('forecast').onclick({target:{closest:()=>({dataset:{natureTd:String(step.td)}})}});
 assert.equal(get('start').disabled,false);assert.match(get('plan').innerHTML,/清空已培养口味/);
 assert.equal(get('start').textContent,'开始喂食');await get('start').onclick();assert.equal(started.length,2);assert.equal(started[1].target.allowTradeoff,true);assert.ok(started[1].maxRainbow>0);
});


test('性格默认每页10只、未来10次，推荐减项随输出辅助切换高亮',()=>{
 const scope='1:2|all',stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 const rows=Array.from({length:21},(_,i)=>({uid:'mon-'+i,id:25,baseId:25,level:100,eligible:true,td:0,taste:null}));
 const forecast=Array.from({length:15},(_,i)=>({td:i+1,taste:{h:['spa','spe','def'][i%3],up:{atk:10},n:0,sw:{}}}));
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),reads=[];
 const bound=U.bind(id=>elements.get(id),{session:{state:()=>({phase:'off',working:false,blocked:null}),pulse(){},stop(){}},planner:P,clock:()=>4000,scopeRead:()=>scope,visible:()=>true,
   inventoryRead:()=>({scope,filter:'ranked',shinyOnly:false,complete:true,rows,total:21,offset:0,nextOffset:null}),
   statusRead:req=>{reads.push(req);return {scope,sourceReady:true,safe:true,observedAt:4000,mon:rows.find(r=>r.uid===req.uid),stock,forecast,recommendation:{output:{kind:'single',up:'atk',dn:'spa'},support:{up:'spd',dn:'spe'}}};}});
 get('filter').value='ranked';bound.pulse(true);
 assert.match(U.markup(),/option value="10" selected>未来10次/);
 const count=()=>[...get('list').innerHTML.matchAll(/data-nature-uid=/g)].length;
 assert.equal(count(),10);assert.equal(get('page').textContent,'1 / 3');
 get('next').onclick();assert.equal(count(),10);get('next').onclick();assert.equal(count(),1);assert.equal(get('page').textContent,'3 / 3');
 get('list').onclick({target:{closest:()=>({dataset:{natureUid:'mon-20'}})}});
 assert.equal(reads.at(-1).horizon,10);
 assert.equal([...get('forecast').innerHTML.matchAll(/data-nature-td=/g)].length,11);
 const highlighted=()=>[...get('forecast').innerHTML.matchAll(/data-nature-td="(\d+)"[^>]*data-recommended="true"/g)].map(m=>Number(m[1]));
 assert.deepEqual(highlighted(),[1,4,7,10]);const prior=reads.length;
 get('recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'support'}})}});
 assert.deepEqual(highlighted(),[2,5,8]);assert.equal(reads.length,prior);
 get('horizon').value='15';get('horizon').onchange();assert.equal(reads.at(-1).horizon,15);
 assert.equal([...get('forecast').innerHTML.matchAll(/data-nature-td=/g)].length,16);
});

test('已授权喂食只有完成或已核实消费后结束才重读一次，保留筛选角色、页码及最终详情',async()=>{
 let scope='1:2|all',time=4000,phase='off',working=false,spentFlavor=0,spentRainbow=0,cfg=null,reads=0,pulses=0;
 const taste={h:'atk',up:{spa:23},n:8,sw:{}},stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 let completedMon=null,rows=Array.from({length:21},(_,i)=>({uid:'mon-'+i,id:25,baseId:25,level:100,shiny:true,td:0,taste,eligible:true,needsTopUp:true}));
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),started=[];
 const session={state:()=>({phase,working,blocked:null,spentFlavor,spentRainbow,cfg}),pulse(){pulses++;},stop(){phase='off';},async start(c){cfg=c;spentFlavor=spentRainbow=0;phase='running';started.push(c);return true;}};
 const bound=U.bind(id=>elements.get(id),{session,planner:P,clock:()=>time,scopeRead:()=>scope,visible:()=>true,
   inventoryRead:input=>{reads++;return {scope,filter:input.filter,shinyOnly:input.shinyOnly,complete:true,rows,total:rows.length,offset:0,nextOffset:null};},
   statusRead:req=>({scope,sourceReady:true,safe:true,observedAt:time,mon:rows.find(m=>m.uid===req.uid)||(completedMon?.uid===req.uid?completedMon:null),stock,forecast:[],recommendation:{output:{kind:'single',up:'spa',dn:'atk'},support:{up:'def',dn:'spe'},detail:{stats:{hp:210,atk:150,def:120,spa:completedMon?.uid===req.uid?180:170,spd:100,spe:90}}}})});
 const select=id=>get('list').onclick({target:{closest:()=>({dataset:{natureUid:id}})}});
 const start=async id=>{select(id);get('flavor').value='spa';get('flavor').onchange();assert.equal(get('start').disabled,false);await get('start').onclick();};
 get('filter').value='topup';get('search').value='25';get('shiny').checked=true;get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 get('next').onclick();get('next').onclick();assert.equal(get('page').textContent,'3 / 3');
 select('mon-20');get('recommendation').onclick({target:{closest:()=>({dataset:{natureRole:'support'}})}});
 await start('mon-20');assert.equal(reads,1);assert.equal(get('refresh').disabled,true);assert.equal(get('start').hidden,true);assert.equal(get('stop').hidden,false);
 const beforeTick=pulses,beforeList=get('list').innerHTML;bound.tick();bound.tick();assert.equal(pulses,beforeTick+2);assert.equal(reads,1);assert.equal(get('list').innerHTML,beforeList);
 for(let i=0;i<3;i++){spentFlavor++;time+=600;bound.pulse(true);assert.equal(reads,1);}
 completedMon={...rows.find(m=>m.uid==='mon-20'),taste:{...taste,up:{spa:25}}};rows=rows.filter(m=>m.uid!=='mon-20');phase='done';working=true;bound.pulse(true);assert.equal(reads,1);
 working=false;bound.pulse(true);assert.equal(reads,2);assert.equal(get('page').textContent,'2 / 2');assert.equal(get('selected').hidden,false);assert.equal(get('start').disabled,true);assert.match(get('current').innerHTML,/特攻 ＋20%/);
 assert.equal(get('start').hidden,true);assert.equal(get('stop').hidden,true);assert.match(get('plan').innerHTML,/喂食完成.*彩虹 0 颗、蓝色 3 颗.*0 对战点/);
 assert.equal(get('filter').value,'topup');assert.equal(get('search').value,'25');assert.equal(get('shiny').checked,true);assert.equal(get('refresh').disabled,false);
 assert.match(get('recommendation').innerHTML,/HP.*210.*攻击.*150.*防御.*120.*特攻.*180.*特防.*100.*速度.*90/);
 const frozen=get('current').innerHTML;completedMon=null;assert.doesNotMatch(get('list').innerHTML,/mon-20/);bound.pulse(true);assert.equal(reads,2);assert.equal(get('current').innerHTML,frozen);
 const afterDone=pulses;bound.tick();assert.equal(pulses,afterDone);
 select('mon-19');assert.match(get('recommendation').innerHTML,/辅助.*悠闲/);
 // Explicit pause before any native success does not rescan. A partial verified run does.
 await start('mon-19');phase='off';bound.pulse(true);assert.equal(reads,2);
 await start('mon-19');spentRainbow=1;phase='off';bound.pulse(true);assert.equal(reads,3);assert.equal(get('selected').hidden,false);
 assert.equal(started.length,3);
 // Changing account during a session clears the previous run; the new account scans only once.
 await start('mon-19');spentFlavor=1;scope='9:9|all';rows=[];bound.pulse(true);assert.equal(reads,4);assert.equal(get('selected').hidden,true);
 bound.pulse(true);assert.equal(reads,4);assert.doesNotMatch(get('list').innerHTML,/mon-/);
});

test('主队、活动队伍与电脑实时位置变化同步列表且均能授权；培养位置仍只能看',async()=>{
 const scope='1:2|all',uid='actual-team',stock=Object.fromEntries(P.ITEMS.map(k=>[k,100]));
 let mon={uid,id:25,baseId:25,level:100,td:3,taste:{h:'atk',up:{spa:23},n:8,sw:{}},eligible:true,location:'team'};
 const rows=[{...mon,location:'pc',needsTopUp:true}];
 const elements=new Map([...U.markup().matchAll(/id="([^"]+)"/g)].map(m=>[m[1],{value:'',checked:false,hidden:false,disabled:false,innerHTML:'',textContent:''}]));
 const get=id=>elements.get('pc-nature-'+id),started=[];
 const session={state:()=>({phase:'off',working:false,blocked:null}),pulse(){},stop(){},async start(c){started.push(c);return true;}};
 const read=()=>({scope,sourceReady:true,safe:true,observedAt:4000,mon,stock,forecast:[]});
 const bound=U.bind(id=>elements.get(id),{session,planner:P,clock:()=>4000,scopeRead:()=>scope,visible:()=>true,
  inventoryRead:()=>({scope,filter:'topup',shinyOnly:false,complete:true,rows,total:1,offset:0,nextOffset:null}),
  statusRead:()=>mon.eligible?read():{...read(),mon:null},previewRead:()=>({...read(),complete:true,readOnly:true})});
 get('filter').value='topup';get('reserve-rainbow').value=get('reserve-flavor').value='0';bound.pulse(true);
 get('list').onclick({target:{closest:()=>({dataset:{natureUid:uid}})}});
 assert.match(get('list').innerHTML,/队伍/);assert.doesNotMatch(get('list').innerHTML,/电脑|仅查看/);
 get('flavor').value='spa';get('flavor').onchange();assert.equal(get('start').disabled,false);
 await get('start').onclick();assert.equal(started.length,1);assert.equal(started[0].uid,uid);
 mon={...mon,location:'reserved',eligible:true};bound.pulse(true);
 assert.match(get('list').innerHTML,/活动队伍/);assert.doesNotMatch(get('list').innerHTML,/仅查看/);assert.equal(get('start').disabled,false);
 mon={...mon,location:'nursery',eligible:false};bound.pulse(true);
 assert.match(get('list').innerHTML,/培育屋 · 仅查看/);assert.equal(get('start').disabled,true);
 mon={...mon,location:'team',eligible:true};bound.pulse(true);
 assert.match(get('list').innerHTML,/队伍/);assert.doesNotMatch(get('list').innerHTML,/仅查看/);assert.equal(get('start').disabled,false);
 mon={...mon,location:'pc'};bound.pulse(true);assert.match(get('list').innerHTML,/电脑/);assert.doesNotMatch(get('list').innerHTML,/队伍/);
});
