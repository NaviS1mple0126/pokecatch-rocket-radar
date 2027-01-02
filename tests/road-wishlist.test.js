const test=require('node:test'),assert=require('node:assert/strict');
const {load,save}=require('./helpers.cjs');
const {boot}=require('./hud-selection-fixture.cjs');
function mock(items,ready=true){return {scope:s=>s?.trainer?.id?String(s.trainer.id):'',get:()=>({ready,items}),familyRoot:(_s,id)=>({2:1,3:1}[id]||id),priority(a,id,r){const i=a.findIndex(x=>x.mode==='mon'?x.id===id:x.id===r);return i<0?Infinity:i;}};}
function wishFixture(){
 const c=load(),S=save(),P=c.PCG_ROAD_DISPLAY_PLAN,base=100,K=200;
 S.adv.capture={on:true,shiny:true};const items=[{mode:'mon',id:25,name:'皮卡丘'},{mode:'fam',id:1,name:'妙蛙种子'}];c.PCG_WISHLIST=mock(items);
 const held=new Set(),full=new Set(),bad=new Set(),fruit=new Set();
 c.PCG_CAPTURE_OUTCOME.evaluate=(_s,row)=>({state:bad.has(row.id)?'flee':'catch',withoutBerry:!fruit.has(row.id),dependency:fruit.has(row.id),weight:1});
 const inv={inspect:id=>({held:Number(held.has(id)),otherHeld:0,registered:true,gain:0}),bonusGain:()=>0,roadFamily:id=>({owned:id===1?1:0,remaining:full.has(id)?0:2})};
 const row=(id,K=200,probability=1)=>({id,name:c.PC_DATA[id].n,rate:255,probability,chId:0,j:2,entryK:K-2});
 const odds={next:scan=>scan.merged?.[0],eligible:()=>true};
 return {c,S,P,base,K,items,held,full,bad,fruit,inv,row,odds};
}
test('按愿望顺序优先，家族匹配精确根；已满足形态、满家族、果依赖、脱球与随机候选均跳过',()=>{
 const h=wishFixture(),{P,S,base,K,items,row,odds,inv}=h;
 const rows=[row(2),row(25),row(10)];
 const pick=(r=rows,filter={})=>P.wishedRow(r,base,K,S,odds,filter,inv,items);
 assert.equal(pick().id,25);assert.equal(pick().wishlistTarget,true);
 h.held.add(25);assert.equal(pick().id,2);h.held.clear();
 h.full.add(25);assert.equal(pick().id,2);h.full.clear();
 h.bad.add(25);assert.equal(pick().id,2);h.bad.clear();
 h.fruit.add(25);assert.equal(pick().id,2);h.fruit.clear();
 assert.equal(pick([row(25,K,.5),row(2)]).id,2);
 assert.equal(pick(rows,{name:'不存在'}),null);
 S.adv.capture.shiny=false;assert.equal(pick(),null);
});
test('前12个闪点窗口内顺序优先于更早低优先愿望；无安全愿望回原推荐；已锁定K不改',()=>{
 const h=wishFixture(),{P,S,row,base,items,odds,inv}=h;
 const scan={merged:[{gap:100,tier:0},{gap:200,tier:0}]};
 const args={save:S,base,scan,odds,includeNonBonusForms:'bonus',allowFallback:true,wishItems:items,inventoryFor:()=>inv,
  routingFor:hit=>({species:[row(hit.gap===100?2:25,base+hit.gap)]})};
 assert.equal(P.planNext(args).next.gap,200);
 assert.equal(P.planNext({...args,track:{id:2,K:200,manual:true,fixedTarget:true}}).next.gap,100);
 h.full.add(25);assert.equal(P.planNext(args).next.gap,100);
 h.full.add(2);assert.equal(P.planNext(args).wish,undefined);
});
test('真实HUD：关闭自动时清单无动作，开启等待清单；读取后按愿望推荐，编辑不更换当前目标',async()=>{
 let items=[{mode:'mon',id:25,name:'皮卡丘'}],ready=false;
 const w=mock(items);w.get=()=>({ready,items});
 const h=boot({empty:true,setup(c){c.PCG_WISHLIST=w;c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});}});
 const get=id=>h.elements.get('pc-'+id),s=h.snapshot();
 h.setSave({...s,dex:Object.fromEntries(Object.keys(h.ctx.PC_DATA).map(id=>[id,{shiny:true}])),adv:{...s.adv,capture:{on:true,shiny:true}}});
 h.ready();await new Promise(setImmediate);h.tick();
 assert.equal(get('auto-track').checked,false);assert.deepEqual(h.actions,[]);
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.deepEqual(h.selected(),[]);
 ready=true;h.tick();assert.deepEqual(h.selected(),['25']);assert.match(get('track').innerHTML,/愿望清单优先/);
 items=[{mode:'mon',id:1,name:'妙蛙种子'}];h.tick();assert.deepEqual(h.selected(),['25']);assert.deepEqual(h.actions,[]);
});
test('愿望编辑UI：名字搜索、精确形态/家族添加、移动删除只保存偏好，切账号不能提交旧清单按钮',async()=>{
 const c=load(),elements=new Map();let s=save(),rows=[],writes=[],fail=false;
 class El{
  constructor(){this.ownerDocument=doc;this.value='';this.children=[];this.disabled=false;this.textContent='';}
  append(...args){this.children.push(...args);}
  replaceChildren(...args){this.children=args;this.value=args[0]?.value||'';}
  setAttribute(){}
 }
 const doc={createElement:()=>new El()},get=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id);};
 const w=mock(rows);w.get=()=>({ready:true,items:rows});
 w.add=async(kind,scope,e)=>{if(fail)return {ok:false,reason:'已达上限'};writes.push([kind,scope,'add',e]);rows=[...rows,e];return {ok:true};};
 w.move=async(kind,scope,e,delta)=>{writes.push([kind,scope,'move',e,delta]);const i=rows.findIndex(x=>x.id===e.id&&x.mode===e.mode);[rows[i],rows[i+delta]]=[rows[i+delta],rows[i]];return {ok:true};};
 w.remove=async(kind,scope,e)=>{writes.push([kind,scope,'remove',e]);rows=rows.filter(x=>x.id!==e.id||x.mode!==e.mode);return {ok:true};};
 c.PCG_WISHLIST=w;const ui=c.PCG_ROAD_DISPLAY_PLAN.bindWishUI({get,read:()=>s});
 ui.render(s);const query=get('pc-road-wish-search'),match=get('pc-road-wish-match'),list=get('pc-road-wish-list');
 query.value='25';query.oninput();match.value='25';get('pc-road-wish-add').onclick();await new Promise(setImmediate);
 query.value='2';query.oninput();match.value='2';get('pc-road-wish-family').onclick();await new Promise(setImmediate);
 assert.deepEqual(rows.map(x=>[x.mode,x.id]),[['mon',25],['fam',1]]);
 list.children[1].children[1].children[0].onclick();await new Promise(setImmediate);assert.equal(rows[0].id,1);
 list.children[0].children[1].children[2].onclick();await new Promise(setImmediate);assert.equal(rows.length,1);
 fail=true;get('pc-road-wish-add').onclick();await new Promise(setImmediate);assert.match(get('pc-road-wish-note').textContent,/上限/);
 const oldButton=list.children[0].children[1].children[2];s={...s,trainer:{...s.trainer,id:77}};oldButton.onclick();await new Promise(setImmediate);assert.equal(writes.length,4);
});
test('从闪光图鉴加入的愿望补齐后退出自动优先级，手动收藏仍可按库存补齐，满家族继续拒绝',()=>{
 const h=wishFixture(),{c,P,S,base,K,row,odds,inv}=h;
 let completed=new Set([25]);
 c.PCG_WISHLIST.completion=(_s,w)=>completed.has(w.id)?'complete':'pending';
 const rows=[row(2),row(25)];
 const items=[{mode:'mon',id:25,origin:'dex',name:'皮卡丘'},{mode:'fam',id:1,origin:'dex',name:'妙蛙种子'}];
 const pick=(list=items)=>P.wishedRow(rows,base,K,S,odds,{},inv,list);
 assert.equal(pick().id,2);
 assert.equal(pick([{...items[0],origin:undefined},items[1]]).id,25);
 completed.add(1);assert.equal(pick(),null);
 const scan={merged:[{gap:100,tier:0}]},args={save:S,base,scan,odds,allowFallback:true,includeNonBonusForms:'bonus',inventoryFor:()=>inv,routingFor:()=>({species:rows}),wishItems:items};
 assert.equal(P.planNext(args).wish,undefined);
 completed.clear();h.full.add(25);assert.equal(pick().id,2);h.full.add(2);assert.equal(pick(),null);
});
test('图鉴愿望已补齐时编辑页面仍保留行，明确标记图鉴完成',()=>{
 const c=load(),elements=new Map(),s=save(),items=[{mode:'mon',id:25,origin:'dex',name:'皮卡丘'}];
 class E{constructor(){this.ownerDocument=d;this.value='';this.children=[];}append(...a){this.children.push(...a);}replaceChildren(...a){this.children=a;this.value=a[0]?.value||'';}setAttribute(){}}
 const d={createElement:()=>new E()},get=id=>{if(!elements.has(id))elements.set(id,new E());return elements.get(id);};
 c.PCG_WISHLIST=mock(items);c.PCG_WISHLIST.completion=()=> 'complete';
 const ui=c.PCG_ROAD_DISPLAY_PLAN.bindWishUI({get,read:()=>s});ui.render(s);
 const list=get('pc-road-wish-list');assert.equal(list.children.length,1);
 assert.match(list.children[0].children[0].textContent,/图鉴愿望.*图鉴已补齐/);assert.equal(items.length,1);
});
test('愿望读取长时间无回执：短时等待后旧自动授权按普通安全候选续接，迟到的愿望不换已选目标',async()=>{
 let ready=false;
 const items=[{mode:'mon',id:25,name:'皮卡丘'}],w=mock(items);w.get=()=>({ready,items:ready?items:[]});
 const h=boot({clock:true,empty:true,setup(c){c.PCG_WISHLIST=w;c.PCG_CAPTURE_OUTCOME.evaluate=()=>({state:'catch',withoutBerry:true,dependency:false,weight:1});}});
 const get=id=>h.elements.get('pc-'+id),s=h.snapshot();
 h.setSave({...s,dex:{},adv:{...s.adv,capture:{on:true,shiny:true}}});h.ready();await new Promise(setImmediate);h.tick();
 get('road-auto-recommend').onclick();h.tick();assert.equal(get('auto-track').checked,true);assert.deepEqual(h.selected(),[]);
 h.advance(4000);h.tick();
 assert.ok(h.selected().length>0,'不可让可选愿望永久阻断旧自动授权');
 const picked=h.selected();ready=true;h.tick();assert.deepEqual(h.selected(),picked);assert.deepEqual(h.actions,[]);
});
